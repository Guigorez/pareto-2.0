from datetime import date, timedelta
from typing import Dict, List
import pandas as pd
import numpy as np

def generate_sales_insights(
    current_date: date, 
    projected_revenue: float, 
    target_revenue: float,
    projected_orders: int,
    target_orders: int,
    history_df: pd.DataFrame
) -> List[Dict]:
    """
    Gera insights contextuais avançados baseados em dados históricos e projeções.
    Analyza tendências, sazonalidade semanal e performance vs meta.
    """
    insights = []
    
    # Garantir que history_df tem formato correto
    if history_df.empty:
        return insights

    # 1. Análise de Sazonalidade Semanal (Best Day)
    # Agrupar por dia da semana (0=Segunda, 6=Domingo)
    history_df["weekday"] = pd.to_datetime(history_df["ds"]).dt.day_name(locale="pt_BR")
    # Tentar converter locale, se falhar usar inglês e traduzir manualmente
    try:
        weekday_avg = history_df.groupby("weekday", sort=False)["y"].mean()
    except Exception:
        # Fallback se locale não estiver instalado
        history_df["weekday_idx"] = pd.to_datetime(history_df["ds"]).dt.dayofweek
        weekday_map = {0: "Segunda", 1: "Terça", 2: "Quarta", 3: "Quinta", 4: "Sexta", 5: "Sábado", 6: "Domingo"}
        history_df["weekday_pt"] = history_df["weekday_idx"].map(weekday_map)
        weekday_avg = history_df.groupby("weekday_pt")["y"].mean()

    if not weekday_avg.empty:
        best_day = weekday_avg.idxmax()
        best_val = weekday_avg.max()
        avg_val = weekday_avg.mean()
        
        if best_val > avg_val * 1.1: # Só mostrar se for significativo (>10% acima da média)
            insights.append({
                "type": "info",
                "message": f"💡 <strong>Dia Forte:</strong> {best_day} costuma ser seu melhor dia de vendas.",
            })

    # 2. Análise de Tendência (WoW - Week over Week)
    # Últimos 7 dias vs 7 dias anteriores
    last_7_days = history_df.tail(7)
    prev_7_days = history_df.iloc[-14:-7]
    
    if len(last_7_days) == 7 and len(prev_7_days) == 7:
        current_vol = last_7_days["y"].sum()
        prev_vol = prev_7_days["y"].sum()
        
        if prev_vol > 0:
            growth = ((current_vol - prev_vol) / prev_vol) * 100
            if growth > 5:
                insights.append({
                    "type": "success",
                    "message": f"📈 <strong>Tendência de Alta:</strong> Vendas cresceram {growth:.1f}% nos últimos 7 dias.",
                })
            elif growth < -5:
                insights.append({
                    "type": "warning",
                    "message": f"📉 <strong>Queda Recente:</strong> Volume caiu {abs(growth):.1f}% comparado à semana anterior.",
                })

    # 3. Regra de Desempenho (Revenue Run Rate)
    revenue_achievement = (projected_revenue / target_revenue) * 100 if target_revenue > 0 else 0
    
    if target_revenue > 0:
        if revenue_achievement < 90:
            gap = target_revenue - projected_revenue
            insights.append({
                "type": "danger",
                "message": f"⚠️ <strong>Alerta de Meta:</strong> No ritmo atual, faltarão R$ {gap:,.2f} para bater a meta.",
            })
        elif revenue_achievement >= 100:
            surplus = projected_revenue - target_revenue
            insights.append({
                "type": "success",
                "message": f"🎉 <strong>Parabéns!</strong> Projeção indica superação da meta em R$ {surplus:,.2f}!",
            })
        else:
            insights.append({
                "type": "warning",
                "message": f"🎯 <strong>Na Trave:</strong> Você está projetando {revenue_achievement:.1f}% da meta. Acelere!",
            })

    # 4. Regra de Pedidos (Orders Run Rate) - Só mostra se Revenue estiver OK ou se for crítico
    orders_achievement = (projected_orders / target_orders) * 100 if target_orders > 0 else 0
    
    if target_orders > 0 and orders_achievement < 80:
         insights.append({
            "type": "warning",
            "message": f"📦 <strong>Volume de Pedidos Baixo:</strong> Projetado {projected_orders} vs Meta {target_orders} pedidos.",
        })

    # 5. Insight de Ticket Médio (Recente)
    recent_df = history_df.tail(30)
    total_rev_recent = recent_df["y"].sum()
    total_ord_recent = recent_df["orders"].sum()
    
    if total_ord_recent > 0:
        ticket = total_rev_recent / total_ord_recent
        insights.append({
            "type": "info",
            "message": f"💰 <strong>Ticket Médio (30d):</strong> R$ {ticket:.2f}",
        })

    return insights

