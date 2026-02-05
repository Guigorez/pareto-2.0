from datetime import date

from sqlalchemy import text
from sqlmodel import Session

from app.core.database import erp_engine


def test_erp_query_no_filter():
    test_date = date(2026, 2, 3)

    # Query WITHOUT STATUS FILTER to see all orders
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
        GROUP BY p.PEDIDO, p.DATA, e.ORIGEM_NOME, p.STATUS
        ORDER BY p.DATA DESC
    """)

    print(f"=== Testing ERP Query for {test_date} (NO STATUS FILTER) ===")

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

        # Group by status
        status_counts = {}
        for row in rows:
            status = row["status"] or "NULL"
            status_counts[status] = status_counts.get(status, 0) + 1

        print("\n=== Status Breakdown ===")
        for status, count in sorted(status_counts.items(), key=lambda x: -x[1]):
            print(f"  {status}: {count} orders")

        print("\n=== Sample Orders ===")
        for row in rows[:10]:
            print(
                f"  Order {row['order_id']}: [{row['status']}] {row['channel']} - R$ {row['total_value']:.2f}"
            )


if __name__ == "__main__":
    test_erp_query_no_filter()
