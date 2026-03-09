
from sqlalchemy import text
from app.core.database import engine

def check_logistics():
    with engine.connect() as conn:
        res = conn.execute(text("SELECT id, company_id, key, value FROM app_config WHERE key = 'logistics_unit'")).all()
        for row in res:
            print(f"ID: {row.id} | Company: {row.company_id} | Value: '{row.value}'")

if __name__ == "__main__":
    check_logistics()
