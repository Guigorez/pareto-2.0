
import sqlite3
import os
import sys

# Add backend to path to import models
sys.path.append(os.path.join(os.getcwd(), 'backend'))

from app.modules.purchase.models import ImportOperation, PurchaseOrder, PurchaseItem, NcmTax, ImportCost, SiscomexTax

db_path = os.path.abspath(os.path.join('backend', 'pareto_app.db'))
print(f"Syncing DB at: {db_path}")

def sync_table(table_name, model_class):
    conn = sqlite3.connect(db_path)
    c = conn.cursor()
    
    print(f"\nSyncing table: {table_name}")
    try:
        c.execute(f"PRAGMA table_info({table_name})")
        existing_cols = {r[1] for r in c.fetchall()}
        
        if not existing_cols:
            print(f"  Table {table_name} does not exist at all!")
            conn.close()
            return

        # Get columns from model fields
        # Note: SQLModel uses .__fields__ 
        model_fields = model_class.__fields__
        
        for field_name, field in model_fields.items():
            if field_name not in existing_cols:
                # Handle field type mapping
                sql_type = "TEXT"
                type_str = str(field.type_).lower()
                if "int" in type_str:
                    sql_type = "INTEGER"
                elif "float" in type_str or "real" in type_str:
                    sql_type = "REAL"
                elif "bool" in type_str:
                    sql_type = "INTEGER" # SQLite doesn't have Boolean, use Integer
                elif "datetime" in type_str:
                    sql_type = "DATETIME"
                
                print(f"  Adding missing column: {field_name} ({sql_type})")
                try:
                    c.execute(f"ALTER TABLE {table_name} ADD COLUMN {field_name} {sql_type}")
                except Exception as e:
                    print(f"  Failed to add {field_name}: {e}")
    except Exception as e:
        print(f"  Error syncing {table_name}: {e}")
                
    conn.commit()
    conn.close()

if __name__ == "__main__":
    sync_table("purchase_import_operation", ImportOperation)
    sync_table("purchase_order", PurchaseOrder)
    sync_table("purchase_item", PurchaseItem)
    sync_table("purchase_ncm_tax", NcmTax)
    sync_table("purchase_import_cost", ImportCost)
    sync_table("purchase_siscomex_tax", SiscomexTax)
    print("\nMassive Sync Complete.")
