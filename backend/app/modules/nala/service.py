"""
Nala Service
============
Orchestrates caching, persistence, and execution for Nala specialist agents.
"""

from datetime import datetime, date
import json
import logging
from typing import Any, Dict, List, Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import desc, select

from app.core.database import run_sync_sqlmodel
from app.modules.nala.models import NalaReport
from app.modules.nala.agents.import_agent import ImportAgent
from app.modules.nala.agents.procurement_agent import ProcurementAgent
from app.modules.nala.agents.planning_agent import PlanningAgent

logger = logging.getLogger(__name__)


class NalaService:
    """
    Service layer for Nala AI operations and procurement intelligence.
    """

    @classmethod
    def ensure_tables(cls):
        """Table creation is handled by Alembic migrations and init_db."""
        return None

    @classmethod
    async def get_or_generate_operation_audit(
        cls,
        session: AsyncSession,
        company_id: int,
        operation_id: int,
        force_refresh: bool = False,
    ) -> Dict[str, Any]:
        """
        Retrieves cached audit for an import operation or triggers Gemini 3.8 Flash.
        """
        ref_id = str(operation_id)

        if not force_refresh:
            stmt = (
                select(NalaReport)
                .where(
                    NalaReport.company_id == company_id,
                    NalaReport.report_type == "operation_audit",
                    NalaReport.reference_id == ref_id,
                )
                .order_by(desc(NalaReport.updated_at))
                .limit(1)
            )
            cached = (await session.execute(stmt)).scalars().first()
            if cached:
                data = cached.get_data()
                data["metadata"] = {
                    "is_cached": True,
                    "generated_at": cached.updated_at.strftime("%d/%m/%Y às %H:%M"),
                }
                return data

        # Trigger ImportAgent
        agent = ImportAgent()
        fresh_data = await agent.analyze(
            session=session,
            company_id=company_id,
            operation_id=operation_id,
        )

        now = datetime.now()
        report_str = json.dumps(fresh_data, ensure_ascii=False)

        stmt = (
            select(NalaReport)
            .where(
                NalaReport.company_id == company_id,
                NalaReport.report_type == "operation_audit",
                NalaReport.reference_id == ref_id,
            )
            .limit(1)
        )
        existing = (await session.execute(stmt)).scalars().first()

        if existing:
            existing.report_json = report_str
            existing.updated_at = now
            session.add(existing)
            await session.commit()
        else:
            new_report = NalaReport(
                company_id=company_id,
                report_type="operation_audit",
                reference_id=ref_id,
                report_json=report_str,
                created_at=now,
                updated_at=now,
            )
            session.add(new_report)
            await session.commit()

        fresh_data["metadata"] = {
            "is_cached": False,
            "generated_at": now.strftime("%d/%m/%Y às %H:%M"),
        }
        return fresh_data

    @classmethod
    async def get_or_generate_procurement_suggestions(
        cls,
        session: AsyncSession,
        company_id: int,
        year: Optional[int] = None,
        month: Optional[int] = None,
        force_refresh: bool = False,
    ) -> Dict[str, Any]:
        """
        Retrieves procurement and replenishment suggestions for S&OP.
        """
        today = date.today()
        ref_year = year or today.year
        ref_month = month or today.month
        ref_id = f"{ref_year:04d}-{ref_month:02d}"

        if not force_refresh:
            stmt = (
                select(NalaReport)
                .where(
                    NalaReport.company_id == company_id,
                    NalaReport.report_type == "procurement_suggestions",
                    NalaReport.reference_id == ref_id,
                )
                .order_by(desc(NalaReport.updated_at))
                .limit(1)
            )
            cached = (await session.execute(stmt)).scalars().first()
            if cached:
                data = cached.get_data()
                data["metadata"] = {
                    "is_cached": True,
                    "generated_at": cached.updated_at.strftime("%d/%m/%Y às %H:%M"),
                }
                return data

        agent = ProcurementAgent()
        fresh_data = await agent.analyze(
            session=session,
            company_id=company_id,
            year=ref_year,
            month=ref_month,
        )

        now = datetime.now()
        report_str = json.dumps(fresh_data, ensure_ascii=False)

        stmt = (
            select(NalaReport)
            .where(
                NalaReport.company_id == company_id,
                NalaReport.report_type == "procurement_suggestions",
                NalaReport.reference_id == ref_id,
            )
            .limit(1)
        )
        existing = (await session.execute(stmt)).scalars().first()

        if existing:
            existing.report_json = report_str
            existing.updated_at = now
            session.add(existing)
            await session.commit()
        else:
            new_report = NalaReport(
                company_id=company_id,
                report_type="procurement_suggestions",
                reference_id=ref_id,
                report_json=report_str,
                created_at=now,
                updated_at=now,
            )
            session.add(new_report)
            await session.commit()

        fresh_data["metadata"] = {
            "is_cached": False,
            "generated_at": now.strftime("%d/%m/%Y às %H:%M"),
        }
        return fresh_data

    @classmethod
    async def get_or_generate_planning_analysis(
        cls,
        session: AsyncSession,
        company_id: int,
        year: Optional[int] = None,
        month: Optional[int] = None,
        force_refresh: bool = False,
    ) -> Dict[str, Any]:
        """
        Retrieves S&OP planning analysis and Container Bundling recommendations (Full vs Mix).
        """
        today = date.today()
        ref_year = year or today.year
        ref_month = month or today.month
        ref_id = f"{ref_year:04d}-{ref_month:02d}"

        if not force_refresh:
            stmt = (
                select(NalaReport)
                .where(
                    NalaReport.company_id == company_id,
                    NalaReport.report_type == "planning_analysis",
                    NalaReport.reference_id == ref_id,
                )
                .order_by(desc(NalaReport.updated_at))
                .limit(1)
            )
            cached = (await session.execute(stmt)).scalars().first()
            if cached:
                data = cached.get_data()
                data["metadata"] = {
                    "is_cached": True,
                    "generated_at": cached.updated_at.strftime("%d/%m/%Y às %H:%M"),
                }
                return data

        agent = PlanningAgent()
        fresh_data = await agent.analyze(
            session=session,
            company_id=company_id,
            year=ref_year,
            month=ref_month,
        )

        now = datetime.now()
        report_str = json.dumps(fresh_data, ensure_ascii=False)

        stmt = (
            select(NalaReport)
            .where(
                NalaReport.company_id == company_id,
                NalaReport.report_type == "planning_analysis",
                NalaReport.reference_id == ref_id,
            )
            .limit(1)
        )
        existing = (await session.execute(stmt)).scalars().first()

        if existing:
            existing.report_json = report_str
            existing.updated_at = now
            session.add(existing)
            await session.commit()
        else:
            new_report = NalaReport(
                company_id=company_id,
                report_type="planning_analysis",
                reference_id=ref_id,
                report_json=report_str,
                created_at=now,
                updated_at=now,
            )
            session.add(new_report)
            await session.commit()

        fresh_data["metadata"] = {
            "is_cached": False,
            "generated_at": now.strftime("%d/%m/%Y às %H:%M"),
        }
        return fresh_data

    @classmethod
    async def get_or_generate_sop_matrix_analysis(
        cls,
        session: AsyncSession,
        company_id: int,
        sheet_id: int,
        client_rows: Optional[List[Dict[str, Any]]] = None,
        force_refresh: bool = False,
    ) -> Dict[str, Any]:
        """
        Retrieves month-by-month S&OP matrix purchase proposal with purple cell modifications
        and decision timeline.
        """
        from app.modules.nala.context.sop_matrix_context_builder import NalaSOPMatrixContextBuilder

        ref_id = f"sheet_{sheet_id}"

        # If no custom live client_rows provided and not forced, check cache
        if not client_rows and not force_refresh:
            stmt = (
                select(NalaReport)
                .where(
                    NalaReport.company_id == company_id,
                    NalaReport.report_type == "sop_matrix_analysis",
                    NalaReport.reference_id == ref_id,
                )
                .order_by(desc(NalaReport.updated_at))
                .limit(1)
            )
            cached = (await session.execute(stmt)).scalars().first()
            if cached:
                data = cached.get_data()
                data["metadata"] = {
                    "is_cached": True,
                    "generated_at": cached.updated_at.strftime("%d/%m/%Y às %H:%M"),
                }
                return data

        # Build context & run PlanningAgent
        ctx = await run_sync_sqlmodel(
            session,
            lambda sync_s: NalaSOPMatrixContextBuilder.build_matrix_context(
                session=sync_s,
                company_id=company_id,
                sheet_id=sheet_id,
                client_rows=client_rows,
            ),
        )

        agent = PlanningAgent()
        fresh_data = await agent.analyze_sop_matrix(ctx)

        now = datetime.now()
        report_str = json.dumps(fresh_data, ensure_ascii=False)

        stmt = (
            select(NalaReport)
            .where(
                NalaReport.company_id == company_id,
                NalaReport.report_type == "sop_matrix_analysis",
                NalaReport.reference_id == ref_id,
            )
            .limit(1)
        )
        existing = (await session.execute(stmt)).scalars().first()

        if existing:
            existing.report_json = report_str
            existing.updated_at = now
            session.add(existing)
            await session.commit()
        else:
            new_report = NalaReport(
                company_id=company_id,
                report_type="sop_matrix_analysis",
                reference_id=ref_id,
                report_json=report_str,
                created_at=now,
                updated_at=now,
            )
            session.add(new_report)
            await session.commit()

        fresh_data["metadata"] = {
            "is_cached": False,
            "generated_at": now.strftime("%d/%m/%Y às %H:%M"),
        }
        return fresh_data
