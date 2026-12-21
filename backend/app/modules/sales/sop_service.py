"""S&OP matrix calculation, monthly projections, and planned-purchase export service."""

from __future__ import annotations

import calendar
import re
from collections import defaultdict
from datetime import date, datetime
from typing import Any

from fastapi import HTTPException
from sqlmodel import Session, and_, func, or_, select

from app.modules.config.models import AppConfig
from app.modules.finance.models import FinancialPosting
from app.modules.inventory.models import Inventory, ProductProfile
from app.modules.purchase.models import ImportOperation, PurchaseItem, PurchaseOrder
from app.modules.sales.analytics_service import _is_valid_sale_status
from app.modules.sales.models import SOPSheet, SOPSheetProduct, SOPTarget, Sale, SaleItem
from app.modules.sales.sop_finance import calculate_sop_financials

CONTAINER_40HC_CAPACITY_CBM = 65.0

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

_SOP_CBM_LOOKUP = {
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

_MONTH_NAMES_PT = {
    1: "Janeiro",
    2: "Fevereiro",
    3: "Março",
    4: "Abril",
    5: "Maio",
    6: "Junho",
    7: "Julho",
    8: "Agosto",
    9: "Setembro",
    10: "Outubro",
    11: "Novembro",
    12: "Dezembro",
}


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
    cleaned = re.sub(
        r"\s*\b(127v|220v|127\s*v|220\s*v|bivolt|\(127v\)|\(220v\))\b",
        "",
        cleaned,
        flags=re.IGNORECASE,
    )
    cleaned = re.sub(r"\s*\b\d+\s*w\b", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned or "Produto"


def get_unit_cbm_backend(sku: str, name: str) -> float:
    if sku in CBM_CATALOG_BACKEND:
        return CBM_CATALOG_BACKEND[sku]
    fam = get_product_family_backend(name, sku)
    if "12" in fam:
        return 0.060375
    if "8" in fam:
        return 0.052297
    if "4.5" in fam:
        return 0.033240
    if "2.5" in fam:
        return 0.021327
    if "2" in fam:
        return 0.016372
    if "Kit Mixer Inox" in fam:
        return 0.0089125
    if "Kit Mixer" in fam:
        return 0.0089125
    if "Mixer Inox" in fam:
        return 0.002624
    if "Mixer" in fam:
        return 0.002496
    return 0.035


def build_sop_matrix_payload(
    session: Session,
    *,
    company_id: int,
    sheet_id: int,
    start_year: int,
    start_month: int,
    end_year: int,
    end_month: int,
    month_data_cls,
    row_cls,
    response_cls,
):
    sheet = session.exec(
        select(SOPSheet).where(SOPSheet.id == sheet_id, SOPSheet.company_id == company_id)
    ).first()
    if not sheet:
        raise HTTPException(status_code=404, detail="Sheet not found")

    sheet_products = session.exec(
        select(SOPSheetProduct)
        .where(SOPSheetProduct.sheet_id == sheet_id)
        .order_by(SOPSheetProduct.display_order)
    ).all()
    material_ids = [sp.material_id for sp in sheet_products]
    sheet_products_map = {sp.material_id: sp for sp in sheet_products}
    if not material_ids:
        return response_cls(rows=[])

    inventory_items = session.exec(
        select(Inventory).where(
            Inventory.company_id == company_id,
            Inventory.material_id.in_(material_ids),
        )
    ).all()
    inventory_map = {item.material_id: item for item in inventory_items}

    sheet_skus = {
        (item.sku or "").strip() for item in inventory_items if (item.sku or "").strip()
    } | {str(m) for m in material_ids}
    sheet_names = {
        (item.product_name or "").strip().lower()
        for item in inventory_items
        if (item.product_name or "").strip()
    }

    config_rows = session.exec(
        select(AppConfig).where(AppConfig.company_id == company_id)
    ).all()
    configs = {config.key: config.value for config in config_rows}

    catalog_filters = []
    if sheet_skus:
        catalog_filters.append(func.trim(PurchaseItem.product_sku).in_(sheet_skus))
    if sheet_names:
        catalog_filters.append(func.lower(func.trim(PurchaseItem.product_name)).in_(sheet_names))

    purchase_catalog = (
        session.exec(
            select(PurchaseItem)
            .where(PurchaseItem.company_id == company_id, or_(*catalog_filters))
            .order_by(PurchaseItem.id.desc())
        ).all()
        if catalog_filters
        else []
    )
    product_profiles = (
        session.exec(
            select(ProductProfile).where(
                ProductProfile.company_id == company_id,
                func.trim(ProductProfile.product_sku).in_(sheet_skus),
            )
        ).all()
        if sheet_skus
        else []
    )

    catalog_by_sku = {}
    catalog_by_name = {}
    for catalog_item in purchase_catalog:
        catalog_sku = (catalog_item.product_sku or "").strip()
        catalog_name = (catalog_item.product_name or "").strip().lower()
        if catalog_sku and catalog_sku not in catalog_by_sku:
            catalog_by_sku[catalog_sku] = catalog_item
        if catalog_name and catalog_name not in catalog_by_name:
            catalog_by_name[catalog_name] = catalog_item

    targets_db = session.exec(
        select(SOPTarget).where(
            SOPTarget.company_id == company_id,
            SOPTarget.material_id.in_(material_ids),
            or_(
                SOPTarget.year > start_year,
                and_(SOPTarget.year == start_year, SOPTarget.month >= start_month),
            ),
            or_(
                SOPTarget.year < end_year,
                and_(SOPTarget.year == end_year, SOPTarget.month <= end_month),
            ),
        )
    ).all()
    target_map = {(t.material_id, t.year, t.month): t for t in targets_db}

    start_date = date(start_year, start_month, 1)
    last_day = calendar.monthrange(end_year, end_month)[1]
    end_date = date(end_year, end_month, last_day)

    sales_query = (
        select(SaleItem.code, SaleItem.quantity, SaleItem.name, Sale.issue_date)
        .join(Sale)
        .where(
            Sale.company_id == company_id,
            Sale.issue_date >= start_date,
            Sale.issue_date <= end_date,
            _is_valid_sale_status(),
        )
    )
    sales_data = session.exec(sales_query).all()
    material_id_set = set(material_ids)
    consolidated_map: dict[tuple[int, int, int], int] = {}
    for code_str, qty, _name, issue_date in sales_data:
        try:
            mat_id = int(code_str) if code_str else 0
        except ValueError:
            mat_id = 0
        if mat_id in material_id_set:
            key = (mat_id, issue_date.year, issue_date.month)
            consolidated_map[key] = consolidated_map.get(key, 0) + qty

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
            price_source = (
                "manual" if has_manual_price else ("purchase_catalog" if catalog_price > 0 else "missing")
            )
            planned_purchase = target.planned_purchase_qty if target else 0
            c_qty = consolidated_map.get((mat_id, y, m), 0)

            is_past = (y < current_year) or (y == current_year and m < current_month)
            is_current = y == current_year and m == current_month
            f_qty = 0
            if is_past:
                f_qty = c_qty
            elif is_current:
                days_passed = today.day
                days_in_month = calendar.monthrange(y, m)[1]
                if days_passed > 0:
                    f_qty = int(round((c_qty / days_passed) * days_in_month))
            else:
                f_qty = t_qty

            if is_past:
                rev = c_qty * t_price
            elif is_current:
                rev = max(c_qty, f_qty) * t_price
            else:
                rev = t_qty * t_price

            current_venda = c_qty if is_past else t_qty
            if idx == 0:
                available_stock = initial_stock + planned_purchase
            else:
                prev_m = temp_months[idx - 1]
                prev_venda = prev_m["c_qty"] if prev_m["is_past"] else prev_m["t_qty"]
                available_stock = max(0, prev_m["available_stock"] - prev_venda) + planned_purchase

            temp_months.append({
                "y": y,
                "m": m,
                "c_qty": c_qty,
                "f_qty": f_qty,
                "t_qty": t_qty,
                "available_stock": available_stock,
                "venda": current_venda,
                "planned_purchase": planned_purchase,
                "is_past": is_past,
                "is_current": is_current,
            })

            months_data.append(
                month_data_cls(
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
                )
            )

        unit_cost = inv_item.cost_price if inv_item else 0.0
        catalog_item = catalog_by_sku.get(clean_sku) or catalog_by_name.get(display_name.strip().lower())
        unit_cbm, units_per_pallet = (0.035, 50)
        if clean_sku in _SOP_CBM_LOOKUP:
            unit_cbm, units_per_pallet = _SOP_CBM_LOOKUP[clean_sku]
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

        rows.append(
            row_cls(
                material_id=mat_id,
                product_sku=clean_sku or str(mat_id),
                product_name=display_name,
                initial_stock=initial_stock,
                unit_cost=unit_cost,
                unit_cbm=unit_cbm,
                units_per_pallet=units_per_pallet,
                months=months_data,
            )
        )

    postings = session.exec(
        select(FinancialPosting).where(
            FinancialPosting.company_id == company_id,
            FinancialPosting.type == "payable",
            FinancialPosting.status != "cancelled",
        )
    ).all()

    fixed_costs_by_month: dict[Any, float] = {}
    fixed_subcats = {
        "salarios",
        "pagamento_terceiros",
        "tecnologia_sistemas",
        "lisa_fixo",
        "outras_despesas_admin",
        "fixed",
        "aluguel",
        "software",
        "motoboy",
        "contabilidade",
    }
    recurring_monthly_sum = 0.0
    for p in postings:
        amt = float(p.amount or 0.0) + float(p.fines or 0.0) + float(p.interest or 0.0)
        is_fixed = (
            (p.dre_subcategory and p.dre_subcategory.lower() in fixed_subcats)
            or (p.recurrence_period == "monthly")
            or (p.dre_subcategory is None)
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
    return response_cls(rows=rows, financials=financials)


def build_consolidated_monthly_totals(
    session: Session,
    *,
    company_id: int,
    start_year: int,
    start_month: int,
    end_year: int,
    end_month: int,
    total_cls,
):
    months_range = get_months_in_range(start_year, start_month, end_year, end_month)
    targets = session.exec(
        select(SOPTarget).where(
            SOPTarget.company_id == company_id,
            SOPTarget.planned_purchase_qty > 0,
            or_(
                SOPTarget.year > start_year,
                and_(SOPTarget.year == start_year, SOPTarget.month >= start_month),
            ),
            or_(
                SOPTarget.year < end_year,
                and_(SOPTarget.year == end_year, SOPTarget.month <= end_month),
            ),
        )
    ).all()

    target_material_ids = list({t.material_id for t in targets})
    inv_items = (
        session.exec(
            select(Inventory).where(
                Inventory.company_id == company_id,
                Inventory.material_id.in_(target_material_ids),
            )
        ).all()
        if target_material_ids
        else []
    )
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

    return [
        total_cls(
            year=y,
            month=m,
            total_purchase_qty=totals_by_month[(y, m)]["qty"],
            total_cbm=round(totals_by_month[(y, m)]["cbm"], 2),
            container_40hc_count=round(
                totals_by_month[(y, m)]["cbm"] / CONTAINER_40HC_CAPACITY_CBM, 2
            ),
        )
        for (y, m) in months_range
    ]


def export_planned_purchases_to_purchase(
    session: Session,
    *,
    company_id: int,
    year: int,
) -> tuple[dict, int, int, int]:
    targets = session.exec(
        select(SOPTarget).where(
            SOPTarget.company_id == company_id,
            SOPTarget.year == year,
            SOPTarget.planned_purchase_qty > 0,
        )
    ).all()
    if not targets:
        return (
            {
                "status": "error",
                "message": "Nenhuma compra planejada encontrada para o ano selecionado.",
            },
            0,
            0,
            0,
        )

    material_ids = list({t.material_id for t in targets})
    inv_rows = session.exec(
        select(Inventory).where(
            Inventory.company_id == company_id,
            Inventory.material_id.in_(material_ids),
        )
    ).all()
    inv_by_mat = {row.material_id: row for row in inv_rows}

    grouped_targets = defaultdict(list)
    for t in targets:
        grouped_targets[t.month].append(t)

    operations_created = 0
    orders_created = 0
    items_created = 0

    for month, month_targets in grouped_targets.items():
        month_name = _MONTH_NAMES_PT.get(month, f"Mês {month}")
        last_day = calendar.monthrange(year, month)[1]
        op = ImportOperation(
            company_id=company_id,
            name=f"Importação S&OP - {month_name}/{year}",
            status="negociacao",
            date_entregue=datetime(year, month, last_day),
        )
        session.add(op)
        session.flush()
        operations_created += 1

        prepared_items = []
        for t in month_targets:
            inv = inv_by_mat.get(t.material_id)
            p_name = inv.product_name if inv else f"Material {t.material_id}"
            p_sku = inv.sku.strip() if inv and inv.sku else ""
            fam = get_product_family_backend(p_name, p_sku)
            unit_cbm = get_unit_cbm_backend(p_sku, p_name)
            prepared_items.append({
                "name": p_name,
                "sku": p_sku,
                "family": fam,
                "qty": t.planned_purchase_qty,
                "item_cbm": t.planned_purchase_qty * unit_cbm,
            })

        family_groups = defaultdict(lambda: {"items": [], "total_cbm": 0.0, "total_qty": 0})
        for item in prepared_items:
            family_groups[item["family"]]["items"].append(item)
            family_groups[item["family"]]["total_cbm"] += item["item_cbm"]
            family_groups[item["family"]]["total_qty"] += item["qty"]

        solo_containers = []
        shared_items = []
        for fam_name, fam_data in family_groups.items():
            if fam_data["total_cbm"] >= 45.0:
                solo_containers.append((fam_name, fam_data["items"]))
            else:
                shared_items.extend(fam_data["items"])

        for fam_name, items_list in solo_containers:
            order = PurchaseOrder(
                company_id=company_id,
                operation_id=op.id,
                name=f"{fam_name}",
                status="Em elaboração",
            )
            session.add(order)
            session.flush()
            orders_created += 1
            for it in items_list:
                session.add(
                    PurchaseItem(
                        company_id=company_id,
                        operation_id=op.id,
                        order_id=order.id,
                        product_name=it["name"],
                        product_sku=it["sku"],
                        ncm_code="N/A",
                        quantity=it["qty"],
                        quantity_per_carton=1,
                        unit_exw=0,
                        unit_fob=0,
                    )
                )
                items_created += 1

        if shared_items:
            shared_container_name = " + ".join(sorted({it["family"] for it in shared_items}))
            order = PurchaseOrder(
                company_id=company_id,
                operation_id=op.id,
                name=shared_container_name,
                status="Em elaboração",
            )
            session.add(order)
            session.flush()
            orders_created += 1
            for it in shared_items:
                session.add(
                    PurchaseItem(
                        company_id=company_id,
                        operation_id=op.id,
                        order_id=order.id,
                        product_name=it["name"],
                        product_sku=it["sku"],
                        ncm_code="N/A",
                        quantity=it["qty"],
                        quantity_per_carton=1,
                        unit_exw=0,
                        unit_fob=0,
                    )
                )
                items_created += 1

    # The caller commits the outer async transaction. Flush pending items on
    # this SQLModel session so inserts and constraint failures reach it first.
    session.flush()
    return (
        {
            "status": "ok",
            "message": f"Sucesso! {operations_created} operações, {orders_created} contêineres e {items_created} itens gerados no módulo de Compras.",
        },
        operations_created,
        orders_created,
        items_created,
    )
