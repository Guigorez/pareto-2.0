
from sqlalchemy import text
from app.core.database import engine

def audit_consistency():
    with engine.connect() as conn:
        print("--- AUDIT: ad_spend Table ---")
        ad_spend = conn.execute(text("SELECT id, product_sku, spend_date, spent, budget FROM ad_spend ORDER BY spend_date DESC LIMIT 10")).all()
        for row in ad_spend:
            print(f"ID: {row.id} | SKU: '{row.product_sku}' | Date: {row.spend_date} | Spent: {row.spent} | Budget: {row.budget}")

        print("\n--- AUDIT: sale_items Table (SKU Padding) ---")
        skus_in_sales = conn.execute(text("SELECT DISTINCT code, COUNT(*) FROM sale_items GROUP BY code LIMIT 10")).all()
        for row in skus_in_sales:
            print(f"SKU Code: '{row.code}' | Count: {row[1]}")

        print("\n--- AUDIT: Sales with High Costs ---")
        # Check SKU 479 since it had -943% margin
        high_cost = conn.execute(text("""
            SELECT s.erp_order_id, s.issue_date, s.channel, s.total_value, s.real_ads_cost 
            FROM sales s
            JOIN sale_items si ON s.id = si.sale_id
            WHERE si.code LIKE '%479%' OR s.real_ads_cost > 100
            LIMIT 5
        """)).all()
        for row in high_cost:
            print(f"Order: {row.erp_order_id} | Date: {row.issue_date} | Value: {row.total_value} | Ads Cost: {row.real_ads_cost}")

if __name__ == "__main__":
    audit_consistency()
