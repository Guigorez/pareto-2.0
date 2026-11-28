import pytest
from datetime import date, datetime
import json
from sqlmodel import Session, create_engine
from sqlmodel.pool import StaticPool

from app.modules.config.models import AppConfig
from app.modules.inventory.models import Inventory, ProductProfile
from app.modules.finance.marketplace.models import MarketplaceSalesUpload
from app.modules.sales.models import AdSpend, AdsProductGroup, AdsProductGroupItem, Sale, SaleItem
from app.modules.sales.dashboard_service import DashboardService, _dashboard_cache
from app.modules.sales.analytics_service import AnalyticsService
from app.modules.sales.schemas import DashboardResponse


@pytest.fixture(name="dashboard_reconciliation_db")
def fixture_dashboard_reconciliation_db():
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

    with Session(engine) as session:
        # Fixture sem impostos/DIFAL para validar faturamento bruto - CMV
        session.add_all([
            AppConfig(company_id=1, key="tax_percent", value="0.0"),
            AppConfig(company_id=1, key="marketplace_ML_difal", value="0.0"),
            AppConfig(company_id=1, key="marketplace_SHOPEE_difal", value="0.0"),
            AppConfig(company_id=1, key="state_PE_difal", value="0.0"),
        ])

        # Sale 1: Concluida - Channel: MERCADO LIVRE - Items: R$ 100, Freight: R$ 20 -> Total: R$ 120
        # UF: SP, City: Sao Paulo
        s1 = Sale(
            company_id=1,
            erp_order_id="ORD-001",
            issue_date=datetime(2026, 4, 10, 10, 0, 0),
            total_value=120.0,
            channel="MERCADO LIVRE ANIMO SHOP",
            status="concluido",
            items_count=2,
            items=json.dumps([
                {"code": "SKU-A", "name": "Produto Alfa", "quantity": 2, "price": 50.0, "total": 100.0, "cost": 30.0}
            ]),
            uf="SP",
            city="Sao Paulo",
            freight_value=20.0,
        )

        # Sale 2: Concluida - Channel: SHOPEE - Items: R$ 200, Freight: R$ 40 -> Total: R$ 240
        # UF: RJ, City: Rio de Janeiro
        s2 = Sale(
            company_id=1,
            erp_order_id="ORD-002",
            issue_date=datetime(2026, 4, 15, 14, 0, 0),
            total_value=240.0,
            channel="SHOPEE",
            status="entregue",
            items_count=1,
            items=json.dumps([
                {"code": "SKU-B", "name": "Produto Beta", "quantity": 1, "price": 200.0, "total": 200.0, "cost": 80.0}
            ]),
            uf="RJ",
            city="Rio de Janeiro",
            freight_value=40.0,
        )

        # Sale 3: Cancelada - Must be completely excluded from revenue and margin
        s3 = Sale(
            company_id=1,
            erp_order_id="ORD-003",
            issue_date=datetime(2026, 4, 16, 16, 0, 0),
            total_value=500.0,
            channel="MERCADO LIVRE",
            status="cancelado",
            items_count=5,
            items=json.dumps([
                {"code": "SKU-C", "name": "Produto Cancelado", "quantity": 5, "price": 100.0, "total": 500.0, "cost": 50.0}
            ]),
            uf="MG",
            city="Belo Horizonte",
            freight_value=50.0,
        )

        # Sale 4: Previous Period (March 2026) for comparative testing
        s4 = Sale(
            company_id=1,
            erp_order_id="ORD-004",
            issue_date=datetime(2026, 3, 15, 11, 0, 0),
            total_value=150.0,
            channel="MERCADO LIVRE",
            status="concluido",
            items_count=1,
            items=json.dumps([
                {"code": "SKU-A", "name": "Produto Alfa", "quantity": 1, "price": 130.0, "total": 130.0, "cost": 40.0}
            ]),
            uf="SP",
            city="Campinas",
            freight_value=20.0,
        )

        session.add_all([s1, s2, s3, s4])
        session.commit()
        yield session


def test_dashboard_reconciliation_total_revenue_includes_freight_and_excludes_cancelled(dashboard_reconciliation_db):
    session = dashboard_reconciliation_db

    # 1. Base Dashboard (Sem filtros): include_products=True (caminho principal)
    resp: DashboardResponse = DashboardService.get_dashboard(
        session=session,
        company_id=1,
        start_date=date(2026, 4, 1),
        end_date=date(2026, 4, 30),
        include_products=True,
        include_previous=True,
        previous_start=date(2026, 3, 1),
        previous_end=date(2026, 3, 31),
    )

    # Validacoes Faturamento Topo: R$ 120 + R$ 240 = R$ 360.0 (inclui frete, exclui cancelado)
    assert resp.kpis.total_revenue == 360.0
    assert resp.kpis.total_orders == 2
    # Custo: (2 * 30) + (1 * 80) = 60 + 80 = 140.0
    # Gross Profit = 360 - 140 = 220.0
    # Gross Margin % = (220 / 360) * 100 = 61.11%
    assert resp.kpis.gross_margin_percent == 61.11
    assert resp.kpis.net_margin_percent == 61.11

    # Validacao Comparativo (Anterior):
    # s4 total_value = 150.0, cost = 40.0, profit = 110.0 -> margin = 110 / 150 * 100 = 73.33%
    assert resp.previous is not None
    assert resp.previous.kpis.total_revenue == 150.0
    assert resp.previous.kpis.gross_margin_percent == 73.33
    assert resp.previous.kpis.net_margin_percent == 73.33

    # 2. Filtro de Canal: channel='MERCADO LIVRE'
    resp_ml = DashboardService.get_dashboard(
        session=session,
        company_id=1,
        start_date=date(2026, 4, 1),
        end_date=date(2026, 4, 30),
        include_products=True,
        channel="MERCADO LIVRE",
    )
    assert resp_ml.kpis.total_revenue == 120.0
    assert resp_ml.kpis.total_orders == 1
    # Cost = 60.0, Profit = 60.0 -> margin = 50.0%
    assert resp_ml.kpis.gross_margin_percent == 50.0

    # 3. Filtro Neutro: channel='Todos' neutraliza e mantem faturamento integral (R$ 360.0)
    resp_todos = DashboardService.get_dashboard(
        session=session,
        company_id=1,
        start_date=date(2026, 4, 1),
        end_date=date(2026, 4, 30),
        include_products=True,
        channel="Todos",
    )
    assert resp_todos.kpis.total_revenue == 360.0
    assert resp_todos.kpis.total_orders == 2

    # 4. Filtro por Produto: product_search='Alfa'
    resp_prod = DashboardService.get_dashboard(
        session=session,
        company_id=1,
        start_date=date(2026, 4, 1),
        end_date=date(2026, 4, 30),
        include_products=True,
        product_search="Alfa",
    )
    assert resp_prod.kpis.total_orders == 1
    assert resp_prod.kpis.total_revenue == 120.0


def test_dashboard_reconciliation_realistic_expenses_and_ads_breakdown():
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

    with Session(engine) as session:
        session.add_all([
            AppConfig(company_id=2, key="tax_percent", value="10.0"),
            AppConfig(company_id=2, key="marketplace_ML_difal", value="0.0"),
            AppConfig(company_id=2, key="commission_percent", value="15.0"),
            AppConfig(company_id=2, key="marketplace_MERCADO LIVRE_commission", value="16.0"),
            AppConfig(company_id=2, key="freight_percent", value="5.0"),
        ])

        session.add_all([
            Inventory(company_id=2, material_id=201, product_name="Produto Especial", sku="SKU-ESP", cost_price=40.0),
            ProductProfile(company_id=2, product_sku="SKU-ESP", tax_credit=3.0),
        ])

        session.add_all([
            AdSpend(company_id=2, product_sku="SKU-ESP", spend_date=date(2026, 4, 10), channel="MERCADO LIVRE", spent=25.0),
            AdSpend(company_id=2, product_sku="SKU-ESP", spend_date=date(2026, 3, 15), channel="MERCADO LIVRE", spent=20.0),
        ])

        session.add_all([
            Sale(
                company_id=2,
                erp_order_id="ORD-020",
                issue_date=datetime(2026, 4, 10, 10, 0, 0),
                total_value=200.0,
                channel="MERCADO LIVRE",
                status="concluido",
                items_count=2,
                items=json.dumps([{"code": "SKU-ESP", "name": "Produto Especial", "quantity": 2, "price": 90.0, "total": 180.0, "cost": 40.0}]),
                uf="SP",
                city="Sao Paulo",
                freight_value=20.0,
            ),
            Sale(
                company_id=2,
                erp_order_id="ORD-021",
                issue_date=datetime(2026, 3, 15, 10, 0, 0),
                total_value=200.0,
                channel="MERCADO LIVRE",
                status="concluido",
                items_count=2,
                items=json.dumps([{"code": "SKU-ESP", "name": "Produto Especial", "quantity": 2, "price": 90.0, "total": 180.0, "cost": 40.0}]),
                uf="SP",
                city="Sao Paulo",
                freight_value=20.0,
            ),
        ])
        session.commit()

        # Execucao sem busca de produto:
        resp = DashboardService.get_dashboard(
            session=session,
            company_id=2,
            start_date=date(2026, 4, 1),
            end_date=date(2026, 4, 30),
            include_products=True,
            include_previous=True,
            previous_start=date(2026, 3, 1),
            previous_end=date(2026, 3, 31),
        )

        # Topo Faturamento e Margem Comercial (com deducoes reais e ads no topo):
        # Faturamento total com frete: R$ 200,00
        # Custo Comercial Total: CMV (80) + Comissao (32) + Frete (10) + Imposto (20) + Ads (25) - Credito (6) = 159.0
        # Margem Comercial Atual: (200 - 159) / 200 = 20.5%
        assert resp.kpis.total_revenue == 200.0
        assert resp.kpis.gross_margin_percent == 20.5
        assert resp.kpis.net_margin_percent == 20.5

        # Comparativo: calculo homologo de Margem Comercial (com deducoes reais e ads no topo):
        # Custo Comercial Total Anterior: CMV (80) + Comissao (32) + Frete (10) + Imposto (20) + Ads (20) - Credito (6) = 154.0
        # Margem Comercial Anterior: (200 - 154) / 200 = 23.0%
        assert resp.previous is not None
        assert resp.previous.kpis.total_revenue == 200.0
        assert resp.previous.kpis.gross_margin_percent == 23.0
        assert resp.previous.net_margin_percent == 23.0 if hasattr(resp.previous, "net_margin_percent") else resp.previous.kpis.net_margin_percent == 23.0

        # Tabela de Top Produtos: calculo detalhado com deducoes, impostos e ads
        assert len(resp.top_products) == 1
        p = resp.top_products[0]
        assert p.margin_percent == 20.5

        # Tabela de Canais: canal reflete deducoes e ads
        assert len(resp.channel_performance) == 1
        ch = resp.channel_performance[0]
        assert ch.margin_percent == 20.5
        assert ch.margin_amount == 41.0


def test_dashboard_reconciliation_product_search_margin_symmetry_with_expenses_and_ads():
    """
    Garante a homogeneidade e simetria de definicao de margem nos KPIs de topo
    quando ha busca por produto e filtro por canal, com despesas e Ads > 0 em ambos os periodos.
    O periodo anterior DEVE usar a mesma base deduzida (Margem Real) do produto e canal,
    evitando deltas artificiais decorrentes de comparar margem liquida com margem bruta CMV.
    """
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

    with Session(engine) as session:
        session.add_all([
            AppConfig(company_id=3, key="tax_percent", value="10.0"),
            AppConfig(company_id=3, key="marketplace_ML_difal", value="0.0"),
            AppConfig(company_id=3, key="commission_percent", value="15.0"),
            AppConfig(company_id=3, key="marketplace_MERCADO LIVRE_commission", value="16.0"),
            AppConfig(company_id=3, key="freight_percent", value="5.0"),
        ])

        session.add_all([
            Inventory(company_id=3, material_id=301, product_name="Produto Simetrico", sku="SKU-SYM", cost_price=40.0),
            ProductProfile(company_id=3, product_sku="SKU-SYM", tax_credit=3.0),
        ])

        # Ads spend em ambos os periodos (Abril = R$ 25,00, Marco = R$ 20,00)
        session.add_all([
            AdSpend(company_id=3, product_sku="SKU-SYM", spend_date=date(2026, 4, 10), channel="MERCADO LIVRE", spent=25.0),
            AdSpend(company_id=3, product_sku="SKU-SYM", spend_date=date(2026, 3, 15), channel="MERCADO LIVRE", spent=20.0),
        ])

        # Vendas homologas nos dois periodos: R$ 200,00 cada (2 un x R$ 90 + R$ 20 frete)
        session.add_all([
            Sale(
                company_id=3,
                erp_order_id="ORD-301",
                issue_date=datetime(2026, 4, 10, 10, 0, 0),
                total_value=200.0,
                channel="MERCADO LIVRE",
                status="concluido",
                items_count=2,
                items=json.dumps([{"code": "SKU-SYM", "name": "Produto Simetrico", "quantity": 2, "price": 90.0, "total": 180.0, "cost": 40.0}]),
                uf="SP",
                city="Sao Paulo",
                freight_value=20.0,
            ),
            Sale(
                company_id=3,
                erp_order_id="ORD-302",
                issue_date=datetime(2026, 3, 15, 10, 0, 0),
                total_value=200.0,
                channel="MERCADO LIVRE",
                status="concluido",
                items_count=2,
                items=json.dumps([{"code": "SKU-SYM", "name": "Produto Simetrico", "quantity": 2, "price": 90.0, "total": 180.0, "cost": 40.0}]),
                uf="SP",
                city="Sao Paulo",
                freight_value=20.0,
            ),
        ])
        session.commit()

        resp = DashboardService.get_dashboard(
            session=session,
            company_id=3,
            start_date=date(2026, 4, 1),
            end_date=date(2026, 4, 30),
            include_products=True,
            include_previous=True,
            previous_start=date(2026, 3, 1),
            previous_end=date(2026, 3, 31),
            product_search="SKU-SYM",
            channel="MERCADO LIVRE",
        )

        # 1. Faturamentos de topo proporcionais ao produto pesquisado e canal
        assert resp.kpis.total_revenue == 200.0
        assert resp.previous is not None
        assert resp.previous.kpis.total_revenue == 200.0

        # 2. Periodo Atual: Margem Real do produto com despesas e Ads
        # CMV = 80.0, Deducoes = 56.4, Credito = 2.4, Ads = 25.0 -> Custo Total = 159.0
        # Lucro = 200.0 - 159.0 = 41.0 -> Margem = 20.5%
        assert resp.kpis.gross_margin_percent == 20.5
        assert resp.kpis.net_margin_percent == 20.5

        # 3. Periodo Anterior: DEVE usar a mesma definicao simetrica (Margem Real do produto e canal)
        # CMV = 80.0, Deducoes = 56.4, Credito = 2.4, Ads = 20.0 -> Custo Total = 154.0
        # Lucro = 200.0 - 154.0 = 46.0 -> Margem = 23.0%
        # Se o periodo anterior usar CMV puro (60.0%), a assercao abaixo falhara antes da correcao!
        assert resp.previous.kpis.average_cost == 154.0
        assert resp.previous.kpis.gross_margin_percent == 23.0
        assert resp.previous.kpis.net_margin_percent == 23.0

        # 4. Comparabilidade: delta reflete estritamente a diferenca de R$ 5,00 em Ads (-2.5 p.p.)
        margin_delta = round(resp.kpis.gross_margin_percent - resp.previous.kpis.gross_margin_percent, 2)
        assert margin_delta == -2.5


def test_dashboard_reconciliation_multi_item_order_no_double_proration_and_ads_isolation():
    """
    TDD Test: Reproduz o caso do QA para garantir que:
    1. Em pedido com múltiplos SaleItems (A=100, B=100, frete=20, total=220), a busca por SKU-A
       retorna R$ 110,00 (100 + 10 de frete rateado) e NÃO R$ 55,00 decorrente de duplo rateio.
    2. O mesmo comportamento vale para o período anterior (Março) e tanto para ORM SaleItem quanto para JSON.
    3. Ads spend de outros produtos (ex: SKU-B com R$ 50) NÃO vazam para o custo do produto pesquisado (SKU-A com R$ 25).
    """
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

    with Session(engine) as session:
        session.add_all([
            AppConfig(company_id=4, key="tax_percent", value="10.0"),
            AppConfig(company_id=4, key="marketplace_ML_difal", value="0.0"),
            AppConfig(company_id=4, key="commission_percent", value="15.0"),
            AppConfig(company_id=4, key="marketplace_MERCADO LIVRE_commission", value="16.0"),
            AppConfig(company_id=4, key="freight_percent", value="5.0"),
        ])

        session.add_all([
            Inventory(company_id=4, material_id=401, product_name="Produto Alpha", sku="SKU-A", cost_price=40.0),
            Inventory(company_id=4, material_id=402, product_name="Produto Beta", sku="SKU-B", cost_price=40.0),
        ])

        # Ads spend:
        # SKU-A: R$ 25 em Abril, R$ 20 em Marco
        # SKU-B: R$ 50 em Abril, R$ 40 em Marco (NAO pode vazar para SKU-A)
        session.add_all([
            AdSpend(company_id=4, product_sku="SKU-A", spend_date=date(2026, 4, 10), channel="MERCADO LIVRE", spent=25.0),
            AdSpend(company_id=4, product_sku="SKU-B", spend_date=date(2026, 4, 10), channel="MERCADO LIVRE", spent=50.0),
            AdSpend(company_id=4, product_sku="SKU-A", spend_date=date(2026, 3, 15), channel="MERCADO LIVRE", spent=20.0),
            AdSpend(company_id=4, product_sku="SKU-B", spend_date=date(2026, 3, 15), channel="MERCADO LIVRE", spent=40.0),
        ])

        # Pedido ORM SaleItem em Abril e Marco: A=100, B=100, frete=20, total=220
        s_curr = Sale(
            company_id=4, erp_order_id="ORD-MULTI-CURR", issue_date=datetime(2026, 4, 10, 10, 0, 0),
            total_value=220.0, channel="MERCADO LIVRE", status="concluido", items_count=2, freight_value=20.0,
        )
        s_prev = Sale(
            company_id=4, erp_order_id="ORD-MULTI-PREV", issue_date=datetime(2026, 3, 15, 10, 0, 0),
            total_value=220.0, channel="MERCADO LIVRE", status="concluido", items_count=2, freight_value=20.0,
        )
        session.add_all([s_curr, s_prev])
        session.commit()
        session.refresh(s_curr)
        session.refresh(s_prev)

        session.add_all([
            SaleItem(sale_id=s_curr.id, company_id=4, code="SKU-A", name="Produto Alpha", quantity=1, price=100.0, total=100.0, cost=40.0),
            SaleItem(sale_id=s_curr.id, company_id=4, code="SKU-B", name="Produto Beta", quantity=1, price=100.0, total=100.0, cost=40.0),
            SaleItem(sale_id=s_prev.id, company_id=4, code="SKU-A", name="Produto Alpha", quantity=1, price=100.0, total=100.0, cost=40.0),
            SaleItem(sale_id=s_prev.id, company_id=4, code="SKU-B", name="Produto Beta", quantity=1, price=100.0, total=100.0, cost=40.0),
        ])
        session.commit()

        resp = DashboardService.get_dashboard(
            session=session,
            company_id=4,
            start_date=date(2026, 4, 1),
            end_date=date(2026, 4, 30),
            include_products=True,
            include_previous=True,
            previous_start=date(2026, 3, 1),
            previous_end=date(2026, 3, 31),
            product_search="SKU-A",
            channel="MERCADO LIVRE",
        )

        # 1. Sem duplo rateio: Faturamento do produto pesquisado deve ser 110.0 (100 + 10 de frete), NAO 55.0!
        assert resp.kpis.total_revenue == 110.0
        assert resp.previous is not None
        assert resp.previous.kpis.total_revenue == 110.0

        # 2. Top products table reflete exatamente 110.0
        assert len(resp.top_products) == 1
        assert resp.top_products[0].total_revenue == 110.0

        # 3. Isolamento de Ads: Custo de SKU-A deve incluir apenas R$ 25 de Ads (Abril) e R$ 20 (Marco), NAO os R$ 50/40 de SKU-B!
        # Custo Abril = CMV 40 + Deducoes 33 (tax 11 + comm 16 + frete 5.5 + log 0.5) + Ads 25 = 98.0
        # Lucro Abril = 110.0 - 98.0 = 12.0 -> Margem = 10.91% -> round 10.9%
        assert resp.kpis.average_cost == 98.0
        assert resp.kpis.gross_margin_percent == 10.91 or resp.kpis.gross_margin_percent == 10.9

        # Custo Marco = CMV 40 + Deducoes 33 + Ads 20 = 93.0
        # Lucro Marco = 110.0 - 93.0 = 17.0 -> Margem = 15.45% -> round 15.5%
        assert resp.previous.kpis.average_cost == 93.0
        assert resp.previous.kpis.gross_margin_percent == 15.45 or resp.previous.kpis.gross_margin_percent == 15.5


def test_dashboard_reconciliation_missing_inventory_costs_falls_back_gracefully():
    """
    Verifica comportamento em ausencia de custos:
    Quando nao ha CMV no cadastro de materiais nem no pedido,
    o CMV e tratado como 0.0 sem quebrar; deducoes e Ads continuam sendo aplicados.
    """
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

    with Session(engine) as session:
        session.add_all([
            AppConfig(company_id=5, key="tax_percent", value="10.0"),
            AppConfig(company_id=5, key="marketplace_ML_difal", value="0.0"),
            AppConfig(company_id=5, key="commission_percent", value="16.0"),
            AppConfig(company_id=5, key="freight_percent", value="5.0"),
        ])

        # Produto sem cadastro em Inventory (sem CMV)
        s = Sale(
            company_id=5, erp_order_id="ORD-NO-COST", issue_date=datetime(2026, 4, 10, 10, 0, 0),
            total_value=100.0, channel="MERCADO LIVRE", status="concluido", items_count=1, freight_value=0.0,
            items=json.dumps([{"code": "SKU-NO-COST", "name": "Sem Custo", "quantity": 1, "price": 100.0, "total": 100.0}]),
        )
        session.add(s)
        session.commit()

        resp = DashboardService.get_dashboard(
            session=session,
            company_id=5,
            start_date=date(2026, 4, 1),
            end_date=date(2026, 4, 30),
            include_products=True,
            product_search="SKU-NO-COST",
        )

        assert resp.kpis.total_revenue == 100.0
        # Deducoes: Tax 10% (10) + Comm 16% (16) + Freight 5% (5) = 31.0
        # CMV = 0.0 -> Custo total = 31.0
        # Lucro = 100 - 31.0 = 69.0 -> Margem = 69.0%
        assert resp.kpis.average_cost == 31.0
        assert resp.kpis.gross_margin_percent == 69.0
        assert resp.kpis.net_margin_percent == 69.0
