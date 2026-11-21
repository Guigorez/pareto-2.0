import json
from datetime import date, datetime, timedelta
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request
from pydantic import BaseModel
import structlog

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import desc, select

from app.core.capability_guard import require_capability
from app.core.database import run_sync_sqlmodel
from app.core.dependencies import get_tenant_db
from app.modules.audit.service import audit_request_context, record_audit_event
from app.modules.sales.analytics_service import AnalyticsService
from app.modules.sales.goals_service import GoalsService
from app.modules.sales.models import Sale, SaleItem, SmartGoal
from app.modules.sales.product_filters import (
    filter_items_excluding_products,
    is_animoshop_company,
    parse_items,
)
from app.modules.sales.schemas import (
    BuyerProfileMetrics,
    CategoryMonthlyRow,
    DashboardResponse,
    ElasticityResponse,
    GenderProductRow,
    GoalContextResponse,
    PeriodComparisonResponse,
    ProductChannelStats,
    ProductPerformance,
    ProductTrendItem,
    SaleBase,
    SOPPreviewResponse,
    StateDifalItem,
)

from app.modules.sales.sop_router import router as sop_router
from app.modules.sales.ads_agent.agent_service import run_daily_analysis
from app.modules.sales.retrospective_schemas import MonthlyRetrospectiveResponse
from app.modules.sales.retrospective_service import MonthlyRetrospectiveService

router = APIRouter()
router.include_router(sop_router)
log = structlog.get_logger("sales")


def _audit_sync_context(request: Request) -> dict:
    return audit_request_context(request)


def _goal_audit_snapshot(goal: Optional[SmartGoal]) -> Optional[dict]:
    if not goal:
        return None
    return {
        "year": goal.year,
        "month": goal.month,
        "status": goal.status,
        "target_revenue": goal.target_revenue,
        "target_items": goal.target_items,
        "target_orders": goal.target_orders,
    }


class AdsAgentRequest(BaseModel):
    date: Optional[str] = None
    target_date: Optional[str] = None
    report: Optional[Dict[str, Any]] = None
    excel_b64: Optional[str] = None


@router.post("/ads_agent/run")
async def trigger_ads_agent(
    request: Request,
    payload: AdsAgentRequest,
    session: AsyncSession = Depends(get_tenant_db),
):
    """
    Aciona manualmente a análise da Guilhermina Megatron para um dia específico.
    Se a data não for fornecida, analisa o dia de ontem.
    """
    await require_capability(request, session, "ai.execute_analysis", allow_any_active_team=True)
    raw_date = payload.date or payload.target_date
    if raw_date:
        try:
            target_date = datetime.strptime(raw_date.split("T")[0], "%Y-%m-%d").date()
        except Exception:
            target_date = date.today() - timedelta(days=1)
    else:
        target_date = date.today() - timedelta(days=1)

    try:
        company_id = request.state.company["id"]
        report = await run_daily_analysis(session, target_date, company_id)
        record_audit_event(
            session,
            company_id=company_id,
            action="agent.daily_analysis_run",
            entity_type="sales_analysis",
            entity_label_snapshot=str(target_date),
            metadata={"agent": "guilhermina", "dispatch": False},
            **_audit_sync_context(request),
        )
        await session.commit()
        return {"date": target_date, "report": report}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/ads_agent/dispatch")
async def trigger_ads_agent_dispatch(
    request: Request,
    payload: AdsAgentRequest,
    session: AsyncSession = Depends(get_tenant_db),
):
    """
    Aciona manualmente a análise da Guilhermina e envia para o WhatsApp.
    """
    await require_capability(request, session, "ai.execute_analysis", allow_any_active_team=True)
    raw_date = payload.date or payload.target_date
    if raw_date:
        try:
            target_date = datetime.strptime(raw_date.split("T")[0], "%Y-%m-%d").date()
        except Exception:
            target_date = date.today() - timedelta(days=1)
    else:
        target_date = date.today() - timedelta(days=1)

    try:
        from app.modules.sales.ads_agent.whatsapp_dispatch import dispatch_guilhermina_report
        company_id = request.state.company["id"]
        success, msg = await dispatch_guilhermina_report(
            db=session,
            target_date=target_date,
            company_id=company_id,
            pre_generated_report=payload.report,
            excel_b64=payload.excel_b64,
        )
        if not success:
            raise HTTPException(status_code=500, detail=msg)
        record_audit_event(
            session,
            company_id=company_id,
            action="agent.daily_analysis_dispatched",
            entity_type="sales_analysis",
            entity_label_snapshot=str(target_date),
            metadata={"agent": "guilhermina", "channel": "whatsapp"},
            **_audit_sync_context(request),
        )
        await session.commit()
        return {"success": True, "date": target_date, "message": msg}
    except HTTPException:
        raise
    except Exception as e:
        log.exception("sales_ads_agent_dispatch_failed", company_id=request.state.company["id"])
        raise HTTPException(status_code=500, detail=f"Erro no disparo: {str(e)}")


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
async def list_sales_paginated(
    request: Request,
    start_date: Optional[date] = Query(None, description="Data inicial (YYYY-MM-DD)"),
    end_date: Optional[date] = Query(None, description="Data final (YYYY-MM-DD)"),
    exclude_air_fryer: bool = Query(False),
    offset: int = 0,
    limit: int = 50,
    session: AsyncSession = Depends(get_tenant_db),
):
    """
    Retorna lista de vendas do banco local (Sincronizado).
    Ordenado por data decrescente.
    """
    company_id = request.state.company["id"]
    apply_exclusion = exclude_air_fryer and is_animoshop_company(request.state.company)
    query = select(Sale).where(Sale.company_id == company_id).order_by(desc(Sale.issue_date))

    if start_date and end_date:
        query = query.where(Sale.issue_date >= start_date, Sale.issue_date <= end_date)

    sales_local = (await session.execute(query.offset(offset).limit(limit))).scalars().all()
    sale_ids = [s.id for s in sales_local if s.id is not None]
    items_by_sale: Dict[int, List[Dict[str, Any]]] = {}
    if sale_ids:
        sale_item_rows = (
            await session.execute(
                select(SaleItem).where(
                    SaleItem.company_id == company_id,
                    SaleItem.sale_id.in_(sale_ids),
                )
            )
        ).scalars().all()
        for si in sale_item_rows:
            items_by_sale.setdefault(si.sale_id, []).append(
                {
                    "code": si.code,
                    "name": si.name,
                    "quantity": float(si.quantity or 0),
                    "price": float(si.price or 0),
                    "cost": float(si.cost or 0),
                }
            )

    results = []

    for sale in sales_local:
        items_list = items_by_sale.get(sale.id) or parse_items(sale.items)
        if apply_exclusion:
            items_list = filter_items_excluding_products(items_list)
            if not items_list:
                continue
            sale_total_value = 0.0
            for item in items_list:
                qty = float(item.get("quantity") or 0)
                line_total = float(item.get("total") or 0)
                if line_total == 0:
                    line_total = float(item.get("price") or 0) * qty
                sale_total_value += line_total
        else:
            sale_total_value = float(sale.total_value or 0)
        items_count = len(items_list)

        results.append(
            SaleBase(
                order_id=sale.erp_order_id,
                date=datetime.combine(sale.issue_date, datetime.min.time()),
                channel=sale.channel,
                status=sale.status,
                total_value=sale_total_value,
                items_count=items_count,
            )
        )

    return results


@router.get("/dashboard", response_model=DashboardResponse)
async def get_sales_dashboard(
    request: Request,
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    product_search: Optional[str] = Query(None, description="Filtro de busca por nome ou SKU do produto para recalcular o dashboard"),
    channel: Optional[str] = Query(None, description="Filtro por canal de venda (ex: TIKTOK, SHOPEE, MERCADO LIVRE)"),
    channels: Optional[str] = Query(None, description="Filtro por múltiplos canais de venda separados por vírgula (ex: TIKTOK,SHOPEE)"),
    include_products: bool = Query(True, description="Se False, retorna apenas KPIs e séries sem processar lista de produtos (modo leve/comparativo)"),
    include_previous: bool = Query(False, description="Incluir dados comparativos do período anterior"),
    include_month: bool = Query(False, description="Incluir dados comparativos do mês calendário atual"),
    previous_start: Optional[date] = Query(None, description="Data inicial customizada para o período comparativo"),
    previous_end: Optional[date] = Query(None, description="Data final customizada para o período comparativo"),
    comparison_type: Optional[str] = Query(None, description="Tipo de comparação (previous_period | same_period_last_year | custom)"),
    include_goal: bool = Query(False, description="Incluir dados comparativos com a meta mensal estabelecida"),
    session: AsyncSession = Depends(get_tenant_db),
):
    """
    Retorna KPIs e métricas do Dashboard de Vendas com suporte a multi-período unificado e filtro por produto e canal.
    """
    company_id = request.state.company["id"]
    from app.modules.sales.dashboard_service import DashboardService

    try:
        return await run_sync_sqlmodel(
            session,
            lambda sync_s: DashboardService.get_dashboard(
                session=sync_s,
                company_id=company_id,
                start_date=start_date,
                end_date=end_date,
                include_products=include_products,
                include_previous=include_previous,
                include_month=include_month,
                previous_start=previous_start,
                previous_end=previous_end,
                comparison_type=comparison_type,
                include_goal=include_goal,
                product_search=product_search,
                channel=channel,
                channels=channels,
            ),
        )
    except Exception:
        log.exception(
            "sales_dashboard_failed",
            company_id=company_id,
            start_date=str(start_date),
            end_date=str(end_date),
            product_search=product_search,
            channel=channel,
            channels=channels,
        )
        raise


async def _sync_with_new_session(company_id: int, year: int):
    """Helper function that performs sync using the high-performance sync_engine."""
    from datetime import date
    from app.core.sync_engine import sync_sales_range
    start_date = date(year, 1, 1)
    end_date = date(year, 12, 31)

    try:
        log.info("sales_sync_started", company_id=company_id, year=year)
        await sync_sales_range(company_id, start_date, end_date)
        log.info("sales_sync_completed", company_id=company_id, year=year)
    except Exception:
        log.exception("sales_sync_failed", company_id=company_id, year=year)


@router.post("/sync/bulk")
async def sync_sales_bulk(
    request: Request,
    background_tasks: BackgroundTasks,
    session: AsyncSession = Depends(get_tenant_db),
    start_year: int = Query(..., description="Ano inicial (ex: 2024)"),
    end_year: int = Query(..., description="Ano final (ex: 2025)"),
):
    """
    [DEPRECATED] Use POST /sales/sync/resync-range com start_date/end_date.
    Este endpoint será removido em versão futura.

    Dispara sincronização de vendas em background para múltiplos anos.
    Usa o engine de alta performance (app.core.sync_engine).

    Exemplo: POST /sales/sync/bulk?start_year=2024&end_year=2025
    """
    await require_capability(request, session, "sales.sync", allow_any_active_team=True)
    if start_year > end_year:
        return {"error": "start_year deve ser menor ou igual a end_year"}

    company = request.state.company
    company_id = company["id"]

    async def sync_multiple_years():
        from app.core.context import company_context
        token = company_context.set(company)
        try:
            for year in range(start_year, end_year + 1):
                await _sync_with_new_session(company_id, year)
        finally:
            company_context.reset(token)

    background_tasks.add_task(sync_multiple_years)

    years_list = list(range(start_year, end_year + 1))
    record_audit_event(
        session,
        company_id=company_id,
        action="sales.sync_queued",
        entity_type="sales_sync",
        entity_label_snapshot=f"{start_year}-{end_year}",
        changes={"years": years_list, "deprecated_endpoint": True},
        metadata={"trigger": "manual", "status": "queued"},
        **_audit_sync_context(request),
    )
    await session.commit()
    return {
        "message": f"Sincronização em background (High-Performance) iniciada para os anos: {years_list}",
        "years": years_list,
        "note": "Acompanhe os logs para verificar o progresso.",
        "deprecated": True,
        "deprecated_message": "Use POST /sales/sync/resync-range?start_date=YYYY-01-01&end_date=YYYY-12-31 para sincronização por intervalo de datas.",
    }


@router.post("/sync/{year}")
async def sync_sales(
    year: int,
    request: Request,
    background_tasks: BackgroundTasks,
    session: AsyncSession = Depends(get_tenant_db),
):
    """
    [DEPRECATED] Use POST /sales/sync/resync-range com start_date/end_date.
    Este endpoint será removido em versão futura.

    Dispara sincronização de vendas históricas em background.
    """
    await require_capability(request, session, "sales.sync", allow_any_active_team=True)
    company = request.state.company
    company_id = company["id"]
    background_tasks.add_task(_sync_with_new_session, company_id, year)
    record_audit_event(
        session,
        company_id=company_id,
        action="sales.sync_queued",
        entity_type="sales_sync",
        entity_label_snapshot=str(year),
        changes={"year": year, "deprecated_endpoint": True},
        metadata={"trigger": "manual", "status": "queued"},
        **_audit_sync_context(request),
    )
    await session.commit()
    return {
        "message": f"Sincronização de vendas de {year} iniciada em background.",
        "deprecated": True,
        "deprecated_message": f"Use POST /sales/sync/resync-range?start_date={year}-01-01&end_date={year}-12-31 em vez deste endpoint.",
    }


@router.get("/analytics/top-products", response_model=List[ProductPerformance])
async def get_analytics_top_products(
    request: Request,
    top_n: int = 10,
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    product_search: Optional[str] = Query(None),
    channel: Optional[str] = Query(None),
    channels: Optional[str] = Query(None),
    session: AsyncSession = Depends(get_tenant_db),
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

    company_id = request.state.company["id"]
    products, _, _, _ = await run_sync_sqlmodel(
        session,
        lambda sync_s: AnalyticsService.get_top_products_v2(
            sync_s,
            start_date,
            end_date,
            company_id,
            top_n,
            product_search=product_search,
            channel=channel,
            channels=channels,
        ),
    )
    return products


@router.get("/analytics/product/{sku}/channels", response_model=List[ProductChannelStats])
async def get_product_channels_breakdown(
    request: Request,
    sku: str,
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    channel: Optional[str] = Query(None, description="Filtro por canal de venda (ex: TIKTOK, SHOPEE, MERCADO LIVRE)"),
    channels: Optional[str] = Query(None, description="Filtro por múltiplos canais de venda separados por vírgula (ex: TIKTOK,SHOPEE)"),
    session: AsyncSession = Depends(get_tenant_db),
):
    """
    Retorna performance detalhada e margem por canal (Marketplace) para um produto com suporte a filtro por canal.
    """
    if not start_date or not end_date:
        start, end = get_default_date_range()
        start_date = start_date or start
        end_date = end_date or end

    company_id = request.state.company["id"]
    return await run_sync_sqlmodel(
        session,
        lambda sync_s: AnalyticsService.get_product_channel_breakdown(
            sync_s,
            sku,
            start_date,
            end_date,
            company_id,
            channel=channel,
            channels=channels,
        ),
    )


@router.get("/analytics/product-trends", response_model=List[ProductTrendItem])
async def get_analytics_product_trends(
    request: Request,
    top_n: int = 8,
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    session: AsyncSession = Depends(get_tenant_db),
):
    if not start_date or not end_date:
        start, end = get_default_date_range()
        if not start_date:
            start_date = start
        if not end_date:
            end_date = end

    company_id = request.state.company["id"]
    return await run_sync_sqlmodel(
        session,
        lambda sync_s: AnalyticsService.get_product_trends(
            sync_s, start_date, end_date, company_id, top_n
        ),
    )


@router.get("/analytics/elasticity", response_model=ElasticityResponse)
async def get_analytics_elasticity(
    request: Request,
    end_date: Optional[date] = Query(None),
    weeks: int = 8,
    session: AsyncSession = Depends(get_tenant_db),
):
    if not end_date:
        end_date = date.today()

    company_id = request.state.company["id"]
    return await run_sync_sqlmodel(
        session,
        lambda sync_s: AnalyticsService.get_price_elasticity_proxy(
            sync_s, end_date, company_id, weeks
        ),
    )


@router.get("/analytics/buyer-profile", response_model=BuyerProfileMetrics)
async def get_buyer_profile_metrics(
    request: Request,
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    exclude_air_fryer: bool = Query(False),
    session: AsyncSession = Depends(get_tenant_db),
):
    """
    Retorna métricas de perfil do comprador: Demografia, Geografia e Frete.
    """
    if not start_date or not end_date:
        start, end = get_default_date_range()
        if not start_date:
            start_date = start
        if not end_date:
            end_date = end

    from app.modules.sales.buyer_service import BuyerAnalyticsService
    company_id = request.state.company["id"]
    apply_exclusion = exclude_air_fryer and is_animoshop_company(request.state.company)
    return await run_sync_sqlmodel(
        session,
        lambda sync_s: BuyerAnalyticsService.get_buyer_metrics(
            sync_s,
            start_date,
            end_date,
            company_id=company_id,
            exclude_air_fryer=apply_exclusion,
        ),
    )


@router.get("/analytics/gender-product-marketplace", response_model=List[GenderProductRow])
async def get_gender_product_marketplace(
    request: Request,
    top_n: int = 25,
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    exclude_air_fryer: bool = Query(False),
    session: AsyncSession = Depends(get_tenant_db),
):
    """
    Retorna distribuicao de genero por produto e marketplace.
    """
    if not start_date or not end_date:
        start, end = get_default_date_range()
        if not start_date:
            start_date = start
        if not end_date:
            end_date = end

    company_id = request.state.company["id"]
    apply_exclusion = exclude_air_fryer and is_animoshop_company(request.state.company)
    return await run_sync_sqlmodel(
        session,
        lambda sync_s: AnalyticsService.get_gender_by_product_marketplace(
            session=sync_s,
            start_date=start_date,
            end_date=end_date,
            company_id=company_id,
            top_n=top_n,
            exclude_air_fryer=apply_exclusion,
        ),
    )


@router.get("/analytics/category-monthly", response_model=List[CategoryMonthlyRow])
async def get_category_monthly(
    request: Request,
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    exclude_air_fryer: bool = Query(False),
    session: AsyncSession = Depends(get_tenant_db),
):
    """
    Retorna serie mensal por categoria de produto (receita, quantidade e margem).
    """
    if not start_date or not end_date:
        start, end = get_default_date_range()
        if not start_date:
            start_date = start
        if not end_date:
            end_date = end

    company_id = request.state.company["id"]
    apply_exclusion = exclude_air_fryer and is_animoshop_company(request.state.company)
    return await run_sync_sqlmodel(
        session,
        lambda sync_s: AnalyticsService.get_category_monthly_summary(
            session=sync_s,
            start_date=start_date,
            end_date=end_date,
            company_id=company_id,
            exclude_air_fryer=apply_exclusion,
        ),
    )


@router.get("/analytics/difal-by-state", response_model=List[StateDifalItem])
async def get_difal_by_state(
    request: Request,
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    session: AsyncSession = Depends(get_tenant_db),
):
    """
    Retorna o valor total de DIFAL acumulado por estado (UF).
    """
    company_id = request.state.company["id"]
    return await run_sync_sqlmodel(
        session,
        lambda sync_s: AnalyticsService.get_difal_by_state(
            session=sync_s,
            company_id=company_id,
            start_date=start_date,
            end_date=end_date,
        ),
    )


@router.get("/analytics/retrospective", response_model=MonthlyRetrospectiveResponse)
async def get_monthly_retrospective(
    request: Request,
    year: Optional[int] = Query(None, description="Ano alvo (ex: 2026)"),
    month: Optional[int] = Query(None, description="Mês alvo (1 a 12)"),
    session: AsyncSession = Depends(get_tenant_db),
):
    """
    Retorna o fechamento mensal e retrospectiva interativa com mapa de calor de vendas e pódio de produtos.
    """
    company_id = request.state.company["id"]
    return await run_sync_sqlmodel(
        session,
        lambda sync_s: MonthlyRetrospectiveService.generate_retrospective(
            session=sync_s,
            company_id=company_id,
            year=year,
            month=month,
        ),
    )


# --- GOALS ENDPOINTS ---

@router.get("/goals/cycles")
async def get_goal_cycles(request: Request, session: AsyncSession = Depends(get_tenant_db)):
    """Retorna lista de meses com metas definidas."""
    company_id = request.state.company["id"]
    return await run_sync_sqlmodel(
        session, lambda sync_s: GoalsService.get_all_cycles(sync_s, company_id)
    )


@router.get("/goals/periods/{year}/{month}")
def get_periods_for_month(
    year: int,
    month: int,
):
    """Retorna os períodos (7 dias) que compõem um mês."""
    from app.modules.sales.period_utils import get_current_period, get_periods_for_month
    periods = get_periods_for_month(year, month)
    current = get_current_period()
    return {
        "periods": periods,
        "current_period": current,
    }


@router.get("/goals/context/{year}/{month}", response_model=GoalContextResponse)
async def get_goal_context_data(
    request: Request,
    year: int,
    month: int,
    session: AsyncSession = Depends(get_tenant_db),
):
    """Retorna dados de contexto (vendas do mes passado) para o planejamento de metas."""
    company_id = request.state.company["id"]
    return await run_sync_sqlmodel(
        session, lambda sync_s: GoalsService.get_goal_context(sync_s, year, month, company_id)
    )


@router.get("/goals/progress/{year}/{month}")
async def get_goal_progress_data(
    request: Request,
    year: int,
    month: int,
    session: AsyncSession = Depends(get_tenant_db),
):
    """Retorna o progresso atual das metas cruzando com as vendas reais."""
    company_id = request.state.company["id"]
    return await run_sync_sqlmodel(
        session, lambda sync_s: GoalsService.get_goal_progress(sync_s, year, month, company_id)
    )


@router.get("/goals/performance/{year}/{month}")
async def get_goal_performance_data(
    request: Request,
    year: int,
    month: int,
    session: AsyncSession = Depends(get_tenant_db),
):
    """Retorna o detalhamento do desempenho das metas por produto e período."""
    company_id = request.state.company["id"]
    return await run_sync_sqlmodel(
        session,
        lambda sync_s: GoalsService.get_goal_performance_detail(sync_s, year, month, company_id),
    )


@router.get("/goals/{year}/{month}")
async def get_goal_by_month(
    request: Request,
    year: int,
    month: int,
    session: AsyncSession = Depends(get_tenant_db),
):
    """Retorna meta global e produtos de um mês específico."""
    company_id = request.state.company["id"]

    def _load(sync_s):
        goal = GoalsService.get_goal_by_period(sync_s, year, month, company_id)
        if not goal or goal.id is None:
            return goal, []
        return goal, GoalsService.get_goal_products(sync_s, goal.id)

    goal, products = await run_sync_sqlmodel(session, _load)

    if not goal or goal.id is None:
        return {"goal": None, "products": []}

    # Parse weekly_config strings to objects
    processed_products = []
    for p in products:
        p_dict = p.model_dump()
        try:
            p_dict["weekly_config"] = json.loads(p.weekly_config)
        except (TypeError, ValueError):
            p_dict["weekly_config"] = []
        processed_products.append(p_dict)

    return {
        "goal": goal,
        "products": processed_products,
    }


@router.post("/goals/{year}/{month}")
async def save_goal_by_month(
    request: Request,
    year: int,
    month: int,
    data: dict,
    session: AsyncSession = Depends(get_tenant_db),
):
    """Salva ou atualiza metas para um mês."""
    await require_capability(request, session, "sales.goals_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    products_data = data.get("products", [])
    status = data.get("status", "draft")

    def _save(sync_s):
        before = _goal_audit_snapshot(
            GoalsService.get_goal_by_period(sync_s, year, month, company_id)
        )
        goal = GoalsService.save_goal(
            session=sync_s,
            year=year,
            month=month,
            company_id=company_id,
            products_data=products_data,
            status=status,
            commit=False,
        )
        return before, goal

    before, goal = await run_sync_sqlmodel(session, _save)

    record_audit_event(
        session,
        company_id=company_id,
        action="sales.goal_upserted",
        entity_type="smart_goal",
        entity_id=goal.id,
        entity_label_snapshot=f"{year:04d}-{month:02d}",
        changes={
            "before": before,
            "after": _goal_audit_snapshot(goal),
            "product_count": len(products_data),
            "status": status,
        },
        **_audit_sync_context(request),
    )
    await session.commit()

    return {"message": "Meta salva com sucesso", "goal_id": goal.id}


@router.delete("/goals/{year}/{month}")
async def delete_goal_by_month(
    request: Request,
    year: int,
    month: int,
    session: AsyncSession = Depends(get_tenant_db),
):
    """Remove metas de um mês específico."""
    await require_capability(request, session, "sales.goals_manage", allow_any_active_team=True)
    company_id = request.state.company["id"]

    def _delete(sync_s):
        before = GoalsService.get_goal_by_period(sync_s, year, month, company_id)
        success = GoalsService.delete_goal(
            sync_s, year, month, company_id, commit=False
        )
        return before, success

    before, success = await run_sync_sqlmodel(session, _delete)
    if not success:
        raise HTTPException(status_code=404, detail="Meta não encontrada")
    record_audit_event(
        session,
        company_id=company_id,
        action="sales.goal_deleted",
        entity_type="smart_goal",
        entity_id=before.id if before else None,
        entity_label_snapshot=f"{year:04d}-{month:02d}",
        changes={"before": _goal_audit_snapshot(before)},
        **_audit_sync_context(request),
    )
    await session.commit()
    return {"message": "Meta removida com sucesso"}


@router.get("/goals/logs/{year}/{month}")
async def get_goal_activity_logs(
    request: Request,
    year: int,
    month: int,
    sku: Optional[str] = None,
    limit: int = 50,
    session: AsyncSession = Depends(get_tenant_db),
):
    """Retorna logs de atividade e histórico de alterações de preços/metas."""
    company_id = request.state.company["id"]
    period = f"{year:04d}-{month:02d}"
    return await run_sync_sqlmodel(
        session,
        lambda sync_s: GoalsService.get_activity_logs(
            session=sync_s,
            company_id=company_id,
            period=period,
            sku=sku,
            limit=limit,
        ),
    )


@router.post("/goals/logs/{year}/{month}")
async def create_goal_activity_log(
    request: Request,
    year: int,
    month: int,
    data: dict,
    session: AsyncSession = Depends(get_tenant_db),
):
    """Cria um registro manual ou nota no log de atividades de metas."""
    await require_capability(request, session, "sales.goals_activity", allow_any_active_team=True)
    company_id = request.state.company["id"]
    period = f"{year:04d}-{month:02d}"

    log_entry = await run_sync_sqlmodel(
        session,
        lambda sync_s: GoalsService.create_activity_log(
            session=sync_s,
            company_id=company_id,
            period=period,
            sku=data.get("sku"),
            product_name=data.get("product_name"),
            week_number=data.get("week_number"),
            action_type=data.get("action_type", "price_change"),
            old_value=data.get("old_value"),
            new_value=data.get("new_value"),
            author=data.get("author", "Matheus"),
            description=data.get("description"),
            commit=False,
        ),
    )
    record_audit_event(
        session,
        company_id=company_id,
        action="sales.goal_activity_log_created",
        entity_type="goal_activity_log",
        entity_id=log_entry.id,
        entity_label_snapshot=log_entry.sku or period,
        changes={
            "action_type": log_entry.action_type,
            "sku": log_entry.sku,
            "week_number": log_entry.week_number,
        },
        **_audit_sync_context(request),
    )
    await session.commit()
    return log_entry


@router.get("/goals/ai-analysis/{year}/{month}")
async def get_luneta_ai_insights_endpoint(
    request: Request,
    year: int,
    month: int,
    force_refresh: bool = Query(False, description="Força reanálise com Gemini 3.8 Flash"),
    session: AsyncSession = Depends(get_tenant_db),
):
    """Gera ou recupera do cache o diagnóstico tático da Luneta via GuilherminaService."""
    if force_refresh:
        await require_capability(request, session, "ai.execute_analysis", allow_any_active_team=True)
    company_id = request.state.company["id"]
    from app.modules.guilhermina.service import GuilherminaService
    return await GuilherminaService.get_or_generate_luneta_report(
        session=session,
        company_id=company_id,
        year=year,
        month=month,
        force_refresh=force_refresh,
        generated_by="manual_user" if force_refresh else "cache",
    )


@router.get("/analytics/period-comparison", response_model=PeriodComparisonResponse)
async def get_period_comparison(
    request: Request,
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    previous_start: Optional[date] = Query(None),
    previous_end: Optional[date] = Query(None),
    comparison_type: Optional[str] = Query("previous_period", description="previous_period | same_period_last_year | custom"),
    product_search: Optional[str] = Query(None),
    channel: Optional[str] = Query(None),
    channels: Optional[str] = Query(None),
    session: AsyncSession = Depends(get_tenant_db),
):
    """
    Retorna comparativo detalhado e reconciliado entre períodos para canais e produtos,
    tratando explicitamente base zero (entradas), saídas e garantindo integridade matemática.
    """
    company_id = request.state.company["id"]
    from app.modules.sales.dashboard_service import DashboardService

    dash = await run_sync_sqlmodel(
        session,
        lambda sync_s: DashboardService.get_dashboard(
            session=sync_s,
            company_id=company_id,
            start_date=start_date,
            end_date=end_date,
            include_products=True,
            include_previous=True,
            previous_start=previous_start,
            previous_end=previous_end,
            comparison_type=comparison_type,
            product_search=product_search,
            channel=channel,
            channels=channels,
        ),
    )
    if dash.period_comparison:
        return dash.period_comparison

    # Fallback vazio seguro
    return PeriodComparisonResponse(
        current_period={"revenue": dash.kpis.total_revenue, "orders": dash.kpis.total_orders},
        previous_period={"revenue": dash.previous.kpis.total_revenue if dash.previous else 0.0, "orders": dash.previous.kpis.total_orders if dash.previous else 0},
        total_revenue_delta=round(dash.kpis.total_revenue - (dash.previous.kpis.total_revenue if dash.previous else 0.0), 2),
        products_comparison=[],
        channels_comparison=[],
        reconciliation={},
        entries_count=0,
        exits_count=0,
    )


@router.get("/goals/sop-preview/{year}/{month}", response_model=SOPPreviewResponse)
async def get_sop_preview(
    request: Request,
    year: int,
    month: int,
    sheet_id: Optional[int] = Query(None),
    session: AsyncSession = Depends(get_tenant_db),
):
    """
    Retorna a prévia analítica de importação do S&OP para a meta mensal (Luneta),
    comparando os volumes planejados com os atuais sem sobrescrever dados.
    """
    company_id = request.state.company["id"]
    return await run_sync_sqlmodel(
        session,
        lambda sync_s: GoalsService.get_sop_preview(
            session=sync_s,
            year=year,
            month=month,
            company_id=company_id,
            sheet_id=sheet_id,
        ),
    )

