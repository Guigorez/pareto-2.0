use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::post,
    Json, Router,
};
use chrono::NaiveDate;
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::{Postgres, Row, Transaction};
use std::{
    collections::{BTreeSet, HashMap},
    sync::Arc,
};

use crate::AppState;

type ApiResult = Result<Response, Response>;

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/ads/spend/batch", post(batch_upsert))
        .route(
            "/api/v1/ads/spend/:spend_id",
            axum::routing::delete(delete_spend),
        )
}

fn fail(status: StatusCode, detail: impl Into<String>) -> Response {
    (status, Json(json!({"detail": detail.into()}))).into_response()
}

fn internal() -> Response {
    fail(StatusCode::INTERNAL_SERVER_ERROR, "internal server error")
}

fn db<T>(result: Result<T, sqlx::Error>) -> Result<T, Response> {
    result.map_err(|error| {
        tracing::error!(%error, "failed to persist Ads spend");
        internal()
    })
}

#[derive(Deserialize)]
struct Batch {
    entries: Vec<Entry>,
}

#[derive(Deserialize)]
struct Entry {
    ads_group_id: Option<i64>,
    product_sku: String,
    channel: String,
    spend_date: String,
    budget: Option<f64>,
    spent: Option<f64>,
    orders_with_ads: Option<i64>,
    total_orders: Option<i64>,
    impressions: Option<i64>,
    clicks: Option<i64>,
    revenue: Option<f64>,
    items_sold: Option<i64>,
    add_to_cart: Option<i64>,
    marketplace: Option<String>,
    #[serde(default = "daily_category")]
    ads_category: String,
}

fn daily_category() -> String {
    "DIARIO".into()
}

fn parse_date(raw: &str) -> Result<NaiveDate, Response> {
    let date = raw
        .get(..10)
        .and_then(|part| NaiveDate::parse_from_str(part, "%Y-%m-%d").ok());
    date.filter(|value| value.to_string() == raw.get(..10).unwrap_or_default())
        .ok_or_else(|| fail(StatusCode::BAD_REQUEST, "invalid date value"))
}

fn normalize(raw: Option<&str>) -> Option<String> {
    raw.map(super::normalize_channel)
        .map(|value| value.trim().to_owned())
        .filter(|value| !value.is_empty())
}

fn response_value(row: &sqlx::postgres::PgRow) -> Result<Value, Response> {
    Ok(json!({
        "id": row.try_get::<i64, _>("id").map_err(|_| internal())?,
        "ads_group_id": row.try_get::<Option<i64>, _>("ads_group_id").map_err(|_| internal())?,
        "product_sku": row.try_get::<String, _>("product_sku").map_err(|_| internal())?,
        "channel": row.try_get::<String, _>("channel").map_err(|_| internal())?,
        "spend_date": row.try_get::<NaiveDate, _>("spend_date").map_err(|_| internal())?,
        "budget": row.try_get::<f64, _>("budget").map_err(|_| internal())?,
        "spent": row.try_get::<f64, _>("spent").map_err(|_| internal())?,
        "orders_with_ads": row.try_get::<i64, _>("orders_with_ads").map_err(|_| internal())?,
        "total_orders": row.try_get::<i64, _>("total_orders").map_err(|_| internal())?,
        "marketplace": row.try_get::<Option<String>, _>("marketplace").map_err(|_| internal())?,
    }))
}

pub(crate) async fn resolve_sku(
    tx: &mut Transaction<'_, Postgres>,
    company: i64,
    group_id: Option<i64>,
    fallback: &str,
) -> Result<String, Response> {
    let fallback = fallback.trim();
    let Some(group_id) = group_id else {
        return Ok(fallback.to_owned());
    };
    let members = db(sqlx::query(
        "SELECT btrim(product_sku) AS sku,is_primary FROM ads_product_group_items WHERE company_id=$1 AND group_id=$2 ORDER BY is_primary DESC,id",
    )
    .bind(company)
    .bind(group_id)
    .fetch_all(&mut **tx)
    .await)?;
    if let Some(primary) = members
        .iter()
        .find(|row| row.try_get::<bool, _>("is_primary").unwrap_or(false))
    {
        return db(primary.try_get::<String, _>("sku"));
    }
    if !fallback.is_empty() {
        return Ok(fallback.to_owned());
    }
    match members.first() {
        Some(first) => db(first.try_get::<String, _>("sku")),
        None => Ok(fallback.to_owned()),
    }
}

pub(crate) async fn group_members(
    tx: &mut Transaction<'_, Postgres>,
    company: i64,
    group_id: Option<i64>,
    sku: &str,
) -> Result<Vec<String>, Response> {
    let members = if let Some(group_id) = group_id {
        db(sqlx::query_scalar::<_, String>(
            "SELECT DISTINCT btrim(product_sku) FROM ads_product_group_items WHERE company_id=$1 AND group_id=$2 AND btrim(product_sku)<>'' ORDER BY 1",
        )
        .bind(company)
        .bind(group_id)
        .fetch_all(&mut **tx)
        .await)?
    } else {
        Vec::new()
    };
    Ok(if members.is_empty() {
        vec![sku.to_owned()]
    } else {
        members
    })
}

async fn batch_upsert(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<Batch>,
) -> ApiResult {
    let (company, subject) = super::weekly::context(&headers, &state, true).await?;
    let mut tx = db(state.db.begin().await)?;
    super::weekly::lock_weekly_writes(&mut tx, company).await?;
    let mut results = Vec::with_capacity(payload.entries.len());
    let mut dates = Vec::with_capacity(payload.entries.len());
    let mut skus = Vec::with_capacity(payload.entries.len());
    let mut spent_total = 0.0;
    let mut budget_total = 0.0;
    let group_ids: Vec<i64> = payload
        .entries
        .iter()
        .filter_map(|entry| entry.ads_group_id)
        .collect::<BTreeSet<_>>()
        .into_iter()
        .collect();
    let mut group_rows: HashMap<i64, Vec<(String, bool)>> = HashMap::new();
    if !group_ids.is_empty() {
        let rows = db(sqlx::query(
            "SELECT group_id::bigint AS group_id,btrim(product_sku) AS sku,is_primary FROM ads_product_group_items WHERE company_id=$1 AND group_id=ANY($2) ORDER BY group_id,is_primary DESC,id",
        )
        .bind(company)
        .bind(&group_ids)
        .fetch_all(&mut *tx)
        .await)?;
        for row in rows {
            let group_id: i64 = db(row.try_get("group_id"))?;
            let member: String = db(row.try_get("sku"))?;
            let primary: bool = db(row.try_get("is_primary"))?;
            group_rows
                .entry(group_id)
                .or_default()
                .push((member, primary));
        }
    }

    for entry in payload.entries {
        let date = parse_date(&entry.spend_date)?;
        let fallback = entry.product_sku.trim();
        let sku = if let Some(group_id) = entry.ads_group_id {
            let rows = group_rows.get(&group_id).map(Vec::as_slice).unwrap_or(&[]);
            if let Some((primary_sku, _)) = rows.iter().find(|(_, primary)| *primary) {
                primary_sku.clone()
            } else if !fallback.is_empty() {
                fallback.to_owned()
            } else {
                rows.first().map(|(member, _)| member.clone()).unwrap_or_default()
            }
        } else {
            fallback.to_owned()
        };
        let channel = normalize(entry.marketplace.as_deref())
            .or_else(|| normalize(Some(&entry.channel)))
            .unwrap_or_else(|| "GLOBAL".into());
        let marketplace =
            normalize(entry.marketplace.as_deref()).unwrap_or_else(|| channel.clone());
        dates.push(date);
        skus.push(entry.product_sku.trim().to_owned());
        spent_total += entry.spent.unwrap_or(0.0);
        budget_total += entry.budget.unwrap_or(0.0);

        let existing = db(sqlx::query(
            "SELECT id::bigint,import_managed FROM ad_spend WHERE company_id=$1 AND btrim(product_sku)=$2 AND channel=$3 AND spend_date=$4 ORDER BY id LIMIT 1 FOR UPDATE",
        )
        .bind(company)
        .bind(&sku)
        .bind(&channel)
        .bind(date)
        .fetch_optional(&mut *tx)
        .await)?;

        let id = if let Some(existing) = existing {
            let id: i64 = db(existing.try_get("id"))?;
            let managed: bool = db(existing.try_get("import_managed"))?;
            if managed && [entry.spent, entry.revenue].iter().any(Option::is_some)
                || managed
                    && [
                        entry.orders_with_ads,
                        entry.total_orders,
                        entry.impressions,
                        entry.clicks,
                        entry.items_sold,
                        entry.add_to_cart,
                    ]
                    .iter()
                    .any(Option::is_some)
            {
                return Err(fail(StatusCode::BAD_REQUEST, "Este total reúne origens de importação. Atualize o relatório da origem para preservar as demais parcelas."));
            }
            if managed {
                db(sqlx::query("UPDATE ad_spend SET budget=coalesce($1,budget),updated_at=now() WHERE id=$2 AND company_id=$3")
                    .bind(entry.budget).bind(id).bind(company).execute(&mut *tx).await)?;
                id
            } else {
                db(sqlx::query("UPDATE ad_spend SET ads_group_id=coalesce($1,ads_group_id),channel=$2,marketplace=$3,ads_category=CASE WHEN ads_category='MANUAL' OR $4='' THEN ads_category ELSE $4 END,budget=coalesce($5,budget),spent=coalesce($6,spent),orders_with_ads=coalesce($7,orders_with_ads),total_orders=coalesce($8,total_orders),impressions=coalesce($9,impressions),clicks=coalesce($10,clicks),revenue=coalesce($11,revenue),items_sold=coalesce($12,items_sold),add_to_cart=coalesce($13,add_to_cart),updated_at=now() WHERE id=$14 AND company_id=$15")
                    .bind(entry.ads_group_id).bind(&channel).bind(&marketplace).bind(&entry.ads_category)
                    .bind(entry.budget).bind(entry.spent).bind(entry.orders_with_ads).bind(entry.total_orders)
                    .bind(entry.impressions).bind(entry.clicks).bind(entry.revenue).bind(entry.items_sold)
                    .bind(entry.add_to_cart).bind(id).bind(company).execute(&mut *tx).await)?;
                id
            }
        } else {
            db(sqlx::query_scalar::<_, i64>("INSERT INTO ad_spend(company_id,ads_group_id,product_sku,channel,spend_date,marketplace,ads_category,import_managed,budget,spent,orders_with_ads,total_orders,impressions,clicks,revenue,items_sold,add_to_cart,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$6,$7,false,$8,$9,$10,$11,$12,$13,$14,$15,$16,now(),now()) RETURNING id::bigint")
                .bind(company).bind(entry.ads_group_id).bind(&sku).bind(&channel).bind(date).bind(&marketplace)
                .bind(&entry.ads_category).bind(entry.budget.unwrap_or(0.0)).bind(entry.spent.unwrap_or(0.0))
                .bind(entry.orders_with_ads.unwrap_or(0)).bind(entry.total_orders.unwrap_or(0))
                .bind(entry.impressions.unwrap_or(0)).bind(entry.clicks.unwrap_or(0))
                .bind(entry.revenue.unwrap_or(0.0)).bind(entry.items_sold.unwrap_or(0))
                .bind(entry.add_to_cart.unwrap_or(0)).fetch_one(&mut *tx).await)?
        };

        let row = db(sqlx::query("SELECT id::bigint,ads_group_id::bigint,product_sku,channel,spend_date,budget::float8,spent::float8,orders_with_ads::bigint,total_orders::bigint,marketplace FROM ad_spend WHERE id=$1 AND company_id=$2")
            .bind(id).bind(company).fetch_one(&mut *tx).await)?;
        let response = response_value(&row)?;
        let spend = super::weekly::SpendResponse {
            id,
            ads_group_id: db(row.try_get("ads_group_id"))?,
            product_sku: db(row.try_get("product_sku"))?,
            channel: db(row.try_get("channel"))?,
            spend_date: db(row.try_get("spend_date"))?,
            budget: db(row.try_get("budget"))?,
            spent: db(row.try_get("spent"))?,
            orders_with_ads: db(row.try_get("orders_with_ads"))?,
            total_orders: db(row.try_get("total_orders"))?,
            marketplace: db(row.try_get("marketplace"))?,
        };
        if spend.orders_with_ads > 0 && spend.spent >= 0.0 {
            let members = if let Some(group_id) = spend.ads_group_id {
                let members: Vec<String> = group_rows
                    .get(&group_id)
                    .map(|rows| {
                        rows.iter()
                            .filter(|(member, _)| !member.is_empty())
                            .map(|(member, _)| member.clone())
                            .collect::<BTreeSet<_>>()
                            .into_iter()
                            .collect()
                    })
                    .unwrap_or_default();
                if members.is_empty() {
                    vec![spend.product_sku.clone()]
                } else {
                    members
                }
            } else {
                vec![spend.product_sku.clone()]
            };
            super::weekly::apply_ads_cost(&mut tx, company, &members, &spend).await?;
        }
        results.push(response);
    }

    let unique_skus: Vec<String> = skus.iter().fold(Vec::new(), |mut out, sku| {
        if !out.contains(sku) {
            out.push(sku.clone());
        }
        out
    });
    let dates: Vec<String> = dates.iter().map(ToString::to_string).collect();
    let from = dates.iter().min().cloned();
    let to = dates.iter().max().cloned();
    super::weekly::audit(
        &mut tx,
        company,
        &subject,
        &headers,
        "sales.ad_spend_batch_upserted",
        None,
        json!({"entry_count": results.len(), "sku_count": unique_skus.len(), "sku_sample": unique_skus.iter().take(25).collect::<Vec<_>>(), "date_range": {"from": from, "to": to}, "spent_total": spent_total, "budget_total": budget_total}),
        None,
    ).await?;
    db(tx.commit().await)?;
    Ok(Json(Value::Array(results)).into_response())
}

async fn delete_spend(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(spend_id): Path<i64>,
) -> ApiResult {
    let (company, subject) = super::weekly::context(&headers, &state, true).await?;
    let mut tx = db(state.db.begin().await)?;
    let before = db(sqlx::query("SELECT product_sku,channel,spend_date,budget::float8,spent::float8 FROM ad_spend WHERE company_id=$1 AND id=$2 FOR UPDATE")
        .bind(company).bind(spend_id).fetch_optional(&mut *tx).await)?;
    let Some(before) = before else {
        return Err(fail(StatusCode::NOT_FOUND, "Registro não encontrado"));
    };
    let sku: String = db(before.try_get("product_sku"))?;
    let channel: String = db(before.try_get("channel"))?;
    let spend_date: NaiveDate = db(before.try_get("spend_date"))?;
    let budget: f64 = db(before.try_get("budget"))?;
    let spent: f64 = db(before.try_get("spent"))?;
    db(
        sqlx::query("DELETE FROM ad_spend WHERE company_id=$1 AND id=$2")
            .bind(company)
            .bind(spend_id)
            .execute(&mut *tx)
            .await,
    )?;
    super::weekly::audit(
        &mut tx,
        company,
        &subject,
        &headers,
        "sales.ad_spend_deleted",
        Some(&sku),
        json!({"before": {"product_sku": sku, "channel": channel, "spend_date": spend_date.to_string(), "budget": budget, "spent": spent}}),
        Some(spend_id),
    ).await?;
    db(tx.commit().await)?;
    Ok(Json(json!({"ok": true})).into_response())
}
