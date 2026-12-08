//! Buyer profile and gender-by-product sales analytics.
use axum::{
    extract::{Query, State},
    http::HeaderMap,
    routing::get,
    Json, Router,
};
use chrono::{Datelike, Local, NaiveDate};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use std::{
    collections::{HashMap, HashSet},
    sync::Arc,
};

use crate::{authorized_company, AppState};

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/sales/analytics/buyer-profile", get(buyer_profile))
        .route(
            "/api/v1/sales/analytics/gender-product-marketplace",
            get(gender_product_marketplace),
        )
}

#[derive(Deserialize)]
struct PeriodParams {
    start_date: Option<NaiveDate>,
    end_date: Option<NaiveDate>,
    #[serde(default)]
    exclude_air_fryer: bool,
}

#[derive(Deserialize)]
struct GenderParams {
    start_date: Option<NaiveDate>,
    end_date: Option<NaiveDate>,
    #[serde(default = "default_top_n")]
    top_n: i64,
    #[serde(default)]
    exclude_air_fryer: bool,
}

fn default_top_n() -> i64 {
    25
}

fn default_period() -> (NaiveDate, NaiveDate) {
    let today = Local::now().date_naive();
    let start = today.with_day(1).expect("every month has a first day");
    let end = start
        .checked_add_months(chrono::Months::new(1))
        .and_then(|next| next.pred_opt())
        .unwrap_or(NaiveDate::MAX);
    (start, end)
}

fn effective_period(start: Option<NaiveDate>, end: Option<NaiveDate>) -> (NaiveDate, NaiveDate) {
    let (default_start, default_end) = default_period();
    (start.unwrap_or(default_start), end.unwrap_or(default_end))
}

async fn buyer_profile(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(params): Query<PeriodParams>,
) -> Result<Json<Value>, crate::ApiError> {
    let company = authorized_company(&headers, &state).await?;
    let (start, end) = effective_period(params.start_date, params.end_date);
    let apply_exclusion = params.exclude_air_fryer && is_animoshop(&state, company).await?;
    let sales = sqlx::query(
        "SELECT id::bigint AS id,gender,uf,total_value::float8 AS revenue,freight_value::float8 AS freight,items::text AS raw_items FROM sales WHERE company_id=$1 AND issue_date >= $2 AND issue_date <= $3 ORDER BY id",
    )
    .bind(company)
    .bind(start)
    .bind(end)
    .fetch_all(&state.db)
    .await
    .map_err(|_| crate::ApiError::Internal)?;
    let sale_ids: Vec<i64> = sales
        .iter()
        .map(|r| r.try_get("id").map_err(|_| crate::ApiError::Internal))
        .collect::<Result<_, _>>()?;
    let normalized = load_sale_items(&state, company, &sale_ids).await?;
    let mut excluded = HashSet::new();
    if apply_exclusion {
        for row in &sales {
            let id: i64 = row.try_get("id").map_err(|_| crate::ApiError::Internal)?;
            let items = normalized.get(&id).cloned().unwrap_or_else(|| {
                parse_json_list(row.try_get::<Option<String>, _>("raw_items").ok().flatten())
            });
            if items.iter().any(|item| is_excluded_product(&item.name)) {
                excluded.insert(id);
            }
        }
    }

    let mut gender_totals: HashMap<String, f64> = HashMap::new();
    let mut state_totals: HashMap<String, (f64, i64, f64)> = HashMap::new();
    for row in &sales {
        let id: i64 = row.try_get("id").map_err(|_| crate::ApiError::Internal)?;
        let gender: Option<String> = row
            .try_get("gender")
            .map_err(|_| crate::ApiError::Internal)?;
        let revenue: Option<f64> = row
            .try_get("revenue")
            .map_err(|_| crate::ApiError::Internal)?;
        let revenue = revenue.unwrap_or(0.0);
        if !excluded.contains(&id) {
            *gender_totals.entry(gender.unwrap_or_default()).or_default() += revenue;
        }
        let uf: Option<String> = row.try_get("uf").map_err(|_| crate::ApiError::Internal)?;
        if let Some(uf) = uf {
            if !excluded.contains(&id) {
                let freight: Option<f64> = row
                    .try_get("freight")
                    .map_err(|_| crate::ApiError::Internal)?;
                let state = state_totals.entry(uf).or_default();
                state.0 += revenue;
                state.1 += 1;
                state.2 += freight.unwrap_or(0.0);
            }
        }
    }
    let mut male = 0.0;
    let mut female = 0.0;
    let mut undefined = 0.0;
    for (gender, revenue) in gender_totals {
        match gender.to_uppercase().as_str() {
            "M" | "MASCULINO" => male += revenue,
            // Keep the legacy Python endpoint's case-sensitive list semantics.
            "F" | "FEMININO" => female += revenue,
            _ => undefined += revenue,
        }
    }
    let period_revenue: f64 = state_totals.values().map(|v| v.0).sum();
    let denominator = if period_revenue == 0.0 {
        1.0
    } else {
        period_revenue
    };
    let mut state_rows: Vec<(String, f64, i64, f64)> = state_totals
        .into_iter()
        .map(|(uf, (revenue, orders, freight))| (uf, revenue, orders, freight))
        .collect();
    state_rows.sort_by(|a, b| b.1.total_cmp(&a.1));
    let mut total_freight = 0.0;
    let mut total_orders = 0_i64;
    let mut top_states = Vec::new();
    let mut regional = Vec::new();
    for (uf, revenue, orders, freight) in state_rows {
        total_freight += freight;
        total_orders += orders;
        top_states.push(json!({
            "uf": uf,
            "total_revenue": revenue,
            "orders_count": orders,
            "share_percent": revenue / denominator * 100.0,
        }));
        regional.push(json!({
            "region_name": uf,
            "avg_ticket": round2(if orders > 0 { revenue / orders as f64 } else { 0.0 }),
            "avg_freight": round2(if orders > 0 { freight / orders as f64 } else { 0.0 }),
            "freight_share": round2(if revenue > 0.0 { freight / revenue * 100.0 } else { 0.0 }),
            "orders_volume": orders,
        }));
    }
    Ok(Json(json!({
        "total_sales_gender_m": round2(male),
        "total_sales_gender_f": round2(female),
        "total_sales_gender_u": round2(undefined),
        "top_states": top_states,
        "avg_freight_national": round2(if total_orders > 0 { total_freight / total_orders as f64 } else { 0.0 }),
        "freight_share_national": round2(total_freight / denominator * 100.0),
        "regional_data": regional,
    })))
}

async fn gender_product_marketplace(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(params): Query<GenderParams>,
) -> Result<Json<Vec<Value>>, crate::ApiError> {
    let company = authorized_company(&headers, &state).await?;
    let (start, end) = effective_period(params.start_date, params.end_date);
    let apply_exclusion = params.exclude_air_fryer && is_animoshop(&state, company).await?;
    let sales = sqlx::query(
        "SELECT id::bigint AS id,gender,channel,items::text AS raw_items FROM sales WHERE company_id=$1 AND issue_date >= $2 AND issue_date <= $3 ORDER BY id",
    )
    .bind(company)
    .bind(start)
    .bind(end)
    .fetch_all(&state.db)
    .await
    .map_err(|_| crate::ApiError::Internal)?;
    let sale_ids: Vec<i64> = sales
        .iter()
        .map(|r| r.try_get("id").map_err(|_| crate::ApiError::Internal))
        .collect::<Result<_, _>>()?;
    let normalized = load_sale_items(&state, company, &sale_ids).await?;
    let mut grouped: Vec<((String, String), [f64; 5])> = Vec::new();
    let mut grouped_indexes: HashMap<(String, String), usize> = HashMap::new();
    let mut product_totals: HashMap<String, f64> = HashMap::new();
    let mut product_order = Vec::new();
    for row in &sales {
        let id: i64 = row.try_get("id").map_err(|_| crate::ApiError::Internal)?;
        let gender: Option<String> = row
            .try_get("gender")
            .map_err(|_| crate::ApiError::Internal)?;
        let gender = normalize_gender(gender.as_deref());
        let channel: Option<String> = row
            .try_get("channel")
            .map_err(|_| crate::ApiError::Internal)?;
        let channel = channel
            .unwrap_or_else(|| "Outros".into())
            .replace(" ANIMO SHOP", "")
            .trim()
            .to_owned();
        let channel = if channel.is_empty() {
            "Outros".into()
        } else {
            channel
        };
        let items = if let Some(items) = normalized.get(&id).filter(|items| !items.is_empty()) {
            items.clone()
        } else {
            parse_json_items(row.try_get::<Option<String>, _>("raw_items").ok().flatten())
        };
        for item in items {
            if apply_exclusion && is_excluded_product(&item.name) {
                continue;
            }
            if item.quantity <= 0.0 && item.revenue <= 0.0 {
                continue;
            }
            let key = (item.name.clone(), channel.clone());
            let index = *grouped_indexes.entry(key.clone()).or_insert_with(|| {
                let index = grouped.len();
                grouped.push((key, [0.0; 5]));
                index
            });
            let values = &mut grouped[index].1;
            values[0] += item.revenue;
            values[1] += item.quantity;
            values[match gender {
                "male" => 2,
                "female" => 3,
                _ => 4,
            }] += item.quantity;
            if !product_totals.contains_key(&item.name) {
                product_order.push(item.name.clone());
            }
            *product_totals.entry(item.name).or_default() += item.quantity;
        }
    }
    let mut ranking: Vec<(String, f64)> = product_order
        .into_iter()
        .map(|name| {
            let quantity = product_totals.get(&name).copied().unwrap_or_default();
            (name, quantity)
        })
        .collect();
    ranking.sort_by(|a, b| b.1.total_cmp(&a.1));
    let keep = if params.top_n >= 0 {
        params.top_n as usize
    } else {
        ranking
            .len()
            .saturating_sub(params.top_n.unsigned_abs() as usize)
    };
    let top: HashSet<String> = ranking.into_iter().take(keep).map(|v| v.0).collect();
    let mut out = Vec::new();
    for ((product, channel), values) in grouped {
        if !top.contains(&product) || values[1] <= 0.0 {
            continue;
        }
        out.push(json!({
            "product_name": product, "channel": channel,
            "revenue": round2(values[0]), "total_qty": round2(values[1]),
            "male_qty": round2(values[2]), "female_qty": round2(values[3]), "unknown_qty": round2(values[4]),
            "male_share": round2(values[2] / values[1] * 100.0),
            "female_share": round2(values[3] / values[1] * 100.0),
            "unknown_share": round2(values[4] / values[1] * 100.0),
        }));
    }
    out.sort_by(|a, b| {
        b["total_qty"]
            .as_f64()
            .unwrap_or(0.0)
            .total_cmp(&a["total_qty"].as_f64().unwrap_or(0.0))
    });
    Ok(Json(out))
}

#[derive(Clone)]
struct Item {
    name: String,
    quantity: f64,
    revenue: f64,
}

async fn load_sale_items(
    state: &AppState,
    company: i64,
    ids: &[i64],
) -> Result<HashMap<i64, Vec<Item>>, crate::ApiError> {
    if ids.is_empty() {
        return Ok(HashMap::new());
    }
    let rows = sqlx::query("SELECT sale_id::bigint AS sale_id,name,quantity::float8 AS quantity,price::float8 AS price FROM sale_items WHERE company_id=$1 AND sale_id=ANY($2)")
        .bind(company).bind(ids).fetch_all(&state.db).await.map_err(|_| crate::ApiError::Internal)?;
    let mut items: HashMap<i64, Vec<Item>> = HashMap::new();
    for row in rows {
        let sale_id: i64 = row
            .try_get("sale_id")
            .map_err(|_| crate::ApiError::Internal)?;
        let name: Option<String> = row.try_get("name").map_err(|_| crate::ApiError::Internal)?;
        let quantity: Option<f64> = row
            .try_get("quantity")
            .map_err(|_| crate::ApiError::Internal)?;
        let price: Option<f64> = row
            .try_get("price")
            .map_err(|_| crate::ApiError::Internal)?;
        let quantity = quantity.unwrap_or(0.0);
        items.entry(sale_id).or_default().push(Item {
            name: name
                .unwrap_or_else(|| "Produto Desconhecido".into())
                .trim()
                .into(),
            quantity,
            revenue: price.unwrap_or(0.0) * quantity,
        });
    }
    Ok(items)
}

fn parse_json_list(raw: Option<String>) -> Vec<Item> {
    raw.and_then(|s| serde_json::from_str::<Value>(&s).ok())
        .and_then(|v| v.as_array().cloned())
        .unwrap_or_default()
        .iter()
        .filter_map(item_from_json)
        .collect()
}

fn parse_json_items(raw: Option<String>) -> Vec<Item> {
    let Some(value) = raw.and_then(|s| serde_json::from_str::<Value>(&s).ok()) else {
        return Vec::new();
    };
    let values = match value {
        Value::Array(items) => items,
        Value::Object(_) => vec![value],
        _ => Vec::new(),
    };
    values.iter().filter_map(item_from_json).collect()
}

fn item_from_json(value: &Value) -> Option<Item> {
    let name = value
        .get("name")
        .and_then(Value::as_str)
        .unwrap_or("Produto Desconhecido")
        .trim()
        .to_owned();
    let number = |key: &str| {
        value
            .get(key)
            .and_then(|v| v.as_f64().or_else(|| v.as_str()?.parse().ok()))
            .unwrap_or(0.0)
    };
    let quantity = number("quantity");
    let mut revenue = number("total");
    if revenue == 0.0 {
        revenue = number("price") * quantity;
    }
    Some(Item {
        name,
        quantity,
        revenue,
    })
}

fn normalize_gender(gender: Option<&str>) -> &'static str {
    match gender.unwrap_or("").trim().to_uppercase().as_str() {
        "M" | "MASCULINO" | "HOMEM" => "male",
        "F" | "FEMININO" | "MULHER" => "female",
        _ => "unknown",
    }
}

fn is_excluded_product(name: &str) -> bool {
    static PATTERN: std::sync::OnceLock<regex::Regex> = std::sync::OnceLock::new();
    PATTERN
        .get_or_init(|| {
            regex::Regex::new(r"(?i)air\s*fryer|fritadeira").expect("valid product filter")
        })
        .is_match(name)
}

async fn is_animoshop(state: &AppState, company: i64) -> Result<bool, crate::ApiError> {
    let row = sqlx::query("SELECT slug,name,trading_name FROM companies WHERE id=$1")
        .bind(company)
        .fetch_optional(&state.db)
        .await
        .map_err(|_| crate::ApiError::Internal)?;
    let Some(row) = row else {
        return Err(crate::ApiError::Internal);
    };
    let slug: Option<String> = row.try_get("slug").map_err(|_| crate::ApiError::Internal)?;
    let name: Option<String> = row.try_get("name").map_err(|_| crate::ApiError::Internal)?;
    let trading: Option<String> = row
        .try_get("trading_name")
        .map_err(|_| crate::ApiError::Internal)?;
    let slug = slug
        .unwrap_or_default()
        .to_lowercase()
        .replace('-', "")
        .replace('_', "");
    Ok(slug == "animoshop"
        || name.unwrap_or_default().to_lowercase().contains("animo")
        || trading.unwrap_or_default().to_lowercase().contains("animo"))
}

fn round2(value: f64) -> f64 {
    (value * 100.0).round() / 100.0
}
