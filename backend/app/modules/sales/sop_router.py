from fastapi import APIRouter, Depends, Query, Request, HTTPException
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select, func, or_, and_
from typing import List, Optional
from pydantic import BaseModel

from app.core.capability_guard import require_capability
from app.core.database import run_sync_sqlmodel
from app.core.dependencies import get_tenant_db
from app.core.time import utcnow
from app.modules.audit.service import audit_request_context, record_audit_event
from app.modules.sales.models import SOPTarget, SOPSheet, SOPSheetProduct
from app.modules.inventory.models import Inventory, ProductProfile
from app.modules.sales.schemas import (
    SOPSheetCreate, SOPSheetUpdate, SOPSheetResponse,
    SOPSheetProductCreate, SOPSheetProductResponse
)

router = APIRouter(prefix="/sop", tags=["S&OP"])


def _audit_sync_context(request: Request) -> dict:
    return audit_request_context(request)


def _sheet_audit_snapshot(sheet: Optional[SOPSheet]) -> Optional[dict]:
    if not sheet:
        return None
    return {
        "name": sheet.name,
        "start_year": sheet.start_year,
        "start_month": sheet.start_month,
        "end_year": sheet.end_year,
        "end_month": sheet.end_month,
        "display_order": sheet.display_order,
    }


def _sheet_product_audit_snapshot(product: Optional[SOPSheetProduct]) -> Optional[dict]:
    if not product:
        return None
    return {
        "sheet_id": product.sheet_id,
        "material_id": product.material_id,
        "display_order": product.display_order,
    }

# --- CRUD de Abas (SOPSheet) ---


@router.get("/sheets", response_model=List[SOPSheetResponse])
async def list_sheets(request: Request, session: AsyncSession = Depends(get_tenant_db)):
    company_id = request.state.company["id"]
    sheets = (
        await session.execute(
            select(SOPSheet)
            .where(SOPSheet.company_id == company_id)
            .order_by(SOPSheet.display_order)
        )
    ).scalars().all()
    return sheets


@router.post("/sheets", response_model=SOPSheetResponse)
async def create_sheet(
    request: Request, data: SOPSheetCreate, session: AsyncSession = Depends(get_tenant_db)
):
    await require_capability(request, session, "sales.sop_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    # get max display_order
    max_order = (
        await session.execute(
            select(func.max(SOPSheet.display_order)).where(SOPSheet.company_id == company_id)
        )
    ).scalars().first() or 0

    sheet = SOPSheet(
        company_id=company_id,
        name=data.name,
        start_year=data.start_year,
        start_month=data.start_month,
        end_year=data.end_year,
        end_month=data.end_month,
        display_order=max_order + 1,
    )
    session.add(sheet)
    await session.flush()
    record_audit_event(
        session,
        company_id=company_id,
        action="sales.sop_sheet_created",
        entity_type="sop_sheet",
        entity_id=sheet.id,
        entity_label_snapshot=sheet.name,
        changes={"after": _sheet_audit_snapshot(sheet)},
        **_audit_sync_context(request),
    )
    await session.commit()
    await session.refresh(sheet)
    return sheet


@router.put("/sheets/{sheet_id}", response_model=SOPSheetResponse)
async def update_sheet(
    request: Request,
    sheet_id: int,
    data: SOPSheetUpdate,
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_capability(request, session, "sales.sop_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    sheet = (
        await session.execute(
            select(SOPSheet).where(SOPSheet.id == sheet_id, SOPSheet.company_id == company_id)
        )
    ).scalars().first()
    if not sheet:
        raise HTTPException(status_code=404, detail="Sheet not found")

    before = _sheet_audit_snapshot(sheet)

    if data.name is not None:
        sheet.name = data.name
    if data.start_year is not None:
        sheet.start_year = data.start_year
    if data.start_month is not None:
        sheet.start_month = data.start_month
    if data.end_year is not None:
        sheet.end_year = data.end_year
    if data.end_month is not None:
        sheet.end_month = data.end_month
    if data.display_order is not None:
        sheet.display_order = data.display_order

    sheet.updated_at = utcnow()
    session.add(sheet)
    record_audit_event(
        session,
        company_id=company_id,
        action="sales.sop_sheet_updated",
        entity_type="sop_sheet",
        entity_id=sheet.id,
        entity_label_snapshot=sheet.name,
        changes={
            "fields": sorted(data.model_fields_set),
            "before": before,
            "after": _sheet_audit_snapshot(sheet),
        },
        **_audit_sync_context(request),
    )
    await session.commit()
    await session.refresh(sheet)
    return sheet


@router.delete("/sheets/{sheet_id}")
async def delete_sheet(
    request: Request, sheet_id: int, session: AsyncSession = Depends(get_tenant_db)
):
    await require_capability(request, session, "sales.sop_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    sheet = (
        await session.execute(
            select(SOPSheet).where(SOPSheet.id == sheet_id, SOPSheet.company_id == company_id)
        )
    ).scalars().first()
    if not sheet:
        raise HTTPException(status_code=404, detail="Sheet not found")

    before = _sheet_audit_snapshot(sheet)

    await session.execute(delete(SOPSheetProduct).where(SOPSheetProduct.sheet_id == sheet.id))
    await session.delete(sheet)
    record_audit_event(
        session,
        company_id=company_id,
        action="sales.sop_sheet_deleted",
        entity_type="sop_sheet",
        entity_id=sheet_id,
        entity_label_snapshot=sheet.name,
        changes={"before": before},
        **_audit_sync_context(request),
    )
    await session.commit()
    return {"status": "ok"}


# --- Gestão de Produtos na Aba (SOPSheetProduct) ---


@router.get("/sheets/{sheet_id}/products", response_model=List[SOPSheetProductResponse])
async def list_sheet_products(
    request: Request, sheet_id: int, session: AsyncSession = Depends(get_tenant_db)
):
    company_id = request.state.company["id"]
    sheet = (
        await session.execute(
            select(SOPSheet).where(SOPSheet.id == sheet_id, SOPSheet.company_id == company_id)
        )
    ).scalars().first()
    if not sheet:
        raise HTTPException(status_code=404, detail="Sheet not found")

    products = (
        await session.execute(
            select(SOPSheetProduct)
            .where(SOPSheetProduct.sheet_id == sheet_id)
            .order_by(SOPSheetProduct.display_order)
        )
    ).scalars().all()
    return products


@router.post("/sheets/{sheet_id}/products", response_model=SOPSheetProductResponse)
async def add_product_to_sheet(
    request: Request,
    sheet_id: int,
    data: SOPSheetProductCreate,
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_capability(request, session, "sales.sop_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    sheet = (
        await session.execute(
            select(SOPSheet).where(SOPSheet.id == sheet_id, SOPSheet.company_id == company_id)
        )
    ).scalars().first()
    if not sheet:
        raise HTTPException(status_code=404, detail="Sheet not found")

    # check if already exists
    existing = (
        await session.execute(
            select(SOPSheetProduct).where(
                SOPSheetProduct.sheet_id == sheet_id,
                SOPSheetProduct.material_id == data.material_id,
            )
        )
    ).scalars().first()
    if existing:
        return existing

    max_order = (
        await session.execute(
            select(func.max(SOPSheetProduct.display_order)).where(
                SOPSheetProduct.sheet_id == sheet_id
            )
        )
    ).scalars().first() or 0

    sp = SOPSheetProduct(
        sheet_id=sheet_id,
        material_id=data.material_id,
        display_order=max_order + 1,
    )
    session.add(sp)
    await session.flush()
    record_audit_event(
        session,
        company_id=company_id,
        action="sales.sop_sheet_product_added",
        entity_type="sop_sheet_product",
        entity_id=sp.id,
        entity_label_snapshot=str(data.material_id),
        changes={"after": _sheet_product_audit_snapshot(sp)},
        **_audit_sync_context(request),
    )
    await session.commit()
    await session.refresh(sp)
    return sp


@router.delete("/sheets/{sheet_id}/products/{material_id}")
async def remove_product_from_sheet(
    request: Request,
    sheet_id: int,
    material_id: int,
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_capability(request, session, "sales.sop_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    sheet = (
        await session.execute(
            select(SOPSheet).where(SOPSheet.id == sheet_id, SOPSheet.company_id == company_id)
        )
    ).scalars().first()
    if not sheet:
        raise HTTPException(status_code=404, detail="Sheet not found")

    sp = (
        await session.execute(
            select(SOPSheetProduct).where(
                SOPSheetProduct.sheet_id == sheet_id, SOPSheetProduct.material_id == material_id
            )
        )
    ).scalars().first()
    if sp:
        before = _sheet_product_audit_snapshot(sp)
        await session.delete(sp)
        record_audit_event(
            session,
            company_id=company_id,
            action="sales.sop_sheet_product_removed",
            entity_type="sop_sheet_product",
            entity_id=sp.id,
            entity_label_snapshot=str(material_id),
            changes={"before": before},
            **_audit_sync_context(request),
        )
        await session.commit()
    return {"status": "ok"}


class SOPReorderProductsRequest(BaseModel):
    material_ids: List[int]


class SOPMoveProductRequest(BaseModel):
    target_sheet_id: int


@router.put("/sheets/{sheet_id}/products/reorder")
async def reorder_products_in_sheet(
    request: Request,
    sheet_id: int,
    data: SOPReorderProductsRequest,
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_capability(request, session, "sales.sop_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    sheet = (
        await session.execute(
            select(SOPSheet).where(SOPSheet.id == sheet_id, SOPSheet.company_id == company_id)
        )
    ).scalars().first()
    if not sheet:
        raise HTTPException(status_code=404, detail="Sheet not found")

    products = (
        await session.execute(
            select(SOPSheetProduct).where(
                SOPSheetProduct.sheet_id == sheet_id,
                SOPSheetProduct.material_id.in_(data.material_ids),
            )
        )
    ).scalars().all()
    prod_map = {sp.material_id: sp for sp in products}
    changed = 0
    for index, mat_id in enumerate(data.material_ids):
        sp = prod_map.get(mat_id)
        if sp:
            sp.display_order = index
            session.add(sp)
            changed += 1
    record_audit_event(
        session,
        company_id=company_id,
        action="sales.sop_sheet_products_reordered",
        entity_type="sop_sheet",
        entity_id=sheet_id,
        changes={"material_count": len(data.material_ids), "updated_count": changed},
        **_audit_sync_context(request),
    )
    await session.commit()
    return {"status": "ok"}


@router.put("/sheets/{sheet_id}/products/{material_id}/move")
async def move_product_to_another_sheet(
    request: Request,
    sheet_id: int,
    material_id: int,
    data: SOPMoveProductRequest,
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_capability(request, session, "sales.sop_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    source_sheet = (
        await session.execute(
            select(SOPSheet).where(SOPSheet.id == sheet_id, SOPSheet.company_id == company_id)
        )
    ).scalars().first()
    target_sheet = (
        await session.execute(
            select(SOPSheet).where(
                SOPSheet.id == data.target_sheet_id, SOPSheet.company_id == company_id
            )
        )
    ).scalars().first()

    if not source_sheet or not target_sheet:
        raise HTTPException(status_code=404, detail="Sheet not found")

    sp = (
        await session.execute(
            select(SOPSheetProduct).where(
                SOPSheetProduct.sheet_id == sheet_id, SOPSheetProduct.material_id == material_id
            )
        )
    ).scalars().first()
    if not sp:
        raise HTTPException(status_code=404, detail="Product not found in current sheet")

    before = _sheet_product_audit_snapshot(sp)
    existing_in_target = (
        await session.execute(
            select(SOPSheetProduct).where(
                SOPSheetProduct.sheet_id == data.target_sheet_id,
                SOPSheetProduct.material_id == material_id,
            )
        )
    ).scalars().first()
    if existing_in_target:
        await session.delete(sp)
    else:
        max_order = (
            await session.execute(
                select(func.max(SOPSheetProduct.display_order)).where(
                    SOPSheetProduct.sheet_id == data.target_sheet_id
                )
            )
        ).scalars().first() or 0
        sp.sheet_id = data.target_sheet_id
        sp.display_order = max_order + 1
        session.add(sp)

    record_audit_event(
        session,
        company_id=company_id,
        action="sales.sop_sheet_product_moved",
        entity_type="sop_sheet_product",
        entity_id=sp.id,
        entity_label_snapshot=str(material_id),
        changes={
            "before": before,
            "source_sheet_id": sheet_id,
            "target_sheet_id": data.target_sheet_id,
            "removed_as_duplicate": bool(existing_in_target),
        },
        **_audit_sync_context(request),
    )
    await session.commit()
    return {"status": "ok"}


class AvailableProductResponse(BaseModel):
    material_id: int
    product_name: str
    sku: Optional[str] = None
    barcode: Optional[str] = None


@router.get("/available-products", response_model=List[AvailableProductResponse])
async def get_available_products(
    request: Request, sheet_id: int, session: AsyncSession = Depends(get_tenant_db)
):
    """Lista produtos do inventário que NÃO estão na aba informada, e não estão ocultos no ProductProfile."""
    company_id = request.state.company["id"]
    sheet = (
        await session.execute(
            select(SOPSheet).where(SOPSheet.id == sheet_id, SOPSheet.company_id == company_id)
        )
    ).scalars().first()
    if not sheet:
        raise HTTPException(status_code=404, detail="Sheet not found")

    # 1. Get hidden SKUs
    hidden_skus = set(
        (
            await session.execute(
                select(ProductProfile.product_sku).where(
                    ProductProfile.company_id == company_id,
                    ProductProfile.is_hidden == True,  # noqa: E712
                )
            )
        )
        .scalars()
        .all()
    )

    # 2. Get materials already in the sheet
    used_materials = set(
        (
            await session.execute(
                select(SOPSheetProduct.material_id).where(SOPSheetProduct.sheet_id == sheet_id)
            )
        )
        .scalars()
        .all()
    )

    # 3. Get inventory
    inventory = (
        await session.execute(select(Inventory).where(Inventory.company_id == company_id))
    ).scalars().all()

    result = []
    for item in inventory:
        clean_sku = (item.sku or "").strip()
        if clean_sku not in hidden_skus and item.material_id not in used_materials:
            result.append(
                AvailableProductResponse(
                    material_id=item.material_id,
                    product_name=item.product_name,
                    sku=item.sku,
                    barcode=item.barcode,
                )
            )

    # Sort by name
    result.sort(key=lambda x: x.product_name)
    return result


# --- Matriz Principal ---

class SOPMonthData(BaseModel):
    year: int
    month: int
    consolidated_qty: int
    forecast_qty: int
    target_qty: int
    target_price: float
    physical_stock: int
    planned_purchase_qty: int
    projected_stock: int
    revenue: float
    price_source: str = "manual"

class SOPMatrixRow(BaseModel):
    material_id: int
    product_sku: str
    product_name: str
    initial_stock: int
    unit_cost: float
    unit_cbm: float = 0.0
    units_per_pallet: int = 1
    months: List[SOPMonthData]


class SOPPurchasePremises(BaseModel):
    exchange_rate: float = 0.0
    freight_value: float = 0.0
    insurance_value: float = 0.0
    thc_value: float = 0.0
    siscomex_value: float = 0.0
    extra_cost: float = 0.0
    freight_agent_fee: float = 0.0
    merchant_marine_tax: float = 0.0
    storage_fee: float = 0.0
    li_licensing_fee: float = 0.0
    li_emission_fee: float = 0.0
    pro_employment_fund: float = 0.0
    customs_broker_fee: float = 0.0
    national_transport_cost: float = 0.0
    lisa_reception_fee: float = 0.0
    icms_fixed_cost: float = 0.0
    inspection_fee: float = 0.0
    advisory_fee: float = 0.0
    container_capacity_cbm: float = 0.0
    source: str = "quick_purchase_premissas"
    payment_split: dict[str, float] = {"first_payment_pct": 30.0, "mold_pct": 70.0}


class SOPMonthlyFinance(BaseModel):
    year: int
    month: int
    sales_qty: int = 0
    planned_purchase_qty: int = 0
    gross_revenue: float = 0.0
    net_revenue: float = 0.0
    cmv: float = 0.0
    commission_cost: float = 0.0
    freight_cost: float = 0.0
    tax_cost: float = 0.0
    ads_cost: float = 0.0
    logistics_cost: float = 0.0
    fixed_cost: float = 0.0
    tax_credit: float = 0.0
    operating_profit: float = 0.0
    operating_margin_pct: float = 0.0
    first_payment: float = 0.0
    mold: float = 0.0
    nationalization: float = 0.0
    total_import_cash: float = 0.0
    cash_after_purchases: float = 0.0
    cumulative_cash_flow: float = 0.0
    stock_units: float = 0.0
    rupture_count: int = 0
    unmatched_products: int = 0


class SOPFinancialSummary(BaseModel):
    sales_qty: int = 0
    planned_purchase_qty: int = 0
    gross_revenue: float = 0.0
    net_revenue: float = 0.0
    cmv: float = 0.0
    sales_costs: float = 0.0
    tax_credit: float = 0.0
    operating_profit: float = 0.0
    operating_margin_pct: float = 0.0
    first_payment: float = 0.0
    mold: float = 0.0
    nationalization: float = 0.0
    total_import_cash: float = 0.0
    cash_after_purchases: float = 0.0
    ending_stock_units: float = 0.0
    total_ruptures: int = 0
    unmatched_products: int = 0


class SOPFinancialsResponse(BaseModel):
    summary: SOPFinancialSummary = SOPFinancialSummary()
    monthly: List[SOPMonthlyFinance] = []
    premises: SOPPurchasePremises = SOPPurchasePremises()

class SOPMatrixResponse(BaseModel):
    rows: List[SOPMatrixRow]
    financials: SOPFinancialsResponse = SOPFinancialsResponse()


from app.modules.sales.sop_service import (
    build_consolidated_monthly_totals,
    build_sop_matrix_payload,
    export_planned_purchases_to_purchase,
)


@router.get("/matrix", response_model=SOPMatrixResponse)
async def get_sop_matrix(
    request: Request,
    sheet_id: int = Query(...),
    start_year: int = Query(...),
    start_month: int = Query(...),
    end_year: int = Query(...),
    end_month: int = Query(...),
    session: AsyncSession = Depends(get_tenant_db),
):
    company_id = request.state.company["id"]
    return await run_sync_sqlmodel(
        session,
        lambda sync_s: build_sop_matrix_payload(
            sync_s,
            company_id=company_id,
            sheet_id=sheet_id,
            start_year=start_year,
            start_month=start_month,
            end_year=end_year,
            end_month=end_month,
            month_data_cls=SOPMonthData,
            row_cls=SOPMatrixRow,
            response_cls=SOPMatrixResponse,
        ),
    )


class SOPConsolidatedMonthTotal(BaseModel):
    year: int
    month: int
    total_purchase_qty: int
    total_cbm: float
    container_40hc_count: float


@router.get("/consolidated-monthly-totals", response_model=List[SOPConsolidatedMonthTotal])
async def get_sop_consolidated_monthly_totals(
    request: Request,
    start_year: int = Query(...),
    start_month: int = Query(...),
    end_year: int = Query(...),
    end_month: int = Query(...),
    session: AsyncSession = Depends(get_tenant_db),
):
    company_id = request.state.company["id"]
    return await run_sync_sqlmodel(
        session,
        lambda sync_s: build_consolidated_monthly_totals(
            sync_s,
            company_id=company_id,
            start_year=start_year,
            start_month=start_month,
            end_year=end_year,
            end_month=end_month,
            total_cls=SOPConsolidatedMonthTotal,
        ),
    )


# --- Targets and Export ---

class TargetUpdateRequest(BaseModel):
    material_id: int
    year: int
    month: int
    target_qty: Optional[int] = None
    target_price: Optional[float] = None
    planned_purchase_qty: Optional[int] = None


class TargetUpdateBulk(BaseModel):
    updates: List[TargetUpdateRequest]


@router.post("/targets")
async def save_sop_targets(
    request: Request,
    payload: TargetUpdateBulk,
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_capability(request, session, "sales.sop_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    created_count = 0
    changed_materials = []

    target_map: dict[tuple[int, int, int], SOPTarget] = {}
    if payload.updates:
        upd_materials = list({u.material_id for u in payload.updates})
        upd_years = list({u.year for u in payload.updates})
        upd_months = list({u.month for u in payload.updates})
        existing_targets = (
            await session.execute(
                select(SOPTarget).where(
                    SOPTarget.company_id == company_id,
                    SOPTarget.material_id.in_(upd_materials),
                    SOPTarget.year.in_(upd_years),
                    SOPTarget.month.in_(upd_months),
                )
            )
        ).scalars().all()
        target_map = {(t.material_id, t.year, t.month): t for t in existing_targets}

    for update in payload.updates:
        key = (update.material_id, update.year, update.month)
        target = target_map.get(key)

        if not target:
            target = SOPTarget(
                company_id=company_id,
                material_id=update.material_id,
                year=update.year,
                month=update.month,
            )
            session.add(target)
            target_map[key] = target
            created_count += 1

        if update.target_qty is not None:
            target.target_qty = update.target_qty
        if update.target_price is not None:
            target.target_price = update.target_price
        if update.planned_purchase_qty is not None:
            target.planned_purchase_qty = update.planned_purchase_qty

        target.updated_at = utcnow()
        changed_materials.append(update.material_id)

    record_audit_event(
        session,
        company_id=company_id,
        action="sales.sop_targets_updated",
        entity_type="sop_target",
        changes={
            "update_count": len(payload.updates),
            "created_count": created_count,
            "material_id_sample": list(dict.fromkeys(changed_materials))[:25],
        },
        **_audit_sync_context(request),
    )
    await session.commit()
    return {"status": "ok"}


class SOPBatchAdjustTargetsRequest(BaseModel):
    sheet_id: int
    percent_adjustment: float
    start_year: int
    start_month: int
    end_year: Optional[int] = None
    end_month: Optional[int] = None
    material_ids: Optional[List[int]] = None


@router.post("/batch-adjust-targets")
async def batch_adjust_sop_targets(
    request: Request,
    payload: SOPBatchAdjustTargetsRequest,
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_capability(request, session, "sales.sop_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]

    if payload.material_ids and len(payload.material_ids) > 0:
        target_materials = payload.material_ids
    else:
        sheet_prods = (
            await session.execute(
                select(SOPSheetProduct.material_id).where(
                    SOPSheetProduct.sheet_id == payload.sheet_id
                )
            )
        ).scalars().all()
        target_materials = list(sheet_prods)

    if not target_materials:
        return {"status": "ok", "updated_count": 0}

    multiplier = 1.0 + (payload.percent_adjustment / 100.0)

    query = select(SOPTarget).where(
        SOPTarget.company_id == company_id,
        SOPTarget.material_id.in_(target_materials),
        or_(
            SOPTarget.year > payload.start_year,
            and_(SOPTarget.year == payload.start_year, SOPTarget.month >= payload.start_month),
        ),
    )
    if payload.end_year is not None and payload.end_month is not None:
        query = query.where(
            or_(
                SOPTarget.year < payload.end_year,
                and_(SOPTarget.year == payload.end_year, SOPTarget.month <= payload.end_month),
            )
        )

    targets = (await session.execute(query)).scalars().all()
    updated_count = 0

    for t in targets:
        old_qty = t.target_qty
        new_qty = max(0, int(round(old_qty * multiplier)))
        t.target_qty = new_qty
        session.add(t)
        updated_count += 1

    record_audit_event(
        session,
        company_id=company_id,
        action="sales.sop_targets_batch_adjusted",
        entity_type="sop_sheet",
        entity_id=payload.sheet_id,
        changes={
            "percent_adjustment": payload.percent_adjustment,
            "updated_count": updated_count,
            "start_period": f"{payload.start_year}-{payload.start_month:02d}",
        },
        **_audit_sync_context(request),
    )
    await session.commit()
    return {"status": "ok", "updated_count": updated_count}


class ExportPurchaseRequest(BaseModel):
    year: int


@router.post("/export-purchase")
async def export_planned_purchases(
    request: Request,
    payload: ExportPurchaseRequest,
    session: AsyncSession = Depends(get_tenant_db),
):
    """
    Exporta as compras planejadas para o módulo de Compras, criando 
    ImportOperations, PurchaseOrders e PurchaseItems agrupados com nomes inteligentes de contêineres.
    """
    await require_capability(request, session, "sales.sop_export", allow_any_active_team=True)
    company_id = request.state.company["id"]
    res, operations_created, orders_created, items_created = await run_sync_sqlmodel(
        session,
        lambda sync_s: export_planned_purchases_to_purchase(
            sync_s,
            company_id=company_id,
            year=payload.year,
        ),
    )
    if res.get("status") != "ok":
        return res

    record_audit_event(
        session,
        company_id=company_id,
        action="sales.sop_purchase_exported",
        entity_type="purchase_operation",
        changes={
            "year": payload.year,
            "operations_created": operations_created,
            "orders_created": orders_created,
            "items_created": items_created,
            "source": "sop",
        },
        **_audit_sync_context(request),
    )
    await session.commit()
    return res


