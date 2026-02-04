"""
Sales Forecasting Module with Prophet + Naive Fallback

This module provides sales forecasting using Facebook Prophet when available,
with an automatic fallback to a weighted moving average method when Prophet
is not installed or fails at runtime.
"""

import pandas as pd
import numpy as np
from sqlmodel import Session, select
from datetime import date, timedelta, datetime
from app.modules.sales.models import Sale
from app.modules.sales.insights_service import generate_sales_insights

# --- Flag para disponibilidade do Prophet ---
PROPHET_AVAILABLE = False
try:
    from prophet import Prophet
    PROPHET_AVAILABLE = True
except ImportError:
    pass


def calculate_naive_forecast(df: pd.DataFrame, last_date: date, target_date: date) -> tuple:
    """
    Fallback de previsão usando Média Móvel Ponderada Exponencial.
    
    Estratégia:
    1. Calcula média ponderada dos últimos 30 dias (pesos exponenciais - dias recentes pesam mais)
    2. Aplica fator de sazonalidade semanal (detectado dos dados)
    3. Gera previsão conservadora (95% da média para buffer)
    
    Args:
        df: DataFrame com colunas ['ds', 'y'] (data, valor)
        last_date: Última data com dados reais
        target_date: Data alvo para previsão
    
    Returns:
        tuple: (forecast_list, method_name)
    """
    # Garantir que ds é datetime
    df = df.copy()
    df['ds'] = pd.to_datetime(df['ds'])
    
    # 1. Calcular média ponderada dos últimos 30 dias
    lookback_days = 30
    recent_data = df[df['ds'] >= (df['ds'].max() - pd.Timedelta(days=lookback_days))]
    
    if len(recent_data) < 3:
        # Fallback para média simples se poucos dados
        daily_avg = df['y'].mean()
    else:
        # Pesos exponenciais (dias mais recentes pesam mais)
        weights = np.exp(np.linspace(0, 2, len(recent_data)))
        weights = weights / weights.sum()
        daily_avg = np.average(recent_data['y'].values, weights=weights)
    
    # 2. Detectar padrão semanal (opcional, para refinamento)
    df['weekday'] = df['ds'].dt.dayofweek
    weekday_factors = df.groupby('weekday')['y'].mean() / df['y'].mean()
    weekday_factors = weekday_factors.fillna(1.0)
    
    # 3. Gerar previsão para dias futuros
    days_to_predict = (target_date - last_date).days
    if days_to_predict <= 0:
        days_to_predict = 1
    
    forecast_list = []
    
    for i in range(1, days_to_predict + 1):
        future_date = last_date + timedelta(days=i)
        weekday = future_date.weekday()
        
        # Aplicar fator de sazonalidade semanal
        weekday_factor = weekday_factors.get(weekday, 1.0)
        
        # Previsão conservadora (95% da média ajustada)
        predicted_value = daily_avg * weekday_factor * 0.95
        
        # Intervalo de confiança naive (±25% como proxy)
        lower = predicted_value * 0.75
        upper = predicted_value * 1.25
        
        forecast_list.append({
            "date": future_date.strftime("%Y-%m-%d"),
            "value": round(predicted_value, 2),
            "lower": round(lower, 2),
            "upper": round(upper, 2),
            "type": "forecast"
        })
    
    return forecast_list, "naive_weighted_average"


def generate_prophet_forecast(df_grouped: pd.DataFrame, last_date: date, target_date: date) -> tuple:
    """
    Gera previsão usando Facebook Prophet.
    
    Returns:
        tuple: (forecast_list, method_name) ou None se falhar
    """
    try:
        from prophet import Prophet
        
        # Configurar modelo
        m = Prophet(
            yearly_seasonality=False,  # Pouco histórico ainda
            weekly_seasonality=True,   # Importante para varejo
            daily_seasonality=False,
            interval_width=0.95
        )
        
        try:
            m.add_country_holidays(country_name='BR')
        except Exception:
            pass  # Feriados opcionais
        
        m.fit(df_grouped)
        
        # Criar DataFrame futuro
        days_to_predict = (target_date - last_date).days
        if days_to_predict <= 0:
            days_to_predict = 1
        
        future = m.make_future_dataframe(periods=days_to_predict)
        forecast = m.predict(future)
        
        # Filtrar apenas o futuro
        future_mask = forecast['ds'].dt.date > last_date
        future_df = forecast[future_mask]
        
        forecast_list = []
        for _, row in future_df.iterrows():
            forecast_list.append({
                "date": row['ds'].strftime("%Y-%m-%d"),
                "value": round(row['yhat'], 2),
                "lower": round(row['yhat_lower'], 2),
                "upper": round(row['yhat_upper'], 2),
                "type": "forecast"
            })
        
        return forecast_list, future_df, "prophet"
        
    except Exception as e:
        print(f"[Forecasting] Prophet failed: {e}")
        return None


def generate_february_forecast(session: Session) -> dict:
    """
    Gera previsão de vendas para Fevereiro/2026.
    
    Tenta usar Prophet primeiro.
    Se falhar (ImportError ou Runtime), usa fallback naive.
    
    Returns:
        dict com history, forecast, summary e method
    """
    
    # 1. Buscar dados históricos
    query = select(Sale.issue_date, Sale.total_value).order_by(Sale.issue_date)
    results = session.exec(query).all()
    
    if not results:
        return {
            "error": "Sem dados suficientes para previsão",
            "history": [],
            "forecast": [],
            "summary": None,
            "method": "none"
        }
    
    # 2. Preparar DataFrame
    data = [{"ds": r.issue_date, "y": r.total_value} for r in results]
    df = pd.DataFrame(data)
    df['ds'] = pd.to_datetime(df['ds'])
    
    # Agrupar por dia
    df_grouped = df.groupby('ds', as_index=False)['y'].sum()
    
    if len(df_grouped) < 5:
        return {
            "error": "Dados insuficientes. Necessário pelo menos 5 dias de vendas.",
            "history": df_grouped.to_dict(orient="records"),
            "forecast": [],
            "summary": None,
            "method": "insufficient_data"
        }
    
    # 3. Determinar datas
    last_date = df_grouped['ds'].max()
    if isinstance(last_date, pd.Timestamp):
        last_date = last_date.date()
    elif isinstance(last_date, str):
        last_date = datetime.strptime(last_date, "%Y-%m-%d").date()
    
    target_date = date(2026, 2, 28)
    
    # 4. Histórico Real
    history_list = []
    for _, row in df_grouped.iterrows():
        ds = row['ds']
        if isinstance(ds, pd.Timestamp):
            ds_str = ds.strftime("%Y-%m-%d")
        else:
            ds_str = str(ds)
        history_list.append({
            "date": ds_str,
            "value": round(row['y'], 2),
            "type": "real"
        })
    
    # 5. Tentar Prophet primeiro
    forecast_list = []
    future_df = None
    method = "naive_weighted_average"
    
    if PROPHET_AVAILABLE:
        prophet_result = generate_prophet_forecast(df_grouped.copy(), last_date, target_date)
        if prophet_result is not None:
            forecast_list, future_df, method = prophet_result
    
    # 6. Fallback para Naive se Prophet não disponível ou falhou
    if not forecast_list:
        forecast_list, method = calculate_naive_forecast(df_grouped.copy(), last_date, target_date)
    
    # 7. Resumo - Total Projetado para Fevereiro
    start_feb = pd.Timestamp("2026-02-01").date()
    end_feb = pd.Timestamp("2026-02-28").date()
    
    # Realizado em Fev (histórico)
    realized_feb = df_grouped[
        (df_grouped['ds'].dt.date >= start_feb) & 
        (df_grouped['ds'].dt.date <= last_date)
    ]['y'].sum()
    
    # Previsão para o resto de Fev
    predicted_remainder = sum(
        item['value'] for item in forecast_list 
        if start_feb <= datetime.strptime(item['date'], "%Y-%m-%d").date() <= end_feb
    )
    
    total_projected = realized_feb + predicted_remainder
    
    # 8. Meta (Hardcoded para teste ou vindo de algum lugar)
    target_feb = 100000.0 # Meta de 100k para Fev
    
    # 9. Gerar Insights
    insights = generate_sales_insights(last_date, total_projected, target_feb)
    
    return {
        "history": history_list,
        "forecast": forecast_list,
        "summary": {
            "current_date": last_date.strftime("%Y-%m-%d"),
            "realized_feb": round(float(realized_feb), 2),
            "predicted_remainder": round(float(predicted_remainder), 2),
            "month_total_projected": round(float(total_projected), 2),
            "target_month": target_feb
        },
        "insights": insights,
        "method": method  # "prophet" ou "naive_weighted_average"
    }
