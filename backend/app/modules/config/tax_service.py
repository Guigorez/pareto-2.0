from datetime import date
from dateutil.relativedelta import relativedelta
from sqlmodel import Session, select
from collections import defaultdict

from app.modules.config.models import AppConfig
from app.modules.sales.analytics_service import AnalyticsService

def calculate_weighted_taxes(session: Session, company_id: int):
    today = date.today()
    end_date = today
    start_date = end_date - relativedelta(days=30)
    
    sales = AnalyticsService.get_sales_by_period(session, start_date, end_date, company_id)
    
    channel_sales = defaultdict(float)
    total_sales = 0.0
    
    for sale in sales:
        raw_ch = (sale.channel or "Outros").replace(" ANIMO SHOP", "").strip().upper()
        channel_name = raw_ch if raw_ch else "OUTROS"
        total = float(sale.total_value or 0)
        channel_sales[channel_name] += total
        total_sales += total
        
    if total_sales == 0:
        return {"error": "Sem vendas nos últimos 30 dias para calcular média ponderada."}
        
    configs = session.execute(select(AppConfig).where(AppConfig.company_id == company_id)).scalars().all()
    config_dict = {}
    for c in configs:
        try:
            config_dict[c.key] = float(c.value)
        except ValueError:
            pass
    
    current_global_commission = config_dict.get("commission_percent", 0.0)
    current_global_freight = config_dict.get("freight_percent", 0.0)
    
    weighted_commission_sum = 0.0
    weighted_freight_sum = 0.0
    
    from app.modules.sales.margin_engine import normalize_channel_for_config

    for channel, revenue in channel_sales.items():
        norm_ch = normalize_channel_for_config(channel)
        ch_commission = config_dict.get(
            f"marketplace_{norm_ch}_commission",
            config_dict.get(f"marketplace_{channel}_commission", current_global_commission)
        )
        ch_freight = config_dict.get(
            f"marketplace_{norm_ch}_freight",
            config_dict.get(f"marketplace_{channel}_freight", current_global_freight)
        )
        
        weighted_commission_sum += (revenue * ch_commission)
        weighted_freight_sum += (revenue * ch_freight)
        
    new_global_commission = weighted_commission_sum / total_sales
    new_global_freight = weighted_freight_sum / total_sales
    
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
