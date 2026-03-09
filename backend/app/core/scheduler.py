"""
Scheduler Module - APScheduler Integration
==========================================

Provides scheduled jobs for ERP data synchronization.
Runs 4 times daily to keep local cache fresh.

Schedule:
- 08:00: Delta sync (night orders)
- 14:00: Delta sync (morning orders)
- 17:30: Delta sync (afternoon orders)
- 23:59: Full sync (complete day)
- Every 15 days at 02:00: Re-sync last 2 months (with cancellations) for ghost-sale detection
"""

from datetime import datetime
from typing import Callable, Optional, Literal

import structlog
from sqlalchemy import text
from app.core.database import get_async_session
from app.core.context import company_context

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger

# Structured logger for scheduler
log = structlog.get_logger("scheduler")

# Global scheduler instance
scheduler: Optional[AsyncIOScheduler] = None


def get_scheduler() -> AsyncIOScheduler:
    """Get or create the global scheduler instance."""
    global scheduler
    if scheduler is None:
        scheduler = AsyncIOScheduler()
    return scheduler


async def setup_scheduler():
    """
    Configure and start the scheduler with sync jobs.
    """
    from app.core.sync_engine import sync_sales_from_erp, sync_inventory_from_erp

    sched = get_scheduler()
    
    # Clear existing jobs (for hot reload)
    sched.remove_all_jobs()
    
    # 08:00 - Delta sync (night orders)
    sched.add_job(
        sync_sales_all_companies,
        CronTrigger(hour=8, minute=0),
        id="sync_08_00",
        name="Morning Delta Sync",
        kwargs={"sync_type": "delta"},
        replace_existing=True
    )

    
    # 14:00 - Delta sync (morning orders)
    sched.add_job(
        sync_sales_all_companies,
        CronTrigger(hour=14, minute=0),
        id="sync_14_00",
        name="Afternoon Delta Sync",
        kwargs={"sync_type": "delta"},
        replace_existing=True
    )

    
    # 17:30 - Delta sync (afternoon orders)
    sched.add_job(
        sync_sales_all_companies,
        CronTrigger(hour=17, minute=30),
        id="sync_17_30",
        name="Evening Delta Sync",
        kwargs={"sync_type": "delta"},
        replace_existing=True
    )

    
    # 23:59 - Full sync (complete day)
    sched.add_job(
        sync_sales_all_companies,
        CronTrigger(hour=23, minute=59),
        id="sync_23_59",
        name="Nightly Full Sync",
        kwargs={"sync_type": "full"},
        replace_existing=True
    )


    # --- INVENTORY SYNCS (5 min offset) ---
    from app.core.sync_engine import sync_inventory_from_erp

    # 08:05 - Morning Inventory
    sched.add_job(
        sync_inventory_all_companies,
        CronTrigger(hour=8, minute=5),
        id="sync_inv_08_05",
        name="Morning Inventory Sync",
        replace_existing=True
    )


    # 14:05 - Afternoon Inventory
    sched.add_job(
        sync_inventory_all_companies,
        CronTrigger(hour=14, minute=5),
        id="sync_inv_14_05",
        name="Afternoon Inventory Sync",
        replace_existing=True
    )


    # 17:35 - Evening Inventory
    sched.add_job(
        sync_inventory_all_companies,
        CronTrigger(hour=17, minute=35),
        id="sync_inv_17_35",
        name="Evening Inventory Sync",
        replace_existing=True
    )


    # 00:15 - Nightly Inventory
    sched.add_job(
        sync_inventory_all_companies,
        CronTrigger(hour=0, minute=15),
        id="sync_inv_00_15",
        name="Nightly Inventory Sync",
        replace_existing=True
    )

    
    # --- BI-WEEKLY RE-SYNC (ghost-sale detection) ---
    # Runs on the 1st and 16th of every month at 02:00.
    # Fetches last 2 months including cancelled orders so that sales cancelled
    # after the initial sync get their local status updated.
    sched.add_job(
        resync_recent_all_companies,
        CronTrigger(day="1,16", hour=2, minute=0),
        id="resync_biweekly",
        name="Bi-Weekly Ghost-Sale Re-Sync",
        replace_existing=True
    )

    # Start the scheduler if not running
    if not sched.running:
        sched.start()
        log.info("scheduler_started", jobs=4, schedule="08:00, 14:00, 17:30, 23:59")
    
    return sched


def shutdown_scheduler():
    """Gracefully shutdown the scheduler."""
    global scheduler
    if scheduler and scheduler.running:
        scheduler.shutdown(wait=False)
        log.info("scheduler_shutdown")


def get_next_sync_time() -> Optional[datetime]:
    """Get the next scheduled sync time for display."""
    sched = get_scheduler()
    if not sched.running:
        return None
    
    jobs = sched.get_jobs()
    if not jobs:
        return None
    
    next_runs = [job.next_run_time for job in jobs if job.next_run_time]
    return min(next_runs) if next_runs else None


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

