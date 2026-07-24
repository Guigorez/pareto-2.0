"""
ERP Repository - Polars-Powered Analytics Reads
================================================

This module provides high-performance read access to the legacy SQL Server ERP.
All queries use ConnectorX + Polars for blazing fast data loading.

Key Functions:
- get_sales_by_period(): Dashboard sales data
- get_product_performance(): Top products (Pareto analysis)
- get_raw_sales_year(): Full year sync data
"""

import asyncio
from datetime import date, datetime
from typing import List, Optional

import polars as pl

from app.core.database import read_erp_polars
from app.modules.sales.schemas import SaleBase


async def get_sales_by_period(start_date: date, end_date: date) -> List[SaleBase]:
    """
    Recupera vendas do período do ERP via Polars (ultra-rápido).
    
    Args:
        start_date: Data inicial
        end_date: Data final
        
    Returns:
        Lista de SaleBase com dados de vendas
    """
    query = f"""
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
        WHERE CAST(COALESCE(p.DTAPROVACAO, p.DATA) as DATE) BETWEEN '{start_date}' AND '{end_date}'
          AND ISNULL(p.STATUS, '') NOT LIKE '%Cancel%'
        GROUP BY p.PEDIDO, COALESCE(p.DTAPROVACAO, p.DATA), e.ORIGEM_NOME, p.STATUS
        ORDER BY p.DATA DESC
    """
    
    try:
        df = await asyncio.to_thread(read_erp_polars, query)
    except Exception as e:
        # Fallback: return empty list on connection error
        print(f"[ERP] Connection error: {e}")
        return []
    
    if df.is_empty():
        return []
    
    # Convert Polars DataFrame to list of SaleBase
    sales = []
    for row in df.iter_rows(named=True):
        raw_date = row["date"]
        sale_date = (
            datetime.combine(raw_date, datetime.min.time())
            if isinstance(raw_date, date)
            else raw_date
        )
        sales.append(SaleBase(
            order_id=row["order_id"],
            date=sale_date,
            channel=row["channel"] or "Outros",
            status=row["status"] or "Indefinido",
            total_value=float(row["total_value"] or 0),
            items_count=int(row["items_count"] or 0),
        ))
    
    return sales


async def get_product_performance(start_date: date, end_date: date, limit: Optional[int] = None) -> List[dict]:
    """
    Recupera os produtos mais vendidos no período (Pareto).
    
    Args:
        start_date: Data inicial
        end_date: Data final
        limit: Número máximo de produtos (None para todos)
        
    Returns:
        Lista de dicts com performance de produtos
    """
    top_clause = f"TOP {limit}" if limit is not None else ""
    query = f"""
        SELECT {top_clause}
            i.CODID as product_sku,
            MAX(i.DESCRICAOPROD) as product_name,
            COUNT(DISTINCT p.PEDIDO) as orders_count,
            SUM(i.QUANT) as items_sold,
            SUM(i.QUANT * i.VLR_UNIT) as total_revenue
        FROM dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE i WITH (NOLOCK)
        JOIN dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK) ON i.PEDIDO = p.PEDIDO
        WHERE CAST(COALESCE(p.DTAPROVACAO, p.DATA) as DATE) BETWEEN '{start_date}' AND '{end_date}'
          AND ISNULL(p.STATUS, '') NOT LIKE '%Cancel%'
        GROUP BY i.CODID
        ORDER BY total_revenue DESC
    """
    
    try:
        df = await asyncio.to_thread(read_erp_polars, query)
    except Exception as e:
        print(f"[ERP] Connection error: {e}")
        return []
    
    if df.is_empty():
        return []
    
    products = []
    for row in df.iter_rows(named=True):
        products.append({
            "product_sku": str(row["product_sku"]),
            "product_name": row["product_name"] or "Produto Desconhecido",
            "orders_count": int(row["orders_count"] or 0),
            "items_sold": int(row["items_sold"] or 0),
            "total_revenue": float(row["total_revenue"] or 0),
            "margin_percent": 0.0,  # Placeholder
        })
    
    return products


async def get_daily_sales_for_forecast() -> pl.DataFrame:
    """
    Recupera vendas diárias agregadas para o forecast.
    Busca TODOS os dados históricos do ERP para alimentar o modelo de previsão.
    
    Returns:
        Polars DataFrame com colunas: date, total_value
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
        df = await asyncio.to_thread(read_erp_polars, query)
        return df
    except Exception as e:
        print(f"[ERP] Connection error in get_daily_sales_for_forecast: {e}")
        return pl.DataFrame()
async def get_raw_sales_year(year: int) -> List[dict]:
    """
    Recupera todas as vendas de um ano específico para sincronização.
    
    Args:
        year: Ano a sincronizar (ex: 2024)
        
    Returns:
        Lista de dicts com vendas completas + itens
    """
    query = f"""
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
        WHERE YEAR(CAST(COALESCE(p.DTAPROVACAO, p.DATA) as DATE)) = {year}
          AND ISNULL(p.STATUS, '') NOT LIKE '%Cancel%'
        ORDER BY p.PEDIDO
    """
    
    try:
        df = await asyncio.to_thread(read_erp_polars, query)
    except Exception as e:
        print(f"[ERP] Connection error: {e}")
        return []
    
    if df.is_empty():
        return []
    
    # Group by order_id using Polars
    sales_map = {}
    
    for row in df.iter_rows(named=True):
        order_id = row["order_id"]
        
        if order_id not in sales_map:
            sales_map[order_id] = {
                "erp_order_id": order_id,
                "issue_date": row["date"],
                "channel": row["channel"],
                "status": row["status"],
                "total_value": 0.0,
                "total_cost": 0.0,
                "items": [],
            }
        
        # Add item
        item_total = float(row["total_item"] or 0)
        item_cost = float(row["cost_price"] or 0) * int(row["quantity"] or 0)
        sales_map[order_id]["items"].append({
            "code": row["item_code"],
            "name": row["item_name"],
            "quantity": row["quantity"],
            "price": float(row["unit_price"] or 0),
            "total": item_total,
            "cost_price": float(row["cost_price"] or 0),
        })
        
        # Accumulate totals (cost is still sum of items, total_value is from the order itself)
        sales_map[order_id]["total_value"] = float(row["order_total_value"] or 0)
        sales_map[order_id]["total_cost"] += item_cost
        
        # Add metadata only once (from first row)
        if not sales_map[order_id].get("uf"):
            sales_map[order_id]["uf"] = row["uf"]
            sales_map[order_id]["city"] = row["city"]
            sales_map[order_id]["gender"] = row["gender"]
            sales_map[order_id]["freight_value"] = float(row["freight_value"] or 0)
    
    return list(sales_map.values())


# =============================================================================
# AGGREGATION HELPERS (Polars-native)
# =============================================================================

async def get_sales_summary_polars(start_date: date, end_date: date) -> dict:
    """
    Get aggregated sales summary using Polars native operations.
    Much faster than iterating through ORM objects.
    
    Returns:
        dict with total_revenue, total_orders, avg_ticket
    """
    query = f"""
        SELECT
            p.PEDIDO as order_id,
            SUM(i.QUANT * i.VLR_UNIT) as order_value
        FROM dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
        JOIN dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE i WITH (NOLOCK) ON p.PEDIDO = i.PEDIDO
        WHERE CAST(COALESCE(p.DTAPROVACAO, p.DATA) as DATE) BETWEEN '{start_date}' AND '{end_date}'
          AND ISNULL(p.STATUS, '') NOT LIKE '%Cancel%'
        GROUP BY p.PEDIDO
    """
    
    try:
        df = await asyncio.to_thread(read_erp_polars, query)
    except Exception as e:
        print(f"[ERP] Connection error: {e}")
        return {"total_revenue": 0, "total_orders": 0, "avg_ticket": 0}
    
    if df.is_empty():
        return {"total_revenue": 0, "total_orders": 0, "avg_ticket": 0}
    
    # Native Polars aggregations (blazing fast)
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
    Get sales breakdown by channel using Polars.
    
    Returns:
        Polars DataFrame with channel, total_value, order_count
    """
    query = f"""
        SELECT
            COALESCE(e.ORIGEM_NOME, 'Loja Física/Outros') as channel,
            SUM(i.QUANT * i.VLR_UNIT) as total_value,
            COUNT(DISTINCT p.PEDIDO) as order_count
        FROM dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
        JOIN dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE i WITH (NOLOCK) ON p.PEDIDO = i.PEDIDO
        LEFT JOIN dbo.ECOM_ORIGEM e WITH (NOLOCK) ON p.ORIGEM = e.ORIGEM_ID
        WHERE CAST(COALESCE(p.DTAPROVACAO, p.DATA) as DATE) BETWEEN '{start_date}' AND '{end_date}'
          AND ISNULL(p.STATUS, '') NOT LIKE '%Cancel%'
        GROUP BY e.ORIGEM_NOME
        ORDER BY total_value DESC
    """
    
    try:
        return await asyncio.to_thread(read_erp_polars, query)
    except Exception as e:
        print(f"[ERP] Connection error: {e}")
        return pl.DataFrame()


def get_product_channel_performance(sku: str, start_date: date, end_date: date) -> List[dict]:
    """
    Get channel breakdown for a specific product SKU.
    """
    query = f"""
        SELECT
            COALESCE(e.ORIGEM_NOME, 'Loja Física/Outros') as channel,
            COUNT(DISTINCT p.PEDIDO) as orders_count,
            SUM(i.QUANT) as items_sold,
            SUM(i.QUANT * i.VLR_UNIT) as total_revenue
        FROM dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE i WITH (NOLOCK)
        JOIN dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK) ON i.PEDIDO = p.PEDIDO
        LEFT JOIN dbo.ECOM_ORIGEM e WITH (NOLOCK) ON p.ORIGEM = e.ORIGEM_ID
        WHERE LTRIM(RTRIM(i.CODID)) = '{sku}'
          AND CAST(COALESCE(p.DTAPROVACAO, p.DATA) as DATE) BETWEEN '{start_date}' AND '{end_date}'
          AND ISNULL(p.STATUS, '') NOT LIKE '%Cancel%'
        GROUP BY e.ORIGEM_NOME
        ORDER BY total_revenue DESC
    """
    
    try:
        df = read_erp_polars(query)
    except Exception as e:
        print(f"[ERP] Connection error: {e}")
        return []
    
    if df.is_empty():
        return []
        
    channels = []
    for row in df.iter_rows(named=True):
        channels.append({
            "channel": row["channel"] or "Outros",
            "orders_count": int(row["orders_count"] or 0),
            "items_sold": int(row["items_sold"] or 0),
            "total_revenue": float(row["total_revenue"] or 0),
        })
        
    return channels
