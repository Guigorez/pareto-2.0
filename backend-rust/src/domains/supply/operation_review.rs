use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::post,
    Json, Router,
};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use std::sync::Arc;

use super::require_capability;
use crate::{authenticate, authorized_actor, AppState};

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(
            "/api/v1/purchase/operations/:operation_id/submit-review",
            post(submit_review),
        )
        .route(
            "/api/v1/purchase/operations/:operation_id/decide",
            post(decide_review),
        )
}

#[derive(Deserialize)]
struct SubmitInput {
    notes: Option<String>,
}
#[derive(Deserialize)]
struct DecisionInput {
    decision: String,
    notes: Option<String>,
}

fn error(status: StatusCode, detail: impl Into<String>) -> Response {
    (status, Json(json!({"detail": detail.into()}))).into_response()
}
fn internal() -> Response {
    error(StatusCode::INTERNAL_SERVER_ERROR, "internal server error")
}

async fn submit_review(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
    input: Option<Json<SubmitInput>>,
) -> Result<Response, Response> {
    let actor = authorized_actor(&headers, &state)
        .await
        .map_err(IntoResponse::into_response)?;
    let subject = authenticate(&headers, &state)
        .await
        .map_err(IntoResponse::into_response)?;
    if let Err(err) = require_capability(
        &state.db,
        actor.company_id,
        &subject,
        "procurement.operations_manage",
    )
    .await
    {
        if err.status() == StatusCode::FORBIDDEN {
            return Err(error(
                StatusCode::FORBIDDEN,
                "Permissão necessária: procurement.operations_manage.",
            ));
        }
        return Err(err);
    }
    let notes = input.and_then(|Json(v)| v.notes);
    if notes.as_ref().is_some_and(|v| v.chars().count() > 2000) {
        return Err(error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "notes must be at most 2000 characters",
        ));
    }
    let mut tx = state.db.begin().await.map_err(|_| internal())?;
    let row = sqlx::query(
        "SELECT * FROM purchase_import_operation WHERE company_id=$1 AND id=$2 FOR UPDATE",
    )
    .bind(actor.company_id)
    .bind(id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| internal())?
    .ok_or_else(|| error(StatusCode::NOT_FOUND, "Operação não encontrada"))?;
    let status: String = row
        .try_get("approval_status")
        .unwrap_or_else(|_| "draft".into());
    if status == "approved" || status == "in_review" {
        return Err(error(
            StatusCode::CONFLICT,
            format!("A operação já está no estado '{status}'."),
        ));
    }
    sqlx::query("UPDATE purchase_import_operation SET approval_status='in_review',submitted_by=$3,submitted_at=now(),submission_notes=$4,review_decision=NULL,updated_at=now() WHERE id=$1 AND company_id=$2")
        .bind(id).bind(actor.company_id).bind(&actor.user_id).bind(&notes).execute(&mut *tx).await.map_err(|_| internal())?;
    let value = operation_response(&mut tx, actor.company_id, id).await?;
    audit(
        &mut tx,
        actor.company_id,
        &actor.user_id,
        "purchase.operation_submitted_for_review",
        id,
        value["name"].as_str(),
        json!({"approval_status":"in_review","submitted_by":actor.user_id,"notes":notes}),
    )
    .await?;
    tx.commit().await.map_err(|_| internal())?;
    Ok(Json(value).into_response())
}

async fn decide_review(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
    Json(input): Json<DecisionInput>,
) -> Result<Response, Response> {
    let actor = authorized_actor(&headers, &state)
        .await
        .map_err(IntoResponse::into_response)?;
    let subject = authenticate(&headers, &state)
        .await
        .map_err(IntoResponse::into_response)?;
    if let Err(err) = require_capability(
        &state.db,
        actor.company_id,
        &subject,
        "procurement.operations_manage",
    )
    .await
    {
        if err.status() == StatusCode::FORBIDDEN {
            return Err(error(
                StatusCode::FORBIDDEN,
                "Permissão necessária: procurement.operations_manage.",
            ));
        }
        return Err(err);
    }
    if input
        .notes
        .as_ref()
        .is_some_and(|v| v.chars().count() > 2000)
    {
        return Err(error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "notes must be at most 2000 characters",
        ));
    }
    if !["approve", "changes_requested", "reopen"].contains(&input.decision.as_str()) {
        return Err(error(
            StatusCode::UNPROCESSABLE_ENTITY,
            format!("Decisão de revisão inválida: {}", input.decision),
        ));
    }
    let role: Option<String> = sqlx::query_scalar("SELECT role FROM \"user\" WHERE id=$1")
        .bind(&actor.user_id)
        .fetch_optional(&state.db)
        .await
        .map_err(|_| internal())?
        .flatten();
    let mut tx = state.db.begin().await.map_err(|_| internal())?;
    let row = sqlx::query(
        "SELECT * FROM purchase_import_operation WHERE company_id=$1 AND id=$2 FOR UPDATE",
    )
    .bind(actor.company_id)
    .bind(id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| internal())?
    .ok_or_else(|| error(StatusCode::NOT_FOUND, "Operação não encontrada"))?;
    let submitted_by: Option<String> = row.try_get("submitted_by").ok();
    if input.decision == "approve"
        && !actor.is_superuser
        && role.as_deref().map(|v| v.to_lowercase()).as_deref() != Some("admin")
        && submitted_by.as_deref() == Some(&actor.user_id)
    {
        return Err(error(
            StatusCode::FORBIDDEN,
            "A pessoa que preparou e submeteu a operação de compras não pode autoaprovar.",
        ));
    }
    let snapshot = if input.decision == "approve" {
        // Match SQLModel service semantics: total_fob falls back to qty × unit_fob
        // only when the stored total is null or zero; container costs are summed as-is.
        let totals = sqlx::query("SELECT COALESCE(SUM(CASE WHEN COALESCE(total_fob,0)=0 THEN COALESCE(quantity,0)*COALESCE(unit_fob,0) ELSE total_fob END),0)::float8 AS fob FROM purchase_item WHERE company_id=$1 AND operation_id=$2")
            .bind(actor.company_id).bind(id).fetch_one(&mut *tx).await.map_err(|_| internal())?;
        let containers = sqlx::query("SELECT COALESCE(SUM(COALESCE(total_cif,0)),0)::float8 AS cif, COALESCE(SUM(COALESCE(final_total_cost,0)),0)::float8 AS landed FROM purchase_order WHERE company_id=$1 AND operation_id=$2")
            .bind(actor.company_id).bind(id).fetch_one(&mut *tx).await.map_err(|_| internal())?;
        let fob: f64 = totals.try_get("fob").unwrap_or(0.0);
        let cif: f64 = containers.try_get("cif").unwrap_or(0.0);
        let landed: f64 = containers.try_get("landed").unwrap_or(0.0);
        Some((round2(fob), round2(cif), round2(landed)))
    } else {
        None
    };
    if let Some((fob, cif, landed)) = snapshot {
        let exchange: f64 = row
            .try_get::<Option<f64>, _>("exchange_rate")
            .ok()
            .flatten()
            .unwrap_or(1.0);
        sqlx::query("UPDATE purchase_import_operation SET approval_status='approved',approved_total_fob=$3,approved_total_cif=$4,approved_total_landed_cost=$5,approved_exchange_rate=$6,reviewed_by=$7,reviewed_at=now(),review_decision='approved',review_notes=$8,updated_at=now() WHERE id=$1 AND company_id=$2 RETURNING to_jsonb(purchase_import_operation) AS v")
            .bind(id).bind(actor.company_id).bind(fob).bind(cif).bind(landed).bind(exchange).bind(&actor.user_id).bind(&input.notes).execute(&mut *tx).await.map_err(|_| internal())?;
    } else if input.decision == "changes_requested" {
        sqlx::query("UPDATE purchase_import_operation SET approval_status='changes_requested',reviewed_by=$3,reviewed_at=now(),review_decision='changes_requested',review_notes=$4,updated_at=now() WHERE id=$1 AND company_id=$2 RETURNING to_jsonb(purchase_import_operation) AS v")
            .bind(id).bind(actor.company_id).bind(&actor.user_id).bind(&input.notes).execute(&mut *tx).await.map_err(|_| internal())?;
    } else {
        sqlx::query("UPDATE purchase_import_operation SET approval_status='draft',review_decision='reopened',review_notes=$3,updated_at=now() WHERE id=$1 AND company_id=$2 RETURNING to_jsonb(purchase_import_operation) AS v")
            .bind(id).bind(actor.company_id).bind(&input.notes).execute(&mut *tx).await.map_err(|_| internal())?;
    };
    let value = operation_response(&mut tx, actor.company_id, id).await?;
    let action = "purchase.operation_review_decided";
    let snapshot_json = if input.decision == "approve" {
        json!({"total_fob":value["approved_total_fob"],"total_cif":value["approved_total_cif"],"total_landed_cost":value["approved_total_landed_cost"],"exchange_rate":value["approved_exchange_rate"]})
    } else {
        Value::Null
    };
    audit(&mut tx, actor.company_id, &actor.user_id, action, id, value["name"].as_str(), json!({"decision":input.decision,"approval_status":value["approval_status"],"reviewed_by":value["reviewed_by"],"notes":input.notes,"snapshot":snapshot_json})).await?;
    tx.commit().await.map_err(|_| internal())?;
    Ok(Json(value).into_response())
}

fn round2(value: f64) -> f64 {
    (value * 100.0).round() / 100.0
}

async fn audit(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    company: i64,
    actor: &str,
    action: &str,
    id: i64,
    label: Option<&str>,
    changes: Value,
) -> Result<(), Response> {
    sqlx::query("INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,source_client,created_at) VALUES(now(),$1,'user',$2,$3,'import_operation',$4,$5,'success',$6,'web',now())")
        .bind(company).bind(actor).bind(action).bind(id.to_string()).bind(label).bind(changes.to_string())
        .execute(&mut **tx).await.map_err(|_| internal())?;
    Ok(())
}

async fn operation_response(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    company: i64,
    id: i64,
) -> Result<Value, Response> {
    let row = sqlx::query("SELECT to_jsonb(o) || jsonb_build_object('containers',coalesce((SELECT jsonb_agg(to_jsonb(po) || jsonb_build_object('items',coalesce((SELECT jsonb_agg(to_jsonb(i)) FROM purchase_item i WHERE i.company_id=$1 AND i.order_id=po.id),'[]'::jsonb))) FROM purchase_order po WHERE po.company_id=$1 AND po.operation_id=o.id),'[]'::jsonb),'items',coalesce((SELECT jsonb_agg(to_jsonb(i)) FROM purchase_item i WHERE i.company_id=$1 AND i.operation_id=o.id),'[]'::jsonb)) AS v FROM purchase_import_operation o WHERE o.company_id=$1 AND o.id=$2")
        .bind(company).bind(id).fetch_one(&mut **tx).await.map_err(|_| internal())?;
    row.try_get("v").map_err(|_| internal())
}
