//! Checklist and prerequisite relationships for the task aggregate.

#[path = "resource_links.rs"]
mod resource_links;

use super::{actor_context, bad_request, has_capability, ActorContext};
use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Json, Router,
};
use chrono::NaiveDateTime;
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::{postgres::PgRow, Postgres, Row, Transaction};
use std::{
    collections::{HashMap, HashSet},
    sync::Arc,
};

pub(super) fn router() -> Router<Arc<crate::AppState>> {
    Router::new()
        .route(
            "/api/v1/tasks/tasks/:task_id/checklist",
            get(list_checklist).post(add_checklist),
        )
        .route(
            "/api/v1/tasks/tasks/:task_id/checklist/:item_id",
            axum::routing::patch(update_checklist).delete(delete_checklist),
        )
        .route(
            "/api/v1/tasks/tasks/:task_id/dependencies",
            get(list_dependencies).post(add_dependency),
        )
        .route(
            "/api/v1/tasks/tasks/:task_id/dependencies/:dependency_id",
            axum::routing::delete(delete_dependency),
        )
        .merge(resource_links::router())
}

#[derive(Debug)]
enum DetailError {
    Api(crate::ApiError),
    NotFound(&'static str),
    Conflict(String),
}
impl From<crate::ApiError> for DetailError {
    fn from(value: crate::ApiError) -> Self {
        Self::Api(value)
    }
}
impl IntoResponse for DetailError {
    fn into_response(self) -> Response {
        match self {
            Self::Api(error) => error.into_response(),
            Self::NotFound(message) => {
                (StatusCode::NOT_FOUND, Json(json!({"detail": message}))).into_response()
            }
            Self::Conflict(message) => {
                (StatusCode::CONFLICT, Json(json!({"detail": message}))).into_response()
            }
        }
    }
}
type DetailResult<T> = Result<T, DetailError>;

#[derive(Deserialize, Default)]
struct ChecklistCreate {
    title: String,
    position: Option<i32>,
    #[serde(default = "yes")]
    required: bool,
    expected_version: Option<i32>,
}
fn yes() -> bool {
    true
}

#[derive(Deserialize, Default)]
struct ChecklistUpdate {
    title: Option<String>,
    position: Option<i32>,
    required: Option<bool>,
    completed: Option<bool>,
    expected_version: Option<i32>,
}

#[derive(Deserialize)]
struct DependencyCreate {
    depends_on_task_id: i32,
    #[serde(default = "blocks")]
    dependency_type: String,
    expected_version: Option<i32>,
}
fn blocks() -> String {
    "blocks".to_owned()
}

#[derive(Deserialize, Default)]
struct ExpectedVersion {
    expected_version: Option<i32>,
}

async fn task_row(
    db: &sqlx::PgPool,
    company_id: i64,
    task_id: i32,
    lock: bool,
) -> Result<Option<PgRow>, crate::ApiError> {
    let query = if lock {
        "SELECT * FROM tasks WHERE id=$1 AND company_id=$2 AND archived_at IS NULL FOR UPDATE"
    } else {
        "SELECT * FROM tasks WHERE id=$1 AND company_id=$2 AND archived_at IS NULL"
    };
    sqlx::query(query)
        .bind(task_id)
        .bind(company_id)
        .fetch_optional(db)
        .await
        .map_err(|_| crate::ApiError::Internal)
}

fn visible(row: &PgRow, actor: &ActorContext) -> Result<bool, crate::ApiError> {
    let scope: &str = row
        .try_get("visibility_scope")
        .map_err(|_| crate::ApiError::Internal)?;
    let owner: Option<&str> = row
        .try_get("owner_id")
        .map_err(|_| crate::ApiError::Internal)?;
    Ok(matches!(scope, "general" | "team")
        || (matches!(scope, "personal" | "private") && owner == Some(actor.user_id.as_str())))
}

async fn ensure_editable(
    state: &crate::AppState,
    actor: &ActorContext,
    row: &PgRow,
) -> Result<(), DetailError> {
    if !visible(row, actor)? {
        return Err(DetailError::NotFound("Task not found"));
    }
    let approval: &str = row
        .try_get("approval_state")
        .map_err(|_| crate::ApiError::Internal)?;
    if approval == "pending" {
        return Err(DetailError::Conflict(
            "A tarefa está em revisão e não pode ser alterada.".into(),
        ));
    }
    let scope: &str = row
        .try_get("visibility_scope")
        .map_err(|_| crate::ApiError::Internal)?;
    if matches!(scope, "personal" | "private") {
        return Ok(());
    }
    let team: Option<String> = row
        .try_get("team_id")
        .map_err(|_| crate::ApiError::Internal)?;
    let target = if scope == "team" { "team" } else { "company" };
    if !has_capability(state, actor, "tasks.edit", target, team.as_deref()).await? {
        return Err(DetailError::Api(crate::ApiError::Forbidden));
    }
    Ok(())
}

fn check_expected(row: &PgRow, expected: Option<i32>) -> Result<(), DetailError> {
    let current: i32 = row
        .try_get("version")
        .map_err(|_| crate::ApiError::Internal)?;
    if expected.is_some_and(|value| value != current) {
        return Err(DetailError::Conflict(format!(
            "A tarefa foi alterada por outra pessoa. Versão atual: {current}."
        )));
    }
    Ok(())
}

fn checklist_response(row: &PgRow) -> Result<Value, crate::ApiError> {
    Ok(json!({
        "id": row.try_get::<i32,_>("id").map_err(|_| crate::ApiError::Internal)?,
        "task_id": row.try_get::<i32,_>("task_id").map_err(|_| crate::ApiError::Internal)?,
        "title": row.try_get::<String,_>("title").map_err(|_| crate::ApiError::Internal)?,
        "position": row.try_get::<i32,_>("position").map_err(|_| crate::ApiError::Internal)?,
        "required": row.try_get::<bool,_>("required").map_err(|_| crate::ApiError::Internal)?,
        "completed": row.try_get::<bool,_>("completed").map_err(|_| crate::ApiError::Internal)?,
        "completed_by": row.try_get::<Option<String>,_>("completed_by").map_err(|_| crate::ApiError::Internal)?,
        "completed_at": row.try_get::<Option<NaiveDateTime>,_>("completed_at").map_err(|_| crate::ApiError::Internal)?,
        "created_at": row.try_get::<NaiveDateTime,_>("created_at").map_err(|_| crate::ApiError::Internal)?,
        "updated_at": row.try_get::<NaiveDateTime,_>("updated_at").map_err(|_| crate::ApiError::Internal)?,
    }))
}

fn dependency_response(row: &PgRow) -> Result<Value, crate::ApiError> {
    Ok(json!({
        "id": row.try_get::<i32,_>("id").map_err(|_| crate::ApiError::Internal)?,
        "task_id": row.try_get::<i32,_>("task_id").map_err(|_| crate::ApiError::Internal)?,
        "depends_on_task_id": row.try_get::<i32,_>("depends_on_task_id").map_err(|_| crate::ApiError::Internal)?,
        "dependency_type": row.try_get::<String,_>("dependency_type").map_err(|_| crate::ApiError::Internal)?,
        "created_by": row.try_get::<Option<String>,_>("created_by").map_err(|_| crate::ApiError::Internal)?,
        "created_at": row.try_get::<NaiveDateTime,_>("created_at").map_err(|_| crate::ApiError::Internal)?,
    }))
}

async fn list_checklist(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Path(task_id): Path<i32>,
) -> DetailResult<Json<Vec<Value>>> {
    let actor = actor_context(&headers, &state).await?;
    let row = task_row(&state.db, actor.company_id, task_id, false)
        .await?
        .ok_or(DetailError::NotFound("Task not found"))?;
    if !visible(&row, &actor)? {
        return Err(DetailError::NotFound("Task not found"));
    }
    let rows = sqlx::query("SELECT * FROM task_checklist_items WHERE company_id=$1 AND task_id=$2 ORDER BY position,id")
        .bind(actor.company_id).bind(task_id).fetch_all(&state.db).await.map_err(|_| crate::ApiError::Internal)?;
    Ok(Json(
        rows.iter()
            .map(checklist_response)
            .collect::<Result<Vec<_>, _>>()?,
    ))
}

async fn sync_legacy_subtasks(
    tx: &mut Transaction<'_, Postgres>,
    company_id: i64,
    task_id: i32,
) -> Result<(), crate::ApiError> {
    let rows = sqlx::query("SELECT id,title,completed FROM task_checklist_items WHERE company_id=$1 AND task_id=$2 ORDER BY position,id")
        .bind(company_id).bind(task_id).fetch_all(&mut **tx).await.map_err(|_| crate::ApiError::Internal)?;
    let values: Vec<Value> = rows
        .iter()
        .map(|row| {
            json!({
                "id": row.try_get::<i32,_>("id").unwrap_or_default().to_string(),
                "title": row.try_get::<String,_>("title").unwrap_or_default(),
                "completed": row.try_get::<bool,_>("completed").unwrap_or(false),
            })
        })
        .collect();
    let encoded = serde_json::to_string(&values).map_err(|_| crate::ApiError::Internal)?;
    sqlx::query("UPDATE tasks SET subtasks=$3 WHERE id=$1 AND company_id=$2")
        .bind(task_id)
        .bind(company_id)
        .bind(encoded)
        .execute(&mut **tx)
        .await
        .map_err(|_| crate::ApiError::Internal)?;
    Ok(())
}

async fn add_checklist(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Path(task_id): Path<i32>,
    Json(payload): Json<ChecklistCreate>,
) -> DetailResult<(StatusCode, Json<Value>)> {
    let actor = actor_context(&headers, &state).await?;
    let title = payload
        .title
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    if title.is_empty() || title.chars().count() > 255 {
        return Err(DetailError::Api(bad_request(
            "O item do checklist não pode ficar vazio.",
        )));
    }
    if payload.position.is_some_and(|position| position < 0)
        || payload.expected_version.is_some_and(|version| version < 1)
    {
        return Err(DetailError::Api(bad_request(
            "Invalid checklist position or expected_version",
        )));
    }
    let mut tx = state
        .db
        .begin()
        .await
        .map_err(|_| crate::ApiError::Internal)?;
    let task = sqlx::query(
        "SELECT * FROM tasks WHERE id=$1 AND company_id=$2 AND archived_at IS NULL FOR UPDATE",
    )
    .bind(task_id)
    .bind(actor.company_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?
    .ok_or(DetailError::NotFound("Task not found"))?;
    ensure_editable(&state, &actor, &task).await?;
    check_expected(&task, payload.expected_version)?;
    let position = if let Some(position) = payload.position {
        position
    } else {
        sqlx::query_scalar::<_, Option<i32>>(
            "SELECT max(position) FROM task_checklist_items WHERE company_id=$1 AND task_id=$2",
        )
        .bind(actor.company_id)
        .bind(task_id)
        .fetch_one(&mut *tx)
        .await
        .map_err(|_| crate::ApiError::Internal)?
        .map_or(0, |value| value + 1)
    };
    let item = sqlx::query("INSERT INTO task_checklist_items(company_id,task_id,title,position,required,completed,created_at,updated_at) VALUES($1,$2,$3,$4,$5,false,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) RETURNING *")
        .bind(actor.company_id).bind(task_id).bind(&title).bind(position).bind(payload.required).fetch_one(&mut *tx).await.map_err(|_| crate::ApiError::Internal)?;
    sqlx::query("UPDATE tasks SET version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=$1 AND company_id=$2")
        .bind(task_id).bind(actor.company_id).execute(&mut *tx).await.map_err(|_| crate::ApiError::Internal)?;
    activity(
        &mut tx,
        &actor,
        task_id,
        "task_checklist_item_added",
        json!({"title":title,"item_position":position}),
    )
    .await?;
    sync_legacy_subtasks(&mut tx, actor.company_id, task_id).await?;
    audit(
        &mut tx,
        &headers,
        &actor,
        "task.checklist_item_added",
        "task_checklist_item",
        item.try_get::<i32, _>("id")
            .map_err(|_| crate::ApiError::Internal)?
            .to_string(),
        &title,
        json!({"task_id":task_id,"required":payload.required}),
    )
    .await?;
    let response = checklist_response(&item)?;
    tx.commit().await.map_err(|_| crate::ApiError::Internal)?;
    Ok((StatusCode::CREATED, Json(response)))
}

async fn update_checklist(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Path((task_id, item_id)): Path<(i32, i32)>,
    Json(payload): Json<ChecklistUpdate>,
) -> DetailResult<Json<Value>> {
    let actor = actor_context(&headers, &state).await?;
    if payload.expected_version.is_some_and(|version| version < 1)
        || payload.position.is_some_and(|position| position < 0)
    {
        return Err(DetailError::Api(bad_request(
            "Invalid checklist position or expected_version",
        )));
    }
    if payload
        .title
        .as_ref()
        .is_some_and(|title| title.trim().is_empty() || title.chars().count() > 255)
    {
        return Err(DetailError::Api(bad_request(
            "O item do checklist não pode ficar vazio.",
        )));
    }
    let mut tx = state
        .db
        .begin()
        .await
        .map_err(|_| crate::ApiError::Internal)?;
    let task = sqlx::query(
        "SELECT * FROM tasks WHERE id=$1 AND company_id=$2 AND archived_at IS NULL FOR UPDATE",
    )
    .bind(task_id)
    .bind(actor.company_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?
    .ok_or(DetailError::NotFound("Checklist item not found"))?;
    ensure_editable(&state, &actor, &task).await?;
    check_expected(&task, payload.expected_version)?;
    let old = sqlx::query(
        "SELECT * FROM task_checklist_items WHERE id=$1 AND task_id=$2 AND company_id=$3",
    )
    .bind(item_id)
    .bind(task_id)
    .bind(actor.company_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?
    .ok_or(DetailError::NotFound("Checklist item not found"))?;
    let title = payload
        .title
        .map(|value| value.split_whitespace().collect::<Vec<_>>().join(" "));
    let completed_by: Option<&str> = if payload.completed == Some(true) {
        Some(actor.user_id.as_str())
    } else if payload.completed == Some(false) {
        None
    } else {
        old.try_get::<Option<&str>, _>("completed_by")
            .map_err(|_| crate::ApiError::Internal)?
    };
    let result = sqlx::query("UPDATE task_checklist_items SET title=COALESCE($4,title),position=COALESCE($5,position),required=COALESCE($6,required),completed=COALESCE($7,completed),completed_by=CASE WHEN $7 IS NULL THEN completed_by ELSE $8 END,completed_at=CASE WHEN $7 IS NULL THEN completed_at WHEN $7 THEN CURRENT_TIMESTAMP ELSE NULL END,updated_at=CURRENT_TIMESTAMP WHERE id=$1 AND task_id=$2 AND company_id=$3 RETURNING *")
        .bind(item_id).bind(task_id).bind(actor.company_id).bind(title.as_deref()).bind(payload.position).bind(payload.required).bind(payload.completed).bind(completed_by)
        .fetch_one(&mut *tx).await.map_err(|_| crate::ApiError::Internal)?;
    sqlx::query("UPDATE tasks SET version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=$1 AND company_id=$2")
        .bind(task_id).bind(actor.company_id).execute(&mut *tx).await.map_err(|_| crate::ApiError::Internal)?;
    let mut changes = serde_json::Map::new();
    if let Some(title) = title {
        changes.insert("title".into(), json!(title));
    }
    if let Some(position) = payload.position {
        changes.insert("position".into(), json!(position));
    }
    if let Some(required) = payload.required {
        changes.insert("required".into(), json!(required));
    }
    if let Some(completed) = payload.completed {
        changes.insert("completed".into(), json!(completed));
    }
    let mut audit_changes = changes.clone();
    if let Some(expected_version) = payload.expected_version {
        audit_changes.insert("expected_version".into(), json!(expected_version));
    }
    activity(
        &mut tx,
        &actor,
        task_id,
        "task_checklist_item_updated",
        json!({"item_id":item_id,"changes":changes}),
    )
    .await?;
    sync_legacy_subtasks(&mut tx, actor.company_id, task_id).await?;
    audit(
        &mut tx,
        &headers,
        &actor,
        "task.checklist_item_updated",
        "task_checklist_item",
        item_id.to_string(),
        result.try_get::<&str, _>("title").unwrap_or(""),
        Value::Object(audit_changes),
    )
    .await?;
    let response = checklist_response(&result)?;
    tx.commit().await.map_err(|_| crate::ApiError::Internal)?;
    Ok(Json(response))
}

async fn delete_checklist(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Path((task_id, item_id)): Path<(i32, i32)>,
    Query(query): Query<ExpectedVersion>,
) -> DetailResult<StatusCode> {
    let actor = actor_context(&headers, &state).await?;
    if query.expected_version.is_some_and(|version| version < 1) {
        return Err(DetailError::Api(bad_request(
            "expected_version must be at least 1",
        )));
    }
    let mut tx = state
        .db
        .begin()
        .await
        .map_err(|_| crate::ApiError::Internal)?;
    let task = sqlx::query(
        "SELECT * FROM tasks WHERE id=$1 AND company_id=$2 AND archived_at IS NULL FOR UPDATE",
    )
    .bind(task_id)
    .bind(actor.company_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?
    .ok_or(DetailError::NotFound("Checklist item not found"))?;
    ensure_editable(&state, &actor, &task).await?;
    check_expected(&task, query.expected_version)?;
    let deleted = sqlx::query(
        "DELETE FROM task_checklist_items WHERE id=$1 AND task_id=$2 AND company_id=$3",
    )
    .bind(item_id)
    .bind(task_id)
    .bind(actor.company_id)
    .execute(&mut *tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?;
    if deleted.rows_affected() == 0 {
        return Err(DetailError::NotFound("Checklist item not found"));
    }
    sqlx::query("UPDATE tasks SET version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=$1 AND company_id=$2")
        .bind(task_id).bind(actor.company_id).execute(&mut *tx).await.map_err(|_| crate::ApiError::Internal)?;
    activity(
        &mut tx,
        &actor,
        task_id,
        "task_checklist_item_removed",
        json!({"item_id":item_id}),
    )
    .await?;
    sync_legacy_subtasks(&mut tx, actor.company_id, task_id).await?;
    tx.commit().await.map_err(|_| crate::ApiError::Internal)?;
    Ok(StatusCode::NO_CONTENT)
}

async fn list_dependencies(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Path(task_id): Path<i32>,
) -> DetailResult<Json<Vec<Value>>> {
    let actor = actor_context(&headers, &state).await?;
    let task = task_row(&state.db, actor.company_id, task_id, false)
        .await?
        .ok_or(DetailError::NotFound("Task not found"))?;
    if !visible(&task, &actor)? {
        return Err(DetailError::NotFound("Task not found"));
    }
    let rows = sqlx::query("SELECT d.* FROM task_dependencies d JOIN tasks p ON p.id=d.depends_on_task_id AND p.company_id=d.company_id WHERE d.company_id=$1 AND d.task_id=$2 AND p.archived_at IS NULL AND (p.visibility_scope IN ('general','team') OR (p.visibility_scope IN ('personal','private') AND p.owner_id=$3)) ORDER BY d.created_at,d.id")
        .bind(actor.company_id).bind(task_id).bind(&actor.user_id).fetch_all(&state.db).await.map_err(|_| crate::ApiError::Internal)?;
    Ok(Json(
        rows.iter()
            .map(dependency_response)
            .collect::<Result<Vec<_>, _>>()?,
    ))
}

async fn cycle_exists(
    tx: &mut Transaction<'_, Postgres>,
    company_id: i64,
    task_id: i32,
    prerequisite_id: i32,
) -> Result<bool, crate::ApiError> {
    let rows =
        sqlx::query("SELECT task_id,depends_on_task_id FROM task_dependencies WHERE company_id=$1")
            .bind(company_id)
            .fetch_all(&mut **tx)
            .await
            .map_err(|_| crate::ApiError::Internal)?;
    let mut graph: HashMap<i32, Vec<i32>> = HashMap::new();
    for row in rows {
        graph
            .entry(
                row.try_get("task_id")
                    .map_err(|_| crate::ApiError::Internal)?,
            )
            .or_default()
            .push(
                row.try_get("depends_on_task_id")
                    .map_err(|_| crate::ApiError::Internal)?,
            );
    }
    let mut pending = vec![prerequisite_id];
    let mut seen = HashSet::new();
    while let Some(current) = pending.pop() {
        if current == task_id {
            return Ok(true);
        }
        if seen.insert(current) {
            pending.extend(graph.get(&current).into_iter().flatten().copied());
        }
    }
    Ok(false)
}

async fn add_dependency(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Path(task_id): Path<i32>,
    Json(payload): Json<DependencyCreate>,
) -> DetailResult<(StatusCode, Json<Value>)> {
    let actor = actor_context(&headers, &state).await?;
    if payload.depends_on_task_id <= 0
        || payload.expected_version.is_some_and(|version| version < 1)
        || payload.dependency_type != "blocks"
    {
        return Err(DetailError::Api(bad_request("Invalid task dependency")));
    }
    let mut tx = state
        .db
        .begin()
        .await
        .map_err(|_| crate::ApiError::Internal)?;
    let task = sqlx::query(
        "SELECT * FROM tasks WHERE id=$1 AND company_id=$2 AND archived_at IS NULL FOR UPDATE",
    )
    .bind(task_id)
    .bind(actor.company_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?
    .ok_or(DetailError::NotFound("Task not found"))?;
    ensure_editable(&state, &actor, &task).await?;
    check_expected(&task, payload.expected_version)?;
    if task_id == payload.depends_on_task_id {
        return Err(DetailError::Api(bad_request(
            "Uma tarefa não pode depender de si mesma.",
        )));
    }
    let prerequisite =
        sqlx::query("SELECT * FROM tasks WHERE id=$1 AND company_id=$2 AND archived_at IS NULL")
            .bind(payload.depends_on_task_id)
            .bind(actor.company_id)
            .fetch_optional(&mut *tx)
            .await
            .map_err(|_| crate::ApiError::Internal)?
            .ok_or_else(|| {
                DetailError::Api(bad_request("A tarefa predecessora não foi encontrada."))
            })?;
    if !visible(&prerequisite, &actor)? {
        return Err(DetailError::Api(bad_request(
            "A tarefa predecessora não foi encontrada.",
        )));
    }
    if cycle_exists(
        &mut tx,
        actor.company_id,
        task_id,
        payload.depends_on_task_id,
    )
    .await?
    {
        return Err(DetailError::Api(bad_request(
            "A dependência criaria um ciclo entre tarefas.",
        )));
    }
    if let Some(existing) = sqlx::query("SELECT * FROM task_dependencies WHERE company_id=$1 AND task_id=$2 AND depends_on_task_id=$3")
        .bind(actor.company_id).bind(task_id).bind(payload.depends_on_task_id).fetch_optional(&mut *tx).await.map_err(|_| crate::ApiError::Internal)? {
        let body = dependency_response(&existing)?;
        audit(
            &mut tx,
            &headers,
            &actor,
            "task.dependency_added",
            "task_dependency",
            existing.try_get::<i32, _>("id").map_err(|_| crate::ApiError::Internal)?.to_string(),
            &payload.depends_on_task_id.to_string(),
            json!({"task_id":task_id,"depends_on_task_id":payload.depends_on_task_id}),
        ).await?;
        tx.commit().await.map_err(|_| crate::ApiError::Internal)?;
        return Ok((StatusCode::CREATED, Json(body)));
    }
    let row = sqlx::query("INSERT INTO task_dependencies(company_id,task_id,depends_on_task_id,dependency_type,created_by,created_at) VALUES($1,$2,$3,$4,$5,CURRENT_TIMESTAMP) RETURNING *")
        .bind(actor.company_id).bind(task_id).bind(payload.depends_on_task_id).bind(&payload.dependency_type).bind(&actor.user_id)
        .fetch_one(&mut *tx).await.map_err(|_| crate::ApiError::Internal)?;
    sqlx::query("UPDATE tasks SET version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=$1 AND company_id=$2")
        .bind(task_id).bind(actor.company_id).execute(&mut *tx).await.map_err(|_| crate::ApiError::Internal)?;
    activity(
        &mut tx,
        &actor,
        task_id,
        "task_dependency_added",
        json!({"depends_on_task_id":payload.depends_on_task_id}),
    )
    .await?;
    audit(
        &mut tx,
        &headers,
        &actor,
        "task.dependency_added",
        "task_dependency",
        row.try_get::<i32, _>("id")
            .map_err(|_| crate::ApiError::Internal)?
            .to_string(),
        &payload.depends_on_task_id.to_string(),
        json!({"task_id":task_id,"depends_on_task_id":payload.depends_on_task_id}),
    )
    .await?;
    let body = dependency_response(&row)?;
    tx.commit().await.map_err(|_| crate::ApiError::Internal)?;
    Ok((StatusCode::CREATED, Json(body)))
}

async fn delete_dependency(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Path((task_id, dependency_id)): Path<(i32, i32)>,
    Query(query): Query<ExpectedVersion>,
) -> DetailResult<StatusCode> {
    let actor = actor_context(&headers, &state).await?;
    if query.expected_version.is_some_and(|version| version < 1) {
        return Err(DetailError::Api(bad_request(
            "expected_version must be at least 1",
        )));
    }
    let mut tx = state
        .db
        .begin()
        .await
        .map_err(|_| crate::ApiError::Internal)?;
    let task = sqlx::query(
        "SELECT * FROM tasks WHERE id=$1 AND company_id=$2 AND archived_at IS NULL FOR UPDATE",
    )
    .bind(task_id)
    .bind(actor.company_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?
    .ok_or(DetailError::NotFound("Dependency not found"))?;
    ensure_editable(&state, &actor, &task).await?;
    check_expected(&task, query.expected_version)?;
    let deleted =
        sqlx::query("DELETE FROM task_dependencies WHERE id=$1 AND task_id=$2 AND company_id=$3")
            .bind(dependency_id)
            .bind(task_id)
            .bind(actor.company_id)
            .execute(&mut *tx)
            .await
            .map_err(|_| crate::ApiError::Internal)?;
    if deleted.rows_affected() == 0 {
        return Err(DetailError::NotFound("Dependency not found"));
    }
    sqlx::query("UPDATE tasks SET version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=$1 AND company_id=$2")
        .bind(task_id).bind(actor.company_id).execute(&mut *tx).await.map_err(|_| crate::ApiError::Internal)?;
    activity(
        &mut tx,
        &actor,
        task_id,
        "task_dependency_removed",
        json!({"dependency_id":dependency_id}),
    )
    .await?;
    tx.commit().await.map_err(|_| crate::ApiError::Internal)?;
    Ok(StatusCode::NO_CONTENT)
}

async fn activity(
    tx: &mut Transaction<'_, Postgres>,
    actor: &ActorContext,
    task_id: i32,
    event_type: &str,
    payload: Value,
) -> Result<(), crate::ApiError> {
    let encoded = serde_json::to_string(&payload).map_err(|_| crate::ApiError::Internal)?;
    sqlx::query("INSERT INTO task_activity(company_id,task_id,actor_id,event_type,source_client,payload,created_at) VALUES($1,$2,$3,$4,'web',$5,CURRENT_TIMESTAMP)")
        .bind(actor.company_id).bind(task_id).bind(&actor.user_id).bind(event_type).bind(encoded)
        .execute(&mut **tx).await.map_err(|_| crate::ApiError::Internal)?;
    Ok(())
}

async fn audit(
    tx: &mut Transaction<'_, Postgres>,
    headers: &HeaderMap,
    actor: &ActorContext,
    action: &str,
    entity_type: &str,
    entity_id: String,
    label: &str,
    changes: Value,
) -> Result<(), crate::ApiError> {
    let encoded = serde_json::to_string(&changes).map_err(|_| crate::ApiError::Internal)?;
    sqlx::query("INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,source_client,request_id,created_at) VALUES(CURRENT_TIMESTAMP,$1,'user',(SELECT id FROM \"user\" WHERE id=$2),(SELECT name FROM \"user\" WHERE id=$2),$3,$4,$5,$6,'success',$7,'web',$8,CURRENT_TIMESTAMP)")
        .bind(actor.company_id).bind(&actor.user_id).bind(action).bind(entity_type).bind(entity_id).bind(label).bind(encoded)
        .bind(headers.get("x-request-id").and_then(|value| value.to_str().ok()))
        .execute(&mut **tx).await.map_err(|_| crate::ApiError::Internal)?;
    Ok(())
}
