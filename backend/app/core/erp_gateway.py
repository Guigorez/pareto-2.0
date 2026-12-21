"""
ERP Gateway - Centralized SQL Server Connection Pool & Execution
================================================================
Provides thread-safe connection pooling and parameterized query execution
against the legacy SQL Server ERP using pymssql.
"""

import threading
import time
from contextlib import contextmanager
from typing import Any, Dict, Generator, List, Optional, Tuple, Union

import polars as pl
import structlog

log = structlog.get_logger("erp_gateway")


class ERPConnectionPool:
    """
    Thread-safe connection pool for pymssql connections keyed by company/host.
    Maintains a small pool of active connections per credential set and relies
    on a single retry to recover from stale/dropped pooled connections instead
    of issuing a SELECT 1 ping on every acquire.
    """

    def __init__(
        self,
        max_connections_per_key: int = 5,
        idle_timeout: float = 300.0,
        health_check_interval: float = 30.0,
    ):
        self.max_connections = max_connections_per_key
        self.idle_timeout = idle_timeout
        self.health_check_interval = health_check_interval
        self._pools: Dict[str, List[Tuple[Any, float]]] = {}
        self._lock = threading.Lock()

    def _get_key(self, creds: Dict[str, Any]) -> str:
        server = creds.get("server") or ""
        database = creds.get("database") or ""
        user = creds.get("user") or ""
        return f"{server}:{database}:{user}"

    def _create_connection(self, creds: Dict[str, Any]):
        import pymssql

        return pymssql.connect(
            server=creds["server"],
            user=creds["user"],
            password=creds["password"],
            database=creds["database"],
            login_timeout=15,
            timeout=60,
            autocommit=True,
        )

    def _is_healthy(self, conn) -> bool:
        try:
            cursor = conn.cursor()
            cursor.execute("SELECT 1")
            cursor.fetchone()
            cursor.close()
            return True
        except Exception:
            return False

    @contextmanager
    def acquire(self, creds: Dict[str, Any]) -> Generator[Any, None, None]:
        key = self._get_key(creds)
        conn = None

        while True:
            candidate = None
            candidate_last_used = 0.0
            with self._lock:
                pool = self._pools.setdefault(key, [])
                now = time.time()
                while pool:
                    item, last_used = pool.pop()
                    if now - last_used < self.idle_timeout:
                        candidate = item
                        candidate_last_used = last_used
                        break
                    try:
                        item.close()
                    except Exception:
                        pass

            if candidate is None:
                break

            # Only pay for a blocking SELECT 1 when the connection has been idle.
            if (
                time.time() - candidate_last_used <= self.health_check_interval
                or self._is_healthy(candidate)
            ):
                conn = candidate
                break

            try:
                candidate.close()
            except Exception:
                pass

        if conn is None:
            conn = self._create_connection(creds)

        try:
            yield conn
        except Exception:
            try:
                conn.close()
            except Exception:
                pass
            raise
        else:
            with self._lock:
                pool = self._pools.setdefault(key, [])
                if len(pool) < self.max_connections:
                    pool.append((conn, time.time()))
                else:
                    try:
                        conn.close()
                    except Exception:
                        pass

    def close_all(self):
        """Close all idle connections in the pool."""
        with self._lock:
            for pool in self._pools.values():
                for conn, _ in pool:
                    try:
                        conn.close()
                    except Exception:
                        pass
            self._pools.clear()


# Global pool singleton
_pool = ERPConnectionPool()


def get_erp_credentials_from_context() -> Dict[str, Any]:
    """Resolve ERP credentials from the current request company context."""
    from app.core.context import company_context

    company = company_context.get()
    if not company:
        raise ValueError("Contexto de empresa não encontrado. Não é possível conectar ao ERP.")
    return {
        "server": company.get("erp_server"),
        "database": company.get("erp_database"),
        "user": company.get("erp_user"),
        "password": company.get("erp_password"),
    }


def _is_disconnect_error(exc: BaseException) -> bool:
    """Return True when an ERP query failed because the connection dropped."""
    try:
        import pymssql

        if isinstance(exc, (pymssql.OperationalError, pymssql.InterfaceError)):
            return True
    except Exception:
        pass
    if isinstance(exc, (ConnectionError, OSError)):
        return True
    name = type(exc).__name__.lower()
    if "operational" in name or "interface" in name or "disconnect" in name:
        return True
    message = str(exc).lower()
    markers = (
        "connection is closed",
        "connection closed",
        "connection reset",
        "connection lost",
        "operationalerror",
        "interfaceerror",
        "broken pipe",
        "db-lib error",
        "server dropped",
        "unexpected eof",
        "adaptive server is unavailable",
        "connection timed out",
    )
    return any(marker in message for marker in markers)


def _execute_query_once(
    creds: Dict[str, Any],
    sql: str,
    params: Optional[Union[Tuple[Any, ...], List[Any], Dict[str, Any]]],
) -> List[Dict[str, Any]]:
    with _pool.acquire(creds) as conn:
        cursor = conn.cursor(as_dict=True)
        try:
            if params is not None:
                cursor.execute(sql, params)
            else:
                cursor.execute(sql)
            return cursor.fetchall()
        finally:
            try:
                cursor.close()
            except Exception:
                pass


def query_rows(
    sql: str,
    params: Optional[Union[Tuple[Any, ...], List[Any], Dict[str, Any]]] = None,
    creds: Optional[Dict[str, Any]] = None,
) -> List[Dict[str, Any]]:
    """
    Execute a parameterized SQL query on the ERP and return a list of dicts.

    Retries once with a fresh connection on an operational disconnect only.
    """
    if creds is None:
        creds = get_erp_credentials_from_context()

    start_time = time.perf_counter()
    try:
        rows = _execute_query_once(creds, sql, params)
    except Exception as first_error:
        if not _is_disconnect_error(first_error):
            elapsed_ms = (time.perf_counter() - start_time) * 1000
            log.exception(
                "erp_query_failed",
                elapsed_ms=round(elapsed_ms, 2),
                error=str(first_error),
                sql=sql[:200],
            )
            raise
        log.warning("erp_query_retry_after_disconnect", error=str(first_error), sql=sql[:200])
        try:
            rows = _execute_query_once(creds, sql, params)
        except Exception as e:
            elapsed_ms = (time.perf_counter() - start_time) * 1000
            log.exception("erp_query_failed", elapsed_ms=round(elapsed_ms, 2), error=str(e), sql=sql[:200])
            raise

    elapsed_ms = (time.perf_counter() - start_time) * 1000
    log.debug("erp_query_success", elapsed_ms=round(elapsed_ms, 2), row_count=len(rows))
    return rows


def query_df(
    sql: str,
    params: Optional[Union[Tuple[Any, ...], List[Any], Dict[str, Any]]] = None,
    creds: Optional[Dict[str, Any]] = None,
    raise_on_error: bool = True,
) -> pl.DataFrame:
    """
    Execute a parameterized SQL query on the ERP and return a Polars DataFrame.
    """
    try:
        rows = query_rows(sql, params, creds)
        return pl.DataFrame(rows) if rows else pl.DataFrame()
    except Exception as e:
        if raise_on_error:
            raise RuntimeError(f"ERP query failed: {e}") from e
        return pl.DataFrame()
