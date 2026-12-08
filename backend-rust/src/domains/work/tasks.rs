use super::{actor_context, bad_request, has_capability};
use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    response::IntoResponse,
    routing::get,
    Json, Router,
};
use chrono::{NaiveDate, NaiveDateTime};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::{Postgres, Row, Transaction};
use std::{collections::HashSet, sync::Arc};

const STATUSES: [&str; 10] = [
    "backlog",
    "inbox",
    "planned",
    "todo",
    "in_progress",
    "waiting_third_party",
    "review",
    "blocked",
    "done",
    "canceled",
];

pub(super) fn router() -> Router<Arc<crate::AppState>> {
    Router::new()
        .merge(approval::router())
        .route("/api/v1/tasks", get(list_tasks).post(create_task))
        .route(
            "/api/v1/tasks/:task_id",
            get(get_task).put(update_task).delete(delete_task),
        )
        .route("/api/v1/tasks/tasks", get(list_tasks).post(create_task))
        .route(
            "/api/v1/tasks/tasks/:task_id",
            get(get_task).put(update_task).delete(delete_task),
        )
        .route("/api/v1/tasks/tags", get(list_tags).post(create_tag))
        .route("/api/v1/tasks/boards", get(list_boards).post(create_board))
}

#[path = "approval.rs"]
mod approval;

#[derive(Deserialize)]
struct BoardCreate {
    name: String,
    description: Option<String>,
}

#[derive(Deserialize)]
struct TagCreate {
    title: String,
    #[serde(default = "default_tag_color")]
    color: String,
}

fn default_tag_color() -> String {
    "#64748b".to_owned()
}

#[derive(Deserialize)]
struct TaskFilters {
    status: Option<String>,
    due_date: Option<NaiveDate>,
    scope: Option<String>,
    owner_id: Option<String>,
    team_id: Option<String>,
}

#[derive(Deserialize, Default)]
struct TaskCreate {
    title: String,
    board_id: Option<i32>,
    description: Option<String>,
    status: Option<String>,
    priority: Option<String>,
    start_date: Option<NaiveDate>,
    due_date: Option<NaiveDate>,
    project: Option<String>,
    visibility_scope: Option<String>,
    owner_id: Option<String>,
    team_id: Option<String>,
    responsibility_id: Option<i32>,
    tags: Option<Vec<String>>,
    assignees: Option<Vec<Value>>,
    subtasks: Option<Vec<Value>>,
    requires_evidence: Option<bool>,
}

#[derive(Deserialize, Default)]
struct TaskUpdate {
    board_id: Option<i32>,
    title: Option<String>,
    description: Option<String>,
    status: Option<String>,
    priority: Option<String>,
    start_date: Option<NaiveDate>,
    due_date: Option<NaiveDate>,
    project: Option<String>,
    visibility_scope: Option<String>,
    owner_id: Option<String>,
    team_id: Option<String>,
    responsibility_id: Option<i32>,
    tags: Option<Vec<String>>,
    assignees: Option<Vec<Value>>,
    subtasks: Option<Vec<Value>>,
    requires_evidence: Option<bool>,
    expected_version: Option<i32>,
}

fn json_field(value: Option<String>) -> Value {
    value
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_else(|| json!([]))
}

async fn list_tags(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
) -> Result<Json<Vec<Value>>, crate::ApiError> {
    let actor = actor_context(&headers, &state).await?;
    let rows = sqlx::query("SELECT id,title,color,created_at,updated_at FROM task_tags WHERE company_id=$1 ORDER BY title")
        .bind(actor.company_id).fetch_all(&state.db).await.map_err(|_| crate::ApiError::Internal)?;
    let mut tags = Vec::with_capacity(rows.len());
    for row in rows {
        tags.push(json!({
            "id": row.try_get::<i32,_>("id").map_err(|_| crate::ApiError::Internal)?,
            "title": row.try_get::<String,_>("title").map_err(|_| crate::ApiError::Internal)?,
            "color": row.try_get::<String,_>("color").map_err(|_| crate::ApiError::Internal)?,
            "created_at": row.try_get::<NaiveDateTime,_>("created_at").map_err(|_| crate::ApiError::Internal)?,
            "updated_at": row.try_get::<NaiveDateTime,_>("updated_at").map_err(|_| crate::ApiError::Internal)?,
        }));
    }
    Ok(Json(tags))
}

async fn create_tag(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Json(payload): Json<TagCreate>,
) -> Result<(StatusCode, Json<Value>), crate::ApiError> {
    let actor = actor_context(&headers, &state).await?;
    if !has_capability(&state, &actor, "tasks.tags_manage", "company", None).await? {
        return Err(crate::ApiError::Forbidden);
    }
    let title = payload
        .title
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    let color = payload.color.trim().to_ascii_lowercase();
    if title.is_empty() || title.chars().count() > 80 {
        return Err(bad_request("Tag title must contain 1 to 80 characters"));
    }
    if color.len() != 7
        || !color.starts_with('#')
        || !color[1..].bytes().all(|b| b.is_ascii_hexdigit())
    {
        return Err(bad_request("Invalid tag color"));
    }
    let mut tx = state
        .db
        .begin()
        .await
        .map_err(|_| crate::ApiError::Internal)?;
    let duplicate: bool = sqlx::query_scalar(
        "SELECT EXISTS(SELECT 1 FROM task_tags WHERE company_id=$1 AND lower(title)=lower($2))",
    )
    .bind(actor.company_id)
    .bind(&title)
    .fetch_one(&mut *tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?;
    if duplicate {
        return Err(bad_request("A tag with this title already exists"));
    }
    let row = sqlx::query("INSERT INTO task_tags(company_id,title,color,created_at,updated_at) VALUES($1,$2,$3,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) RETURNING id,title,color,created_at,updated_at")
        .bind(actor.company_id).bind(&title).bind(&color).fetch_one(&mut *tx).await.map_err(|_| crate::ApiError::Internal)?;
    let id: i32 = row.try_get("id").map_err(|_| crate::ApiError::Internal)?;
    let saved_title: String = row
        .try_get("title")
        .map_err(|_| crate::ApiError::Internal)?;
    let saved_color: String = row
        .try_get("color")
        .map_err(|_| crate::ApiError::Internal)?;
    let created_at: NaiveDateTime = row
        .try_get("created_at")
        .map_err(|_| crate::ApiError::Internal)?;
    let updated_at: NaiveDateTime = row
        .try_get("updated_at")
        .map_err(|_| crate::ApiError::Internal)?;
    sqlx::query(r#"INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,source_client,request_id,created_at) VALUES(CURRENT_TIMESTAMP,$1,'user',$2,(SELECT name FROM "user" WHERE id=$2),'task.tag_created','task_tag',$3,$4,'success',$5,'web',$6,CURRENT_TIMESTAMP)"#)
        .bind(actor.company_id).bind(&actor.user_id).bind(id.to_string()).bind(&saved_title)
        .bind(json!({"title":saved_title,"color":saved_color}).to_string())
        .bind(headers.get("x-request-id").and_then(|v|v.to_str().ok()))
        .execute(&mut *tx).await.map_err(|_| crate::ApiError::Internal)?;
    tx.commit().await.map_err(|_| crate::ApiError::Internal)?;
    Ok((
        StatusCode::CREATED,
        Json(
            json!({"id":id,"title":saved_title,"color":saved_color,"created_at":created_at,"updated_at":updated_at}),
        ),
    ))
}

pub(in super::super) fn task_response(row: &sqlx::postgres::PgRow) -> Result<Value, crate::ApiError> {
    let tags: Option<String> = row.try_get("tags").map_err(|_| crate::ApiError::Internal)?;
    let assignees: Option<String> = row
        .try_get("assignees")
        .map_err(|_| crate::ApiError::Internal)?;
    let subtasks: Option<String> = row
        .try_get("subtasks")
        .map_err(|_| crate::ApiError::Internal)?;
    let created_at: NaiveDateTime = row
        .try_get("created_at")
        .map_err(|_| crate::ApiError::Internal)?;
    let updated_at: NaiveDateTime = row
        .try_get("updated_at")
        .map_err(|_| crate::ApiError::Internal)?;
    let mut response = json!({
        "id": row.try_get::<i32, _>("id").map_err(|_| crate::ApiError::Internal)?,
        "title": row.try_get::<String, _>("title").map_err(|_| crate::ApiError::Internal)?,
        "board_id": row.try_get::<Option<i32>, _>("board_id").map_err(|_| crate::ApiError::Internal)?,
        "description": row.try_get::<Option<String>, _>("description").map_err(|_| crate::ApiError::Internal)?,
        "status": row.try_get::<String, _>("status").map_err(|_| crate::ApiError::Internal)?,
        "priority": row.try_get::<String, _>("priority").map_err(|_| crate::ApiError::Internal)?,
        "approval_state": row.try_get::<String, _>("approval_state").map_err(|_| crate::ApiError::Internal)?,
        "approval_requested_by": row.try_get::<Option<String>, _>("approval_requested_by").map_err(|_| crate::ApiError::Internal)?,
        "approval_requested_at": row.try_get::<Option<NaiveDateTime>, _>("approval_requested_at").map_err(|_| crate::ApiError::Internal)?,
        "approval_decided_by": row.try_get::<Option<String>, _>("approval_decided_by").map_err(|_| crate::ApiError::Internal)?,
        "approval_decided_at": row.try_get::<Option<NaiveDateTime>, _>("approval_decided_at").map_err(|_| crate::ApiError::Internal)?,
        "approval_reason": row.try_get::<Option<String>, _>("approval_reason").map_err(|_| crate::ApiError::Internal)?,
        "start_date": row.try_get::<Option<NaiveDate>, _>("start_date").map_err(|_| crate::ApiError::Internal)?,
        "due_date": row.try_get::<Option<NaiveDate>, _>("due_date").map_err(|_| crate::ApiError::Internal)?,
        "completed_at": row.try_get::<Option<NaiveDateTime>, _>("completed_at").map_err(|_| crate::ApiError::Internal)?,
        "project": row.try_get::<Option<String>, _>("project").map_err(|_| crate::ApiError::Internal)?,
        "visibility_scope": row.try_get::<String, _>("visibility_scope").map_err(|_| crate::ApiError::Internal)?,
        "owner_id": row.try_get::<Option<String>, _>("owner_id").map_err(|_| crate::ApiError::Internal)?,
        "team_id": row.try_get::<Option<String>, _>("team_id").map_err(|_| crate::ApiError::Internal)?,
        "responsibility_id": row.try_get::<Option<i32>, _>("responsibility_id").map_err(|_| crate::ApiError::Internal)?,
    });
    response.as_object_mut().ok_or(crate::ApiError::Internal)?.extend(json!({
        "edit_lock_user_id": row.try_get::<Option<String>, _>("edit_lock_user_id").map_err(|_| crate::ApiError::Internal)?,
        "edit_lock_at": row.try_get::<Option<NaiveDateTime>, _>("edit_lock_at").map_err(|_| crate::ApiError::Internal)?,
        "tags": json_field(tags), "assignees": json_field(assignees), "subtasks": json_field(subtasks),
        "requires_evidence": row.try_get::<bool, _>("requires_evidence").map_err(|_| crate::ApiError::Internal)?,
        "waiting_third_party_since": row.try_get::<Option<NaiveDateTime>, _>("waiting_third_party_since").map_err(|_| crate::ApiError::Internal)?,
        "waiting_third_party_entity": row.try_get::<Option<String>, _>("waiting_third_party_entity").map_err(|_| crate::ApiError::Internal)?,
        "evidence_text": row.try_get::<Option<String>, _>("evidence_text").map_err(|_| crate::ApiError::Internal)?,
        "evidence_url": row.try_get::<Option<String>, _>("evidence_url").map_err(|_| crate::ApiError::Internal)?,
        "evidence_protocol": row.try_get::<Option<String>, _>("evidence_protocol").map_err(|_| crate::ApiError::Internal)?,
        "evidence_registered_by": row.try_get::<Option<String>, _>("evidence_registered_by").map_err(|_| crate::ApiError::Internal)?,
        "evidence_registered_at": row.try_get::<Option<NaiveDateTime>, _>("evidence_registered_at").map_err(|_| crate::ApiError::Internal)?,
    }).as_object().ok_or(crate::ApiError::Internal)?.clone());
    response.as_object_mut().ok_or(crate::ApiError::Internal)?.extend(json!({
        "version": row.try_get::<i32, _>("version").map_err(|_| crate::ApiError::Internal)?,
        "archived_at": row.try_get::<Option<NaiveDateTime>, _>("archived_at").map_err(|_| crate::ApiError::Internal)?,
        "archived_by": row.try_get::<Option<String>, _>("archived_by").map_err(|_| crate::ApiError::Internal)?,
        "archive_reason": row.try_get::<Option<String>, _>("archive_reason").map_err(|_| crate::ApiError::Internal)?,
        "blocked_from_status": row.try_get::<Option<String>, _>("blocked_from_status").map_err(|_| crate::ApiError::Internal)?,
        "blocked_at": row.try_get::<Option<NaiveDateTime>, _>("blocked_at").map_err(|_| crate::ApiError::Internal)?,
        "blocked_by": row.try_get::<Option<String>, _>("blocked_by").map_err(|_| crate::ApiError::Internal)?,
        "blocked_reason": row.try_get::<Option<String>, _>("blocked_reason").map_err(|_| crate::ApiError::Internal)?,
        "created_at": created_at, "updated_at": updated_at,
    }).as_object().ok_or(crate::ApiError::Internal)?.clone());
    Ok(response)
}

async fn list_tasks(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Query(filters): Query<TaskFilters>,
) -> Result<Json<Vec<Value>>, crate::ApiError> {
    let actor = actor_context(&headers, &state).await?;
    if let Some(scope) = filters.scope.as_deref() {
        if !["general", "team", "personal", "private"].contains(&scope) {
            return Err(bad_request("Invalid task visibility scope"));
        }
        if matches!(scope, "personal" | "private")
            && filters
                .owner_id
                .as_deref()
                .is_some_and(|owner| owner != actor.user_id)
        {
            return Err(crate::ApiError::Forbidden);
        }
    }
    let status = filters.status.as_deref();
    if status.is_some_and(|value| !STATUSES.contains(&value)) {
        return Err(bad_request("Invalid task status"));
    }
    let rows = sqlx::query(
        r#"SELECT * FROM tasks
           WHERE company_id=$1 AND archived_at IS NULL
             AND ($2::text IS NULL OR status=$2)
             AND ($3::date IS NULL OR due_date=$3)
             AND ($4::text IS NULL OR visibility_scope=$4)
             AND ($5::text IS NULL OR team_id::text=$5)
             AND (visibility_scope IN ('general','team') OR (visibility_scope IN ('personal','private') AND owner_id=$6))
             AND ($7::text IS NULL OR ($7=$6 AND visibility_scope IN ('personal','private') AND owner_id=$6))
           ORDER BY created_at DESC"#,
    )
    .bind(actor.company_id)
    .bind(status)
    .bind(filters.due_date)
    .bind(filters.scope.as_deref())
    .bind(filters.team_id.as_deref())
    .bind(&actor.user_id)
    .bind(filters.owner_id.as_deref())
    .fetch_all(&state.db)
    .await
    .map_err(|_| crate::ApiError::Internal)?;
    let mut out = Vec::with_capacity(rows.len());
    for row in rows {
        out.push(task_response(&row)?);
    }
    Ok(Json(out))
}

async fn get_task(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Path(task_id): Path<i32>,
) -> Result<axum::response::Response, crate::ApiError> {
    let actor = actor_context(&headers, &state).await?;
    let row =
        sqlx::query("SELECT * FROM tasks WHERE id=$1 AND company_id=$2 AND archived_at IS NULL")
            .bind(task_id)
            .bind(actor.company_id)
            .fetch_optional(&state.db)
            .await
            .map_err(|_| crate::ApiError::Internal)?;
    let Some(row) = row else {
        return Ok((
            StatusCode::NOT_FOUND,
            Json(json!({"detail":"Task not found"})),
        )
            .into_response());
    };
    if !task_visible(&row, &actor.user_id)? {
        return Ok((
            StatusCode::NOT_FOUND,
            Json(json!({"detail":"Task not found"})),
        )
            .into_response());
    }
    Ok((StatusCode::OK, Json(task_response(&row)?)).into_response())
}

pub(in super::super) fn task_visible(
    row: &sqlx::postgres::PgRow,
    actor_id: &str,
) -> Result<bool, crate::ApiError> {
    let scope: String = row
        .try_get("visibility_scope")
        .map_err(|_| crate::ApiError::Internal)?;
    let owner: Option<String> = row
        .try_get("owner_id")
        .map_err(|_| crate::ApiError::Internal)?;
    Ok(matches!(scope.as_str(), "general" | "team")
        || (matches!(scope.as_str(), "personal" | "private") && owner.as_deref() == Some(actor_id)))
}

async fn list_boards(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
) -> Result<Json<Vec<Value>>, crate::ApiError> {
    let actor = actor_context(&headers, &state).await?;
    let rows = sqlx::query("SELECT id,name,description,created_at,updated_at FROM task_boards WHERE company_id=$1 ORDER BY created_at,id")
        .bind(actor.company_id).fetch_all(&state.db).await.map_err(|_| crate::ApiError::Internal)?;
    let result = rows
        .into_iter()
        .map(|row| {
            json!({
                "id": row.try_get::<i32,_>("id").ok(), "name": row.try_get::<String,_>("name").ok(),
                "description": row.try_get::<Option<String>,_>("description").ok().flatten(),
                "created_at": row.try_get::<NaiveDateTime,_>("created_at").ok(),
                "updated_at": row.try_get::<NaiveDateTime,_>("updated_at").ok(),
            })
        })
        .collect();
    Ok(Json(result))
}

async fn create_board(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Json(payload): Json<BoardCreate>,
) -> Result<(StatusCode, Json<Value>), crate::ApiError> {
    let actor = actor_context(&headers, &state).await?;
    if !has_capability(&state, &actor, "tasks.boards_manage", "company", None).await? {
        return Err(crate::ApiError::Forbidden);
    }

    let name = payload.name.trim();
    if name.is_empty() {
        return Err(bad_request("Board name is required"));
    }
    let description = payload
        .description
        .map(|value| value.trim().to_owned())
        .filter(|value| !value.is_empty());

    let mut tx = state
        .db
        .begin()
        .await
        .map_err(|_| crate::ApiError::Internal)?;
    let row = sqlx::query(
        "INSERT INTO task_boards(company_id,name,description,created_at,updated_at) VALUES($1,$2,$3,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) RETURNING id,name,description,created_at,updated_at",
    )
    .bind(actor.company_id)
    .bind(name)
    .bind(&description)
    .fetch_one(&mut *tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?;
    let id: i32 = row.try_get("id").map_err(|_| crate::ApiError::Internal)?;
    let saved_name: String = row.try_get("name").map_err(|_| crate::ApiError::Internal)?;
    let saved_description: Option<String> = row
        .try_get("description")
        .map_err(|_| crate::ApiError::Internal)?;
    let created_at: NaiveDateTime = row
        .try_get("created_at")
        .map_err(|_| crate::ApiError::Internal)?;
    let updated_at: NaiveDateTime = row
        .try_get("updated_at")
        .map_err(|_| crate::ApiError::Internal)?;
    let changes = json!({"name": saved_name, "description": saved_description});
    sqlx::query(
        r#"INSERT INTO audit_events(
             occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,
             entity_id,entity_label_snapshot,outcome,changes_json,source_client,request_id,created_at
           ) VALUES(CURRENT_TIMESTAMP,$1,'user',$2,
             (SELECT name FROM "user" WHERE id=$2),'task.board_created','task_board',$3,$4,
             'success',$5,'web',$6,CURRENT_TIMESTAMP)"#,
    )
    .bind(actor.company_id)
    .bind(&actor.user_id)
    .bind(id.to_string())
    .bind(&saved_name)
    .bind(changes.to_string())
    .bind(headers.get("x-request-id").and_then(|value| value.to_str().ok()))
    .execute(&mut *tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?;
    tx.commit().await.map_err(|_| crate::ApiError::Internal)?;

    Ok((
        StatusCode::CREATED,
        Json(json!({
            "id": id,
            "name": saved_name,
            "description": saved_description,
            "created_at": created_at,
            "updated_at": updated_at,
        })),
    ))
}

async fn create_task(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Json(payload): Json<TaskCreate>,
) -> Result<(axum::http::StatusCode, Json<Value>), crate::ApiError> {
    let actor = actor_context(&headers, &state).await?;
    let title = payload.title.trim();
    if title.is_empty() || title.len() > 255 {
        return Err(bad_request("title must contain 1 to 255 characters"));
    }
    let scope = payload.visibility_scope.as_deref().unwrap_or("general");
    if !["general", "team", "personal", "private"].contains(&scope) {
        return Err(bad_request("Invalid task visibility scope"));
    }
    let owner_id = if matches!(scope, "personal" | "private") {
        if payload
            .owner_id
            .as_deref()
            .is_some_and(|owner| owner != actor.user_id)
        {
            return Err(crate::ApiError::Forbidden);
        }
        Some(actor.user_id.as_str())
    } else {
        payload.owner_id.as_deref()
    };
    if scope == "team" && payload.team_id.is_none() {
        return Err(bad_request("team_id is required for team-visible tasks"));
    }
    if payload
        .start_date
        .zip(payload.due_date)
        .is_some_and(|(start, due)| start > due)
    {
        return Err(bad_request("start_date cannot be after due_date"));
    }
    let target = match scope {
        "personal" | "private" => "own",
        "team" => "team",
        _ => "company",
    };
    if !has_capability(
        &state,
        &actor,
        "tasks.create",
        target,
        payload.team_id.as_deref(),
    )
    .await?
    {
        return Err(crate::ApiError::Forbidden);
    }
    let status = payload.status.as_deref().unwrap_or("todo");
    if !STATUSES.contains(&status) {
        return Err(bad_request("Invalid task status"));
    }
    let priority = payload.priority.as_deref().unwrap_or("medium");
    if !["low", "medium", "high", "urgent"].contains(&priority) {
        return Err(bad_request("Invalid task priority"));
    }
    let assignees = payload.assignees.unwrap_or_default();
    if !only_self_or_unassigned(&assignees, &actor.user_id)
        && !has_capability(
            &state,
            &actor,
            "tasks.assign",
            target,
            payload.team_id.as_deref(),
        )
        .await?
    {
        return Err(crate::ApiError::Forbidden);
    }
    let tags = normalize_strings(payload.tags.unwrap_or_default());
    let subtasks = payload.subtasks.unwrap_or_default();
    if let Some(board_id) = payload.board_id {
        let exists: bool = sqlx::query_scalar(
            "SELECT EXISTS(SELECT 1 FROM task_boards WHERE id=$1 AND company_id=$2)",
        )
        .bind(board_id)
        .bind(actor.company_id)
        .fetch_one(&state.db)
        .await
        .map_err(|_| crate::ApiError::Internal)?;
        if !exists {
            return Err(bad_request("Board not found in the active company"));
        }
    }
    if let Some(responsibility_id) = payload.responsibility_id {
        let valid: bool = sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM operational_responsibilities WHERE id=$1 AND company_id=$2 AND is_active AND (team_id IS NULL OR team_id::text=COALESCE($3,'')))")
            .bind(responsibility_id).bind(actor.company_id).bind(payload.team_id.as_deref())
            .fetch_one(&state.db).await.map_err(|_| crate::ApiError::Internal)?;
        if !valid {
            return Err(bad_request(
                "Responsibility not found in the active company or team",
            ));
        }
    }
    let mut tx = state
        .db
        .begin()
        .await
        .map_err(|_| crate::ApiError::Internal)?;
    let row = sqlx::query(
        r#"INSERT INTO tasks (company_id,title,board_id,description,status,priority,approval_state,start_date,due_date,project,
             visibility_scope,owner_id,team_id,responsibility_id,tags,assignees,subtasks,requires_evidence,
             waiting_third_party_since,version,created_at,updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,'not_required',$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,($17 OR $5='waiting_third_party'),CASE WHEN $5='waiting_third_party' THEN CURRENT_TIMESTAMP ELSE NULL END,1,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)
           RETURNING *"#,
    )
    .bind(actor.company_id).bind(title).bind(payload.board_id).bind(payload.description).bind(status).bind(priority)
    .bind(payload.start_date).bind(payload.due_date).bind(payload.project).bind(scope).bind(owner_id)
    .bind(payload.team_id).bind(payload.responsibility_id).bind(serde_json::to_string(&tags).unwrap_or_default())
    .bind(serde_json::to_string(&assignees).unwrap_or_default()).bind(serde_json::to_string(&subtasks).unwrap_or_default())
    .bind(payload.requires_evidence.unwrap_or(false)).fetch_one(&mut *tx).await.map_err(|_| crate::ApiError::Internal)?;
    let task_id: i32 = row.try_get("id").map_err(|_| crate::ApiError::Internal)?;
    sqlx::query(r#"INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,metadata_json,source_client,request_id,created_at) VALUES(CURRENT_TIMESTAMP,$1,'user',$2,(SELECT name FROM "user" WHERE id=$2),'task.created','task',$3,$4,'success',$5,$6,'web',$7,CURRENT_TIMESTAMP)"#)
        .bind(actor.company_id).bind(&actor.user_id).bind(task_id.to_string()).bind(title)
        .bind(json!({"status":status,"priority":priority}).to_string())
        .bind(json!({"visibility_scope":scope}).to_string())
        .bind(headers.get("x-request-id").and_then(|v|v.to_str().ok()))
        .execute(&mut *tx).await.map_err(|_| crate::ApiError::Internal)?;
    tx.commit().await.map_err(|_| crate::ApiError::Internal)?;
    Ok((StatusCode::CREATED, Json(task_response(&row)?)))
}

async fn delete_task(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Path(task_id): Path<i32>,
) -> Result<axum::response::Response, crate::ApiError> {
    let actor = actor_context(&headers, &state).await?;
    let current =
        sqlx::query("SELECT * FROM tasks WHERE id=$1 AND company_id=$2 AND archived_at IS NULL")
            .bind(task_id)
            .bind(actor.company_id)
            .fetch_optional(&state.db)
            .await
            .map_err(|_| crate::ApiError::Internal)?;
    let Some(current) = current else {
        return Ok((
            StatusCode::NOT_FOUND,
            Json(json!({"detail":"Task not found"})),
        )
            .into_response());
    };
    if !task_visible(&current, &actor.user_id)? {
        return Ok((
            StatusCode::NOT_FOUND,
            Json(json!({"detail":"Task not found"})),
        )
            .into_response());
    }
    let scope: String = current
        .try_get("visibility_scope")
        .map_err(|_| crate::ApiError::Internal)?;
    let team: Option<String> = current
        .try_get("team_id")
        .map_err(|_| crate::ApiError::Internal)?;
    let owner: Option<String> = current
        .try_get("owner_id")
        .map_err(|_| crate::ApiError::Internal)?;
    let allowed = if matches!(scope.as_str(), "personal" | "private") {
        owner.as_deref() == Some(&actor.user_id)
    } else {
        has_capability(
            &state,
            &actor,
            "tasks.edit",
            if scope == "team" { "team" } else { "company" },
            team.as_deref(),
        )
        .await?
    };
    if !allowed {
        return Err(crate::ApiError::Forbidden);
    }
    if locked_by_other(&current, &actor.user_id)? {
        return Ok(task_locked());
    }
    let title: String = current
        .try_get("title")
        .map_err(|_| crate::ApiError::Internal)?;
    let status: String = current
        .try_get("status")
        .map_err(|_| crate::ApiError::Internal)?;
    let priority: String = current
        .try_get("priority")
        .map_err(|_| crate::ApiError::Internal)?;
    let mut tx = state
        .db
        .begin()
        .await
        .map_err(|_| crate::ApiError::Internal)?;
    let archived = sqlx::query(
        "UPDATE tasks SET archived_at=CURRENT_TIMESTAMP,archived_by=$3,
            archive_reason='Tarefa arquivada pelo usuário.',version=version+1,updated_at=CURRENT_TIMESTAMP
         WHERE id=$1 AND company_id=$2 AND archived_at IS NULL
           AND (edit_lock_user_id IS NULL OR edit_lock_user_id=$3 OR edit_lock_at IS NULL
                OR edit_lock_at<=timezone('UTC', CURRENT_TIMESTAMP) - INTERVAL '15 minutes')",
    )
        .bind(task_id).bind(actor.company_id).bind(&actor.user_id).execute(&mut *tx).await.map_err(|_| crate::ApiError::Internal)?;
    if archived.rows_affected() == 0 {
        return Ok(StatusCode::CONFLICT.into_response());
    }
    sqlx::query(r#"INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,source_client,request_id,created_at) VALUES(CURRENT_TIMESTAMP,$1,'user',$2,(SELECT name FROM "user" WHERE id=$2),'task.archived','task',$3,$4,'success',$5,'web',$6,CURRENT_TIMESTAMP)"#)
        .bind(actor.company_id).bind(&actor.user_id).bind(task_id.to_string()).bind(&title)
        .bind(json!({"status":status,"priority":priority}).to_string())
        .bind(headers.get("x-request-id").and_then(|v|v.to_str().ok()))
        .execute(&mut *tx).await.map_err(|_| crate::ApiError::Internal)?;
    tx.commit().await.map_err(|_| crate::ApiError::Internal)?;
    Ok(StatusCode::NO_CONTENT.into_response())
}

async fn update_task(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Path(task_id): Path<i32>,
    Json(payload): Json<TaskUpdate>,
) -> Result<axum::response::Response, crate::ApiError> {
    let actor = actor_context(&headers, &state).await?;
    let current =
        sqlx::query("SELECT * FROM tasks WHERE id=$1 AND company_id=$2 AND archived_at IS NULL")
            .bind(task_id)
            .bind(actor.company_id)
            .fetch_optional(&state.db)
            .await
            .map_err(|_| crate::ApiError::Internal)?
            .ok_or(crate::ApiError::Forbidden)?;
    if !task_visible(&current, &actor.user_id)? {
        return Err(crate::ApiError::Forbidden);
    }
    let current_version: i32 = current
        .try_get("version")
        .map_err(|_| crate::ApiError::Internal)?;
    if payload
        .expected_version
        .is_some_and(|version| version != current_version)
    {
        return Ok((
            StatusCode::CONFLICT,
            Json(json!({"detail":"task version conflict; reload before saving"})),
        )
            .into_response());
    }
    let scope = payload.visibility_scope.as_deref().unwrap_or(
        current
            .try_get::<&str, _>("visibility_scope")
            .map_err(|_| crate::ApiError::Internal)?,
    );
    if !["general", "team", "personal", "private"].contains(&scope) {
        return Err(bad_request("Invalid task visibility scope"));
    }
    let team_id = payload.team_id.as_deref().or(current
        .try_get::<Option<&str>, _>("team_id")
        .map_err(|_| crate::ApiError::Internal)?);
    let target = match scope {
        "personal" | "private" => "own",
        "team" => "team",
        _ => "company",
    };
    let current_scope: &str = current
        .try_get("visibility_scope")
        .map_err(|_| crate::ApiError::Internal)?;
    let current_owner: Option<&str> = current
        .try_get("owner_id")
        .map_err(|_| crate::ApiError::Internal)?;
    let allowed = if matches!(current_scope, "personal" | "private")
        && current_owner == Some(actor.user_id.as_str())
    {
        true
    } else if matches!(scope, "personal" | "private") {
        let owner = payload.owner_id.as_deref().or(current
            .try_get::<Option<&str>, _>("owner_id")
            .map_err(|_| crate::ApiError::Internal)?);
        if owner != Some(actor.user_id.as_str()) {
            false
        } else {
            owner == Some(actor.user_id.as_str())
        }
    } else {
        has_capability(&state, &actor, "tasks.edit", target, team_id).await?
    };
    if !allowed {
        return Err(crate::ApiError::Forbidden);
    }
    if locked_by_other(&current, &actor.user_id)? {
        return Ok(task_locked());
    }
    let old_status: &str = current
        .try_get("status")
        .map_err(|_| crate::ApiError::Internal)?;
    if let Some(new_status) = payload.status.as_deref() {
        if !STATUSES.contains(&new_status) {
            return Err(bad_request("Invalid task status"));
        }
        if !valid_transition(old_status, new_status) {
            return Err(bad_request("Invalid task status transition"));
        }
    }
    if payload
        .title
        .as_deref()
        .is_some_and(|title| title.trim().is_empty() || title.trim().len() > 255)
    {
        return Err(bad_request("title must contain 1 to 255 characters"));
    }
    if payload
        .start_date
        .zip(payload.due_date)
        .is_some_and(|(start, due)| start > due)
    {
        return Err(bad_request("start_date cannot be after due_date"));
    }
    if let Some(assignees) = &payload.assignees {
        if !only_self_or_unassigned(assignees, &actor.user_id)
            && !has_capability(&state, &actor, "tasks.assign", target, team_id).await?
        {
            return Err(crate::ApiError::Forbidden);
        }
    }
    let tags = payload
        .tags
        .map(normalize_strings)
        .map(|v| serde_json::to_string(&v).unwrap_or_default());
    let assignees = payload
        .assignees
        .map(|v| serde_json::to_string(&v).unwrap_or_default());
    let subtasks = payload
        .subtasks
        .map(|v| serde_json::to_string(&v).unwrap_or_default());
    if let Some(board_id) = payload.board_id {
        let exists: bool = sqlx::query_scalar(
            "SELECT EXISTS(SELECT 1 FROM task_boards WHERE id=$1 AND company_id=$2)",
        )
        .bind(board_id)
        .bind(actor.company_id)
        .fetch_one(&state.db)
        .await
        .map_err(|_| crate::ApiError::Internal)?;
        if !exists {
            return Err(bad_request("Board not found in the active company"));
        }
    }
    let next_team = payload.team_id.as_deref().or(team_id);
    if let Some(responsibility_id) = payload.responsibility_id {
        let valid: bool = sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM operational_responsibilities WHERE id=$1 AND company_id=$2 AND is_active AND (team_id IS NULL OR team_id::text=COALESCE($3,'')))")
            .bind(responsibility_id).bind(actor.company_id).bind(next_team)
            .fetch_one(&state.db).await.map_err(|_| crate::ApiError::Internal)?;
        if !valid {
            return Err(bad_request(
                "Responsibility not found in the active company or team",
            ));
        }
    }
    let mut tx = state
        .db
        .begin()
        .await
        .map_err(|_| crate::ApiError::Internal)?;
    if payload.status.as_deref() == Some("done") && old_status != "done" {
        if let Some(message) =
            completion_conflict(&mut tx, actor.company_id, task_id, current_version).await?
        {
            return Ok((StatusCode::CONFLICT, Json(json!({"detail":message}))).into_response());
        }
    }
    let result = sqlx::query(
        r#"UPDATE tasks SET
             title=COALESCE($3,title), board_id=COALESCE($4,board_id), description=COALESCE($5,description),
             status=COALESCE($6,status), priority=COALESCE($7,priority), start_date=COALESCE($8,start_date),
             due_date=COALESCE($9,due_date), project=COALESCE($10,project), visibility_scope=$11,
             owner_id=COALESCE($12,owner_id), team_id=COALESCE($13,team_id), responsibility_id=COALESCE($14,responsibility_id),
             tags=COALESCE($15,tags), assignees=COALESCE($16,assignees), subtasks=COALESCE($17,subtasks),
             requires_evidence=CASE WHEN $6='waiting_third_party' THEN TRUE ELSE COALESCE($18,requires_evidence) END,
             waiting_third_party_since=CASE WHEN $6='waiting_third_party' AND status<>'waiting_third_party' THEN CURRENT_TIMESTAMP WHEN $6 IS NOT NULL AND $6<>'waiting_third_party' THEN NULL ELSE waiting_third_party_since END,
             blocked_from_status=CASE WHEN $6='blocked' AND status<>'blocked' THEN status WHEN $6 IS NOT NULL AND $6<>'blocked' THEN NULL ELSE blocked_from_status END,
             blocked_at=CASE WHEN $6='blocked' AND status<>'blocked' THEN CURRENT_TIMESTAMP WHEN $6 IS NOT NULL AND $6<>'blocked' THEN NULL ELSE blocked_at END,
             blocked_by=CASE WHEN $6='blocked' AND status<>'blocked' THEN $20 WHEN $6 IS NOT NULL AND $6<>'blocked' THEN NULL ELSE blocked_by END,
             blocked_reason=CASE WHEN $6='blocked' AND status<>'blocked' THEN 'Bloqueio registrado pela alteração de estado.' WHEN $6 IS NOT NULL AND $6<>'blocked' THEN NULL ELSE blocked_reason END,
             completed_at=CASE WHEN $6='done' THEN COALESCE(completed_at,CURRENT_TIMESTAMP) WHEN $6 IS NOT NULL THEN NULL ELSE completed_at END,
             version=version+1,updated_at=CURRENT_TIMESTAMP,
             edit_lock_user_id=$20,edit_lock_at=timezone('UTC', CURRENT_TIMESTAMP)
           WHERE id=$1 AND company_id=$2 AND archived_at IS NULL AND version=$19
             AND (edit_lock_user_id IS NULL OR edit_lock_user_id=$20 OR edit_lock_at IS NULL
                  OR edit_lock_at<=timezone('UTC', CURRENT_TIMESTAMP) - INTERVAL '15 minutes')
           RETURNING *"#,
    )
    .bind(task_id).bind(actor.company_id).bind(payload.title.as_deref().map(str::trim)).bind(payload.board_id)
    .bind(payload.description).bind(payload.status).bind(payload.priority).bind(payload.start_date).bind(payload.due_date)
    .bind(payload.project).bind(scope).bind(payload.owner_id).bind(payload.team_id).bind(payload.responsibility_id)
    .bind(tags).bind(assignees).bind(subtasks).bind(payload.requires_evidence).bind(current_version).bind(&actor.user_id)
    .fetch_optional(&mut *tx).await.map_err(|_| crate::ApiError::Internal)?;
    let Some(row) = result else {
        return Ok((
            StatusCode::CONFLICT,
            Json(json!({"detail":"task version conflict; reload before saving"})),
        )
            .into_response());
    };
    let saved_title: String = row
        .try_get("title")
        .map_err(|_| crate::ApiError::Internal)?;
    let saved_status: String = row
        .try_get("status")
        .map_err(|_| crate::ApiError::Internal)?;
    let saved_priority: String = row
        .try_get("priority")
        .map_err(|_| crate::ApiError::Internal)?;
    sqlx::query(r#"INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,source_client,request_id,created_at) VALUES(CURRENT_TIMESTAMP,$1,'user',$2,(SELECT name FROM "user" WHERE id=$2),'task.updated','task',$3,$4,'success',$5,'web',$6,CURRENT_TIMESTAMP)"#)
        .bind(actor.company_id).bind(&actor.user_id).bind(task_id.to_string()).bind(&saved_title)
        .bind(json!({"status":saved_status,"priority":saved_priority}).to_string())
        .bind(headers.get("x-request-id").and_then(|v|v.to_str().ok()))
        .execute(&mut *tx).await.map_err(|_| crate::ApiError::Internal)?;
    tx.commit().await.map_err(|_| crate::ApiError::Internal)?;
    Ok((StatusCode::OK, Json(task_response(&row)?)).into_response())
}

async fn completion_conflict(
    tx: &mut Transaction<'_, Postgres>,
    company_id: i64,
    task_id: i32,
    version: i32,
) -> Result<Option<&'static str>, crate::ApiError> {
    // Checklist and dependency writes also acquire the task row before updating it.
    let task = sqlx::query(
        r#"SELECT requires_evidence, evidence_text, evidence_url, evidence_protocol, subtasks
           FROM tasks WHERE company_id=$1 AND id=$2 AND version=$3 AND archived_at IS NULL
           FOR UPDATE"#,
    )
    .bind(company_id)
    .bind(task_id)
    .bind(version)
    .fetch_optional(&mut **tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?;
    let Some(task) = task else {
        return Ok(Some("task version conflict; reload before saving"));
    };
    let requires_evidence: bool = task
        .try_get("requires_evidence")
        .map_err(|_| crate::ApiError::Internal)?;
    if requires_evidence {
        let mut has_evidence = false;
        for field in ["evidence_text", "evidence_url", "evidence_protocol"] {
            let value: Option<&str> = task.try_get(field).map_err(|_| crate::ApiError::Internal)?;
            has_evidence |= value.is_some_and(|text| !text.trim().is_empty());
        }
        if !has_evidence {
            return Ok(Some("Esta atividade externa requer registro de evidência (comentário, link ou protocolo) antes da conclusão."));
        }
    }
    let (checklist_mirror, pending, blocked) = sqlx::query_as::<_, (Value, bool, bool)>(
        r#"WITH criteria AS (
               SELECT id,title,position,required,completed FROM task_checklist_items
               WHERE company_id=$1 AND task_id=$2
           )
           SELECT COALESCE((SELECT jsonb_agg(jsonb_build_object(
                       'id',id::text,'title',title,'completed',completed) ORDER BY position,id)
                       FROM criteria),'[]'::jsonb),
                  EXISTS (SELECT 1 FROM criteria WHERE required AND NOT completed),
                  EXISTS (SELECT 1 FROM task_dependencies d JOIN tasks prerequisite
                      ON prerequisite.company_id=d.company_id AND prerequisite.id=d.depends_on_task_id
                      WHERE d.company_id=$1 AND d.task_id=$2
                        AND prerequisite.archived_at IS NULL AND prerequisite.status<>'done')"#,
    )
    .bind(company_id)
    .bind(task_id)
    .fetch_one(&mut **tx)
    .await
    .map_err(|_| crate::ApiError::Internal)?;
    let subtasks = json_field(
        task.try_get("subtasks")
            .map_err(|_| crate::ApiError::Internal)?,
    );
    let legacy_pending = subtasks.as_array().is_some_and(|items| {
        let mirrored = checklist_mirror
            .as_array()
            .map(Vec::as_slice)
            .unwrap_or(&[]);
        items.iter().any(|item| {
            item["title"]
                .as_str()
                .is_some_and(|title| !title.trim().is_empty())
                && item["completed"].as_bool() != Some(true)
                && !mirrored.contains(item)
        })
    });
    if pending || legacy_pending {
        return Ok(Some(
            "Verifique todos os itens obrigatórios do checklist antes de concluir.",
        ));
    }
    if blocked {
        return Ok(Some(
            "Conclua as tarefas predecessoras antes de concluir esta entrega.",
        ));
    }
    if subtasks == checklist_mirror && subtasks.as_array().is_some_and(|items| !items.is_empty()) {
        sqlx::query("UPDATE tasks SET subtasks='[]' WHERE company_id=$1 AND id=$2")
            .bind(company_id)
            .bind(task_id)
            .execute(&mut **tx)
            .await
            .map_err(|_| crate::ApiError::Internal)?;
    }
    Ok(None)
}

fn locked_by_other(task: &sqlx::postgres::PgRow, actor_id: &str) -> Result<bool, crate::ApiError> {
    let owner: Option<&str> = task
        .try_get("edit_lock_user_id")
        .map_err(|_| crate::ApiError::Internal)?;
    let locked_at: Option<NaiveDateTime> = task
        .try_get("edit_lock_at")
        .map_err(|_| crate::ApiError::Internal)?;
    Ok(owner.is_some_and(|owner| owner != actor_id)
        && locked_at.is_some_and(|time| {
            chrono::Utc::now().naive_utc() - time < chrono::Duration::minutes(15)
        }))
}

fn task_locked() -> axum::response::Response {
    (
        StatusCode::LOCKED,
        Json(json!({"detail":"Task is locked by another user"})),
    )
        .into_response()
}

fn only_self_or_unassigned(items: &[Value], actor_id: &str) -> bool {
    items.iter().all(|item| {
        item.get("id")
            .and_then(Value::as_str)
            .is_none_or(|id| id == actor_id)
    })
}

fn normalize_strings(values: Vec<String>) -> Vec<String> {
    let mut seen = HashSet::new();
    values
        .into_iter()
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty() && seen.insert(v.to_lowercase()))
        .collect()
}

fn valid_transition(current: &str, next: &str) -> bool {
    if current == next {
        return true;
    }
    let allowed: &[&str] = match current {
        "backlog" => &[
            "inbox",
            "planned",
            "todo",
            "in_progress",
            "waiting_third_party",
            "blocked",
            "canceled",
        ],
        "inbox" => &[
            "backlog",
            "planned",
            "todo",
            "in_progress",
            "waiting_third_party",
            "blocked",
            "canceled",
        ],
        "planned" => &[
            "backlog",
            "inbox",
            "todo",
            "in_progress",
            "waiting_third_party",
            "blocked",
            "canceled",
        ],
        "todo" => &[
            "backlog",
            "planned",
            "in_progress",
            "waiting_third_party",
            "review",
            "done",
            "blocked",
            "canceled",
        ],
        "in_progress" => &[
            "todo",
            "waiting_third_party",
            "review",
            "done",
            "blocked",
            "canceled",
        ],
        "waiting_third_party" => &[
            "todo",
            "in_progress",
            "review",
            "done",
            "blocked",
            "canceled",
        ],
        "review" => &[
            "todo",
            "in_progress",
            "waiting_third_party",
            "done",
            "blocked",
            "canceled",
        ],
        "blocked" => &[
            "todo",
            "in_progress",
            "waiting_third_party",
            "review",
            "canceled",
        ],
        "done" => &[
            "todo",
            "in_progress",
            "waiting_third_party",
            "review",
            "canceled",
        ],
        "canceled" => &["backlog", "todo"],
        _ => &[],
    };
    allowed.contains(&next)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn task_state_contract_matches_python_transitions() {
        assert!(valid_transition("todo", "in_progress"));
        assert!(!valid_transition("blocked", "done"));
        assert!(valid_transition("done", "todo"));
        assert_eq!(STATUSES.len(), 10);
    }

    #[test]
    fn json_assignees_cannot_target_another_user_without_assignment_grant() {
        assert!(only_self_or_unassigned(
            &json!([{"id":"u1"}]).as_array().unwrap().to_vec(),
            "u1"
        ));
        assert!(!only_self_or_unassigned(
            &json!([{"id":"u2"}]).as_array().unwrap().to_vec(),
            "u1"
        ));
    }
}
