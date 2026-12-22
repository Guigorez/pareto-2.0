use axum::{
    extract::{Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use chrono::{Datelike, Duration, FixedOffset, NaiveDate, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::{Postgres, Row, Transaction};
use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::sync::Arc;

use crate::{authenticate, authorized_actor, AppState};

type ApiResult = Result<Response, Response>;
const CHANNEL: &str = "GLOBAL";
const CANCELLED: [&str; 11] = [
    "cancel",
    "cancelad",
    "cancelled",
    "canceled",
    "estorn",
    "devol",
    "devold",
    "chargeback",
    "refund",
    "reembols",
    "returned",
];

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/ads/snapshots/daily", get(list_daily))
        .route("/api/v1/ads/reprocess/range", post(reprocess_range))
}

fn fail(status: StatusCode, detail: impl Into<String>) -> Response {
    (status, Json(json!({"detail": detail.into()}))).into_response()
}

fn internal() -> Response {
    fail(StatusCode::INTERNAL_SERVER_ERROR, "internal server error")
}

fn db<T>(result: Result<T, sqlx::Error>) -> Result<T, Response> {
    result.map_err(|error| {
        tracing::error!(%error, "failed to query daily Ads snapshots");
        internal()
    })
}

#[derive(Deserialize)]
struct SnapshotParams {
    start_date: Option<NaiveDate>,
    end_date: Option<NaiveDate>,
    product_sku: Option<String>,
    channel: Option<String>,
    #[serde(default)]
    refresh: bool,
}

#[derive(Deserialize)]
struct ReprocessParams {
    start_date: NaiveDate,
    end_date: NaiveDate,
    product_sku: Option<String>,
    channel: Option<String>,
}

async fn list_daily(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(params): Query<SnapshotParams>,
) -> ApiResult {
    let company = crate::authorized_company(&headers, &state)
        .await
        .map_err(IntoResponse::into_response)?;
    let (start, end) = default_dates(params.start_date, params.end_date);
    if params.refresh {
        let mut tx = db(state.db.begin().await)?;
        let rows = rebuild(
            &mut tx,
            company,
            start,
            end,
            params.product_sku.as_deref(),
            params.channel.as_deref(),
        )
        .await?;
        db(tx.commit().await)?;
        return Ok(Json(Value::Array(rows)).into_response());
    }

    let sku = clean_sku(params.product_sku.as_deref());
    let channel = params
        .channel
        .as_deref()
        .filter(|value| !value.is_empty())
        .map(str::to_uppercase);
    let rows = db(sqlx::query(
        "SELECT jsonb_build_object('id',id,'snapshot_date',snapshot_date,'ads_group_id',ads_group_id,'product_sku',product_sku,'channel',channel,'marketplace',marketplace,'budget_amount',budget_amount,'spent_amount',spent_amount,'gross_orders',gross_orders,'gross_orders_with_ads',gross_orders_with_ads,'gross_revenue',gross_revenue,'valid_orders',valid_orders,'valid_orders_with_ads',valid_orders_with_ads,'valid_revenue',valid_revenue,'cancelled_orders',cancelled_orders,'cancelled_revenue',cancelled_revenue,'acos_gross',acos_gross,'acos_valid',acos_valid,'tacos_gross',tacos_gross,'tacos_valid',tacos_valid,'safety_buffer_percent',safety_buffer_percent,'acos_adjusted',acos_adjusted,'tacos_adjusted',tacos_adjusted,'status',status,'calc_version',calc_version,'created_at',created_at,'updated_at',updated_at,'last_reprocessed_at',last_reprocessed_at) AS item FROM ads_daily_snapshots WHERE company_id=$1 AND snapshot_date BETWEEN $2 AND $3 AND ($4::text IS NULL OR product_sku=$4) AND ($5::text IS NULL OR channel=$5) ORDER BY snapshot_date,product_sku",
    ).bind(company).bind(start).bind(end).bind(sku).bind(channel).fetch_all(&state.db).await)?;
    if !rows.is_empty() {
        let items = rows
            .into_iter()
            .map(|row| row.try_get("item").map_err(|_| internal()))
            .collect::<Result<Vec<Value>, _>>()?;
        return Ok(Json(Value::Array(items)).into_response());
    }

    let mut tx = db(state.db.begin().await)?;
    let items = rebuild(
        &mut tx,
        company,
        start,
        end,
        params.product_sku.as_deref(),
        params.channel.as_deref(),
    )
    .await?;
    db(tx.commit().await)?;
    Ok(Json(Value::Array(items)).into_response())
}

async fn reprocess_range(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(params): Query<ReprocessParams>,
) -> ApiResult {
    let actor = authorized_actor(&headers, &state)
        .await
        .map_err(IntoResponse::into_response)?;
    if !actor.is_superuser {
        let subject = authenticate(&headers, &state)
            .await
            .map_err(IntoResponse::into_response)?;
        super::super::super::supply::require_explicit_capability(
            &state.db,
            actor.company_id,
            &subject,
            "marketing.ads_reprocess",
        )
        .await
        .map_err(|response| {
            if response.status() == StatusCode::FORBIDDEN {
                fail(
                    StatusCode::FORBIDDEN,
                    "Permissão necessária: marketing.ads_reprocess.",
                )
            } else {
                response
            }
        })?;
    }
    if params.start_date > params.end_date {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "start_date deve ser anterior ou igual a end_date",
        ));
    }
    let mut tx = db(state.db.begin().await)?;
    let items = rebuild(
        &mut tx,
        actor.company_id,
        params.start_date,
        params.end_date,
        params.product_sku.as_deref(),
        params.channel.as_deref(),
    )
    .await?;
    db(tx.commit().await)?;
    Ok(Json(Value::Array(items)).into_response())
}

fn default_dates(start: Option<NaiveDate>, end: Option<NaiveDate>) -> (NaiveDate, NaiveDate) {
    let today = Utc::now()
        .with_timezone(&FixedOffset::west_opt(3 * 3600).expect("valid offset"))
        .date_naive();
    (
        start.unwrap_or_else(|| today.with_day(1).expect("first day")),
        end.unwrap_or(today),
    )
}

fn clean_sku(sku: Option<&str>) -> Option<String> {
    sku.filter(|value| !value.is_empty())
        .map(|value| value.trim().to_owned())
        .filter(|value| !value.is_empty())
}

#[derive(Default)]
struct Spend {
    budget: f64,
    spent: f64,
    orders_with_ads: i64,
    marketplace: Option<String>,
}

#[derive(Default)]
struct DaySales {
    gross: BTreeSet<i64>,
    valid: BTreeSet<i64>,
    cancelled: BTreeSet<i64>,
    gross_revenue: f64,
    valid_revenue: f64,
    cancelled_revenue: f64,
}

#[derive(Default)]
struct Safety {
    gross: BTreeSet<i64>,
    cancelled: BTreeSet<i64>,
    gross_revenue: f64,
    cancelled_revenue: f64,
}

struct SnapshotUpsert {
    day: NaiveDate,
    sku: String,
    marketplace: Option<String>,
    budget: f64,
    spent: f64,
    gross_orders: i64,
    orders_ads: i64,
    gross_revenue: f64,
    valid_orders: i64,
    valid_orders_ads: i64,
    valid_revenue: f64,
    cancelled_orders: i64,
    cancelled_revenue: f64,
    acos_gross: Option<f64>,
    acos_valid: Option<f64>,
    tacos_gross: Option<f64>,
    tacos_valid: Option<f64>,
    safety_buffer: f64,
    acos_adjusted: Option<f64>,
    tacos_adjusted: Option<f64>,
    status: String,
}

pub(crate) async fn rebuild(
    tx: &mut Transaction<'_, Postgres>,
    company: i64,
    start: NaiveDate,
    end: NaiveDate,
    product_sku: Option<&str>,
    channel: Option<&str>,
) -> Result<Vec<Value>, Response> {
    let sku_filter = clean_sku(product_sku);
    let channel_filter = channel
        .map(str::to_uppercase)
        .unwrap_or_else(|| CHANNEL.to_owned());
    if channel_filter != CHANNEL {
        return Ok(Vec::new());
    }
    let mut spends: BTreeMap<(NaiveDate, String), Spend> = BTreeMap::new();
    let spend_rows = db(sqlx::query("SELECT spend_date::date AS day, COALESCE(i.sku, NULLIF(btrim(a.product_sku),'')) AS sku, a.budget::float8 AS budget, a.spent::float8 AS spent, a.orders_with_ads::bigint AS orders_with_ads, a.marketplace FROM ad_spend a LEFT JOIN LATERAL (SELECT sku FROM inventory WHERE company_id=a.company_id AND btrim(sku)=btrim(a.product_sku) LIMIT 1) i ON true WHERE a.company_id=$1 AND a.spend_date::date BETWEEN $2 AND $3 ORDER BY a.spend_date,a.product_sku")
        .bind(company).bind(start).bind(end).fetch_all(&mut **tx).await)?;
    for row in spend_rows {
        let sku: Option<String> = db(row.try_get("sku"))?;
        let Some(sku) = sku
            .map(|value| value.trim().to_owned())
            .filter(|value| !value.is_empty())
        else {
            continue;
        };
        if sku_filter.as_deref().is_some_and(|filter| filter != sku) {
            continue;
        }
        let day: NaiveDate = db(row.try_get("day"))?;
        let entry = spends.entry((day, sku)).or_default();
        entry.budget += db(row.try_get::<Option<f64>, _>("budget"))?.unwrap_or(0.0);
        entry.spent += db(row.try_get::<Option<f64>, _>("spent"))?.unwrap_or(0.0);
        entry.orders_with_ads += db(row.try_get::<Option<i64>, _>("orders_with_ads"))?.unwrap_or(0);
        if entry.marketplace.is_none() {
            entry.marketplace = db(row.try_get("marketplace"))?;
        }
    }

    let safety_start = start.min(end - Duration::days(89));
    let sale_rows = db(sqlx::query("SELECT s.id::bigint AS sale_id, s.issue_date::date AS day, COALESCE(i.sku, NULLIF(btrim(si.code),'')) AS sku, (COALESCE(si.price,0)*COALESCE(si.quantity,0))::float8 AS revenue, lower(coalesce(s.status,'')) AS status FROM sales s JOIN sale_items si ON si.sale_id=s.id AND si.company_id=s.company_id LEFT JOIN LATERAL (SELECT sku FROM inventory WHERE company_id=si.company_id AND (btrim(sku)=btrim(si.code) OR material_id::text=btrim(si.code)) ORDER BY (btrim(sku)=btrim(si.code)) DESC LIMIT 1) i ON true WHERE s.company_id=$1 AND s.issue_date::date BETWEEN $2 AND $3 AND si.code IS NOT NULL AND btrim(si.code)<>'' AND ($4::text IS NULL OR COALESCE(i.sku,btrim(si.code))=$4) ORDER BY s.issue_date,s.id")
        .bind(company).bind(safety_start).bind(end).bind(sku_filter.as_deref()).fetch_all(&mut **tx).await)?;
    let mut daily: BTreeMap<(NaiveDate, String), DaySales> = BTreeMap::new();
    let mut safety: HashMap<String, Safety> = HashMap::new();
    for row in sale_rows {
        let sku: Option<String> = db(row.try_get("sku"))?;
        let Some(sku) = sku
            .map(|value| value.trim().to_owned())
            .filter(|value| !value.is_empty())
        else {
            continue;
        };
        let sale_id: i64 = db(row.try_get("sale_id"))?;
        let day: NaiveDate = db(row.try_get("day"))?;
        let revenue: f64 = db(row.try_get("revenue"))?;
        let status: String = db(row.try_get("status"))?;
        let is_cancelled = CANCELLED.iter().any(|token| status.contains(token));
        let safe = safety.entry(sku.clone()).or_default();
        safe.gross.insert(sale_id);
        safe.gross_revenue += revenue;
        if is_cancelled {
            safe.cancelled.insert(sale_id);
            safe.cancelled_revenue += revenue;
        }
        if day >= start {
            let bucket = daily.entry((day, sku)).or_default();
            bucket.gross.insert(sale_id);
            bucket.gross_revenue += revenue;
            if is_cancelled {
                bucket.cancelled.insert(sale_id);
                bucket.cancelled_revenue += revenue;
            } else {
                bucket.valid.insert(sale_id);
                bucket.valid_revenue += revenue;
            }
        }
    }

    let mut keys = BTreeSet::new();
    keys.extend(spends.keys().cloned());
    keys.extend(daily.keys().cloned());
    let now = Utc::now();
    let today = now
        .with_timezone(&FixedOffset::west_opt(3 * 3600).expect("valid offset"))
        .date_naive();
    if keys.is_empty() {
        return Ok(Vec::new());
    }
    let safety_skus: Vec<String> = keys
        .iter()
        .map(|(_, sku)| sku.clone())
        .collect::<BTreeSet<_>>()
        .into_iter()
        .collect();
    let mut safety_profiles: HashMap<String, Option<f64>> = HashMap::new();
    if !safety_skus.is_empty() {
        let rows = db(sqlx::query(
            "SELECT DISTINCT ON (product_sku) product_sku, suggested_buffer_percent::float8 AS buffer FROM ads_safety_profile WHERE company_id=$1 AND product_sku=ANY($2) AND window_days=90 ORDER BY product_sku",
        )
        .bind(company)
        .bind(&safety_skus)
        .fetch_all(&mut **tx)
        .await)?;
        for row in rows {
            let sku: String = db(row.try_get("product_sku"))?;
            let buffer: Option<f64> = db(row.try_get("buffer"))?;
            safety_profiles.insert(sku, buffer);
        }
    }
    let mut pending: Vec<SnapshotUpsert> = Vec::with_capacity(keys.len());
    for (day, sku) in keys {
        let spend = spends.get(&(day, sku.clone()));
        let sales = daily.get(&(day, sku.clone()));
        let gross_orders = sales.map_or(0, |v| v.gross.len() as i64);
        let valid_orders = sales.map_or(0, |v| v.valid.len() as i64);
        let cancelled_orders = sales.map_or(0, |v| v.cancelled.len() as i64);
        let orders_ads = spend.map_or(0, |v| v.orders_with_ads);
        let valid_orders_ads = orders_ads.min(valid_orders);
        let gross_revenue = round(sales.map_or(0.0, |v| v.gross_revenue), 2);
        let valid_revenue = round(sales.map_or(0.0, |v| v.valid_revenue), 2);
        let cancelled_revenue = round(sales.map_or(0.0, |v| v.cancelled_revenue), 2);
        let spent = spend.map_or(0.0, |v| v.spent);
        let gross_ads_revenue = estimate_ads_revenue(gross_revenue, gross_orders, orders_ads);
        let valid_ads_revenue = estimate_ads_revenue(valid_revenue, valid_orders, valid_orders_ads);
        let safety_buffer = safety_profiles
            .get(&sku)
            .copied()
            .flatten()
            .unwrap_or_else(|| safety.get(&sku).map(safety_percent).unwrap_or(0.0));
        let acos_gross = safe_percent(spent, gross_ads_revenue);
        let acos_valid = safe_percent(spent, valid_ads_revenue);
        let tacos_gross = safe_percent(spent, gross_revenue);
        let tacos_valid = safe_percent(spent, valid_revenue);
        let acos_adjusted =
            (valid_ads_revenue > 0.0).then(|| round(acos_valid.unwrap_or(0.0) + safety_buffer, 2));
        let tacos_adjusted =
            (valid_revenue > 0.0).then(|| round(tacos_valid.unwrap_or(0.0) + safety_buffer, 2));
        let status = if day >= today {
            "partial"
        } else {
            "reprocessed"
        };
        pending.push(SnapshotUpsert {
            day,
            sku,
            marketplace: spend.and_then(|v| v.marketplace.clone()),
            budget: round(spend.map_or(0.0, |v| v.budget), 2),
            spent: round(spent, 2),
            gross_orders,
            orders_ads,
            gross_revenue,
            valid_orders,
            valid_orders_ads,
            valid_revenue,
            cancelled_orders,
            cancelled_revenue,
            acos_gross,
            acos_valid,
            tacos_gross,
            tacos_valid,
            safety_buffer: round(safety_buffer, 2),
            acos_adjusted,
            tacos_adjusted,
            status: status.to_owned(),
        });
    }
    if pending.is_empty() {
        return Ok(Vec::new());
    }
    let dates: Vec<NaiveDate> = pending.iter().map(|item| item.day).collect();
    let skus: Vec<String> = pending.iter().map(|item| item.sku.clone()).collect();
    let marketplaces: Vec<Option<String>> =
        pending.iter().map(|item| item.marketplace.clone()).collect();
    let budgets: Vec<f64> = pending.iter().map(|item| item.budget).collect();
    let spents: Vec<f64> = pending.iter().map(|item| item.spent).collect();
    let gross_orders: Vec<i64> = pending.iter().map(|item| item.gross_orders).collect();
    let orders_ads: Vec<i64> = pending.iter().map(|item| item.orders_ads).collect();
    let gross_revenues: Vec<f64> = pending.iter().map(|item| item.gross_revenue).collect();
    let valid_orders: Vec<i64> = pending.iter().map(|item| item.valid_orders).collect();
    let valid_orders_ads: Vec<i64> = pending.iter().map(|item| item.valid_orders_ads).collect();
    let valid_revenues: Vec<f64> = pending.iter().map(|item| item.valid_revenue).collect();
    let cancelled_orders: Vec<i64> = pending.iter().map(|item| item.cancelled_orders).collect();
    let cancelled_revenues: Vec<f64> = pending.iter().map(|item| item.cancelled_revenue).collect();
    let acos_gross: Vec<Option<f64>> = pending.iter().map(|item| item.acos_gross).collect();
    let acos_valid: Vec<Option<f64>> = pending.iter().map(|item| item.acos_valid).collect();
    let tacos_gross: Vec<Option<f64>> = pending.iter().map(|item| item.tacos_gross).collect();
    let tacos_valid: Vec<Option<f64>> = pending.iter().map(|item| item.tacos_valid).collect();
    let safety_buffers: Vec<f64> = pending.iter().map(|item| item.safety_buffer).collect();
    let acos_adjusted: Vec<Option<f64>> = pending.iter().map(|item| item.acos_adjusted).collect();
    let tacos_adjusted: Vec<Option<f64>> = pending.iter().map(|item| item.tacos_adjusted).collect();
    let statuses: Vec<String> = pending.iter().map(|item| item.status.clone()).collect();
    let rows = db(sqlx::query(
        r#"WITH input AS (
            SELECT * FROM UNNEST(
                $2::date[], $3::text[], $4::text[], $5::float8[], $6::float8[],
                $7::bigint[], $8::bigint[], $9::float8[], $10::bigint[], $11::bigint[],
                $12::float8[], $13::bigint[], $14::float8[], $15::float8[], $16::float8[],
                $17::float8[], $18::float8[], $19::float8[], $20::float8[], $21::float8[],
                $22::text[]
            ) AS t(
                snapshot_date, product_sku, marketplace, budget_amount, spent_amount,
                gross_orders, gross_orders_with_ads, gross_revenue, valid_orders,
                valid_orders_with_ads, valid_revenue, cancelled_orders, cancelled_revenue,
                acos_gross, acos_valid, tacos_gross, tacos_valid, safety_buffer_percent,
                acos_adjusted, tacos_adjusted, status
            )
        ), upserted AS (
            INSERT INTO ads_daily_snapshots(company_id,snapshot_date,product_sku,channel,marketplace,budget_amount,spent_amount,gross_orders,gross_orders_with_ads,gross_revenue,valid_orders,valid_orders_with_ads,valid_revenue,cancelled_orders,cancelled_revenue,acos_gross,acos_valid,tacos_gross,tacos_valid,safety_buffer_percent,acos_adjusted,tacos_adjusted,status,calc_version,last_reprocessed_at,created_at,updated_at)
            SELECT $1, input.snapshot_date, input.product_sku, 'GLOBAL', input.marketplace, input.budget_amount, input.spent_amount, input.gross_orders, input.gross_orders_with_ads, input.gross_revenue, input.valid_orders, input.valid_orders_with_ads, input.valid_revenue, input.cancelled_orders, input.cancelled_revenue, input.acos_gross, input.acos_valid, input.tacos_gross, input.tacos_valid, input.safety_buffer_percent, input.acos_adjusted, input.tacos_adjusted, input.status, 1, $23, $23, $23
            FROM input WHERE true
            ON CONFLICT(company_id,snapshot_date,product_sku,channel) DO UPDATE SET marketplace=EXCLUDED.marketplace,budget_amount=EXCLUDED.budget_amount,spent_amount=EXCLUDED.spent_amount,gross_orders=EXCLUDED.gross_orders,gross_orders_with_ads=EXCLUDED.gross_orders_with_ads,gross_revenue=EXCLUDED.gross_revenue,valid_orders=EXCLUDED.valid_orders,valid_orders_with_ads=EXCLUDED.valid_orders_with_ads,valid_revenue=EXCLUDED.valid_revenue,cancelled_orders=EXCLUDED.cancelled_orders,cancelled_revenue=EXCLUDED.cancelled_revenue,acos_gross=EXCLUDED.acos_gross,acos_valid=EXCLUDED.acos_valid,tacos_gross=EXCLUDED.tacos_gross,tacos_valid=EXCLUDED.tacos_valid,safety_buffer_percent=EXCLUDED.safety_buffer_percent,acos_adjusted=EXCLUDED.acos_adjusted,tacos_adjusted=EXCLUDED.tacos_adjusted,status=EXCLUDED.status,calc_version=1,last_reprocessed_at=EXCLUDED.last_reprocessed_at,updated_at=EXCLUDED.updated_at
            RETURNING snapshot_date, product_sku, jsonb_build_object('id',id,'snapshot_date',snapshot_date,'ads_group_id',ads_group_id,'product_sku',product_sku,'channel',channel,'marketplace',marketplace,'budget_amount',budget_amount,'spent_amount',spent_amount,'gross_orders',gross_orders,'gross_orders_with_ads',gross_orders_with_ads,'gross_revenue',gross_revenue,'valid_orders',valid_orders,'valid_orders_with_ads',valid_orders_with_ads,'valid_revenue',valid_revenue,'cancelled_orders',cancelled_orders,'cancelled_revenue',cancelled_revenue,'acos_gross',acos_gross,'acos_valid',acos_valid,'tacos_gross',tacos_gross,'tacos_valid',tacos_valid,'safety_buffer_percent',safety_buffer_percent,'acos_adjusted',acos_adjusted,'tacos_adjusted',tacos_adjusted,'status',status,'calc_version',calc_version,'created_at',created_at,'updated_at',updated_at,'last_reprocessed_at',last_reprocessed_at) AS item
        )
        SELECT item FROM upserted ORDER BY snapshot_date, product_sku"#,
    )
    .bind(company)
    .bind(&dates)
    .bind(&skus)
    .bind(&marketplaces)
    .bind(&budgets)
    .bind(&spents)
    .bind(&gross_orders)
    .bind(&orders_ads)
    .bind(&gross_revenues)
    .bind(&valid_orders)
    .bind(&valid_orders_ads)
    .bind(&valid_revenues)
    .bind(&cancelled_orders)
    .bind(&cancelled_revenues)
    .bind(&acos_gross)
    .bind(&acos_valid)
    .bind(&tacos_gross)
    .bind(&tacos_valid)
    .bind(&safety_buffers)
    .bind(&acos_adjusted)
    .bind(&tacos_adjusted)
    .bind(&statuses)
    .bind(now.naive_utc())
    .fetch_all(&mut **tx)
    .await)?;
    let mut output = Vec::with_capacity(rows.len());
    for row in rows {
        output.push(db(row.try_get("item"))?);
    }
    Ok(output)
}

fn safety_percent(values: &Safety) -> f64 {
    let order_rate = if values.gross.is_empty() {
        0.0
    } else {
        values.cancelled.len() as f64 / values.gross.len() as f64 * 100.0
    };
    let revenue_rate = if values.gross_revenue > 0.0 {
        values.cancelled_revenue / values.gross_revenue * 100.0
    } else {
        0.0
    };
    round(order_rate.max(revenue_rate), 2)
}

fn estimate_ads_revenue(revenue: f64, orders: i64, ads_orders: i64) -> f64 {
    if revenue <= 0.0 || orders <= 0 || ads_orders <= 0 {
        return 0.0;
    }
    round(revenue * ads_orders.min(orders) as f64 / orders as f64, 2)
}

fn safe_percent(numerator: f64, denominator: f64) -> Option<f64> {
    (denominator > 0.0).then(|| round(numerator / denominator * 100.0, 2))
}

fn round(value: f64, digits: i32) -> f64 {
    format!("{value:.precision$}", precision = digits as usize)
        .parse()
        .unwrap_or(value)
}
