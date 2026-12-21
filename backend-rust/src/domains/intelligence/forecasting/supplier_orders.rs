//! Consultative supplier order consolidation over individual forecast recommendations.
use axum::{
    extract::State,
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::post,
    Json, Router,
};
use chrono::NaiveDate;
use serde::Deserialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use sqlx::Row;
use std::{
    collections::{HashMap, HashSet},
    sync::Arc,
};

pub(super) fn router() -> Router<Arc<crate::AppState>> {
    Router::new().route(
        "/api/v1/forecasting/supplier-orders/consolidate",
        post(consolidate),
    )
}

enum SupplierOrderError {
    Api(crate::ApiError),
    Validation(String),
    Unavailable(String),
}

impl From<crate::ApiError> for SupplierOrderError {
    fn from(error: crate::ApiError) -> Self {
        Self::Api(error)
    }
}

impl IntoResponse for SupplierOrderError {
    fn into_response(self) -> Response {
        match self {
            Self::Api(error) => error.into_response(),
            Self::Validation(detail) => (
                StatusCode::UNPROCESSABLE_ENTITY,
                Json(json!({"detail": detail})),
            )
                .into_response(),
            Self::Unavailable(detail) => (
                StatusCode::SERVICE_UNAVAILABLE,
                Json(json!({"detail": detail})),
            )
                .into_response(),
        }
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Request {
    items: Vec<ItemRequest>,
    supplier_id: Option<String>,
    supplier_name: Option<String>,
    #[serde(default)]
    min_order_value: f64,
    #[serde(default = "default_container")]
    container_type: String,
    container_cbm_capacity: Option<f64>,
    container_weight_capacity_kg: Option<f64>,
    budget_ceiling: Option<f64>,
    max_coverage_periods: Option<u32>,
}
fn default_container() -> String {
    "40_hc".into()
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct ItemRequest {
    sku: String,
    start_date: NaiveDate,
    end_date: NaiveDate,
    horizon: i32,
    #[serde(default = "default_provider")]
    provider: String,
    #[serde(default = "default_frequency")]
    frequency: String,
    channel: Option<String>,
    #[serde(default = "default_quantiles")]
    quantiles: Vec<f64>,
    seasonal_period: Option<i32>,
    #[serde(default = "yes")]
    include_empty: bool,
    #[serde(default)]
    include_terminal_statuses: bool,
    #[serde(default = "yes")]
    run_backtest: bool,
    min_train_size: Option<i32>,
    #[serde(default = "one")]
    step: i32,
    #[serde(default)]
    persist: bool,
    current_stock: f64,
    lead_time_periods: i32,
    #[serde(default = "one")]
    review_periods: i32,
    #[serde(default = "default_service_level")]
    service_level: f64,
    #[serde(default)]
    min_order_quantity: f64,
    #[serde(default = "default_multiple")]
    order_multiple: f64,
    #[serde(default)]
    inbound_by_period: Vec<f64>,
    #[serde(default)]
    cost_price: f64,
    #[serde(default)]
    order_fixed_cost: f64,
    #[serde(default = "default_holding")]
    holding_rate_annual: f64,
    supplier_id: Option<String>,
    supplier_name: Option<String>,
    #[serde(default)]
    min_supplier_order_value: f64,
    #[serde(default)]
    cbm_per_unit: f64,
    #[serde(default)]
    weight_kg_per_unit: f64,
    #[serde(default = "default_multiple")]
    master_box_qty: f64,
    max_coverage_periods: Option<u32>,
}
fn default_provider() -> String {
    "seasonal_naive".into()
}
fn default_frequency() -> String {
    "W".into()
}
fn default_quantiles() -> Vec<f64> {
    (1..10).map(|n| n as f64 / 10.0).collect()
}
fn yes() -> bool {
    true
}
fn one() -> i32 {
    1
}
fn default_service_level() -> f64 {
    0.9
}
fn default_multiple() -> f64 {
    1.0
}
fn default_holding() -> f64 {
    0.2
}

async fn consolidate(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Json(input): Json<Request>,
) -> Result<Json<Value>, SupplierOrderError> {
    let company_id = crate::authorized_company(&headers, &state).await?;

    validate_nonnegative(input.min_order_value, "min_order_value")?;
    if input.container_type.is_empty() {
        return Err(SupplierOrderError::Validation(
            "container_type cannot be empty".into(),
        ));
    }
    if input
        .container_cbm_capacity
        .is_some_and(|v| !v.is_finite() || v <= 0.0)
        || input
            .container_weight_capacity_kg
            .is_some_and(|v| !v.is_finite() || v <= 0.0)
        || input
            .budget_ceiling
            .is_some_and(|v| !v.is_finite() || v <= 0.0)
        || input.max_coverage_periods == Some(0)
    {
        return Err(SupplierOrderError::Validation(
            "container capacities, budget and maximum coverage must be greater than zero".into(),
        ));
    }
    if input.items.is_empty() {
        return Err(crate::ApiError::BadRequest("items cannot be empty".into()).into());
    }

    let mut responses = Vec::with_capacity(input.items.len());
    let mut recs = Vec::with_capacity(input.items.len());
    for item in &input.items {
        let (response, rec) = recommendation(&state, company_id, item).await?;
        responses.push(response);
        recs.push(rec);
    }
    if input.container_type.trim().is_empty() {
        return Err(crate::ApiError::BadRequest("container_type cannot be empty".into()).into());
    }
    let supplier_id = match input.supplier_id.as_deref() {
        Some(s) => s.trim().to_owned(),
        None => recs
            .first()
            .and_then(|r| r["supplier_id"].as_str())
            .filter(|s| !s.is_empty())
            .map(str::to_owned)
            .unwrap_or_else(|| "UNKNOWN".into()),
    };
    let supplier_name = match input.supplier_name.as_deref() {
        Some(s) => s.trim().to_owned(),
        None => recs
            .first()
            .and_then(|r| r["supplier_name"].as_str())
            .filter(|s| !s.is_empty())
            .map(str::to_owned)
            .unwrap_or_else(|| format!("Supplier-{supplier_id}")),
    };
    let summary = consolidate_items(&recs, &input, &supplier_id, &supplier_name)?;
    let mut result = summary;
    result["items"] = json!(responses);
    result["metadata"]["company_id"] = json!(company_id);
    Ok(Json(result))
}

fn validate_nonnegative(value: f64, field: &str) -> Result<(), SupplierOrderError> {
    if !value.is_finite() || value < 0.0 {
        return Err(SupplierOrderError::Validation(format!(
            "{field} must be finite and non-negative"
        )));
    }
    Ok(())
}

async fn recommendation(
    state: &crate::AppState,
    company: i64,
    item: &ItemRequest,
) -> Result<(Value, Value), SupplierOrderError> {
    let sku = item.sku.trim();
    let provider = item.provider.trim();
    let raw_frequency = item.frequency.trim();
    if sku.is_empty()
        || provider.is_empty()
        || raw_frequency.is_empty()
        || item.start_date > item.end_date
        || item.horizon <= 0
        || item.horizon > 104
        || item.step <= 0
        || item.min_train_size.is_some_and(|v| v <= 0)
        || item.seasonal_period.is_some_and(|v| v <= 0)
        || item.lead_time_periods < 0
        || item.review_periods <= 0
    {
        return Err(SupplierOrderError::Validation(
            "invalid forecast or inventory policy parameters".into(),
        ));
    }
    for (value, field) in [
        (item.current_stock, "current_stock"),
        (item.service_level, "service_level"),
        (item.min_order_quantity, "min_order_quantity"),
        (item.order_multiple, "order_multiple"),
        (item.cost_price, "cost_price"),
        (item.order_fixed_cost, "order_fixed_cost"),
        (item.holding_rate_annual, "holding_rate_annual"),
        (item.min_supplier_order_value, "min_supplier_order_value"),
        (item.cbm_per_unit, "cbm_per_unit"),
        (item.weight_kg_per_unit, "weight_kg_per_unit"),
        (item.master_box_qty, "master_box_qty"),
    ] {
        validate_nonnegative(value, field)?;
    }
    if !(0.0 < item.service_level && item.service_level < 1.0)
        || item.order_multiple <= 0.0
        || item.master_box_qty <= 0.0
        || item.max_coverage_periods == Some(0)
        || item
            .inbound_by_period
            .iter()
            .any(|v| !v.is_finite() || *v < 0.0)
    {
        return Err(SupplierOrderError::Validation(
            "invalid replenishment policy values".into(),
        ));
    }
    if item.quantiles.is_empty()
        || item
            .quantiles
            .iter()
            .any(|q| !q.is_finite() || *q <= 0.0 || *q >= 1.0)
        || item.quantiles.windows(2).any(|pair| pair[0] >= pair[1])
    {
        return Err(SupplierOrderError::Validation(
            "quantiles must be finite, strictly increasing and between 0 and 1".into(),
        ));
    }

    let frequency = super::normalize_frequency(raw_frequency).ok_or_else(|| {
        crate::ApiError::BadRequest(format!(
            "unsupported frequency {:?}; use one of D, M, W",
            raw_frequency
        ))
    })?;
    if item.inbound_by_period.len() > item.horizon as usize {
        return Err(crate::ApiError::BadRequest(
            "inbound_by_period cannot exceed forecast horizon".into(),
        )
        .into());
    }
    if ![
        "seasonal_naive",
        "moving_average",
        "croston_sba",
        "ets",
        "ridge_arx",
        "adaptive_mean_reversion",
        "timesfm_2_5",
        "timesfm_3_research",
    ]
    .contains(&provider)
    {
        return Err(
            crate::ApiError::BadRequest(format!("unknown forecast provider {provider:?}")).into(),
        );
    }
    if !["seasonal_naive", "moving_average", "croston_sba"].contains(&provider) {
        return Err(SupplierOrderError::Unavailable(format!(
            "forecast provider {provider:?} is unavailable in this Rust runtime"
        )));
    }

    let inv_rows = sqlx::query("SELECT material_id, sku FROM inventory WHERE company_id=$1")
        .bind(company)
        .fetch_all(&state.db)
        .await
        .map_err(|_| crate::ApiError::Internal)?;
    let mut sku_to_mat: HashMap<String, i32> = HashMap::new();
    let mut mat_to_sku: HashMap<i32, String> = HashMap::new();
    for row in inv_rows {
        let mat_id: i32 = row
            .try_get("material_id")
            .map_err(|_| crate::ApiError::Internal)?;
        let raw_sku: Option<String> = row
            .try_get("sku")
            .map_err(|_| crate::ApiError::Internal)?;
        mat_to_sku.insert(mat_id, mat_id.to_string());
        if let Some(s) = raw_sku.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            sku_to_mat.insert(s.to_owned(), mat_id);
            mat_to_sku.insert(mat_id, s.to_owned());
        }
    }

    let mut candidate_skus = HashSet::new();
    candidate_skus.insert(sku.to_owned());
    let mut material_ids = HashSet::new();
    if let Some(&mat_id) = sku_to_mat.get(sku) {
        candidate_skus.insert(mat_id.to_string());
        material_ids.insert(mat_id);
    }
    if !sku.is_empty() && sku.bytes().all(|b| b.is_ascii_digit()) {
        if let Ok(mat_id) = sku.parse::<i32>() {
            material_ids.insert(mat_id);
            if let Some(mapped) = mat_to_sku.get(&mat_id) {
                candidate_skus.insert(mapped.clone());
            }
        }
    }

    let sales = sqlx::query("SELECT id,issue_date,status,channel,items FROM sales WHERE company_id=$1 AND issue_date >= $2 AND issue_date <= $3 ORDER BY issue_date,id")
        .bind(company).bind(item.start_date).bind(item.end_date).fetch_all(&state.db).await.map_err(|_| crate::ApiError::Internal)?;
    let mut sale_ids = Vec::with_capacity(sales.len());
    for sale in &sales {
        let sale_id: i32 = sale.try_get("id").map_err(|_| crate::ApiError::Internal)?;
        sale_ids.push(sale_id as i64);
    }
    let mut item_rows_by_sale: HashMap<i64, Vec<(String, f64, Option<f64>)>> = HashMap::new();
    for chunk in sale_ids.chunks(5000) {
        let item_rows = sqlx::query(
            "SELECT sale_id::bigint AS sale_id, code, quantity::float8 AS quantity, price::float8 AS price FROM sale_items WHERE company_id=$1 AND sale_id::bigint = ANY($2) ORDER BY id",
        )
        .bind(company)
        .bind(chunk.to_vec())
        .fetch_all(&state.db)
        .await
        .map_err(|_| crate::ApiError::Internal)?;
        for row in item_rows {
            let sale_id: i64 = row.try_get("sale_id").map_err(|_| crate::ApiError::Internal)?;
            let code = row.try_get::<Option<String>, _>("code").ok().flatten();
            let quantity = row.try_get::<f64, _>("quantity").ok();
            let price = row.try_get::<Option<f64>, _>("price").ok().flatten();
            if let (Some(code), Some(quantity)) = (code, quantity) {
                item_rows_by_sale
                    .entry(sale_id)
                    .or_default()
                    .push((code, quantity, price));
            }
        }
    }
    let channel = item
        .channel
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let channel_filter = channel.map(super::normalize_text);
    let exclude_terminal = !item.include_terminal_statuses;

    let mut totals: HashMap<NaiveDate, f64> = HashMap::new();
    let mut observed = HashSet::new();
    let mut price_rev: HashMap<NaiveDate, f64> = HashMap::new();
    let mut price_qty: HashMap<NaiveDate, f64> = HashMap::new();

    let mut input_records: usize = 0;
    let mut excluded_terminal_records: usize = 0;
    let mut excluded_channel_records: usize = 0;
    let excluded_out_of_range_records: usize = 0;
    let mut skipped_non_finite_quantities: usize = 0;

    for sale in sales {
        let sale_id: i32 = sale.try_get("id").map_err(|_| crate::ApiError::Internal)?;
        let date: NaiveDate = sale
            .try_get("issue_date")
            .map_err(|_| crate::ApiError::Internal)?;
        let status: Option<String> = sale
            .try_get("status")
            .map_err(|_| crate::ApiError::Internal)?;
        let sale_channel: Option<String> = sale
            .try_get("channel")
            .map_err(|_| crate::ApiError::Internal)?;
        let raw_items: Option<String> = sale
            .try_get("items")
            .map_err(|_| crate::ApiError::Internal)?;

        let mut item_rows = item_rows_by_sale
            .remove(&(sale_id as i64))
            .unwrap_or_default();

        if item_rows.is_empty() {
            if let Some(raw) = raw_items {
                if let Ok(values) = serde_json::from_str::<Vec<Value>>(&raw) {
                    item_rows = values
                        .into_iter()
                        .filter_map(|value| {
                            let code = value
                                .get("code")
                                .or_else(|| value.get("sku"))
                                .or_else(|| value.get("product_sku"))?
                                .as_str()?
                                .to_owned();
                            let quantity = value
                                .get("quantity")
                                .or_else(|| value.get("qty"))
                                .or_else(|| value.get("items_sold"))?
                                .as_f64()?;
                            let price = value
                                .get("price")
                                .or_else(|| value.get("unit_price"))
                                .or_else(|| value.get("vlr_unitario"))
                                .and_then(Value::as_f64);
                            Some((code, quantity, price))
                        })
                        .collect();
                }
            }
        }

        let is_terminal = [
            "cancel",
            "refund",
            "reembols",
            "return",
            "devolv",
            "estorn",
            "notfound",
            "to_confirm",
            "to confirm",
        ]
        .iter()
        .any(|token| super::normalize_text(status.as_deref().unwrap_or_default()).contains(token));

        for (code, quantity, price) in item_rows {
            let trimmed_code = code.trim();
            if trimmed_code.is_empty() || !candidate_skus.contains(trimmed_code) {
                continue;
            }
            input_records += 1;
            if let Some(wanted) = channel_filter.as_deref() {
                if super::normalize_text(sale_channel.as_deref().unwrap_or_default()) != wanted {
                    excluded_channel_records += 1;
                    continue;
                }
            }
            if exclude_terminal && is_terminal {
                excluded_terminal_records += 1;
                continue;
            }
            if !quantity.is_finite() {
                skipped_non_finite_quantities += 1;
                continue;
            }
            let period = super::period_start(date, frequency);
            *totals.entry(period).or_default() += quantity;
            observed.insert(period);
            if let Some(p) = price.filter(|p| p.is_finite() && *p > 0.0 && quantity > 0.0) {
                *price_rev.entry(period).or_default() += p * quantity;
                *price_qty.entry(period).or_default() += quantity;
            }
        }
    }

    let mut stock_states: HashMap<NaiveDate, Vec<bool>> = HashMap::new();
    let mut stock_snapshot_count: usize = 0;
    let mut stockout_snapshot_count: usize = 0;
    let excluded_stock_out_of_range: usize = 0;

    if !material_ids.is_empty() {
        let mat_vec: Vec<i32> = material_ids.iter().copied().collect();
        let snap_rows = sqlx::query("SELECT material_id,snapshot_date,quantity::float8 AS quantity,reserved::float8 AS reserved FROM inventory_item_history WHERE company_id=$1 AND snapshot_date >= $2 AND snapshot_date <= $3 AND material_id = ANY($4) ORDER BY snapshot_date,material_id")
            .bind(company)
            .bind(item.start_date)
            .bind(item.end_date)
            .bind(&mat_vec)
            .fetch_all(&state.db)
            .await
            .map_err(|_| crate::ApiError::Internal)?;

        let mut recorded_combos = HashSet::new();
        for row in snap_rows {
            let mat_id: i32 = row
                .try_get("material_id")
                .map_err(|_| crate::ApiError::Internal)?;
            let snap_date: NaiveDate = row
                .try_get("snapshot_date")
                .map_err(|_| crate::ApiError::Internal)?;
            let qty: f64 = row
                .try_get("quantity")
                .map_err(|_| crate::ApiError::Internal)?;
            let res: f64 = row
                .try_get("reserved")
                .map_err(|_| crate::ApiError::Internal)?;
            recorded_combos.insert((mat_id, snap_date));
            let is_so = (qty - res) <= 0.0;
            let period = super::period_start(snap_date, frequency);
            stock_states.entry(period).or_default().push(is_so);
            stock_snapshot_count += 1;
            if is_so {
                stockout_snapshot_count += 1;
            }
        }

        let active_dates: Vec<NaiveDate> = sqlx::query_scalar(
            "SELECT DISTINCT snapshot_date FROM inventory_item_history WHERE company_id=$1 AND snapshot_date >= $2 AND snapshot_date <= $3",
        )
        .bind(company)
        .bind(item.start_date)
        .bind(item.end_date)
        .fetch_all(&state.db)
        .await
        .map_err(|_| crate::ApiError::Internal)?;

        for &mat_id in &mat_vec {
            for &active_date in &active_dates {
                if !recorded_combos.contains(&(mat_id, active_date)) {
                    let period = super::period_start(active_date, frequency);
                    stock_states.entry(period).or_default().push(true);
                    stock_snapshot_count += 1;
                    stockout_snapshot_count += 1;
                }
            }
        }
    }

    if observed.is_empty() && stock_states.is_empty() {
        return Err(crate::ApiError::BadRequest(format!(
            "no demand history found for company {company} and SKU {sku:?}"
        ))
        .into());
    }

    let all_dates = super::periods_between(
        super::period_start(item.start_date, frequency),
        super::period_start(item.end_date, frequency),
        frequency,
    );
    let dates = if item.include_empty {
        all_dates
    } else {
        let mut combined: HashSet<NaiveDate> = observed.iter().copied().collect();
        combined.extend(stock_states.keys().copied());
        let mut v = combined.into_iter().collect::<Vec<_>>();
        v.sort();
        v
    };
    if dates.is_empty() {
        return Err(crate::ApiError::BadRequest(format!(
            "no demand history found for company {company} and SKU {sku:?}"
        ))
        .into());
    }

    let history = dates
        .iter()
        .map(|d| totals.get(d).copied().unwrap_or(0.0))
        .collect::<Vec<_>>();
    let observed_flags = dates
        .iter()
        .map(|d| observed.contains(d))
        .collect::<Vec<_>>();
    let stockout_flags: Vec<Option<bool>> = dates
        .iter()
        .map(|d| match stock_states.get(d) {
            Some(states) if !states.is_empty() => Some(states.iter().any(|s| *s)),
            _ => None,
        })
        .collect();

    let mut prices = Vec::new();
    let mut relative_prices = Vec::new();
    if price_qty.values().any(|v| *v > 0.0) {
        let mut raw = dates
            .iter()
            .map(|d| {
                price_qty
                    .get(d)
                    .filter(|v| **v > 0.0)
                    .map(|q| price_rev[d] / q)
            })
            .collect::<Vec<_>>();
        for i in 1..raw.len() {
            if raw[i].is_none() {
                raw[i] = raw[i - 1];
            }
        }
        for i in (0..raw.len().saturating_sub(1)).rev() {
            if raw[i].is_none() {
                raw[i] = raw[i + 1];
            }
        }
        let mut finite = raw.iter().flatten().copied().collect::<Vec<_>>();
        finite.sort_by(f64::total_cmp);
        if !finite.is_empty() {
            let median = if finite.len() % 2 == 1 {
                finite[finite.len() / 2]
            } else {
                (finite[finite.len() / 2 - 1] + finite[finite.len() / 2]) / 2.0
            };
            prices = raw.iter().map(|v| v.unwrap_or(median)).collect();
            let denom = if median > 0.0 { median } else { 1.0 };
            relative_prices = prices.iter().map(|v| v / denom).collect();
        }
    }

    let observed_count = observed_flags.iter().filter(|v| **v).count();
    let stockout_periods = stockout_flags.iter().filter(|v| **v == Some(true)).count();
    let unknown_stock_periods = stockout_flags.iter().filter(|v| v.is_none()).count();
    let is_uncensored = stockout_periods > 0;
    let target = if is_uncensored {
        uncensor_values(&history, &stockout_flags, 4)
    } else {
        history.clone()
    };

    let output = super::engine::forecast(
        provider,
        super::engine::ForecastInput {
            history: &target,
            horizon: item.horizon as usize,
            quantiles: &item.quantiles,
            frequency: super::frequency_code(frequency),
            seasonal_period: item.seasonal_period.map(|v| v as usize),
        },
    )
    .map_err(crate::ApiError::BadRequest)?;

    let last_date = *dates.last().unwrap();
    let mut future_dates = Vec::with_capacity(item.horizon as usize);
    let mut cur = super::period_start(last_date, frequency);
    for _ in 0..item.horizon {
        cur = super::next_period(cur, frequency);
        future_dates.push(cur);
    }

    let recommendation = make_recommendation(
        item,
        sku,
        provider,
        frequency,
        &output.point,
        &output.quantile_rows,
        &item.quantiles,
        &future_dates,
    )?;

    let snapshot = json!({
        "series_id": sku,
        "dates": dates.iter().map(ToString::to_string).collect::<Vec<_>>(),
        "values": history,
        "observed": observed_flags,
        "stockout": stockout_flags,
    });
    let snapshot_bytes = serde_json::to_vec(&snapshot).map_err(|_| crate::ApiError::Internal)?;
    let snapshot_hash = Sha256::digest(snapshot_bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect::<String>();

    let mut run_metadata = json!({
        "backtest_requested": item.run_backtest,
        "history_length": history.len(),
        "observed_periods": observed_count,
        "observed_ratio": observed_count as f64 / history.len() as f64,
        "stockout_periods": stockout_periods,
        "unknown_stock_periods": unknown_stock_periods,
        "uncensored_stockouts": is_uncensored,
        "input_snapshot_sha256": snapshot_hash,
    });

    let min_train = item.min_train_size.unwrap_or((item.horizon * 2).max(8));
    let backtest: Option<Value>;
    if !item.run_backtest {
        run_metadata["backtest_status"] = json!("disabled");
        backtest = None;
    } else if history.len() < (min_train + item.horizon) as usize {
        run_metadata["backtest_status"] = json!("skipped_insufficient_history");
        run_metadata["backtest_required_observations"] = json!(min_train + item.horizon);
        backtest = None;
    } else {
        let report = super::backtesting::rolling_backtest(
            provider,
            &target,
            item.horizon as usize,
            min_train as usize,
            item.step as usize,
            &item.quantiles,
            sku,
            super::frequency_code(frequency),
        )
        .map_err(crate::ApiError::BadRequest)?;
        run_metadata["backtest_status"] = json!("completed");
        run_metadata["backtest_fold_count"] = json!(report["fold_count"]);
        backtest = Some(report);
    }

    let mut response_metadata = run_metadata.clone();
    response_metadata["recommendation_status"] = recommendation["status"].clone();

    if item.persist {
        let run_id = super::persist_run(
            state,
            company,
            sku,
            provider,
            super::frequency_code(frequency),
            item.horizon,
            item.start_date,
            item.end_date,
            &dates,
            &output.point,
            &item.quantiles,
            &output.quantile_rows,
            &run_metadata,
            backtest.as_ref(),
        )
        .await?;
        let policy_metadata = json!({
            "recommendation": recommendation["metadata"],
            "frequency": super::frequency_code(frequency),
            "inbound_by_period": item.inbound_by_period,
            "cbm_per_unit": item.cbm_per_unit,
            "weight_kg_per_unit": item.weight_kg_per_unit,
        });
        let likely = recommendation["likely_stockout_period"]
            .as_i64()
            .map(|v| v as i32);
        let likely_date: Option<NaiveDate> = likely.and_then(|p| {
            future_dates
                .get((p - 1).max(0) as usize)
                .copied()
        });
        let decision_id: i32 = sqlx::query_scalar(
            "INSERT INTO forecast_decisions(run_id,company_id,series_id,status,current_stock,stock_position,expected_demand,service_level_demand,safety_stock,suggested_quantity,stockout_probability,likely_stockout_period,likely_stockout_date,reorder_point,target_stock,economic_order_quantity,cost_price,estimated_order_value,supplier_id,supplier_name,requires_approval,metadata_json,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,now()) RETURNING id",
        )
        .bind(run_id)
        .bind(company)
        .bind(sku)
        .bind(recommendation["status"].as_str().unwrap_or("covered"))
        .bind(item.current_stock)
        .bind(recommendation["stock_position"].as_f64().unwrap_or(0.0))
        .bind(recommendation["expected_demand"].as_f64().unwrap_or(0.0))
        .bind(recommendation["service_level_demand"].as_f64().unwrap_or(0.0))
        .bind(recommendation["safety_stock"].as_f64().unwrap_or(0.0))
        .bind(recommendation["suggested_quantity"].as_f64().unwrap_or(0.0))
        .bind(recommendation["stockout_probability"].as_f64().unwrap_or(0.0))
        .bind(likely)
        .bind(likely_date)
        .bind(recommendation["reorder_point"].as_f64().unwrap_or(0.0))
        .bind(recommendation["target_stock"].as_f64().unwrap_or(0.0))
        .bind(recommendation["economic_order_quantity"].as_f64())
        .bind(item.cost_price)
        .bind(recommendation["estimated_order_value"].as_f64().unwrap_or(0.0))
        .bind(recommendation["supplier_id"].as_str())
        .bind(recommendation["supplier_name"].as_str())
        .bind(recommendation["requires_approval"].as_bool().unwrap_or(false))
        .bind(policy_metadata.to_string())
        .fetch_one(&state.db)
        .await
        .map_err(|_| crate::ApiError::Internal)?;
        response_metadata["persist_run_id"] = json!(run_id);
        response_metadata["decision_id"] = json!(decision_id);
    }

    let series_metadata = json!({
        "input_records": input_records,
        "excluded_terminal_records": excluded_terminal_records,
        "excluded_channel_records": excluded_channel_records,
        "excluded_out_of_range_records": excluded_out_of_range_records,
        "skipped_non_finite_quantities": skipped_non_finite_quantities,
        "stock_snapshot_count": stock_snapshot_count,
        "stockout_snapshot_count": stockout_snapshot_count,
        "excluded_stock_out_of_range": excluded_stock_out_of_range,
        "frequency": super::frequency_code(frequency),
        "requested_start": item.start_date.to_string(),
        "requested_end": item.end_date.to_string(),
        "observed_periods": observed_count,
        "calendar_periods": history.len(),
        "stockout_periods": stockout_periods,
        "unknown_stock_periods": unknown_stock_periods,
        "stockout_threshold": 0.0,
        "channel_filter": channel,
        "exclude_terminal_statuses": exclude_terminal,
    });
    let series = json!({
        "series_id": sku,
        "frequency": super::frequency_code(frequency),
        "dates": dates,
        "values": history,
        "observed": observed_flags,
        "stockout": stockout_flags,
        "prices": prices,
        "relative_prices": relative_prices,
        "metadata": series_metadata,
    });
    let qmap = super::quantile_map(&item.quantiles, &output.quantile_rows);
    let response = json!({
        "series": series,
        "forecast": {
            "provider": provider,
            "model_version": "1.0.0",
            "series_id": sku,
            "horizon": item.horizon,
            "point_forecast": output.point,
            "quantiles": qmap,
            "metadata": output.metadata,
        },
        "recommendation": recommendation,
        "metadata": response_metadata,
    });
    Ok((response, recommendation))
}

fn uncensor_values(raw: &[f64], stockout: &[Option<bool>], window: usize) -> Vec<f64> {
    if !stockout.iter().any(|v| *v == Some(true)) {
        return raw.to_vec();
    }
    let mut adjusted = raw.to_vec();
    for (i, is_so) in stockout.iter().enumerate() {
        if *is_so == Some(true) {
            let start_idx = i.saturating_sub(window);
            let valid_preceding: Vec<f64> = (start_idx..i)
                .filter(|&j| stockout[j] == Some(false) && raw[j] > 0.0)
                .map(|j| raw[j])
                .collect();
            let expected = if !valid_preceding.is_empty() {
                valid_preceding.iter().sum::<f64>() / valid_preceding.len() as f64
            } else {
                let prior_valid: Vec<f64> = (0..i)
                    .filter(|&j| stockout[j] == Some(false) && raw[j] > 0.0)
                    .map(|j| raw[j])
                    .collect();
                if !prior_valid.is_empty() {
                    prior_valid.iter().sum::<f64>() / prior_valid.len() as f64
                } else {
                    0.0
                }
            };
            adjusted[i] = raw[i].max(expected);
        }
    }
    adjusted
}

#[allow(clippy::too_many_arguments)]
fn make_recommendation(
    item: &ItemRequest,
    sku: &str,
    provider: &str,
    frequency: char,
    point: &[f64],
    quantiles: &[Vec<f64>],
    levels: &[f64],
    future_dates: &[NaiveDate],
) -> Result<Value, SupplierOrderError> {
    let protection = (item.lead_time_periods + item.review_periods).min(item.horizon) as usize;
    let requested = (item.lead_time_periods + item.review_periods) as usize;
    let inbound = (0..point.len())
        .map(|i| item.inbound_by_period.get(i).copied().unwrap_or(0.0))
        .collect::<Vec<_>>();
    let inbound_total = inbound[..protection].iter().sum::<f64>();
    let stock_position = item.current_stock + inbound_total;
    let quantile_at = |idx: usize, level: f64| {
        let clipped = level.clamp(levels[0], *levels.last().unwrap());
        let upper = levels
            .iter()
            .position(|q| *q >= clipped)
            .unwrap_or(levels.len() - 1);
        if upper == 0 {
            return quantiles[idx][0];
        }
        let lower = upper - 1;
        let span = levels[upper] - levels[lower];
        if span <= 0.0 {
            quantiles[idx][upper]
        } else {
            quantiles[idx][lower]
                + (quantiles[idx][upper] - quantiles[idx][lower]) * (clipped - levels[lower]) / span
        }
    };
    let clean_point: Vec<f64> = point.iter().map(|v| v.max(0.0)).collect();
    let expected = clean_point[..protection].iter().sum::<f64>();
    let service = (0..protection)
        .map(|i| quantile_at(i, item.service_level).max(0.0))
        .sum::<f64>();
    let safety = (service - expected).max(0.0);
    let reorder = service;
    let triggered = stock_position <= reorder;

    let mean = if clean_point.is_empty() {
        0.0
    } else {
        clean_point.iter().sum::<f64>() / clean_point.len() as f64
    };
    let periods_per_year = match frequency {
        'D' => 365.0,
        'W' => 52.0,
        _ => 12.0,
    };
    let annual = mean * periods_per_year;
    let eoq = if annual > 0.0
        && item.order_fixed_cost > 0.0
        && item.cost_price * item.holding_rate_annual > 0.0
    {
        Some(
            ((2.0 * annual * item.order_fixed_cost) / (item.cost_price * item.holding_rate_annual))
                .sqrt(),
        )
    } else {
        None
    };

    let raw = (reorder - stock_position).max(0.0);
    let qty = if triggered || raw > 0.0 {
        let base_qty = raw.max(eoq.unwrap_or(0.0)).max(item.min_order_quantity);
        (base_qty / item.order_multiple - 1e-12).ceil().max(0.0) * item.order_multiple
    } else {
        0.0
    };

    let mut cum_q = vec![0.0_f64; levels.len()];
    let mut median_cum = 0.0_f64;
    let mut probability = 0.0_f64;
    let mut likely: Option<usize> = None;

    for i in 0..protection {
        for (q_idx, val) in quantiles[i].iter().enumerate() {
            cum_q[q_idx] += val;
        }
        median_cum += quantile_at(i, 0.5);
        let available = item.current_stock + inbound[..=i].iter().sum::<f64>();
        let low = cum_q[0];
        let high = cum_q[levels.len() - 1];
        let p = if available < low {
            1.0
        } else if available >= high {
            0.0
        } else {
            let mut upper = 0;
            while upper < levels.len() && cum_q[upper] <= available {
                upper += 1;
            }
            if upper == 0 {
                1.0
            } else {
                let lo = upper - 1;
                let denom = cum_q[upper] - cum_q[lo];
                let cdf = if denom <= 0.0 {
                    levels[lo]
                } else {
                    levels[lo] + (levels[upper] - levels[lo]) * (available - cum_q[lo]) / denom
                };
                1.0 - cdf
            }
        };
        probability = probability.max(p.clamp(0.0, 1.0));
        if likely.is_none() && median_cum > available {
            likely = Some(i + 1);
        }
    }

    let likely_date = likely.and_then(|p| future_dates.get(p - 1).copied());
    let status = if protection < requested {
        "insufficient_horizon"
    } else if qty > 0.0 {
        "order_recommended"
    } else {
        "covered"
    };
    let supplier_id = item
        .supplier_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let supplier_name = item.supplier_name.as_deref().map(str::trim);

    let rec_metadata = json!({
        "requested_protection_periods": requested,
        "insufficient_horizon": protection < requested,
        "service_level": item.service_level,
        "quantile_interpolation": true,
        "order_multiple": item.order_multiple,
        "min_order_quantity": item.min_order_quantity,
        "annual_demand_projected": annual,
        "frequency": super::frequency_code(frequency),
        "periods_per_year": periods_per_year,
        "order_fixed_cost": item.order_fixed_cost,
        "holding_rate_annual": item.holding_rate_annual,
        "lead_time_std_periods": 0.0,
        "cbm_per_unit": item.cbm_per_unit,
        "weight_kg_per_unit": item.weight_kg_per_unit,
        "master_box_qty": item.master_box_qty,
        "max_coverage_periods": item.max_coverage_periods.map(|v| v as f64),
    });

    Ok(json!({
        "series_id": sku,
        "provider": provider,
        "status": status,
        "suggested_quantity": qty,
        "current_stock": item.current_stock,
        "inbound_quantity": inbound_total,
        "stock_position": stock_position,
        "protection_periods": protection,
        "expected_demand": expected,
        "service_level_demand": service,
        "safety_stock": safety,
        "stockout_probability": probability,
        "likely_stockout_period": likely,
        "likely_stockout_date": likely_date,
        "requires_approval": qty > 0.0,
        "reorder_point": reorder,
        "target_stock": reorder,
        "economic_order_quantity": eoq,
        "cost_price": item.cost_price,
        "estimated_order_value": qty * item.cost_price,
        "is_reorder_triggered": triggered,
        "supplier_id": supplier_id,
        "supplier_name": supplier_name,
        "cbm_total": qty * item.cbm_per_unit,
        "weight_kg_total": qty * item.weight_kg_per_unit,
        "metadata": rec_metadata,
    }))
}

fn consolidate_items(
    recs: &[Value],
    input: &Request,
    supplier_id: &str,
    supplier_name: &str,
) -> Result<Value, SupplierOrderError> {
    let total_qty = recs
        .iter()
        .map(|r| r["suggested_quantity"].as_f64().unwrap_or(0.0))
        .sum::<f64>();
    let total_value = recs
        .iter()
        .map(|r| r["estimated_order_value"].as_f64().unwrap_or(0.0))
        .sum::<f64>();
    let min = input.min_order_value;
    let deficit = (min - total_value).max(0.0);
    let cbm = recs
        .iter()
        .map(|r| r["cbm_total"].as_f64().unwrap_or(0.0))
        .sum::<f64>();
    let weight = recs
        .iter()
        .map(|r| r["weight_kg_total"].as_f64().unwrap_or(0.0))
        .sum::<f64>();
    let cap = input
        .container_cbm_capacity
        .unwrap_or(if input.container_type == "40_hc" {
            68.0
        } else {
            33.0
        });
    let containers = if cbm > 0.0 {
        (cbm / cap).ceil() as i64
    } else {
        0
    };
    let mut topups = Vec::new();
    let mut deficit_left = deficit;
    let budget = input.budget_ceiling;
    let mut candidates = (0..recs.len())
        .filter(|i| {
            recs[*i]["cost_price"].as_f64().unwrap_or(0.0) > 0.0
                && recs[*i]["suggested_quantity"].as_f64().unwrap_or(0.0) > 0.0
        })
        .collect::<Vec<_>>();
    candidates.sort_by(|a, b| {
        recs[*b]["stockout_probability"]
            .as_f64()
            .unwrap_or(0.0)
            .total_cmp(&recs[*a]["stockout_probability"].as_f64().unwrap_or(0.0))
            .then_with(|| {
                recs[*b]["expected_demand"]
                    .as_f64()
                    .unwrap_or(0.0)
                    .total_cmp(&recs[*a]["expected_demand"].as_f64().unwrap_or(0.0))
            })
    });
    let cbm_cap = cap;
    let mut projected_cbm = cbm;
    let mut projected_weight = weight;
    for i in candidates {
        if deficit_left <= 0.0 {
            break;
        }
        let r = &recs[i];
        let cost = r["cost_price"].as_f64().unwrap_or(0.0);
        let meta = &r["metadata"];
        let order_mult = meta["order_multiple"].as_f64().unwrap_or(1.0);
        let master_box = meta["master_box_qty"].as_f64().unwrap_or(1.0);
        let raw_pack = master_box.max(order_mult);
        let pack = if raw_pack <= 0.0 { 1.0 } else { raw_pack };
        let mut units = (deficit_left / cost / pack).ceil() * pack;

        let global_max_cov = input.max_coverage_periods.map(|v| v as f64);
        let item_max_cov = meta["max_coverage_periods"].as_f64();
        let effective_max_cov = match (global_max_cov, item_max_cov) {
            (Some(g), Some(it)) => Some(g.min(it)),
            (Some(g), None) => Some(g),
            (None, Some(it)) => Some(it),
            (None, None) => None,
        };
        if let Some(max_cov) = effective_max_cov.filter(|v| *v > 0.0) {
            let burn = r["expected_demand"].as_f64().unwrap_or(0.0)
                / (r["protection_periods"].as_f64().unwrap_or(1.0).max(1.0));
            if burn > 0.0 {
                let held = r["current_stock"].as_f64().unwrap_or(0.0)
                    + r["suggested_quantity"].as_f64().unwrap_or(0.0);
                let max = ((max_cov * burn - held).max(0.0) / pack).floor() * pack;
                units = units.min(max.max(0.0));
            } else {
                units = 0.0;
            }
        }
        if let Some(budget) = budget {
            let available = (budget - total_value - (deficit - deficit_left)).max(0.0);
            units = units.min(((available / cost / pack).floor() * pack).max(0.0));
        }
        let qty = r["suggested_quantity"].as_f64().unwrap_or(0.0);
        let cbm_u = meta["cbm_per_unit"]
            .as_f64()
            .filter(|v| *v > 0.0)
            .unwrap_or(if qty > 0.0 {
                r["cbm_total"].as_f64().unwrap_or(0.0) / qty
            } else {
                0.0
            });
        let weight_u = meta["weight_kg_per_unit"]
            .as_f64()
            .filter(|v| *v > 0.0)
            .unwrap_or(if qty > 0.0 {
                r["weight_kg_total"].as_f64().unwrap_or(0.0) / qty
            } else {
                0.0
            });
        if cbm_u > 0.0 {
            units =
                units.min((((cbm_cap - projected_cbm).max(0.0) / cbm_u / pack).floor() * pack).max(0.0));
        }
        if let Some(wcap) = input.container_weight_capacity_kg {
            if weight_u > 0.0 {
                units = units.min(
                    (((wcap - projected_weight).max(0.0) / weight_u / pack).floor() * pack)
                        .max(0.0),
                );
            }
        }
        if units <= 0.0 {
            continue;
        }
        let added = units * cost;
        projected_cbm += units * cbm_u;
        projected_weight += units * weight_u;
        topups.push(json!({
            "series_id": r["series_id"],
            "cost_price": cost,
            "current_suggested_quantity": qty,
            "top_up_quantity": units,
            "new_suggested_quantity": qty + units,
            "additional_value": added,
            "additional_cbm": units * cbm_u,
            "additional_weight_kg": units * weight_u,
            "master_box_qty": pack,
            "reason": format!(
                "Top-up de {} un ({} caixas master de {} un) para cobrir MOV respeitando restrições de CBM, peso, budget e cobertura máxima.",
                units as i64,
                (units / pack) as i64,
                pack as i64
            ),
        }));
        deficit_left -= added;
    }
    let final_value = total_value
        + topups
            .iter()
            .map(|v| v["additional_value"].as_f64().unwrap_or(0.0))
            .sum::<f64>();
    Ok(json!({
        "supplier_id": supplier_id,
        "supplier_name": supplier_name,
        "total_quantity": total_qty,
        "total_value": total_value,
        "min_order_value": min,
        "meets_minimum_value": total_value >= min,
        "value_deficit": deficit,
        "total_cbm": cbm,
        "total_weight_kg": weight,
        "containers_required": containers,
        "budget_ceiling": budget,
        "budget_exceeded": budget.is_some_and(|b| final_value > b),
        "top_up_suggestions": topups,
        "metadata": {
            "sku_count": recs.len(),
            "ordered_skus": recs.iter().filter(|r| r["suggested_quantity"].as_f64().unwrap_or(0.0) > 0.0).count(),
            "container_type": input.container_type,
            "container_cbm_capacity": cap,
            "budget_ceiling": budget,
            "max_coverage_periods": input.max_coverage_periods.map(|v| v as f64),
        },
    }))
}
