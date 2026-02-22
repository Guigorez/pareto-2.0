import asyncio
import sys
import os

sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from app.db.session import engine
from sqlalchemy import text

def add_columns():
    with engine.begin() as conn:
        try:
            conn.execute(text("ALTER TABLE purchase_import_operation ADD COLUMN financeiro_pct_primeiro FLOAT DEFAULT 100.0;"))
        except Exception as e:
            print("Already has primeiro:", e)
        try:
            conn.execute(text("ALTER TABLE purchase_import_operation ADD COLUMN financeiro_pct_segundo FLOAT DEFAULT 0.0;"))
        except Exception as e:
            print("Already has segundo:", e)
    print("Columns added successfully")

if __name__ == "__main__":
    add_columns()
