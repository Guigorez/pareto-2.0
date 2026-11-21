import io
from datetime import date, timedelta
from typing import Optional
from sqlmodel import Session
from PIL import Image, ImageDraw, ImageFont

from app.modules.sales.analytics_service import AnalyticsService
from app.modules.sales.services import SalesAnalyticsService
from app.modules.sales.ads_service import AdsService


def _get_font(size: int = 14, bold: bool = False) -> ImageFont.ImageFont:
    """Carrega fonte TrueType do sistema com fallback seguro para load_default()."""
    candidates = [
        "arialbd.ttf" if bold else "arial.ttf",
        "segoeuib.ttf" if bold else "segoeui.ttf",
        "DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf",
    ]
    for fn in candidates:
        try:
            return ImageFont.truetype(fn, size)
        except Exception:
            continue
    try:
        return ImageFont.load_default(size=size)
    except TypeError:
        return ImageFont.load_default()


def generate_dashboard_print(db: Session, company_id: int, start_date: date, end_date: date) -> Optional[bytes]:
    """
    Gera imagem PNG com o resumo dos KPIs e Top Produtos de Vendas (espelho fiel do UI).
    Renderização nativa ultrarrápida em memória com Pillow (<15ms, sem subprocessos Chrome).
    Retorna os bytes da imagem PNG ou None em caso de erro.
    """
    try:
        sales_data = AnalyticsService.get_sales_by_period(db, start_date, end_date, company_id)
        inv_costs = AnalyticsService._get_inventory_costs(db, company_id)
        missing_cost_ids = [s.id for s in sales_data if s.id is not None and (getattr(s, "total_cost", 0.0) or 0.0) <= 0]
        sale_items_map = AnalyticsService._get_sale_items_map(db, missing_cost_ids, company_id) if missing_cost_ids else None
        kpi_series = SalesAnalyticsService.build_kpi_series(
            sales_data, start_date, end_date, inventory_costs=inv_costs, sale_items_map=sale_items_map
        )
        top_products_data, total_rev_items, total_cost_items, channel_totals = AnalyticsService.get_top_products_v2(
            session=db, start_date=start_date, end_date=end_date, company_id=company_id, top_n=50, exclude_air_fryer=False
        )
        top_products_dicts = [p.model_dump() if hasattr(p, 'model_dump') else p for p in top_products_data]
        sales_dashboard = SalesAnalyticsService.get_dashboard_metrics(
            sales_data, top_products_dicts, kpi_series, total_revenue_override=total_rev_items,
            total_cost_override=total_cost_items, inventory_costs=inv_costs, channel_totals_override=channel_totals
        )
        
        ads_dashboard = AdsService.get_dashboard(db, company_id, start_date, end_date)
        week_start = end_date - timedelta(days=6)
        weekly_grid = AdsService.get_weekly_grid(db, company_id, week_start)
        
        kpis = sales_dashboard.get("kpis", {}) if isinstance(sales_dashboard, dict) else getattr(sales_dashboard, "kpis", {})
        total_rev = getattr(kpis, "total_revenue", 0.0) if not isinstance(kpis, dict) else kpis.get("total_revenue", 0.0)
        avg_ticket = getattr(kpis, "average_ticket", 0.0) if not isinstance(kpis, dict) else kpis.get("average_ticket", 0.0)
        total_items = getattr(kpis, "total_items", 0) if not isinstance(kpis, dict) else kpis.get("total_items", 0)
        if not total_items:
            total_items = getattr(kpis, "total_orders", 0) if not isinstance(kpis, dict) else kpis.get("total_orders", 0)
        margin_pct = getattr(kpis, "gross_margin_percent", 0.0) if not isinstance(kpis, dict) else kpis.get("gross_margin_percent", 0.0)
        
        acos = getattr(ads_dashboard, "acos", 0.0) if not isinstance(ads_dashboard, dict) else ads_dashboard.get("acos", 0.0)
        tacos = getattr(ads_dashboard, "tacos", 0.0) if not isinstance(ads_dashboard, dict) else ads_dashboard.get("tacos", 0.0)

        # Configuração de fontes legíveis
        font_kpi_label = _get_font(11, bold=True)
        font_kpi_val = _get_font(20, bold=True)
        font_title = _get_font(15, bold=True)
        font_period = _get_font(12, bold=False)
        font_hdr = _get_font(12, bold=True)
        font_cell = _get_font(12, bold=False)
        font_cell_bold = _get_font(12, bold=True)

        # Canvas principal 1200x840
        img = Image.new("RGB", (1200, 840), color=(248, 250, 252))
        draw = ImageDraw.Draw(img)

        # 5 Cards de KPIs
        card_w, card_h = 216, 92
        start_x, start_y = 36, 32
        gap = 18

        cards_data = [
            ("FATURAMENTO", f"R$ {total_rev:,.2f}".replace(",", "X").replace(".", ",").replace("X", "."), (16, 185, 129)),
            ("TICKET MÉDIO", f"R$ {avg_ticket:,.2f}".replace(",", "X").replace(".", ",").replace("X", "."), (15, 23, 42)),
            ("ITENS VENDIDOS", f"{total_items} UN", (15, 23, 42)),
            ("MARGEM LÍQUIDA", f"{margin_pct:.2f}%", (16, 185, 129) if margin_pct >= 10 else (217, 119, 6)),
            ("ACOS / TACOS", f"{acos:.1f} / {tacos:.1f}", (59, 130, 246)),
        ]

        for i, (label, val, color) in enumerate(cards_data):
            cx = start_x + i * (card_w + gap)
            draw.rounded_rectangle([cx, start_y, cx + card_w, start_y + card_h], radius=10, fill=(255, 255, 255), outline=(226, 232, 240), width=1)
            draw.text((cx + 16, start_y + 14), label, fill=(100, 116, 139), font=font_kpi_label)
            draw.text((cx + 16, start_y + 42), val, fill=color, font=font_kpi_val)

        # Tabela Card
        table_y = start_y + card_h + 24
        table_w = 1200 - 2 * start_x
        table_h = 840 - table_y - 32
        draw.rounded_rectangle([start_x, table_y, start_x + table_w, table_y + table_h], radius=10, fill=(255, 255, 255), outline=(226, 232, 240), width=1)

        # Header da Tabela
        date_label = f"{start_date.strftime('%d/%m')} - {end_date.strftime('%d/%m')}" if start_date != end_date else start_date.strftime('%d/%m/%Y')
        draw.text((start_x + 24, table_y + 16), "TOP PRODUTOS", fill=(100, 116, 139), font=font_title)
        draw.text((start_x + table_w - 200, table_y + 18), f"Período: {date_label}", fill=(71, 85, 105), font=font_period)
        draw.line([start_x, table_y + 48, start_x + table_w, table_y + 48], fill=(226, 232, 240), width=1)

        # Colunas da tabela
        cols_y = table_y + 58
        draw.text((start_x + 24, cols_y), "#", fill=(148, 163, 184), font=font_hdr)
        draw.text((start_x + 60, cols_y), "PRODUTO", fill=(148, 163, 184), font=font_hdr)
        draw.text((start_x + 500, cols_y), "FATURAMENTO", fill=(148, 163, 184), font=font_hdr)
        draw.text((start_x + 680, cols_y), "ITENS", fill=(148, 163, 184), font=font_hdr)
        draw.text((start_x + 780, cols_y), "ACOS", fill=(148, 163, 184), font=font_hdr)
        draw.text((start_x + 880, cols_y), "TACOS", fill=(148, 163, 184), font=font_hdr)
        draw.text((start_x + 1000, cols_y), "MARGEM", fill=(148, 163, 184), font=font_hdr)
        draw.line([start_x, cols_y + 26, start_x + table_w, cols_y + 26], fill=(241, 245, 249), width=1)

        # Linhas de produtos
        row_y = cols_y + 38
        top_prods = sales_dashboard.get("top_products", []) if isinstance(sales_dashboard, dict) else getattr(sales_dashboard, "top_products", [])
        
        # Grid map para acos/tacos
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

        for idx, p in enumerate(top_prods[:10], 1):
            p_name = getattr(p, "product_name", "") if not isinstance(p, dict) else p.get("product_name", "")
            p_sku = getattr(p, "product_sku", "") if not isinstance(p, dict) else p.get("product_sku", "")
            p_rev = getattr(p, "total_revenue", 0.0) if not isinstance(p, dict) else p.get("total_revenue", 0.0)
            p_items = getattr(p, "items_sold", 0) if not isinstance(p, dict) else p.get("items_sold", 0)
            p_margin = getattr(p, "margin_percent", 0.0) if not isinstance(p, dict) else p.get("margin_percent", 0.0)

            lookup_key = (p_sku or "").strip().upper()
            if not lookup_key or lookup_key not in grid_map:
                lookup_key = (p_name or "").strip().upper()
            p_acos, p_tacos, grid_margin = grid_map.get(lookup_key, (0.0, 0.0, None))
            if grid_margin is not None:
                p_margin = grid_margin

            margin_color = (16, 185, 129) if p_margin >= 10 else ((217, 119, 6) if p_margin >= 0 else (239, 68, 68))
            prod_title = (p_name[:38] + "...") if len(p_name) > 38 else p_name

            draw.text((start_x + 24, row_y), f"{idx:02d}", fill=(203, 213, 225), font=font_cell)
            draw.text((start_x + 60, row_y), f"{prod_title} ({p_sku or 'N/A'})", fill=(30, 41, 59), font=font_cell)
            draw.text((start_x + 500, row_y), f"R$ {p_rev:,.2f}".replace(",", "X").replace(".", ",").replace("X", "."), fill=(15, 23, 42), font=font_cell_bold)
            draw.text((start_x + 680, row_y), f"{p_items}", fill=(30, 41, 59), font=font_cell)
            draw.text((start_x + 780, row_y), f"{p_acos:.1f}%", fill=(100, 116, 139), font=font_cell)
            draw.text((start_x + 880, row_y), f"{p_tacos:.1f}%", fill=(100, 116, 139), font=font_cell)
            draw.text((start_x + 1000, row_y), f"{p_margin:.1f}%", fill=margin_color, font=font_cell_bold)

            row_y += 42
            if row_y > table_y + table_h - 40:
                break
            draw.line([start_x + 16, row_y - 8, start_x + table_w - 16, row_y - 8], fill=(248, 250, 252), width=1)

        buf = io.BytesIO()
        img.save(buf, format="PNG", optimize=True)
        return buf.getvalue()
    except Exception as e:
        import structlog
        structlog.get_logger("dashboard_img_generator").exception(
            "dashboard_img_generator.render_failed", error=str(e)
        )
    return None
