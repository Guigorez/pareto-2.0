from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import Session

from app.core.capability_guard import require_capability_sync
from app.core.database import get_async_session
from app.core.dependencies import get_tenant_db_sync
from app.modules.audit.service import audit_request_context, record_audit_event_sync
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
    ShopeeUploadPreviewResponse,
    ShopeeUploadConfirmResponse,
    TikTokUploadPreviewResponse,
    TikTokUploadConfirmResponse,
)
from app.modules.sales.ads_service import AdsService
from app.modules.sales.ads_group_service import AdsGroupService
from app.modules.sales.ads_import_service import AdsImportService
from app.modules.sales.ads_snapshot_service import AdsSnapshotService
from app.modules.sales.ads_safety_service import AdsSafetyService
from app.modules.sales.ads_upload_service import AdsUploadService
from app.modules.sales.models import AdsProductGroup, AdsProductGroupItem, AdSpend

router = APIRouter(tags=["ADS / Marketing"])


def _audit_sync_context(request: Request) -> dict:
    return audit_request_context(request)


def _group_audit_snapshot(group) -> Optional[dict]:
    if not group:
        return None
    return {
        "code": group.code,
        "name": group.name,
        "channel": group.channel,
        "marketplace": group.marketplace,
        "allocation_rule": group.allocation_rule,
        "status": group.status,
        "shopee_product_id": group.shopee_product_id,
        "tiktok_product_id": group.tiktok_product_id,
    }


def _group_item_audit_snapshot(item) -> Optional[dict]:
    if not item:
        return None
    return {
        "group_id": item.group_id,
        "product_sku": item.product_sku,
        "allocation_weight": item.allocation_weight,
        "is_primary": item.is_primary,
    }


def _spend_entry_summary(entries) -> dict:
    dates = [str(entry.spend_date)[:10] for entry in entries]
    skus = list(dict.fromkeys(entry.product_sku.strip() for entry in entries))
    return {
        "entry_count": len(entries),
        "sku_count": len(skus),
        "sku_sample": skus[:25],
        "date_range": {
            "from": min(dates) if dates else None,
            "to": max(dates) if dates else None,
        },
        "spent_total": sum(entry.spent or 0 for entry in entries),
        "budget_total": sum(entry.budget or 0 for entry in entries),
    }


def _validate_ads_upload_extension(filename: str) -> str:
    ext = ("." + filename.split(".")[-1].lower()) if "." in filename else ""
    if ext not in {".csv", ".xlsx"}:
        raise HTTPException(
            400,
            "Arquivo deve ser CSV ou XLSX (.xlsx). Formato binário legado .xls não é suportado.",
        )
    return ext


def _record_ads_preview_audit(
    request: Request,
    session: Session,
    company_id: int,
    filename: str,
    ext: str,
    provider: str,
    result: dict,
) -> None:
    record_audit_event_sync(
        session,
        company_id=company_id,
        action="sales.ads_file_previewed",
        entity_type="ad_spend_preview",
        entity_label_snapshot=filename,
        changes={
            "period_start": result["summary"]["period_start"],
            "period_end": result["summary"]["period_end"],
            "matched_count": result["summary"]["matched_rows_count"],
            "unmapped_count": result["summary"]["unmapped_rows_count"],
            "report_type": result["summary"]["report_type"],
        },
        metadata={"filename": filename, "format": ext.lstrip("."), "provider": provider},
        **_audit_sync_context(request),
    )


def _record_ads_upload_audit(
    request: Request,
    session: Session,
    company_id: int,
    filename: str,
    ext: str,
    provider: str,
    replace_policy: str,
    result: dict,
) -> None:
    record_audit_event_sync(
        session,
        company_id=company_id,
        action="sales.ads_csv_uploaded",
        entity_type="ad_spend",
        entity_label_snapshot=filename,
        changes={
            "period": result.get("period"),
            "inserted_count": result.get("inserted_count", 0),
            "unmapped_count": len(result.get("unmapped_products", [])),
            "replace_policy": replace_policy,
            "report_type": result.get("report_type"),
        },
        metadata={"filename": filename, "format": ext.lstrip("."), "provider": provider},
        **_audit_sync_context(request),
    )


@router.post(
    "/upload/shopee/preview",
    summary="Prévia de Upload Shopee Ads (Dry-run sem escrita)",
    response_model=ShopeeUploadPreviewResponse,
)
async def preview_shopee_upload(
    request: Request,
    file: UploadFile = File(...),
    resolution: str = Query("update", pattern="^(update|merge|replace)$"),
    distinct: bool = Query(False),
    session: Session = Depends(get_tenant_db_sync),
):
    require_capability_sync(request, session, "marketing.ads_import", allow_any_active_team=True)
    company_id = request.state.company["id"]
    filename = file.filename or "upload"
    ext = _validate_ads_upload_extension(filename)

    content = await file.read()
    try:
        result = AdsImportService.preview(
            session=session,
            company_id=company_id,
            content=content,
            filename=filename,
            resolution=resolution,
            distinct=distinct,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    _record_ads_preview_audit(request, session, company_id, filename, ext, "shopee", result)
    return result


@router.post(
    "/upload/shopee",
    summary="Upload Shopee Ads (CSV ou XLSX)",
    response_model=ShopeeUploadConfirmResponse,
)
async def upload_shopee_file(
    request: Request,
    file: UploadFile = File(...),
    replace_policy: str = Query("upsert"),
    resolution: Optional[str] = Query(None, pattern="^(update|merge|replace)$"),
    preview_token: Optional[str] = Query(None),
    distinct: bool = Query(False),
    session: Session = Depends(get_tenant_db_sync),
):
    require_capability_sync(request, session, "marketing.ads_import", allow_any_active_team=True)
    company_id = request.state.company["id"]
    filename = file.filename or "upload"
    ext = _validate_ads_upload_extension(filename)

    content = await file.read()
    effective_resolution = resolution or (replace_policy if replace_policy in {"update", "merge", "replace"} else "update")
    try:
        result = AdsImportService.confirm(
            session=session,
            company_id=company_id,
            content=content,
            filename=filename,
            resolution=effective_resolution,
            expected_token=preview_token or "",
            distinct=distinct,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    _record_ads_upload_audit(
        request,
        session,
        company_id,
        filename,
        ext,
        "shopee",
        effective_resolution,
        result,
    )
    return result


@router.post(
    "/upload/tiktok/preview",
    summary="Prévia de Upload TikTok Ads (Dry-run sem escrita)",
    response_model=TikTokUploadPreviewResponse,
)
async def preview_tiktok_upload(
    request: Request,
    file: UploadFile = File(...),
    spend_date: Optional[date] = Query(None, description="Data manual opcional caso o nome do arquivo não contenha data"),
    session: Session = Depends(get_tenant_db_sync),
):
    require_capability_sync(request, session, "marketing.ads_import", allow_any_active_team=True)
    company_id = request.state.company["id"]
    filename = file.filename or "tiktok_upload.xlsx"
    ext = _validate_ads_upload_extension(filename)

    content = await file.read()
    try:
        result = AdsUploadService.preview_tiktok_file(
            session=session,
            company_id=company_id,
            content=content,
            filename=filename,
            spend_date=spend_date,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    _record_ads_preview_audit(request, session, company_id, filename, ext, "tiktok", result)
    return result


@router.post(
    "/upload/tiktok",
    summary="Upload TikTok Ads (CSV ou XLSX)",
    response_model=TikTokUploadConfirmResponse,
)
async def upload_tiktok_file(
    request: Request,
    file: UploadFile = File(...),
    spend_date: Optional[date] = Query(None, description="Data manual opcional caso o nome do arquivo não contenha data"),
    replace_policy: str = Query("upsert"),
    session: Session = Depends(get_tenant_db_sync),
):
    require_capability_sync(request, session, "marketing.ads_import", allow_any_active_team=True)
    company_id = request.state.company["id"]
    filename = file.filename or "tiktok_upload.xlsx"
    ext = _validate_ads_upload_extension(filename)

    content = await file.read()
    try:
        result = AdsUploadService.process_tiktok_file(
            session=session,
            company_id=company_id,
            content=content,
            filename=filename,
            spend_date=spend_date,
            replace_policy=replace_policy,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    _record_ads_upload_audit(request, session, company_id, filename, ext, "tiktok", replace_policy, result)
    return result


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
    require_capability_sync(request, session, "marketing.ads_groups_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    try:
        group = AdsGroupService.create_group(session, company_id, payload, commit=False)
        record_audit_event_sync(
            session,
            company_id=company_id,
            action="sales.ads_group_created",
            entity_type="ads_product_group",
            entity_id=group.id,
            entity_label_snapshot=group.code,
            changes={"after": _group_audit_snapshot(group)},
            **_audit_sync_context(request),
        )
        return group
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.patch("/groups/{group_id}", response_model=AdsProductGroupResponse)
def update_ads_group(
    request: Request,
    group_id: int,
    payload: AdsProductGroupUpdate,
    session: Session = Depends(get_tenant_db_sync),
):
    require_capability_sync(request, session, "marketing.ads_groups_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    before = _group_audit_snapshot(session.get(AdsProductGroup, group_id))
    try:
        group = AdsGroupService.update_group(
            session, company_id, group_id, payload, commit=False
        )
        record_audit_event_sync(
            session,
            company_id=company_id,
            action="sales.ads_group_updated",
            entity_type="ads_product_group",
            entity_id=group.id,
            entity_label_snapshot=group.code,
            changes={
                "fields": sorted(payload.model_fields_set),
                "before": before,
                "after": _group_audit_snapshot(group),
            },
            **_audit_sync_context(request),
        )
        return group
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))



@router.delete("/groups/{group_id}")
def delete_ads_group(
    request: Request,
    group_id: int,
    session: Session = Depends(get_tenant_db_sync),
):
    require_capability_sync(request, session, "marketing.ads_groups_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    before_obj = session.get(AdsProductGroup, group_id)
    before = _group_audit_snapshot(before_obj)
    deleted = AdsGroupService.delete_group(session, company_id, group_id, commit=False)
    if not deleted:
        raise HTTPException(status_code=404, detail="Grupo ADS não encontrado")
    record_audit_event_sync(
        session,
        company_id=company_id,
        action="sales.ads_group_deleted",
        entity_type="ads_product_group",
        entity_id=group_id,
        entity_label_snapshot=before_obj.code if before_obj else None,
        changes={"before": before},
        **_audit_sync_context(request),
    )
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
    require_capability_sync(request, session, "marketing.ads_groups_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    try:
        item = AdsGroupService.add_group_item(
            session, company_id, group_id, payload, commit=False
        )
        record_audit_event_sync(
            session,
            company_id=company_id,
            action="sales.ads_group_item_created",
            entity_type="ads_product_group_item",
            entity_id=item.id,
            entity_label_snapshot=item.product_sku,
            changes={"after": _group_item_audit_snapshot(item)},
            **_audit_sync_context(request),
        )
        return item
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.patch("/groups/items/{item_id}", response_model=AdsProductGroupItemResponse)
def update_ads_group_item(
    request: Request,
    item_id: int,
    payload: AdsProductGroupItemUpdate,
    session: Session = Depends(get_tenant_db_sync),
):
    require_capability_sync(request, session, "marketing.ads_groups_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    before = _group_item_audit_snapshot(session.get(AdsProductGroupItem, item_id))
    try:
        item = AdsGroupService.update_group_item(
            session, company_id, item_id, payload, commit=False
        )
        record_audit_event_sync(
            session,
            company_id=company_id,
            action="sales.ads_group_item_updated",
            entity_type="ads_product_group_item",
            entity_id=item.id,
            entity_label_snapshot=item.product_sku,
            changes={
                "fields": sorted(payload.model_fields_set),
                "before": before,
                "after": _group_item_audit_snapshot(item),
            },
            **_audit_sync_context(request),
        )
        return item
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.delete("/groups/items/{item_id}")
def delete_ads_group_item(
    request: Request,
    item_id: int,
    session: Session = Depends(get_tenant_db_sync),
):
    require_capability_sync(request, session, "marketing.ads_groups_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    before = session.get(AdsProductGroupItem, item_id)
    deleted = AdsGroupService.delete_group_item(
        session, company_id, item_id, commit=False
    )
    if not deleted:
        raise HTTPException(status_code=404, detail="Item do grupo ADS nao encontrado")
    record_audit_event_sync(
        session,
        company_id=company_id,
        action="sales.ads_group_item_deleted",
        entity_type="ads_product_group_item",
        entity_id=item_id,
        entity_label_snapshot=before.product_sku if before else None,
        changes={"before": _group_item_audit_snapshot(before)},
        **_audit_sync_context(request),
    )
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
    require_capability_sync(request, session, "marketing.ads_spend_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    try:
        results = AdsService.upsert_batch(
            session, company_id, payload.entries, commit=False
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    record_audit_event_sync(
        session,
        company_id=company_id,
        action="sales.ad_spend_batch_upserted",
        entity_type="ad_spend",
        changes=_spend_entry_summary(payload.entries),
        **_audit_sync_context(request),
    )
    return results


@router.post("/spend/weekly", response_model=List[AdSpendResponse])
def batch_upsert_weekly(
    request: Request,
    entry: AdSpendWeeklyCreate,
    session: Session = Depends(get_tenant_db_sync)
):
    """
    Creates/Updates 7 daily records from a single weekly budget.
    """
    require_capability_sync(request, session, "marketing.ads_spend_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    try:
        results = AdsService.upsert_weekly(session, company_id, entry, commit=False)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    record_audit_event_sync(
        session,
        company_id=company_id,
        action="sales.ad_spend_week_updated",
        entity_type="ad_spend",
        entity_label_snapshot=entry.product_sku.strip(),
        changes={
            "product_sku": entry.product_sku.strip(),
            "channel": entry.channel,
            "marketplace": entry.marketplace,
            "week_start_date": str(entry.week_start_date)[:10],
            "ads_group_id": entry.ads_group_id,
            "orders_with_ads": entry.orders_with_ads,
            "total_orders": entry.total_orders,
            "generated_rows": len(results),
        },
        **_audit_sync_context(request),
    )
    return results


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
    require_capability_sync(request, session, "marketing.ads_spend_manage", allow_any_active_team=True)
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
        commit=False,
    )
    record_audit_event_sync(
        session,
        company_id=company_id,
        action="sales.ad_spend_week_deleted",
        entity_type="ad_spend",
        entity_label_snapshot=product_sku.strip(),
        changes={
            "product_sku": product_sku.strip(),
            "channel": channel,
            "week_start_date": str(ws_date),
            "ads_group_id": ads_group_id,
            "deleted_count": count,
        },
        **_audit_sync_context(request),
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
    require_capability_sync(request, session, "marketing.ads_spend_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    before = session.get(AdSpend, spend_id)
    success = AdsService.delete_spend(session, company_id, spend_id, commit=False)
    if not success:
        raise HTTPException(status_code=404, detail="Registro não encontrado")
    record_audit_event_sync(
        session,
        company_id=company_id,
        action="sales.ad_spend_deleted",
        entity_type="ad_spend",
        entity_id=spend_id,
        entity_label_snapshot=before.product_sku if before else None,
        changes={
            "before": {
                "product_sku": before.product_sku if before else None,
                "channel": before.channel if before else None,
                "spend_date": str(before.spend_date) if before else None,
                "budget": before.budget if before else None,
                "spent": before.spent if before else None,
            }
        },
        **_audit_sync_context(request),
    )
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
    require_capability_sync(request, session, "marketing.ads_reprocess", allow_any_active_team=True)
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
        require_capability_sync(request, session, "marketing.ads_safety_manage", allow_any_active_team=True)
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
    require_capability_sync(request, session, "marketing.ads_safety_manage", allow_any_active_team=True)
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


@router.get("/guidance", summary="Obter orientações operacionais de ADS por SKU")
async def get_ads_guidance(
    request: Request,
    product_sku: Optional[str] = Query(None),
    channel: str = Query("geral"),
    period: str = Query("2026-09"),
    db: AsyncSession = Depends(get_async_session),
):
    """Consulta orientações operacionais verificáveis de ADS para um ou mais SKUs.

    Conecta estoque físico, lacunas de abastecimento de importação, casos operacionais,
    invalidações determinísticas e governança de dados (Gates GF e GR).
    """
    company = getattr(request.state, "company", None)
    if not company:
        raise HTTPException(status_code=401, detail="Empresa não identificada.")
    company_id = company["id"]

    from app.modules.sales.ads_guidance.service import AdsGuidanceService

    if product_sku:
        signal = await AdsGuidanceService.get_guidance_for_sku_async(
            db=db,
            company_id=company_id,
            sku=product_sku,
            channel=channel,
            period=period,
        )
        return [signal.to_dict()]

    signals = await AdsGuidanceService.list_guidance_async(
        db=db,
        company_id=company_id,
        channel=channel,
        period=period,
    )
    return [s.to_dict() for s in signals]


@router.get("/guidance/{sku}", summary="Obter orientação operacional de ADS para um SKU específico")
async def get_ads_guidance_for_sku(
    request: Request,
    sku: str,
    channel: str = Query("geral"),
    period: str = Query("2026-09"),
    db: AsyncSession = Depends(get_async_session),
):
    """Consulta orientação operacional de ADS detalhada para um SKU específico."""
    company = getattr(request.state, "company", None)
    if not company:
        raise HTTPException(status_code=401, detail="Empresa não identificada.")
    company_id = company["id"]

    from app.modules.sales.ads_guidance.service import AdsGuidanceService

    signal = await AdsGuidanceService.get_guidance_for_sku_async(
        db=db,
        company_id=company_id,
        sku=sku,
        channel=channel,
        period=period,
    )
    return signal.to_dict()
