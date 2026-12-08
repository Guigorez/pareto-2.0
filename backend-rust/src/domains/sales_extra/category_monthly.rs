//! Monthly category analytics with the legacy Python response contract.

use axum::{
    extract::{Query, State},
    http::HeaderMap,
    routing::get,
    Json, Router,
};
use chrono::{Datelike, FixedOffset, NaiveDate, Utc};
use regex::Regex;
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use std::{
    collections::HashMap,
    sync::{Arc, OnceLock},
};

use crate::{authorized_company, AppState};

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new().route(
        "/api/v1/sales/analytics/category-monthly",
        get(category_monthly),
    )
}

#[derive(Deserialize)]
struct Params {
    start_date: Option<NaiveDate>,
    end_date: Option<NaiveDate>,
    #[serde(default)]
    exclude_air_fryer: bool,
}

#[derive(Default)]
struct Totals {
    revenue: f64,
    quantity: f64,
    margin: f64,
}

async fn category_monthly(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(params): Query<Params>,
) -> Result<Json<Vec<Value>>, crate::ApiError> {
    let company = authorized_company(&headers, &state).await?;
    let today = Utc::now()
        .with_timezone(&FixedOffset::west_opt(3 * 60 * 60).expect("valid UTC offset"))
        .date_naive();
    let month_start = today.with_day(1).expect("every month has a first day");
    let month_end = month_start
        .checked_add_months(chrono::Months::new(1))
        .and_then(|next| next.pred_opt())
        .unwrap_or(NaiveDate::MAX);
    let start = params.start_date.unwrap_or(month_start);
    let end = params.end_date.unwrap_or(month_end);

    let sales = sqlx::query(
        "SELECT id::bigint AS id, issue_date, items::text AS items FROM sales WHERE company_id=$1 AND issue_date >= $2 AND issue_date <= $3 ORDER BY id",
    )
    .bind(company)
    .bind(start)
    .bind(end)
    .fetch_all(&state.db)
    .await
    .map_err(|_| crate::ApiError::Internal)?;
    let sale_ids = sales
        .iter()
        .map(|row| {
            row.try_get::<i64, _>("id")
                .map_err(|_| crate::ApiError::Internal)
        })
        .collect::<Result<Vec<_>, _>>()?;

    let item_rows = if sale_ids.is_empty() {
        Vec::new()
    } else {
        sqlx::query("SELECT sale_id::bigint AS sale_id, code, name, quantity::float8 AS quantity, price::float8 AS price, cost::float8 AS cost FROM sale_items WHERE company_id=$1 AND sale_id=ANY($2) ORDER BY id")
            .bind(company)
            .bind(&sale_ids)
            .fetch_all(&state.db)
            .await
            .map_err(|_| crate::ApiError::Internal)?
    };
    let mut normalized_items = HashMap::<i64, Vec<Value>>::new();
    for row in item_rows {
        let sale_id: i64 = row
            .try_get("sale_id")
            .map_err(|_| crate::ApiError::Internal)?;
        normalized_items.entry(sale_id).or_default().push(json!({
            "code": row.try_get::<Option<String>, _>("code").map_err(|_| crate::ApiError::Internal)?,
            "name": row.try_get::<Option<String>, _>("name").map_err(|_| crate::ApiError::Internal)?,
            "quantity": row.try_get::<Option<f64>, _>("quantity").map_err(|_| crate::ApiError::Internal)?.unwrap_or(0.0),
            "price": row.try_get::<Option<f64>, _>("price").map_err(|_| crate::ApiError::Internal)?.unwrap_or(0.0),
            "cost": row.try_get::<Option<f64>, _>("cost").map_err(|_| crate::ApiError::Internal)?.unwrap_or(0.0),
        }));
    }

    let inventory_rows = sqlx::query(
        "SELECT material_id::text AS material_id, trim(sku) AS sku, cost_price::float8 AS cost FROM inventory WHERE company_id=$1 ORDER BY id",
    )
    .bind(company)
    .fetch_all(&state.db)
    .await
    .map_err(|_| crate::ApiError::Internal)?;
    let mut inventory_costs = HashMap::<String, f64>::new();
    for row in inventory_rows {
        let material: String = row
            .try_get("material_id")
            .map_err(|_| crate::ApiError::Internal)?;
        let cost: f64 = row
            .try_get::<Option<f64>, _>("cost")
            .map_err(|_| crate::ApiError::Internal)?
            .unwrap_or(0.0);
        inventory_costs.insert(material, cost);
        if let Some(sku) = row
            .try_get::<Option<String>, _>("sku")
            .map_err(|_| crate::ApiError::Internal)?
        {
            inventory_costs.insert(sku.trim().to_owned(), cost);
        }
    }

    let company_row = sqlx::query("SELECT slug, name, trading_name FROM companies WHERE id=$1")
        .bind(company)
        .fetch_optional(&state.db)
        .await
        .map_err(|_| crate::ApiError::Internal)?;
    let animoshop = company_row.is_some_and(|row| {
        let slug = row
            .try_get::<Option<String>, _>("slug")
            .ok()
            .flatten()
            .unwrap_or_default();
        let name = row
            .try_get::<Option<String>, _>("name")
            .ok()
            .flatten()
            .unwrap_or_default();
        let trading = row
            .try_get::<Option<String>, _>("trading_name")
            .ok()
            .flatten()
            .unwrap_or_default();
        slug.to_lowercase().replace(['-', '_'], "") == "animoshop"
            || name.to_lowercase().contains("animo")
            || trading.to_lowercase().contains("animo")
    });
    let exclude = params.exclude_air_fryer && animoshop;

    let month_names = [
        "jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez",
    ];
    let mut grouped = HashMap::<(String, String), Totals>::new();
    for sale in sales {
        let sale_id: i64 = sale.try_get("id").map_err(|_| crate::ApiError::Internal)?;
        let date: NaiveDate = sale
            .try_get("issue_date")
            .map_err(|_| crate::ApiError::Internal)?;
        let month_key = format!("{:04}-{:02}", date.year(), date.month());
        let mut items = normalized_items.remove(&sale_id).unwrap_or_default();
        if items.is_empty() {
            let raw = sale
                .try_get::<Option<String>, _>("items")
                .map_err(|_| crate::ApiError::Internal)?;
            items = raw
                .and_then(|raw| serde_json::from_str::<Value>(&raw).ok())
                .map(|value| match value {
                    Value::Array(items) => items,
                    Value::Object(item) => vec![Value::Object(item)],
                    _ => Vec::new(),
                })
                .unwrap_or_default();
        }
        for item in items {
            let product_name = item
                .get("name")
                .and_then(Value::as_str)
                .filter(|name| !name.is_empty())
                .unwrap_or("Produto")
                .trim();
            if exclude && is_excluded_product(product_name) {
                continue;
            }
            let quantity = number(item.get("quantity"));
            let unit_price = number(item.get("price"));
            let explicit_total = number(item.get("total"));
            let total = if explicit_total == 0.0 {
                unit_price * quantity
            } else {
                explicit_total
            };
            if quantity <= 0.0 && total <= 0.0 {
                continue;
            }
            let code = item
                .get("code")
                .and_then(Value::as_str)
                .unwrap_or("")
                .trim();
            let cost_price = number(item.get("cost_price"));
            let mut unit_cost = if cost_price != 0.0 {
                cost_price
            } else {
                number(item.get("cost"))
            };
            if let Some(inventory_cost) = inventory_costs.get(code).filter(|cost| **cost > 0.0) {
                unit_cost = *inventory_cost;
            }
            let category = classify(product_name).to_owned();
            let entry = grouped.entry((month_key.clone(), category)).or_default();
            entry.revenue += total;
            entry.quantity += quantity;
            entry.margin += total - unit_cost * quantity;
        }
    }

    let mut result = grouped
        .into_iter()
        .map(|((month_key, category), totals)| {
            let month = month_key[5..7].parse::<usize>().unwrap_or(1) - 1;
            let year = month_key[..4].parse::<i32>().unwrap_or_default();
            let margin_percent = if totals.revenue > 0.0 {
                totals.margin / totals.revenue * 100.0
            } else {
                0.0
            };
            json!({
                "month_key": month_key,
                "month_label": format!("{}/{}", month_names[month], year.rem_euclid(100)),
                "category": category,
                "revenue": round2(totals.revenue),
                "quantity": round2(totals.quantity),
                "margin_brl": round2(totals.margin),
                "margin_percent": round2(margin_percent),
            })
        })
        .collect::<Vec<_>>();
    result.sort_by(|a, b| {
        a["month_key"]
            .as_str()
            .cmp(&b["month_key"].as_str())
            .then_with(|| a["category"].as_str().cmp(&b["category"].as_str()))
    });
    Ok(Json(result))
}

fn number(value: Option<&Value>) -> f64 {
    value
        .and_then(|value| {
            value
                .as_f64()
                .or_else(|| value.as_str()?.parse::<f64>().ok())
        })
        .unwrap_or(0.0)
}

fn round2(value: f64) -> f64 {
    (value * 100.0).round() / 100.0
}

fn is_excluded_product(name: &str) -> bool {
    static EXCLUDED_PRODUCT: OnceLock<Regex> = OnceLock::new();
    EXCLUDED_PRODUCT
        .get_or_init(|| Regex::new(r"(?i)air\s*fryer|fritadeira").expect("valid exclusion pattern"))
        .is_match(name)
}

fn classify(name: &str) -> &'static str {
    let name = normalize(name);
    if [
        "pet",
        "cachorro",
        "gato",
        "areia",
        "sanitario",
        "coleira",
        "racao",
        "arranhador",
        "veter",
        "cao",
    ]
    .iter()
    .any(|keyword| name.contains(keyword))
    {
        "Pet"
    } else if [
        "cozinha",
        "organizador",
        "mesa",
        "luminaria",
        "casa",
        "banheiro",
        "decor",
    ]
    .iter()
    .any(|keyword| name.contains(keyword))
    {
        "Casa e Cozinha"
    } else if [
        "boxe", "treino", "crossfit", "academia", "fitness", "esporte",
    ]
    .iter()
    .any(|keyword| name.contains(keyword))
    {
        "Esporte e Lazer"
    } else if [
        "bolsa", "moda", "camisa", "vestido", "tenis", "umbigo", "joia", "pulseira",
    ]
    .iter()
    .any(|keyword| name.contains(keyword))
    {
        "Moda e Acessorios"
    } else {
        "Outros"
    }
}

fn normalize(value: &str) -> String {
    value
        .trim()
        .to_lowercase()
        .chars()
        .filter_map(|ch| match ch {
            'á' | 'à' | 'â' | 'ã' | 'ä' => Some('a'),
            'é' | 'è' | 'ê' | 'ë' => Some('e'),
            'í' | 'ì' | 'î' | 'ï' => Some('i'),
            'ó' | 'ò' | 'ô' | 'õ' | 'ö' => Some('o'),
            'ú' | 'ù' | 'û' | 'ü' => Some('u'),
            'ç' => Some('c'),
            ch if ch.is_control() => None,
            ch => Some(ch),
        })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}
