import os
from sqlalchemy import create_engine, text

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
    print("Altering purchaseitem table...")
    try:
        conn.execute(text("ALTER TABLE purchaseitem ADD COLUMN product_code VARCHAR;"))
        conn.commit()
        print("Success")
    except Exception as e:
        print(f"Error: {e}")
