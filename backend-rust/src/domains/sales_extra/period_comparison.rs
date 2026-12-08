//! Detailed sales period comparison, isolated from the dashboard response route.
use crate::{authorized_company, ApiError, AppState};
use axum::{
    extract::{Query, State},
    http::HeaderMap,
    routing::get,
    Json, Router,
};
use chrono::{Datelike, NaiveDate};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use std::{
    collections::{BTreeMap, HashMap, HashSet},
    sync::Arc,
};

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new().route(
        "/api/v1/sales/analytics/period-comparison",
        get(period_comparison),
    )
}

#[derive(Deserialize)]
struct Params {
    start_date: Option<NaiveDate>,
    end_date: Option<NaiveDate>,
    previous_start: Option<NaiveDate>,
    previous_end: Option<NaiveDate>,
    comparison_type: Option<String>,
    product_search: Option<String>,
    channel: Option<String>,
    channels: Option<String>,
}

#[derive(Clone)]
struct Item {
    sku: String,
    name: String,
    qty: f64,
    value: f64,
}
#[derive(Clone)]
struct Sale {
    channel: String,
    revenue: f64,
    items: Vec<Item>,
}

async fn period_comparison(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(p): Query<Params>,
) -> Result<Json<Value>, ApiError> {
    let company = authorized_company(&headers, &state).await?;
    let today = chrono::Utc::now().date_naive();
    let end = p.end_date.unwrap_or(today);
    let start = p.start_date.unwrap_or(end);
    let (prev_start, prev_end) = previous_range(&p, start, end);
    let channels = parse_channels(p.channel.as_deref(), p.channels.as_deref());
    let search = p
        .product_search
        .as_deref()
        .map(normalize)
        .unwrap_or_default();
    let current = load_sales(&state, company, start, end).await?;
    let previous = load_sales(&state, company, prev_start, prev_end).await?;
    Ok(Json(compare(
        &current, &previous, start, end, prev_start, prev_end, &channels, &search,
    )))
}

fn previous_range(p: &Params, start: NaiveDate, end: NaiveDate) -> (NaiveDate, NaiveDate) {
    if p.comparison_type.as_deref() == Some("same_period_last_year")
        && p.previous_start.is_none()
        && p.previous_end.is_none()
    {
        return (year_before(start), year_before(end));
    }
    if let (Some(s), Some(e)) = (p.previous_start, p.previous_end) {
        return (s, e);
    }
    let duration = (end - start).num_days() + 1;
    let previous_end = start.pred_opt().unwrap_or(start);
    (
        previous_end - chrono::Duration::days(duration - 1),
        previous_end,
    )
}
fn year_before(d: NaiveDate) -> NaiveDate {
    NaiveDate::from_ymd_opt(d.year() - 1, d.month(), d.day())
        .or_else(|| NaiveDate::from_ymd_opt(d.year() - 1, d.month(), 28))
        .unwrap_or(d)
}
fn parse_channels(one: Option<&str>, many: Option<&str>) -> Vec<String> {
    let mut out = Vec::new();
    let mut seen = HashSet::new();
    for s in one.into_iter().chain(many).flat_map(|x| x.split(',')) {
        let v = s.trim();
        if v.is_empty()
            || ["TODOS", "ALL", "TODOS OS CANAIS"].contains(&normalize(v).to_uppercase().as_str())
        {
            continue;
        }
        if seen.insert(v.to_uppercase()) {
            out.push(v.to_owned());
        }
    }
    out
}

async fn load_sales(
    state: &AppState,
    company: i64,
    start: NaiveDate,
    end: NaiveDate,
) -> Result<Vec<Sale>, ApiError> {
    let rows=sqlx::query("SELECT id, issue_date, COALESCE(channel,'') AS channel, COALESCE(total_value,0)::float8 AS revenue FROM sales WHERE company_id=$1 AND issue_date >= $2 AND issue_date <= $3 AND UPPER(TRIM(COALESCE(status,''))) NOT LIKE '%CANCEL%' AND UPPER(TRIM(COALESCE(status,''))) NOT LIKE '%REFUND%' AND UPPER(TRIM(COALESCE(status,''))) NOT LIKE '%REEMBOLS%' AND UPPER(TRIM(COALESCE(status,''))) NOT LIKE '%RETURN%' AND UPPER(TRIM(COALESCE(status,''))) NOT LIKE '%DEVOLV%' AND UPPER(TRIM(COALESCE(status,''))) NOT LIKE '%ESTORN%' AND UPPER(TRIM(COALESCE(status,''))) NOT IN ('NOTFOUND','TO_CONFIRM') ORDER BY issue_date,id")
        .bind(company).bind(start).bind(end).fetch_all(&state.db).await.map_err(|_|ApiError::Internal)?;
    let ids: Vec<i32> = rows
        .iter()
        .map(|r| r.try_get("id").map_err(|_| ApiError::Internal))
        .collect::<Result<_, _>>()?;
    let items = if ids.is_empty() {
        Vec::new()
    } else {
        sqlx::query("SELECT sale_id, COALESCE(code,'') AS sku, COALESCE(name,'') AS name, COALESCE(quantity,0)::float8 AS qty, COALESCE(price,0)::float8 AS price FROM sale_items WHERE company_id=$1 AND sale_id=ANY($2) ORDER BY sale_id,id").bind(company).bind(&ids).fetch_all(&state.db).await.map_err(|_|ApiError::Internal)?
    };
    let mut grouped = HashMap::<i32, Vec<Item>>::new();
    for row in items {
        let id: i32 = row.try_get("sale_id").map_err(|_| ApiError::Internal)?;
        let sku: String = row.try_get("sku").map_err(|_| ApiError::Internal)?;
        let name: String = row.try_get("name").map_err(|_| ApiError::Internal)?;
        let qty: f64 = row.try_get("qty").map_err(|_| ApiError::Internal)?;
        let value: f64 = row
            .try_get::<f64, _>("price")
            .map_err(|_| ApiError::Internal)?
            * qty;
        grouped.entry(id).or_default().push(Item {
            sku,
            name,
            qty,
            value,
        });
    }
    rows.into_iter()
        .map(|r| {
            let id: i32 = r.try_get("id").map_err(|_| ApiError::Internal)?;
            Ok(Sale {
                channel: r.try_get("channel").map_err(|_| ApiError::Internal)?,
                revenue: r.try_get("revenue").map_err(|_| ApiError::Internal)?,
                items: grouped.remove(&id).unwrap_or_default(),
            })
        })
        .collect()
}

fn round(v: f64) -> f64 {
    (v * 100.0).round() / 100.0
}
fn normalize(s: &str) -> String {
    s.trim()
        .to_lowercase()
        .replace('á', "a")
        .replace('à', "a")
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
fn channel_matches(targets: &[String], value: &str) -> bool {
    targets.is_empty() || {
        let channel = normalize(value.replace(" ANIMO SHOP", "").trim());
        targets.iter().any(|target| {
            let target = normalize(target.replace(" ANIMO SHOP", "").trim());
            channel == target || channel.contains(&target)
        })
    }
}
fn status(c: f64, p: f64) -> (&'static str, bool, bool) {
    if p == 0. && c > 0. {
        ("entrada", true, false)
    } else if p > 0. && c == 0. {
        ("saida", false, true)
    } else if c > p {
        ("crescimento", false, false)
    } else if c < p {
        ("queda", false, false)
    } else {
        ("estavel", false, false)
    }
}
fn item_map(
    sales: &[Sale],
    channels: &[String],
    search: &str,
) -> BTreeMap<String, (String, f64, f64)> {
    let tokens: Vec<_> = search.split_whitespace().collect();
    let mut m = BTreeMap::new();
    for sale in sales
        .iter()
        .filter(|s| channel_matches(channels, &s.channel))
    {
        let total: f64 = sale.items.iter().map(|i| i.value).sum();
        for i in &sale.items {
            let key = i.sku.trim().to_uppercase();
            if key.is_empty()
                || !tokens
                    .iter()
                    .all(|t| normalize(&format!("{} {}", i.name, key)).contains(t))
            {
                continue;
            }
            let revenue = if total > 0. {
                round(sale.revenue * i.value / total)
            } else {
                0.
            };
            let e = m.entry(key).or_insert((i.name.clone(), 0., 0.));
            e.1 += revenue;
            e.2 += i.qty;
        }
    }
    m
}
fn filtered_sales<'a>(sales: &'a [Sale], channels: &[String], search: &str) -> Vec<(&'a str, f64)> {
    let tokens: Vec<_> = search.split_whitespace().collect();
    sales
        .iter()
        .filter(|s| channel_matches(channels, &s.channel))
        .filter_map(|sale| {
            if tokens.is_empty() {
                return Some((sale.channel.as_str(), sale.revenue));
            }
            let total: f64 = sale.items.iter().map(|i| i.value).sum();
            let matched: f64 = sale
                .items
                .iter()
                .filter(|item| {
                    let label = normalize(&format!("{} {}", item.name, item.sku));
                    tokens.iter().all(|token| label.contains(token))
                })
                .map(|item| item.value)
                .sum();
            (matched > 0.0).then(|| {
                let revenue = if total > 0.0 {
                    sale.revenue * matched / total
                } else {
                    sale.revenue
                };
                (sale.channel.as_str(), revenue)
            })
        })
        .collect()
}
fn compare(
    cur: &[Sale],
    prev: &[Sale],
    start: NaiveDate,
    end: NaiveDate,
    ps: NaiveDate,
    pe: NaiveDate,
    channels: &[String],
    search: &str,
) -> Value {
    let curr = filtered_sales(cur, channels, search);
    let previous = filtered_sales(prev, channels, search);
    let cr = round(curr.iter().map(|(_, revenue)| revenue).sum());
    let pr = round(previous.iter().map(|(_, revenue)| revenue).sum());
    let delta = round(cr - pr);
    let cm = item_map(cur, channels, search);
    if cm.is_empty() {
        return json!({
            "current_period": {"revenue": cr, "orders": curr.len()},
            "previous_period": {"revenue": pr, "orders": previous.len()},
            "total_revenue_delta": delta,
            "total_revenue_growth_percent": null,
            "products_comparison": [],
            "channels_comparison": [],
            "reconciliation": {},
            "entries_count": 0,
            "exits_count": 0,
        });
    }
    let mut ctot = HashMap::<String, (f64, i64)>::new();
    let mut ptot = HashMap::<String, (f64, i64)>::new();
    for (rows, map) in [(&curr, &mut ctot), (&previous, &mut ptot)] {
        for (channel, revenue) in rows {
            let ch = if channel.trim().is_empty() {
                "OUTROS".into()
            } else {
                channel.trim().to_uppercase()
            };
            let v = map.entry(ch).or_default();
            v.0 += revenue;
            v.1 += 1;
        }
    }
    let mut chs = HashSet::new();
    chs.extend(ctot.keys().cloned());
    chs.extend(ptot.keys().cloned());
    let mut channels_json:Vec<Value>=chs.into_iter().map(|name|{let(c,co)=ctot.get(&name).copied().unwrap_or_default();let(p,po)=ptot.get(&name).copied().unwrap_or_default();let c=round(c);let p=round(p);let d=round(c-p);let(st,n,ch)=status(c,p);json!({"channel":name,"current_revenue":c,"previous_revenue":p,"current_orders":co,"previous_orders":po,"revenue_delta":d,"orders_delta":co-po,"growth_percent":if p>0.{Some(round(d/p*100.))}else{None},"contribution_percent":if delta!=0.{round(d/delta*100.)}else if d>0.{100.}else{0.},"status":st,"is_new":n,"is_churned":ch})}).collect();
    channels_json.sort_by(|a, b| {
        b["current_revenue"]
            .as_f64()
            .unwrap_or_default()
            .total_cmp(&a["current_revenue"].as_f64().unwrap_or_default())
            .then_with(|| {
                b["previous_revenue"]
                    .as_f64()
                    .unwrap_or_default()
                    .total_cmp(&a["previous_revenue"].as_f64().unwrap_or_default())
            })
    });
    let pm = item_map(prev, channels, search);
    let mut skus = HashSet::new();
    skus.extend(cm.keys().cloned());
    skus.extend(pm.keys().cloned());
    let mut products:Vec<Value>=skus.into_iter().map(|sku|{let(cn,c,v)=cm.get(&sku).cloned().unwrap_or_default();let(pn,p,pv)=pm.get(&sku).cloned().unwrap_or_default();let name=if cn.is_empty(){pn}else{cn};let c=round(c);let p=round(p);let d=round(c-p);let(st,n,ch)=status(c,p);json!({"sku":sku,"name":if name.is_empty(){sku.clone()}else{name},"current_revenue":c,"previous_revenue":p,"current_volume":round(v),"previous_volume":round(pv),"revenue_delta":d,"volume_delta":round(v-pv),"growth_percent":if p>0.{Some(round(d/p*100.))}else{None},"contribution_percent":null,"status":st,"is_new":n,"is_churned":ch})}).collect();
    // Contribution is relative to all compared product item revenue, as in the Python contract.
    let item_delta =
        round(cm.values().map(|v| v.1).sum::<f64>() - pm.values().map(|v| v.1).sum::<f64>());
    for product in &mut products {
        let d = product["revenue_delta"].as_f64().unwrap_or_default();
        product["contribution_percent"] = if item_delta != 0. {
            json!(round(d / item_delta * 100.))
        } else {
            json!(if d > 0. { 100. } else { 0. })
        };
    }
    products.sort_by(|a, b| {
        b["revenue_delta"]
            .as_f64()
            .unwrap_or_default()
            .abs()
            .total_cmp(&a["revenue_delta"].as_f64().unwrap_or_default().abs())
    });
    let chan_delta = round(
        channels_json
            .iter()
            .map(|v| v["revenue_delta"].as_f64().unwrap_or_default())
            .sum(),
    );
    let prod_delta = round(
        products
            .iter()
            .map(|v| v["revenue_delta"].as_f64().unwrap_or_default())
            .sum(),
    );
    let entries = products.iter().filter(|x| x["is_new"] == true).count();
    let exits = products.iter().filter(|x| x["is_churned"] == true).count();
    json!({"current_period":{"start_date":start.to_string(),"end_date":end.to_string(),"revenue":cr,"orders":curr.len()},"previous_period":{"start_date":ps.to_string(),"end_date":pe.to_string(),"revenue":pr,"orders":previous.len()},"total_revenue_delta":delta,"total_revenue_growth_percent":if pr>0.{Some(round(delta/pr*100.))}else{None},"products_comparison":products,"channels_comparison":channels_json,"reconciliation":{"channels_reconciled":(chan_delta-delta).abs()<0.05,"products_items_reconciled":(prod_delta-item_delta).abs()<0.05,"total_revenue_delta":delta,"sum_channel_deltas":chan_delta,"sum_product_deltas":prod_delta,"total_items_revenue_delta":item_delta},"entries_count":entries,"exits_count":exits})
}

#[cfg(test)]
mod tests {
    use super::*;
    fn day(d: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(2026, 4, d).unwrap()
    }
    #[test]
    fn comparison_handles_empty_zero_base_channels_skus_and_isolation() {
        let cur = vec![
            Sale {
                channel: "SHOP".into(),
                revenue: 30.,
                items: vec![Item {
                    sku: "SKU-A".into(),
                    name: "Alfa".into(),
                    qty: 2.,
                    value: 30.,
                }],
            },
            Sale {
                channel: "MKT".into(),
                revenue: 10.,
                items: vec![Item {
                    sku: "SKU-B".into(),
                    name: "Beta".into(),
                    qty: 1.,
                    value: 10.,
                }],
            },
        ];
        let prev = vec![Sale {
            channel: "SHOP".into(),
            revenue: 20.,
            items: vec![Item {
                sku: "SKU-C".into(),
                name: "Gamma".into(),
                qty: 1.,
                value: 20.,
            }],
        }];
        let v = compare(&cur, &prev, day(2), day(2), day(1), day(1), &[], "");
        assert_eq!(v["total_revenue_delta"], 20.);
        assert_eq!(v["entries_count"], 2);
        assert_eq!(v["exits_count"], 1);
        assert_eq!(v["reconciliation"]["channels_reconciled"], true);
        let filtered = compare(
            &cur,
            &prev,
            day(2),
            day(2),
            day(1),
            day(1),
            &["MKT".into()],
            "beta",
        );
        assert_eq!(filtered["current_period"]["orders"], 1);
        assert_eq!(filtered["products_comparison"][0]["sku"], "SKU-B");
        let empty: Vec<Sale> = vec![];
        let zero = compare(&empty, &empty, day(2), day(2), day(1), day(1), &[], "");
        assert!(zero["total_revenue_growth_percent"].is_null());
        assert_eq!(zero["entries_count"], 0);
    }
    #[test]
    fn dates_and_channel_parser_follow_python_defaults() {
        let p = Params {
            start_date: None,
            end_date: None,
            previous_start: None,
            previous_end: None,
            comparison_type: Some("previous_period".into()),
            product_search: None,
            channel: None,
            channels: None,
        };
        let (s, e) = previous_range(&p, day(10), day(12));
        assert_eq!((s, e), (day(7), day(9)));
        assert_eq!(
            parse_channels(Some("SHOP"), Some("SHOP,MKT,all")),
            vec!["SHOP", "MKT"]
        );
    }
}
