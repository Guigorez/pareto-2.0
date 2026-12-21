//! What-if promotional scenario endpoint, matching forecasting/router.py.

use axum::{
    extract::State,
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::post,
    Json, Router,
};
use chrono::{Datelike, Duration, NaiveDate};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use std::sync::Arc;

pub(super) fn router() -> Router<Arc<crate::AppState>> {
    Router::new().route(
        "/api/v1/forecasting/scenarios/simulate-promo",
        post(simulate),
    )
}

enum PromoError {
    Api(crate::ApiError),
    Validation(String),
    NotFound(String),
}
impl From<crate::ApiError> for PromoError {
    fn from(value: crate::ApiError) -> Self {
        Self::Api(value)
    }
}
impl IntoResponse for PromoError {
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
        }
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Request {
    sku: String,
    company_id: i64,
    start_date: NaiveDate,
    end_date: NaiveDate,
    #[serde(default = "default_horizon")]
    horizon: usize,
    channel: Option<String>,
    promotions: Vec<Promotion>,
    current_stock: f64,
    #[serde(default)]
    inbound_by_period: Vec<f64>,
    #[serde(default = "default_lead")]
    lead_time_weeks: usize,
    #[serde(default = "default_service")]
    service_level: f64,
    #[serde(default)]
    cost_price: f64,
    #[serde(default)]
    selling_price: f64,
    #[serde(default)]
    cbm_per_unit: f64,
    #[serde(default)]
    weight_kg_per_unit: f64,
}
fn default_horizon() -> usize {
    12
}
fn default_lead() -> usize {
    12
}
fn default_service() -> f64 {
    0.95
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Promotion {
    name: String,
    period_start: usize,
    #[serde(default = "default_one")]
    duration_periods: usize,
    #[serde(default = "default_one_f64")]
    expected_lift: f64,
    #[serde(default)]
    discount_percentage: f64,
}
fn default_one() -> usize {
    1
}
fn default_one_f64() -> f64 {
    1.0
}

fn bad(message: impl Into<String>) -> PromoError {
    PromoError::Validation(message.into())
}
fn finite_nonnegative(value: f64) -> bool {
    value.is_finite() && value >= 0.0
}
fn py_round(value: f64, digits: i32) -> f64 {
    let factor = 10_f64.powi(digits);
    (value * factor).round_ties_even() / factor
}
fn normalize(value: &str) -> String {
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
fn is_terminal(status: &str) -> bool {
    let status = normalize(status);
    [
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
    .any(|token| status.contains(token))
}
fn week_start(date: NaiveDate) -> NaiveDate {
    date - Duration::days(date.weekday().num_days_from_monday() as i64)
}
fn quantile(sorted: &[f64], level: f64, fallback: f64) -> f64 {
    if sorted.len() < 2 {
        return fallback;
    }
    let position = (sorted.len() - 1) as f64 * level;
    let lo = position.floor() as usize;
    let hi = position.ceil() as usize;
    sorted[lo] + (sorted[hi] - sorted[lo]) * (position - lo as f64)
}
fn median(values: &[f64]) -> f64 {
    let mut v = values.to_vec();
    v.sort_by(f64::total_cmp);
    if v.is_empty() {
        0.0
    } else if v.len() % 2 == 0 {
        (v[v.len() / 2 - 1] + v[v.len() / 2]) / 2.0
    } else {
        v[v.len() / 2]
    }
}
fn adaptive(
    history: &[f64],
    horizon: usize,
    promotions: &[Promotion],
) -> (Vec<f64>, Vec<Vec<f64>>) {
    let zeros = history.iter().filter(|x| **x == 0.0).count() as f64 / history.len() as f64;
    let intermittent = zeros >= 0.35;
    let (base, mut residuals) = if intermittent {
        let alpha = 0.1;
        let clean: Vec<f64> = history.iter().map(|x| x.max(0.0)).collect();
        let Some(first) = clean.iter().position(|x| *x > 0.0) else {
            return (vec![0.0; horizon], vec![vec![0.0; 9]; horizon]);
        };
        let (mut size, mut interval, mut last) = (clean[first], (first + 1) as f64, first);
        let mut fitted = vec![0.0; clean.len()];
        for i in first + 1..clean.len() {
            fitted[i] = (1.0 - alpha / 2.0) * size / interval;
            if clean[i] > 0.0 {
                let gap = (i - last) as f64;
                size += alpha * (clean[i] - size);
                interval += alpha * (gap - interval);
                last = i;
            }
        }
        let level = (1.0 - alpha / 2.0) * size / interval.max(1e-12);
        let errors: Vec<f64> = clean[first + 1..]
            .iter()
            .enumerate()
            .map(|(i, x)| x - fitted[first + 1 + i])
            .collect();
        (vec![level.max(0.0); horizon], errors)
    } else {
        let window = history.len().min(12);
        let anchor = median(&history[history.len() - window..]);
        let history_median = median(history);
        let shock = history[history.len() - 1] - anchor;
        let point = (1..=horizon)
            .map(|i| anchor + 0.5_f64.powi(i as i32) * shock)
            .collect();
        (point, history.iter().map(|x| x - history_median).collect())
    };
    residuals.retain(|x| x.is_finite());
    residuals.sort_by(f64::total_cmp);
    let mean_abs = history.iter().map(|x| x.abs()).sum::<f64>() / history.len() as f64;
    let mean = history.iter().sum::<f64>() / history.len() as f64;
    let std =
        (history.iter().map(|x| (x - mean).powi(2)).sum::<f64>() / history.len() as f64).sqrt();
    let scale = if history.len() <= 1 {
        history.first().copied().unwrap_or(0.0).abs() * 0.2
    } else if std > 1e-9 {
        std
    } else {
        mean_abs * 0.1
    };
    let levels = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
    let zs = [
        -1.2815515655446004,
        -0.8416212335729143,
        -0.5244005127080409,
        -0.2533471031357997,
        0.0,
        0.2533471031357997,
        0.5244005127080409,
        0.8416212335729143,
        1.2815515655446004,
    ];
    let mut offsets: Vec<f64> = levels
        .iter()
        .enumerate()
        .map(|(i, q)| quantile(&residuals, *q, zs[i] * scale))
        .collect();
    for i in 1..offsets.len() {
        offsets[i] = offsets[i].max(offsets[i - 1]);
    }
    let raw_base = base;
    let mut points = raw_base.iter().map(|x| x.max(0.0)).collect::<Vec<_>>();
    for p in promotions {
        if p.period_start < horizon {
            for i in p.period_start..p.period_start.saturating_add(p.duration_periods).min(horizon) {
                points[i] *= p.expected_lift;
            }
        }
    }
    let qs = points
        .iter()
        .enumerate()
        .map(|(i, v)| {
            let original_base = if intermittent { raw_base[i] } else { *v };
            let multiplier = if intermittent {
                promotions
                    .iter()
                    .filter(|p| {
                        p.period_start <= i && i < p.period_start.saturating_add(p.duration_periods)
                    })
                    .map(|p| p.expected_lift)
                    .product::<f64>()
            } else {
                1.0
            };
            offsets
                .iter()
                .map(|o| ((original_base + o).max(0.0)) * multiplier)
                .collect()
        })
        .collect();
    (points, qs)
}

async fn simulate(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Json(input): Json<Request>,
) -> Result<Json<Value>, PromoError> {
    let company = crate::authorized_company(&headers, &state).await?;
    if input.company_id <= 0 {
        return Err(bad("Input should be greater than 0"));
    }
    let sku = input.sku.trim();
    if sku.is_empty() {
        return Err(bad("sku cannot be empty"));
    }
    if input.start_date > input.end_date {
        return Err(bad("start_date cannot be after end_date"));
    }
    if input.horizon == 0 || input.horizon > 104 {
        return Err(bad("horizon must be between 1 and 104"));
    }
    if input.promotions.is_empty() {
        return Err(bad("promotions must contain at least one item"));
    }
    if input.inbound_by_period.len() > input.horizon {
        return Err(bad("inbound_by_period cannot exceed horizon"));
    }
    if !finite_nonnegative(input.current_stock)
        || !finite_nonnegative(input.cost_price)
        || !finite_nonnegative(input.selling_price)
        || !finite_nonnegative(input.cbm_per_unit)
        || !finite_nonnegative(input.weight_kg_per_unit)
        || input
            .inbound_by_period
            .iter()
            .any(|x| !finite_nonnegative(*x))
    {
        return Err(bad("values must be finite and non-negative"));
    }
    if !input.service_level.is_finite() || input.service_level <= 0.0 || input.service_level >= 1.0
    {
        return Err(bad("service_level must be strictly between 0 and 1"));
    }
    for p in &input.promotions {
        if p.name.trim().is_empty()
            || p.duration_periods == 0
            || !p.expected_lift.is_finite()
            || p.expected_lift <= 0.0
            || !p.discount_percentage.is_finite()
            || p.discount_percentage < 0.0
            || p.discount_percentage >= 1.0
        {
            return Err(bad("invalid promotional assumption"));
        }
    }
    if input.company_id != company {
        return Err(crate::ApiError::Forbidden.into());
    }

    let rows=sqlx::query("SELECT id,issue_date,status,channel,items FROM sales WHERE company_id=$1 AND issue_date >= $2 AND issue_date <= $3 ORDER BY issue_date,id")
        .bind(company).bind(input.start_date).bind(input.end_date).fetch_all(&state.db).await.map_err(|_|crate::ApiError::Internal)?;
    let mut sale_ids = Vec::with_capacity(rows.len());
    for row in &rows {
        let id: i32 = row.try_get("id").map_err(|_| crate::ApiError::Internal)?;
        sale_ids.push(id as i64);
    }
    let mut items_by_sale: std::collections::HashMap<i64, Vec<(Option<String>, f64)>> =
        std::collections::HashMap::new();
    for chunk in sale_ids.chunks(5000) {
        let items = sqlx::query(
            "SELECT sale_id::bigint AS sale_id, code, quantity::float8 AS quantity FROM sale_items WHERE company_id=$1 AND sale_id::bigint = ANY($2) ORDER BY id",
        )
        .bind(company)
        .bind(chunk.to_vec())
        .fetch_all(&state.db)
        .await
        .map_err(|_| crate::ApiError::Internal)?;
        for item in items {
            let sale_id: i64 = item.try_get("sale_id").map_err(|_| crate::ApiError::Internal)?;
            let code: Option<String> = item
                .try_get("code")
                .map_err(|_| crate::ApiError::Internal)?;
            let quantity: f64 = item
                .try_get("quantity")
                .map_err(|_| crate::ApiError::Internal)?;
            items_by_sale
                .entry(sale_id)
                .or_default()
                .push((code, quantity));
        }
    }
    let channel = input.channel.as_deref().map(normalize);
    let mut candidate_skus = std::collections::HashSet::from([sku.to_owned()]);
    let numeric_sku = (!sku.is_empty() && sku.bytes().all(|b| b.is_ascii_digit()))
        .then(|| sku.parse::<i64>().ok())
        .flatten();
    if let Ok(inventory) = sqlx::query(
        "SELECT material_id::text AS material_id,sku FROM inventory WHERE company_id=$1",
    )
    .bind(company)
    .fetch_all(&state.db)
    .await
    {
        for item in inventory {
            let material: Option<String> = item.try_get("material_id").ok();
            let inventory_sku: Option<String> = item.try_get("sku").ok();
            if inventory_sku.as_deref().map(str::trim) == Some(sku) {
                if let Some(material) = &material {
                    candidate_skus.insert(material.clone());
                }
            }
            if numeric_sku
                .is_some_and(|n| material.as_deref().and_then(|v| v.parse::<i64>().ok()) == Some(n))
            {
                if let Some(inventory_sku) = inventory_sku
                    .as_deref()
                    .map(str::trim)
                    .filter(|v| !v.is_empty())
                {
                    candidate_skus.insert(inventory_sku.to_owned());
                }
            }
        }
    }
    let mut bucket = std::collections::BTreeMap::<NaiveDate, f64>::new();
    for row in rows {
        let date: NaiveDate = row
            .try_get("issue_date")
            .map_err(|_| crate::ApiError::Internal)?;
        let status: Option<String> = row
            .try_get("status")
            .map_err(|_| crate::ApiError::Internal)?;
        if is_terminal(status.as_deref().unwrap_or("")) {
            continue;
        }
        let sale_channel: Option<String> = row
            .try_get("channel")
            .map_err(|_| crate::ApiError::Internal)?;
        if channel
            .as_ref()
            .is_some_and(|c| normalize(sale_channel.as_deref().unwrap_or("")) != *c)
        {
            continue;
        }
        let id: i32 = row.try_get("id").map_err(|_| crate::ApiError::Internal)?;
        let mut items = items_by_sale.remove(&(id as i64)).unwrap_or_default();
        let has_item_rows = !items.is_empty();
        for (code, q) in items.drain(..) {
            if !code
                .as_deref()
                .map(str::trim)
                .is_some_and(|value| candidate_skus.contains(value))
            {
                continue;
            }
            if q.is_finite() {
                *bucket.entry(week_start(date)).or_default() += q;
            }
        }
        if !has_item_rows {
            let raw: Option<String> = row
                .try_get("items")
                .map_err(|_| crate::ApiError::Internal)?;
            if let Some(raw) = raw {
                if let Ok(values) = serde_json::from_str::<Vec<Value>>(&raw) {
                    for v in values {
                        let code = v
                            .get("code")
                            .or_else(|| v.get("sku"))
                            .or_else(|| v.get("product_sku"))
                            .and_then(|val| match val {
                                Value::String(s) => Some(s.clone()),
                                Value::Number(n) => Some(n.to_string()),
                                _ => None,
                            });
                        let qty = v
                            .get("quantity")
                            .or_else(|| v.get("qty"))
                            .or_else(|| v.get("items_sold"))
                            .and_then(|val| match val {
                                Value::Number(n) => n.as_f64(),
                                Value::String(s) => s.trim().parse::<f64>().ok(),
                                _ => None,
                            });
                        if code
                            .as_deref()
                            .map(str::trim)
                            .is_some_and(|value| candidate_skus.contains(value))
                        {
                            if let Some(q) = qty.filter(|x| x.is_finite()) {
                                *bucket.entry(week_start(date)).or_default() += q;
                            }
                        }
                    }
                }
            }
        }
    }
    if bucket.is_empty() {
        return Err(PromoError::NotFound(format!(
            "Histórico de demanda não encontrado para SKU '{sku}' no período informado."
        )));
    }
    let first = week_start(input.start_date);
    let last = week_start(input.end_date);
    let mut dates = Vec::new();
    let mut d = first;
    while d <= last {
        dates.push(d);
        d += Duration::days(7);
    }
    let history: Vec<f64> = dates
        .iter()
        .map(|d| bucket.get(d).copied().unwrap_or(0.0))
        .collect();
    let as_of = *dates.last().unwrap_or(&last);
    let (base, bq) = adaptive(&history, input.horizon, &[]);
    let (promo, pq) = adaptive(&history, input.horizon, &input.promotions);
    let base_total = base.iter().sum::<f64>();
    let promo_total = promo.iter().sum::<f64>();
    let inbound: Vec<f64> = (0..input.horizon)
        .map(|i| input.inbound_by_period.get(i).copied().unwrap_or(0.0))
        .collect();
    let protect = (input.lead_time_weeks + 1).min(input.horizon);
    let suggested = |qs: &[Vec<f64>]| -> f64 {
        let mut level = 0.5; // Python np.interp clamps at endpoints.
        let levels = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
        if input.service_level <= levels[0] {
            level = 0.0;
        } else if input.service_level >= levels[8] {
            level = 8.0;
        } else {
            for i in 0..8 {
                if input.service_level <= levels[i + 1] {
                    level =
                        i as f64 + (input.service_level - levels[i]) / (levels[i + 1] - levels[i]);
                    break;
                }
            }
        }
        let service: f64 = (0..protect)
            .map(|i| {
                let row = &qs[i];
                let ix = level.floor() as usize;
                let hi = level.ceil() as usize;
                row[ix] + (row[hi] - row[ix]) * (level - ix as f64)
            })
            .sum();
        let inbound_sum: f64 = inbound[..protect].iter().sum();
        let target = service.max(0.0);
        let position = input.current_stock + inbound_sum;
        let deficit = (target - position).max(0.0);
        if position <= target || deficit > 0.0 {
            (deficit.max(0.0) / 1.0 - 1e-12).ceil().max(0.0)
        } else {
            0.0
        }
    };
    let base_order = suggested(&bq);
    let promo_order = suggested(&pq);
    let inc_units = (promo_total - base_total).max(0.0);
    let inc_order = (promo_order - base_order).max(0.0);
    let base_price = if input.selling_price > 0.0 {
        input.selling_price
    } else if input.cost_price > 0.0 {
        input.cost_price * 1.5
    } else {
        0.0
    };
    let mut stock = input.current_stock;
    let mut risk = false;
    let mut risk_week = None;
    let mut revenue_promo = 0.0;
    let mut margin_promo = 0.0;
    let mut timeline = Vec::new();
    for i in 0..input.horizon {
        let active = input.promotions.iter().find(|p| {
            p.period_start <= i && i < p.period_start.saturating_add(p.duration_periods)
        });
        let discount = active.map(|p| p.discount_percentage).unwrap_or(0.0);
        let price = base_price * (1.0 - discount);
        revenue_promo += promo[i] * price;
        margin_promo += promo[i] * (price - input.cost_price);
        stock += inbound[i];
        stock -= promo[i];
        let is_out = stock <= 0.0;
        if is_out && !risk {
            risk = true;
            risk_week = Some(i);
        }
        let date = as_of + Duration::days(7 * (i as i64 + 1));
        timeline.push(json!({"period_index":i,"date":date.to_string(),"base_demand":py_round(base[i],1),"promo_demand":py_round(promo[i],1),"lift_factor":py_round(if base[i]>0.0 {promo[i]/base[i]} else {1.0},2),"has_active_promotion":active.is_some(),"projected_ending_stock":py_round(stock.max(0.0),1),"is_stockout":is_out}));
    }
    let out = json!({"sku":sku,"horizon":input.horizon,"base_total_demand":py_round(base_total,1),"promo_total_demand":py_round(promo_total,1),"incremental_demand_units":py_round(inc_units,1),"demand_increase_pct":py_round(if base_total>0.0 {inc_units/base_total*100.0}else{0.0},1),"base_suggested_order":base_order,"promo_suggested_order":promo_order,"incremental_order_units":py_round(inc_order,1),"incremental_order_value":py_round(inc_order*input.cost_price,2),"base_cbm":py_round(base_order*input.cbm_per_unit,2),"promo_cbm":py_round(promo_order*input.cbm_per_unit,2),"incremental_cbm":py_round(((promo_order-base_order)*input.cbm_per_unit).max(0.0),2),"estimated_revenue_base":py_round(base_total*base_price,2),"estimated_revenue_promo":py_round(revenue_promo,2),"estimated_margin_base":py_round(base_total*(base_price-input.cost_price),2),"estimated_margin_promo":py_round(margin_promo,2),"margin_impact":py_round(margin_promo-base_total*(base_price-input.cost_price),2),"stockout_risk_flag":risk,"stockout_week_index":risk_week,"promotions_applied":input.promotions.iter().map(|p|p.name.trim()).collect::<Vec<_>>(),"timeline":timeline});
    Ok(Json(out))
}
