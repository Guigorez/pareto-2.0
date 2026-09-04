"""Tests for purchase import operation formal approval workflow and anti-self-approval gate."""

import asyncio
import pytest
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.core.company import Company
from app.modules.purchase.models import ImportOperation, PurchaseItem, PurchaseItemVariant, PurchaseOrder
from app.modules.purchase.service import (
    decide_operation_review,
    submit_operation_for_review,
)


def test_purchase_operation_approval_lifecycle() -> None:
    asyncio.run(_exercise_purchase_approval_workflow())


async def _exercise_purchase_approval_workflow() -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    session_factory = async_sessionmaker(engine, expire_on_commit=False)

    async with engine.begin() as connection:
        await connection.run_sync(Company.__table__.create)
        await connection.run_sync(ImportOperation.__table__.create)
        await connection.run_sync(PurchaseOrder.__table__.create)
        await connection.run_sync(PurchaseItem.__table__.create)
        await connection.run_sync(PurchaseItemVariant.__table__.create)

    async with session_factory() as session:
        session.add(
            Company(
                id=1,
                name="Animoshop",
                slug="animoshop",
                erp_server="unused",
                erp_database="unused",
                erp_user="unused",
                erp_password="unused",
                schema_name="public",
            )
        )
        await session.commit()

    # Step 1: Caio creates and plans an import operation
    async with session_factory() as session:
        operation = ImportOperation(
            id=1,
            company_id=1,
            name="Operação Runchen Airfryers 2026",
            approval_status="draft",
            exchange_rate=5.40,
        )
        session.add(operation)
        await session.flush()

        # Add container and item
        container = PurchaseOrder(
            id=1,
            company_id=1,
            operation_id=1,
            name="Container 40HQ 01",
            total_cif=35000.0,
            final_total_cost=280420.0,
        )
        item = PurchaseItem(
            id=1,
            company_id=1,
            operation_id=1,
            order_id=1,
            product_name="Air Fryer 12L RC008",
            ncm_code="8516.79.20",
            quantity=1070,
            unit_fob=30.27,
            total_fob=32388.90,
        )
        session.add(container)
        session.add(item)
        await session.commit()

    # Step 2: Caio submits the operation for review
    async with session_factory() as session:
        submitted = await submit_operation_for_review(
            session,
            operation_id=1,
            company_id=1,
            actor_id="worker-caio",
            notes="Cotação negociada com a Runchen para embarque em Outubro.",
        )
        await session.commit()
        assert submitted.approval_status == "in_review"
        assert submitted.submitted_by == "worker-caio"
        assert submitted.submitted_at is not None

    # Step 3: Anti-self-approval: Caio attempts to self-approve -> raises PermissionError
    async with session_factory() as session:
        with pytest.raises(PermissionError, match="não pode autoaprovar"):
            await decide_operation_review(
                session,
                operation_id=1,
                company_id=1,
                decision="approve",
                actor_id="worker-caio",
                actor_role="user",
                notes="Tentando autoaprovar",
            )

    # Step 4: Carlos (Procurement Supervisor) requests adjustments
    async with session_factory() as session:
        changes = await decide_operation_review(
            session,
            operation_id=1,
            company_id=1,
            decision="changes_requested",
            actor_id="supervisor-carlos",
            actor_role="supervisor",
            notes="Favor renegociar o valor do frete marítimo.",
        )
        await session.commit()
        assert changes.approval_status == "changes_requested"
        assert changes.reviewed_by == "supervisor-carlos"
        assert changes.review_notes == "Favor renegociar o valor do frete marítimo."

    # Step 5: Caio adjusts and resubmits
    async with session_factory() as session:
        resubmitted = await submit_operation_for_review(
            session,
            operation_id=1,
            company_id=1,
            actor_id="worker-caio",
            notes="Frete ajustado para US$ 5.500 conforme solicitado.",
        )
        await session.commit()
        assert resubmitted.approval_status == "in_review"

    # Step 6: Carlos approves formally
    async with session_factory() as session:
        approved = await decide_operation_review(
            session,
            operation_id=1,
            company_id=1,
            decision="approve",
            actor_id="supervisor-carlos",
            actor_role="supervisor",
            notes="Aprovado para emissão de PI e sinal de 30% da fábrica.",
        )
        await session.commit()
        assert approved.approval_status == "approved"
        assert approved.reviewed_by == "supervisor-carlos"
        assert approved.approved_exchange_rate == 5.40
        assert approved.approved_total_fob == 32388.90
        assert approved.approved_total_cif == 35000.0
        assert approved.approved_total_landed_cost == 280420.0
