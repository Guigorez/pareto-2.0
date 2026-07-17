from datetime import date, timedelta
from sqlalchemy.orm import Session
from app.modules.sales.ads_service import AdsService
import json

def build_daily_ads_context(db: Session, target_date: date, company_id: int) -> str:
    """
    Constrói o contexto textual do dia para injetar no LLM.
    Utiliza a grid semanal oficial para garantir que a IA veja exatamente o que a UI exibe.
    """
    from app.modules.sales.goals_service import GoalsService
    from app.modules.sales.period_utils import get_period_number
    
    week_start = target_date - timedelta(days=6)
    
    # Busca a grid completa de 7 dias terminando no target_date (Retorna uma lista de AdSpendWeeklyGrid)
    grid_data = AdsService.get_weekly_grid(db, company_id, week_start)
    
    # ── Puxa dados de metas (preço, margem p/ gastar) ──
    current_period = get_period_number(target_date)
    goal = GoalsService.get_goal_by_period(db, target_date.year, target_date.month, company_id)
    if not goal:
        prev_month = target_date.month - 1 if target_date.month > 1 else 12
        prev_year = target_date.year if target_date.month > 1 else target_date.year - 1
        goal = GoalsService.get_goal_by_period(db, prev_year, prev_month, company_id)
    
    # Monta mapa de metas por SKU: {sku: {period: {price, spend_margin, target_margin}}}
    goal_config_map = {}
    sales_goal_map = {}
    if goal and goal.id:
        goal_products_list = GoalsService.get_goal_products(db, goal.id)
        
        # Fetch actual sales progress for goal products
        import calendar
        goal_year = goal.year
        goal_month = goal.month
        _, last_day = calendar.monthrange(goal_year, goal_month)
        month_start = date(goal_year, goal_month, 1)
        month_end = date(goal_year, goal_month, last_day)
        
        # Use the dashboard to get sold_volume per product
        try:
            dashboard = GoalsService.get_goal_dashboard(db, goal_year, goal_month, company_id)
            sold_map = {}
            if dashboard and "products" in dashboard:
                for prod in dashboard["products"]:
                    p_code = str(prod.get("product_code", "")).strip()
                    sold_map[p_code] = prod.get("sold_volume", 0)
        except Exception:
            sold_map = {}
        
        # Calculate days elapsed and remaining
        if target_date.month == goal_month and target_date.year == goal_year:
            days_elapsed = (target_date - month_start).days + 1
        else:
            days_elapsed = last_day
        days_in_month = last_day
        days_remaining = max(0, days_in_month - days_elapsed)
        
        for gp in goal_products_list:
            sku = str(gp.product_code).strip()
            try:
                weekly_cfg = json.loads(gp.weekly_config) if gp.weekly_config else []
            except Exception:
                weekly_cfg = []
            periods_map = {}
            for cfg in weekly_cfg:
                p_num = cfg.get("period")
                if p_num:
                    periods_map[p_num] = {
                        "price": cfg.get("price", 0.0),
                        "spend_margin": cfg.get("spend_margin", 0.0),
                        "target_margin": cfg.get("target_margin", 0.0),
                    }
            goal_config_map[sku] = periods_map
            
            # Sales goal tracking
            target_vol = gp.target_volume or 0
            sold_vol = sold_map.get(sku, 0)
            
            if days_elapsed > 0 and target_vol > 0:
                media_diaria = sold_vol / days_elapsed
                projecao_mes = sold_vol + (media_diaria * days_remaining)
                sales_goal_map[sku] = {
                    "meta_mensal": target_vol,
                    "vendido": sold_vol,
                    "dias_passados": days_elapsed,
                    "dias_restantes": days_remaining,
                    "media_diaria": round(media_diaria, 1),
                    "projecao_mes": round(projecao_mes),
                }
    
    context_lines = []
    context_lines.append(f"DATA DA ANALISE: {target_date.strftime('%d/%m/%Y')} (Período P{current_period})")

    
    # Calcula os totais iterando sobre a lista de objetos
    total_spent_week = sum(p.weekly_spent for p in grid_data)
    total_orders_week = sum(p.total_orders for p in grid_data)
    
    context_lines.append("\n--- RESUMO GLOBAL DA CONTA (ULTIMOS 7 DIAS) ---")
    context_lines.append(f"Gasto em Ads (Semana): R$ {total_spent_week:.2f}")
    context_lines.append(f"Pedidos Totais: {total_orders_week}")
    
    context_lines.append("\n--- PERFORMANCE POR PRODUTO/CAMPANHA ---")
    
    if not grid_data:
        context_lines.append("Nenhuma campanha ativa encontrada.")
        
    for p in grid_data:
        # Pega dados de "HOJE" (ultimo dia da grid, que bate com target_date)
        today = p.days[-1]
        
        # Pega dados de "ONTEM" (penúltimo dia da grid)
        yesterday = p.days[-2] if len(p.days) > 1 else None
        
        # Filtra dias fora da meta (>5% ACOS ou >3% TACOS)
        dias_fora_meta = sum(1 for d in p.days if (d.acos and d.acos > 5.0) or (d.tacos and d.tacos > 3.0))
        
        acos_sem = f"{p.weekly_acos:.1f}%" if p.weekly_acos is not None else "-"
        tacos_sem = f"{p.weekly_tacos:.1f}%" if p.weekly_tacos is not None else "-"
        margem = f"{p.weekly_real_margin:.1f}%" if p.weekly_real_margin is not None else "-"
        
        ctr_val = (today.clicks / today.impressions * 100) if today.impressions else 0.0
        ctr_hoje = f"{ctr_val:.2f}%" if ctr_val > 0 else "0.00%"
        acos_hoje = f"{today.acos:.1f}%" if today.acos is not None else "-"
        tacos_hoje = f"{today.tacos:.1f}%" if today.tacos is not None else "-"
        
        if yesterday:
            ctr_val_y = (yesterday.clicks / yesterday.impressions * 100) if yesterday.impressions else 0.0
            ctr_ontem = f"{ctr_val_y:.2f}%" if ctr_val_y > 0 else "0.00%"
            acos_ontem = f"{yesterday.acos:.1f}%" if yesterday.acos is not None else "-"
            tacos_ontem = f"{yesterday.tacos:.1f}%" if yesterday.tacos is not None else "-"
        else:
            ctr_ontem = acos_ontem = tacos_ontem = "-"

        # Margem Diária = Meta - TACOS do Dia
        if p.weekly_target_margin is not None and today.tacos is not None:
            margem_hoje = f"{(p.weekly_target_margin - today.tacos):.1f}%"
        else:
            margem_hoje = "-"

        if yesterday and p.weekly_target_margin is not None and yesterday.tacos is not None:
            margem_ontem = f"{(p.weekly_target_margin - yesterday.tacos):.1f}%"
        else:
            margem_ontem = "-"
        
        carrinho_hoje = today.add_to_cart or 0
        abandonados_hoje = max(0, carrinho_hoje - today.total_orders)
        taxa_cart_hoje = f"{(today.total_orders / carrinho_hoje * 100):.1f}%" if carrinho_hoje > 0 else "0.0%"
        
        if yesterday:
            carrinho_ontem = yesterday.add_to_cart or 0
            abandonados_ontem = max(0, carrinho_ontem - yesterday.total_orders)
            taxa_cart_ontem = f"{(yesterday.total_orders / carrinho_ontem * 100):.1f}%" if carrinho_ontem > 0 else "0.0%"
        else:
            carrinho_ontem = 0
            abandonados_ontem = 0
            taxa_cart_ontem = "-"
        
        display_name = p.product_name or p.product_sku
        mkt = p.marketplace
        
        context_lines.append(f"Produto: {display_name} ({mkt})")
        context_lines.append(f"  [HOJE]: Gastou R$ {today.spent:.2f}, Pedidos: {today.total_orders}, Carrinhos: {carrinho_hoje}, Abandonados: {abandonados_hoje}, Taxa Conv Carrinho: {taxa_cart_hoje}, ACOS Dia: {acos_hoje}, TACOS Dia: {tacos_hoje}, CTR Dia: {ctr_hoje}, Margem Dia: {margem_hoje}")
        if yesterday:
            context_lines.append(f"  [ONTEM]: Gastou R$ {yesterday.spent:.2f}, Pedidos: {yesterday.total_orders}, Carrinhos: {carrinho_ontem}, Abandonados: {abandonados_ontem}, Taxa Conv Carrinho: {taxa_cart_ontem}, ACOS Dia: {acos_ontem}, TACOS Dia: {tacos_ontem}, CTR Dia: {ctr_ontem}, Margem Dia: {margem_ontem}")
        context_lines.append(f"  [SEMANA]: Gastou R$ {p.weekly_spent:.2f}, Pedidos: {p.total_orders}, ACOS Sem: {acos_sem}, TACOS Sem: {tacos_sem}, Margem Sem: {margem}")
        context_lines.append(f"  [ALERTA]: Teve {dias_fora_meta} dias 'Fora da Meta' (ACOS > 5% ou TACOS > 3%) nos ultimos 7 dias.")
        
        # ── CONTEXTO DE METAS: preço e margem p/ gastar ──
        sku = p.product_sku.strip() if p.product_sku else ""
        sku_goals = goal_config_map.get(sku, {})
        current_cfg = sku_goals.get(current_period)
        
        if current_cfg:
            price_atual = current_cfg.get("price", 0)
            spend_margin = current_cfg.get("spend_margin", 0)
            tacos_hoje_val = today.tacos if today.tacos is not None else 0
            
            saldo_margem = spend_margin - tacos_hoje_val
            
            context_lines.append(f"  [META PERIODO P{current_period}]: Preço Venda: R$ {price_atual:.2f}, Margem p/ Gastar em Ads: {spend_margin:.1f}%, TACOS Atual: {tacos_hoje_val:.1f}%, Saldo Disponível p/ Gastar: {saldo_margem:.1f}%")
            
            # Detecta mudança de preço vs período anterior
            prev_period = current_period - 1
            prev_cfg = sku_goals.get(prev_period)
            if prev_cfg:
                price_anterior = prev_cfg.get("price", 0)
                if price_anterior > 0 and price_atual > 0 and abs(price_atual - price_anterior) > 0.01:
                    variacao = ((price_atual - price_anterior) / price_anterior) * 100
                    direcao = "AUMENTO" if price_atual > price_anterior else "REDUCAO"
                    context_lines.append(f"  [MUDANCA DE PRECO]: {direcao} de R$ {price_anterior:.2f} (P{prev_period}) para R$ {price_atual:.2f} (P{current_period}) = {variacao:+.1f}%. ATENÇÃO: variações de venda podem ser causadas por esta mudança de preço recente.")
        
        # ── META DE VENDAS: progresso e projeção ──
        sg = sales_goal_map.get(sku)
        if sg:
            meta = sg["meta_mensal"]
            vendido = sg["vendido"]
            media = sg["media_diaria"]
            projecao = sg["projecao_mes"]
            dias_passados = sg["dias_passados"]
            dias_restantes = sg["dias_restantes"]
            pct = round((vendido / meta) * 100) if meta > 0 else 0
            
            if projecao >= meta:
                ritmo = "NO RITMO (projeção alcança a meta)"
            elif projecao >= meta * 0.8:
                ritmo = "QUASE (projeção fica próxima da meta, precisa acelerar um pouco)"
            else:
                ritmo = "ABAIXO DO RITMO (precisa acelerar vendas significativamente)"
            
            context_lines.append(f"  [META VENDAS MES]: Meta: {meta} un, Vendido: {vendido} un ({pct}%), Média Diária: {media} un/dia, Projeção Mês: {projecao} un, Dias Passados: {dias_passados}, Dias Restantes: {dias_restantes}, Ritmo: {ritmo}")
        
        context_lines.append("")

    context_lines.append("\nINSTRUCAO FINAL: Com base nos dados diarios, historico semanal (importante para tendencia), metas de preço/margem e limites da conta, crie o relatorio no formato JSON estrito.")
    
    return "\n".join(context_lines)
