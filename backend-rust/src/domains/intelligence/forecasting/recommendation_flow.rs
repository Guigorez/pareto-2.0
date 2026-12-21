//! Forecast recommendation, human decision review, and purchase operation creation endpoints.
use axum::{
    body::Bytes,
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::post,
    Json, Router,
};
use chrono::{NaiveDate, NaiveDateTime};
use serde::Deserialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use sqlx::{Postgres, Row, Transaction};
use std::{
    collections::{HashMap, HashSet},
    sync::Arc,
};

pub(super) fn router() -> Router<Arc<crate::AppState>> {
    Router::new()
        .route(
            "/api/v1/forecasting/recommendation",
            post(create_recommendation),
        )
        .route(
            "/api/v1/forecasting/decisions/:decision_id/review",
            post(review_decision),
        )
        .route(
            "/api/v1/forecasting/purchase-orders/create-from-recommendation",
            post(create_purchase_order_from_recommendation),
        )
}

enum FlowError {
    Api(crate::ApiError),
    Validation(String),
    NotFound(String),
    Conflict(String),
    Forbidden(String),
    Unavailable(String),
}

impl From<crate::ApiError> for FlowError {
    fn from(error: crate::ApiError) -> Self {
        Self::Api(error)
    }
}

impl IntoResponse for FlowError {
    fn into_response(self) -> Response {
        match self {
            Self::Api(error) => error.into_response(),
            Self::Validation(detail) => (
                StatusCode::UNPROCESSABLE_ENTITY,
                Json(json!({"detail": detail})),
            )
                .into_response(),
            Self::NotFound(detail) => {
                (StatusCode::NOT_FOUND, Json(json!({"detail": detail}))).into_response()
            }
            Self::Conflict(detail) => {
                (StatusCode::CONFLICT, Json(json!({"detail": detail}))).into_response()
            }
            Self::Forbidden(detail) => {
                (StatusCode::FORBIDDEN, Json(json!({"detail": detail}))).into_response()
            }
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
struct RecommendationRequest {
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
    max_coverage_periods: Option<i32>,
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

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct DecisionReviewRequest {
    decision: String,
    notes: Option<String>,
    modified_quantity: Option<f64>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct GeneratePurchaseOperationItemPayload {
    sku: String,
    product_name: String,
    quantity: i32,
    #[serde(default)]
    unit_cost_fob_usd: f64,
    #[serde(default)]
    unit_cost_brl: f64,
    ncm_code: String,
    supplier: Option<String>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct GeneratePurchaseOperationRequest {
    decision_id: i64,
    idempotency_key: String,
    operation_name: String,
    supplier_name: String,
    container_type: String,
    dispatch_port: String,
    dispatch_destination: String,
    exchange_rate: f64,
    items: Vec<GeneratePurchaseOperationItemPayload>,
}

fn validate_nonnegative(value: f64, field: &str) -> Result<(), FlowError> {
    if !value.is_finite() || value < 0.0 {
        return Err(FlowError::Validation(format!(
            "{field} must be finite and non-negative"
        )));
    }
    Ok(())
}

fn parse_json<T: for<'de> Deserialize<'de>>(body: &Bytes) -> Result<T, FlowError> {
    serde_json::from_slice(body).map_err(|err| FlowError::Validation(err.to_string()))
}

fn request_correlation_id(headers: &HeaderMap) -> Option<String> {
    headers
        .get("rndr-id")
        .or_else(|| headers.get("x-request-id"))
        .and_then(|v| v.to_str().ok())
        .map(str::trim)
        .filter(|v| {
            !v.is_empty()
                && v.len() <= 128
                && v.bytes()
                    .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'_' | b':' | b'-'))
        })
        .map(str::to_owned)
}

fn forecast_write_actions_enabled() -> bool {
    matches!(
        std::env::var("FORECAST_WRITE_ACTIONS_ENABLED")
            .unwrap_or_default()
            .trim()
            .to_ascii_lowercase()
            .as_str(),
        "1" | "true" | "yes" | "on"
    )
}

async fn has_procurement_capability(
    state: &crate::AppState,
    company_id: i64,
    user_id: &str,
    capability: &str,
) -> Result<bool, crate::ApiError> {
    sqlx::query_scalar(
        r#"
        SELECT
          EXISTS (
            SELECT 1 FROM user_access_role_assignments a
            JOIN access_roles r ON r.id=a.role_id AND r.company_id=a.company_id AND r.is_active
            JOIN access_role_capabilities rc ON rc.role_id=r.id
            JOIN access_capabilities c ON c.id=rc.capability_id AND c.key=$3
            WHERE a.company_id=$1 AND a.user_id=$2 AND a.is_active
              AND (a.starts_at IS NULL OR a.starts_at<=timezone('UTC',now()))
              AND (a.ends_at IS NULL OR a.ends_at>timezone('UTC',now()))
              AND r.default_scope IN ('company','global')
          )
          OR EXISTS (
            SELECT 1 FROM user_responsibility_assignments a
            JOIN operational_responsibilities r ON r.id=a.responsibility_id AND r.company_id=a.company_id AND r.is_active
            JOIN responsibility_capabilities rc ON rc.responsibility_id=r.id
            JOIN access_capabilities c ON c.id=rc.capability_id AND c.key=$3
            WHERE a.company_id=$1 AND a.user_id=$2 AND a.is_active
              AND (a.starts_at IS NULL OR a.starts_at<=timezone('UTC',now()))
              AND (a.ends_at IS NULL OR a.ends_at>timezone('UTC',now()))
              AND (
                r.default_scope IN ('company','global')
                OR (r.default_scope='team' AND r.team_id IS NOT NULL)
              )
              AND NOT EXISTS (
                SELECT 1 FROM coverage_plans cp
                JOIN coverage_assignments ca ON ca.coverage_plan_id=cp.id
                WHERE cp.company_id=$1 AND cp.absent_user_id=$2 AND cp.status='active'
                  AND ca.mode='replace' AND ca.responsibility_id=r.id
                  AND cp.starts_at<=timezone('UTC',now()) AND cp.ends_at>timezone('UTC',now())
              )
          )
          OR EXISTS (
            SELECT 1 FROM coverage_plans cp
            JOIN coverage_assignments ca ON ca.coverage_plan_id=cp.id
            JOIN operational_responsibilities r ON r.id=ca.responsibility_id AND r.company_id=cp.company_id AND r.is_active
            JOIN responsibility_capabilities rc ON rc.responsibility_id=r.id
            JOIN access_capabilities c ON c.id=rc.capability_id AND c.key=$3
            WHERE cp.company_id=$1 AND ca.target_user_id=$2 AND cp.status='active'
              AND ca.mode <> 'read_only'
              AND cp.starts_at<=timezone('UTC',now()) AND cp.ends_at>timezone('UTC',now())
              AND (
                r.default_scope IN ('company','global')
                OR (r.default_scope='team' AND r.team_id IS NOT NULL)
              )
          )
        "#,
    )
    .bind(company_id)
    .bind(user_id)
    .bind(capability)
    .fetch_one(&state.db)
    .await
    .map_err(|_| crate::ApiError::Internal)
}

async fn require_procurement_capability(
    state: &crate::AppState,
    actor: &crate::AuthorizedActor,
    capability: &str,
) -> Result<(), FlowError> {
    if actor.is_superuser {
        return Ok(());
    }
    if has_procurement_capability(state, actor.company_id, &actor.user_id, capability).await? {
        return Ok(());
    }
    Err(FlowError::Forbidden(format!(
        "Permissão necessária: {capability}."
    )))
}

async fn create_recommendation(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    body: Bytes,
) -> Result<Json<Value>, FlowError> {
    let company_id = crate::authorized_company(&headers, &state).await?;
    let input: RecommendationRequest = parse_json(&body)?;

    let sku = input.sku.trim();
    let provider = input.provider.trim();
    let raw_frequency = input.frequency.trim();
    if sku.is_empty()
        || provider.is_empty()
        || raw_frequency.is_empty()
        || input.start_date > input.end_date
        || input.horizon <= 0
        || input.horizon > 104
        || input.step <= 0
        || input.min_train_size.is_some_and(|v| v <= 0)
        || input.seasonal_period.is_some_and(|v| v <= 0)
        || input.lead_time_periods < 0
        || input.review_periods <= 0
        || input.max_coverage_periods.is_some_and(|v| v <= 0)
    {
        return Err(FlowError::Validation(
            "invalid forecast or inventory policy parameters".into(),
        ));
    }
    for (value, field) in [
        (input.current_stock, "current_stock"),
        (input.service_level, "service_level"),
        (input.min_order_quantity, "min_order_quantity"),
        (input.order_multiple, "order_multiple"),
        (input.cost_price, "cost_price"),
        (input.order_fixed_cost, "order_fixed_cost"),
        (input.holding_rate_annual, "holding_rate_annual"),
        (input.min_supplier_order_value, "min_supplier_order_value"),
        (input.cbm_per_unit, "cbm_per_unit"),
        (input.weight_kg_per_unit, "weight_kg_per_unit"),
        (input.master_box_qty, "master_box_qty"),
    ] {
        validate_nonnegative(value, field)?;
    }
    if !(0.0 < input.service_level && input.service_level < 1.0)
        || input.order_multiple <= 0.0
        || input.master_box_qty <= 0.0
        || input
            .inbound_by_period
            .iter()
            .any(|v| !v.is_finite() || *v < 0.0)
    {
        return Err(FlowError::Validation(
            "invalid replenishment policy values".into(),
        ));
    }
    if input.quantiles.is_empty()
        || input
            .quantiles
            .iter()
            .any(|q| !q.is_finite() || *q <= 0.0 || *q >= 1.0)
        || input.quantiles.windows(2).any(|pair| pair[0] >= pair[1])
    {
        return Err(FlowError::Validation(
            "quantiles must be finite, strictly increasing and between 0 and 1".into(),
        ));
    }

    let frequency = super::normalize_frequency(raw_frequency).ok_or_else(|| {
        crate::ApiError::BadRequest(format!(
            "unsupported frequency {:?}; use one of D, M, W",
            raw_frequency
        ))
    })?;
    if input.inbound_by_period.len() > input.horizon as usize {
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
        return Err(FlowError::Unavailable(format!(
            "forecast provider {provider:?} is unavailable in this Rust runtime"
        )));
    }

    let series = load_sku_series(&state, company_id, &input, sku, frequency).await?;
    let target = if series.is_uncensored {
        uncensor_values(&series.history, &series.stockout_flags, 4)
    } else {
        series.history.clone()
    };

    let output = super::engine::forecast(
        provider,
        super::engine::ForecastInput {
            history: &target,
            horizon: input.horizon as usize,
            quantiles: &input.quantiles,
            frequency: super::frequency_code(frequency),
            seasonal_period: input.seasonal_period.map(|v| v as usize),
        },
    )
    .map_err(crate::ApiError::BadRequest)?;

    let last_date = *series.dates.last().ok_or(crate::ApiError::Internal)?;
    let mut future_dates = Vec::with_capacity(input.horizon as usize);
    let mut cur = super::period_start(last_date, frequency);
    for _ in 0..input.horizon {
        cur = super::next_period(cur, frequency);
        future_dates.push(cur);
    }

    let recommendation = build_recommendation(
        &input,
        sku,
        provider,
        frequency,
        &output.point,
        &output.quantile_rows,
        &input.quantiles,
        &future_dates,
    );

    let snapshot = json!({
        "series_id": sku,
        "dates": series.dates.iter().map(ToString::to_string).collect::<Vec<_>>(),
        "values": series.history,
        "observed": series.observed_flags,
        "stockout": series.stockout_flags,
    });
    let snapshot_bytes = serde_json::to_vec(&snapshot).map_err(|_| crate::ApiError::Internal)?;
    let snapshot_hash = Sha256::digest(snapshot_bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect::<String>();

    let observed_count = series.observed_flags.iter().filter(|v| **v).count();
    let stockout_periods = series
        .stockout_flags
        .iter()
        .filter(|v| **v == Some(true))
        .count();
    let unknown_stock_periods = series.stockout_flags.iter().filter(|v| v.is_none()).count();

    let mut run_metadata = json!({
        "backtest_requested": input.run_backtest,
        "history_length": series.history.len(),
        "observed_periods": observed_count,
        "observed_ratio": observed_count as f64 / series.history.len() as f64,
        "stockout_periods": stockout_periods,
        "unknown_stock_periods": unknown_stock_periods,
        "uncensored_stockouts": series.is_uncensored,
        "input_snapshot_sha256": snapshot_hash,
    });

    let min_train = input.min_train_size.unwrap_or((input.horizon * 2).max(8));
    let backtest: Option<Value>;
    if !input.run_backtest {
        run_metadata["backtest_status"] = json!("disabled");
        backtest = None;
    } else if series.history.len() < (min_train + input.horizon) as usize {
        run_metadata["backtest_status"] = json!("skipped_insufficient_history");
        run_metadata["backtest_required_observations"] = json!(min_train + input.horizon);
        backtest = None;
    } else {
        let report = super::backtesting::rolling_backtest(
            provider,
            &target,
            input.horizon as usize,
            min_train as usize,
            input.step as usize,
            &input.quantiles,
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

    if input.persist {
        let (run_id, decision_id) = persist_recommendation_tx(
            &state,
            company_id,
            sku,
            provider,
            frequency,
            &input,
            &series.dates,
            &future_dates,
            &output.point,
            &output.quantile_rows,
            &run_metadata,
            backtest.as_ref(),
            &recommendation,
        )
        .await?;
        response_metadata["persist_run_id"] = json!(run_id);
        response_metadata["decision_id"] = json!(decision_id);
    }

    let channel = input
        .channel
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let series_metadata = json!({
        "input_records": series.input_records,
        "excluded_terminal_records": series.excluded_terminal_records,
        "excluded_channel_records": series.excluded_channel_records,
        "excluded_out_of_range_records": 0,
        "skipped_non_finite_quantities": series.skipped_non_finite_quantities,
        "stock_snapshot_count": series.stock_snapshot_count,
        "stockout_snapshot_count": series.stockout_snapshot_count,
        "excluded_stock_out_of_range": 0,
        "frequency": super::frequency_code(frequency),
        "requested_start": input.start_date.to_string(),
        "requested_end": input.end_date.to_string(),
        "observed_periods": observed_count,
        "calendar_periods": series.history.len(),
        "stockout_periods": stockout_periods,
        "unknown_stock_periods": unknown_stock_periods,
        "stockout_threshold": 0.0,
        "channel_filter": channel,
        "exclude_terminal_statuses": !input.include_terminal_statuses,
    });
    let series_json = json!({
        "series_id": sku,
        "frequency": super::frequency_code(frequency),
        "dates": series.dates,
        "values": series.history,
        "observed": series.observed_flags,
        "stockout": series.stockout_flags,
        "prices": series.prices,
        "relative_prices": series.relative_prices,
        "metadata": series_metadata,
    });
    let qmap = super::quantile_map(&input.quantiles, &output.quantile_rows);
    Ok(Json(json!({
        "series": series_json,
        "forecast": {
            "provider": provider,
            "model_version": "1.0.0",
            "series_id": sku,
            "horizon": input.horizon,
            "point_forecast": output.point,
            "quantiles": qmap,
            "metadata": output.metadata,
        },
        "recommendation": recommendation,
        "metadata": response_metadata,
    })))
}

struct LoadedSeries {
    dates: Vec<NaiveDate>,
    history: Vec<f64>,
    observed_flags: Vec<bool>,
    stockout_flags: Vec<Option<bool>>,
    prices: Vec<f64>,
    relative_prices: Vec<f64>,
    is_uncensored: bool,
    input_records: usize,
    excluded_terminal_records: usize,
    excluded_channel_records: usize,
    skipped_non_finite_quantities: usize,
    stock_snapshot_count: usize,
    stockout_snapshot_count: usize,
}

async fn load_sku_series(
    state: &crate::AppState,
    company: i64,
    input: &RecommendationRequest,
    sku: &str,
    frequency: char,
) -> Result<LoadedSeries, FlowError> {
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

    let sales = sqlx::query(
        "SELECT id,issue_date,status,channel,items FROM sales WHERE company_id=$1 AND issue_date >= $2 AND issue_date <= $3 ORDER BY issue_date,id",
    )
    .bind(company)
    .bind(input.start_date)
    .bind(input.end_date)
    .fetch_all(&state.db)
    .await
    .map_err(|_| crate::ApiError::Internal)?;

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

    let channel_filter = input
        .channel
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(super::normalize_text);
    let exclude_terminal = !input.include_terminal_statuses;

    let mut totals: HashMap<NaiveDate, f64> = HashMap::new();
    let mut observed = HashSet::new();
    let mut price_rev: HashMap<NaiveDate, f64> = HashMap::new();
    let mut price_qty: HashMap<NaiveDate, f64> = HashMap::new();

    let mut input_records: usize = 0;
    let mut excluded_terminal_records: usize = 0;
    let mut excluded_channel_records: usize = 0;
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

    if !material_ids.is_empty() {
        let mat_vec: Vec<i32> = material_ids.iter().copied().collect();
        let snap_rows = sqlx::query(
            "SELECT material_id,snapshot_date,quantity::float8 AS quantity,reserved::float8 AS reserved FROM inventory_item_history WHERE company_id=$1 AND snapshot_date >= $2 AND snapshot_date <= $3 AND material_id = ANY($4) ORDER BY snapshot_date,material_id",
        )
        .bind(company)
        .bind(input.start_date)
        .bind(input.end_date)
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
        .bind(input.start_date)
        .bind(input.end_date)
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
        super::period_start(input.start_date, frequency),
        super::period_start(input.end_date, frequency),
        frequency,
    );
    let dates = if input.include_empty {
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

    let is_uncensored = stockout_flags.iter().any(|v| *v == Some(true));
    Ok(LoadedSeries {
        dates,
        history,
        observed_flags,
        stockout_flags,
        prices,
        relative_prices,
        is_uncensored,
        input_records,
        excluded_terminal_records,
        excluded_channel_records,
        skipped_non_finite_quantities,
        stock_snapshot_count,
        stockout_snapshot_count,
    })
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
fn build_recommendation(
    item: &RecommendationRequest,
    sku: &str,
    provider: &str,
    frequency: char,
    point: &[f64],
    quantiles: &[Vec<f64>],
    levels: &[f64],
    future_dates: &[NaiveDate],
) -> Value {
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

    json!({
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
    })
}

#[allow(clippy::too_many_arguments)]
async fn persist_recommendation_tx(
    state: &crate::AppState,
    company: i64,
    sku: &str,
    provider: &str,
    frequency: char,
    input: &RecommendationRequest,
    history_dates: &[NaiveDate],
    future_dates: &[NaiveDate],
    points: &[f64],
    quantiles: &[Vec<f64>],
    run_metadata: &Value,
    backtest: Option<&Value>,
    recommendation: &Value,
) -> Result<(i32, i32), crate::ApiError> {
    let mut tx = state
        .db
        .begin()
        .await
        .map_err(|_| crate::ApiError::Internal)?;
    let last = *history_dates.last().ok_or(crate::ApiError::Internal)?;
    let freq_code = super::frequency_code(frequency);
    let snapshot = serde_json::to_string(run_metadata).map_err(|_| crate::ApiError::Internal)?;
    let run_id: i32 = sqlx::query_scalar(
        "INSERT INTO forecast_runs(company_id,series_id,provider,model_version,frequency,horizon,start_date,end_date,status,metadata_json,created_at) VALUES($1,$2,$3,'1.0.0',$4,$5,$6,$7,'completed',$8,timezone('UTC',now())) RETURNING id",
    )
    .bind(company)
    .bind(sku)
    .bind(provider)
    .bind(freq_code)
    .bind(input.horizon)
    .bind(input.start_date)
    .bind(input.end_date)
    .bind(snapshot)
    .fetch_one(&mut *tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?;

    let mut date = super::period_start(last, frequency);
    for (index, point) in points.iter().enumerate() {
        date = super::next_period(date, frequency);
        let pick = |q: f64| {
            input
                .quantiles
                .iter()
                .position(|level| (*level - q).abs() < 1e-12)
                .map(|i| quantiles[index][i])
        };
        sqlx::query(
            "INSERT INTO forecast_points(run_id,company_id,series_id,period_index,period_date,point_forecast,p10,p50,p90) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)",
        )
        .bind(run_id)
        .bind(company)
        .bind(sku)
        .bind(index as i32)
        .bind(date)
        .bind(point)
        .bind(pick(0.1))
        .bind(pick(0.5))
        .bind(pick(0.9))
        .execute(&mut *tx)
        .await
        .map_err(|_| crate::ApiError::Internal)?;
    }

    if let Some(report) = backtest {
        let folds = report["fold_count"]
            .as_i64()
            .and_then(|count| i32::try_from(count).ok())
            .ok_or(crate::ApiError::Internal)?;
        let metrics = report["aggregate_metrics"]
            .as_object()
            .ok_or(crate::ApiError::Internal)?;
        for (name, value) in metrics {
            if let Some(value) = value.as_f64() {
                sqlx::query(
                    "INSERT INTO forecast_metrics(run_id,company_id,metric_name,metric_value,fold_count) VALUES($1,$2,$3,$4,$5)",
                )
                .bind(run_id)
                .bind(company)
                .bind(name)
                .bind(value)
                .bind(folds)
                .execute(&mut *tx)
                .await
                .map_err(|_| crate::ApiError::Internal)?;
            }
        }
    }

    let policy_metadata = json!({
        "recommendation": recommendation["metadata"],
        "frequency": freq_code,
        "inbound_by_period": input.inbound_by_period,
        "cbm_per_unit": input.cbm_per_unit,
        "weight_kg_per_unit": input.weight_kg_per_unit,
    });
    let likely = recommendation["likely_stockout_period"]
        .as_i64()
        .map(|v| v as i32);
    let likely_date: Option<NaiveDate> =
        likely.and_then(|p| future_dates.get((p - 1).max(0) as usize).copied());

    let decision_id: i32 = sqlx::query_scalar(
        "INSERT INTO forecast_decisions(run_id,company_id,series_id,status,current_stock,stock_position,expected_demand,service_level_demand,safety_stock,suggested_quantity,stockout_probability,likely_stockout_period,likely_stockout_date,reorder_point,target_stock,economic_order_quantity,cost_price,estimated_order_value,supplier_id,supplier_name,requires_approval,metadata_json,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,timezone('UTC',now())) RETURNING id",
    )
    .bind(run_id)
    .bind(company)
    .bind(sku)
    .bind(recommendation["status"].as_str().unwrap_or("covered"))
    .bind(input.current_stock)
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
    .bind(recommendation["cost_price"].as_f64().unwrap_or(0.0))
    .bind(recommendation["estimated_order_value"].as_f64().unwrap_or(0.0))
    .bind(recommendation["supplier_id"].as_str())
    .bind(recommendation["supplier_name"].as_str())
    .bind(recommendation["requires_approval"].as_bool().unwrap_or(false))
    .bind(policy_metadata.to_string())
    .fetch_one(&mut *tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?;

    tx.commit().await.map_err(|_| crate::ApiError::Internal)?;
    Ok((run_id, decision_id))
}

async fn review_decision(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Path(decision_id): Path<i64>,
    body: Bytes,
) -> Result<Json<Value>, FlowError> {
    let actor = crate::authorized_actor(&headers, &state).await?;
    require_procurement_capability(&state, &actor, "procurement.orders_manage").await?;

    let input: DecisionReviewRequest = parse_json(&body)?;
    let decision_val = input.decision.trim().to_ascii_lowercase();
    if !matches!(decision_val.as_str(), "approved" | "rejected" | "modified") {
        return Err(FlowError::Validation(
            "decision must be 'approved', 'rejected', or 'modified'".into(),
        ));
    }
    if input
        .modified_quantity
        .is_some_and(|v| !v.is_finite() || v < 0.0)
    {
        return Err(FlowError::Validation(
            "modified_quantity must be finite and non-negative".into(),
        ));
    }

    let reviewer_id = actor.user_id.trim();
    if reviewer_id.is_empty() {
        return Err(crate::ApiError::Unauthorized.into());
    }

    let mut tx = state
        .db
        .begin()
        .await
        .map_err(|_| crate::ApiError::Internal)?;

    let row = sqlx::query(
        "SELECT id, run_id, company_id, series_id, status, suggested_quantity::float8 AS suggested_quantity, review_decision FROM forecast_decisions WHERE id=$1 AND company_id=$2 FOR UPDATE",
    )
    .bind(decision_id)
    .bind(actor.company_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?;

    let Some(row) = row else {
        return Err(FlowError::NotFound(
            "Decisão de reposição não encontrada.".into(),
        ));
    };

    let existing_review: Option<String> = row
        .try_get("review_decision")
        .map_err(|_| crate::ApiError::Internal)?;
    if existing_review.is_some() {
        return Err(FlowError::Conflict(
            "Esta decisão já foi revisada e não pode ser revisada novamente.".into(),
        ));
    }
    if decision_val == "modified" && input.modified_quantity.is_none() {
        return Err(crate::ApiError::BadRequest(
            "modified_quantity é obrigatório quando a decisão é 'modified'.".into(),
        )
        .into());
    }

    let id: i32 = row.try_get("id").map_err(|_| crate::ApiError::Internal)?;
    let run_id: i32 = row
        .try_get("run_id")
        .map_err(|_| crate::ApiError::Internal)?;
    let company_id: i32 = row
        .try_get("company_id")
        .map_err(|_| crate::ApiError::Internal)?;
    let series_id: String = row
        .try_get("series_id")
        .map_err(|_| crate::ApiError::Internal)?;
    let status: String = row
        .try_get("status")
        .map_err(|_| crate::ApiError::Internal)?;
    let suggested_quantity: f64 = row
        .try_get("suggested_quantity")
        .map_err(|_| crate::ApiError::Internal)?;

    let modified_quantity = match decision_val.as_str() {
        "modified" => input.modified_quantity.unwrap_or(0.0),
        "approved" => suggested_quantity,
        _ => 0.0,
    };

    let reviewed_at: NaiveDateTime = sqlx::query_scalar(
        "UPDATE forecast_decisions SET reviewed_by=$3, reviewed_at=timezone('UTC',now()), review_decision=$4, review_notes=$5, requires_approval=false, modified_quantity=$6 WHERE id=$1 AND company_id=$2 RETURNING reviewed_at",
    )
    .bind(id)
    .bind(actor.company_id)
    .bind(reviewer_id)
    .bind(&decision_val)
    .bind(&input.notes)
    .bind(modified_quantity)
    .fetch_one(&mut *tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?;

    let changes = json!({
        "decision": decision_val,
        "modified_quantity": modified_quantity,
        "reviewed_by": reviewer_id,
        "notes": input.notes,
    });
    let request_id = request_correlation_id(&headers);
    record_audit_event(
        &mut tx,
        actor.company_id,
        reviewer_id,
        "forecast.decision_reviewed",
        &id.to_string(),
        &series_id,
        &changes,
        request_id.as_deref(),
    )
    .await?;

    tx.commit().await.map_err(|_| crate::ApiError::Internal)?;

    Ok(Json(json!({
        "id": id,
        "run_id": run_id,
        "company_id": company_id,
        "series_id": series_id,
        "status": status,
        "suggested_quantity": suggested_quantity,
        "modified_quantity": modified_quantity,
        "requires_approval": false,
        "reviewed_by": reviewer_id,
        "reviewed_at": super::datetime_iso(reviewed_at),
        "review_decision": decision_val,
        "review_notes": input.notes,
    })))
}

async fn create_purchase_order_from_recommendation(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    body: Bytes,
) -> Result<Json<Value>, FlowError> {
    let actor = crate::authorized_actor(&headers, &state).await?;
    let mut input: GeneratePurchaseOperationRequest = parse_json(&body)?;
    validate_purchase_operation_request(&mut input)?;

    if !forecast_write_actions_enabled() {
        return Err(FlowError::Unavailable(
            "A criação de operações de compra pelo Forecast Engine está desabilitada neste ambiente."
                .into(),
        ));
    }

    require_procurement_capability(&state, &actor, "procurement.operations_manage").await?;

    let mut tx = state
        .db
        .begin()
        .await
        .map_err(|_| crate::ApiError::Internal)?;

    let existing_key: Option<i32> = sqlx::query_scalar(
        "SELECT id FROM forecast_decisions WHERE company_id=$1 AND purchase_idempotency_key=$2 LIMIT 1",
    )
    .bind(actor.company_id)
    .bind(&input.idempotency_key)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?;

    if let Some(existing_id) = existing_key {
        if i64::from(existing_id) != input.decision_id {
            return Err(FlowError::Conflict(
                "A chave de idempotência já foi usada por outra decisão.".into(),
            ));
        }
    }

    let decision_row = sqlx::query(
        "SELECT id, series_id, suggested_quantity::float8 AS suggested_quantity, modified_quantity::float8 AS modified_quantity, cost_price::float8 AS cost_price, supplier_name, requires_approval, review_decision, purchase_operation_id, purchase_idempotency_key FROM forecast_decisions WHERE id=$1 AND company_id=$2 FOR UPDATE",
    )
    .bind(input.decision_id)
    .bind(actor.company_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?;

    let Some(decision) = decision_row else {
        return Err(FlowError::NotFound(
            "Decisão de reposição não encontrada.".into(),
        ));
    };

    let decision_id: i32 = decision
        .try_get("id")
        .map_err(|_| crate::ApiError::Internal)?;
    let series_id: String = decision
        .try_get("series_id")
        .map_err(|_| crate::ApiError::Internal)?;
    let suggested_quantity: f64 = decision
        .try_get("suggested_quantity")
        .map_err(|_| crate::ApiError::Internal)?;
    let modified_quantity: Option<f64> = decision
        .try_get("modified_quantity")
        .map_err(|_| crate::ApiError::Internal)?;
    let cost_price: Option<f64> = decision
        .try_get("cost_price")
        .map_err(|_| crate::ApiError::Internal)?;
    let decision_supplier_name: Option<String> = decision
        .try_get("supplier_name")
        .map_err(|_| crate::ApiError::Internal)?;
    let requires_approval: bool = decision
        .try_get("requires_approval")
        .map_err(|_| crate::ApiError::Internal)?;
    let review_decision: Option<String> = decision
        .try_get("review_decision")
        .map_err(|_| crate::ApiError::Internal)?;
    let purchase_operation_id: Option<i32> = decision
        .try_get("purchase_operation_id")
        .map_err(|_| crate::ApiError::Internal)?;
    let purchase_idempotency_key: Option<String> = decision
        .try_get("purchase_idempotency_key")
        .map_err(|_| crate::ApiError::Internal)?;

    if purchase_operation_id.is_some() {
        return Err(FlowError::Conflict(
            "Esta decisão já está vinculada a uma operação de compra.".into(),
        ));
    }
    if purchase_idempotency_key.is_some() {
        return Err(FlowError::Conflict(
            "Esta decisão já possui uma tentativa de criação registrada.".into(),
        ));
    }
    if !matches!(
        review_decision.as_deref(),
        Some("approved") | Some("modified")
    ) {
        return Err(FlowError::Conflict(
            "A decisão precisa estar aprovada por um comprador autorizado.".into(),
        ));
    }
    if requires_approval {
        return Err(FlowError::Conflict(
            "A decisão ainda requer aprovação humana.".into(),
        ));
    }
    let dec_supplier = decision_supplier_name
        .as_deref()
        .filter(|s| !s.is_empty())
        .ok_or_else(|| {
            FlowError::Conflict("A decisão não possui fornecedor validado.".into())
        })?;

    if input.items.len() != 1 {
        return Err(crate::ApiError::BadRequest(
            "Uma operação derivada de decisão deve conter exatamente um item.".into(),
        )
        .into());
    }

    let item = &input.items[0];
    if item.sku.trim() != series_id.trim() {
        return Err(FlowError::Conflict(
            "O SKU do item não corresponde à decisão aprovada.".into(),
        ));
    }
    if input.supplier_name.trim().to_lowercase() != dec_supplier.trim().to_lowercase() {
        return Err(FlowError::Conflict(
            "O fornecedor do payload não corresponde ao fornecedor aprovado.".into(),
        ));
    }
    if let Some(item_sup) = item.supplier.as_deref() {
        if item_sup.trim().to_lowercase() != input.supplier_name.trim().to_lowercase() {
            return Err(FlowError::Conflict(
                "O fornecedor do item não corresponde ao fornecedor da operação.".into(),
            ));
        }
    }

    let expected_quantity = modified_quantity.unwrap_or(suggested_quantity);
    if expected_quantity <= 0.0 || (f64::from(item.quantity) - expected_quantity).abs() > 1e-6 {
        return Err(FlowError::Conflict(
            "A quantidade do item não corresponde à decisão aprovada.".into(),
        ));
    }

    let Some(decision_cost) = cost_price.filter(|c| *c > 0.0) else {
        return Err(FlowError::Conflict(
            "A decisão não possui custo unitário validado.".into(),
        ));
    };

    let effective_brl = if item.unit_cost_fob_usd > 0.0 {
        item.unit_cost_fob_usd * input.exchange_rate
    } else {
        item.unit_cost_brl
    };
    if effective_brl <= 0.0 || (effective_brl - decision_cost).abs() > 0.01 {
        return Err(FlowError::Conflict(
            "O custo do item não corresponde ao custo validado na decisão.".into(),
        ));
    }
    if item.unit_cost_brl > 0.0 && (item.unit_cost_brl - decision_cost).abs() > 0.01 {
        return Err(FlowError::Conflict(
            "unit_cost_brl não corresponde ao custo validado na decisão.".into(),
        ));
    }

    let op_description = format!(
        "Gerado automaticamente pelo Pareto Forecast Engine para o fornecedor {}",
        input.supplier_name
    );
    let op_row = sqlx::query(
        "INSERT INTO purchase_import_operation(company_id,name,description,incoterms,container_type,status,calculation_mode,extra_cost,created_at,updated_at,dispatch_port,dispatch_destination,exchange_rate,freight_value,insurance_value,thc_value,siscomex_value,freight_agent_fee,merchant_marine_tax,storage_fee,li_licensing_fee,li_emission_fee,pro_employment_fund,customs_broker_fee,other_customs_expenses,national_transport_cost,lisa_reception_fee,icms_fixed_cost,inspection_fee,advisory_fee,prejuizo_estimado,cbm_base,financeiro_pct_primeiro,financeiro_pct_segundo,approval_status) VALUES($1,$2,$3,'FOB',$4,'planning','premissas',0,timezone('UTC',now()),timezone('UTC',now()),$5,$6,$7,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,100,0,'draft') RETURNING id, created_at",
    )
    .bind(actor.company_id)
    .bind(&input.operation_name)
    .bind(&op_description)
    .bind(&input.container_type)
    .bind(&input.dispatch_port)
    .bind(&input.dispatch_destination)
    .bind(input.exchange_rate)
    .fetch_one(&mut *tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?;

    let operation_id: i32 = op_row
        .try_get("id")
        .map_err(|_| crate::ApiError::Internal)?;
    let op_created_at: NaiveDateTime = op_row
        .try_get("created_at")
        .map_err(|_| crate::ApiError::Internal)?;

    let qty = item.quantity;
    let mut fob_usd = item.unit_cost_fob_usd;
    if fob_usd <= 0.0 && item.unit_cost_brl > 0.0 {
        fob_usd = item.unit_cost_brl / input.exchange_rate;
    }
    let fob_brl = fob_usd * input.exchange_rate;
    let total_fob_usd = f64::from(qty) * fob_usd;
    let total_fob_brl = f64::from(qty) * fob_brl;

    let container_name = format!("Container {} #1", input.container_type.to_uppercase());
    let container_id: i32 = sqlx::query_scalar(
        "INSERT INTO purchase_order(company_id,operation_id,name,status,supplier,container_type,created_at,updated_at,exchange_rate,total_products_value,total_freight,total_insurance,total_cif,total_ii,total_ipi,total_pis,total_cofins,total_siscomex,total_di_taxes,total_handling,total_import_cost,final_total_cost) VALUES($1,$2,$3,'negociacao',$4,$5,timezone('UTC',now()),timezone('UTC',now()),$6,$7,0,0,0,0,0,0,0,0,0,0,0,0) RETURNING id",
    )
    .bind(actor.company_id)
    .bind(operation_id)
    .bind(&container_name)
    .bind(&input.supplier_name)
    .bind(&input.container_type)
    .bind(input.exchange_rate)
    .bind(total_fob_usd)
    .fetch_one(&mut *tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?;

    let item_supplier = item
        .supplier
        .as_deref()
        .unwrap_or(input.supplier_name.as_str());
    sqlx::query(
        "INSERT INTO purchase_item(company_id,operation_id,order_id,product_name,product_sku,product_code,ncm_code,quantity,unit_fob,products_value_brl,supplier,is_spare_part,unit_exw,quantity_per_carton,carton_quantity,carton_length,carton_width,carton_height,carton_cbm,carton_net_weight,carton_gross_weight,total_exw,total_fob,fob_30_percent,fob_70_percent,payment_exw,payment_est,payment_100_usd,total_payment,payment_percent,total_cbm,cbm_percent,unit_net_weight,unit_gross_weight,total_net_weight,total_gross_weight,net_weight_percent,freight_cost,freight_di,thc_cost,insurance_cost,insurance_di,customs_value,customs_value_percent,ii_tax_rate,ii_value,ipi_tax_rate,ipi_value,pis_tax_rate,pis_value,cofins_tax_rate,cofins_value,siscomex_value,di_taxes_value,icms_value,icms_rate,handling_cost,enter_invoice,enter_invoice_percent,coaching_cost,total_import_cost,inland_cost,fca_cost,extra_cost,total_extra_cost,real_total_import_cost,final_total_cost,unit_import_cost,unit_final_cost,sale_price,market_price_comp,our_price,difal_venda_cost,icms_venda_cost,pis_cofins_venda_cost,shopee_cost,shopee_fixed_cost,shopee_coupon_cost,other_sales_cost,markup,margin_contribution,margin_contribution_percent,icms_acre_cost,pis_cofins_acre_cost,pis_cofins_shopee_cost,inland_freight_cost,ipi_acre_cost,margin_net,margin_net_percent,difal_cost,margin_no_difal,margin_no_difal_percent,enter_invoice_cbm_percent,unit_import_cost_cbm,recup_impostos_cbm,mc_cbm_com_difal_percent,mc_cbm_sem_difal_percent,mc_sem_prejuizo_percent,voltage_mode,is_catalog_deleted) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,false,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,'single',false)",
    )
    .bind(actor.company_id)
    .bind(operation_id)
    .bind(container_id)
    .bind(&item.product_name)
    .bind(&item.sku)
    .bind(&item.sku)
    .bind(&item.ncm_code)
    .bind(qty)
    .bind(fob_usd)
    .bind(total_fob_brl)
    .bind(item_supplier)
    .execute(&mut *tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?;

    let update_res = sqlx::query(
        "UPDATE forecast_decisions SET purchase_operation_id=$3, purchase_idempotency_key=$4 WHERE id=$1 AND company_id=$2",
    )
    .bind(decision_id)
    .bind(actor.company_id)
    .bind(operation_id)
    .bind(&input.idempotency_key)
    .execute(&mut *tx)
    .await;

    if let Err(err) = update_res {
        if let sqlx::Error::Database(db_err) = &err {
            if db_err.code().as_deref() == Some("23505") {
                return Err(FlowError::Conflict(
                    "A chave de idempotência já foi usada por outra decisão.".into(),
                ));
            }
        }
        return Err(crate::ApiError::Internal.into());
    }

    let changes = json!({
        "operation_id": operation_id,
        "container_id": container_id,
        "quantity": qty,
        "supplier_name": input.supplier_name,
        "idempotency_key": input.idempotency_key,
    });
    let request_id = request_correlation_id(&headers);
    record_audit_event(
        &mut tx,
        actor.company_id,
        &actor.user_id,
        "forecast.purchase_operation_created",
        &decision_id.to_string(),
        &series_id,
        &changes,
        request_id.as_deref(),
    )
    .await?;

    tx.commit().await.map_err(|_| crate::ApiError::Internal)?;

    Ok(Json(json!({
        "operation_id": operation_id,
        "operation_name": input.operation_name,
        "container_id": container_id,
        "container_name": container_name,
        "company_id": actor.company_id,
        "total_items": 1,
        "total_quantity": qty,
        "total_fob_usd": total_fob_usd,
        "total_fob_brl": total_fob_brl,
        "status": "planning",
        "created_at": super::datetime_iso(op_created_at),
    })))
}

fn validate_purchase_operation_request(
    input: &mut GeneratePurchaseOperationRequest,
) -> Result<(), FlowError> {
    if input.decision_id <= 0 {
        return Err(FlowError::Validation(
            "decision_id must be greater than zero".into(),
        ));
    }
    let key_len = input.idempotency_key.chars().count();
    if !(16..=128).contains(&key_len) {
        return Err(FlowError::Validation(
            "idempotency_key must have between 16 and 128 characters".into(),
        ));
    }
    for (field_name, field_val) in [
        ("idempotency_key", &mut input.idempotency_key),
        ("operation_name", &mut input.operation_name),
        ("supplier_name", &mut input.supplier_name),
        ("container_type", &mut input.container_type),
        ("dispatch_port", &mut input.dispatch_port),
        ("dispatch_destination", &mut input.dispatch_destination),
    ] {
        let trimmed = field_val.trim().to_owned();
        if trimmed.is_empty() {
            return Err(FlowError::Validation(format!(
                "{field_name} cannot be empty"
            )));
        }
        *field_val = trimmed;
    }
    if !input.exchange_rate.is_finite() || input.exchange_rate <= 0.0 {
        return Err(FlowError::Validation(
            "exchange_rate must be greater than zero".into(),
        ));
    }
    if input.items.is_empty() {
        return Err(FlowError::Validation("items cannot be empty".into()));
    }
    for item in &mut input.items {
        let sku = item.sku.trim().to_owned();
        let product_name = item.product_name.trim().to_owned();
        if sku.is_empty() || product_name.is_empty() {
            return Err(FlowError::Validation(
                "sku and product_name cannot be empty".into(),
            ));
        }
        item.sku = sku;
        item.product_name = product_name;

        let ncm = item.ncm_code.trim().to_owned();
        let digit_count = ncm.chars().filter(|c| c.is_ascii_digit()).count();
        if digit_count != 8 {
            return Err(FlowError::Validation(
                "ncm_code must contain exactly 8 digits".into(),
            ));
        }
        item.ncm_code = ncm;

        if item.quantity <= 0 {
            return Err(FlowError::Validation(
                "quantity must be greater than zero".into(),
            ));
        }
        validate_nonnegative(item.unit_cost_fob_usd, "unit_cost_fob_usd")?;
        validate_nonnegative(item.unit_cost_brl, "unit_cost_brl")?;

        item.supplier = item
            .supplier
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_owned);
    }
    Ok(())
}

#[allow(clippy::too_many_arguments)]
async fn record_audit_event(
    tx: &mut Transaction<'_, Postgres>,
    company_id: i64,
    actor_id: &str,
    action: &str,
    entity_id: &str,
    entity_label: &str,
    changes: &Value,
    request_id: Option<&str>,
) -> Result<(), crate::ApiError> {
    let changes_str = serde_json::to_string(changes).map_err(|_| crate::ApiError::Internal)?;
    sqlx::query(
        "INSERT INTO audit_events(company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,source_client,request_id,occurred_at,created_at) VALUES($1,'user',$2,(SELECT name FROM \"user\" WHERE id=$2),$3,'forecast_decision',$4,$5,'success',$6,'web',$7,timezone('UTC',now()),timezone('UTC',now()))",
    )
    .bind(company_id)
    .bind(actor_id)
    .bind(action)
    .bind(entity_id)
    .bind(entity_label)
    .bind(changes_str)
    .bind(request_id)
    .execute(&mut **tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?;
    Ok(())
}
