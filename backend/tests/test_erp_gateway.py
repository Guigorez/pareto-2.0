"""
Tests for ERP Gateway & Parameterized Queries
"""

from unittest.mock import MagicMock, patch

from app.core.erp_gateway import ERPConnectionPool, query_df, query_rows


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
