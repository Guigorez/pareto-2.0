"""Integration tests verifying the 8.5% general tax + Shopee/ML/PE DIFAL rules across modules."""

import asyncio
import json
from datetime import date, datetime
from types import SimpleNamespace

import pytest
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool
from sqlmodel import SQLModel, Session, create_engine

from app.core.company import Company
from app.modules.bot_query.page_contracts import MarginScenario
from app.modules.bot_query.services.margin import simulate_margin
from app.modules.config.models import AppConfig
from app.modules.finance.dre_service import DREService
from app.modules.finance.marketplace.models import MarketplaceSalesUpload
from app.modules.inventory.models import Inventory, ProductProfile
from app.modules.sales.ads_service import AdsService
from app.modules.sales.analytics_context import get_financial_configs
from app.modules.sales.analytics_service import AnalyticsService
from app.modules.sales.goals_service import GoalsService
from app.modules.sales.models import (
    AdSpend,
    AdsPlan,
    AdsProductGroup,
    AdsProductGroupItem,
    GoalProduct,
    Sale,
    SaleItem,
    SmartGoal,
)
from app.modules.sales.sop_finance import calculate_sop_financials


@pytest.fixture
def tax_db():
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
    AdsPlan.__table__.create(engine)
    Sale.__table__.create(engine)
    SaleItem.__table__.create(engine)
    SmartGoal.__table__.create(engine)
    GoalProduct.__table__.create(engine)

    with Session(engine) as session:
        # Leave AppConfig empty for tax/DIFAL keys to verify Pareto/Luneta defaults:
        # 8.5% general + 1.0% Shopee DIFAL + 1.5% ML DIFAL + 5.0% PE DIFAL.
        session.add_all([
            AppConfig(company_id=1, key="commission_percent", value="0.0"),
            AppConfig(company_id=1, key="freight_percent", value="0.0"),
            AppConfig(company_id=1, key="marketplace_SHOPEE_commission", value="0.0"),
            AppConfig(company_id=1, key="marketplace_ML_commission", value="0.0"),
            AppConfig(company_id=1, key="marketplace_MAGALU_commission", value="0.0"),
            AppConfig(company_id=1, key="marketplace_SHOPEE_freight", value="0.0"),
            AppConfig(company_id=1, key="marketplace_ML_freight", value="0.0"),
            AppConfig(company_id=1, key="marketplace_MAGALU_freight", value="0.0"),
        ])

        session.add(
            Inventory(
                company_id=1,
                material_id=101,
                product_name="Produto Teste",
                sku="SKU-TAX",
                cost_price=40.0,
            )
        )
        session.add(ProductProfile(company_id=1, product_sku="SKU-TAX", tax_credit=0.0))

        # 4 sales of R$ 100 each (cost 40 each):
        # 1) Shopee + PE => 8.5 + 1.0 + 5.0 = 14.5% (tax 14.50, margin 45.50)
        # 2) ML + SP     => 8.5 + 1.5 + 0.0 = 10.0% (tax 10.00, margin 50.00)
        # 3) ML + PE     => 8.5 + 1.5 + 5.0 = 15.0% (tax 15.00, margin 45.00)
        # 4) Magalu + PE => 8.5 + 0.0 + 5.0 = 13.5% (tax 13.50, margin 46.50)
        sales = [
            Sale(
                id=1,
                company_id=1,
                erp_order_id="T-1",
                issue_date=datetime(2026, 11, 2, 10, 0, 0),
                channel="SHOPEE",
                status="aprovado",
                total_value=100.0,
                items_count=1,
                uf="PE",
            ),
            Sale(
                id=2,
                company_id=1,
                erp_order_id="T-2",
                issue_date=datetime(2026, 11, 3, 10, 0, 0),
                channel="MERCADO LIVRE",
                status="aprovado",
                total_value=100.0,
                items_count=1,
                uf="SP",
            ),
            Sale(
                id=3,
                company_id=1,
                erp_order_id="T-3",
                issue_date=datetime(2026, 11, 4, 10, 0, 0),
                channel="MERCADO LIVRE",
                status="aprovado",
                total_value=100.0,
                items_count=1,
                uf="PE",
            ),
            Sale(
                id=4,
                company_id=1,
                erp_order_id="T-4",
                issue_date=datetime(2026, 11, 5, 10, 0, 0),
                channel="MAGALU",
                status="aprovado",
                total_value=100.0,
                items_count=1,
                uf="PE",
            ),
        ]
        session.add_all(sales)
        session.add_all([
            SaleItem(company_id=1, sale_id=1, code="SKU-TAX", name="Produto Teste", quantity=1, price=100.0, cost=40.0),
            SaleItem(company_id=1, sale_id=2, code="SKU-TAX", name="Produto Teste", quantity=1, price=100.0, cost=40.0),
            SaleItem(company_id=1, sale_id=3, code="SKU-TAX", name="Produto Teste", quantity=1, price=100.0, cost=40.0),
            SaleItem(company_id=1, sale_id=4, code="SKU-TAX", name="Produto Teste", quantity=1, price=100.0, cost=40.0),
        ])
        session.commit()
        yield session

    AnalyticsService.clear_cache()


def test_default_financial_configs_expose_tax_and_difal_defaults(tax_db):
    configs = get_financial_configs(tax_db, company_id=1)
    assert configs["tax_percent"] == 8.5
    assert configs["marketplace_SHOPEE_difal"] == 1.0
    assert configs["marketplace_ML_difal"] == 1.5
    assert configs["state_PE_difal"] == 5.0


def test_sales_channel_breakdown_top_products_and_ads_apply_channel_and_pe_difal(tax_db):
    breakdown = AnalyticsService.get_product_channel_breakdown(
        session=tax_db,
        sku="SKU-TAX",
        start_date=date(2026, 11, 1),
        end_date=date(2026, 11, 30),
        company_id=1,
    )
    by_ch = {row["channel"]: row for row in breakdown}
    assert by_ch["SHOPEE"]["tax_amount"] == pytest.approx(14.50)
    assert by_ch["SHOPEE"]["margin_amount"] == pytest.approx(45.50)
    assert by_ch["MERCADO LIVRE"]["tax_amount"] == pytest.approx(25.00)  # 10.00 (SP) + 15.00 (PE)
    assert by_ch["MERCADO LIVRE"]["margin_amount"] == pytest.approx(95.00)
    assert by_ch["MAGALU"]["tax_amount"] == pytest.approx(13.50)
    assert by_ch["MAGALU"]["margin_amount"] == pytest.approx(46.50)

    products, total_rev, total_cost, _ = AnalyticsService.get_top_products_v2(
        session=tax_db,
        start_date=date(2026, 11, 1),
        end_date=date(2026, 11, 30),
        company_id=1,
    )
    assert total_rev == pytest.approx(400.0)
    # CMV = 160 + Taxes = 53.0 (14.5 + 10.0 + 15.0 + 13.5) => 213.0
    assert total_cost == pytest.approx(213.0)
    assert products[0].margin_percent == pytest.approx((187.0 / 400.0) * 100, abs=0.1)

    ads_kpis = AdsService.get_dashboard(
        session=tax_db,
        company_id=1,
        start_date=date(2026, 11, 1),
        end_date=date(2026, 11, 30),
    )
    assert ads_kpis.margin_without_ads == pytest.approx((187.0 / 400.0) * 100, abs=0.1)


def test_luneta_pricing_and_realized_progress_apply_tax_rules(tax_db):
    goal = SmartGoal(id=1, company_id=1, year=2026, month=11, status="active")
    tax_db.add(goal)
    tax_db.add(
        GoalProduct(
            company_id=1,
            goal_id=1,
            product_code="SKU-TAX",
            product_name="Produto Teste",
            target_volume=10,
            weekly_config=json.dumps([
                {"period": 45, "volume": 10, "price": 100.0, "target_margin": 20.0}
            ]),
        )
    )
    tax_db.commit()

    # Luneta Shopee target price: cost 40 / (1 - (0.085 + 0.01 + 0.20)) = 40 / 0.705
    configs = get_financial_configs(tax_db, company_id=1)
    shopee_prices = AnalyticsService._get_luneta_shopee_prices(
        session=tax_db,
        company_id=1,
        configs=configs,
        inv_costs={"SKU-TAX": 40.0, "101": 40.0},
        sku_to_material_id={"SKU-TAX": "101"},
    )
    assert shopee_prices[("SKU-TAX", 45)] == pytest.approx(round(40.0 / 0.705, 2), abs=0.02)

    # Realized Luneta progress: 400 rev - 160 cmv - 53 taxes = 187.00
    progress = GoalsService.get_goal_progress(tax_db, year=2026, month=11, company_id=1)
    assert progress["total_actual_margin_brl"] == pytest.approx(187.0)
    assert progress["total_actual_margin_pct"] == pytest.approx(46.75)


def test_simulate_margin_uses_channel_difal_without_pe(tax_db):
    shopee_res = simulate_margin(
        tax_db,
        company_id=1,
        scenario=MarginScenario(
            unit_price=100.0,
            unit_cost=40.0,
            marketplace="SHOPEE",
            volume=1,
            freight_per_unit=0.0,
        ),
    )
    assert shopee_res["taxes"] == pytest.approx(9.50)

    ml_res = simulate_margin(
        tax_db,
        company_id=1,
        scenario=MarginScenario(
            unit_price=100.0,
            unit_cost=40.0,
            marketplace="ML",
            volume=1,
            freight_per_unit=0.0,
        ),
    )
    assert ml_res["taxes"] == pytest.approx(10.00)

    magalu_res = simulate_margin(
        tax_db,
        company_id=1,
        scenario=MarginScenario(
            unit_price=100.0,
            unit_cost=40.0,
            marketplace="MAGALU",
            volume=1,
            freight_per_unit=0.0,
        ),
    )
    assert magalu_res["taxes"] == pytest.approx(8.50)


def test_sop_defaults_to_8_5_percent_when_tax_percent_omitted():
    row = SimpleNamespace(
        material_id=1,
        product_sku="SKU-SOP",
        product_name="Produto SOP",
        unit_cost=40.0,
        months=[
            SimpleNamespace(
                year=2026,
                month=11,
                consolidated_qty=0,
                forecast_qty=10,
                target_qty=10,
                target_price=100.0,
                planned_purchase_qty=0,
                projected_stock=10,
            )
        ],
    )
    res = calculate_sop_financials(
        rows=[row],
        months=[(2026, 11)],
        catalog_items=[],
        product_profiles=[],
        configs={"commission_percent": "0", "freight_percent": "0", "ads_percent": "0"},
    )
    assert res["monthly"][0]["tax_cost"] == pytest.approx(85.0)  # 8.5% of 1000


def test_dre_estimated_taxes_include_channel_and_pe_difal() -> None:
    def _run_dre() -> None:
        async def _run() -> None:
            engine = create_async_engine("sqlite+aiosqlite:///:memory:")
            session_factory = async_sessionmaker(engine, expire_on_commit=False)
            async with engine.begin() as conn:
                await conn.run_sync(SQLModel.metadata.create_all)

            async with session_factory() as session:
                session.add(
                    Company(
                        id=1,
                        name="Novoon",
                        slug="novoon",
                        erp_server="unused",
                        erp_database="unused",
                        erp_user="unused",
                        erp_password="unused",
                        schema_name="public",
                    )
                )
                session.add_all([
                    Sale(
                        company_id=1,
                        erp_order_id="D-1",
                        issue_date=datetime(2026, 11, 2, 10, 0, 0),
                        channel="SHOPEE",
                        status="aprovado",
                        total_value=100.0,
                        total_cost=40.0,
                        items_count=1,
                        uf="PE",
                    ),
                    Sale(
                        company_id=1,
                        erp_order_id="D-2",
                        issue_date=datetime(2026, 11, 3, 10, 0, 0),
                        channel="MERCADO LIVRE",
                        status="aprovado",
                        total_value=100.0,
                        total_cost=40.0,
                        items_count=1,
                        uf="SP",
                    ),
                    Sale(
                        company_id=1,
                        erp_order_id="D-3",
                        issue_date=datetime(2026, 11, 4, 10, 0, 0),
                        channel="MAGALU",
                        status="aprovado",
                        total_value=100.0,
                        total_cost=40.0,
                        items_count=1,
                        uf="PE",
                    ),
                ])
                await session.commit()

                dre = await DREService.get_dre(
                    session=session,
                    company_id=1,
                    year=2026,
                    month=11,
                    taxes_mode="estimated",
                )
                # Taxes: Shopee+PE (14.50) + ML+SP (10.00) + Magalu+PE (13.50) = 38.00
                # Net revenue = 300.00 - 38.00 = 262.00
                assert dre.gross_revenue == pytest.approx(300.0)
                assert dre.net_revenue == pytest.approx(262.0)

        asyncio.run(_run())

    from unittest.mock import AsyncMock, patch

    with patch.object(DREService, "_table_exists", new=AsyncMock(return_value=True)):
        _run_dre()


def test_ads_luneta_and_dre_align_with_margin_engine_rules() -> None:
    """Verify AdsService, GoalsService (Luneta), and DREService share margin_engine rules, real_freight, and status filtering."""
    from app.modules.sales.period_utils import get_period_number

    AnalyticsService.clear_cache()
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    for model in (
        AppConfig,
        Inventory,
        ProductProfile,
        MarketplaceSalesUpload,
        AdsProductGroup,
        AdsProductGroupItem,
        AdSpend,
        AdsPlan,
        Sale,
        SaleItem,
        SmartGoal,
        GoalProduct,
    ):
        model.__table__.create(engine)

    sale_day = datetime(2026, 11, 4, 10, 0, 0)
    period_num = get_period_number(sale_day.date())
    shopee_rules = json.dumps([
        {"id": "s1", "minPrice": 0, "maxPrice": 9999, "percent": 18, "fixedFee": 4.0, "pixSubsidyPercent": 0}
    ])

    with Session(engine) as session:
        session.add_all([
            AppConfig(company_id=1, key="tax_percent", value="0.0"),
            AppConfig(company_id=1, key="state_PE_difal", value="0.0"),
            AppConfig(company_id=1, key="marketplace_SHOPEE_difal", value="0.0"),
            AppConfig(company_id=1, key="marketplace_ML_difal", value="0.0"),
            AppConfig(company_id=1, key="marketplace_SHOPEE_commission", value="10.0"),
            AppConfig(company_id=1, key="marketplace_SHOPEE_commission_rules", value=shopee_rules),
            AppConfig(company_id=1, key="marketplace_SHOPEE_erp_subsidy", value="5.0"),
            AppConfig(company_id=1, key="marketplace_SHOPEE_freight", value="0.0"),
            AppConfig(company_id=1, key="marketplace_ML_commission", value="16.0"),
            AppConfig(company_id=1, key="marketplace_ML_freight", value="10.0"),
            Inventory(company_id=1, material_id=101, product_name="Produto A", sku="SKU-A", cost_price=40.0),
            ProductProfile(company_id=1, product_sku="SKU-A", tax_credit=2.0),
            AdSpend(company_id=1, product_sku="SKU-A", channel="SHOPEE", marketplace="SHOPEE", spend_date=sale_day.date(), spent=10.0, orders_with_ads=1),
            # 1) Shopee valid sale: rev=100, item raw price=120 -> allocates to 100.
            #    comm = 100*18% + 4 = 22.00; erp_subsidy = 100*5% = 5.00; cost = 40; tax_credit = 2 => margin = 100 - 22 + 5 - 40 + 2 = 45.00
            Sale(id=1, company_id=1, erp_order_id="1", issue_date=sale_day, channel="SHOPEE", status="aprovado", total_value=100.0, total_cost=40.0, items_count=1, uf="SP"),
            # 2) ML valid sale: rev=200, real_freight=35.00 (overrides 10% = 20.00), comm=16% => 32.00;
            #    Inventory cost=40, tax_credit=2 => margin = 200 - 32 - 35 - 40 + 2 = 95.00
            Sale(id=2, company_id=1, erp_order_id="2", issue_date=sale_day, channel="MERCADO LIVRE", status="aprovado", total_value=200.0, total_cost=40.0, items_count=1, real_freight=35.0, uf="SP"),
            # 3) Cancelled sale must be excluded everywhere
            Sale(id=3, company_id=1, erp_order_id="3", issue_date=sale_day, channel="SHOPEE", status="CANCELLED", total_value=500.0, total_cost=100.0, items_count=1, uf="SP"),
            SaleItem(company_id=1, sale_id=1, code="101", name="Produto A", quantity=1, price=120.0, cost=40.0),
            SaleItem(company_id=1, sale_id=2, code="101", name="Produto A", quantity=1, price=200.0, cost=40.0),
            SaleItem(company_id=1, sale_id=3, code="101", name="Produto A", quantity=1, price=500.0, cost=100.0),
            SmartGoal(id=1, company_id=1, year=2026, month=11, status="active"),
            GoalProduct(
                company_id=1,
                goal_id=1,
                product_code="SKU-A",
                product_name="Produto A",
                target_volume=10,
                weekly_config=json.dumps([{"period": period_num, "volume": 10, "price": 100.0, "target_margin": 20.0}]),
            ),
        ])
        session.commit()

        # Total valid rev = 300.0; valid margin without ads = 45 + 95 = 140.0 => 46.7%
        ads_dash = AdsService.get_dashboard(session, company_id=1, start_date=date(2026, 11, 1), end_date=date(2026, 11, 30))
        assert ads_dash.total_sales_revenue == pytest.approx(300.0)
        assert ads_dash.margin_without_ads == pytest.approx(46.7, abs=0.1)

        ads_by_prod = AdsService.get_by_product(session, company_id=1, start_date=date(2026, 11, 1), end_date=date(2026, 11, 30))
        assert len(ads_by_prod) == 1
        assert ads_by_prod[0].revenue == pytest.approx(300.0)
        assert ads_by_prod[0].orders_count == 2
        # (140.0 profit - 10.0 ads) / 300.0 = 43.3%
        assert ads_by_prod[0].margin_percent == pytest.approx(43.3, abs=0.1)

        gp = GoalsService.get_goal_progress(session, year=2026, month=11, company_id=1)
        assert gp["total_sold_volume"] == 2
        assert gp["total_actual_revenue"] == pytest.approx(300.0)
        assert gp["total_actual_margin_brl"] == pytest.approx(140.0)

        gpd = GoalsService.get_goal_performance_detail(session, year=2026, month=11, company_id=1)
        p_row = next(p for p in gpd["products"][0]["periods"] if p["period"] == period_num)
        assert p_row["real_vol"] == 2
        assert p_row["margin_percent"] == pytest.approx(46.7, abs=0.1)

    engine.dispose()

    # DRE async verification with the same rules
    async def _run_dre_check() -> None:
        async_eng = create_async_engine("sqlite+aiosqlite:///:memory:")
        session_factory = async_sessionmaker(async_eng, expire_on_commit=False)
        async with async_eng.begin() as conn:
            await conn.run_sync(SQLModel.metadata.create_all)

        async with session_factory() as adb:
            adb.add(Company(id=1, name="Novoon", slug="novoon", erp_server="u", erp_database="u", erp_user="u", erp_password="u", schema_name="public"))
            adb.add_all([
                AppConfig(company_id=1, key="tax_percent", value="0.0"),
                AppConfig(company_id=1, key="state_PE_difal", value="0.0"),
                AppConfig(company_id=1, key="marketplace_SHOPEE_difal", value="0.0"),
                AppConfig(company_id=1, key="marketplace_ML_difal", value="0.0"),
                AppConfig(company_id=1, key="marketplace_SHOPEE_commission", value="10.0"),
                AppConfig(company_id=1, key="marketplace_SHOPEE_commission_rules", value=shopee_rules),
                AppConfig(company_id=1, key="marketplace_SHOPEE_erp_subsidy", value="5.0"),
                AppConfig(company_id=1, key="marketplace_SHOPEE_freight", value="0.0"),
                AppConfig(company_id=1, key="marketplace_ML_commission", value="16.0"),
                AppConfig(company_id=1, key="marketplace_ML_freight", value="10.0"),
                Sale(id=1, company_id=1, erp_order_id="1", issue_date=sale_day, channel="SHOPEE", status="aprovado", total_value=100.0, total_cost=40.0, items_count=1, uf="SP"),
                Sale(id=2, company_id=1, erp_order_id="2", issue_date=sale_day, channel="MERCADO LIVRE", status="aprovado", total_value=200.0, total_cost=80.0, items_count=1, real_freight=35.0, uf="SP"),
                Sale(id=3, company_id=1, erp_order_id="3", issue_date=sale_day, channel="SHOPEE", status="CANCELLED", total_value=500.0, total_cost=100.0, items_count=1, uf="SP"),
                SaleItem(company_id=1, sale_id=1, code="101", name="Produto A", quantity=1, price=120.0, cost=40.0),
                SaleItem(company_id=1, sale_id=2, code="101", name="Produto A", quantity=1, price=200.0, cost=80.0),
                SaleItem(company_id=1, sale_id=3, code="101", name="Produto A", quantity=1, price=500.0, cost=100.0),
            ])
            await adb.commit()

            dre_hyb = await DREService.get_dre(session=adb, company_id=1, year=2026, month=11, taxes_mode="hybrid")
            hyb_items = {it.key: it.value for blk in dre_hyb.blocks for it in blk.items}
            # gross_revenue = 300.0 (excludes CANCELLED)
            assert dre_hyb.gross_revenue == pytest.approx(300.0)
            # Shopee net comm = 22 - 5 = 17.0; ML comm = 32.0 => total 49.0; ML real_freight = 35.0
            assert hyb_items["taxas_marketplace"] == pytest.approx(49.0)
            assert hyb_items["frete"] == pytest.approx(35.0)

            dre_est = await DREService.get_dre(session=adb, company_id=1, year=2026, month=11, taxes_mode="estimated")
            est_items = {it.key: it.value for blk in dre_est.blocks for it in blk.items}
            assert est_items["taxas_marketplace"] == pytest.approx(49.0)
            # Estimated ignores real_freight, uses 10% ML freight = 20.0
            assert est_items["frete"] == pytest.approx(20.0)

    from unittest.mock import AsyncMock, patch

    with patch.object(DREService, "_table_exists", new=AsyncMock(return_value=True)):
        asyncio.run(_run_dre_check())


def test_product_trends_excludes_cancelled_and_uses_margin_engine() -> None:
    """Verify get_product_trends excludes cancelled orders and computes margins via margin_engine."""
    AnalyticsService.clear_cache()
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    for model in (
        AppConfig,
        Inventory,
        ProductProfile,
        AdsProductGroup,
        AdsProductGroupItem,
        AdSpend,
        AdsPlan,
        Sale,
        SaleItem,
    ):
        model.__table__.create(engine)

    sale_day = datetime(2026, 11, 4, 10, 0, 0)
    shopee_rules = json.dumps([
        {"id": "s1", "minPrice": 0, "maxPrice": 9999, "percent": 18, "fixedFee": 4.0, "pixSubsidyPercent": 0}
    ])

    with Session(engine) as session:
        session.add_all([
            AppConfig(company_id=1, key="tax_percent", value="0.0"),
            AppConfig(company_id=1, key="state_PE_difal", value="0.0"),
            AppConfig(company_id=1, key="marketplace_SHOPEE_difal", value="0.0"),
            AppConfig(company_id=1, key="marketplace_ML_difal", value="0.0"),
            AppConfig(company_id=1, key="marketplace_SHOPEE_commission", value="10.0"),
            AppConfig(company_id=1, key="marketplace_SHOPEE_commission_rules", value=shopee_rules),
            AppConfig(company_id=1, key="marketplace_SHOPEE_erp_subsidy", value="5.0"),
            AppConfig(company_id=1, key="marketplace_SHOPEE_freight", value="0.0"),
            AppConfig(company_id=1, key="marketplace_ML_commission", value="16.0"),
            AppConfig(company_id=1, key="marketplace_ML_freight", value="10.0"),
            Inventory(company_id=1, material_id=101, product_name="Produto A", sku="SKU-A", cost_price=40.0),
            ProductProfile(company_id=1, product_sku="SKU-A", tax_credit=2.0),
            # 1) Shopee valid sale: rev=100, comm=22, erp_subsidy=5, cost=40, tax_credit=2 => profit=45
            Sale(id=1, company_id=1, erp_order_id="1", issue_date=sale_day, channel="SHOPEE", status="aprovado", total_value=100.0, total_cost=40.0, items_count=1, uf="SP"),
            # 2) ML valid sale: rev=200, real_freight=35, comm=32, cost=40, tax_credit=2 => profit=95
            Sale(id=2, company_id=1, erp_order_id="2", issue_date=sale_day, channel="MERCADO LIVRE", status="aprovado", total_value=200.0, total_cost=40.0, items_count=1, real_freight=35.0, uf="SP"),
            # 3) Cancelled sale must be excluded
            Sale(id=3, company_id=1, erp_order_id="3", issue_date=sale_day, channel="SHOPEE", status="CANCELLED", total_value=500.0, total_cost=100.0, items_count=1, uf="SP"),
            SaleItem(company_id=1, sale_id=1, code="101", name="Produto A", quantity=1, price=120.0, cost=40.0),
            SaleItem(company_id=1, sale_id=2, code="101", name="Produto A", quantity=1, price=200.0, cost=40.0),
            SaleItem(company_id=1, sale_id=3, code="101", name="Produto A", quantity=1, price=500.0, cost=100.0),
        ])
        session.commit()

        trends = AnalyticsService.get_product_trends(
            session, date(2026, 11, 1), date(2026, 11, 30), company_id=1, top_n=5
        )
        assert len(trends) == 1
        t = trends[0]
        assert t.current_revenue == pytest.approx(300.0)
        assert t.current_items == 2
        # Profit = 45 + 95 = 140 / 300 = 46.7%
        assert t.margin_percent == pytest.approx(46.7, abs=0.1)

    engine.dispose()
