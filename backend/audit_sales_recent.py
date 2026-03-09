
from sqlalchemy import text
from app.core.database import engine
import json

def audit_sales_details():
    with engine.connect() as conn:
        print("--- ALL SALES: 2026-03-08 ---")
        sales = conn.execute(text("SELECT id, company_id, erp_order_id, total_value, real_ads_cost, real_freight, items FROM sales WHERE issue_date = '2026-03-08'")).all()
        for s in sales:
            try:
                items = json.loads(s.items) if isinstance(s.items, str) else s.items
                sku_codes = [str(i.get('code')) for i in items]
                print(f"ID: {s.id} | Co: {s.company_id} | Order: {s.erp_order_id} | Value: {s.total_value} | Ads: {s.real_ads_cost} | Freight: {s.real_freight} | SKUs: {sku_codes}")
            except:
                print(f"ID: {s.id} | Co: {s.company_id} | Order: {s.erp_order_id} | Value: {s.total_value} | Error parsing items")

        print("\n--- ALL SALES: 2026-03-09 ---")
        sales = conn.execute(text("SELECT id, company_id, erp_order_id, total_value, real_ads_cost, real_freight, items FROM sales WHERE issue_date = '2026-03-09'")).all()
        for s in sales:
            print(f"ID: {s.id} | Co: {s.company_id} | Order: {s.erp_order_id} | Value: {s.total_value}")

if __name__ == "__main__":
    audit_sales_details()
