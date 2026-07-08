from datetime import date, timedelta
import json
from sqlalchemy.orm import Session
from sqlalchemy import func, desc
from app.modules.sales.models import AdSpend, Sale, SaleItem, AdsProductGroup, AdsProductGroupItem
from app.modules.sales.goals_service import GoalsService

def build_daily_ads_context(db: Session, target_date: date, company_id: int) -> str:
    """
    Constrói o contexto textual do dia para injetar no LLM.
    Inclui os dados da meta do mês vigente, histórico de 7 dias e TACOS global.
    """
    
    # 1. Busca os gastos do dia
    ad_spends = db.query(AdSpend).filter(
        AdSpend.company_id == company_id,
        AdSpend.spend_date == target_date
    ).all()
    
    # Se a data selecionada nao tem dados, busca automaticamente o ultimo dia com dados
    effective_date = target_date
    if not ad_spends:
        latest_date = db.query(func.max(AdSpend.spend_date)).filter(
            AdSpend.company_id == company_id,
            AdSpend.spend_date <= target_date
        ).scalar()
        if latest_date:
            effective_date = latest_date
            ad_spends = db.query(AdSpend).filter(
                AdSpend.company_id == company_id,
                AdSpend.spend_date == effective_date
            ).all()
    
    # 2. Busca historico de 7 dias APENAS para mapear quais produtos estao com campanha ativa
    start_date = effective_date - timedelta(days=6)
    weekly_spends = db.query(AdSpend).filter(
        AdSpend.company_id == company_id,
        AdSpend.spend_date >= start_date, 
        AdSpend.spend_date <= effective_date
    ).all()
    
    active_campaigns = set((str(w.product_sku).strip(), w.marketplace) for w in weekly_spends if w.product_sku)

    # 3. Busca a Meta do Mês Vigente (tenta mês atual, se não existir tenta mês anterior)
    goal = GoalsService.get_goal_by_period(db, target_date.year, target_date.month, company_id)
    if not goal:
        # Tenta mês anterior como fallback para ter preços
        prev_month = target_date.month - 1 if target_date.month > 1 else 12
        prev_year = target_date.year if target_date.month > 1 else target_date.year - 1
        goal = GoalsService.get_goal_by_period(db, prev_year, prev_month, company_id)
    
    goal_products = {}
    if goal and goal.id:
        products = GoalsService.get_goal_products(db, goal.id)
        for p in products:
            sku = str(p.product_code).strip()
            goal_products[sku] = {
                "product_name": p.product_name,
                "weekly_config": p.weekly_config
            }
            
    # 4. Resolve product names for SKUs
    # Prioridade: AdsProductGroupItem -> ProductProfile -> SaleItem -> GoalProduct
    skus_to_resolve = set(sku for sku, mkt in active_campaigns if sku)
    product_names = {}
    
    if skus_to_resolve:
        # a) Buscar o nome do grupo correto via AdsProductGroupItem (SKU -> grupo nomeado pelo usuario)
        sku_group_items = db.query(AdsProductGroupItem.product_sku, AdsProductGroup.name).join(
            AdsProductGroup, AdsProductGroup.id == AdsProductGroupItem.group_id
        ).filter(
            AdsProductGroupItem.company_id == company_id,
            AdsProductGroupItem.product_sku.in_(list(skus_to_resolve)),
            AdsProductGroupItem.is_primary == True
        ).all()
        for sku, group_name in sku_group_items:
            if group_name:
                product_names[sku] = group_name

        # b) Tenta ProductProfile.display_name para os que faltarem
        remaining = skus_to_resolve - set(product_names.keys())
        if remaining:
            from app.modules.inventory.models import ProductProfile
            profiles = db.query(ProductProfile.product_sku, ProductProfile.display_name).filter(
                ProductProfile.company_id == company_id,
                ProductProfile.product_sku.in_(list(remaining)),
                ProductProfile.display_name.isnot(None)
            ).all()
            for sku, name in profiles:
                if name and name != 'None':
                    product_names[sku] = name

        # c) SaleItem como fallback
        remaining = skus_to_resolve - set(product_names.keys())
        if remaining:
            sale_items = db.query(SaleItem.code, SaleItem.name).filter(
                SaleItem.company_id == company_id,
                SaleItem.code.in_(list(remaining)),
                SaleItem.name.isnot(None)
            ).group_by(SaleItem.code, SaleItem.name).all()
            for code, name in sale_items:
                if name:
                    product_names[code] = name

        # d) GoalProduct como fallback
        for sku in (skus_to_resolve - set(product_names.keys())):
            gp = goal_products.get(sku)
            if gp and gp.get("product_name"):
                product_names[sku] = gp["product_name"]

    # 5. Busca Receita Global (Organico + Ads) do dia
    daily_sales = db.query(func.sum(Sale.total_value)).filter(
        Sale.company_id == company_id,
        func.date(Sale.issue_date) == target_date,
        Sale.status.not_in(["cancelada", "Cancelada"])
    ).scalar() or 0.0

    # 6. Busca precos medios de venda historicos para calcular ACOS/TACOS quando revenue=0
    # (Shopee CSV nao exporta revenue, entao precisamos estimar)
    sku_prices = {}
    if skus_to_resolve:
        price_results = db.query(
            SaleItem.code,
            func.avg(SaleItem.price).label("avg_price")
        ).join(Sale, Sale.id == SaleItem.sale_id).filter(
            SaleItem.company_id == company_id,
            SaleItem.code.in_(list(skus_to_resolve)),
            SaleItem.price > 0,
            Sale.issue_date >= target_date - timedelta(days=90)
        ).group_by(SaleItem.code).all()
        for code, avg_price in price_results:
            sku_prices[code] = float(avg_price)

    # 7. Agrega Totais Globais de Ads
    total_spent_day = sum((ad.spent or 0) for ad in ad_spends)
    total_rev_ads_day = sum((ad.revenue or 0) for ad in ad_spends)
    
    global_acos_day = (total_spent_day / total_rev_ads_day * 100) if total_rev_ads_day > 0 else None
    global_tacos_day = (total_spent_day / daily_sales * 100) if daily_sales > 0 else None
    
    context_lines = []
    context_lines.append(f"DATA DA ANALISE: {effective_date.strftime('%d/%m/%Y')}")
    if effective_date != target_date:
        context_lines.append(f"NOTA: Nao ha dados para {target_date.strftime('%d/%m/%Y')}. Usando dados mais recentes disponiveis ({effective_date.strftime('%d/%m/%Y')}).")
    context_lines.append("--- RESUMO GLOBAL DA CONTA ---")
    context_lines.append(f"Faturamento Total (Organico + Ads): R$ {daily_sales:.2f}")
    context_lines.append(f"Gasto em Ads (Dia): R$ {total_spent_day:.2f} | Receita Ads (Dia): R$ {total_rev_ads_day:.2f}")
    global_acos_str = f"{global_acos_day:.2f}%" if global_acos_day is not None else "-"
    global_tacos_str = f"{global_tacos_day:.2f}%" if global_tacos_day is not None else "-"
    
    context_lines.append(f"ACOS Global (Dia): {global_acos_str} | TACOS Global (Dia): {global_tacos_str}")
    
    context_lines.append("\n--- PERFORMANCE POR PRODUTO/CAMPANHA ---")
    
    if not active_campaigns:
        context_lines.append("Nenhuma campanha ativa encontrada.")
    
    for sku, mkt in active_campaigns:
        # Pega APENAS os dados de HOJE
        today_spend = next((ad for ad in ad_spends if (ad.product_sku or "").strip() == sku and ad.marketplace == mkt), None)
        
        spent = (today_spend.spent or 0) if today_spend else 0
        revenue = (today_spend.revenue or 0) if today_spend else 0
        orders = (today_spend.orders_with_ads or 0) if today_spend else 0
        total_orders_today = (today_spend.total_orders or 0) if today_spend else 0
        impressions = (today_spend.impressions or 0) if today_spend else 0
        clicks = (today_spend.clicks or 0) if today_spend else 0
        
        # Name resolution (ja resolvido acima pela prioridade correta)
        display_name = f"{product_names.get(sku, sku)} ({sku})" if product_names.get(sku) else sku
        
        # Busca preco do produto para calcular receita estimada quando revenue=0
        product_price = 0.0
        max_margin_percent = 0.0
        
        # Tenta pegar preco da meta (Luneta)
        gp = goal_products.get(sku)
        if gp and gp.get("weekly_config"):
            from app.modules.sales.period_utils import get_period_number
            current_period = get_period_number(target_date)
            try:
                weekly_cfg = json.loads(gp["weekly_config"])
                for cfg in weekly_cfg:
                    if cfg.get("period") == current_period:
                        product_price = float(cfg.get("price", 0.0))
                        max_margin_percent = float(cfg.get("target_margin", 0.0))
                        break
                # Se nao encontrou o periodo exato, pega o ultimo configurado
                if product_price == 0.0 and weekly_cfg:
                    last_cfg = weekly_cfg[-1]
                    product_price = float(last_cfg.get("price", 0.0))
                    max_margin_percent = float(last_cfg.get("target_margin", 0.0))
            except Exception:
                pass
        
        # Fallback: preco medio de vendas historicas
        if product_price == 0.0:
            product_price = sku_prices.get(sku, 0.0)
                        
        # Calcula receita estimada quando revenue eh 0 (comum em importacoes Shopee)
        revenue_calc = revenue if revenue > 0 else (orders * product_price)
        
        # ACOS = Gasto / Receita Ads * 100
        if revenue_calc > 0:
            acos = (spent / revenue_calc * 100)
        elif spent == 0:
            acos = 0.0
        # TACOS = Gasto / Receita Total do Produto * 100
        effective_total_orders = max(total_orders_today, orders)
        total_revenue_for_sku = effective_total_orders * product_price
        
        if revenue_calc > 0:
            acos = (spent / revenue_calc * 100)
        elif spent == 0:
            acos = 0.0
        else:
            acos = None
            
        if total_revenue_for_sku > 0:
            tacos = (spent / total_revenue_for_sku * 100)
        elif spent == 0:
            tacos = 0.0
        else:
            tacos = None
            
        # CTR = Cliques / Impressoes * 100
        ctr_val = (clicks / impressions * 100) if impressions > 0 else 0.0
        
        # Format metrics
        acos_str = f"{acos:.1f}%" if acos is not None else "-"
        tacos_str = f"{tacos:.1f}%" if tacos is not None else "-"
        
        price_source = 'Meta/Luneta' if (gp and gp.get('weekly_config') and product_price > 0) else ('Historico de Vendas' if sku_prices.get(sku) else 'Indisponivel')
        
        linha = (
            f"MKT: {mkt} | Produto: {display_name}\n"
            f"  - HOJE: Gastou R$ {spent:.2f}, Receita Ads R$ {revenue_calc:.2f}, Pedidos Ads: {orders}, Pedidos Totais (Efetivos): {effective_total_orders}\n"
            f"  - METRICAS: Impressoes: {impressions}, Cliques: {clicks}, CTR: {ctr_val:.2f}%, ACOS: {acos_str}, TACOS (Produto): {tacos_str}, Margem Alvo Maxima (Luneta): {max_margin_percent:.1f}%\n"
            f"  - PRECO PRODUTO: R$ {product_price:.2f} (fonte: {price_source})\n"
        )
        context_lines.append(linha)

    context_lines.append("\nINSTRUCAO FINAL: Com base nos dados diarios, historico recente e limites da conta, crie o relatorio no formato JSON estrito.")
    
    return "\n".join(context_lines)
