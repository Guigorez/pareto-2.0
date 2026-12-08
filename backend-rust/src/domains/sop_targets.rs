//! S&OP target writes ported from Python's `sales/sop_router.py`.
use crate::{authenticate, authorized_company, AppState};
use axum::{
    extract::State,
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::post,
    Json, Router,
};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::{Postgres, Row, Transaction};
use std::{collections::HashSet, sync::Arc};

#[derive(Debug)]
enum SopError {
    Unauthorized,
    Forbidden,
    CapabilityRequired,
    SheetNotFound,
    Internal,
}
impl IntoResponse for SopError {
    fn into_response(self) -> Response {
        let (status, detail) = match self {
            Self::Unauthorized => (
                StatusCode::UNAUTHORIZED,
                "Nao autorizado. Token de autenticacao ausente.",
            ),
            Self::Forbidden => (
                StatusCode::FORBIDDEN,
                "Empresa nao encontrada ou nao autorizada.",
            ),
            Self::SheetNotFound => (StatusCode::NOT_FOUND, "Sheet not found"),
            Self::CapabilityRequired => (
                StatusCode::FORBIDDEN,
                "Permissão necessária: sales.sop_manage.",
            ),
            Self::Internal => (StatusCode::INTERNAL_SERVER_ERROR, "internal server error"),
        };
        (status, Json(json!({"detail": detail}))).into_response()
    }
}
type Result<T> = std::result::Result<T, SopError>;

pub(crate) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/sales/sop/targets", post(save_targets))
        .route(
            "/api/v1/sales/sop/batch-adjust-targets",
            post(batch_adjust_targets),
        )
}

async fn company(headers: &HeaderMap, state: &AppState) -> Result<i64> {
    authorized_company(headers, state)
        .await
        .map_err(|e| match e.into_response().status() {
            StatusCode::UNAUTHORIZED => SopError::Unauthorized,
            _ => SopError::Forbidden,
        })
}

async fn manage(headers: &HeaderMap, state: &AppState, company_id: i64) -> Result<String> {
    let subject = authenticate(headers, state)
        .await
        .map_err(|_| SopError::Unauthorized)?;
    super::supply::require_capability(&state.db, company_id, &subject, "sales.sop_manage")
        .await
        .map_err(|response| match response.status() {
            StatusCode::FORBIDDEN => SopError::CapabilityRequired,
            _ => SopError::Internal,
        })?;
    sqlx::query_scalar::<_, String>(r#"SELECT u.id FROM account a JOIN "user" u ON u.id=a."userId" WHERE a."accountId"=$1 AND a."providerId"='clerk' LIMIT 1"#)
        .bind(subject).fetch_one(&state.db).await.map_err(|_| SopError::Internal)
}

async fn audit(
    tx: &mut Transaction<'_, Postgres>,
    company_id: i64,
    actor: &str,
    action: &str,
    entity: &str,
    entity_id: Option<i64>,
    changes: Value,
    request_id: Option<&str>,
) -> Result<()> {
    sqlx::query(r#"INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,source_client,request_id,created_at) VALUES(now(),$1,'user',$2,(SELECT name FROM "user" WHERE id=$2),$3,$4,$5,NULL,'success',$6,'web',$7,now())"#)
        .bind(company_id).bind(actor).bind(action).bind(entity).bind(entity_id.map(|v| v.to_string())).bind(changes.to_string()).bind(request_id)
        .execute(&mut **tx).await.map_err(|_| SopError::Internal)?;
    Ok(())
}
fn request_id(headers: &HeaderMap) -> Option<&str> {
    headers.get("x-request-id").and_then(|v| v.to_str().ok())
}

#[derive(Deserialize)]
struct TargetUpdate {
    material_id: i32,
    year: i32,
    month: i32,
    target_qty: Option<i32>,
    target_price: Option<f64>,
    planned_purchase_qty: Option<i32>,
}
#[derive(Deserialize)]
struct TargetBulk {
    updates: Vec<TargetUpdate>,
}

async fn save_targets(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<TargetBulk>,
) -> Result<Json<Value>> {
    let company_id = company(&headers, &state).await?;
    let actor = manage(&headers, &state, company_id).await?;
    let mut tx = state.db.begin().await.map_err(|_| SopError::Internal)?;
    let mut target_map = std::collections::HashMap::<(i32, i32, i32), i32>::new();
    if !payload.updates.is_empty() {
        let materials: Vec<i32> = payload
            .updates
            .iter()
            .map(|u| u.material_id)
            .collect::<HashSet<_>>()
            .into_iter()
            .collect();
        let years: Vec<i32> = payload
            .updates
            .iter()
            .map(|u| u.year)
            .collect::<HashSet<_>>()
            .into_iter()
            .collect();
        let months: Vec<i32> = payload
            .updates
            .iter()
            .map(|u| u.month)
            .collect::<HashSet<_>>()
            .into_iter()
            .collect();
        let rows = sqlx::query("SELECT id,material_id,year,month FROM sop_targets WHERE company_id=$1 AND material_id=ANY($2) AND year=ANY($3) AND month=ANY($4)")
            .bind(company_id).bind(materials).bind(years).bind(months).fetch_all(&mut *tx).await.map_err(|_| SopError::Internal)?;
        for row in rows {
            target_map.insert(
                (row.get("material_id"), row.get("year"), row.get("month")),
                row.get("id"),
            );
        }
    }
    let mut created_count = 0usize;
    // All writers acquire target locks in the same order. Stable sorting preserves
    // the order of partial updates when a request repeats the same key.
    let mut ordered_updates: Vec<&TargetUpdate> = payload.updates.iter().collect();
    ordered_updates.sort_by_key(|update| (update.material_id, update.year, update.month));
    for u in ordered_updates {
        let key = (u.material_id, u.year, u.month);
        if let Some(id) = target_map.get(&key).copied() {
            sqlx::query("UPDATE sop_targets SET target_qty=COALESCE($3,target_qty),target_price=COALESCE($4,target_price),planned_purchase_qty=COALESCE($5,planned_purchase_qty),updated_at=now() WHERE id=$1 AND company_id=$2")
                .bind(id).bind(company_id).bind(u.target_qty).bind(u.target_price).bind(u.planned_purchase_qty).execute(&mut *tx).await.map_err(|_| SopError::Internal)?;
        } else {
            // The pre-read above is useful for batching, but cannot prevent two
            // requests from concurrently observing a missing key. Let the
            // database's unique constraint serialize those writes.
            let row = sqlx::query("INSERT INTO sop_targets(company_id,material_id,year,month,target_qty,target_price,planned_purchase_qty,created_at,updated_at) VALUES($1,$2,$3,$4,COALESCE($5,0),COALESCE($6,0),COALESCE($7,0),now(),now()) ON CONFLICT (company_id,material_id,year,month) DO UPDATE SET target_qty=COALESCE($5,sop_targets.target_qty),target_price=COALESCE($6,sop_targets.target_price),planned_purchase_qty=COALESCE($7,sop_targets.planned_purchase_qty),updated_at=now() RETURNING id,(xmax=0) AS inserted")
                .bind(company_id).bind(u.material_id).bind(u.year).bind(u.month).bind(u.target_qty).bind(u.target_price).bind(u.planned_purchase_qty).fetch_one(&mut *tx).await.map_err(|_| SopError::Internal)?;
            let id: i32 = row.get("id");
            let inserted: bool = row.get("inserted");
            target_map.insert(key, id);
            created_count += usize::from(inserted);
        }
    }
    let mut seen = HashSet::new();
    let material_sample: Vec<i32> = payload
        .updates
        .iter()
        .map(|update| update.material_id)
        .filter(|v| seen.insert(*v))
        .take(25)
        .collect();
    audit(&mut tx,company_id,&actor,"sales.sop_targets_updated","sop_target",None,json!({"update_count":payload.updates.len(),"created_count":created_count,"material_id_sample":material_sample}),request_id(&headers)).await?;
    tx.commit().await.map_err(|_| SopError::Internal)?;
    Ok(Json(json!({"status":"ok"})))
}

#[derive(Deserialize)]
struct BatchAdjust {
    sheet_id: i32,
    percent_adjustment: f64,
    start_year: i32,
    start_month: i32,
    end_year: Option<i32>,
    end_month: Option<i32>,
    material_ids: Option<Vec<i32>>,
}

// Python's round() uses ties-to-even; f64::round() instead rounds ties away from zero.
fn py_round_nonnegative(v: f64) -> i32 {
    let floor = v.floor();
    let frac = v - floor;
    let n = if frac < 0.5 {
        floor
    } else if frac > 0.5 {
        floor + 1.0
    } else if (floor as i64) % 2 == 0 {
        floor
    } else {
        floor + 1.0
    };
    n.clamp(0.0, i32::MAX as f64) as i32
}

async fn batch_adjust_targets(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<BatchAdjust>,
) -> Result<Json<Value>> {
    let company_id = company(&headers, &state).await?;
    let actor = manage(&headers, &state, company_id).await?;
    let mut tx = state.db.begin().await.map_err(|_| SopError::Internal)?;
    let owned_sheet = sqlx::query_scalar::<_, i32>(
        "SELECT id FROM sop_sheets WHERE id = $1 AND company_id = $2 FOR UPDATE",
    )
    .bind(payload.sheet_id)
    .bind(company_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| SopError::Internal)?;
    if owned_sheet.is_none() {
        return Err(SopError::SheetNotFound);
    }
    let target_materials = if let Some(ids) = payload.material_ids.filter(|ids| !ids.is_empty()) {
        ids
    } else {
        sqlx::query_scalar::<_, i32>("SELECT material_id FROM sop_sheet_products WHERE sheet_id=$1")
            .bind(payload.sheet_id)
            .fetch_all(&mut *tx)
            .await
            .map_err(|_| SopError::Internal)?
    };
    // Python returns before recording audit when the sheet resolves to no
    // products; preserve that empty-result behavior.
    if target_materials.is_empty() {
        return Ok(Json(json!({"status":"ok","updated_count":0})));
    }
    let updated_count = {
        let mut sql=String::from("SELECT id,target_qty FROM sop_targets WHERE company_id=$1 AND material_id=ANY($2) AND (year>$3 OR (year=$3 AND month>=$4))");
        if payload.end_year.is_some() && payload.end_month.is_some() {
            sql.push_str(" AND (year<$5 OR (year=$5 AND month<=$6))");
        }
        sql.push_str(" ORDER BY material_id,year,month FOR UPDATE");
        let mut q = sqlx::query(&sql)
            .bind(company_id)
            .bind(&target_materials)
            .bind(payload.start_year)
            .bind(payload.start_month);
        if let (Some(y), Some(m)) = (payload.end_year, payload.end_month) {
            q = q.bind(y).bind(m);
        }
        let rows = q
            .fetch_all(&mut *tx)
            .await
            .map_err(|_| SopError::Internal)?;
        for row in &rows {
            let new_qty = py_round_nonnegative(
                row.get::<i32, _>("target_qty") as f64 * (1.0 + payload.percent_adjustment / 100.0),
            );
            sqlx::query("UPDATE sop_targets SET target_qty=$2 WHERE id=$1 AND company_id=$3")
                .bind(row.get::<i32, _>("id"))
                .bind(new_qty)
                .bind(company_id)
                .execute(&mut *tx)
                .await
                .map_err(|_| SopError::Internal)?;
        }
        rows.len()
    };
    audit(&mut tx,company_id,&actor,"sales.sop_targets_batch_adjusted","sop_sheet",Some(payload.sheet_id as i64),json!({"percent_adjustment":payload.percent_adjustment,"updated_count":updated_count,"start_period":format!("{}-{:02}",payload.start_year,payload.start_month)}),request_id(&headers)).await?;
    tx.commit().await.map_err(|_| SopError::Internal)?;
    Ok(Json(json!({"status":"ok","updated_count":updated_count})))
}
