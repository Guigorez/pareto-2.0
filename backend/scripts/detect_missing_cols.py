import asyncio
import sqlite3
from sqlmodel import SQLModel
from app.core.database import async_engine
from app.modules.purchase.models import PurchaseOrder, PurchaseItem
from app.modules.sales.models import Sale

async def detect():
    print("Detecting missing columns...")
    
    models = {
        "purchase_order": PurchaseOrder,
        "purchase_item": PurchaseItem,
        "sales": Sale
    }
    
    missing_report = {}

    async with async_engine.connect() as conn:
        for table, model in models.items():
            result = await conn.exec_driver_sql(f"PRAGMA table_info({table})")
            existing_cols = {row[1] for row in result.fetchall()}
            
            # Get expected columns from SQLModel (Pydantic v2 style)
            expected_cols = model.model_fields
            
            missing = []
            for col_name, field in expected_cols.items():
                if col_name not in existing_cols:
                    # Determine type for SQLite ALTER TABLE
                    python_type = field.annotation
                    sqlite_type = "TEXT"
                    
                    # Basic mapping
                    if python_type == int or "int" in str(python_type): 
                        sqlite_type = "INTEGER"
                    elif python_type == float or "float" in str(python_type): 
                        sqlite_type = "REAL"
                    elif python_type == bool or "bool" in str(python_type): 
                        sqlite_type = "BOOLEAN"
                    elif "datetime" in str(python_type):
                        sqlite_type = "DATETIME"
                    
                    missing.append((col_name, sqlite_type))
            
            if missing:
                missing_report[table] = missing

    if not missing_report:
        print("No missing columns detected!")
    else:
        for table, cols in missing_report.items():
            print(f"Table '{table}' missing: {len(cols)} columns")
            for c_name, c_type in cols:
                print(f"  - {c_name} ({c_type})")
            
    return missing_report

if __name__ == "__main__":
    asyncio.run(detect())
