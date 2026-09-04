"""Export representative pilot SKUs to a standalone JSON file for laboratory benchmarking."""

from __future__ import annotations

import asyncio
from datetime import UTC, date, datetime, timedelta
import json
import os
import sys
from typing import Any

# Ensure backend root is on sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "backend")))

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import func, select

from app.core.database import async_session_factory
from app.modules.forecasting import load_demand_series
from app.modules.forecasting.calendar import build_retail_calendar_covariates
from app.modules.forecasting.series import is_terminal_sale_status
from app.modules.inventory.models import Inventory
from app.modules.sales.models import Sale, SaleItem


async def export_data(company_id: int = 1, top_k: int = 20, horizon: int = 12) -> None:
    async with async_session_factory() as session:
        stmt = (
            select(
                SaleItem.code,
                func.sum(SaleItem.quantity).label("total_qty"),
                func.count(SaleItem.id).label("order_count"),
            )
            .join(Sale, Sale.id == SaleItem.sale_id)
            .where(
                SaleItem.company_id == company_id,
                SaleItem.code.is_not(None),
            )
            .group_by(SaleItem.code)
            .order_by(func.sum(SaleItem.quantity).desc())
            .limit(top_k * 3)
        )
        result = await session.execute(stmt)
        candidates = result.fetchall()

        # Load inventory details for product names and current stock
        inv_stmt = select(Inventory).where(Inventory.company_id == company_id)
        inv_rows = (await session.execute(inv_stmt)).scalars().all()
        inv_by_mat = {str(i.material_id): i for i in inv_rows if i.material_id is not None}
        inv_by_sku = {i.sku.strip(): i for i in inv_rows if i.sku}

        valid_items = []
        for row in candidates:
            code = str(row[0]).strip()
            total_qty = float(row[1] or 0)
            order_count = int(row[2] or 0)

            inv_item = inv_by_mat.get(code) or inv_by_sku.get(code)
            if inv_item and inv_item.sku:
                valid_items.append(
                    {
                        "material_id": str(inv_item.material_id),
                        "sku": inv_item.sku.strip(),
                        "product_name": inv_item.product_name or inv_item.sku,
                        "current_stock": float(inv_item.quantity or 0),
                        "cost_price": float(inv_item.cost_price or 0.0),
                        "total_sales_qty": total_qty,
                        "total_orders": order_count,
                    }
                )
            if len(valid_items) >= top_k:
                break

        end_date = date.today()
        start_date = end_date - timedelta(weeks=52)

        dataset = []
        for item in valid_items:
            sku = item["sku"]
            series_map = await load_demand_series(
                session,
                company_id=company_id,
                sku=sku,
                start_date=start_date,
                end_date=end_date,
                frequency="W",
            )
            if not series_map:
                continue
            series = next(iter(series_map.values()))
            if series.context_length < 8:
                continue

            causal_uncensored = series.uncensored_values(allow_future=False)
            stockout_mask = [value is True for value in series.stockout]
            observed_mask = list(series.observed)

            future_covs = build_retail_calendar_covariates(
                series.dates,
                horizon=horizon,
                frequency="W",
            )

            dataset.append(
                {
                    "sku": sku,
                    "product_name": item["product_name"],
                    "current_stock": item["current_stock"],
                    "cost_price": item["cost_price"],
                    "dates": [d.isoformat() for d in series.dates],
                    "history_sales": list(series.values),
                    # Keep observed sales and the latent-demand estimate
                    # separate. The latter is causal (preceding history only)
                    # and must never be presented as realized sales.
                    "observed_demand": list(series.values),
                    "uncensored_demand": list(causal_uncensored),
                    "uncensored_demand_causal": list(causal_uncensored),
                    "uncensoring_mode": "causal_preceding_only",
                    "observed_mask": observed_mask,
                    "stockout": list(series.stockout),
                    "stockout_mask": stockout_mask,
                    "relative_prices": list(series.relative_prices),
                    "future_covariates": future_covs,
                }
            )

        out_filename = "dataset_novoon.json" if company_id == 2 else "dataset.json"
        out_path = os.path.join(os.path.dirname(__file__), out_filename)
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(
                {
                    "dataset_version": "2026-09-03-causal-v1",
                    "company_id": company_id,
                    "horizon": horizon,
                    "frequency": "W",
                    "exported_at": datetime.now(UTC).isoformat(),
                    "uncensoring_mode": "causal_preceding_only",
                    "items": dataset,
                },
                f,
                indent=2,
            )

        print(f"Exported {len(dataset)} SKUs to {out_path}")


if __name__ == "__main__":
    comp_id = int(sys.argv[1]) if len(sys.argv) > 1 else 2
    asyncio.run(export_data(company_id=comp_id))
