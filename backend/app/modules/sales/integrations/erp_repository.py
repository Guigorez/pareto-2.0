"""
ERP Repository - Parameterized Polars-Powered Analytics Reads
============================================================

This module provides read access to the legacy SQL Server ERP via ERPGateway.
All queries use parameterized bindings (%s) to prevent SQL injection and ensure
consistent, pooled connections.

Key Functions:
- get_sales_by_period(): Dashboard sales data
- get_product_performance(): Top products (Pareto analysis)
- get_raw_sales_year(): Full year sync data
"""

import asyncio
from datetime import date, datetime
from typing import Any, Dict, List, Optional

import polars as pl
import structlog

from app.core.erp_gateway import query_df
from app.modules.sales.schemas import SaleBase

log = structlog.get_logger("sales.erp_repository")


async def get_sales_by_period(start_date: date, end_date: date) -> List[SaleBase]:
    """
    Recupera vendas do período do ERP via query parametrizada no ERPGateway.
    """
    query = """
        SELECT
            p.PEDIDO as order_id,
            COALESCE(p.DTAPROVACAO, p.DATA) as date,
            COALESCE(e.ORIGEM_NOME, 'Loja Física/Outros') as channel,
            ISNULL(p.STATUS, 'Indefinido') as status,
            SUM(i.QUANT * i.VLR_UNIT) as total_value,
            SUM(i.QUANT) as items_count
        FROM dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
        JOIN dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE i WITH (NOLOCK) ON p.PEDIDO = i.PEDIDO
        LEFT JOIN dbo.ECOM_ORIGEM e WITH (NOLOCK) ON p.ORIGEM = e.ORIGEM_ID
        WHERE CAST(COALESCE(p.DTAPROVACAO, p.DATA) as DATE) BETWEEN %s AND %s
          AND ISNULL(p.STATUS, '') NOT LIKE '%Cancel%'
        GROUP BY p.PEDIDO, COALESCE(p.DTAPROVACAO, p.DATA), e.ORIGEM_NOME, p.STATUS
        ORDER BY p.DATA DESC
    """
    params = (start_date, end_date)

    try:
        df = await asyncio.to_thread(query_df, query, params, None, False)
    except Exception as e:
        log.warning("erp_get_sales_by_period_failed", error=str(e), start_date=str(start_date), end_date=str(end_date))
        return []

    if df.is_empty():
        return []

    sales = []
    for row in df.iter_rows(named=True):
        raw_date = row["date"]
        sale_date = (
            datetime.combine(raw_date, datetime.min.time())
            if isinstance(raw_date, date) and not isinstance(raw_date, datetime)
            else raw_date
        )
        sales.append(
            SaleBase(
                order_id=row["order_id"],
                date=sale_date,
                channel=row["channel"] or "Outros",
                status=row["status"] or "Indefinido",
                total_value=float(row["total_value"] or 0),
                items_count=int(row["items_count"] or 0),
            )
        )

    return sales


async def get_product_performance(
    start_date: date, end_date: date, limit: Optional[int] = None
) -> List[Dict[str, Any]]:
    """
    Recupera os produtos mais vendidos no período (Pareto) de forma parametrizada.
    """
    top_clause = ""
    if limit is not None:
        validated_limit = max(1, int(limit))
        top_clause = f"TOP {validated_limit}"

    query = f"""
        SELECT {top_clause}
            i.CODID as product_sku,
            MAX(i.DESCRICAOPROD) as product_name,
            COUNT(DISTINCT p.PEDIDO) as orders_count,
            SUM(i.QUANT) as items_sold,
            SUM(i.QUANT * i.VLR_UNIT) as total_revenue
        FROM dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE i WITH (NOLOCK)
        JOIN dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK) ON i.PEDIDO = p.PEDIDO
        WHERE CAST(COALESCE(p.DTAPROVACAO, p.DATA) as DATE) BETWEEN %s AND %s
          AND ISNULL(p.STATUS, '') NOT LIKE '%Cancel%'
        GROUP BY i.CODID
        ORDER BY total_revenue DESC
    """
    params = (start_date, end_date)

    try:
        df = await asyncio.to_thread(query_df, query, params, None, False)
    except Exception as e:
        log.warning("erp_get_product_performance_failed", error=str(e), start_date=str(start_date), end_date=str(end_date))
        return []

    if df.is_empty():
        return []

    products = []
    for row in df.iter_rows(named=True):
        products.append(
            {
                "product_sku": str(row["product_sku"]),
                "product_name": row["product_name"] or "Produto Desconhecido",
                "orders_count": int(row["orders_count"] or 0),
                "items_sold": int(row["items_sold"] or 0),
                "total_revenue": float(row["total_revenue"] or 0),
                "margin_percent": 0.0,
            }
        )

    return products


async def get_daily_sales_for_forecast() -> pl.DataFrame:
    """
    Recupera vendas diárias agregadas para o forecast.
    """
    query = """
        SELECT
            CAST(COALESCE(p.DTAPROVACAO, p.DATA) as DATE) as date,
            SUM(i.QUANT * i.VLR_UNIT) as total_value
        FROM dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
        JOIN dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE i WITH (NOLOCK) ON p.PEDIDO = i.PEDIDO
        WHERE ISNULL(p.STATUS, '') NOT LIKE '%Cancel%'
          AND (p.DTAPROVACAO IS NOT NULL OR p.DATA IS NOT NULL)
        GROUP BY CAST(COALESCE(p.DTAPROVACAO, p.DATA) as DATE)
        ORDER BY date
    """

    try:
        return await asyncio.to_thread(query_df, query, None, None, False)
    except Exception as e:
        log.warning("erp_get_daily_sales_for_forecast_failed", error=str(e))
        return pl.DataFrame()


async def get_raw_sales_year(year: int) -> List[Dict[str, Any]]:
    """
    Recupera todas as vendas de um ano específico para sincronização.
    """
    validated_year = int(year)
    query = """
        SELECT
            p.PEDIDO as order_id,
            COALESCE(p.DTAPROVACAO, p.DATA) as date,
            COALESCE(e.ORIGEM_NOME, 'Outros') as channel,
            ISNULL(p.STATUS, 'Indefinido') as status,
            i.CODID as item_code,
            i.DESCRICAOPROD as item_name,
            i.QUANT as quantity,
            i.VLR_UNIT as unit_price,
            (i.QUANT * i.VLR_UNIT) as total_item,
            COALESCE(est.VLR_CUSTO, 0) as cost_price,
            -- Buyer Profile
            c.UF as uf,
            c.CIDADE as city,
            c.GENERO as gender,
            COALESCE(p.VLRFRETE, 0) as freight_value,
            COALESCE(p.TOTAL_PEDIDO, 0) as order_total_value
        FROM dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
        JOIN dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE i WITH (NOLOCK) ON p.PEDIDO = i.PEDIDO
        LEFT JOIN dbo.ECOM_ORIGEM e WITH (NOLOCK) ON p.ORIGEM = e.ORIGEM_ID
        LEFT JOIN dbo.GESTOR_CLIENTE c WITH (NOLOCK) ON p.COD_CLIENTE = c.COD_CLIENTE
        LEFT JOIN (
            SELECT MATERIAL_ID, MAX(VLR_CUSTO) as VLR_CUSTO
            FROM dbo.ESTOQUE_MATERIAIS WITH (NOLOCK)
            GROUP BY MATERIAL_ID
        ) est ON i.CODID = est.MATERIAL_ID
        WHERE YEAR(CAST(COALESCE(p.DTAPROVACAO, p.DATA) as DATE)) = %s
          AND ISNULL(p.STATUS, '') NOT LIKE '%Cancel%'
        ORDER BY p.PEDIDO
    """
    params = (validated_year,)

    try:
        df = await asyncio.to_thread(query_df, query, params, None, False)
    except Exception as e:
        log.warning("erp_get_raw_sales_year_failed", error=str(e), year=validated_year)
        return []

    if df.is_empty():
        return []

    sales_map: Dict[Any, Dict[str, Any]] = {}

    for row in df.iter_rows(named=True):
        order_id = row["order_id"]

        if order_id not in sales_map:
            raw_dt = row["date"]
            order_h = raw_dt.hour if isinstance(raw_dt, datetime) else None
            issue_d = raw_dt.date() if isinstance(raw_dt, datetime) else raw_dt
            sales_map[order_id] = {
                "erp_order_id": order_id,
                "issue_date": issue_d,
                "order_hour": order_h,
                "channel": row["channel"],
                "status": row["status"],
                "total_value": 0.0,
                "total_cost": 0.0,
                "items": [],
            }

        item_total = float(row["total_item"] or 0)
        item_cost = float(row["cost_price"] or 0) * int(row["quantity"] or 0)
        sales_map[order_id]["items"].append(
            {
                "code": row["item_code"],
                "name": row["item_name"],
                "quantity": row["quantity"],
                "price": float(row["unit_price"] or 0),
                "total": item_total,
                "cost_price": float(row["cost_price"] or 0),
            }
        )

        sales_map[order_id]["total_value"] = float(row["order_total_value"] or 0)
        sales_map[order_id]["total_cost"] += item_cost

        if not sales_map[order_id].get("uf"):
            sales_map[order_id]["uf"] = row["uf"]
            sales_map[order_id]["city"] = row["city"]
            sales_map[order_id]["gender"] = row["gender"]
            sales_map[order_id]["freight_value"] = float(row["freight_value"] or 0)

    return list(sales_map.values())


async def get_sales_summary_polars(start_date: date, end_date: date) -> Dict[str, Any]:
    """
    Get aggregated sales summary using parameterized query on ERPGateway.
    """
    query = """
        SELECT
            p.PEDIDO as order_id,
            SUM(i.QUANT * i.VLR_UNIT) as order_value
        FROM dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
        JOIN dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE i WITH (NOLOCK) ON p.PEDIDO = i.PEDIDO
        WHERE CAST(COALESCE(p.DTAPROVACAO, p.DATA) as DATE) BETWEEN %s AND %s
          AND ISNULL(p.STATUS, '') NOT LIKE '%Cancel%'
        GROUP BY p.PEDIDO
    """
    params = (start_date, end_date)

    try:
        df = await asyncio.to_thread(query_df, query, params, None, False)
    except Exception as e:
        log.warning("erp_get_sales_summary_failed", error=str(e), start_date=str(start_date), end_date=str(end_date))
        return {"total_revenue": 0, "total_orders": 0, "avg_ticket": 0}

    if df.is_empty():
        return {"total_revenue": 0, "total_orders": 0, "avg_ticket": 0}

    total_revenue = df["order_value"].sum()
    total_orders = df.height
    avg_ticket = total_revenue / total_orders if total_orders > 0 else 0

    return {
        "total_revenue": float(total_revenue),
        "total_orders": int(total_orders),
        "avg_ticket": float(avg_ticket),
    }


async def get_channel_breakdown_polars(start_date: date, end_date: date) -> pl.DataFrame:
    """
    Get sales breakdown by channel using parameterized query.
    """
    query = """
        SELECT
            COALESCE(e.ORIGEM_NOME, 'Loja Física/Outros') as channel,
            SUM(i.QUANT * i.VLR_UNIT) as total_value,
            COUNT(DISTINCT p.PEDIDO) as order_count
        FROM dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
        JOIN dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE i WITH (NOLOCK) ON p.PEDIDO = i.PEDIDO
        LEFT JOIN dbo.ECOM_ORIGEM e WITH (NOLOCK) ON p.ORIGEM = e.ORIGEM_ID
        WHERE CAST(COALESCE(p.DTAPROVACAO, p.DATA) as DATE) BETWEEN %s AND %s
          AND ISNULL(p.STATUS, '') NOT LIKE '%Cancel%'
        GROUP BY e.ORIGEM_NOME
        ORDER BY total_value DESC
    """
    params = (start_date, end_date)

    try:
        return await asyncio.to_thread(query_df, query, params, None, False)
    except Exception as e:
        log.warning("erp_get_channel_breakdown_failed", error=str(e), start_date=str(start_date), end_date=str(end_date))
        return pl.DataFrame()


def get_product_channel_performance(sku: str, start_date: date, end_date: date) -> List[Dict[str, Any]]:
    """
    Get channel breakdown for a specific product SKU via parameterized query.
    """
    query = """
        SELECT
            COALESCE(e.ORIGEM_NOME, 'Loja Física/Outros') as channel,
            COUNT(DISTINCT p.PEDIDO) as orders_count,
            SUM(i.QUANT) as items_sold,
            SUM(i.QUANT * i.VLR_UNIT) as total_revenue
        FROM dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE i WITH (NOLOCK)
        JOIN dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK) ON i.PEDIDO = p.PEDIDO
        LEFT JOIN dbo.ECOM_ORIGEM e WITH (NOLOCK) ON p.ORIGEM = e.ORIGEM_ID
        WHERE LTRIM(RTRIM(i.CODID)) = %s
          AND CAST(COALESCE(p.DTAPROVACAO, p.DATA) as DATE) BETWEEN %s AND %s
          AND ISNULL(p.STATUS, '') NOT LIKE '%Cancel%'
        GROUP BY e.ORIGEM_NOME
        ORDER BY total_revenue DESC
    """
    params = (str(sku).strip(), start_date, end_date)

    try:
        df = query_df(query, params, None, False)
    except Exception as e:
        log.warning("erp_get_product_channel_performance_failed", error=str(e), sku=sku)
        return []

    if df.is_empty():
        return []

    channels = []
    for row in df.iter_rows(named=True):
        channels.append(
            {
                "channel": row["channel"] or "Outros",
                "orders_count": int(row["orders_count"] or 0),
                "items_sold": int(row["items_sold"] or 0),
                "total_revenue": float(row["total_revenue"] or 0),
            }
        )

    return channels
