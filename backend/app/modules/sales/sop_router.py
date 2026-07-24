from fastapi import APIRouter, Depends, Query, Request, HTTPException
from sqlmodel import Session, select, func, or_, and_
from typing import List, Optional, Dict
from pydantic import BaseModel
from datetime import date, datetime
import calendar

from sqlalchemy.ext.asyncio import AsyncSession
from app.core.dependencies import get_tenant_db_sync, get_tenant_db
from app.modules.sales.models import SaleItem, Sale, SOPTarget, SOPSheet, SOPSheetProduct
from app.modules.inventory.models import Inventory, ProductProfile
from app.modules.sales.schemas import (
    SOPSheetCreate, SOPSheetUpdate, SOPSheetResponse,
    SOPSheetProductCreate, SOPSheetProductResponse
)

router = APIRouter(prefix="/sop", tags=["S&OP"])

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
    session.commit()
    session.refresh(sheet)
    return sheet

@router.put("/sheets/{sheet_id}", response_model=SOPSheetResponse)
def update_sheet(request: Request, sheet_id: int, data: SOPSheetUpdate, session: Session = Depends(get_tenant_db_sync)):
    company_id = request.state.company["id"]
    sheet = session.exec(select(SOPSheet).where(SOPSheet.id == sheet_id, SOPSheet.company_id == company_id)).first()
    if not sheet:
        raise HTTPException(status_code=404, detail="Sheet not found")
        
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
        
    sheet.updated_at = datetime.utcnow()
    session.add(sheet)
    session.commit()
    session.refresh(sheet)
    return sheet

@router.delete("/sheets/{sheet_id}")
def delete_sheet(request: Request, sheet_id: int, session: Session = Depends(get_tenant_db_sync)):
    company_id = request.state.company["id"]
    sheet = session.exec(select(SOPSheet).where(SOPSheet.id == sheet_id, SOPSheet.company_id == company_id)).first()
    if not sheet:
        raise HTTPException(status_code=404, detail="Sheet not found")
        
    # delete products
    session.exec(select(SOPSheetProduct).where(SOPSheetProduct.sheet_id == sheet.id)).all() # load them
    # actually execute delete
    session.query(SOPSheetProduct).filter(SOPSheetProduct.sheet_id == sheet.id).delete()
    session.delete(sheet)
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
    session.commit()
    session.refresh(sp)
    return sp

@router.delete("/sheets/{sheet_id}/products/{material_id}")
def remove_product_from_sheet(request: Request, sheet_id: int, material_id: int, session: Session = Depends(get_tenant_db_sync)):
    company_id = request.state.company["id"]
    sheet = session.exec(select(SOPSheet).where(SOPSheet.id == sheet_id, SOPSheet.company_id == company_id)).first()
    if not sheet:
        raise HTTPException(status_code=404, detail="Sheet not found")
        
    sp = session.exec(select(SOPSheetProduct).where(SOPSheetProduct.sheet_id == sheet_id, SOPSheetProduct.material_id == material_id)).first()
    if sp:
        session.delete(sp)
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
    company_id = request.state.company["id"]
    sheet = session.exec(select(SOPSheet).where(SOPSheet.id == sheet_id, SOPSheet.company_id == company_id)).first()
    if not sheet:
        raise HTTPException(status_code=404, detail="Sheet not found")
        
    for index, mat_id in enumerate(data.material_ids):
        sp = session.exec(
            select(SOPSheetProduct).where(SOPSheetProduct.sheet_id == sheet_id, SOPSheetProduct.material_id == mat_id)
        ).first()
        if sp:
            sp.display_order = index
            session.add(sp)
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
    company_id = request.state.company["id"]
    source_sheet = session.exec(select(SOPSheet).where(SOPSheet.id == sheet_id, SOPSheet.company_id == company_id)).first()
    target_sheet = session.exec(select(SOPSheet).where(SOPSheet.id == data.target_sheet_id, SOPSheet.company_id == company_id)).first()
    
    if not source_sheet or not target_sheet:
        raise HTTPException(status_code=404, detail="Sheet not found")
        
    sp = session.exec(select(SOPSheetProduct).where(SOPSheetProduct.sheet_id == sheet_id, SOPSheetProduct.material_id == material_id)).first()
    if not sp:
        raise HTTPException(status_code=404, detail="Product not found in current sheet")
        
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

class SOPMatrixRow(BaseModel):
    material_id: int
    product_sku: str
    product_name: str
    initial_stock: int
    unit_cost: float
    months: List[SOPMonthData]

class SOPMatrixResponse(BaseModel):
    rows: List[SOPMatrixRow]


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
    
    if not material_ids:
        return SOPMatrixResponse(rows=[])
        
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
        Sale.issue_date <= end_date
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
        
        initial_stock = inv_item.quantity
            
        months_data = []
        temp_months = []
        
        for idx, (y, m) in enumerate(months_range):
            target = target_map.get((mat_id, y, m))
            t_qty = target.target_qty if target else 0
            t_price = target.target_price if target else 0.0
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
                available_stock = (prev_m["available_stock"] - prev_venda) + planned_purchase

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
                revenue=rev
            ))
            
        inv_item = inventory_map.get(mat_id)
        unit_cost = inv_item.cost_price if inv_item else 0.0
        
        rows.append(SOPMatrixRow(
            material_id=mat_id,
            product_sku=clean_sku or str(mat_id),
            product_name=display_name,
            initial_stock=initial_stock,
            unit_cost=unit_cost,
            months=months_data
        ))
        
    return SOPMatrixResponse(rows=rows)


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
    company_id = request.state.company["id"]
    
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
            
        if update.target_qty is not None:
            target.target_qty = update.target_qty
        if update.target_price is not None:
            target.target_price = update.target_price
        if update.planned_purchase_qty is not None:
            target.planned_purchase_qty = update.planned_purchase_qty
            
        target.updated_at = datetime.utcnow()

    session.commit()
    return {"status": "ok"}


class ExportPurchaseRequest(BaseModel):
    year: int

from app.modules.purchase.models import ImportOperation, PurchaseOrder, PurchaseItem
from app.modules.inventory.models import Inventory
from collections import defaultdict
import calendar

@router.post("/export-purchase")
def export_planned_purchases(
    request: Request,
    payload: ExportPurchaseRequest,
    session: Session = Depends(get_tenant_db_sync)
):
    """
    Exporta as compras planejadas para o módulo de Compras, criando 
    ImportOperations, PurchaseOrders e PurchaseItems agrupados por mês.
    """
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
    items_created = 0
    
    for month, month_targets in grouped_targets.items():
        # Cria operação para este mês
        month_name = calendar.month_name[month] or str(month)
        op_name = f"S&OP Import - {month_name}/{payload.year}"
        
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
        session.flush() # Para pegar o op.id
        
        # Cria um container genérico (PurchaseOrder)
        order = PurchaseOrder(
            company_id=company_id,
            operation_id=op.id,
            name="Container Principal",
            status="Em elaboração"
        )
        session.add(order)
        session.flush()
        
        # Adiciona os itens
        for t in month_targets:
            # Buscar info no inventário
            inv = session.exec(
                select(Inventory).where(
                    Inventory.company_id == company_id,
                    Inventory.material_id == t.material_id
                )
            ).first()
            
            p_name = inv.product_name if inv else f"Material {t.material_id}"
            p_sku = inv.sku.strip() if inv and inv.sku else ""
            
            item = PurchaseItem(
                company_id=company_id,
                order_id=order.id,
                product_name=p_name,
                product_sku=p_sku,
                ncm_code="N/A",  # Preenchimento padrão necessário
                quantity=t.planned_purchase_qty,
                quantity_per_carton=1,
                unit_exw=0,
                unit_fob=0
            )
            session.add(item)
            items_created += 1
            
        operations_created += 1
        
    session.commit()
        
    return {
        "status": "ok", 
        "message": f"Sucesso! {operations_created} operações e {items_created} itens criados no módulo de Compras."
    }

