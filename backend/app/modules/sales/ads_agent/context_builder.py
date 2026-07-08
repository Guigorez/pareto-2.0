from datetime import date, timedelta
from sqlalchemy.orm import Session
from app.modules.sales.ads_service import AdsService

def build_daily_ads_context(db: Session, target_date: date, company_id: int) -> str:
    """
    Constrói o contexto textual do dia para injetar no LLM.
    Utiliza a grid semanal oficial para garantir que a IA veja exatamente o que a UI exibe.
    """
    week_start = target_date - timedelta(days=6)
    
    # Busca a grid completa de 7 dias terminando no target_date (Retorna uma lista de AdSpendWeeklyGrid)
    grid_data = AdsService.get_weekly_grid(db, company_id, week_start)
    
    context_lines = []
    context_lines.append(f"DATA DA ANALISE: {target_date.strftime('%d/%m/%Y')}")
    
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
        
        display_name = p.product_name or p.product_sku
        mkt = p.marketplace
        
        context_lines.append(f"Produto: {display_name} ({mkt})")
        context_lines.append(f"  [HOJE]: Gastou R$ {today.spent:.2f}, Pedidos: {today.total_orders}, ACOS Dia: {acos_hoje}, TACOS Dia: {tacos_hoje}, CTR Dia: {ctr_hoje}, Margem Dia: {margem_hoje}")
        if yesterday:
            context_lines.append(f"  [ONTEM]: Gastou R$ {yesterday.spent:.2f}, Pedidos: {yesterday.total_orders}, ACOS Dia: {acos_ontem}, TACOS Dia: {tacos_ontem}, CTR Dia: {ctr_ontem}, Margem Dia: {margem_ontem}")
        context_lines.append(f"  [SEMANA]: Gastou R$ {p.weekly_spent:.2f}, Pedidos: {p.total_orders}, ACOS Sem: {acos_sem}, TACOS Sem: {tacos_sem}, Margem Sem: {margem}")
        context_lines.append(f"  [ALERTA]: Teve {dias_fora_meta} dias 'Fora da Meta' (ACOS > 5% ou TACOS > 3%) nos ultimos 7 dias.\n")

    context_lines.append("\nINSTRUCAO FINAL: Com base nos dados diarios, historico semanal (importante para tendencia) e limites da conta, crie o relatorio no formato JSON estrito.")
    
    return "\n".join(context_lines)
