from datetime import date
from sqlmodel import Session
from app.core.database import engine
from app.modules.sales.analytics_service import AnalyticsService
from app.modules.sales.services import SalesAnalyticsService
from app.modules.sales.ads_service import AdsService

with Session(engine) as db:
    company_id = 2  # Novoon
    start_date = date(2026, 7, 1)
    end_date = date(2026, 7, 27)
    
    sales_data = AnalyticsService.get_sales_by_period(db, start_date, end_date, company_id)
    inv_costs = AnalyticsService._get_inventory_costs(db, company_id)
    kpi_series = SalesAnalyticsService.build_kpi_series(sales_data, start_date, end_date, inventory_costs=inv_costs)
    top_products_data, total_rev_items, total_cost_items, channel_totals = AnalyticsService.get_top_products_v2(
        session=db, start_date=start_date, end_date=end_date, company_id=company_id, top_n=10, exclude_air_fryer=False
    )
    top_products_dicts = [p.model_dump() if hasattr(p, 'model_dump') else p for p in top_products_data]
    sales_dashboard = SalesAnalyticsService.get_dashboard_metrics(
        sales_data, top_products_dicts, kpi_series, total_revenue_override=total_rev_items,
        total_cost_override=total_cost_items, inventory_costs=inv_costs, channel_totals_override=channel_totals
    )
    
    kpis = sales_dashboard.get("kpis", {}) if isinstance(sales_dashboard, dict) else getattr(sales_dashboard, "kpis", {})
    total_rev = getattr(kpis, "total_revenue", 0.0) if not isinstance(kpis, dict) else kpis.get("total_revenue", 0.0)
    avg_ticket = getattr(kpis, "average_ticket", 0.0) if not isinstance(kpis, dict) else kpis.get("average_ticket", 0.0)
    total_items = getattr(kpis, "total_items", 0) if not isinstance(kpis, dict) else kpis.get("total_items", 0)
    margin_pct = getattr(kpis, "gross_margin_percent", 0.0) if not isinstance(kpis, dict) else kpis.get("gross_margin_percent", 0.0)
    
    print(f"NOVOON KPIs (Julho 2026): Faturam: R$ {total_rev:,.2f} | Ticket: R$ {avg_ticket:,.2f} | Itens: {total_items} | Margem: {margin_pct:.2f}%")
    print("TOP PRODUTOS NOVOON:")
    for p in top_products_dicts[:5]:
        p_name = p.get("product_name", "")
        p_rev = p.get("total_revenue", 0.0)
        p_items = p.get("items_sold", 0)
        p_margin = p.get("margin_percent", 0.0)
        print(f" - {p_name[:40]}: R$ {p_rev:,.2f} | {p_items} un | {p_margin:.1f}%")
