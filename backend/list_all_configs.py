
from sqlalchemy import text
from app.core.database import engine

def check_all_configs():
    with engine.connect() as conn:
        res = conn.execute(text("SELECT key, value FROM app_config WHERE company_id = 2")).all()
        for row in res:
            print(f"Key: {row.key} | Value: {row.value}")

if __name__ == "__main__":
    check_all_configs()
