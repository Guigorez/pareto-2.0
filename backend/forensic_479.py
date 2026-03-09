
from sqlalchemy import text
from app.core.database import engine
import json

def forensic_479():
    with engine.connect() as conn:
        print("--- FORENSIC: Product 479/5009 ---")
        
        # 1. Sales for today
        print("\n[SALES TODAY]")
        res = conn.execute(text("SELECT id, company_id, erp_order_id, total_value, real_ads_cost, real_freight, items FROM sales WHERE issue_date = '2026-03-08'")).all()
        for r in res:
            items = json.loads(r.items) if isinstance(r.items, str) else r.items
            if any(str(i.get('code')) in ['479', '5009'] for i in items):
                print(f"Order {r.erp_order_id} | Value {r.total_value} | Ads {r.real_ads_cost} | Fr {r.real_freight} | Items: {items}")

        # 2. Sale Items
        print("\n[SALE ITEMS]")
        res = conn.execute(text("SELECT * FROM sale_items WHERE code IN ('479', '5009', '105009')")).all()
        for r in res:
            print(f"SaleID {r.sale_id} | Code {r.code} | Qty {r.quantity} | Cost {r.cost} | Price {r.price}")

        # 3. Ad Spend for the week
        print("\n[AD SPEND WEEK]")
        res = conn.execute(text("SELECT * FROM ad_spend WHERE (product_sku IN ('5009', '479', '105009') OR product_sku LIKE '%5009%')")).all()
        for r in res:
            print(f"ID {r.id} | SKU '{r.product_sku}' | Date {r.spend_date} | Spent {r.spent} | Ch {r.channel}")

        # 4. Inventory
        print("\n[INVENTORY]")
        res = conn.execute(text("SELECT id, material_id, sku, cost_price FROM inventory WHERE material_id = 479 OR sku LIKE '%5009%'")).all()
        for r in res:
            print(f"ID {r.id} | MatID {r.material_id} | SKU '{r.sku}' | Cost {r.cost_price}")

        # 5. Configs
        print("\n[APP CONFIGS COMPANY 2]")
        res = conn.execute(text("SELECT key, value FROM app_config WHERE company_id = 2")).all()
        for r in res:
            print(f"{r.key}: {r.value}")

if __name__ == "__main__":
    forensic_479()
