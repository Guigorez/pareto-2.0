import sys
import os
sys.path.append(os.getcwd())
from sqlalchemy import text
from app.core.database import _sync_engine, _sync_url

print("Sync URL:", _sync_url)

if _sync_engine:
    with _sync_engine.begin() as conn:
        conn.execute(text("ALTER TABLE product_profiles ADD COLUMN IF NOT EXISTS is_hidden BOOLEAN DEFAULT FALSE"))
    print("Column added successfully.")
else:
    print("No sync engine.")
