import sys

from sqlmodel import Session, text

from app.core.database import engine

# Set encoding to utf-8
sys.stdout.reconfigure(encoding="utf-8")


def check():
    with Session(engine) as session:
        query = text("SELECT MAX(DATA) FROM dbo.PEDIDO_MATERIAIS_CLIENTE WITH (NOLOCK)")
        result = session.execute(query).fetchone()
        print(f"MAX DATE: {result[0]}")


if __name__ == "__main__":
    check()
