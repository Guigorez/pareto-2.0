//! Read-only sales listing and top product endpoints.
use axum::{
    extract::{Query, State},
    http::HeaderMap,
    routing::get,
    Json, Router,
};
use chrono::{Datelike, Duration, NaiveDate, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use std::{
    collections::{HashMap, HashSet},
    sync::Arc,
};

use crate::{authorized_company, AppState};

pub(crate) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/sales/", get(list_sales))
        .route("/api/v1/sales/analytics/top-products", get(top_products))
}

#[derive(Deserialize)]
struct ListingParams {
    start_date: Option<NaiveDate>,
    end_date: Option<NaiveDate>,
    #[serde(default)]
    exclude_air_fryer: bool,
    #[serde(default)]
    offset: i64,
    limit: Option<i64>,
}

async fn list_sales(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(params): Query<ListingParams>,
) -> Result<Json<Vec<Value>>, crate::ApiError> {
    let company = authorized_company(&headers, &state).await?;
    let (start, end) = if params.start_date.is_some() && params.end_date.is_some() {
        (params.start_date, params.end_date)
    } else {
        (None, None)
    };
    let limit = params.limit.unwrap_or(50);
    let rows = sqlx::query(
        "SELECT s.id::bigint AS id,s.erp_order_id::bigint AS erp_order_id,s.issue_date,s.channel,s.status,s.total_value::float8 AS total_value,s.items::text AS items,c.slug,c.name,c.trading_name FROM sales s JOIN companies c ON c.id=s.company_id WHERE s.company_id=$1 AND ($2::date IS NULL OR s.issue_date >= $2) AND ($3::date IS NULL OR s.issue_date <= $3) ORDER BY s.issue_date DESC,s.id ASC OFFSET $4 LIMIT $5"
    ).bind(company).bind(start).bind(end).bind(params.offset).bind(limit)
        .fetch_all(&state.db).await.map_err(|_| crate::ApiError::Internal)?;
    let ids: Vec<i64> = rows
        .iter()
        .map(|r| r.try_get("id").map_err(|_| crate::ApiError::Internal))
        .collect::<Result<_, _>>()?;
    let item_rows = if ids.is_empty() {
        Vec::new()
    } else {
        sqlx::query("SELECT sale_id::bigint AS sale_id,code,name,quantity::float8 AS quantity,price::float8 AS price,cost::float8 AS cost FROM sale_items WHERE company_id=$1 AND sale_id=ANY($2)")
            .bind(company).bind(&ids).fetch_all(&state.db).await.map_err(|_| crate::ApiError::Internal)?
    };
    let mut by_sale: HashMap<i64, Vec<Value>> = HashMap::new();
    for item in item_rows {
        let id: i64 = item
            .try_get("sale_id")
            .map_err(|_| crate::ApiError::Internal)?;
        by_sale.entry(id).or_default().push(json!({
            "code":item.try_get::<Option<String>,_>("code").map_err(|_| crate::ApiError::Internal)?,
            "name":item.try_get::<Option<String>,_>("name").map_err(|_| crate::ApiError::Internal)?,
            "quantity":item.try_get::<Option<f64>,_>("quantity").map_err(|_| crate::ApiError::Internal)?.unwrap_or(0.0),
            "price":item.try_get::<Option<f64>,_>("price").map_err(|_| crate::ApiError::Internal)?.unwrap_or(0.0),
            "cost":item.try_get::<Option<f64>,_>("cost").map_err(|_| crate::ApiError::Internal)?.unwrap_or(0.0)
        }));
    }
    let mut out = Vec::new();
    for row in rows {
        let id: i64 = row.try_get("id").map_err(|_| crate::ApiError::Internal)?;
        let mut items = by_sale
            .remove(&id)
            .filter(|v| !v.is_empty())
            .unwrap_or_else(|| {
                row.try_get::<Option<String>, _>("items")
                    .ok()
                    .flatten()
                    .and_then(|s| serde_json::from_str::<Value>(&s).ok())
                    .and_then(|v| v.as_array().cloned())
                    .unwrap_or_default()
            });
        let slug: Option<String> = row.try_get("slug").map_err(|_| crate::ApiError::Internal)?;
        let name: Option<String> = row.try_get("name").map_err(|_| crate::ApiError::Internal)?;
        let trading: Option<String> = row
            .try_get("trading_name")
            .map_err(|_| crate::ApiError::Internal)?;
        let animoshop = slug
            .unwrap_or_default()
            .to_lowercase()
            .replace(['-', '_'], "")
            == "animoshop"
            || name.unwrap_or_default().to_lowercase().contains("animo")
            || trading.unwrap_or_default().to_lowercase().contains("animo");
        if params.exclude_air_fryer && animoshop {
            items.retain(|it| {
                let name = it
                    .get("name")
                    .and_then(Value::as_str)
                    .unwrap_or("")
                    .to_lowercase();
                let compact: String = name.chars().filter(|c| !c.is_whitespace()).collect();
                !compact.contains("airfryer") && !name.contains("fritadeira")
            });
            if items.is_empty() {
                continue;
            }
        }
        let total = if params.exclude_air_fryer && animoshop {
            items
                .iter()
                .map(|it| {
                    let line = it.get("total").and_then(Value::as_f64).unwrap_or(0.0);
                    if line == 0.0 {
                        it.get("price").and_then(Value::as_f64).unwrap_or(0.0)
                            * it.get("quantity").and_then(Value::as_f64).unwrap_or(0.0)
                    } else {
                        line
                    }
                })
                .sum()
        } else {
            row.try_get::<Option<f64>, _>("total_value")
                .map_err(|_| crate::ApiError::Internal)?
                .unwrap_or(0.0)
        };
        let day: NaiveDate = row
            .try_get("issue_date")
            .map_err(|_| crate::ApiError::Internal)?;
        out.push(json!({
            "order_id":row.try_get::<i64,_>("erp_order_id").map_err(|_| crate::ApiError::Internal)?,
            "date":day.and_hms_opt(0,0,0).unwrap(),
            "channel":row.try_get::<String,_>("channel").map_err(|_| crate::ApiError::Internal)?,
            "status":row.try_get::<String,_>("status").map_err(|_| crate::ApiError::Internal)?,
            "total_value":total,"items_count":items.len(),
            "uf":null,"city":null,"gender":null,"freight_value":0.0
        }));
    }
    Ok(Json(out))
}

#[derive(Deserialize)]
struct TopParams {
    top_n: Option<i64>,
    start_date: Option<NaiveDate>,
    end_date: Option<NaiveDate>,
    product_search: Option<String>,
    channel: Option<String>,
    channels: Option<String>,
}
#[derive(Default)]
struct Product {
    name: String,
    first_seen: usize,
    qty: i64,
    revenue: f64,
    ads_revenue: f64,
    cost: f64,
    tax_credit: f64,
    channel_revenue: HashMap<String, f64>,
    orders: HashSet<i64>,
    image: Option<String>,
}

async fn top_products(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<TopParams>,
) -> Result<Json<Vec<Value>>, crate::ApiError> {
    let company = authorized_company(&headers, &state).await?;
    let today = (Utc::now() - Duration::hours(3)).date_naive();
    let start = q.start_date.unwrap_or_else(|| today.with_day(1).unwrap());
    let end = q.end_date.unwrap_or_else(|| {
        let (y, m) = if today.month() == 12 {
            (today.year() + 1, 1)
        } else {
            (today.year(), today.month() + 1)
        };
        NaiveDate::from_ymd_opt(y, m, 1).unwrap() - Duration::days(1)
    });
    let mut selected = Vec::new();
    for raw in q.channel.iter().chain(q.channels.iter()) {
        for c in raw.split(',').map(str::trim).filter(|s| !s.is_empty()) {
            if !selected.iter().any(|x: &String| x.eq_ignore_ascii_case(c)) {
                selected.push(c.to_owned());
            }
        }
    }
    let search: Vec<String> = q
        .product_search
        .as_deref()
        .unwrap_or("")
        .split_whitespace()
        .map(normalize)
        .filter(|s| !s.is_empty())
        .collect();
    let sales=sqlx::query("SELECT id::bigint AS id,total_value::float8 AS revenue,channel,status,uf,real_freight::float8 AS real_freight,real_ads_cost::float8 AS real_ads_cost,items::text AS items FROM sales WHERE company_id=$1 AND issue_date >= $2 AND issue_date <= $3 AND upper(trim(coalesce(status,''))) NOT IN ('REFUNDED','REEMBOLSADO','REEMBOLSADA','CANCELED','CANCELLED','CANCELADO','CANCELADA','RETURNED','DEVOLVIDO','DEVOLVIDA','ESTORNADO','ESTORNADA','NOTFOUND','TO_CONFIRM') AND upper(trim(coalesce(status,''))) NOT LIKE ALL(ARRAY['%CANCEL%','%REFUND%','%REEMBOLS%','%RETURN%','%DEVOLV%','%ESTORN%','%TO_CONFIRM%']) ORDER BY id")
        .bind(company).bind(start).bind(end).fetch_all(&state.db).await.map_err(|_|crate::ApiError::Internal)?;
    let ids: Vec<i64> = sales
        .iter()
        .map(|r| r.try_get("id").map_err(|_| crate::ApiError::Internal))
        .collect::<Result<_, _>>()?;
    let items = if ids.is_empty() {
        Vec::new()
    } else {
        sqlx::query("SELECT sale_id::bigint AS sale_id,code,name,quantity::float8 AS quantity,price::float8 AS price,cost::float8 AS cost,real_commission::float8 AS real_commission FROM sale_items WHERE company_id=$1 AND sale_id=ANY($2) ORDER BY sale_id,id").bind(company).bind(&ids).fetch_all(&state.db).await.map_err(|_|crate::ApiError::Internal)?
    };
    let mut item_map: HashMap<i64, Vec<Value>> = HashMap::new();
    for r in items {
        let id: i64 = r
            .try_get("sale_id")
            .map_err(|_| crate::ApiError::Internal)?;
        item_map.entry(id).or_default().push(json!({"code":r.try_get::<Option<String>,_>("code").map_err(|_|crate::ApiError::Internal)?,"name":r.try_get::<Option<String>,_>("name").map_err(|_|crate::ApiError::Internal)?,"quantity":r.try_get::<Option<f64>,_>("quantity").map_err(|_|crate::ApiError::Internal)?.unwrap_or(0.),"price":r.try_get::<Option<f64>,_>("price").map_err(|_|crate::ApiError::Internal)?.unwrap_or(0.),"cost":r.try_get::<Option<f64>,_>("cost").map_err(|_|crate::ApiError::Internal)?.unwrap_or(0.),"real_commission":r.try_get::<Option<f64>,_>("real_commission").map_err(|_|crate::ApiError::Internal)?}));
    }
    let inventory=sqlx::query("SELECT material_id::text AS material,trim(sku) AS sku,cost_price::float8 AS cost FROM inventory WHERE company_id=$1 ORDER BY id").bind(company).fetch_all(&state.db).await.map_err(|_|crate::ApiError::Internal)?;
    let mut costs = HashMap::<String, f64>::new();
    let mut material = HashMap::<String, String>::new();
    for r in inventory {
        let m: String = r
            .try_get("material")
            .map_err(|_| crate::ApiError::Internal)?;
        let sku: Option<String> = r.try_get("sku").map_err(|_| crate::ApiError::Internal)?;
        let cost: f64 = r
            .try_get::<Option<f64>, _>("cost")
            .map_err(|_| crate::ApiError::Internal)?
            .unwrap_or(0.);
        costs.insert(m.clone(), cost);
        if let Some(s) = sku {
            costs.insert(s.clone(), cost);
            material.insert(s, m);
        }
    }
    let profiles=sqlx::query("SELECT trim(product_sku) AS sku,image_url,tax_credit::float8 AS credit,weight_kg::float8 AS weight,is_hidden FROM product_profiles WHERE company_id=$1").bind(company).fetch_all(&state.db).await.map_err(|_|crate::ApiError::Internal)?;
    let mut images = HashMap::new();
    let mut credits = HashMap::new();
    let mut weights = HashMap::new();
    let mut hidden = HashSet::new();
    for r in profiles {
        let sku: String = r.try_get("sku").map_err(|_| crate::ApiError::Internal)?;
        if let Some(url) = r
            .try_get::<Option<String>, _>("image_url")
            .map_err(|_| crate::ApiError::Internal)?
        {
            images.insert(sku.clone(), url);
        }
        credits.insert(
            sku.clone(),
            r.try_get::<Option<f64>, _>("credit")
                .map_err(|_| crate::ApiError::Internal)?
                .unwrap_or(0.),
        );
        if r.try_get::<bool, _>("is_hidden").unwrap_or(false) {
            hidden.insert(sku.clone());
        }
        if let Some(weight) = r
            .try_get::<Option<f64>, _>("weight")
            .map_err(|_| crate::ApiError::Internal)?
        {
            weights.insert(sku, weight);
        }
    }
    for (sku, mat) in &material {
        if let Some(value) = credits.get(sku).copied() {
            credits.insert(mat.clone(), value);
        }
        if hidden.contains(sku) {
            hidden.insert(mat.clone());
        }
        if let Some(url) = images.get(sku).cloned() {
            images.insert(mat.clone(), url);
        }
    }
    let configs_rows = sqlx::query("SELECT key,value FROM app_config WHERE company_id=$1")
        .bind(company)
        .fetch_all(&state.db)
        .await
        .map_err(|_| crate::ApiError::Internal)?;
    let mut configs = HashMap::new();
    for r in configs_rows {
        configs.insert(
            r.try_get::<String, _>("key")
                .map_err(|_| crate::ApiError::Internal)?,
            r.try_get::<Option<String>, _>("value")
                .map_err(|_| crate::ApiError::Internal)?
                .unwrap_or_default(),
        );
    }
    let ads=sqlx::query("SELECT trim(product_sku) AS sku,upper(channel) AS channel,sum(spent)::float8 AS spent FROM ad_spend WHERE company_id=$1 AND spend_date >= $2 AND spend_date <= $3 GROUP BY product_sku,upper(channel)").bind(company).bind(start).bind(end).fetch_all(&state.db).await.map_err(|_|crate::ApiError::Internal)?;
    let mut ad_map = HashMap::new();
    for r in ads {
        let sku = r
            .try_get::<String, _>("sku")
            .map_err(|_| crate::ApiError::Internal)?;
        let canonical_sku = material.get(&sku).cloned().unwrap_or(sku);
        *ad_map
            .entry((
                canonical_sku,
                r.try_get::<String, _>("channel")
                    .map_err(|_| crate::ApiError::Internal)?,
            ))
            .or_insert(0.0) += r
            .try_get::<Option<f64>, _>("spent")
            .map_err(|_| crate::ApiError::Internal)?
            .unwrap_or(0.);
    }
    let mut group_primary = HashMap::<String, String>::new();
    for row in sqlx::query(
        "SELECT trim(i.product_sku) AS member,
         first_value(trim(i.product_sku)) OVER (PARTITION BY g.id ORDER BY i.is_primary DESC,i.id) AS primary_sku
         FROM ads_product_groups g
         JOIN ads_product_group_items i ON i.group_id=g.id AND i.company_id=g.company_id
         WHERE g.company_id=$1 AND g.status='active' AND g.code NOT LIKE 'CAMP-%'
         ORDER BY (upper(g.channel)='GLOBAL') DESC,g.id,i.id",
    ).bind(company).fetch_all(&state.db).await.map_err(|_| crate::ApiError::Internal)? {
        let member: String = row.try_get("member").map_err(|_| crate::ApiError::Internal)?;
        let primary: String = row.try_get("primary_sku").map_err(|_| crate::ApiError::Internal)?;
        let member_key = material.get(&member).cloned().unwrap_or(member);
        let primary_key = material.get(&primary).cloned().unwrap_or(primary);
        group_primary.entry(member_key).or_insert(primary_key);
    }
    let mut products = HashMap::<String, Product>::new();
    for sale in sales {
        let id: i64 = sale.try_get("id").map_err(|_| crate::ApiError::Internal)?;
        let channel: String = sale
            .try_get("channel")
            .map_err(|_| crate::ApiError::Internal)?;
        if !selected.is_empty()
            && !selected.iter().any(|c| {
                normalize(&channel.replace(" ANIMO SHOP", ""))
                    .contains(&normalize(&c.replace(" ANIMO SHOP", "")))
            })
        {
            continue;
        }
        let channel = channel.replace(" ANIMO SHOP", "").trim().to_uppercase();
        let channel = if channel.is_empty() {
            "OUTROS".to_owned()
        } else {
            channel
        };
        let prefix = crate::sales_config_channel(&channel);
        let uf = sale
            .try_get::<Option<String>, _>("uf")
            .map_err(|_| crate::ApiError::Internal)?;
        let state_difal = uf
            .as_deref()
            .map(|value| {
                let uf = value.trim().to_uppercase();
                let default = if uf == "PE" { 5.0 } else { 0.0 };
                crate::config_number(&configs, &format!("state_{uf}_difal"), default)
            })
            .unwrap_or(0.0);
        let default_difal = match prefix.as_str() {
            "SHOPEE" => 1.0,
            "ML" => 1.5,
            _ => 0.0,
        };
        let tax_rate = crate::config_number(&configs, "tax_percent", 8.5)
            + crate::config_number(
                &configs,
                &format!("marketplace_{prefix}_difal"),
                default_difal,
            )
            + state_difal;
        let total: f64 = sale
            .try_get::<Option<f64>, _>("revenue")
            .map_err(|_| crate::ApiError::Internal)?
            .unwrap_or(0.);
        let ads_attributed = sale
            .try_get::<Option<f64>, _>("real_ads_cost")
            .map_err(|_| crate::ApiError::Internal)?
            .is_some_and(|value| value > 0.0);
        let stored = item_map.remove(&id);
        let real_freight = if stored.is_some() {
            sale.try_get::<Option<f64>, _>("real_freight")
                .map_err(|_| crate::ApiError::Internal)?
        } else {
            None
        };
        let mut rows = stored.unwrap_or_else(|| {
            sale.try_get::<Option<String>, _>("items")
                .ok()
                .flatten()
                .and_then(|s| serde_json::from_str::<Value>(&s).ok())
                .and_then(|v| v.as_array().cloned())
                .unwrap_or_default()
        });
        if rows.is_empty() {
            continue;
        }
        let line_totals: Vec<f64> = rows
            .iter()
            .map(|i| {
                i.get("total")
                    .and_then(Value::as_f64)
                    .filter(|v| *v != 0.)
                    .unwrap_or_else(|| {
                        i.get("price").and_then(Value::as_f64).unwrap_or(0.)
                            * i.get("quantity").and_then(Value::as_f64).unwrap_or(0.)
                    })
            })
            .collect();
        let denom = line_totals.iter().sum::<f64>();
        for (idx, item) in rows.drain(..).enumerate() {
            let raw_code = item
                .get("code")
                .and_then(Value::as_str)
                .unwrap_or("")
                .trim()
                .to_owned();
            let name = item
                .get("name")
                .and_then(Value::as_str)
                .unwrap_or("Produto Desconhecido")
                .trim()
                .to_owned();
            let key = material.get(&raw_code).cloned().unwrap_or_else(|| {
                if raw_code.is_empty() {
                    name.clone()
                } else {
                    raw_code.clone()
                }
            });
            let searchable = normalize(&format!("{name} {key} {raw_code}"));
            if !search.iter().all(|t| searchable.contains(t)) || hidden.contains(&key) {
                continue;
            }
            let ratio = if denom > 0.0 {
                line_totals[idx] / denom
            } else {
                0.0
            };
            let rev = total * ratio;
            let qty = item.get("quantity").and_then(Value::as_f64).unwrap_or(0.);
            let fallback = item
                .get("cost")
                .or_else(|| item.get("cost_price"))
                .and_then(Value::as_f64)
                .unwrap_or(0.);
            let cost = costs.get(&key).copied().unwrap_or(fallback) * qty;
            let unit = if qty > 0. { rev / qty } else { 0. };
            let (commission, fixed, pix, subsidy) =
                crate::commission_terms(unit, &prefix, &configs);
            let commission = item
                .get("real_commission")
                .and_then(Value::as_f64)
                .map(f64::abs)
                .unwrap_or_else(|| {
                    (unit * (commission + pix) / 100. + fixed) * qty - rev * subsidy.max(0.) / 100.
                });
            let weight = weights
                .get(&key)
                .or_else(|| weights.get(&raw_code))
                .copied();
            let freight = real_freight
                .map(|cost| cost.abs() * ratio)
                .or_else(|| {
                    crate::freight_rule_amount(unit, weight, &prefix, &configs)
                        .map(|amount| amount * if qty > 0.0 { qty } else { 1.0 })
                })
                .unwrap_or_else(|| {
                    rev * crate::config_number(
                        &configs,
                        &format!("marketplace_{prefix}_freight"),
                        crate::config_number(&configs, "freight_percent", 0.),
                    ) / 100.0
                });
            let deduction = commission
                + freight
                + rev * tax_rate / 100.0
                + crate::config_number(&configs, "logistics_fixed_per_order", 0.0) * ratio
                + crate::config_number(&configs, "logistics_fixed_per_item", 0.0) * qty;
            let first_seen = products.len();
            let p = products.entry(key.clone()).or_insert_with(|| Product {
                first_seen,
                ..Product::default()
            });
            if p.name.is_empty() {
                p.name = name;
                p.image = images
                    .get(&raw_code)
                    .cloned()
                    .or_else(|| images.get(&key).cloned());
            }
            p.qty += qty as i64;
            p.revenue += rev;
            if ads_attributed {
                p.ads_revenue += rev;
            }
            p.cost += cost + deduction;
            p.tax_credit += credits.get(&key).copied().unwrap_or(0.0) * qty;
            *p.channel_revenue.entry(channel.clone()).or_default() += rev;
            p.orders.insert(id);
        }
    }
    let mut active_group_members = HashMap::<(&str, &str), usize>::new();
    for (sku, product) in &products {
        if let Some(primary) = group_primary.get(sku) {
            for (channel, revenue) in &product.channel_revenue {
                if *revenue > 0.0 {
                    *active_group_members.entry((primary, channel)).or_default() += 1;
                }
            }
        }
    }
    let mut result: Vec<_> = products
        .iter()
        .map(|(key, p)| {
            let primary = group_primary.get(key);
            let ads_key = primary.unwrap_or(key);
            let ads: f64 = p
                .channel_revenue
                .iter()
                .filter(|(_, revenue)| **revenue > 0.0)
                .map(|(channel, _)| {
                    let spent = ad_map
                        .get(&(ads_key.clone(), channel.clone()))
                        .copied()
                        .unwrap_or(0.0);
                    let divisor = primary
                        .and_then(|sku| active_group_members.get(&(sku.as_str(), channel.as_str())))
                        .copied()
                        .unwrap_or(1);
                    spent / divisor as f64
                })
                .sum();
            let margin = p.revenue - p.cost - ads + p.tax_credit;
            let margin_pct = percent_1dp(margin, p.revenue);
            let (acos_pct, tacos_pct) = ads_percentages(ads, p.ads_revenue, p.revenue);
            (
                p.first_seen,
                json!({
                    "product_sku":key,"product_name":p.name,"orders_count":p.orders.len(),
                    "items_sold":p.qty,"total_revenue":p.revenue,"margin_percent":margin_pct,
                    "acos":acos_pct,"tacos":tacos_pct,"image_url":p.image,
                }),
            )
        })
        .collect();
    result.sort_by(|a, b| {
        b.1["total_revenue"]
            .as_f64()
            .unwrap_or(0.)
            .total_cmp(&a.1["total_revenue"].as_f64().unwrap_or(0.))
            .then_with(|| a.0.cmp(&b.0))
    });
    let n = q.top_n.unwrap_or(10);
    if n >= 0 {
        result.truncate(n as usize);
    } else {
        let keep = result.len().saturating_sub(n.unsigned_abs() as usize);
        result.truncate(keep);
    }
    Ok(Json(result.into_iter().map(|(_, v)| v).collect()))
}
fn percent_1dp(numerator: f64, denominator: f64) -> f64 {
    if denominator <= 0.0 {
        return 0.0;
    }
    format!("{:.1}", numerator / denominator * 100.0)
        .parse::<f64>()
        .unwrap_or(0.0)
}

fn ads_percentages(ads: f64, ads_revenue: f64, total_revenue: f64) -> (f64, f64) {
    (
        percent_1dp(ads, ads_revenue),
        percent_1dp(ads, total_revenue),
    )
}

fn normalize(value: &str) -> String {
    value
        .to_lowercase()
        .replace(['á', 'à', 'â', 'ã', 'ä'], "a")
        .replace(['é', 'ê', 'è', 'ë'], "e")
        .replace(['í', 'ì', 'î', 'ï'], "i")
        .replace(['ó', 'ò', 'ô', 'õ', 'ö'], "o")
        .replace(['ú', 'ù', 'û', 'ü'], "u")
        .replace('ç', "c")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn acos_uses_ads_revenue_while_tacos_uses_total_revenue() {
        let (acos, tacos) = ads_percentages(10.0, 100.0, 200.0);
        assert_eq!(acos, 10.0);
        assert_eq!(tacos, 5.0);
        assert!(tacos < acos);

        // Without Ads-attributed revenue ACOS must not silently copy TACOS.
        let (acos, tacos) = ads_percentages(10.0, 0.0, 200.0);
        assert_eq!(acos, 0.0);
        assert_eq!(tacos, 5.0);
    }
}
