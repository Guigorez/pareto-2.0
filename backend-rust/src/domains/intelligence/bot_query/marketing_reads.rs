use axum::{
    extract::{Query, State},
    http::HeaderMap,
    routing::get,
    Json, Router,
};
use chrono::{Datelike, Duration, NaiveDate};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use std::{collections::BTreeMap, sync::Arc};

use crate::{authorized_company_for_bot_query, ApiError, AppState};

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/bot-query/marketing/dashboard", get(dashboard))
        .route("/api/v1/bot-query/marketing/grid", get(grid))
        .route("/api/v1/bot-query/marketing/groups", get(groups))
}

#[derive(Deserialize)]
struct DashboardQuery {
    start_date: NaiveDate,
    end_date: NaiveDate,
    compare_start_date: Option<NaiveDate>,
    compare_end_date: Option<NaiveDate>,
    channel: Option<String>,
    product_sku: Option<String>,
}

#[derive(Deserialize)]
struct GridQuery {
    start_date: NaiveDate,
    end_date: NaiveDate,
    product_sku: Option<String>,
    channel: Option<String>,
    include_daily: Option<bool>,
}

#[derive(Deserialize)]
struct GroupsQuery {
    channel: Option<String>,
    status: Option<String>,
    include_items: Option<bool>,
}

fn bad(message: &str) -> ApiError {
    ApiError::BadRequest(message.into())
}
async fn bot_company(headers: &HeaderMap, state: &AppState) -> Result<i64, ApiError> {
    if headers
        .get("x-company-slug")
        .and_then(|v| v.to_str().ok())
        .is_none_or(|v| v.trim().is_empty())
    {
        return Err(bad("x-company-slug explícito é obrigatório."));
    }
    authorized_company_for_bot_query(headers, state, "GET").await
}
fn validate_period(start: NaiveDate, end: NaiveDate) -> Result<(), ApiError> {
    if start > end || (end - start).num_days() >= 366 {
        Err(bad("Período inválido ou superior a 366 dias."))
    } else {
        Ok(())
    }
}
fn clean_optional(
    value: Option<String>,
    name: &str,
    max: usize,
) -> Result<Option<String>, ApiError> {
    match value {
        None => Ok(None),
        Some(value) if value.len() > max => {
            Err(bad(&format!("{name} excede o tamanho máximo permitido.")))
        }
        Some(value) if value.trim().is_empty() => {
            Err(bad(&format!("{name} não pode estar vazio.")))
        }
        Some(value) => Ok(Some(value.trim().to_owned())),
    }
}
fn optional_sku(value: Option<String>) -> Result<Option<String>, ApiError> {
    match value {
        Some(value) if value.len() > 120 => {
            Err(bad("product_sku excede o tamanho máximo permitido."))
        }
        Some(value) if value.trim().is_empty() => Ok(None),
        Some(value) => Ok(Some(value.trim().to_owned())),
        None => Ok(None),
    }
}
fn channel(value: Option<String>) -> Result<Option<String>, ApiError> {
    let Some(value) = clean_optional(value, "channel", 80)? else {
        return Ok(None);
    };
    let clean = value
        .to_uppercase()
        .replace(" ANIMO SHOP", "")
        .replace(" ANIMO FILIAL", "");
    let canonical = if [
        "MERCADO LIVRE",
        "MERCADO_LIVRE",
        "MERCADO",
        "MERCADOLIVRE",
        "ML ADS",
        "MERCADO LIVRE ADS",
    ]
    .contains(&clean.as_str())
        || clean.starts_with("MERCADO LIVRE")
        || clean.starts_with("MERCADOLIVRE")
        || clean.starts_with("MERCADO_LIVRE")
    {
        "ML".to_owned()
    } else if ["SITE NOVO ON", "SITE NOVOON", "TRAY", "SITE"].contains(&clean.as_str()) {
        "SITE".to_owned()
    } else if clean.starts_with("TIKTOK") || clean.starts_with("TIK TOK") {
        "TIKTOK".to_owned()
    } else if clean.starts_with("SHOPEE") {
        "SHOPEE".to_owned()
    } else if clean.starts_with("MAGALU") || clean.starts_with("MAGAZINE") {
        "MAGALU".to_owned()
    } else if clean.starts_with("AMAZON") {
        "AMAZON".to_owned()
    } else {
        clean.trim().to_owned()
    };
    Ok(Some(canonical))
}

async fn dashboard(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<DashboardQuery>,
) -> Result<Json<Value>, ApiError> {
    validate_period(q.start_date, q.end_date)?;
    if q.compare_start_date.is_some() != q.compare_end_date.is_some() {
        return Err(bad(
            "compare_start_date e compare_end_date devem ser informados juntos.",
        ));
    }
    if let (Some(start), Some(end)) = (q.compare_start_date, q.compare_end_date) {
        validate_period(start, end)
            .map_err(|_| bad("Período de comparação inválido ou superior a 366 dias."))?;
    }
    let ch = channel(q.channel)?;
    let sku = optional_sku(q.product_sku)?;
    let company = bot_company(&headers, &state).await?;
    let company_kpis = crate::domains::intelligence::ads::analytics::dashboard_data(
        &state.db,
        company,
        q.start_date,
        q.end_date,
    )
    .await?;
    let (totals, by_channel, products) = grid_summary(
        &state,
        company,
        q.start_date,
        q.end_date,
        sku.as_deref(),
        ch.as_deref(),
        false,
    )
    .await?;
    let kpis = scoped_kpis(company_kpis.clone(), &totals, ch.as_deref(), sku.as_deref());
    let mut result = json!({"company_id":company,"period":{"start":q.start_date,"end":q.end_date,"inclusive":true},"channel":ch.as_deref().unwrap_or("ALL"),"sku":sku.clone(),"dashboard_kpis":kpis,"company_dashboard_kpis":{"scope":"company","total_budget":company_kpis["total_budget"],"total_spent":company_kpis["total_spent"],"budget_utilization":company_kpis["budget_utilization"],"roas":company_kpis["roas"],"tacos":company_kpis["tacos"],"acos":company_kpis["acos"],"cpa":company_kpis["cpa"],"margin_with_ads":company_kpis["margin_with_ads"],"margin_without_ads":company_kpis["margin_without_ads"],"shopee_reported_revenue":company_kpis["shopee_reported_revenue"],"total_sales_revenue":company_kpis["total_sales_revenue"],"planned_budget":company_kpis["planned_budget"],"budget_variance":company_kpis["budget_variance"],"planned_vs_realized_percent":company_kpis["planned_vs_realized_percent"],"kpi_metadata":company_kpis["kpi_metadata"]},"period_totals":totals,"by_channel":by_channel,"products_summary":products,"metrics_basis":metrics_basis(),"read_only":true});
    if let (Some(start), Some(end)) = (q.compare_start_date, q.compare_end_date) {
        let prev_dash = crate::domains::intelligence::ads::analytics::dashboard_data(
            &state.db, company, start, end,
        )
        .await?;
        let (prev_totals, _, _) = grid_summary(
            &state,
            company,
            start,
            end,
            sku.as_deref(),
            ch.as_deref(),
            false,
        )
        .await?;
        result["comparison"] = json!({"period":{"start":start,"end":end,"inclusive":true},"dashboard_kpis":scoped_kpis(prev_dash.clone(), &prev_totals, ch.as_deref(), sku.as_deref()),"company_dashboard_kpis":{"scope":"company","total_budget":prev_dash["total_budget"],"total_spent":prev_dash["total_spent"],"budget_utilization":prev_dash["budget_utilization"],"roas":prev_dash["roas"],"tacos":prev_dash["tacos"],"acos":prev_dash["acos"],"cpa":prev_dash["cpa"],"margin_with_ads":prev_dash["margin_with_ads"],"margin_without_ads":prev_dash["margin_without_ads"],"shopee_reported_revenue":prev_dash["shopee_reported_revenue"],"total_sales_revenue":prev_dash["total_sales_revenue"],"planned_budget":prev_dash["planned_budget"],"budget_variance":prev_dash["budget_variance"],"planned_vs_realized_percent":prev_dash["planned_vs_realized_percent"],"kpi_metadata":prev_dash["kpi_metadata"]},"period_totals":prev_totals,"variations_percent":variations(&totals, &prev_totals)});
    }
    Ok(Json(result))
}

async fn grid(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<GridQuery>,
) -> Result<Json<Value>, ApiError> {
    validate_period(q.start_date, q.end_date)?;
    let ch = channel(q.channel)?;
    let sku = optional_sku(q.product_sku)?;
    let company = bot_company(&headers, &state).await?;
    let (totals, by_channel, products, rows) = grid_data(
        &state,
        company,
        q.start_date,
        q.end_date,
        sku.as_deref(),
        ch.as_deref(),
        q.include_daily.unwrap_or(true),
    )
    .await?;
    let count = rows.len();
    Ok(Json(
        json!({"company_id":company,"period":{"start":q.start_date,"end":q.end_date,"inclusive":true},"channel":ch.as_deref().unwrap_or("ALL"),"sku":sku,"totals":totals,"by_channel":by_channel,"products_summary":products,"rows":rows,"count":count,"read_only":true}),
    ))
}

async fn groups(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<GroupsQuery>,
) -> Result<Json<Value>, ApiError> {
    let ch = channel(q.channel)?;
    let status = match q.status {
        Some(value) if value.len() > 32 => {
            return Err(bad("status excede o tamanho máximo permitido."))
        }
        Some(value) if value.trim().is_empty() => None,
        Some(value) => Some(value.trim().to_owned()),
        None => None,
    };
    let company = bot_company(&headers, &state).await?;
    let rows = sqlx::query("SELECT to_jsonb(g) AS item FROM ads_product_groups g WHERE company_id=$1 AND ($2::text IS NULL OR upper(channel)=upper($2)) AND ($3::text IS NULL OR status=$3) ORDER BY name")
        .bind(company).bind(ch.as_deref()).bind(status.as_deref()).fetch_all(&state.db).await.map_err(|_| ApiError::Internal)?;
    let include_items = q.include_items.unwrap_or(true);
    let mut output = Vec::with_capacity(rows.len());
    for row in rows {
        let mut item: Value = row.try_get("item").map_err(|_| ApiError::Internal)?;
        if include_items {
            let id = item
                .get("id")
                .and_then(Value::as_i64)
                .ok_or(ApiError::Internal)?;
            let items = sqlx::query("SELECT to_jsonb(i) AS item FROM ads_product_group_items i WHERE company_id=$1 AND group_id=$2 ORDER BY is_primary DESC,product_sku")
                .bind(company).bind(id).fetch_all(&state.db).await.map_err(|_| ApiError::Internal)?;
            item["items"] = Value::Array(
                items
                    .into_iter()
                    .map(|r| r.try_get("item").unwrap_or(Value::Null))
                    .collect(),
            );
        } else {
            item["items"] = json!([]);
        }
        output.push(item);
    }
    let count = output.len();
    Ok(Json(
        json!({"company_id":company,"groups":output,"count":count,"read_only":true}),
    ))
}

async fn grid_data(
    state: &AppState,
    company: i64,
    start: NaiveDate,
    end: NaiveDate,
    sku: Option<&str>,
    channel: Option<&str>,
    include_daily: bool,
) -> Result<(Value, Vec<Value>, Vec<Value>, Vec<Value>), ApiError> {
    let mut rows = Vec::new();
    let first = start - Duration::days(start.weekday().num_days_from_monday() as i64);
    let last = end - Duration::days(end.weekday().num_days_from_monday() as i64);
    let weeks = sqlx::query_scalar::<_, NaiveDate>("SELECT DISTINCT date_trunc('week',spend_date::timestamp)::date FROM ad_spend WHERE company_id=$1 AND spend_date BETWEEN $2 AND $3 ORDER BY 1")
        .bind(company).bind(first).bind(last + Duration::days(6)).fetch_all(&state.db).await.map_err(|_| ApiError::Internal)?;
    for week in weeks {
        rows.extend(
            crate::domains::intelligence::ads::weekly::build_grid(&state.db, company, week, sku)
                .await
                .map_err(|_| ApiError::Internal)?,
        );
    }
    rows.retain(|row| {
        channel.is_none_or(|ch| row["marketplace"].as_str().is_some_and(|m| m == ch))
    });
    let mut totals = empty_bucket();
    let mut channels: BTreeMap<String, Value> = BTreeMap::new();
    let mut products: BTreeMap<String, Value> = BTreeMap::new();
    let mut serialized = Vec::new();
    for mut row in rows {
        let days = row["days"].as_array().cloned().unwrap_or_default();
        let filtered: Vec<Value> = days
            .into_iter()
            .filter(|day| {
                day["date"].as_str().is_some_and(|d| {
                    d >= start.to_string().as_str() && d <= end.to_string().as_str()
                })
            })
            .collect();
        if filtered.is_empty() {
            continue;
        }
        let mut bucket = empty_bucket();
        for day in &filtered {
            add_day(&mut bucket, day);
        }
        if ![
            "budget",
            "spend",
            "pareto_ads_revenue",
            "platform_ads_revenue",
            "total_sales_revenue",
            "orders_with_ads",
            "total_orders",
            "impressions",
            "clicks",
        ]
        .iter()
        .any(|key| bucket[*key].as_f64().unwrap_or(0.0) > 0.0)
        {
            continue;
        }
        finalize(&mut bucket);
        merge(&mut totals, &bucket);
        let market = row["marketplace"].as_str().unwrap_or("GLOBAL").to_owned();
        let channel_bucket = channels.entry(market.clone()).or_insert_with(empty_bucket);
        add_bucket(channel_bucket, &bucket);
        channel_bucket["channel"] = json!(market);
        channel_bucket["products_count"] =
            json!(channel_bucket["products_count"].as_u64().unwrap_or(0) + 1);
        let product_sku = row["product_sku"].as_str().unwrap_or("").to_owned();
        let product = products.entry(product_sku.clone()).or_insert_with(|| {
            let mut b = empty_bucket();
            b["product_sku"] = json!(product_sku);
            b["product_name"] = row["product_name"].clone();
            b["member_skus"] = row["member_skus"].clone();
            b["marketplaces"] = json!([]);
            b
        });
        add_bucket(product, &bucket);
        if let Some(markets) = product["marketplaces"].as_array_mut() {
            if !markets.iter().any(|v| v == &json!(market)) {
                markets.push(json!(market));
            }
        }
        row["period_budget"] = bucket["budget"].clone();
        row["period_spent"] = bucket["spend"].clone();
        row["period_pareto_revenue"] = bucket["pareto_ads_revenue"].clone();
        row["period_platform_revenue"] = bucket["platform_ads_revenue"].clone();
        row["period_total_sales_revenue"] = bucket["total_sales_revenue"].clone();
        row["period_orders_with_ads"] = bucket["orders_with_ads"].clone();
        row["period_total_orders"] = bucket["total_orders"].clone();
        row["period_acos"] = bucket["acos"].clone();
        row["period_tacos"] = bucket["tacos"].clone();
        row["days"] = if include_daily {
            json!(filtered)
        } else {
            json!([])
        };
        serialized.push(row);
    }
    finalize(&mut totals);
    for item in channels.values_mut() {
        finalize(item);
        item.as_object_mut()
            .expect("channel bucket")
            .remove("total_items");
    }
    for item in products.values_mut() {
        finalize(item);
        item.as_object_mut()
            .expect("product bucket")
            .remove("total_items");
    }
    let channels = channels.into_values().collect();
    let mut products: Vec<Value> = products.into_values().collect();
    products.sort_by(|a, b| {
        b["spend"]
            .as_f64()
            .unwrap_or(0.0)
            .total_cmp(&a["spend"].as_f64().unwrap_or(0.0))
    });
    Ok((totals, channels, products, serialized))
}

async fn grid_summary(
    state: &AppState,
    company: i64,
    start: NaiveDate,
    end: NaiveDate,
    sku: Option<&str>,
    channel: Option<&str>,
    include_daily: bool,
) -> Result<(Value, Vec<Value>, Vec<Value>), ApiError> {
    let (t, c, p, _) = grid_data(state, company, start, end, sku, channel, include_daily).await?;
    Ok((t, c, p))
}
fn empty_bucket() -> Value {
    json!({"budget":0.0,"spend":0.0,"pareto_ads_revenue":0.0,"platform_ads_revenue":0.0,"total_sales_revenue":0.0,"orders_with_ads":0,"total_orders":0,"total_items":0,"impressions":0,"clicks":0,"items_sold":0,"add_to_cart":0})
}
fn add_day(bucket: &mut Value, day: &Value) {
    for (dst, src) in [
        ("budget", "budget"),
        ("spend", "spent"),
        ("total_sales_revenue", "total_sales_revenue"),
        ("orders_with_ads", "orders_with_ads"),
        ("total_orders", "total_orders"),
        ("total_items", "total_items"),
        ("impressions", "impressions"),
        ("clicks", "clicks"),
        ("items_sold", "items_sold"),
        ("add_to_cart", "add_to_cart"),
    ] {
        let v = day[src].as_f64().unwrap_or(0.0);
        bucket[dst] = json!(bucket[dst].as_f64().unwrap_or(0.0) + v);
    }
    let platform_revenue: f64 = day["sources"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|source| source["revenue"].as_f64().unwrap_or(0.0))
        .sum();
    bucket["platform_ads_revenue"] =
        json!(bucket["platform_ads_revenue"].as_f64().unwrap_or(0.0) + platform_revenue);
    bucket["pareto_ads_revenue"] = json!(
        bucket["pareto_ads_revenue"].as_f64().unwrap_or(0.0)
            + day["revenue"].as_f64().unwrap_or(0.0)
    );
}
fn merge(dst: &mut Value, src: &Value) {
    add_bucket(dst, src);
}
fn add_bucket(dst: &mut Value, src: &Value) {
    for key in [
        "budget",
        "spend",
        "pareto_ads_revenue",
        "platform_ads_revenue",
        "total_sales_revenue",
        "orders_with_ads",
        "total_orders",
        "total_items",
        "impressions",
        "clicks",
        "items_sold",
        "add_to_cart",
    ] {
        dst[key] = json!(dst[key].as_f64().unwrap_or(0.0) + src[key].as_f64().unwrap_or(0.0));
    }
}
fn finalize(b: &mut Value) {
    for key in [
        "budget",
        "spend",
        "pareto_ads_revenue",
        "platform_ads_revenue",
        "total_sales_revenue",
    ] {
        b[key] = json!((b[key].as_f64().unwrap_or(0.0) * 100.0).round_ties_even() / 100.0);
    }
    for key in [
        "orders_with_ads",
        "total_orders",
        "total_items",
        "impressions",
        "clicks",
        "items_sold",
        "add_to_cart",
    ] {
        b[key] = json!(b[key].as_f64().unwrap_or(0.0) as i64);
    }
    b["platform_orders_with_ads"] = b["orders_with_ads"].clone();
    b["erp_orders_count"] = b["total_orders"].clone();
    let spend = b["spend"].as_f64().unwrap_or(0.0);
    let rev = b["pareto_ads_revenue"].as_f64().unwrap_or(0.0);
    let platform = b["platform_ads_revenue"].as_f64().unwrap_or(0.0);
    let sales = b["total_sales_revenue"].as_f64().unwrap_or(0.0);
    b["acos"] = if rev > 0.0 {
        json!((spend / rev * 100.0 * 10.0).round_ties_even() / 10.0)
    } else {
        Value::Null
    };
    b["platform_acos"] = if platform > 0.0 {
        json!((spend / platform * 100.0 * 10.0).round_ties_even() / 10.0)
    } else {
        Value::Null
    };
    b["tacos"] = if sales > 0.0 {
        json!((spend / sales * 100.0 * 10.0).round_ties_even() / 10.0)
    } else {
        Value::Null
    };
    b["roas"] = if spend > 0.0 && rev > 0.0 {
        json!((rev / spend * 100.0).round_ties_even() / 100.0)
    } else {
        Value::Null
    };
}
fn scoped_kpis(company: Value, totals: &Value, channel: Option<&str>, sku: Option<&str>) -> Value {
    if channel.is_none() && sku.is_none() {
        let mut v = company;
        if let Some(o) = v.as_object_mut() {
            o.insert("scope".into(), json!("company"));
        }
        return v;
    }
    let spend = totals["spend"].as_f64().unwrap_or(0.0);
    let budget = totals["budget"].as_f64().unwrap_or(0.0);
    let orders = totals["orders_with_ads"].as_i64().unwrap_or(0);
    json!({"scope":"filtered","filtered_by":{"channel":channel,"product_sku":sku},"total_budget":budget,"total_spent":spend,"budget_utilization":if budget>0.0 {(spend/budget*100.0*10.0).round_ties_even()/10.0} else {0.0},"roas":totals["roas"],"acos":totals["acos"],"platform_acos":totals["platform_acos"],"tacos":totals["tacos"],"cpa":if orders>0 {json!((spend/orders as f64*100.0).round_ties_even()/100.0)} else {Value::Null},"pareto_ads_revenue":totals["pareto_ads_revenue"],"platform_ads_revenue":totals["platform_ads_revenue"],"shopee_reported_revenue":totals["platform_ads_revenue"],"total_sales_revenue":totals["total_sales_revenue"],"orders_with_ads":orders,"platform_orders_with_ads":orders,"total_orders":totals["total_orders"],"erp_orders_count":totals["total_orders"],"kpi_metadata":{"scope":"filtered","source":"marketing_grid_totals","channel":channel,"product_sku":sku}})
}
fn variations(current: &Value, previous: &Value) -> Value {
    let variation = |key: &str| {
        let c = current[key].as_f64().unwrap_or(0.0);
        let p = previous[key].as_f64().unwrap_or(0.0);
        if p > 0.0 {
            json!(((c - p) / p * 100.0 * 10.0).round_ties_even() / 10.0)
        } else if c > 0.0 {
            json!(100.0)
        } else {
            Value::Null
        }
    };
    json!({"spend":variation("spend"),"pareto_ads_revenue":variation("pareto_ads_revenue"),"orders_with_ads":variation("orders_with_ads"),"acos":if current["acos"].is_null()||previous["acos"].is_null(){Value::Null}else{variation("acos")},"tacos":if current["tacos"].is_null()||previous["tacos"].is_null(){Value::Null}else{variation("tacos")}})
}
fn metrics_basis() -> Value {
    json!({"acos":"spend / pareto_ads_revenue * 100 (platform-reported Ads revenue when > 0, falling back to ERP item-proportional or order-proportional allocation; matches /marketing UI)","platform_acos":"spend / platform_ads_revenue * 100 (GMV/revenue reported by the ad platform)","tacos":"spend / total_sales_revenue * 100 (ERP order total_value including freight allocated proportionally across items for the scope; matches pareto_query channel totals)","orders_with_ads":"Alias for platform_orders_with_ads: ad-attributed conversions reported by marketplace Ads spreadsheets/APIs","total_orders":"Alias for erp_orders_count: distinct valid ERP orders in Sale for the filtered SKU(s)/channel; platform conversions can exceed ERP day orders due to attribution windows or multi-item carts"})
}
