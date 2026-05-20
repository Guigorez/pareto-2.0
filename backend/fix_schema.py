import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.chdir(os.path.dirname(os.path.abspath(__file__)))

from dotenv import load_dotenv
load_dotenv(".env")

from sqlalchemy import text
from app.core.database import get_session

def add_column():
    gen = get_session()
    session = next(gen)
    try:
        session.execute(text("ALTER TABLE ads_safety_profile ADD COLUMN channel VARCHAR DEFAULT 'GLOBAL';"))
        session.execute(text("CREATE INDEX ix_ads_safety_profile_channel ON ads_safety_profile (channel);"))
        
        # also drop the old unique constraint and add the new one
        session.execute(text("ALTER TABLE ads_safety_profile DROP CONSTRAINT IF EXISTS uq_ads_safety_company_sku_window;"))
        session.execute(text("ALTER TABLE ads_safety_profile ADD CONSTRAINT uq_ads_safety_company_sku_channel_window UNIQUE (company_id, product_sku, channel, window_days);"))
        
        session.commit()
        print("SUCCESS: Added channel column to ads_safety_profile")
    except Exception as e:
        session.rollback()
        print(f"FAILED: {e}")
    finally:
        try:
            next(gen)
        except StopIteration:
            pass

if __name__ == "__main__":
    add_column()
