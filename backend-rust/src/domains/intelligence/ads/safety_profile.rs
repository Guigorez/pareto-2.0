use axum::{
    extract::{Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use chrono::{Duration, NaiveDate};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::{Postgres, Row, Transaction};
use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::sync::Arc;

use crate::{authenticate, authorized_actor, AppState};

type ApiResult = Result<Response, Response>;

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/ads/safety-profile", get(list_profiles))
        .route("/api/v1/ads/safety-profile/rebuild", post(rebuild_profiles))
}

fn fail(status: StatusCode, detail: impl Into<String>) -> Response {
    (status, Json(json!({"detail": detail.into()}))).into_response()
}

fn internal() -> Response {
    fail(StatusCode::INTERNAL_SERVER_ERROR, "internal server error")
}

fn db<T>(result: Result<T, sqlx::Error>) -> Result<T, Response> {
    result.map_err(|error| {
        tracing::error!(%error, "failed to query ADS safety profiles");
        internal()
    })
}

#[derive(Deserialize)]
struct ProfileParams {
    window_days: Option<i32>,
    product_sku: Option<String>,
    channel: Option<String>,
    #[serde(default)]
    refresh: bool,
    end_date: Option<NaiveDate>,
}

#[derive(Deserialize)]
struct RebuildParams {
    end_date: Option<NaiveDate>,
    window_days: Option<i32>,
    product_sku: Option<String>,
    channel: Option<String>,
}

async fn list_profiles(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(params): Query<ProfileParams>,
) -> ApiResult {
    let company = crate::authorized_company(&headers, &state)
        .await
        .map_err(IntoResponse::into_response)?;
    let window_days = params.window_days.unwrap_or(90);
    if !(7..=365).contains(&window_days) {
        return Err(fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            "window_days deve estar entre 7 e 365",
        ));
    }
    if params.refresh {
        require_manage(&headers, &state, company).await?;
        let end_date = params.end_date.unwrap_or_else(|| {
            chrono::Utc::now()
                .with_timezone(&chrono::FixedOffset::west_opt(3 * 3600).expect("UTC-03"))
                .date_naive()
        });
        let rows = calculate_and_persist(
            &state,
            company,
            end_date,
            window_days,
            params.product_sku.as_deref(),
            params.channel.as_deref(),
        )
        .await?;
        return Ok(Json(Value::Array(rows)).into_response());
    }

    let sku = clean(params.product_sku.as_deref());
    let channel = params
        .channel
        .as_deref()
        .filter(|v| !v.is_empty())
        .map(str::to_uppercase);
    let rows = db(sqlx::query(
        "SELECT jsonb_build_object('id',id,'product_sku',product_sku,'channel',channel,'marketplace',marketplace,'window_days',window_days,'cancel_rate_orders',cancel_rate_orders,'cancel_rate_revenue',cancel_rate_revenue,'suggested_buffer_percent',suggested_buffer_percent,'last_calculated_at',last_calculated_at,'created_at',created_at,'updated_at',updated_at) AS item FROM ads_safety_profile WHERE company_id=$1 AND window_days=$2 AND ($3::text IS NULL OR product_sku=$3) AND ($4::text IS NULL OR channel=$4) ORDER BY suggested_buffer_percent DESC, product_sku",
    ).bind(company).bind(window_days).bind(sku).bind(channel).fetch_all(&state.db).await)?;
    let values = rows
        .into_iter()
        .map(|row| row.try_get("item").map_err(|_| internal()))
        .collect::<Result<Vec<Value>, _>>()?;
    Ok(Json(Value::Array(values)).into_response())
}

async fn rebuild_profiles(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(params): Query<RebuildParams>,
) -> ApiResult {
    let actor = require_manage(&headers, &state, 0).await?;
    let window_days = params.window_days.unwrap_or(90);
    if !(7..=365).contains(&window_days) {
        return Err(fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            "window_days deve estar entre 7 e 365",
        ));
    }
    let end_date = params.end_date.unwrap_or_else(|| {
        chrono::Utc::now()
            .with_timezone(&chrono::FixedOffset::west_opt(3 * 3600).expect("UTC-03"))
            .date_naive()
    });
    let rows = calculate_and_persist(
        &state,
        actor,
        end_date,
        window_days,
        params.product_sku.as_deref(),
        params.channel.as_deref(),
    )
    .await?;
    Ok(Json(Value::Array(rows)).into_response())
}

async fn require_manage(
    headers: &HeaderMap,
    state: &AppState,
    company_hint: i64,
) -> Result<i64, Response> {
    let actor = authorized_actor(headers, state)
        .await
        .map_err(IntoResponse::into_response)?;
    let company = if company_hint == 0 {
        actor.company_id
    } else {
        company_hint
    };
    if !actor.is_superuser {
        let subject = authenticate(headers, state)
            .await
            .map_err(IntoResponse::into_response)?;
        let legacy_admin: bool = db(sqlx::query_scalar(
            r#"SELECT EXISTS (SELECT 1 FROM "account" a JOIN "user" u ON u.id=a."userId"
              LEFT JOIN user_companies uc ON uc.user_id=u.id AND uc.company_id=$2
              WHERE a."providerId"='clerk' AND a."accountId"=$1
                AND (lower(coalesce(uc.role,'')) IN ('admin','administrator','administrador')
                  OR lower(coalesce(u.role,'')) IN ('admin','administrator','administrador')))"#,
        )
        .bind(&subject)
        .bind(company)
        .fetch_one(&state.db)
        .await)?;
        if !legacy_admin {
            super::super::super::supply::require_explicit_capability(
                &state.db,
                company,
                &subject,
                "marketing.ads_safety_manage",
            )
            .await?;
        }
    }
    Ok(company)
}

fn clean(value: Option<&str>) -> Option<String> {
    value
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_owned)
}

#[derive(Default)]
struct Stats {
    gross_orders: BTreeSet<i64>,
    cancelled_orders: BTreeSet<i64>,
    gross_revenue: f64,
    cancelled_revenue: f64,
}

#[derive(Default)]
struct Item {
    code: Option<String>,
    quantity: f64,
    price: f64,
}

pub(crate) async fn calculate_and_persist(
    state: &AppState,
    company: i64,
    end_date: NaiveDate,
    window_days: i32,
    product_sku: Option<&str>,
    channel: Option<&str>,
) -> Result<Vec<Value>, Response> {
    let mut tx = db(state.db.begin().await)?;
    let result = calculate_in_transaction(
        &mut tx,
        company,
        end_date,
        window_days,
        product_sku,
        channel,
    )
    .await?;
    db(tx.commit().await)?;
    Ok(result)
}

pub(crate) async fn calculate_in_transaction(
    tx: &mut Transaction<'_, Postgres>,
    company: i64,
    end_date: NaiveDate,
    window_days: i32,
    product_sku: Option<&str>,
    channel: Option<&str>,
) -> Result<Vec<Value>, Response> {
    let start_date = end_date - Duration::days(i64::from(window_days - 1));
    let sku_filter = clean(product_sku);
    let channel = channel
        .map(str::to_uppercase)
        .unwrap_or_else(|| "GLOBAL".to_owned());

    let inventory = db(sqlx::query(
        "SELECT btrim(sku) AS sku, material_id::text AS material_id FROM inventory WHERE company_id=$1",
    ).bind(company).fetch_all(&mut **tx).await)?;
    let mut sku_aliases = BTreeSet::new();
    let mut material_to_sku = HashMap::new();
    for row in inventory {
        let sku: Option<String> = db(row.try_get("sku"))?;
        let Some(sku) = sku.filter(|value| !value.is_empty()) else {
            continue;
        };
        sku_aliases.insert(sku.clone());
        let material: Option<String> = db(row.try_get("material_id"))?;
        if let Some(material) = material {
            material_to_sku.insert(material.trim().to_owned(), sku);
        }
    }

    let sales = db(sqlx::query(
        "SELECT id::bigint AS id, lower(coalesce(status,'')) AS status, items FROM sales WHERE company_id=$1 AND issue_date::date BETWEEN $2 AND $3 ORDER BY issue_date,id",
    ).bind(company).bind(start_date).bind(end_date).fetch_all(&mut **tx).await)?;
    let ids: Vec<i64> = sales
        .iter()
        .map(|row| row.try_get("id").map_err(|_| internal()))
        .collect::<Result<_, _>>()?;
    let item_rows = if ids.is_empty() {
        Vec::new()
    } else {
        db(sqlx::query("SELECT sale_id::bigint AS sale_id, code, quantity::float8 AS quantity, price::float8 AS price FROM sale_items WHERE company_id=$1 AND sale_id=ANY($2) ORDER BY id")
            .bind(company).bind(&ids).fetch_all(&mut **tx).await)?
    };
    let mut normalized: HashMap<i64, Vec<Item>> = HashMap::new();
    for row in item_rows {
        let sale_id: i64 = db(row.try_get("sale_id"))?;
        normalized.entry(sale_id).or_default().push(Item {
            code: db(row.try_get("code"))?,
            quantity: db(row.try_get("quantity"))?,
            price: db(row.try_get("price"))?,
        });
    }

    let mut stats: BTreeMap<String, Stats> = BTreeMap::new();
    for sale in sales {
        let sale_id: i64 = db(sale.try_get("id"))?;
        let status: String = db(sale.try_get("status"))?;
        let is_cancelled = [
            "cancel",
            "cancelad",
            "cancelled",
            "canceled",
            "estorn",
            "devol",
            "devold",
            "chargeback",
        ]
        .iter()
        .any(|token| status.contains(token));
        let items = if let Some(items) = normalized.get(&sale_id).filter(|items| !items.is_empty())
        {
            items
                .iter()
                .map(|item| (item.code.clone(), item.quantity, item.price, 0.0))
                .collect::<Vec<_>>()
        } else {
            let raw: Option<String> = db(sale.try_get("items"))?;
            legacy_items(raw.as_deref())
        };
        let mut seen = BTreeSet::new();
        for (code, quantity, price, total) in items {
            let Some(code) = code
                .map(|value| value.trim().to_owned())
                .filter(|value| !value.is_empty())
            else {
                continue;
            };
            let canonical = if sku_aliases.contains(&code) {
                Some(code)
            } else {
                material_to_sku.get(&code).cloned()
            };
            let Some(sku) = canonical else { continue };
            if sku_filter.as_deref().is_some_and(|filter| filter != sku)
                || !seen.insert(sku.clone())
            {
                continue;
            }
            let revenue = if total != 0.0 {
                total
            } else {
                price * quantity
            };
            let entry = stats.entry(sku).or_default();
            entry.gross_orders.insert(sale_id);
            entry.gross_revenue += revenue;
            if is_cancelled {
                entry.cancelled_orders.insert(sale_id);
                entry.cancelled_revenue += revenue;
            }
        }
    }

    let mut pending = Vec::with_capacity(stats.len());
    for (sku, values) in stats {
        let orders = if values.gross_orders.is_empty() {
            0.0
        } else {
            values.cancelled_orders.len() as f64 / values.gross_orders.len() as f64 * 100.0
        };
        let revenue = if values.gross_revenue > 0.0 {
            values.cancelled_revenue / values.gross_revenue * 100.0
        } else {
            0.0
        };
        let cancel_rate_orders = round(orders);
        let cancel_rate_revenue = round(revenue);
        let suggested = cancel_rate_orders.max(cancel_rate_revenue);
        pending.push((sku, cancel_rate_orders, cancel_rate_revenue, suggested));
    }
    if pending.is_empty() {
        return Ok(Vec::new());
    }
    let skus: Vec<String> = pending.iter().map(|row| row.0.clone()).collect();
    let cancel_orders: Vec<f64> = pending.iter().map(|row| row.1).collect();
    let cancel_revenue: Vec<f64> = pending.iter().map(|row| row.2).collect();
    let suggested_buffers: Vec<f64> = pending.iter().map(|row| row.3).collect();
    let rows = db(sqlx::query(
        r#"WITH input AS (
            SELECT * FROM UNNEST($2::text[], $3::float8[], $4::float8[], $5::float8[])
            AS t(product_sku, cancel_rate_orders, cancel_rate_revenue, suggested_buffer_percent)
        ), upserted AS (
            INSERT INTO ads_safety_profile(company_id,product_sku,channel,window_days,cancel_rate_orders,cancel_rate_revenue,suggested_buffer_percent,last_calculated_at,created_at,updated_at)
            SELECT $1, input.product_sku, $6, $7, input.cancel_rate_orders, input.cancel_rate_revenue, input.suggested_buffer_percent, now(), now(), now()
            FROM input WHERE true
            ON CONFLICT(company_id,product_sku,channel,window_days) DO UPDATE SET cancel_rate_orders=EXCLUDED.cancel_rate_orders,cancel_rate_revenue=EXCLUDED.cancel_rate_revenue,suggested_buffer_percent=EXCLUDED.suggested_buffer_percent,last_calculated_at=now(),updated_at=now()
            RETURNING jsonb_build_object('id',id,'product_sku',product_sku,'channel',channel,'marketplace',marketplace,'window_days',window_days,'cancel_rate_orders',cancel_rate_orders,'cancel_rate_revenue',cancel_rate_revenue,'suggested_buffer_percent',suggested_buffer_percent,'last_calculated_at',last_calculated_at,'created_at',created_at,'updated_at',updated_at) AS item
        )
        SELECT item FROM upserted"#,
    )
    .bind(company)
    .bind(&skus)
    .bind(&cancel_orders)
    .bind(&cancel_revenue)
    .bind(&suggested_buffers)
    .bind(&channel)
    .bind(window_days)
    .fetch_all(&mut **tx)
    .await)?;
    let mut output = Vec::with_capacity(rows.len());
    for row in rows {
        output.push(db(row.try_get("item"))?);
    }
    output.sort_by(|a: &Value, b: &Value| {
        b.get("suggested_buffer_percent")
            .and_then(Value::as_f64)
            .unwrap_or(0.0)
            .total_cmp(
                &a.get("suggested_buffer_percent")
                    .and_then(Value::as_f64)
                    .unwrap_or(0.0),
            )
            .then_with(|| {
                a.get("product_sku")
                    .and_then(Value::as_str)
                    .cmp(&b.get("product_sku").and_then(Value::as_str))
            })
    });
    Ok(output)
}

fn legacy_items(raw: Option<&str>) -> Vec<(Option<String>, f64, f64, f64)> {
    let Ok(value) = raw
        .map(serde_json::from_str::<Value>)
        .unwrap_or(Ok(Value::Null))
    else {
        return Vec::new();
    };
    let values = match value {
        Value::Array(items) => items,
        Value::Object(_) => vec![value],
        _ => Vec::new(),
    };
    values
        .into_iter()
        .filter_map(|value| {
            let code = value.get("code").map(|value| match value {
                Value::String(s) => s.clone(),
                other => other.to_string(),
            });
            if code.is_none() {
                return None;
            }
            let number = |name: &str| {
                value
                    .get(name)
                    .and_then(|v| {
                        v.as_f64()
                            .or_else(|| v.as_str().and_then(|s| s.parse().ok()))
                    })
                    .unwrap_or(0.0)
            };
            Some((code, number("quantity"), number("price"), number("total")))
        })
        .collect()
}

fn round(value: f64) -> f64 {
    format!("{value:.2}").parse().unwrap_or(value)
}
