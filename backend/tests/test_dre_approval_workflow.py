"""Tests for DRE period closing and supervisory approval lifecycle."""

import asyncio
from unittest.mock import AsyncMock, patch
import pytest
from decimal import Decimal
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlmodel import SQLModel

from app.core.company import Company
from app.modules.finance.models import DREPeriodClosing
from app.modules.finance.dre_service import DREService


def test_dre_approval_lifecycle_full() -> None:
    asyncio.run(_exercise_dre_lifecycle())


async def _exercise_dre_lifecycle() -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    session_factory = async_sessionmaker(engine, expire_on_commit=False)

    async with engine.begin() as connection:
        await connection.run_sync(SQLModel.metadata.create_all)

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

    # Step 1: Initial state is draft
    async with session_factory() as session:
        closing = await DREService.get_or_create_period_closing(session, 1, 2026, 8)
        assert closing.status == "draft"
        assert closing.year == 2026
        assert closing.month == 8

        year_summary = await DREService.list_year_closings(session, 1, 2026)
        assert len(year_summary) == 12
        assert year_summary[7].month == 8
        assert year_summary[7].status == "draft"

    # Step 2: Camila submits DRE for review
    dummy_compute = {
        "gross_revenue": 100000.0,
        "net_revenue": 85000.0,
        "cmv": 30000.0,
        "gross_profit": 55000.0,
        "total_variable": 15000.0,
        "contribution_margin": 40000.0,
        "total_fixed": 20000.0,
        "ebitda": 20000.0,
        "total_financial": 5000.0,
        "net_income": 15000.0,
        "net_margin_percent": 17.65,
    }

    with patch.object(DREService, "_compute_single", new=AsyncMock(return_value=dummy_compute)):
        async with session_factory() as session:
            closing = await DREService.submit_for_review(
                session,
                1,
                2026,
                8,
                actor_id="camila.user",
                actor_name="Camila Financeiro",
                notes="DRE de Agosto fechada com reconciliação concluída.",
            )
            await session.commit()
            assert closing.status == "in_review"
            assert closing.submitted_by == "camila.user"
            assert closing.submitted_by_name == "Camila Financeiro"
            assert closing.submitted_at is not None
            assert closing.net_revenue_snapshot == Decimal("85000.00")
            assert closing.net_profit_snapshot == Decimal("15000.00")
            assert closing.margin_snapshot == Decimal("17.65")

    # Step 3: Self-approval check: Camila cannot approve her own submission
    async with session_factory() as session:
        with pytest.raises(PermissionError, match="não pode autoaprovar"):
            await DREService.decide_review(
                session,
                1,
                2026,
                8,
                decision="approve",
                notes="Tentativa de autoaprovação",
                actor_id="camila.user",
                actor_name="Camila Financeiro",
                is_admin=False,
            )

    # Step 4: André requests adjustments
    async with session_factory() as session:
        closing = await DREService.decide_review(
            session,
            1,
            2026,
            8,
            decision="changes_requested",
            notes="Favor verificar os lançamentos de devolução e taxas de marketplace.",
            actor_id="andre.supervisor",
            actor_name="André Supervisão",
            is_admin=False,
        )
        await session.commit()
        assert closing.status == "changes_requested"
        assert closing.review_decision == "changes_requested"
        assert closing.reviewed_by == "andre.supervisor"

    # Step 5: Camila resubmits after adjustments
    with patch.object(DREService, "_compute_single", new=AsyncMock(return_value=dummy_compute)):
        async with session_factory() as session:
            closing = await DREService.submit_for_review(
                session,
                1,
                2026,
                8,
                actor_id="camila.user",
                actor_name="Camila Financeiro",
                notes="Ajustes realizados conforme solicitado.",
            )
            await session.commit()
            assert closing.status == "in_review"

    # Step 6: André approves the DRE
    async with session_factory() as session:
        closing = await DREService.decide_review(
            session,
            1,
            2026,
            8,
            decision="approve",
            notes="DRE revisada e aprovada.",
            actor_id="andre.supervisor",
            actor_name="André Supervisão",
            is_admin=False,
        )
        await session.commit()
        assert closing.status == "approved"
        assert closing.review_decision == "approved"
        assert closing.reviewed_by == "andre.supervisor"

    # Step 7: Mark DRE as presented to board
    async with session_factory() as session:
        closing = await DREService.mark_as_presented(
            session,
            1,
            2026,
            8,
            actor_id="carlos.manager",
            actor_name="Carlos Gerência",
            notes="Apresentado na reunião mensal de diretoria.",
        )
        await session.commit()
        assert closing.status == "presented"
        assert closing.presented_by == "carlos.manager"
        assert closing.presented_at is not None

    # Step 8: Presented DRE is locked
    with patch.object(DREService, "_compute_single", new=AsyncMock(return_value=dummy_compute)):
        async with session_factory() as session:
            with pytest.raises(ValueError, match="travada"):
                await DREService.submit_for_review(
                    session,
                    1,
                    2026,
                    8,
                    actor_id="camila.user",
                )
