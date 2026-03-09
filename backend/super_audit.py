
from datetime import date
from sqlmodel import Session, select
from app.core.database import engine
from app.modules.sales.models import Sale, SaleItem
from app.modules.sales.ads_service import AdsService
from app.modules.sales.analytics_service import AnalyticsService

def super_audit_479():
    company_id = 2
    target_date = date(2026, 3, 8)
    
    with Session(engine) as session:
        print(f"--- SUPER AUDIT for SKU 479 on {target_date} ---")
        
        # 1. Get Ads Lookup
        ads_lookup = AdsService.get_ads_lookup(session, company_id, target_date, target_date)
        sku_ads = ads_lookup.get(("479", "GLOBAL"), 0)
        print(f"Ads Lookup (479, GLOBAL): {sku_ads}")

        # 2. Get Configs
        configs = AnalyticsService._get_financial_configs(session, company_id)
        print(f"Configs: {configs}")

        # 3. Get Sales
        sales_stmt = select(Sale).where(Sale.company_id == company_id, Sale.issue_date == target_date)
        sales = session.execute(sales_stmt).scalars().all()
        print(f"Total Sales found for today: {len(sales)}")
        
        found_mixer = False
        for sale in sales:
            item_stmt = select(SaleItem).where(SaleItem.sale_id == sale.id)
            items = session.execute(item_stmt).scalars().all()
            for item in items:
                if item.code == '479' or item.code == '105009':
                    found_mixer = True
                    print(f"\nFOUND MIXER SALE in Order {sale.erp_order_id}:")
                    print(f"  Qty: {item.quantity} | Price: {item.price} | Cost: {item.cost}")
                    
                    # Simulate math
                    revenue = item.quantity * item.price
                    cost = item.quantity * item.cost
                    tax = revenue * configs.get("tax_percent", 0)
                    comm = revenue * configs.get("commission_percent", 0)
                    logistics = item.quantity * configs.get("logistics_unit", 0)
                    
                    # Freight: we need the seller's freight logic
                    freight = 0
                    if sale.real_freight is not None:
                        freight = abs(float(sale.real_freight))
                    else:
                        freight = revenue * configs.get("freight_percent", 0.08)
                    
                    deductions = tax + comm + logistics + freight
                    profit = revenue - cost - deductions - sku_ads
                    margin = (profit / revenue * 100) if revenue > 0 else 0
                    
                    print(f"  Revenue: {revenue}")
                    print(f"  Cost: {cost}")
                    print(f"  Deductions: {deductions} (Tax: {tax}, Comm: {comm}, Log: {logistics}, Fr: {freight})")
                    print(f"  Ads: {sku_ads}")
                    print(f"  Profit: {profit}")
                    print(f"  Margin: {margin}%")

        if not found_mixer:
            print("\n!!! MIXER NOT FOUND in Sales table for this date.")

if __name__ == "__main__":
    super_audit_479()
