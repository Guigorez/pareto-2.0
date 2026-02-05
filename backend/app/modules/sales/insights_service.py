from datetime import date
from typing import Dict, List


def generate_sales_insights(
    current_date: date, projection: float, target: float
) -> List[Dict]:
    """
    Gera insights contextuais baseados em data e performance.
    """
    insights = []

    # 1. Regra do Carnaval 2026 (12/02 a 18/02)
    carnaval_start = date(2026, 2, 12)
    carnaval_end = date(2026, 2, 18)

    if carnaval_start <= current_date <= carnaval_end:
        insights.append(
            {
                "type": "warning",
                "message": "Sazonalidade: Semana de Carnaval tende a reduzir volume B2B em 40%.",
            }
        )

    # 2. Regra de Fim de Semana
    # weekday() retorna 0 para Segunda e 6 para Domingo
    if current_date.weekday() in [5, 6]:
        insights.append(
            {
                "type": "info",
                "message": "Final de semana: Queda natural de volume operacional.",
            }
        )

    # 3. Regra de Desempenho (Run Rate vs Meta)
    # Se a projeção for menor que 90% da meta
    if target > 0 and projection < target * 0.9:
        insights.append(
            {
                "type": "danger",
                "message": "Alerta de Meta: O ritmo atual (Run Rate) não atingirá o objetivo mensal.",
            }
        )
    elif target > 0 and projection >= target:
        insights.append(
            {
                "type": "success",
                "message": "Performance: Projeção atual supera a meta estabelecida!",
            }
        )

    # 4. Regra de Início de Mês
    if current_date.day < 5:
        insights.append(
            {
                "type": "success",
                "message": "Início de Ciclo: Foco total em prospecção e volume.",
            }
        )

    return insights
