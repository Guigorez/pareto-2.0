"""
Forecasting Service — Demand Prediction Engine
================================================
Uses Holt-Winters Exponential Smoothing (ETS) from statsmodels.
No Prophet, no C++ compiler, no GPU needed. Pure pip install.

Pipeline:
1. Load + aggregate sales per SKU/day from local SQLite
2. Fit ETS model (adaptive based on data length)
3. Generate 30/60/90 day forecast with confidence intervals
4. Calculate stockout date from current inventory
5. Return structured forecast + stockout + AI interpretation
"""

from __future__ import annotations

import json
import logging
import os
from datetime import date, timedelta
from typing import Optional

import httpx
import numpy as np
import pandas as pd
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings

logger = logging.getLogger(__name__)

GEMINI_FLASH_URL = (
    "https://generativelanguage.googleapis.com/v1beta/models/"
    "gemini-2.5-flash:generateContent?key={api_key}"
)


# ---------------------------------------------------------------------------
# 1. Data Pipeline — Aggregate sales per SKU/day
# ---------------------------------------------------------------------------

async def _get_sku_sales_series(sku: str, db: AsyncSession) -> pd.Series:
    """
    Extract daily sales quantity for a given SKU from the `sales` table.
    Sales items are stored as JSON in the `items` column.
    Returns a pandas Series indexed by date (daily), filled with 0 for missing days.
    """
    clean_sku = sku.strip()
    
    # 1. Look up material_id for this SKU in inventory
    inv_query = text("SELECT material_id FROM inventory WHERE TRIM(sku) = :sku LIMIT 1")
    inv_res = await db.execute(inv_query, {"sku": clean_sku})
    inv_row = inv_res.fetchone()
    material_id = inv_row[0] if inv_row else None

    # Pull all sales that contain this SKU in their items JSON (or the material_id)
    # Using LIKE is a fast filter, then we do exact match in Python
    query = text("""
        SELECT issue_date, items
        FROM sales
        WHERE items LIKE :sku_pattern
           OR ( :mat_id IS NOT NULL AND (items LIKE :mat_pat1 OR items LIKE :mat_pat2) )
        ORDER BY issue_date ASC
    """)
    result = await db.execute(query, {
        "sku_pattern": f"%{clean_sku}%",
        "mat_id": material_id,
        "mat_pat1": f'%\"code\": {material_id},%',
        "mat_pat2": f'%\"code\":{material_id},%'
    })
    rows = result.fetchall()

    if not rows:
        return pd.Series(dtype=float)

    daily: dict[date, float] = {}

    for row in rows:
        sale_date = row[0]
        try:
            items = json.loads(row[1]) if isinstance(row[1], str) else row[1]
        except Exception:
            continue

        for item in items:
            item_sku = str(
                item.get("sku") or item.get("SKU") or
                item.get("product_code") or item.get("Referencia", "")
            ).strip()
            item_code = item.get("code")

            match_sku = clean_sku.lower() in item_sku.lower() if item_sku else False
            match_code = (item_code == material_id) if material_id else False

            if not match_sku and not match_code:
                continue
                
            qty = float(item.get("quantity", 0) or item.get("Quantidade", 0) or 0)
            if isinstance(sale_date, str):
                sale_date = date.fromisoformat(sale_date)
            daily[sale_date] = daily.get(sale_date, 0.0) + qty

    if not daily:
        return pd.Series(dtype=float)

    # Build continuous daily series (fill 0 for days without sales)
    min_date = min(daily.keys())
    max_date = max(daily.keys())
    idx = pd.date_range(start=str(min_date), end=str(max_date), freq="D")
    series = pd.Series(daily).reindex(idx, fill_value=0.0)
    series.index = pd.DatetimeIndex(series.index)
    return series


async def _get_current_stock(sku: str, db: AsyncSession) -> tuple[float, str]:
    """Get current inventory quantity and product name for a SKU."""
    result = await db.execute(
        text("SELECT quantity, product_name FROM inventory WHERE TRIM(LOWER(sku)) = TRIM(LOWER(:sku)) LIMIT 1"),
        {"sku": sku},
    )
    row = result.fetchone()
    if row:
        return float(row[0]), row[1] or ""
    return 0.0, ""


async def _list_skus_with_sales(db: AsyncSession, limit: int = 200) -> list[str]:
    """Return list of distinct SKUs that appear in sales items."""
    # We do a pragmatic approach: look at recent GoalProduct entries + inventory
    result = await db.execute(text("""
        SELECT DISTINCT sku FROM inventory
        WHERE sku IS NOT NULL AND sku != ''
        LIMIT :limit
    """), {"limit": limit})
    return [r[0] for r in result.fetchall()]


# ---------------------------------------------------------------------------
# 2. Forecasting Model — Adaptive Holt-Winters
# ---------------------------------------------------------------------------

def _fit_forecast(series: pd.Series, horizon: int = 90) -> dict:
    """
    Fit the best ETS model based on available data length.

    Decision tree:
    - > 365 days  → Holt-Winters additive (trend + weekly seasonality)
    - 90-365 days → Double Exponential Smoothing (trend, no seasonality)
    - 30-90 days  → Simple Exponential Smoothing
    - < 30 days   → Naive (mean of last 30)

    Returns dict with keys: predictions, lower_80, upper_80, mape, model_type
    """
    from statsmodels.tsa.holtwinters import ExponentialSmoothing

    n = len(series)
    daily_mean = float(series.mean()) if n > 0 else 0.0

    # Outlier removal via IQR before fitting
    q1, q3 = series.quantile(0.25), series.quantile(0.75)
    iqr = q3 - q1
    series_clean = series.clip(lower=max(0, q1 - 1.5 * iqr), upper=q3 + 1.5 * iqr)

    # Hold-out last 30 days for MAPE calculation
    if n > 60:
        train, test = series_clean.iloc[:-30], series_clean.iloc[-30:]
    else:
        train, test = series_clean, series_clean

    predictions = []
    lower_80    = []
    upper_80    = []
    model_type  = "naive"
    mape         = None
    residual_std = float(series_clean.std()) if n > 1 else daily_mean * 0.2

    try:
        if n >= 365:
            model = ExponentialSmoothing(
                train,
                trend="add",
                seasonal="add",
                seasonal_periods=7,
                damped_trend=True,
            ).fit(optimized=True, remove_bias=True)
            model_type = "holt_winters_seasonal"

        elif n >= 90:
            model = ExponentialSmoothing(
                train,
                trend="add",
                seasonal=None,
                damped_trend=True,
            ).fit(optimized=True, remove_bias=True)
            model_type = "double_exponential"

        elif n >= 30:
            model = ExponentialSmoothing(
                train,
                trend=None,
                seasonal=None,
            ).fit(optimized=True, remove_bias=True)
            model_type = "simple_exponential"

        else:
            # Naive: constant at recent mean
            mean_val = float(series_clean.tail(min(n, 14)).mean())
            predictions = [max(0.0, mean_val)] * horizon
            std = float(series_clean.std()) if n > 1 else mean_val * 0.2
            lower_80 = [max(0.0, p - 1.28 * std) for p in predictions]
            upper_80 = [p + 1.28 * std for p in predictions]
            return {
                "predictions": predictions,
                "lower_80": lower_80,
                "upper_80": upper_80,
                "mape": None,
                "model_type": "naive_mean",
                "data_points": n,
            }

        # Generate forecast
        forecast = model.forecast(horizon)
        predictions = [max(0.0, float(v)) for v in forecast]

        # Confidence interval: use residual std from training
        if len(model.fittedvalues) > 0:
            residuals = train - model.fittedvalues
            residual_std = float(residuals.std())

        z80 = 1.28  # 80% CI z-score
        lower_80 = [max(0.0, p - z80 * residual_std) for p in predictions]
        upper_80 = [p + z80 * residual_std for p in predictions]

        # MAPE on hold-out (if we had a test set)
        if n > 60 and len(test) > 0:
            test_forecast = model.forecast(len(test))
            actual   = test.values
            forecast_vals = test_forecast.values
            nonzero = actual != 0
            if nonzero.any():
                mape = float(
                    np.abs((actual[nonzero] - forecast_vals[nonzero]) / actual[nonzero]).mean() * 100
                )

    except Exception as e:
        logger.warning(f"[Forecast] Model fit failed: {e}. Falling back to naive.")
        mean_val = float(series_clean.tail(14).mean()) if n > 0 else 0.0
        predictions = [max(0.0, mean_val)] * horizon
        std = float(series_clean.std()) if n > 1 else mean_val * 0.2
        lower_80 = [max(0.0, p - 1.28 * std) for p in predictions]
        upper_80 = [p + 1.28 * std for p in predictions]
        model_type = "naive_fallback"

    return {
        "predictions": predictions,
        "lower_80": lower_80,
        "upper_80": upper_80,
        "mape": mape,
        "model_type": model_type,
        "data_points": n,
    }


# ---------------------------------------------------------------------------
# 3. Stockout Calculation
# ---------------------------------------------------------------------------

def _calculate_stockout(predictions_30d: list[float], current_stock: float) -> dict:
    """
    Walk the 30-day forecasted consumption and detect when stock hits 0.
    Returns days_until_stockout and stockout_date.
    """
    cumulative = 0.0
    today = date.today()

    for i, qty in enumerate(predictions_30d):
        cumulative += qty
        if cumulative >= current_stock:
            stockout_date = today + timedelta(days=i + 1)
            return {
                "days_until_stockout": i + 1,
                "stockout_date": stockout_date.isoformat(),
                "risk_level": "critical" if (i + 1) <= 14 else "warning",
            }

    return {
        "days_until_stockout": None,
        "stockout_date": None,
        "risk_level": "safe",
    }


# ---------------------------------------------------------------------------
# 4. Gemini Interpretation
# ---------------------------------------------------------------------------

async def _interpret_forecast(
    sku: str,
    current_stock: float,
    forecast_30d_total: float,
    stockout: dict,
    mape: Optional[float],
    model_type: str,
) -> str:
    """Generate a Portuguese summary of the forecast using Gemini Flash."""
    if not settings.GEMINI_API_KEY:
        return "Configure GEMINI_API_KEY para obter interpretação AI do forecast."

    risk = stockout.get("risk_level", "safe")
    days = stockout.get("days_until_stockout")

    prompt = f"""
Você é um analista de estoque para um importador brasileiro. Resuma o forecast em 2-3 frases curtas e diretas, em português.

SKU: {sku}
Estoque atual: {current_stock:.0f} unidades
Previsão de vendas (30 dias): {forecast_30d_total:.0f} unidades
Situação: {"⚠️ STOCKOUT PREVISTO em " + str(days) + " dias" if days else "✅ Estoque suficiente por 30+ dias"}
Precisão do modelo: {"MAPE " + f"{mape:.1f}%" if mape is not None else "Modelo naive (poucos dados)"}

Seja direto. Se houver risco, diga quando reabastecer e quanto comprar aproximadamente.
Não use markdown, não use bullet points. Máximo 3 frases.
"""

    url = GEMINI_FLASH_URL.format(api_key=settings.GEMINI_API_KEY)
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": 0.2, "maxOutputTokens": 256},
    }

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(url, json=payload)
            resp.raise_for_status()
            return resp.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
    except Exception as e:
        logger.warning(f"[Forecast] Gemini interpretation failed: {e}")
        if days:
            return f"Risco de stockout em {days} dias. Recomendo reabastecer {sku} com urgência."
        return f"Estoque de {sku} suficiente para os próximos 30 dias com base no histórico de vendas."


# ---------------------------------------------------------------------------
# 5. Main Entry Point
# ---------------------------------------------------------------------------

async def get_sku_forecast(sku: str, db: AsyncSession) -> dict:
    """
    Full forecast pipeline for a single SKU.
    Returns all data needed for the frontend chart and cards.
    """
    # Load data
    series = await _get_sku_sales_series(sku, db)
    current_stock, product_name = await _get_current_stock(sku, db)

    if series.empty:
        return {
            "sku": sku,
            "product_name": product_name,
            "error": "no_data",
            "message": f"Nenhuma venda encontrada para o SKU '{sku}'.",
            "current_stock": current_stock,
        }

    # Generate forecast for 90 days (we'll slice for 30/60 from this)
    HORIZON = 90
    result = _fit_forecast(series, horizon=HORIZON)

    predictions = result["predictions"]
    lower_80    = result["lower_80"]
    upper_80    = result["upper_80"]

    today = date.today()
    forecast_dates = [(today + timedelta(days=i + 1)).isoformat() for i in range(HORIZON)]

    # Historical data: last 90 days for the chart
    hist_90 = series.tail(90)
    historical = [
        {"date": str(d.date()), "qty": round(float(v), 1)}
        for d, v in zip(hist_90.index, hist_90.values)
    ]

    # Forecast points (30/60/90)
    forecast_points = [
        {
            "date": forecast_dates[i],
            "predicted": round(predictions[i], 1),
            "lower": round(lower_80[i], 1),
            "upper": round(upper_80[i], 1),
        }
        for i in range(HORIZON)
    ]

    # Totals for cards
    total_30 = sum(predictions[:30])
    total_60 = sum(predictions[:60])
    total_90 = sum(predictions)

    # Stockout calculation (using 30-day forecast)
    stockout = _calculate_stockout(predictions[:30], current_stock)

    # AI interpretation
    interpretation = await _interpret_forecast(
        sku=sku,
        current_stock=current_stock,
        forecast_30d_total=total_30,
        stockout=stockout,
        mape=result["mape"],
        model_type=result["model_type"],
    )

    return {
        "sku": sku,
        "product_name": product_name,
        "current_stock": current_stock,
        "data_points": result["data_points"],
        "model_type": result["model_type"],
        "mape": result["mape"],
        "historical": historical,
        "forecast": forecast_points,
        "totals": {
            "forecast_30d": round(total_30, 0),
            "forecast_60d": round(total_60, 0),
            "forecast_90d": round(total_90, 0),
        },
        "stockout": stockout,
        "interpretation": interpretation,
    }


async def get_top_risk_skus(db: AsyncSession, limit: int = 10) -> list[dict]:
    """
    Calculate stockout risk for all known SKUs.
    Returns top N ordered by urgency (fewest days to stockout first).
    """
    skus = await _list_skus_with_sales(db, limit=100)
    risks = []

    for sku in skus:
        try:
            forecast = await get_sku_forecast(sku, db)
            if "error" in forecast:
                continue
            stockout = forecast.get("stockout", {})
            days = stockout.get("days_until_stockout")
            risks.append({
                "sku": sku,
                "product_name": forecast.get("product_name", ""),
                "current_stock": forecast["current_stock"],
                "forecast_30d": forecast["totals"]["forecast_30d"],
                "days_until_stockout": days,
                "stockout_date": stockout.get("stockout_date"),
                "risk_level": stockout.get("risk_level", "safe"),
                "mape": forecast.get("mape"),
            })
        except Exception as e:
            logger.warning(f"[Forecast] Error for SKU {sku}: {e}")
            continue

    # Sort: critical first, then warnings, then safe; within same risk by days
    def sort_key(r):
        level_order = {"critical": 0, "warning": 1, "safe": 2}
        days = r["days_until_stockout"] or 9999
        return (level_order.get(r["risk_level"], 3), days)

    risks.sort(key=sort_key)
    return risks[:limit]
