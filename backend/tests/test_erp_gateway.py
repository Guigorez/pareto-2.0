"""
Tests for ERP Gateway & Parameterized Queries
"""

import sys
from unittest.mock import MagicMock, patch
from datetime import date
import pytest

from app.core.erp_gateway import ERPConnectionPool, query_df, query_rows
from app.modules.sales.integrations.erp_repository import (
    get_sales_by_period,
    get_product_performance,
    get_raw_sales_year,
    get_product_channel_performance,
)


def test_erp_connection_pool_acquire_and_reuse():
    creds = {
        "server": "test_server",
        "database": "test_db",
        "user": "test_user",
        "password": "test_password",
    }

    mock_conn = MagicMock()
    mock_cursor = MagicMock()
    mock_cursor.fetchone.return_value = (1,)
    mock_conn.cursor.return_value = mock_cursor

    pool = ERPConnectionPool(max_connections_per_key=2)

    with patch.object(pool, "_create_connection", return_value=mock_conn) as mock_create:
        # First acquire: creates new connection
        with pool.acquire(creds) as conn1:
            assert conn1 is mock_conn
        assert mock_create.call_count == 1

        # Second acquire: reuses connection from pool (healthcheck passed)
        with pool.acquire(creds) as conn2:
            assert conn2 is mock_conn
        assert mock_create.call_count == 1


def test_query_rows_passes_parameters():
    mock_conn = MagicMock()
    mock_cursor = MagicMock()
    mock_cursor.fetchall.return_value = [{"id": 10, "val": 99.5}]
    mock_conn.cursor.return_value = mock_cursor

    creds = {
        "server": "s",
        "database": "d",
        "user": "u",
        "password": "p",
    }

    with patch("app.core.erp_gateway._pool.acquire") as mock_acquire:
        mock_acquire.return_value.__enter__.return_value = mock_conn

        rows = query_rows("SELECT * FROM tbl WHERE a = %s AND b = %s", ("x", 123), creds=creds)

        assert rows == [{"id": 10, "val": 99.5}]
        mock_cursor.execute.assert_called_once_with(
            "SELECT * FROM tbl WHERE a = %s AND b = %s", ("x", 123)
        )


def test_query_df_returns_polars():
    mock_conn = MagicMock()
    mock_cursor = MagicMock()
    mock_cursor.fetchall.return_value = [{"col1": "A", "col2": 1}]
    mock_conn.cursor.return_value = mock_cursor

    with patch("app.core.erp_gateway._pool.acquire") as mock_acquire:
        mock_acquire.return_value.__enter__.return_value = mock_conn

        df = query_df(
            "SELECT col1, col2 FROM tbl WHERE x = %s",
            ("val",),
            creds={"server": "s", "database": "d", "user": "u", "password": "p"},
        )
        assert df.shape == (1, 2)
        assert df["col1"][0] == "A"
        assert df["col2"][0] == 1


@pytest.mark.asyncio
async def test_get_sales_by_period_parameterized():
    start = date(2026, 1, 1)
    end = date(2026, 1, 31)

    with patch("app.modules.sales.integrations.erp_repository.query_df") as mock_query_df:
        import polars as pl
        mock_query_df.return_value = pl.DataFrame({
            "order_id": [1],
            "date": [date(2026, 1, 10)],
            "channel": ["Mercado Livre"],
            "status": ["APROVADO"],
            "total_value": [150.0],
            "items_count": [2],
        })

        sales = await get_sales_by_period(start, end)
        assert len(sales) == 1
        assert sales[0].order_id == 1
        assert sales[0].total_value == 150.0

        # Check call arguments
        assert mock_query_df.call_count == 1
        call_args = mock_query_df.call_args[0]
        sql, params = call_args[0], call_args[1]
        assert "BETWEEN %s AND %s" in sql
        assert params == (start, end)


@pytest.mark.asyncio
async def test_get_product_performance_limit_and_params():
    start = date(2026, 1, 1)
    end = date(2026, 1, 31)

    with patch("app.modules.sales.integrations.erp_repository.query_df") as mock_query_df:
        import polars as pl
        mock_query_df.return_value = pl.DataFrame({
            "product_sku": ["SKU-1"],
            "product_name": ["Produto 1"],
            "orders_count": [5],
            "items_sold": [10],
            "total_revenue": [500.0],
        })

        products = await get_product_performance(start, end, limit=10)
        assert len(products) == 1
        assert products[0]["product_sku"] == "SKU-1"

        call_args = mock_query_df.call_args[0]
        sql, params = call_args[0], call_args[1]
        assert "TOP 10" in sql
        assert "BETWEEN %s AND %s" in sql
        assert params == (start, end)


@pytest.mark.asyncio
async def test_get_raw_sales_year_params():
    with patch("app.modules.sales.integrations.erp_repository.query_df") as mock_query_df:
        import polars as pl
        mock_query_df.return_value = pl.DataFrame()

        await get_raw_sales_year(2025)
        call_args = mock_query_df.call_args[0]
        sql, params = call_args[0], call_args[1]
        assert "YEAR(CAST(COALESCE(p.DTAPROVACAO, p.DATA) as DATE)) = %s" in sql
        assert params == (2025,)
