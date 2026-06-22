import sys
import os
from datetime import date
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

sys.path.append(os.path.join(os.path.dirname(__file__), 'app'))

from app.modules.sales.analytics_service import AnalyticsService

engine = create_engine('sqlite:///pareto_app.db')
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
session = SessionLocal()

try:
    # We will pick a known sku and run the breakdown
    # If the database is pareto_app.db, let's just query a sale to get a valid sku
    from app.modules.sales.models import Sale, SaleItem
    from sqlalchemy import select

    # Find a valid sale item
    sale_item = session.execute(select(SaleItem).limit(1)).scalars().first()
    if sale_item and sale_item.code:
        print(f"Testing SKU: {sale_item.code}")
        company_id = sale_item.company_id
        start_date = date(2025, 1, 1)
        end_date = date(2027, 1, 1)
        res = AnalyticsService.get_product_channel_breakdown(session, sale_item.code, start_date, end_date, company_id)
        print("Success! Channels returned:")
        for r in res:
            print(r.get("channel"), "Cities:", r.get("top_cities"))
    else:
        print("No sale items found.")

except Exception as e:
    print(f"Error: {e}")
finally:
    session.close()
