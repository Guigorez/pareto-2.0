"""Tests for ADS Guidance and Decision Signals Module (L1-06).
============================================================

Verifies:
1. Supply gap detection (stockout before inbound arrival) -> DECIDE / MODERATE_BUDGET.
2. Timely replenishment (inbound arrives before stockout) -> MONITOR / MAINTAIN.
3. Active Operational Case (L1-05) binding -> MONITOR / MONITOR_CASE with linked task.
4. Downstream Decision Invalidation (L1-05) reflected in signal.
5. Data governance transparency (Gate GF and Gate GR PENDING).
6. Zero stock without inbound -> INVESTIGATE / REQUEST_REVIEW.
7. Strict tenant isolation between companies.
8. Context parity with LunetaContextBuilder (AI persona and frontend consistency).
"""

from __future__ import annotations

import asyncio
from datetime import date, datetime, timedelta
from unittest.mock import patch
import pytest
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlmodel import Session, SQLModel, create_engine
from sqlmodel.pool import StaticPool

from app.core.company import Company
from app.core.time import utcnow
from app.modules.guilhermina.context.luneta_context_builder import LunetaContextBuilder
from app.modules.inventory.models import Inventory
from app.modules.purchase.models import ImportOperation, PurchaseItem, PurchaseOrder
from app.modules.sales.ads_guidance.contracts import (
    ActionType,
    AdsGuidanceState,
)
from app.modules.sales.ads_guidance.service import AdsGuidanceService
from app.modules.tasks.models import Task
from app.modules.workflow.models import DecisionInvalidation, OperationalCase


async def _setup_async_test_db():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(Company.__table__.create)
        await conn.run_sync(Inventory.__table__.create)
        await conn.run_sync(ImportOperation.__table__.create)
        await conn.run_sync(PurchaseOrder.__table__.create)
        await conn.run_sync(PurchaseItem.__table__.create)
        await conn.run_sync(Task.__table__.create)
        await conn.run_sync(OperationalCase.__table__.create)
        await conn.run_sync(DecisionInvalidation.__table__.create)

    session_factory = async_sessionmaker(engine, expire_on_commit=False)

    async with session_factory() as session:
        session.add(Company(
            id=1,
            name="Empresa Alpha",
            slug="alpha",
            erp_server="localhost",
            erp_database="erp_alpha",
            erp_user="u_alpha",
            erp_password="p_alpha",
            schema_name="company_alpha",
        ))
        session.add(Company(
            id=2,
            name="Empresa Beta",
            slug="beta",
            erp_server="localhost",
            erp_database="erp_beta",
            erp_user="u_beta",
            erp_password="p_beta",
            schema_name="company_beta",
        ))
        await session.commit()

    return engine, session_factory


def test_supply_gap_triggers_decide_and_moderate_budget():
    """1. Supply gap: stockout occurs at D+5, inbound arrives at D+25 -> DECIDE / MODERATE_BUDGET."""
    async def _test():
        engine, session_factory = await _setup_async_test_db()
        today = date.today()
        ref_inbound = today + timedelta(days=25)

        async with session_factory() as session:
            # SKU-GAP-1: stock 50, sales velocity 10/day -> runs out in 5 days
            session.add(Inventory(
                company_id=1,
                material_id=1,
                product_name="Produto com Ruptura Iminente",
                sku="SKU-GAP-1",
                quantity=50.0,
                reserved=0.0,
                sales_velocity_30d=10.0,
            ))
            # Inbound operation arriving in 25 days
            op = ImportOperation(
                id=10,
                company_id=1,
                name="Importação Carga Pesada",
                status="embarcado",
                date_entregue=datetime.combine(ref_inbound, datetime.min.time()),
            )
            session.add(op)
            await session.flush()

            session.add(PurchaseItem(
                company_id=1,
                operation_id=op.id,
                product_sku="SKU-GAP-1",
                product_name="Produto com Ruptura Iminente",
                ncm_code="8471.30.12",
                quantity=1000.0,
            ))
            await session.commit()

        async with session_factory() as session:
            signal = await AdsGuidanceService.get_guidance_for_sku_async(
                db=session,
                company_id=1,
                sku="SKU-GAP-1",
                ref_date=today,
            )
            assert signal.state == AdsGuidanceState.DECIDE
            assert signal.action_type == ActionType.MODERATE_BUDGET
            assert signal.supply_gap is not None
            assert signal.supply_gap.has_supply_gap is True
            assert signal.supply_gap.supply_gap_days == 15  # 25 - 10
            assert signal.supply_gap.gap_severity == "CRITICAL"
            assert "Moderar investimento em campanhas" in signal.recommended_action
            assert "SKU-GAP-1" in signal.recommended_action
        await engine.dispose()

    asyncio.run(_test())


def test_timely_replenishment_maintains_budget():
    """2. Timely replenishment: stock covers 50 days, inbound arrives at D+15 -> MONITOR / MAINTAIN."""
    async def _test():
        engine, session_factory = await _setup_async_test_db()
        today = date.today()
        ref_inbound = today + timedelta(days=15)

        async with session_factory() as session:
            session.add(Inventory(
                company_id=1,
                material_id=2,
                product_name="Produto Seguro",
                sku="SKU-SAFE-2",
                quantity=500.0,
                reserved=0.0,
                sales_velocity_30d=10.0,
            ))
            op = ImportOperation(
                id=20,
                company_id=1,
                name="Importação Oportuna",
                status="embarcado",
                date_entregue=datetime.combine(ref_inbound, datetime.min.time()),
            )
            session.add(op)
            await session.flush()

            session.add(PurchaseItem(
                company_id=1,
                operation_id=op.id,
                product_sku="SKU-SAFE-2",
                product_name="Produto Seguro",
                ncm_code="8471.30.12",
                quantity=500.0,
            ))
            await session.commit()

        async with session_factory() as session:
            signal = await AdsGuidanceService.get_guidance_for_sku_async(
                db=session,
                company_id=1,
                sku="SKU-SAFE-2",
                ref_date=today,
            )
            assert signal.state == AdsGuidanceState.MONITOR
            assert signal.action_type == ActionType.MAINTAIN
            assert signal.supply_gap is not None
            assert signal.supply_gap.has_supply_gap is False
            assert signal.supply_gap.supply_gap_days == 0
        await engine.dispose()

    asyncio.run(_test())


def test_active_case_binds_and_sets_monitor_state():
    """3. When an active OperationalCase (L1-05) exists for the SKU, state is MONITOR_CASE."""
    async def _test():
        engine, session_factory = await _setup_async_test_db()
        today = date.today()
        ref_inbound = today + timedelta(days=30)

        async with session_factory() as session:
            session.add(Inventory(
                company_id=1,
                material_id=3,
                product_name="Produto em Incidente",
                sku="SKU-CASE-3",
                quantity=30.0,
                reserved=0.0,
                sales_velocity_30d=10.0,
            ))
            op = ImportOperation(
                id=30,
                company_id=1,
                name="Importação Atrasada",
                status="embarcado",
                date_entregue=datetime.combine(ref_inbound, datetime.min.time()),
            )
            session.add(op)
            await session.flush()

            session.add(PurchaseItem(
                company_id=1,
                operation_id=op.id,
                product_sku="SKU-CASE-3",
                product_name="Produto em Incidente",
                ncm_code="8471.30.12",
                quantity=1000.0,
            ))
            # Create Task and OperationalCase
            task = Task(company_id=1, title="Gerenciar Atraso Op 30", status="todo", requires_evidence=True)
            session.add(task)
            await session.flush()

            op_case = OperationalCase(
                case_id="case:1:import_delay:op_30",
                company_id=1,
                deduplication_hash="hash_30",
                cause_identifier="operation_id:30:delay",
                category="IMPORT_DELAY",
                title="Atraso na Importação 30",
                status="OPEN",
                affected_entities=[{"canonical_sku": "SKU-CASE-3", "entity_id": "SKU-CASE-3"}],
                task_id=task.id,
            )
            session.add(op_case)
            await session.commit()

        async with session_factory() as session:
            signal = await AdsGuidanceService.get_guidance_for_sku_async(
                db=session,
                company_id=1,
                sku="SKU-CASE-3",
                ref_date=today,
            )
            assert signal.state == AdsGuidanceState.MONITOR
            assert signal.action_type == ActionType.MONITOR_CASE
            assert signal.linked_case_id == "case:1:import_delay:op_30"
            assert signal.linked_task_id == task.id
            assert "em Acompanhamento" in signal.title
        await engine.dispose()

    asyncio.run(_test())


def test_recent_invalidation_reflection():
    """4. Signal reflects recent DecisionInvalidation (L1-05)."""
    async def _test():
        engine, session_factory = await _setup_async_test_db()
        async with session_factory() as session:
            session.add(Inventory(
                company_id=1,
                material_id=4,
                product_name="Produto com Decisão Invalidada",
                sku="SKU-INVAL-4",
                quantity=200.0,
                reserved=0.0,
                sales_velocity_30d=5.0,
            ))
            session.add(DecisionInvalidation(
                company_id=1,
                decision_type="ads_budget_allocation",
                sku="SKU-INVAL-4",
                cause_case_id="case:1:import_delay:op_40",
                invalidation_reason="Chegada adiada de 10/05 para 28/05 por atraso aduaneiro.",
                invalidated_at=utcnow(),
                created_at=utcnow(),
            ))
            await session.commit()

        async with session_factory() as session:
            signal = await AdsGuidanceService.get_guidance_for_sku_async(
                db=session,
                company_id=1,
                sku="SKU-INVAL-4",
            )
            assert signal.is_invalidated is True
            assert signal.invalidation_reason == "Chegada adiada de 10/05 para 28/05 por atraso aduaneiro."
            assert any("Invalidação ativa" in e for e in signal.evidence)
        await engine.dispose()

    asyncio.run(_test())


def test_zero_stock_without_inbound_requests_review():
    """5. Zero stock and no incoming shipments -> INVESTIGATE / REQUEST_REVIEW."""
    async def _test():
        engine, session_factory = await _setup_async_test_db()
        async with session_factory() as session:
            session.add(Inventory(
                company_id=1,
                material_id=5,
                product_name="Produto Esgotado",
                sku="SKU-ZERO-5",
                quantity=0.0,
                reserved=0.0,
                sales_velocity_30d=5.0,
            ))
            await session.commit()

        async with session_factory() as session:
            signal = await AdsGuidanceService.get_guidance_for_sku_async(
                db=session,
                company_id=1,
                sku="SKU-ZERO-5",
            )
            assert signal.state == AdsGuidanceState.INVESTIGATE
            assert signal.action_type == ActionType.REQUEST_REVIEW
            assert "Estoque Zerado" in signal.title
        await engine.dispose()

    asyncio.run(_test())


def test_tenant_isolation_in_ads_guidance():
    """6. Signals and data from Company 1 are isolated from Company 2."""
    async def _test():
        engine, session_factory = await _setup_async_test_db()
        async with session_factory() as session:
            # Company 1 has SKU-SHARED
            session.add(Inventory(
                company_id=1,
                material_id=6,
                product_name="Produto Alpha",
                sku="SKU-SHARED",
                quantity=10.0,
                reserved=0.0,
                sales_velocity_30d=5.0,
            ))
            # Company 2 has same SKU but different stock
            session.add(Inventory(
                company_id=2,
                material_id=7,
                product_name="Produto Beta",
                sku="SKU-SHARED",
                quantity=1000.0,
                reserved=0.0,
                sales_velocity_30d=5.0,
            ))
            await session.commit()

        async with session_factory() as session:
            sig1 = await AdsGuidanceService.get_guidance_for_sku_async(session, 1, "SKU-SHARED")
            sig2 = await AdsGuidanceService.get_guidance_for_sku_async(session, 2, "SKU-SHARED")

            assert sig1.company_id == 1
            assert sig1.supply_gap.current_stock == 10.0
            assert sig1.product_name == "Produto Alpha"

            assert sig2.company_id == 2
            assert sig2.supply_gap.current_stock == 1000.0
            assert sig2.product_name == "Produto Beta"
        await engine.dispose()

    asyncio.run(_test())


def test_data_governance_gates_gf_and_gr():
    """7. Gate GF and Gate GR are declared PENDING transparently."""
    async def _test():
        engine, session_factory = await _setup_async_test_db()
        async with session_factory() as session:
            session.add(Inventory(
                company_id=1,
                material_id=8,
                product_name="Produto Gov",
                sku="SKU-GOV",
                quantity=100.0,
            ))
            await session.commit()

        async with session_factory() as session:
            signal = await AdsGuidanceService.get_guidance_for_sku_async(session, 1, "SKU-GOV")
            assert signal.gate_gf.gate == "GF"
            assert signal.gate_gf.status == "PENDING"
            assert signal.gate_gr.gate == "GR"
            assert signal.gate_gr.status == "PENDING"
        await engine.dispose()

    asyncio.run(_test())


def test_luneta_context_builder_parity():
    """8. LunetaContextBuilder includes supply_gap in sku_analytics (AI and frontend parity)."""
    sync_engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    tables = [
        Company.__table__,
        Inventory.__table__,
        ImportOperation.__table__,
        PurchaseOrder.__table__,
        PurchaseItem.__table__,
    ]
    SQLModel.metadata.create_all(sync_engine, tables=tables)

    ref_date = date(2026, 9, 1)
    arrival_date = ref_date + timedelta(days=25)

    with Session(sync_engine) as session:
        session.add(Company(
            id=1,
            name="Empresa 1",
            slug="empresa-1",
            erp_server="localhost",
            erp_database="erp_1",
            erp_user="user_1",
            erp_password="pwd",
            schema_name="company_1",
        ))
        session.add(Inventory(
            company_id=1,
            material_id=9,
            product_name="Item com Paridade IA",
            sku="SKU-AI-PARITY",
            quantity=50,
            reserved=0,
        ))
        op = ImportOperation(
            id=101,
            company_id=1,
            name="Importacao IA",
            status="embarcado",
            date_entregue=datetime.combine(arrival_date, datetime.min.time()),
        )
        session.add(op)
        session.flush()

        order = PurchaseOrder(id=101, company_id=1, operation_id=op.id, name="PO-101")
        session.add(order)
        session.flush()

        session.add(PurchaseItem(
            id=101,
            company_id=1,
            order_id=order.id,
            product_name="Item com Paridade IA",
            product_sku="SKU-AI-PARITY",
            ncm_code="8471.30.12",
            quantity=500,
        ))
        session.commit()

        # Mock GoalsService.get_goal_performance_detail so that SKU-AI-PARITY is processed
        mock_perf = {
            "products": [
                {
                    "product_code": "SKU-AI-PARITY",
                    "product_name": "Item com Paridade IA",
                    "target_volume": 100,
                    "periods": [
                        {
                            "period": 1,
                            "real_vol": 50,
                            "plan_price": 40.0,
                            "real_price": 40.0,
                        }
                    ],
                }
            ],
            "periods": [{"period": 1}],
        }

        with patch("app.modules.sales.goals_service.GoalsService.get_goal_performance_detail", return_value=mock_perf):
            context = LunetaContextBuilder.build_context(
                session=session,
                year=2026,
                month=9,
                company_id=1,
                target_date=ref_date,
            )

        assert "skus" in context
        skus = context["skus"]
        assert len(skus) == 1
        sku_data = skus[0]
        assert sku_data["sku"] == "SKU-AI-PARITY"
        assert "supply_gap" in sku_data
        assert sku_data["supply_gap"]["has_gap"] is True
        assert "Risco de ruptura" in sku_data["supply_gap"]["guidance"]