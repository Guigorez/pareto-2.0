import sys

from sqlmodel import Session, text

from app.core.database import engine

sys.stdout.reconfigure(encoding="utf-8")


def check_sales_tables():
    print("Checking Sales Tables in Current DB...")
    with Session(engine) as session:
        # Check DB Name
        db_name = session.execute(text("SELECT DB_NAME()")).scalar()
        print(f"Connected to Database: {db_name}")

        try:
            # Check Table Existence/Count
            query = text(
                "SELECT COUNT(*) FROM dbo.PEDIDO_MATERIAIS_CLIENTE WITH (NOLOCK)"
            )
            count = session.execute(query).scalar()
            print(f"Orders in table: {count}")

            # Check Today's Sales (assuming today is 2026-02-03 based on user context)
            query_today = text("""
                SELECT COUNT(*), SUM(Total) 
                FROM (
                    SELECT (SUM(i.QUANT * i.VLR_UNIT)) as Total
                    FROM dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
                    JOIN dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE i WITH (NOLOCK) ON p.PEDIDO = i.PEDIDO
                    WHERE p.DATA BETWEEN '2026-02-03 00:00:00' AND '2026-02-03 23:59:59'
                    GROUP BY p.PEDIDO
                ) as Sub
            """)
            result = session.execute(query_today).fetchone()
            print(f"Sales Today (2026-02-03): {result[0]} orders, Total: {result[1]}")

            # Check Max Date
            query_max = text(
                "SELECT MAX(DATA) FROM dbo.PEDIDO_MATERIAIS_CLIENTE WITH (NOLOCK)"
            )
            max_date = session.execute(query_max).scalar()
            print(f"Latest Sale in DB: {max_date}")

        except Exception as e:
            print(f"Error accessing Sales table: {e}")


if __name__ == "__main__":
    check_sales_tables()
