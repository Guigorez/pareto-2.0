use axum::{
    extract::{Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Json, Router,
};
use chrono::{Datelike, Duration, NaiveDate};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sqlx::{PgPool, Postgres, Row, Transaction};
use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};
use std::sync::Arc;

use crate::{authenticate, authorized_actor, AppState};

type ApiResult = Result<Response, Response>;

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/ads/spend/weekly-grid", get(weekly_grid))
        .route(
            "/api/v1/ads/spend/weekly-grid/range",
            get(weekly_grid_range),
        )
        .route(
            "/api/v1/ads/spend/weekly",
            axum::routing::post(upsert_weekly).delete(delete_weekly),
        )
}

fn fail(status: StatusCode, detail: impl Into<String>) -> Response {
    (status, Json(json!({"detail":detail.into()}))).into_response()
}
fn internal() -> Response {
    fail(StatusCode::INTERNAL_SERVER_ERROR, "internal server error")
}
fn db<T>(result: Result<T, sqlx::Error>) -> Result<T, Response> {
    result.map_err(|error| {
        tracing::error!(%error, "failed to query weekly Ads");
        internal()
    })
}
fn round(value: f64, digits: i32) -> f64 {
    format!("{value:.precision$}", precision = digits as usize)
        .parse()
        .unwrap_or(value)
}

pub(super) async fn context(
    headers: &HeaderMap,
    state: &AppState,
    manage: bool,
) -> Result<(i64, String), Response> {
    let actor = authorized_actor(headers, state)
        .await
        .map_err(IntoResponse::into_response)?;
    if manage && !actor.is_superuser {
        let subject = authenticate(headers, state)
            .await
            .map_err(IntoResponse::into_response)?;
        super::super::super::supply::require_explicit_capability(
            &state.db,
            actor.company_id,
            &subject,
            "marketing.ads_spend_manage",
        )
        .await
        .map_err(|response| {
            if response.status() == StatusCode::FORBIDDEN {
                fail(
                    StatusCode::FORBIDDEN,
                    "Permissão necessária: marketing.ads_spend_manage.",
                )
            } else {
                response
            }
        })?;
    }
    Ok((actor.company_id, actor.user_id))
}

#[derive(Deserialize)]
struct WeekParams {
    week_start_date: String,
    product_sku: Option<String>,
}
#[derive(Deserialize)]
struct RangeParams {
    start_date: NaiveDate,
    end_date: NaiveDate,
    product_sku: Option<String>,
}

fn parse_week(value: &str) -> Result<NaiveDate, Response> {
    NaiveDate::parse_from_str(value, "%Y-%m-%d")
        .ok()
        .filter(|date| (1..=9999).contains(&date.year()) && date.to_string() == value)
        .ok_or_else(|| fail(StatusCode::BAD_REQUEST, "Data inválida. Use YYYY-MM-DD"))
}

async fn weekly_grid(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(params): Query<WeekParams>,
) -> ApiResult {
    let (company, _) = context(&headers, &state, false).await?;
    let week = parse_week(&params.week_start_date)?;
    let rows = build_grid(&state.db, company, week, params.product_sku.as_deref()).await?;
    Ok(Json(Value::Array(rows)).into_response())
}

async fn weekly_grid_range(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(params): Query<RangeParams>,
) -> ApiResult {
    let (company, _) = context(&headers, &state, false).await?;
    if !(1..=9999).contains(&params.start_date.year())
        || !(1..=9999).contains(&params.end_date.year())
    {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "Data inválida. Use YYYY-MM-DD",
        ));
    }
    if params.start_date > params.end_date {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "start_date deve ser anterior a end_date",
        ));
    }
    let first = params.start_date
        - Duration::days(params.start_date.weekday().num_days_from_monday() as i64);
    let last =
        params.end_date - Duration::days(params.end_date.weekday().num_days_from_monday() as i64);
    let mut out = Vec::new();
    let weeks = db(sqlx::query_scalar::<_, NaiveDate>(
        "SELECT DISTINCT date_trunc('week',spend_date::timestamp)::date AS week
         FROM ad_spend WHERE company_id=$1 AND spend_date BETWEEN $2 AND $3 ORDER BY week",
    )
    .bind(company)
    .bind(first)
    .bind(last + Duration::days(6))
    .fetch_all(&state.db)
    .await)?;
    for week in weeks {
        out.extend(build_grid(&state.db, company, week, params.product_sku.as_deref()).await?);
    }
    Ok(Json(Value::Array(out)).into_response())
}

#[derive(Clone)]
struct Spend {
    sku: String,
    channel: String,
    day: NaiveDate,
    marketplace: Option<String>,
    group_id: Option<i64>,
    category: String,
    budget: f64,
    spent: f64,
    orders_ads: i64,
    total_orders: i64,
    impressions: i64,
    clicks: i64,
    revenue: f64,
    items_sold: i64,
    add_to_cart: i64,
}
#[derive(Clone, Default)]
struct Group {
    id: i64,
    code: String,
    name: String,
    members: Vec<String>,
    primary: Option<String>,
    explicit_primary: bool,
}
#[derive(Clone, Default)]
struct DaySpend {
    budget: f64,
    spent: f64,
    orders_ads: i64,
    total_orders: i64,
    impressions: i64,
    clicks: i64,
    revenue: f64,
    items_sold: i64,
    add_to_cart: i64,
}
#[derive(Clone, Default)]
struct SalesDay {
    orders: HashSet<i64>,
    items: i64,
    revenue: f64,
}

fn normalized(raw: Option<&str>) -> Option<String> {
    let clean = raw?
        .trim()
        .to_uppercase()
        .replace(" ANIMO SHOP", "")
        .replace(" ANIMO FILIAL", "")
        .trim()
        .to_owned();
    if clean.is_empty() {
        return None;
    }
    if [
        "MERCADO LIVRE",
        "MERCADO_LIVRE",
        "MERCADO",
        "MERCADOLIVRE",
        "ML ADS",
        "MERCADO LIVRE ADS",
        "SITE NOVO ON",
        "SITE NOVOON",
        "TRAY",
        "SITE",
    ]
    .contains(&clean.as_str())
        || clean.starts_with("MERCADO LIVRE")
        || clean.starts_with("MERCADOLIVRE")
        || clean.starts_with("MERCADO_LIVRE")
    {
        return Some(
            if clean.starts_with("SITE") || clean == "TRAY" {
                "SITE"
            } else {
                "ML"
            }
            .into(),
        );
    }
    for (prefix, canonical) in [
        ("TIKTOK", "TIKTOK"),
        ("TIK TOK", "TIKTOK"),
        ("SHOPEE", "SHOPEE"),
        ("MAGALU", "MAGALU"),
        ("MAGAZINE", "MAGALU"),
        ("AMAZON", "AMAZON"),
    ] {
        if clean.starts_with(prefix) {
            return Some(canonical.into());
        }
    }
    Some(clean)
}
fn valid_sale(status: &str) -> bool {
    let s = status.trim().to_uppercase();
    ![
        "REFUNDED",
        "REEMBOLSADO",
        "REEMBOLSADA",
        "CANCELED",
        "CANCELLED",
        "CANCELADO",
        "CANCELADA",
        "RETURNED",
        "DEVOLVIDO",
        "DEVOLVIDA",
        "ESTORNADO",
        "ESTORNADA",
        "NOTFOUND",
        "TO_CONFIRM",
    ]
    .contains(&s.as_str())
        && !["CANCEL", "REFUND", "REEMBOLS", "RETURN", "DEVOLV", "ESTORN"]
            .iter()
            .any(|token| s.contains(token))
}
fn estimate_ads_revenue(
    revenue: f64,
    orders: i64,
    ads_orders: i64,
    items: i64,
    ads_items: i64,
) -> f64 {
    if revenue <= 0.0 {
        return 0.0;
    }
    if ads_items > 0 && items > 0 {
        round(revenue * ads_items.min(items) as f64 / items as f64, 2)
    } else if ads_orders > 0 && orders > 0 {
        round(revenue * ads_orders.min(orders) as f64 / orders as f64, 2)
    } else {
        0.0
    }
}

#[derive(Clone, Copy)]
struct AdsAttributionInput {
    reported_revenue: f64,
    erp_revenue: f64,
    erp_orders: i64,
    ads_orders: i64,
    erp_items: i64,
    ads_items: i64,
}

fn day_ads_revenue(input: &AdsAttributionInput) -> (f64, bool) {
    if input.reported_revenue > 0.0 {
        (round(input.reported_revenue, 2), false)
    } else {
        (
            estimate_ads_revenue(
                input.erp_revenue,
                input.erp_orders,
                input.ads_orders,
                input.erp_items,
                input.ads_items,
            ),
            true,
        )
    }
}

fn percent(numerator: f64, denominator: f64) -> Option<f64> {
    (denominator > 0.0).then(|| round(numerator / denominator * 100.0, 1))
}

fn compute_ads_attribution(days: &[AdsAttributionInput]) -> (Vec<f64>, f64) {
    let mut per_day = Vec::with_capacity(days.len());
    let mut fallback_ads = 0.0;
    let mut fallback_revenue = 0.0;
    let mut fallback_orders = 0i64;
    let mut fallback_ads_orders = 0i64;
    let mut fallback_matched = 0i64;
    for input in days {
        let (ads_rev, used_fallback) = day_ads_revenue(input);
        per_day.push(ads_rev);
        if used_fallback {
            fallback_ads += ads_rev;
            fallback_revenue += input.erp_revenue;
            fallback_orders += input.erp_orders;
            fallback_ads_orders += input.ads_orders;
            if input.erp_revenue > 0.0 && input.erp_orders > 0 && input.ads_orders > 0 {
                fallback_matched += input.ads_orders.min(input.erp_orders);
            }
        }
    }
    let effective = fallback_ads_orders.min(fallback_orders);
    let spillover = if effective > fallback_matched
        && fallback_orders > fallback_matched
        && fallback_revenue > fallback_ads
    {
        (fallback_revenue - fallback_ads)
            * ((effective - fallback_matched) as f64
                / (fallback_orders - fallback_matched) as f64)
    } else {
        0.0
    };
    let total = round(per_day.iter().sum::<f64>() + spillover, 2);
    (per_day, total)
}

pub(crate) async fn build_grid(
    pool: &PgPool,
    company: i64,
    week: NaiveDate,
    product_sku: Option<&str>,
) -> Result<Vec<Value>, Response> {
    let end = week + Duration::days(6);
    let rows = db(sqlx::query("SELECT product_sku,channel,spend_date,marketplace,ads_group_id::bigint,ads_category,budget::float8,spent::float8,orders_with_ads::bigint,total_orders::bigint,impressions::bigint,clicks::bigint,revenue::float8,items_sold::bigint,coalesce(add_to_cart,0)::bigint AS add_to_cart FROM ad_spend WHERE company_id=$1 AND spend_date BETWEEN $2 AND $3 ORDER BY id")
        .bind(company).bind(week).bind(end).fetch_all(pool).await)?;
    if rows.is_empty() {
        return Ok(vec![]);
    }
    let spends: Vec<Spend> = rows
        .iter()
        .map(|r| {
            Ok(Spend {
                sku: r.try_get("product_sku").map_err(|_| internal())?,
                channel: r.try_get("channel").map_err(|_| internal())?,
                day: r.try_get("spend_date").map_err(|_| internal())?,
                marketplace: r.try_get("marketplace").map_err(|_| internal())?,
                group_id: r.try_get("ads_group_id").map_err(|_| internal())?,
                category: r
                    .try_get::<Option<String>, _>("ads_category")
                    .map_err(|_| internal())?
                    .unwrap_or_else(|| "DIARIO".into()),
                budget: r.try_get("budget").map_err(|_| internal())?,
                spent: r.try_get("spent").map_err(|_| internal())?,
                orders_ads: r.try_get("orders_with_ads").map_err(|_| internal())?,
                total_orders: r.try_get("total_orders").map_err(|_| internal())?,
                impressions: r.try_get("impressions").map_err(|_| internal())?,
                clicks: r.try_get("clicks").map_err(|_| internal())?,
                revenue: r.try_get("revenue").map_err(|_| internal())?,
                items_sold: r.try_get("items_sold").map_err(|_| internal())?,
                add_to_cart: r.try_get("add_to_cart").map_err(|_| internal())?,
            })
        })
        .collect::<Result<_, Response>>()?;
    let group_rows = db(sqlx::query("SELECT g.id::bigint,g.code,g.name,i.product_sku,i.is_primary FROM ads_product_groups g LEFT JOIN ads_product_group_items i ON i.group_id=g.id AND i.company_id=g.company_id WHERE g.company_id=$1 ORDER BY g.id,i.id")
        .bind(company).fetch_all(pool).await)?;
    let mut groups: HashMap<i64, Group> = HashMap::new();
    let mut memberships: HashMap<String, Vec<i64>> = HashMap::new();
    for r in group_rows {
        let id: i64 = r.try_get("id").map_err(|_| internal())?;
        let g = groups.entry(id).or_insert_with(|| Group {
            id,
            code: r.try_get("code").unwrap_or_default(),
            name: r.try_get("name").unwrap_or_default(),
            ..Group::default()
        });
        if let Some(sku) = r
            .try_get::<Option<String>, _>("product_sku")
            .map_err(|_| internal())?
        {
            let sku = sku.trim().to_owned();
            if !sku.is_empty() {
                g.members.push(sku.clone());
                memberships.entry(sku).or_default().push(id);
            }
            if r.try_get::<Option<bool>, _>("is_primary")
                .map_err(|_| internal())?
                .unwrap_or(false)
            {
                g.primary = Some(
                    r.try_get::<Option<String>, _>("product_sku")
                        .map_err(|_| internal())?
                        .unwrap_or_default()
                        .trim()
                        .to_owned(),
                );
                g.explicit_primary = true;
            } else if g.primary.is_none() {
                g.primary = Some(
                    r.try_get::<Option<String>, _>("product_sku")
                        .map_err(|_| internal())?
                        .unwrap_or_default()
                        .trim()
                        .to_owned(),
                );
            }
        }
    }
    for g in groups.values_mut() {
        g.members.sort();
        g.members.dedup();
    }
    let mut grouped: BTreeMap<(String, String), Vec<Spend>> = BTreeMap::new();
    let campaign_ids: HashSet<i64> = spends
        .iter()
        .filter(|row| row.category == "CAMPANHA")
        .filter_map(|row| row.group_id)
        .collect();
    let mut row_meta: HashMap<
        (String, String),
        (
            Option<i64>,
            Option<String>,
            String,
            Vec<String>,
            String,
            Option<String>,
        ),
    > = HashMap::new();
    for s in spends {
        let sku = s.sku.trim().to_owned();
        let product_group = memberships
            .get(&sku)
            .into_iter()
            .flatten()
            .filter_map(|id| groups.get(id))
            .filter(|g| {
                !g.code.starts_with("CAMP-")
                    && (!campaign_ids.contains(&g.id) || g.explicit_primary)
            })
            .min_by_key(|g| (!g.explicit_primary, g.id))
            .cloned();
        let effective = s
            .group_id
            .filter(|id| groups.contains_key(id))
            .or_else(|| product_group.as_ref().map(|group| group.id));
        let explicit = effective
            .and_then(|id| groups.get(&id))
            .filter(|g| s.category != "CAMPANHA" && !g.code.starts_with("CAMP-"));
        let p = explicit.cloned().or(product_group);
        let members = p
            .as_ref()
            .map(|g| g.members.clone())
            .filter(|m| !m.is_empty())
            .unwrap_or_else(|| vec![sku.clone()]);
        let mkt = normalized(s.marketplace.as_deref())
            .or_else(|| normalized(Some(&s.channel)))
            .unwrap_or_else(|| "GLOBAL".into());
        let key = (
            p.as_ref()
                .map(|g| format!("g:{}", g.id))
                .unwrap_or_else(|| format!("s:{sku}")),
            mkt.clone(),
        );
        let primary = p
            .as_ref()
            .and_then(|g| g.primary.clone())
            .filter(|v| !v.is_empty())
            .unwrap_or_else(|| sku.clone());
        let meta = row_meta.entry(key.clone()).or_insert((
            p.as_ref().map(|g| g.id).or(effective),
            p.as_ref().map(|g| g.code.clone()),
            primary,
            members.clone(),
            s.category.clone(),
            p.as_ref()
                .map(|g| g.name.clone())
                .filter(|name| !name.is_empty()),
        ));
        if meta.4 != s.category {
            meta.4 = "UNIFICADO".into();
        }
        let mut ms = meta.3.clone();
        ms.extend(members);
        ms.sort();
        ms.dedup();
        meta.3 = ms;
        grouped.entry(key).or_default().push(s);
    }
    let target = product_sku.map(str::trim).filter(|s| !s.is_empty());
    if let Some(t) = target {
        grouped.retain(|k, _| row_meta.get(k).is_some_and(|m| m.3.iter().any(|s| s == t)));
    }
    let all_skus: BTreeSet<String> = grouped
        .keys()
        .flat_map(|key| row_meta[key].3.iter().cloned())
        .collect();
    if all_skus.is_empty() {
        return Ok(Vec::new());
    }
    let skus: Vec<_> = all_skus.iter().cloned().collect();
    let inventory_rows=db(sqlx::query("SELECT btrim(sku) sku,material_id::bigint,product_name FROM inventory WHERE company_id=$1 AND btrim(sku)=ANY($2)").bind(company).bind(&skus).fetch_all(pool).await)?;
    let mut material_to_sku = HashMap::new();
    let mut names = HashMap::new();
    for r in inventory_rows {
        let sku: String = r.try_get("sku").map_err(|_| internal())?;
        if let Some(id) = r
            .try_get::<Option<i64>, _>("material_id")
            .map_err(|_| internal())?
        {
            material_to_sku.insert(id.to_string(), sku.clone());
        }
        if let Some(n) = r
            .try_get::<Option<String>, _>("product_name")
            .map_err(|_| internal())?
        {
            names.entry(sku).or_insert(n);
        }
    }
    let name_rows=db(sqlx::query("SELECT DISTINCT ON (btrim(code)) btrim(code) AS sku,name FROM sale_items WHERE company_id=$1 AND btrim(code)=ANY($2) AND name<>'' ORDER BY btrim(code),id DESC").bind(company).bind(&skus).fetch_all(pool).await)?;
    for row in name_rows {
        names.insert(db(row.try_get("sku"))?, db(row.try_get("name"))?);
    }
    let sale_rows=db(sqlx::query("SELECT id::bigint,issue_date,channel,status,total_value::float8,items::text FROM sales WHERE company_id=$1 AND issue_date BETWEEN $2 AND $3 ORDER BY id").bind(company).bind(week).bind(end).fetch_all(pool).await)?;
    let sale_ids = sale_rows
        .iter()
        .map(|r| db(r.try_get("id")))
        .collect::<Result<Vec<i64>, _>>()?;
    let normalized_items=db(sqlx::query("SELECT sale_id::bigint,code,coalesce(quantity,0)::float8 AS quantity,coalesce(price,0)::float8 AS price FROM sale_items WHERE company_id=$1 AND sale_id=ANY($2) ORDER BY id").bind(company).bind(&sale_ids).fetch_all(pool).await)?;
    let mut items_by_sale: HashMap<i64, Vec<(String, f64, f64)>> = HashMap::new();
    for r in normalized_items {
        let sid: i64 = r.try_get("sale_id").map_err(|_| internal())?;
        let code = r
            .try_get::<Option<String>, _>("code")
            .map_err(|_| internal())?
            .unwrap_or_default()
            .trim()
            .to_owned();
        let qty: f64 = db(r.try_get("quantity"))?;
        let price: f64 = db(r.try_get("price"))?;
        let qty = if qty == 0.0 { 1.0 } else { qty };
        items_by_sale
            .entry(sid)
            .or_default()
            .push((code, qty, qty * price));
    }
    let mut sales_map: HashMap<(String, String), HashMap<NaiveDate, SalesDay>> = HashMap::new();
    for r in sale_rows {
        let id: i64 = r.try_get("id").map_err(|_| internal())?;
        let day: NaiveDate = r.try_get("issue_date").map_err(|_| internal())?;
        let channel: String = r.try_get("channel").map_err(|_| internal())?;
        let status: String = r.try_get("status").map_err(|_| internal())?;
        if !valid_sale(&status) {
            continue;
        }
        let total: f64 = r.try_get("total_value").map_err(|_| internal())?;
        let items = if let Some(items) = items_by_sale.remove(&id) {
            items
        } else {
            let raw = r
                .try_get::<Option<String>, _>("items")
                .map_err(|_| internal())?
                .unwrap_or_else(|| "[]".into());
            serde_json::from_str::<Vec<Value>>(&raw)
                .unwrap_or_default()
                .into_iter()
                .map(|v| {
                    let code = match v.get("code") {
                        Some(Value::String(code)) => code.trim().to_owned(),
                        Some(Value::Number(code)) => code.to_string(),
                        _ => String::new(),
                    };
                    let number = |field| {
                        v.get(field)
                            .and_then(|value| {
                                value.as_f64().or_else(|| value.as_str()?.parse().ok())
                            })
                            .unwrap_or(0.0)
                    };
                    let qty = number("quantity");
                    let qty = if qty == 0.0 { 1.0 } else { qty };
                    let raw = number("total");
                    (
                        code,
                        qty,
                        if raw == 0.0 {
                            number("price") * qty
                        } else {
                            raw
                        },
                    )
                })
                .collect()
        };
        let raw_sum: f64 = items.iter().map(|i| i.2).sum();
        let market = normalized(Some(&channel)).unwrap_or_else(|| "GLOBAL".into());
        let mut matched = HashSet::new();
        for (code, qty, raw) in items {
            let sku = if all_skus.contains(&code) {
                Some(code.clone())
            } else {
                material_to_sku.get(&code).cloned()
            };
            let Some(sku) = sku else { continue };
            let rev = if raw_sum > 0.0 && total > 0.0 {
                total * (raw / raw_sum)
            } else {
                raw
            };
            let day_data = sales_map
                .entry((sku.clone(), market.clone()))
                .or_default()
                .entry(day)
                .or_default();
            day_data.items += qty as i64;
            day_data.revenue += rev;
            matched.insert(sku);
        }
        for sku in matched {
            sales_map
                .entry((sku, market.clone()))
                .or_default()
                .entry(day)
                .or_default()
                .orders
                .insert(id);
        }
    }
    let week_period = 283
        + (end - NaiveDate::from_ymd_opt(2025, 10, 22).unwrap())
            .num_days()
            .div_euclid(7) as i32;
    let goal = db(sqlx::query_scalar::<_, i64>(
        "SELECT id::bigint FROM smart_goals WHERE company_id=$1 AND year=$2 AND month=$3 ORDER BY id DESC LIMIT 1",
    )
    .bind(company)
    .bind(end.year())
    .bind(end.month() as i32)
    .fetch_optional(pool)
    .await)?;
    let goal = if goal.is_some() {
        goal
    } else {
        let prev = if end.month() == 1 {
            (end.year() - 1, 12)
        } else {
            (end.year(), end.month() as i32 - 1)
        };
        db(sqlx::query_scalar::<_, i64>(
            "SELECT id::bigint FROM smart_goals WHERE company_id=$1 AND year=$2 AND month=$3 ORDER BY id DESC LIMIT 1",
        )
        .bind(company)
        .bind(prev.0)
        .bind(prev.1)
        .fetch_optional(pool)
        .await)?
    };
    let mut goal_margins: HashMap<String, Vec<f64>> = HashMap::new();
    if let Some(gid) = goal {
        let mut member_skus = BTreeSet::new();
        for key in grouped.keys() {
            if let Some(meta) = row_meta.get(key) {
                if meta.3.is_empty() {
                    member_skus.insert(meta.2.clone());
                } else {
                    member_skus.extend(meta.3.iter().cloned());
                }
            }
        }
        let members: Vec<String> = member_skus.into_iter().collect();
        if !members.is_empty() {
            let cfgs = db(sqlx::query(
                "SELECT btrim(product_code) AS product_code,weekly_config FROM goal_products WHERE goal_id=$1 AND btrim(product_code)=ANY($2)",
            )
            .bind(gid)
            .bind(&members)
            .fetch_all(pool)
            .await)?;
            for g in cfgs {
                let code: String = g.try_get("product_code").unwrap_or_default();
                let raw: String = g.try_get("weekly_config").unwrap_or_else(|_| "[]".into());
                if let Ok(a) = serde_json::from_str::<Vec<Value>>(&raw) {
                    for item in a {
                        if item.get("period").and_then(Value::as_i64) == Some(week_period as i64) {
                            let margin = item
                                .get("target_margin")
                                .and_then(Value::as_f64)
                                .unwrap_or(0.0);
                            goal_margins.entry(code.clone()).or_default().push(margin);
                            break;
                        }
                    }
                }
            }
        }
    }
    let mut output = Vec::new();
    for (key, day_records) in grouped {
        let meta = row_meta.get(&key).cloned().ok_or_else(internal)?;
        let marketplace = key.1.clone();
        let members = if meta.3.is_empty() {
            vec![meta.2.clone()]
        } else {
            meta.3.clone()
        };
        let mut ds: BTreeMap<NaiveDate, DaySpend> = BTreeMap::new();
        for s in &day_records {
            let d = ds.entry(s.day).or_default();
            d.budget += s.budget;
            d.spent += s.spent;
            d.orders_ads += s.orders_ads;
            d.total_orders += s.total_orders;
            d.impressions += s.impressions;
            d.clicks += s.clicks;
            d.revenue += s.revenue;
            d.items_sold += s.items_sold;
            d.add_to_cart += s.add_to_cart;
        }
        let mut inputs = Vec::new();
        for offset in 0..7 {
            let d = week + Duration::days(offset);
            let m = ds.get(&d).cloned().unwrap_or_default();
            let mut order_ids = HashSet::new();
            let mut items = 0;
            let mut revenue = 0.0;
            for sku in &members {
                if let Some(sd) = sales_map
                    .get(&(sku.clone(), marketplace.clone()))
                    .and_then(|v| v.get(&d))
                {
                    order_ids.extend(sd.orders.iter().copied());
                    items += sd.items;
                    revenue += sd.revenue;
                }
            }
            inputs.push((d, m, order_ids.len() as i64, items, revenue));
        }
        let attribution_inputs: Vec<AdsAttributionInput> = inputs
            .iter()
            .map(|(_, m, orders, items, rev)| AdsAttributionInput {
                reported_revenue: m.revenue,
                erp_revenue: *rev,
                erp_orders: *orders,
                ads_orders: m.orders_ads,
                erp_items: *items,
                ads_items: m.items_sold,
            })
            .collect();
        let (ads_days, ads_total) = compute_ads_attribution(&attribution_inputs);
        let sum_rev: f64 = inputs.iter().map(|v| v.4).sum();
        let mut days = Vec::new();
        let (
            mut weekly_budget,
            mut weekly_spent,
            mut weekly_impressions,
            mut weekly_clicks,
            mut weekly_items_sold,
            mut weekly_cart,
            mut weekly_orders_ads,
            mut weekly_orders,
            mut weekly_items,
        ) = (0.0, 0.0, 0i64, 0i64, 0i64, 0i64, 0i64, 0i64, 0i64);
        for (idx, (d, m, orders, items, rev)) in inputs.iter().enumerate() {
            let ads_rev = ads_days[idx];
            let sources:Vec<Value>=day_records.iter().filter(|s|s.day==*d).map(|s|json!({"product_sku":s.sku.trim(),"budget":s.budget,"spent":s.spent,"orders_with_ads":s.orders_ads,"total_orders":s.total_orders,"impressions":s.impressions,"clicks":s.clicks,"revenue":s.revenue,"items_sold":s.items_sold,"add_to_cart":s.add_to_cart})).collect();
            days.push(json!({"date":d,"budget":m.budget,"spent":m.spent,"orders_with_ads":m.orders_ads,"total_orders":orders,"total_items":items,"impressions":m.impressions,"clicks":m.clicks,"revenue":round(ads_rev,2),"total_sales_revenue":rev,"sources":sources,"items_sold":m.items_sold,"add_to_cart":m.add_to_cart,"acos":percent(m.spent,ads_rev),"tacos":percent(m.spent,*rev)}));
            weekly_budget += m.budget;
            weekly_spent += m.spent;
            weekly_impressions += m.impressions;
            weekly_clicks += m.clicks;
            weekly_items_sold += m.items_sold;
            weekly_cart += m.add_to_cart;
            weekly_orders_ads += m.orders_ads;
            weekly_orders += orders;
            weekly_items += items;
        }
        let tacos = percent(weekly_spent, sum_rev).map(|value| round(value, 1));
        let acos = percent(weekly_spent, ads_total).map(|value| round(value, 1));
        let mut target_margin = None;
        let mut margins = Vec::new();
        for member in &members {
            if let Some(values) = goal_margins.get(member) {
                margins.extend(values.iter().copied());
            }
        }
        if !margins.is_empty() {
            target_margin = Some(margins.iter().sum::<f64>() / margins.len() as f64);
        }
        let real_margin = target_margin.zip(tacos).map(|(a, b)| round(a - b, 1));
        let name = meta
            .5
            .or_else(|| names.get(&meta.2).cloned())
            .filter(|n| !n.is_empty())
            .unwrap_or_else(|| meta.2.clone());
        output.push(json!({"ads_group_id":meta.0,"group_code":meta.1,"member_skus":members,"product_sku":meta.2,"product_name":name,"channel":marketplace,"marketplace":marketplace,"ads_category":meta.4,"week_start_date":week,"weekly_budget":round(weekly_budget,2),"weekly_spent":round(weekly_spent,2),"weekly_impressions":weekly_impressions,"weekly_clicks":weekly_clicks,"weekly_revenue":ads_total,"weekly_total_sales_revenue":round(sum_rev,2),"weekly_items_sold":weekly_items_sold,"weekly_add_to_cart":weekly_cart,"weekly_acos":acos,"weekly_tacos":tacos.map(|value| round(value,1)),"weekly_target_margin":target_margin.map(|value| round(value,1)),"weekly_real_margin":real_margin,"total_orders_with_ads":weekly_orders_ads,"total_orders":weekly_orders,"total_items":weekly_items,"days":days}));
    }
    output.sort_by(|a, b| {
        (
            a["product_name"].as_str().unwrap_or("").to_lowercase(),
            a["marketplace"].as_str().unwrap_or("").to_lowercase(),
            a["product_sku"].as_str().unwrap_or("").to_owned(),
        )
            .cmp(&(
                b["product_name"].as_str().unwrap_or("").to_lowercase(),
                b["marketplace"].as_str().unwrap_or("").to_lowercase(),
                b["product_sku"].as_str().unwrap_or("").to_owned(),
            ))
    });
    Ok(output)
}

#[derive(Deserialize)]
struct WeeklyCreate {
    ads_group_id: Option<i64>,
    product_sku: String,
    channel: String,
    marketplace: Option<String>,
    week_start_date: String,
    #[serde(default = "daily_category")]
    ads_category: String,
    orders_with_ads: Option<i32>,
    total_orders: Option<i32>,
}

fn daily_category() -> String {
    "DIARIO".into()
}

#[derive(Serialize)]
pub(crate) struct SpendResponse {
    pub(crate) id: i64,
    pub(crate) ads_group_id: Option<i64>,
    pub(crate) product_sku: String,
    pub(crate) channel: String,
    pub(crate) spend_date: NaiveDate,
    pub(crate) budget: f64,
    pub(crate) spent: f64,
    pub(crate) orders_with_ads: i64,
    pub(crate) total_orders: i64,
    pub(crate) marketplace: Option<String>,
}

impl<'r> sqlx::FromRow<'r, sqlx::postgres::PgRow> for SpendResponse {
    fn from_row(row: &'r sqlx::postgres::PgRow) -> Result<Self, sqlx::Error> {
        Ok(Self {
            id: row.try_get("id")?,
            ads_group_id: row.try_get("ads_group_id")?,
            product_sku: row.try_get("product_sku")?,
            channel: row.try_get("channel")?,
            spend_date: row.try_get("spend_date")?,
            budget: row.try_get("budget")?,
            spent: row.try_get("spent")?,
            orders_with_ads: row.try_get("orders_with_ads")?,
            total_orders: row.try_get("total_orders")?,
            marketplace: row.try_get("marketplace")?,
        })
    }
}

pub(crate) async fn lock_weekly_writes(
    tx: &mut Transaction<'_, Postgres>,
    company: i64,
) -> Result<(), Response> {
    db(sqlx::query(
        "SELECT pg_advisory_xact_lock(hashtextextended('ads-weekly:' || $1::bigint::text,0))",
    )
    .bind(company)
    .execute(&mut **tx)
    .await)?;
    Ok(())
}
async fn upsert_weekly(
    State(s): State<Arc<AppState>>,
    h: HeaderMap,
    Json(p): Json<WeeklyCreate>,
) -> ApiResult {
    let (company, subject) = context(&h, &s, true).await?;
    let input_sku = p.product_sku.trim();
    let channel = normalized(p.marketplace.as_deref())
        .or_else(|| normalized(Some(&p.channel)))
        .unwrap_or_else(|| "GLOBAL".into());
    let marketplace = normalized(p.marketplace.as_deref()).unwrap_or_else(|| channel.clone());
    let start = parse_week(p.week_start_date.get(..10).unwrap_or_default())?;
    let mut tx = db(s.db.begin().await)?;
    lock_weekly_writes(&mut tx, company).await?;
    let mut members = Vec::new();
    if let Some(group) = p.ads_group_id {
        let exists = db(sqlx::query_scalar::<_, i64>(
            "SELECT id::bigint FROM ads_product_groups WHERE id=$1 AND company_id=$2 FOR KEY SHARE",
        )
        .bind(group)
        .bind(company)
        .fetch_optional(&mut *tx)
        .await)?;
        if exists.is_none() {
            return Err(fail(StatusCode::NOT_FOUND, "Grupo de Ads não encontrado."));
        }
        members = db(sqlx::query_scalar::<_, String>("SELECT btrim(product_sku) FROM ads_product_group_items WHERE company_id=$1 AND group_id=$2 AND btrim(product_sku)<>'' ORDER BY is_primary DESC, CASE WHEN is_primary THEN -id ELSE id END")
            .bind(company).bind(group).fetch_all(&mut *tx).await)?;
    }
    let sku = if input_sku.is_empty() {
        members.first().cloned().unwrap_or_default()
    } else {
        input_sku.to_owned()
    };
    if members.is_empty() {
        members.push(sku.clone());
    }
    let orders = p.orders_with_ads.unwrap_or(0).div_euclid(7);
    let total = p.total_orders.unwrap_or(0).div_euclid(7);
    let end = start + Duration::days(6);
    let existing_rows = db(sqlx::query(
        "SELECT id::bigint AS id, spend_date::date AS day, import_managed FROM ad_spend WHERE company_id=$1 AND btrim(product_sku)=$2 AND channel=$3 AND spend_date BETWEEN $4 AND $5 ORDER BY spend_date, id DESC FOR UPDATE",
    )
    .bind(company)
    .bind(&sku)
    .bind(&channel)
    .bind(start)
    .bind(end)
    .fetch_all(&mut *tx)
    .await)?;
    let mut existing_by_day: HashMap<NaiveDate, (i64, bool)> = HashMap::new();
    for row in existing_rows {
        let day: NaiveDate = db(row.try_get("day"))?;
        let id: i64 = db(row.try_get("id"))?;
        let managed: bool = db(row.try_get("import_managed"))?;
        existing_by_day.entry(day).or_insert((id, managed));
    }
    if existing_by_day.values().any(|(_, managed)| *managed) {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "Este total reúne origens de importação. Atualize o relatório da origem para preservar as demais parcelas.",
        ));
    }
    let existing_ids: Vec<i64> = existing_by_day.values().map(|(id, _)| *id).collect();
    if !existing_ids.is_empty() {
        db(sqlx::query(
            "UPDATE ad_spend SET ads_group_id=coalesce($1,ads_group_id),marketplace=$2,ads_category=CASE WHEN ads_category='MANUAL' OR $3='' THEN ads_category ELSE $3 END,updated_at=now() WHERE id=ANY($4) AND company_id=$5",
        )
        .bind(p.ads_group_id)
        .bind(&marketplace)
        .bind(&p.ads_category)
        .bind(&existing_ids)
        .bind(company)
        .execute(&mut *tx)
        .await)?;
    }
    let mut selected_ids = existing_ids;
    let mut missing_days = Vec::new();
    for i in 0..7 {
        let day = start + Duration::days(i);
        if !existing_by_day.contains_key(&day) {
            missing_days.push(day);
        }
    }
    if !missing_days.is_empty() {
        let inserted = db(sqlx::query(
            "INSERT INTO ad_spend(company_id,ads_group_id,product_sku,channel,spend_date,marketplace,ads_category,budget,spent,orders_with_ads,total_orders,impressions,clicks,revenue,items_sold,add_to_cart,import_managed,created_at,updated_at) SELECT $1,$2,$3,$4,t.day,$5,$6,0,0,$7,$8,0,0,0,0,0,false,now(),now() FROM UNNEST($9::date[]) AS t(day) RETURNING id::bigint AS id",
        )
        .bind(company)
        .bind(p.ads_group_id)
        .bind(&sku)
        .bind(&channel)
        .bind(&marketplace)
        .bind(&p.ads_category)
        .bind(orders)
        .bind(total)
        .bind(&missing_days)
        .fetch_all(&mut *tx)
        .await)?;
        for row in inserted {
            selected_ids.push(db(row.try_get("id"))?);
        }
    }
    let result: Vec<SpendResponse> = db(sqlx::query_as(
        "SELECT id::bigint,ads_group_id::bigint,product_sku,channel,spend_date,budget::float8,spent::float8,orders_with_ads::bigint,total_orders::bigint,marketplace FROM ad_spend WHERE company_id=$1 AND id=ANY($2) ORDER BY spend_date, id",
    )
    .bind(company)
    .bind(&selected_ids)
    .fetch_all(&mut *tx)
    .await)?;
    for row in &result {
        if row.orders_with_ads > 0 && row.spent >= 0.0 {
            apply_ads_cost(&mut tx, company, &members, row).await?;
        }
    }
    audit(&mut tx,company,&subject,&h,"sales.ad_spend_week_updated",Some(input_sku),json!({"product_sku":input_sku,"channel":p.channel,"marketplace":p.marketplace,"week_start_date":start,"ads_group_id":p.ads_group_id,"orders_with_ads":p.orders_with_ads,"total_orders":p.total_orders,"generated_rows":result.len()}), None).await?;
    db(tx.commit().await)?;
    Ok(Json(result).into_response())
}

pub(crate) async fn apply_ads_cost(
    tx: &mut Transaction<'_, Postgres>,
    company: i64,
    members: &[String],
    spend: &SpendResponse,
) -> Result<(), Response> {
    let mut codes: HashSet<_> = members.iter().cloned().collect();
    codes.extend(db(sqlx::query_scalar::<_, String>("SELECT material_id::text FROM inventory WHERE company_id=$1 AND btrim(sku)=ANY($2) AND material_id IS NOT NULL")
        .bind(company).bind(members).fetch_all(&mut **tx).await)?);
    let sales = db(sqlx::query(
        "SELECT s.id::bigint,s.channel,s.items::text, ARRAY(SELECT coalesce(btrim(i.code),'') FROM sale_items i WHERE i.sale_id=s.id AND i.company_id=s.company_id) AS codes
         FROM sales s WHERE s.company_id=$1 AND s.issue_date=$2 AND s.items_count>0 ORDER BY s.id FOR UPDATE",
    ).bind(company).bind(spend.spend_date).fetch_all(&mut **tx).await)?;
    let mut matches = Vec::new();
    for sale in sales {
        let channel: Option<String> = db(sale.try_get("channel"))?;
        if spend.channel != "GLOBAL"
            && normalized(channel.as_deref())
                .as_deref()
                .unwrap_or("GLOBAL")
                != spend.channel
        {
            continue;
        }
        let item_codes: Vec<String> = db(sale.try_get("codes"))?;
        let has_product = if item_codes.is_empty() {
            let items: Option<String> = db(sale.try_get("items"))?;
            serde_json::from_str::<Vec<Value>>(items.as_deref().unwrap_or("[]"))
                .unwrap_or_default()
                .iter()
                .filter_map(|item| item.get("code"))
                .any(|code| match code {
                    Value::String(code) => codes.contains(code.trim()),
                    Value::Number(code) => codes.contains(&code.to_string()),
                    _ => false,
                })
        } else {
            item_codes.iter().any(|code| codes.contains(code))
        };
        if has_product {
            matches.push(db(sale.try_get::<i64, _>("id"))?);
        }
    }
    if matches.is_empty() {
        return Ok(());
    }
    let attributed = &matches[..matches.len().min(spend.orders_with_ads as usize)];
    db(sqlx::query(
        "UPDATE sales SET real_ads_cost=CASE WHEN id=ANY($3) THEN $4::float8 ELSE 0 END,
         ads_consolidated_at=CASE WHEN id=ANY($3) THEN now() ELSE ads_consolidated_at END
         WHERE company_id=$1 AND id=ANY($2)",
    )
    .bind(company)
    .bind(&matches)
    .bind(attributed)
    .bind(spend.spent / spend.orders_with_ads as f64)
    .execute(&mut **tx)
    .await)?;
    Ok(())
}

#[derive(Deserialize)]
struct DeleteParams {
    product_sku: String,
    channel: String,
    week_start_date: String,
    ads_group_id: Option<i64>,
}
async fn delete_weekly(
    State(s): State<Arc<AppState>>,
    h: HeaderMap,
    Query(p): Query<DeleteParams>,
) -> ApiResult {
    let (company, subject) = context(&h, &s, true).await?;
    let start = parse_week(&p.week_start_date)?;
    let end = start + Duration::days(6);
    let sku = p.product_sku.trim();
    let channel = normalized(Some(&p.channel)).unwrap_or_else(|| "GLOBAL".into());
    let mut tx = db(s.db.begin().await)?;
    lock_weekly_writes(&mut tx, company).await?;
    let mut members = vec![sku.to_owned()];
    if let Some(gid) = p.ads_group_id {
        let is_campaign=db(sqlx::query_scalar::<_,bool>("SELECT EXISTS(SELECT 1 FROM ad_spend WHERE company_id=$1 AND ads_group_id=$2 AND ads_category='CAMPANHA' AND channel=$3 AND spend_date BETWEEN $4 AND $5)").bind(company).bind(gid).bind(&channel).bind(start).bind(end).fetch_one(&mut *tx).await)?;
        let group = db(sqlx::query_scalar::<_, i64>(
            "SELECT g.id::bigint FROM ads_product_groups g
             JOIN ads_product_group_items i ON i.group_id=g.id AND i.company_id=g.company_id
             WHERE g.company_id=$1 AND btrim(i.product_sku)=$2 AND left(g.code,5)<>'CAMP-'
             GROUP BY g.id HAVING NOT ($3 AND g.id=$4) OR bool_or(i.is_primary)
                 OR EXISTS (SELECT 1 FROM ads_product_group_items primary_item
                     WHERE primary_item.company_id=$1 AND primary_item.group_id=g.id AND primary_item.is_primary)
             ORDER BY EXISTS (SELECT 1 FROM ads_product_group_items primary_item
                     WHERE primary_item.company_id=$1 AND primary_item.group_id=g.id AND primary_item.is_primary) DESC, g.id
             LIMIT 1",
        ).bind(company).bind(sku).bind(is_campaign).bind(gid).fetch_optional(&mut *tx).await)?;
        if let Some(group) = group {
            members = db(sqlx::query_scalar::<_, String>("SELECT DISTINCT btrim(product_sku) FROM ads_product_group_items WHERE company_id=$1 AND group_id=$2")
                .bind(company).bind(group).fetch_all(&mut *tx).await)?;
        }
    }
    let count = db(sqlx::query(
        "DELETE FROM ad_spend WHERE company_id=$1 AND channel=$2 AND spend_date BETWEEN $3 AND $4
         AND btrim(product_sku)=ANY($5) AND ($6::bigint IS NULL OR ads_group_id=$6)",
    )
    .bind(company)
    .bind(&channel)
    .bind(start)
    .bind(end)
    .bind(&members)
    .bind(p.ads_group_id)
    .execute(&mut *tx)
    .await)?
    .rows_affected();
    audit(&mut tx,company,&subject,&h,"sales.ad_spend_week_deleted",Some(sku),json!({"product_sku":sku,"channel":p.channel,"week_start_date":start,"ads_group_id":p.ads_group_id,"deleted_count":count}), None).await?;
    db(tx.commit().await)?;
    Ok(Json(json!({"ok":true,"deleted_count":count})).into_response())
}

pub(super) async fn audit(
    tx: &mut Transaction<'_, Postgres>,
    company: i64,
    actor: &str,
    headers: &HeaderMap,
    action: &str,
    label: Option<&str>,
    changes: Value,
    entity_id: Option<i64>,
) -> Result<(), Response> {
    db(sqlx::query("INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,source_client,request_id,created_at) VALUES(now(),$1,'user',$2,(SELECT name FROM \"user\" WHERE id=$2),$3,'ad_spend',$4,$5,'success',$6,'web',$7,now())")
        .bind(company).bind(actor).bind(action).bind(entity_id.map(|id| id.to_string())).bind(label).bind(changes.to_string()).bind(headers.get("x-request-id").and_then(|v|v.to_str().ok())).execute(&mut **tx).await)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn input(
        reported_revenue: f64,
        erp_revenue: f64,
        erp_orders: i64,
        ads_orders: i64,
        erp_items: i64,
        ads_items: i64,
    ) -> AdsAttributionInput {
        AdsAttributionInput {
            reported_revenue,
            erp_revenue,
            erp_orders,
            ads_orders,
            erp_items,
            ads_items,
        }
    }

    #[test]
    fn reported_revenue_takes_priority_over_erp_estimate() {
        let day = input(800.0, 1000.0, 1, 1, 10, 2);
        let (per_day, total) = compute_ads_attribution(&[day]);
        assert_eq!(per_day, vec![800.0]);
        assert_eq!(total, 800.0);

        let acos = percent(100.0, total).unwrap();
        let tacos = percent(100.0, day.erp_revenue).unwrap();
        assert_eq!(acos, 12.5);
        assert_eq!(tacos, 10.0);
        assert!(tacos < acos);
    }

    #[test]
    fn fallback_uses_items_so_one_order_with_two_items_gets_half_revenue() {
        let day = input(0.0, 200.0, 1, 1, 2, 1);
        let (per_day, total) = compute_ads_attribution(&[day]);
        assert_eq!(per_day, vec![100.0]);
        assert_eq!(total, 100.0);
    }

    #[test]
    fn zero_ads_revenue_keeps_acos_none_and_tacos_some() {
        let day = input(0.0, 500.0, 2, 0, 2, 0);
        let (per_day, total) = compute_ads_attribution(&[day]);
        assert_eq!(per_day, vec![0.0]);
        assert_eq!(total, 0.0);
        assert_eq!(percent(100.0, total), None);
        assert_eq!(percent(100.0, day.erp_revenue), Some(20.0));
    }

    #[test]
    fn spillover_only_applies_to_days_using_erp_fallback() {
        let reported = input(800.0, 1000.0, 1, 1, 0, 0);
        let fallback_a = input(0.0, 1000.0, 1, 2, 0, 0);
        let fallback_b = input(0.0, 1000.0, 2, 0, 0, 0);
        let (per_day, total) = compute_ads_attribution(&[reported, fallback_a, fallback_b]);
        assert_eq!(per_day, vec![800.0, 1000.0, 0.0]);
        // Spillover calculado apenas nos dias de fallback: 1000 + 1000 * (1/2) = 1500.
        // O dia reportado permanece em 800, total = 800 + 1500 = 2300.
        assert_eq!(total, 2300.0);
    }
}
