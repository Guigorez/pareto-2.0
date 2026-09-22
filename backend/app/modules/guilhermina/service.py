"""
Guilhermina Service
===================
Orchestrates caching, persistence, retrieval, and 8 AM daily cron routines for Guilhermina.
"""

from datetime import date, datetime
import json
import logging
from typing import Any, Dict, Optional
from sqlmodel import Session, desc, select

from app.core.database import _sync_engine
from app.modules.guilhermina.models import GuilherminaReport
from app.modules.guilhermina.agents.luneta_agent import LunetaAgent

logger = logging.getLogger(__name__)


class GuilherminaService:
    """
    Manages cached report lifecycle and daily scheduled executions.
    """

    @classmethod
    def ensure_tables(cls):
        """Ensures guilhermina_reports table exists in the database."""
        try:
            GuilherminaReport.metadata.create_all(_sync_engine)
        except Exception as e:
            logger.warning(f"[GuilherminaService] Table create check: {e}")

    @classmethod
    async def get_or_generate_luneta_report(
        cls,
        session: Session,
        company_id: int,
        year: int,
        month: int,
        force_refresh: bool = False,
        generated_by: str = "manual_user",
        target_date: Optional[date] = None,
    ) -> Dict[str, Any]:
        """
        Retrieves the latest cached report from the database (cost = $0),
        or triggers Gemini 3.8 Flash if force_refresh=True or no report exists yet.
        """
        cls.ensure_tables()
        period_str = f"{year:04d}-{month:02d}"

        # 1. If not forcing refresh, check for cached report in DB
        if not force_refresh:
            stmt = (
                select(GuilherminaReport)
                .where(
                    GuilherminaReport.company_id == company_id,
                    GuilherminaReport.agent_type == "luneta",
                    GuilherminaReport.period == period_str,
                )
                .order_by(desc(GuilherminaReport.updated_at))
                .limit(1)
            )
            cached_report = session.exec(stmt).first()

            if cached_report:
                macro = cached_report.get_macro()
                micro = cached_report.get_micro()
                return {
                    "macro": macro,
                    "micro": micro,
                    "metadata": {
                        "is_cached": True,
                        "report_id": cached_report.id,
                        "generated_at": cached_report.updated_at.strftime("%d/%m/%Y às %H:%M"),
                        "generated_by": cached_report.generated_by,
                    },
                }

        # 2. Trigger Gemini 3.8 Flash analysis
        logger.info(f"[GuilherminaService] Generating fresh Luneta report for Company {company_id}, Period {period_str} (by: {generated_by})")
        agent = LunetaAgent()
        fresh_data = await agent.analyze(
            session=session,
            company_id=company_id,
            year=year,
            month=month,
            target_date=target_date,
        )

        # 3. Persist / Update in Database
        now = datetime.now()
        macro_str = json.dumps(fresh_data.get("macro", {}), ensure_ascii=False)
        micro_str = json.dumps(fresh_data.get("micro", {}), ensure_ascii=False)

        stmt = (
            select(GuilherminaReport)
            .where(
                GuilherminaReport.company_id == company_id,
                GuilherminaReport.agent_type == "luneta",
                GuilherminaReport.period == period_str,
            )
            .limit(1)
        )
        existing = session.exec(stmt).first()

        if existing:
            existing.macro_json = macro_str
            existing.micro_json = micro_str
            existing.generated_by = generated_by
            existing.updated_at = now
            session.add(existing)
            session.commit()
            session.refresh(existing)
            report_id = existing.id
        else:
            new_report = GuilherminaReport(
                company_id=company_id,
                agent_type="luneta",
                period=period_str,
                macro_json=macro_str,
                micro_json=micro_str,
                generated_by=generated_by,
                created_at=now,
                updated_at=now,
            )
            session.add(new_report)
            session.commit()
            session.refresh(new_report)
            report_id = new_report.id

        fresh_data["metadata"] = {
            "is_cached": False,
            "report_id": report_id,
            "generated_at": now.strftime("%d/%m/%Y às %H:%M"),
            "generated_by": generated_by,
        }

        return fresh_data

    @classmethod
    async def run_daily_8am_cron_all_companies(cls) -> Dict[str, Any]:
        """
        Executed automatically at 08:00 AM every day.
        Generates fresh Luneta reports for all active companies for the current month.
        """
        cls.ensure_tables()
        today = date.today()
        year, month = today.year, today.month
        period_str = f"{year:04d}-{month:02d}"

        logger.info(f"[GuilherminaCron] Starting 08:00 AM daily analysis for period {period_str} across all companies...")
        
        results = []
        with Session(_sync_engine) as session:
            # Fetch active companies
            from sqlalchemy import text
            comp_rows = session.execute(text("SELECT id, name, slug FROM companies")).fetchall()
            
            for row in comp_rows:
                comp_id = row[0]
                comp_name = row[1]
                try:
                    logger.info(f"[GuilherminaCron] Processing Company ID {comp_id} ({comp_name})...")
                    report = await cls.get_or_generate_luneta_report(
                        session=session,
                        company_id=comp_id,
                        year=year,
                        month=month,
                        force_refresh=True,
                        generated_by="cron_8am",
                        target_date=today,
                    )
                    results.append({
                        "company_id": comp_id,
                        "company_name": comp_name,
                        "status": "success",
                        "health_score": report.get("macro", {}).get("health_score"),
                        "skus_analyzed": len(report.get("micro", {})),
                    })
                except Exception as e:
                    logger.error(f"[GuilherminaCron] Error processing company {comp_id}: {e}")
                    results.append({
                        "company_id": comp_id,
                        "company_name": comp_name,
                        "status": "error",
                        "error": str(e),
                    })

        return {
            "execution_date": today.strftime("%Y-%m-%d"),
            "period": period_str,
            "total_companies": len(results),
            "results": results,
        }
