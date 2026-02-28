from typing import Dict, List

import pandas as pd


def format_brl(value: float) -> str:
    """Formata valor em Real brasileiro: R$ 15.926,69"""
    return f"R$ {value:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")

def generate_sales_insights(
    history_df: pd.DataFrame
) -> List[Dict]:
    """
    Gera 3 insights contextuais baseados em dados historicos reais:
    1. Dia Forte: sazonalidade semanal dos ultimos 60 dias
    2. Tendencia WoW: comparativo ultimos 7 dias vs 7 dias anteriores
    3. Ticket Medio: com comparativo vs mes anterior
    """
    insights = []
    
    # Garantir que history_df tem formato correto
    if history_df.empty:
        return insights

    # 1. Análise de Sazonalidade Semanal (Best Day) - Últimos 60 dias apenas
    recent_df = history_df.tail(60).copy()
    if len(recent_df) >= 14:  # Mínimo de 2 semanas de dados
        recent_df["weekday_idx"] = pd.to_datetime(recent_df["ds"]).dt.dayofweek
        weekday_map = {0: "Segunda", 1: "Terça", 2: "Quarta", 3: "Quinta", 4: "Sexta", 5: "Sábado", 6: "Domingo"}
        recent_df["weekday"] = recent_df["weekday_idx"].map(weekday_map)
        weekday_avg = recent_df.groupby("weekday", sort=False)["y"].mean()

        if not weekday_avg.empty:
            best_day = weekday_avg.idxmax()
            best_val = weekday_avg.max()
            avg_val = weekday_avg.mean()
            
            if best_val > avg_val * 1.1:  # Só mostrar se for significativo (>10% acima da média)
                diff_pct = ((best_val - avg_val) / avg_val) * 100
                insights.append({
                    "type": "info",
                    "message": f"<strong>Dia Forte:</strong> {best_day} tem faturamento {diff_pct:.0f}% acima da media (ultimos 60 dias).",
                })

    # 2. Análise de Tendência (WoW - Week over Week) com valor absoluto
    last_7_days = history_df.tail(7)
    prev_7_days = history_df.iloc[-14:-7]
    
    if len(last_7_days) == 7 and len(prev_7_days) == 7:
        current_vol = last_7_days["y"].sum()
        prev_vol = prev_7_days["y"].sum()
        
        if prev_vol > 0:
            growth = ((current_vol - prev_vol) / prev_vol) * 100
            diff_val = current_vol - prev_vol
            if growth > 5:
                insights.append({
                    "type": "success",
                    "message": f"<strong>Tendência de Alta:</strong> Vendas subiram {growth:.1f}% ({format_brl(diff_val)} a mais) nos ultimos 7 dias.",
                })
            elif growth < -5:
                insights.append({
                    "type": "warning",
                    "message": f"<strong>Queda Recente:</strong> Vendas caíram {abs(growth):.1f}% ({format_brl(abs(diff_val))} a menos) comparado à semana anterior.",
                })

    # Insights 3 e 4 REMOVIDOS (Revenue vs Meta e Orders vs Meta)
    # Retornarao quando a aba Goals estiver pronta com metas reais por produto

    # 5. Insight de Ticket Médio com comparativo vs mes anterior
    recent_df = history_df.tail(30).copy()
    total_rev_recent = recent_df["y"].sum()
    total_ord_recent = recent_df["orders"].sum()

    # Ticket do mes anterior (30 dias antes dos ultimos 30)
    prev_df = history_df.iloc[-60:-30]
    total_rev_prev = prev_df["y"].sum()
    total_ord_prev = prev_df["orders"].sum()

    if total_ord_recent > 0:
        ticket = total_rev_recent / total_ord_recent

        if total_ord_prev > 0:
            ticket_prev = total_rev_prev / total_ord_prev
            ticket_diff_pct = ((ticket - ticket_prev) / ticket_prev) * 100
            trend_word = "alta" if ticket_diff_pct > 0 else "queda"
            insights.append({
                "type": "info",
                "message": f"<strong>Ticket Medio (30d):</strong> {format_brl(ticket)} ({trend_word} de {abs(ticket_diff_pct):.1f}% vs mes anterior).",
            })
        else:
            insights.append({
                "type": "info",
                "message": f"<strong>Ticket Medio (30d):</strong> {format_brl(ticket)}",
            })

    return insights

