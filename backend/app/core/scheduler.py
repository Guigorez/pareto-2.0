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
  - 02:00 BRT daily: ghost-sale reconciliation for the recent two months
"""

from datetime import date, datetime, time as datetime_time, timedelta
from typing import Optional, Literal
from zoneinfo import ZoneInfo

import structlog
from sqlalchemy import text
from sqlmodel import Session

from app.core.config import settings
from app.core.database import get_async_session
from app.core.context import company_context

log = structlog.get_logger("scheduler")

SYNC_TIMEZONE = ZoneInfo("America/Bahia")
SYNC_TIMES_BRT = (
    datetime_time(2, 0),
    datetime_time(8, 0),
    datetime_time(14, 0),
    datetime_time(17, 30),
    datetime_time(23, 59),
)


def get_next_sync_time(now: Optional[datetime] = None) -> datetime:
    """Return the next externally scheduled ERP sync in Bahia time."""

    current = now or datetime.now(SYNC_TIMEZONE)
    if current.tzinfo is None:
        current = current.replace(tzinfo=SYNC_TIMEZONE)
    else:
        current = current.astimezone(SYNC_TIMEZONE)

    for day_offset in (0, 1):
        target_date = current.date() + timedelta(days=day_offset)
        for scheduled_time in SYNC_TIMES_BRT:
            candidate = datetime.combine(
                target_date,
                scheduled_time,
                tzinfo=SYNC_TIMEZONE,
            )
            if candidate > current:
                return candidate

    # The two-day loop always returns, but keep a defensive fallback.
    return datetime.combine(
        current.date() + timedelta(days=1),
        SYNC_TIMES_BRT[0],
        tzinfo=SYNC_TIMEZONE,
    )



async def sync_sales_all_companies(
    sync_type: Literal["delta", "full"] = "delta",
    target_date: Optional[datetime.date] = None,
    triggered_by: str = "scheduler",
):
    """Wrapper to sync sales for all active companies with distributed lock and sync_runs persistence."""
    import json
    from app.core.sync_engine import sync_sales_from_erp
    from app.core.sync_lock import (
        SyncLockAcquisitionError,
        acquire_sync_lock,
        record_sync_run_finish,
        record_sync_run_start,
    )

    log.info("sync_all_companies_started", task="sales", sync_type=sync_type)

    lock_key = f"sync_sales_{sync_type}"
    try:
        async with acquire_sync_lock(lock_key, ttl_seconds=600):
            run_id = await record_sync_run_start(
                sync_type=sync_type,
                triggered_by=triggered_by,
                metadata={"target_date": str(target_date) if target_date else None},
            )

            total_records = 0
            company_details = {}
            has_failures = False
            has_successes = False

            async for db in get_async_session():
                try:
                    result = await db.execute(text("SELECT * FROM companies"))
                    companies = result.fetchall()
                    columns = result.keys()
                    company_dicts = [dict(zip(columns, row)) for row in companies]

                    for company in company_dicts:
                        token = company_context.set(company)
                        c_slug = company.get("slug") or f"company_{company['id']}"
                        try:
                            log.info("sync_company_started", company_slug=c_slug, task="sales")
                            upserted = await sync_sales_from_erp(
                                company["id"], sync_type=sync_type, target_date=target_date
                            )
                            total_records += (upserted or 0)
                            company_details[c_slug] = {"status": "success", "records": upserted or 0}
                            has_successes = True
                        except Exception as e:
                            has_failures = True
                            err_msg = str(e)
                            company_details[c_slug] = {"status": "failed", "error": err_msg}
                            log.error("sync_company_error", company_slug=c_slug, task="sales", error=err_msg)
                        finally:
                            company_context.reset(token)

                except Exception as e:
                    has_failures = True
                    log.error("sync_all_companies_error", task="sales", error=str(e))
                break

            if has_failures and has_successes:
                run_status = "partial"
            elif has_failures:
                run_status = "failed"
            else:
                run_status = "success"

            failed_errors = {
                c: d["error"] for c, d in company_details.items() if d["status"] == "failed"
            }
            await record_sync_run_finish(
                run_id=run_id,
                status=run_status,
                records_synced=total_records,
                records_failed=len(failed_errors),
                error_detail=json.dumps(failed_errors) if failed_errors else None,
                additional_metadata={"companies": company_details},
            )
            return {"status": run_status, "records_synced": total_records, "companies": company_details}

    except SyncLockAcquisitionError as e:
        log.warning("sync_sales_all_skipped_locked", error=str(e), lock_key=lock_key)
        return {"status": "skipped", "reason": "lock_held", "detail": str(e)}


async def resync_recent_all_companies(months: int = 2, triggered_by: str = "scheduler"):
    """
    Re-sync recent months for all active companies, including cancelled orders.
    Protected by distributed lock and persisted via sync_runs.
    """
    import json
    from app.core.sync_engine import resync_recent_sales
    from app.core.sync_lock import (
        SyncLockAcquisitionError,
        acquire_sync_lock,
        record_sync_run_finish,
        record_sync_run_start,
    )

    log.info("resync_recent_all_companies_started", months=months)
    lock_key = "sync_reconcile_recent"

    try:
        async with acquire_sync_lock(lock_key, ttl_seconds=900):
            run_id = await record_sync_run_start(
                sync_type="reconcile",
                triggered_by=triggered_by,
                metadata={"months": months},
            )

            total_records = 0
            company_details = {}
            has_failures = False
            has_successes = False

            async for db in get_async_session():
                try:
                    result = await db.execute(text("SELECT * FROM companies"))
                    companies = result.fetchall()
                    columns = result.keys()
                    company_dicts = [dict(zip(columns, row)) for row in companies]

                    for company in company_dicts:
                        token = company_context.set(company)
                        c_slug = company.get("slug") or f"company_{company['id']}"
                        try:
                            log.info("resync_recent_company_started", company_slug=c_slug)
                            upserted = await resync_recent_sales(company["id"], months=months)
                            total_records += (upserted or 0)
                            company_details[c_slug] = {"status": "success", "records": upserted or 0}
                            has_successes = True
                        except Exception as e:
                            has_failures = True
                            err_msg = str(e)
                            company_details[c_slug] = {"status": "failed", "error": err_msg}
                            log.error("resync_recent_company_error", company_slug=c_slug, error=err_msg)
                        finally:
                            company_context.reset(token)

                except Exception as e:
                    has_failures = True
                    log.error("resync_recent_all_companies_error", error=str(e))
                break

            if has_failures and has_successes:
                run_status = "partial"
            elif has_failures:
                run_status = "failed"
            else:
                run_status = "success"

            failed_errors = {
                c: d["error"] for c, d in company_details.items() if d["status"] == "failed"
            }
            await record_sync_run_finish(
                run_id=run_id,
                status=run_status,
                records_synced=total_records,
                records_failed=len(failed_errors),
                error_detail=json.dumps(failed_errors) if failed_errors else None,
                additional_metadata={"companies": company_details},
            )
            return {"status": run_status, "records_synced": total_records, "companies": company_details}

    except SyncLockAcquisitionError as e:
        log.warning("resync_recent_skipped_locked", error=str(e), lock_key=lock_key)
        return {"status": "skipped", "reason": "lock_held", "detail": str(e)}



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


async def audit_inventory_health_all_companies(
    default_lead_time_days: int = 84,
) -> None:
    """Run proactive inventory health audits across all active companies."""
    from app.modules.forecasting.health_monitor import InventoryHealthMonitor

    log.info("inventory_health_audit_all_companies_started")
    monitor = InventoryHealthMonitor()

    async for db in get_async_session():
        try:
            result = await db.execute(
                text("SELECT id, slug, is_active FROM companies WHERE is_active = true")
            )
            companies = [dict(zip(result.keys(), row)) for row in result.fetchall()]

            for company in companies:
                token = company_context.set(company)
                try:
                    log.info(
                        "inventory_health_audit_company_started",
                        company_slug=company.get("slug"),
                    )
                    summary = await monitor.scan_company_inventory(
                        db,
                        company_id=company["id"],
                        default_lead_time_days=default_lead_time_days,
                    )
                    log.info(
                        "inventory_health_audit_company_completed",
                        company_slug=company.get("slug"),
                        skus_scanned=summary.total_skus_scanned,
                        critical_alerts=summary.critical_alerts,
                        warning_alerts=summary.warning_alerts,
                        revenue_at_risk=summary.total_revenue_at_risk,
                        idle_capital_at_risk=summary.total_idle_capital_at_risk,
                    )
                except Exception as e:
                    log.error(
                        "inventory_health_audit_company_error",
                        company_slug=company.get("slug"),
                        error=str(e),
                    )
                finally:
                    company_context.reset(token)

        except Exception as e:
            log.error("inventory_health_audit_all_companies_error", error=str(e))
        break


async def audit_shadow_forecast_all_companies(lookback_days: int = 90) -> None:
    """Run shadow mode accuracy evaluation and drift monitoring across all active companies."""
    from app.modules.forecasting.accuracy_monitor import ForecastAccuracyMonitor

    log.info("shadow_accuracy_audit_all_companies_started")
    monitor = ForecastAccuracyMonitor()

    async for db in get_async_session():
        try:
            result = await db.execute(
                text("SELECT id, slug, is_active FROM companies WHERE is_active = true")
            )
            companies = [dict(zip(result.keys(), row)) for row in result.fetchall()]

            for company in companies:
                token = company_context.set(company)
                try:
                    log.info(
                        "shadow_accuracy_audit_company_started",
                        company_slug=company.get("slug"),
                    )
                    report = await monitor.evaluate_shadow_accuracy(
                        db,
                        company_id=company["id"],
                        lookback_days=lookback_days,
                    )
                    log.info(
                        "shadow_accuracy_audit_company_completed",
                        company_slug=company.get("slug"),
                        points_evaluated=report.total_points_evaluated,
                        realized_wape=report.realized_wape,
                        realized_bias=report.realized_bias,
                        drift_detected=report.drift_detected,
                        drift_severity=report.drift_severity,
                    )
                except Exception as e:
                    log.error(
                        "shadow_accuracy_audit_company_error",
                        company_slug=company.get("slug"),
                        error=str(e),
                    )
                finally:
                    company_context.reset(token)
        except Exception as e:
            log.error("shadow_accuracy_audit_all_companies_fatal_error", error=str(e))
        break


