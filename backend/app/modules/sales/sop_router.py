from fastapi import APIRouter, Depends, Query, Request, HTTPException
from sqlmodel import Session, select, func
from typing import List, Optional, Dict
from pydantic import BaseModel
from datetime import date, datetime
import calendar

from sqlalchemy.ext.asyncio import AsyncSession
from app.core.dependencies import get_tenant_db_sync, get_tenant_db
from app.modules.sales.models import SaleItem, Sale, SOPTarget
from app.modules.inventory.models import Inventory, ProductProfile

router = APIRouter(prefix="/sop", tags=["S&OP"])

class SOPMonthData(BaseModel):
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
    initial_stock: int
    months: List[SOPMonthData]

class SOPMatrixResponse(BaseModel):
    year: int
    rows: List[SOPMatrixRow]

@router.get("/matrix", response_model=SOPMatrixResponse)
def get_sop_matrix(
    request: Request,
    year: int = Query(..., description="Ano para carregar a matriz"),
    session: Session = Depends(get_tenant_db_sync)
):
    company_id = request.state.company["id"]
    
    # Build allowlist: only products with a visible ProductProfile should appear
    visible_skus = set(
        session.execute(
            select(ProductProfile.product_sku).where(
                ProductProfile.company_id == company_id,
                ProductProfile.is_hidden == False,  # noqa: E712
            )
        ).scalars().all()
    )

    # 1. Fetch all inventory, keep only visible products
    inventory_items = session.exec(
        select(Inventory).where(Inventory.company_id == company_id)
    ).all()
    
    inventory_map = {}
    material_sku_map = {}
    for item in inventory_items:
        clean_sku = (item.sku or "").strip()
        if clean_sku in visible_skus:
            inventory_map[item.material_id] = item.quantity
            material_sku_map[item.material_id] = clean_sku

    # 2. Fetch SOP Targets for the year, filter to visible only
    targets_db = session.exec(
        select(SOPTarget).where(SOPTarget.company_id == company_id, SOPTarget.year == year)
    ).all()
    
    # Build a set of visible material_ids from inventory for cross-referencing targets
    visible_material_ids = set(inventory_map.keys())
    targets = [t for t in targets_db if t.material_id in visible_material_ids]
    
    target_map = {} # (material_id, month) -> SOPTarget
    for t in targets:
        target_map[(t.material_id, t.month)] = t

    # 3. Fetch consolidated sales per month for the year
    start_date = date(year, 1, 1)
    end_date = date(year, 12, 31)
    
    # We join SaleItem and Sale to group by month
    # But for simplicity, let's fetch all relevant items and aggregate in Python
    # Since sqlite/pg date functions differ, python is safer for generic code here
    
    sales_query = select(SaleItem.code, SaleItem.quantity, SaleItem.name, Sale.issue_date).join(Sale).where(
        Sale.company_id == company_id,
        Sale.issue_date >= start_date,
        Sale.issue_date <= end_date
    )
    sales_data = session.exec(sales_query).all()
    
    consolidated_map = {} # (material_id, month) -> qty
    for code_str, qty, name, issue_date in sales_data:
        try:
            mat_id = int(code_str) if code_str else 0
        except ValueError:
            mat_id = 0
        month = issue_date.month
        key = (mat_id, month)
        consolidated_map[key] = consolidated_map.get(key, 0) + qty

    # 4. Current date for forecast logic
    today = date.today()
    current_month = today.month if today.year == year else -1
    
    # Build matrix
    rows = []
    # Unique materials from inventory + targets
    all_materials = set(inventory_map.keys()) | {t.material_id for t in targets}
    
    for mat_id in all_materials:
        # Assuming we can get the sku from somewhere, for now fallback to string ID
        sku = str(mat_id) 
        # try to find name in sales to use as sku label
        for code_str, qty, s_name, issue_date in sales_data:
            try:
                s_mat_id = int(code_str) if code_str else 0
            except ValueError:
                s_mat_id = 0
                
            if s_mat_id == mat_id and s_name:
                sku = s_name
                break

        current_stock = inventory_map.get(mat_id, 0)
        clean_sku = material_sku_map.get(mat_id, "")
        
        # Calculate YTD sales to approximate the Initial Stock at Jan 1st
        ytd_sales = sum([consolidated_map.get((mat_id, m), 0) for m in range(1, current_month + 1)])
        
        # Monthly stock levels at the start of each month (1st day of month) for 2026
        # Data provided directly by the user
        monthly_start_stock_2026 = {
            "5018": {1: 0, 2: 0, 3: 232, 4: 239, 5: 208, 6: 166},  # 2 L - 127v
            "5019": {1: 0, 2: 0, 3: 233, 4: 208, 5: 171, 6: 125},  # 2 L - 220v
            "5012": {1: 0, 2: 0, 3: 695, 4: 724, 5: 601, 6: 467},  # 2,5 L - 127v
            "5013": {1: 0, 2: 0, 3: 698, 4: 739, 5: 592, 6: 449},  # 2,5 L - 220v
            "5002": {1: 849, 2: 797, 3: 741, 4: 642, 5: 575, 6: 536},  # 4.5D - 127V
            "5003": {1: 1245, 2: 1205, 3: 1177, 4: 1133, 5: 1101, 6: 1064}, # 4.5D - 220v
            "5016": {1: 0, 2: 0, 3: 670, 4: 717, 5: 690, 6: 640},  # 4.5A - 127v
            "5017": {1: 0, 2: 0, 3: 670, 4: 720, 5: 689, 6: 604},  # 4.5A - 220v
            "5014": {1: 0, 2: 0, 3: 417, 4: 449, 5: 375, 6: 222},  # 8 L - 127v
            "5015": {1: 0, 2: 0, 3: 512, 4: 637, 5: 580, 6: 451},  # 8 L - 220v
            "5000": {1: 506, 2: 446, 3: 412, 4: 734, 5: 653, 6: 586},  # 12L - 127V
            "5001": {1: 387, 2: 318, 3: 299, 4: 777, 5: 721, 6: 680},  # 12L - 220v
        }
        
        # Determina o estoque inicial no primeiro dia do ano (1 de Janeiro)
        if year == 2026 and clean_sku in monthly_start_stock_2026:
            initial_stock = monthly_start_stock_2026[clean_sku][1]
        elif year == today.year:
            initial_stock = current_stock + ytd_sales
        else:
            initial_stock = current_stock  # Fallback
            
        months_data = []
        running_stock = initial_stock
        temp_months = {}
        for m in range(1, 13):
            # Target
            target = target_map.get((mat_id, m))
            t_qty = target.target_qty if target else 0
            t_price = target.target_price if target else 0.0
            planned_purchase = target.planned_purchase_qty if (target and target.planned_purchase_qty) else 0
            
            # Consolidated
            c_qty = consolidated_map.get((mat_id, m), 0)
            
            # Forecast (only makes sense for current month)
            f_qty = 0
            if m == current_month:
                days_passed = today.day
                days_in_month = calendar.monthrange(today.year, today.month)[1]
                if days_passed > 0:
                    daily_rate = c_qty / days_passed
                    f_qty = int(daily_rate * days_in_month)
            
            # Revenue calculation
            if m < current_month:
                rev = c_qty * t_price
            elif m == current_month:
                rev = max(c_qty, f_qty) * t_price
            else:
                rev = t_qty * t_price
                
            # 1. Determine the start stock for the month before applying current month's purchases
            if m == 1:
                start_stock = initial_stock
            else:
                prev_m = temp_months[m - 1]
                prev_venda = 0
                if m - 1 < current_month:
                    prev_venda = prev_m["c_qty"]
                elif m - 1 == current_month:
                    prev_venda = max(prev_m["c_qty"], prev_m["f_qty"], prev_m["t_qty"])
                else:
                    prev_venda = prev_m["t_qty"]
                
                # Start stock is the previous month's available stock minus previous month's sales
                start_stock = prev_m["phys_stock"] - prev_venda
            
            # 2. For 2026, override the start stock for past/current historical months (Jan-Jun) with real data
            if year == 2026 and clean_sku in monthly_start_stock_2026 and m <= 6:
                start_stock = monthly_start_stock_2026[clean_sku][m]
                
            # 3. The available physical stock displayed for month m is start stock + current month's purchases
            phys_stock = start_stock + planned_purchase
            
            # Save to temp dict for the next month's projection reference
            temp_months[m] = {
                "phys_stock": phys_stock,
                "planned_purchase": planned_purchase,
                "c_qty": c_qty,
                "f_qty": f_qty,
                "t_qty": t_qty
            }
            
            months_data.append(SOPMonthData(
                month=m,
                consolidated_qty=c_qty,
                forecast_qty=f_qty,
                target_qty=t_qty,
                target_price=t_price,
                physical_stock=start_stock,
                planned_purchase_qty=planned_purchase,
                projected_stock=start_stock + planned_purchase,  # Estoque = physical + projetado
                revenue=rev
            ))
            
        rows.append(SOPMatrixRow(
            material_id=mat_id,
            product_sku=sku,
            initial_stock=initial_stock,
            months=months_data
        ))

    return SOPMatrixResponse(year=year, rows=rows)

class SOPTargetInput(BaseModel):
    material_id: int
    month: int
    target_qty: int
    target_price: float
    planned_purchase_qty: int

class SOPBulkUpdateRequest(BaseModel):
    year: int
    targets: List[SOPTargetInput]

@router.post("/targets")
def update_sop_targets(
    request: Request,
    payload: SOPBulkUpdateRequest,
    session: Session = Depends(get_tenant_db_sync)
):
    company_id = request.state.company["id"]
    year = payload.year
    for item in payload.targets:
        target = session.exec(
            select(SOPTarget).where(
                SOPTarget.company_id == company_id,
                SOPTarget.material_id == item.material_id,
                SOPTarget.year == year,
                SOPTarget.month == item.month
            )
        ).first()
        
        if target:
            target.target_qty = item.target_qty
            target.target_price = item.target_price
            target.planned_purchase_qty = item.planned_purchase_qty
            target.updated_at = datetime.utcnow()
            session.add(target)
        else:
            new_target = SOPTarget(
                company_id=company_id,
                material_id=item.material_id,
                year=year,
                month=item.month,
                target_qty=item.target_qty,
                target_price=item.target_price,
                planned_purchase_qty=item.planned_purchase_qty
            )
            session.add(new_target)
            
    session.commit()
    return {"status": "success", "updated_count": len(payload.targets)}

class SOPExportPurchaseRequest(BaseModel):
    year: int
    month: int

@router.post("/export-purchase")
async def export_sop_to_purchase(
    request: Request,
    payload: SOPExportPurchaseRequest,
    session: AsyncSession = Depends(get_tenant_db)
):
    try:
        company_id = request.state.company["id"]
        year = payload.year
        month = payload.month
        
        # 1. Fetch SOP targets for the given year and month with planned_purchase_qty > 0
        from sqlalchemy import select
        from app.modules.sales.models import SOPTarget, AdsProductGroup, AdsProductGroupItem
        result = await session.execute(
            select(SOPTarget).where(
                SOPTarget.company_id == company_id,
                SOPTarget.year == year,
                SOPTarget.month == month,
                SOPTarget.planned_purchase_qty > 0
            )
        )
        targets = result.scalars().all()
        
        if not targets:
            raise HTTPException(status_code=400, detail="Nenhuma compra planejada encontrada para este mês.")

        from app.modules.purchase.models import ImportOperation, PurchaseOrder, PurchaseItem, PurchaseItemVariant
        from app.modules.inventory.models import Inventory

        # 2. Create ImportOperation
        month_names = ["", "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"]
        month_name = month_names[month] if 1 <= month <= 12 else str(month)
        
        operation = ImportOperation(
            company_id=company_id,
            name=f"Importação S&OP - {month_name}/{year}",
            description=f"Operação gerada automaticamente via exportação S&OP.",
            status="planning"
        )
        session.add(operation)
        await session.flush()

        # 3. Create Container (PurchaseOrder)
        container = PurchaseOrder(
            operation_id=operation.id,
            name=f"Lote 1 - {month_name}",
            status="negociacao",
            exchange_rate=1.0
        )
        session.add(container)
        await session.flush()

        # 4. Map Inventory Items
        material_ids = [t.material_id for t in targets]
        inv_result = await session.execute(
            select(Inventory).where(Inventory.company_id == company_id, Inventory.material_id.in_(material_ids))
        )
        inventory_items = inv_result.scalars().all()
        inv_map = {item.material_id: item for item in inventory_items}
        
        # Map target -> SKU
        target_skus = []
        for target in targets:
            inv_item = inv_map.get(target.material_id)
            sku = inv_item.sku.strip() if inv_item and inv_item.sku else str(target.material_id)
            target_skus.append({"target": target, "sku": sku, "inv_item": inv_item})
            
        # 5. Fetch AdsProductGroups for the targeted SKUs
        all_skus = [t["sku"] for t in target_skus]
        group_items_result = await session.execute(
            select(AdsProductGroupItem, AdsProductGroup)
            .join(AdsProductGroup, AdsProductGroup.id == AdsProductGroupItem.group_id)
            .where(
                AdsProductGroupItem.company_id == company_id,
                AdsProductGroupItem.product_sku.in_(all_skus)
            )
        )
        sku_to_group = {}
        group_map = {}
        for group_item, group in group_items_result.all():
            sku_to_group[group_item.product_sku.strip()] = group.id
            if group.id not in group_map:
                group_map[group.id] = group

        # 6. Load Catalog Service Data
        from app.modules.purchase.service import get_product_catalog, recalculate_order
        catalog_items = await get_product_catalog(session, company_id)
        
        # Build map: catalog_item by SKU
        catalog_sku_map = {}
        for cat_item in catalog_items:
            if cat_item.product_sku:
                catalog_sku_map[cat_item.product_sku.strip()] = {"item": cat_item, "variant": None}
            for var in cat_item.variants:
                if var.sku:
                    catalog_sku_map[var.sku.strip()] = {"item": cat_item, "variant": var}

        # 7. Group targets by AdsProductGroup
        # group_id -> [ target_info, ... ]
        grouped_targets = {}
        unmatched_targets = []

        for t_info in target_skus:
            sku = t_info["sku"]
            group_id = sku_to_group.get(sku)
            if group_id:
                if group_id not in grouped_targets:
                    grouped_targets[group_id] = []
                grouped_targets[group_id].append(t_info)
            else:
                unmatched_targets.append(t_info)

        # 8. Create Purchase Items and Variants
        # 8.1 Process AdsProductGroup matched groups
        for group_id, targets_info in grouped_targets.items():
            ads_group = group_map[group_id]
            
            # Check if this group maps to an existing Catalog Item
            # We match if ANY SKU in this group matches a Catalog Item
            cat_item = None
            for t_info in targets_info:
                if t_info["sku"] in catalog_sku_map:
                    cat_item = catalog_sku_map[t_info["sku"]]["item"]
                    break
            
            # Determine voltage mode
            voltage_mode = "dual" if len(targets_info) > 1 else "single"
            if cat_item and cat_item.voltage_mode == "dual":
                voltage_mode = "dual" # Keep dual if catalog says so

            total_qty = sum(t["target"].planned_purchase_qty for t in targets_info)
            
            # Use Catalog Item data if available, otherwise use AdsGroup Name
            base_data = {
                "company_id": company_id,
                "order_id": container.id,
                "product_name": cat_item.product_name if cat_item else ads_group.name,
                "product_sku": cat_item.product_sku if cat_item and voltage_mode == "single" else None,
                "photo_url": cat_item.photo_url if cat_item else None,
                "ncm_code": cat_item.ncm_code if cat_item else "00000000",
                "description": cat_item.description if cat_item else None,
                "supplier": cat_item.supplier if cat_item else None,
                "exporter": cat_item.exporter if cat_item else None,
                "quantity": total_qty,
                "quantity_per_carton": getattr(cat_item, 'quantity_per_carton', 1) if cat_item else 1,
                "carton_length": cat_item.carton_length if cat_item else None,
                "carton_width": cat_item.carton_width if cat_item else None,
                "carton_height": cat_item.carton_height if cat_item else None,
                "carton_cbm": cat_item.carton_cbm if cat_item else None,
                "carton_net_weight": cat_item.carton_net_weight if cat_item else None,
                "carton_gross_weight": cat_item.carton_gross_weight if cat_item else None,
                "voltage_mode": voltage_mode,
                "voltage": cat_item.voltage if cat_item and voltage_mode == "single" else ("BIVOLT" if voltage_mode == "single" else None),
                "unit_fob": cat_item.unit_fob if cat_item else 0.0,
                "unit_exw": cat_item.unit_exw if cat_item else 0.0,
                "sale_price": cat_item.sale_price if cat_item else 0.0,
                # Taxes
                "ii_tax_rate": getattr(cat_item, 'ii_tax_rate', 0.0) if cat_item else 0.0,
                "ipi_tax_rate": getattr(cat_item, 'ipi_tax_rate', 0.0) if cat_item else 0.0,
                "pis_tax_rate": getattr(cat_item, 'pis_tax_rate', 0.0) if cat_item else 0.0,
                "cofins_tax_rate": getattr(cat_item, 'cofins_tax_rate', 0.0) if cat_item else 0.0,
                "icms_rate": getattr(cat_item, 'icms_rate', 0.0) if cat_item else 0.0,
            }
            
            p_item = PurchaseItem(**base_data)
            session.add(p_item)
            await session.flush()
            
            # Variants
            if voltage_mode == "dual":
                total_fob_sum = 0
                for t_info in targets_info:
                    sku = t_info["sku"]
                    var_qty = t_info["target"].planned_purchase_qty
                    
                    # Try to find corresponding variant in catalog
                    cat_variant = None
                    if sku in catalog_sku_map:
                        cat_variant = catalog_sku_map[sku]["variant"]
                        
                    # Infer voltage from SKU or Inventory Name if no catalog variant exists
                    inv_name = str(t_info["inv_item"].product_name).upper() if t_info["inv_item"] and getattr(t_info["inv_item"], 'product_name', None) else ""
                    sku_upper = sku.upper()
                    if cat_variant:
                        voltage_str = cat_variant.voltage
                    elif "220V" in sku_upper or "220V" in inv_name:
                        voltage_str = "220V"
                    elif "127V" in sku_upper or "110V" in sku_upper or "127V" in inv_name or "110V" in inv_name:
                        voltage_str = "127V"
                    else:
                        voltage_str = "BIVOLT"
                    
                    fob_unit = cat_variant.fob_unit_price if cat_variant else (cat_item.unit_fob if cat_item else 0.0)
                    selling_price = cat_variant.selling_price if cat_variant else (cat_item.sale_price if cat_item else 0.0)
                    
                    total_fob_sum += (var_qty * fob_unit)
                    
                    variant = PurchaseItemVariant(
                        item_id=p_item.id,
                        voltage=voltage_str,
                        quantity=var_qty,
                        fob_unit_price=fob_unit,
                        selling_price=selling_price,
                        sku=sku
                    )
                    session.add(variant)
                
                # Update parent FOB
                if total_qty > 0:
                    p_item.unit_fob = round(total_fob_sum / total_qty, 4)
            else:
                # Single variant just to hold the SKU
                t_info = targets_info[0]
                variant = PurchaseItemVariant(
                    item_id=p_item.id,
                    voltage=p_item.voltage or "BIVOLT",
                    quantity=total_qty,
                    fob_unit_price=p_item.unit_fob,
                    selling_price=p_item.sale_price,
                    sku=t_info["sku"]
                )
                session.add(variant)


        # 8.2 Process Unmatched Targets
        for t_info in unmatched_targets:
            sku = t_info["sku"]
            inv_item = t_info["inv_item"]
            qty = t_info["target"].planned_purchase_qty
            
            # Check if this single item maps to catalog
            cat_item = None
            if sku in catalog_sku_map:
                cat_item = catalog_sku_map[sku]["item"]
                
            name = cat_item.product_name if cat_item else (inv_item.product_name if inv_item and getattr(inv_item, 'product_name', None) else f"SKU: {sku}")
            voltage_mode = cat_item.voltage_mode if cat_item else "single"
            
            inv_name_upper = str(inv_item.product_name).upper() if inv_item and getattr(inv_item, 'product_name', None) else ""
            sku_upper = sku.upper()
            if cat_item and voltage_mode == "single":
                inferred_voltage = cat_item.voltage
            elif "220V" in sku_upper or "220V" in inv_name_upper:
                inferred_voltage = "220V"
            elif "127V" in sku_upper or "110V" in sku_upper or "127V" in inv_name_upper or "110V" in inv_name_upper:
                inferred_voltage = "127V"
            else:
                inferred_voltage = "BIVOLT"

            base_data = {
                "company_id": company_id,
                "order_id": container.id,
                "product_name": name[:255],
                "product_sku": cat_item.product_sku if cat_item else sku,
                "photo_url": cat_item.photo_url if cat_item else None,
                "ncm_code": cat_item.ncm_code if cat_item else "00000000",
                "description": cat_item.description if cat_item else None,
                "supplier": cat_item.supplier if cat_item else None,
                "exporter": cat_item.exporter if cat_item else None,
                "quantity": qty,
                "quantity_per_carton": getattr(cat_item, 'quantity_per_carton', 1) if cat_item else 1,
                "carton_length": cat_item.carton_length if cat_item else None,
                "carton_width": cat_item.carton_width if cat_item else None,
                "carton_height": cat_item.carton_height if cat_item else None,
                "carton_cbm": cat_item.carton_cbm if cat_item else None,
                "carton_net_weight": cat_item.carton_net_weight if cat_item else None,
                "carton_gross_weight": cat_item.carton_gross_weight if cat_item else None,
                "voltage_mode": voltage_mode,
                "voltage": inferred_voltage,
                "unit_fob": cat_item.unit_fob if cat_item else 0.0,
                "unit_exw": cat_item.unit_exw if cat_item else 0.0,
                "sale_price": cat_item.sale_price if cat_item else 0.0,
                # Taxes
                "ii_tax_rate": getattr(cat_item, 'ii_tax_rate', 0.0) if cat_item else 0.0,
                "ipi_tax_rate": getattr(cat_item, 'ipi_tax_rate', 0.0) if cat_item else 0.0,
                "pis_tax_rate": getattr(cat_item, 'pis_tax_rate', 0.0) if cat_item else 0.0,
                "cofins_tax_rate": getattr(cat_item, 'cofins_tax_rate', 0.0) if cat_item else 0.0,
                "icms_rate": getattr(cat_item, 'icms_rate', 0.0) if cat_item else 0.0,
            }
            p_item = PurchaseItem(**base_data)
            session.add(p_item)
            await session.flush()
            
            cat_variant = catalog_sku_map[sku]["variant"] if sku in catalog_sku_map else None
            voltage_str = cat_variant.voltage if cat_variant else p_item.voltage
            fob_unit = cat_variant.fob_unit_price if cat_variant else p_item.unit_fob
            selling_price = cat_variant.selling_price if cat_variant else p_item.sale_price
            
            variant = PurchaseItemVariant(
                item_id=p_item.id,
                voltage=voltage_str,
                quantity=qty,
                fob_unit_price=fob_unit,
                selling_price=selling_price,
                sku=sku
            )
            session.add(variant)

        await session.commit()
        
        # 9. Recalculate Order
        await recalculate_order(session, container.id)
        
        return {"status": "success", "operation_id": operation.id}
        
    except HTTPException:
        raise
    except Exception as e:
        await session.rollback()
        import traceback
        tb = traceback.format_exc()
        print(f"ERROR EXPORTING: {tb}")
        raise HTTPException(status_code=500, detail=f"Erro interno: {str(e)}")
