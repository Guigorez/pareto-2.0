# PLAN-ads-total-sales

## Goal
Fix the automatic sync of real total sales to the Ads Weekly Planner view.

## Analysis
The backend code (`AdsService.get_weekly_grid`) already implements the logic to fetch real total sales using `AnalyticsService.get_raw_sales_data(session, week_start, week_end, company_id)` and mapped into a dictionary `real_sales_map`.

The problem is currently that `total_orders` continues to show `0` despite sales existing for the SKU on the selected dates.
The likely problem is identical to what affected `delete_weekly` and `product_name` queries: the SQL Server text columns (`SaleItem.code` or `Inventory.sku`) are padded with trailing spaces like `'5003   '`.

When the backend iterates over the `raw_sales` dict, it tries to match clean SKU strings against the padded backend strings, which fails quietly returning 0 every time.

## Verification Checklist
- [] Inspect the `real_sales_map` dictionary generation in `app/modules/sales/ads_service.py`
- [] Validate how `s_items` (JSON) is being parsed and specifically if `item.get("code")` contains padding.
- [] Make sure `AnalyticsService.get_raw_sales_data` returns the correct rows filtered by date bounds correctly.
- [] Make sure the `total_orders` logic correctly maps the SKU -> Date dictionary structure.

## Plan
1. Check how the padding is affecting the `json.loads(s_items)` payload. Ensure `.strip()` is being robustly applied to all code extractions in `ads_service.py`.
2. Evaluate if `actual_date` correctly resolves to a standard datetime `date` object that can identical match the iterating `d` bounds in the grid parsing loop.
3. Fix mapping issue.
4. Restart the python process to verify total orders reflect actual database items.
