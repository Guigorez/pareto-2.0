"""
Scheduler Module - ERP Sync Wrappers
=====================================

Provides async functions to sync ERP data for all active companies.
These functions are called by the Render Cron Jobs via the /cron endpoints.

Schedule (managed by Render Cron Jobs, see render.yaml):
  Recommended: Use /cron/sync/all to trigger BOTH sales + inventory together.

  - 08:00 BRT: Delta sync (sales + inventory)
  - 14:00 BRT: Delta sync (sales + inventory)
  - 17:30 BRT: Delta sync (sales + inventory)
  - 23:59 BRT: Full sync  (sales full + inventory)
  - 1st & 16th at 02:00 BRT: Bi-weekly ghost-sale re-sync (sales only)
"""

from datetime import date, datetime
from typing import Optional, Literal

import structlog
from sqlalchemy import text
from sqlmodel import Session

from app.core.config import settings
from app.core.database import get_async_session
from app.core.context import company_context

log = structlog.get_logger("scheduler")



async def sync_sales_all_companies(
    sync_type: Literal["delta", "full"] = "delta",
    target_date: Optional[datetime.date] = None
):
    """Wrapper to sync sales for all active companies."""
    from app.core.sync_engine import sync_sales_from_erp
    
    log.info("sync_all_companies_started", task="sales")
    
    async for db in get_async_session():
        try:
            # Get all active companies
            result = await db.execute(text("SELECT * FROM companies")) # Assuming they are all active
            companies = result.fetchall()
            
            # Map column names if needed or just use index
            # But safer to use Dict
            columns = result.keys()
            company_dicts = [dict(zip(columns, row)) for row in companies]
            
            for company in company_dicts:
                # Set company context
                token = company_context.set(company)
                try:
                    log.info("sync_company_started", company_slug=company["slug"], task="sales")
                    await sync_sales_from_erp(company["id"], sync_type=sync_type, target_date=target_date)
                except Exception as e:
                    log.error("sync_company_error", company_slug=company["slug"], task="sales", error=str(e))
                finally:
                    company_context.reset(token)
                    
        except Exception as e:
            log.error("sync_all_companies_error", task="sales", error=str(e))
        break


async def resync_recent_all_companies():
    """
    Re-sync the last 2 months for all active companies, including cancelled orders.
    Called by the bi-weekly APScheduler job for ghost-sale detection.
    """
    from app.core.sync_engine import resync_recent_sales

    log.info("resync_recent_all_companies_started")

    async for db in get_async_session():
        try:
            result = await db.execute(text("SELECT * FROM companies"))
            companies = result.fetchall()
            columns = result.keys()
            company_dicts = [dict(zip(columns, row)) for row in companies]

            for company in company_dicts:
                token = company_context.set(company)
                try:
                    log.info("resync_recent_company_started", company_slug=company["slug"])
                    await resync_recent_sales(company["id"], months=2)
                except Exception as e:
                    log.error(
                        "resync_recent_company_error",
                        company_slug=company["slug"],
                        error=str(e),
                    )
                finally:
                    company_context.reset(token)

        except Exception as e:
            log.error("resync_recent_all_companies_error", error=str(e))
        break


async def sync_inventory_all_companies():
    """Wrapper to sync inventory for all active companies."""
    from app.core.sync_engine import sync_inventory_from_erp
    
    log.info("sync_all_companies_started", task="inventory")
    
    async for db in get_async_session():
        try:
            # Get all active companies
            result = await db.execute(text("SELECT * FROM companies"))
            companies = result.fetchall()
            
            columns = result.keys()
            company_dicts = [dict(zip(columns, row)) for row in companies]
            
            for company in company_dicts:
                # Set company context
                token = company_context.set(company)
                try:
                    log.info("sync_company_started", company_slug=company["slug"], task="inventory")
                    await sync_inventory_from_erp(company["id"])
                except Exception as e:
                    log.error("sync_company_error", company_slug=company["slug"], task="inventory", error=str(e))
                finally:
                    company_context.reset(token)
                    
        except Exception as e:
            log.error("sync_all_companies_error", task="inventory", error=str(e))
        break


async def rebuild_ads_safety_profiles_all_companies(
    target_date: Optional[date] = None,
    window_days: int = 90,
):
    from app.core.database import _sync_engine
    from app.modules.sales.ads_safety_service import AdsSafetyService

    log.info(
        "rebuild_ads_safety_all_companies_started",
        task="ads_safety",
        target_date=str(target_date or date.today()),
        window_days=window_days,
    )

    async for db in get_async_session():
        try:
            result = await db.execute(text("SELECT * FROM companies"))
            companies = result.fetchall()
            columns = result.keys()
            company_dicts = [dict(zip(columns, row)) for row in companies]

            if _sync_engine is None:
                log.error("rebuild_ads_safety_engine_missing", task="ads_safety")
                return

            for company in company_dicts:
                token = company_context.set(company)
                try:
                    with Session(_sync_engine) as sync_session:
                        if settings.DATABASE_URL.startswith("postgresql"):
                            schema_name = company.get("schema_name") or "public"
                            sync_session.execute(text(f"SET search_path TO {schema_name}, public"))

                        AdsSafetyService.rebuild_profiles(
                            session=sync_session,
                            company_id=company["id"],
                            end_date=target_date or date.today(),
                            window_days=window_days,
                        )
                    log.info(
                        "rebuild_ads_safety_company_complete",
                        task="ads_safety",
                        company_slug=company.get("slug"),
                        window_days=window_days,
                    )
                except Exception as e:
                    log.error(
                        "rebuild_ads_safety_company_error",
                        task="ads_safety",
                        company_slug=company.get("slug"),
                        error=str(e),
                    )
                finally:
                    company_context.reset(token)

        except Exception as e:
            log.error("rebuild_ads_safety_all_companies_error", task="ads_safety", error=str(e))
        break

