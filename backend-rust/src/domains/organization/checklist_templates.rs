//! Responsibility checklist templates used by Organization settings.

use axum::{
    extract::{Path, State},
    http::StatusCode,
    routing::get,
    Json, Router,
};
use chrono::NaiveDateTime;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sqlx::{Postgres, Row, Transaction};
use std::sync::Arc;

use super::directory::{authorize, authorize_editor};
use super::failure;
use crate::AppState;

type ApiError = (StatusCode, Json<Value>);

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new().route(
        "/api/v1/organization/responsibilities/:responsibility_id/checklist-template",
        get(get_template).put(upsert_template),
    )
}

#[derive(Deserialize, Serialize)]
struct Upsert {
    name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    description: Option<String>,
    #[serde(default = "yes")]
    is_active: bool,
    #[serde(default)]
    items: Vec<ItemInput>,
    #[serde(skip_serializing_if = "Option::is_none")]
    expected_version: Option<i32>,
}

#[derive(Deserialize, Serialize)]
struct ItemInput {
    title: String,
    #[serde(default)]
    position: i32,
    #[serde(default = "yes")]
    required: bool,
}

fn yes() -> bool {
    true
}
fn error(status: StatusCode, detail: impl Into<String>) -> ApiError {
    failure(status, detail)
}
fn db_error() -> ApiError {
    error(StatusCode::INTERNAL_SERVER_ERROR, "internal server error")
}

async fn get_template(
    State(state): State<Arc<AppState>>,
    headers: axum::http::HeaderMap,
    Path(responsibility_id): Path<i32>,
) -> Result<Json<Value>, ApiError> {
    let company_id = authorize(&state, &headers).await?;
    let responsibility = sqlx::query_scalar::<_, i32>(
        "SELECT id FROM operational_responsibilities WHERE id=$1 AND company_id=$2",
    )
    .bind(responsibility_id)
    .bind(company_id)
    .fetch_optional(&state.db)
    .await
    .map_err(|_| db_error())?;
    if responsibility.is_none() {
        return Err(error(
            StatusCode::NOT_FOUND,
            "Responsabilidade não encontrada.",
        ));
    }

    let row = sqlx::query("SELECT id,company_id,responsibility_id,name,description,version,is_active,created_by,updated_by,created_at,updated_at FROM task_checklist_templates WHERE company_id=$1 AND responsibility_id=$2")
        .bind(company_id).bind(responsibility_id).fetch_optional(&state.db).await.map_err(|_| db_error())?
        .ok_or_else(|| error(StatusCode::NOT_FOUND, "Template de checklist não encontrado."))?;
    let id: i32 = row.try_get("id").map_err(|_| db_error())?;
    let items = sqlx::query("SELECT title,position,required FROM task_checklist_template_items WHERE template_id=$1 ORDER BY position,id")
        .bind(id).fetch_all(&state.db).await.map_err(|_| db_error())?.into_iter().map(|item| json!({
            "title": item.try_get::<String,_>("title").unwrap_or_default(),
            "position": item.try_get::<i32,_>("position").unwrap_or_default(),
            "required": item.try_get::<bool,_>("required").unwrap_or(true),
        })).collect::<Vec<_>>();
    Ok(Json(template_json(&row, items)?))
}

async fn upsert_template(
    State(state): State<Arc<AppState>>,
    headers: axum::http::HeaderMap,
    Path(responsibility_id): Path<i32>,
    Json(payload): Json<Upsert>,
) -> Result<Json<Value>, ApiError> {
    let (company_id, actor_id) = authorize_editor(&state, &headers).await?;
    let responsibility = sqlx::query_scalar::<_, i32>(
        "SELECT id FROM operational_responsibilities WHERE id=$1 AND company_id=$2",
    )
    .bind(responsibility_id)
    .bind(company_id)
    .fetch_optional(&state.db)
    .await
    .map_err(|_| db_error())?;
    if responsibility.is_none() {
        return Err(error(
            StatusCode::NOT_FOUND,
            "Responsabilidade não encontrada.",
        ));
    }
    if payload.name.chars().count() < 1
        || payload.name.chars().count() > 160
        || payload
            .description
            .as_ref()
            .is_some_and(|s| s.chars().count() > 1000)
        || payload.expected_version.is_some_and(|v| v < 1)
        || payload.items.len() > 100
    {
        return Err(error(StatusCode::UNPROCESSABLE_ENTITY, "Invalid request"));
    }

    let after = serde_json::to_value(&payload).map_err(|_| db_error())?;
    let mut normalized = Vec::with_capacity(payload.items.len());
    let mut seen = std::collections::HashSet::new();
    for item in payload.items {
        if item.title.chars().count() < 1 || item.title.chars().count() > 255 {
            return Err(error(StatusCode::UNPROCESSABLE_ENTITY, "Invalid request"));
        }
        let title = item.title.split_whitespace().collect::<Vec<_>>().join(" ");
        if title.is_empty() {
            return Err(error(
                StatusCode::UNPROCESSABLE_ENTITY,
                "Itens do checklist devem ter título.",
            ));
        }
        if title.chars().count() > 255 || item.position < 0 {
            return Err(error(StatusCode::UNPROCESSABLE_ENTITY, "Invalid request"));
        }
        if !seen.insert(item.position) {
            return Err(error(
                StatusCode::UNPROCESSABLE_ENTITY,
                "As posições do checklist devem ser únicas.",
            ));
        }
        normalized.push((title, item.position, item.required));
    }
    let name = payload.name.trim().to_owned();
    let mut tx = state.db.begin().await.map_err(|_| db_error())?;
    let current = sqlx::query("SELECT id,version FROM task_checklist_templates WHERE company_id=$1 AND responsibility_id=$2 FOR UPDATE")
        .bind(company_id).bind(responsibility_id).fetch_optional(&mut *tx).await.map_err(|_| db_error())?;
    let (template_id, version, event_type) = if let Some(row) = current {
        let id: i32 = row.try_get("id").map_err(|_| db_error())?;
        let current_version: i32 = row.try_get("version").map_err(|_| db_error())?;
        if payload
            .expected_version
            .is_some_and(|v| v != current_version)
        {
            return Err(error(
                StatusCode::CONFLICT,
                "O template foi alterado por outra pessoa.",
            ));
        }
        sqlx::query("UPDATE task_checklist_templates SET name=$1,description=$2,is_active=$3,version=version+1,updated_by=$4,updated_at=now() WHERE id=$5")
            .bind(&name).bind(&payload.description).bind(payload.is_active).bind(&actor_id).bind(id).execute(&mut *tx).await.map_err(|_| db_error())?;
        (id, current_version + 1, "task_checklist_template_updated")
    } else {
        let row = sqlx::query("INSERT INTO task_checklist_templates(company_id,responsibility_id,name,description,version,is_active,created_by,updated_by,created_at,updated_at) VALUES($1,$2,$3,$4,1,$5,$6,$6,now(),now()) ON CONFLICT(company_id,responsibility_id) DO NOTHING RETURNING id")
            .bind(company_id).bind(responsibility_id).bind(&name).bind(&payload.description).bind(payload.is_active).bind(&actor_id).fetch_optional(&mut *tx).await.map_err(|_| db_error())?;
        let Some(row) = row else {
            return Err(error(
                StatusCode::CONFLICT,
                "O template desta responsabilidade já existe.",
            ));
        };
        (
            row.try_get("id").map_err(|_| db_error())?,
            1,
            "task_checklist_template_created",
        )
    };
    sqlx::query("DELETE FROM task_checklist_template_items WHERE template_id=$1")
        .bind(template_id)
        .execute(&mut *tx)
        .await
        .map_err(|_| db_error())?;
    if !normalized.is_empty() {
        let titles: Vec<&str> = normalized
            .iter()
            .map(|(title, _, _)| title.as_str())
            .collect();
        let positions: Vec<i32> = normalized.iter().map(|(_, position, _)| *position).collect();
        let required_flags: Vec<bool> = normalized.iter().map(|(_, _, required)| *required).collect();
        sqlx::query("INSERT INTO task_checklist_template_items(template_id,title,position,required,created_at,updated_at) SELECT $1, t.title, t.position, t.required, now(), now() FROM unnest($2::text[], $3::integer[], $4::boolean[]) AS t(title, position, required)")
            .bind(template_id)
            .bind(&titles)
            .bind(&positions)
            .bind(&required_flags)
            .execute(&mut *tx)
            .await
            .map_err(|_| db_error())?;
    }
    write_audit(
        &mut tx,
        company_id,
        &actor_id,
        event_type,
        template_id,
        after,
    )
    .await?;
    tx.commit().await.map_err(|_| db_error())?;
    let row = sqlx::query("SELECT id,company_id,responsibility_id,name,description,version,is_active,created_by,updated_by,created_at,updated_at FROM task_checklist_templates WHERE id=$1")
        .bind(template_id).fetch_one(&state.db).await.map_err(|_| db_error())?;
    // The Python response preserves submitted item order, while GET orders by position/id.
    let items = normalized.into_iter().map(|(title, position, required)| json!({"title":title,"position":position,"required":required})).collect();
    let mut response = template_json(&row, items)?;
    response["version"] = json!(version);
    Ok(Json(response))
}

fn template_json(row: &sqlx::postgres::PgRow, items: Vec<Value>) -> Result<Value, ApiError> {
    let get = |column: &str| -> Result<NaiveDateTime, ApiError> {
        row.try_get(column).map_err(|_| db_error())
    };
    Ok(json!({
        "id": row.try_get::<i32,_>("id").map_err(|_| db_error())?,
        "company_id": row.try_get::<i32,_>("company_id").map_err(|_| db_error())?,
        "responsibility_id": row.try_get::<i32,_>("responsibility_id").map_err(|_| db_error())?,
        "name": row.try_get::<String,_>("name").map_err(|_| db_error())?,
        "description": row.try_get::<Option<String>,_>("description").map_err(|_| db_error())?,
        "version": row.try_get::<i32,_>("version").map_err(|_| db_error())?,
        "is_active": row.try_get::<bool,_>("is_active").map_err(|_| db_error())?,
        "created_by": row.try_get::<Option<String>,_>("created_by").map_err(|_| db_error())?,
        "updated_by": row.try_get::<Option<String>,_>("updated_by").map_err(|_| db_error())?,
        "items": items,
        "created_at": get("created_at")?,
        "updated_at": get("updated_at")?,
    }))
}

async fn write_audit(
    tx: &mut Transaction<'_, Postgres>,
    company_id: i64,
    actor: &str,
    event: &str,
    id: i32,
    after: Value,
) -> Result<(), ApiError> {
    sqlx::query("INSERT INTO organization_audit_events(company_id,actor_user_id,event_type,resource_type,resource_id,after_state,created_at) VALUES($1,$2,$3,'task_checklist_template',$4,$5,now())")
        .bind(company_id).bind(actor).bind(event).bind(id.to_string()).bind(after.to_string()).execute(&mut **tx).await.map_err(|_| db_error())?;
    sqlx::query("INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,action,entity_type,entity_id,outcome,changes_json,source_client,created_at) VALUES(now(),$1,'user',$2,$3,'task_checklist_template',$4,'success',$5,'web',now())")
        .bind(company_id).bind(actor).bind(format!("organization.{event}")).bind(id.to_string()).bind(json!({"after":after}).to_string()).execute(&mut **tx).await.map_err(|_| db_error())?;
    Ok(())
}
