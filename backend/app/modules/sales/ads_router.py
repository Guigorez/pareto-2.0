from datetime import date
from typing import List, Optional
import json
from collections import defaultdict

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlmodel import Session, select, and_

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
from app.modules.sales.models import SaleItem

router = APIRouter(tags=["ADS / Marketing"])


def get_default_date_range(start: Optional[date] = None, end: Optional[date] = None):
    if start and end:
        return start, end
    today = date.today()
    return today.replace(day=1), today


@router.get("/spend", response_model=List[AdSpendResponse])
def list_ad_spend(
    request: Request,
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    product_sku: Optional[str] = Query(None),
    channel: Optional[str] = Query(None),
    session: Session = Depends(get_tenant_db_sync),
):
    company_id = request.state.company["id"]
    return AdsService.get_spend_list(session, company_id, start_date, end_date, product_sku, channel)


@router.post("/spend/batch", response_model=List[AdSpendResponse])
def batch_upsert_ad_spend(
    request: Request,
    payload: AdSpendBatchCreate,
    session: Session = Depends(get_tenant_db_sync),
):
    company_id = request.state.company["id"]
    return AdsService.upsert_batch(session, company_id, payload.entries)


@router.post("/spend/weekly", response_model=List[AdSpendResponse])
def batch_upsert_weekly(
    request: Request,
    entry: AdSpendWeeklyCreate,
    session: Session = Depends(get_tenant_db_sync)
):
    """
    Creates/Updates 7 daily records from a single weekly budget.
    """
    company_id = request.state.company["id"]
    return AdsService.upsert_weekly(session, company_id, entry)


@router.delete("/spend/weekly")
def delete_weekly_spend(
    request: Request,
    product_sku: str = Query(...),
    channel: str = Query(...),
    week_start_date: str = Query(...),
    session: Session = Depends(get_tenant_db_sync),
):
    """
    Deletes all 7 daily records for a given SKU, channel and week.
    """
    company_id = request.state.company["id"]
    try:
        ws_date = date.fromisoformat(week_start_date)
    except ValueError:
        raise HTTPException(status_code=400, detail="Data inválida. Use YYYY-MM-DD")

    count = AdsService.delete_weekly(session, company_id, product_sku.strip(), channel, ws_date)
    return {"ok": True, "deleted_count": count}


@router.get("/spend/weekly-grid", response_model=List[AdSpendWeeklyGrid])
def get_ads_weekly_grid(
    request: Request,
    week_start_date: str,
    product_sku: Optional[str] = Query(None),
    session: Session = Depends(get_tenant_db_sync)
):
    """
    Returns a weekly grid (7 columns) for the UI.
    week_start_date should be a Monday in YYYY-MM-DD format.
    """
    company_id = request.state.company["id"]
    try:
        ws_date = date.fromisoformat(week_start_date)
    except ValueError:
        raise HTTPException(status_code=400, detail="Data inválida. Use YYYY-MM-DD")
        
    sku = product_sku.strip() if product_sku else None
    return AdsService.get_weekly_grid(session, company_id, ws_date, sku)


@router.delete("/spend/{spend_id}")
def delete_ad_spend(
    request: Request,
    spend_id: int,
    session: Session = Depends(get_tenant_db_sync),
):
    company_id = request.state.company["id"]
    success = AdsService.delete_spend(session, company_id, spend_id)
    if not success:
        raise HTTPException(status_code=404, detail="Registro não encontrado")
    return {"ok": True}


@router.get("/dashboard", response_model=AdsDashboardKPIs)
def get_ads_dashboard(
    request: Request,
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    session: Session = Depends(get_tenant_db_sync),
):
    company_id = request.state.company["id"]
    sd, ed = get_default_date_range(start_date, end_date)
    return AdsService.get_dashboard(session, company_id, sd, ed)


@router.get("/by-product", response_model=List[AdSpendByProduct])
def get_ads_by_product(
    request: Request,
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    session: Session = Depends(get_tenant_db_sync),
):
    company_id = request.state.company["id"]
    start, end = get_default_date_range(start_date, end_date)
    return AdsService.get_by_product(session, company_id, start, end)
