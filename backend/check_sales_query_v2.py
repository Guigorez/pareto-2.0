import sys

from sqlmodel import Session, text

from app.core.database import engine

sys.stdout.reconfigure(encoding="utf-8")


def check_query():
    print("--- SALES QUERY DEBUG V2 ---")
    with Session(engine) as session:
        # Test SARGable Range
        q = text(
            "SELECT COUNT(*) FROM dbo.PEDIDO_MATERIAIS_CLIENTE WHERE DATA >= '2026-02-03' AND DATA < '2026-02-04'"
        )
        c = session.execute(q).scalar()
        print(f"Count (Range String): {c}")
    print("--- END ---")


if __name__ == "__main__":
    check_query()
