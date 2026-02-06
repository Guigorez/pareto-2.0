import sys

from sqlmodel import Session, text

from app.core.database import engine

sys.stdout.reconfigure(encoding="utf-8")


def list_columns():
    with Session(engine) as session:
        q = text(
            "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'PEDIDO_MATERIAIS_ITENS_CLIENTE'"
        )
        cols = [r[0] for r in session.execute(q).fetchall()]
        print("ALL COLUMNS:")
        for c in cols:
            print(c)


if __name__ == "__main__":
    list_columns()
