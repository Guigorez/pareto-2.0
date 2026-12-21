//! Romaneio (Shopee return worksheet) import, evidence vault and export.
//!
//! Files are parsed with the shared tabular reader (CSV/XLSX), tenant scoped on
//! every query. Evidence bytes never live in the public `uploads` tree.

use super::support::{bad_request, internal, not_found, require};
use crate::AppState;
use axum::{
    body::Body,
    extract::{DefaultBodyLimit, Multipart, Path, Query, State},
    http::{header, HeaderMap, HeaderValue, StatusCode},
    response::{IntoResponse, Response},
    routing::{delete, get, post},
    Json, Router,
};
use chrono::{NaiveDate, NaiveDateTime};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use sqlx::{Postgres, Row};
use std::{
    collections::{BTreeMap, HashMap, HashSet},
    ffi::OsStr,
    fs,
    path::{Path as FsPath, PathBuf},
    sync::Arc,
};

const MAX_IMPORT_FILES: usize = 20;
const MAX_IMPORT_BYTES_PER_FILE: usize = 20 * 1024 * 1024;
const MAX_IMPORT_TOTAL_BYTES: usize = 60 * 1024 * 1024;
const MAX_IMPORT_REQUEST_BYTES: usize = MAX_IMPORT_TOTAL_BYTES + 1024 * 1024;
const MAX_EVIDENCE_BYTES: usize = 10 * 1024 * 1024;
const MAX_EVIDENCE_REQUEST_BYTES: usize = MAX_EVIDENCE_BYTES + 256 * 1024;
const EXPORT_ROW_LIMIT: i64 = 50_000;
const MARKETPLACE: &str = "shopee";
/// Legacy BIFF workbooks are OLE2 compound files; Shopee sometimes serves them
/// under an `.xlsx` name, so the signature is checked as well as the suffix.
const OLE2_SIGNATURE: [u8; 8] = [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1];
const LEGACY_XLS_ERROR: &str =
    "Formato .xls legado (BIFF) não é suportado; envie a planilha como .xlsx ou CSV.";
const EVIDENCE_KINDS: [&str; 4] = [
    "buyer_photo",
    "receiving_photo",
    "dispute_evidence",
    "other",
];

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
    format: Option<String>,
}

pub(super) fn router() -> Router<Arc<AppState>> {
    let imports = Router::new()
        .route("/api/v1/romaneio/imports/shopee", post(import_files))
        .layer(DefaultBodyLimit::max(MAX_IMPORT_REQUEST_BYTES));
    let evidences = Router::new()
        .route(
            "/api/v1/romaneio/items/:item_id/evidences",
            post(upload_evidence),
        )
        .layer(DefaultBodyLimit::max(MAX_EVIDENCE_REQUEST_BYTES));
    Router::new()
        .merge(imports)
        .merge(evidences)
        .route("/api/v1/romaneio/imports", get(batches))
        .route("/api/v1/romaneio/summary", get(summary))
        .route("/api/v1/romaneio/items", get(items))
        .route("/api/v1/romaneio/items/:item_id", get(detail).patch(update))
        .route(
            "/api/v1/romaneio/evidences/:evidence_id/file",
            get(evidence_file),
        )
        .route(
            "/api/v1/romaneio/evidences/:evidence_id",
            delete(delete_evidence),
        )
        .route("/api/v1/romaneio/export", get(export))
}

fn payload_too_large(message: &str) -> Response {
    (
        StatusCode::PAYLOAD_TOO_LARGE,
        Json(json!({"detail": message})),
    )
        .into_response()
}

fn unprocessable(message: &str) -> Response {
    (
        StatusCode::UNPROCESSABLE_ENTITY,
        Json(json!({"detail": message})),
    )
        .into_response()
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
    let filter="i.company_id=$1 AND ($2::text IS NULL OR (i.order_id ILIKE $2 ESCAPE '\\' OR COALESCE(i.return_id,'') ILIKE $2 ESCAPE '\\' OR i.sku ILIKE $2 ESCAPE '\\' OR COALESCE(i.parent_sku,'') ILIKE $2 ESCAPE '\\' OR COALESCE(i.product_name,'') ILIKE $2 ESCAPE '\\' OR COALESCE(i.outbound_tracking_code,'') ILIKE $2 ESCAPE '\\' OR COALESCE(i.return_tracking_code,'') ILIKE $2 ESCAPE '\\')) AND ($3::text IS NULL OR i.source_types_json LIKE $3 ESCAPE '\\') AND ($4::text IS NULL OR i.validation_status=$4) AND ($5::text IS NULL OR i.lisa_status=$5) AND ($6::bool IS NULL OR i.expects_physical_return=$6) AND ($7::bool IS NULL OR (($7 AND COALESCE(ec.n,0)>0) OR (NOT $7 AND COALESCE(ec.n,0)=0))) AND ($8::text IS NULL OR COALESCE(NULLIF(i.revised_reason,''),NULLIF(i.shopee_return_reason,''),NULLIF(i.cancellation_reason,''),'Não informado')=$8) AND ($9::date IS NULL OR COALESCE(i.return_requested_at,i.shipped_at,i.order_created_at,i.created_at)>=$9) AND ($10::date IS NULL OR COALESCE(i.return_requested_at,i.shipped_at,i.order_created_at,i.created_at)<$10)";
    let count=sqlx::query(&format!("SELECT COUNT(DISTINCT i.id)::bigint FROM romaneio_items i LEFT JOIN (SELECT item_id,COUNT(*) n FROM romaneio_evidences WHERE company_id=$1 GROUP BY item_id) ec ON ec.item_id=i.id WHERE {filter}" )).bind(c).bind(&pat).bind(&source).bind(&f.validation_status).bind(&f.lisa_status).bind(f.expects_physical_return).bind(f.has_evidence).bind(&f.reason).bind(&f.date_from).bind(date_to).fetch_one(&s.db).await.map_err(|_|internal())?.try_get::<i64,_>(0).map_err(|_|internal())?;
    let out=sqlx::query(&format!("SELECT to_jsonb(i) AS data,COALESCE(ec.n,0)::bigint AS evidence_count,COALESCE(NULLIF(i.revised_reason,''),NULLIF(i.shopee_return_reason,''),NULLIF(i.cancellation_reason,''),'Não informado') AS effective_reason FROM romaneio_items i LEFT JOIN (SELECT item_id,COUNT(*) n FROM romaneio_evidences WHERE company_id=$1 GROUP BY item_id) ec ON ec.item_id=i.id WHERE {filter} ORDER BY COALESCE(i.return_requested_at,i.created_at) DESC,i.id DESC OFFSET $11 LIMIT $12" )).bind(c).bind(&pat).bind(&source).bind(&f.validation_status).bind(&f.lisa_status).bind(f.expects_physical_return).bind(f.has_evidence).bind(&f.reason).bind(&f.date_from).bind(date_to).bind(skip).bind(limit).fetch_all(&s.db).await.map_err(|_|internal())?;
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

// ---------------------------------------------------------------------------
// Shopee import
// ---------------------------------------------------------------------------

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
struct ItemState {
    company_id: Option<i64>,
    marketplace: Option<String>,
    order_id: Option<String>,
    sku: Option<String>,
    return_id: Option<String>,
    parent_sku: Option<String>,
    product_name: Option<String>,
    variation_name: Option<String>,
    quantity: Option<i32>,
    returned_quantity: Option<i32>,
    source_types_json: Option<String>,
    expects_physical_return: Option<bool>,
    shopee_order_status: Option<String>,
    shopee_return_status: Option<String>,
    shopee_solution: Option<String>,
    shopee_failed_delivery_status: Option<String>,
    shopee_return_reason: Option<String>,
    cancellation_reason: Option<String>,
    buyer_return_notes: Option<String>,
    revised_reason: Option<String>,
    logistics_responsibility: Option<String>,
    outbound_tracking_code: Option<String>,
    return_tracking_code: Option<String>,
    return_shipping_option: Option<String>,
    return_tracking_status: Option<String>,
    order_created_at: Option<NaiveDateTime>,
    shipped_at: Option<NaiveDateTime>,
    return_requested_at: Option<NaiveDateTime>,
    return_delivered_at: Option<NaiveDateTime>,
    seller_action_due_at: Option<NaiveDateTime>,
    refund_amount: Option<f64>,
    order_paid_amount: Option<f64>,
    compensation_amount: Option<f64>,
    validation_status: Option<String>,
    validation_notes: Option<String>,
    validated_by: Option<String>,
    validated_at: Option<NaiveDateTime>,
    lisa_status: Option<String>,
    lisa_received_at: Option<NaiveDateTime>,
    lisa_reference: Option<String>,
    lisa_notes: Option<String>,
    lisa_updated_by: Option<String>,
    lisa_updated_at: Option<NaiveDateTime>,
    last_batch_id: Option<i64>,
}

impl ItemState {
    fn new_item(company_id: i64, parsed: &ParsedItem, source: &str, batch_id: i64) -> Self {
        let physical = parsed.expects_physical_return;
        Self {
            company_id: Some(company_id),
            marketplace: Some(MARKETPLACE.to_owned()),
            order_id: Some(parsed.order_id.clone()),
            sku: Some(parsed.sku.clone()),
            return_id: parsed.return_id.clone(),
            parent_sku: parsed.parent_sku.clone(),
            product_name: parsed.product_name.clone(),
            variation_name: parsed.variation_name.clone(),
            quantity: Some(parsed.quantity),
            returned_quantity: Some(parsed.returned_quantity),
            source_types_json: Some(json!([source]).to_string()),
            expects_physical_return: Some(physical),
            shopee_order_status: parsed.shopee_order_status.clone(),
            shopee_return_status: parsed.shopee_return_status.clone(),
            shopee_solution: parsed.shopee_solution.clone(),
            shopee_failed_delivery_status: parsed.shopee_failed_delivery_status.clone(),
            shopee_return_reason: parsed.shopee_return_reason.clone(),
            cancellation_reason: parsed.cancellation_reason.clone(),
            buyer_return_notes: parsed.buyer_return_notes.clone(),
            revised_reason: None,
            logistics_responsibility: parsed.logistics_responsibility.clone(),
            outbound_tracking_code: parsed.outbound_tracking_code.clone(),
            return_tracking_code: parsed.return_tracking_code.clone(),
            return_shipping_option: parsed.return_shipping_option.clone(),
            return_tracking_status: parsed.return_tracking_status.clone(),
            order_created_at: parsed.order_created_at,
            shipped_at: parsed.shipped_at,
            return_requested_at: parsed.return_requested_at,
            return_delivered_at: parsed.return_delivered_at,
            seller_action_due_at: parsed.seller_action_due_at,
            refund_amount: parsed.refund_amount,
            order_paid_amount: parsed.order_paid_amount,
            compensation_amount: parsed.compensation_amount,
            validation_status: Some(if physical {
                "pending".to_owned()
            } else {
                "not_applicable".to_owned()
            }),
            validation_notes: None,
            validated_by: None,
            validated_at: None,
            lisa_status: Some(if physical {
                "awaiting".to_owned()
            } else {
                "not_applicable".to_owned()
            }),
            lisa_received_at: None,
            lisa_reference: None,
            lisa_notes: None,
            lisa_updated_by: None,
            lisa_updated_at: None,
            last_batch_id: Some(batch_id),
        }
    }
}

#[derive(Clone, Debug, Default)]
struct ParsedItem {
    order_id: String,
    sku: String,
    return_id: Option<String>,
    parent_sku: Option<String>,
    product_name: Option<String>,
    variation_name: Option<String>,
    quantity: i32,
    returned_quantity: i32,
    expects_physical_return: bool,
    shopee_order_status: Option<String>,
    shopee_return_status: Option<String>,
    shopee_solution: Option<String>,
    shopee_failed_delivery_status: Option<String>,
    shopee_return_reason: Option<String>,
    cancellation_reason: Option<String>,
    buyer_return_notes: Option<String>,
    logistics_responsibility: Option<String>,
    outbound_tracking_code: Option<String>,
    return_tracking_code: Option<String>,
    return_shipping_option: Option<String>,
    return_tracking_status: Option<String>,
    order_created_at: Option<NaiveDateTime>,
    shipped_at: Option<NaiveDateTime>,
    return_requested_at: Option<NaiveDateTime>,
    return_delivered_at: Option<NaiveDateTime>,
    seller_action_due_at: Option<NaiveDateTime>,
    refund_amount: Option<f64>,
    order_paid_amount: Option<f64>,
    compensation_amount: Option<f64>,
}

#[derive(Clone, Debug, Default)]
struct ParseOutcome {
    source_type: String,
    total_rows: i64,
    items: Vec<ParsedItem>,
    skipped: BTreeMap<String, i64>,
}

fn strip_accent(character: char) -> char {
    match character {
        'á' | 'à' | 'â' | 'ã' | 'ä' | 'å' => 'a',
        'é' | 'è' | 'ê' | 'ë' => 'e',
        'í' | 'ì' | 'î' | 'ï' => 'i',
        'ó' | 'ò' | 'ô' | 'õ' | 'ö' => 'o',
        'ú' | 'ù' | 'û' | 'ü' => 'u',
        'ç' => 'c',
        'ñ' => 'n',
        'ý' | 'ÿ' => 'y',
        other => other,
    }
}

fn normalize_key(value: &str) -> String {
    let lowered = value
        .trim_matches(|c: char| c.is_whitespace() || c == '\u{feff}' || c == '\u{00a0}')
        .to_lowercase();
    let stripped = lowered.chars().map(strip_accent).collect::<String>();
    stripped.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn find_column(headers: &[String], aliases: &[&str]) -> Option<usize> {
    aliases.iter().find_map(|alias| {
        let alias = normalize_key(alias);
        headers.iter().position(|header| header == &alias)
    })
}

fn text_at(row: &[String], column: Option<usize>) -> Option<String> {
    let raw = row.get(column?)?.trim();
    if raw.is_empty() || raw == "-" {
        return None;
    }
    Some(raw.to_owned())
}

fn parse_number(raw: &str) -> Option<f64> {
    let mut cleaned = raw
        .trim()
        .trim_matches(|c: char| c.is_whitespace() || c == '\u{feff}' || c == '\u{00a0}')
        .replace("R$", "")
        .replace(' ', "");
    if cleaned.is_empty() || cleaned == "-" {
        return None;
    }
    if cleaned.contains(',') {
        cleaned = cleaned.replace('.', "").replace(',', ".");
    }
    cleaned.trim_start_matches('+').parse::<f64>().ok()
}

fn number_at(row: &[String], column: Option<usize>) -> Option<f64> {
    parse_number(&text_at(row, column)?)
}

fn parse_datetime(raw: &str) -> Option<NaiveDateTime> {
    let value = raw.trim();
    if value.is_empty() || value == "-" {
        return None;
    }
    for format in [
        "%Y-%m-%d %H:%M:%S",
        "%Y-%m-%dT%H:%M:%S%.f",
        "%Y-%m-%dT%H:%M:%S",
        "%Y-%m-%d %H:%M",
        "%Y-%m-%d",
    ] {
        if let Ok(value) = NaiveDateTime::parse_from_str(value, format) {
            return Some(value);
        }
        if let Ok(date) = NaiveDate::parse_from_str(value, format) {
            return date.and_hms_opt(0, 0, 0);
        }
    }
    for format in [
        "%d/%m/%Y %H:%M:%S",
        "%d/%m/%Y %H:%M",
        "%d/%m/%Y",
        "%m/%d/%Y %H:%M:%S",
        "%m/%d/%Y",
    ] {
        if let Ok(value) = NaiveDateTime::parse_from_str(value, format) {
            return Some(value);
        }
        if let Ok(date) = NaiveDate::parse_from_str(value, format) {
            return date.and_hms_opt(0, 0, 0);
        }
    }
    // Excel serial date (1900 date system with the 1899-12-30 offset).
    let serial = value.parse::<f64>().ok()?;
    if !serial.is_finite() || !(0.0..=2_958_465.0).contains(&serial) {
        return None;
    }
    let days = serial.floor() as i64;
    let seconds = ((serial - serial.floor()) * 86_400.0).round() as i64;
    NaiveDate::from_ymd_opt(1899, 12, 30)?
        .and_hms_opt(0, 0, 0)
        .map(|base| base + chrono::Duration::days(days) + chrono::Duration::seconds(seconds))
}

fn datetime_at(row: &[String], column: Option<usize>) -> Option<NaiveDateTime> {
    parse_datetime(&text_at(row, column)?)
}

/// Splits a cancellation text such as `"Cancelado. Motivo: Entrega mal sucedida"`
/// into its reason fragment.
fn reason_fragment(reason: &str) -> &str {
    let lowered = reason.to_ascii_lowercase();
    if let Some(position) = lowered.rfind("motivo") {
        let after = reason[position + "motivo".len()..].trim_start();
        let after = after
            .strip_prefix(':')
            .map(str::trim_start)
            .unwrap_or(after);
        return after.split('.').next().unwrap_or("").trim();
    }
    reason.split('.').next().unwrap_or("").trim()
}

fn reason_is(reason: Option<&str>, expected: &str) -> bool {
    reason.is_some_and(|reason| normalize_key(reason_fragment(reason)) == normalize_key(expected))
}

fn text_is(value: Option<&str>, expected: &str) -> bool {
    value.is_some_and(|value| normalize_key(value) == normalize_key(expected))
}

fn expects_physical_return(
    sources: &[String],
    solution: Option<&str>,
    status: Option<&str>,
    cancellation: Option<&str>,
) -> bool {
    if sources.iter().any(|source| source == "failed_delivery")
        || reason_is(cancellation, "Entrega mal sucedida")
    {
        return true;
    }
    text_is(solution, "Retorno e Reembolso")
        && !text_is(status, "Solicitação cancelada pelo comprador")
}

const ORDER_ID_ALIASES: &[&str] = &["ID do pedido", "Order ID"];
const RETURN_ID_ALIASES: &[&str] = &["ID da Devolução", "Return ID"];
const SOLUTION_ALIASES: &[&str] = &[
    "Solução para Retorno e Reembolso",
    "Return / Refund Solution",
    "Return/Refund Solution",
];
const RETURN_STATUS_ALIASES: &[&str] = &[
    "Status da Devolução / Reembolso",
    "Status da Devolução/Reembolso",
    "Return / Refund Status",
    "Return/Refund Status",
];
const FAILED_DELIVERY_ALIASES: &[&str] =
    &["Estado de Entrega Não Concluída", "Failed Delivery Status"];
const CANCEL_REASON_ALIASES: &[&str] = &["Cancelar Motivo", "Cancel Reason"];
const RETURN_REASON_ALIASES: &[&str] = &["Motivo da Devolução", "Return Reason"];
const SHIPPED_ALIASES: &[&str] = &["Tempo de Envio", "Ship Time"];
const QUANTITY_ALIASES: &[&str] = &["Quantidade", "Quantity"];
const RETURNED_QUANTITY_ALIASES: &[&str] = &["Quantidade de Devoluções", "Returned quantity"];
const VARIATION_SKU_ALIASES: &[&str] = &[
    "SKU da Variação",
    "Número de referência SKU",
    "SKU principal",
    "Nº de referência do SKU principal",
    "Variation SKU",
    "SKU Reference No.",
    "Parent SKU",
];
const PARENT_SKU_ALIASES: &[&str] = &[
    "SKU principal",
    "Nº de referência do SKU principal",
    "Parent SKU",
    "Parent SKU Reference No.",
];
const PRODUCT_NAME_ALIASES: &[&str] = &["Nome do Produto", "Product Name"];
const VARIATION_NAME_ALIASES: &[&str] = &["Nome da variação", "Variation Name"];
const ORDER_STATUS_ALIASES: &[&str] = &["Status do pedido", "Order Status"];
const BUYER_NOTES_ALIASES: &[&str] = &[
    "Observações da Devolução",
    "Observação do comprador",
    "Return Notes",
    "Buyer Note",
];
const LOGISTICS_RESPONSIBILITY_ALIASES: &[&str] =
    &["Responsabilidade Logística", "Logistics Responsibility"];
const TRACKING_ALIASES: &[&str] = &[
    "Número de rastreamento",
    "Número de rastreio",
    "Tracking Number",
];
const RETURN_TRACKING_ALIASES: &[&str] = &[
    "Número de rastreamento de devolução",
    "Return Tracking Number",
];
const RETURN_SHIPPING_OPTION_ALIASES: &[&str] =
    &["Opção de envio de devolução", "Return Shipping Option"];
const RETURN_TRACKING_STATUS_ALIASES: &[&str] = &[
    "Status de rastreamento de devolução",
    "Return Tracking Status",
];
const ORDER_CREATED_ALIASES: &[&str] = &["Data de criação do pedido", "Order Creation Time"];
const RETURN_REQUESTED_ALIASES: &[&str] = &["Tempo de envio de devolução", "Return Request Time"];
const RETURN_DELIVERED_ALIASES: &[&str] = &[
    "Tempo de entrega de devolução concluída",
    "Return Delivered Time",
];
const SELLER_ACTION_DUE_ALIASES: &[&str] =
    &["Ação do Vendedor solicitada até", "Seller Action Due Time"];
const REFUND_AMOUNT_ALIASES: &[&str] = &["Quantia total de reembolsos", "Total Refund Amount"];
const ORDER_PAID_ALIASES: &[&str] = &["Valor pago pelo comprador", "Order Paid Amount"];
const SUBTOTAL_ALIASES: &[&str] = &["Subtotal do produto", "Product Subtotal"];
const AGREED_PRICE_ALIASES: &[&str] = &["Preço acordado", "Agreed Price"];
const TOTAL_AMOUNT_ALIASES: &[&str] = &["Valor Total", "Total Amount"];
const COMPENSATION_ALIASES: &[&str] = &["Valor de compensação", "Compensation Amount"];

struct Columns {
    order_id: Option<usize>,
    return_id: Option<usize>,
    solution: Option<usize>,
    return_status: Option<usize>,
    failed_delivery: Option<usize>,
    cancel_reason: Option<usize>,
    return_reason: Option<usize>,
    shipped: Option<usize>,
    quantity: Option<usize>,
    returned_quantity: Option<usize>,
    sku: Option<usize>,
    parent_sku: Option<usize>,
    product_name: Option<usize>,
    variation_name: Option<usize>,
    order_status: Option<usize>,
    buyer_notes: Option<usize>,
    logistics_responsibility: Option<usize>,
    tracking: Option<usize>,
    return_tracking: Option<usize>,
    return_shipping_option: Option<usize>,
    return_tracking_status: Option<usize>,
    order_created: Option<usize>,
    return_requested: Option<usize>,
    return_delivered: Option<usize>,
    seller_action_due: Option<usize>,
    refund_amount: Option<usize>,
    order_paid: Option<usize>,
    subtotal: Option<usize>,
    agreed_price: Option<usize>,
    total_amount: Option<usize>,
    compensation: Option<usize>,
}

impl Columns {
    fn new(headers: &[String]) -> Self {
        Self {
            order_id: find_column(headers, ORDER_ID_ALIASES),
            return_id: find_column(headers, RETURN_ID_ALIASES),
            solution: find_column(headers, SOLUTION_ALIASES),
            return_status: find_column(headers, RETURN_STATUS_ALIASES),
            failed_delivery: find_column(headers, FAILED_DELIVERY_ALIASES),
            cancel_reason: find_column(headers, CANCEL_REASON_ALIASES),
            return_reason: find_column(headers, RETURN_REASON_ALIASES),
            shipped: find_column(headers, SHIPPED_ALIASES),
            quantity: find_column(headers, QUANTITY_ALIASES),
            returned_quantity: find_column(headers, RETURNED_QUANTITY_ALIASES),
            sku: find_column(headers, VARIATION_SKU_ALIASES),
            parent_sku: find_column(headers, PARENT_SKU_ALIASES),
            product_name: find_column(headers, PRODUCT_NAME_ALIASES),
            variation_name: find_column(headers, VARIATION_NAME_ALIASES),
            order_status: find_column(headers, ORDER_STATUS_ALIASES),
            buyer_notes: find_column(headers, BUYER_NOTES_ALIASES),
            logistics_responsibility: find_column(headers, LOGISTICS_RESPONSIBILITY_ALIASES),
            tracking: find_column(headers, TRACKING_ALIASES),
            return_tracking: find_column(headers, RETURN_TRACKING_ALIASES),
            return_shipping_option: find_column(headers, RETURN_SHIPPING_OPTION_ALIASES),
            return_tracking_status: find_column(headers, RETURN_TRACKING_STATUS_ALIASES),
            order_created: find_column(headers, ORDER_CREATED_ALIASES),
            return_requested: find_column(headers, RETURN_REQUESTED_ALIASES),
            return_delivered: find_column(headers, RETURN_DELIVERED_ALIASES),
            seller_action_due: find_column(headers, SELLER_ACTION_DUE_ALIASES),
            refund_amount: find_column(headers, REFUND_AMOUNT_ALIASES),
            order_paid: find_column(headers, ORDER_PAID_ALIASES),
            subtotal: find_column(headers, SUBTOTAL_ALIASES),
            agreed_price: find_column(headers, AGREED_PRICE_ALIASES),
            total_amount: find_column(headers, TOTAL_AMOUNT_ALIASES),
            compensation: find_column(headers, COMPENSATION_ALIASES),
        }
    }

    fn has_sku(&self) -> bool {
        self.sku.is_some()
    }
}

fn order_paid_amount(row: &[String], columns: &Columns) -> Option<f64> {
    let values = [
        columns.order_paid,
        columns.subtotal,
        columns.agreed_price,
        columns.total_amount,
    ]
    .into_iter()
    .map(|column| number_at(row, column))
    .collect::<Vec<_>>();
    let has_positive = values.iter().flatten().any(|value| *value > 0.0);
    values
        .into_iter()
        .flatten()
        .find(|value| *value != 0.0 || !has_positive)
}

fn parse_shopee_rows(rows: Vec<Vec<String>>) -> Result<ParseOutcome, String> {
    let header_index = rows
        .iter()
        .take(20)
        .position(|row| {
            let headers = row
                .iter()
                .map(|value| normalize_key(value))
                .collect::<Vec<_>>();
            find_column(&headers, ORDER_ID_ALIASES).is_some()
        })
        .ok_or_else(|| "Layout Shopee desconhecido: ID do pedido ausente.".to_owned())?;
    let headers = rows[header_index]
        .iter()
        .map(|value| normalize_key(value))
        .collect::<Vec<_>>();
    let columns = Columns::new(&headers);
    let has = |aliases: &[&str]| find_column(&headers, aliases).is_some();
    let source_type = if has(RETURN_ID_ALIASES) && has(SOLUTION_ALIASES) {
        "return_refund"
    } else if has(FAILED_DELIVERY_ALIASES) {
        "failed_delivery"
    } else if has(CANCEL_REASON_ALIASES) {
        "cancelled"
    } else {
        return Err("Layout de planilha Shopee desconhecido.".into());
    };
    if !columns.has_sku() {
        return Err("Layout Shopee desconhecido: SKU ausente.".into());
    }

    let mut outcome = ParseOutcome {
        source_type: source_type.to_owned(),
        ..ParseOutcome::default()
    };
    let mut skipped = BTreeMap::<String, i64>::new();
    for (index, row) in rows.iter().enumerate().skip(header_index + 1) {
        if row.iter().all(|value| value.trim().is_empty()) {
            continue;
        }
        outcome.total_rows += 1;
        let line = index + 1;
        let reason =
            text_at(row, columns.return_reason).or_else(|| text_at(row, columns.cancel_reason));
        let shipped = datetime_at(row, columns.shipped);
        let returned = number_at(row, columns.returned_quantity).unwrap_or(0.0);
        let returned_quantity = returned.max(0.0) as i32;
        if source_type == "cancelled"
            && !(shipped.is_some()
                || returned > 0.0
                || reason_is(reason.as_deref(), "Entrega mal sucedida")
                || reason_is(reason.as_deref(), "Pacote perdido em trânsito"))
        {
            *skipped
                .entry(reason.unwrap_or_else(|| "Não informado".to_owned()))
                .or_insert(0) += 1;
            continue;
        }
        let order_id = text_at(row, columns.order_id);
        let sku = text_at(row, columns.sku);
        let (Some(order_id), Some(sku)) = (order_id, sku) else {
            return Err(format!("Linha {line}: pedido ou SKU ausente."));
        };
        let solution = text_at(row, columns.solution);
        let status = text_at(row, columns.return_status);
        let cancellation = if source_type == "cancelled" {
            reason.clone()
        } else {
            None
        };
        let sources = vec![source_type.to_owned()];
        let physical = expects_physical_return(
            &sources,
            solution.as_deref(),
            status.as_deref(),
            cancellation.as_deref(),
        );
        let quantity_value = number_at(row, columns.quantity)
            .filter(|value| *value != 0.0)
            .or_else(|| (returned_quantity > 0).then_some(returned_quantity as f64))
            .unwrap_or(1.0);
        outcome.items.push(ParsedItem {
            order_id,
            sku,
            return_id: text_at(row, columns.return_id),
            parent_sku: text_at(row, columns.parent_sku),
            product_name: text_at(row, columns.product_name),
            variation_name: text_at(row, columns.variation_name),
            quantity: quantity_value.max(0.0) as i32,
            returned_quantity,
            expects_physical_return: physical,
            shopee_order_status: text_at(row, columns.order_status),
            shopee_return_status: status,
            shopee_solution: solution,
            shopee_failed_delivery_status: text_at(row, columns.failed_delivery),
            shopee_return_reason: if source_type == "return_refund" {
                reason.clone()
            } else {
                None
            },
            cancellation_reason: cancellation,
            buyer_return_notes: text_at(row, columns.buyer_notes),
            logistics_responsibility: text_at(row, columns.logistics_responsibility),
            outbound_tracking_code: text_at(row, columns.tracking),
            return_tracking_code: text_at(row, columns.return_tracking),
            return_shipping_option: text_at(row, columns.return_shipping_option),
            return_tracking_status: text_at(row, columns.return_tracking_status),
            order_created_at: datetime_at(row, columns.order_created),
            shipped_at: shipped,
            return_requested_at: datetime_at(row, columns.return_requested),
            return_delivered_at: datetime_at(row, columns.return_delivered),
            seller_action_due_at: datetime_at(row, columns.seller_action_due),
            refund_amount: number_at(row, columns.refund_amount),
            order_paid_amount: order_paid_amount(row, &columns),
            compensation_amount: number_at(row, columns.compensation),
        });
    }
    if outcome.total_rows == 0 {
        return Err("Planilha sem linhas de dados.".into());
    }
    outcome.skipped = skipped;
    Ok(outcome)
}

fn parse_shopee_file(filename: &str, bytes: &[u8]) -> Result<ParseOutcome, String> {
    if bytes.is_empty() {
        return Err("Arquivo vazio.".into());
    }
    if bytes.starts_with(&OLE2_SIGNATURE) {
        return Err(LEGACY_XLS_ERROR.into());
    }
    let extension = FsPath::new(filename)
        .extension()
        .and_then(OsStr::to_str)
        .unwrap_or_default()
        .to_ascii_lowercase();
    if extension == "xls" {
        return Err(LEGACY_XLS_ERROR.into());
    }
    if extension != "csv" && extension != "xlsx" && !bytes.starts_with(b"PK\x03\x04") {
        return Err(format!(
            "Formato '.{extension}' não suportado; envie a planilha como .xlsx ou CSV."
        ));
    }
    let rows = crate::domains::finance::read_tabular_rows(filename, bytes)?;
    parse_shopee_rows(rows)
}

fn sha256_hex(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

async fn read_import_files(multipart: &mut Multipart) -> Result<Vec<(String, Vec<u8>)>, Response> {
    let mut files = Vec::new();
    let mut total = 0usize;
    while let Some(mut field) = multipart
        .next_field()
        .await
        .map_err(|_| bad_request("Multipart inválido"))?
    {
        let name = field.name().unwrap_or_default().to_owned();
        if name != "files" && name != "file" {
            continue;
        }
        if files.len() >= MAX_IMPORT_FILES {
            return Err(bad_request("Máximo de 20 arquivos por importação."));
        }
        let filename = field
            .file_name()
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .map(str::to_owned)
            .unwrap_or_else(|| format!("arquivo-{}.csv", files.len() + 1));
        let mut bytes = Vec::new();
        while let Some(chunk) = field
            .chunk()
            .await
            .map_err(|_| bad_request("Upload inválido"))?
        {
            if bytes.len().saturating_add(chunk.len()) > MAX_IMPORT_BYTES_PER_FILE {
                return Err(payload_too_large("Cada arquivo deve ter no máximo 20 MB."));
            }
            if total.saturating_add(chunk.len()) > MAX_IMPORT_TOTAL_BYTES {
                return Err(payload_too_large(
                    "O conjunto de arquivos excede o limite de 60 MB.",
                ));
            }
            total += chunk.len();
            bytes.extend_from_slice(&chunk);
        }
        if bytes.is_empty() {
            return Err(bad_request("Arquivo vazio."));
        }
        files.push((filename, bytes));
    }
    if files.is_empty() {
        return Err(bad_request("Campo 'files' ou 'file' é obrigatório."));
    }
    Ok(files)
}

async fn record_audit(
    tx: &mut sqlx::Transaction<'_, Postgres>,
    company_id: i64,
    actor: &str,
    action: &str,
    entity_id: Option<i64>,
    changes: Value,
) -> Result<(), Response> {
    sqlx::query("INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,source_client,created_at) VALUES(now(),$1,'user',$2,$3,'romaneio',$4,NULL,'success',$5,'web',now())")
        .bind(company_id)
        .bind(actor)
        .bind(action)
        .bind(entity_id.map(|id| id.to_string()))
        .bind(changes.to_string())
        .execute(&mut **tx)
        .await
        .map_err(|_| internal())?;
    Ok(())
}

const ITEM_UPSERT: &str = r#"INSERT INTO romaneio_items(
    company_id,marketplace,order_id,return_id,sku,parent_sku,product_name,variation_name,
    quantity,returned_quantity,source_types_json,expects_physical_return,shopee_order_status,
    shopee_return_status,shopee_solution,shopee_failed_delivery_status,shopee_return_reason,
    cancellation_reason,buyer_return_notes,revised_reason,logistics_responsibility,
    outbound_tracking_code,return_tracking_code,return_shipping_option,return_tracking_status,
    order_created_at,shipped_at,return_requested_at,return_delivered_at,seller_action_due_at,
    refund_amount,order_paid_amount,compensation_amount,validation_status,validation_notes,
    validated_by,validated_at,lisa_status,lisa_received_at,lisa_reference,lisa_notes,
    lisa_updated_by,lisa_updated_at,last_batch_id,created_at,updated_at)
SELECT r.company_id,r.marketplace,r.order_id,r.return_id,r.sku,r.parent_sku,r.product_name,
    r.variation_name,r.quantity,r.returned_quantity,r.source_types_json,
    COALESCE(r.expects_physical_return,false),r.shopee_order_status,r.shopee_return_status,
    r.shopee_solution,r.shopee_failed_delivery_status,r.shopee_return_reason,
    r.cancellation_reason,r.buyer_return_notes,r.revised_reason,r.logistics_responsibility,
    r.outbound_tracking_code,r.return_tracking_code,r.return_shipping_option,
    r.return_tracking_status,r.order_created_at,r.shipped_at,r.return_requested_at,
    r.return_delivered_at,r.seller_action_due_at,r.refund_amount,r.order_paid_amount,
    r.compensation_amount,COALESCE(r.validation_status,'pending'),r.validation_notes,
    r.validated_by,r.validated_at,COALESCE(r.lisa_status,'not_checked'),r.lisa_received_at,
    r.lisa_reference,r.lisa_notes,r.lisa_updated_by,r.lisa_updated_at,r.last_batch_id,now(),now()
FROM UNNEST($1::text[]) AS u(payload)
CROSS JOIN LATERAL jsonb_populate_record(NULL::romaneio_items,u.payload::jsonb) AS r
ON CONFLICT (company_id,marketplace,order_id,sku) DO UPDATE SET
    return_id=EXCLUDED.return_id,parent_sku=EXCLUDED.parent_sku,
    product_name=EXCLUDED.product_name,variation_name=EXCLUDED.variation_name,
    quantity=EXCLUDED.quantity,returned_quantity=EXCLUDED.returned_quantity,
    source_types_json=EXCLUDED.source_types_json,
    expects_physical_return=EXCLUDED.expects_physical_return,
    shopee_order_status=EXCLUDED.shopee_order_status,
    shopee_return_status=EXCLUDED.shopee_return_status,
    shopee_solution=EXCLUDED.shopee_solution,
    shopee_failed_delivery_status=EXCLUDED.shopee_failed_delivery_status,
    shopee_return_reason=EXCLUDED.shopee_return_reason,
    cancellation_reason=EXCLUDED.cancellation_reason,
    buyer_return_notes=EXCLUDED.buyer_return_notes,revised_reason=EXCLUDED.revised_reason,
    logistics_responsibility=EXCLUDED.logistics_responsibility,
    outbound_tracking_code=EXCLUDED.outbound_tracking_code,
    return_tracking_code=EXCLUDED.return_tracking_code,
    return_shipping_option=EXCLUDED.return_shipping_option,
    return_tracking_status=EXCLUDED.return_tracking_status,
    order_created_at=EXCLUDED.order_created_at,shipped_at=EXCLUDED.shipped_at,
    return_requested_at=EXCLUDED.return_requested_at,
    return_delivered_at=EXCLUDED.return_delivered_at,
    seller_action_due_at=EXCLUDED.seller_action_due_at,
    refund_amount=EXCLUDED.refund_amount,order_paid_amount=EXCLUDED.order_paid_amount,
    compensation_amount=EXCLUDED.compensation_amount,
    validation_status=EXCLUDED.validation_status,validation_notes=EXCLUDED.validation_notes,
    validated_by=EXCLUDED.validated_by,validated_at=EXCLUDED.validated_at,
    lisa_status=EXCLUDED.lisa_status,lisa_received_at=EXCLUDED.lisa_received_at,
    lisa_reference=EXCLUDED.lisa_reference,lisa_notes=EXCLUDED.lisa_notes,
    lisa_updated_by=EXCLUDED.lisa_updated_by,lisa_updated_at=EXCLUDED.lisa_updated_at,
    last_batch_id=EXCLUDED.last_batch_id,updated_at=now()
RETURNING id,order_id,sku"#;

fn merge_optional<T: Clone>(target: &mut Option<T>, value: &Option<T>) {
    if let Some(value) = value {
        *target = Some(value.clone());
    }
}

fn merge_state(mut state: ItemState, item: &ParsedItem, source: &str, batch_id: i64) -> ItemState {
    let mut sources: Vec<String> = state
        .source_types_json
        .as_deref()
        .and_then(|raw| serde_json::from_str::<Vec<String>>(raw).ok())
        .unwrap_or_default();
    if !sources.iter().any(|value| value == source) {
        sources.push(source.to_owned());
    }
    sources.sort();
    sources.dedup();
    let return_refund_precedence =
        sources.iter().any(|value| value == "return_refund") && source != "return_refund";

    merge_optional(&mut state.return_id, &item.return_id);
    merge_optional(&mut state.parent_sku, &item.parent_sku);
    merge_optional(&mut state.product_name, &item.product_name);
    merge_optional(&mut state.variation_name, &item.variation_name);
    if item.quantity != 0 {
        state.quantity = Some(item.quantity);
    }
    if item.returned_quantity != 0 {
        state.returned_quantity = Some(item.returned_quantity);
    }
    // A later cancellation export must not erase the authoritative refund data.
    if !return_refund_precedence {
        merge_optional(&mut state.shopee_return_status, &item.shopee_return_status);
        match (item.order_paid_amount, state.order_paid_amount) {
            (Some(new), Some(existing)) if new == 0.0 && existing > 0.0 => {}
            _ => merge_optional(&mut state.order_paid_amount, &item.order_paid_amount),
        }
    }
    merge_optional(&mut state.shopee_order_status, &item.shopee_order_status);
    merge_optional(&mut state.shopee_solution, &item.shopee_solution);
    merge_optional(
        &mut state.shopee_failed_delivery_status,
        &item.shopee_failed_delivery_status,
    );
    merge_optional(&mut state.shopee_return_reason, &item.shopee_return_reason);
    merge_optional(&mut state.cancellation_reason, &item.cancellation_reason);
    merge_optional(&mut state.buyer_return_notes, &item.buyer_return_notes);
    merge_optional(
        &mut state.logistics_responsibility,
        &item.logistics_responsibility,
    );
    merge_optional(
        &mut state.outbound_tracking_code,
        &item.outbound_tracking_code,
    );
    merge_optional(&mut state.return_tracking_code, &item.return_tracking_code);
    merge_optional(
        &mut state.return_shipping_option,
        &item.return_shipping_option,
    );
    merge_optional(
        &mut state.return_tracking_status,
        &item.return_tracking_status,
    );
    merge_optional(&mut state.order_created_at, &item.order_created_at);
    merge_optional(&mut state.shipped_at, &item.shipped_at);
    merge_optional(&mut state.return_requested_at, &item.return_requested_at);
    merge_optional(&mut state.return_delivered_at, &item.return_delivered_at);
    merge_optional(&mut state.seller_action_due_at, &item.seller_action_due_at);
    merge_optional(&mut state.refund_amount, &item.refund_amount);
    merge_optional(&mut state.compensation_amount, &item.compensation_amount);

    let physical = expects_physical_return(
        &sources,
        state.shopee_solution.as_deref(),
        state.shopee_return_status.as_deref(),
        state.cancellation_reason.as_deref(),
    );
    if physical != state.expects_physical_return.unwrap_or(false) {
        if state.validated_at.is_none()
            && matches!(
                state.validation_status.as_deref(),
                None | Some("pending" | "not_applicable")
            )
        {
            state.validation_status = Some(if physical {
                "pending".to_owned()
            } else {
                "not_applicable".to_owned()
            });
        }
        if state.lisa_updated_at.is_none()
            && matches!(
                state.lisa_status.as_deref(),
                None | Some("awaiting" | "not_applicable")
            )
        {
            state.lisa_status = Some(if physical {
                "awaiting".to_owned()
            } else {
                "not_applicable".to_owned()
            });
        }
        state.expects_physical_return = Some(physical);
    }
    state.source_types_json = Some(json!(sources).to_string());
    state.last_batch_id = Some(batch_id);
    state
}

fn batch_json(
    id: i64,
    source_type: &str,
    filename: &str,
    file_hash: &str,
    total_rows: i64,
    imported: i64,
    updated: i64,
    skipped: i64,
    skipped_summary: &BTreeMap<String, i64>,
    uploaded_by: &str,
    created_at: NaiveDateTime,
) -> Value {
    json!({
        "id": id,
        "marketplace": MARKETPLACE,
        "source_type": source_type,
        "filename": filename,
        "file_hash": file_hash,
        "total_rows": total_rows,
        "imported_rows": imported,
        "updated_rows": updated,
        "skipped_rows": skipped,
        "skipped_summary": skipped_summary,
        "uploaded_by": uploaded_by,
        "created_at": format!("{}Z", created_at.format("%Y-%m-%dT%H:%M:%S%.f")),
    })
}

async fn import_files(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    mut multipart: Multipart,
) -> Result<Json<Value>, Response> {
    let (company_id, actor) = require(&headers, &s, "operations.manage").await?;
    let files = read_import_files(&mut multipart).await?;
    let total_files = files.len();

    // Parse every workbook before opening the write transaction so the row lock
    // is not held during CPU-bound parsing.
    let mut parsed = Vec::with_capacity(files.len());
    for (filename, bytes) in files {
        let file_hash = sha256_hex(&bytes);
        let parse_name = filename.clone();
        let parsed_file =
            tokio::task::spawn_blocking(move || parse_shopee_file(&parse_name, &bytes))
                .await
                .map_err(|_| internal())?;
        let outcome = parsed_file.map_err(|message| unprocessable(&message))?;
        parsed.push((filename, file_hash, outcome));
    }

    let mut tx = s.db.begin().await.map_err(|_| internal())?;
    sqlx::query("SELECT id FROM companies WHERE id=$1 FOR UPDATE")
        .bind(company_id)
        .fetch_optional(&mut *tx)
        .await
        .map_err(|_| internal())?
        .ok_or_else(|| not_found("Empresa não encontrada"))?;

    let mut batches = Vec::with_capacity(parsed.len());
    let mut imported_total = 0i64;
    let mut updated_total = 0i64;
    let mut skipped_total = 0i64;
    let mut rows_total = 0i64;
    let mut touched = Vec::new();
    let mut last_batch_id = 0i64;

    for (filename, file_hash, outcome) in parsed {
        let skipped_rows = outcome.skipped.values().sum::<i64>();
        let batch = sqlx::query("INSERT INTO romaneio_import_batches(company_id,marketplace,source_type,filename,file_hash,total_rows,imported_rows,updated_rows,skipped_rows,skipped_summary_json,uploaded_by,created_at) VALUES($1,$2,$3,$4,$5,$6,0,0,$7,$8,$9,now()) RETURNING id,created_at")
            .bind(company_id)
            .bind(MARKETPLACE)
            .bind(&outcome.source_type)
            .bind(&filename)
            .bind(&file_hash)
            .bind(outcome.total_rows)
            .bind(skipped_rows)
            .bind(serde_json::to_string(&outcome.skipped).unwrap_or_else(|_| "{}".into()))
            .bind(&actor)
            .fetch_one(&mut *tx)
            .await
            .map_err(|_| internal())?;
        let batch_id: i64 = i64::from(batch.try_get::<i32, _>("id").map_err(|_| internal())?);
        let created_at: NaiveDateTime = batch.try_get("created_at").map_err(|_| internal())?;
        last_batch_id = batch_id;

        let mut inserted = 0i64;
        let mut updated = 0i64;
        let mut lookup_order_ids = Vec::new();
        let mut lookup_skus = Vec::new();
        let mut unique_keys = HashSet::new();
        for item in &outcome.items {
            let key = (item.order_id.clone(), item.sku.clone());
            if unique_keys.insert(key) {
                lookup_order_ids.push(item.order_id.clone());
                lookup_skus.push(item.sku.clone());
            }
        }
        let existing_rows = if lookup_order_ids.is_empty() {
            Vec::new()
        } else {
            sqlx::query("SELECT to_jsonb(i) AS data FROM romaneio_items i JOIN UNNEST($3::text[], $4::text[]) AS k(order_id, sku) ON i.order_id = k.order_id AND i.sku = k.sku WHERE i.company_id=$1 AND i.marketplace=$2")
                .bind(company_id)
                .bind(MARKETPLACE)
                .bind(&lookup_order_ids)
                .bind(&lookup_skus)
                .fetch_all(&mut *tx)
                .await
                .map_err(|_| internal())?
        };
        let mut states: HashMap<(String, String), (i64, ItemState)> = HashMap::new();
        for row in existing_rows {
            let raw: Value = row.try_get("data").map_err(|_| internal())?;
            let id = raw.get("id").and_then(Value::as_i64).ok_or_else(internal)?;
            let order_id = raw
                .get("order_id")
                .and_then(Value::as_str)
                .unwrap_or_default()
                .to_owned();
            let sku = raw
                .get("sku")
                .and_then(Value::as_str)
                .unwrap_or_default()
                .to_owned();
            let state: ItemState = serde_json::from_value(raw).map_err(|_| internal())?;
            states.insert((order_id, sku), (id, state));
        }
        let mut actions = Vec::with_capacity(outcome.items.len());
        let mut affected = Vec::new();
        let mut affected_seen = HashSet::new();
        for item in &outcome.items {
            let key = (item.order_id.clone(), item.sku.clone());
            if let Some((_, state)) = states.get_mut(&key) {
                *state = merge_state(state.clone(), item, &outcome.source_type, batch_id);
                updated += 1;
                actions.push((key.0.clone(), key.1.clone(), "updated"));
            } else {
                let state = ItemState::new_item(company_id, item, &outcome.source_type, batch_id);
                states.insert(key.clone(), (0, state));
                inserted += 1;
                actions.push((key.0.clone(), key.1.clone(), "inserted"));
            }
            if affected_seen.insert(key.clone()) {
                affected.push(key);
            }
        }
        const UPSERT_CHUNK: usize = 250;
        for chunk in affected.chunks(UPSERT_CHUNK) {
            let mut payloads = Vec::with_capacity(chunk.len());
            for key in chunk {
                let (_, state) = states.get(key).ok_or_else(internal)?;
                payloads.push(serde_json::to_string(state).map_err(|_| internal())?);
            }
            let rows = sqlx::query(ITEM_UPSERT)
                .bind(&payloads)
                .fetch_all(&mut *tx)
                .await
                .map_err(|_| internal())?;
            for row in rows {
                let id: i64 = i64::from(row.try_get::<i32, _>("id").map_err(|_| internal())?);
                let order_id: String = row.try_get("order_id").map_err(|_| internal())?;
                let sku: String = row.try_get("sku").map_err(|_| internal())?;
                if let Some((state_id, _)) = states.get_mut(&(order_id, sku)) {
                    *state_id = id;
                }
            }
        }
        for (order_id, sku, action) in actions {
            let id = states
                .get(&(order_id.clone(), sku.clone()))
                .map(|(item_id, _)| *item_id)
                .unwrap_or_default();
            touched.push(json!({
                "batch_id": batch_id,
                "item_id": id,
                "order_id": order_id,
                "sku": sku,
                "action": action,
            }));
        }
        sqlx::query("UPDATE romaneio_import_batches SET imported_rows=$2,updated_rows=$3 WHERE company_id=$1 AND id=$4")
            .bind(company_id)
            .bind(inserted)
            .bind(updated)
            .bind(batch_id)
            .execute(&mut *tx)
            .await
            .map_err(|_| internal())?;
        record_audit(
            &mut tx,
            company_id,
            &actor,
            "romaneio.import_completed",
            Some(batch_id),
            json!({
                "batch_id": batch_id,
                "source_type": outcome.source_type,
                "imported_rows": inserted,
                "updated_rows": updated,
                "skipped_rows": skipped_rows,
            }),
        )
        .await?;
        batches.push(batch_json(
            batch_id,
            &outcome.source_type,
            &filename,
            &file_hash,
            outcome.total_rows,
            inserted,
            updated,
            skipped_rows,
            &outcome.skipped,
            &actor,
            created_at,
        ));
        rows_total += outcome.total_rows;
        imported_total += inserted;
        updated_total += updated;
        skipped_total += skipped_rows;
    }
    tx.commit().await.map_err(|_| internal())?;

    Ok(Json(json!({
        "batches": batches,
        "total_files": total_files,
        "total_rows": rows_total,
        "total_imported": imported_total,
        "total_updated": updated_total,
        "total_skipped": skipped_total,
        "inserted": imported_total,
        "updated": updated_total,
        "skipped": skipped_total,
        "batch_id": last_batch_id,
        "items": touched,
    })))
}

// ---------------------------------------------------------------------------
// Evidence vault
// ---------------------------------------------------------------------------

fn upload_root() -> Result<PathBuf, String> {
    let configured = std::env::var_os("ROMANEIO_UPLOAD_DIR").filter(|value| !value.is_empty());
    let cwd = std::env::current_dir().ok();
    resolve_upload_root(
        configured.as_deref(),
        cwd.as_deref(),
        FsPath::new(env!("CARGO_MANIFEST_DIR")),
    )
}

fn resolve_upload_root(
    configured: Option<&OsStr>,
    cwd: Option<&FsPath>,
    manifest_dir: &FsPath,
) -> Result<PathBuf, String> {
    if let Some(directory) = configured {
        let path = PathBuf::from(directory);
        // Evidence must never land in the public uploads tree.
        if path
            .components()
            .any(|component| component.as_os_str() == "uploads")
        {
            return Err("As evidências do Romaneio precisam de armazenamento privado.".into());
        }
        return Ok(path);
    }
    if let Some(cwd) = cwd {
        if cwd.join("private_uploads").is_dir() {
            return Ok(cwd.join("private_uploads").join("romaneio"));
        }
    }
    Ok(manifest_dir
        .parent()
        .unwrap_or_else(|| FsPath::new("."))
        .join("backend")
        .join("private_uploads")
        .join("romaneio"))
}

fn evidence_directory(company_id: i64) -> Result<PathBuf, String> {
    let directory = upload_root()?.join(company_id.to_string());
    fs::create_dir_all(&directory).map_err(|error| format!("create evidence dir: {error}"))?;
    fs::canonicalize(&directory).map_err(|error| format!("resolve evidence dir: {error}"))
}

fn evidence_path(company_id: i64, stored_name: &str) -> Result<PathBuf, String> {
    if stored_name.is_empty()
        || stored_name.contains('/')
        || stored_name.contains('\\')
        || stored_name.contains("..")
    {
        return Err("invalid stored evidence name".into());
    }
    let directory = evidence_directory(company_id)?;
    let path = fs::canonicalize(directory.join(stored_name))
        .unwrap_or_else(|_| directory.join(stored_name));
    if path.parent() != Some(directory.as_path()) {
        return Err("evidence path escapes the private root".into());
    }
    Ok(path)
}

fn store_evidence(company_id: i64, extension: &str, bytes: &[u8]) -> Result<String, String> {
    let directory = evidence_directory(company_id)?;
    let mut random = [0u8; 16];
    getrandom::getrandom(&mut random)
        .map_err(|error| format!("random generation failed: {error}"))?;
    let id = random
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect::<String>();
    let name = format!("{id}.{extension}");
    let temporary = directory.join(format!(".{id}.upload"));
    let target = directory.join(&name);
    fs::write(&temporary, bytes).map_err(|error| format!("write evidence: {error}"))?;
    let published =
        fs::rename(&temporary, &target).map_err(|error| format!("publish evidence: {error}"));
    if published.is_err() {
        let _ = fs::remove_file(&temporary);
        published?;
    }
    Ok(name)
}

fn remove_evidence_file(company_id: i64, stored_name: &str) {
    if let Ok(path) = evidence_path(company_id, stored_name) {
        let _ = fs::remove_file(path);
    }
}

fn evidence_mime(extension: &str) -> Option<&'static str> {
    match extension {
        "jpg" | "jpeg" => Some("image/jpeg"),
        "png" => Some("image/png"),
        "webp" => Some("image/webp"),
        "pdf" => Some("application/pdf"),
        _ => None,
    }
}

fn safe_file_name(value: &str) -> String {
    let name = value
        .replace('\\', "/")
        .rsplit('/')
        .next()
        .unwrap_or("evidencia")
        .to_owned();
    let sanitized = name
        .chars()
        .map(|character| {
            if character.is_ascii_alphanumeric() || matches!(character, '.' | '-' | '_' | ' ') {
                character
            } else {
                '_'
            }
        })
        .collect::<String>();
    if sanitized.trim().is_empty() {
        "evidencia".to_owned()
    } else {
        sanitized
    }
}

fn evidence_json(
    id: i32,
    item_id: i64,
    kind: &str,
    file_name: &str,
    mime_type: &str,
    size_bytes: i64,
    caption: Option<&str>,
    uploaded_by: &str,
    created_at: NaiveDateTime,
) -> Value {
    json!({
        "id": id,
        "item_id": item_id,
        "kind": kind,
        "file_name": file_name,
        "mime_type": mime_type,
        "size_bytes": size_bytes,
        "caption": caption,
        "uploaded_by": uploaded_by,
        "created_at": format!("{}Z", created_at.format("%Y-%m-%dT%H:%M:%S%.f")),
        "download_url": format!("/api/v1/romaneio/evidences/{id}/file"),
    })
}

async fn upload_evidence(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(item_id): Path<i64>,
    mut multipart: Multipart,
) -> Result<Json<Value>, Response> {
    let (company_id, actor) = require(&headers, &s, "operations.manage").await?;

    let mut upload: Option<(String, Option<String>, Vec<u8>)> = None;
    let mut kind = "buyer_photo".to_owned();
    let mut caption: Option<String> = None;
    while let Some(mut field) = multipart
        .next_field()
        .await
        .map_err(|_| bad_request("Multipart inválido"))?
    {
        match field.name().unwrap_or_default() {
            "file" => {
                let file_name = field.file_name().unwrap_or("evidencia").to_owned();
                let content_type = field.content_type().map(str::to_owned);
                let mut bytes = Vec::new();
                while let Some(chunk) = field
                    .chunk()
                    .await
                    .map_err(|_| bad_request("Upload inválido"))?
                {
                    if bytes.len().saturating_add(chunk.len()) > MAX_EVIDENCE_BYTES {
                        return Err(payload_too_large("Arquivo excede 10 MB."));
                    }
                    bytes.extend_from_slice(&chunk);
                }
                upload = Some((file_name, content_type, bytes));
            }
            "kind" => {
                let value = field
                    .text()
                    .await
                    .map_err(|_| bad_request("Multipart inválido"))?;
                if !value.trim().is_empty() {
                    kind = value.trim().to_owned();
                }
            }
            "caption" => {
                let value = field
                    .text()
                    .await
                    .map_err(|_| bad_request("Multipart inválido"))?;
                let value = value.trim();
                if !value.is_empty() {
                    caption = Some(value.chars().take(500).collect());
                }
            }
            _ => {}
        }
    }
    let Some((file_name, content_type, bytes)) = upload else {
        return Err(bad_request("Campo 'file' é obrigatório."));
    };
    if !EVIDENCE_KINDS.contains(&kind.as_str()) {
        return Err(unprocessable("Tipo de evidência inválido."));
    }
    if bytes.is_empty() {
        return Err(bad_request("Arquivo vazio."));
    }
    if bytes.len() > MAX_EVIDENCE_BYTES {
        return Err(payload_too_large("Arquivo excede 10 MB."));
    }
    let extension = FsPath::new(&file_name)
        .extension()
        .and_then(OsStr::to_str)
        .map(str::to_ascii_lowercase)
        .unwrap_or_default();
    let extension = if extension == "jpeg" {
        "jpeg".to_owned()
    } else {
        extension
    };
    let expected_mime = evidence_mime(&extension).ok_or_else(|| {
        bad_request("Extensão de arquivo inválida. Permitidas: .jpg, .jpeg, .png, .webp, .pdf")
    })?;
    if content_type
        .as_deref()
        .is_some_and(|declared| declared.split(';').next().unwrap_or("").trim() != expected_mime)
    {
        return Err(bad_request("Extensão ou tipo de arquivo inválido."));
    }
    let exists = sqlx::query_scalar::<_, bool>(
        "SELECT EXISTS(SELECT 1 FROM romaneio_items WHERE company_id=$1 AND id=$2)",
    )
    .bind(company_id)
    .bind(item_id)
    .fetch_one(&s.db)
    .await
    .map_err(|_| internal())?;
    if !exists {
        return Err(not_found("Item não encontrado"));
    }
    let file_name = safe_file_name(&file_name);
    let size_bytes = bytes.len() as i64;
    let stored_name =
        tokio::task::spawn_blocking(move || store_evidence(company_id, &extension, &bytes))
            .await
            .map_err(|_| internal())?
            .map_err(|error| {
                tracing::error!(%error, "failed to persist romaneio evidence");
                internal()
            })?;

    let inserted = sqlx::query("INSERT INTO romaneio_evidences(company_id,item_id,kind,file_name,stored_name,mime_type,size_bytes,caption,uploaded_by,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,now()) RETURNING id,created_at")
        .bind(company_id)
        .bind(item_id)
        .bind(&kind)
        .bind(&file_name)
        .bind(&stored_name)
        .bind(expected_mime)
        .bind(size_bytes)
        .bind(&caption)
        .bind(&actor)
        .fetch_one(&s.db)
        .await;
    let row = match inserted {
        Ok(row) => row,
        Err(error) => {
            remove_evidence_file(company_id, &stored_name);
            tracing::error!(%error, "failed to record romaneio evidence");
            return Err(internal());
        }
    };
    let id: i32 = row.try_get("id").map_err(|_| internal())?;
    let created_at: NaiveDateTime = row.try_get("created_at").map_err(|_| internal())?;

    let mut tx = s.db.begin().await.map_err(|_| internal())?;
    record_audit(
        &mut tx,
        company_id,
        &actor,
        "romaneio.evidence_uploaded",
        Some(i64::from(id)),
        json!({
            "evidence_id": id,
            "item_id": item_id,
            "kind": kind,
            "mime_type": expected_mime,
            "size_bytes": size_bytes,
        }),
    )
    .await?;
    tx.commit().await.map_err(|_| internal())?;

    Ok(Json(evidence_json(
        id,
        item_id,
        &kind,
        &file_name,
        expected_mime,
        size_bytes,
        caption.as_deref(),
        &actor,
        created_at,
    )))
}

async fn evidence_file(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(evidence_id): Path<i64>,
) -> Result<Response, Response> {
    let (company_id, _) = require(&headers, &s, "operations.view").await?;
    let row = sqlx::query(
        "SELECT file_name,mime_type,stored_name FROM romaneio_evidences WHERE company_id=$1 AND id=$2",
    )
    .bind(company_id)
    .bind(evidence_id)
    .fetch_optional(&s.db)
    .await
    .map_err(|_| internal())?
    .ok_or_else(|| not_found("Evidência não encontrada"))?;
    let file_name: String = row.try_get("file_name").map_err(|_| internal())?;
    let mime_type: String = row.try_get("mime_type").map_err(|_| internal())?;
    let stored_name: String = row.try_get("stored_name").map_err(|_| internal())?;
    let path =
        evidence_path(company_id, &stored_name).map_err(|_| not_found("Arquivo não encontrado"))?;
    let bytes = tokio::task::spawn_blocking(move || fs::read(path))
        .await
        .map_err(|_| internal())?
        .map_err(|_| not_found("Arquivo não encontrado"))?;

    let content_type = evidence_mime(
        FsPath::new(&file_name)
            .extension()
            .and_then(OsStr::to_str)
            .unwrap_or_default(),
    )
    .map(str::to_owned)
    .unwrap_or(mime_type);
    let mut response = Response::new(Body::from(bytes));
    *response.status_mut() = StatusCode::OK;
    let headers = response.headers_mut();
    if let Ok(value) = HeaderValue::from_str(&content_type) {
        headers.insert(header::CONTENT_TYPE, value);
    }
    headers.insert(
        header::CONTENT_DISPOSITION,
        HeaderValue::from_str(&format!(
            "attachment; filename=\"{}\"",
            safe_file_name(&file_name)
        ))
        .unwrap_or_else(|_| HeaderValue::from_static("attachment")),
    );
    headers.insert(
        header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    Ok(response)
}

async fn delete_evidence(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(evidence_id): Path<i64>,
) -> Result<Response, Response> {
    let (company_id, actor) = require(&headers, &s, "operations.manage").await?;
    let mut tx = s.db.begin().await.map_err(|_| internal())?;
    let row = sqlx::query("DELETE FROM romaneio_evidences WHERE company_id=$1 AND id=$2 RETURNING item_id,kind,mime_type,size_bytes,stored_name")
        .bind(company_id)
        .bind(evidence_id)
        .fetch_optional(&mut *tx)
        .await
        .map_err(|_| internal())?
        .ok_or_else(|| not_found("Evidência não encontrada"))?;
    let item_id: i32 = row.try_get("item_id").map_err(|_| internal())?;
    let kind: String = row.try_get("kind").map_err(|_| internal())?;
    let mime_type: String = row.try_get("mime_type").map_err(|_| internal())?;
    let size_bytes: i32 = row.try_get("size_bytes").map_err(|_| internal())?;
    let stored_name: String = row.try_get("stored_name").map_err(|_| internal())?;
    record_audit(
        &mut tx,
        company_id,
        &actor,
        "romaneio.evidence_deleted",
        Some(evidence_id),
        json!({
            "evidence_id": evidence_id,
            "item_id": item_id,
            "kind": kind,
            "mime_type": mime_type,
            "size_bytes": size_bytes,
        }),
    )
    .await?;
    tx.commit().await.map_err(|_| internal())?;
    remove_evidence_file(company_id, &stored_name);
    Ok(StatusCode::NO_CONTENT.into_response())
}

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

const EXPORT_FIELDS: [&str; 18] = [
    "order_id",
    "return_id",
    "sku",
    "parent_sku",
    "product_name",
    "quantity",
    "returned_quantity",
    "source_types",
    "expects_physical_return",
    "effective_reason",
    "validation_status",
    "validation_notes",
    "lisa_status",
    "lisa_received_at",
    "lisa_reference",
    "lisa_notes",
    "refund_amount",
    "evidence_count",
];

/// Text columns where a leading `=`, `+`, `-` or `@` must be neutralized
/// before the value reaches a spreadsheet application.
const TEXT_FIELDS: [&str; 10] = [
    "order_id",
    "return_id",
    "sku",
    "parent_sku",
    "product_name",
    "effective_reason",
    "validation_notes",
    "lisa_reference",
    "lisa_notes",
    "source_types",
];

fn json_field(value: &Value, field: &str) -> String {
    match value.get(field) {
        Some(Value::String(text)) => text.clone(),
        Some(Value::Number(number)) => number.to_string(),
        Some(Value::Bool(flag)) => flag.to_string(),
        Some(Value::Array(items)) => items
            .iter()
            .map(|item| item.as_str().unwrap_or_default())
            .collect::<Vec<_>>()
            .join(", "),
        Some(Value::Null) | None => String::new(),
        Some(other) => other.to_string(),
    }
}

fn escape_formula(value: &str) -> String {
    let trimmed = value.trim_start();
    if matches!(trimmed.chars().next(), Some('=' | '+' | '-' | '@')) {
        format!("'{value}")
    } else {
        value.to_owned()
    }
}

fn csv_cell(value: &str) -> String {
    if value.contains([',', '"', '\n', '\r']) {
        format!("\"{}\"", value.replace('"', "\"\""))
    } else {
        value.to_owned()
    }
}

fn export_rows(items: &[Value]) -> Vec<Vec<String>> {
    items
        .iter()
        .map(|item| {
            EXPORT_FIELDS
                .iter()
                .map(|field| {
                    let raw = json_field(item, field);
                    if TEXT_FIELDS.contains(field) {
                        escape_formula(&raw)
                    } else {
                        raw
                    }
                })
                .collect()
        })
        .collect()
}

fn export_csv(items: &[Value]) -> Result<Vec<u8>, String> {
    let mut output = String::from("\u{feff}");
    output.push_str(
        &EXPORT_FIELDS
            .iter()
            .map(|field| csv_cell(field))
            .collect::<Vec<_>>()
            .join(","),
    );
    output.push_str("\r\n");
    for row in export_rows(items) {
        output.push_str(
            &row.iter()
                .map(|value| csv_cell(value))
                .collect::<Vec<_>>()
                .join(","),
        );
        output.push_str("\r\n");
    }
    Ok(output.into_bytes())
}

fn export_xlsx(items: &[Value]) -> Result<Vec<u8>, String> {
    let mut workbook = rust_xlsxwriter::Workbook::new();
    let sheet = workbook.add_worksheet();
    for (column, field) in EXPORT_FIELDS.iter().enumerate() {
        sheet
            .write_string(0, column as u16, *field)
            .map_err(|_| "Não foi possível gerar a planilha.".to_owned())?;
    }
    for (index, row) in export_rows(items).into_iter().enumerate() {
        let row_number = u32::try_from(index + 1)
            .map_err(|_| "A planilha excede o limite de linhas.".to_owned())?;
        for (column, value) in row.iter().enumerate() {
            sheet
                .write_string(row_number, column as u16, value)
                .map_err(|_| "Não foi possível gerar a planilha.".to_owned())?;
        }
    }
    workbook
        .save_to_buffer()
        .map_err(|_| "Não foi possível gerar a planilha.".to_owned())
}

async fn export(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(f): Query<Filters>,
) -> Result<Response, Response> {
    let (company_id, _) = require(&headers, &s, "operations.view").await?;
    let format = f.format.as_deref().unwrap_or("csv").to_ascii_lowercase();
    if format != "csv" && format != "xlsx" {
        return Err(unprocessable("Formato inválido. Use 'csv' ou 'xlsx'."));
    }
    if f.date_from.zip(f.date_to).is_some_and(|(a, b)| a > b) {
        return Err(bad_request("date_from must be <= date_to"));
    }
    let (items, _) = fetch_items(&s, company_id, &f, EXPORT_ROW_LIMIT, 0).await?;
    let (bytes, content_type, filename) = tokio::task::spawn_blocking(move || {
        if format == "xlsx" {
            export_xlsx(&items).map(|bytes| {
                (
                    bytes,
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    "romaneio.xlsx",
                )
            })
        } else {
            export_csv(&items).map(|bytes| (bytes, "text/csv; charset=utf-8", "romaneio.csv"))
        }
    })
    .await
    .map_err(|_| internal())?
    .map_err(|message| internal_with(&message))?;
    let mut response = Response::new(Body::from(bytes));
    *response.status_mut() = StatusCode::OK;
    let response_headers = response.headers_mut();
    response_headers.insert(header::CONTENT_TYPE, HeaderValue::from_static(content_type));
    response_headers.insert(
        header::CONTENT_DISPOSITION,
        HeaderValue::from_str(&format!("attachment; filename=\"{filename}\""))
            .unwrap_or_else(|_| HeaderValue::from_static("attachment")),
    );
    response_headers.insert(
        header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    Ok(response)
}

fn internal_with(context: &str) -> Response {
    tracing::error!(context, "romaneio export failed");
    internal()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rows(values: &[&[&str]]) -> Vec<Vec<String>> {
        values
            .iter()
            .map(|row| row.iter().map(|cell| (*cell).to_owned()).collect())
            .collect()
    }

    #[test]
    fn parses_return_refund_layout_and_flags_physical_return() {
        let rows = rows(&[
            &[
                "ID do pedido",
                "ID da Devolução",
                "Solução para Retorno e Reembolso",
                "Status da Devolução / Reembolso",
                "Motivo da Devolução",
                "SKU da Variação",
                "Nome do Produto",
                "Quantidade de Devoluções",
                "Tempo de Envio",
                "Quantia total de reembolsos",
            ],
            &[
                "251201ABC",
                "R-1",
                "Retorno e Reembolso",
                "Aguardando envio",
                "Produto com defeito",
                "SKU-1",
                "Produto",
                "1",
                "2026-12-01 10:00:00",
                "R$ 1.234,56",
            ],
        ]);
        let outcome = parse_shopee_rows(rows).unwrap();
        assert_eq!(outcome.source_type, "return_refund");
        assert_eq!(outcome.total_rows, 1);
        assert_eq!(outcome.items.len(), 1);
        let item = &outcome.items[0];
        assert_eq!(item.order_id, "251201ABC");
        assert_eq!(item.sku, "SKU-1");
        assert_eq!(item.returned_quantity, 1);
        assert_eq!(item.quantity, 1);
        assert!(item.expects_physical_return);
        assert_eq!(item.refund_amount, Some(1234.56));
        assert!(item.shipped_at.is_some());
    }

    #[test]
    fn cancelled_rows_without_shipment_are_skipped_by_reason() {
        let rows = rows(&[
            &[
                "ID do pedido",
                "Cancelar Motivo",
                "SKU da Variação",
                "Tempo de Envio",
            ],
            &["1", "Comprador desistiu", "SKU-1", ""],
            &["2", "Pacote perdido em trânsito", "SKU-1", ""],
        ]);
        let outcome = parse_shopee_rows(rows).unwrap();
        assert_eq!(outcome.source_type, "cancelled");
        assert_eq!(outcome.items.len(), 1);
        assert_eq!(outcome.items[0].order_id, "2");
        // Lost parcels are kept but do not require a physical return (parity
        // with the legacy rule that only flags "Entrega mal sucedida").
        assert!(!outcome.items[0].expects_physical_return);
        assert_eq!(outcome.skipped.get("Comprador desistiu"), Some(&1));
    }

    #[test]
    fn merge_keeps_refund_authority_and_unions_source_types() {
        let existing = serde_json::json!({
            "company_id": 1,
            "marketplace": "shopee",
            "order_id": "1",
            "sku": "SKU-1",
            "quantity": 1,
            "returned_quantity": 1,
            "source_types_json": "[\"return_refund\"]",
            "expects_physical_return": true,
            "shopee_return_status": "Reembolso concluído",
            "order_paid_amount": 100.0,
            "validation_status": "valid",
            "lisa_status": "received",
        });
        let state: ItemState = serde_json::from_value(existing).unwrap();
        let parsed = ParsedItem {
            order_id: "1".into(),
            sku: "SKU-1".into(),
            shopee_return_status: Some("Solicitação cancelada".into()),
            order_paid_amount: Some(0.0),
            expects_physical_return: false,
            quantity: 0,
            returned_quantity: 0,
            ..ParsedItem::default()
        };
        let merged = merge_state(state, &parsed, "cancelled", 7);
        let sources: Vec<String> =
            serde_json::from_str(merged.source_types_json.as_deref().unwrap()).unwrap();
        assert_eq!(sources, ["cancelled", "return_refund"]);
        assert_eq!(
            merged.shopee_return_status.as_deref(),
            Some("Reembolso concluído")
        );
        assert_eq!(merged.order_paid_amount, Some(100.0));
        // Already validated rows keep their decisions even if the flag flips.
        assert_eq!(merged.validation_status.as_deref(), Some("valid"));
        assert_eq!(merged.lisa_status.as_deref(), Some("received"));
        assert_eq!(merged.last_batch_id, Some(7));
    }

    #[test]
    fn csv_export_neutralizes_formulas_and_quotes_delimiters() {
        let items = vec![serde_json::json!({
            "order_id": "=HYPERLINK(1)",
            "product_name": "Produto, grande",
            "expects_physical_return": true,
            "evidence_count": 2,
            "source_types": ["return_refund"],
        })];
        let csv = export_csv(&items).unwrap();
        let text = String::from_utf8(csv).unwrap();
        assert!(text.starts_with('\u{feff}'));
        assert!(text.contains("'=HYPERLINK(1)"));
        assert!(text.contains("\"Produto, grande\""));
        assert!(text.contains("true"));
        assert!(text.contains("return_refund"));
    }

    #[test]
    fn evidence_root_must_be_private() {
        let root = resolve_upload_root(
            Some(OsStr::new("D:/Pareto/backend/uploads/romaneio")),
            None,
            FsPath::new("D:/Pareto/backend-rust"),
        );
        assert!(root.is_err());
        let private = resolve_upload_root(
            Some(OsStr::new("D:/Pareto/backend/private_uploads/romaneio")),
            None,
            FsPath::new("D:/Pareto/backend-rust"),
        )
        .unwrap();
        assert!(private.ends_with("romaneio"));
    }

    #[test]
    fn excel_serial_dates_are_converted() {
        let datetime = parse_datetime("45566").unwrap();
        assert_eq!(
            datetime.date(),
            NaiveDate::from_ymd_opt(2024, 10, 1).unwrap()
        );
        assert!(parse_datetime("não é data").is_none());
    }
}
