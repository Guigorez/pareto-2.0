import sys

from sqlmodel import Session, text

from app.core.database import engine

sys.stdout.reconfigure(encoding="utf-8")


def check_columns():
    with Session(engine) as session:
        # ITENS
        q = text(
            "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'PEDIDO_MATERIAIS_ITENS_CLIENTE'"
        )
        cols = [r[0].upper() for r in session.execute(q).fetchall()]
        req = ["PEDIDO", "MATERIAL", "QUANT", "VLR_UNIT", "AUTOID"]
        missing = [c for c in req if c not in cols]
        print(f"ITENS MISSING: {missing}" if missing else "ITENS: ALL FOUND")

        # MATERIAIS
        q2 = text(
            "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'MATERIAIS'"
        )
        cols2 = [r[0].upper() for r in session.execute(q2).fetchall()]
        req2 = ["CODID", "DESCRICAO"]
        missing2 = [c for c in req2 if c not in cols2]
        print(f"MATERIAIS MISSING: {missing2}" if missing2 else "MATERIAIS: ALL FOUND")


if __name__ == "__main__":
    check_columns()
