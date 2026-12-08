//! Versioned task review and approval endpoints.
//!
//! All projections, normalized records, activity and audit writes share a
//! PostgreSQL transaction. The task lane is intentionally left untouched.

use super::super::ActorContext;
use super::{actor_context, bad_request, has_capability};
use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::post,
    Json, Router,
};
use chrono::NaiveDateTime;
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::{Postgres, Row, Transaction};
use std::sync::Arc;

pub(super) fn router() -> Router<Arc<crate::AppState>> {
    Router::new()
        .route("/api/v1/tasks/tasks/:task_id/review", post(submit_review))
        .route(
            "/api/v1/tasks/tasks/:task_id/approval",
            post(decide_approval),
        )
}

#[derive(Deserialize)]
struct ApprovalInput {
    decision: String,
    reason: Option<String>,
}

fn conflict(message: impl Into<String>) -> Response {
    (
        StatusCode::CONFLICT,
        Json(json!({"detail": message.into()})),
    )
        .into_response()
}

fn not_found() -> Response {
    (
        StatusCode::NOT_FOUND,
        Json(json!({"detail":"Task not found"})),
    )
        .into_response()
}

async fn load_visible_task(
    tx: &mut Transaction<'_, Postgres>,
    company_id: i64,
    task_id: i32,
    actor_id: &str,
) -> Result<Option<sqlx::postgres::PgRow>, crate::ApiError> {
    let row = sqlx::query(
        "SELECT * FROM tasks WHERE id=$1 AND company_id=$2 AND archived_at IS NULL FOR UPDATE",
    )
    .bind(task_id)
    .bind(company_id)
    .fetch_optional(&mut **tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?;
    let Some(row) = row else { return Ok(None) };
    if !super::task_visible(&row, actor_id)? {
        return Ok(None);
    }
    Ok(Some(row))
}

async fn can_edit(
    state: &crate::AppState,
    actor: &ActorContext,
    row: &sqlx::postgres::PgRow,
) -> Result<bool, crate::ApiError> {
    let scope: &str = row
        .try_get("visibility_scope")
        .map_err(|_| crate::ApiError::Internal)?;
    let owner: Option<&str> = row
        .try_get("owner_id")
        .map_err(|_| crate::ApiError::Internal)?;
    if matches!(scope, "personal" | "private") {
        return Ok(owner == Some(actor.user_id.as_str()));
    }
    let team_id: Option<&str> = row
        .try_get("team_id")
        .map_err(|_| crate::ApiError::Internal)?;
    has_capability(
        state,
        actor,
        "tasks.edit",
        if scope == "team" { "team" } else { "company" },
        team_id,
    )
    .await
}

async fn can_approve(
    state: &crate::AppState,
    actor: &ActorContext,
    row: &sqlx::postgres::PgRow,
) -> Result<bool, crate::ApiError> {
    let scope: &str = row
        .try_get("visibility_scope")
        .map_err(|_| crate::ApiError::Internal)?;
    let owner: Option<&str> = row
        .try_get("owner_id")
        .map_err(|_| crate::ApiError::Internal)?;
    if matches!(scope, "personal" | "private") && owner != Some(actor.user_id.as_str()) {
        return Ok(false);
    }
    let team_id: Option<&str> = row
        .try_get("team_id")
        .map_err(|_| crate::ApiError::Internal)?;
    has_capability(
        state,
        actor,
        "tasks.approve",
        match scope {
            "personal" | "private" => "own",
            "team" => "team",
            _ => "company",
        },
        if scope == "team" { team_id } else { None },
    )
    .await
}

fn approval_snapshot(row: &sqlx::postgres::PgRow) -> Result<Value, crate::ApiError> {
    let tags: Option<String> = row.try_get("tags").map_err(|_| crate::ApiError::Internal)?;
    let assignees: Option<String> = row
        .try_get("assignees")
        .map_err(|_| crate::ApiError::Internal)?;
    let subtasks: Option<String> = row
        .try_get("subtasks")
        .map_err(|_| crate::ApiError::Internal)?;
    let parse = |value: Option<String>| {
        value
            .and_then(|raw| serde_json::from_str::<Value>(&raw).ok())
            .unwrap_or_else(|| json!([]))
    };
    Ok(json!({
        "task_id": row.try_get::<i32,_>("id").map_err(|_| crate::ApiError::Internal)?,
        "title": row.try_get::<String,_>("title").map_err(|_| crate::ApiError::Internal)?,
        "description": row.try_get::<Option<String>,_>("description").map_err(|_| crate::ApiError::Internal)?,
        "status": row.try_get::<String,_>("status").map_err(|_| crate::ApiError::Internal)?,
        "priority": row.try_get::<String,_>("priority").map_err(|_| crate::ApiError::Internal)?,
        "start_date": row.try_get::<Option<chrono::NaiveDate>,_>("start_date").map_err(|_| crate::ApiError::Internal)?,
        "due_date": row.try_get::<Option<chrono::NaiveDate>,_>("due_date").map_err(|_| crate::ApiError::Internal)?,
        "project": row.try_get::<Option<String>,_>("project").map_err(|_| crate::ApiError::Internal)?,
        "visibility_scope": row.try_get::<String,_>("visibility_scope").map_err(|_| crate::ApiError::Internal)?,
        "owner_id": row.try_get::<Option<String>,_>("owner_id").map_err(|_| crate::ApiError::Internal)?,
        "team_id": row.try_get::<Option<String>,_>("team_id").map_err(|_| crate::ApiError::Internal)?,
        "responsibility_id": row.try_get::<Option<i32>,_>("responsibility_id").map_err(|_| crate::ApiError::Internal)?,
        "tags": parse(tags), "assignees": parse(assignees), "subtasks": parse(subtasks),
    }))
}

async fn write_activity(
    tx: &mut Transaction<'_, Postgres>,
    company_id: i64,
    task_id: i32,
    actor_id: &str,
    event_type: &str,
    reason: Option<&str>,
    payload: Value,
) -> Result<(), crate::ApiError> {
    sqlx::query("INSERT INTO task_activity(company_id,task_id,actor_id,event_type,source_client,reason,payload,created_at) VALUES($1,$2,$3,$4,'web',$5,$6,CURRENT_TIMESTAMP)")
        .bind(company_id).bind(task_id).bind(actor_id).bind(event_type).bind(reason)
        .bind(payload.to_string()).execute(&mut **tx).await.map_err(|_| crate::ApiError::Internal)?;
    Ok(())
}

async fn write_audit(
    tx: &mut Transaction<'_, Postgres>,
    company_id: i64,
    actor_id: &str,
    task_id: i32,
    title: &str,
    action: &str,
    changes: Value,
    request_id: Option<&str>,
) -> Result<(), crate::ApiError> {
    sqlx::query(r#"INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,source_client,request_id,created_at) VALUES(CURRENT_TIMESTAMP,$1,'user',$2,(SELECT name FROM "user" WHERE id=$2),$3,'task',$4,$5,'success',$6,'web',$7,CURRENT_TIMESTAMP)"#)
        .bind(company_id).bind(actor_id).bind(action).bind(task_id.to_string()).bind(title)
        .bind(changes.to_string()).bind(request_id).execute(&mut **tx).await.map_err(|_| crate::ApiError::Internal)?;
    Ok(())
}

async fn submit_review(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Path(task_id): Path<i32>,
) -> Result<Response, crate::ApiError> {
    let actor = actor_context(&headers, &state).await?;
    let mut tx = state
        .db
        .begin()
        .await
        .map_err(|_| crate::ApiError::Internal)?;
    let Some(current) =
        load_visible_task(&mut tx, actor.company_id, task_id, &actor.user_id).await?
    else {
        return Ok(not_found());
    };
    if !can_edit(&state, &actor, &current).await? {
        return Err(crate::ApiError::Forbidden);
    }
    let approval_state: &str = current
        .try_get("approval_state")
        .map_err(|_| crate::ApiError::Internal)?;
    if matches!(approval_state, "pending" | "approved") {
        return Ok(conflict(
            "A tarefa já está aguardando ou possui uma aprovação ativa.",
        ));
    }
    let version: i32 = current
        .try_get("version")
        .map_err(|_| crate::ApiError::Internal)?;
    let next_version = version + 1;
    let snapshot = approval_snapshot(&current)?;
    let title: String = current
        .try_get("title")
        .map_err(|_| crate::ApiError::Internal)?;
    let updated = sqlx::query("UPDATE tasks SET approval_state='pending',approval_requested_by=$3,approval_requested_at=CURRENT_TIMESTAMP,approval_decided_by=NULL,approval_decided_at=NULL,approval_reason=NULL,version=$4,updated_at=CURRENT_TIMESTAMP WHERE id=$1 AND company_id=$2 AND version=$5 AND archived_at IS NULL RETURNING *")
        .bind(task_id).bind(actor.company_id).bind(&actor.user_id).bind(next_version).bind(version)
        .fetch_optional(&mut *tx).await.map_err(|_| crate::ApiError::Internal)?;
    let Some(updated) = updated else {
        return Ok(conflict(
            "A tarefa mudou durante o envio. Atualize e tente novamente.",
        ));
    };
    let request_id: i32 = sqlx::query_scalar("INSERT INTO task_approval_requests(company_id,task_id,submitted_task_version,state,requested_by,requested_at,snapshot,created_at,updated_at) VALUES($1,$2,$3,'pending',$4,CURRENT_TIMESTAMP,$5,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) RETURNING id")
        .bind(actor.company_id).bind(task_id).bind(next_version).bind(&actor.user_id).bind(snapshot.to_string())
        .fetch_one(&mut *tx).await.map_err(|_| crate::ApiError::Internal)?;
    write_activity(
        &mut tx,
        actor.company_id,
        task_id,
        &actor.user_id,
        "task_review_requested",
        None,
        json!({"request_id":request_id,"task_version":next_version}),
    )
    .await?;
    write_audit(
        &mut tx,
        actor.company_id,
        &actor.user_id,
        task_id,
        &title,
        "task.review_requested",
        json!({"approval_state":"pending"}),
        headers.get("x-request-id").and_then(|v| v.to_str().ok()),
    )
    .await?;
    tx.commit().await.map_err(|_| crate::ApiError::Internal)?;
    Ok((StatusCode::OK, Json(super::task_response(&updated)?)).into_response())
}

async fn decide_approval(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Path(task_id): Path<i32>,
    Json(input): Json<ApprovalInput>,
) -> Result<Response, crate::ApiError> {
    if !matches!(
        input.decision.as_str(),
        "approve" | "changes_requested" | "reopen"
    ) {
        return Err(bad_request("Decisão de aprovação inválida."));
    }
    let reason = input
        .reason
        .map(|value| value.split_whitespace().collect::<Vec<_>>().join(" "))
        .filter(|value| !value.is_empty());
    if reason
        .as_ref()
        .is_some_and(|value| value.chars().count() > 1000)
    {
        return Err(bad_request("reason must contain at most 1000 characters"));
    }
    if input.decision == "changes_requested"
        && reason
            .as_ref()
            .is_none_or(|value| value.chars().count() < 3)
    {
        return Err(bad_request("Informe o motivo dos ajustes solicitados."));
    }

    let actor = actor_context(&headers, &state).await?;
    let mut tx = state
        .db
        .begin()
        .await
        .map_err(|_| crate::ApiError::Internal)?;
    let Some(current) =
        load_visible_task(&mut tx, actor.company_id, task_id, &actor.user_id).await?
    else {
        return Ok(not_found());
    };
    if !can_approve(&state, &actor, &current).await? {
        return Err(crate::ApiError::Forbidden);
    }
    let state_now: &str = current
        .try_get("approval_state")
        .map_err(|_| crate::ApiError::Internal)?;
    let request_state = if input.decision == "reopen" {
        "approved"
    } else {
        "pending"
    };
    let mut request = sqlx::query("SELECT * FROM task_approval_requests WHERE company_id=$1 AND task_id=$2 AND state=$3 ORDER BY created_at DESC,id DESC LIMIT 1 FOR UPDATE")
        .bind(actor.company_id).bind(task_id).bind(request_state).fetch_optional(&mut *tx).await.map_err(|_| crate::ApiError::Internal)?;
    if request.is_none() && request_state == "pending" && state_now == "pending" {
        // Compatibility for legacy tasks whose projection predates normalized requests.
        let version: i32 = current
            .try_get("version")
            .map_err(|_| crate::ApiError::Internal)?;
        let requested_by: Option<String> = current
            .try_get("approval_requested_by")
            .map_err(|_| crate::ApiError::Internal)?;
        let snapshot = approval_snapshot(&current)?;
        let requested_at: Option<NaiveDateTime> = current
            .try_get("approval_requested_at")
            .map_err(|_| crate::ApiError::Internal)?;
        request = Some(sqlx::query("INSERT INTO task_approval_requests(company_id,task_id,submitted_task_version,state,requested_by,requested_at,snapshot,created_at,updated_at) VALUES($1,$2,$3,'pending',$4,COALESCE($5,CURRENT_TIMESTAMP),$6,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) RETURNING *")
            .bind(actor.company_id).bind(task_id).bind(version).bind(requested_by).bind(requested_at).bind(snapshot.to_string())
            .fetch_one(&mut *tx).await.map_err(|_| crate::ApiError::Internal)?);
    }
    let Some(request) = request else {
        return Ok(conflict(
            "Não foi encontrado um pedido de aprovação compatível.",
        ));
    };
    let requested_by: Option<String> = request
        .try_get("requested_by")
        .map_err(|_| crate::ApiError::Internal)?;
    if requested_by.as_deref() == Some(actor.user_id.as_str()) {
        return Err(crate::ApiError::Forbidden);
    }
    let version: i32 = current
        .try_get("version")
        .map_err(|_| crate::ApiError::Internal)?;
    let submitted_version: i32 = request
        .try_get("submitted_task_version")
        .map_err(|_| crate::ApiError::Internal)?;
    if request_state == "pending" && version != submitted_version {
        return Ok(conflict(
            "A entrega mudou depois de ser enviada para revisão. Envie uma nova versão.",
        ));
    }
    let next_state = match input.decision.as_str() {
        "approve" if state_now == "pending" => "approved",
        "changes_requested" if state_now == "pending" => "changes_requested",
        "reopen" if state_now == "approved" => "reopened",
        "reopen" => return Ok(conflict("Somente uma tarefa aprovada pode ser reaberta.")),
        _ => return Ok(conflict("A tarefa não está aguardando uma decisão.")),
    };
    let event_type = match input.decision.as_str() {
        "approve" => "task_approved",
        "changes_requested" => "task_changes_requested",
        _ => "task_reopened",
    };
    let title: String = current
        .try_get("title")
        .map_err(|_| crate::ApiError::Internal)?;
    let next_version = version + 1;
    let updated = sqlx::query("UPDATE tasks SET approval_state=$3,approval_decided_by=$4,approval_decided_at=CURRENT_TIMESTAMP,approval_reason=$5,version=$6,updated_at=CURRENT_TIMESTAMP WHERE id=$1 AND company_id=$2 AND version=$7 AND archived_at IS NULL RETURNING *")
        .bind(task_id).bind(actor.company_id).bind(next_state).bind(&actor.user_id).bind(&reason).bind(next_version).bind(version)
        .fetch_optional(&mut *tx).await.map_err(|_| crate::ApiError::Internal)?;
    let Some(updated) = updated else {
        return Ok(conflict(
            "A tarefa mudou durante a decisão. Atualize e tente novamente.",
        ));
    };
    let request_id: i32 = request
        .try_get("id")
        .map_err(|_| crate::ApiError::Internal)?;
    let snapshot: String = request
        .try_get("snapshot")
        .map_err(|_| crate::ApiError::Internal)?;
    sqlx::query("UPDATE task_approval_requests SET state=$3,closed_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=$1 AND company_id=$2")
        .bind(request_id).bind(actor.company_id).bind(next_state).execute(&mut *tx).await.map_err(|_| crate::ApiError::Internal)?;
    sqlx::query("INSERT INTO task_approval_decisions(company_id,task_id,request_id,decision,decided_by,reason,evaluated_task_version,snapshot,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,CURRENT_TIMESTAMP)")
        .bind(actor.company_id).bind(task_id).bind(request_id).bind(&input.decision).bind(&actor.user_id).bind(&reason).bind(next_version).bind(snapshot)
        .execute(&mut *tx).await.map_err(|_| crate::ApiError::Internal)?;
    write_activity(&mut tx, actor.company_id, task_id, &actor.user_id, event_type,
        reason.as_deref().map(|value| value.chars().take(255).collect::<String>()).as_deref(),
        json!({"decision":input.decision,"state":next_state,"request_id":request_id,"task_version":next_version})).await?;
    write_audit(
        &mut tx,
        actor.company_id,
        &actor.user_id,
        task_id,
        &title,
        "task.approval_decided",
        json!({"decision":input.decision,"approval_state":next_state,"reason":reason}),
        headers.get("x-request-id").and_then(|v| v.to_str().ok()),
    )
    .await?;
    tx.commit().await.map_err(|_| crate::ApiError::Internal)?;
    Ok((StatusCode::OK, Json(super::task_response(&updated)?)).into_response())
}
