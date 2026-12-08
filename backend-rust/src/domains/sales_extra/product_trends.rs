//! Product trend analytics, including the prior equal-length comparison window.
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

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new().route(
        "/api/v1/sales/analytics/product-trends",
        get(product_trends),
    )
}

#[derive(Deserialize)]
struct Params {
    top_n: Option<i64>,
    start_date: Option<NaiveDate>,
    end_date: Option<NaiveDate>,
}
#[derive(Default, Clone)]
struct Item {
    code: String,
    name: String,
    qty: f64,
    price: f64,
    total: Option<f64>,
    cost: f64,
    commission: Option<f64>,
    raw: bool,
}
#[derive(Default, Clone)]
struct Stats {
    revenue: f64,
    cost: f64,
    deductions: f64,
    tax_credit: f64,
    items: i64,
}
struct Sale {
    id: i64,
    day: NaiveDate,
    total: f64,
    channel: String,
    freight: Option<f64>,
    uf: Option<String>,
    items_json: Value,
}

async fn product_trends(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(params): Query<Params>,
) -> Result<Json<Vec<Value>>, crate::ApiError> {
    let company = authorized_company(&headers, &state).await?;
    let today = Utc::now().date_naive();
    let month_start = today.with_day(1).expect("month starts on day one");
    let month_end = month_start
        .checked_add_months(chrono::Months::new(1))
        .and_then(|d| d.pred_opt())
        .unwrap_or(NaiveDate::MAX);
    let start = params.start_date.unwrap_or(month_start);
    let end = params.end_date.unwrap_or(month_end);
    let days = (end - start).num_days() + 1;
    let previous_end = start - Duration::days(1);
    let previous_start = previous_end - Duration::days(days - 1);
    let top_n = params.top_n.unwrap_or(8);

    let configs_rows =
        sqlx::query("SELECT key,value FROM app_config WHERE company_id=$1 ORDER BY id")
            .bind(company)
            .fetch_all(&state.db)
            .await
            .map_err(|_| crate::ApiError::Internal)?;
    let mut configs = HashMap::<String, String>::from([
        ("tax_percent".into(), "8.5".into()),
        ("marketplace_SHOPEE_difal".into(), "1.0".into()),
        ("marketplace_ML_difal".into(), "1.5".into()),
        ("state_PE_difal".into(), "5.0".into()),
        ("commission_percent".into(), "0".into()),
        ("freight_percent".into(), "0".into()),
        ("logistics_fixed_per_order".into(), "0".into()),
        ("logistics_fixed_per_item".into(), "0".into()),
    ]);
    for r in configs_rows {
        let k: String = r.try_get("key").map_err(|_| crate::ApiError::Internal)?;
        let v: Option<String> = r.try_get("value").map_err(|_| crate::ApiError::Internal)?;
        if let Some(v) = v {
            configs.insert(k, v);
        }
    }

    let inv=sqlx::query("SELECT material_id::text AS material_id,trim(sku) AS sku,cost_price::float8 AS cost FROM inventory WHERE company_id=$1").bind(company).fetch_all(&state.db).await.map_err(|_|crate::ApiError::Internal)?;
    let mut costs = HashMap::<String, f64>::new();
    let mut sku_material = HashMap::<String, String>::new();
    for r in inv {
        let mat: String = r
            .try_get("material_id")
            .map_err(|_| crate::ApiError::Internal)?;
        let sku: Option<String> = r.try_get("sku").map_err(|_| crate::ApiError::Internal)?;
        let cost: Option<f64> = r.try_get("cost").map_err(|_| crate::ApiError::Internal)?;
        costs.insert(mat.clone(), cost.unwrap_or(0.));
        if let Some(s) = sku {
            costs.insert(s.clone(), cost.unwrap_or(0.));
            sku_material.insert(s, mat);
        }
    }
    let profile_rows=sqlx::query("SELECT trim(product_sku) AS sku,tax_credit::float8 AS credit,weight_kg,length_cm,width_cm,height_cm,is_hidden FROM product_profiles WHERE company_id=$1").bind(company).fetch_all(&state.db).await.map_err(|_|crate::ApiError::Internal)?;
    let mut credits = HashMap::<String, f64>::new();
    let mut weights = HashMap::<String, f64>::new();
    let mut hidden = HashSet::<String>::new();
    for r in profile_rows {
        let sku: Option<String> = r.try_get("sku").map_err(|_| crate::ApiError::Internal)?;
        let Some(sku) = sku else { continue };
        let credit: Option<f64> = r.try_get("credit").map_err(|_| crate::ApiError::Internal)?;
        if let Some(v) = credit {
            credits.insert(sku.clone(), v);
            if let Some(m) = sku_material.get(&sku) {
                credits.insert(m.clone(), v);
            }
        }
        let is_hidden: bool = r
            .try_get("is_hidden")
            .map_err(|_| crate::ApiError::Internal)?;
        if is_hidden {
            if let Some(m) = sku_material.get(&sku) {
                hidden.insert(m.clone());
            }
        }
        let w: Option<f64> = r
            .try_get("weight_kg")
            .map_err(|_| crate::ApiError::Internal)?;
        let l: Option<f64> = r
            .try_get("length_cm")
            .map_err(|_| crate::ApiError::Internal)?;
        let wi: Option<f64> = r
            .try_get("width_cm")
            .map_err(|_| crate::ApiError::Internal)?;
        let h: Option<f64> = r
            .try_get("height_cm")
            .map_err(|_| crate::ApiError::Internal)?;
        if let Some(mut v) = w {
            if v > 0. && l.unwrap_or(0.) > 0. && wi.unwrap_or(0.) > 0. && h.unwrap_or(0.) > 0. {
                let cubic = l.unwrap_or(0.) * wi.unwrap_or(0.) * h.unwrap_or(0.) / 6000.;
                if cubic >= 5. {
                    v = v.max(cubic);
                }
            }
            if v > 0. {
                weights.insert(sku.clone(), v);
                if let Some(m) = sku_material.get(&sku) {
                    weights.insert(m.clone(), v);
                }
            }
        }
    }

    let sale_rows=sqlx::query("SELECT id::bigint AS id,issue_date,total_value::float8 AS total_value,channel,status,real_freight::float8 AS freight,difal_amount::float8 AS difal,uf,items::text AS items FROM sales WHERE company_id=$1 AND issue_date >= $2 AND issue_date <= $3 AND upper(trim(coalesce(status,''))) NOT IN ('REFUNDED','REEMBOLSADO','REEMBOLSADA','CANCELED','CANCELLED','CANCELADO','CANCELADA','RETURNED','DEVOLVIDO','DEVOLVIDA','ESTORNADO','ESTORNADA','NOTFOUND','TO_CONFIRM') AND upper(trim(coalesce(status,''))) NOT LIKE ALL(ARRAY['%CANCEL%','%REFUND%','%REEMBOLS%','%RETURN%','%DEVOLV%','%ESTORN%','%TO_CONFIRM%']) ORDER BY id").bind(company).bind(previous_start).bind(end).fetch_all(&state.db).await.map_err(|_|crate::ApiError::Internal)?;
    let mut sales = Vec::new();
    let mut ids = Vec::new();
    for r in sale_rows {
        let id: i64 = r.try_get("id").map_err(|_| crate::ApiError::Internal)?;
        ids.push(id);
        let raw: Option<String> = r.try_get("items").map_err(|_| crate::ApiError::Internal)?;
        sales.push(Sale {
            id,
            day: r
                .try_get("issue_date")
                .map_err(|_| crate::ApiError::Internal)?,
            total: r
                .try_get::<Option<f64>, _>("total_value")
                .map_err(|_| crate::ApiError::Internal)?
                .unwrap_or(0.),
            channel: r
                .try_get("channel")
                .map_err(|_| crate::ApiError::Internal)?,
            freight: r
                .try_get("freight")
                .map_err(|_| crate::ApiError::Internal)?,
            uf: r.try_get("uf").map_err(|_| crate::ApiError::Internal)?,
            items_json: raw
                .and_then(|s| serde_json::from_str(&s).ok())
                .unwrap_or(Value::Null),
        });
    }
    let mut by_sale = HashMap::<i64, Vec<Item>>::new();
    if !ids.is_empty() {
        let rows=sqlx::query("SELECT sale_id::bigint AS sale_id,code,name,quantity::float8 AS quantity,price::float8 AS price,cost::float8 AS cost,real_commission::float8 AS commission FROM sale_items WHERE company_id=$1 AND sale_id=ANY($2) ORDER BY sale_id,id").bind(company).bind(&ids).fetch_all(&state.db).await.map_err(|_|crate::ApiError::Internal)?;
        for r in rows {
            let id: i64 = r
                .try_get("sale_id")
                .map_err(|_| crate::ApiError::Internal)?;
            by_sale.entry(id).or_default().push(Item {
                code: r
                    .try_get::<Option<String>, _>("code")
                    .map_err(|_| crate::ApiError::Internal)?
                    .unwrap_or_default()
                    .trim()
                    .to_string(),
                name: r
                    .try_get::<Option<String>, _>("name")
                    .map_err(|_| crate::ApiError::Internal)?
                    .filter(|s| !s.is_empty())
                    .unwrap_or_else(|| "Produto Desconhecido".into()),
                qty: r
                    .try_get::<Option<f64>, _>("quantity")
                    .map_err(|_| crate::ApiError::Internal)?
                    .unwrap_or(0.),
                price: r
                    .try_get::<Option<f64>, _>("price")
                    .map_err(|_| crate::ApiError::Internal)?
                    .unwrap_or(0.),
                cost: r
                    .try_get::<Option<f64>, _>("cost")
                    .map_err(|_| crate::ApiError::Internal)?
                    .unwrap_or(0.),
                commission: r
                    .try_get("commission")
                    .map_err(|_| crate::ApiError::Internal)?,
                total: None,
                raw: false,
            });
        }
    }
    // Ads lookup semantics match AnalyticsService: spend is keyed by SKU/material and then looked up by product name.
    let ad_rows=sqlx::query("SELECT trim(product_sku) AS sku,sum(spent)::float8 AS spent FROM ad_spend WHERE company_id=$1 AND spend_date >= $2 AND spend_date <= $3 GROUP BY trim(product_sku)").bind(company).bind(start).bind(end).fetch_all(&state.db).await.map_err(|_|crate::ApiError::Internal)?;
    let mut ads = HashMap::<String, f64>::new();
    for r in ad_rows {
        let sku: String = r.try_get("sku").map_err(|_| crate::ApiError::Internal)?;
        let spend: Option<f64> = r.try_get("spent").map_err(|_| crate::ApiError::Internal)?;
        let key = sku_material.get(&sku).cloned().unwrap_or(sku);
        *ads.entry(key).or_default() += spend.unwrap_or(0.);
    }

    let mut current = HashMap::<String, Stats>::new();
    let mut previous = HashMap::<String, Stats>::new();
    let mut daily = HashMap::<String, HashMap<NaiveDate, (f64, i64)>>::new();
    let mut current_total = 0.;
    let mut previous_total = 0.;
    let mut current_order = Vec::<String>::new();
    for sale in &sales {
        let is_current = sale.day >= start && sale.day <= end;
        let is_previous = sale.day >= previous_start && sale.day <= previous_end;
        if !is_current && !is_previous {
            continue;
        };
        let mut items = by_sale.remove(&sale.id).unwrap_or_default();
        let use_raw = items.is_empty();
        if use_raw {
            if let Some(arr) = sale.items_json.as_array() {
                for v in arr {
                    items.push(Item {
                        raw: true,
                        code: json_string(v.get("code")).trim().to_string(),
                        name: {
                            let value = json_string(v.get("name"));
                            if value.is_empty() {
                                "Produto Desconhecido".into()
                            } else {
                                value
                            }
                        },
                        qty: v.get("quantity").and_then(json_number).unwrap_or(0.),
                        price: v.get("price").and_then(json_number).unwrap_or(0.),
                        total: v.get("total").and_then(json_number),
                        cost: v
                            .get("cost_price")
                            .or_else(|| v.get("cost"))
                            .and_then(json_number)
                            .unwrap_or(0.),
                        commission: None,
                    });
                }
            }
        }
        let raw_totals: Vec<f64> = items
            .iter()
            .map(|i| {
                if use_raw {
                    i.total.filter(|v| *v != 0.).unwrap_or(i.price * i.qty)
                } else {
                    i.price * i.qty
                }
            })
            .collect();
        let denom = raw_totals.iter().sum::<f64>();
        let denom = if denom == 0. { 1. } else { denom };
        for (i, item) in items.iter().enumerate() {
            let raw_total = raw_totals[i];
            let ratio = raw_total / denom;
            let revenue = if sale.total > 0. {
                sale.total * ratio
            } else {
                raw_total
            };
            let daily_total = if use_raw {
                item.total.filter(|v| *v != 0.).unwrap_or(raw_total)
            } else {
                revenue
            };
            if is_current {
                let d = daily
                    .entry(item.name.clone())
                    .or_default()
                    .entry(sale.day)
                    .or_default();
                d.0 += daily_total;
                d.1 += item.qty as i64;
            }
            if !item.code.is_empty() && hidden.contains(&item.code) {
                continue;
            }
            let rev = if item.raw {
                if sale.total > 0. {
                    sale.total * ratio
                } else {
                    raw_total
                }
            } else {
                revenue
            };
            let qty = item.qty;
            let unit = if qty > 0. { rev / qty } else { 0. };
            let cost = costs.get(&item.code).copied().unwrap_or(item.cost) * qty;
            let ch = channel(&sale.channel);
            let (percent, fixed, pix, subsidy_rate) = commission_terms(unit, &ch, &configs);
            let commission = item.commission.map(f64::abs).unwrap_or_else(|| {
                if unit > 0. && qty > 0. {
                    (unit * (percent + pix) / 100. + fixed) * qty
                } else {
                    0.
                }
            });
            let subsidy = if item.commission.is_none() && rev > 0. {
                rev * subsidy_rate.max(0.) / 100.
            } else {
                0.
            };
            let code = if item.code.is_empty() { "" } else { &item.code };
            let weight = metric(&weights, code, &sku_material);
            let freight_rate = number(
                &configs,
                &format!("marketplace_{ch}_freight"),
                number(&configs, "freight_percent", 0.),
            ) / 100.;
            let freight = if !use_raw {
                if let Some(f) = sale.freight {
                    f.abs() * ratio
                } else if weight > 0. {
                    freight_rule(unit, weight, &ch, &configs)
                        .map(|v| v * if qty > 0. { qty } else { 1. })
                        .unwrap_or(rev * freight_rate)
                } else {
                    rev * freight_rate
                }
            } else {
                rev * freight_rate
            };
            let difal_rate = number(&configs, &format!("marketplace_{ch}_difal"), 0.);
            let tax_rate = number(&configs, "tax_percent", 0.)
                + difal_rate
                + sale
                    .uf
                    .as_deref()
                    .map(|u| {
                        number(
                            &configs,
                            &format!("state_{}_difal", u.trim().to_uppercase()),
                            0.,
                        )
                    })
                    .unwrap_or(0.);
            let taxes = rev * tax_rate / 100.;
            let logistics = number(&configs, "logistics_fixed_per_order", 0.) * ratio
                + number(&configs, "logistics_fixed_per_item", 0.) * qty;
            let credit = metric(&credits, code, &sku_material) * qty;
            if is_current && !current.contains_key(&item.name) {
                current_order.push(item.name.clone());
            }
            let stat = if is_current {
                &mut current
            } else {
                &mut previous
            };
            let s = stat.entry(item.name.clone()).or_default();
            s.revenue += rev;
            s.cost += cost;
            s.deductions += commission - subsidy + freight + taxes + logistics;
            s.tax_credit += credit;
            s.items += qty as i64;
            if is_current {
                current_total += rev
            } else {
                previous_total += rev
            }
        }
    }
    let mut ranked: Vec<(String, f64)> = current
        .iter()
        .map(|(n, s)| (n.clone(), s.revenue))
        .collect();
    ranked.sort_by(|a, b| b.1.total_cmp(&a.1));
    let order: HashMap<String, usize> = current_order
        .into_iter()
        .enumerate()
        .map(|(i, n)| (n, i))
        .collect();
    ranked.sort_by(|a, b| {
        b.1.total_cmp(&a.1)
            .then_with(|| order.get(&a.0).cmp(&order.get(&b.0)))
    });
    let take = if top_n < 0 {
        ranked.len().saturating_sub(top_n.unsigned_abs() as usize)
    } else {
        (top_n as usize).min(ranked.len())
    };
    let mut result = Vec::new();
    for (name, _) in ranked.into_iter().take(take) {
        let c = current.get(&name).cloned().unwrap_or_default();
        let p = previous.get(&name).cloned().unwrap_or_default();
        let cs = if current_total > 0. {
            c.revenue / current_total * 100.
        } else {
            0.
        };
        let ps = if previous_total > 0. {
            p.revenue / previous_total * 100.
        } else {
            0.
        };
        let delta = if p.revenue > 0. {
            (c.revenue - p.revenue) / p.revenue * 100.
        } else {
            0.
        };
        let profit = c.revenue - c.cost - c.deductions - ads.get(&name).copied().unwrap_or(0.)
            + c.tax_credit;
        let margin = if c.revenue > 0. {
            profit / c.revenue * 100.
        } else {
            0.
        };
        let mut series = Vec::new();
        for offset in 0..days.max(0) {
            let day = start + Duration::days(offset);
            let (rev, items) = daily
                .get(&name)
                .and_then(|m| m.get(&day))
                .copied()
                .unwrap_or_default();
            series.push(json!({"date":day,"revenue":round(rev,2),"items":items}));
        }
        result.push(json!({"product_name":name,"current_revenue":round(c.revenue,2),"previous_revenue":round(p.revenue,2),"revenue_delta_percent":round(delta,1),"current_share_percent":round(cs,1),"previous_share_percent":round(ps,1),"share_delta_percent":round(cs-ps,1),"current_items":c.items,"previous_items":p.items,"margin_percent":round(margin,1),"series":series}));
    }
    Ok(Json(result))
}
fn number(m: &HashMap<String, String>, k: &str, d: f64) -> f64 {
    m.get(k).and_then(|v| v.trim().parse().ok()).unwrap_or(d)
}
fn json_number(value: &Value) -> Option<f64> {
    value.as_f64().or_else(|| {
        value
            .as_str()
            .and_then(|raw| raw.trim().parse::<f64>().ok())
    })
}
fn json_string(value: Option<&Value>) -> String {
    value
        .map(|v| match v {
            Value::String(s) => s.clone(),
            Value::Null => String::new(),
            _ => v.to_string(),
        })
        .unwrap_or_default()
}
fn round(v: f64, decimals: usize) -> f64 {
    format!("{v:.decimals$}").parse().unwrap_or(v)
}
fn metric(m: &HashMap<String, f64>, code: &str, sku_mat: &HashMap<String, String>) -> f64 {
    m.get(code)
        .or_else(|| sku_mat.get(code).and_then(|id| m.get(id)))
        .copied()
        .unwrap_or(0.)
}
fn channel(raw: &str) -> String {
    let c = raw
        .trim()
        .to_uppercase()
        .replace(" ANIMO SHOP", "")
        .replace(" ANIMO FILIAL", "")
        .trim()
        .to_owned();
    if [
        "MERCADO LIVRE",
        "MERCADO_LIVRE",
        "MERCADO",
        "MERCADOLIVRE",
        "ML ADS",
        "MERCADO LIVRE ADS",
    ]
    .contains(&c.as_str())
        || c.starts_with("MERCADO LIVRE")
        || c.starts_with("MERCADOLIVRE")
        || c.starts_with("MERCADO_LIVRE")
        || c.starts_with("MERCADO")
        || c.starts_with("ML")
    {
        "ML".into()
    } else if c.starts_with("SHOPEE") {
        "SHOPEE".into()
    } else if c.starts_with("TIKTOK") || c.starts_with("TIK TOK") {
        "TIKTOK".into()
    } else if ["SITE", "SITE NOVO ON", "SITE NOVOON", "TRAY"].contains(&c.as_str()) {
        "SITE".into()
    } else if c.starts_with("AMAZON") {
        "AMAZON".into()
    } else if c.starts_with("MAGALU") || c.starts_with("MAGAZINE") {
        "MAGALU".into()
    } else {
        c
    }
}
fn commission_terms(unit: f64, ch: &str, c: &HashMap<String, String>) -> (f64, f64, f64, f64) {
    let fallback = number(c, &format!("marketplace_{ch}_erp_subsidy"), 0.);
    if let Some(rules) = c
        .get(&format!("marketplace_{ch}_commission_rules"))
        .and_then(|v| serde_json::from_str::<Value>(v).ok())
        .and_then(|v| v.as_array().cloned())
    {
        for r in rules {
            let min = r.get("minPrice").and_then(Value::as_f64);
            let max = r.get("maxPrice").and_then(Value::as_f64);
            if min.is_some_and(|v| unit < v) || max.is_some_and(|v| unit > v) {
                continue;
            }
            return (
                r.get("percent").and_then(Value::as_f64).unwrap_or(0.),
                r.get("fixedFee").and_then(Value::as_f64).unwrap_or(0.),
                r.get("pixSubsidyPercent")
                    .and_then(Value::as_f64)
                    .unwrap_or(0.),
                r.get("erpSubsidyPercent")
                    .and_then(Value::as_f64)
                    .unwrap_or(fallback),
            );
        }
    }
    (
        number(
            c,
            &format!("marketplace_{ch}_commission"),
            number(c, "commission_percent", 0.),
        ),
        0.,
        0.,
        fallback,
    )
}
fn freight_rule(unit: f64, weight: f64, ch: &str, c: &HashMap<String, String>) -> Option<f64> {
    if unit <= 0. {
        return None;
    }
    let rules: Value =
        serde_json::from_str(c.get(&format!("marketplace_{ch}_freight_rules"))?).ok()?;
    let tiers = rules.get("priceTiers")?.as_array()?;
    let rows = rules.get("weightRows")?.as_array()?;
    if unit
        < tiers
            .first()?
            .get("minPrice")
            .and_then(Value::as_f64)
            .unwrap_or(0.)
    {
        return Some(0.);
    }
    let tier = tiers
        .iter()
        .enumerate()
        .filter(|(_, t)| {
            t.get("minPrice")
                .and_then(Value::as_f64)
                .is_none_or(|v| unit >= v)
        })
        .map(|(i, _)| i)
        .last()?;
    let row = rows
        .iter()
        .filter(|r| {
            r.get("minWeightKg")
                .and_then(Value::as_f64)
                .is_none_or(|v| weight >= v)
        })
        .last()?;
    row.get("values")?.as_array()?.get(tier)?.as_f64()
}
