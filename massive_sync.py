
import sqlite3
import os
import sys

# Add backend to path to import models
sys.path.append(os.path.join(os.getcwd(), 'backend'))

from app.modules.purchase.models import ImportOperation, PurchaseOrder, PurchaseItem
from app.modules.auth.models import User

db_path = os.path.abspath(os.path.join('backend', 'pareto_app.db'))
print(f"Syncing DB at: {db_path}")

def sync_table(table_name, model_class):
    conn = sqlite3.connect(db_path)
    c = conn.cursor()
    
    print(f"\nSyncing table: {table_name}")
    c.execute(f"PRAGMA table_info({table_name})")
    existing_cols = {r[1] for r in c.fetchall()}
    
    if not existing_cols:
        print(f"  Table {table_name} does not exist at all!")
        conn.close()
        return

    # Get columns from model fields
    model_fields = model_class.__fields__
    
    for field_name, field in model_fields.items():
        if field_name not in existing_cols:
            # Handle field type mapping
            sql_type = "TEXT"
            if "int" in str(field.type_).lower():
                sql_type = "INTEGER"
            elif "float" in str(field.type_).lower() or "real" in str(field.type_).lower():
                sql_type = "REAL"
            elif "bool" in str(field.type_).lower():
                sql_type = "BOOLEAN"
            elif "datetime" in str(field.type_).lower():
                sql_type = "DATETIME"
            
            print(f"  Adding missing column: {field_name} ({sql_type})")
            try:
                c.execute(f"ALTER TABLE {table_name} ADD COLUMN {field_name} {sql_type}")
            except Exception as e:
                print(f"  Failed to add {field_name}: {e}")
                
    conn.commit()
    conn.close()

if __name__ == "__main__":
    # We use the table names from the models
    sync_table("purchase_import_operation", ImportOperation)
    sync_table("purchase_order", PurchaseOrder)
    sync_table("purchase_item", PurchaseItem)
    # user table might be named 'user' or 'users'
    sync_table("user", User)
    print("\nMassive Sync Complete.")
