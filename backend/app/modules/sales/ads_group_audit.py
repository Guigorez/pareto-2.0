"""Shared CRUD + audit helpers for AdsProductGroup routes in inventory and ads routers."""

from __future__ import annotations

from typing import Optional

from fastapi import HTTPException, Request

from app.modules.audit.service import audit_request_context
from app.modules.sales.ads_group_service import AdsGroupService
from app.modules.sales.models import AdsProductGroup, AdsProductGroupItem
from app.modules.sales.schemas import (
    AdsProductGroupCreate,
    AdsProductGroupItemCreate,
    AdsProductGroupItemUpdate,
    AdsProductGroupUpdate,
)


def group_audit_snapshot(group: Optional[AdsProductGroup], *, include_tiktok: bool = True) -> Optional[dict]:
    if not group:
        return None
    snapshot = {
        "code": group.code,
        "name": group.name,
        "channel": group.channel,
        "marketplace": group.marketplace,
        "allocation_rule": group.allocation_rule,
        "status": group.status,
        "shopee_product_id": group.shopee_product_id,
    }
    if include_tiktok:
        snapshot["tiktok_product_id"] = group.tiktok_product_id
        snapshot["ml_product_id"] = group.ml_product_id
    return snapshot


def group_item_audit_snapshot(item: Optional[AdsProductGroupItem]) -> Optional[dict]:
    if not item:
        return None
    return {
        "group_id": item.group_id,
        "product_sku": item.product_sku,
        "allocation_weight": item.allocation_weight,
        "is_primary": item.is_primary,
    }


async def create_group_audited_async(
    request: Request,
    session,
    *,
    company_id: int,
    payload: AdsProductGroupCreate,
    action: str,
    include_tiktok_snapshot: bool = True,
) -> AdsProductGroup:
    from app.core.database import run_sync_sqlmodel
    from app.modules.audit.service import record_audit_event

    try:
        group = await run_sync_sqlmodel(
            session,
            lambda sync_s: AdsGroupService.create_group(sync_s, company_id, payload, commit=False),
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    record_audit_event(
        session,
        company_id=company_id,
        action=action,
        entity_type="ads_product_group",
        entity_id=group.id,
        entity_label_snapshot=group.code,
        changes={"after": group_audit_snapshot(group, include_tiktok=include_tiktok_snapshot)},
        **audit_request_context(request),
    )
    await session.commit()
    return group


async def update_group_audited_async(
    request: Request,
    session,
    *,
    company_id: int,
    group_id: int,
    payload: AdsProductGroupUpdate,
    action: str,
    include_tiktok_snapshot: bool = True,
) -> AdsProductGroup:
    from app.core.database import run_sync_sqlmodel
    from app.modules.audit.service import record_audit_event

    before_obj = await session.get(AdsProductGroup, group_id)
    before = group_audit_snapshot(before_obj, include_tiktok=include_tiktok_snapshot)
    try:
        group = await run_sync_sqlmodel(
            session,
            lambda sync_s: AdsGroupService.update_group(
                sync_s, company_id, group_id, payload, commit=False
            ),
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    record_audit_event(
        session,
        company_id=company_id,
        action=action,
        entity_type="ads_product_group",
        entity_id=group.id,
        entity_label_snapshot=group.code,
        changes={
            "fields": sorted(payload.model_fields_set),
            "before": before,
            "after": group_audit_snapshot(group, include_tiktok=include_tiktok_snapshot),
        },
        **audit_request_context(request),
    )
    await session.commit()
    return group


async def delete_group_audited_async(
    request: Request,
    session,
    *,
    company_id: int,
    group_id: int,
    action: str,
    not_found_detail: str,
    include_tiktok_snapshot: bool = True,
) -> dict[str, bool]:
    from app.core.database import run_sync_sqlmodel
    from app.modules.audit.service import record_audit_event

    before_obj = await session.get(AdsProductGroup, group_id)
    before = group_audit_snapshot(before_obj, include_tiktok=include_tiktok_snapshot)
    deleted = await run_sync_sqlmodel(
        session,
        lambda sync_s: AdsGroupService.delete_group(sync_s, company_id, group_id, commit=False),
    )
    if not deleted:
        raise HTTPException(status_code=404, detail=not_found_detail)
    record_audit_event(
        session,
        company_id=company_id,
        action=action,
        entity_type="ads_product_group",
        entity_id=group_id,
        entity_label_snapshot=before_obj.code if before_obj else None,
        changes={"before": before},
        **audit_request_context(request),
    )
    await session.commit()
    return {"ok": True}


async def add_group_item_audited_async(
    request: Request,
    session,
    *,
    company_id: int,
    group_id: int,
    payload: AdsProductGroupItemCreate,
    action: str,
) -> AdsProductGroupItem:
    from app.core.database import run_sync_sqlmodel
    from app.modules.audit.service import record_audit_event

    try:
        item = await run_sync_sqlmodel(
            session,
            lambda sync_s: AdsGroupService.add_group_item(
                sync_s, company_id, group_id, payload, commit=False
            ),
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    record_audit_event(
        session,
        company_id=company_id,
        action=action,
        entity_type="ads_product_group_item",
        entity_id=item.id,
        entity_label_snapshot=item.product_sku,
        changes={"after": group_item_audit_snapshot(item)},
        **audit_request_context(request),
    )
    await session.commit()
    return item


async def update_group_item_audited_async(
    request: Request,
    session,
    *,
    company_id: int,
    item_id: int,
    payload: AdsProductGroupItemUpdate,
    action: str,
    fields_first: bool = False,
) -> AdsProductGroupItem:
    from app.core.database import run_sync_sqlmodel
    from app.modules.audit.service import record_audit_event

    before = group_item_audit_snapshot(await session.get(AdsProductGroupItem, item_id))
    try:
        item = await run_sync_sqlmodel(
            session,
            lambda sync_s: AdsGroupService.update_group_item(
                sync_s, company_id, item_id, payload, commit=False
            ),
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    after = group_item_audit_snapshot(item)
    changes = (
        {"fields": sorted(payload.model_fields_set), "before": before, "after": after}
        if fields_first
        else {"before": before, "after": after, "fields": sorted(payload.model_fields_set)}
    )
    record_audit_event(
        session,
        company_id=company_id,
        action=action,
        entity_type="ads_product_group_item",
        entity_id=item.id,
        entity_label_snapshot=item.product_sku,
        changes=changes,
        **audit_request_context(request),
    )
    await session.commit()
    return item


async def delete_group_item_audited_async(
    request: Request,
    session,
    *,
    company_id: int,
    item_id: int,
    action: str,
    not_found_detail: str,
) -> dict[str, bool]:
    from app.core.database import run_sync_sqlmodel
    from app.modules.audit.service import record_audit_event

    before = await session.get(AdsProductGroupItem, item_id)
    deleted = await run_sync_sqlmodel(
        session,
        lambda sync_s: AdsGroupService.delete_group_item(sync_s, company_id, item_id, commit=False),
    )
    if not deleted:
        raise HTTPException(status_code=404, detail=not_found_detail)
    record_audit_event(
        session,
        company_id=company_id,
        action=action,
        entity_type="ads_product_group_item",
        entity_id=item_id,
        entity_label_snapshot=before.product_sku if before else None,
        changes={"before": group_item_audit_snapshot(before)},
        **audit_request_context(request),
    )
    await session.commit()
    return {"ok": True}
