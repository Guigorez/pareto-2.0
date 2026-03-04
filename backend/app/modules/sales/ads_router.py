from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlmodel import Session

from app.core.dependencies import get_tenant_db_sync
from app.modules.sales.schemas import (
    AdSpendCreate,
    AdSpendBatchCreate,
    AdSpendWeeklyCreate,
    AdSpendResponse,
    AdsDashboardKPIs,
    AdSpendByProduct,
    AdSpendWeeklyGrid,
)
from app.modules.sales.ads_service import AdsService

router = APIRouter(tags=["ADS / Marketing"])


def get_default_date_range(start: Optional[date] = None, end: Optional[date] = None):
    if start and end:
        return start, end
    today = date.today()
    return today.replace(day=1), today


@router.get("/spend", response_model=List[AdSpendResponse])
def list_ad_spend(
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    product_sku: Optional[str] = Query(None),
    channel: Optional[str] = Query(None),
    session: Session = Depends(get_tenant_db_sync),
):
    return AdsService.get_spend_list(session, start_date, end_date, product_sku, channel)


@router.post("/spend/batch", response_model=List[AdSpendResponse])
def batch_upsert_ad_spend(
    payload: AdSpendBatchCreate,
    session: Session = Depends(get_tenant_db_sync),
):
    return AdsService.upsert_batch(session, payload.entries)


@router.delete("/spend/{spend_id}")
def delete_ad_spend(
    spend_id: int,
    session: Session = Depends(get_tenant_db_sync),
):
    success = AdsService.delete_spend(session, spend_id)
    if not success:
        raise HTTPException(status_code=404, detail="Registro não encontrado")
    return {"ok": True}


@router.get("/dashboard", response_model=AdsDashboardKPIs)
def get_ads_dashboard(
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    session: Session = Depends(get_tenant_db_sync),
):
    sd, ed = get_default_date_range(start_date, end_date)
    return AdsService.get_dashboard(session, sd, ed)


@router.get("/by-product", response_model=List[AdSpendByProduct])
def get_ads_by_product(
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    session: Session = Depends(get_tenant_db_sync),
):
    start, end = get_default_date_range(start_date, end_date)
    return AdsService.get_by_product(session, start, end)


@router.post("/spend/weekly", response_model=List[AdSpendResponse])
def batch_upsert_weekly(
    entry: AdSpendWeeklyCreate,
    session: Session = Depends(get_tenant_db_sync)
):
    """
    Creates/Updates 7 daily records from a single weekly budget.
    """
    return AdsService.upsert_weekly(session, entry)



@router.get("/spend/weekly-grid", response_model=List[AdSpendWeeklyGrid])
def get_ads_weekly_grid(
    week_start_date: date,
    session: Session = Depends(get_tenant_db_sync)
):
    """
    Returns a weekly grid (7 columns) for the UI.
    week_start_date should be a Monday.
    """
    return AdsService.get_weekly_grid(session, week_start_date)


@router.delete("/spend/weekly")
def delete_weekly_spend(
    product_sku: str = Query(...),
    channel: str = Query(...),
    week_start_date: date = Query(...),
    session: Session = Depends(get_tenant_db_sync)
):
    """
    Deletes all 7 daily records for a given SKU, channel and week.
    """
    count = AdsService.delete_weekly(session, product_sku, channel, week_start_date)
    return {"ok": True, "deleted_count": count}
