"""Centralized read-only ERP/Atom data repository with TTL caches.

All SQL Server access that is shared across modules should go through this
module so query shapes, credential handling and cache lifetimes stay in one
place.  Connections are read-only (``autocommit=True``) and all caches are
process-local ``TTLCache`` instances keyed by the ERP endpoint.
"""

from __future__ import annotations

import hashlib
from datetime import date
from typing import Any, Dict

import polars as pl

from app.core.cache import TTLCache
from app.core.database import read_erp_polars
from app.core.erp_gateway import query_rows

_CORREIOS_SETUP_TTL = 300.0
_SCHEMA_METADATA_TTL = 600.0
_OPERATIONAL_DATA_TTL = 60.0

_correios_cache: TTLCache[str, Dict[str, Any]] = TTLCache(
    maxsize=128, default_ttl=_CORREIOS_SETUP_TTL
)
_schema_cache: TTLCache[str, Dict[str, Any]] = TTLCache(
    maxsize=64, default_ttl=_SCHEMA_METADATA_TTL
)
_inventory_cache: TTLCache[str, pl.DataFrame] = TTLCache(
    maxsize=64, default_ttl=_OPERATIONAL_DATA_TTL
)
_sales_cache: TTLCache[str, pl.DataFrame] = TTLCache(
    maxsize=256, default_ttl=_OPERATIONAL_DATA_TTL
)


def _creds_key(creds: Dict[str, Any]) -> str:
    server = str(creds.get("server") or "")
    database = str(creds.get("database") or "")
    user = str(creds.get("user") or "")
    password = str(creds.get("password") or "")
    password_hash = hashlib.sha256(password.encode("utf-8")).hexdigest()[:16]
    return f"{server}|{database}|{user}|{password_hash}"


def clear_cache() -> None:
    """Clear every repository cache (useful for tests and admin tooling)."""
    _correios_cache.clear()
    _schema_cache.clear()
    _inventory_cache.clear()
    _sales_cache.clear()


def fetch_correios_setup(creds: Dict[str, Any]) -> Dict[str, Any]:
    """Return the first ``ECOM_CORREIOSSETUP`` row, cached for 5 minutes."""
    key = _creds_key(creds)
    cached = _correios_cache.get(key)
    if cached is not None:
        return dict(cached)

    rows = query_rows(
        """
        SELECT TOP 1
            ID, CNPJ, ID_CONTRATO, CARTAO_POSTAGEM, CODIGO_ADM, CEP_ORIGEM,
            PESO, COMPRIMENTO, ALTURA, LARGURA, DIAMETRO,
            NOME_REVERSA, ENDERECO_REVERSA, ENDERECO_NUM_REVERSA, ENDERECO_COMPL_REVERSA,
            BAIRRO_REVERSA, CIDADE_REVERSA, UF_REVERSA, CEP_REVERSA,
            DDD_REVERSA, TELEFONE_REVERSA, EMAIL_REVERSA,
            REMETENTE_NOME, REMETENTE_ENDERECO, REMETENTE_ENDERECO_NUM, REMETENTE_ENDERECO_COMPL,
            REMETENTE_ENDERECO_BAIRRO, REMETENTE_ENDERECO_CIDADE, REMETENTE_ENDERECO_UF,
            REMETENTE_ENDERECO_CEP, REMETENTE_DDD, REMETENTE_EMAIL, REMETENTE_TEL,
            USUARIO_API, TOKEN_API
        FROM dbo.ECOM_CORREIOSSETUP WITH (NOLOCK)
        ORDER BY ID ASC
        """,
        creds=creds,
    )
    setup = dict(rows[0]) if rows else {}
    _correios_cache.set(key, setup, ttl=_CORREIOS_SETUP_TTL)
    return dict(setup)


_SCHEMA_COLUMNS_SQL = """
SELECT
    t.TABLE_NAME as table_name,
    c.COLUMN_NAME as column_name,
    c.DATA_TYPE as data_type,
    c.IS_NULLABLE as is_nullable
FROM INFORMATION_SCHEMA.TABLES t
JOIN INFORMATION_SCHEMA.COLUMNS c ON t.TABLE_NAME = c.TABLE_NAME
WHERE t.TABLE_TYPE = 'BASE TABLE'
  AND t.TABLE_NAME NOT LIKE 'dtproperties'
  AND t.TABLE_NAME NOT LIKE 'sys%'
ORDER BY t.TABLE_NAME, c.ORDINAL_POSITION
"""

_SCHEMA_PKS_SQL = """
SELECT
    t.name AS table_name,
    c.name AS column_name
FROM sys.indexes i
JOIN sys.index_columns ic ON i.object_id = ic.object_id AND i.index_id = ic.index_id
JOIN sys.tables t ON i.object_id = t.object_id
JOIN sys.columns c ON ic.object_id = c.object_id AND ic.column_id = c.column_id
WHERE i.is_primary_key = 1
"""

_SCHEMA_FKS_SQL = """
SELECT
    tp.name AS table_name,
    cp.name AS column_name,
    tr.name AS referenced_table,
    cr.name AS referenced_column
FROM sys.foreign_keys fk
JOIN sys.foreign_key_columns fkc ON fk.object_id = fkc.constraint_object_id
JOIN sys.tables tp ON fkc.parent_object_id = tp.object_id
JOIN sys.columns cp ON fkc.parent_object_id = cp.object_id AND fkc.parent_column_id = cp.column_id
JOIN sys.tables tr ON fkc.referenced_object_id = tr.object_id
JOIN sys.columns cr ON fkc.referenced_object_id = cr.object_id AND fkc.referenced_column_id = cr.column_id
"""

_SCHEMA_STATS_SQL = """
SELECT
    t.NAME AS table_name,
    p.rows AS row_count
FROM sys.tables t
INNER JOIN sys.partitions p ON t.object_id = p.OBJECT_ID
WHERE p.index_id < 2
"""

_SCHEMA_CONN_SQL = (
    "SELECT @@SERVERNAME as server, DB_NAME() as database_name, "
    "SYSTEM_USER as system_user"
)


def fetch_schema_metadata(creds: Dict[str, Any]) -> Dict[str, Any]:
    """Fetch ERP database metadata (columns, keys, stats, connection), cached 10 min."""
    key = _creds_key(creds)
    cached = _schema_cache.get(key)
    if cached is not None:
        return dict(cached)

    columns = query_rows(_SCHEMA_COLUMNS_SQL, creds=creds)
    primary_keys = query_rows(_SCHEMA_PKS_SQL, creds=creds)
    foreign_keys = query_rows(_SCHEMA_FKS_SQL, creds=creds)
    row_counts = query_rows(_SCHEMA_STATS_SQL, creds=creds)
    try:
        connection_rows = query_rows(_SCHEMA_CONN_SQL, creds=creds)
        connection = dict(connection_rows[0]) if connection_rows else {}
    except Exception:
        connection = {}

    metadata: Dict[str, Any] = {
        "columns": columns,
        "primary_keys": primary_keys,
        "foreign_keys": foreign_keys,
        "row_counts": row_counts,
        "connection": connection,
    }
    _schema_cache.set(key, metadata, ttl=_SCHEMA_METADATA_TTL)
    return dict(metadata)


_INVENTORY_DIMENSIONS_SQL = """
SELECT
    e.MATERIAL_ID as material_id,
    MAX(m.DESCRICAO) as product_name,
    MAX(m.COD_INTERNO) as sku,
    MAX(m.COD_BARRAS) as barcode,
    SUM(e.ESTOQUE) as quantity,
    SUM(e.RESERVA) as reserved,
    MAX(e.VLR_CUSTO) as cost_price,
    MAX(CAST(m.PESO AS FLOAT)) as weight_kg,
    MAX(CAST(m.ALTURA AS FLOAT)) as height_cm,
    MAX(CAST(m.LARGURA AS FLOAT)) as width_cm,
    MAX(CAST(m.COMPRIMENTO AS FLOAT)) as length_cm
FROM dbo.ESTOQUE_MATERIAIS e WITH (NOLOCK)
LEFT JOIN dbo.MATERIAIS m WITH (NOLOCK) ON e.MATERIAL_ID = m.CODID
WHERE e.ESTOQUE > 0
GROUP BY e.MATERIAL_ID
"""


def fetch_inventory_and_dimensions(creds: Dict[str, Any]) -> pl.DataFrame:
    """Fetch current inventory joined with ERP product dimensions in one query."""
    key = _creds_key(creds)
    cached = _inventory_cache.get(key)
    if cached is not None:
        return cached.clone()
    df = read_erp_polars(_INVENTORY_DIMENSIONS_SQL, creds=creds)
    _inventory_cache.set(key, df, ttl=_OPERATIONAL_DATA_TTL)
    return df.clone()


def fetch_sales_range(
    start_date: date | str,
    end_date: date | str,
    creds: Dict[str, Any],
    include_cancellations: bool = True,
) -> pl.DataFrame:
    """Fetch ERP sales for an inclusive date range using the canonical query."""
    from app.core.sync_engine import _build_sales_query

    start_str = start_date.isoformat() if hasattr(start_date, "isoformat") else str(start_date)
    end_str = end_date.isoformat() if hasattr(end_date, "isoformat") else str(end_date)
    key = f"{_creds_key(creds)}|{start_str}|{end_str}|{int(bool(include_cancellations))}"
    cached = _sales_cache.get(key)
    if cached is not None:
        return cached.clone()
    query = _build_sales_query(
        start_str,
        end_str,
        include_cancellations=include_cancellations,
    )
    df = read_erp_polars(query, creds=creds)
    _sales_cache.set(key, df, ttl=_OPERATIONAL_DATA_TTL)
    return df.clone()


__all__ = [
    "clear_cache",
    "fetch_correios_setup",
    "fetch_inventory_and_dimensions",
    "fetch_sales_range",
    "fetch_schema_metadata",
]
