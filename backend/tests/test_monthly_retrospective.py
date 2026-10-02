"""
Tests for Monthly Retrospective Service & Heatmap Generation
"""

from datetime import date, datetime
import json
import pytest
from sqlmodel import Session, SQLModel, create_engine
from sqlalchemy.pool import StaticPool

from app.modules.sales.models import Sale, SmartGoal, AdSpend
from app.modules.sales.retrospective_service import MonthlyRetrospectiveService
from app.modules.mercado_livre.models import MercadoLivreOrder


@pytest.fixture(name="mem_session")
def mem_session_fixture():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Sale.__table__.create(engine)
    SmartGoal.__table__.create(engine)
    MercadoLivreOrder.__table__.create(engine)
    with Session(engine) as session:
        yield session


def test_empty_month_retrospective(mem_session: Session):
    """Should return a valid response structure even when no sales exist."""
    res = MonthlyRetrospectiveService.generate_retrospective(
        session=mem_session,
        company_id=1,
        year=2026,
        month=9,
    )

    assert res.period.year == 2026
    assert res.period.month == 9
    assert res.summary.total_revenue == 0.0
    assert res.summary.total_orders == 0
    assert len(res.heatmap.matrix) == 7
    for row in res.heatmap.matrix:
        assert len(row) == 24
        for cell in row:
            assert cell.orders_count == 0
            assert cell.intensity_level == 0


def test_retrospective_with_sales_and_heatmap(mem_session: Session):
    """Tests sales aggregation, podium, best day, and 7x24 heatmap."""
    company_id = 42

    # Add smart goal
    goal = SmartGoal(
        company_id=company_id,
        year=2026,
        month=9,
        target_revenue=50000.0,
        target_orders=200,
    )
    mem_session.add(goal)

    # Add sales in September 2026
    # 2026-09-15 is a Tuesday (weekday 2 in 0=Dom scheme)
    sale1 = Sale(
        company_id=company_id,
        erp_order_id=101,
        issue_date=date(2026, 9, 15),
        total_value=1200.0,
        total_cost=600.0,
        channel="Mercado Livre",
        status="APPROVED",
        items_count=3,
        items=json.dumps([
            {"code": "SKU-A", "name": "Kit Panelas Titanium", "quantity": 2, "price": 400.0, "cost": 200.0},
            {"code": "SKU-B", "name": "Jogo Facas Chef", "quantity": 1, "price": 400.0, "cost": 200.0},
        ]),
        uf="SP",
        freight_value=45.0,
        difal_amount=12.0,
    )
    sale2 = Sale(
        company_id=company_id,
        erp_order_id=102,
        issue_date=date(2026, 9, 15),
        total_value=800.0,
        total_cost=400.0,
        channel="Shopee",
        status="APPROVED",
        items_count=2,
        items=json.dumps([
            {"code": "SKU-A", "name": "Kit Panelas Titanium", "quantity": 2, "price": 400.0, "cost": 200.0},
        ]),
        uf="MG",
        freight_value=30.0,
        difal_amount=8.0,
    )
    sale3 = Sale(
        company_id=company_id,
        erp_order_id=103,
        issue_date=date(2026, 9, 20),
        total_value=500.0,
        total_cost=250.0,
        channel="Mercado Livre",
        status="APPROVED",
        items_count=1,
        items=json.dumps([
            {"code": "SKU-C", "name": "Tabua de Bambu", "quantity": 1, "price": 500.0, "cost": 250.0},
        ]),
        uf="PR",
        freight_value=25.0,
        difal_amount=5.0,
    )

    mem_session.add_all([sale1, sale2, sale3])
    mem_session.commit()

    res = MonthlyRetrospectiveService.generate_retrospective(
        session=mem_session,
        company_id=company_id,
        year=2026,
        month=9,
    )

    # 1. Summary checks
    assert res.summary.total_revenue == 2500.0
    assert res.summary.total_orders == 3
    assert res.summary.total_items == 6
    assert res.summary.avg_ticket == round(2500.0 / 3, 2)
    assert res.summary.target_revenue == 50000.0
    assert res.summary.target_achievement_pct == round((2500.0 / 50000.0) * 100, 1)

    # 2. Best day should be 2026-09-15 with R$ 2000.0
    assert res.summary.best_day is not None
    assert res.summary.best_day.date == "2026-09-15"
    assert res.summary.best_day.revenue == 2000.0
    assert res.summary.best_day.orders_count == 2
    assert res.summary.best_day.weekday == "Terça-feira"

    # 3. Heatmap structure
    assert len(res.heatmap.matrix) == 7
    total_slots_orders = sum(
        cell.orders_count for row in res.heatmap.matrix for cell in row
    )
    assert total_slots_orders == 3
    assert res.heatmap.total_orders_analyzed == 3
    assert res.heatmap.peak_slot is not None
    assert res.heatmap.peak_slot["orders"] >= 1

    # 4. Podium
    assert len(res.podium) >= 2
    champion = res.podium[0]
    assert champion.sku == "SKU-A"
    assert "Titanium" in champion.name

    # 5. Channels
    assert len(res.channels) == 2
    ch_names = [c.channel for c in res.channels]
    assert "Mercado Livre" in ch_names
    assert "Shopee" in ch_names

    # 6. Geography
    assert len(res.geography.top_states) == 3
    ufs = [st.uf for st in res.geography.top_states]
    assert "SP" in ufs
    assert "MG" in ufs
    assert "PR" in ufs
    assert res.geography.total_freight == 100.0
    assert res.geography.total_difal == 25.0

    # 7. Verdict
    assert res.verdict.operational_score >= 50
    assert len(res.verdict.recommendations) >= 1


def test_retrospective_with_mercado_livre_exact_timestamps(mem_session: Session):
    """When MercadoLivreOrder records exist, heatmap should use their exact hour & weekday."""
    company_id = 99

    # Add an order on Thursday 2026-09-17 at 20:30 (8:30 PM)
    # Thursday = weekday 4 in Sunday=0 scheme
    order_dt = datetime(2026, 9, 17, 20, 30)
    ml_order = MercadoLivreOrder(
        company_id=company_id,
        ml_order_id=987654321,
        date_created=order_dt,
        status="paid",
        total_amount=350.0,
    )
    mem_session.add(ml_order)
    mem_session.commit()

    res = MonthlyRetrospectiveService.generate_retrospective(
        session=mem_session,
        company_id=company_id,
        year=2026,
        month=9,
    )

    thursday_row = res.heatmap.matrix[4]  # 4 = Quinta-feira
    assert thursday_row[20].orders_count == 1
    assert thursday_row[20].revenue == 350.0
    assert thursday_row[20].intensity_level == 4  # Max slot level
    assert res.heatmap.peak_slot["hour"] == 20
    assert res.heatmap.peak_slot["weekday"] == 4


def test_retrospective_with_ground_truth_erp_order_hour(mem_session: Session):
    """When sales have real order_hour from ERP, heatmap must use the exact hour including dawn."""
    company_id = 77
    import json

    # Add a sale on Wednesday 2026-09-16 exactly at 03:00 (dawn)
    # Wednesday = weekday 3 in Sunday=0 scheme
    sale = Sale(
        company_id=company_id,
        erp_order_id=55501,
        issue_date=date(2026, 9, 16),
        order_hour=3,  # Ground-truth dawn order
        total_value=890.0,
        total_cost=400.0,
        channel="Loja Virtual",
        status="APPROVED",
        items_count=1,
        items=json.dumps([{"code": "PROD-1", "name": "Produto Madrugada", "quantity": 1, "price": 890.0, "cost": 400.0}]),
        uf="SP",
    )
    mem_session.add(sale)
    mem_session.commit()

    res = MonthlyRetrospectiveService.generate_retrospective(
        session=mem_session,
        company_id=company_id,
        year=2026,
        month=9,
    )

    wednesday_row = res.heatmap.matrix[3]  # 3 = Quarta-feira
    assert wednesday_row[3].orders_count == 1
    assert wednesday_row[3].revenue == 890.0
    assert res.heatmap.peak_slot["hour"] == 3
    assert res.heatmap.peak_slot["weekday"] == 3

