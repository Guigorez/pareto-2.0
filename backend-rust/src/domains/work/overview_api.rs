//! Read-only activity projections used by the Work page.

use super::actor_context;
use axum::{
    extract::{Path, Query, State},
    http::HeaderMap,
    http::StatusCode,
    response::{IntoResponse, Response},
    routing::get,
    Json, Router,
};
use chrono::NaiveDateTime;
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use std::sync::Arc;

#[path = "task_directory.rs"]
mod task_directory;

#[derive(Debug)]
enum Failure {
    Api(crate::ApiError),
    NotFound,
}
impl From<crate::ApiError> for Failure {
    fn from(value: crate::ApiError) -> Self {
        Self::Api(value)
    }
}
impl IntoResponse for Failure {
    fn into_response(self) -> Response {
        match self {
            Self::Api(error) => error.into_response(),
            Self::NotFound => (
                StatusCode::NOT_FOUND,
                Json(json!({"detail":"Task not found"})),
            )
                .into_response(),
        }
    }
}

pub(super) fn router() -> Router<Arc<crate::AppState>> {
    Router::new()
        .route("/api/v1/tasks/activity", get(activity_feed))
        .route("/api/v1/tasks/:task_id/activity", get(task_activity))
        .merge(task_directory::router())
}

#[derive(Deserialize)]
struct ActivityQuery {
    limit: Option<i64>,
    event_type: Option<String>,
}

fn limit(value: Option<i64>) -> i64 {
    value.unwrap_or(50).clamp(1, 100)
}

fn payload(raw: Option<String>) -> Option<Value> {
    raw.filter(|text| !text.is_empty())
        .map(|text| match serde_json::from_str::<Value>(&text) {
            Ok(Value::Object(object)) => Value::Object(object),
            Ok(value) => json!({"value": value}),
            Err(_) => json!({"raw": text}),
        })
}

fn activity(row: &sqlx::postgres::PgRow, feed: bool) -> Result<Value, crate::ApiError> {
    let payload = payload(
        row.try_get("payload")
            .map_err(|_| crate::ApiError::Internal)?,
    );
    let mut item = json!({
        "id": row.try_get::<i32,_>("activity_id").map_err(|_| crate::ApiError::Internal)?,
        "task_id": row.try_get::<i32,_>("task_id").map_err(|_| crate::ApiError::Internal)?,
        "actor_id": row.try_get::<String,_>("actor_id").map_err(|_| crate::ApiError::Internal)?,
        "event_type": row.try_get::<String,_>("event_type").map_err(|_| crate::ApiError::Internal)?,
        "source_client": row.try_get::<String,_>("source_client").map_err(|_| crate::ApiError::Internal)?,
        "reason": row.try_get::<Option<String>,_>("reason").map_err(|_| crate::ApiError::Internal)?,
        "from_status": row.try_get::<Option<String>,_>("from_status").map_err(|_| crate::ApiError::Internal)?,
        "to_status": row.try_get::<Option<String>,_>("to_status").map_err(|_| crate::ApiError::Internal)?,
        "payload": payload,
        "created_at": row.try_get::<NaiveDateTime,_>("created_at").map_err(|_| crate::ApiError::Internal)?,
    });
    if feed {
        item["task_title"] = json!(row
            .try_get::<String, _>("task_title")
            .map_err(|_| crate::ApiError::Internal)?);
    }
    Ok(item)
}

async fn activity_feed(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Query(query): Query<ActivityQuery>,
) -> Result<Json<Vec<Value>>, Failure> {
    let actor = actor_context(&headers, &state).await?;
    let rows = sqlx::query(
        r#"SELECT a.id AS activity_id,a.task_id,t.title AS task_title,a.actor_id,a.event_type,
                  a.source_client,a.reason,a.from_status,a.to_status,a.payload,a.created_at,
                  t.visibility_scope,t.owner_id
           FROM task_activity a JOIN tasks t ON t.id=a.task_id AND t.company_id=a.company_id
           WHERE a.company_id=$1 AND t.company_id=$1
             AND ($2::text IS NULL OR a.event_type=$2)
           ORDER BY a.created_at DESC,a.id DESC LIMIT $3"#,
    )
    .bind(actor.company_id)
    .bind(
        query
            .event_type
            .as_deref()
            .filter(|value| !value.is_empty()),
    )
    .bind(limit(query.limit))
    .fetch_all(&state.db)
    .await
    .map_err(|_| crate::ApiError::Internal)?;
    let mut result = Vec::new();
    for row in rows {
        if super::tasks::task_visible(&row, &actor.user_id)? {
            result.push(activity(&row, true)?);
        }
    }
    Ok(Json(result))
}

async fn task_activity(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Path(task_id): Path<i32>,
    Query(query): Query<ActivityQuery>,
) -> Result<Json<Vec<Value>>, Failure> {
    let actor = actor_context(&headers, &state).await?;
    let task =
        sqlx::query("SELECT visibility_scope,owner_id FROM tasks WHERE id=$1 AND company_id=$2 AND archived_at IS NULL")
            .bind(task_id)
            .bind(actor.company_id)
            .fetch_optional(&state.db)
            .await
            .map_err(|_| crate::ApiError::Internal)?;
    let Some(task) = task else {
        return Err(Failure::NotFound);
    };
    if !super::tasks::task_visible(&task, &actor.user_id)? {
        return Err(Failure::NotFound);
    }
    let rows = sqlx::query(
        "SELECT id AS activity_id,task_id,actor_id,event_type,source_client,reason,from_status,to_status,payload,created_at FROM task_activity WHERE company_id=$1 AND task_id=$2 ORDER BY created_at DESC,id DESC LIMIT $3",
    ).bind(actor.company_id).bind(task_id).bind(limit(query.limit)).fetch_all(&state.db).await
        .map_err(|_| crate::ApiError::Internal)?;
    let result = rows
        .iter()
        .map(|row| activity(row, false))
        .collect::<Result<Vec<_>, _>>()?;
    Ok(Json(result))
}
