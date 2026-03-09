
from datetime import date
from sqlmodel import Session
from app.core.database import engine
from app.modules.sales.ads_service import AdsService
from app.modules.sales.analytics_service import AnalyticsService

def verify_ads_and_analytics():
    company_id = 2
    target_sku = "5009"
    target_mat_id = "479"
    target_date = date(2026, 3, 8)
    
    with Session(engine) as session:
        print("--- VERIFICATION: Ads & Analytics Fixes ---")
        
        # 1. Test get_ads_lookup normalization
        print("\n[Testing Ads Lookup Normalization]")
        ads_lookup = AdsService.get_ads_lookup(session, company_id, target_date, target_date)
        # Check both the direct SKU and the Material ID (both should be in the lookup keys as strings)
        found_keys = [k for k in ads_lookup.keys() if str(k[0]) in [target_sku, target_mat_id]]
        print(f"Found keys in ads_lookup for {target_sku}/{target_mat_id}: {found_keys}")
        
        # 2. Test get_top_products_v2 attribution
        print("\n[Testing Ranking Attribution]")
        results, rev, cost = AnalyticsService.get_top_products_v2(session, target_date, target_date, company_id)
        
        mixer_perf = next((p for p in results if p.product_sku in [target_sku, target_mat_id, "479"]), None)
        if mixer_perf:
            print(f"Found Mixer in Ranking:")
            print(f"  SKU: {mixer_perf.product_sku}")
            print(f"  Margin: {mixer_perf.margin_percent}%")
            # If the -943% was fixed, it should be > 0
            if mixer_perf.margin_percent > 0:
                print("  PASSED: Margin is positive and normalized.")
            else:
                print(f"  FAILED: Margin is still abnormal ({mixer_perf.margin_percent}%).")
        else:
            print("  MIXER NOT FOUND in ranking results for this date.")

        # 3. Test get_weekly_grid (Ads Planner Delay Fix)
        print("\n[Testing Weekly Grid (Orders with Ads)]")
        # Find the mixer row in the weekly grid
        grid_data_list = AdsService.get_weekly_grid(session, company_id, target_date)
        # grid_data_list is a List[AdSpendWeeklyGrid]
        mixer_row = next((r for r in grid_data_list if r.product_sku in [target_sku, target_mat_id, "5009"]), None)
        
        if mixer_row:
            daily_days = mixer_row.days
            total_orders = sum(d.total_orders or 0 for d in daily_days)
            print(f"Found Mixer in Weekly Grid | SKU: {mixer_row.product_sku}")
            print(f"  Total Orders in Week: {total_orders}")
            
            # If orders are now > 0, it means the fix for string vs int mapping worked!
            if total_orders > 0:
                print("  PASSED: Orders are now correctly mapped from sales to the Ads Grid.")
            else:
                print("  WARNING: Orders are still 0. This might be because there are no matching sales in the DB, or the mapping is still failing.")
        else:
            print("  MIXER NOT FOUND in weekly grid rows.")

if __name__ == "__main__":
    verify_ads_and_analytics()
