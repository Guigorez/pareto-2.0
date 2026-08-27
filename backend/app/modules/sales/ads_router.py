from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, UploadFile, File
from sqlmodel import Session

from app.core.dependencies import get_tenant_db_sync
from app.modules.sales.schemas import (
    AdSpendBatchCreate,
    AdSpendWeeklyCreate,
    AdSpendResponse,
    AdsDailySnapshotResponse,
    AdsSafetyProfileResponse,
    AdsDashboardKPIs,
    AdSpendByProduct,
    AdSpendWeeklyGrid,
    AdsProductGroupCreate,
    AdsProductGroupItemCreate,
    AdsProductGroupItemResponse,
    AdsProductGroupItemUpdate,
    AdsProductGroupResponse,
    AdsProductGroupUpdate,
)
from app.modules.sales.ads_service import AdsService
from app.modules.sales.ads_group_service import AdsGroupService
from app.modules.sales.ads_snapshot_service import AdsSnapshotService
from app.modules.sales.ads_safety_service import AdsSafetyService
from app.modules.sales.ads_upload_service import AdsUploadService
router = APIRouter(tags=["ADS / Marketing"])


@router.post("/upload/shopee", summary="Upload Shopee Ads CSV")
async def upload_shopee_csv(
    request: Request,
    file: UploadFile = File(...),
    session: Session = Depends(get_tenant_db_sync),
):
    company_id = request.state.company["id"]
    if not file.filename.endswith(".csv"):
        raise HTTPException(400, "Arquivo deve ser um CSV.")
    return await AdsUploadService.process_shopee_csv(session, company_id, file)


def get_default_date_range(start: Optional[date] = None, end: Optional[date] = None):
    today = date.today()
    return start or today.replace(day=1), end or today


@router.get("/groups", response_model=List[AdsProductGroupResponse])
def list_ads_groups(
    request: Request,
    channel: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    session: Session = Depends(get_tenant_db_sync),
):
    company_id = request.state.company["id"]
    return AdsGroupService.list_groups(session, company_id, channel=channel, status=status)


@router.post("/groups", response_model=AdsProductGroupResponse)
def create_ads_group(
    request: Request,
    payload: AdsProductGroupCreate,
    session: Session = Depends(get_tenant_db_sync),
):
    company_id = request.state.company["id"]
    try:
        return AdsGroupService.create_group(session, company_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.patch("/groups/{group_id}", response_model=AdsProductGroupResponse)
def update_ads_group(
    request: Request,
    group_id: int,
    payload: AdsProductGroupUpdate,
    session: Session = Depends(get_tenant_db_sync),
):
    company_id = request.state.company["id"]
    try:
        return AdsGroupService.update_group(session, company_id, group_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))



@router.delete("/groups/{group_id}")
def delete_ads_group(
    request: Request,
    group_id: int,
    session: Session = Depends(get_tenant_db_sync),
):
    company_id = request.state.company["id"]
    deleted = AdsGroupService.delete_group(session, company_id, group_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Grupo ADS não encontrado")
    return {"ok": True}

@router.get("/groups/{group_id}/items", response_model=List[AdsProductGroupItemResponse])
def list_ads_group_items(
    request: Request,
    group_id: int,
    session: Session = Depends(get_tenant_db_sync),
):
    company_id = request.state.company["id"]
    return AdsGroupService.list_group_items(session, company_id, group_id)


@router.post("/groups/{group_id}/items", response_model=AdsProductGroupItemResponse)
def add_ads_group_item(
    request: Request,
    group_id: int,
    payload: AdsProductGroupItemCreate,
    session: Session = Depends(get_tenant_db_sync),
):
    company_id = request.state.company["id"]
    try:
        return AdsGroupService.add_group_item(session, company_id, group_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.patch("/groups/items/{item_id}", response_model=AdsProductGroupItemResponse)
def update_ads_group_item(
    request: Request,
    item_id: int,
    payload: AdsProductGroupItemUpdate,
    session: Session = Depends(get_tenant_db_sync),
):
    company_id = request.state.company["id"]
    try:
        return AdsGroupService.update_group_item(session, company_id, item_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.delete("/groups/items/{item_id}")
def delete_ads_group_item(
    request: Request,
    item_id: int,
    session: Session = Depends(get_tenant_db_sync),
):
    company_id = request.state.company["id"]
    deleted = AdsGroupService.delete_group_item(session, company_id, item_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Item do grupo ADS nao encontrado")
    return {"ok": True}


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
    ads_group_id: Optional[int] = Query(None),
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

    count = AdsService.delete_weekly(
        session,
        company_id,
        product_sku.strip(),
        channel,
        ws_date,
        ads_group_id=ads_group_id,
    )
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


@router.get("/spend/weekly-grid/range", response_model=List[AdSpendWeeklyGrid])
def get_ads_weekly_grid_range(
    request: Request,
    start_date: date = Query(...),
    end_date: date = Query(...),
    product_sku: Optional[str] = Query(None),
    session: Session = Depends(get_tenant_db_sync),
):
    """Return weekly grid rows for every week overlapping a date range."""
    if start_date > end_date:
        raise HTTPException(status_code=400, detail="start_date deve ser anterior a end_date")

    company_id = request.state.company["id"]
    sku = product_sku.strip() if product_sku else None
    return AdsService.get_weekly_grid_range(
        session,
        company_id,
        start_date,
        end_date,
        sku,
    )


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


@router.get("/snapshots/daily", response_model=List[AdsDailySnapshotResponse])
def get_ads_daily_snapshots(
    request: Request,
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    product_sku: Optional[str] = Query(None),
    channel: Optional[str] = Query(None),
    refresh: bool = Query(False),
    session: Session = Depends(get_tenant_db_sync),
):
    company_id = request.state.company["id"]
    sd, ed = get_default_date_range(start_date, end_date)
    return AdsSnapshotService.list_daily_snapshots(
        session=session,
        company_id=company_id,
        start_date=sd,
        end_date=ed,
        product_sku=product_sku,
        channel=channel,
        refresh=refresh,
    )


@router.post("/reprocess/range", response_model=List[AdsDailySnapshotResponse])
def reprocess_ads_snapshot_range(
    request: Request,
    start_date: date = Query(...),
    end_date: date = Query(...),
    product_sku: Optional[str] = Query(None),
    channel: Optional[str] = Query(None),
    session: Session = Depends(get_tenant_db_sync),
):
    if start_date > end_date:
        raise HTTPException(status_code=400, detail="start_date deve ser anterior ou igual a end_date")

    company_id = request.state.company["id"]
    return AdsSnapshotService.rebuild_daily_snapshots(
        session=session,
        company_id=company_id,
        start_date=start_date,
        end_date=end_date,
        product_sku=product_sku,
        channel=channel,
    )


@router.get("/safety-profile", response_model=List[AdsSafetyProfileResponse])
def get_ads_safety_profiles(
    request: Request,
    window_days: int = Query(90, ge=7, le=365),
    product_sku: Optional[str] = Query(None),
    channel: Optional[str] = Query(None),
    refresh: bool = Query(False),
    end_date: Optional[date] = Query(None),
    session: Session = Depends(get_tenant_db_sync),
):
    company_id = request.state.company["id"]
    if refresh:
        reference_date = end_date or date.today()
        return AdsSafetyService.rebuild_profiles(
            session=session,
            company_id=company_id,
            end_date=reference_date,
            window_days=window_days,
            product_sku=product_sku,
            channel=channel,
        )

    return AdsSafetyService.list_profiles(
        session=session,
        company_id=company_id,
        window_days=window_days,
        product_sku=product_sku,
        channel=channel,
    )


@router.post("/safety-profile/rebuild", response_model=List[AdsSafetyProfileResponse])
def rebuild_ads_safety_profiles(
    request: Request,
    end_date: Optional[date] = Query(None),
    window_days: int = Query(90, ge=7, le=365),
    product_sku: Optional[str] = Query(None),
    channel: Optional[str] = Query(None),
    session: Session = Depends(get_tenant_db_sync),
):
    company_id = request.state.company["id"]
    return AdsSafetyService.rebuild_profiles(
        session=session,
        company_id=company_id,
        end_date=end_date or date.today(),
        window_days=window_days,
        product_sku=product_sku,
        channel=channel,
    )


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
