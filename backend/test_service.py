
import os
import sys


# Adiciona o diretório backend ao path
current_dir = os.path.dirname(os.path.abspath(__file__))
if current_dir not in sys.path:
    sys.path.append(current_dir)
os.chdir(current_dir) # Change working directory to backend

from app.db.session import SessionLocal
from app.modules.sales.ads_snapshot_service import AdsSnapshotService
from datetime import date

def test_rebuild():
    db = SessionLocal()
    try:
        company_id = 1
        start_date = date(2026, 3, 1)
        end_date = date(2026, 3, 10)
        
        print(f"Testing rebuild for company {company_id} from {start_date} to {end_date}")
        results = AdsSnapshotService.list_daily_snapshots(
            db, 
            company_id=company_id,
            start_date=start_date,
            end_date=end_date
        )
        print(f"Success! Got {len(results)} snapshots")
        for s in results[:5]:
            print(f"Date: {s.snapshot_date}, SKU: {s.product_sku}, Revenue: {s.gross_revenue}")
            
    except Exception as e:
        print(f"Error: {type(e).__name__}: {e}")
        import traceback
        traceback.print_exc()
    finally:
        db.close()

if __name__ == "__main__":
    test_rebuild()
