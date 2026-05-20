"""
Direct test: hit the ads snapshot service function with a real DB session.
Run from backend/ dir: ..\venv\Scripts\python.exe test_ads_endpoint.py
"""
import sys
import os

# Setup path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.chdir(os.path.dirname(os.path.abspath(__file__)))

# Load env
from dotenv import load_dotenv
load_dotenv(".env")

from datetime import date
from app.core.database import get_session

def test():
    gen = get_session()
    session = next(gen)
    try:
        from app.modules.sales.ads_snapshot_service import AdsSnapshotService
        
        today = date.today()
        start = today.replace(day=1)
        end = today
        
        print(f"Testing rebuild_daily_snapshots for company_id=1, {start} to {end}")
        print("---")
        
        result = AdsSnapshotService.rebuild_daily_snapshots(
            session=session,
            company_id=1,
            start_date=start,
            end_date=end,
        )
        
        print(f"SUCCESS: Got {len(result)} snapshot records")
        for r in result[:3]:
            print(f"  - {r.snapshot_date} | {r.product_sku} | spent={r.spent_amount} | rev={r.gross_revenue}")
            
    except Exception as e:
        import traceback
        print(f"FAILED: {type(e).__name__}: {e}")
        traceback.print_exc()
    finally:
        try:
            next(gen)
        except StopIteration:
            pass

if __name__ == "__main__":
    test()
