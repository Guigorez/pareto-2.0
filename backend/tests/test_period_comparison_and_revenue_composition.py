import json
from datetime import date, datetime
from typing import Generator
import pytest
from sqlmodel import Session, create_engine
from sqlmodel.pool import StaticPool

from app.modules.config.models import AppConfig
from app.modules.inventory.models import Inventory, ProductProfile
from app.modules.finance.marketplace.models import MarketplaceSalesUpload
from app.modules.sales.models import (
    Sale,
    SaleItem,
    SmartGoal,
    GoalProduct,
    SOPSheet,
    SOPSheetProduct,
    SOPTarget,
    AdSpend,
    AdsProductGroup,
    AdsProductGroupItem,
)
from app.modules.sales.dashboard_service import DashboardService, _dashboard_cache
from app.modules.sales.analytics_service import AnalyticsService
from app.modules.sales.goals_service import GoalsService


@pytest.fixture(name="db_session")
def db_session_fixture() -> Generator[Session, None, None]:
    _dashboard_cache.clear()
    AnalyticsService.clear_cache()
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    AppConfig.__table__.create(engine)
    Inventory.__table__.create(engine)
    ProductProfile.__table__.create(engine)
    MarketplaceSalesUpload.__table__.create(engine)
    AdsProductGroup.__table__.create(engine)
    AdsProductGroupItem.__table__.create(engine)
    AdSpend.__table__.create(engine)
    Sale.__table__.create(engine)
    SaleItem.__table__.create(engine)
    SmartGoal.__table__.create(engine)
    GoalProduct.__table__.create(engine)
    SOPSheet.__table__.create(engine)
    SOPSheetProduct.__table__.create(engine)
    SOPTarget.__table__.create(engine)

    with Session(engine) as session:
        yield session


def test_period_comparison_reconciled_channels_and_products_base_zero(db_session: Session):
    """
    Testa a comparação entre períodos:
    - Entrada de produto novo (base zero -> growth_percent=None, status='entrada')
    - Saída de produto (vendeu antes, zerou agora -> status='saida')
    - Reconciliação exata de soma de canais e soma de produtos com o total faturado.
    """
    _dashboard_cache.clear()
    company_id = 1

    # Período Atual: 10 a 20 de Maio de 2026
    # Produto A (Alfa - Novo): R$ 300,00 (Mercado Livre)
    # Produto B (Beta - Recorrente): R$ 200,00 (Shopee)
    sale_cur_1 = Sale(
        company_id=company_id,
        erp_order_id="ORD-CUR-1",
        issue_date=date(2026, 5, 12),
        total_value=320.0,  # 300 itens + 20 frete
        freight_value=20.0,
        channel="MERCADO LIVRE",
        status="entregue",
        items=json.dumps([{"code": "ALFA", "name": "Produto Alfa", "quantity": 3, "price": 100.0, "cost": 40.0}]),
    )
    sale_cur_2 = Sale(
        company_id=company_id,
        erp_order_id="ORD-CUR-2",
        issue_date=date(2026, 5, 15),
        total_value=210.0,  # 200 itens + 10 frete
        freight_value=10.0,
        channel="SHOPEE",
        status="concluido",
        items=json.dumps([{"code": "BETA", "name": "Produto Beta", "quantity": 2, "price": 100.0, "cost": 30.0}]),
    )

    # Período Anterior: 10 a 20 de Abril de 2026
    # Produto B (Beta): R$ 100,00 (Shopee)
    # Produto C (Gama - Saída / Churned): R$ 150,00 (Magalu)
    sale_prev_1 = Sale(
        company_id=company_id,
        erp_order_id="ORD-PREV-1",
        issue_date=date(2026, 4, 12),
        total_value=110.0,  # 100 itens + 10 frete
        freight_value=10.0,
        channel="SHOPEE",
        status="concluido",
        items=json.dumps([{"code": "BETA", "name": "Produto Beta", "quantity": 1, "price": 100.0, "cost": 30.0}]),
    )
    sale_prev_2 = Sale(
        company_id=company_id,
        erp_order_id="ORD-PREV-2",
        issue_date=date(2026, 4, 15),
        total_value=160.0,  # 150 itens + 10 frete
        freight_value=10.0,
        channel="MAGALU",
        status="concluido",
        items=json.dumps([{"code": "GAMA", "name": "Produto Gama", "quantity": 1, "price": 150.0, "cost": 60.0}]),
    )

    db_session.add_all([sale_cur_1, sale_cur_2, sale_prev_1, sale_prev_2])
    db_session.commit()

    # Executa Dashboard com comparação
    dash = DashboardService.get_dashboard(
        session=db_session,
        company_id=company_id,
        start_date=date(2026, 5, 10),
        end_date=date(2026, 5, 20),
        previous_start=date(2026, 4, 10),
        previous_end=date(2026, 4, 20),
        include_products=True,
        include_previous=True,
    )

    # 1. Verificações de Faturamento e Composição de Receita
    assert dash.kpis.total_revenue == 530.0  # 320 + 210
    assert dash.kpis.freight_revenue == 30.0  # 20 + 10
    assert dash.kpis.items_revenue == 500.0   # 300 + 200
    assert dash.kpis.total_revenue == dash.kpis.items_revenue + dash.kpis.freight_revenue

    assert dash.previous is not None
    assert dash.previous.kpis.total_revenue == 270.0  # 110 + 160
    assert dash.previous.kpis.freight_revenue == 20.0  # 10 + 10
    assert dash.previous.kpis.items_revenue == 250.0   # 100 + 150

    # 2. Verificações do Objeto de Comparação Reconciliado
    comp = dash.period_comparison
    assert comp is not None

    total_rev_delta = 530.0 - 270.0  # 260.0
    assert comp.total_revenue_delta == total_rev_delta

    # Reconciliação dos canais
    assert comp.reconciliation["channels_reconciled"] is True
    assert comp.reconciliation["sum_channel_deltas"] == total_rev_delta

    # Checar status dos canais
    chan_map = {c.channel: c for c in comp.channels_comparison}
    assert "MERCADO LIVRE" in chan_map
    assert chan_map["MERCADO LIVRE"].status == "entrada"
    assert chan_map["MERCADO LIVRE"].is_new is True
    assert chan_map["MERCADO LIVRE"].previous_revenue == 0.0
    assert chan_map["MERCADO LIVRE"].current_revenue == 320.0
    assert chan_map["MERCADO LIVRE"].growth_percent is None  # Base zero sem divisão por zero!

    assert "MAGALU" in chan_map
    assert chan_map["MAGALU"].status == "saida"
    assert chan_map["MAGALU"].is_churned is True
    assert chan_map["MAGALU"].current_revenue == 0.0
    assert chan_map["MAGALU"].previous_revenue == 160.0

    assert "SHOPEE" in chan_map
    assert chan_map["SHOPEE"].status == "crescimento"
    assert chan_map["SHOPEE"].revenue_delta == 210.0 - 110.0  # +100.0

    # Checar status dos produtos
    prod_map = {p.sku: p for p in comp.products_comparison}
    assert "ALFA" in prod_map
    assert prod_map["ALFA"].status == "entrada"
    assert prod_map["ALFA"].is_new is True
    assert prod_map["ALFA"].previous_revenue == 0.0
    assert prod_map["ALFA"].current_revenue == 320.0
    assert prod_map["ALFA"].growth_percent is None  # Base zero!

    assert "GAMA" in prod_map
    assert prod_map["GAMA"].status == "saida"
    assert prod_map["GAMA"].is_churned is True
    assert prod_map["GAMA"].current_revenue == 0.0
    assert prod_map["GAMA"].previous_revenue == 160.0

    assert "BETA" in prod_map
    assert prod_map["BETA"].status == "crescimento"
    assert prod_map["BETA"].revenue_delta == 210.0 - 110.0  # +100.0

    # Reconciliação dos produtos (320 - 0) + (210 - 110) + (0 - 160) = 260.0
    assert comp.reconciliation["products_items_reconciled"] is True
    assert comp.reconciliation["total_items_revenue_delta"] == 260.0
    assert comp.reconciliation["sum_product_deltas"] == 260.0
    assert comp.entries_count == 1
    assert comp.exits_count == 1


def test_revenue_and_cost_availability_when_cmv_missing(db_session: Session):
    """
    Testa que a ausência de CMV é sinalizada explicitamente:
    - cmv_available=False e costs_available=False quando itens não têm custo cadastrado
    - Expurgo estrito de cancelados.
    """
    _dashboard_cache.clear()
    company_id = 2

    # Pedido 1: Válido, mas sem custos informados (custo 0.0)
    sale_valid = Sale(
        company_id=company_id,
        erp_order_id="ORD-VALID-1",
        issue_date=date(2026, 6, 5),
        total_value=120.0,
        freight_value=20.0,
        channel="SHOPEE",
        status="pago",
        items=json.dumps([{"code": "SEM_CUSTO", "name": "Item Sem Custo", "quantity": 1, "price": 100.0, "cost": 0.0}]),
    )
    # Pedido 2: Cancelado (deve ser expurgado)
    sale_cancelled = Sale(
        company_id=company_id,
        erp_order_id="ORD-CANCEL-1",
        issue_date=date(2026, 6, 6),
        total_value=500.0,
        freight_value=50.0,
        channel="SHOPEE",
        status="cancelado",
        items=json.dumps([{"code": "CANCEL", "name": "Cancelado", "quantity": 1, "price": 450.0, "cost": 100.0}]),
    )

    db_session.add_all([sale_valid, sale_cancelled])
    db_session.commit()

    dash = DashboardService.get_dashboard(
        session=db_session,
        company_id=company_id,
        start_date=date(2026, 6, 1),
        end_date=date(2026, 6, 10),
        include_products=True,
    )

    # Cancelado expurgado
    assert dash.kpis.total_revenue == 120.0
    assert dash.kpis.freight_revenue == 20.0
    assert dash.kpis.items_revenue == 100.0

    # Sinalização explícita de indisponibilidade de custos
    assert dash.kpis.cmv_cost == 0.0
    assert dash.kpis.cmv_available is False
    assert dash.kpis.costs_available is False


def test_comparison_type_same_period_last_year_and_monthly_goal(db_session: Session):
    """
    Testa:
    1. Resolução automática de comparison_type='same_period_last_year'
    2. Comparativo de meta com SmartGoal (include_goal=True)
    """
    _dashboard_cache.clear()
    company_id = 3

    # Venda Maio de 2026
    sale_2026 = Sale(
        company_id=company_id,
        erp_order_id="ORD-2026-1",
        issue_date=date(2026, 5, 10),
        total_value=400.0,
        freight_value=0.0,
        channel="MERCADO LIVRE",
        status="concluido",
        items=json.dumps([{"code": "SKU1", "name": "SKU 1", "quantity": 4, "price": 100.0, "cost": 50.0}]),
    )
    # Venda Maio de 2025 (mesmo período do ano anterior)
    sale_2025 = Sale(
        company_id=company_id,
        erp_order_id="ORD-2025-1",
        issue_date=date(2025, 5, 10),
        total_value=300.0,
        freight_value=0.0,
        channel="MERCADO LIVRE",
        status="concluido",
        items=json.dumps([{"code": "SKU1", "name": "SKU 1", "quantity": 3, "price": 100.0, "cost": 50.0}]),
    )

    # Cadastra Meta Mensal de R$ 500,00 para Maio/2026
    smart_goal = SmartGoal(
        company_id=company_id,
        year=2026,
        month=5,
        target_revenue=500.0,
        target_orders=5,
        target_items=5,
        status="active",
    )

    db_session.add_all([sale_2026, sale_2025, smart_goal])
    db_session.commit()

    dash = DashboardService.get_dashboard(
        session=db_session,
        company_id=company_id,
        start_date=date(2026, 5, 1),
        end_date=date(2026, 5, 15),
        include_previous=True,
        comparison_type="same_period_last_year",
        include_goal=True,
    )

    # Verifica resolução automática do ano anterior (2025)
    assert dash.previous is not None
    assert dash.previous.start_date == date(2025, 5, 1)
    assert dash.previous.end_date == date(2025, 5, 15)
    assert dash.previous.kpis.total_revenue == 300.0

    # Verifica comparativo com a meta mensal
    assert dash.goal is not None
    assert dash.goal.year == 2026
    assert dash.goal.month == 5
    assert dash.goal.target_revenue == 500.0
    assert dash.goal.actual_revenue == 400.0
    assert dash.goal.achievement_percent == 80.0  # 400 / 500 * 100
    assert dash.goal.revenue_gap == -100.0        # 400 - 500


def test_sop_preview_contract_and_reconciliation(db_session: Session):
    """
    Testa o endpoint e serviço de prévia S&OP antes da importação para Luneta:
    - Retorna produtos planejados na matriz S&OP com volumes e impactos
    - Calcula delta de volume contra as metas já estabelecidas no SmartGoal
    """
    company_id = 4
    year = 2026
    month = 7

    # Cria aba S&OP
    sheet = SOPSheet(
        company_id=company_id,
        name="Aba Teste S&OP",
        start_year=2026,
        start_month=1,
        end_year=2026,
        end_month=12,
        display_order=1,
    )
    db_session.add(sheet)
    db_session.commit()
    db_session.refresh(sheet)

    # Cria produtos na aba
    sp1 = SOPSheetProduct(sheet_id=sheet.id, material_id=101, display_order=1)
    sp2 = SOPSheetProduct(sheet_id=sheet.id, material_id=102, display_order=2)
    db_session.add_all([sp1, sp2])

    # Cria metas do S&OP (Targets) para 07/2026
    t1 = SOPTarget(company_id=company_id, sheet_id=sheet.id, material_id=101, year=year, month=month, target_qty=50)
    t2 = SOPTarget(company_id=company_id, sheet_id=sheet.id, material_id=102, year=year, month=month, target_qty=80)
    db_session.add_all([t1, t2])

    # Cria itens correspondentes no Inventário com product_name
    inv1 = Inventory(company_id=company_id, material_id=101, sku="SKU-101", product_name="Produto 101", cost_price=25.0)
    inv2 = Inventory(company_id=company_id, material_id=102, sku="SKU-102", product_name="Produto 102", cost_price=40.0)
    db_session.add_all([inv1, inv2])

    # Cria meta existente no SmartGoal com volume de 30 para SKU-101
    goal = SmartGoal(company_id=company_id, year=year, month=month, target_revenue=1200.0, status="draft")
    db_session.add(goal)
    db_session.commit()
    db_session.refresh(goal)

    gp1 = GoalProduct(goal_id=goal.id, product_code="SKU-101", product_name="Produto 101", target_volume=30)
    db_session.add(gp1)
    db_session.commit()

    # Executa prévia do S&OP
    preview = GoalsService.get_sop_preview(
        session=db_session,
        year=year,
        month=month,
        company_id=company_id,
        sheet_id=sheet.id,
    )

    assert preview.sheet_name == "Aba Teste S&OP"
    assert preview.total_products_count == 2
    assert preview.matched_skus_count == 2
    assert preview.total_target_volume == 130  # 50 + 80

    preview_by_sku = {p.sku: p for p in preview.products}
    assert "SKU-101" in preview_by_sku
    assert preview_by_sku["SKU-101"].sop_target_volume == 50
    assert preview_by_sku["SKU-101"].current_goal_volume == 30
    assert preview_by_sku["SKU-101"].delta_volume == 20  # +20 em relação à meta atual
    assert preview_by_sku["SKU-101"].is_new_in_goal is False

    assert "SKU-102" in preview_by_sku
    assert preview_by_sku["SKU-102"].sop_target_volume == 80
    assert preview_by_sku["SKU-102"].current_goal_volume == 0
    assert preview_by_sku["SKU-102"].delta_volume == 80
    assert preview_by_sku["SKU-102"].is_new_in_goal is True  # SKU novo na meta
