
import os
import sys
from datetime import date
from sqlalchemy import text
from sqlmodel import Session
from app.core.database import engine
from app.modules.sales.analytics_service import AnalyticsService

def check_all_companies():
    target_date = date(2026, 3, 8) 

    with Session(engine) as session:
        # Get all company IDs
        companies = session.execute(text("SELECT DISTINCT company_id FROM app_config")).scalars().all()
        
        for co_id in companies:
            AnalyticsService._cache.clear()
            print(f"\n--- RESULTS for Company {co_id} on {target_date} ---")
            try:
                results, rev, cost = AnalyticsService.get_top_products_v2(session, target_date, target_date, co_id, top_n=50)
                if not results:
                    print("  No sales found.")
                    continue
                for p in results:
                    status = "!!" if p.margin_percent < 0 else "  "
                    print(f"{status} SKU: {p.product_sku:10} | Margin: {p.margin_percent:8.1f}% | Name: {p.product_name}")
            except Exception as e:
                print(f"  Error checking company {co_id}: {e}")

if __name__ == "__main__":
    check_all_companies()
