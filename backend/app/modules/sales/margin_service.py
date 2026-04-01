import json
from datetime import date
from typing import List, Optional

from sqlalchemy import func
from sqlmodel import Session, select

from app.modules.inventory.models import Inventory
from app.modules.purchase.models import PurchaseItem
from app.modules.sales.models import Sale
from app.modules.sales.product_filters import is_excluded_product_name
from app.modules.sales.schemas import ProductMarginAnalysis


class MarginAnalyticsService:
    @staticmethod
    def _norm(value: Optional[str]) -> str:
        return str(value or "").strip().lower()

    @staticmethod
    def calculate_margin_analysis(
        session: Session,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
        company_id: Optional[int] = None,
        exclude_air_fryer: bool = False,
    ) -> List[ProductMarginAnalysis]:
        """
        Calcula margem por produto priorizando CMV real do inventario.
        Fallback: custo da propria venda/item e, por ultimo, custo medio de importacao.
        """
        stmt_costs = (
            select(
                PurchaseItem.product_name,
                func.sum(PurchaseItem.unit_final_cost * PurchaseItem.quantity).label("total_cif"),
                func.sum(PurchaseItem.quantity).label("total_qty"),
            )
            .where(PurchaseItem.unit_final_cost > 0)
            .group_by(PurchaseItem.product_name)
        )
        costs_result = session.execute(stmt_costs).all()
        product_costs_by_name: dict[str, float] = {}
        for row in costs_result:
            if row.total_qty and row.total_qty > 0:
                product_costs_by_name[str(row.product_name)] = float(row.total_cif) / float(
                    row.total_qty
                )

        stmt_inventory = select(
            Inventory.material_id,
            Inventory.sku,
            Inventory.product_name,
            Inventory.cost_price,
        )
        if company_id is not None:
            stmt_inventory = stmt_inventory.where(Inventory.company_id == company_id)
        inventory_rows = session.execute(stmt_inventory).all()

        code_to_inventory: dict[str, dict] = {}
        sku_to_inventory: dict[str, dict] = {}
        name_to_inventory: dict[str, dict] = {}
        name_to_sku: dict[str, str] = {}
        for row in inventory_rows:
            code = str(row.material_id).strip() if row.material_id is not None else ""
            sku = str(row.sku or "").strip()
            name = str(row.product_name or "").strip()
            cost = float(row.cost_price or 0.0)

            payload = {"name": name, "sku": sku, "cost": cost}
            if code:
                code_to_inventory[code] = payload
            if sku:
                sku_to_inventory[sku] = payload
            if name:
                name_to_inventory[MarginAnalyticsService._norm(name)] = payload
                if sku:
                    name_to_sku[name] = sku

        query = select(Sale)
        if company_id is not None:
            query = query.where(Sale.company_id == company_id)
        if start_date:
            query = query.where(Sale.issue_date >= start_date)
        if end_date:
            query = query.where(Sale.issue_date <= end_date)
        sales = session.execute(query).scalars().all()

        sales_agg: dict[str, dict] = {}
        for sale in sales:
            try:
                items = json.loads(sale.items) if isinstance(sale.items, str) else (sale.items or [])
            except Exception:
                continue

            for item in items:
                try:
                    raw_code = item.get("code")
                    code = str(raw_code).strip() if raw_code is not None else ""
                    sku = str(item.get("sku") or "").strip()
                    name_venda = str(item.get("name") or "").strip()
                    qty = float(item.get("quantity", 0) or 0)
                    total = float(item.get("total", 0.0) or 0.0)
                    price = float(item.get("price", 0.0) or 0.0)
                    item_cost = float(item.get("cost", 0.0) or 0.0)
                except Exception:
                    continue

                if total <= 0 and qty > 0 and price > 0:
                    total = qty * price
                if qty <= 0:
                    continue

                inventory_match = None
                if code and code in code_to_inventory:
                    inventory_match = code_to_inventory[code]
                elif sku and sku in sku_to_inventory:
                    inventory_match = sku_to_inventory[sku]
                elif name_venda:
                    inventory_match = name_to_inventory.get(MarginAnalyticsService._norm(name_venda))

                canonical_name = (
                    str(inventory_match.get("name") or "").strip() if inventory_match else ""
                ) or name_venda
                if not canonical_name:
                    continue
                if exclude_air_fryer and is_excluded_product_name(canonical_name):
                    continue

                canonical_sku = sku or (
                    str(inventory_match.get("sku") or "").strip() if inventory_match else ""
                )
                if not canonical_sku:
                    canonical_sku = name_to_sku.get(canonical_name, "")

                unit_cost = 0.0
                if inventory_match and float(inventory_match.get("cost", 0.0) or 0.0) > 0:
                    unit_cost = float(inventory_match.get("cost", 0.0) or 0.0)
                elif item_cost > 0:
                    unit_cost = item_cost
                else:
                    unit_cost = float(product_costs_by_name.get(canonical_name, 0.0) or 0.0)

                if canonical_name not in sales_agg:
                    sales_agg[canonical_name] = {
                        "volume": 0.0,
                        "revenue": 0.0,
                        "sku": canonical_sku or None,
                        "cost_total": 0.0,
                    }

                sales_agg[canonical_name]["volume"] += qty
                sales_agg[canonical_name]["revenue"] += total
                sales_agg[canonical_name]["cost_total"] += unit_cost * qty

        results: List[ProductMarginAnalysis] = []
        for name, data in sales_agg.items():
            volume = int(round(float(data["volume"])))
            revenue = float(data["revenue"])
            sku = data.get("sku")
            cost_total = float(data.get("cost_total", 0.0) or 0.0)

            if volume <= 0:
                continue

            avg_sale_price = revenue / volume if volume > 0 else 0.0
            avg_cif_cost = (cost_total / volume) if volume > 0 else 0.0

            if avg_cif_cost <= 0:
                avg_cif_cost = float(product_costs_by_name.get(name, 0.0) or 0.0)
                if avg_cif_cost <= 0:
                    name_norm = MarginAnalyticsService._norm(name)
                    for p_name, p_cost in product_costs_by_name.items():
                        p_norm = MarginAnalyticsService._norm(p_name)
                        if p_norm in name_norm or name_norm in p_norm:
                            avg_cif_cost = float(p_cost or 0.0)
                            break

            margin_brl = avg_sale_price - avg_cif_cost
            margin_percent = (margin_brl / avg_sale_price) * 100 if avg_sale_price > 0 else 0.0

            results.append(
                ProductMarginAnalysis(
                    product_name=name,
                    sku=sku,
                    avg_cif_cost=round(avg_cif_cost, 2),
                    avg_sale_price=round(avg_sale_price, 2),
                    margin_brl=round(margin_brl, 2),
                    margin_percent=round(margin_percent, 2),
                    volume_sold=volume,
                    total_revenue=round(revenue, 2),
                    category_quadrant="",
                )
            )

        if not results:
            return []

        sorted_by_volume = sorted(results, key=lambda x: x.volume_sold)
        median_volume = sorted_by_volume[len(sorted_by_volume) // 2].volume_sold
        sorted_by_margin = sorted(results, key=lambda x: x.margin_percent)
        median_margin = sorted_by_margin[len(sorted_by_margin) // 2].margin_percent

        for item in results:
            high_volume = item.volume_sold >= median_volume
            high_margin = item.margin_percent >= median_margin
            if high_volume and high_margin:
                item.category_quadrant = "Stars"
            elif not high_volume and high_margin:
                item.category_quadrant = "Cash Cows"
            elif high_volume and not high_margin:
                item.category_quadrant = "Question Marks"
            else:
                item.category_quadrant = "Dogs"

        results.sort(key=lambda x: x.total_revenue, reverse=True)
        return results
