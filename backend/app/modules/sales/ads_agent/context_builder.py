from datetime import date, timedelta
from sqlalchemy.orm import Session
from app.modules.sales.ads_service import AdsService

def build_daily_ads_context(db: Session, target_date: date, company_id: int) -> str:
    """
    Constrói o contexto textual do dia para injetar no LLM.
    Utiliza a grid semanal oficial para garantir que a IA veja exatamente o que a UI exibe.
    """
    week_start = target_date - timedelta(days=6)
    
    # Busca a grid completa de 7 dias terminando no target_date
    grid_data = AdsService.get_weekly_grid(db, str(week_start), company_id)
    
    context_lines = []
    context_lines.append(f"DATA DA ANALISE: {target_date.strftime('%d/%m/%Y')}")
    context_lines.append("\n--- RESUMO GLOBAL DA CONTA (ULTIMOS 7 DIAS) ---")
    context_lines.append(f"Gasto em Ads (Semana): R$ {grid_data['spent']:.2f}")
    context_lines.append(f"Pedidos Totais: {grid_data['total_orders']}")
    
    context_lines.append("\n--- PERFORMANCE POR PRODUTO/CAMPANHA ---")
    
    products = grid_data.get("products", [])
    if not products:
        context_lines.append("Nenhuma campanha ativa encontrada.")
        
    for p in products:
        # Pega dados de "HOJE" (ultimo dia da grid, que bate com target_date)
        today = p["days"][-1]
        
        # Filtra dias fora da meta (>5% ACOS ou >3% TACOS)
        dias_fora_meta = sum(1 for d in p["days"] if (d.get("acos") and d["acos"] > 5.0) or (d.get("tacos") and d["tacos"] > 3.0))
        
        acos_sem = f"{p['weekly_acos']:.1f}%" if p.get("weekly_acos") is not None else "-"
        tacos_sem = f"{p['weekly_tacos']:.1f}%" if p.get("weekly_tacos") is not None else "-"
        margem = f"{p['weekly_real_margin']:.1f}%" if p.get("weekly_real_margin") is not None else "-"
        
        ctr_val = (today["clicks"] / today["impressions"] * 100) if today.get("impressions") else 0.0
        ctr_hoje = f"{ctr_val:.2f}%" if ctr_val > 0 else "0.00%"
        acos_hoje = f"{today['acos']:.1f}%" if today.get("acos") is not None else "-"
        
        display_name = p.get("product_name") or p.get("product_sku")
        mkt = p.get("marketplace")
        
        context_lines.append(f"Produto: {display_name} ({mkt})")
        context_lines.append(f"  [HOJE]: Gastou R$ {today.get('spent', 0):.2f}, Pedidos Efetivos: {today.get('total_orders', 0)}, Pedidos Ads: {today.get('orders_with_ads', 0)}, ACOS Dia: {acos_hoje}, CTR Dia: {ctr_hoje}")
        context_lines.append(f"  [SEMANA]: Gastou R$ {p.get('weekly_spent', 0):.2f}, Pedidos Totais: {p.get('total_orders', 0)}, ACOS Semanal: {acos_sem}, TACOS Semanal: {tacos_sem}, Margem Real: {margem}")
        context_lines.append(f"  [ALERTA]: Teve {dias_fora_meta} dias 'Fora da Meta' (ACOS > 5% ou TACOS > 3%) nos ultimos 7 dias.\n")

    context_lines.append("\nINSTRUCAO FINAL: Com base nos dados diarios, historico semanal (importante para tendencia) e limites da conta, crie o relatorio no formato JSON estrito.")
    
    return "\n".join(context_lines)
