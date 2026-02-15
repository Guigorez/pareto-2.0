import asyncio
from sqlmodel import SQLModel
from app.core.database import async_engine
from app.modules.purchase.models import PurchaseOrder, PurchaseItem, ImportOperation
from app.modules.sales.models import Sale
from typing import Optional

async def sync_schema():
    print("Starting comprehensive schema synchronization...")
    
    models = {
        "purchase_order": PurchaseOrder,
        "purchase_item": PurchaseItem,
        "purchase_import_operation": ImportOperation,
        "sales": Sale
    }
    
    async with async_engine.begin() as conn:
        for table, model in models.items():
            print(f"Checking table: {table}")
            
            # Get existing columns
            result = await conn.exec_driver_sql(f"PRAGMA table_info({table})")
            existing_cols = {row[1] for row in result.fetchall()}
            
            # Get expected columns from SQLModel (Pydantic v2 style)
            expected_cols = model.model_fields
            
            for col_name, field in expected_cols.items():
                # Determine type and default for SQLite
                python_type = field.annotation
                sqlite_type = "TEXT"
                default_val = "NULL"
                
                # Basic mapping
                if python_type == int or "int" in str(python_type): 
                    sqlite_type = "INTEGER"
                    default_val = "0"
                elif python_type == float or "float" in str(python_type): 
                    sqlite_type = "REAL"
                    default_val = "0.0"
                elif python_type == bool or "bool" in str(python_type): 
                    sqlite_type = "BOOLEAN"
                    default_val = "0"
                elif "datetime" in str(python_type):
                    sqlite_type = "DATETIME"
                    default_val = "CURRENT_TIMESTAMP"

                if col_name not in existing_cols:
                    if col_name == "id": continue
                    
                    print(f"  - Adding column '{col_name}' ({sqlite_type}) with DEFAULT {default_val}...")
                    try:
                        sql = f"ALTER TABLE {table} ADD COLUMN {col_name} {sqlite_type} DEFAULT {default_val}"
                        await conn.exec_driver_sql(sql)
                    except Exception as e:
                        print(f"    ERROR adding column: {e}")
                else:
                    # Column exists, but might have NULLs from previous partial sync
                    if default_val != "NULL":
                        # print(f"  - Ensuring no NULLs in '{col_name}'...")
                        try:
                            sql = f"UPDATE {table} SET {col_name} = {default_val} WHERE {col_name} IS NULL"
                            await conn.exec_driver_sql(sql)
                        except Exception as e:
                            print(f"    ERROR updating NULLs for '{col_name}': {e}")
            
    print("Schema synchronization complete.")

if __name__ == "__main__":
    asyncio.run(sync_schema())
