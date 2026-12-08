//! Remaining work routes: notifications list/create and legacy task actions
//! (evidence registration, edit lock/unlock, and archive restore).

use super::{
    actor_context, has_capability_using,
    tasks::{task_response, task_visible},
    ActorContext,
};
use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use chrono::{Duration, NaiveDateTime, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::{Postgres, Row, Transaction};
use std::sync::Arc;

pub(super) fn router() -> Router<Arc<crate::AppState>> {
    Router::new()
        .route("/api/v1/notifications", post(create_notification))
        .route(
            "/api/v1/notifications/",
            get(list_notifications).post(create_notification),
        )
        .route(
            "/api/v1/tasks/tasks/:task_id/evidence",
            post(register_task_evidence),
        )
        .route("/api/v1/tasks/tasks/:task_id/lock", post(lock_task))
        .route("/api/v1/tasks/tasks/:task_id/unlock", post(unlock_task))
        .route("/api/v1/tasks/tasks/:task_id/restore", post(restore_task))
}

#[derive(Deserialize)]
struct NotificationCreate {
    title: String,
    message: String,
    #[serde(rename = "type", default = "default_notification_type")]
    kind: String,
    entity_type: Option<String>,
    entity_id: Option<i32>,
    url: Option<String>,
    user_id: Option<String>,
}

fn default_notification_type() -> String {
    "info".to_owned()
}

#[derive(Deserialize, Default)]
struct TaskEvidenceRegister {
    evidence_text: Option<String>,
    evidence_url: Option<String>,
    evidence_protocol: Option<String>,
}

fn notification_json(row: &sqlx::postgres::PgRow) -> Result<Value, crate::ApiError> {
    Ok(json!({
        "id": row.try_get::<i32, _>("id").map_err(|_| crate::ApiError::Internal)?,
        "title": row.try_get::<String, _>("title").map_err(|_| crate::ApiError::Internal)?,
        "message": row.try_get::<String, _>("message").map_err(|_| crate::ApiError::Internal)?,
        "type": row.try_get::<String, _>("type").map_err(|_| crate::ApiError::Internal)?,
        "entity_type": row.try_get::<Option<String>, _>("entity_type").map_err(|_| crate::ApiError::Internal)?,
        "entity_id": row.try_get::<Option<i32>, _>("entity_id").map_err(|_| crate::ApiError::Internal)?,
        "url": row.try_get::<Option<String>, _>("url").map_err(|_| crate::ApiError::Internal)?,
        "user_id": row.try_get::<Option<String>, _>("user_id").map_err(|_| crate::ApiError::Internal)?,
        "is_read": row.try_get::<bool, _>("is_read").map_err(|_| crate::ApiError::Internal)?,
        "created_at": row.try_get::<NaiveDateTime, _>("created_at").map_err(|_| crate::ApiError::Internal)?,
    }))
}

async fn list_notifications(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
) -> Result<Json<Value>, crate::ApiError> {
    let actor = actor_context(&headers, &state).await?;
    let rows = sqlx::query(
        "SELECT id,title,message,type,entity_type,entity_id,url,user_id,is_read,created_at \
         FROM notifications \
         WHERE company_id=$1 AND (user_id=$2 OR user_id IS NULL) \
         ORDER BY is_read ASC,created_at DESC \
         LIMIT 50",
    )
    .bind(actor.company_id)
    .bind(&actor.user_id)
    .fetch_all(&state.db)
    .await
    .map_err(|_| crate::ApiError::Internal)?;

    let mut data = Vec::with_capacity(rows.len());
    let mut unread = 0usize;
    for row in rows {
        let is_read: bool = row
            .try_get("is_read")
            .map_err(|_| crate::ApiError::Internal)?;
        if !is_read {
            unread += 1;
        }
        data.push(notification_json(&row)?);
    }
    Ok(Json(json!({
        "notifications": data,
        "unread_count": unread,
    })))
}

async fn create_notification(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Json(payload): Json<NotificationCreate>,
) -> Result<Json<Value>, crate::ApiError> {
    let actor = actor_context(&headers, &state).await?;
    let row = sqlx::query(
        "INSERT INTO notifications(\
            company_id,title,message,type,entity_type,entity_id,url,user_id,is_read,created_at\
         ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,FALSE,timezone('UTC', CURRENT_TIMESTAMP)) \
         RETURNING id,title,message,type,entity_type,entity_id,url,user_id,is_read,created_at",
    )
    .bind(actor.company_id)
    .bind(&payload.title)
    .bind(&payload.message)
    .bind(&payload.kind)
    .bind(&payload.entity_type)
    .bind(payload.entity_id)
    .bind(&payload.url)
    .bind(&payload.user_id)
    .fetch_one(&state.db)
    .await
    .map_err(|_| crate::ApiError::Internal)?;

    Ok(Json(notification_json(&row)?))
}

fn not_found(detail: &str) -> Response {
    (StatusCode::NOT_FOUND, Json(json!({ "detail": detail }))).into_response()
}

fn task_locked() -> Response {
    (
        StatusCode::LOCKED,
        Json(json!({ "detail": "Task is locked by another user" })),
    )
        .into_response()
}

fn unprocessable(detail: &str) -> Response {
    (
        StatusCode::UNPROCESSABLE_ENTITY,
        Json(json!({ "detail": detail })),
    )
        .into_response()
}

async fn can_edit_task(
    tx: &mut Transaction<'_, Postgres>,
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
    has_capability_using(
        &mut **tx,
        actor,
        "tasks.edit",
        if scope == "team" { "team" } else { "company" },
        team_id,
    )
    .await
}

fn locked_by_other(
    row: &sqlx::postgres::PgRow,
    actor_id: &str,
) -> Result<bool, crate::ApiError> {
    let owner: Option<&str> = row
        .try_get("edit_lock_user_id")
        .map_err(|_| crate::ApiError::Internal)?;
    let locked_at: Option<NaiveDateTime> = row
        .try_get("edit_lock_at")
        .map_err(|_| crate::ApiError::Internal)?;
    Ok(owner.is_some_and(|owner| owner != actor_id)
        && locked_at
            .is_some_and(|time| Utc::now().naive_utc() - time < Duration::minutes(15)))
}

fn merge_optional_trimmed(input: &Option<String>, existing: Option<String>) -> Option<String> {
    match input {
        Some(value) => {
            let trimmed = value.trim();
            if trimmed.is_empty() {
                None
            } else {
                Some(trimmed.to_owned())
            }
        }
        None => existing,
    }
}

async fn write_activity(
    tx: &mut Transaction<'_, Postgres>,
    company_id: i64,
    task_id: i32,
    actor_id: &str,
    event_type: &str,
    payload: Option<Value>,
) -> Result<(), crate::ApiError> {
    sqlx::query(
        "INSERT INTO task_activity(\
            company_id,task_id,actor_id,event_type,source_client,payload,created_at\
         ) VALUES($1,$2,$3,$4,'web',$5,timezone('UTC', CURRENT_TIMESTAMP))",
    )
    .bind(company_id)
    .bind(task_id)
    .bind(actor_id)
    .bind(event_type)
    .bind(payload.map(|value| value.to_string()))
    .execute(&mut **tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?;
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
    sqlx::query(
        r#"INSERT INTO audit_events(
             occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,
             entity_id,entity_label_snapshot,outcome,changes_json,source_client,request_id,created_at
           ) VALUES(
             timezone('UTC', CURRENT_TIMESTAMP),$1,'user',$2,(SELECT name FROM "user" WHERE id=$2),
             $3,'task',$4,$5,'success',$6,'web',$7,timezone('UTC', CURRENT_TIMESTAMP)
           )"#,
    )
    .bind(company_id)
    .bind(actor_id)
    .bind(action)
    .bind(task_id.to_string())
    .bind(title)
    .bind(changes.to_string())
    .bind(request_id)
    .execute(&mut **tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?;
    Ok(())
}

async fn register_task_evidence(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Path(task_id): Path<i32>,
    Json(payload): Json<TaskEvidenceRegister>,
) -> Result<Response, crate::ApiError> {
    if payload
        .evidence_text
        .as_ref()
        .is_some_and(|v| v.chars().count() > 2000)
    {
        return Ok(unprocessable(
            "evidence_text must contain at most 2000 characters",
        ));
    }
    if payload
        .evidence_url
        .as_ref()
        .is_some_and(|v| v.chars().count() > 500)
    {
        return Ok(unprocessable(
            "evidence_url must contain at most 500 characters",
        ));
    }
    if payload
        .evidence_protocol
        .as_ref()
        .is_some_and(|v| v.chars().count() > 100)
    {
        return Ok(unprocessable(
            "evidence_protocol must contain at most 100 characters",
        ));
    }

    let actor = actor_context(&headers, &state).await?;
    let mut tx = state
        .db
        .begin()
        .await
        .map_err(|_| crate::ApiError::Internal)?;
    let current = sqlx::query(
        "SELECT * FROM tasks WHERE id=$1 AND company_id=$2 AND archived_at IS NULL FOR UPDATE",
    )
    .bind(task_id)
    .bind(actor.company_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?;
    let Some(current) = current else {
        return Ok(not_found("Task not found"));
    };
    if !task_visible(&current, &actor.user_id)? {
        return Ok(not_found("Task not found"));
    }
    if !can_edit_task(&mut tx, &actor, &current).await? {
        return Err(crate::ApiError::Forbidden);
    }

    let existing_text: Option<String> = current
        .try_get("evidence_text")
        .map_err(|_| crate::ApiError::Internal)?;
    let existing_url: Option<String> = current
        .try_get("evidence_url")
        .map_err(|_| crate::ApiError::Internal)?;
    let existing_protocol: Option<String> = current
        .try_get("evidence_protocol")
        .map_err(|_| crate::ApiError::Internal)?;
    let next_text = merge_optional_trimmed(&payload.evidence_text, existing_text);
    let next_url = merge_optional_trimmed(&payload.evidence_url, existing_url);
    let next_protocol = merge_optional_trimmed(&payload.evidence_protocol, existing_protocol);
    let title: String = current
        .try_get("title")
        .map_err(|_| crate::ApiError::Internal)?;

    let updated = sqlx::query(
        "UPDATE tasks \
         SET evidence_text=$3,evidence_url=$4,evidence_protocol=$5,\
             evidence_registered_by=$6,evidence_registered_at=timezone('UTC', CURRENT_TIMESTAMP),\
             version=version+1,updated_at=timezone('UTC', CURRENT_TIMESTAMP) \
         WHERE id=$1 AND company_id=$2 AND archived_at IS NULL \
         RETURNING *",
    )
    .bind(task_id)
    .bind(actor.company_id)
    .bind(&next_text)
    .bind(&next_url)
    .bind(&next_protocol)
    .bind(&actor.user_id)
    .fetch_one(&mut *tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?;

    write_activity(
        &mut tx,
        actor.company_id,
        task_id,
        &actor.user_id,
        "evidence_registered",
        Some(json!({
            "evidence_text": next_text,
            "evidence_url": next_url,
            "evidence_protocol": next_protocol,
        })),
    )
    .await?;

    write_audit(
        &mut tx,
        actor.company_id,
        &actor.user_id,
        task_id,
        &title,
        "task.evidence_registered",
        json!({
            "evidence_text": payload.evidence_text,
            "evidence_url": payload.evidence_url,
            "evidence_protocol": payload.evidence_protocol,
        }),
        headers.get("x-request-id").and_then(|v| v.to_str().ok()),
    )
    .await?;

    tx.commit().await.map_err(|_| crate::ApiError::Internal)?;
    Ok((StatusCode::OK, Json(task_response(&updated)?)).into_response())
}

async fn lock_task(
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
    let current = sqlx::query(
        "SELECT * FROM tasks WHERE id=$1 AND company_id=$2 AND archived_at IS NULL FOR UPDATE",
    )
    .bind(task_id)
    .bind(actor.company_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?;
    let Some(current) = current else {
        return Ok(not_found("Task not found"));
    };
    if !can_edit_task(&mut tx, &actor, &current).await? {
        return Err(crate::ApiError::Forbidden);
    }
    if locked_by_other(&current, &actor.user_id)? {
        return Ok(task_locked());
    }

    let updated = sqlx::query(
        "UPDATE tasks \
         SET edit_lock_user_id=$3,edit_lock_at=timezone('UTC', CURRENT_TIMESTAMP),\
             updated_at=timezone('UTC', CURRENT_TIMESTAMP) \
         WHERE id=$1 AND company_id=$2 AND archived_at IS NULL \
         RETURNING *",
    )
    .bind(task_id)
    .bind(actor.company_id)
    .bind(&actor.user_id)
    .fetch_one(&mut *tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?;

    tx.commit().await.map_err(|_| crate::ApiError::Internal)?;
    Ok((StatusCode::OK, Json(task_response(&updated)?)).into_response())
}

async fn unlock_task(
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
    let current = sqlx::query(
        "SELECT * FROM tasks WHERE id=$1 AND company_id=$2 AND archived_at IS NULL FOR UPDATE",
    )
    .bind(task_id)
    .bind(actor.company_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?;
    let Some(current) = current else {
        return Ok(not_found("Task not found"));
    };
    let lock_owner: Option<&str> = current
        .try_get("edit_lock_user_id")
        .map_err(|_| crate::ApiError::Internal)?;
    if lock_owner != Some(actor.user_id.as_str()) {
        return Ok((
            StatusCode::FORBIDDEN,
            Json(json!({ "detail": "Not lock owner" })),
        )
            .into_response());
    }

    let updated = sqlx::query(
        "UPDATE tasks \
         SET edit_lock_user_id=NULL,edit_lock_at=NULL \
         WHERE id=$1 AND company_id=$2 AND archived_at IS NULL \
         RETURNING *",
    )
    .bind(task_id)
    .bind(actor.company_id)
    .fetch_one(&mut *tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?;

    tx.commit().await.map_err(|_| crate::ApiError::Internal)?;
    Ok((StatusCode::OK, Json(task_response(&updated)?)).into_response())
}

async fn restore_task(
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
    let current = sqlx::query(
        "SELECT * FROM tasks WHERE id=$1 AND company_id=$2 AND archived_at IS NOT NULL FOR UPDATE",
    )
    .bind(task_id)
    .bind(actor.company_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?;
    let Some(current) = current else {
        return Ok(not_found("Archived task not found"));
    };
    if !can_edit_task(&mut tx, &actor, &current).await? {
        return Err(crate::ApiError::Forbidden);
    }
    if locked_by_other(&current, &actor.user_id)? {
        return Ok(task_locked());
    }

    let title: String = current
        .try_get("title")
        .map_err(|_| crate::ApiError::Internal)?;

    let updated = sqlx::query(
        "UPDATE tasks \
         SET archived_at=NULL,archived_by=NULL,archive_reason=NULL,\
             version=version+1,updated_at=timezone('UTC', CURRENT_TIMESTAMP) \
         WHERE id=$1 AND company_id=$2 AND archived_at IS NOT NULL \
         RETURNING *",
    )
    .bind(task_id)
    .bind(actor.company_id)
    .fetch_one(&mut *tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?;

    write_activity(
        &mut tx,
        actor.company_id,
        task_id,
        &actor.user_id,
        "task_restored",
        None,
    )
    .await?;

    write_audit(
        &mut tx,
        actor.company_id,
        &actor.user_id,
        task_id,
        &title,
        "task.restored",
        json!({ "archived_at": null }),
        headers.get("x-request-id").and_then(|v| v.to_str().ok()),
    )
    .await?;

    tx.commit().await.map_err(|_| crate::ApiError::Internal)?;
    Ok((StatusCode::OK, Json(task_response(&updated)?)).into_response())
}
