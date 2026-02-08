"""
Sales Forecasting Module with Prophet + Naive Fallback

This module provides sales forecasting using Facebook Prophet when available,
with an automatic fallback to a weighted moving average method when Prophet
is not installed or fails at runtime.
"""

from datetime import date, datetime, timedelta

import numpy as np
import pandas as pd
from sqlmodel import Session, select

from app.modules.sales.insights_service import generate_sales_insights
from app.modules.sales.models import Sale

# --- Flag para disponibilidade do Prophet ---
PROPHET_AVAILABLE = False
try:
    from prophet import Prophet

    PROPHET_AVAILABLE = True
except ImportError:
    pass



def calculate_naive_forecast(df, last_date, target_date, start_date=None):
    """
    Fallback simples: Média ponderada dos últimos 30 dias com ajuste sazonal semanal.
    Se start_date for fornecido, gera previsão desde essa data até target_date.
    Caso contrário, gera apenas para o futuro (last_date + 1 até target_date).
    """
    # Garantir que ds é datetime
    df = df.copy()
    df["ds"] = pd.to_datetime(df["ds"])

    # 1. Calcular média móvel ponderada recente (últimos 30 dias)
    recent_data = df.tail(30).copy()
    if recent_data.empty:
        daily_avg = 0
    else:
        # Pesos exponenciais para dar mais importância aos dados recentes
        weights = np.exp(np.linspace(0, 2, len(recent_data)))
        weights = weights / weights.sum()
        daily_avg = np.average(recent_data["y"].values, weights=weights)

    # 2. Detectar padrão semanal (opcional, para refinamento)
    df["weekday"] = df["ds"].dt.dayofweek
    weekday_factors = df.groupby("weekday")["y"].mean() / df["y"].mean()
    weekday_factors = weekday_factors.fillna(1.0)

    # 3. Gerar previsão
    # Se start_date não fornecido, começa do dia seguinte ao último dado real
    prediction_start = start_date if start_date else (last_date + timedelta(days=1))
    
    days_to_predict = (target_date - prediction_start).days + 1
    if days_to_predict <= 0:
        return [], "naive_weighted_average"

    forecast_list = []

    for i in range(days_to_predict):
        future_date = prediction_start + timedelta(days=i)
        weekday = future_date.weekday()

        # Aplicar fator de sazonalidade semanal
        weekday_factor = weekday_factors.get(weekday, 1.0)

        # Previsão conservadora (95% da média ajustada)
        predicted_value = daily_avg * weekday_factor * 0.95

        # Intervalo de confiança naive (±25% como proxy)
        lower = predicted_value * 0.75
        upper = predicted_value * 1.25

        forecast_list.append(
            {
                "date": future_date.strftime("%Y-%m-%d"),
                "value": round(predicted_value, 2),
                "lower": round(lower, 2),
                "upper": round(upper, 2),
                "type": "forecast",
            }
        )

    return forecast_list, "naive_weighted_average"


def generate_prophet_forecast(
    df_grouped: pd.DataFrame, last_date: date, target_date: date
) -> tuple:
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
            weekly_seasonality=True,  # Importante para varejo
            daily_seasonality=False,
            interval_width=0.95,
        )

        try:
            m.add_country_holidays(country_name="BR")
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
        future_mask = forecast["ds"].dt.date > last_date
        future_df = forecast[future_mask]

        forecast_list = []
        for _, row in future_df.iterrows():
            forecast_list.append(
                {
                    "date": row["ds"].strftime("%Y-%m-%d"),
                    "value": round(row["yhat"], 2),
                    "lower": round(row["yhat_lower"], 2),
                    "upper": round(row["yhat_upper"], 2),
                    "type": "forecast",
                }
            )

        return forecast_list, future_df, "prophet"

    except Exception as e:
        print(f"[Forecasting] Prophet failed: {e}")
        return None


def generate_current_month_forecast(session: Session) -> dict:
    """
    Gera previsão de vendas para o mês atual.

    Tenta usar Prophet primeiro.
    Se falhar (ImportError ou Runtime), usa fallback naive.
    
    NOTA: Agora lê diretamente do ERP via Polars para dados sempre atualizados.

    Returns:
        dict com history, forecast, summary e method
    """
    from app.modules.sales.integrations.erp_repository import get_daily_sales_for_forecast
    
    today = date.today()
    start_month = today.replace(day=1)
    
    # Calculate end of current month
    if start_month.month == 12:
        next_month = start_month.replace(year=start_month.year + 1, month=1, day=1)
    else:
        next_month = start_month.replace(month=start_month.month + 1, day=1)
    end_month = next_month - timedelta(days=1)
    
    target_date = end_month

    # 1. Buscar dados históricos DIRETO DO ERP (Polars)
    df_polars = get_daily_sales_for_forecast()
    
    if df_polars.is_empty():
        return {
            "error": "Sem dados suficientes para previsão",
            "history": [],
            "forecast": [],
            "summary": None,
            "method": "none",
        }

    # 2. Converter Polars -> Pandas para Prophet
    df = df_polars.to_pandas()
    df.columns = ["ds", "y"]  # Renomear para formato Prophet
    df["ds"] = pd.to_datetime(df["ds"])

    # Já vem agrupado por dia do ERP
    df_grouped = df

    if len(df_grouped) < 5:
        return {
            "error": "Dados insuficientes. Necessário pelo menos 5 dias de vendas.",
            "history": df_grouped.to_dict(orient="records"),
            "forecast": [],
            "summary": None,
            "method": "insufficient_data",
        }

    # 3. Determinar datas
    last_date = df_grouped["ds"].max()
    if isinstance(last_date, pd.Timestamp):
        last_date = last_date.date()
    elif isinstance(last_date, str):
        last_date = datetime.strptime(last_date, "%Y-%m-%d").date()

    # 4. Histórico Real
    history_list = []
    for _, row in df_grouped.iterrows():
        ds = row["ds"]
        if isinstance(ds, pd.Timestamp):
            ds_str = ds.strftime("%Y-%m-%d")
        else:
            ds_str = str(ds)
        history_list.append(
            {"date": ds_str, "value": round(row["y"], 2), "type": "real"}
        )

    # 5. Tentar Prophet primeiro
    forecast_list = []
    future_df = None
    method = "naive_weighted_average"

    if PROPHET_AVAILABLE:
        prophet_result = generate_prophet_forecast(
            df_grouped.copy(), last_date, target_date
        )
        if prophet_result is not None:
            forecast_list, future_df, method = prophet_result

    # 6. Fallback para Naive se Prophet não disponível ou falhou
    if not forecast_list:
        forecast_list, method = calculate_naive_forecast(
            df_grouped.copy(), last_date, target_date, start_date=start_month
        )

    # 7. Resumo - Total Projetado para o Mês Atual
    
    # Realizado no Mês Atual (histórico)
    realized_month = df_grouped[
        (df_grouped["ds"].dt.date >= start_month)
        & (df_grouped["ds"].dt.date <= last_date)
    ]["y"].sum()

    # Previsão para o resto do Mês
    predicted_remainder = sum(
        item["value"]
        for item in forecast_list
        if start_month <= datetime.strptime(item["date"], "%Y-%m-%d").date() <= end_month
    )

    total_projected = realized_month + predicted_remainder

    # 8. Meta (Hardcoded para teste ou vindo de algum lugar)
    target_month = 100000.0  # Meta de 100k

    # 9. Gerar Insights
    insights = generate_sales_insights(last_date, total_projected, target_month)

    return {
        "history": history_list,
        "forecast": forecast_list,
        "summary": {
            "current_date": last_date.strftime("%Y-%m-%d"),
            "realized_month": round(float(realized_month), 2),
            "predicted_remainder": round(float(predicted_remainder), 2),
            "month_total_projected": round(float(total_projected), 2),
            "target_month": target_month,
        },
        "insights": insights,
        "method": method,  # "prophet" ou "naive_weighted_average"
    }
