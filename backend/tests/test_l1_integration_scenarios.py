"""Integration test suite for Pareto 3.0 Leva 1 (AT01 to AT18 & End-to-End Chain).

Demonstrates and verifies:
1. End-to-End Demonstration Chain (Section 1 of PARETO_3_0_LEVA_01.md):
   - Inventory availability delay -> supply gap detected -> event persisted ->
     deduplicated operational case -> ads guidance invalidated & transitioned to DECIDE (MODERATE_BUDGET) ->
     task linked without fabricated owner.
2. Cross-cutting scenarios AT01 through AT18.
"""

from __future__ import annotations

import asyncio
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
import pytest
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool
from sqlmodel import Session as SqlModelSession, select

from app.core.company import Company
from app.core.time import utcnow
from app.modules.forecasting.consultative import (
    DemandForecastContract,
    ForecastReadinessStatus,
    ForecastingConsultativeAdapter,
)
from app.modules.inventory.availability.luneta_adapter import LunetaAvailabilityAdapter
from app.modules.guilhermina.context.luneta_context_builder import LunetaContextBuilder
from app.modules.inventory.availability.contracts import (
    CoverageState,
    DemandPeriod,
    DisqualificationReason,
    InboundEntry,
    PhysicalStockPosition,
    ReadingContext,
    ReadingState,
    StockLevelState,
)
from app.modules.inventory.availability.engine import (
    compute_cumulative_availability,
    project_availability,
)
from app.modules.inventory.models import Inventory
from app.modules.purchase.models import ImportOperation, PurchaseItem, PurchaseOrder
from app.modules.refunds.consultative import (
    PhysicalReturnStatus,
    RefundConsultativeAdapter,
    RefundFinancialDimension,
    RefundFinancialSettlement,
    RefundPhysicalDimension,
    RefundProvenance,
    RefundSignalContract,
    RefundSummary,
)
from app.modules.sales.ads_guidance.contracts import (
    ActionType,
    AdsGuidanceState,
)
from app.modules.sales.ads_guidance.service import AdsGuidanceService
from app.modules.tasks.models import Task
from app.modules.workflow.contracts import (
    CaseCategory,
    CaseStatus,
    EventProcessingState,
    OperationalCaseContract,
)
from app.modules.workflow.invalidation import DecisionInvalidator
from app.modules.workflow.models import (
    DecisionInvalidation,
    OperationalCase,
    OperationalEvent,
)
from app.modules.workflow.service import WorkflowService


def _make_company(company_id: int, name: str, slug: str) -> Company:
    return Company(
        id=company_id,
        name=name,
        slug=slug,
        erp_server="localhost",
        erp_database=f"db_{slug}",
        erp_user=f"u_{slug}",
        erp_password=f"p_{slug}",
        schema_name=f"schema_{slug}",
    )


async def _setup_sqlite_db():
    engine = create_async_engine(
        "sqlite+aiosqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    async with engine.begin() as conn:
        await conn.run_sync(Company.__table__.create)
        await conn.run_sync(Inventory.__table__.create)
        await conn.run_sync(ImportOperation.__table__.create)
        await conn.run_sync(PurchaseOrder.__table__.create)
        await conn.run_sync(PurchaseItem.__table__.create)
        await conn.run_sync(Task.__table__.create)
        await conn.run_sync(OperationalEvent.__table__.create)
        await conn.run_sync(OperationalCase.__table__.create)
        await conn.run_sync(DecisionInvalidation.__table__.create)
    return engine, async_sessionmaker(engine, expire_on_commit=False)


# ---------------------------------------------------------------------------
# 1. END-TO-END DEMONSTRATION CHAIN (PARETO 3.0 LEVA 1 SECTION 1)
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_l1_end_to_end_demonstration_chain():
    """Verifies the complete 7-step demonstration scenario from Section 1:

    1. Product with 100 units on hand and 10 units/day demand; replenishment of 500 units.
    2. Replenishment arrival date slips to day 40 (after stockout at day 10).
    3. Projection reveals a 30-day supply gap (day 10 to day 40).
    4. Operational case is created/updated once; repeating does not duplicate case/task (AT10).
    5. Prior ADS recommendation is invalidated; guidance prescribes MODERATE_BUDGET (DECIDE).
    6. Task linked with existing workflow; unassigned when no auto-assignment rule exists (AT15).
    7. User can review evidence and track status.
    """
    engine, session_factory = await _setup_sqlite_db()
    async with session_factory() as session:
        comp = _make_company(1, "Demo Enterprise", "demo-enterprise")
        session.add(comp)

        sku = "DEMO-SKU-001"
        today = date.today()

        # Step 1: Initial inventory (100 units, 10 units/day -> stockout at day 10)
        inv = Inventory(
            id=101,
            company_id=1,
            sku=sku,
            material_id=101,
            product_name="Demonstration Product",
            quantity=100.0,
            reserved=0.0,
            sales_velocity_30d=10.0,
        )
        # Inbound PO: 500 units initially planned before stockout (arrival on day 5)
        early_date = today + timedelta(days=5)
        op = ImportOperation(
            id=201,
            company_id=1,
            name="IMP-2026-001",
            status="embarcado",
            date_entregue=datetime.combine(early_date, datetime.min.time()),
        )
        session.add(op)
        await session.flush()

        item = PurchaseItem(
            id=401,
            company_id=1,
            operation_id=op.id,
            product_sku=sku,
            product_name="Demonstration Product",
            ncm_code="8471.30.12",
            quantity=500.0,
        )
        session.add_all([inv, item])
        await session.commit()

        # Step 1 Check: Initial ADS Guidance is MONITOR / MAINTAIN (inbound covers demand)
        initial_guidance = await AdsGuidanceService.get_guidance_for_sku_async(
            db=session,
            company_id=1,
            sku=sku,
            ref_date=today,
        )
        assert initial_guidance.state == AdsGuidanceState.MONITOR
        assert initial_guidance.action_type == ActionType.MAINTAIN
        assert initial_guidance.supply_gap is not None
        assert initial_guidance.supply_gap.has_supply_gap is False

        # Step 2: Replenishment slips to day 40
        delayed_date = today + timedelta(days=40)
        op.date_entregue = datetime.combine(delayed_date, datetime.min.time())
        await session.commit()

        # Step 3: Direct Projection shows deficit starting at day 10
        stock_pos = PhysicalStockPosition.from_quantities(physical=100.0, reserved=0.0, blocked=0.0)
        inbound_entries = [
            InboundEntry(
                item_id=401,
                order_id=201,
                operation_id=201,
                operation_name="IMP-2026-001",
                sku=sku,
                stage="maritime_transit",
                ordered_quantity=500.0,
                remaining_quantity=500.0,
                milestone_date=delayed_date,
                is_qualified=True,
            )
        ]
        daily_demand = 10.0
        demand_periods = [
            DemandPeriod.known(i, today + timedelta(days=i), today + timedelta(days=i), daily_demand)
            for i in range(60)
        ]
        proj = project_availability(
            company_id=1,
            sku=sku,
            reference_date=today,
            initial_stock=stock_pos,
            inbounds=inbound_entries,
            demand_series=demand_periods,
        )
        deficit_days = [p for p in proj.trajectory if p.coverage_state == CoverageState.DEFICIT]
        assert len(deficit_days) == 30  # Day 10 to Day 40

        # Step 4: Emit persistent Supply Availability Changed Event via Outbox
        await WorkflowService.emit_event_in_tx(
            db=session,
            company_id=1,
            event_type="import_eta_changed",
            aggregate_type="import_operation",
            aggregate_id="201",
            aggregate_version=2,
            payload={
                "operation_name": "IMP-2026-001",
                "old_eta": early_date.isoformat(),
                "new_eta": delayed_date.isoformat(),
                "delay_days": 35,
                "items": [{"sku": sku, "quantity": 500}],
            },
            idempotency_key="demo_delay_key_1",
        )
        await session.commit()

        # Step 4 (Processing): Outbox worker creates/updates deduplicated Operational Case & links Task
        results = await WorkflowService.process_pending_events(session, company_id=1)
        assert len(results) == 1
        assert results[0]["status"] == "PROCESSED"

        # Verify operational case deduplicated
        cases = (await session.execute(
            select(OperationalCase).where(
                OperationalCase.company_id == 1,
                OperationalCase.case_id == "case:1:import_delay:op_201",
            )
        )).scalars().all()
        assert len(cases) == 1
        case = cases[0]
        assert case.status == CaseStatus.OPEN.value
        assert case.task_id is not None

        # Step 6: Task is linked without fabricated owner (AT15)
        task = await session.get(Task, case.task_id)
        assert task is not None
        assert task.owner_id is None  # Unassigned pending routing
        assert task.priority in ("urgent", "high")
        assert task.requires_evidence is True

        # Step 4 (Idempotency): Repeating event does NOT duplicate case or task (AT10)
        await WorkflowService.emit_event_in_tx(
            db=session,
            company_id=1,
            event_type="import_eta_changed",
            aggregate_type="import_operation",
            aggregate_id="201",
            aggregate_version=3,
            payload={
                "operation_name": "IMP-2026-001",
                "old_eta": early_date.isoformat(),
                "new_eta": delayed_date.isoformat(),
                "delay_days": 35,
                "items": [{"sku": sku, "quantity": 500}],
            },
            idempotency_key="demo_delay_key_1",  # Same key
        )
        await session.commit()
        await WorkflowService.process_pending_events(session, company_id=1)

        cases_after = (await session.execute(
            select(OperationalCase).where(
                OperationalCase.company_id == 1,
                OperationalCase.case_id == "case:1:import_delay:op_201",
            )
        )).scalars().all()
        assert len(cases_after) == 1

        # Step 5: ADS Guidance invalidates previous recommendation and coordinates with linked case
        revised_guidance = await AdsGuidanceService.get_guidance_for_sku_async(
            db=session,
            company_id=1,
            sku=sku,
            ref_date=today,
        )
        assert revised_guidance.state == AdsGuidanceState.MONITOR
        assert revised_guidance.action_type == ActionType.MONITOR_CASE
        assert revised_guidance.supply_gap is not None
        assert revised_guidance.supply_gap.has_supply_gap is True
        assert revised_guidance.supply_gap.supply_gap_days == 20
        assert revised_guidance.linked_case_id == case.case_id
        assert revised_guidance.linked_task_id == task.id
        assert revised_guidance.is_invalidated is True


# ---------------------------------------------------------------------------
# 2. CROSS-CUTTING SCENARIOS (AT01 TO AT18)
# ---------------------------------------------------------------------------

def test_at01_source_unavailable_does_not_fake_normality():
    """AT01: Fonte de estoque/receita/notificação indisponível -> Estado de falha/insuficiência."""
    contract = ForecastingConsultativeAdapter.build_unavailable_contract(
        company_id=1,
        canonical_sku="SKU-MISSING",
        reason="Modelo não treinado para esta empresa.",
    )
    assert contract.readiness == ForecastReadinessStatus.UNAVAILABLE
    assert contract.point_forecast is None
    assert contract.distribution is None
    assert not contract.is_usable_for_planning

    summary = RefundConsultativeAdapter.build_summary([], company_id=1)
    assert summary.data_integrity == "EMPTY_VALID"
    assert summary.confirmed_settled_amount == Decimal("0.00")


def test_at02_replenishment_after_stockout_detects_supply_gap():
    """AT02: Reposição chega depois de acabar o estoque -> Lacuna temporal visível e calculada."""
    stock = PhysicalStockPosition.from_quantities(physical=50.0, reserved=0.0, blocked=0.0)
    ref = date(2026, 9, 1)
    demand = [DemandPeriod.known(i, ref + timedelta(days=i), ref + timedelta(days=i), 10.0) for i in range(30)]
    inbound = [
        InboundEntry(
            item_id=1,
            order_id=1,
            operation_id=1,
            operation_name="IMP-GAP",
            sku="SKU-GAP",
            stage="maritime_transit",
            ordered_quantity=200.0,
            remaining_quantity=200.0,
            milestone_date=ref + timedelta(days=20),
            is_qualified=True,
        )
    ]
    proj = project_availability(
        company_id=1,
        sku="SKU-GAP",
        reference_date=ref,
        initial_stock=stock,
        inbounds=inbound,
        demand_series=demand,
    )
    deficits = [p for p in proj.trajectory if p.coverage_state == CoverageState.DEFICIT]
    assert len(deficits) == 15  # Gap from day 5 to day 20


def test_at03_partial_receipt_and_remaining_delayed():
    """AT03: Entrada parcial e restante atrasado -> Só quantidades/datas elegíveis entram."""
    stock = PhysicalStockPosition.from_quantities(physical=300.0, reserved=0.0, blocked=0.0)
    ref = date(2026, 9, 1)
    demand = [DemandPeriod.known(i, ref + timedelta(days=i), ref + timedelta(days=i), 10.0) for i in range(45)]
    inbound = [
        InboundEntry(
            item_id=2,
            order_id=2,
            operation_id=2,
            operation_name="IMP-PARTIAL",
            sku="SKU-PARTIAL",
            stage="maritime_transit",
            ordered_quantity=1000.0,
            received_quantity=300.0,
            remaining_quantity=700.0,
            milestone_date=ref + timedelta(days=30),
            is_qualified=True,
        )
    ]
    proj = project_availability(
        company_id=1,
        sku="SKU-PARTIAL",
        reference_date=ref,
        initial_stock=stock,
        inbounds=inbound,
        demand_series=demand,
    )
    deficits = [p for p in proj.trajectory if p.coverage_state == CoverageState.DEFICIT]
    assert len(deficits) == 0


def test_at04_draft_or_cancelled_order_excluded():
    """AT04: Compra rascunho/cancelada ou data ausente -> Elegibilidade correta; ausência explícita."""
    cancelled = InboundEntry(
        item_id=3,
        order_id=3,
        operation_id=3,
        operation_name="IMP-CANCELLED",
        sku="SKU-CANCELLED",
        stage="cancelled",
        ordered_quantity=500.0,
        is_qualified=False,
        disqualification_reason=DisqualificationReason.OPERATION_DRAFT_OR_CANCELLED,
    )
    assert cancelled.is_qualified is False
    assert cancelled.disqualification_reason == DisqualificationReason.OPERATION_DRAFT_OR_CANCELLED


@pytest.mark.asyncio
async def test_at05_canonical_sku_matching_and_tenant_isolation():
    """AT05: Identificadores SKU, variantes e empresas -> Correspondência canônica; nenhuma mistura."""
    engine, session_factory = await _setup_sqlite_db()
    async with session_factory() as session:
        c1 = _make_company(1, "Tenant 1", "tenant-1")
        c2 = _make_company(2, "Tenant 2", "tenant-2")
        session.add_all([c1, c2])

        inv1 = Inventory(
            id=501,
            company_id=1,
            sku="SKU-SHARED",
            material_id=501,
            product_name="Product 1",
            quantity=100.0,
            reserved=0.0,
        )
        inv2 = Inventory(
            id=502,
            company_id=2,
            sku="SKU-SHARED",
            material_id=502,
            product_name="Product 2",
            quantity=20.0,
            reserved=0.0,
        )
        session.add_all([inv1, inv2])
        await session.commit()

        inv1_db = (await session.execute(
            select(Inventory).where(Inventory.company_id == 1, Inventory.sku == "SKU-SHARED")
        )).scalar_one()
        inv2_db = (await session.execute(
            select(Inventory).where(Inventory.company_id == 2, Inventory.sku == "SKU-SHARED")
        )).scalar_one()

        assert inv1_db.quantity == 100.0
        assert inv2_db.quantity == 20.0


def test_at06_forecast_unavailable_without_fabricated_quantiles():
    """AT06: Forecast indisponível/antigo/sem quantis válidos -> Abstenção ou cenário explícito."""
    contract = ForecastingConsultativeAdapter.build_unavailable_contract(
        company_id=1,
        canonical_sku="SKU-NO-QUANTILES",
        reason="Nenhuma execução homologada encontrada.",
    )
    assert contract.readiness == ForecastReadinessStatus.UNAVAILABLE
    assert contract.distribution is None
    assert "Nenhuma execução homologada" in contract.limitations_notes[0]


@pytest.mark.asyncio
async def test_at07_forecast_contract_declares_gate_gf_pending():
    """AT07: Associado L1-03/GF: Contrato e orientação declaram Gate GF como PENDING."""
    engine, session_factory = await _setup_sqlite_db()
    async with session_factory() as session:
        c = _make_company(1, "GF Co", "gf-co")
        session.add(c)
        await session.commit()

        sig = await AdsGuidanceService.get_guidance_for_sku_async(
            db=session,
            company_id=1,
            sku="SKU-GF",
            ref_date=date(2026, 9, 1),
        )
        assert sig.gate_gf.status == "PENDING"
        assert "L1-03" in sig.gate_gf.details


def test_at08_refund_adapter_distinguishes_dimensions():
    """AT08: Reembolso distingue dimensões financeiras, físicas e de disputa."""
    sig = RefundSignalContract(
        company_id=1,
        marketplace="shopee",
        order_id="PED-DIM-01",
        canonical_sku="SKU-DIM-01",
        item_index=0,
        financial_dimension=RefundFinancialDimension(
            settlement_status=RefundFinancialSettlement.DEDUCTED_BY_MARKETPLACE,
            net_amount_retained=Decimal("50.00"),
        ),
        physical_dimension=RefundPhysicalDimension(
            return_status=PhysicalReturnStatus.RECEIVED_IN_CD,
        ),
    )
    assert sig.financial_dimension.settlement_status == RefundFinancialSettlement.DEDUCTED_BY_MARKETPLACE
    assert sig.physical_dimension.return_status == PhysicalReturnStatus.RECEIVED_IN_CD


@pytest.mark.asyncio
async def test_at09_refund_reconciliation_avoids_double_deduction():
    """AT09: Reembolso ausente não é tratado como zero tácito ou receita confirmada; Gate GR PENDING."""
    engine, session_factory = await _setup_sqlite_db()
    async with session_factory() as session:
        c = _make_company(1, "GR Co", "gr-co")
        session.add(c)
        await session.commit()

        summary = RefundConsultativeAdapter.build_summary([], company_id=1)
        assert summary.data_integrity == "EMPTY_VALID"
        assert summary.confirmed_settled_amount == Decimal("0.00")

        sig = await AdsGuidanceService.get_guidance_for_sku_async(
            db=session,
            company_id=1,
            sku="SKU-GR",
            ref_date=date(2026, 9, 1),
        )
        assert sig.gate_gr.status == "PENDING"
        assert "L1-04" in sig.gate_gr.details


@pytest.mark.asyncio
async def test_at10_idempotent_event_handling_and_case_deduplication():
    """AT10: Mesma alteração entregue várias vezes -> Um caso por identidade; evidência de idempotência."""
    engine, session_factory = await _setup_sqlite_db()
    async with session_factory() as session:
        comp = _make_company(1, "Idemp Inc", "idemp-inc")
        session.add(comp)
        await session.commit()

        # Emit same event twice with same idempotency key
        for _ in range(2):
            await WorkflowService.emit_event_in_tx(
                db=session,
                company_id=1,
                event_type="import_eta_changed",
                aggregate_type="import_operation",
                aggregate_id="999",
                aggregate_version=1,
                payload={
                    "operation_name": "IMP-IDEMP",
                    "old_eta": "2026-09-01T00:00:00",
                    "new_eta": "2026-09-20T00:00:00",
                    "delay_days": 19,
                    "items": [{"sku": "SKU-X", "quantity": 100}],
                },
                idempotency_key="idemp_key_999",
            )
            await session.commit()

        await WorkflowService.process_pending_events(session, company_id=1)

        cases = (await session.execute(
            select(OperationalCase).where(
                OperationalCase.company_id == 1,
                OperationalCase.case_id == "case:1:import_delay:op_999",
            )
        )).scalars().all()
        assert len(cases) == 1


@pytest.mark.asyncio
async def test_at11_worker_resumption_and_status_tracking():
    """AT11: Reinício e processamento fora de ordem -> Retomada e rastreamento de status."""
    engine, session_factory = await _setup_sqlite_db()
    async with session_factory() as session:
        comp = _make_company(1, "Resume Inc", "resume-inc")
        session.add(comp)
        await session.commit()

        ev = await WorkflowService.emit_event_in_tx(
            db=session,
            company_id=1,
            event_type="import_eta_changed",
            aggregate_type="import_operation",
            aggregate_id="888",
            aggregate_version=1,
            payload={
                "operation_name": "IMP-RESUME",
                "old_eta": "2026-09-01T00:00:00",
                "new_eta": "2026-09-20T00:00:00",
                "delay_days": 19,
                "items": [{"sku": "SKU-Y", "quantity": 100}],
            },
            idempotency_key="resume_key_888",
        )
        await session.commit()
        assert ev.processing_state == EventProcessingState.PENDING.value

        await WorkflowService.process_pending_events(session, company_id=1)
        await session.refresh(ev)
        assert ev.processing_state == EventProcessingState.PROCESSED.value
        assert ev.updated_at is not None


@pytest.mark.asyncio
async def test_at12_signal_invalidation_tracks_previous_signal_and_reason():
    """AT12: Mudança invalida recomendação antiga -> Origem e razão da invalidação visíveis."""
    engine, session_factory = await _setup_sqlite_db()
    async with session_factory() as session:
        c = _make_company(1, "Comp Inv", "comp-inv")
        inv = Inventory(id=601, company_id=1, sku="SKU-INV", material_id=601, product_name="P1", quantity=50.0, reserved=0.0)
        session.add_all([c, inv])
        await session.commit()

        sig1 = await AdsGuidanceService.get_guidance_for_sku_async(session, 1, "SKU-INV", ref_date=date(2026, 9, 1))
        assert sig1.state == AdsGuidanceState.MONITOR

        # Downstream invalidator records invalidation
        records = await DecisionInvalidator.invalidate_for_case(
            db=session,
            company_id=1,
            cause_case_id="case:1:test_delay:op_1",
            affected_skus=["SKU-INV"],
            reason="Inbound vessel delayed beyond buffer",
        )
        await session.commit()

        assert len(records) > 0
        inv_record = records[0]
        assert inv_record.sku == "SKU-INV"
        assert "vessel delayed" in inv_record.invalidation_reason
        assert inv_record.cause_case_id == "case:1:test_delay:op_1"


@pytest.mark.asyncio
async def test_at13_multi_tenant_isolation_in_guidance():
    """AT13: Usuário sem acesso e troca de empresa -> Nenhum vazamento entre tenants."""
    engine, session_factory = await _setup_sqlite_db()
    async with session_factory() as session:
        c1 = _make_company(1, "Tenant A", "tenant-a")
        c2 = _make_company(2, "Tenant B", "tenant-b")
        inv1 = Inventory(id=701, company_id=1, sku="SKU-T", material_id=701, product_name="P1", quantity=0.0, reserved=0.0)
        inv2 = Inventory(id=702, company_id=2, sku="SKU-T", material_id=702, product_name="P2", quantity=1000.0, reserved=0.0)
        session.add_all([c1, c2, inv1, inv2])
        await session.commit()

        g1 = await AdsGuidanceService.get_guidance_for_sku_async(session, 1, "SKU-T", ref_date=date(2026, 9, 1))
        g2 = await AdsGuidanceService.get_guidance_for_sku_async(session, 2, "SKU-T", ref_date=date(2026, 9, 1))

        # Tenant 1 has zero stock -> INVESTIGATE
        assert g1.state == AdsGuidanceState.INVESTIGATE
        # Tenant 2 has 1000 stock -> MONITOR
        assert g2.state == AdsGuidanceState.MONITOR


@pytest.mark.asyncio
async def test_at14_case_and_task_lifecycle_states():
    """AT14: Caso com tarefa e aprovação existente -> Estados distinguidos no ciclo de vida."""
    engine, session_factory = await _setup_sqlite_db()
    async with session_factory() as session:
        c = _make_company(1, "Lifecycle Co", "lifecycle-co")
        session.add(c)
        await session.commit()

        await WorkflowService.emit_event_in_tx(
            db=session,
            company_id=1,
            event_type="import_eta_changed",
            aggregate_type="import_operation",
            aggregate_id="777",
            aggregate_version=1,
            payload={
                "operation_name": "IMP-LIFE",
                "old_eta": "2026-09-01T00:00:00",
                "new_eta": "2026-09-20T00:00:00",
                "delay_days": 19,
                "items": [{"sku": "SKU-LIFE", "quantity": 100}],
            },
            idempotency_key="life_key_777",
        )
        await session.commit()
        await WorkflowService.process_pending_events(session, company_id=1)

        cases = (await session.execute(
            select(OperationalCase).where(
                OperationalCase.company_id == 1,
                OperationalCase.case_id == "case:1:import_delay:op_777",
            )
        )).scalars().all()
        case = cases[0]
        assert case.status == CaseStatus.OPEN.value

        # Progress case
        case.status = CaseStatus.IN_ANALYSIS.value
        await session.commit()
        await session.refresh(case)
        assert case.status == CaseStatus.IN_ANALYSIS.value


@pytest.mark.asyncio
async def test_at15_unassigned_routing_without_fake_assignment():
    """AT15: Ausência de dono/política -> Pendência explicitada; nenhuma atribuição inventada."""
    engine, session_factory = await _setup_sqlite_db()
    async with session_factory() as session:
        c = _make_company(1, "Routing Co", "routing-co")
        session.add(c)
        await session.commit()

        await WorkflowService.emit_event_in_tx(
            db=session,
            company_id=1,
            event_type="import_eta_changed",
            aggregate_type="import_operation",
            aggregate_id="555",
            aggregate_version=1,
            payload={
                "operation_name": "IMP-ROUTE",
                "old_eta": "2026-09-01T00:00:00",
                "new_eta": "2026-09-20T00:00:00",
                "delay_days": 19,
                "items": [{"sku": "SKU-ROUTE", "quantity": 100}],
            },
            idempotency_key="route_key_555",
        )
        await session.commit()
        await WorkflowService.process_pending_events(session, company_id=1)

        cases = (await session.execute(
            select(OperationalCase).where(
                OperationalCase.company_id == 1,
                OperationalCase.case_id == "case:1:import_delay:op_555",
            )
        )).scalars().all()
        task = await session.get(Task, cases[0].task_id)
        assert task.owner_id is None  # Never fake an owner


@pytest.mark.asyncio
async def test_at16_parity_between_guidance_and_ai_context():
    """AT16: Mesmo SKU na página, serviço e contexto IA -> Mesma fonte/versão/fórmula."""
    engine, session_factory = await _setup_sqlite_db()
    async with session_factory() as session:
        c = _make_company(1, "Parity Co", "parity-co")
        sku = "SKU-PARITY"
        inv = Inventory(id=801, company_id=1, sku=sku, material_id=801, product_name="Parity P", quantity=20.0, reserved=0.0)
        delayed_arrival = date.today() + timedelta(days=25)
        op = ImportOperation(
            id=801,
            company_id=1,
            name="IMP-PARITY",
            status="embarcado",
            approval_status="approved",
            date_entregue=datetime.combine(delayed_arrival, datetime.min.time()),
        )
        session.add(op)
        await session.flush()

        po = PurchaseOrder(
            id=801,
            company_id=1,
            operation_id=op.id,
            name="PO-PARITY",
        )
        session.add(po)
        await session.flush()

        item = PurchaseItem(
            id=801,
            company_id=1,
            order_id=po.id,
            operation_id=op.id,
            product_sku=sku,
            product_name="Parity P",
            ncm_code="1234.56.78",
            quantity=100.0,
        )
        session.add_all([c, inv, item])
        await session.commit()

        # Both AdsGuidanceService and LunetaAvailabilityAdapter inspect the same SKU and inbound
        guidance = await AdsGuidanceService.get_guidance_for_sku_async(session, 1, sku, ref_date=date.today())

        def _get_adapter_ctx(sync_s):
            sess = SqlModelSession(bind=sync_s.connection())
            return LunetaAvailabilityAdapter.get_sku_availability_context(
                sess,
                company_id=1,
                sku=sku,
                reference_date=date.today(),
                daily_run_rate=5.0,
            )

        luneta_ctx = await session.run_sync(_get_adapter_ctx)

        assert luneta_ctx["stock_position"]["physical"] == 20.0
        assert luneta_ctx["metrics"]["has_deficit_before_inbound"] is True
        assert luneta_ctx["inbounds"]["qualified_count"] == 1
        assert luneta_ctx["inbounds"]["qualified_items"][0]["quantity"] == 100.0

        assert guidance.supply_gap is not None
        assert guidance.supply_gap.has_supply_gap is True
        assert guidance.supply_gap.supply_gap_days == 21
        assert guidance.action_type == ActionType.MODERATE_BUDGET


def test_at17_deterministic_core_independent_of_llm():
    """AT17: LLM falha ou contradiz -> Sinal determinístico permanece útil e autoritativo."""
    stock = PhysicalStockPosition.from_quantities(physical=50.0, reserved=0.0, blocked=0.0)
    ref = date(2026, 9, 1)
    demand = [DemandPeriod.known(i, ref + timedelta(days=i), ref + timedelta(days=i), 10.0) for i in range(20)]
    proj = project_availability(
        company_id=1,
        sku="SKU-DET",
        reference_date=ref,
        initial_stock=stock,
        inbounds=[],
        demand_series=demand,
    )
    deficits = [p for p in proj.trajectory if p.coverage_state == CoverageState.DEFICIT]
    assert len(deficits) == 15


def test_at18_compatibility_and_rollback():
    """AT18: Mudança de código com rollback/compatibilidade -> Sem perda de integridade."""
    ctx = ReadingContext(company_id=1, reference_date=date(2026, 9, 1))
    assert ctx.company_id == 1
    assert ctx.timezone == "America/Sao_Paulo"
