import sys

from sqlmodel import Session, text

from app.core.database import engine

# Set encoding to utf-8 for console output
sys.stdout.reconfigure(encoding="utf-8")


def check_data():
    print("--- CHECK START ---")
    try:
        with Session(engine) as session:
            # 1. Check Date Range
            query_range = text(
                "SELECT MIN(DATA), MAX(DATA), COUNT(*) FROM dbo.PEDIDO_MATERIAIS_CLIENTE WITH (NOLOCK)"
            )
            result_range = session.execute(query_range).fetchone()
            min_date = result_range[0]
            max_date = result_range[1]
            count = result_range[2]

            print(f"Total Orders: {count}")
            print(f"Min Date: {min_date}")
            print(f"Max Date: {max_date}")

            # 2. Check Recent Sales Pattern
            print("\n--- RECENT 5 ORDERS ---")
            query_recent = text("""
                SELECT TOP 5 PEDIDO, DATA, STATUS 
                FROM dbo.PEDIDO_MATERIAIS_CLIENTE WITH (NOLOCK) 
                ORDER BY DATA DESC
            """)
            for row in session.execute(query_recent):
                print(f"ID: {row.PEDIDO} | Date: {row.DATA} | Status: {row.STATUS}")

            # 3. Check Status Values
            print("\n--- STATUS SUMMARY ---")
            query_status = text(
                "SELECT STATUS, COUNT(*) as qty FROM dbo.PEDIDO_MATERIAIS_CLIENTE WITH (NOLOCK) GROUP BY STATUS"
            )
            for row in session.execute(query_status):
                print(f"Status: '{row.STATUS}' | Count: {row.qty}")

    except Exception as e:
        print(f"ERROR: {e}")
        import traceback

        traceback.print_exc()
    print("--- CHECK END ---")


if __name__ == "__main__":
    check_data()
