use super::{actor_context, has_capability};
use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Json, Router,
};
use chrono::NaiveDateTime;
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use std::sync::Arc;

enum ColumnApiError {
    Api(crate::ApiError),
    NotFound,
}
impl From<crate::ApiError> for ColumnApiError {
    fn from(value: crate::ApiError) -> Self {
        Self::Api(value)
    }
}
impl IntoResponse for ColumnApiError {
    fn into_response(self) -> Response {
        match self {
            Self::Api(error) => error.into_response(),
            Self::NotFound => (
                StatusCode::NOT_FOUND,
                Json(json!({"detail":"Column not found"})),
            )
                .into_response(),
        }
    }
}

#[derive(Deserialize)]
struct ColumnCreate {
    id: String,
    title: String,
    order: i32,
    #[serde(default)]
    color: Option<String>,
}

#[derive(Deserialize)]
struct ColumnUpdate {
    title: Option<Value>,
    order: Option<Value>,
    #[serde(flatten)]
    extra: serde_json::Map<String, Value>,
}

pub(super) fn router() -> Router<Arc<crate::AppState>> {
    Router::new()
        .route(
            "/api/v1/tasks/columns",
            get(list_columns).post(create_column),
        )
        .route(
            "/api/v1/tasks/columns/:column_id",
            axum::routing::put(update_column).delete(delete_column),
        )
}

fn column_json(row: &sqlx::postgres::PgRow) -> Result<Value, crate::ApiError> {
    Ok(json!({
        "id": row.try_get::<String, _>("id").map_err(|_| crate::ApiError::Internal)?,
        "title": row.try_get::<String, _>("title").map_err(|_| crate::ApiError::Internal)?,
        "order": row.try_get::<i32, _>("order").map_err(|_| crate::ApiError::Internal)?,
        "color": row.try_get::<Option<String>, _>("color").map_err(|_| crate::ApiError::Internal)?,
        "created_at": row.try_get::<NaiveDateTime, _>("created_at").map_err(|_| crate::ApiError::Internal)?,
        "updated_at": row.try_get::<NaiveDateTime, _>("updated_at").map_err(|_| crate::ApiError::Internal)?,
    }))
}

fn audit_snapshot(column: &Value) -> Value {
    json!({
        "id": column["id"],
        "title": column["title"],
        "order": column["order"],
        "color": column["color"],
    })
}

async fn list_columns(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
) -> Result<Json<Vec<Value>>, ColumnApiError> {
    let actor = actor_context(&headers, &state).await?;
    let rows = sqlx::query("SELECT id,title,\"order\",color,created_at,updated_at FROM board_columns WHERE company_id=$1 ORDER BY \"order\"")
        .bind(actor.company_id).fetch_all(&state.db).await.map_err(|_| crate::ApiError::Internal)?;
    let values = rows
        .iter()
        .map(column_json)
        .collect::<Result<Vec<_>, _>>()?;
    Ok(Json(values))
}

async fn create_column(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Json(payload): Json<ColumnCreate>,
) -> Result<(StatusCode, Json<Value>), ColumnApiError> {
    let actor = actor_context(&headers, &state).await?;
    if !has_capability(&state, &actor, "tasks.columns_manage", "company", None).await? {
        return Err(crate::ApiError::Forbidden.into());
    }
    if payload.title.chars().count() > 50
        || payload
            .color
            .as_ref()
            .is_some_and(|color| color.chars().count() > 20)
    {
        return Err(crate::ApiError::BadRequest("Column title or color is too long".into()).into());
    }
    let mut tx = state
        .db
        .begin()
        .await
        .map_err(|_| crate::ApiError::Internal)?;
    let row = sqlx::query("INSERT INTO board_columns(id,company_id,title,\"order\",color,created_at,updated_at) VALUES($1,$2,$3,$4,$5,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) RETURNING id,title,\"order\",color,created_at,updated_at")
        .bind(&payload.id).bind(actor.company_id).bind(&payload.title).bind(payload.order).bind(&payload.color)
        .fetch_one(&mut *tx).await.map_err(|_| crate::ApiError::Internal)?;
    let value = column_json(&row)?;
    audit(
        &mut tx,
        &headers,
        &actor,
        "task.board_column_created",
        &payload.id,
        &payload.title,
        audit_snapshot(&value),
    )
    .await?;
    tx.commit().await.map_err(|_| crate::ApiError::Internal)?;
    Ok((StatusCode::CREATED, Json(value)))
}

async fn update_column(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Path(column_id): Path<String>,
    Json(payload): Json<ColumnUpdate>,
) -> Result<Json<Value>, ColumnApiError> {
    let actor = actor_context(&headers, &state).await?;
    if !has_capability(&state, &actor, "tasks.columns_manage", "company", None).await? {
        return Err(crate::ApiError::Forbidden.into());
    }
    let mut tx = state
        .db
        .begin()
        .await
        .map_err(|_| crate::ApiError::Internal)?;
    let existing = sqlx::query("SELECT id,title,\"order\",color,created_at,updated_at FROM board_columns WHERE id=$1 AND company_id=$2 FOR UPDATE")
        .bind(&column_id).bind(actor.company_id).fetch_optional(&mut *tx).await.map_err(|_| crate::ApiError::Internal)?
        .ok_or(ColumnApiError::NotFound)?;
    let before = column_json(&existing)?;
    let title = payload
        .title
        .as_ref()
        .and_then(Value::as_str)
        .map(str::to_owned);
    let order = payload
        .order
        .as_ref()
        .map(|value| {
            value
                .as_i64()
                .and_then(|number| i32::try_from(number).ok())
                .ok_or_else(|| crate::ApiError::BadRequest("Invalid column order".into()))
        })
        .transpose()?;
    let color_value = payload.extra.get("color");
    let color = color_value.and_then(Value::as_str).map(str::to_owned);
    if title
        .as_ref()
        .is_some_and(|value| value.chars().count() > 50)
        || color
            .as_ref()
            .is_some_and(|value| value.chars().count() > 20)
    {
        return Err(crate::ApiError::BadRequest("Column title or color is too long".into()).into());
    }
    let row = sqlx::query("UPDATE board_columns SET title=COALESCE($3,title), \"order\"=COALESCE($4,\"order\"), color=CASE WHEN $5 THEN $6 ELSE color END, updated_at=CURRENT_TIMESTAMP WHERE id=$1 AND company_id=$2 RETURNING id,title,\"order\",color,created_at,updated_at")
        .bind(&column_id).bind(actor.company_id).bind(&title).bind(order)
        .bind(color_value.is_some()).bind(&color).fetch_one(&mut *tx).await.map_err(|_| crate::ApiError::Internal)?;
    let after = column_json(&row)?;
    let label = after["title"].as_str().unwrap_or_default().to_owned();
    audit(
        &mut tx,
        &headers,
        &actor,
        "task.board_column_updated",
        &column_id,
        &label,
        json!({"before": audit_snapshot(&before), "requested": requested(&payload), "after": audit_snapshot(&after)}),
    )
    .await?;
    tx.commit().await.map_err(|_| crate::ApiError::Internal)?;
    Ok(Json(after))
}

async fn delete_column(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Path(column_id): Path<String>,
) -> Result<StatusCode, ColumnApiError> {
    let actor = actor_context(&headers, &state).await?;
    if !has_capability(&state, &actor, "tasks.columns_manage", "company", None).await? {
        return Err(crate::ApiError::Forbidden.into());
    }
    let mut tx = state
        .db
        .begin()
        .await
        .map_err(|_| crate::ApiError::Internal)?;
    let row = sqlx::query("SELECT id,title,\"order\",color,created_at,updated_at FROM board_columns WHERE id=$1 AND company_id=$2 FOR UPDATE")
        .bind(&column_id).bind(actor.company_id).fetch_optional(&mut *tx).await.map_err(|_| crate::ApiError::Internal)?
        .ok_or(ColumnApiError::NotFound)?;
    let snapshot = column_json(&row)?;
    let title = snapshot["title"].as_str().unwrap_or_default().to_owned();
    audit(
        &mut tx,
        &headers,
        &actor,
        "task.board_column_deleted",
        &column_id,
        &title,
        audit_snapshot(&snapshot),
    )
    .await?;
    sqlx::query("DELETE FROM board_columns WHERE id=$1 AND company_id=$2")
        .bind(&column_id)
        .bind(actor.company_id)
        .execute(&mut *tx)
        .await
        .map_err(|_| crate::ApiError::Internal)?;
    tx.commit().await.map_err(|_| crate::ApiError::Internal)?;
    Ok(StatusCode::NO_CONTENT)
}

fn requested(payload: &ColumnUpdate) -> Value {
    let mut value = serde_json::Map::new();
    if let Some(item) = &payload.title {
        value.insert("title".into(), item.clone());
    }
    if let Some(item) = &payload.order {
        value.insert("order".into(), item.clone());
    }
    if let Some(item) = payload.extra.get("color") {
        value.insert("color".into(), item.clone());
    }
    Value::Object(value)
}

async fn audit(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    headers: &HeaderMap,
    actor: &super::ActorContext,
    action: &str,
    id: &str,
    label: &str,
    changes: Value,
) -> Result<(), crate::ApiError> {
    sqlx::query("INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,source_client,request_id,created_at) VALUES(CURRENT_TIMESTAMP,$1,'user',$2,(SELECT name FROM \"user\" WHERE id=$2),$3,'board_column',$4,$5,'success',$6,'web',$7,CURRENT_TIMESTAMP)")
        .bind(actor.company_id).bind(&actor.user_id).bind(action).bind(id).bind(label).bind(changes.to_string())
        .bind(headers.get("x-request-id").and_then(|value| value.to_str().ok()))
        .execute(&mut **tx).await.map_err(|_| crate::ApiError::Internal)?;
    Ok(())
}
