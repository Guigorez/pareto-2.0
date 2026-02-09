import json
from datetime import date, timedelta
from typing import List, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, Query
from sqlmodel import Session, desc, select

from app.core.database import get_session
from app.modules.sales.analytics_service import AnalyticsService
from app.modules.sales.forecasting import generate_current_month_forecast_v2
from app.modules.sales.integrations.erp_repository import (
    get_product_performance,
    get_sales_by_period,
)
from app.modules.sales.models import Sale
from app.modules.sales.schemas import (
    DashboardResponse,
    ProductPerformance,
    SaleBase,
)
from app.modules.sales.services import SalesAnalyticsService
from app.modules.sales.sync_service import SyncService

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
                date=sale.issue_date,  # Pydantic handles date -> datetime conversion usually, or need to be careful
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

    print(f"[DEBUG] Dashboard called: {start_date} to {end_date}")
    
    try:
        # Polars-powered reads (no session needed)
        sales_data = get_sales_by_period(start_date, end_date)
        print(f"[DEBUG] Sales count: {len(sales_data)}")
        
        top_products_data = get_product_performance(start_date, end_date, limit=5)
        print(f"[DEBUG] Products count: {len(top_products_data)}")
    
        result = SalesAnalyticsService.get_dashboard_metrics(sales_data, top_products_data)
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



@router.post("/sync/{year}")
async def sync_sales(
    year: int,
    background_tasks: BackgroundTasks,
    session: Session = Depends(get_session),
):
    """
    Dispara sincronização de vendas históricas em background.
    """
    background_tasks.add_task(SyncService.sync_historical_sales, session, year)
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
