from sqlalchemy import create_engine
from sqlalchemy import text
import os
from dotenv import load_dotenv

load_dotenv()
database_url = os.getenv("DATABASE_URL")
if database_url and database_url.startswith("postgresql+asyncpg://"):
    database_url = database_url.replace("postgresql+asyncpg://", "postgresql://")

engine = create_engine(database_url)

def add_col():
    with engine.begin() as conn:
        conn.execute(text("ALTER TABLE purchase_item ADD COLUMN IF NOT EXISTS company_id INTEGER DEFAULT 1"))
        conn.execute(text("CREATE INDEX IF NOT EXISTS ix_purchase_item_company_id ON purchase_item (company_id)"))
    engine.dispose()

if __name__ == "__main__":
    add_col()
