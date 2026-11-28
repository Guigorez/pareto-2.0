from collections import defaultdict
from datetime import date

from dateutil.relativedelta import relativedelta
from sqlmodel import Session, select

from app.modules.config.models import AppConfig
from app.modules.sales.analytics_context import (
    get_financial_configs,
    safe_get_product_weights,
)
from app.modules.sales.analytics_service import AnalyticsService
from app.modules.sales.margin_engine import compute_item_economics, is_sale_status_valid
from app.modules.sales.models import SaleItem


def calculate_weighted_taxes(session: Session, company_id: int):
    today = date.today()
    end_date = today
    start_date = end_date - relativedelta(days=30)

    sales = AnalyticsService.get_sales_by_period(session, start_date, end_date, company_id)
    valid_sales = [s for s in sales if is_sale_status_valid(s.status) and float(s.total_value or 0.0) > 0]

    channel_sales = defaultdict(float)
    total_sales = 0.0
    for sale in valid_sales:
        raw_ch = (sale.channel or "Outros").replace(" ANIMO SHOP", "").strip().upper()
        channel_name = raw_ch if raw_ch else "OUTROS"
        total = float(sale.total_value or 0.0)
        channel_sales[channel_name] += total
        total_sales += total

    if total_sales == 0:
        return {"error": "Sem vendas nos últimos 30 dias para calcular média ponderada."}

    configs = get_financial_configs(session, company_id)
    product_weights = safe_get_product_weights(session, company_id)

    sale_ids = [s.id for s in valid_sales if s.id is not None]
    items_by_sale: dict[int, list[SaleItem]] = defaultdict(list)
    if sale_ids:
        sale_items = session.execute(
            select(SaleItem).where(
                SaleItem.sale_id.in_(sale_ids),  # type: ignore[attr-defined]
                SaleItem.company_id == company_id,
            )
        ).scalars().all()
        for si in sale_items:
            if si.sale_id is not None:
                items_by_sale[si.sale_id].append(si)

    total_commission_brl = 0.0
    total_freight_brl = 0.0

    for sale in valid_sales:
        sale_total = float(sale.total_value or 0.0)
        channel_name = sale.channel or ""
        sale_items = items_by_sale.get(sale.id, []) if sale.id is not None else []

        if sale_items:
            raw_items_sum = sum(float(si.price or 0.0) * float(si.quantity or 0.0) for si in sale_items)
            for si in sale_items:
                qty = float(si.quantity or 0.0)
                raw_rev = float(si.price or 0.0) * qty
                share = (raw_rev / raw_items_sum) if raw_items_sum > 0 else (1.0 / len(sale_items))
                item_rev = sale_total * share
                sku_key = str(si.code or "").strip()
                econ = compute_item_economics(
                    item_revenue=item_rev,
                    quantity=qty,
                    cost_price=0.0,
                    channel_name=channel_name,
                    revenue_ratio=share,
                    configs=configs,
                    real_commission=getattr(si, "real_commission", None),
                    real_freight=sale.real_freight,
                    use_raw=False,
                    uf=getattr(sale, "uf", None),
                    weight_kg=product_weights.get(sku_key),
                )
                total_commission_brl += max(0.0, econ.commission - econ.erp_subsidy)
                total_freight_brl += econ.freight
        else:
            econ = compute_item_economics(
                item_revenue=sale_total,
                quantity=1.0,
                cost_price=0.0,
                channel_name=channel_name,
                revenue_ratio=1.0,
                configs=configs,
                real_commission=None,
                real_freight=sale.real_freight,
                use_raw=False,
                uf=getattr(sale, "uf", None),
                weight_kg=None,
            )
            total_commission_brl += max(0.0, econ.commission - econ.erp_subsidy)
            total_freight_brl += econ.freight

    new_global_commission = (total_commission_brl / total_sales) * 100.0
    new_global_freight = (total_freight_brl / total_sales) * 100.0
    
    def upsert_config(key: str, value: float, description: str):
        existing = session.exec(
            select(AppConfig)
            .where(AppConfig.key == key)
            .where(AppConfig.company_id == company_id)
        ).first()
        
        str_val = str(round(value, 2))
        if existing:
            existing.value = str_val
            existing.description = description
            session.add(existing)
        else:
            new_config = AppConfig(
                key=key, 
                value=str_val, 
                description=description,
                company_id=company_id
            )
            session.add(new_config)
            
    # Calculate composition for description
    weights_desc = ", ".join([f"{ch} {round((rev/total_sales)*100, 1)}%" for ch, rev in sorted(channel_sales.items(), key=lambda item: item[1], reverse=True) if (rev/total_sales) > 0.05])
    
    upsert_config("commission_percent", new_global_commission, f"Comissão global padrão (Média Ponderada: {weights_desc})")
    upsert_config("freight_percent", new_global_freight, f"Frete global padrão (Média Ponderada: {weights_desc})")
    
    AnalyticsService.clear_cache()
    
    return {
        "success": True,
        "commission_percent": round(new_global_commission, 2),
        "freight_percent": round(new_global_freight, 2),
        "weights": {ch: round((rev/total_sales)*100, 1) for ch, rev in channel_sales.items()}
    }
