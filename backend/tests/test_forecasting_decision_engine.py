"""Tests for the consultative replenishment calculation."""

from __future__ import annotations

from datetime import date, timedelta
import math

import numpy as np
import pytest

from app.modules.forecasting import (
    ForecastResult,
    InventoryPolicy,
    consolidate_supplier_orders,
    recommend_purchase,
)


def _fixed_result() -> ForecastResult:
    quantiles = np.asarray([[8.0, 10.0, 12.0]] * 4)
    return ForecastResult(
        provider="test_provider",
        model_version="test-1",
        series_id="SKU-1",
        horizon=4,
        point_forecast=np.asarray([10.0] * 4),
        quantile_levels=(0.1, 0.5, 0.9),
        quantile_forecast=quantiles,
    )


def test_recommend_purchase_uses_service_quantile_and_rounds_to_logistics() -> None:
    result = recommend_purchase(
        _fixed_result(),
        InventoryPolicy(
            current_stock=15,
            lead_time_periods=2,
            review_periods=1,
            service_level=0.9,
            min_order_quantity=10,
            order_multiple=5,
            inbound_by_period=(0, 5, 0),
        ),
        future_dates=[date(2026, 9, 7) + timedelta(weeks=index) for index in range(4)],
    )

    assert result.status == "order_recommended"
    assert result.protection_periods == 3
    assert result.expected_demand == pytest.approx(30.0)
    assert result.service_level_demand == pytest.approx(36.0)
    assert result.stock_position == pytest.approx(20.0)
    assert result.suggested_quantity == pytest.approx(20.0)
    assert result.safety_stock == pytest.approx(6.0)
    assert result.stockout_probability == pytest.approx(1.0)
    assert result.likely_stockout_period == 3
    assert result.likely_stockout_date == date(2026, 9, 21)
    assert result.requires_approval is True
    assert result.to_dict()["likely_stockout_date"] == "2026-09-21"


def test_recommend_purchase_reports_covered_stock_without_order() -> None:
    result = recommend_purchase(
        _fixed_result(),
        InventoryPolicy(current_stock=100, lead_time_periods=1),
    )

    assert result.status == "covered"
    assert result.suggested_quantity == 0.0
    assert result.requires_approval is False
    assert result.stockout_probability == 0.0
    assert result.likely_stockout_period is None


def test_recommend_purchase_flags_horizon_that_does_not_cover_lead_time() -> None:
    result = recommend_purchase(
        _fixed_result(),
        InventoryPolicy(current_stock=0, lead_time_periods=6, review_periods=1),
    )

    assert result.status == "insufficient_horizon"
    assert result.metadata["requested_protection_periods"] == 7
    assert result.metadata["insufficient_horizon"] is True


def test_inventory_policy_and_recommendation_validate_operational_inputs() -> None:
    with pytest.raises(ValueError, match="order_multiple"):
        InventoryPolicy(current_stock=1, lead_time_periods=1, order_multiple=0)

    with pytest.raises(ValueError, match="inbound_by_period"):
        recommend_purchase(
            _fixed_result(),
            InventoryPolicy(
                current_stock=1,
                lead_time_periods=1,
                inbound_by_period=(1, 2, 3, 4, 5),
            ),
        )

    with pytest.raises(ValueError, match="future_dates"):
        recommend_purchase(
            _fixed_result(),
            InventoryPolicy(current_stock=1, lead_time_periods=1),
            future_dates=[date(2026, 9, 7)],
        )


def test_recommend_purchase_calculates_rop_and_eoq() -> None:
    # 4 periods, point=10/period -> annual_demand=520
    # cost_price=50.0, holding_rate=0.20 -> H=10.0
    # order_fixed_cost=100.0 -> S=100.0
    # EOQ = sqrt(2 * 520 * 100 / 10) = sqrt(10400) ~= 101.98
    # Protection: lead=2, review=1 -> 3 periods. P90=12 -> ROP = 36.0
    policy = InventoryPolicy(
        current_stock=20,
        lead_time_periods=2,
        review_periods=1,
        service_level=0.9,
        order_multiple=5,
        cost_price=50.0,
        order_fixed_cost=100.0,
        holding_rate_annual=0.20,
        supplier_id="SUP-1",
        supplier_name="Fornecedor Alpha",
    )
    rec = recommend_purchase(_fixed_result(), policy)

    assert rec.reorder_point == pytest.approx(36.0)
    assert rec.is_reorder_triggered is True
    assert rec.economic_order_quantity is not None
    assert rec.economic_order_quantity == pytest.approx(101.98, rel=1e-2)
    # Suggested quantity rounds EOQ (101.98) up to multiple of 5 -> 105.0
    assert rec.suggested_quantity == pytest.approx(105.0)
    assert rec.estimated_order_value == pytest.approx(105.0 * 50.0)
    assert rec.supplier_id == "SUP-1"
    assert rec.supplier_name == "Fornecedor Alpha"


@pytest.mark.parametrize(
    ("frequency", "periods_per_year"),
    [("D", 365.0), ("W", 52.0), ("M", 12.0)],
)
def test_recommend_purchase_annualizes_eoq_by_frequency(
    frequency: str, periods_per_year: float
) -> None:
    result = recommend_purchase(
        _fixed_result(),
        InventoryPolicy(
            current_stock=0,
            lead_time_periods=1,
            frequency=frequency,
            cost_price=50.0,
            order_fixed_cost=100.0,
            holding_rate_annual=0.20,
        ),
    )

    expected = math.sqrt((2.0 * 10.0 * periods_per_year * 100.0) / 10.0)
    assert result.economic_order_quantity == pytest.approx(expected)
    assert result.metadata["periods_per_year"] == periods_per_year


def test_inventory_policy_rejects_unsupported_frequency() -> None:
    with pytest.raises(ValueError, match="frequency"):
        InventoryPolicy(current_stock=1, lead_time_periods=1, frequency="Q")


def test_consolidate_supplier_orders_performs_smart_top_up() -> None:
    from app.modules.forecasting.decision_engine import consolidate_supplier_orders

    rec_a = recommend_purchase(
        _fixed_result(),
        InventoryPolicy(
            current_stock=10,
            lead_time_periods=2,
            cost_price=100.0,
            supplier_id="SUP-1",
            supplier_name="Fornecedor Alpha",
        ),
    )
    # rec_a suggested qty = 26 (36 - 10), val = 2600.0

    # Test with MOV = 5000.0 -> deficit = 2400.0
    consolidated = consolidate_supplier_orders(
        [rec_a],
        supplier_id="SUP-1",
        supplier_name="Fornecedor Alpha",
        min_order_value=5000.0,
    )

    assert consolidated.supplier_id == "SUP-1"
    assert consolidated.supplier_name == "Fornecedor Alpha"
    assert consolidated.meets_minimum_value is False
    assert consolidated.value_deficit == pytest.approx(2400.0)
    assert len(consolidated.top_up_suggestions) == 1
    top_up = consolidated.top_up_suggestions[0]
    assert top_up["series_id"] == "SKU-1"
    # 2400 / 100 = 24 units added
    assert top_up["top_up_quantity"] == pytest.approx(24.0)
    assert top_up["new_suggested_quantity"] == pytest.approx(
        rec_a.suggested_quantity + 24.0
    )
    assert top_up["additional_value"] == pytest.approx(2400.0)


def test_inventory_policy_abc_xyz_dynamic_adaptation() -> None:
    # AX quadrant -> 98% service level
    policy_ax = InventoryPolicy(
        current_stock=10,
        lead_time_periods=2,
        abc_class="A",
        xyz_class="X",
    )
    assert policy_ax.service_level == 0.98
    assert policy_ax.abc_class == "A"
    assert policy_ax.xyz_class == "X"

    # CZ quadrant -> 80% service level
    policy_cz = InventoryPolicy(
        current_stock=10,
        lead_time_periods=2,
        abc_class="C",
        xyz_class="Z",
    )
    assert policy_cz.service_level == 0.80

    # Explicit override takes precedence over dynamic mapping
    policy_override = InventoryPolicy(
        current_stock=10,
        lead_time_periods=2,
        service_level=0.92,
        abc_class="A",
        xyz_class="X",
    )
    assert policy_override.service_level == 0.92


def test_stochastic_lead_time_safety_stock_compounding() -> None:
    res = _fixed_result()

    # Fixed lead time (sigma_L = 0)
    policy_fixed = InventoryPolicy(
        current_stock=10,
        lead_time_periods=4,
        lead_time_std_periods=0.0,
        service_level=0.95,
    )
    rec_fixed = recommend_purchase(res, policy_fixed)

    # Stochastic lead time (sigma_L = 1.5 weeks variance)
    policy_stochastic = InventoryPolicy(
        current_stock=10,
        lead_time_periods=4,
        lead_time_std_periods=1.5,
        service_level=0.95,
    )
    rec_stochastic = recommend_purchase(res, policy_stochastic)

    # Safety stock and suggested quantity MUST be higher to cover the transit variance
    assert rec_stochastic.safety_stock > rec_fixed.safety_stock
    assert rec_stochastic.suggested_quantity >= rec_fixed.suggested_quantity


def test_supplier_order_consolidation_container_cbm_cubage() -> None:
    res = _fixed_result()

    # SKU 1: Air Fryer (0.09 CBM per unit, 8 kg)
    policy1 = InventoryPolicy(
        current_stock=5,
        lead_time_periods=2,
        cost_price=100.0,
        cbm_per_unit=0.09,
        weight_kg_per_unit=8.0,
        supplier_id="SUP-RUNCHEN",
    )
    rec1 = recommend_purchase(res, policy1)
    assert rec1.cbm_total > 0.0
    assert rec1.weight_kg_total > 0.0

    # SKU 2: Mixer (0.03 CBM per unit, 2 kg)
    policy2 = InventoryPolicy(
        current_stock=10,
        lead_time_periods=2,
        cost_price=50.0,
        cbm_per_unit=0.03,
        weight_kg_per_unit=2.0,
        supplier_id="SUP-RUNCHEN",
    )
    rec2 = recommend_purchase(res, policy2)

    # Consolidate for a 40HC container (68 m³)
    consolidated = consolidate_supplier_orders(
        [rec1, rec2],
        supplier_id="SUP-RUNCHEN",
        container_type="40_hc",
        container_cbm_capacity=68.0,
    )

    assert consolidated.total_cbm > 0.0
    assert consolidated.total_weight_kg > 0.0
    assert consolidated.container_type == "40_hc"
    assert consolidated.container_cbm_capacity == 68.0
    assert consolidated.container_utilization_pct == pytest.approx(
        (consolidated.total_cbm / 68.0) * 100.0, abs=0.01
    )
    assert consolidated.containers_count == pytest.approx(
        consolidated.total_cbm / 68.0, abs=0.001
    )
    assert consolidated.containers_required == math.ceil(consolidated.total_cbm / 68.0)


def test_supplier_top_up_respects_container_capacity() -> None:
    result = _fixed_result()
    rec = recommend_purchase(
        result,
        InventoryPolicy(
            current_stock=0,
            lead_time_periods=1,
            cost_price=100.0,
            cbm_per_unit=1.0,
            weight_kg_per_unit=10.0,
            supplier_id="SUP-1",
        ),
    )
    # MOV would request 100 extra units, but only one CBM remains.
    consolidated = consolidate_supplier_orders(
        [rec],
        supplier_id="SUP-1",
        min_order_value=10000.0,
        container_cbm_capacity=rec.cbm_total + 1.0,
    )
    assert consolidated.top_up_suggestions
    top_up = consolidated.top_up_suggestions[0]
    assert top_up["top_up_quantity"] <= 1.0 + 1e-9
    assert top_up["additional_cbm"] <= 1.0 + 1e-9


def test_planned_promotions_lift_simulation() -> None:
    from app.modules.forecasting.providers.mean_reversion import (
        AdaptiveMeanReversionProvider,
    )
    from app.modules.forecasting.schemas import ForecastRequest, PlannedPromotion

    provider = AdaptiveMeanReversionProvider(anchor_window=6, decay_rate=0.5)
    history = np.array([20.0, 22.0, 19.0, 21.0, 20.0, 20.0], dtype=np.float64)

    # Base run without planned promotions
    base_req = ForecastRequest(
        target=history,
        horizon=8,
        series_id="SKU-PROMO-TEST",
    )
    base_res = provider.forecast(base_req)

    # Run with 8.8 promotional campaign in period 4 with 1.6 lift and 20% discount
    promo = PlannedPromotion(
        name="Campanha 8.8",
        period_start=4,
        duration_periods=1,
        expected_lift=1.6,
        discount_percentage=0.20,
    )
    promo_req = ForecastRequest(
        target=history,
        horizon=8,
        series_id="SKU-PROMO-TEST",
        planned_promotions=(promo,),
    )
    promo_res = provider.forecast(promo_req)

    # Periods 0, 1, 2, 3 should match base
    np.testing.assert_allclose(
        promo_res.point_forecast[:4], base_res.point_forecast[:4]
    )

    # Period 4 must have lift matching the explicit expected_lift
    expected_multiplier = promo.expected_lift
    assert promo_res.point_forecast[4] == pytest.approx(
        base_res.point_forecast[4] * expected_multiplier, rel=1e-3
    )

    # Total forecast units across horizon must be higher
    assert np.sum(promo_res.point_forecast) > np.sum(base_res.point_forecast)


def test_consolidate_supplier_orders_master_box_strict_rounding() -> None:
    from app.modules.forecasting.decision_engine import consolidate_supplier_orders

    # SKU with master_box_qty = 12
    rec = recommend_purchase(
        _fixed_result(),
        InventoryPolicy(
            current_stock=10,
            lead_time_periods=2,
            cost_price=50.0,
            master_box_qty=12.0,
            supplier_id="SUP-PACK",
            supplier_name="Fornecedor Master Box",
        ),
    )
    # rec suggested qty = 26 (val = 1300.0)
    # With MOV = 2000.0 -> deficit = 700.0
    # 700 / 50 = 14 units needed.
    # With master_box_qty = 12, it must round UP to 24 units (2 full master boxes of 12)!
    consolidated = consolidate_supplier_orders(
        [rec],
        supplier_id="SUP-PACK",
        min_order_value=2000.0,
    )

    assert len(consolidated.top_up_suggestions) == 1
    top_up = consolidated.top_up_suggestions[0]
    assert top_up["top_up_quantity"] == 24.0
    assert top_up["master_box_qty"] == 12.0
    assert "2 caixas master de 12 un" in top_up["reason"]
    assert top_up["new_suggested_quantity"] == rec.suggested_quantity + 24.0


def test_consolidate_supplier_orders_budget_ceiling_constraint() -> None:
    from app.modules.forecasting.decision_engine import consolidate_supplier_orders

    rec = recommend_purchase(
        _fixed_result(),
        InventoryPolicy(
            current_stock=10,
            lead_time_periods=2,
            cost_price=100.0,
            order_multiple=5.0,
            supplier_id="SUP-BUDGET",
        ),
    )
    # rec suggested qty = 30 (val = 3000.0)
    # MOV = 10000.0 -> deficit = 7000.0 (would need 70 units)
    # But budget ceiling is 4000.0 (only room for 1000.0 more -> 10 units)
    consolidated = consolidate_supplier_orders(
        [rec],
        supplier_id="SUP-BUDGET",
        min_order_value=10000.0,
        budget_ceiling=4000.0,
    )

    assert consolidated.budget_ceiling == 4000.0
    assert consolidated.budget_exceeded is False
    assert len(consolidated.top_up_suggestions) == 1
    top_up = consolidated.top_up_suggestions[0]
    assert top_up["top_up_quantity"] == 10.0
    assert top_up["additional_value"] == 1000.0
    total_with_top_up = consolidated.total_value + top_up["additional_value"]
    assert total_with_top_up == pytest.approx(4000.0)


def test_consolidate_supplier_orders_max_coverage_constraint() -> None:
    from app.modules.forecasting.decision_engine import consolidate_supplier_orders

    # protection_periods=3, expected_demand=30.0 -> periodic_burn = 10.0 un/period
    # current_stock = 20, suggested_quantity = 16 (target_stock P90 = 36)
    # total committed = 36 un (which is 3.6 periods of expected coverage)
    rec = recommend_purchase(
        _fixed_result(),
        InventoryPolicy(
            current_stock=20,
            lead_time_periods=2,
            cost_price=100.0,
            supplier_id="SUP-COV",
        ),
    )

    # MOV = 10000.0 (deficit 8400.0 -> would want 84 units)
    # But max_coverage_periods = 4 periods -> max allowed = 4 * 10.0 = 40.0 units.
    # Already held/committed = 36 units. Max top-up allowed without exceeding 4 periods = 40 - 36 = 4 units!
    consolidated = consolidate_supplier_orders(
        [rec],
        supplier_id="SUP-COV",
        min_order_value=10000.0,
        max_coverage_periods=4.0,
    )

    assert len(consolidated.top_up_suggestions) == 1
    top_up = consolidated.top_up_suggestions[0]
    assert top_up["top_up_quantity"] == 4.0
    # Final committed inventory (20 + 16 + 4 = 40) exactly matches 4 periods of expected demand
    assert rec.current_stock + top_up["new_suggested_quantity"] == pytest.approx(40.0)
