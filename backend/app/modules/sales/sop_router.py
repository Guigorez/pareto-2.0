from fastapi import APIRouter, Depends, Query, Request, HTTPException
from sqlmodel import Session, select, func, or_, and_
from typing import Any, List, Optional
from pydantic import BaseModel
from datetime import date, datetime
import calendar

from app.core.capability_guard import require_capability_sync
from app.core.dependencies import get_tenant_db_sync
from app.core.time import utcnow
from app.modules.audit.service import audit_request_context, record_audit_event_sync
from app.modules.sales.models import SaleItem, Sale, SOPTarget, SOPSheet, SOPSheetProduct
from app.modules.inventory.models import Inventory, ProductProfile
from app.modules.config.models import AppConfig
from app.modules.purchase.models import PurchaseItem
from app.modules.finance.models import FinancialPosting
from app.modules.sales.sop_finance import calculate_sop_financials
from app.modules.sales.analytics_service import _is_valid_sale_status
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
def list_sheets(request: Request, session: Session = Depends(get_tenant_db_sync)):
    company_id = request.state.company["id"]
    sheets = session.exec(
        select(SOPSheet)
        .where(SOPSheet.company_id == company_id)
        .order_by(SOPSheet.display_order)
    ).all()
    return sheets

@router.post("/sheets", response_model=SOPSheetResponse)
def create_sheet(request: Request, data: SOPSheetCreate, session: Session = Depends(get_tenant_db_sync)):
    require_capability_sync(request, session, "sales.sop_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    # get max display_order
    max_order = session.exec(
        select(func.max(SOPSheet.display_order)).where(SOPSheet.company_id == company_id)
    ).first() or 0
    
    sheet = SOPSheet(
        company_id=company_id,
        name=data.name,
        start_year=data.start_year,
        start_month=data.start_month,
        end_year=data.end_year,
        end_month=data.end_month,
        display_order=max_order + 1
    )
    session.add(sheet)
    session.flush()
    record_audit_event_sync(
        session,
        company_id=company_id,
        action="sales.sop_sheet_created",
        entity_type="sop_sheet",
        entity_id=sheet.id,
        entity_label_snapshot=sheet.name,
        changes={"after": _sheet_audit_snapshot(sheet)},
        **_audit_sync_context(request),
    )
    session.commit()
    session.refresh(sheet)
    return sheet

@router.put("/sheets/{sheet_id}", response_model=SOPSheetResponse)
def update_sheet(request: Request, sheet_id: int, data: SOPSheetUpdate, session: Session = Depends(get_tenant_db_sync)):
    require_capability_sync(request, session, "sales.sop_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    sheet = session.exec(select(SOPSheet).where(SOPSheet.id == sheet_id, SOPSheet.company_id == company_id)).first()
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
    record_audit_event_sync(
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
    session.commit()
    session.refresh(sheet)
    return sheet

@router.delete("/sheets/{sheet_id}")
def delete_sheet(request: Request, sheet_id: int, session: Session = Depends(get_tenant_db_sync)):
    require_capability_sync(request, session, "sales.sop_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    sheet = session.exec(select(SOPSheet).where(SOPSheet.id == sheet_id, SOPSheet.company_id == company_id)).first()
    if not sheet:
        raise HTTPException(status_code=404, detail="Sheet not found")

    before = _sheet_audit_snapshot(sheet)
        
    # delete products
    session.exec(select(SOPSheetProduct).where(SOPSheetProduct.sheet_id == sheet.id)).all() # load them
    # actually execute delete
    session.query(SOPSheetProduct).filter(SOPSheetProduct.sheet_id == sheet.id).delete()
    session.delete(sheet)
    record_audit_event_sync(
        session,
        company_id=company_id,
        action="sales.sop_sheet_deleted",
        entity_type="sop_sheet",
        entity_id=sheet_id,
        entity_label_snapshot=sheet.name,
        changes={"before": before},
        **_audit_sync_context(request),
    )
    session.commit()
    return {"status": "ok"}


# --- Gestão de Produtos na Aba (SOPSheetProduct) ---

@router.get("/sheets/{sheet_id}/products", response_model=List[SOPSheetProductResponse])
def list_sheet_products(request: Request, sheet_id: int, session: Session = Depends(get_tenant_db_sync)):
    products = session.exec(
        select(SOPSheetProduct)
        .where(SOPSheetProduct.sheet_id == sheet_id)
        .order_by(SOPSheetProduct.display_order)
    ).all()
    return products

@router.post("/sheets/{sheet_id}/products", response_model=SOPSheetProductResponse)
def add_product_to_sheet(request: Request, sheet_id: int, data: SOPSheetProductCreate, session: Session = Depends(get_tenant_db_sync)):
    require_capability_sync(request, session, "sales.sop_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    sheet = session.exec(select(SOPSheet).where(SOPSheet.id == sheet_id, SOPSheet.company_id == company_id)).first()
    if not sheet:
        raise HTTPException(status_code=404, detail="Sheet not found")
        
    # check if already exists
    existing = session.exec(select(SOPSheetProduct).where(SOPSheetProduct.sheet_id == sheet_id, SOPSheetProduct.material_id == data.material_id)).first()
    if existing:
        return existing
        
    max_order = session.exec(
        select(func.max(SOPSheetProduct.display_order)).where(SOPSheetProduct.sheet_id == sheet_id)
    ).first() or 0
    
    sp = SOPSheetProduct(
        sheet_id=sheet_id,
        material_id=data.material_id,
        display_order=max_order + 1
    )
    session.add(sp)
    session.flush()
    record_audit_event_sync(
        session,
        company_id=company_id,
        action="sales.sop_sheet_product_added",
        entity_type="sop_sheet_product",
        entity_id=sp.id,
        entity_label_snapshot=str(data.material_id),
        changes={"after": _sheet_product_audit_snapshot(sp)},
        **_audit_sync_context(request),
    )
    session.commit()
    session.refresh(sp)
    return sp

@router.delete("/sheets/{sheet_id}/products/{material_id}")
def remove_product_from_sheet(request: Request, sheet_id: int, material_id: int, session: Session = Depends(get_tenant_db_sync)):
    require_capability_sync(request, session, "sales.sop_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    sheet = session.exec(select(SOPSheet).where(SOPSheet.id == sheet_id, SOPSheet.company_id == company_id)).first()
    if not sheet:
        raise HTTPException(status_code=404, detail="Sheet not found")
        
    sp = session.exec(select(SOPSheetProduct).where(SOPSheetProduct.sheet_id == sheet_id, SOPSheetProduct.material_id == material_id)).first()
    if sp:
        before = _sheet_product_audit_snapshot(sp)
        session.delete(sp)
        record_audit_event_sync(
            session,
            company_id=company_id,
            action="sales.sop_sheet_product_removed",
            entity_type="sop_sheet_product",
            entity_id=sp.id,
            entity_label_snapshot=str(material_id),
            changes={"before": before},
            **_audit_sync_context(request),
        )
        session.commit()
    return {"status": "ok"}


class SOPReorderProductsRequest(BaseModel):
    material_ids: List[int]

class SOPMoveProductRequest(BaseModel):
    target_sheet_id: int

@router.put("/sheets/{sheet_id}/products/reorder")
def reorder_products_in_sheet(
    request: Request, 
    sheet_id: int, 
    data: SOPReorderProductsRequest, 
    session: Session = Depends(get_tenant_db_sync)
):
    require_capability_sync(request, session, "sales.sop_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    sheet = session.exec(select(SOPSheet).where(SOPSheet.id == sheet_id, SOPSheet.company_id == company_id)).first()
    if not sheet:
        raise HTTPException(status_code=404, detail="Sheet not found")
        
    changed = 0
    for index, mat_id in enumerate(data.material_ids):
        sp = session.exec(
            select(SOPSheetProduct).where(SOPSheetProduct.sheet_id == sheet_id, SOPSheetProduct.material_id == mat_id)
        ).first()
        if sp:
            sp.display_order = index
            session.add(sp)
            changed += 1
    record_audit_event_sync(
        session,
        company_id=company_id,
        action="sales.sop_sheet_products_reordered",
        entity_type="sop_sheet",
        entity_id=sheet_id,
        changes={"material_count": len(data.material_ids), "updated_count": changed},
        **_audit_sync_context(request),
    )
    session.commit()
    return {"status": "ok"}

@router.put("/sheets/{sheet_id}/products/{material_id}/move")
def move_product_to_another_sheet(
    request: Request,
    sheet_id: int,
    material_id: int,
    data: SOPMoveProductRequest,
    session: Session = Depends(get_tenant_db_sync)
):
    require_capability_sync(request, session, "sales.sop_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    source_sheet = session.exec(select(SOPSheet).where(SOPSheet.id == sheet_id, SOPSheet.company_id == company_id)).first()
    target_sheet = session.exec(select(SOPSheet).where(SOPSheet.id == data.target_sheet_id, SOPSheet.company_id == company_id)).first()
    
    if not source_sheet or not target_sheet:
        raise HTTPException(status_code=404, detail="Sheet not found")
        
    sp = session.exec(select(SOPSheetProduct).where(SOPSheetProduct.sheet_id == sheet_id, SOPSheetProduct.material_id == material_id)).first()
    if not sp:
        raise HTTPException(status_code=404, detail="Product not found in current sheet")
        
    before = _sheet_product_audit_snapshot(sp)
    existing_in_target = session.exec(select(SOPSheetProduct).where(SOPSheetProduct.sheet_id == data.target_sheet_id, SOPSheetProduct.material_id == material_id)).first()
    if existing_in_target:
        session.delete(sp)
    else:
        max_order = session.exec(
            select(func.max(SOPSheetProduct.display_order)).where(SOPSheetProduct.sheet_id == data.target_sheet_id)
        ).first() or 0
        sp.sheet_id = data.target_sheet_id
        sp.display_order = max_order + 1
        session.add(sp)
        
    record_audit_event_sync(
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
    session.commit()
    return {"status": "ok"}


class AvailableProductResponse(BaseModel):
    material_id: int
    product_name: str
    sku: Optional[str] = None
    barcode: Optional[str] = None

@router.get("/available-products", response_model=List[AvailableProductResponse])
def get_available_products(request: Request, sheet_id: int, session: Session = Depends(get_tenant_db_sync)):
    """Lista produtos do inventário que NÃO estão na aba informada, e não estão ocultos no ProductProfile."""
    company_id = request.state.company["id"]
    
    # 1. Get hidden SKUs
    hidden_skus = set(
        session.execute(
            select(ProductProfile.product_sku).where(
                ProductProfile.company_id == company_id,
                ProductProfile.is_hidden == True
            )
        ).scalars().all()
    )
    
    # 2. Get materials already in the sheet
    used_materials = set(
        session.execute(
            select(SOPSheetProduct.material_id).where(SOPSheetProduct.sheet_id == sheet_id)
        ).scalars().all()
    )
    
    # 3. Get inventory
    inventory = session.exec(select(Inventory).where(Inventory.company_id == company_id)).all()
    
    result = []
    for item in inventory:
        clean_sku = (item.sku or "").strip()
        if clean_sku not in hidden_skus and item.material_id not in used_materials:
            result.append(AvailableProductResponse(
                material_id=item.material_id,
                product_name=item.product_name,
                sku=item.sku,
                barcode=item.barcode
            ))
            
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


def get_months_in_range(start_year: int, start_month: int, end_year: int, end_month: int):
    months = []
    y = start_year
    m = start_month
    while True:
        if y > end_year or (y == end_year and m > end_month):
            break
        months.append((y, m))
        m += 1
        if m > 12:
            m = 1
            y += 1
    return months


@router.get("/matrix", response_model=SOPMatrixResponse)
def get_sop_matrix(
    request: Request,
    sheet_id: int = Query(...),
    start_year: int = Query(...),
    start_month: int = Query(...),
    end_year: int = Query(...),
    end_month: int = Query(...),
    session: Session = Depends(get_tenant_db_sync)
):
    company_id = request.state.company["id"]
    
    # Verifica sheet
    sheet = session.exec(select(SOPSheet).where(SOPSheet.id == sheet_id, SOPSheet.company_id == company_id)).first()
    if not sheet:
        raise HTTPException(status_code=404, detail="Sheet not found")
        
    # Busca materiais desta sheet
    sheet_products = session.exec(
        select(SOPSheetProduct)
        .where(SOPSheetProduct.sheet_id == sheet_id)
        .order_by(SOPSheetProduct.display_order)
    ).all()
    
    material_ids = [sp.material_id for sp in sheet_products]
    sheet_products_map = {sp.material_id: sp for sp in sheet_products}
    
    if not material_ids:
        return SOPMatrixResponse(rows=[])

    # The purchase simulator persists its latest premises in AppConfig and its
    # catalog is the source for fallback selling prices and import inputs.
    config_rows = session.exec(
        select(AppConfig).where(AppConfig.company_id == company_id)
    ).all()
    configs = {config.key: config.value for config in config_rows}
    purchase_catalog = session.exec(
        select(PurchaseItem)
        .where(PurchaseItem.company_id == company_id)
        .order_by(PurchaseItem.id.desc())
    ).all()
    product_profiles = session.exec(
        select(ProductProfile).where(ProductProfile.company_id == company_id)
    ).all()

    catalog_by_sku = {}
    catalog_by_name = {}
    for catalog_item in purchase_catalog:
        catalog_sku = (catalog_item.product_sku or "").strip()
        catalog_name = (catalog_item.product_name or "").strip().lower()
        if catalog_sku and catalog_sku not in catalog_by_sku:
            catalog_by_sku[catalog_sku] = catalog_item
        if catalog_name and catalog_name not in catalog_by_name:
            catalog_by_name[catalog_name] = catalog_item
        
    # Busca infos do inventario
    inventory_items = session.exec(
        select(Inventory)
        .where(Inventory.company_id == company_id, Inventory.material_id.in_(material_ids))
    ).all()
    inventory_map = {item.material_id: item for item in inventory_items}
    
    # Busca Targets
    targets_db = session.exec(
        select(SOPTarget)
        .where(
            SOPTarget.company_id == company_id,
            SOPTarget.material_id.in_(material_ids),
            or_(
                SOPTarget.year > start_year,
                and_(SOPTarget.year == start_year, SOPTarget.month >= start_month)
            ),
            or_(
                SOPTarget.year < end_year,
                and_(SOPTarget.year == end_year, SOPTarget.month <= end_month)
            )
        )
    ).all()
    
    target_map = {}
    for t in targets_db:
        target_map[(t.material_id, t.year, t.month)] = t
        
    # Busca vendas do periodo
    start_date = date(start_year, start_month, 1)
    # end_date = last day of end_year/end_month
    last_day = calendar.monthrange(end_year, end_month)[1]
    end_date = date(end_year, end_month, last_day)
    
    sales_query = select(SaleItem.code, SaleItem.quantity, SaleItem.name, Sale.issue_date).join(Sale).where(
        Sale.company_id == company_id,
        Sale.issue_date >= start_date,
        Sale.issue_date <= end_date,
        _is_valid_sale_status()
    )
    sales_data = session.exec(sales_query).all()
    
    consolidated_map = {} # (material_id, year, month) -> qty
    for code_str, qty, name, issue_date in sales_data:
        try:
            mat_id = int(code_str) if code_str else 0
        except ValueError:
            mat_id = 0
            
        if mat_id in material_ids:
            key = (mat_id, issue_date.year, issue_date.month)
            consolidated_map[key] = consolidated_map.get(key, 0) + qty

    # Current date for forecast logic
    today = date.today()
    current_year = today.year
    current_month = today.month
    
    months_range = get_months_in_range(start_year, start_month, end_year, end_month)
    
    rows = []
    for mat_id in material_ids:
        inv_item = inventory_map.get(mat_id)
        if not inv_item:
            continue
            
        clean_sku = (inv_item.sku or "").strip()
        display_name = inv_item.product_name
        
        sheet_prod = sheet_products_map.get(mat_id)
        initial_stock = (
            sheet_prod.initial_stock
            if sheet_prod and sheet_prod.initial_stock > 0
            else inv_item.quantity
        )
            
        months_data = []
        temp_months = []
        
        for idx, (y, m) in enumerate(months_range):
            target = target_map.get((mat_id, y, m))
            t_qty = target.target_qty if target else 0
            catalog_item = catalog_by_sku.get(clean_sku) or catalog_by_name.get(display_name.strip().lower())
            catalog_price = float(catalog_item.sale_price or 0.0) if catalog_item else 0.0
            has_manual_price = bool(target and target.target_price > 0)
            t_price = target.target_price if has_manual_price else catalog_price
            price_source = "manual" if has_manual_price else ("purchase_catalog" if catalog_price > 0 else "missing")
            planned_purchase = target.planned_purchase_qty if target else 0
            
            c_qty = consolidated_map.get((mat_id, y, m), 0)
            
            # Forecast / Projeção de Venda (Run rate for current month)
            f_qty = 0
            is_past = (y < current_year) or (y == current_year and m < current_month)
            is_current = (y == current_year and m == current_month)

            if is_past:
                f_qty = c_qty
            elif is_current:
                days_passed = today.day
                days_in_month = calendar.monthrange(y, m)[1]
                if days_passed > 0:
                    daily_rate = c_qty / days_passed
                    f_qty = int(round(daily_rate * days_in_month))
            else:
                f_qty = t_qty
                    
            # Revenue calculation
            is_past = (y < current_year) or (y == current_year and m < current_month)
            is_current = (y == current_year and m == current_month)
            
            if is_past:
                rev = c_qty * t_price
            elif is_current:
                rev = max(c_qty, f_qty) * t_price
            else:
                rev = t_qty * t_price
                
            # Stock calc: Estoque de Julho = (Estoque de Junho - Meta de Junho) + Compras de Julho
            current_venda = c_qty if is_past else t_qty

            if idx == 0:
                available_stock = initial_stock + planned_purchase
            else:
                prev_m = temp_months[idx - 1]
                prev_venda = prev_m["c_qty"] if prev_m["is_past"] else prev_m["t_qty"]
                available_stock = max(0, prev_m["available_stock"] - prev_venda) + planned_purchase

            temp_months.append({
                "y": y, "m": m,
                "c_qty": c_qty, "f_qty": f_qty, "t_qty": t_qty,
                "available_stock": available_stock,
                "venda": current_venda,
                "planned_purchase": planned_purchase,
                "is_past": is_past, "is_current": is_current
            })
            
            months_data.append(SOPMonthData(
                year=y,
                month=m,
                consolidated_qty=c_qty,
                forecast_qty=f_qty,
                target_qty=c_qty if is_past else t_qty,
                target_price=t_price,
                physical_stock=available_stock,
                planned_purchase_qty=planned_purchase,
                projected_stock=available_stock,
                revenue=rev,
                price_source=price_source,
            ))
            
        inv_item = inventory_map.get(mat_id)
        unit_cost = inv_item.cost_price if inv_item else 0.0
        
        # CBM e Paletes (Fonte: RUNCHEN Packing List Oficial)
        cbm_lookup = {
            "5008": (0.002496, 732),
            "5009": (0.002496, 732),
            "5004": (0.002624, 696),
            "5005": (0.002624, 696),
            "5010": (0.0089125, 256),
            "5011": (0.0089125, 256),
            "5006": (0.0089125, 200),
            "5007": (0.0089125, 200),
            "5018": (0.0163724, 109),
            "5019": (0.0163724, 109),
            "5012": (0.02132688, 84),
            "5013": (0.02132688, 84),
            "5002": (0.03324038, 54),
            "5003": (0.03324038, 54),
            "5016": (0.03324038, 54),
            "5017": (0.03324038, 54),
            "5014": (0.05229683, 34),
            "5015": (0.05229683, 34),
            "5000": (0.06037535, 29),
            "5001": (0.06037535, 29),
        }
        unit_cbm, units_per_pallet = (0.035, 50)
        if clean_sku in cbm_lookup:
            unit_cbm, units_per_pallet = cbm_lookup[clean_sku]
        elif catalog_item and catalog_item.carton_cbm and catalog_item.quantity_per_carton:
            unit_cbm = catalog_item.carton_cbm / catalog_item.quantity_per_carton
            units_per_pallet = 50
        else:
            name_l = (display_name or "").lower()
            if "2.5l" in name_l or "2,5l" in name_l:
                unit_cbm, units_per_pallet = (0.02132688, 84)
            elif "2l" in name_l:
                unit_cbm, units_per_pallet = (0.0163724, 109)
            elif "4.5l" in name_l or "4,5l" in name_l:
                unit_cbm, units_per_pallet = (0.03324038, 54)
            elif "8l" in name_l:
                unit_cbm, units_per_pallet = (0.05229683, 34)
            elif "12l" in name_l:
                unit_cbm, units_per_pallet = (0.06037535, 29)

        rows.append(SOPMatrixRow(
            material_id=mat_id,
            product_sku=clean_sku or str(mat_id),
            product_name=display_name,
            initial_stock=initial_stock,
            unit_cost=unit_cost,
            unit_cbm=unit_cbm,
            units_per_pallet=units_per_pallet,
            months=months_data
        ))

    # Consulta custos fixos reais dos lançamentos financeiros
    postings = session.exec(
        select(FinancialPosting)
        .where(
            FinancialPosting.company_id == company_id,
            FinancialPosting.type == "payable",
            FinancialPosting.status != "cancelled"
        )
    ).all()

    fixed_costs_by_month: dict[Any, float] = {}
    fixed_subcats = {
        "salarios", "pagamento_terceiros", "tecnologia_sistemas", 
        "lisa_fixo", "outras_despesas_admin", "fixed", "aluguel", "software", "motoboy", "contabilidade"
    }

    recurring_monthly_sum = 0.0
    for p in postings:
        amt = float(p.amount or 0.0) + float(p.fines or 0.0) + float(p.interest or 0.0)
        is_fixed = (
            (p.dre_subcategory and p.dre_subcategory.lower() in fixed_subcats) or
            (p.recurrence_period == "monthly") or
            (p.dre_subcategory is None) # fallback payable
        )
        if p.recurrence_period == "monthly" and is_fixed:
            recurring_monthly_sum += amt

        p_date = p.competence_date or p.due_date
        if p_date and is_fixed:
            k = (p_date.year, p_date.month)
            fixed_costs_by_month[k] = fixed_costs_by_month.get(k, 0.0) + amt

    if recurring_monthly_sum > 0:
        fixed_costs_by_month["_recurring_baseline"] = recurring_monthly_sum

    financials = calculate_sop_financials(
        rows=rows,
        months=months_range,
        catalog_items=purchase_catalog,
        product_profiles=product_profiles,
        configs=configs,
        fixed_costs_by_month=fixed_costs_by_month,
    )
    return SOPMatrixResponse(rows=rows, financials=financials)


# --- Consolidated Monthly Totals Across All Sheets ---

class SOPConsolidatedMonthTotal(BaseModel):
    year: int
    month: int
    total_purchase_qty: int
    total_cbm: float
    container_40hc_count: float

@router.get("/consolidated-monthly-totals", response_model=List[SOPConsolidatedMonthTotal])
def get_sop_consolidated_monthly_totals(
    request: Request,
    start_year: int = Query(...),
    start_month: int = Query(...),
    end_year: int = Query(...),
    end_month: int = Query(...),
    session: Session = Depends(get_tenant_db_sync)
):
    company_id = request.state.company["id"]
    months_range = get_months_in_range(start_year, start_month, end_year, end_month)
    
    targets = session.exec(
        select(SOPTarget).where(
            SOPTarget.company_id == company_id,
            SOPTarget.planned_purchase_qty > 0
        )
    ).all()
    
    inv_items = session.exec(select(Inventory).where(Inventory.company_id == company_id)).all()
    inv_by_mat = {item.material_id: item for item in inv_items}
    
    totals_by_month = {(y, m): {"qty": 0, "cbm": 0.0} for (y, m) in months_range}
    
    for t in targets:
        k = (t.year, t.month)
        if k in totals_by_month:
            inv = inv_by_mat.get(t.material_id)
            sku = (inv.sku or "").strip() if inv else ""
            name = inv.product_name if inv else ""
            unit_cbm = get_unit_cbm_backend(sku, name)
            totals_by_month[k]["qty"] += t.planned_purchase_qty
            totals_by_month[k]["cbm"] += t.planned_purchase_qty * unit_cbm
            
    res = []
    for (y, m) in months_range:
        m_tot = totals_by_month[(y, m)]
        res.append(SOPConsolidatedMonthTotal(
            year=y,
            month=m,
            total_purchase_qty=m_tot["qty"],
            total_cbm=round(m_tot["cbm"], 2),
            container_40hc_count=round(m_tot["cbm"] / CONTAINER_40HC_CAPACITY_CBM, 2)
        ))
    return res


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
def save_sop_targets(
    request: Request,
    payload: TargetUpdateBulk,
    session: Session = Depends(get_tenant_db_sync)
):
    require_capability_sync(request, session, "sales.sop_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    created_count = 0
    changed_materials = []
    for update in payload.updates:
        target = session.exec(
            select(SOPTarget)
            .where(
                SOPTarget.company_id == company_id,
                SOPTarget.material_id == update.material_id,
                SOPTarget.year == update.year,
                SOPTarget.month == update.month
            )
        ).first()
        
        if not target:
            target = SOPTarget(
                company_id=company_id,
                material_id=update.material_id,
                year=update.year,
                month=update.month,
            )
            session.add(target)
            created_count += 1
            
        if update.target_qty is not None:
            target.target_qty = update.target_qty
        if update.target_price is not None:
            target.target_price = update.target_price
        if update.planned_purchase_qty is not None:
            target.planned_purchase_qty = update.planned_purchase_qty
            
        target.updated_at = utcnow()
        changed_materials.append(update.material_id)

    record_audit_event_sync(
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
    session.commit()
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
def batch_adjust_sop_targets(
    request: Request,
    payload: SOPBatchAdjustTargetsRequest,
    session: Session = Depends(get_tenant_db_sync)
):
    require_capability_sync(request, session, "sales.sop_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    
    if payload.material_ids and len(payload.material_ids) > 0:
        target_materials = payload.material_ids
    else:
        sheet_prods = session.exec(
            select(SOPSheetProduct.material_id)
            .where(SOPSheetProduct.sheet_id == payload.sheet_id)
        ).all()
        target_materials = list(sheet_prods)
        
    if not target_materials:
        return {"status": "ok", "updated_count": 0}
        
    multiplier = 1.0 + (payload.percent_adjustment / 100.0)
    
    query = select(SOPTarget).where(
        SOPTarget.company_id == company_id,
        SOPTarget.material_id.in_(target_materials),
        or_(
            SOPTarget.year > payload.start_year,
            and_(SOPTarget.year == payload.start_year, SOPTarget.month >= payload.start_month)
        )
    )
    if payload.end_year is not None and payload.end_month is not None:
        query = query.where(
            or_(
                SOPTarget.year < payload.end_year,
                and_(SOPTarget.year == payload.end_year, SOPTarget.month <= payload.end_month)
            )
        )
    
    targets = session.exec(query).all()
    updated_count = 0
    
    for t in targets:
        old_qty = t.target_qty
        new_qty = max(0, int(round(old_qty * multiplier)))
        t.target_qty = new_qty
        session.add(t)
        updated_count += 1
        
    record_audit_event_sync(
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
    session.commit()
    return {"status": "ok", "updated_count": updated_count}


class ExportPurchaseRequest(BaseModel):
    year: int

from app.modules.purchase.models import ImportOperation, PurchaseOrder, PurchaseItem
from app.modules.inventory.models import Inventory
from collections import defaultdict
import calendar
import re

CBM_CATALOG_BACKEND = {
    "5000": 0.06068106,
    "5001": 0.06068106,
    "5014": 0.05229683,
    "5015": 0.05229683,
    "5002": 0.03323963,
    "5003": 0.03323963,
    "5016": 0.03323963,
    "5017": 0.03323963,
    "5012": 0.02132688,
    "5013": 0.02132688,
    "5018": 0.01661078,
    "5019": 0.01661078,
    "5006": 0.0089125,
    "5007": 0.0089125,
    "5010": 0.0089125,
    "5011": 0.0089125,
    "5004": 0.002624,
    "5005": 0.002624,
    "5008": 0.002496,
    "5009": 0.002496,
}

def get_product_family_backend(product_name: str, sku: str = "") -> str:
    clean_sku = (sku or "").strip()
    name = (product_name or "").lower()

    if clean_sku in ["5000", "5001"]:
        return "Air Fryer 12 Litros"
    if clean_sku in ["5014", "5015"]:
        return "Air Fryer 8 Litros"
    if clean_sku in ["5002", "5003"]:
        return "Air Fryer 4.5L Digital"
    if clean_sku in ["5016", "5017"]:
        return "Air Fryer 4.5L Analógica"
    if clean_sku in ["5012", "5013"]:
        return "Air Fryer 2.5 Litros"
    if clean_sku in ["5018", "5019"]:
        return "Mini Air Fryer 2 Litros"
    if clean_sku in ["5006", "5007"]:
        return "Kit Mixer Inox"
    if clean_sku in ["5010", "5011"]:
        return "Kit Mixer"
    if clean_sku in ["5004", "5005"]:
        return "Mixer Inox"
    if clean_sku in ["5008", "5009"]:
        return "Mixer"

    if "12l" in name or "12 litros" in name or "rc008" in name:
        return "Air Fryer 12 Litros"
    if "8l" in name or "8 litros" in name or "ra861d" in name:
        return "Air Fryer 8 Litros"
    if "4.5l digital" in name or "4,5l digital" in name or "ra430dv" in name:
        return "Air Fryer 4.5L Digital"
    if "4.5l anal" in name or "4,5l anal" in name or "ra430m" in name:
        return "Air Fryer 4.5L Analógica"
    if "2.5l" in name or "2,5l" in name or "2.5 litros" in name or "ra311m" in name:
        return "Air Fryer 2.5 Litros"
    if "2l" in name or "2 litros" in name or "ra220m" in name or "mini" in name:
        return "Mini Air Fryer 2 Litros"
    if "kit mix" in name and ("inox" in name or "801c" in name):
        return "Kit Mixer Inox"
    if "kit mix" in name:
        return "Kit Mixer"
    if "mix" in name and ("inox" in name or "801c" in name):
        return "Mixer Inox"
    if "mix" in name:
        return "Mixer"
    if "press" in name and ("5l" in name or "5 litros" in name):
        return "Panela Pressão 5 Litros"
    if "arroz" in name:
        return "Panela Arroz 1.5 Litros"

    cleaned = re.sub(r"\s*-\s*", " ", product_name or "")
    cleaned = re.sub(r"\s*\b(127v|220v|127\s*v|220\s*v|bivolt|\(127v\)|\(220v\))\b", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*\b\d+\s*w\b", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned or "Produto"


def get_unit_cbm_backend(sku: str, name: str) -> float:
    if sku in CBM_CATALOG_BACKEND:
        return CBM_CATALOG_BACKEND[sku]
    fam = get_product_family_backend(name, sku)
    if "12" in fam: return 0.060375
    if "8" in fam: return 0.052297
    if "4.5" in fam: return 0.033240
    if "2.5" in fam: return 0.021327
    if "2" in fam: return 0.016372
    if "Kit Mixer Inox" in fam: return 0.0089125
    if "Kit Mixer" in fam: return 0.0089125
    if "Mixer Inox" in fam: return 0.002624
    if "Mixer" in fam: return 0.002496
    return 0.035


@router.post("/export-purchase")
def export_planned_purchases(
    request: Request,
    payload: ExportPurchaseRequest,
    session: Session = Depends(get_tenant_db_sync)
):
    """
    Exporta as compras planejadas para o módulo de Compras, criando 
    ImportOperations, PurchaseOrders e PurchaseItems agrupados com nomes inteligentes de contêineres.
    """
    require_capability_sync(request, session, "sales.sop_export", allow_any_active_team=True)
    company_id = request.state.company["id"]
    
    # 1. Busca todos os targets com compra planejada no ano
    targets = session.exec(
        select(SOPTarget)
        .where(
            SOPTarget.company_id == company_id,
            SOPTarget.year == payload.year,
            SOPTarget.planned_purchase_qty > 0
        )
    ).all()
    
    if not targets:
        return {"status": "error", "message": "Nenhuma compra planejada encontrada para o ano selecionado."}
        
    # Agrupar por mês
    grouped_targets = defaultdict(list)
    for t in targets:
        grouped_targets[t.month].append(t)
        
    operations_created = 0
    orders_created = 0
    items_created = 0
    
    MONTH_NAMES_PT = {
        1: "Janeiro", 2: "Fevereiro", 3: "Março", 4: "Abril",
        5: "Maio", 6: "Junho", 7: "Julho", 8: "Agosto",
        9: "Setembro", 10: "Outubro", 11: "Novembro", 12: "Dezembro"
    }

    for month, month_targets in grouped_targets.items():
        month_name = MONTH_NAMES_PT.get(month, f"Mês {month}")
        op_name = f"Importação S&OP - {month_name}/{payload.year}"
        
        # Último dia do mês para date_entregue
        last_day = calendar.monthrange(payload.year, month)[1]
        date_entregue = f"{payload.year}-{month:02d}-{last_day:02d}T00:00:00.000Z"
        
        op = ImportOperation(
            company_id=company_id,
            name=op_name,
            status="negociacao",
            date_entregue=date_entregue
        )
        session.add(op)
        session.flush() # Pega o op.id
        operations_created += 1

        # 2. Coletar itens e calcular cubagem e famílias
        prepared_items = []
        for t in month_targets:
            inv = session.exec(
                select(Inventory).where(
                    Inventory.company_id == company_id,
                    Inventory.material_id == t.material_id
                )
            ).first()
            
            p_name = inv.product_name if inv else f"Material {t.material_id}"
            p_sku = inv.sku.strip() if inv and inv.sku else ""
            fam = get_product_family_backend(p_name, p_sku)
            unit_cbm = get_unit_cbm_backend(p_sku, p_name)
            item_cbm = t.planned_purchase_qty * unit_cbm

            prepared_items.append({
                "target": t,
                "inventory": inv,
                "name": p_name,
                "sku": p_sku,
                "family": fam,
                "qty": t.planned_purchase_qty,
                "unit_cbm": unit_cbm,
                "item_cbm": item_cbm,
            })

        # Agrupar por família de produto
        family_groups = defaultdict(lambda: {"items": [], "total_cbm": 0.0, "total_qty": 0})
        for item in prepared_items:
            family_groups[item["family"]]["items"].append(item)
            family_groups[item["family"]]["total_cbm"] += item["item_cbm"]
            family_groups[item["family"]]["total_qty"] += item["qty"]

        # Separar contêineres solos vs compartilhados
        solo_containers = []
        shared_items = []

        for fam_name, fam_data in family_groups.items():
            # Se a família ocupa >= 45 m³ (aprox. 70% da capacidade útil de 65 CBM)
            if fam_data["total_cbm"] >= 45.0:
                solo_containers.append((fam_name, fam_data["items"]))
            else:
                shared_items.extend(fam_data["items"])

        # 3. Criar PurchaseOrders para os contêineres Solos
        for fam_name, items_list in solo_containers:
            container_name = f"{fam_name}"
            order = PurchaseOrder(
                company_id=company_id,
                operation_id=op.id,
                name=container_name,
                status="Em elaboração"
            )
            session.add(order)
            session.flush()
            orders_created += 1

            for it in items_list:
                purchase_item = PurchaseItem(
                    company_id=company_id,
                    order_id=order.id,
                    product_name=it["name"],
                    product_sku=it["sku"],
                    ncm_code="N/A",
                    quantity=it["qty"],
                    quantity_per_carton=1,
                    unit_exw=0,
                    unit_fob=0
                )
                session.add(purchase_item)
                items_created += 1

        # 4. Criar PurchaseOrder para o(s) contêiner(es) Compartilhado(s)
        if shared_items:
            shared_families = sorted(list({it["family"] for it in shared_items}))
            shared_container_name = " + ".join(shared_families)

            order = PurchaseOrder(
                company_id=company_id,
                operation_id=op.id,
                name=shared_container_name,
                status="Em elaboração"
            )
            session.add(order)
            session.flush()
            orders_created += 1

            for it in shared_items:
                purchase_item = PurchaseItem(
                    company_id=company_id,
                    order_id=order.id,
                    product_name=it["name"],
                    product_sku=it["sku"],
                    ncm_code="N/A",
                    quantity=it["qty"],
                    quantity_per_carton=1,
                    unit_exw=0,
                    unit_fob=0
                )
                session.add(purchase_item)
                items_created += 1

    record_audit_event_sync(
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
    session.commit()
        
    return {
        "status": "ok", 
        "message": f"Sucesso! {operations_created} operações, {orders_created} contêineres e {items_created} itens gerados no módulo de Compras."
    }

