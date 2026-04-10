from sqlalchemy import text
from app.core.database import _sync_engine as engine

def main():
    with engine.begin() as conn:
        try:
            conn.execute(text("ALTER TABLE purchase_import_operation ADD COLUMN calculation_mode VARCHAR DEFAULT 'premissas';"))
            print("Column added successfully.")
        except Exception as e:
            print(f"Error (maybe already exists?): {e}")

main()
