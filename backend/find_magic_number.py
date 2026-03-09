
from sqlalchemy import text
from app.core.database import engine

def find_magic_number():
    magic = 1042
    with engine.connect() as conn:
        print(f"--- Searching for numbers near {magic} ---")
        
        # 1. AdSpend
        res = conn.execute(text("SELECT id, product_sku, spent, budget FROM ad_spend WHERE spent > 500 OR budget > 500")).all()
        for r in res:
            print(f"AD_SPEND: ID {r.id} | SKU {r.product_sku} | Spent {r.spent} | Budget {r.budget}")
            
        # 2. AppConfig
        res = conn.execute(text("SELECT id, key, value FROM app_config WHERE value LIKE '%1042%' OR value LIKE '%10.4%'")).all()
        for r in res:
            print(f"APP_CONFIG: ID {r.id} | Key {r.key} | Value {r.value}")
            
        # 3. Sales
        res = conn.execute(text("SELECT id, erp_order_id, real_ads_cost, total_value, real_freight FROM sales WHERE real_ads_cost > 500 OR real_freight > 500 OR total_value > 1000")).all()
        for r in res:
            print(f"SALES: ID {r.id} | Order {r.erp_order_id} | Ads {r.real_ads_cost} | Value {r.total_value} | Freight {r.real_freight}")

        # 4. Inventory
        res = conn.execute(text("SELECT id, material_id, sku, cost_price FROM inventory WHERE cost_price > 500")).all()
        for r in res:
            print(f"INVENTORY: ID {r.id} | MatID {r.material_id} | SKU {r.sku} | Cost {r.cost_price}")

if __name__ == "__main__":
    find_magic_number()
