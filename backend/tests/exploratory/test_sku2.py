import sys
import os

sys.path.append(os.getcwd())

from sqlmodel import Session
from app.core.database import engine
from app.modules.sales.analytics_service import AnalyticsService
from datetime import date

db = Session(engine)
start_date = date(2025, 1, 1)
end_date = date(2025, 2, 28)

try:
    results = AnalyticsService.get_top_products_v2(db, start_date, end_date, 5)
    for r in results:
        print(f"SKU: {r.product_sku}, Name: {r.product_name}")
except Exception as e:
    print(f"Error: {e}")
finally:
    db.close()
