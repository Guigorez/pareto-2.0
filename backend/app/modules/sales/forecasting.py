"""
Sales Forecasting Module using Holt-Winters (Pure Python/Numpy)
Fallback to Naive if data is insufficient.
"""

from datetime import date, datetime, timedelta
from typing import Any, cast, Optional
import pandas as pd
from sqlmodel import Session

from app.core.forecasting.engine import HoltWinters
from app.modules.sales.insights_service import generate_sales_insights



from sqlalchemy import Table
from sqlalchemy.ext.asyncio import AsyncSession


def calculate_accuracy(actual: Optional[float], predicted: float) -> Optional[float]:
    """
    Calculate accuracy percentage between actual and predicted values.
    Formula: max(0, 100 - abs((actual - predicted) / predicted) * 100)
    Returns None if actual is None or predicted is 0.
    """
    if actual is None or predicted == 0:
        return None
    error_pct = abs((actual - predicted) / predicted) * 100
    accuracy = max(0, 100 - error_pct)
    return round(accuracy, 2)


async def save_or_update_forecast_snapshots(
    session: AsyncSession,
    forecast_points: list[dict],
    month_start: date,
    actuals_map: dict[str, dict]
) -> None:
    """
    Save or update forecast snapshots in the database.
    If snapshot exists, update with actual values and calculate accuracy.
    """
    from sqlmodel import select
    from app.modules.sales.models import ForecastSnapshot

    for point in forecast_points:
        target_date = date.fromisoformat(point["date"])

        # Check if snapshot already exists
        stmt = select(ForecastSnapshot).where(
            ForecastSnapshot.target_date == target_date
        )
        result = await session.execute(stmt)
        existing = result.scalars().first()

        # Get actual values if available
        actuals = actuals_map.get(point["date"], {})
        actual_revenue = actuals.get("revenue")
        actual_items = actuals.get("items")

        # Calculate accuracy if we have actuals
        revenue_accuracy = calculate_accuracy(actual_revenue, point["value"])
        items_accuracy = calculate_accuracy(actual_items, point["items"])

        if existing:
            # Update existing snapshot with new predictions and actuals
            existing.predicted_revenue = point["value"]
            existing.predicted_orders = point["orders"]
            existing.predicted_items = point["items"]
            existing.generated_at = datetime.utcnow()
            if actual_revenue is not None:
                existing.actual_revenue = actual_revenue
            if actual_items is not None:
                existing.actual_items = actual_items
            if revenue_accuracy is not None:
                existing.revenue_accuracy_pct = revenue_accuracy
            if items_accuracy is not None:
                existing.items_accuracy_pct = items_accuracy
        else:
            # Create new snapshot
            snapshot = ForecastSnapshot(
                target_date=target_date,
                month_ref=month_start,
                predicted_revenue=point["value"],
                predicted_orders=point["orders"],
                predicted_items=point["items"],
                actual_revenue=actual_revenue,
                actual_items=actual_items,
                revenue_accuracy_pct=revenue_accuracy,
                items_accuracy_pct=items_accuracy,
            )
            session.add(snapshot)



async def get_forecast_accuracy_summary(
    session: AsyncSession,
    month_start: date
) -> dict:
    """
    Calculate accuracy summary for the current month based on stored snapshots.
    """
    from sqlmodel import select, func
    from app.modules.sales.models import ForecastSnapshot

    # Get all snapshots for this month that have actuals
    stmt = select(ForecastSnapshot).where(
        ForecastSnapshot.month_ref == month_start,
        ForecastSnapshot.actual_revenue.is_not(None)
    )
    result = await session.execute(stmt)
    snapshots = result.scalars().all()

    if not snapshots:
        return {
            "revenue_accuracy_pct": None,
            "items_accuracy_pct": None,
            "days_evaluated": 0,
            "message": "Nenhum dado real disponível para comparação"
        }

    # Calculate average accuracies
    revenue_accuracies = [s.revenue_accuracy_pct for s in snapshots if s.revenue_accuracy_pct is not None]
    items_accuracies = [s.items_accuracy_pct for s in snapshots if s.items_accuracy_pct is not None]

    avg_revenue_accuracy = round(sum(revenue_accuracies) / len(revenue_accuracies), 2) if revenue_accuracies else None
    avg_items_accuracy = round(sum(items_accuracies) / len(items_accuracies), 2) if items_accuracies else None

    return {
        "revenue_accuracy_pct": avg_revenue_accuracy,
        "items_accuracy_pct": avg_items_accuracy,
        "days_evaluated": len(snapshots),
        "message": None
    }


async def generate_current_month_forecast_v2(session: AsyncSession) -> dict:
    """
    Gera previsão de vendas (Faturamento e Pedidos) para o mês atual usando Holt-Winters.
    Usa dados locais (DailySummary) via AsyncSession.

    NOVO: Gera previsão desde o dia 1 do mês e persiste snapshots para auditoria.

    Returns:
        dict com history, forecast, summary, accuracy e method
    """
    from sqlmodel import select
    from app.modules.sales.models import DailySummary, SmartGoal, ForecastSnapshot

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
        await session.flush()
        await session.refresh(goal)

    target_revenue = goal.target_revenue
    target_orders = goal.target_orders
    target_items = goal.target_items

    # 2. Buscar Histórico Local (Via Tabela de Vendas - Mais robusto que DailySummary se sync falhar)
    # Agrega vendas por dia diretamente do banco local
    from sqlalchemy import func
    from app.modules.sales.models import Sale
    sales_table = cast(Table, getattr(cast(Any, Sale), "__table__"))

    statement = (
        select(
            sales_table.c.issue_date,
            func.sum(sales_table.c.total_value).label("total_revenue"),
            func.count(sales_table.c.id).label("total_orders"),
            func.sum(sales_table.c.items_count).label("items_sold"),
        )
        .group_by(sales_table.c.issue_date)
        .order_by(sales_table.c.issue_date)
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
        {
            "ds": row[0],
            "y": float(row[1] or 0),
            "orders": int(row[2] or 0),
            "items": int(row[3] or 0),
        }
        for row in rows
    ]
    df = pd.DataFrame(data)
    df["ds"] = pd.to_datetime(df["ds"]).dt.normalize()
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
    date_range = pd.date_range(start=df["ds"].min(), end=df["ds"].max(), freq="D")
    all_dates = list(date_range)
    df_set = df.set_index("ds")
    df_full = df_set.reindex(all_dates, fill_value=0).reset_index()
    df_full.columns = ["ds", "y", "orders", "items"]

    # IMPORTANTE: Filtrar o dia de hoje se for parcial para não distorcer a tendência
    # Mantemos no df_full para o resumo (realizado), mas criamos uma série limpa para o sync
    df_train = df_full[df_full["ds"].dt.date < today].copy()

    if len(df_train) < 14:
         # Fallback se não houver 2 semanas de dados completos
         df_train = df_full.copy()

    revenue_series = df_train["y"].tolist()
    orders_series = df_train["orders"].tolist()
    items_series = df_train["items"].tolist()
    last_train_date = cast(date, df_train["ds"].max().date())
    last_actual_date = cast(date, df_full["ds"].max().date())

    # NOVO: Prever desde o dia 1 do mês até o fim do mês
    # Isso permite auditoria comparando previsão vs realizado em todos os dias
    first_month_day = start_month

    # Determinar quantos dias prever (desde o dia 1 até o fim do mês)
    days_to_predict = (target_date - first_month_day).days + 1

    forecast_list = []
    method = "holt_winters_numpy"

    predicted_revenue_remainder = 0.0
    predicted_orders_remainder = 0
    predicted_items_remainder = 0

    # Criar mapa de valores reais para auditoria
    actuals_map = {}
    for _, row in df_full.iterrows():
        row_date = row["ds"].date()
        if start_month <= row_date <= end_month:
            actuals_map[row_date.strftime("%Y-%m-%d")] = {
                "revenue": float(row["y"]),
                "orders": int(row["orders"]),
                "items": int(row["items"]),
            }

    if days_to_predict > 0:
        # --- Previsão de Faturamento ---
        hw_rev = HoltWinters(seasonal_periods=7)
        res_rev = hw_rev.fit_predict(revenue_series, days_to_predict, first_month_day)

        # --- Previsão de Pedidos ---
        hw_ord = HoltWinters(seasonal_periods=7)
        res_ord = hw_ord.fit_predict(orders_series, days_to_predict, first_month_day)

        # --- Previsão de Itens ---
        hw_items = HoltWinters(seasonal_periods=7)
        res_items = hw_items.fit_predict(items_series, days_to_predict, first_month_day)

        for dt, val, val_ord, val_items in zip(res_rev.dates, res_rev.values, res_ord.values, res_items.values):
            rev_val = max(0.0, round(val, 2))
            ord_val = max(0, int(round(val_ord)))
            items_val = max(0, int(round(val_items)))

            date_str = dt.strftime("%Y-%m-%d")

            # Verificar se temos valor real para este dia
            has_actual = date_str in actuals_map
            actual_revenue = actuals_map.get(date_str, {}).get("revenue") if has_actual else None
            actual_items = actuals_map.get(date_str, {}).get("items") if has_actual else None

            forecast_list.append({
                "date": date_str,
                "value": rev_val,
                "orders": ord_val,
                "items": items_val,
                "type": "forecast",
                "has_actual": has_actual,
                "actual_revenue": actual_revenue,
                "actual_items": actual_items,
            })

            # Contabilizar remainder apenas para dias futuros (sem valor real)
            if not has_actual and start_month <= dt <= end_month:
                predicted_revenue_remainder += rev_val
                predicted_orders_remainder += ord_val
                predicted_items_remainder += items_val

        method = res_rev.method

    # Salvar/atualizar snapshots no banco
    await save_or_update_forecast_snapshots(session, forecast_list, start_month, actuals_map)

    # 5. Formatar Histórico (últimos 90 dias para contexto)
    history_df = df_full.tail(90)
    history_list = []
    for _, row in history_df.iterrows():
        raw_date = cast(Any, row["ds"])
        if hasattr(raw_date, "to_pydatetime"):
            row_date = cast(Any, raw_date.to_pydatetime()).date()
        elif hasattr(raw_date, "date"):
            row_date = cast(Any, raw_date).date()
        else:
            row_date = raw_date
        history_list.append({
            "date": cast(date, cast(Any, row_date)).strftime("%Y-%m-%d"),
            "value": round(float(cast(Any, row["y"])), 2),
            "orders": int(cast(Any, row["orders"])),
            "items": int(cast(Any, row["items"])),
            "type": "real"
        })

    # 6. Resumo
    realized_mask = (df_full["ds"].dt.date >= start_month) & (df_full["ds"].dt.date <= last_actual_date)
    realized_revenue = float(cast(Any, df_full[realized_mask]["y"].sum()))
    realized_orders = int(cast(Any, df_full[realized_mask]["orders"].sum()))
    realized_items = int(cast(Any, df_full[realized_mask]["items"].sum()))

    total_projected_revenue = realized_revenue + predicted_revenue_remainder
    total_projected_orders = realized_orders + predicted_orders_remainder
    total_projected_items = realized_items + predicted_items_remainder

    # 7. Insights (apenas 3: Dia Forte, WoW, Ticket Medio)
    from app.modules.sales.insights_service import generate_sales_insights
    insights = generate_sales_insights(history_df=df_full)

    # 8. Benchmark do mês atual (melhor mês correspondente no histórico)
    current_year = today.year
    current_month = today.month
    df_full["year"] = df_full["ds"].dt.year
    df_full["month"] = df_full["ds"].dt.month
    month_mask = df_full["month"] == current_month
    month_history = df_full[month_mask & (df_full["year"] < current_year)]
    best_month_revenue = float(cast(Any, month_history.groupby("year")["y"].sum().max())) if not month_history.empty else 0.0
    best_month_year = int(cast(Any, month_history.groupby("year")["y"].sum().idxmax())) if not month_history.empty else None

    # Nome do mês em português
    month_names = {
        1: "Janeiro", 2: "Fevereiro", 3: "Março", 4: "Abril",
        5: "Maio", 6: "Junho", 7: "Julho", 8: "Agosto",
        9: "Setembro", 10: "Outubro", 11: "Novembro", 12: "Dezembro"
    }
    month_name = month_names.get(current_month, "")

    # Dias restantes no mês (corridos)
    days_remaining = (target_date - today).days

    # Target items remainder (quanto falta de itens segundo o modelo)
    target_items_remainder = predicted_items_remainder

    # 9. Calcular precisão (accuracy)
    accuracy_summary = await get_forecast_accuracy_summary(session, start_month)

    return {
        "history": history_list,
        "forecast": forecast_list,
        "summary": {
            "current_date": last_actual_date.strftime("%Y-%m-%d"),

            "realized_revenue": round(float(realized_revenue), 2),
            "realized_orders": int(realized_orders),
            "realized_items": int(realized_items),

            "predicted_revenue_remainder": round(float(predicted_revenue_remainder), 2),
            "predicted_orders_remainder": int(predicted_orders_remainder),
            "predicted_items_remainder": int(predicted_items_remainder),

            "projected_revenue": round(float(total_projected_revenue), 2),
            "projected_orders": int(total_projected_orders),
            "projected_items": int(total_projected_items),

            "target_revenue": target_revenue,
            "target_orders": target_orders,
            "target_items": target_items,

            # Benchmark dinâmico do mês
            "month_name": month_name,
            "days_remaining": days_remaining,
            "best_month_revenue": round(float(best_month_revenue), 2),
            "best_month_year": best_month_year,

            # NOVO: Target items remainder
            "target_items_remainder": round(float(target_items_remainder), 2),

            # NOVO: Accuracy metrics
            "accuracy": accuracy_summary,
        },
        "insights": insights,
        "method": method,
    }
