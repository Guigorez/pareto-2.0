use super::support::{bad_request, internal, not_found, require};
use crate::AppState;
use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    response::Response,
    routing::{get, patch},
    Json, Router,
};
use chrono::{DateTime, NaiveDate, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use std::{collections::HashMap, sync::Arc};

#[derive(Deserialize)]
struct Create {
    order_id: Option<String>,
    customer_name: String,
    product_name: Option<String>,
    sku: Option<String>,
    amount: f64,
    reason: String,
    details: Option<String>,
    request_date: Option<DateTime<Utc>>,
}
#[derive(Deserialize)]
struct Update {
    status: Option<String>,
    details: Option<String>,
    amount: Option<f64>,
    reason: Option<String>,
}
#[derive(Deserialize)]
struct List {
    skip: Option<i64>,
    limit: Option<i64>,
    status: Option<String>,
    start_date: Option<NaiveDate>,
    end_date: Option<NaiveDate>,
}
pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/refunds/", get(list).post(create))
        .route("/api/v1/refunds/stats", get(stats))
        .route("/api/v1/refunds/analytics/offenders", get(offenders))
        .route("/api/v1/refunds/:refund_id", patch(update).delete(remove))
}

async fn list(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<List>,
) -> Result<Json<Vec<Value>>, Response> {
    let (company, _) = require(&headers, &s, "finance.view").await?;
    let limit = q.limit.unwrap_or(100).clamp(1, 500);
    let skip = q.skip.unwrap_or(0).max(0);
    if q.start_date.zip(q.end_date).is_some_and(|(a, b)| a > b) {
        return Err(bad_request("start_date must be <= end_date"));
    }
    let rows=sqlx::query("SELECT id,company_id,order_id,customer_name,product_name,sku,request_date,amount::float8 amount,reason,status,details,created_at,updated_at FROM refunds WHERE company_id=$1 AND ($2::text IS NULL OR status=$2) AND ($3::date IS NULL OR request_date >= $3) AND ($4::date IS NULL OR request_date < ($4::date + INTERVAL '1 day')) ORDER BY request_date DESC NULLS LAST,id DESC OFFSET $5 LIMIT $6")
        .bind(company).bind(q.status).bind(q.start_date).bind(q.end_date).bind(skip).bind(limit).fetch_all(&s.db).await.map_err(|_|internal())?;
    Ok(Json(rows.into_iter().map(|r| row_json(&r)).collect()))
}
async fn create(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(p): Json<Create>,
) -> Result<(StatusCode, Json<Value>), Response> {
    let (company, _) = require(&headers, &s, "finance.manage").await?;
    if p.customer_name.trim().is_empty()
        || p.reason.trim().is_empty()
        || !p.amount.is_finite()
        || p.amount < 0.
    {
        return Err(bad_request(
            "customer_name, reason and non-negative amount are required",
        ));
    }
    let row=sqlx::query("INSERT INTO refunds(company_id,order_id,customer_name,product_name,sku,request_date,amount,reason,status,details,created_at,updated_at) VALUES($1,$2,$3,$4,$5,COALESCE($6,NOW()),$7,$8,'PENDING',$9,NOW(),NOW()) RETURNING id,company_id,order_id,customer_name,product_name,sku,request_date,amount::float8 amount,reason,status,details,created_at,updated_at")
        .bind(company).bind(p.order_id).bind(p.customer_name.trim()).bind(p.product_name).bind(p.sku).bind(p.request_date).bind(p.amount).bind(p.reason.trim()).bind(p.details).fetch_one(&s.db).await.map_err(|_|internal())?;
    Ok((StatusCode::CREATED, Json(row_json(&row))))
}
async fn update(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
    Json(p): Json<Update>,
) -> Result<Json<Value>, Response> {
    let (company, _) = require(&headers, &s, "finance.manage").await?;
    if p.amount.is_some_and(|x| !x.is_finite() || x < 0.) {
        return Err(bad_request("amount must be non-negative"));
    }
    if p.status
        .as_ref()
        .is_some_and(|x| !matches!(x.as_str(), "PENDING" | "APPROVED" | "REJECTED"))
    {
        return Err(bad_request("invalid refund status"));
    }
    let row=sqlx::query("UPDATE refunds SET status=COALESCE($3,status),details=COALESCE($4,details),amount=COALESCE($5,amount),reason=COALESCE($6,reason),updated_at=NOW() WHERE company_id=$1 AND id=$2 RETURNING id,company_id,order_id,customer_name,product_name,sku,request_date,amount::float8 amount,reason,status,details,created_at,updated_at")
        .bind(company).bind(id).bind(p.status).bind(p.details).bind(p.amount).bind(p.reason).fetch_optional(&s.db).await.map_err(|_|internal())?.ok_or_else(||not_found("Refund not found"))?;
    Ok(Json(row_json(&row)))
}
async fn remove(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
) -> Result<Json<Value>, Response> {
    let (company, _) = require(&headers, &s, "finance.manage").await?;
    let n = sqlx::query("DELETE FROM refunds WHERE company_id=$1 AND id=$2")
        .bind(company)
        .bind(id)
        .execute(&s.db)
        .await
        .map_err(|_| internal())?
        .rows_affected();
    if n == 0 {
        return Err(not_found("Refund not found"));
    }
    Ok(Json(json!({"message":"Refund deleted successfully"})))
}
async fn stats(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Value>, Response> {
    let (company, _) = require(&headers, &s, "finance.view").await?;
    let r=sqlx::query("SELECT COALESCE(SUM(amount),0)::float8 volume,COUNT(*)::bigint requests_count,COALESCE(AVG(amount),0)::float8 average_ticket,COUNT(*) FILTER(WHERE status='PENDING')::bigint pending_count,COALESCE(SUM(amount) FILTER(WHERE request_date>=NOW()-INTERVAL '30 days'),0)::float8 current_volume,COALESCE(SUM(amount) FILTER(WHERE request_date>=NOW()-INTERVAL '60 days' AND request_date<NOW()-INTERVAL '30 days'),0)::float8 previous_volume FROM refunds WHERE company_id=$1")
        .bind(company).fetch_one(&s.db).await.map_err(|_|internal())?;
    let cur: f64 = r.try_get("current_volume").map_err(|_| internal())?;
    let prev: f64 = r.try_get("previous_volume").map_err(|_| internal())?;
    Ok(Json(
        json!({"volume":r.try_get::<f64,_>("volume").map_err(|_|internal())?,"volume_trend":if prev==0. {0.} else {(cur-prev)/prev*100.},"requests_count":r.try_get::<i64,_>("requests_count").map_err(|_|internal())?,"pending_count":r.try_get::<i64,_>("pending_count").map_err(|_|internal())?,"average_ticket":r.try_get::<f64,_>("average_ticket").map_err(|_|internal())?}),
    ))
}
async fn offenders(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<HashMap<String, String>>,
) -> Result<Json<Vec<Value>>, Response> {
    let (company, _) = require(&headers, &s, "finance.view").await?;
    let lim = q
        .get("limit")
        .and_then(|x| x.parse::<i64>().ok())
        .unwrap_or(5)
        .clamp(1, 100);
    let rows=sqlx::query("SELECT product_name,COUNT(*)::bigint count,COALESCE(SUM(amount),0)::float8 total_amount FROM refunds WHERE company_id=$1 AND product_name IS NOT NULL GROUP BY product_name ORDER BY total_amount DESC LIMIT $2").bind(company).bind(lim).fetch_all(&s.db).await.map_err(|_|internal())?;
    Ok(Json(rows.iter().map(|r|json!({"product_name":r.try_get::<String,_>("product_name").unwrap_or_default(),"count":r.try_get::<i64,_>("count").unwrap_or(0),"total_amount":r.try_get::<f64,_>("total_amount").unwrap_or(0.)})).collect()))
}
fn row_json(r: &sqlx::postgres::PgRow) -> Value {
    json!({"id":r.try_get::<i32,_>("id").ok(),"company_id":r.try_get::<i32,_>("company_id").ok(),"order_id":r.try_get::<Option<String>,_>("order_id").ok().flatten(),"customer_name":r.try_get::<String,_>("customer_name").ok(),"product_name":r.try_get::<Option<String>,_>("product_name").ok().flatten(),"sku":r.try_get::<Option<String>,_>("sku").ok().flatten(),"request_date":r.try_get::<Option<DateTime<Utc>>,_>("request_date").ok().flatten(),"amount":r.try_get::<f64,_>("amount").ok(),"reason":r.try_get::<String,_>("reason").ok(),"status":r.try_get::<String,_>("status").ok(),"details":r.try_get::<Option<String>,_>("details").ok().flatten(),"created_at":r.try_get::<Option<DateTime<Utc>>,_>("created_at").ok().flatten(),"updated_at":r.try_get::<Option<DateTime<Utc>>,_>("updated_at").ok().flatten()})
}
