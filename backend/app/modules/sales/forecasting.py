"""
Sales Forecasting Module using Holt-Winters (Pure Python/Numpy)
Fallback to Naive if data is insufficient.
"""

from datetime import date, datetime, timedelta
import pandas as pd
from sqlmodel import Session

from app.core.forecasting.engine import HoltWinters
from app.modules.sales.insights_service import generate_sales_insights



from sqlalchemy.ext.asyncio import AsyncSession

async def generate_current_month_forecast_v2(session: AsyncSession) -> dict:
    """
    Gera previsão de vendas (Faturamento e Pedidos) para o mês atual usando Holt-Winters.
    Usa dados locais (DailySummary) via AsyncSession.
    
    Returns:
        dict com history, forecast, summary e method
    """
    from sqlmodel import select
    from app.modules.sales.models import DailySummary, SmartGoal
    
    today = date.today()
    start_month = today.replace(day=1)
    
    # Calculate end of current month
    if start_month.month == 12:
        next_month = start_month.replace(year=start_month.year + 1, month=1, day=1)
    else:
        next_month = start_month.replace(month=start_month.month + 1, day=1)
    end_month = next_month - timedelta(days=1)
    
    target_date = end_month

    # 1. Buscar Meta (SmartGoal) - Remove Hardcoded
    statement = select(SmartGoal).where(SmartGoal.year == today.year, SmartGoal.month == today.month)
    result = await session.execute(statement)
    goal = result.scalars().first()
    
    if not goal:
        # Fallback/Seed: Cria meta padrão se não existir
        goal = SmartGoal(
            year=today.year, 
            month=today.month, 
            target_revenue=100000.0,
            target_orders=300
        )
        session.add(goal)
        await session.commit()
        await session.refresh(goal)

    target_revenue = goal.target_revenue
    target_orders = goal.target_orders

    # 2. Buscar Histórico Local (Via Tabela de Vendas - Mais robusto que DailySummary se sync falhar)
    # Agrega vendas por dia diretamente do banco local
    from sqlalchemy import func
    from app.modules.sales.models import Sale
    
    statement = (
        select(
            Sale.issue_date, 
            func.sum(Sale.total_value).label("total_revenue"), 
            func.count(Sale.id).label("total_orders")
        )
        .group_by(Sale.issue_date)
        .order_by(Sale.issue_date)
    )
    
    result = await session.execute(statement)
    rows = result.all()
    
    if not rows:
        return {
            "error": "ERRO DE DEBUG: TABELA DE VENDAS LOCAL (SALES) ESTÁ VAZIA. Verifique se o sync rodou.",
            "history": [],
            "forecast": [],
            "summary": None,
            "method": "none",
        }

    # Converter para DataFrame Pandas
    data = [
        {"ds": row[0], "y": float(row[1] or 0), "orders": int(row[2] or 0)} 
        for row in rows
    ]
    df = pd.DataFrame(data)
    df["ds"] = pd.to_datetime(df["ds"]).dt.date
    df = df.sort_values("ds")

    if len(df) < 14: # Mínimo de 2 semanas
        return {
            "error": "Dados insuficientes. Necessário pelo menos 14 dias de vendas.",
            "history": df.to_dict(orient="records"),
            "forecast": [],
            "summary": None,
            "method": "insufficient_data",
        }

    # 3. Preparar dados para o Engine
    all_dates = pd.date_range(start=df["ds"].min(), end=df["ds"].max(), freq='D').date
    df_set = df.set_index("ds")
    df_full = df_set.reindex(all_dates, fill_value=0).reset_index()
    df_full.columns = ["ds", "y", "orders"]
    
    # IMPORTANTE: Filtrar o dia de hoje se for parcial para não distorcer a tendência
    # Mantemos no df_full para o resumo (realizado), mas criamos uma série limpa para o sync
    df_train = df_full[df_full["ds"] < today].copy()
    
    if len(df_train) < 14:
         # Fallback se não houver 2 semanas de dados completos
         df_train = df_full.copy()

    revenue_series = df_train["y"].tolist()
    orders_series = df_train["orders"].tolist()
    last_train_date = df_train["ds"].max()
    last_actual_date = df_full["ds"].max()
    
    # 4. Determinar quantos dias prever (de amanha até o fim do mês)
    days_to_predict = (target_date - last_train_date).days
    
    forecast_list = []
    method = "holt_winters_numpy"
    
    predicted_revenue_remainder = 0.0
    predicted_orders_remainder = 0
    
    if days_to_predict > 0:
        # --- Previsão de Faturamento ---
        hw_rev = HoltWinters(seasonal_periods=7)
        res_rev = hw_rev.fit_predict(revenue_series, days_to_predict, last_train_date + timedelta(days=1))
        
        # --- Previsão de Pedidos ---
        hw_ord = HoltWinters(seasonal_periods=7)
        res_ord = hw_ord.fit_predict(orders_series, days_to_predict, last_train_date + timedelta(days=1))
        
        for dt, val, val_ord in zip(res_rev.dates, res_rev.values, res_ord.values):
            rev_val = max(0, round(val, 2))
            ord_val = max(0, int(round(val_ord)))
            
            # Se a data prevista for HOJE, ignoramos (já temos o realizado parcial)
            # Mas se quisermos prever "quanto falta para hoje", poderíamos.
            # Por simplicidade, o 'remainder' começa de HOJE+1 se hoje for parcial.
            if dt <= last_actual_date:
                continue

            forecast_list.append({
                "date": dt.strftime("%Y-%m-%d"),
                "value": rev_val,
                "orders": ord_val,
                "type": "forecast"
            })
            
            if start_month <= dt <= end_month:
                predicted_revenue_remainder += rev_val
                predicted_orders_remainder += ord_val
            
        method = res_rev.method

    # 5. Formatar Histórico
    history_df = df_full.tail(90)
    history_list = []
    for _, row in history_df.iterrows():
        history_list.append({
            "date": row["ds"].strftime("%Y-%m-%d"),
            "value": round(row["y"], 2),
            "orders": int(row["orders"]),
            "type": "real"
        })

    # 6. Resumo
    realized_mask = (df_full["ds"] >= start_month) & (df_full["ds"] <= last_actual_date)
    realized_revenue = df_full[realized_mask]["y"].sum()
    realized_orders = df_full[realized_mask]["orders"].sum()

    total_projected_revenue = realized_revenue + predicted_revenue_remainder
    total_projected_orders = realized_orders + predicted_orders_remainder

    # 7. Insights
    from app.modules.sales.insights_service import generate_sales_insights
    insights = generate_sales_insights(
        current_date=last_actual_date,
        projected_revenue=total_projected_revenue,
        target_revenue=target_revenue,
        projected_orders=total_projected_orders,
        target_orders=target_orders,
        history_df=df_full
    )

    return {
        "history": history_list,
        "forecast": forecast_list,
        "summary": {
            "current_date": last_actual_date.strftime("%Y-%m-%d"),
            
            "realized_revenue": round(float(realized_revenue), 2),
            "realized_orders": int(realized_orders),
            
            "predicted_revenue_remainder": round(float(predicted_revenue_remainder), 2),
            "predicted_orders_remainder": int(predicted_orders_remainder),
            
            "projected_revenue": round(float(total_projected_revenue), 2),
            "projected_orders": int(total_projected_orders),
            
            "target_revenue": target_revenue,
            "target_orders": target_orders,
        },
        "insights": insights,
        "method": method,
    }

