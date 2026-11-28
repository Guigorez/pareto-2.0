"""Regression tests ensuring TikTok ERP sync strips buyer-paid freight from revenue and freight_value."""

import asyncio
import json
from datetime import date

import polars as pl
from sqlalchemy import text
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlmodel import SQLModel

from app.core.company import Company
from app.core.sync_engine import _build_sales_query, _bulk_upsert_sales
from app.modules.finance.marketplace.models import MarketplaceSalesUpload  # noqa: F401
from app.modules.inventory.models import Inventory, ProductProfile  # noqa: F401
from app.modules.sales.models import Sale, SaleItem  # noqa: F401


def test_build_sales_query_excludes_freight_only_for_tiktok():
    sql = _build_sales_query("2026-11-01", "2026-11-23", include_cancellations=False)
    assert "LIKE '%TIK%'" in sql
    assert "LIKE '%SHOPEE%'" in sql
    assert "p.TOTAL_PEDIDO - COALESCE(p.VLRFRETE, 0)" in sql
    assert "OUTER APPLY" in sql
    assert "ORDER BY nf_inner.NF_ID DESC" in sql


def test_bulk_upsert_sales_deduplicates_erp_order_id():
    async def _run():
        engine = create_async_engine("sqlite+aiosqlite:///:memory:")
        session_factory = async_sessionmaker(engine, expire_on_commit=False)

        async with engine.begin() as conn:
            await conn.run_sync(SQLModel.metadata.create_all)

        async with session_factory() as session:
            session.add(
                Company(
                    id=2,
                    name="Novoon",
                    slug="novoon",
                    erp_server="unused",
                    erp_database="unused",
                    erp_user="unused",
                    erp_password="unused",
                    schema_name="public",
                )
            )
            await session.commit()

            df = pl.DataFrame(
                [
                    {
                        "erp_order_id": 13373,
                        "issue_date": date(2026, 11, 6).isoformat(),
                        "order_hour": 10,
                        "channel": "TIKTOK",
                        "status": "CANCELLED",
                        "total_value": 126.04,
                        "total_cost": 65.0,
                        "items_count": 1,
                        "uf": "SP",
                        "city": "São Paulo",
                        "gender": None,
                        "freight_value": 0.0,
                        "difal_amount": 7.56,
                        "marketplace_order_id": "587024325570298888",
                        "items": json.dumps(
                            [{"code": 417, "sku": "5001", "name": "Air Fryer", "quantity": 1.0, "price": 126.04, "cost": 65.0}]
                        ),
                    },
                    {
                        "erp_order_id": 13373,
                        "issue_date": date(2026, 11, 6).isoformat(),
                        "order_hour": 10,
                        "channel": "TIKTOK",
                        "status": "CANCELLED",
                        "total_value": 126.04,
                        "total_cost": 65.0,
                        "items_count": 1,
                        "uf": "SP",
                        "city": "São Paulo",
                        "gender": None,
                        "freight_value": 0.0,
                        "difal_amount": 7.56,
                        "marketplace_order_id": "587024325570298888",
                        "items": json.dumps(
                            [{"code": 417, "sku": "5001", "name": "Air Fryer", "quantity": 1.0, "price": 126.04, "cost": 65.0}]
                        ),
                    },
                ]
            )

            upserted = await _bulk_upsert_sales(session, df, company_id=2)
            await session.commit()

            rows = (await session.execute(text("SELECT erp_order_id FROM sales"))).fetchall()
            assert upserted == 1
            assert len(rows) == 1

    asyncio.run(_run())


def test_bulk_upsert_sales_strips_freight_only_for_tiktok():
    async def _run():
        engine = create_async_engine("sqlite+aiosqlite:///:memory:")
        session_factory = async_sessionmaker(engine, expire_on_commit=False)

        async with engine.begin() as conn:
            await conn.run_sync(SQLModel.metadata.create_all)

        async with session_factory() as session:
            session.add(
                Company(
                    id=2,
                    name="Novoon",
                    slug="novoon",
                    erp_server="unused",
                    erp_database="unused",
                    erp_user="unused",
                    erp_password="unused",
                    schema_name="public",
                )
            )
            await session.commit()

            df = pl.DataFrame(
                [
                    {
                        "erp_order_id": 14415,
                        "issue_date": date(2026, 11, 17).isoformat(),
                        "order_hour": 11,
                        "channel": "TIKTOK",
                        "status": "NEED_INVOI",
                        "total_value": 399.59,
                        "total_cost": 241.0,
                        "items_count": 1,
                        "uf": "MG",
                        "city": "Uberlândia",
                        "gender": None,
                        "freight_value": 2.69,
                        "difal_amount": 23.81,
                        "marketplace_order_id": "587239062459483464",
                        "items": json.dumps(
                            [{"code": 417, "sku": "5001", "name": "Air Fryer 12L", "quantity": 1.0, "price": 396.9, "cost": 241.0}]
                        ),
                    },
                    {
                        "erp_order_id": 14416,
                        "issue_date": date(2026, 11, 17).isoformat(),
                        "order_hour": 12,
                        "channel": "MERCADO LIVRE",
                        "status": "Indefinido",
                        "total_value": 217.69,
                        "total_cost": 121.0,
                        "items_count": 1,
                        "uf": "SP",
                        "city": "São Paulo",
                        "gender": None,
                        "freight_value": 17.69,
                        "difal_amount": 0.0,
                        "marketplace_order_id": "2000016160000001",
                        "items": json.dumps(
                            [{"code": 419, "sku": "5003", "name": "Air Fryer 4.5L", "quantity": 1.0, "price": 200.0, "cost": 121.0}]
                        ),
                    },
                ]
            )

            await _bulk_upsert_sales(session, df, company_id=2)
            await session.commit()

            rows = (
                await session.execute(
                    text("SELECT erp_order_id, channel, total_value, freight_value FROM sales ORDER BY erp_order_id")
                )
            ).fetchall()

            assert len(rows) == 2
            tiktok_row, ml_row = rows[0], rows[1]
            assert tiktok_row.channel == "TIKTOK"
            assert float(tiktok_row.total_value) == 396.90
            assert float(tiktok_row.freight_value) == 0.00

            assert ml_row.channel == "MERCADO LIVRE"
            assert float(ml_row.total_value) == 217.69
            assert float(ml_row.freight_value) == 17.69

    asyncio.run(_run())


def test_bulk_upsert_sales_strips_buyer_freight_for_shopee():
    async def _run():
        engine = create_async_engine("sqlite+aiosqlite:///:memory:")
        session_factory = async_sessionmaker(engine, expire_on_commit=False)

        async with engine.begin() as conn:
            await conn.run_sync(SQLModel.metadata.create_all)

        async with session_factory() as session:
            session.add(
                Company(
                    id=2,
                    name="Novoon",
                    slug="novoon",
                    erp_server="unused",
                    erp_database="unused",
                    erp_user="unused",
                    erp_password="unused",
                    schema_name="public",
                )
            )
            await session.commit()

            df = pl.DataFrame(
                [
                    {
                        "erp_order_id": 15001,
                        "issue_date": date(2026, 10, 1).isoformat(),
                        "order_hour": 14,
                        "channel": "SHOPEE",
                        "status": "CONCLUIDO",
                        "total_value": 493.56,
                        "total_cost": 228.0,
                        "items_count": 1,
                        "uf": "SP",
                        "city": "São Paulo",
                        "gender": None,
                        "freight_value": 71.38,
                        "difal_amount": 0.0,
                        "marketplace_order_id": "261001G2PPJ5C9",
                        "items": json.dumps(
                            [{"code": 416, "sku": "5000", "name": "Air Fryer 12L", "quantity": 1.0, "price": 422.18, "cost": 228.0}]
                        ),
                    },
                ]
            )

            await _bulk_upsert_sales(session, df, company_id=2)
            await session.commit()

            row = (
                await session.execute(
                    text("SELECT channel, total_value, freight_value FROM sales WHERE erp_order_id = 15001")
                )
            ).first()
            assert row.channel == "SHOPEE"
            assert float(row.total_value) == 422.18
            assert float(row.freight_value) == 0.00

    asyncio.run(_run())


def test_bulk_upsert_sales_aggregates_duplicate_item_codes_and_prunes_stale_unmapped():
    async def _run():
        engine = create_async_engine("sqlite+aiosqlite:///:memory:")
        session_factory = async_sessionmaker(engine, expire_on_commit=False)

        async with engine.begin() as conn:
            await conn.run_sync(SQLModel.metadata.create_all)

        async with session_factory() as session:
            session.add(
                Company(
                    id=2,
                    name="Novoon",
                    slug="novoon",
                    erp_server="unused",
                    erp_database="unused",
                    erp_user="unused",
                    erp_password="unused",
                    schema_name="public",
                )
            )
            await session.commit()

            # 1) Initial sync: order 12290 has 2 lines with same CODID=487;
            #    order 11713 initially arrives unmapped as CODID=-1;
            #    order 11714 has a consolidated item that must never be pruned.
            df_initial = pl.DataFrame(
                [
                    {
                        "erp_order_id": 12290,
                        "issue_date": date(2026, 10, 12).isoformat(),
                        "order_hour": 10,
                        "channel": "TIKTOK",
                        "status": "NEED_INVOI",
                        "total_value": 271.83,
                        "total_cost": 170.62,
                        "items_count": 2,
                        "uf": "SP",
                        "city": "São Paulo",
                        "gender": None,
                        "freight_value": 0.0,
                        "difal_amount": 0.0,
                        "marketplace_order_id": "586521632243221561",
                        "items": json.dumps(
                            [
                                {"code": 487, "sku": "5013", "name": "Air Fryer 2.5L", "quantity": 1.0, "price": 135.92, "cost": 85.31},
                                {"code": 487, "sku": "5013", "name": "Air Fryer 2.5L", "quantity": 1.0, "price": 135.91, "cost": 85.31},
                            ]
                        ),
                    },
                    {
                        "erp_order_id": 11713,
                        "issue_date": date(2026, 10, 2).isoformat(),
                        "order_hour": 9,
                        "channel": "TIKTOK",
                        "status": "NEED_INVOI",
                        "total_value": 159.90,
                        "total_cost": 0.0,
                        "items_count": 1,
                        "uf": "SP",
                        "city": "São Paulo",
                        "gender": None,
                        "freight_value": 0.0,
                        "difal_amount": 0.0,
                        "marketplace_order_id": "586377655109780484",
                        "items": json.dumps(
                            [{"code": -1, "sku": "", "name": None, "quantity": 1.0, "price": 159.90, "cost": 0.0}]
                        ),
                    },
                    {
                        "erp_order_id": 11714,
                        "issue_date": date(2026, 10, 2).isoformat(),
                        "order_hour": 10,
                        "channel": "TIKTOK",
                        "status": "NEED_INVOI",
                        "total_value": 159.90,
                        "total_cost": 85.31,
                        "items_count": 1,
                        "uf": "SP",
                        "city": "São Paulo",
                        "gender": None,
                        "freight_value": 0.0,
                        "difal_amount": 0.0,
                        "marketplace_order_id": "586377655109780485",
                        "items": json.dumps(
                            [{"code": 999, "sku": "999", "name": "Old SKU", "quantity": 1.0, "price": 159.90, "cost": 85.31}]
                        ),
                    },
                ]
            )
            await _bulk_upsert_sales(session, df_initial, company_id=2)
            # Mark order 11714's item 999 as consolidated
            await session.execute(
                text("UPDATE sale_items SET real_commission = 22.50 WHERE code = '999'")
            )
            await session.commit()

            # Verify duplicate CODID aggregation on 12290
            items_12290 = (
                await session.execute(
                    text(
                        "SELECT si.code, si.quantity, si.price, si.cost "
                        "FROM sale_items si JOIN sales s ON s.id = si.sale_id "
                        "WHERE s.erp_order_id = 12290"
                    )
                )
            ).fetchall()
            assert len(items_12290) == 1
            assert items_12290[0].code == "487"
            assert float(items_12290[0].quantity) == 2.0
            assert abs(float(items_12290[0].price) - 135.915) <= 0.01
            assert float(items_12290[0].cost) == 85.31

            # 2) Re-sync: Ambar maps 11713 from -1 -> 487, and 11714 changes code 999 -> 487
            df_resync = pl.DataFrame(
                [
                    {
                        "erp_order_id": 11713,
                        "issue_date": date(2026, 10, 2).isoformat(),
                        "order_hour": 9,
                        "channel": "TIKTOK",
                        "status": "NEED_INVOI",
                        "total_value": 159.90,
                        "total_cost": 85.31,
                        "items_count": 1,
                        "uf": "SP",
                        "city": "São Paulo",
                        "gender": None,
                        "freight_value": 0.0,
                        "difal_amount": 0.0,
                        "marketplace_order_id": "586377655109780484",
                        "items": json.dumps(
                            [{"code": 487, "sku": "5013", "name": "Air Fryer 2.5L", "quantity": 1.0, "price": 159.90, "cost": 85.31}]
                        ),
                    },
                    {
                        "erp_order_id": 11714,
                        "issue_date": date(2026, 10, 2).isoformat(),
                        "order_hour": 10,
                        "channel": "TIKTOK",
                        "status": "NEED_INVOI",
                        "total_value": 159.90,
                        "total_cost": 85.31,
                        "items_count": 1,
                        "uf": "SP",
                        "city": "São Paulo",
                        "gender": None,
                        "freight_value": 0.0,
                        "difal_amount": 0.0,
                        "marketplace_order_id": "586377655109780485",
                        "items": json.dumps(
                            [{"code": 487, "sku": "5013", "name": "Air Fryer 2.5L", "quantity": 1.0, "price": 159.90, "cost": 85.31}]
                        ),
                    },
                ]
            )
            await _bulk_upsert_sales(session, df_resync, company_id=2)
            await session.commit()

            items_11713 = (
                await session.execute(
                    text(
                        "SELECT si.code, si.quantity, si.cost "
                        "FROM sale_items si JOIN sales s ON s.id = si.sale_id "
                        "WHERE s.erp_order_id = 11713 ORDER BY si.code"
                    )
                )
            ).fetchall()
            assert len(items_11713) == 1
            assert items_11713[0].code == "487"
            assert float(items_11713[0].quantity) == 1.0
            assert float(items_11713[0].cost) == 85.31

            # Consolidated row 999 on 11714 must still be preserved
            codes_11714 = {
                row[0]
                for row in (
                    await session.execute(
                        text(
                            "SELECT si.code FROM sale_items si JOIN sales s ON s.id = si.sale_id "
                            "WHERE s.erp_order_id = 11714"
                        )
                    )
                ).fetchall()
            }
            assert "999" in codes_11714
            assert "487" in codes_11714

    asyncio.run(_run())


def test_build_sales_query_populates_real_freight_only_for_mercado_livre():
    sql = _build_sales_query("2026-10-01", "2026-10-31", include_cancellations=True)
    assert "COALESCE(p.VLRFRETE_REAL, 0) > 0" in sql
    assert "LIKE '%MERCADO%'" in sql
    assert "LIKE 'ML %'" in sql
    assert "END as real_freight" in sql


def test_bulk_upsert_sales_syncs_ml_real_freight_without_overwriting_consolidated():
    async def _run():
        engine = create_async_engine("sqlite+aiosqlite:///:memory:")
        session_factory = async_sessionmaker(engine, expire_on_commit=False)

        async with engine.begin() as conn:
            await conn.run_sync(SQLModel.metadata.create_all)

        async with session_factory() as session:
            session.add(
                Company(
                    id=2,
                    name="Novoon",
                    slug="novoon",
                    erp_server="unused",
                    erp_database="unused",
                    erp_user="unused",
                    erp_password="unused",
                    schema_name="public",
                )
            )
            await session.commit()

            df = pl.DataFrame(
                [
                    {
                        "erp_order_id": 16001,
                        "issue_date": date(2026, 10, 5).isoformat(),
                        "order_hour": 10,
                        "channel": "MERCADO LIVRE",
                        "status": "APPROVED",
                        "total_value": 249.90,
                        "total_cost": 120.0,
                        "items_count": 1,
                        "uf": "SP",
                        "city": "São Paulo",
                        "gender": None,
                        "freight_value": 0.0,
                        "real_freight": 37.90,
                        "difal_amount": 0.0,
                        "marketplace_order_id": "2000016160000101",
                        "items": json.dumps(
                            [{"code": 419, "sku": "5003", "name": "Air Fryer", "quantity": 1.0, "price": 249.90, "cost": 120.0}]
                        ),
                    },
                    {
                        "erp_order_id": 16002,
                        "issue_date": date(2026, 10, 5).isoformat(),
                        "order_hour": 11,
                        "channel": "ML ANIMO SHOP",
                        "status": "APPROVED",
                        "total_value": 199.90,
                        "total_cost": 90.0,
                        "items_count": 1,
                        "uf": "RJ",
                        "city": "Rio de Janeiro",
                        "gender": None,
                        "freight_value": 0.0,
                        "real_freight": 29.45,
                        "difal_amount": 0.0,
                        "marketplace_order_id": "2000016160000102",
                        "items": json.dumps(
                            [{"code": 420, "sku": "5004", "name": "Produto ML", "quantity": 1.0, "price": 199.90, "cost": 90.0}]
                        ),
                    },
                    {
                        "erp_order_id": 16003,
                        "issue_date": date(2026, 10, 5).isoformat(),
                        "order_hour": 12,
                        "channel": "SHOPEE",
                        "status": "CONCLUIDO",
                        "total_value": 215.00,
                        "total_cost": 95.0,
                        "items_count": 1,
                        "uf": "SP",
                        "city": "São Paulo",
                        "gender": None,
                        "freight_value": 15.00,
                        "real_freight": 15.00,
                        "difal_amount": 0.0,
                        "marketplace_order_id": "261005ABC",
                        "items": json.dumps(
                            [{"code": 421, "sku": "5005", "name": "Produto Shopee", "quantity": 1.0, "price": 200.0, "cost": 95.0}]
                        ),
                    },
                ]
            )
            await _bulk_upsert_sales(session, df, company_id=2)
            await session.commit()

            rows = (
                await session.execute(
                    text("SELECT erp_order_id, real_freight FROM sales ORDER BY erp_order_id")
                )
            ).fetchall()
            assert float(rows[0].real_freight) == 37.90
            assert float(rows[1].real_freight) == 29.45
            assert rows[2].real_freight is None

            # Simulate spreadsheet consolidation on 16001 with different real_freight
            await session.execute(
                text(
                    "UPDATE sales SET real_freight = -41.20, consolidated_at = '2026-10-31 12:00:00' "
                    "WHERE erp_order_id = 16001"
                )
            )
            await session.commit()

            # Re-sync from ERP must preserve consolidated real_freight on 16001
            await _bulk_upsert_sales(session, df, company_id=2)
            await session.commit()

            row_16001 = (
                await session.execute(
                    text("SELECT real_freight FROM sales WHERE erp_order_id = 16001")
                )
            ).first()
            assert float(row_16001.real_freight) == -41.20

    asyncio.run(_run())
