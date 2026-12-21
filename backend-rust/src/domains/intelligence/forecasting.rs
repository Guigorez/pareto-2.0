mod promo_scenario;
mod backtesting;
mod compare_elasticity;
mod engine;
mod recommendation_flow;
mod scan;
mod shadow_accuracy;
mod shadow_accuracy_audit;
mod supplier_orders;

use axum::{
    extract::{Path, Query, State},
    http::HeaderMap,
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use chrono::{Datelike, Duration, NaiveDate, NaiveDateTime};
use serde::Deserialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use sqlx::Row;
use std::sync::Arc;

enum AlertError {
    Api(crate::ApiError),
    NotFound,
    PermissionDenied,
}

impl From<crate::ApiError> for AlertError {
    fn from(error: crate::ApiError) -> Self {
        Self::Api(error)
    }
}

impl IntoResponse for AlertError {
    fn into_response(self) -> Response {
        match self {
            Self::Api(error) => error.into_response(),
            Self::NotFound => (
                axum::http::StatusCode::NOT_FOUND,
                Json(json!({"detail":"Alerta de estoque não encontrado."})),
            )
                .into_response(),
            Self::PermissionDenied => (
                axum::http::StatusCode::FORBIDDEN,
                Json(json!({"detail":"Permissão necessária: procurement.orders_manage."})),
            )
                .into_response(),
        }
    }
}

pub(super) fn router() -> Router<Arc<crate::AppState>> {
    Router::new()
        .route("/api/v1/forecasting/providers", get(providers))
        .merge(promo_scenario::router())
        .route("/api/v1/forecasting/forecast", post(create_forecast))
        .route("/api/v1/forecasting/runs/:sku", get(runs_for_sku))
        .merge(supplier_orders::router())
        .merge(recommendation_flow::router())
        .merge(compare_elasticity::router())
        .route("/api/v1/forecasting/alerts", get(list_alerts))
        .merge(shadow_accuracy::router())
        .merge(scan::router())
        .route(
            "/api/v1/forecasting/alerts/:alert_id/acknowledge",
            post(acknowledge_alert),
        )
        .route(
            "/api/v1/forecasting/analytics/shadow-accuracy/audit",
            post(shadow_accuracy_audit::run_shadow_accuracy_audit),
        )
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct ForecastRequest {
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
    #[serde(default = "default_true")]
    include_empty: bool,
    #[serde(default)]
    include_terminal_statuses: bool,
    #[serde(default = "default_true")]
    run_backtest: bool,
    min_train_size: Option<i32>,
    #[serde(default = "default_one")]
    step: i32,
    #[serde(default)]
    persist: bool,
}

fn default_provider() -> String {
    "seasonal_naive".into()
}
fn default_frequency() -> String {
    "W".into()
}
fn default_quantiles() -> Vec<f64> {
    vec![0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]
}
fn default_true() -> bool {
    true
}
fn default_one() -> i32 {
    1
}

#[derive(Clone)]
struct DemandRow {
    date: NaiveDate,
    quantity: f64,
    price: Option<f64>,
}

async fn create_forecast(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Json(input): Json<ForecastRequest>,
) -> Result<Json<Value>, ForecastHttpError> {
    let company_id = crate::authorized_company(&headers, &state).await?;
    let sku = input.sku.trim();
    let provider = input.provider.trim();
    if sku.is_empty() || provider.is_empty() {
        return Err(crate::ApiError::BadRequest("value cannot be empty".into()).into());
    }
    if input.start_date > input.end_date {
        return Err(
            crate::ApiError::BadRequest("start_date cannot be after end_date".into()).into(),
        );
    }
    if input.horizon <= 0 || input.horizon > 104 {
        return Err(crate::ApiError::BadRequest("horizon must be between 1 and 104".into()).into());
    }
    if input.step <= 0
        || input.min_train_size.is_some_and(|v| v <= 0)
        || input.seasonal_period.is_some_and(|v| v <= 0)
    {
        return Err(crate::ApiError::BadRequest(
            "step, min_train_size and seasonal_period must be greater than zero".into(),
        )
        .into());
    }
    let frequency = normalize_frequency(&input.frequency).ok_or_else(|| {
        crate::ApiError::BadRequest(format!(
            "unsupported frequency {:?}; use one of D, M, W",
            input.frequency
        ))
    })?;
    if input.quantiles.is_empty()
        || input
            .quantiles
            .iter()
            .any(|q| !q.is_finite() || *q <= 0. || *q >= 1.)
        || input.quantiles.windows(2).any(|w| w[0] >= w[1])
    {
        return Err(crate::ApiError::BadRequest(
            "quantiles must be finite, strictly increasing and between 0 and 1".into(),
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
        return Err(ForecastHttpError::Unavailable(format!(
            "forecast provider {provider:?} is not implemented in this Rust runtime"
        )));
    }

    let sales = sqlx::query("SELECT id,issue_date,status,channel,items FROM sales WHERE company_id=$1 AND issue_date >= $2 AND issue_date <= $3 ORDER BY issue_date,id")
        .bind(company_id).bind(input.start_date).bind(input.end_date).fetch_all(&state.db).await.map_err(|_| crate::ApiError::Internal)?;
    let mut sale_ids = Vec::with_capacity(sales.len());
    for sale in &sales {
        let sale_id: i32 = sale.try_get("id").map_err(|_| crate::ApiError::Internal)?;
        sale_ids.push(sale_id as i64);
    }
    let mut item_rows_by_sale: std::collections::HashMap<i64, Vec<(String, f64, Option<f64>)>> =
        std::collections::HashMap::new();
    for chunk in sale_ids.chunks(5000) {
        let item_rows = sqlx::query(
            "SELECT sale_id::bigint AS sale_id, code, quantity::float8 AS quantity, price::float8 AS price FROM sale_items WHERE company_id=$1 AND sale_id::bigint = ANY($2) ORDER BY id",
        )
        .bind(company_id)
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
    let mut records = Vec::new();
    let mut stats = json!({"input_records":0,"excluded_terminal_records":0,"excluded_channel_records":0,"excluded_out_of_range_records":0,"skipped_non_finite_quantities":0,"stock_snapshot_count":0,"stockout_snapshot_count":0,"excluded_stock_out_of_range":0});
    let channel_filter = input
        .channel
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(normalize_text);
    for sale in sales {
        let sale_id: i32 = sale.try_get("id").map_err(|_| crate::ApiError::Internal)?;
        let date: NaiveDate = sale
            .try_get("issue_date")
            .map_err(|_| crate::ApiError::Internal)?;
        let status: Option<String> = sale
            .try_get("status")
            .map_err(|_| crate::ApiError::Internal)?;
        let channel: Option<String> = sale
            .try_get("channel")
            .map_err(|_| crate::ApiError::Internal)?;
        let items: Option<String> = sale
            .try_get("items")
            .map_err(|_| crate::ApiError::Internal)?;
        let normalized_status = normalize_text(status.as_deref().unwrap_or_default());
        let terminal = [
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
        .any(|token| normalized_status.contains(token));
        if terminal && !input.include_terminal_statuses {
            stats["excluded_terminal_records"] =
                json!(stats["excluded_terminal_records"].as_u64().unwrap_or(0) + 1);
            continue;
        }
        let mut item_rows = item_rows_by_sale
            .remove(&(sale_id as i64))
            .unwrap_or_default();
        if item_rows.is_empty() {
            if let Some(raw) = items {
                if let Ok(values) = serde_json::from_str::<Vec<Value>>(&raw) {
                    item_rows = values
                        .into_iter()
                        .filter_map(|v| {
                            let code = v
                                .get("code")
                                .or_else(|| v.get("sku"))
                                .or_else(|| v.get("product_sku"))?
                                .as_str()?
                                .to_owned();
                            let quantity = v.get("quantity").or_else(|| v.get("qty"))?.as_f64()?;
                            let price = v
                                .get("price")
                                .or_else(|| v.get("unit_price"))
                                .and_then(Value::as_f64);
                            Some((code, quantity, price))
                        })
                        .collect();
                }
            }
        }
        for (code, quantity, price) in item_rows {
            if code.trim() != sku {
                continue;
            }
            stats["input_records"] = json!(stats["input_records"].as_u64().unwrap_or(0) + 1);
            if let Some(wanted) = channel_filter.as_deref() {
                if normalize_text(channel.as_deref().unwrap_or_default()) != wanted {
                    stats["excluded_channel_records"] =
                        json!(stats["excluded_channel_records"].as_u64().unwrap_or(0) + 1);
                    continue;
                }
            }
            if !quantity.is_finite() {
                stats["skipped_non_finite_quantities"] =
                    json!(stats["skipped_non_finite_quantities"].as_u64().unwrap_or(0) + 1);
                continue;
            }
            records.push(DemandRow {
                date,
                quantity,
                price,
            });
        }
    }
    if records.is_empty() {
        return Err(crate::ApiError::BadRequest(format!(
            "no demand history found for company {company_id} and SKU {sku:?}"
        ))
        .into());
    }

    let global_periods = periods_between(
        period_start(input.start_date, frequency),
        period_start(input.end_date, frequency),
        frequency,
    );
    let mut sums = std::collections::HashMap::<NaiveDate, f64>::new();
    let mut observed = std::collections::HashSet::<NaiveDate>::new();
    let mut price_rev = std::collections::HashMap::<NaiveDate, f64>::new();
    let mut price_qty = std::collections::HashMap::<NaiveDate, f64>::new();
    for row in &records {
        let period = period_start(row.date, frequency);
        *sums.entry(period).or_default() += row.quantity;
        observed.insert(period);
        if let Some(price) = row.price.filter(|p| *p > 0. && row.quantity > 0.) {
            *price_rev.entry(period).or_default() += price * row.quantity;
            *price_qty.entry(period).or_default() += row.quantity;
        }
    }
    let dates = if input.include_empty {
        global_periods
    } else {
        observed.iter().copied().collect::<Vec<_>>()
    };
    let mut dates = dates;
    dates.sort();
    dates.dedup();
    if dates.is_empty() {
        return Err(crate::ApiError::BadRequest("no demand history found".into()).into());
    }
    let history = dates
        .iter()
        .map(|d| sums.get(d).copied().unwrap_or(0.))
        .collect::<Vec<_>>();
    let observed_flags = dates
        .iter()
        .map(|d| observed.contains(d))
        .collect::<Vec<_>>();
    let mut prices = Vec::new();
    let mut relative_prices = Vec::new();
    if price_qty.values().any(|v| *v > 0.) {
        let mut raw = dates
            .iter()
            .map(|d| {
                price_qty
                    .get(d)
                    .filter(|v| **v > 0.)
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
                (finite[finite.len() / 2 - 1] + finite[finite.len() / 2]) / 2.
            };
            prices = raw.iter().map(|v| v.unwrap_or(median)).collect();
            relative_prices = prices
                .iter()
                .map(|v| v / if median > 0. { median } else { 1. })
                .collect();
        }
    }
    stats["frequency"] = json!(frequency.to_string());
    stats["requested_start"] = json!(input.start_date.to_string());
    stats["requested_end"] = json!(input.end_date.to_string());
    stats["observed_periods"] = json!(observed_flags.iter().filter(|v| **v).count());
    stats["calendar_periods"] = json!(dates.len());
    stats["stockout_periods"] = json!(0);
    stats["unknown_stock_periods"] = json!(dates.len());
    stats["stockout_threshold"] = json!(0.0);
    stats["channel_filter"] = json!(channel_filter);
    stats["exclude_terminal_statuses"] = json!(!input.include_terminal_statuses);
    let series_id = sku.to_owned();
    let output = engine::forecast(
        provider,
        engine::ForecastInput {
            history: &history,
            horizon: input.horizon as usize,
            quantiles: &input.quantiles,
            frequency: frequency_code(frequency),
            seasonal_period: input.seasonal_period.map(|v| v as usize),
        },
    )
    .map_err(crate::ApiError::BadRequest)?;

    let snapshot = json!({
        "series_id": series_id,
        "dates": dates.iter().map(ToString::to_string).collect::<Vec<_>>(),
        "values": history,
        "observed": observed_flags,
        "stockout": vec![Value::Null; dates.len()],
    });
    let snapshot_bytes = serde_json::to_vec(&snapshot).map_err(|_| crate::ApiError::Internal)?;
    let snapshot_hash = Sha256::digest(snapshot_bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect::<String>();
    let mut run_metadata = json!({"backtest_requested":input.run_backtest,"history_length":history.len(),"observed_periods":observed_flags.iter().filter(|v|**v).count(),"observed_ratio":observed_flags.iter().filter(|v|**v).count() as f64/history.len() as f64,"stockout_periods":0,"unknown_stock_periods":history.len(),"uncensored_stockouts":false,"input_snapshot_sha256":snapshot_hash});
    let min_train = input.min_train_size.unwrap_or((input.horizon * 2).max(8));
    let backtest: Option<Value>;
    if !input.run_backtest {
        run_metadata["backtest_status"] = json!("disabled");
        backtest = None;
    } else if history.len() < (min_train + input.horizon) as usize {
        run_metadata["backtest_status"] = json!("skipped_insufficient_history");
        run_metadata["backtest_required_observations"] = json!(min_train + input.horizon);
        backtest = None;
    } else {
        let report = backtesting::rolling_backtest(
            provider,
            &history,
            input.horizon as usize,
            min_train as usize,
            input.step as usize,
            &input.quantiles,
            &series_id,
            frequency_code(frequency),
        )
        .map_err(crate::ApiError::BadRequest)?;
        run_metadata["backtest_status"] = json!("completed");
        run_metadata["backtest_fold_count"] = json!(report["fold_count"]);
        backtest = Some(report);
    }
    let forecast_json = json!({"provider":provider,"model_version":"1.0.0","series_id":series_id,"horizon":input.horizon,"point_forecast":output.point,"quantiles":quantile_map(&input.quantiles,&output.quantile_rows),"metadata":output.metadata});
    let series_json = json!({"series_id":series_id,"frequency":frequency_code(frequency),"dates":dates,"values":history,"observed":observed_flags,"stockout":vec![Value::Null; dates.len()],"prices":prices,"relative_prices":relative_prices,"metadata":stats});
    let response_metadata = if input.persist {
        let run_id = persist_run(
            &state,
            company_id,
            &series_id,
            provider,
            frequency_code(frequency),
            input.horizon,
            input.start_date,
            input.end_date,
            &dates,
            &output.point,
            &input.quantiles,
            &output.quantile_rows,
            &run_metadata,
            backtest.as_ref(),
        )
        .await?;
        let mut metadata = run_metadata;
        metadata["persist_run_id"] = json!(run_id);
        metadata
    } else {
        run_metadata
    };
    Ok(Json(
        json!({"series":series_json,"forecast":forecast_json,"backtest":backtest,"metadata":response_metadata}),
    ))
}

enum ForecastHttpError {
    Api(crate::ApiError),
    Unavailable(String),
}
impl From<crate::ApiError> for ForecastHttpError {
    fn from(error: crate::ApiError) -> Self {
        Self::Api(error)
    }
}
impl IntoResponse for ForecastHttpError {
    fn into_response(self) -> Response {
        match self {
            Self::Api(error) => error.into_response(),
            Self::Unavailable(detail) => (
                axum::http::StatusCode::SERVICE_UNAVAILABLE,
                Json(json!({"detail":detail})),
            )
                .into_response(),
        }
    }
}

fn quantile_map(levels: &[f64], rows: &[Vec<f64>]) -> Value {
    let mut map = serde_json::Map::new();
    for (index, level) in levels.iter().enumerate() {
        map.insert(
            level.to_string(),
            json!(rows.iter().map(|r| r[index]).collect::<Vec<_>>()),
        );
    }
    Value::Object(map)
}

async fn persist_run(
    state: &crate::AppState,
    company: i64,
    sku: &str,
    provider: &str,
    frequency: &str,
    horizon: i32,
    start: NaiveDate,
    end: NaiveDate,
    history_dates: &[NaiveDate],
    points: &[f64],
    levels: &[f64],
    quantiles: &[Vec<f64>],
    metadata: &Value,
    backtest: Option<&Value>,
) -> Result<i32, crate::ApiError> {
    let mut tx = state
        .db
        .begin()
        .await
        .map_err(|_| crate::ApiError::Internal)?;
    let last = *history_dates.last().ok_or(crate::ApiError::Internal)?;
    let snapshot = serde_json::to_string(metadata).map_err(|_| crate::ApiError::Internal)?;
    let run_id:i32=sqlx::query_scalar("INSERT INTO forecast_runs(company_id,series_id,provider,model_version,frequency,horizon,start_date,end_date,status,metadata_json,created_at) VALUES($1,$2,$3,'1.0.0',$4,$5,$6,$7,'completed',$8,now()) RETURNING id")
        .bind(company).bind(sku).bind(provider).bind(frequency).bind(horizon).bind(start).bind(end).bind(snapshot).fetch_one(&mut *tx).await.map_err(|_|crate::ApiError::Internal)?;
    let mut date = period_start(last, frequency_from_code(frequency));
    for (index, point) in points.iter().enumerate() {
        date = next_period(date, frequency_from_code(frequency));
        let pick = |q: f64| {
            levels
                .iter()
                .position(|level| (*level - q).abs() < 1e-12)
                .map(|i| quantiles[index][i])
        };
        sqlx::query("INSERT INTO forecast_points(run_id,company_id,series_id,period_index,period_date,point_forecast,p10,p50,p90) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)")
            .bind(run_id).bind(company).bind(sku).bind(index as i32).bind(date).bind(point).bind(pick(0.1)).bind(pick(0.5)).bind(pick(0.9)).execute(&mut *tx).await.map_err(|_|crate::ApiError::Internal)?;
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
                sqlx::query("INSERT INTO forecast_metrics(run_id,company_id,metric_name,metric_value,fold_count) VALUES($1,$2,$3,$4,$5)")
                    .bind(run_id).bind(company).bind(name).bind(value).bind(folds)
                    .execute(&mut *tx).await.map_err(|_| crate::ApiError::Internal)?;
            }
        }
    }
    tx.commit().await.map_err(|_| crate::ApiError::Internal)?;
    Ok(run_id)
}

fn normalize_text(value: &str) -> String {
    value
        .trim()
        .to_lowercase()
        .chars()
        .map(|c| match c {
            'á' | 'à' | 'â' | 'ã' | 'ä' => 'a',
            'é' | 'è' | 'ê' | 'ë' => 'e',
            'í' | 'ì' | 'î' | 'ï' => 'i',
            'ó' | 'ò' | 'ô' | 'õ' | 'ö' => 'o',
            'ú' | 'ù' | 'û' | 'ü' => 'u',
            'ç' => 'c',
            _ => c,
        })
        .collect()
}
fn normalize_frequency(value: &str) -> Option<char> {
    match value.trim().to_ascii_uppercase().as_str() {
        "D" | "DAY" | "DAILY" => Some('D'),
        "W" | "WEEK" | "WEEKLY" | "W-MON" | "W-SUN" => Some('W'),
        "M" | "MONTH" | "MONTHLY" => Some('M'),
        _ => None,
    }
}
fn frequency_code(frequency: char) -> &'static str {
    match frequency {
        'D' => "D",
        'M' => "M",
        _ => "W",
    }
}
fn frequency_from_code(value: &str) -> char {
    value.chars().next().unwrap_or('W')
}
fn period_start(date: NaiveDate, frequency: char) -> NaiveDate {
    match frequency {
        'D' => date,
        'W' => date - Duration::days(date.weekday().num_days_from_monday() as i64),
        'M' => date.with_day(1).unwrap_or(date),
        _ => date,
    }
}
fn next_period(date: NaiveDate, frequency: char) -> NaiveDate {
    match frequency {
        'D' => date + Duration::days(1),
        'W' => date + Duration::days(7),
        'M' => {
            let (year, month) = if date.month() == 12 {
                (date.year() + 1, 1)
            } else {
                (date.year(), date.month() + 1)
            };
            NaiveDate::from_ymd_opt(year, month, 1).unwrap_or(date + Duration::days(30))
        }
        _ => date + Duration::days(1),
    }
}
fn periods_between(start: NaiveDate, end: NaiveDate, frequency: char) -> Vec<NaiveDate> {
    let mut dates = Vec::new();
    let mut current = start;
    while current <= end {
        dates.push(current);
        let next = next_period(current, frequency);
        if next <= current {
            break;
        }
        current = next;
    }
    dates
}

async fn providers(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
) -> Result<Json<Value>, crate::ApiError> {
    crate::authorized_company(&headers, &state).await?;
    // Provider discovery is local metadata. No model package or provider endpoint is called.
    Ok(Json(json!([
        {"provider":"seasonal_naive","version":"1.0.0","status":"ready"},
        {"provider":"moving_average","version":"1.0.0","status":"ready"},
        {"provider":"ets","version":"1.0.0","status":"unavailable"},
        {"provider":"croston_sba","version":"1.0.0","status":"ready"},
        {"provider":"ridge_arx","version":"1.0.0","status":"unavailable"},
        {"provider":"adaptive_mean_reversion","version":"1.0.0","status":"unavailable"},
        {"provider":"timesfm_2_5","version":"3.0.1","status":"unavailable"},
        {"provider":"timesfm_3_research","version":"3.0.1","status":"unavailable"}
    ])))
}

async fn runs_for_sku(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Path(sku): Path<String>,
) -> Result<Json<Value>, crate::ApiError> {
    let company_id = crate::authorized_company(&headers, &state).await?;
    let sku = sku.trim();
    if sku.is_empty() {
        return Err(crate::ApiError::BadRequest("sku cannot be empty".into()));
    }
    let rows = sqlx::query(
        "SELECT id, company_id, series_id, provider, model_version, frequency, horizon, start_date, end_date, created_at FROM forecast_runs WHERE company_id=$1 AND series_id=$2 ORDER BY created_at DESC LIMIT $3"
    ).bind(company_id).bind(sku).bind(50_i64).fetch_all(&state.db).await.map_err(|_| crate::ApiError::Internal)?;
    let mut runs = Vec::with_capacity(rows.len());
    for row in rows {
        let created_at: NaiveDateTime = row
            .try_get("created_at")
            .map_err(|_| crate::ApiError::Internal)?;
        let start_date: NaiveDate = row
            .try_get("start_date")
            .map_err(|_| crate::ApiError::Internal)?;
        let end_date: NaiveDate = row
            .try_get("end_date")
            .map_err(|_| crate::ApiError::Internal)?;
        runs.push(json!({
            "id": row.try_get::<i32,_>("id").map_err(|_| crate::ApiError::Internal)?,
            "company_id": row.try_get::<i32,_>("company_id").map_err(|_| crate::ApiError::Internal)?,
            "series_id": row.try_get::<String,_>("series_id").map_err(|_| crate::ApiError::Internal)?,
            "provider": row.try_get::<String,_>("provider").map_err(|_| crate::ApiError::Internal)?,
            "model_version": row.try_get::<String,_>("model_version").map_err(|_| crate::ApiError::Internal)?,
            "frequency": row.try_get::<String,_>("frequency").map_err(|_| crate::ApiError::Internal)?,
            "horizon": row.try_get::<i32,_>("horizon").map_err(|_| crate::ApiError::Internal)?,
            "start_date": start_date,
            "end_date": end_date,
            "created_at": datetime_iso(created_at)
        }));
    }
    Ok(Json(Value::Array(runs)))
}

#[derive(Deserialize)]
struct AlertFilters {
    status: Option<String>,
    severity: Option<String>,
    sku: Option<String>,
    // The frontend currently sends this field, but Python's list endpoint does not apply it.
    #[allow(dead_code)]
    limit: Option<i64>,
}

const ALERT_FIELDS: &str = "id,company_id,sku,product_name,alert_type,severity,
    current_stock,inbound_stock,projected_weekly_demand,coverage_days,lead_time_days,stockout_date,
    financial_impact::float8 AS financial_impact,revenue_at_risk::float8 AS revenue_at_risk,
    margin_at_risk::float8 AS margin_at_risk,capital_at_risk::float8 AS capital_at_risk,
    price_source,data_confidence,suggested_action,status,acknowledged_by,created_at";

async fn list_alerts(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Query(filters): Query<AlertFilters>,
) -> Result<Json<Value>, crate::ApiError> {
    let company_id = crate::authorized_company(&headers, &state).await?;
    let status = filters.status.as_deref().unwrap_or("active");
    let severity = filters.severity.filter(|v| !v.is_empty());
    let sku = filters
        .sku
        .filter(|v| !v.is_empty())
        .map(|v| v.trim().to_owned());
    let rows = sqlx::query(&format!(
        "SELECT {ALERT_FIELDS} FROM forecast_alerts
         WHERE company_id=$1 AND status=$2 AND ($3::text IS NULL OR severity=$3)
           AND ($4::text IS NULL OR sku=$4) ORDER BY forecast_alerts.financial_impact DESC"
    ))
    .bind(company_id)
    .bind(status)
    .bind(severity)
    .bind(sku)
    .fetch_all(&state.db)
    .await
    .map_err(|_| crate::ApiError::Internal)?;

    rows.iter()
        .map(alert_json)
        .collect::<Result<Vec<_>, _>>()
        .map(|alerts| Json(Value::Array(alerts)))
}

#[derive(Deserialize, Default)]
struct AcknowledgeInput {
    // Accepted by Python's request model for client compatibility; intentionally not persisted.
    #[allow(dead_code)]
    notes: Option<String>,
}

async fn acknowledge_alert(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Path(alert_id): Path<i32>,
    payload: Option<Json<AcknowledgeInput>>,
) -> Result<Json<Value>, AlertError> {
    let actor = crate::authorized_actor(&headers, &state).await?;
    let company_id = actor.company_id;
    if !actor.is_superuser && !has_procurement_manage(&state, company_id, &actor.user_id).await? {
        return Err(AlertError::PermissionDenied);
    }

    let mut tx = state
        .db
        .begin()
        .await
        .map_err(|_| crate::ApiError::Internal)?;
    let row = sqlx::query(&format!(
        "UPDATE forecast_alerts SET status='acknowledged',acknowledged_by=$3,
           acknowledged_at=timezone('UTC',now()),updated_at=timezone('UTC',now())
         WHERE id=$1 AND company_id=$2 RETURNING {ALERT_FIELDS}"
    ))
    .bind(alert_id)
    .bind(company_id)
    .bind(&actor.user_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?;
    let Some(row) = row else {
        return Err(AlertError::NotFound);
    };
    let sku: String = row.try_get("sku").map_err(|_| crate::ApiError::Internal)?;
    let alert = alert_json(&row)?;
    let _notes = payload.and_then(|Json(value)| value.notes);
    let changes = json!({"acknowledged_by":actor.user_id,"previous_status":"active"});
    let request_id = headers.get("x-request-id").and_then(|v| v.to_str().ok());
    sqlx::query("INSERT INTO audit_events(company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,source_client,request_id,occurred_at,created_at) VALUES($1,'user',$2,(SELECT name FROM \"user\" WHERE id=$2),'forecast.inventory_alert_acknowledged','forecast_alert',$3,$4,'success',$5,'web',$6,now(),now())")
        .bind(company_id).bind(&actor.user_id).bind(alert_id.to_string()).bind(&sku).bind(changes.to_string()).bind(request_id)
        .execute(&mut *tx).await.map_err(|_| crate::ApiError::Internal)?;
    tx.commit().await.map_err(|_| crate::ApiError::Internal)?;

    Ok(Json(alert))
}

pub(super) async fn has_procurement_manage(
    state: &crate::AppState,
    company_id: i64,
    user_id: &str,
) -> Result<bool, crate::ApiError> {
    // Forecast alerts are company-owned legacy records. Match Python's allow_any_active_team
    // behavior while still requiring an active, time-valid capability assignment.
    sqlx::query_scalar(r#"
        SELECT
          EXISTS (
            SELECT 1 FROM user_access_role_assignments a
            JOIN access_roles r ON r.id=a.role_id AND r.company_id=a.company_id AND r.is_active
            JOIN access_role_capabilities rc ON rc.role_id=r.id
            JOIN access_capabilities c ON c.id=rc.capability_id AND c.key='procurement.orders_manage'
            WHERE a.company_id=$1 AND a.user_id=$2 AND a.is_active
              AND (a.starts_at IS NULL OR a.starts_at<=now()) AND (a.ends_at IS NULL OR a.ends_at>now())
              AND r.default_scope IN ('company','global')
          ) OR EXISTS (
            SELECT 1 FROM user_responsibility_assignments a
            JOIN operational_responsibilities r ON r.id=a.responsibility_id AND r.company_id=a.company_id AND r.is_active
            JOIN responsibility_capabilities rc ON rc.responsibility_id=r.id
            JOIN access_capabilities c ON c.id=rc.capability_id AND c.key='procurement.orders_manage'
            WHERE a.company_id=$1 AND a.user_id=$2 AND a.is_active
              AND (a.starts_at IS NULL OR a.starts_at<=now()) AND (a.ends_at IS NULL OR a.ends_at>now())
              AND (r.default_scope IN ('company','global') OR (r.default_scope='team' AND (
                  EXISTS (SELECT 1 FROM organization_team_memberships m
                    WHERE m.company_id=$1 AND m.team_id=r.team_id AND m.user_id=$2 AND m.is_active
                      AND (m.starts_at IS NULL OR m.starts_at<=now()) AND (m.ends_at IS NULL OR m.ends_at>now()))
                  OR EXISTS (SELECT 1 FROM team_members m JOIN team_companies t ON t.team_id=m.team_id
                    WHERE t.company_id=$1 AND t.team_id=r.team_id AND m.user_id=$2)
              )))
              AND NOT EXISTS (
                SELECT 1 FROM coverage_plans cp JOIN coverage_assignments ca ON ca.coverage_plan_id=cp.id
                WHERE cp.company_id=$1 AND cp.absent_user_id=$2 AND cp.status='active' AND ca.mode='replace'
                  AND ca.responsibility_id=r.id AND cp.starts_at<=now() AND cp.ends_at>now()
              )
          )
    "#)
    .bind(company_id)
    .bind(user_id)
    .fetch_one(&state.db)
    .await
    .map_err(|_| crate::ApiError::Internal)
}

fn alert_json(row: &sqlx::postgres::PgRow) -> Result<Value, crate::ApiError> {
    let stockout_date: Option<NaiveDate> = row
        .try_get("stockout_date")
        .map_err(|_| crate::ApiError::Internal)?;
    let created_at: NaiveDateTime = row
        .try_get("created_at")
        .map_err(|_| crate::ApiError::Internal)?;
    Ok(json!({
        "id": row.try_get::<i32,_>("id").map_err(|_| crate::ApiError::Internal)?,
        "company_id": row.try_get::<i32,_>("company_id").map_err(|_| crate::ApiError::Internal)?,
        "sku": row.try_get::<String,_>("sku").map_err(|_| crate::ApiError::Internal)?,
        "product_name": row.try_get::<String,_>("product_name").map_err(|_| crate::ApiError::Internal)?,
        "alert_type": row.try_get::<String,_>("alert_type").map_err(|_| crate::ApiError::Internal)?,
        "severity": row.try_get::<String,_>("severity").map_err(|_| crate::ApiError::Internal)?,
        "current_stock": row.try_get::<f64,_>("current_stock").map_err(|_| crate::ApiError::Internal)?,
        "inbound_stock": row.try_get::<f64,_>("inbound_stock").map_err(|_| crate::ApiError::Internal)?,
        "projected_weekly_demand": row.try_get::<f64,_>("projected_weekly_demand").map_err(|_| crate::ApiError::Internal)?,
        "coverage_days": row.try_get::<f64,_>("coverage_days").map_err(|_| crate::ApiError::Internal)?,
        "lead_time_days": row.try_get::<i32,_>("lead_time_days").map_err(|_| crate::ApiError::Internal)?,
        "stockout_date": stockout_date,
        "financial_impact": row.try_get::<f64,_>("financial_impact").map_err(|_| crate::ApiError::Internal)?,
        "revenue_at_risk": row.try_get::<f64,_>("revenue_at_risk").map_err(|_| crate::ApiError::Internal)?,
        "margin_at_risk": row.try_get::<Option<f64>,_>("margin_at_risk").map_err(|_| crate::ApiError::Internal)?,
        "capital_at_risk": row.try_get::<f64,_>("capital_at_risk").map_err(|_| crate::ApiError::Internal)?,
        "price_source": row.try_get::<Option<String>,_>("price_source").map_err(|_| crate::ApiError::Internal)?,
        "data_confidence": row.try_get::<Option<String>,_>("data_confidence").map_err(|_| crate::ApiError::Internal)?,
        "suggested_action": row.try_get::<String,_>("suggested_action").map_err(|_| crate::ApiError::Internal)?,
        "status": row.try_get::<String,_>("status").map_err(|_| crate::ApiError::Internal)?,
        "acknowledged_by": row.try_get::<Option<String>,_>("acknowledged_by").map_err(|_| crate::ApiError::Internal)?,
        "created_at": datetime_iso(created_at)
    }))
}

fn datetime_iso(value: NaiveDateTime) -> String {
    format!("{}T{}", value.date(), value.time().format("%H:%M:%S%.f"))
}
