import json
from datetime import date, datetime, timedelta
from typing import List, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, Query
from sqlmodel import Session, desc, select

from app.core.database import get_session
from app.modules.sales.analytics_service import AnalyticsService
from app.modules.sales.forecasting import generate_current_month_forecast_v2
from app.modules.sales.models import Sale
from app.modules.sales.schemas import (
    DashboardResponse,
    ElasticityResponse,
    ProductPerformance,
    ProductTrendItem,
    SaleBase,
)
from app.modules.sales.services import SalesAnalyticsService
from app.modules.sales.sync_service import SyncService
from app.modules.sales.goals_service import GoalsService

router = APIRouter()


def get_default_date_range() -> tuple[date, date]:
    """Retorna início e fim do mês atual como padrão."""
    today = date.today()
    first_day = today.replace(day=1)
    # Get last day of month
    if first_day.month == 12:
        next_month = first_day.replace(year=first_day.year + 1, month=1, day=1)
    else:
        next_month = first_day.replace(month=first_day.month + 1, day=1)
    last_day = next_month - timedelta(days=1)
    return first_day, last_day


@router.get("/", response_model=List[SaleBase])
def list_sales_paginated(
    start_date: Optional[date] = Query(None, description="Data inicial (YYYY-MM-DD)"),
    end_date: Optional[date] = Query(None, description="Data final (YYYY-MM-DD)"),
    offset: int = 0,
    limit: int = 50,
    session: Session = Depends(get_session),
):
    """
    Retorna lista de vendas do banco local (Sincronizado).
    Ordenado por data decrescente.
    """
    query = select(Sale).order_by(desc(Sale.issue_date))

    if start_date and end_date:
        query = query.where(Sale.issue_date >= start_date, Sale.issue_date <= end_date)

    sales_local = session.exec(query.offset(offset).limit(limit)).all()

    # Map Local Model to Schema
    # Sale(erp_order_id) -> SaleBase(order_id)
    # Sale(issue_date) -> SaleBase(date)
    # Sale(items) -> needs count
    results = []

    for sale in sales_local:
        # Calculate items count from JSON or default
        items_count = 0
        try:
            if isinstance(sale.items, str):
                items_list = json.loads(sale.items)
                items_count = len(items_list)
            elif isinstance(sale.items, list):
                items_count = len(sale.items)
        except:
            pass

        results.append(
            SaleBase(
                order_id=sale.erp_order_id,
                date=datetime.combine(sale.issue_date, datetime.min.time()),
                channel=sale.channel,
                status=sale.status,
                total_value=sale.total_value,
                items_count=items_count,
            )
        )

    return results


@router.get("/dashboard", response_model=DashboardResponse)
def get_sales_dashboard(
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    session: Session = Depends(get_session),
):
    """
    Retorna KPIs e métricas do Dashboard de Vendas com DADOS REAIS.
    Usa Polars + ConnectorX para leitura ultra-rápida do ERP.
    Se datas não fornecidas, assume últimos 30 dias.
    """
    if not end_date:
        end_date = date.today()
    if not start_date:
        start_date = end_date

    series_start = end_date - timedelta(days=6)

    print(f"[DEBUG] Dashboard called: {start_date} to {end_date}")
    
    try:
        # Polars-powered reads (no session needed)
        # 1. Use Local DB for main sales data (Cached)
        sales_data = AnalyticsService.get_sales_by_period(session, start_date, end_date)
        print(f"[DEBUG] Sales count: {len(sales_data)}")

        # 2. Use Local DB for Series too
        series_sales_data = AnalyticsService.get_sales_by_period(session, series_start, end_date)
        kpi_series = SalesAnalyticsService.build_kpi_series(
            series_sales_data, series_start, end_date
        )
        
        # Use local AnalyticsService for Top Products to get REAL MARGINS
        # (Instead of erp_repository which has placeholders)
        top_products_data = AnalyticsService.get_top_products(
            session=session,
            start_date=start_date, 
            end_date=end_date,
            top_n=10
        )
        
        # Convert list of ProductPerformance objects to list of dicts for get_dashboard_metrics
        top_products_dicts = [p.model_dump() for p in top_products_data]

        result = SalesAnalyticsService.get_dashboard_metrics(
            sales_data, top_products_dicts, kpi_series
        )

        print(f"[DEBUG] Result revenue: {result.kpis.total_revenue}")
        
        return result
    except Exception as e:
        print(f"[ERROR] Dashboard failed: {e}")
        import traceback
        traceback.print_exc()
        raise e



from sqlalchemy.ext.asyncio import AsyncSession
from app.core.database import get_async_session

@router.get("/forecast")
async def get_sales_forecast(session: AsyncSession = Depends(get_async_session)):
    """
    Retorna previsão de vendas usando Holt-Winters (Numpy).
    Async endpoint para acessar banco local corretamente.
    """
    try:
        return await generate_current_month_forecast_v2(session)
    except Exception as e:
        import traceback
        print(f"[FORECAST ERROR] {e}")
        traceback.print_exc()
        raise


@router.get("/forecast/accuracy")
async def get_forecast_accuracy_history(
    limit: int = 30,
    session: AsyncSession = Depends(get_async_session)
):
    """
    Retorna histórico diário de acurácia do forecast (Snapshots).
    """
    from app.modules.sales.models import ForecastSnapshot
    from sqlmodel import select, desc
    
    stmt = select(ForecastSnapshot).where(
        ForecastSnapshot.actual_revenue.is_not(None)
    ).order_by(desc(ForecastSnapshot.target_date)).limit(limit)
    
    result = await session.execute(stmt)
    snapshots = list(result.scalars().all())
    
    # Sort by date ascending for the chart
    snapshots.reverse()
    
    return [
        {
            "date": s.target_date.strftime("%Y-%m-%d"),
            "revenue_accuracy": s.revenue_accuracy_pct,
            "items_accuracy": s.items_accuracy_pct,
            "actual_revenue": s.actual_revenue,
            "predicted_revenue": s.predicted_revenue,
        }
        for s in snapshots
    ]




def _sync_with_new_session(year: int):
    """Helper function that creates its own session for background sync."""
    from app.core.database import get_session
    session_gen = get_session()
    session = next(session_gen)
    try:
        print(f"[SYNC] Starting sync for year {year}...")
        SyncService.sync_historical_sales(session, year)
        print(f"[SYNC] Completed sync for year {year}")
    except Exception as e:
        print(f"[SYNC ERROR] Year {year}: {e}")
        import traceback
        traceback.print_exc()
    finally:
        session_gen.close()


@router.post("/sync/bulk")
async def sync_sales_bulk(
    background_tasks: BackgroundTasks,
    start_year: int = Query(..., description="Ano inicial (ex: 2024)"),
    end_year: int = Query(..., description="Ano final (ex: 2025)"),
):
    """
    Dispara sincronização de vendas em background para múltiplos anos.
    Útil para re-popular items_count após correção do sync.

    Exemplo: POST /sales/sync/bulk?start_year=2024&end_year=2025
    """
    if start_year > end_year:
        return {"error": "start_year deve ser menor ou igual a end_year"}

    def sync_multiple_years():
        for year in range(start_year, end_year + 1):
            _sync_with_new_session(year)

    background_tasks.add_task(sync_multiple_years)

    years_list = list(range(start_year, end_year + 1))
    return {
        "message": f"Sincronização em background iniciada para os anos: {years_list}",
        "years": years_list,
        "note": "Isso pode levar vários minutos. Verifique os logs para acompanhar o progresso."
    }


@router.post("/sync/{year}")
async def sync_sales(
    year: int,
    background_tasks: BackgroundTasks,
):
    """
    Dispara sincronização de vendas históricas em background.
    """
    background_tasks.add_task(_sync_with_new_session, year)
    return {"message": f"Sincronização de vendas de {year} iniciada em background."}


@router.get("/analytics/top-products", response_model=List[ProductPerformance])
def get_analytics_top_products(
    top_n: int = 10,
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    session: Session = Depends(get_session),
):
    """
    Retorna Top N produtos (Pareto) agregados do banco local.
    """
    if not start_date or not end_date:
        start, end = get_default_date_range()
        if not start_date:
            start_date = start
        if not end_date:
            end_date = end

    return AnalyticsService.get_top_products(session, start_date, end_date, top_n)


@router.get("/analytics/product-trends", response_model=List[ProductTrendItem])
def get_analytics_product_trends(
    top_n: int = 8,
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    session: Session = Depends(get_session),
):
    if not start_date or not end_date:
        start, end = get_default_date_range()
        if not start_date:
            start_date = start
        if not end_date:
            end_date = end

    return AnalyticsService.get_product_trends(session, start_date, end_date, top_n)


@router.get("/analytics/elasticity", response_model=ElasticityResponse)
def get_analytics_elasticity(
    end_date: Optional[date] = Query(None),
    weeks: int = 8,
    session: Session = Depends(get_session),
):
    if not end_date:
        end_date = date.today()

    return AnalyticsService.get_price_elasticity_proxy(session, end_date, weeks)


# --- GOALS ENDPOINTS ---

@router.get("/goals/cycles")
def get_goal_cycles(session: Session = Depends(get_session)):
    """Retorna lista de meses com metas definidas."""
    return GoalsService.get_all_cycles(session)


@router.get("/goals/{year}/{month}")
def get_goal_by_month(
    year: int,
    month: int,
    session: Session = Depends(get_session)
):
    """Retorna meta global e produtos de um mês específico."""
    goal = GoalsService.get_goal_by_period(session, year, month)
    if not goal or goal.id is None:
        return {"goal": None, "products": []}
    
    products = GoalsService.get_goal_products(session, goal.id)
    
    # Parse weekly_config strings to objects
    processed_products = []
    for p in products:
        p_dict = p.model_dump()
        try:
            p_dict["weekly_config"] = json.loads(p.weekly_config)
        except:
            p_dict["weekly_config"] = []
        processed_products.append(p_dict)
        
    return {
        "goal": goal,
        "products": processed_products
    }


@router.post("/goals/{year}/{month}")
def save_goal_by_month(
    year: int,
    month: int,
    data: dict,
    session: Session = Depends(get_session)
):
    """Salva ou atualiza metas para um mês."""
    products_data = data.get("products", [])
    status = data.get("status", "draft")
    
    goal = GoalsService.save_goal(
        session=session,
        year=year,
        month=month,
        products_data=products_data,
        status=status
    )
    return {"message": "Meta salva com sucesso", "goal_id": goal.id}
