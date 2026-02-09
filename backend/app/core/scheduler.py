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
"""

from datetime import datetime, timedelta
from typing import Callable, Optional

import structlog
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


async def setup_scheduler(sync_function: Callable):
    """
    Configure and start the scheduler with sync jobs.
    
    Args:
        sync_function: Async function to call for syncing (sync_sales_from_erp)
    """
    sched = get_scheduler()
    
    # Clear existing jobs (for hot reload)
    sched.remove_all_jobs()
    
    # 08:00 - Delta sync (night orders)
    sched.add_job(
        sync_function,
        CronTrigger(hour=8, minute=0),
        id="sync_08_00",
        name="Morning Delta Sync",
        kwargs={"sync_type": "delta"},
        replace_existing=True
    )
    
    # 14:00 - Delta sync (morning orders)
    sched.add_job(
        sync_function,
        CronTrigger(hour=14, minute=0),
        id="sync_14_00",
        name="Afternoon Delta Sync",
        kwargs={"sync_type": "delta"},
        replace_existing=True
    )
    
    # 17:30 - Delta sync (afternoon orders)
    sched.add_job(
        sync_function,
        CronTrigger(hour=17, minute=30),
        id="sync_17_30",
        name="Evening Delta Sync",
        kwargs={"sync_type": "delta"},
        replace_existing=True
    )
    
    # 23:59 - Full sync (complete day)
    sched.add_job(
        sync_function,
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
        sync_inventory_from_erp,
        CronTrigger(hour=8, minute=5),
        id="sync_inv_08_05",
        name="Morning Inventory Sync",
        replace_existing=True
    )

    # 14:05 - Afternoon Inventory
    sched.add_job(
        sync_inventory_from_erp,
        CronTrigger(hour=14, minute=5),
        id="sync_inv_14_05",
        name="Afternoon Inventory Sync",
        replace_existing=True
    )

    # 17:35 - Evening Inventory
    sched.add_job(
        sync_inventory_from_erp,
        CronTrigger(hour=17, minute=35),
        id="sync_inv_17_35",
        name="Evening Inventory Sync",
        replace_existing=True
    )

    # 00:15 - Nightly Inventory
    sched.add_job(
        sync_inventory_from_erp,
        CronTrigger(hour=0, minute=15),
        id="sync_inv_00_15",
        name="Nightly Inventory Sync",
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
