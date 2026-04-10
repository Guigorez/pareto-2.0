from datetime import date
from sqlmodel import Session
from app.core.database import _sync_engine as engine
from app.modules.sales.analytics_service import AnalyticsService

def test_dashboard():
    with Session(engine) as session:
        today = date.today()
        # Test getting real data for company 1 (AnimoShop Dev)
        try:
            print(f"Fetching sales for {today}...")
            sales = AnalyticsService.get_sales_by_period(session, today, today, 1)
            print(f"Got {len(sales)} sales.")
            
            print("Testing get_top_products_v2...")
            res = AnalyticsService.get_top_products_v2(session, today, today, 1, top_n=10)
            print(f"Success! Revenue: {res[1]}, Cost: {res[2]}")
        except Exception as e:
            import traceback
            traceback.print_exc()

if __name__ == '__main__':
    test_dashboard()
