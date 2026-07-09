import sys
import os
from sqlalchemy import create_engine, text

# Load env variables (simulate simple parsing)
env_vars = {}
with open('.env') as f:
    for line in f:
        if line.strip() and not line.startswith('#'):
            k, v = line.strip().split('=', 1)
            env_vars[k] = v

db_url = env_vars.get('DATABASE_URL')
if db_url.startswith('postgres://'):
    db_url = db_url.replace('postgres://', 'postgresql://')

engine = create_engine(db_url)
with engine.connect() as conn:
    print("=== INVENTORY TABLE ===")
    res = conn.execute(text("SELECT material_id, sku, product_name FROM inventory WHERE sku='5001' OR material_id=417 OR sku='417'"))
    for r in res:
        print(dict(r._mapping))
        
    print("=== PRODUCT PROFILES ===")
    res = conn.execute(text("SELECT id, product_sku, display_name FROM product_profiles WHERE product_sku='5001' OR product_sku='417'"))
    for r in res:
        print(dict(r._mapping))
