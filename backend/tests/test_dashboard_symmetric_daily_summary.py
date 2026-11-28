from datetime import date, datetime
import json
from sqlmodel import Session, create_engine
from sqlmodel.pool import StaticPool

from app.modules.config.models import AppConfig
from app.modules.inventory.models import Inventory, ProductProfile
from app.modules.finance.marketplace.models import MarketplaceSalesUpload
from app.modules.sales.models import AdSpend, AdsProductGroup, AdsProductGroupItem, Sale, SaleItem, DailySummary
from app.modules.sales.dashboard_service import DashboardService, _dashboard_cache
from app.modules.sales.analytics_service import AnalyticsService


def test_dashboard_reconciliation_symmetric_margins_with_daily_summary_present():
    """
    Teste de regressao sintetico:
    Com DailySummary populado e com CMV positivo em ambos os periodos (atual e anterior),
    alem de despesas (impostos, comissoes, fretes) e gastos de Ads,
    a resposta completa do dashboard sem filtros deve aplicar a mesma formula de deducoes
    reais e Ads em ambos os periodos, sem assimetria decorrente de DailySummary.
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
    DailySummary.__table__.create(engine)

    with Session(engine) as session:
        # 1. Configuracoes Financeiras (10% imposto, 16% comissao ML, 5% frete)
        session.add_all([
            AppConfig(company_id=6, key="tax_percent", value="10.0"),
            AppConfig(company_id=6, key="marketplace_ML_difal", value="0.0"),
            AppConfig(company_id=6, key="commission_percent", value="15.0"),
            AppConfig(company_id=6, key="marketplace_MERCADO LIVRE_commission", value="16.0"),
            AppConfig(company_id=6, key="freight_percent", value="5.0"),
        ])

        # 2. Cadastro de Materiais (CMV = 40.0, Credito ICMS = 3.0)
        session.add_all([
            Inventory(company_id=6, material_id=601, product_name="Produto Premium", sku="SKU-PREM", cost_price=40.0),
            ProductProfile(company_id=6, product_sku="SKU-PREM", tax_credit=3.0),
        ])

        # 3. Investimento em Ads em ambos os periodos:
        # Periodo Atual (Abril): R$ 25,00
        # Periodo Anterior (Marco): R$ 20,00
        session.add_all([
            AdSpend(company_id=6, product_sku="SKU-PREM", spend_date=date(2026, 4, 10), channel="MERCADO LIVRE", spent=25.0),
            AdSpend(company_id=6, product_sku="SKU-PREM", spend_date=date(2026, 3, 15), channel="MERCADO LIVRE", spent=20.0),
        ])

        # 4. Vendas detalhadas com frete no faturamento:
        # Abril: Total R$ 200,00 (180 itens + 20 frete), CMV 80 (2 un * 40)
        # Marco: Total R$ 200,00 (180 itens + 20 frete), CMV 80 (2 un * 40)
        s_curr = Sale(
            company_id=6,
            erp_order_id="ORD-DS-CURR",
            issue_date=datetime(2026, 4, 10, 10, 0, 0),
            total_value=200.0,
            channel="MERCADO LIVRE",
            status="concluido",
            items_count=2,
            items=json.dumps([{"code": "SKU-PREM", "name": "Produto Premium", "quantity": 2, "price": 90.0, "total": 180.0, "cost": 40.0}]),
            uf="SP",
            city="Sao Paulo",
            freight_value=20.0,
        )
        s_prev = Sale(
            company_id=6,
            erp_order_id="ORD-DS-PREV",
            issue_date=datetime(2026, 3, 15, 10, 0, 0),
            total_value=200.0,
            channel="MERCADO LIVRE",
            status="concluido",
            items_count=2,
            items=json.dumps([{"code": "SKU-PREM", "name": "Produto Premium", "quantity": 2, "price": 90.0, "total": 180.0, "cost": 40.0}]),
            uf="SP",
            city="Sao Paulo",
            freight_value=20.0,
        )
        session.add_all([s_curr, s_prev])

        # 5. DailySummary populado e com CMV positivo em ambos os periodos!
        # Sem a correcao, _calculate_lightweight_period retornava antecipadamente do DailySummary
        # calculando margem sem deducoes e sem Ads: (200 - 80) / 200 = 60.0% no previous!
        # Enquanto o periodo atual detalhado usava total_cost_override com deducoes: 20.5%.
        ds_curr = DailySummary(
            company_id=6,
            summary_date=date(2026, 4, 10),
            total_revenue=200.0,
            total_orders=1,
            total_items=2,
            total_cmv=80.0,
            total_difal=0.0,
            avg_ticket=200.0,
            channel_breakdown=json.dumps({"MERCADO LIVRE": {"revenue": 200.0, "volume": 1}}),
        )
        ds_prev = DailySummary(
            company_id=6,
            summary_date=date(2026, 3, 15),
            total_revenue=200.0,
            total_orders=1,
            total_items=2,
            total_cmv=80.0,
            total_difal=0.0,
            avg_ticket=200.0,
            channel_breakdown=json.dumps({"MERCADO LIVRE": {"revenue": 200.0, "volume": 1}}),
        )
        session.add_all([ds_curr, ds_prev])
        session.commit()

        # Execucao do dashboard SEM FILTROS (caminho padrao que consumia _calculate_lightweight_period):
        resp = DashboardService.get_dashboard(
            session=session,
            company_id=6,
            start_date=date(2026, 4, 1),
            end_date=date(2026, 4, 30),
            include_products=True,
            include_previous=True,
            previous_start=date(2026, 3, 1),
            previous_end=date(2026, 3, 31),
        )

        # 1. Ambos os periodos preservam faturamento integral com frete: R$ 200,00
        assert resp.kpis.total_revenue == 200.0
        assert resp.previous is not None
        assert resp.previous.kpis.total_revenue == 200.0

        # 2. Formula identica de custo com deducoes e Ads em ambos os periodos:
        # Custo Comercial Atual: CMV (80) + Comissao (32) + Frete (10) + Imposto (20) + Ads (25) - Credito (6) = 159.0
        # Margem Atual: (200 - 159) / 200 = 20.5%
        assert resp.kpis.average_cost == 159.0
        assert resp.kpis.gross_margin_percent == 20.5
        assert resp.kpis.net_margin_percent == 20.5

        # Custo Comercial Anterior: CMV (80) + Comissao (32) + Frete (10) + Imposto (20) + Ads (20) - Credito (6) = 154.0
        # Margem Anterior: (200 - 154) / 200 = 23.0% (E NAO 60.0% do DailySummary bruto!)
        assert resp.previous.kpis.average_cost == 154.0
        assert resp.previous.kpis.gross_margin_percent == 23.0
        assert resp.previous.kpis.net_margin_percent == 23.0

        # 3. Comparabilidade rigorosa: Delta reflete estritamente a diferenca de R$ 5,00 de Ads (-2.5 p.p.)
        delta_margin = round(resp.kpis.gross_margin_percent - resp.previous.kpis.gross_margin_percent, 2)
        assert delta_margin == -2.5
