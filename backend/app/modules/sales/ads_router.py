from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.capability_guard import require_capability
from app.core.database import get_async_session, run_sync_sqlmodel
from app.core.dependencies import get_tenant_db
from app.modules.audit.service import audit_request_context, record_audit_event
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
    MercadoLivreUploadPreviewResponse,
    MercadoLivreUploadConfirmResponse,
)
from app.modules.sales.ads_service import AdsService
from app.modules.sales.ads_group_service import AdsGroupService
from app.modules.sales.ads_import_service import AdsImportService
from app.modules.sales.ads_snapshot_service import AdsSnapshotService
from app.modules.sales.ads_safety_service import AdsSafetyService
from app.modules.sales.ads_upload_service import AdsUploadService
from app.modules.sales.models import AdSpend

router = APIRouter(tags=["ADS / Marketing"])


def _audit_sync_context(request: Request) -> dict:
    return audit_request_context(request)


def _group_audit_snapshot(group) -> Optional[dict]:
    from app.modules.sales.ads_group_audit import group_audit_snapshot
    return group_audit_snapshot(group, include_tiktok=True)


def _group_item_audit_snapshot(item) -> Optional[dict]:
    from app.modules.sales.ads_group_audit import group_item_audit_snapshot
    return group_item_audit_snapshot(item)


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
    session: AsyncSession,
    company_id: int,
    filename: str,
    ext: str,
    provider: str,
    result: dict,
) -> None:
    record_audit_event(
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
    session: AsyncSession,
    company_id: int,
    filename: str,
    ext: str,
    provider: str,
    replace_policy: str,
    result: dict,
) -> None:
    record_audit_event(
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
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_capability(request, session, "marketing.ads_import", allow_any_active_team=True)
    company_id = request.state.company["id"]
    filename = file.filename or "upload"
    ext = _validate_ads_upload_extension(filename)

    content = await file.read()
    try:
        result = await run_sync_sqlmodel(
            session,
            lambda sync_s: AdsImportService.preview(
                session=sync_s,
                company_id=company_id,
                content=content,
                filename=filename,
                resolution=resolution,
                distinct=distinct,
            ),
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    _record_ads_preview_audit(request, session, company_id, filename, ext, "shopee", result)
    await session.commit()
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
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_capability(request, session, "marketing.ads_import", allow_any_active_team=True)
    company_id = request.state.company["id"]
    filename = file.filename or "upload"
    ext = _validate_ads_upload_extension(filename)

    content = await file.read()
    effective_resolution = resolution or (replace_policy if replace_policy in {"update", "merge", "replace"} else "update")
    try:
        result = await run_sync_sqlmodel(
            session,
            lambda sync_s: AdsImportService.confirm(
                session=sync_s,
                company_id=company_id,
                content=content,
                filename=filename,
                resolution=effective_resolution,
                expected_token=preview_token or "",
                distinct=distinct,
                commit=False,
            ),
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
    await session.commit()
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
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_capability(request, session, "marketing.ads_import", allow_any_active_team=True)
    company_id = request.state.company["id"]
    filename = file.filename or "tiktok_upload.xlsx"
    ext = _validate_ads_upload_extension(filename)

    content = await file.read()
    try:
        result = await run_sync_sqlmodel(
            session,
            lambda sync_s: AdsUploadService.preview_tiktok_file(
                session=sync_s,
                company_id=company_id,
                content=content,
                filename=filename,
                spend_date=spend_date,
            ),
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    _record_ads_preview_audit(request, session, company_id, filename, ext, "tiktok", result)
    await session.commit()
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
    preview_token: Optional[str] = Query(None, description="Token da prévia; ausente mantém compatibilidade com clientes antigos"),
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_capability(request, session, "marketing.ads_import", allow_any_active_team=True)
    company_id = request.state.company["id"]
    filename = file.filename or "tiktok_upload.xlsx"
    ext = _validate_ads_upload_extension(filename)

    content = await file.read()
    try:
        result = await run_sync_sqlmodel(
            session,
            lambda sync_s: AdsUploadService.process_tiktok_file(
                session=sync_s,
                company_id=company_id,
                content=content,
                filename=filename,
                spend_date=spend_date,
                replace_policy=replace_policy,
                commit=False,
                expected_token=preview_token or "",
            ),
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    _record_ads_upload_audit(request, session, company_id, filename, ext, "tiktok", replace_policy, result)
    await session.commit()
    return result


@router.post(
    "/upload/mercadolivre/preview",
    summary="Prévia de Upload Mercado Livre Ads (Dry-run sem escrita)",
    response_model=MercadoLivreUploadPreviewResponse,
)
async def preview_mercadolivre_upload(
    request: Request,
    file: UploadFile = File(...),
    spend_date: Optional[date] = Query(None, description="Data manual opcional caso o arquivo não contenha período"),
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_capability(request, session, "marketing.ads_import", allow_any_active_team=True)
    company_id = request.state.company["id"]
    filename = file.filename or "mercadolivre_upload.csv"
    ext = _validate_ads_upload_extension(filename)

    content = await file.read()
    try:
        result = await run_sync_sqlmodel(
            session,
            lambda sync_s: AdsUploadService.preview_ml_file(
                session=sync_s,
                company_id=company_id,
                content=content,
                filename=filename,
                spend_date=spend_date,
            ),
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    _record_ads_preview_audit(request, session, company_id, filename, ext, "mercadolivre", result)
    await session.commit()
    return result


@router.post(
    "/upload/mercadolivre",
    summary="Upload Mercado Livre Ads (CSV ou XLSX)",
    response_model=MercadoLivreUploadConfirmResponse,
)
async def upload_mercadolivre_file(
    request: Request,
    file: UploadFile = File(...),
    spend_date: Optional[date] = Query(None, description="Data manual opcional caso o arquivo não contenha período"),
    replace_policy: str = Query("upsert"),
    preview_token: Optional[str] = Query(None, description="Token da prévia; ausente mantém compatibilidade com clientes antigos"),
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_capability(request, session, "marketing.ads_import", allow_any_active_team=True)
    company_id = request.state.company["id"]
    filename = file.filename or "mercadolivre_upload.csv"
    ext = _validate_ads_upload_extension(filename)

    content = await file.read()
    try:
        result = await run_sync_sqlmodel(
            session,
            lambda sync_s: AdsUploadService.process_ml_file(
                session=sync_s,
                company_id=company_id,
                content=content,
                filename=filename,
                spend_date=spend_date,
                replace_policy=replace_policy,
                commit=False,
                expected_token=preview_token or "",
            ),
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    _record_ads_upload_audit(request, session, company_id, filename, ext, "mercadolivre", replace_policy, result)
    await session.commit()
    return result


def get_default_date_range(start: Optional[date] = None, end: Optional[date] = None):
    today = date.today()
    return start or today.replace(day=1), end or today


@router.get("/groups", response_model=List[AdsProductGroupResponse])
async def list_ads_groups(
    request: Request,
    channel: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    session: AsyncSession = Depends(get_tenant_db),
):
    company_id = request.state.company["id"]
    return await run_sync_sqlmodel(
        session,
        lambda sync_s: AdsGroupService.list_groups(
            sync_s, company_id, channel=channel, status=status
        ),
    )


@router.post("/groups", response_model=AdsProductGroupResponse)
async def create_ads_group(
    request: Request,
    payload: AdsProductGroupCreate,
    session: AsyncSession = Depends(get_tenant_db),
):
    from app.modules.sales.ads_group_audit import create_group_audited_async

    await require_capability(request, session, "marketing.ads_groups_manage", allow_any_active_team=True)
    return await create_group_audited_async(
        request,
        session,
        company_id=request.state.company["id"],
        payload=payload,
        action="sales.ads_group_created",
        include_tiktok_snapshot=True,
    )


@router.patch("/groups/{group_id}", response_model=AdsProductGroupResponse)
async def update_ads_group(
    request: Request,
    group_id: int,
    payload: AdsProductGroupUpdate,
    session: AsyncSession = Depends(get_tenant_db),
):
    from app.modules.sales.ads_group_audit import update_group_audited_async

    await require_capability(request, session, "marketing.ads_groups_manage", allow_any_active_team=True)
    return await update_group_audited_async(
        request,
        session,
        company_id=request.state.company["id"],
        group_id=group_id,
        payload=payload,
        action="sales.ads_group_updated",
        include_tiktok_snapshot=True,
    )


@router.delete("/groups/{group_id}")
async def delete_ads_group(
    request: Request,
    group_id: int,
    session: AsyncSession = Depends(get_tenant_db),
):
    from app.modules.sales.ads_group_audit import delete_group_audited_async

    await require_capability(request, session, "marketing.ads_groups_manage", allow_any_active_team=True)
    return await delete_group_audited_async(
        request,
        session,
        company_id=request.state.company["id"],
        group_id=group_id,
        action="sales.ads_group_deleted",
        not_found_detail="Grupo ADS não encontrado",
        include_tiktok_snapshot=True,
    )


@router.get("/groups/{group_id}/items", response_model=List[AdsProductGroupItemResponse])
async def list_ads_group_items(
    request: Request,
    group_id: int,
    session: AsyncSession = Depends(get_tenant_db),
):
    company_id = request.state.company["id"]
    return await run_sync_sqlmodel(
        session, lambda sync_s: AdsGroupService.list_group_items(sync_s, company_id, group_id)
    )


@router.post("/groups/{group_id}/items", response_model=AdsProductGroupItemResponse)
async def add_ads_group_item(
    request: Request,
    group_id: int,
    payload: AdsProductGroupItemCreate,
    session: AsyncSession = Depends(get_tenant_db),
):
    from app.modules.sales.ads_group_audit import add_group_item_audited_async

    await require_capability(request, session, "marketing.ads_groups_manage", allow_any_active_team=True)
    return await add_group_item_audited_async(
        request,
        session,
        company_id=request.state.company["id"],
        group_id=group_id,
        payload=payload,
        action="sales.ads_group_item_created",
    )


@router.patch("/groups/items/{item_id}", response_model=AdsProductGroupItemResponse)
async def update_ads_group_item(
    request: Request,
    item_id: int,
    payload: AdsProductGroupItemUpdate,
    session: AsyncSession = Depends(get_tenant_db),
):
    from app.modules.sales.ads_group_audit import update_group_item_audited_async

    await require_capability(request, session, "marketing.ads_groups_manage", allow_any_active_team=True)
    return await update_group_item_audited_async(
        request,
        session,
        company_id=request.state.company["id"],
        item_id=item_id,
        payload=payload,
        action="sales.ads_group_item_updated",
        fields_first=True,
    )


@router.delete("/groups/items/{item_id}")
async def delete_ads_group_item(
    request: Request,
    item_id: int,
    session: AsyncSession = Depends(get_tenant_db),
):
    from app.modules.sales.ads_group_audit import delete_group_item_audited_async

    await require_capability(request, session, "marketing.ads_groups_manage", allow_any_active_team=True)
    return await delete_group_item_audited_async(
        request,
        session,
        company_id=request.state.company["id"],
        item_id=item_id,
        action="sales.ads_group_item_deleted",
        not_found_detail="Item do grupo ADS nao encontrado",
    )


@router.get("/spend", response_model=List[AdSpendResponse])
async def list_ad_spend(
    request: Request,
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    product_sku: Optional[str] = Query(None),
    channel: Optional[str] = Query(None),
    session: AsyncSession = Depends(get_tenant_db),
):
    company_id = request.state.company["id"]
    return await run_sync_sqlmodel(
        session,
        lambda sync_s: AdsService.get_spend_list(
            sync_s, company_id, start_date, end_date, product_sku, channel
        ),
    )


@router.post("/spend/batch", response_model=List[AdSpendResponse])
async def batch_upsert_ad_spend(
    request: Request,
    payload: AdSpendBatchCreate,
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_capability(request, session, "marketing.ads_spend_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    try:
        results = await run_sync_sqlmodel(
            session,
            lambda sync_s: AdsService.upsert_batch(
                sync_s, company_id, payload.entries, commit=False
            ),
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    record_audit_event(
        session,
        company_id=company_id,
        action="sales.ad_spend_batch_upserted",
        entity_type="ad_spend",
        changes=_spend_entry_summary(payload.entries),
        **_audit_sync_context(request),
    )
    await session.commit()
    return results


@router.post("/spend/weekly", response_model=List[AdSpendResponse])
async def batch_upsert_weekly(
    request: Request,
    entry: AdSpendWeeklyCreate,
    session: AsyncSession = Depends(get_tenant_db),
):
    """
    Creates/Updates 7 daily records from a single weekly budget.
    """
    await require_capability(request, session, "marketing.ads_spend_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    try:
        results = await run_sync_sqlmodel(
            session,
            lambda sync_s: AdsService.upsert_weekly(sync_s, company_id, entry, commit=False),
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    record_audit_event(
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
    await session.commit()
    return results


@router.delete("/spend/weekly")
async def delete_weekly_spend(
    request: Request,
    product_sku: str = Query(...),
    channel: str = Query(...),
    week_start_date: str = Query(...),
    ads_group_id: Optional[int] = Query(None),
    session: AsyncSession = Depends(get_tenant_db),
):
    """
    Deletes all 7 daily records for a given SKU, channel and week.
    """
    await require_capability(request, session, "marketing.ads_spend_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    try:
        ws_date = date.fromisoformat(week_start_date)
    except ValueError:
        raise HTTPException(status_code=400, detail="Data inválida. Use YYYY-MM-DD")

    count = await run_sync_sqlmodel(
        session,
        lambda sync_s: AdsService.delete_weekly(
            sync_s,
            company_id,
            product_sku.strip(),
            channel,
            ws_date,
            ads_group_id=ads_group_id,
            commit=False,
        ),
    )
    record_audit_event(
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
    await session.commit()
    return {"ok": True, "deleted_count": count}


@router.get("/spend/weekly-grid", response_model=List[AdSpendWeeklyGrid])
async def get_ads_weekly_grid(
    request: Request,
    week_start_date: str,
    product_sku: Optional[str] = Query(None),
    session: AsyncSession = Depends(get_tenant_db),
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
    return await run_sync_sqlmodel(
        session, lambda sync_s: AdsService.get_weekly_grid(sync_s, company_id, ws_date, sku)
    )


@router.get("/spend/weekly-grid/range", response_model=List[AdSpendWeeklyGrid])
async def get_ads_weekly_grid_range(
    request: Request,
    start_date: date = Query(...),
    end_date: date = Query(...),
    product_sku: Optional[str] = Query(None),
    session: AsyncSession = Depends(get_tenant_db),
):
    """Return weekly grid rows for every week overlapping a date range."""
    if start_date > end_date:
        raise HTTPException(status_code=400, detail="start_date deve ser anterior a end_date")

    company_id = request.state.company["id"]
    sku = product_sku.strip() if product_sku else None
    return await run_sync_sqlmodel(
        session,
        lambda sync_s: AdsService.get_weekly_grid_range(
            sync_s,
            company_id,
            start_date,
            end_date,
            sku,
        ),
    )


@router.delete("/spend/{spend_id}")
async def delete_ad_spend(
    request: Request,
    spend_id: int,
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_capability(request, session, "marketing.ads_spend_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    before = await session.get(AdSpend, spend_id)
    success = await run_sync_sqlmodel(
        session, lambda sync_s: AdsService.delete_spend(sync_s, company_id, spend_id, commit=False)
    )
    if not success:
        raise HTTPException(status_code=404, detail="Registro não encontrado")
    record_audit_event(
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
    await session.commit()
    return {"ok": True}


@router.get("/dashboard", response_model=AdsDashboardKPIs)
async def get_ads_dashboard(
    request: Request,
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    session: AsyncSession = Depends(get_tenant_db),
):
    company_id = request.state.company["id"]
    sd, ed = get_default_date_range(start_date, end_date)
    return await run_sync_sqlmodel(
        session, lambda sync_s: AdsService.get_dashboard(sync_s, company_id, sd, ed)
    )


@router.get("/snapshots/daily", response_model=List[AdsDailySnapshotResponse])
async def get_ads_daily_snapshots(
    request: Request,
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    product_sku: Optional[str] = Query(None),
    channel: Optional[str] = Query(None),
    refresh: bool = Query(False),
    session: AsyncSession = Depends(get_tenant_db),
):
    company_id = request.state.company["id"]
    sd, ed = get_default_date_range(start_date, end_date)
    records = await run_sync_sqlmodel(
        session,
        lambda sync_s: AdsSnapshotService.list_daily_snapshots(
            session=sync_s,
            company_id=company_id,
            start_date=sd,
            end_date=ed,
            product_sku=product_sku,
            channel=channel,
            refresh=refresh,
            commit=False,
        ),
    )
    await session.commit()
    return records


@router.post("/reprocess/range", response_model=List[AdsDailySnapshotResponse])
async def reprocess_ads_snapshot_range(
    request: Request,
    start_date: date = Query(...),
    end_date: date = Query(...),
    product_sku: Optional[str] = Query(None),
    channel: Optional[str] = Query(None),
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_capability(request, session, "marketing.ads_reprocess", allow_any_active_team=True)
    if start_date > end_date:
        raise HTTPException(status_code=400, detail="start_date deve ser anterior ou igual a end_date")

    company_id = request.state.company["id"]
    records = await run_sync_sqlmodel(
        session,
        lambda sync_s: AdsSnapshotService.rebuild_daily_snapshots(
            session=sync_s,
            company_id=company_id,
            start_date=start_date,
            end_date=end_date,
            product_sku=product_sku,
            channel=channel,
            commit=False,
        ),
    )
    await session.commit()
    return records


@router.get("/safety-profile", response_model=List[AdsSafetyProfileResponse])
async def get_ads_safety_profiles(
    request: Request,
    window_days: int = Query(90, ge=7, le=365),
    product_sku: Optional[str] = Query(None),
    channel: Optional[str] = Query(None),
    refresh: bool = Query(False),
    end_date: Optional[date] = Query(None),
    session: AsyncSession = Depends(get_tenant_db),
):
    company_id = request.state.company["id"]
    if refresh:
        await require_capability(
            request, session, "marketing.ads_safety_manage", allow_any_active_team=True
        )
        reference_date = end_date or date.today()
        records = await run_sync_sqlmodel(
            session,
            lambda sync_s: AdsSafetyService.rebuild_profiles(
                session=sync_s,
                company_id=company_id,
                end_date=reference_date,
                window_days=window_days,
                product_sku=product_sku,
                channel=channel,
                commit=False,
            ),
        )
        await session.commit()
        return records

    return await run_sync_sqlmodel(
        session,
        lambda sync_s: AdsSafetyService.list_profiles(
            session=sync_s,
            company_id=company_id,
            window_days=window_days,
            product_sku=product_sku,
            channel=channel,
        ),
    )


@router.post("/safety-profile/rebuild", response_model=List[AdsSafetyProfileResponse])
async def rebuild_ads_safety_profiles(
    request: Request,
    end_date: Optional[date] = Query(None),
    window_days: int = Query(90, ge=7, le=365),
    product_sku: Optional[str] = Query(None),
    channel: Optional[str] = Query(None),
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_capability(
        request, session, "marketing.ads_safety_manage", allow_any_active_team=True
    )
    company_id = request.state.company["id"]
    records = await run_sync_sqlmodel(
        session,
        lambda sync_s: AdsSafetyService.rebuild_profiles(
            session=sync_s,
            company_id=company_id,
            end_date=end_date or date.today(),
            window_days=window_days,
            product_sku=product_sku,
            channel=channel,
            commit=False,
        ),
    )
    await session.commit()
    return records


@router.get("/by-product", response_model=List[AdSpendByProduct])
async def get_ads_by_product(
    request: Request,
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    session: AsyncSession = Depends(get_tenant_db),
):
    company_id = request.state.company["id"]
    start, end = get_default_date_range(start_date, end_date)
    return await run_sync_sqlmodel(
        session, lambda sync_s: AdsService.get_by_product(sync_s, company_id, start, end)
    )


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
