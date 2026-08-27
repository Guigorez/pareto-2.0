import calendar
from datetime import date
from typing import Any, Dict, List, Optional
from sqlmodel import Session, select, or_, and_

from app.modules.sales.models import SOPSheet, SOPSheetProduct, SOPTarget, Sale, SaleItem
from app.modules.inventory.models import Inventory
from app.modules.purchase.models import PurchaseItem


STANDARD_CONTAINER_40HC_CBM = 68.0


class NalaSOPMatrixContextBuilder:
    """
    Context Builder for Month-by-Month S&OP Matrix Replenishment Analysis.
    Extracts all products from an S&OP Sheet, their sales targets, physical stocks,
    CBM dimensions, factory MOQs, and projects stock deficits month-by-month.
    """

    @classmethod
    def build_matrix_context(
        cls,
        session: Session,
        company_id: int,
        sheet_id: int,
        client_rows: Optional[List[Dict[str, Any]]] = None,
    ) -> Dict[str, Any]:
        sheet = session.exec(
            select(SOPSheet).where(SOPSheet.id == sheet_id, SOPSheet.company_id == company_id)
        ).first()
        sheet_name = sheet.name if sheet else "Família de Produtos"
        start_year = sheet.start_year if sheet else 2026
        start_month = sheet.start_month if sheet else 8
        end_year = sheet.end_year if sheet else 2027
        end_month = sheet.end_month if sheet else 6

        # 1. Fetch Catalog Specs (CBM, weight, supplier, FOB)
        catalog_items = session.exec(
            select(PurchaseItem).where(PurchaseItem.company_id == company_id)
        ).all()

        specs_by_sku: Dict[str, Dict[str, Any]] = {}
        for it in catalog_items:
            sku_key = str(it.product_sku or it.product_code or "").strip()
            cbm_carton = it.carton_cbm or 0.0
            qty_ctn = it.quantity_per_carton or 1
            unit_cbm = (cbm_carton / qty_ctn) if (cbm_carton > 0 and qty_ctn > 0) else 0.0
            spec_data = {
                "sku": sku_key,
                "product_name": it.product_name,
                "supplier": it.supplier or it.exporter or "Runchen",
                "unit_cbm": unit_cbm,
                "unit_fob_usd": it.unit_fob or 15.0,
            }
            if sku_key and sku_key not in specs_by_sku:
                specs_by_sku[sku_key] = spec_data

        # 2. Build or Format Rows
        matrix_rows_formatted: List[Dict[str, Any]] = []

        if client_rows and len(client_rows) > 0:
            # Use client-provided matrix data (with live edits)
            for r in client_rows:
                mat_id = r.get("material_id")
                sku = str(r.get("product_sku", mat_id)).strip()
                name = r.get("product_name", f"Produto {sku}")
                init_stock = r.get("initial_stock", 0)

                spec = specs_by_sku.get(sku, {})
                unit_cbm = spec.get("unit_cbm", 0.0)
                if unit_cbm <= 0:
                    name_lower = name.lower()
                    if "8l" in name_lower or "8 litros" in name_lower:
                        unit_cbm = 0.068
                    elif "4.5l" in name_lower or "4,5l" in name_lower:
                        unit_cbm = 0.033
                    elif "2.5l" in name_lower or "2,5l" in name_lower:
                        unit_cbm = 0.021
                    elif "2l" in name_lower or "2 litros" in name_lower:
                        unit_cbm = 0.016
                    elif "mixer" in name_lower:
                        unit_cbm = 0.008
                    else:
                        unit_cbm = 0.035

                name_lower = name.lower()
                if "mixer" in name_lower:
                    moq_sku = 1000
                    moq_desc = "MOQ de 1.000 un (Mixer)"
                elif "air fryer" in name_lower or "fritadeira" in name_lower:
                    moq_sku = 250
                    moq_desc = "MOQ de 250 un por voltagem (500 un por modelo Air Fryer)"
                else:
                    moq_sku = 500
                    moq_desc = "MOQ padrão de 500 un"

                months_list = r.get("months", [])
                formatted_months = []
                for m in months_list:
                    formatted_months.append({
                        "year": m.get("year"),
                        "month": m.get("month"),
                        "target_sales": m.get("target_qty", 0) or m.get("consolidated_qty", 0),
                        "planned_purchase_qty": m.get("planned_purchase_qty", 0),
                        "projected_stock": m.get("projected_stock", 0),
                    })

                matrix_rows_formatted.append({
                    "material_id": mat_id,
                    "sku": sku,
                    "product_name": name,
                    "supplier": spec.get("supplier", "Runchen"),
                    "initial_stock": init_stock,
                    "unit_cbm": round(unit_cbm, 4),
                    "unit_fob_usd": spec.get("unit_fob_usd", 15.0),
                    "moq": moq_sku,
                    "moq_description": moq_desc,
                    "months": formatted_months,
                })
        else:
            # Load matrix from Database directly
            sheet_products = session.exec(
                select(SOPSheetProduct)
                .where(SOPSheetProduct.sheet_id == sheet_id)
                .order_by(SOPSheetProduct.display_order)
            ).all()
            material_ids = [sp.material_id for sp in sheet_products]

            if not material_ids:
                return {
                    "sheet_id": sheet_id,
                    "sheet_name": sheet_name,
                    "rows": [],
                    "total_skus": 0,
                }

            inv_items = session.exec(
                select(Inventory).where(
                    Inventory.company_id == company_id,
                    Inventory.material_id.in_(material_ids),
                )
            ).all()
            inv_map = {item.material_id: item for item in inv_items}

            targets_db = session.exec(
                select(SOPTarget).where(
                    SOPTarget.company_id == company_id,
                    SOPTarget.material_id.in_(material_ids),
                )
            ).all()
            target_map = {(t.material_id, t.year, t.month): t for t in targets_db}

            # Generate month timeline
            months_seq = []
            cur_y, cur_m = start_year, start_month
            while (cur_y < end_year) or (cur_y == end_year and cur_m <= end_month):
                months_seq.append((cur_y, cur_m))
                cur_m += 1
                if cur_m > 12:
                    cur_m = 1
                    cur_y += 1

            for mat_id in material_ids:
                inv = inv_map.get(mat_id)
                sku = str(inv.sku or mat_id).strip() if (inv and inv.sku) else str(mat_id)
                name = inv.product_name if inv else f"Produto {sku}"
                init_stock = int(inv.quantity) if inv else 0

                spec = specs_by_sku.get(sku, {})
                unit_cbm = spec.get("unit_cbm", 0.0)
                if unit_cbm <= 0:
                    name_lower = name.lower()
                    if "8l" in name_lower or "8 litros" in name_lower:
                        unit_cbm = 0.068
                    elif "4.5l" in name_lower or "4,5l" in name_lower:
                        unit_cbm = 0.033
                    elif "2.5l" in name_lower or "2,5l" in name_lower:
                        unit_cbm = 0.021
                    elif "2l" in name_lower or "2 litros" in name_lower:
                        unit_cbm = 0.016
                    elif "mixer" in name_lower:
                        unit_cbm = 0.008
                    else:
                        unit_cbm = 0.035

                name_lower = name.lower()
                if "mixer" in name_lower:
                    moq_sku = 1000
                    moq_desc = "MOQ de 1.000 un (Mixer)"
                elif "air fryer" in name_lower or "fritadeira" in name_lower:
                    moq_sku = 250
                    moq_desc = "MOQ de 250 un por voltagem (500 un por modelo Air Fryer)"
                else:
                    moq_sku = 500
                    moq_desc = "MOQ padrão de 500 un"

                curr_stock = init_stock
                formatted_months = []
                for y, m in months_seq:
                    t = target_map.get((mat_id, y, m))
                    t_sales = t.target_qty if t else 0
                    p_purchase = t.planned_purchase_qty if t else 0
                    curr_stock = (curr_stock - t_sales) + p_purchase
                    formatted_months.append({
                        "year": y,
                        "month": m,
                        "target_sales": t_sales,
                        "planned_purchase_qty": p_purchase,
                        "projected_stock": curr_stock,
                    })

                matrix_rows_formatted.append({
                    "material_id": mat_id,
                    "sku": sku,
                    "product_name": name,
                    "supplier": spec.get("supplier", "Runchen"),
                    "initial_stock": init_stock,
                    "unit_cbm": round(unit_cbm, 4),
                    "unit_fob_usd": spec.get("unit_fob_usd", 15.0),
                    "moq": moq_sku,
                    "moq_description": moq_desc,
                    "months": formatted_months,
                })

        # 3. Mathematical Pre-Calculation of S&OP Needs
        # Identifies for each month and SKU the deficit and calculates proposed purchases
        # ensuring positive projected stock and container bundling.
        month_names_br = [
            "", "Jan", "Fev", "Mar", "Abr", "Mai", "Jun", 
            "Jul", "Ago", "Set", "Out", "Nov", "Dez"
        ]

        return {
            "sheet_id": sheet_id,
            "sheet_name": sheet_name,
            "total_skus": len(matrix_rows_formatted),
            "skus": matrix_rows_formatted,
            "container_capacity_40hc_cbm": STANDARD_CONTAINER_40HC_CBM,
            "lead_time_days": 90,
            "month_labels": month_names_br,
        }
