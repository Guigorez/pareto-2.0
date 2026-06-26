from datetime import date, timedelta
import json
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.modules.sales.models import AdSpend, Sale, SaleItem, AdsProductGroup
from app.modules.sales.goals_service import GoalsService

def build_daily_ads_context(db: Session, target_date: date, company_id: int) -> str:
    """
    Constrói o contexto textual do dia para injetar no LLM.
    Inclui os dados da meta do mês vigente, histórico de 7 dias e TACOS global.
    """
    
    # 1. Busca os gastos do dia
    ad_spends = db.query(AdSpend).filter(AdSpend.spend_date == target_date).all()
    
    # 2. Busca histórico de 7 dias APENAS para mapear quais produtos estão com campanha ativa
    start_date = target_date - timedelta(days=6)
    weekly_spends = db.query(AdSpend).filter(
        AdSpend.spend_date >= start_date, 
        AdSpend.spend_date <= target_date
    ).all()
    
    active_campaigns = set((str(w.product_sku).strip(), w.marketplace) for w in weekly_spends if w.product_sku)

    # 3. Busca a Meta do Mês Vigente
    goal = GoalsService.get_goal_by_period(db, target_date.year, target_date.month, company_id)
    goal_products = {}
    if goal and goal.id:
        products = GoalsService.get_goal_products(db, goal.id)
        for p in products:
            sku = str(p.product_code).strip()
            goal_products[sku] = {
                "product_name": p.product_name
            }
            
    # Resolve product names for SKUs
    skus_to_resolve = set(sku for sku, mkt in active_campaigns if sku)
    product_names = {}
    if skus_to_resolve:
        sale_items = db.query(SaleItem.code, SaleItem.name).filter(
            SaleItem.company_id == company_id,
            SaleItem.code.in_(list(skus_to_resolve)),
            SaleItem.name.isnot(None)
        ).group_by(SaleItem.code, SaleItem.name).all()
        for code, name in sale_items:
            product_names[code] = name
            
        group_ids = set(ad.ads_group_id for ad in weekly_spends if ad.ads_group_id)
        if group_ids:
            groups = db.query(AdsProductGroup).filter(AdsProductGroup.id.in_(list(group_ids))).all()
            for g in groups:
                product_names[f"GROUP_{g.id}"] = g.name

    # 4. Busca Receita Global (Orgânico + Ads) do dia
    # Vendas do Dia
    daily_sales = db.query(func.sum(Sale.total_value)).filter(
        Sale.company_id == company_id,
        func.date(Sale.issue_date) == target_date,
        Sale.status.not_in(["cancelada", "Cancelada"])
    ).scalar() or 0.0

    # 5. Agrega Totais Globais de Ads
    total_spent_day = sum((ad.spent or 0) for ad in ad_spends)
    total_rev_ads_day = sum((ad.revenue or 0) for ad in ad_spends)
    
    global_acos_day = (total_spent_day / total_rev_ads_day * 100) if total_rev_ads_day > 0 else 0
    global_tacos_day = (total_spent_day / daily_sales * 100) if daily_sales > 0 else 0
    
    context_lines = []
    context_lines.append(f"DATA DA ANÁLISE: {target_date.strftime('%d/%m/%Y')}")
    context_lines.append("--- RESUMO GLOBAL DA CONTA ---")
    context_lines.append(f"Faturamento Total (Orgânico + Ads): R$ {daily_sales:.2f}")
    context_lines.append(f"Gasto em Ads (Dia): R$ {total_spent_day:.2f} | Receita Ads (Dia): R$ {total_rev_ads_day:.2f}")
    context_lines.append(f"ACOS Global (Dia): {global_acos_day:.2f}% | TACOS Global (Dia): {global_tacos_day:.2f}%")
    
    context_lines.append("\n--- PERFORMANCE POR PRODUTO/CAMPANHA ---")
    
    if not active_campaigns:
        context_lines.append("Nenhuma campanha ativa encontrada.")
    
    for sku, mkt in active_campaigns:
        # Pega APENAS os dados de HOJE
        today_spend = next((ad for ad in ad_spends if (ad.product_sku or "").strip() == sku and ad.marketplace == mkt), None)
        
        spent = today_spend.spent or 0 if today_spend else 0
        revenue = today_spend.revenue or 0 if today_spend else 0
        orders = today_spend.orders_with_ads or 0 if today_spend else 0
        total_orders_today = today_spend.total_orders or 0 if today_spend else 0
        group_id = today_spend.ads_group_id if today_spend else next((ad.ads_group_id for ad in weekly_spends if (ad.product_sku or "").strip() == sku and ad.marketplace == mkt and ad.ads_group_id), None)
        
        # Name resolution
        name = product_names.get(sku)
        if not name and group_id:
            name = product_names.get(f"GROUP_{group_id}")
        if not name:
            name = goal_products.get(sku, {}).get("product_name")
        display_name = f"{name} ({sku})" if name else sku
        
        # Daily metrics
        acos = (spent / revenue * 100) if revenue > 0 else 0
        
        linha = (
            f"MKT: {mkt} | Produto: {display_name}\n"
            f"  - HOJE: Gastou R$ {spent:.2f}, Receita Ads R$ {revenue:.2f}, Pedidos Ads: {orders}, Pedidos Totais: {total_orders_today} | ACOS: {acos:.1f}%\n"
        )
        context_lines.append(linha)

    context_lines.append("\nINSTRUÇÃO FINAL: Com base nos dados diários, histórico recente e limites da conta, crie o relatório no formato JSON estrito.")
    
    return "\n".join(context_lines)
