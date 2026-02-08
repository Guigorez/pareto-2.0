import json
from collections import defaultdict
from datetime import date
from typing import List

from sqlmodel import Session, select

from app.modules.sales.models import Sale
from app.modules.sales.schemas import ProductPerformance


class AnalyticsService:
    @staticmethod
    def get_top_products(
        session: Session, start_date: date, end_date: date, top_n: int = 10
    ) -> List[ProductPerformance]:
        """
        Calcula os Top N produtos (Curva A/Pareto) baseando-se nos dados sincronizados (Sale.items).
        Agrega vendas por nome de produto e ordena por receita.
        """
        # 1. Fetch Sales within period
        query = select(Sale).where(
            Sale.issue_date >= start_date, Sale.issue_date <= end_date
        )
        sales = session.exec(query).all()

        # 2. Aggregate Data
        product_stats = defaultdict(
            lambda: {"revenue": 0.0, "quantity": 0, "orders": set()}
        )

        for sale in sales:
            items = []
            # Parse items safely
            try:
                if isinstance(sale.items, str):
                    items = json.loads(sale.items)
                elif isinstance(sale.items, list):
                    items = sale.items
            except:
                continue

            for item in items:
                name = item.get("name") or "Produto Desconhecido"
                total = float(item.get("total") or 0)
                qty = float(
                    item.get("quantity") or 0
                )  # Can be float? Usually int but safety first

                product_stats[name]["revenue"] += total
                product_stats[name]["quantity"] += int(qty)
                product_stats[name]["orders"].add(sale.id)

        # 3. Convert to List and Sort
        results = []
        for name, stats in product_stats.items():
            results.append(
                {
                    "product_name": name,
                    "orders_count": len(stats["orders"]),
                    "items_sold": stats["quantity"],
                    "total_revenue": stats["revenue"],
                    "margin_percent": 0.0,  # Placeholder logic for now
                }
            )

        # Sort by Revenue Descending
        results.sort(key=lambda x: x["total_revenue"], reverse=True)

        # 4. Return Top N
        return [ProductPerformance(**{**p, "margin_percent": p.get("margin_percent", 0.0)}) for p in results[:top_n]]
