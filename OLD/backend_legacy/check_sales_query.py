import sys

from sqlmodel import Session, text

from app.core.database import engine

sys.stdout.reconfigure(encoding="utf-8")


def check_query():
    print("--- SALES QUERY DEBUG ---")
    with Session(engine) as session:
        # 1. Check DB Name
        db = session.execute(text("SELECT DB_NAME()")).scalar()
        print(f"DB: {db}")

        # 2. Check Max Date (Clean)
        max_date = session.execute(
            text("SELECT MAX(DATA) FROM dbo.PEDIDO_MATERIAIS_CLIENTE WITH (NOLOCK)")
        ).scalar()
        print(f"Max Date: {max_date}")

        # 3. Test Filter - String Literal
        q1 = text(
            "SELECT COUNT(*) FROM dbo.PEDIDO_MATERIAIS_CLIENTE WHERE DATA BETWEEN '2026-02-03 00:00:00' AND '2026-02-03 23:59:59'"
        )
        c1 = session.execute(q1).scalar()
        print(f"Count (String Literal): {c1}")

        # 4. Test Filter - Truncated Date
        q2 = text(
            "SELECT COUNT(*) FROM dbo.PEDIDO_MATERIAIS_CLIENTE WHERE CAST(DATA as DATE) = '2026-02-03'"
        )
        c2 = session.execute(q2).scalar()
        print(f"Count (CAST DATE): {c2}")

    print("--- END DEBUG ---")


if __name__ == "__main__":
    check_query()
