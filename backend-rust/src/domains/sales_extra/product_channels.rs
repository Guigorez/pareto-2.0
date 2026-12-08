use axum::{
    extract::{Path, Query, State},
    http::HeaderMap,
    routing::get,
    Json, Router,
};
use chrono::{Datelike, FixedOffset, NaiveDate, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use std::{
    collections::{HashMap, HashSet},
    sync::Arc,
};

use crate::{authorized_company, AppState};

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new().route(
        "/api/v1/sales/analytics/product/:sku/channels",
        get(product_channels),
    )
}

#[derive(Deserialize)]
struct Params {
    start_date: Option<NaiveDate>,
    end_date: Option<NaiveDate>,
    channel: Option<String>,
    channels: Option<String>,
}

#[derive(Default)]
struct Totals {
    revenue: f64,
    cost: f64,
    commission: f64,
    subsidy: f64,
    freight: f64,
    taxes: f64,
    logistics: f64,
    tax_credit: f64,
    difal: f64,
    quantity: i64,
    orders: HashSet<i64>,
    cities: Vec<(String, f64)>,
    city_indexes: HashMap<String, usize>,
}

#[derive(Clone)]
struct SaleItem {
    code: String,
    quantity: f64,
    price: f64,
    cost: f64,
    real_commission: Option<f64>,
}

fn current_month_bounds(today: NaiveDate) -> (NaiveDate, NaiveDate) {
    let first = today.with_day(1).expect("every month has a first day");
    let last = first
        .checked_add_months(chrono::Months::new(1))
        .and_then(|next| next.pred_opt())
        .unwrap_or(NaiveDate::MAX);
    (first, last)
}

async fn product_channels(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(sku): Path<String>,
    Query(params): Query<Params>,
) -> Result<Json<Vec<Value>>, crate::ApiError> {
    let company = authorized_company(&headers, &state).await?;
    let today = Utc::now()
        .with_timezone(&FixedOffset::west_opt(3 * 60 * 60).expect("valid UTC offset"))
        .date_naive();
    let (month_start, month_end) = current_month_bounds(today);
    let start = params.start_date.unwrap_or(month_start);
    let end = params.end_date.unwrap_or(month_end);

    let clean_sku = sku.trim().to_owned();
    let all = clean_sku.eq_ignore_ascii_case("ALL");
    let inventory = sqlx::query("SELECT material_id::text AS material_id, trim(sku) AS sku, cost_price::float8 AS cost FROM inventory WHERE company_id=$1 ORDER BY id")
        .bind(company).fetch_all(&state.db).await.map_err(|_| crate::ApiError::Internal)?;
    let mut costs = HashMap::<String, f64>::new();
    let mut sku_to_material = HashMap::<String, String>::new();
    let mut target_material: Option<String> = None;
    let mut target_sku: Option<String> = None;
    for row in inventory {
        let material: String = row
            .try_get("material_id")
            .map_err(|_| crate::ApiError::Internal)?;
        let item_sku: Option<String> = row.try_get("sku").map_err(|_| crate::ApiError::Internal)?;
        let cost: Option<f64> = row.try_get("cost").map_err(|_| crate::ApiError::Internal)?;
        let cost = cost.unwrap_or(0.0);
        costs.insert(material.clone(), cost);
        if let Some(item_sku) = item_sku {
            let item_sku = item_sku.trim().to_owned();
            costs.insert(item_sku.clone(), cost);
            sku_to_material.insert(item_sku.clone(), material.clone());
            if !all
                && target_material.is_none()
                && (item_sku == clean_sku
                    || clean_sku
                        .parse::<i64>()
                        .ok()
                        .is_some_and(|n| material == n.to_string()))
            {
                target_material = Some(material);
                target_sku = Some(item_sku);
            }
        }
    }

    let mut filters = Vec::new();
    for raw in params.channel.iter().chain(params.channels.iter()) {
        for part in raw.split(',').map(str::trim).filter(|s| !s.is_empty()) {
            let norm = normalize(&part.replace(" ANIMO SHOP", ""));
            if !["todos", "all", "todos os canais"].contains(&norm.as_str())
                && !filters.contains(&norm)
            {
                filters.push(norm);
            }
        }
    }

    let config_rows = sqlx::query("SELECT key, value FROM app_config WHERE company_id=$1")
        .bind(company)
        .fetch_all(&state.db)
        .await
        .map_err(|_| crate::ApiError::Internal)?;
    let mut configs = HashMap::<String, String>::new();
    for row in config_rows {
        let key: String = row.try_get("key").map_err(|_| crate::ApiError::Internal)?;
        let value: Option<String> = row
            .try_get("value")
            .map_err(|_| crate::ApiError::Internal)?;
        if let Some(value) = value {
            configs.insert(key, value);
        }
    }
    let tax_rows = sqlx::query("SELECT trim(product_sku) AS sku, tax_credit::float8 AS credit FROM product_profiles WHERE company_id=$1")
        .bind(company).fetch_all(&state.db).await.map_err(|_| crate::ApiError::Internal)?;
    let mut credits = HashMap::<String, f64>::new();
    for row in tax_rows {
        let key: Option<String> = row.try_get("sku").map_err(|_| crate::ApiError::Internal)?;
        let credit: Option<f64> = row
            .try_get("credit")
            .map_err(|_| crate::ApiError::Internal)?;
        if let (Some(key), Some(credit)) = (key, credit) {
            if let Some(mat) = sku_to_material.get(&key) {
                credits.insert(mat.clone(), credit);
            }
            credits.insert(key, credit);
        }
    }

    let sales = sqlx::query("SELECT id::bigint AS id, total_value::float8 AS total_value, channel, status, items::text AS items, real_freight::float8 AS real_freight, difal_amount::float8 AS difal, city, uf FROM sales WHERE company_id=$1 AND issue_date >= $2 AND issue_date <= $3 AND upper(trim(coalesce(status,''))) NOT IN ('REFUNDED','REEMBOLSADO','REEMBOLSADA','CANCELED','CANCELLED','CANCELADO','CANCELADA','RETURNED','DEVOLVIDO','DEVOLVIDA','ESTORNADO','ESTORNADA','NOTFOUND','TO_CONFIRM') AND upper(trim(coalesce(status,''))) NOT LIKE ALL(ARRAY['%CANCEL%','%REFUND%','%REEMBOLS%','%RETURN%','%DEVOLV%','%ESTORN%','%TO_CONFIRM%']) ORDER BY id")
        .bind(company).bind(start).bind(end).fetch_all(&state.db).await.map_err(|_| crate::ApiError::Internal)?;
    let sale_ids: Vec<i64> = sales
        .iter()
        .map(|sale| sale.try_get("id").map_err(|_| crate::ApiError::Internal))
        .collect::<Result<_, _>>()?;
    let item_rows = if sale_ids.is_empty() {
        Vec::new()
    } else {
        sqlx::query("SELECT sale_id::bigint AS sale_id, code, quantity::float8 AS quantity, price::float8 AS price, cost::float8 AS cost, real_commission::float8 AS real_commission FROM sale_items WHERE company_id=$1 AND sale_id=ANY($2) ORDER BY sale_id,id")
            .bind(company).bind(&sale_ids).fetch_all(&state.db).await.map_err(|_| crate::ApiError::Internal)?
    };
    let mut items_by_sale = HashMap::<i64, Vec<SaleItem>>::new();
    for row in item_rows {
        let sale_id: i64 = row
            .try_get("sale_id")
            .map_err(|_| crate::ApiError::Internal)?;
        let code: Option<String> = row.try_get("code").map_err(|_| crate::ApiError::Internal)?;
        let quantity: Option<f64> = row
            .try_get("quantity")
            .map_err(|_| crate::ApiError::Internal)?;
        let price: Option<f64> = row
            .try_get("price")
            .map_err(|_| crate::ApiError::Internal)?;
        let cost: Option<f64> = row.try_get("cost").map_err(|_| crate::ApiError::Internal)?;
        let real_commission: Option<f64> = row
            .try_get("real_commission")
            .map_err(|_| crate::ApiError::Internal)?;
        items_by_sale.entry(sale_id).or_default().push(SaleItem {
            code: code.unwrap_or_default().trim().to_owned(),
            quantity: quantity.unwrap_or(0.0),
            price: price.unwrap_or(0.0),
            cost: cost.unwrap_or(0.0),
            real_commission,
        });
    }

    let mut stats = HashMap::<String, Totals>::new();
    let mut channel_order = Vec::<String>::new();
    for sale in &sales {
        let id: i64 = sale.try_get("id").map_err(|_| crate::ApiError::Internal)?;
        let raw_channel: Option<String> = sale
            .try_get("channel")
            .map_err(|_| crate::ApiError::Internal)?;
        let channel = raw_channel
            .unwrap_or_else(|| "Outros".into())
            .replace(" ANIMO SHOP", "")
            .trim()
            .to_uppercase();
        let channel = if channel.is_empty() {
            "OUTROS".to_owned()
        } else {
            channel
        };
        let norm_channel = normalize(&channel);
        if !filters.is_empty() && !filters.iter().any(|f| norm_channel.contains(f)) {
            continue;
        }

        let rows = items_by_sale.get(&id).map(Vec::as_slice).unwrap_or(&[]);
        let json_items: Option<String> = sale
            .try_get("items")
            .map_err(|_| crate::ApiError::Internal)?;
        let raw_items: Vec<Value> = json_items
            .and_then(|s| serde_json::from_str::<Value>(&s).ok())
            .map(|v| {
                if let Some(items) = v.as_array() {
                    items.clone()
                } else if v.is_object() {
                    vec![v]
                } else {
                    Vec::new()
                }
            })
            .unwrap_or_default();
        let use_raw = rows.is_empty();
        let item_values: Vec<SaleItem> = if use_raw {
            raw_items
                .iter()
                .map(|item| SaleItem {
                    code: item
                        .get("code")
                        .and_then(Value::as_str)
                        .unwrap_or("")
                        .trim()
                        .to_owned(),
                    quantity: item.get("quantity").and_then(Value::as_f64).unwrap_or(0.0),
                    price: item.get("price").and_then(Value::as_f64).unwrap_or(0.0),
                    cost: item
                        .get("cost_price")
                        .or_else(|| item.get("cost"))
                        .and_then(Value::as_f64)
                        .unwrap_or(0.0),
                    real_commission: None,
                })
                .collect()
        } else {
            rows.to_vec()
        };
        let item_totals: Vec<f64> = if use_raw {
            raw_items
                .iter()
                .map(|item| {
                    item.get("total")
                        .and_then(Value::as_f64)
                        .filter(|v| *v != 0.0)
                        .unwrap_or_else(|| {
                            item.get("price").and_then(Value::as_f64).unwrap_or(0.0)
                                * item.get("quantity").and_then(Value::as_f64).unwrap_or(0.0)
                        })
                })
                .collect()
        } else {
            item_values
                .iter()
                .map(|item| item.price * item.quantity)
                .collect()
        };
        let denominator = item_totals.iter().sum::<f64>();
        let denominator = if denominator == 0.0 { 1.0 } else { denominator };
        let order_total: f64 = sale
            .try_get::<Option<f64>, _>("total_value")
            .map_err(|_| crate::ApiError::Internal)?
            .unwrap_or(0.0);
        let real_freight: Option<f64> = sale
            .try_get("real_freight")
            .map_err(|_| crate::ApiError::Internal)?;
        let difal: Option<f64> = sale
            .try_get("difal")
            .map_err(|_| crate::ApiError::Internal)?;
        let city: Option<String> = sale
            .try_get("city")
            .map_err(|_| crate::ApiError::Internal)?;
        let uf: Option<String> = sale.try_get("uf").map_err(|_| crate::ApiError::Internal)?;
        for (index, item) in item_values.iter().enumerate() {
            let code = &item.code;
            if !all
                && code != &clean_sku
                && Some(code) != target_material.as_ref()
                && Some(code) != target_sku.as_ref()
            {
                continue;
            }
            let raw_total = item_totals[index];
            let ratio = raw_total / denominator;
            let revenue = order_total * ratio;
            let cost = costs.get(code).copied().unwrap_or(item.cost) * item.quantity;
            let unit_price = if item.quantity > 0.0 {
                revenue / item.quantity
            } else {
                0.0
            };
            let prefix = crate::sales_config_channel(&channel);
            let (commission_rate, fixed_fee, pix_subsidy, erp_subsidy_rate) =
                crate::commission_terms(unit_price, &prefix, &configs);
            let commission = item.real_commission.map(f64::abs).unwrap_or_else(|| {
                if unit_price > 0.0 && item.quantity > 0.0 {
                    (unit_price * (commission_rate + pix_subsidy) / 100.0 + fixed_fee)
                        * item.quantity
                } else {
                    0.0
                }
            });
            let subsidy = if item.real_commission.is_none() && revenue > 0.0 {
                revenue * erp_subsidy_rate.max(0.0) / 100.0
            } else {
                0.0
            };
            let freight_rate = crate::config_number(
                &configs,
                &format!("marketplace_{prefix}_freight"),
                crate::config_number(&configs, "freight_percent", 0.0),
            );
            let freight = if !use_raw && real_freight.is_some() {
                real_freight.unwrap_or(0.0).abs() * ratio
            } else {
                revenue * freight_rate / 100.0
            };
            let tax_rate = crate::config_number(&configs, "tax_percent", 8.5)
                + crate::config_number(
                    &configs,
                    &format!("marketplace_{prefix}_difal"),
                    match prefix.as_str() {
                        "SHOPEE" => 1.0,
                        "ML" => 1.5,
                        _ => 0.0,
                    },
                )
                + if uf.as_deref().unwrap_or("").eq_ignore_ascii_case("PE") {
                    crate::config_number(&configs, "state_PE_difal", 5.0)
                } else {
                    0.0
                };
            let taxes = revenue * tax_rate / 100.0;
            let logistics = crate::config_number(&configs, "logistics_fixed_per_order", 0.0)
                * ratio
                + crate::config_number(&configs, "logistics_fixed_per_item", 0.0) * item.quantity;
            let item_difal = difal.filter(|v| *v > 0.0).unwrap_or(0.0) * ratio;
            let credit = credits.get(code).copied().unwrap_or(0.0) * item.quantity;
            let city_label = match (
                city.as_deref().map(str::trim).filter(|s| !s.is_empty()),
                uf.as_deref().map(str::trim).filter(|s| !s.is_empty()),
            ) {
                (Some(c), Some(u)) => format!("{c} - {u}"),
                (Some(c), None) => c.to_owned(),
                (None, Some(u)) => u.to_owned(),
                _ => "Não Informado".into(),
            };
            if !stats.contains_key(&channel) {
                channel_order.push(channel.clone());
            }
            let totals = stats.entry(channel.clone()).or_default();
            totals.revenue += revenue;
            totals.cost += cost;
            totals.commission += commission;
            totals.subsidy += subsidy;
            totals.freight += freight;
            totals.taxes += taxes;
            totals.logistics += logistics;
            totals.difal += item_difal;
            totals.tax_credit += credit;
            totals.quantity += item.quantity as i64;
            totals.orders.insert(id);
            if let Some(city_index) = totals.city_indexes.get(&city_label).copied() {
                totals.cities[city_index].1 += revenue;
            } else {
                totals
                    .city_indexes
                    .insert(city_label.clone(), totals.cities.len());
                totals.cities.push((city_label, revenue));
            }
        }
    }

    let ad_rows = sqlx::query("SELECT product_sku, upper(channel) AS channel, sum(spent)::float8 AS spent FROM ad_spend WHERE company_id=$1 AND spend_date >= $2 AND spend_date <= $3 GROUP BY product_sku, upper(channel)")
        .bind(company).bind(start).bind(end).fetch_all(&state.db).await.map_err(|_| crate::ApiError::Internal)?;
    let mut ads_by_key = HashMap::<(String, String), f64>::new();
    for row in ad_rows {
        let sku: String = row
            .try_get("product_sku")
            .map_err(|_| crate::ApiError::Internal)?;
        let channel: String = row
            .try_get("channel")
            .map_err(|_| crate::ApiError::Internal)?;
        let spent: Option<f64> = row
            .try_get("spent")
            .map_err(|_| crate::ApiError::Internal)?;
        let key = sku_to_material
            .get(sku.trim())
            .cloned()
            .unwrap_or_else(|| sku.trim().to_owned());
        *ads_by_key.entry((key, channel)).or_default() += spent.unwrap_or(0.0);
    }

    let group_rows = sqlx::query("SELECT g.id::bigint AS id FROM ads_product_groups g JOIN ads_product_group_items gi ON gi.group_id=g.id AND gi.company_id=g.company_id WHERE g.company_id=$1 AND g.status='active' AND g.code NOT LIKE 'CAMP-%' AND trim(gi.product_sku)=$2 ORDER BY (upper(g.channel)='GLOBAL') DESC, gi.is_primary DESC, g.id ASC, gi.id ASC")
        .bind(company).bind(target_sku.as_deref().unwrap_or(&clean_sku)).fetch_all(&state.db).await.map_err(|_| crate::ApiError::Internal)?;
    let selected_group = group_rows.first();
    let mut ads_key = target_material.as_deref().unwrap_or(&clean_sku).to_owned();
    let mut ads_sku_fallback = clean_sku.clone();
    let mut ads_divisor = 1usize;
    if let Some(group) = selected_group {
        let group_id: i64 = group.try_get("id").map_err(|_| crate::ApiError::Internal)?;
        let members = sqlx::query("SELECT trim(product_sku) AS sku, is_primary FROM ads_product_group_items WHERE company_id=$1 AND group_id=$2 ORDER BY id")
            .bind(company).bind(group_id).fetch_all(&state.db).await.map_err(|_| crate::ApiError::Internal)?;
        ads_divisor = members.len().max(1);
        let mut primary_sku = None;
        for member in &members {
            let is_primary: bool = member
                .try_get("is_primary")
                .map_err(|_| crate::ApiError::Internal)?;
            if is_primary {
                primary_sku = Some(
                    member
                        .try_get::<String, _>("sku")
                        .map_err(|_| crate::ApiError::Internal)?,
                );
                break;
            }
        }
        if let Some(primary_sku) = primary_sku {
            ads_key = sku_to_material
                .get(&primary_sku)
                .cloned()
                .unwrap_or_else(|| primary_sku.clone());
            ads_sku_fallback = primary_sku;
        }
    }

    let mut result = Vec::new();
    for channel in channel_order {
        let mut totals = stats.remove(&channel).expect("channel order tracks stats");
        let ads_total = ads_by_key
            .get(&(ads_key.clone(), channel.clone()))
            .copied()
            .filter(|value| *value != 0.0)
            .or_else(|| {
                ads_by_key
                    .get(&(ads_sku_fallback.clone(), channel.clone()))
                    .copied()
            })
            .unwrap_or(0.0);
        let ads_spend = ads_total / ads_divisor as f64;
        let profit = totals.revenue - totals.cost - totals.commission + totals.subsidy
            - totals.freight
            - totals.taxes
            - totals.logistics
            - ads_spend
            + totals.tax_credit;
        totals.cities.sort_by(|a, b| b.1.total_cmp(&a.1));
        result.push(json!({
            "channel":channel,"orders_count":totals.orders.len(),"items_sold":totals.quantity,"total_revenue":totals.revenue,
            "margin_percent":if totals.revenue > 0.0 {(profit / totals.revenue * 1000.0).round() / 10.0} else {0.0},
            "margin_amount":round2(profit),"commission_amount":round2(totals.commission),"erp_subsidy_amount":round2(totals.subsidy),
            "freight_amount":round2(totals.freight),"tax_amount":round2(totals.taxes),"logistics_amount":round2(totals.logistics),
            "ads_spend":round2(ads_spend),"tax_credit":round2(totals.tax_credit),"difal":round2(totals.difal),"cost":round2(totals.cost),
            "top_cities":totals.cities.into_iter().take(5).map(|(city, _)| city).collect::<Vec<_>>()
        }));
    }
    result.sort_by(|a, b| {
        b["total_revenue"]
            .as_f64()
            .unwrap_or(0.0)
            .total_cmp(&a["total_revenue"].as_f64().unwrap_or(0.0))
    });
    Ok(Json(result))
}

fn round2(value: f64) -> f64 {
    (value * 100.0).round() / 100.0
}
fn normalize(value: &str) -> String {
    value
        .trim()
        .to_lowercase()
        .replace('á', "a")
        .replace('ã', "a")
        .replace('â', "a")
        .replace('é', "e")
        .replace('ê', "e")
        .replace('í', "i")
        .replace('ó', "o")
        .replace('ô', "o")
        .replace('õ', "o")
        .replace('ú', "u")
        .replace('ç', "c")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_range_includes_the_full_month_before_a_shorter_month() {
        let january = |day| NaiveDate::from_ymd_opt(2026, 1, day).unwrap();
        assert_eq!(current_month_bounds(january(30)), (january(1), january(31)));
    }
}
