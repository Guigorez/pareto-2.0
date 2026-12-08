//! Model comparison and SKU price elasticity endpoints matching `forecasting/router.py`.

use axum::{
    extract::{rejection::JsonRejection, Path, Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use chrono::{Datelike, Duration, Local, NaiveDate};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use std::{
    collections::{BTreeMap, HashMap, HashSet},
    sync::Arc,
};

pub(super) fn router() -> Router<Arc<crate::AppState>> {
    Router::new()
        .route("/api/v1/forecasting/compare", post(compare_forecast))
        .route(
            "/api/v1/forecasting/analytics/elasticity/:sku",
            get(get_sku_price_elasticity),
        )
}

enum CompareElasticityError {
    Api(crate::ApiError),
    Validation(String),
    NotFound(String),
}

impl From<crate::ApiError> for CompareElasticityError {
    fn from(value: crate::ApiError) -> Self {
        Self::Api(value)
    }
}

impl IntoResponse for CompareElasticityError {
    fn into_response(self) -> Response {
        match self {
            Self::Api(error) => error.into_response(),
            Self::Validation(detail) => (
                StatusCode::UNPROCESSABLE_ENTITY,
                Json(json!({"detail": detail})),
            )
                .into_response(),
            Self::NotFound(detail) => (
                StatusCode::NOT_FOUND,
                Json(json!({"detail": detail})),
            )
                .into_response(),
        }
    }
}

fn default_providers() -> Vec<String> {
    vec![
        "seasonal_naive".into(),
        "moving_average".into(),
        "ets".into(),
        "croston_sba".into(),
    ]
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

fn default_target_coverage() -> f64 {
    0.8
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct CompareRequest {
    sku: String,
    start_date: NaiveDate,
    end_date: NaiveDate,
    horizon: i32,
    #[serde(default = "default_providers")]
    providers: Vec<String>,
    #[serde(default = "default_frequency")]
    frequency: String,
    channel: Option<String>,
    #[serde(default = "default_quantiles")]
    quantiles: Vec<f64>,
    #[allow(dead_code)]
    seasonal_period: Option<i32>,
    #[serde(default = "default_true")]
    include_empty: bool,
    #[serde(default)]
    include_terminal_statuses: bool,
    min_train_size: Option<i32>,
    #[serde(default = "default_one")]
    step: i32,
    #[serde(default = "default_target_coverage")]
    target_coverage: f64,
}

#[derive(Deserialize)]
struct ElasticityQueryRaw {
    start_date: Option<String>,
    end_date: Option<String>,
    channel: Option<String>,
}

const KNOWN_PROVIDERS: &[&str] = &[
    "seasonal_naive",
    "moving_average",
    "ets",
    "croston_sba",
    "ridge_arx",
    "adaptive_mean_reversion",
    "timesfm_2_5",
    "timesfm_3_research",
];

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

fn is_terminal_sale_status(status: &str) -> bool {
    let normalized = normalize_text(status);
    [
        "cancel",
        "canceled",
        "cancelled",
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
    .any(|token| normalized.contains(token))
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

struct SalesDemandRecord {
    timestamp: NaiveDate,
    quantity: f64,
    channel: Option<String>,
    status: Option<String>,
    price: Option<f64>,
}

struct StockSnapshot {
    timestamp: NaiveDate,
    quantity: f64,
    reserved: f64,
}

impl StockSnapshot {
    fn is_stockout(&self, threshold: f64) -> bool {
        (self.quantity - self.reserved) <= threshold
    }
}

struct DemandSeries {
    series_id: String,
    frequency: char,
    dates: Vec<NaiveDate>,
    values: Vec<f64>,
    observed: Vec<bool>,
    stockout: Vec<Option<bool>>,
    prices: Vec<f64>,
    relative_prices: Vec<f64>,
    metadata: Value,
}

impl DemandSeries {
    fn observed_periods(&self) -> usize {
        self.observed.iter().filter(|&&v| v).count()
    }

    fn stockout_periods(&self) -> usize {
        self.stockout.iter().filter(|&&v| v == Some(true)).count()
    }

    fn unknown_stock_periods(&self) -> usize {
        self.stockout.iter().filter(|v| v.is_none()).count()
    }

    fn uncensored_values(&self, window: usize) -> Vec<f64> {
        if !self.stockout.iter().any(|&v| v == Some(true)) {
            return self.values.clone();
        }
        let mut adjusted = self.values.clone();
        for (i, &is_so) in self.stockout.iter().enumerate() {
            if is_so == Some(true) {
                let start_idx = i.saturating_sub(window);
                let valid_preceding: Vec<f64> = (start_idx..i)
                    .filter(|&j| self.stockout[j] == Some(false) && self.values[j] > 0.0)
                    .map(|j| self.values[j])
                    .collect();
                let expected = if !valid_preceding.is_empty() {
                    valid_preceding.iter().sum::<f64>() / valid_preceding.len() as f64
                } else {
                    let prior_valid: Vec<f64> = (0..i)
                        .filter(|&j| self.stockout[j] == Some(false) && self.values[j] > 0.0)
                        .map(|j| self.values[j])
                        .collect();
                    if !prior_valid.is_empty() {
                        prior_valid.iter().sum::<f64>() / prior_valid.len() as f64
                    } else {
                        0.0
                    }
                };
                adjusted[i] = adjusted[i].max(expected);
            }
        }
        adjusted
    }

    fn to_json(&self) -> Value {
        json!({
            "series_id": self.series_id,
            "frequency": frequency_code(self.frequency),
            "dates": self.dates.iter().map(ToString::to_string).collect::<Vec<_>>(),
            "values": self.values,
            "observed": self.observed,
            "stockout": self.stockout,
            "prices": self.prices,
            "relative_prices": self.relative_prices,
            "metadata": self.metadata,
        })
    }
}

fn json_item_str(item: &Value, keys: &[&str]) -> Option<String> {
    for key in keys {
        if let Some(val) = item.get(*key) {
            match val {
                Value::String(s) => return Some(s.clone()),
                Value::Number(n) => return Some(n.to_string()),
                _ => {}
            }
        }
    }
    None
}

fn json_item_f64(item: &Value, keys: &[&str]) -> Option<f64> {
    for key in keys {
        if let Some(val) = item.get(*key) {
            match val {
                Value::Number(n) => {
                    if let Some(f) = n.as_f64() {
                        return Some(f);
                    }
                }
                Value::String(s) => {
                    if let Ok(f) = s.trim().parse::<f64>() {
                        return Some(f);
                    }
                }
                _ => {}
            }
        }
    }
    None
}

async fn load_demand_series(
    state: &crate::AppState,
    company_id: i64,
    sku: &str,
    start_date: NaiveDate,
    end_date: NaiveDate,
    frequency: char,
    channel: Option<&str>,
    include_empty: bool,
    include_terminal_statuses: bool,
) -> Result<Option<DemandSeries>, crate::ApiError> {
    let sku_filter = sku.trim();

    let mut sku_to_mat: HashMap<String, i64> = HashMap::new();
    let mut mat_to_sku: HashMap<i64, String> = HashMap::new();
    if let Ok(inv_rows) =
        sqlx::query("SELECT material_id::bigint AS material_id, sku FROM inventory WHERE company_id=$1")
            .bind(company_id)
            .fetch_all(&state.db)
            .await
    {
        for row in inv_rows {
            if let Ok(mat_id) = row.try_get::<i64, _>("material_id") {
                mat_to_sku.insert(mat_id, mat_id.to_string());
                if let Ok(Some(raw_sku)) = row.try_get::<Option<String>, _>("sku") {
                    let clean_sku = raw_sku.trim();
                    if !clean_sku.is_empty() {
                        sku_to_mat.insert(clean_sku.to_owned(), mat_id);
                        mat_to_sku.insert(mat_id, clean_sku.to_owned());
                    }
                }
            }
        }
    }

    let mut candidate_skus = HashSet::from([sku_filter.to_owned()]);
    if let Some(&mat_id) = sku_to_mat.get(sku_filter) {
        candidate_skus.insert(mat_id.to_string());
    }
    if !sku_filter.is_empty() && sku_filter.bytes().all(|b| b.is_ascii_digit()) {
        if let Ok(mat_id) = sku_filter.parse::<i64>() {
            if let Some(mapped_sku) = mat_to_sku.get(&mat_id) {
                candidate_skus.insert(mapped_sku.clone());
            }
        }
    }

    let sales_rows = sqlx::query(
        "SELECT id::bigint AS id, issue_date, status, channel, items FROM sales WHERE company_id=$1 AND issue_date >= $2 AND issue_date <= $3 ORDER BY issue_date, id",
    )
    .bind(company_id)
    .bind(start_date)
    .bind(end_date)
    .fetch_all(&state.db)
    .await
    .map_err(|_| crate::ApiError::Internal)?;

    let mut sale_ids = Vec::with_capacity(sales_rows.len());
    for row in &sales_rows {
        let id: i64 = row.try_get("id").map_err(|_| crate::ApiError::Internal)?;
        sale_ids.push(id);
    }

    let mut item_rows_by_sale: HashMap<i64, Vec<(String, f64, Option<f64>)>> = HashMap::new();
    if !sale_ids.is_empty() {
        let item_rows = sqlx::query(
            "SELECT sale_id::bigint AS sale_id, code, quantity::float8 AS quantity, price::float8 AS price FROM sale_items WHERE company_id=$1 AND sale_id::bigint = ANY($2) ORDER BY id",
        )
        .bind(company_id)
        .bind(&sale_ids)
        .fetch_all(&state.db)
        .await
        .map_err(|_| crate::ApiError::Internal)?;
        for row in item_rows {
            let sale_id: i64 = row.try_get("sale_id").map_err(|_| crate::ApiError::Internal)?;
            let code: Option<String> = row.try_get("code").map_err(|_| crate::ApiError::Internal)?;
            let quantity: f64 = row.try_get("quantity").map_err(|_| crate::ApiError::Internal)?;
            let price: Option<f64> = row.try_get("price").map_err(|_| crate::ApiError::Internal)?;
            if let Some(code) = code {
                item_rows_by_sale
                    .entry(sale_id)
                    .or_default()
                    .push((code, quantity, price));
            }
        }
    }

    let mut records: Vec<SalesDemandRecord> = Vec::new();
    for sale in sales_rows {
        let sale_id: i64 = sale.try_get("id").map_err(|_| crate::ApiError::Internal)?;
        let issue_date: NaiveDate = sale
            .try_get("issue_date")
            .map_err(|_| crate::ApiError::Internal)?;
        let status: Option<String> = sale.try_get("status").map_err(|_| crate::ApiError::Internal)?;
        let sale_channel: Option<String> =
            sale.try_get("channel").map_err(|_| crate::ApiError::Internal)?;
        let raw_items: Option<String> =
            sale.try_get("items").map_err(|_| crate::ApiError::Internal)?;

        let mut items = item_rows_by_sale.remove(&sale_id).unwrap_or_default();
        if items.is_empty() {
            if let Some(raw) = raw_items {
                if let Ok(parsed) = serde_json::from_str::<Vec<Value>>(&raw) {
                    for v in parsed {
                        let Some(code) = json_item_str(&v, &["code", "sku", "product_sku"]) else {
                            continue;
                        };
                        let Some(quantity) = json_item_f64(&v, &["quantity", "qty", "items_sold"])
                        else {
                            continue;
                        };
                        let price = json_item_f64(&v, &["price", "unit_price", "vlr_unitario"]);
                        items.push((code, quantity, price));
                    }
                }
            }
        }

        for (code, quantity, price) in items {
            let clean_code = code.trim();
            if clean_code.is_empty() || !candidate_skus.contains(clean_code) {
                continue;
            }
            records.push(SalesDemandRecord {
                timestamp: issue_date,
                quantity,
                channel: sale_channel.clone(),
                status: status.clone(),
                price,
            });
        }
    }

    let mut material_ids_set: HashSet<i64> = HashSet::new();
    if !sku_filter.is_empty() && sku_filter.bytes().all(|b| b.is_ascii_digit()) {
        if let Ok(mat_id) = sku_filter.parse::<i64>() {
            material_ids_set.insert(mat_id);
        }
    } else if let Some(&mat_id) = sku_to_mat.get(sku_filter) {
        material_ids_set.insert(mat_id);
    }

    let mut material_ids: Vec<i64> = material_ids_set.into_iter().collect();
    material_ids.sort_unstable();

    let mut stock_snapshots: Vec<StockSnapshot> = Vec::new();
    if !material_ids.is_empty() {
        let mut recorded_combos: HashSet<(i64, NaiveDate)> = HashSet::new();
        let inv_hist_rows = sqlx::query(
            "SELECT material_id::bigint AS material_id, snapshot_date, quantity::float8 AS quantity, reserved::float8 AS reserved FROM inventory_item_history WHERE company_id=$1 AND snapshot_date >= $2 AND snapshot_date <= $3 AND material_id::bigint = ANY($4) ORDER BY snapshot_date, material_id",
        )
        .bind(company_id)
        .bind(start_date)
        .bind(end_date)
        .bind(&material_ids)
        .fetch_all(&state.db)
        .await
        .map_err(|_| crate::ApiError::Internal)?;

        for row in inv_hist_rows {
            let mat_id: i64 = row
                .try_get("material_id")
                .map_err(|_| crate::ApiError::Internal)?;
            let snapshot_date: NaiveDate = row
                .try_get("snapshot_date")
                .map_err(|_| crate::ApiError::Internal)?;
            let quantity: f64 = row
                .try_get("quantity")
                .map_err(|_| crate::ApiError::Internal)?;
            let reserved: f64 = row
                .try_get("reserved")
                .map_err(|_| crate::ApiError::Internal)?;
            recorded_combos.insert((mat_id, snapshot_date));
            stock_snapshots.push(StockSnapshot {
                timestamp: snapshot_date,
                quantity,
                reserved,
            });
        }

        let active_dates: Vec<NaiveDate> = sqlx::query_scalar(
            "SELECT DISTINCT snapshot_date FROM inventory_item_history WHERE company_id=$1 AND snapshot_date >= $2 AND snapshot_date <= $3",
        )
        .bind(company_id)
        .bind(start_date)
        .bind(end_date)
        .fetch_all(&state.db)
        .await
        .map_err(|_| crate::ApiError::Internal)?;

        if !active_dates.is_empty() {
            for &mat_id in &material_ids {
                for &active_date in &active_dates {
                    if !recorded_combos.contains(&(mat_id, active_date)) {
                        stock_snapshots.push(StockSnapshot {
                            timestamp: active_date,
                            quantity: 0.0,
                            reserved: 0.0,
                        });
                    }
                }
            }
        }
        stock_snapshots.sort_by_key(|s| s.timestamp);
    }

    if records.is_empty() && stock_snapshots.is_empty() {
        return Ok(None);
    }

    let exclude_terminal = !include_terminal_statuses;
    let channel_filter = channel.map(normalize_text);

    let mut input_records = 0usize;
    let mut excluded_terminal_records = 0usize;
    let mut excluded_channel_records = 0usize;
    let mut excluded_out_of_range_records = 0usize;
    let mut skipped_non_finite_quantities = 0usize;
    let mut stock_snapshot_count = 0usize;
    let mut stockout_snapshot_count = 0usize;
    let mut excluded_stock_out_of_range = 0usize;

    let mut buckets: HashMap<NaiveDate, f64> = HashMap::new();
    let mut price_revenues: HashMap<NaiveDate, f64> = HashMap::new();
    let mut price_quantities: HashMap<NaiveDate, f64> = HashMap::new();
    let mut observed_periods: HashSet<NaiveDate> = HashSet::new();

    for record in &records {
        input_records += 1;
        if record.timestamp < start_date || record.timestamp > end_date {
            excluded_out_of_range_records += 1;
            continue;
        }
        if let Some(wanted) = channel_filter.as_deref() {
            if normalize_text(record.channel.as_deref().unwrap_or_default()) != wanted {
                excluded_channel_records += 1;
                continue;
            }
        }
        if exclude_terminal && is_terminal_sale_status(record.status.as_deref().unwrap_or_default())
        {
            excluded_terminal_records += 1;
            continue;
        }
        if !record.quantity.is_finite() {
            skipped_non_finite_quantities += 1;
            continue;
        }
        let period = period_start(record.timestamp, frequency);
        *buckets.entry(period).or_default() += record.quantity;
        observed_periods.insert(period);
        if let Some(p_val) = record.price.filter(|p| *p > 0.0 && record.quantity > 0.0) {
            *price_revenues.entry(period).or_default() += p_val * record.quantity;
            *price_quantities.entry(period).or_default() += record.quantity;
        }
    }

    let mut stock_states: HashMap<NaiveDate, Vec<bool>> = HashMap::new();
    for snapshot in &stock_snapshots {
        if snapshot.timestamp < start_date || snapshot.timestamp > end_date {
            excluded_stock_out_of_range += 1;
            continue;
        }
        let period = period_start(snapshot.timestamp, frequency);
        let is_so = snapshot.is_stockout(0.0);
        stock_states.entry(period).or_default().push(is_so);
        stock_snapshot_count += 1;
        if is_so {
            stockout_snapshot_count += 1;
        }
    }

    if buckets.is_empty() && stock_states.is_empty() {
        return Ok(None);
    }

    let global_periods = periods_between(
        period_start(start_date, frequency),
        period_start(end_date, frequency),
        frequency,
    );

    let dates: Vec<NaiveDate> = if include_empty {
        global_periods
    } else {
        let mut combined: HashSet<NaiveDate> = observed_periods.clone();
        combined.extend(stock_states.keys().copied());
        let mut sorted: Vec<NaiveDate> = combined.into_iter().collect();
        sorted.sort_unstable();
        sorted
    };

    if dates.is_empty() {
        return Ok(None);
    }

    let values: Vec<f64> = dates
        .iter()
        .map(|d| buckets.get(d).copied().unwrap_or(0.0))
        .collect();
    let observed: Vec<bool> = dates.iter().map(|d| observed_periods.contains(d)).collect();
    let stockout: Vec<Option<bool>> = dates
        .iter()
        .map(|d| {
            stock_states
                .get(d)
                .map(|states| states.iter().any(|&s| s))
        })
        .collect();

    let mut prices = Vec::new();
    let mut relative_prices = Vec::new();
    if price_quantities.values().any(|&q| q > 0.0) {
        let mut raw_prices: Vec<Option<f64>> = dates
            .iter()
            .map(|d| {
                price_quantities
                    .get(d)
                    .filter(|&&q| q > 0.0)
                    .map(|&q| price_revenues[d] / q)
            })
            .collect();
        for i in 1..raw_prices.len() {
            if raw_prices[i].is_none() {
                raw_prices[i] = raw_prices[i - 1];
            }
        }
        for i in (0..raw_prices.len().saturating_sub(1)).rev() {
            if raw_prices[i].is_none() {
                raw_prices[i] = raw_prices[i + 1];
            }
        }
        let mut finite: Vec<f64> = raw_prices.iter().flatten().copied().collect();
        finite.sort_by(f64::total_cmp);
        if !finite.is_empty() {
            let median = if finite.len() % 2 == 1 {
                finite[finite.len() / 2]
            } else {
                (finite[finite.len() / 2 - 1] + finite[finite.len() / 2]) / 2.0
            };
            prices = raw_prices.iter().map(|v| v.unwrap_or(median)).collect();
            let denom = if median > 0.0 { median } else { 1.0 };
            relative_prices = prices.iter().map(|&p| p / denom).collect();
        }
    }

    let observed_count = observed.iter().filter(|&&v| v).count();
    let stockout_count = stockout.iter().filter(|&&v| v == Some(true)).count();
    let unknown_stock_count = stockout.iter().filter(|v| v.is_none()).count();

    let metadata = json!({
        "input_records": input_records,
        "excluded_terminal_records": excluded_terminal_records,
        "excluded_channel_records": excluded_channel_records,
        "excluded_out_of_range_records": excluded_out_of_range_records,
        "skipped_non_finite_quantities": skipped_non_finite_quantities,
        "stock_snapshot_count": stock_snapshot_count,
        "stockout_snapshot_count": stockout_snapshot_count,
        "excluded_stock_out_of_range": excluded_stock_out_of_range,
        "frequency": frequency_code(frequency),
        "requested_start": start_date.to_string(),
        "requested_end": end_date.to_string(),
        "observed_periods": observed_count,
        "calendar_periods": dates.len(),
        "stockout_periods": stockout_count,
        "unknown_stock_periods": unknown_stock_count,
        "stockout_threshold": 0.0,
        "channel_filter": channel,
        "exclude_terminal_statuses": exclude_terminal,
    });

    Ok(Some(DemandSeries {
        series_id: sku_filter.to_owned(),
        frequency,
        dates,
        values,
        observed,
        stockout,
        prices,
        relative_prices,
        metadata,
    }))
}

// ---------------------------------------------------------------------------
// Forecasting providers & comparison engine (mirrors Python selection/backtest)
// ---------------------------------------------------------------------------

struct ForecastOutput {
    point: Vec<f64>,
    quantile_rows: Vec<Vec<f64>>,
    metadata: Value,
}

fn provider_version(provider: &str) -> &'static str {
    match provider {
        "timesfm_2_5" | "timesfm_3_research" => "3.0.1",
        _ => "1.0.0",
    }
}

fn median_f64(values: &[f64]) -> f64 {
    let mut v = values.to_vec();
    v.sort_by(f64::total_cmp);
    if v.is_empty() {
        0.0
    } else if v.len() % 2 == 1 {
        v[v.len() / 2]
    } else {
        (v[v.len() / 2 - 1] + v[v.len() / 2]) / 2.0
    }
}

fn normal_z(level: f64) -> f64 {
    for (q, z) in [
        (0.1, -1.2815515655446004),
        (0.2, -0.8416212335729143),
        (0.3, -0.5244005127080409),
        (0.4, -0.2533471031357997),
        (0.5, 0.0),
        (0.6, 0.2533471031357997),
        (0.7, 0.5244005127080409),
        (0.8, 0.8416212335729143),
        (0.9, 1.2815515655446004),
    ] {
        if (level - q).abs() < 1e-12 {
            return z;
        }
    }
    0.0
}

fn residual_offsets(residuals: &[f64], levels: &[f64], history: &[f64]) -> Vec<f64> {
    let mut finite: Vec<f64> = residuals.iter().copied().filter(|v| v.is_finite()).collect();
    finite.sort_by(f64::total_cmp);
    let scale = if history.len() <= 1 {
        history[0].abs() * 0.2
    } else {
        let mean = history.iter().sum::<f64>() / history.len() as f64;
        let std =
            (history.iter().map(|v| (v - mean).powi(2)).sum::<f64>() / history.len() as f64).sqrt();
        if std > 1e-9 {
            std
        } else {
            history.iter().map(|v| v.abs()).sum::<f64>() / history.len() as f64 * 0.1
        }
    };
    let mut values: Vec<f64> = levels
        .iter()
        .map(|&level| {
            if finite.len() >= 2 {
                let h = (finite.len() - 1) as f64 * level;
                let lo = h.floor() as usize;
                let hi = h.ceil() as usize;
                finite[lo] + (finite[hi] - finite[lo]) * (h - lo as f64)
            } else {
                normal_z(level) * scale
            }
        })
        .collect();
    for i in 1..values.len() {
        values[i] = values[i].max(values[i - 1]);
    }
    values
}

fn result_from_base(
    base: Vec<f64>,
    residuals: &[f64],
    history: &[f64],
    quantiles: &[f64],
    metadata: Value,
) -> ForecastOutput {
    let offsets = residual_offsets(residuals, quantiles, history);
    let point: Vec<f64> = base.iter().map(|v| v.max(0.0)).collect();
    let quantile_rows: Vec<Vec<f64>> = base
        .iter()
        .map(|v| offsets.iter().map(|o| (v + o).max(0.0)).collect())
        .collect();
    ForecastOutput {
        point,
        quantile_rows,
        metadata,
    }
}

fn croston_sba_forecast(history: &[f64], horizon: usize, quantiles: &[f64]) -> ForecastOutput {
    let alpha = 0.1;
    let clean: Vec<f64> = history.iter().map(|v| v.max(0.0)).collect();
    let positives: Vec<(usize, f64)> = clean
        .iter()
        .enumerate()
        .filter(|(_, &v)| v > 0.0)
        .map(|(i, &v)| (i, v))
        .collect();
    let negative_count = history.iter().filter(|&&v| v < 0.0).count();
    if positives.is_empty() {
        return result_from_base(
            vec![0.0; horizon],
            &clean,
            &clean,
            quantiles,
            json!({
                "history_length": clean.len(),
                "alpha": alpha,
                "fit_status": "no_positive_demand",
                "positive_periods": 0,
                "negative_values_clamped": negative_count,
            }),
        );
    }
    let (first, first_val) = positives[0];
    let mut size = first_val;
    let mut interval = (first + 1) as f64;
    let mut last = first;
    let mut fitted = vec![0.0; clean.len()];
    for i in (first + 1)..clean.len() {
        fitted[i] = (1.0 - alpha / 2.0) * size / interval;
        let observed = clean[i];
        if observed > 0.0 {
            let gap = (i - last) as f64;
            size += alpha * (observed - size);
            interval += alpha * (gap - interval);
            last = i;
        }
    }
    let level = (1.0 - alpha / 2.0) * size / interval.max(1e-12);
    let residuals: Vec<f64> = clean[first + 1..]
        .iter()
        .enumerate()
        .map(|(offset, &v)| v - fitted[first + 1 + offset])
        .collect();
    result_from_base(
        vec![level.max(0.0); horizon],
        &residuals,
        &clean,
        quantiles,
        json!({
            "history_length": clean.len(),
            "alpha": alpha,
            "fit_status": "fitted",
            "positive_periods": positives.len(),
            "negative_values_clamped": negative_count,
            "last_positive_period": last,
            "estimated_demand_size": size,
            "estimated_interval": interval,
        }),
    )
}

fn ets_forecast(history: &[f64], horizon: usize, quantiles: &[f64]) -> ForecastOutput {
    let n = history.len();
    if n == 1 {
        let base = vec![history[0].max(0.0); horizon];
        let residuals = vec![0.0; 1];
        return result_from_base(
            base,
            &residuals,
            history,
            quantiles,
            json!({
                "history_length": n,
                "trend": "add",
                "seasonal": null,
                "seasonal_periods": null,
                "effective_seasonal_periods": null,
                "fit_status": "fitted",
            }),
        );
    }

    let l0 = history[0];
    let b0 = history[1] - history[0];
    let alphas = [0.1, 0.2, 0.3, 0.5, 0.7, 0.9];
    let betas = [0.01, 0.05, 0.1, 0.2];
    let phi = 0.98_f64;

    let mut best_sse = f64::INFINITY;
    let mut best_params = (0.3_f64, 0.1_f64);

    for &a in &alphas {
        for &b in &betas {
            let mut l = l0;
            let mut trend_val = b0;
            let mut sse = 0.0;
            for &y_t in history {
                let trend_effect = phi * trend_val;
                let base_pred = l + trend_effect;
                let err = y_t - base_pred;
                sse += err * err;
                let new_l = a * y_t + (1.0 - a) * base_pred;
                let new_b = b * (new_l - l) + (1.0 - b) * trend_effect;
                l = new_l;
                trend_val = new_b;
            }
            if sse < best_sse {
                best_sse = sse;
                best_params = (a, b);
            }
        }
    }

    let (a, b) = best_params;
    let mut l = l0;
    let mut trend_val = b0;
    let mut fitted = Vec::with_capacity(n);
    for &y_t in history {
        let trend_effect = phi * trend_val;
        let base_pred = l + trend_effect;
        fitted.push(base_pred);
        let new_l = a * y_t + (1.0 - a) * base_pred;
        let new_b = b * (new_l - l) + (1.0 - b) * trend_effect;
        l = new_l;
        trend_val = new_b;
    }

    let mut base = Vec::with_capacity(horizon);
    for h in 1..=horizon {
        let trend_mult: f64 = (1..=h).map(|i| phi.powi(i as i32)).sum();
        base.push((l + trend_mult * trend_val).max(0.0));
    }
    let residuals: Vec<f64> = history
        .iter()
        .zip(&fitted)
        .map(|(&y, &f)| y - f)
        .collect();

    result_from_base(
        base,
        &residuals,
        history,
        quantiles,
        json!({
            "history_length": n,
            "trend": "add",
            "seasonal": null,
            "seasonal_periods": null,
            "effective_seasonal_periods": null,
            "fit_status": "fitted",
        }),
    )
}

fn solve_linear_system(mut a: Vec<Vec<f64>>, mut b: Vec<f64>) -> Option<Vec<f64>> {
    let n = b.len();
    for col in 0..n {
        let mut pivot_row = col;
        let mut max_val = a[col][col].abs();
        for row in (col + 1)..n {
            let cand = a[row][col].abs();
            if cand > max_val {
                max_val = cand;
                pivot_row = row;
            }
        }
        if max_val <= 1e-12 {
            return None;
        }
        if pivot_row != col {
            a.swap(col, pivot_row);
            b.swap(col, pivot_row);
        }
        let pivot = a[col][col];
        for row in (col + 1)..n {
            let factor = a[row][col] / pivot;
            for k in col..n {
                a[row][k] -= factor * a[col][k];
            }
            b[row] -= factor * b[col];
        }
    }
    let mut x = vec![0.0; n];
    for i in (0..n).rev() {
        let mut sum = b[i];
        for j in (i + 1)..n {
            sum -= a[i][j] * x[j];
        }
        x[i] = sum / a[i][i];
    }
    Some(x)
}

fn ridge_arx_forecast(history: &[f64], horizon: usize, quantiles: &[f64]) -> ForecastOutput {
    let n = history.len();
    let alpha = 1.0_f64;
    let mut active_lags: Vec<usize> = [1, 2, 4].into_iter().filter(|&lag| lag < n).collect();
    if active_lags.is_empty() && n > 1 {
        active_lags.push(1);
    }
    let max_lag = active_lags.iter().copied().max().unwrap_or(0);
    let min_samples = max_lag + 2;
    if n < min_samples || active_lags.is_empty() {
        let window = n.min(4);
        let mean_val = history[n - window..].iter().sum::<f64>() / window as f64;
        let base = vec![mean_val; horizon];
        let residuals: Vec<f64> = history.iter().map(|&v| v - mean_val).collect();
        return result_from_base(
            base,
            &residuals,
            history,
            quantiles,
            json!({
                "model": "ridge_arx_fallback_mean",
                "active_lags": active_lags,
                "history_size": n,
            }),
        );
    }

    let n_train = n - max_lag;
    let p = 1 + active_lags.len();
    let mut x_mat = Vec::with_capacity(n_train);
    let mut y_vec = Vec::with_capacity(n_train);
    for i in 0..n_train {
        let t = max_lag + i;
        let mut row = Vec::with_capacity(p);
        row.push(1.0);
        for &lag in &active_lags {
            row.push(history[t - lag]);
        }
        x_mat.push(row);
        y_vec.push(history[t]);
    }

    let mut reg_matrix = vec![vec![0.0; p]; p];
    let mut xt_y = vec![0.0; p];
    for (row, &y) in x_mat.iter().zip(&y_vec) {
        for r in 0..p {
            xt_y[r] += row[r] * y;
            for c in 0..p {
                reg_matrix[r][c] += row[r] * row[c];
            }
        }
    }
    for d in 0..p {
        reg_matrix[d][d] += alpha;
    }

    let beta = solve_linear_system(reg_matrix, xt_y).unwrap_or_else(|| vec![0.0; p]);
    let residuals: Vec<f64> = x_mat
        .iter()
        .zip(&y_vec)
        .map(|(row, &y)| {
            let pred: f64 = row.iter().zip(&beta).map(|(&x, &b)| x * b).sum();
            y - pred
        })
        .collect();

    let mut current_history = history.to_vec();
    let mut base = Vec::with_capacity(horizon);
    for _ in 0..horizon {
        let mut features = Vec::with_capacity(p);
        features.push(1.0);
        for &lag in &active_lags {
            features.push(current_history[current_history.len() - lag]);
        }
        let pred = features
            .iter()
            .zip(&beta)
            .map(|(&x, &b)| x * b)
            .sum::<f64>()
            .max(0.0);
        base.push(pred);
        current_history.push(pred);
    }

    result_from_base(
        base,
        &residuals,
        history,
        quantiles,
        json!({
            "model": "ridge_arx",
            "active_lags": active_lags,
            "has_covariates": false,
            "n_past_covariates": 0,
            "n_future_covariates": 0,
            "alpha": alpha,
            "training_samples": n_train,
        }),
    )
}

fn adaptive_mean_reversion_forecast(
    history: &[f64],
    horizon: usize,
    quantiles: &[f64],
) -> ForecastOutput {
    let zero_fraction = history.iter().filter(|&&v| v == 0.0).count() as f64 / history.len() as f64;
    if zero_fraction >= 0.35 {
        let mut out = croston_sba_forecast(history, horizon, quantiles);
        if let Some(map) = out.metadata.as_object_mut() {
            map.insert("regime".into(), json!("intermittent_croston_sba"));
            map.insert("zero_fraction".into(), json!(zero_fraction));
            map.insert("promotion_assumption_mode".into(), json!("none"));
            map.insert("planned_promotions".into(), json!([]));
        }
        return out;
    }

    let eff_window = history.len().min(12);
    let anchor = median_f64(&history[history.len() - eff_window..]);
    let shock = history[history.len() - 1] - anchor;
    let decay_rate = 0.5_f64;
    let base: Vec<f64> = (1..=horizon)
        .map(|h| (anchor + decay_rate.powi(h as i32) * shock).max(0.0))
        .collect();
    let in_sample_anchor = median_f64(history);
    let residuals: Vec<f64> = history.iter().map(|&v| v - in_sample_anchor).collect();

    result_from_base(
        base,
        &residuals,
        history,
        quantiles,
        json!({
            "regime": "mean_reversion_decay",
            "anchor": anchor,
            "shock": shock,
            "decay_rate": decay_rate,
            "anchor_window": eff_window,
            "zero_fraction": zero_fraction,
            "promotion_assumption_mode": "none",
            "planned_promotions": [],
        }),
    )
}

fn forecast_provider(
    provider: &str,
    history: &[f64],
    horizon: usize,
    quantiles: &[f64],
    frequency: &str,
) -> Result<ForecastOutput, String> {
    if history.is_empty() {
        return Err("ValueError: target must contain at least one finite observation".into());
    }
    match provider {
        "seasonal_naive" | "moving_average" | "croston_sba" => super::engine::forecast(
            provider,
            super::engine::ForecastInput {
                history,
                horizon,
                quantiles,
                frequency,
                seasonal_period: None,
            },
        )
        .map(|out| ForecastOutput {
            point: out.point,
            quantile_rows: out.quantile_rows,
            metadata: out.metadata,
        })
        .map_err(|msg| format!("ValueError: {msg}")),
        "ets" => Ok(ets_forecast(history, horizon, quantiles)),
        "ridge_arx" => Ok(ridge_arx_forecast(history, horizon, quantiles)),
        "adaptive_mean_reversion" => {
            Ok(adaptive_mean_reversion_forecast(history, horizon, quantiles))
        }
        "timesfm_2_5" => Err(
            "ForecastProviderUnavailable: TimesFM provider timesfm_2_5 is unavailable: load the google/timesfm-2.5-200m-pytorch checkpoint before requesting a forecast."
                .into(),
        ),
        "timesfm_3_research" => Err(
            "ForecastProviderUnavailable: TimesFM provider timesfm_3_research is unavailable: load the google/timesfm-3.0-pytorch checkpoint before requesting a forecast."
                .into(),
        ),
        _ => Err(format!("ValueError: Unknown forecast provider {provider:?}")),
    }
}

fn evaluate_fold(
    actual: &[f64],
    point: &[f64],
    quantile_rows: &[Vec<f64>],
    levels: &[f64],
    insample: &[f64],
) -> BTreeMap<String, Option<f64>> {
    let denominator: f64 = actual.iter().map(|v| v.abs()).sum();
    let absolute_error: f64 = actual
        .iter()
        .zip(point)
        .map(|(obs, pred)| (obs - pred).abs())
        .sum();
    let signed_error: f64 = actual
        .iter()
        .zip(point)
        .map(|(obs, pred)| pred - obs)
        .sum();
    let wape = (denominator > 1e-12).then_some(absolute_error / denominator);
    let bias = (denominator > 1e-12).then_some(signed_error / denominator);
    let scale = if insample.len() > 1 {
        insample
            .windows(2)
            .map(|pair| (pair[1] - pair[0]).abs())
            .sum::<f64>()
            / (insample.len() - 1) as f64
    } else {
        0.0
    };
    let mean_error = absolute_error / actual.len() as f64;
    let mase = if insample.len() <= 1 {
        None
    } else if scale <= 1e-12 {
        (mean_error <= 1e-12).then_some(0.0)
    } else {
        Some(mean_error / scale)
    };
    let pinball_loss = if actual.is_empty() || levels.is_empty() {
        None
    } else {
        let loss: f64 = actual
            .iter()
            .zip(quantile_rows)
            .flat_map(|(obs, row)| {
                row.iter().zip(levels).map(move |(pred, level)| {
                    let err = obs - pred;
                    (level * err).max((level - 1.0) * err)
                })
            })
            .sum();
        Some(loss / (actual.len() * levels.len()) as f64)
    };
    let lower = levels.iter().position(|level| (*level - 0.1).abs() < 1e-12);
    let upper = levels.iter().position(|level| (*level - 0.9).abs() < 1e-12);
    let coverage = lower.zip(upper).map(|(lo, hi)| {
        actual
            .iter()
            .zip(quantile_rows)
            .filter(|(obs, row)| **obs >= row[lo] && **obs <= row[hi])
            .count() as f64
            / actual.len() as f64
    });

    let mut map = BTreeMap::new();
    map.insert("bias".into(), bias);
    map.insert("mase".into(), mase);
    map.insert("p10_p90_coverage".into(), coverage);
    map.insert("pinball_loss".into(), pinball_loss);
    map.insert("wape".into(), wape);
    map
}

struct BacktestSummary {
    fold_count: usize,
    aggregate_metrics: BTreeMap<String, Option<f64>>,
}

fn rolling_backtest_summary(
    provider: &str,
    values: &[f64],
    horizon: usize,
    min_train_size: usize,
    step: usize,
    quantiles: &[f64],
    frequency: &str,
) -> Result<BacktestSummary, String> {
    let required = min_train_size.saturating_add(horizon);
    if values.len() < required {
        return Err(format!(
            "ValueError: not enough observations for one backtest fold: need at least {required}, received {}",
            values.len()
        ));
    }

    let mut fold_metrics = Vec::new();
    let last_origin = values.len() - horizon;
    let mut origin = min_train_size;
    while origin <= last_origin {
        let train = &values[..origin];
        let output = forecast_provider(provider, train, horizon, quantiles, frequency)?;
        let actual = &values[origin..origin + horizon];
        fold_metrics.push(evaluate_fold(
            actual,
            &output.point,
            &output.quantile_rows,
            quantiles,
            train,
        ));
        origin = match origin.checked_add(step) {
            Some(next) => next,
            None => break,
        };
    }
    if fold_metrics.is_empty() {
        return Err("ValueError: backtest configuration produced no folds".into());
    }

    let metric_names = ["bias", "mase", "p10_p90_coverage", "pinball_loss", "wape"];
    let mut aggregate_metrics = BTreeMap::new();
    for name in metric_names {
        let vals: Vec<f64> = fold_metrics
            .iter()
            .filter_map(|m| m.get(name).copied().flatten())
            .collect();
        let mean = (!vals.is_empty()).then(|| vals.iter().sum::<f64>() / vals.len() as f64);
        aggregate_metrics.insert(name.into(), mean);
    }

    Ok(BacktestSummary {
        fold_count: fold_metrics.len(),
        aggregate_metrics,
    })
}

fn metric_value(
    metrics: &BTreeMap<String, Option<f64>>,
    metric: &str,
    target_coverage: f64,
) -> Option<f64> {
    if metric == "coverage_error" {
        return metrics
            .get("p10_p90_coverage")
            .copied()
            .flatten()
            .map(|c| (c - target_coverage).abs());
    }
    let val = metrics.get(metric).copied().flatten()?;
    if !val.is_finite() {
        return None;
    }
    if metric == "bias" {
        Some(val.abs())
    } else {
        Some(val.max(0.0))
    }
}

fn rank_scores(
    completed: &[(String, BTreeMap<String, Option<f64>>)],
    target_coverage: f64,
) -> HashMap<String, Option<f64>> {
    let weights = [
        ("wape", 0.40_f64),
        ("mase", 0.25_f64),
        ("pinball_loss", 0.25_f64),
        ("bias", 0.10_f64),
        ("coverage_error", 0.15_f64),
    ];

    let mut scores: HashMap<String, f64> =
        completed.iter().map(|(p, _)| (p.clone(), 0.0)).collect();
    let mut weight_totals: HashMap<String, f64> =
        completed.iter().map(|(p, _)| (p.clone(), 0.0)).collect();
    let provider_count = completed.len();

    for (metric, weight) in weights {
        if weight <= 0.0 {
            continue;
        }
        let values: Vec<(&str, Option<f64>)> = completed
            .iter()
            .map(|(p, m)| (p.as_str(), metric_value(m, metric, target_coverage)))
            .collect();
        let mut valid: Vec<f64> = values.iter().filter_map(|(_, v)| *v).collect();
        if valid.is_empty() {
            continue;
        }
        valid.sort_by(f64::total_cmp);

        let denominator = provider_count.saturating_sub(1).max(1) as f64;
        for (provider, value) in values {
            let rank = match value {
                None => valid.len() as f64,
                Some(v) => {
                    let mut sum_pos = 0usize;
                    let mut count = 0usize;
                    for (pos, &cand) in valid.iter().enumerate() {
                        if cand == v {
                            sum_pos += pos;
                            count += 1;
                        }
                    }
                    sum_pos as f64 / count as f64
                }
            };
            if let Some(s) = scores.get_mut(provider) {
                *s += weight * (rank / denominator).min(1.0);
            }
            if let Some(wt) = weight_totals.get_mut(provider) {
                *wt += weight;
            }
        }
    }

    completed
        .iter()
        .map(|(p, _)| {
            let wt = weight_totals.get(p).copied().unwrap_or(0.0);
            let final_score = if wt > 0.0 {
                scores.get(p).map(|&s| s / wt)
            } else {
                None
            };
            (p.clone(), final_score)
        })
        .collect()
}

// ---------------------------------------------------------------------------
// POST /api/v1/forecasting/compare
// ---------------------------------------------------------------------------

async fn compare_forecast(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    payload: Result<Json<CompareRequest>, JsonRejection>,
) -> Result<Json<Value>, CompareElasticityError> {
    let company_id = crate::authorized_company(&headers, &state).await?;
    let Json(input) = payload.map_err(|err| {
        CompareElasticityError::Validation(format!("Invalid request payload: {err}"))
    })?;

    let sku = input.sku.trim();
    let frequency_raw = input.frequency.trim();
    if sku.is_empty() || frequency_raw.is_empty() {
        return Err(CompareElasticityError::Validation(
            "value cannot be empty".into(),
        ));
    }
    if input.start_date > input.end_date {
        return Err(CompareElasticityError::Validation(
            "start_date cannot be after end_date".into(),
        ));
    }
    if input.horizon <= 0 || input.horizon > 104 {
        return Err(CompareElasticityError::Validation(
            "horizon must be between 1 and 104".into(),
        ));
    }
    if input.providers.is_empty() {
        return Err(CompareElasticityError::Validation(
            "providers must contain at least one provider".into(),
        ));
    }
    let mut normalized_providers = Vec::with_capacity(input.providers.len());
    let mut seen_providers = HashSet::new();
    for raw_p in &input.providers {
        let p = raw_p.trim();
        if p.is_empty() {
            return Err(CompareElasticityError::Validation(
                "provider names cannot be empty".into(),
            ));
        }
        if !seen_providers.insert(p.to_owned()) {
            return Err(CompareElasticityError::Validation(
                "providers cannot contain duplicates".into(),
            ));
        }
        normalized_providers.push(p.to_owned());
    }
    if normalized_providers.len() > 8 {
        return Err(CompareElasticityError::Validation(
            "providers cannot contain more than 8 candidates".into(),
        ));
    }
    if input.seasonal_period.is_some_and(|v| v <= 0)
        || input.min_train_size.is_some_and(|v| v <= 0)
        || input.step <= 0
    {
        return Err(CompareElasticityError::Validation(
            "seasonal_period, min_train_size and step must be greater than zero".into(),
        ));
    }
    if !input.target_coverage.is_finite()
        || input.target_coverage <= 0.0
        || input.target_coverage >= 1.0
    {
        return Err(CompareElasticityError::Validation(
            "target_coverage must be strictly between 0 and 1".into(),
        ));
    }
    if input.quantiles.is_empty()
        || input
            .quantiles
            .iter()
            .any(|q| !q.is_finite() || *q <= 0.0 || *q >= 1.0)
        || input.quantiles.windows(2).any(|w| w[0] >= w[1])
    {
        return Err(CompareElasticityError::Validation(
            "quantiles must be finite, strictly increasing and between 0 and 1".into(),
        ));
    }

    let channel_clean = input
        .channel
        .as_deref()
        .map(str::trim)
        .filter(|v| !v.is_empty())
        .map(str::to_owned);

    // Validate frequency & known providers as domain ValueErrors -> 400 Bad Request, matching Python.
    let frequency = normalize_frequency(frequency_raw).ok_or_else(|| {
        crate::ApiError::BadRequest(format!(
            "unsupported frequency {:?}; use one of D, M, W",
            frequency_raw
        ))
    })?;
    for provider in &normalized_providers {
        if !KNOWN_PROVIDERS.contains(&provider.as_str()) {
            return Err(crate::ApiError::BadRequest(format!(
                "Unknown forecast provider {provider:?}; available: {}",
                KNOWN_PROVIDERS.join(", ")
            ))
            .into());
        }
    }

    let series = load_demand_series(
        &state,
        company_id,
        sku,
        input.start_date,
        input.end_date,
        frequency,
        channel_clean.as_deref(),
        input.include_empty,
        input.include_terminal_statuses,
    )
    .await?
    .ok_or_else(|| {
        crate::ApiError::BadRequest(format!(
            "no demand history found for company {company_id} and SKU {sku:?}"
        ))
    })?;

    let is_uncensored = series.stockout_periods() > 0;
    let target = if is_uncensored {
        series.uncensored_values(4)
    } else {
        series.values.clone()
    };
    let horizon = input.horizon as usize;
    let min_train = input
        .min_train_size
        .map(|v| v as usize)
        .unwrap_or_else(|| (horizon * 2).max(8));
    let step = input.step as usize;
    let freq_str = frequency_code(frequency);

    enum EvalOutcome {
        Completed(BacktestSummary),
        Failed(String),
    }

    let mut raw_evals: Vec<(String, EvalOutcome)> = Vec::with_capacity(normalized_providers.len());
    for provider in &normalized_providers {
        let outcome = match rolling_backtest_summary(
            provider,
            &target,
            horizon,
            min_train,
            step,
            &input.quantiles,
            freq_str,
        ) {
            Ok(summary) => EvalOutcome::Completed(summary),
            Err(err) => EvalOutcome::Failed(err),
        };
        raw_evals.push((provider.clone(), outcome));
    }

    let completed_metrics: Vec<(String, BTreeMap<String, Option<f64>>)> = raw_evals
        .iter()
        .filter_map(|(name, outcome)| match outcome {
            EvalOutcome::Completed(summary) => {
                Some((name.clone(), summary.aggregate_metrics.clone()))
            }
            EvalOutcome::Failed(_) => None,
        })
        .collect();

    let scores = rank_scores(&completed_metrics, input.target_coverage);
    let mut ranked_names: Vec<(f64, String)> = scores
        .iter()
        .filter_map(|(name, score)| score.map(|s| (s, name.clone())))
        .collect();
    ranked_names.sort_by(|a, b| a.0.total_cmp(&b.0).then_with(|| a.1.cmp(&b.1)));

    let ranks: HashMap<String, usize> = ranked_names
        .iter()
        .enumerate()
        .map(|(idx, (_, name))| (name.clone(), idx + 1))
        .collect();
    let selected_provider = ranked_names.first().map(|(_, name)| name.clone());

    let evaluations: Vec<Value> = raw_evals
        .into_iter()
        .map(|(provider, outcome)| {
            let version = provider_version(&provider);
            match outcome {
                EvalOutcome::Completed(summary) => {
                    let score = scores.get(&provider).copied().flatten();
                    let rank = ranks.get(&provider).copied();
                    json!({
                        "provider": provider,
                        "model_version": version,
                        "status": "completed",
                        "metrics": summary.aggregate_metrics,
                        "score": score,
                        "rank": rank,
                        "backtest": {
                            "provider": provider,
                            "horizon": horizon,
                            "fold_count": summary.fold_count,
                            "aggregate_metrics": summary.aggregate_metrics,
                        },
                        "error": null,
                    })
                }
                EvalOutcome::Failed(err) => json!({
                    "provider": provider,
                    "model_version": version,
                    "status": "failed",
                    "metrics": {},
                    "score": null,
                    "rank": null,
                    "backtest": null,
                    "error": err,
                }),
            }
        })
        .collect();

    let history_length = series.values.len();
    let observed_periods = series.observed_periods();
    let observed_ratio = if history_length > 0 {
        observed_periods as f64 / history_length as f64
    } else {
        0.0
    };

    Ok(Json(json!({
        "series": series.to_json(),
        "comparison": {
            "series_id": series.series_id,
            "horizon": horizon,
            "selected_provider": selected_provider,
            "target_coverage": input.target_coverage,
            "score_weights": {
                "wape": 0.4,
                "mase": 0.25,
                "pinball_loss": 0.25,
                "bias": 0.1,
                "coverage_error": 0.15,
            },
            "evaluations": evaluations,
        },
        "metadata": {
            "history_length": history_length,
            "observed_periods": observed_periods,
            "observed_ratio": observed_ratio,
            "stockout_periods": series.stockout_periods(),
            "unknown_stock_periods": series.unknown_stock_periods(),
            "uncensored_stockouts": is_uncensored,
            "uncensoring_mode": if is_uncensored { Some("causal_preceding_only") } else { None },
        }
    })))
}

// ---------------------------------------------------------------------------
// GET /api/v1/forecasting/analytics/elasticity/:sku
// ---------------------------------------------------------------------------

fn fallback_elasticity(
    sku: &str,
    reason: &str,
    mean_price: f64,
    sample_size: usize,
) -> Value {
    json!({
        "sku": sku,
        "elasticity_coefficient": -1.0,
        "classification": "insufficient_data",
        "r_squared": 0.0,
        "sample_size": sample_size,
        "min_historical_price": mean_price,
        "max_historical_price": mean_price,
        "mean_historical_price": mean_price,
        "optimal_promotional_discount_pct": 0.0,
        "interpretation": format!("Dados insuficientes para estimativa empírica: {reason}"),
    })
}

fn estimate_price_elasticity(series: &DemandSeries) -> Value {
    let sku = &series.series_id;
    if series.prices.is_empty() {
        return fallback_elasticity(
            sku,
            "Nenhum histórico de preços registrado para este SKU.",
            0.0,
            0,
        );
    }

    let valid: Vec<(f64, f64)> = series
        .values
        .iter()
        .copied()
        .zip(series.prices.iter().copied())
        .filter(|&(q, p)| q > 0.0 && p > 0.0 && q.is_finite() && p.is_finite())
        .collect();

    let n_samples = valid.len();
    if n_samples < 5 {
        let mean_p = if n_samples > 0 {
            valid.iter().map(|&(_, p)| p).sum::<f64>() / n_samples as f64
        } else {
            0.0
        };
        return fallback_elasticity(
            sku,
            &format!("Amostra insuficiente ({n_samples} semanas com vendas). Mínimo requerido: 5."),
            mean_p,
            n_samples,
        );
    }

    let min_p = valid
        .iter()
        .map(|&(_, p)| p)
        .fold(f64::INFINITY, f64::min);
    let max_p = valid
        .iter()
        .map(|&(_, p)| p)
        .fold(f64::NEG_INFINITY, f64::max);
    let mean_p = valid.iter().map(|&(_, p)| p).sum::<f64>() / n_samples as f64;
    let p_var = valid
        .iter()
        .map(|&(_, p)| (p - mean_p).powi(2))
        .sum::<f64>()
        / n_samples as f64;
    let p_std = p_var.sqrt();

    if p_std / (mean_p + 1e-6) < 0.02 {
        return json!({
            "sku": sku,
            "elasticity_coefficient": -1.0,
            "classification": "insufficient_variance",
            "r_squared": 0.0,
            "sample_size": n_samples,
            "min_historical_price": min_p,
            "max_historical_price": max_p,
            "mean_historical_price": mean_p,
            "optimal_promotional_discount_pct": 0.0,
            "interpretation": "Preço histórico muito estável (variação < 2%); não há identificação suficiente para atribuir efeito ao preço. A elasticidade exibida é apenas uma referência exploratória, não causal. Nenhum desconto é recomendado automaticamente.",
        });
    }

    let log_pairs: Vec<(f64, f64)> = valid
        .iter()
        .map(|&(q, p)| (p.ln(), q.ln()))
        .collect();
    let x_mean = log_pairs.iter().map(|&(x, _)| x).sum::<f64>() / n_samples as f64;
    let y_mean = log_pairs.iter().map(|&(_, y)| y).sum::<f64>() / n_samples as f64;

    let mut ss_xx = 0.0;
    let mut ss_xy = 0.0;
    let mut ss_tot = 0.0;
    for &(x, y) in &log_pairs {
        let xd = x - x_mean;
        let yd = y - y_mean;
        ss_xx += xd * xd;
        ss_xy += xd * yd;
        ss_tot += yd * yd;
    }

    let (beta, r_squared) = if ss_xx <= 1e-9 {
        (-1.0_f64, 0.0_f64)
    } else {
        let beta = ss_xy / ss_xx;
        let alpha = y_mean - beta * x_mean;
        let ss_res: f64 = log_pairs
            .iter()
            .map(|&(x, y)| {
                let y_pred = alpha + beta * x;
                (y - y_pred).powi(2)
            })
            .sum();
        let r2 = if ss_tot > 1e-9 {
            (1.0 - (ss_res / (ss_tot + 1e-9))).max(0.0)
        } else {
            0.0
        };
        (beta, r2)
    };

    let (classification, interpretation) = if beta < -1.2 {
        (
            "elastic",
            format!(
                "Associação histórica compatível com demanda elástica (beta = {beta:.2}, R2 = {r_squared:.2}). O coeficiente não identifica efeito causal: sazonalidade, sortimento, canal, mídia e rupturas podem estar misturados. Valide qualquer desconto com experimento controlado e margem."
            ),
        )
    } else if (-1.2..-0.6).contains(&beta) {
        (
            "unitary",
            format!(
                "Associação histórica compatível com elasticidade próxima de unitária (beta = {beta:.2}, R2 = {r_squared:.2}). Isso não é uma estimativa causal; valide preço, margem e execução antes de promover."
            ),
        )
    } else if (-0.6..0.0).contains(&beta) {
        (
            "inelastic",
            format!(
                "Associação histórica compatível com demanda inelástica (beta = {beta:.2}, R2 = {r_squared:.2}). A regressão não prova que preço causou o volume; avalie margem, concorrência, sazonalidade e estoque em teste controlado."
            ),
        )
    } else {
        (
            "neutral",
            format!(
                "Coeficiente atípico (beta = {beta:.2} >= 0). O sinal pode refletir sazonalidade, rupturas, mix ou novos canais e não deve ser interpretado como efeito causal. Não há recomendação automática de preço."
            ),
        )
    };

    json!({
        "sku": sku,
        "elasticity_coefficient": beta,
        "classification": classification,
        "r_squared": r_squared,
        "sample_size": n_samples,
        "min_historical_price": min_p,
        "max_historical_price": max_p,
        "mean_historical_price": mean_p,
        "optimal_promotional_discount_pct": 0.0,
        "interpretation": interpretation,
    })
}

async fn get_sku_price_elasticity(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Path(sku): Path<String>,
    Query(params): Query<ElasticityQueryRaw>,
) -> Result<Json<Value>, CompareElasticityError> {
    let company_id = crate::authorized_company(&headers, &state).await?;

    let start_date = match params.start_date.as_deref() {
        Some(raw) => NaiveDate::parse_from_str(raw.trim(), "%Y-%m-%d").map_err(|_| {
            CompareElasticityError::Validation("start_date must be a valid YYYY-MM-DD date".into())
        })?,
        None => NaiveDate::from_ymd_opt(2023, 1, 1).ok_or(crate::ApiError::Internal)?,
    };
    let end_date = match params.end_date.as_deref() {
        Some(raw) => NaiveDate::parse_from_str(raw.trim(), "%Y-%m-%d").map_err(|_| {
            CompareElasticityError::Validation("end_date must be a valid YYYY-MM-DD date".into())
        })?,
        None => Local::now().date_naive(),
    };
    if sku.trim().is_empty() {
        return Err(crate::ApiError::BadRequest("sku cannot be empty".into()).into());
    }
    if start_date > end_date {
        return Err(crate::ApiError::BadRequest(
            "start_date cannot be after end_date".into(),
        )
        .into());
    }

    let series = load_demand_series(
        &state,
        company_id,
        &sku,
        start_date,
        end_date,
        'W',
        params.channel.as_deref(),
        true,
        false,
    )
    .await?
    .ok_or_else(|| {
        CompareElasticityError::NotFound(format!(
            "Histórico de vendas não encontrado para o SKU '{sku}'."
        ))
    })?;

    if series.values.is_empty() {
        return Err(CompareElasticityError::NotFound(format!(
            "Histórico de vendas não encontrado para o SKU '{sku}'."
        )));
    }

    Ok(Json(estimate_price_elasticity(&series)))
}
