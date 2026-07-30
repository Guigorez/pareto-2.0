import asyncio
from datetime import date, timedelta
from sqlmodel import Session
from app.core.database import engine
from app.modules.sales.analytics_service import AnalyticsService
from app.modules.sales.services import SalesAnalyticsService
from app.modules.sales.ads_service import AdsService
from html2image import Html2Image
import base64
import httpx

def generate_dashboard_html(sales_dashboard: dict, ads_dashboard: dict, weekly_grid: list, start_date: date, end_date: date) -> str:
    # 1. KPIs
    kpis = sales_dashboard.get("kpis", {}) if isinstance(sales_dashboard, dict) else getattr(sales_dashboard, "kpis", {})
    total_rev = getattr(kpis, "total_revenue", 0.0) if not isinstance(kpis, dict) else kpis.get("total_revenue", 0.0)
    avg_ticket = getattr(kpis, "average_ticket", 0.0) if not isinstance(kpis, dict) else kpis.get("average_ticket", 0.0)
    total_items = getattr(kpis, "total_items", 0) if not isinstance(kpis, dict) else kpis.get("total_items", 0)
    if not total_items:
        total_items = getattr(kpis, "total_orders", 0) if not isinstance(kpis, dict) else kpis.get("total_orders", 0)
    margin_pct = getattr(kpis, "gross_margin_percent", 0.0) if not isinstance(kpis, dict) else kpis.get("gross_margin_percent", 0.0)
    
    acos = getattr(ads_dashboard, "acos", 0.0) if not isinstance(ads_dashboard, dict) else ads_dashboard.get("acos", 0.0)
    tacos = getattr(ads_dashboard, "tacos", 0.0) if not isinstance(ads_dashboard, dict) else ads_dashboard.get("tacos", 0.0)
    
    def fmt_curr(val):
        return f"R$ {val:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
    
    # Map sku/name to acos/tacos from weekly_grid
    grid_map = {}
    for g in weekly_grid:
        sku = getattr(g, "product_sku", "") or ""
        name = getattr(g, "product_name", "") or ""
        g_acos = getattr(g, "weekly_acos", 0.0) or 0.0
        g_tacos = getattr(g, "weekly_tacos", 0.0) or 0.0
        g_margin = getattr(g, "weekly_real_margin", None)
        if sku:
            grid_map[sku.strip().upper()] = (g_acos, g_tacos, g_margin)
        if name:
            grid_map[name.strip().upper()] = (g_acos, g_tacos, g_margin)

    # 2. Top Products Table Rows
    top_prods = sales_dashboard.get("top_products", []) if isinstance(sales_dashboard, dict) else getattr(sales_dashboard, "top_products", [])
    rows_html = ""
    for idx, p in enumerate(top_prods[:10], 1):
        p_name = getattr(p, "product_name", "") if not isinstance(p, dict) else p.get("product_name", "")
        p_sku = getattr(p, "product_sku", "") if not isinstance(p, dict) else p.get("product_sku", "")
        p_rev = getattr(p, "total_revenue", 0.0) if not isinstance(p, dict) else p.get("total_revenue", 0.0)
        p_items = getattr(p, "items_sold", 0) if not isinstance(p, dict) else p.get("items_sold", 0)
        p_orders = getattr(p, "orders_count", 0) if not isinstance(p, dict) else p.get("orders_count", 0)
        p_margin = getattr(p, "margin_percent", 0.0) if not isinstance(p, dict) else p.get("margin_percent", 0.0)
        
        # Try finding in grid_map
        lookup_key = (p_sku or "").strip().upper()
        if not lookup_key or lookup_key not in grid_map:
            lookup_key = (p_name or "").strip().upper()
        
        p_acos, p_tacos, grid_margin = grid_map.get(lookup_key, (0.0, 0.0, None))
        if grid_margin is not None:
            p_margin = grid_margin
            
        margin_color = "#10b981" if p_margin >= 10 else ("#d97706" if p_margin >= 0 else "#ef4444")
        
        rows_html += f"""
        <tr style="border-bottom: 1px solid #f1f5f9;">
            <td style="padding: 14px 16px; color: #94a3b8; font-weight: 600; font-family: monospace;">{idx:02d}</td>
            <td style="padding: 14px 16px;">
                <div style="font-weight: 700; color: #1e293b; font-size: 13px;">{p_name[:45]}</div>
                <div style="color: #94a3b8; font-size: 11px; margin-top: 2px;">{p_sku or 'SKU N/A'}</div>
            </td>
            <td style="padding: 14px 16px; text-align: right; font-weight: 700; color: #0f172a; font-family: monospace; font-size: 13px;">{fmt_curr(p_rev)}</td>
            <td style="padding: 14px 16px; text-align: right; font-family: monospace; font-size: 13px;">
                <span style="font-weight: 700; color: #1e293b;">{p_items}</span> <span style="color: #94a3b8; font-size: 11px;">({p_orders} ped.)</span>
            </td>
            <td style="padding: 14px 16px; text-align: right; color: #64748b; font-family: monospace; font-size: 13px;">{p_acos:.1f}%</td>
            <td style="padding: 14px 16px; text-align: right; color: #64748b; font-family: monospace; font-size: 13px;">{p_tacos:.1f}%</td>
            <td style="padding: 14px 16px; text-align: right; font-weight: 700; color: {margin_color}; font-family: monospace; font-size: 13px;">{p_margin:.1f}%</td>
        </tr>
        """

    date_label = f"{start_date.strftime('%d/%m/%Y')} - {end_date.strftime('%d/%m/%Y')}" if start_date != end_date else start_date.strftime('%d/%m/%Y')

    html = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="utf-8">
        <style>
            @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500;700&display=swap');
            body {{
                margin: 0;
                padding: 32px;
                background-color: #f8fafc;
                font-family: 'Inter', sans-serif;
                color: #0f172a;
                width: 1080px;
            }}
            .header {{
                display: flex;
                justify-content: space-between;
                align-items: center;
                margin-bottom: 24px;
            }}
            .title {{
                font-size: 22px;
                font-weight: 800;
                color: #0f172a;
                letter-spacing: -0.5px;
            }}
            .badge {{
                background: #ffffff;
                border: 1px solid #e2e8f0;
                padding: 6px 14px;
                border-radius: 8px;
                font-size: 13px;
                font-weight: 600;
                color: #475569;
                box-shadow: 0 1px 2px rgba(0,0,0,0.05);
            }}
            .kpi-grid {{
                display: flex;
                gap: 16px;
                margin-bottom: 24px;
            }}
            .kpi-card {{
                flex: 1;
                background: #ffffff;
                border: 1px solid #e2e8f0;
                border-radius: 12px;
                padding: 18px 20px;
                box-shadow: 0 1px 3px rgba(0,0,0,0.04);
            }}
            .kpi-label {{
                font-size: 10px;
                font-weight: 700;
                color: #64748b;
                text-transform: uppercase;
                letter-spacing: 0.8px;
                margin-bottom: 8px;
            }}
            .kpi-val {{
                font-size: 24px;
                font-weight: 800;
                letter-spacing: -0.5px;
            }}
            .table-card {{
                background: #ffffff;
                border: 1px solid #e2e8f0;
                border-radius: 12px;
                padding: 24px;
                box-shadow: 0 1px 3px rgba(0,0,0,0.04);
            }}
            .table-header {{
                display: flex;
                justify-content: space-between;
                align-items: center;
                margin-bottom: 16px;
                padding-bottom: 16px;
                border-bottom: 1px solid #e2e8f0;
            }}
            .table-title {{
                font-size: 12px;
                font-weight: 700;
                color: #64748b;
                text-transform: uppercase;
                letter-spacing: 1px;
            }}
            table {{
                width: 100%;
                border-collapse: collapse;
            }}
            th {{
                padding: 10px 16px;
                font-size: 10px;
                font-weight: 700;
                color: #94a3b8;
                text-transform: uppercase;
                letter-spacing: 0.8px;
                border-bottom: 1px solid #e2e8f0;
                text-align: left;
            }}
        </style>
    </head>
    <body>
        <div class="header">
            <div class="title">📊 Central do Zap — Dashboard de Vendas</div>
            <div class="badge">📅 Período: {date_label}</div>
        </div>
        
        <div class="kpi-grid">
            <div class="kpi-card">
                <div class="kpi-label">Faturamento</div>
                <div class="kpi-val" style="color: #10b981;">{fmt_curr(total_rev)}</div>
            </div>
            <div class="kpi-card">
                <div class="kpi-label">Ticket Médio</div>
                <div class="kpi-val" style="color: #0f172a;">{fmt_curr(avg_ticket)}</div>
            </div>
            <div class="kpi-card">
                <div class="kpi-label">Itens Vendidos</div>
                <div class="kpi-val" style="color: #0f172a;">{total_items} <span style="font-size: 14px; color: #94a3b8; font-weight: 600;">UN</span></div>
            </div>
            <div class="kpi-card">
                <div class="kpi-label">Margem Líquida</div>
                <div class="kpi-val" style="color: {'#10b981' if margin_pct>=10 else '#d97706'};">{margin_pct:.2f}%</div>
            </div>
            <div class="kpi-card">
                <div class="kpi-label">ACOS / TACOS</div>
                <div class="kpi-val" style="color: #3b82f6;">{acos:.1f} <span style="color: #cbd5e1; font-weight: 300;">/</span> {tacos:.1f}</div>
            </div>
        </div>
        
        <div class="table-card">
            <div class="table-header">
                <div class="table-title">Top Produtos Vendidos</div>
                <div class="badge" style="font-size: 11px; padding: 4px 10px;">🏆 Top 10 SKU</div>
            </div>
            <table>
                <thead>
                    <tr>
                        <th style="width: 30px;">#</th>
                        <th>Produto</th>
                        <th style="text-align: right;">Faturam.</th>
                        <th style="text-align: right;">Itens</th>
                        <th style="text-align: right;">ACOS</th>
                        <th style="text-align: right;">TACOS</th>
                        <th style="text-align: right;">Margem</th>
                    </tr>
                </thead>
                <tbody>
                    {rows_html}
                </tbody>
            </table>
        </div>
    </body>
    </html>
    """
    return html

def main():
    company_id = 1  # AnimoShop Dev
    end_date = date(2026, 7, 23)
    start_date = date(2026, 7, 1)  # Mês até dia 23
    
    print(f"[Dashboard Print] Gerando print da tela para Company {company_id} ({start_date} até {end_date})...")
    
    with Session(engine) as s:
        # 1. Fetch Sales data
        sales_data = AnalyticsService.get_sales_by_period(s, start_date, end_date, company_id)
        inv_costs = AnalyticsService._get_inventory_costs(s, company_id)
        kpi_series = SalesAnalyticsService.build_kpi_series(sales_data, start_date, end_date, inventory_costs=inv_costs)
        top_products_data, total_rev_items, total_cost_items, channel_totals = AnalyticsService.get_top_products_v2(
            session=s, start_date=start_date, end_date=end_date, company_id=company_id, top_n=50, exclude_air_fryer=False
        )
        top_products_dicts = [p.model_dump() if hasattr(p, 'model_dump') else p for p in top_products_data]
        sales_dashboard = SalesAnalyticsService.get_dashboard_metrics(
            sales_data, top_products_dicts, kpi_series, total_revenue_override=total_rev_items,
            total_cost_override=total_cost_items, inventory_costs=inv_costs, channel_totals_override=channel_totals
        )
        
        # 2. Fetch Ads data
        ads_dashboard = AdsService.get_dashboard(s, company_id, start_date, end_date)
        week_start = end_date - timedelta(days=6)
        weekly_grid = AdsService.get_weekly_grid(s, company_id, week_start)
        
        print("[Dashboard Print] Dados extraídos com sucesso! Renderizando HTML para imagem...")
        html_str = generate_dashboard_html(sales_dashboard, ads_dashboard, weekly_grid, start_date, end_date)
        
        hti = Html2Image(output_path='scratch')
        img_name = "dashboard_vendas_print.png"
        hti.screenshot(html_str=html_str, save_as=img_name, size=(1144, 760))
        
        print(f"[Dashboard Print] Imagem '{img_name}' gerada com sucesso! Disparando via WhatsApp...")
        
        with open(f"scratch/{img_name}", "rb") as f:
            b64_data = base64.b64encode(f.read()).decode("utf-8")
            
        url = "http://localhost:8080/message/sendMedia/guilhermina"
        headers = {"apikey": "pareto_evolution_secret_key_2026", "Content-Type": "application/json"}
        payload = {
            "number": "557798126238", # Para o celular do Matheus ver primeiro!
            "mediatype": "image",
            "caption": f"📊 *Print do Dashboard de Vendas — AnimoShop*\nPeríodo: {start_date.strftime('%d/%m/%Y')} a {end_date.strftime('%d/%m/%Y')}\n\n🤖 *Central do Zap Guilhermina Megatron*",
            "media": b64_data,
            "fileName": img_name
        }
        r = httpx.post(url, json=payload, headers=headers, timeout=45.0)
        print("STATUS WHATSAPP:", r.status_code)
        print("RESP:", r.text[:300])

if __name__ == "__main__":
    main()
