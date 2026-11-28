import json
from datetime import date, timedelta
from math import isfinite
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import func, select

from app.core.capability_guard import require_capability
from app.core.database import run_sync_sqlmodel
from app.core.dependencies import get_tenant_db
from app.core.time import utcnow
from app.modules.audit.service import audit_request_context, record_audit_event
from app.modules.inventory.hidden_filter import get_hidden_skus, get_non_physical_stock_skus
from app.modules.inventory.models import Inventory, ProductProfile, InventoryItemHistory
from app.modules.inventory.product_profile_service import (
    BulkVisibilityPayload,
    ProductProfileService,
)
from app.modules.inventory.schemas import (
    GlobalKPI,
    InventoryMovementCreate,
    InventoryMovementResponse,
    InventoryAnalytics,
    InventoryItem,
    ProductProfileCatalogItem,
    ProductProfileResponse,
    ProductProfileUpsert,
    ProductWeightsBatchPayload,
)
from app.modules.purchase.models import PurchaseItem, PurchaseOrder, ImportOperation
from app.modules.sales.ads_group_service import AdsGroupService
from app.modules.sales.schemas import (
    AdsProductGroupCreate,
    AdsProductGroupItemCreate,
    AdsProductGroupItemResponse,
    AdsProductGroupItemUpdate,
    AdsProductGroupResponse,
)
from app.modules.sales.analytics_service import AnalyticsService
from app.modules.sales.models import (
    Sale,
)

router = APIRouter()


def _audit_sync_context(request: Request) -> dict:
    return audit_request_context(request)


def _profile_audit_snapshot(profile: Optional[ProductProfile]) -> Optional[dict]:
    if not profile:
        return None
    return {
        "product_sku": profile.product_sku,
        "display_name": profile.display_name,
        "weight_kg": profile.weight_kg,
        "height_cm": profile.height_cm,
        "width_cm": profile.width_cm,
        "length_cm": profile.length_cm,
        "storage_cost_m2": profile.storage_cost_m2,
        "units_per_pallet": profile.units_per_pallet,
        "supplier_name": profile.supplier_name,
        "supplier_moq": profile.supplier_moq,
        "supplier_lead_time": profile.supplier_lead_time,
        "ncm": profile.ncm,
        "ean": profile.ean,
        "qc_score": profile.qc_score,
        "cost_price": profile.cost_price,
        "tax_credit": profile.tax_credit,
        "shopee_product_id": profile.shopee_product_id,
        "tiktok_product_id": profile.tiktok_product_id,
        "ml_product_id": profile.ml_product_id,
        "is_hidden": profile.is_hidden,
        "is_virtual_kit": profile.is_virtual_kit,
    }


def _group_audit_snapshot(group) -> Optional[dict]:
    from app.modules.sales.ads_group_audit import group_audit_snapshot
    return group_audit_snapshot(group, include_tiktok=False)


def _group_item_audit_snapshot(item) -> Optional[dict]:
    from app.modules.sales.ads_group_audit import group_item_audit_snapshot
    return group_item_audit_snapshot(item)


@router.get("/product-profiles/catalog", response_model=List[ProductProfileCatalogItem])
async def list_product_profile_catalog(
    request: Request,
    search: Optional[str] = Query(None),
    limit: int = Query(300, ge=1, le=2000),
    include_hidden: bool = Query(False),
    session: AsyncSession = Depends(get_tenant_db),
):
    company_id = request.state.company["id"]
    return await run_sync_sqlmodel(
        session,
        lambda sync_s: ProductProfileService.list_catalog(
            sync_s, company_id, search=search, limit=limit, include_hidden=include_hidden
        ),
    )


@router.get("/product-profiles/{product_sku}/detail", response_model=Optional[ProductProfileCatalogItem])
async def get_product_detail(
    request: Request,
    product_sku: str,
    session: AsyncSession = Depends(get_tenant_db),
):
    """
    Retorna os dados completos de um produto: inventário + perfil + grupo comercial.
    Aceita SKU numérico (material_id) ou string.
    """
    company_id = request.state.company["id"]
    detail = await run_sync_sqlmodel(
        session,
        lambda sync_s: ProductProfileService.get_product_detail(sync_s, company_id, product_sku),
    )
    if not detail:
        return None
    return detail


@router.get("/product-profiles/{product_sku}", response_model=Optional[ProductProfileResponse])
async def get_product_profile(
    request: Request,
    product_sku: str,
    session: AsyncSession = Depends(get_tenant_db),
):
    company_id = request.state.company["id"]
    profile = await run_sync_sqlmodel(
        session,
        lambda sync_s: ProductProfileService.get_profile(sync_s, company_id, product_sku),
    )
    if not profile:
        return None
    return profile


@router.get("/product-profiles/{sku}/history")
async def get_inventory_history(
    request: Request,
    sku: str,
    session: AsyncSession = Depends(get_tenant_db),
):
    company_id = request.state.company["id"]
    clean_sku = sku.strip()

    # 1. Fetch material_id for the sku
    inv_query = select(Inventory).where(Inventory.company_id == company_id)
    if clean_sku.isdigit():
        inv_query = inv_query.where(
            (func.trim(Inventory.sku) == clean_sku) | (Inventory.material_id == int(clean_sku))
        )
    else:
        inv_query = inv_query.where(func.trim(Inventory.sku) == clean_sku)

    inv_item = (await session.execute(inv_query)).scalars().first()

    if not inv_item:
        return []

    # 2. Fetch history ordered by date
    history = (
        await session.execute(
            select(InventoryItemHistory)
            .where(
                InventoryItemHistory.company_id == company_id,
                InventoryItemHistory.material_id == inv_item.material_id,
            )
            .order_by(InventoryItemHistory.snapshot_date.desc())
        )
    ).scalars().all()

    return [h.model_dump() for h in history]


@router.post(
    "/product-profiles/{product_sku}/movements",
    response_model=InventoryMovementResponse,
)
async def create_inventory_entry(
    request: Request,
    product_sku: str,
    payload: InventoryMovementCreate,
    session: AsyncSession = Depends(get_tenant_db),
):
    """Registers a manual stock entry and updates the current weighted cost."""
    await require_capability(request, session, "inventory.update", allow_any_active_team=True)
    result = await record_inventory_entry(request, product_sku, payload, session)
    await session.commit()
    AnalyticsService.clear_cache()
    return result


async def record_inventory_entry(
    request: Request,
    product_sku: str,
    payload: InventoryMovementCreate,
    session: AsyncSession,
    *,
    source_client: str = "web",
) -> InventoryMovementResponse:
    company_id = request.state.company["id"]
    clean_sku = product_sku.strip()

    inv_query = ProductProfileService.inventory_item_query(company_id, clean_sku).limit(1).with_for_update()
    item = (await session.execute(inv_query)).scalars().first()
    if not item:
        raise HTTPException(status_code=404, detail="Produto não encontrado no inventário")

    old_quantity = item.quantity or 0.0
    old_cost = item.cost_price or 0.0
    new_quantity = old_quantity + payload.quantity
    new_cost = (
        ((old_quantity * old_cost) + (payload.quantity * payload.unit_cost)) / new_quantity
        if new_quantity > 0
        else payload.unit_cost
    )
    if not isfinite(new_quantity) or not isfinite(new_cost):
        raise HTTPException(status_code=422, detail="A entrada gerou saldo ou custo inválido.")

    item.quantity = new_quantity
    item.cost_price = new_cost
    item.synced_at = utcnow()
    session.add(item)

    profile_sku = (item.sku or clean_sku).strip()
    profile = (
        await session.execute(
            select(ProductProfile).where(
                ProductProfile.company_id == company_id,
                ProductProfile.product_sku == profile_sku,
            )
        )
    ).scalars().first()
    if profile:
        profile.cost_price = new_cost
        profile.updated_at = utcnow()
        session.add(profile)

    today = date.today()
    snapshot = (
        await session.execute(
            select(InventoryItemHistory).where(
                InventoryItemHistory.company_id == company_id,
                InventoryItemHistory.material_id == item.material_id,
                InventoryItemHistory.snapshot_date == today,
            )
        )
    ).scalars().first()
    if snapshot:
        snapshot.quantity = new_quantity
        snapshot.reserved = item.reserved
        snapshot.cost_price = new_cost
        snapshot.synced_at = utcnow()
        session.add(snapshot)
    else:
        session.add(
            InventoryItemHistory(
                company_id=company_id,
                material_id=item.material_id,
                snapshot_date=today,
                quantity=new_quantity,
                reserved=item.reserved,
                cost_price=new_cost,
                synced_at=utcnow(),
            )
        )

    audit = _audit_sync_context(request)
    if source_client == "mcp":
        audit["actor_type"] = "agent"
    record_audit_event(
        session,
        company_id=company_id,
        action="inventory.stock_movement_created",
        entity_type="inventory_item",
        entity_id=item.material_id,
        entity_label_snapshot=(item.sku or clean_sku).strip(),
        changes={
            "quantity": {"before": old_quantity, "after": new_quantity},
            "cost_price": {"before": old_cost, "after": new_cost},
            "quantity_added": payload.quantity,
            "unit_cost": payload.unit_cost,
        },
        source_client=source_client,
        **audit,
    )

    return InventoryMovementResponse(
        product_sku=(item.sku or clean_sku).strip(),
        quantity_added=payload.quantity,
        quantity=new_quantity,
        cost_price=new_cost,
    )


@router.put("/product-profiles/{product_sku}", response_model=ProductProfileResponse)
async def upsert_product_profile(
    request: Request,
    product_sku: str,
    payload: ProductProfileUpsert,
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_capability(request, session, "inventory.update", allow_any_active_team=True)
    profile = await record_product_profile_update(request, product_sku, payload, session)
    await session.commit()
    return profile


async def record_product_profile_update(
    request: Request,
    product_sku: str,
    payload: ProductProfileUpsert,
    session: AsyncSession,
    *,
    source_client: str = "web",
) -> ProductProfile:
    company_id = request.state.company["id"]

    def _run_upsert(sync_s):
        before = _profile_audit_snapshot(
            ProductProfileService.get_profile(sync_s, company_id, product_sku)
        )
        profile = ProductProfileService.upsert_profile(
            sync_s, company_id, product_sku, payload, commit=False
        )
        return before, profile

    before, profile = await run_sync_sqlmodel(session, _run_upsert)
    audit = _audit_sync_context(request)
    if source_client == "mcp":
        audit["actor_type"] = "agent"
    record_audit_event(
        session,
        company_id=company_id,
        action="inventory.product_profile_updated",
        entity_type="product_profile",
        entity_id=profile.id,
        entity_label_snapshot=profile.product_sku,
        changes={
            "fields": sorted(payload.model_fields_set),
            "before": before,
            "after": _profile_audit_snapshot(profile),
        },
        source_client=source_client,
        **audit,
    )
    return profile


@router.post("/product-profiles/bulk-visibility")
async def bulk_toggle_visibility(
    request: Request,
    payload: BulkVisibilityPayload,
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_capability(
        request, session, "inventory.manage_visibility", allow_any_active_team=True
    )
    company_id = request.state.company["id"]
    count = await run_sync_sqlmodel(
        session,
        lambda sync_s: ProductProfileService.bulk_toggle_visibility(
            sync_s, company_id, payload, commit=False
        ),
    )
    clean_skus = list(dict.fromkeys(sku.strip() for sku in payload.skus if sku.strip()))
    record_audit_event(
        session,
        company_id=company_id,
        action="inventory.product_visibility_bulk_updated",
        entity_type="product_profile",
        changes={
            "is_hidden": payload.is_hidden,
            "requested_sku_count": len(clean_skus),
            "updated_count": count,
            "sku_sample": clean_skus[:25],
        },
        **_audit_sync_context(request),
    )
    await session.commit()
    return {"ok": True, "updated": count}


@router.post("/product-profiles/weights-batch")
async def bulk_update_product_weights(
    request: Request,
    payload: ProductWeightsBatchPayload,
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_capability(request, session, "inventory.update", allow_any_active_team=True)
    company_id = request.state.company["id"]
    count = await run_sync_sqlmodel(
        session,
        lambda sync_s: ProductProfileService.bulk_update_weights(
            sync_s, company_id, payload.items, commit=False
        ),
    )
    record_audit_event(
        session,
        company_id=company_id,
        action="inventory.product_weights_bulk_updated",
        entity_type="product_profile",
        changes={
            "requested_count": len(payload.items),
            "updated_count": count,
            "sku_sample": [i.product_sku.strip() for i in payload.items[:25] if i.product_sku],
        },
        **_audit_sync_context(request),
    )
    await session.commit()
    return {"ok": True, "updated": count}


@router.post("/product-profiles/sync-weights-from-erp")
async def sync_product_weights_erp(
    request: Request,
    overwrite: bool = Query(False),
    session: AsyncSession = Depends(get_tenant_db),
):
    from app.core.sync_engine import _get_company_erp_creds, sync_product_weights_from_erp

    await require_capability(request, session, "inventory.update", allow_any_active_team=True)
    company_id = request.state.company["id"]
    creds = await _get_company_erp_creds(session, company_id)
    if not creds:
        raise HTTPException(
            status_code=400,
            detail="Credenciais ERP não configuradas para esta empresa.",
        )

    summary = await sync_product_weights_from_erp(
        session, company_id, creds, overwrite=overwrite
    )
    AnalyticsService.clear_cache()
    record_audit_event(
        session,
        company_id=company_id,
        action="inventory.product_weights_erp_synced",
        entity_type="product_profile",
        changes={"overwrite": overwrite, **summary},
        **_audit_sync_context(request),
    )
    await session.commit()
    return {"ok": True, **summary}


@router.get("/product-groups", response_model=List[AdsProductGroupResponse])
async def list_product_groups(
    request: Request,
    channel: Optional[str] = Query("GLOBAL"),
    status: Optional[str] = Query("active"),
    session: AsyncSession = Depends(get_tenant_db),
):
    company_id = request.state.company["id"]
    return await run_sync_sqlmodel(
        session,
        lambda sync_s: AdsGroupService.list_groups(
            sync_s, company_id, channel=channel, status=status
        ),
    )


@router.post("/product-groups", response_model=AdsProductGroupResponse)
async def create_product_group(
    request: Request,
    payload: AdsProductGroupCreate,
    session: AsyncSession = Depends(get_tenant_db),
):
    from app.modules.sales.ads_group_audit import create_group_audited_async

    await require_capability(request, session, "inventory.groups_manage", allow_any_active_team=True)
    return await create_group_audited_async(
        request,
        session,
        company_id=request.state.company["id"],
        payload=payload,
        action="inventory.product_group_created",
        include_tiktok_snapshot=False,
    )


@router.get("/product-groups/{group_id}/items", response_model=List[AdsProductGroupItemResponse])
async def list_product_group_items(
    request: Request,
    group_id: int,
    session: AsyncSession = Depends(get_tenant_db),
):
    company_id = request.state.company["id"]
    return await run_sync_sqlmodel(
        session, lambda sync_s: AdsGroupService.list_group_items(sync_s, company_id, group_id)
    )


@router.post("/product-groups/{group_id}/items", response_model=AdsProductGroupItemResponse)
async def add_product_group_item(
    request: Request,
    group_id: int,
    payload: AdsProductGroupItemCreate,
    session: AsyncSession = Depends(get_tenant_db),
):
    from app.modules.sales.ads_group_audit import add_group_item_audited_async

    await require_capability(request, session, "inventory.groups_manage", allow_any_active_team=True)
    return await add_group_item_audited_async(
        request,
        session,
        company_id=request.state.company["id"],
        group_id=group_id,
        payload=payload,
        action="inventory.product_group_item_created",
    )


@router.patch("/product-groups/items/{item_id}", response_model=AdsProductGroupItemResponse)
async def update_product_group_item(
    request: Request,
    item_id: int,
    payload: AdsProductGroupItemUpdate,
    session: AsyncSession = Depends(get_tenant_db),
):
    from app.modules.sales.ads_group_audit import update_group_item_audited_async

    await require_capability(request, session, "inventory.groups_manage", allow_any_active_team=True)
    return await update_group_item_audited_async(
        request,
        session,
        company_id=request.state.company["id"],
        item_id=item_id,
        payload=payload,
        action="inventory.product_group_item_updated",
        fields_first=False,
    )


@router.delete("/product-groups/items/{item_id}")
async def delete_product_group_item(
    request: Request,
    item_id: int,
    session: AsyncSession = Depends(get_tenant_db),
):
    from app.modules.sales.ads_group_audit import delete_group_item_audited_async

    await require_capability(request, session, "inventory.groups_manage", allow_any_active_team=True)
    return await delete_group_item_audited_async(
        request,
        session,
        company_id=request.state.company["id"],
        item_id=item_id,
        action="inventory.product_group_item_deleted",
        not_found_detail="Item do grupo nao encontrado",
    )


@router.delete("/product-groups/{group_id}")
async def delete_product_group(
    request: Request,
    group_id: int,
    session: AsyncSession = Depends(get_tenant_db),
):
    from app.modules.sales.ads_group_audit import delete_group_audited_async

    await require_capability(request, session, "inventory.groups_manage", allow_any_active_team=True)
    return await delete_group_audited_async(
        request,
        session,
        company_id=request.state.company["id"],
        group_id=group_id,
        action="inventory.product_group_deleted",
        not_found_detail="Grupo (campanha) nao encontrado",
        include_tiktok_snapshot=False,
    )


@router.get("/analytics", response_model=InventoryAnalytics)
async def get_inventory_analytics(
    request: Request, session: AsyncSession = Depends(get_tenant_db)
):
    """
    Calculates advanced retail analytics (GMROI, Sell-Through, etc.).
    """
    company_id = request.state.company["id"]

    end_date = date.today()
    start_date = end_date - timedelta(days=30)

    # Simple cache check
    cache_key = f"inv_analytics_{company_id}_{start_date}_{end_date}"

    cached_data = AnalyticsService._get_cached(cache_key)
    if cached_data is not None:
        return cached_data

    # 1. Global Sales Metics (for GMROI)
    # Fast aggregation via SQL
    sales_totals = (
        await session.execute(
            select(func.sum(Sale.total_value), func.sum(Sale.total_cost)).where(
                Sale.company_id == company_id, Sale.issue_date >= start_date
            )
        )
    ).first()

    total_revenue = sales_totals[0] or 0.0
    total_cogs = sales_totals[1] or 0.0

    # 2. Inventory Valuation (exclude hidden parts and virtual kits to avoid double-counting)
    non_physical_skus = await run_sync_sqlmodel(
        session, lambda sync_s: get_non_physical_stock_skus(sync_s, company_id)
    )
    inv_totals_query = select(
        func.sum(Inventory.quantity),
        func.sum(Inventory.quantity * Inventory.cost_price),
    ).where(Inventory.company_id == company_id)
    if non_physical_skus:
        inv_totals_query = inv_totals_query.where(
            func.trim(Inventory.sku).not_in(list(non_physical_skus))
        )
    inv_totals = (await session.execute(inv_totals_query)).first()

    total_stock_units = inv_totals[0] or 0.0
    total_stock_cost = inv_totals[1] or 0.0

    # --- METRIC 1: GMROI ---
    # Formula: (Annualized Revenue - COGS) / Avg Inventory Cost
    # We use current inventory cost as proxy for avg
    gross_margin_30d = total_revenue - total_cogs
    annualized_gross_margin = gross_margin_30d * 12

    gmroi_val = 0.0
    if total_stock_cost > 0:
        gmroi_val = annualized_gross_margin / total_stock_cost

    gmroi_status = "neutral"
    if gmroi_val > 2.5:
        gmroi_status = "good"
    elif gmroi_val < 1.0:
        gmroi_status = "bad"

    # 3. Product-Level Analysis (Aging, Sell-Through, Opportunity)
    # Need item-level sales velocity
    raw_sales = await run_sync_sqlmodel(
        session,
        lambda sync_s: AnalyticsService.get_raw_sales_data(sync_s, start_date, end_date, company_id),
    )

    sales_velocity = {}  # code -> qty
    item_revenue = {}   # code -> revenue (estimated)

    total_units_sold = 0.0

    for row in raw_sales:
        try:
            # row: (issue_date, items_json)
            items = json.loads(row[1]) if isinstance(row[1], str) else row[1]
            if not items:
                continue

            for item in items:
                qty = float(item.get("quantity") or 0)
                price = float(item.get("price") or 0)
                total_units_sold += qty

                code = item.get("code")
                if code:
                    try:
                        code_int = int(code)
                        sales_velocity[code_int] = sales_velocity.get(code_int, 0) + qty
                        item_revenue[code_int] = item_revenue.get(code_int, 0) + (qty * price)
                    except (TypeError, ValueError):
                        pass
        except (TypeError, ValueError, KeyError):
            continue

    # --- METRIC 2: Sell-Through Rate ---
    # Units Sold / (Units Sold + Current Stock)
    sell_through_val = 0.0
    beginning_inv = total_units_sold + total_stock_units
    if beginning_inv > 0:
        sell_through_val = (total_units_sold / beginning_inv) * 100

    sell_through_status = "neutral"
    if sell_through_val > 70:
        sell_through_status = "good"  # High turnover
    elif sell_through_val < 30:
        sell_through_status = "bad"  # Overstock

    # --- METRIC 3 & 4: Aging & Opportunity Cost ---
    aging_breakdown = {
        "0-30d": 0.0,
        "31-90d": 0.0,
        "91-180d": 0.0,
        "180d+": 0.0,
    }
    opportunity_cost = 0.0

    # Fetch all inventory items to classify
    all_inventory = (
        await session.execute(select(Inventory).where(Inventory.company_id == company_id))
    ).scalars().all()

    for item in all_inventory:
        if (item.sku or "").strip() in non_physical_skus:
            continue
        # Calculate Days of Inventory (DOI)
        monthly_sales = sales_velocity.get(item.material_id, 0)
        daily_sales = monthly_sales / 30.0

        stock_val = item.quantity * item.cost_price

        # Aging Logic
        if daily_sales > 0:
            doi = item.quantity / daily_sales
        else:
            doi = 999  # Infinite/Dead stock

        if doi <= 30:
            aging_breakdown["0-30d"] += stock_val
        elif doi <= 90:
            aging_breakdown["31-90d"] += stock_val
        elif doi <= 180:
            aging_breakdown["91-180d"] += stock_val
        else:
            aging_breakdown["180d+"] += stock_val

        # Opportunity Cost Logic (Stockout)
        if item.quantity <= 0 and monthly_sales > 0:
            # It's selling but we have 0.
            # Estimate 7 days of lost sales
            avg_price = 0
            if monthly_sales > 0:
                avg_price = item_revenue.get(item.material_id, 0) / monthly_sales

            # If we don't have price from sales, use cost * 1.5 (markup estimate)
            if avg_price == 0:
                avg_price = item.cost_price * 1.5

            lost_rev = (daily_sales * avg_price) * 7  # 7 days estimate
            opportunity_cost += lost_rev

    # --- METRIC 5: Stock Coverage (Global Average) ---
    global_coverage = 0.0
    total_daily_sales = total_units_sold / 30.0
    if total_daily_sales > 0:
        global_coverage = total_stock_units / total_daily_sales

    result = InventoryAnalytics(
        gmroi=GlobalKPI(value=round(gmroi_val, 2), unit="x", status=gmroi_status),
        sell_through_rate=GlobalKPI(
            value=round(sell_through_val, 1), unit="%", status=sell_through_status
        ),
        opportunity_cost=round(opportunity_cost, 2),
        aging_breakdown={k: round(v, 2) for k, v in aging_breakdown.items()},
        total_invested=round(total_stock_cost, 2),
        stock_coverage=round(global_coverage, 2),
    )

    AnalyticsService._set_cached(cache_key, result)
    return result


@router.get("/", response_model=List[InventoryItem])
async def get_inventory(
    request: Request,
    limit: int = Query(
        default=100, ge=1, le=2000, description="Limite de registros a retornar"
    ),
    session: AsyncSession = Depends(get_tenant_db),
):

    """
    Retorna o estoque atual lido do CACHE LOCAL (Sincronizado).
    Filtra automaticamente produtos marcados como ocultos.
    
    - **limit**: Quantidade máxima de itens (1-2000)
    
    Retorna produtos do inventário ordenados por quantidade (maior primeiro),
    incluindo itens zerados para permitir identificar rupturas.
    """
    company_id = request.state.company["id"]
    hidden_skus = await run_sync_sqlmodel(
        session, lambda sync_s: get_hidden_skus(sync_s, company_id)
    )
    # Query local database instead of ERP
    query = select(Inventory).where(Inventory.company_id == company_id)
    if hidden_skus:
        query = query.where(func.trim(Inventory.sku).not_in(list(hidden_skus)))
    query = query.order_by(Inventory.quantity.desc()).limit(limit)
    results = (await session.execute(query)).scalars().all()

    # Load product profiles for these items to override cost_price if manually set
    skus = [item.sku.strip() for item in results if item.sku]
    profiles = []
    if skus:
        profiles = (
            await session.execute(
                select(ProductProfile).where(
                    ProductProfile.company_id == company_id,
                    func.trim(ProductProfile.product_sku).in_(skus),
                )
            )
        ).scalars().all()
    profiles_by_sku = {p.product_sku.strip(): p for p in profiles}

    # Enrich with Sales Data (Last 30 days)
    # This allows checking "Dead Stock" vs "Active Stock"
    end_date = date.today()
    start_date = end_date - timedelta(days=30)

    # We use the analytics service to get cached sales
    # OPTIMIZATION: Use raw data fetch to avoid ORM overhead for 14k+ rows
    raw_sales_rows = await run_sync_sqlmodel(
        session,
        lambda sync_s: AnalyticsService.get_raw_sales_data(sync_s, start_date, end_date, company_id),
    )

    
    # Aggregate sales quantity by product Material ID (Code) and Name
    sales_map_by_id = {}
    sales_map_by_name = {}
    revenue_map_by_id = {}
    revenue_map_by_name = {}
    
    # Initialize trend maps
    trend_map_by_id = {}
    trend_map_by_name = {}
    
    # Maps for exact string SKU
    sales_map_by_sku = {}
    revenue_map_by_sku = {}
    trend_map_by_sku = {}
    
    for row in raw_sales_rows:
        try:
            # row is tuple: (issue_date, items_json)
            # SQLAlchemy returns date as string or object depending on driver? 
            # In SQLite with raw SQL, it might be string. Let's handle both.
            r_date = row[0]
            r_items = row[1]
            
            if isinstance(r_date, str):
                # Simple parse YYYY-MM-DD
                try:
                    sale_date = date.fromisoformat(r_date)
                except ValueError:
                    continue
            else:
                sale_date = r_date

            items = json.loads(r_items) if isinstance(r_items, str) else r_items
            if not items: continue
            
            for item in items:
                qty = float(item.get("quantity") or 0)
                revenue = float(item.get("total") or 0) or (float(item.get("price") or 0) * qty)
                
                # 1. Match by ID (Code) - Preferred
                code = item.get("code")
                if code:
                    try:
                        code_int = int(code)
                        sales_map_by_id[code_int] = sales_map_by_id.get(code_int, 0) + qty
                        revenue_map_by_id[code_int] = revenue_map_by_id.get(code_int, 0.0) + revenue
                        
                        if code_int not in trend_map_by_id:
                            trend_map_by_id[code_int] = {}
                        trend_map_by_id[code_int][sale_date] = trend_map_by_id[code_int].get(sale_date, 0) + qty
                    except (TypeError, ValueError):
                        pass
                    
                    # Always match by exact string SKU as well
                    sku_str = str(code).strip()
                    sales_map_by_sku[sku_str] = sales_map_by_sku.get(sku_str, 0) + qty
                    revenue_map_by_sku[sku_str] = revenue_map_by_sku.get(sku_str, 0.0) + revenue
                    
                    if sku_str not in trend_map_by_sku:
                        trend_map_by_sku[sku_str] = {}
                    trend_map_by_sku[sku_str][sale_date] = trend_map_by_sku[sku_str].get(sale_date, 0) + qty

                # 2. Match by Name - Fallback
                name = (item.get("name") or "").strip().upper()
                if name:
                    sales_map_by_name[name] = sales_map_by_name.get(name, 0) + qty
                    revenue_map_by_name[name] = revenue_map_by_name.get(name, 0.0) + revenue
                    
                    if name not in trend_map_by_name:
                        trend_map_by_name[name] = {}
                    trend_map_by_name[name][sale_date] = trend_map_by_name[name].get(sale_date, 0) + qty
        except (TypeError, ValueError, KeyError):
            continue

    # Prepare date range for trend (last 30 days)
    date_range = [start_date + timedelta(days=x) for x in range((end_date - start_date).days + 1)]

    # Fetch Transit quantities
    transit_map_by_sku = {}
    transit_rows = (
        await session.execute(
            select(PurchaseItem.product_sku, func.sum(PurchaseItem.quantity))
            .join(PurchaseOrder, PurchaseOrder.id == PurchaseItem.order_id)
            .join(ImportOperation, ImportOperation.id == PurchaseOrder.operation_id)
            .where(
                PurchaseItem.company_id == company_id,
                PurchaseItem.product_sku != None,  # noqa: E711
                PurchaseOrder.status != "entregue",
                ImportOperation.status != "archived",
            )
            .group_by(PurchaseItem.product_sku)
        )
    ).all()
    
    for row in transit_rows:
        if row[0]:
            transit_map_by_sku[str(row[0]).strip()] = float(row[1])

    inventory_items = []
    for item in results:
        # Skip hidden products
        item_sku = (item.sku or "").strip()
        if item_sku and item_sku in hidden_skus:
            continue
            
        profile = profiles_by_sku.get(item_sku)
        effective_cost_price = profile.cost_price if profile and profile.cost_price is not None else item.cost_price

        # Strategy: Try ID first, then exact SKU, then Name
        sales_qty = 0
        sales_rev = 0.0
        product_trend_map = {}

        if item.material_id in sales_map_by_id:
            sales_qty = sales_map_by_id[item.material_id]
            sales_rev = revenue_map_by_id.get(item.material_id, 0.0)
            product_trend_map = trend_map_by_id.get(item.material_id, {})
        elif item_sku in sales_map_by_sku:
            sales_qty = sales_map_by_sku[item_sku]
            sales_rev = revenue_map_by_sku.get(item_sku, 0.0)
            product_trend_map = trend_map_by_sku.get(item_sku, {})
        else:
            # Fallback to Name
            product_name_key = (item.product_name or "").strip().upper()
            sales_qty = sales_map_by_name.get(product_name_key, 0)
            sales_rev = revenue_map_by_name.get(product_name_key, 0.0)
            product_trend_map = trend_map_by_name.get(product_name_key, {})
        
        # Build Trend List (ordered by date)
        trend_list = []
        for d in date_range:
            trend_list.append(product_trend_map.get(d, 0.0))
        
        inventory_items.append(InventoryItem(
            material_id=item.material_id,
            product_name=item.product_name,
            sku=(item.sku or "").strip(),
            barcode=item.barcode,
            quantity=item.quantity,
            reserved=item.reserved,
            cost_price=effective_cost_price,
            sales_period=sales_qty,
            sales_revenue=sales_rev,
            transit_qty=transit_map_by_sku.get(item_sku, 0.0),
            trend=trend_list
        ))
        
    return inventory_items
