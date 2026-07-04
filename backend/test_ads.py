from app.core.database import SessionLocal
from app.modules.sales.ads_service import AdsService
from datetime import date

def main():
    db = SessionLocal()
    try:
        company_id = 1
        week_start = date(2026, 6, 29) # Monday of that week
        results = AdsService.get_weekly_grid(db, company_id, week_start)
        
        for r in results:
            if r.ads_category == "CAMPANHA":
                print(f"SKU: {r.product_sku}, Name: {r.product_name}")
                
    finally:
        db.close()

if __name__ == "__main__":
    main()
