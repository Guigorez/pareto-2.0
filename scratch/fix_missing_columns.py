import os
import sys
from pathlib import Path

# Add backend to path
sys.path.append(str(Path(__file__).parent.parent / "backend"))

from dotenv import load_dotenv
load_dotenv(Path(__file__).parent.parent / "backend" / ".env")

from sqlalchemy import create_engine, inspect, text
from app.modules.purchase.models import PurchaseItem

def get_sql_type(col):
    # Map SQLAlchemy type to PostgreSQL type string
    type_str = str(col.type)
    if "VARCHAR" in type_str:
        return "VARCHAR"
    elif "INTEGER" in type_str:
        return "INTEGER"
    elif "FLOAT" in type_str or "Numeric" in type_str:
        return "DOUBLE PRECISION"
    elif "BOOLEAN" in type_str:
        return "BOOLEAN"
    elif "DATETIME" in type_str or "TIMESTAMP" in type_str:
        return "TIMESTAMP"
    elif "TEXT" in type_str:
        return "TEXT"
    else:
        return "VARCHAR"

def fix_columns():
    database_url = os.getenv("DATABASE_URL")
    if database_url and database_url.startswith("postgresql+asyncpg://"):
        database_url = database_url.replace("postgresql+asyncpg://", "postgresql://")
    
    print(f"Connecting to database: {database_url.split('@')[-1] if database_url else 'None'}")
    engine = create_engine(database_url)
    
    inspector = inspect(engine)
    table_name = "purchase_item"
    
    if not inspector.has_table(table_name):
        print(f"Table {table_name} does not exist in the database!")
        return
        
    existing_cols = {c['name']: c for c in inspector.get_columns(table_name)}
    print(f"Existing columns in '{table_name}': {len(existing_cols)}")
    
    missing_cols = []
    for col in PurchaseItem.__table__.columns:
        if col.name not in existing_cols:
            col_type = get_sql_type(col)
            default_val = "0.0" if "DOUBLE" in col_type else ("1" if col.name == "company_id" else "NULL")
            if "INTEGER" in col_type and col.name == "company_id":
                default_val = "1"
            elif "INTEGER" in col_type:
                default_val = "0"
            elif "BOOLEAN" in col_type:
                default_val = "FALSE"
                
            missing_cols.append((col.name, col_type, default_val))
            
    if not missing_cols:
        print("No missing columns found!")
        return
        
    print(f"Found {len(missing_cols)} missing columns:")
    for name, col_type, default_val in missing_cols:
        print(f" - {name} ({col_type}) [Default: {default_val}]")
        
    # Apply changes
    with engine.begin() as conn:
        for name, col_type, default_val in missing_cols:
            alter_query = f"ALTER TABLE {table_name} ADD COLUMN IF NOT EXISTS {name} {col_type}"
            if default_val != "NULL":
                alter_query += f" DEFAULT {default_val}"
            print(f"Executing: {alter_query}")
            conn.execute(text(alter_query))
            
    print("All missing columns fixed successfully!")
    engine.dispose()

if __name__ == "__main__":
    fix_columns()
