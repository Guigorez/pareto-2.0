from datetime import date, timedelta
from sqlmodel import Session
from app.core.database import engine
from app.modules.sales.integrations.erp_repository import get_product_performance
import sys

sys.stdout.reconfigure(encoding='utf-8')

def debug_top_products():
    print("--- DEBUG TOP PRODUCTS ---")
    try:
        with Session(engine) as session:
            end_date = date.today()
            start_date = end_date - timedelta(days=30)
            
            print(f"Querying from {start_date} to {end_date}...")
            
            products = get_product_performance(session, start_date, end_date, limit=5)
            
            print(f"Success! Found {len(products)} products.")
            for p in products:
                print(p)
                
    except Exception as e:
        print("\n\n" + "="*30)
        print("ERROR DETAILS:")
        print(f"{type(e).__name__}: {e}")
        print("="*30 + "\n")
        # import traceback
        # traceback.print_exc()

if __name__ == "__main__":
    debug_top_products()
