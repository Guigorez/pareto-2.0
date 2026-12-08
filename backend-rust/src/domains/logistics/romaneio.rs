use super::support::{bad_request, internal, not_found, require};
use crate::AppState;
use axum::{
    extract::{Path, Query, Request, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{delete, get, post},
    Json, Router,
};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use std::{collections::HashMap, sync::Arc};
#[derive(Deserialize, Default)]
struct Filters {
    q: Option<String>,
    source_type: Option<String>,
    validation_status: Option<String>,
    lisa_status: Option<String>,
    expects_physical_return: Option<bool>,
    has_evidence: Option<bool>,
    reason: Option<String>,
    date_from: Option<chrono::NaiveDate>,
    date_to: Option<chrono::NaiveDate>,
    skip: Option<i64>,
    limit: Option<i64>,
}
pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/romaneio/imports/shopee", post(not_migrated))
        .route("/api/v1/romaneio/imports", get(batches))
        .route("/api/v1/romaneio/summary", get(summary))
        .route("/api/v1/romaneio/items", get(items))
        .route("/api/v1/romaneio/items/:item_id", get(detail).patch(update))
        .route(
            "/api/v1/romaneio/items/:item_id/evidences",
            post(not_migrated),
        )
        .route(
            "/api/v1/romaneio/evidences/:evidence_id/file",
            get(not_migrated),
        )
        .route(
            "/api/v1/romaneio/evidences/:evidence_id",
            delete(not_migrated),
        )
        .route("/api/v1/romaneio/export", get(not_migrated))
}
async fn not_migrated(State(s): State<Arc<AppState>>, req: Request) -> Result<Response, Response> {
    let capability = if req.method() == axum::http::Method::GET {
        "operations.view"
    } else {
        "operations.manage"
    };
    let _ = require(req.headers(), &s, capability).await?;
    Ok((StatusCode::SERVICE_UNAVAILABLE,Json(json!({"detail":"This Romaneio operation requires the OOXML parser or private evidence-storage adapter, which is not configured in the Rust service."}))).into_response())
}
async fn batches(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<HashMap<String, String>>,
) -> Result<Json<Vec<Value>>, Response> {
    let (c, _) = require(&headers, &s, "operations.view").await?;
    let limit = q
        .get("limit")
        .and_then(|x| x.parse::<i64>().ok())
        .unwrap_or(50)
        .clamp(1, 500);
    let rows=sqlx::query("SELECT to_jsonb(b) AS data FROM romaneio_import_batches b WHERE company_id=$1 ORDER BY created_at DESC,id DESC LIMIT $2").bind(c).bind(limit).fetch_all(&s.db).await.map_err(|_|internal())?;
    Ok(Json(
        rows.into_iter()
            .map(|r| {
                let mut v = r.try_get::<Value, _>("data").unwrap_or(Value::Null);
                if let Some(o) = v.as_object_mut() {
                    let raw = o.remove("skipped_summary_json").unwrap_or(json!("{}"));
                    o.insert(
                        "skipped_summary".into(),
                        serde_json::from_str(raw.as_str().unwrap_or("{}")).unwrap_or(json!({})),
                    );
                }
                v
            })
            .collect(),
    ))
}
async fn fetch_items(
    s: &AppState,
    c: i64,
    f: &Filters,
    limit: i64,
    skip: i64,
) -> Result<(Vec<Value>, i64), Response> {
    let pat =
        f.q.as_ref()
            .map(|q| format!("%{}%", q.replace('%', "\\%").replace('_', "\\_")));
    let source = f
        .source_type
        .as_ref()
        .map(|v| format!("%\"{}\"%", v.replace('%', "\\%").replace('_', "\\_")));
    let date_to = f.date_to.and_then(|d| d.succ_opt());
    let filter="i.company_id=$1 AND ($2::text IS NULL OR (i.order_id ILIKE $2 ESCAPE '\\\\' OR COALESCE(i.return_id,'') ILIKE $2 ESCAPE '\\\\' OR i.sku ILIKE $2 ESCAPE '\\\\' OR COALESCE(i.parent_sku,'') ILIKE $2 ESCAPE '\\\\' OR COALESCE(i.product_name,'') ILIKE $2 ESCAPE '\\\\' OR COALESCE(i.outbound_tracking_code,'') ILIKE $2 ESCAPE '\\\\' OR COALESCE(i.return_tracking_code,'') ILIKE $2 ESCAPE '\\\\')) AND ($3::text IS NULL OR i.source_types_json LIKE $3 ESCAPE '\\\\') AND ($4::text IS NULL OR i.validation_status=$4) AND ($5::text IS NULL OR i.lisa_status=$5) AND ($6::bool IS NULL OR i.expects_physical_return=$6) AND ($7::bool IS NULL OR (($7 AND COALESCE(ec.n,0)>0) OR (NOT $7 AND COALESCE(ec.n,0)=0))) AND ($8::text IS NULL OR COALESCE(NULLIF(i.revised_reason,''),NULLIF(i.shopee_return_reason,''),NULLIF(i.cancellation_reason,''),'Não informado')=$8) AND ($9::date IS NULL OR COALESCE(i.return_requested_at,i.shipped_at,i.order_created_at,i.created_at)>=$9) AND ($10::date IS NULL OR COALESCE(i.return_requested_at,i.shipped_at,i.order_created_at,i.created_at)<$10)";
    let count=sqlx::query(&format!("SELECT COUNT(DISTINCT i.id)::bigint FROM romaneio_items i LEFT JOIN (SELECT item_id,COUNT(*) n FROM romaneio_evidences WHERE company_id=$1 GROUP BY item_id) ec ON ec.item_id=i.id WHERE {filter}" )).bind(c).bind(&pat).bind(&source).bind(&f.validation_status).bind(&f.lisa_status).bind(f.expects_physical_return).bind(f.has_evidence).bind(&f.reason).bind(f.date_from).bind(date_to).fetch_one(&s.db).await.map_err(|_|internal())?.try_get::<i64,_>(0).map_err(|_|internal())?;
    let out=sqlx::query(&format!("SELECT to_jsonb(i) AS data,COALESCE(ec.n,0)::bigint AS evidence_count,COALESCE(NULLIF(i.revised_reason,''),NULLIF(i.shopee_return_reason,''),NULLIF(i.cancellation_reason,''),'Não informado') AS effective_reason FROM romaneio_items i LEFT JOIN (SELECT item_id,COUNT(*) n FROM romaneio_evidences WHERE company_id=$1 GROUP BY item_id) ec ON ec.item_id=i.id WHERE {filter} ORDER BY COALESCE(i.return_requested_at,i.created_at) DESC,i.id DESC OFFSET $11 LIMIT $12" )).bind(c).bind(&pat).bind(&source).bind(&f.validation_status).bind(&f.lisa_status).bind(f.expects_physical_return).bind(f.has_evidence).bind(&f.reason).bind(f.date_from).bind(date_to).bind(skip).bind(limit).fetch_all(&s.db).await.map_err(|_|internal())?;
    let items: Vec<Value> = out
        .into_iter()
        .map(|r| {
            let mut v = r.try_get::<Value, _>("data").unwrap_or(Value::Null);
            if let Some(o) = v.as_object_mut() {
                let src = o.remove("source_types_json").unwrap_or(json!("[]"));
                o.insert(
                    "source_types".into(),
                    serde_json::from_str(src.as_str().unwrap_or("[]")).unwrap_or(json!([])),
                );
                o.insert(
                    "effective_reason".into(),
                    r.try_get::<String, _>("effective_reason")
                        .unwrap_or_default()
                        .into(),
                );
                o.insert(
                    "evidence_count".into(),
                    r.try_get::<i64, _>("evidence_count").unwrap_or(0).into(),
                );
            }
            v
        })
        .collect();
    Ok((items, count))
}
async fn items(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(f): Query<Filters>,
) -> Result<Json<Value>, Response> {
    let (c, _) = require(&headers, &s, "operations.view").await?;
    if f.date_from.zip(f.date_to).is_some_and(|(a, b)| a > b) {
        return Err(bad_request("date_from must be <= date_to"));
    }
    let lim = f.limit.unwrap_or(50).clamp(1, 500);
    let skip = f.skip.unwrap_or(0).max(0);
    let (data, total) = fetch_items(&s, c, &f, lim, skip).await?;
    Ok(Json(
        json!({"items":data,"total":total,"skip":skip,"limit":lim}),
    ))
}
async fn detail(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
) -> Result<Json<Value>, Response> {
    let (c, _) = require(&headers, &s, "operations.view").await?;
    let row=sqlx::query("SELECT to_jsonb(i) AS data,COALESCE(NULLIF(i.revised_reason,''),NULLIF(i.shopee_return_reason,''),NULLIF(i.cancellation_reason,''),'Não informado') effective_reason,(SELECT COUNT(*)::bigint FROM romaneio_evidences e WHERE e.company_id=i.company_id AND e.item_id=i.id) evidence_count FROM romaneio_items i WHERE i.company_id=$1 AND i.id=$2").bind(c).bind(id).fetch_optional(&s.db).await.map_err(|_|internal())?.ok_or_else(||not_found("Item não encontrado"))?;
    let mut v = row.try_get::<Value, _>("data").map_err(|_| internal())?;
    if let Some(o) = v.as_object_mut() {
        let src = o.remove("source_types_json").unwrap_or(json!("[]"));
        o.insert(
            "source_types".into(),
            serde_json::from_str(src.as_str().unwrap_or("[]")).unwrap_or(json!([])),
        );
        o.insert(
            "effective_reason".into(),
            row.try_get::<String, _>("effective_reason")
                .unwrap_or_default()
                .into(),
        );
        o.insert(
            "evidence_count".into(),
            row.try_get::<i64, _>("evidence_count").unwrap_or(0).into(),
        );
        let ev=sqlx::query("SELECT id,item_id,kind,file_name,mime_type,size_bytes,caption,uploaded_by,created_at FROM romaneio_evidences WHERE company_id=$1 AND item_id=$2 ORDER BY id DESC").bind(c).bind(id).fetch_all(&s.db).await.map_err(|_|internal())?;
        o.insert("evidences".into(),json!(ev.iter().map(|e|json!({"id":e.try_get::<i32,_>("id").ok(),"item_id":id,"kind":e.try_get::<String,_>("kind").ok(),"file_name":e.try_get::<String,_>("file_name").ok(),"mime_type":e.try_get::<String,_>("mime_type").ok(),"size_bytes":e.try_get::<i64,_>("size_bytes").ok(),"caption":e.try_get::<Option<String>,_>("caption").ok().flatten(),"uploaded_by":e.try_get::<Option<String>,_>("uploaded_by").ok().flatten(),"created_at":e.try_get::<chrono::DateTime<chrono::Utc>,_>("created_at").ok(),"download_url":format!("/api/v1/romaneio/evidences/{}/file",e.try_get::<i32,_>("id").unwrap_or_default())})).collect::<Vec<_>>()));
    }
    Ok(Json(v))
}
async fn update(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
    Json(p): Json<Value>,
) -> Result<Json<Value>, Response> {
    let (c, user) = require(&headers, &s, "operations.manage").await?;
    let allowed = [
        "validation_status",
        "revised_reason",
        "validation_notes",
        "lisa_status",
        "lisa_received_at",
        "lisa_reference",
        "lisa_notes",
    ];
    let Some(m) = p.as_object() else {
        return Err(bad_request("JSON object required"));
    };
    if m.keys().any(|k| !allowed.contains(&k.as_str())) {
        return Err(bad_request("unknown update field"));
    }
    if m.get("validation_status").is_some_and(|v| {
        !matches!(
            v.as_str(),
            Some("pending" | "valid" | "divergent" | "disputed" | "not_applicable")
        )
    }) || m.get("lisa_status").is_some_and(|v| {
        !matches!(
            v.as_str(),
            Some("not_checked" | "awaiting" | "received" | "divergent" | "not_applicable")
        )
    }) {
        return Err(bad_request("invalid status"));
    }
    let patch = p.to_string();
    let r=sqlx::query("UPDATE romaneio_items SET validation_status=CASE WHEN $3::jsonb?'validation_status' THEN $3->>'validation_status' ELSE validation_status END,revised_reason=CASE WHEN $3::jsonb?'revised_reason' THEN $3->>'revised_reason' ELSE revised_reason END,validation_notes=CASE WHEN $3::jsonb?'validation_notes' THEN $3->>'validation_notes' ELSE validation_notes END,lisa_status=CASE WHEN $3::jsonb?'lisa_status' THEN $3->>'lisa_status' ELSE lisa_status END,lisa_received_at=CASE WHEN $3::jsonb?'lisa_received_at' THEN ($3->>'lisa_received_at')::timestamptz ELSE lisa_received_at END,lisa_reference=CASE WHEN $3::jsonb?'lisa_reference' THEN $3->>'lisa_reference' ELSE lisa_reference END,lisa_notes=CASE WHEN $3::jsonb?'lisa_notes' THEN $3->>'lisa_notes' ELSE lisa_notes END,validated_by=CASE WHEN $3::jsonb?'validation_status' THEN CASE WHEN $3->>'validation_status'='pending' THEN NULL ELSE $4 END ELSE validated_by END,validated_at=CASE WHEN $3::jsonb?'validation_status' THEN CASE WHEN $3->>'validation_status'='pending' THEN NULL ELSE NOW() END ELSE validated_at END,lisa_updated_by=CASE WHEN $3::jsonb?'lisa_status' OR $3::jsonb?'lisa_received_at' OR $3::jsonb?'lisa_reference' OR $3::jsonb?'lisa_notes' THEN $4 ELSE lisa_updated_by END,lisa_updated_at=CASE WHEN $3::jsonb?'lisa_status' OR $3::jsonb?'lisa_received_at' OR $3::jsonb?'lisa_reference' OR $3::jsonb?'lisa_notes' THEN NOW() ELSE lisa_updated_at END,updated_at=NOW() WHERE company_id=$1 AND id=$2").bind(c).bind(id).bind(patch).bind(user).execute(&s.db).await.map_err(|_|internal())?;
    if r.rows_affected() == 0 {
        return Err(not_found("Item não encontrado"));
    }
    detail(State(s), headers, Path(id)).await
}
async fn summary(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Value>, Response> {
    let (c, _) = require(&headers, &s, "operations.view").await?;
    let row=sqlx::query("SELECT COUNT(DISTINCT i.id)::bigint total_items,COUNT(DISTINCT i.id) FILTER(WHERE i.expects_physical_return)::bigint physical_return_count,COUNT(DISTINCT i.id) FILTER(WHERE NOT i.expects_physical_return)::bigint no_physical_return_count,COUNT(DISTINCT i.id) FILTER(WHERE i.validation_status='pending')::bigint validation_pending,COUNT(DISTINCT i.id) FILTER(WHERE i.validation_status='valid')::bigint validation_valid,COUNT(DISTINCT i.id) FILTER(WHERE i.validation_status='divergent')::bigint validation_divergent,COUNT(DISTINCT i.id) FILTER(WHERE i.validation_status='disputed')::bigint validation_disputed,COUNT(DISTINCT i.id) FILTER(WHERE i.validation_status='not_applicable')::bigint validation_not_applicable,COUNT(DISTINCT i.id) FILTER(WHERE i.lisa_status='not_checked')::bigint lisa_not_checked,COUNT(DISTINCT i.id) FILTER(WHERE i.lisa_status='awaiting')::bigint lisa_awaiting,COUNT(DISTINCT i.id) FILTER(WHERE i.lisa_status='received')::bigint lisa_received,COUNT(DISTINCT i.id) FILTER(WHERE i.lisa_status='divergent')::bigint lisa_divergent,COUNT(DISTINCT i.id) FILTER(WHERE i.lisa_status='not_applicable')::bigint lisa_not_applicable,COUNT(DISTINCT e.item_id)::bigint with_evidence_count,COUNT(DISTINCT i.id) FILTER(WHERE i.expects_physical_return AND e.item_id IS NULL)::bigint without_evidence_physical_count,COALESCE((SELECT SUM(refund_amount)::float8 FROM romaneio_items WHERE company_id=$1),0)::float8 total_refund_amount FROM romaneio_items i LEFT JOIN romaneio_evidences e ON e.company_id=i.company_id AND e.item_id=i.id WHERE i.company_id=$1").bind(c).fetch_one(&s.db).await.map_err(|_|internal())?;
    let reasons=sqlx::query("SELECT COALESCE(NULLIF(revised_reason,''),NULLIF(shopee_return_reason,''),NULLIF(cancellation_reason,''),'Não informado') reason,COUNT(*)::bigint count,COUNT(*) FILTER(WHERE expects_physical_return)::bigint physical_count,COALESCE(SUM(refund_amount),0)::float8 total_refund_amount FROM romaneio_items WHERE company_id=$1 GROUP BY 1 ORDER BY count DESC,reason").bind(c).fetch_all(&s.db).await.map_err(|_|internal())?;
    let val = json!({"pending":row.try_get::<i64,_>("validation_pending").unwrap_or(0),"valid":row.try_get::<i64,_>("validation_valid").unwrap_or(0),"divergent":row.try_get::<i64,_>("validation_divergent").unwrap_or(0),"disputed":row.try_get::<i64,_>("validation_disputed").unwrap_or(0),"not_applicable":row.try_get::<i64,_>("validation_not_applicable").unwrap_or(0)});
    let lisa = json!({"not_checked":row.try_get::<i64,_>("lisa_not_checked").unwrap_or(0),"awaiting":row.try_get::<i64,_>("lisa_awaiting").unwrap_or(0),"received":row.try_get::<i64,_>("lisa_received").unwrap_or(0),"divergent":row.try_get::<i64,_>("lisa_divergent").unwrap_or(0),"not_applicable":row.try_get::<i64,_>("lisa_not_applicable").unwrap_or(0)});
    let breakdown=reasons.iter().map(|r|json!({"reason":r.try_get::<String,_>("reason").unwrap_or_default(),"count":r.try_get::<i64,_>("count").unwrap_or(0),"physical_count":r.try_get::<i64,_>("physical_count").unwrap_or(0),"total_refund_amount":r.try_get::<f64,_>("total_refund_amount").unwrap_or(0.)})).collect::<Vec<_>>();
    Ok(Json(
        json!({"total_items":row.try_get::<i64,_>("total_items").unwrap_or(0),"physical_return_count":row.try_get::<i64,_>("physical_return_count").unwrap_or(0),"no_physical_return_count":row.try_get::<i64,_>("no_physical_return_count").unwrap_or(0),"validation_counts":val,"with_evidence_count":row.try_get::<i64,_>("with_evidence_count").unwrap_or(0),"without_evidence_physical_count":row.try_get::<i64,_>("without_evidence_physical_count").unwrap_or(0),"lisa_counts":lisa,"total_refund_amount":row.try_get::<f64,_>("total_refund_amount").unwrap_or(0.),"reasons_breakdown":breakdown}),
    ))
}
