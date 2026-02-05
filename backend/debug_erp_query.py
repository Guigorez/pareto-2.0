from datetime import date

from sqlalchemy import text
from sqlmodel import Session

from app.core.database import erp_engine


def test_erp_query():
    test_date = date(2026, 2, 3)

    query = text("""
        SELECT
            p.PEDIDO as order_id,
            p.DATA as date,
            COALESCE(e.ORIGEM_NOME, 'Loja Física/Outros') as channel,
            p.STATUS as status,
            SUM(i.QUANT * i.VLR_UNIT) as total_value,
            COUNT(i.AUTOID) as items_count
        FROM dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
        JOIN dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE i WITH (NOLOCK) ON p.PEDIDO = i.PEDIDO
        LEFT JOIN dbo.ECOM_ORIGEM e WITH (NOLOCK) ON p.ORIGEM = e.ORIGEM_ID
        WHERE CAST(p.DATA as DATE) BETWEEN :start_date AND :end_date
          AND ISNULL(p.STATUS, '') NOT LIKE '%Cancel%'
        GROUP BY p.PEDIDO, p.DATA, e.ORIGEM_NOME, p.STATUS
        ORDER BY p.DATA DESC
    """)

    print(f"=== Testing ERP Query for {test_date} ===")

    with Session(erp_engine) as session:
        result = session.execute(
            query,
            {
                "start_date": test_date.strftime("%Y-%m-%d"),
                "end_date": test_date.strftime("%Y-%m-%d"),
            },
        )

        rows = list(result.mappings())
        print(f"Found {len(rows)} orders")

        for row in rows[:5]:  # Show first 5
            print(
                f"  Order {row['order_id']}: {row['channel']} - R$ {row['total_value']:.2f} - {row['status']}"
            )


if __name__ == "__main__":
    test_erp_query()
