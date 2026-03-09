
from sqlalchemy import text
from app.core.database import engine

def check_configs():
    with engine.connect() as conn:
        res = conn.execute(text("SELECT key, value, company_id FROM app_config WHERE key IN ('logistics_unit', 'ads_percent', 'tax_percent', 'commission_percent')")).all()
        for row in res:
            print(f"Company: {row.company_id} | Key: {row.key} | Value: {row.value}")

if __name__ == "__main__":
    check_configs()
