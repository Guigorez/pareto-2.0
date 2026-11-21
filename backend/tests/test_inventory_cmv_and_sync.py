"""Regression tests for virtual kit exclusion, zero-stock sync, and sales CODID->SKU cost resolution."""

from __future__ import annotations

import json
from datetime import date
from types import SimpleNamespace

import polars as pl
import pytest
from sqlalchemy import text
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.core.sync_engine import (
    _build_sales_query,
    _bulk_upsert_inventory,
    _bulk_upsert_sales,
    _create_inventory_snapshot,
    _resolve_sale_item_cost,
    _zero_missing_inventory,
)
from app.modules.finance.marketplace.models import MarketplaceSalesUpload
from app.modules.inventory.hidden_filter import (
    get_non_physical_stock_skus,
    get_virtual_kit_skus,
)
from app.modules.inventory.models import Inventory, InventoryHistory, InventoryItemHistory, ProductProfile
from app.modules.inventory.product_profile_service import ProductProfileService
from app.modules.inventory.router import get_inventory_analytics
from app.modules.purchase.models import ImportOperation, PurchaseItem, PurchaseOrder
from app.modules.sales.models import AdsProductGroup, AdsProductGroupItem, Sale, SaleItem


@pytest.mark.asyncio
async def test_virtual_kit_and_hidden_skus_excluded_from_inventory_analytics() -> None:
    from app.core.database import run_sync_sqlmodel

    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(Inventory.__table__.create)
        await conn.run_sync(ProductProfile.__table__.create)
        await conn.run_sync(Sale.__table__.create)
        await conn.run_sync(AdsProductGroup.__table__.create)
        await conn.run_sync(AdsProductGroupItem.__table__.create)
        await conn.run_sync(ImportOperation.__table__.create)
        await conn.run_sync(PurchaseOrder.__table__.create)
        await conn.run_sync(PurchaseItem.__table__.create)

    session_factory = async_sessionmaker(engine, expire_on_commit=False)
    async with session_factory() as session:
        session.add_all([
            Inventory(company_id=2, material_id=416, product_name="Air Fryer 12L", sku="5000", quantity=10, cost_price=228.0),
            Inventory(company_id=2, material_id=553, product_name="Kit 12L + Mixer", sku="5020", quantity=10, cost_price=363.69),
            Inventory(company_id=2, material_id=590, product_name="Motor", sku="590", quantity=5, cost_price=0.0),
            ProductProfile(company_id=2, product_sku="5000", cost_price=228.0, is_hidden=False, is_virtual_kit=False),
            ProductProfile(company_id=2, product_sku="5020", cost_price=363.69, is_hidden=False, is_virtual_kit=True),
            ProductProfile(company_id=2, product_sku="590", is_hidden=True, is_virtual_kit=False),
            Sale(
                company_id=2,
                erp_order_id=9001,
                issue_date=date.today(),
                channel="ML",
                status="Faturado",
                total_value=5000.0,
                total_cost=2280.0,
                items_count=10,
                items="[]",
            ),
        ])
        await session.commit()

        assert await run_sync_sqlmodel(session, lambda sync_s: get_virtual_kit_skus(sync_s, 2)) == {"5020"}
        assert await run_sync_sqlmodel(
            session, lambda sync_s: get_non_physical_stock_skus(sync_s, 2)
        ) == {"5020", "590"}

        catalog = await run_sync_sqlmodel(
            session, lambda sync_s: ProductProfileService.list_catalog(sync_s, company_id=2, include_hidden=True)
        )
        by_sku = {item.product_sku: item for item in catalog}
        assert by_sku["5000"].is_virtual_kit is False
        assert by_sku["5020"].is_virtual_kit is True
        assert by_sku["590"].is_hidden is True

        req = SimpleNamespace(state=SimpleNamespace(company={"id": 2}))
        analytics = await get_inventory_analytics(req, session=session)
        assert analytics.total_invested == 2280.0
    await engine.dispose()


@pytest.mark.asyncio
async def test_inventory_sync_zeros_missing_items_and_excludes_virtual_kits_from_snapshot() -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(Inventory.__table__.create)
        await conn.run_sync(InventoryHistory.__table__.create)
        await conn.run_sync(InventoryItemHistory.__table__.create)

    session_factory = async_sessionmaker(engine, expire_on_commit=False)
    async with session_factory() as db:
        db.add_all([
            Inventory(company_id=2, material_id=416, product_name="Air Fryer 12L", sku="5000", quantity=17.0, cost_price=228.0),
            Inventory(company_id=2, material_id=482, product_name="Kit Mixer", sku="5010", quantity=4.0, cost_price=62.29),
        ])
        await db.commit()

        df = pl.DataFrame([
            {
                "material_id": 416,
                "product_name": "Air Fryer 12L",
                "sku": "5000",
                "barcode": None,
                "quantity": 12.0,
                "reserved": 1.0,
                "cost_price": 228.0,
            },
            {
                "material_id": 553,
                "product_name": "Kit 12L + Mixer",
                "sku": "5020",
                "barcode": None,
                "quantity": 12.0,
                "reserved": 0.0,
                "cost_price": 363.69,
            },
        ])

        await _bulk_upsert_inventory(db, df, company_id=2)
        zeroed = await _zero_missing_inventory(db, df, company_id=2)
        await _create_inventory_snapshot(db, df, company_id=2, non_physical_skus={"5020"})
        await db.commit()

        assert len(zeroed) == 1
        assert zeroed[0]["material_id"] == 482

        inv_row = (await db.execute(text("SELECT quantity, reserved FROM inventory WHERE company_id = 2 AND material_id = 482"))).fetchone()
        assert inv_row == (0.0, 0.0)

        snap = (await db.execute(text("SELECT total_quantity, total_value_cost, total_items_count FROM inventory_history WHERE company_id = 2"))).fetchone()
        assert snap[0] == 12.0
        assert round(snap[1], 2) == round(12.0 * 228.0, 2)
        assert snap[2] == 1

    await engine.dispose()


@pytest.mark.asyncio
async def test_sales_sync_resolves_codid_to_sku_and_populates_total_cost() -> None:
    query = _build_sales_query("2026-11-01", "2026-11-19")
    assert "LTRIM(RTRIM(m.COD_INTERNO)) as sku" in query

    assert _resolve_sale_item_cost(
        code_clean="416",
        sku_clean="5000",
        erp_cost=0.0,
        user_costs={"5000": 228.0},
        inv_cost_by_key={},
    ) == 228.0

    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(Inventory.__table__.create)
        await conn.run_sync(ProductProfile.__table__.create)
        await conn.run_sync(MarketplaceSalesUpload.__table__.create)
        await conn.run_sync(Sale.__table__.create)
        await conn.run_sync(SaleItem.__table__.create)

    session_factory = async_sessionmaker(engine, expire_on_commit=False)
    async with session_factory() as db:
        db.add_all([
            Inventory(company_id=2, material_id=416, product_name="Air Fryer 12L", sku="5000", quantity=10.0, cost_price=228.0),
            Inventory(company_id=2, material_id=553, product_name="Kit 12L + Mixer", sku="5020", quantity=10.0, cost_price=363.69),
            ProductProfile(company_id=2, product_sku="5000", cost_price=228.0),
        ])
        await db.commit()

        sales_df = pl.DataFrame([
            {
                "erp_order_id": 777001,
                "issue_date": "2026-11-18",
                "order_hour": 14,
                "channel": "Mercado Livre",
                "status": "Faturado",
                "total_value": 1000.0,
                "total_cost": 0.0,
                "items_count": 2,
                "items": json.dumps([
                    {"code": 416, "name": "Air Fryer 12L", "quantity": 1, "price": 450.0, "cost": 0.0},
                    {"code": 553, "name": "Kit 12L + Mixer", "quantity": 1, "price": 550.0, "cost": 0.0},
                ]),
                "uf": "SP",
                "city": "Sao Paulo",
                "gender": None,
                "freight_value": 0.0,
                "difal_amount": 0.0,
                "marketplace_order_id": "MLB-1",
            }
        ])

        upserted = await _bulk_upsert_sales(db, sales_df, company_id=2)
        await db.commit()

        assert upserted == 1
        sale_row = (await db.execute(text("SELECT total_cost FROM sales WHERE erp_order_id = 777001"))).fetchone()
        assert round(float(sale_row[0]), 2) == 591.69

        item_rows = (await db.execute(text("SELECT code, cost FROM sale_items ORDER BY code"))).fetchall()
        assert [(r[0], round(float(r[1]), 2)) for r in item_rows] == [("416", 228.0), ("553", 363.69)]

    await engine.dispose()
