from datetime import date
from typing import List

from sqlalchemy import text
from sqlmodel import Session

from app.core.database import erp_engine
from app.modules.sales.schemas import SaleBase


def get_sales_by_period(
    session: Session, start_date: date, end_date: date
) -> List[SaleBase]:
    # We ignore the passed 'session' (Local DB) and use erp_engine
    with Session(erp_engine) as erp_session:
        return _get_sales_by_period_internal(erp_session, start_date, end_date)


def _get_sales_by_period_internal(
    session: Session, start_date: date, end_date: date
) -> List[SaleBase]:
    """
    Recupera vendas do período do banco legado via Raw SQL.
    """
    query = text("""
        SELECT
            p.PEDIDO as order_id,
            p.DATA as date,
            COALESCE(e.ORIGEM_NOME, 'Loja Física/Outros') as channel,
            ISNULL(p.STATUS, 'Indefinido') as status,
            -- Soma dos itens para garantir valor real do produto vendido
            SUM(i.QUANT * i.VLR_UNIT) as total_value,
            SUM(i.QUANT) as items_count
        FROM dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
        JOIN dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE i WITH (NOLOCK) ON p.PEDIDO = i.PEDIDO
        LEFT JOIN dbo.ECOM_ORIGEM e WITH (NOLOCK) ON p.ORIGEM = e.ORIGEM_ID
        WHERE CAST(p.DATA as DATE) BETWEEN :start_date AND :end_date
          AND ISNULL(p.STATUS, '') NOT LIKE '%Cancel%'
        GROUP BY p.PEDIDO, p.DATA, e.ORIGEM_NOME, p.STATUS
        ORDER BY p.DATA DESC
    """)

    result = session.execute(
        query,
        {
            "start_date": start_date.strftime("%Y-%m-%d"),
            "end_date": end_date.strftime("%Y-%m-%d"),
        },
    )

    sales = []
    for row in result.mappings():
        sale = SaleBase(
            order_id=row["order_id"],
            date=row["date"],
            channel=row["channel"],
            status=row["status"],
            total_value=float(row["total_value"] or 0),
            items_count=row["items_count"],
        )
        sales.append(sale)

    return sales


def get_product_performance(
    session: Session, start_date: date, end_date: date, limit: int = 5
) -> List[dict]:
    # Ignore passed session, use ERP engine
    with Session(erp_engine) as erp_session:
        return _get_product_performance_internal(
            erp_session, start_date, end_date, limit
        )


def _get_product_performance_internal(
    session: Session, start_date: date, end_date: date, limit: int = 5
) -> List[dict]:
    """
    Recupera os produtos mais vendidos no período (Top 5 por Receita).
    """
    query = text(f"""
        SELECT TOP {limit}
            MAX(i.DESCRICAOPROD) as product_name,
            COUNT(DISTINCT p.PEDIDO) as orders_count,
            SUM(i.QUANT) as items_sold,
            SUM(i.QUANT * i.VLR_UNIT) as total_revenue
        FROM dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE i WITH (NOLOCK)
        JOIN dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK) ON i.PEDIDO = p.PEDIDO
        WHERE CAST(p.DATA as DATE) BETWEEN :start_date AND :end_date
          AND ISNULL(p.STATUS, '') NOT LIKE '%Cancel%'
        GROUP BY i.CODID
        ORDER BY total_revenue DESC
    """)

    result = session.execute(
        query,
        {
            "start_date": start_date.strftime("%Y-%m-%d"),
            "end_date": end_date.strftime("%Y-%m-%d"),
        },
    )

    products = []
    for row in result.mappings():
        products.append(
            {
                "product_name": row["product_name"] or "Produto Desconhecido",
                "orders_count": row["orders_count"],
                "items_sold": row["items_sold"],
                "total_revenue": float(row["total_revenue"] or 0),
                "margin_percent": 0.0,  # Placeholder for now
            }
        )

    return products


def get_raw_sales_year(session: Session, year: int) -> List[dict]:
    """
    Recupera todas as vendas de um ano específico para sincronização.
    ignores 'session' (local DB) and uses erp_engine.
    """
    with Session(erp_engine) as erp_session:
        return _get_raw_sales_year_internal(erp_session, year)


def _get_raw_sales_year_internal(session: Session, year: int) -> List[dict]:
    # Query otimizada buscando cabeçalho e itens
    query = text("""
        SELECT
            p.PEDIDO as order_id,
            p.DATA as date,
            COALESCE(e.ORIGEM_NOME, 'Outros') as channel,
            ISNULL(p.STATUS, 'Indefinido') as status,
            i.CODID as item_code,
            i.DESCRICAOPROD as item_name,
            i.QUANT as quantity,
            i.VLR_UNIT as unit_price,
            (i.QUANT * i.VLR_UNIT) as total_item
        FROM dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
        JOIN dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE i WITH (NOLOCK) ON p.PEDIDO = i.PEDIDO
        LEFT JOIN dbo.ECOM_ORIGEM e WITH (NOLOCK) ON p.ORIGEM = e.ORIGEM_ID
        WHERE YEAR(CAST(p.DATA as DATE)) = :year
          AND ISNULL(p.STATUS, '') NOT LIKE '%Cancel%'
        ORDER BY p.PEDIDO
    """)

    result = session.execute(query, {"year": year})

    # Agrupamento manual no Python para criar estrutura de itens
    sales_map = {}

    for row in result.mappings():
        order_id = row["order_id"]

        if order_id not in sales_map:
            sales_map[order_id] = {
                "erp_order_id": order_id,
                "issue_date": row["date"],
                "channel": row["channel"],
                "status": row["status"],
                "total_value": 0.0,
                "items": [],
            }

        # Add Item
        sales_map[order_id]["items"].append(
            {
                "code": row["item_code"],
                "name": row["item_name"],
                "quantity": row["quantity"],
                "price": float(row["unit_price"]),
                "total": float(row["total_item"]),
            }
        )

        # Accumulate Total
        sales_map[order_id]["total_value"] += float(row["total_item"])

    return list(sales_map.values())
