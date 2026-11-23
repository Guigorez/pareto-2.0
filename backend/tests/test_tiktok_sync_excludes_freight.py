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
