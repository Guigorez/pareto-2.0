use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use chrono::{NaiveDate, NaiveDateTime};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::{Postgres, Row, Transaction};
use std::{collections::HashSet, sync::Arc};

use crate::{
    domains::work::{has_capability, task_response, task_visible, ActorContext},
    AppState,
};

const MAX_LIST_ROWS: i64 = 100;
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
type ApiResult = Result<Response, Response>;

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/bot-query/tasks", get(list_tasks).post(create_task))
        .route(
            "/api/v1/bot-query/tasks/:task_id",
            axum::routing::patch(update_task),
        )
        .route(
            "/api/v1/bot-query/tasks/:task_id/evidence-review",
            post(evidence_review),
        )
}

#[derive(Deserialize)]
struct TaskFilters {
    status: Option<String>,
    priority: Option<String>,
    due_date: Option<NaiveDate>,
    scope: Option<String>,
    team_id: Option<String>,
    limit: Option<i64>,
    include_checklist: Option<bool>,
}
#[derive(Deserialize)]
struct TaskCreate {
    title: String,
    description: Option<String>,
    status: Option<String>,
    priority: Option<String>,
    due_date: Option<NaiveDate>,
    project: Option<String>,
    visibility_scope: Option<String>,
    team_id: Option<String>,
    tags: Option<Vec<String>>,
    assignee_ids: Option<Vec<String>>,
    checklist_items: Option<Vec<String>>,
    requires_evidence: Option<bool>,
    submit_for_approval: Option<bool>,
}
#[derive(Deserialize, Default)]
struct TaskUpdate {
    title: Option<String>,
    description: Option<String>,
    status: Option<String>,
    priority: Option<String>,
    due_date: Option<NaiveDate>,
    tags: Option<Vec<String>>,
    assignee_ids: Option<Vec<String>>,
    comment: Option<String>,
    expected_version: Option<i32>,
}
#[derive(Deserialize, Default)]
struct EvidenceReview {
    evidence_text: Option<String>,
    evidence_url: Option<String>,
    evidence_protocol: Option<String>,
    submit_for_review: Option<bool>,
}

fn fail(status: StatusCode, message: impl Into<String>) -> Response {
    (status, Json(json!({"detail": message.into()}))).into_response()
}
fn internal() -> Response {
    fail(StatusCode::INTERNAL_SERVER_ERROR, "internal server error")
}
fn db<T>(result: Result<T, sqlx::Error>) -> Result<T, Response> {
    result.map_err(|error| {
        tracing::error!(%error, "Bot task request failed");
        internal()
    })
}
fn api<T>(result: Result<T, crate::ApiError>) -> Result<T, Response> {
    result.map_err(IntoResponse::into_response)
}

async fn bot_actor(
    headers: &HeaderMap,
    state: &AppState,
    method: &str,
) -> Result<ActorContext, Response> {
    let company_id = api(crate::authorized_company_for_bot_query(headers, state, method).await)?;
    let (subject, _) = api(crate::authenticate_bot_query(headers, state, method).await)?;
    let user_id = api(crate::resolve_user_id(state, &subject).await)?;
    Ok(ActorContext {
        user_id,
        company_id,
        is_superuser: false,
    })
}

fn target(scope: &str) -> &'static str {
    match scope {
        "personal" | "private" => "own",
        "team" => "team",
        _ => "company",
    }
}
async fn can_edit(
    state: &AppState,
    actor: &ActorContext,
    row: &sqlx::postgres::PgRow,
) -> Result<bool, Response> {
    let scope: String = db(row.try_get("visibility_scope"))?;
    let owner: Option<String> = db(row.try_get("owner_id"))?;
    if matches!(scope.as_str(), "personal" | "private") {
        return Ok(owner.as_deref() == Some(&actor.user_id));
    }
    let team: Option<String> = db(row.try_get("team_id"))?;
    api(has_capability(state, actor, "tasks.edit", target(&scope), team.as_deref()).await)
}
async fn write_audit(
    tx: &mut Transaction<'_, Postgres>,
    actor: &ActorContext,
    headers: &HeaderMap,
    task_id: i32,
    title: &str,
    action: &str,
    changes: Value,
) -> Result<(), Response> {
    db(sqlx::query(r#"INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,source_client,request_id,created_at) VALUES(CURRENT_TIMESTAMP,$1,'agent',$2,(SELECT name FROM "user" WHERE id=$2),$3,'task',$4,$5,'success',$6,'mcp',$7,CURRENT_TIMESTAMP)"#)
        .bind(actor.company_id).bind(&actor.user_id).bind(action).bind(task_id.to_string()).bind(title)
        .bind(changes.to_string()).bind(headers.get("x-request-id").and_then(|v|v.to_str().ok()))
        .execute(&mut **tx).await)?;
    Ok(())
}
async fn activity(
    tx: &mut Transaction<'_, Postgres>,
    actor: &ActorContext,
    task_id: i32,
    kind: &str,
    payload: Value,
) -> Result<(), Response> {
    db(sqlx::query("INSERT INTO task_activity(company_id,task_id,actor_id,event_type,source_client,payload,created_at) VALUES($1,$2,$3,$4,'mcp',$5,CURRENT_TIMESTAMP)")
        .bind(actor.company_id).bind(task_id).bind(&actor.user_id).bind(kind).bind(payload.to_string())
        .execute(&mut **tx).await)?;
    Ok(())
}
fn normalize(values: Vec<String>) -> Vec<String> {
    let mut seen = HashSet::new();
    values
        .into_iter()
        .map(|v| v.trim().to_owned())
        .filter(|v| !v.is_empty() && seen.insert(v.to_lowercase()))
        .collect()
}
fn only_self_assigned(items: &[Value], actor_id: &str) -> bool {
    items.iter().all(|item| {
        item.get("id")
            .and_then(Value::as_str)
            .is_none_or(|id| id == actor_id)
    })
}
fn list_visible(row: &sqlx::postgres::PgRow, actor: &ActorContext) -> Result<bool, Response> {
    let scope: String = db(row.try_get("visibility_scope"))?;
    let owner: Option<String> = db(row.try_get("owner_id"))?;
    // The async capability check is performed by the caller; this only hides user-private rows.
    Ok(!matches!(scope.as_str(), "personal" | "private")
        || owner.as_deref() == Some(&actor.user_id))
}

async fn list_tasks(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(filters): Query<TaskFilters>,
) -> ApiResult {
    let actor = bot_actor(&headers, &state, "GET").await?;
    if let Some(scope) = filters.scope.as_deref() {
        if !["general", "team", "personal", "private"].contains(&scope) {
            return Err(fail(
                StatusCode::BAD_REQUEST,
                "Invalid task visibility scope",
            ));
        }
    }
    if filters
        .status
        .as_deref()
        .is_some_and(|s| !STATUSES.contains(&s))
    {
        return Err(fail(StatusCode::BAD_REQUEST, "Invalid task status"));
    }
    let limit = filters.limit.unwrap_or(50).clamp(1, MAX_LIST_ROWS) as usize;
    let rows = db(sqlx::query("SELECT * FROM tasks WHERE company_id=$1 AND archived_at IS NULL AND ($2::text IS NULL OR status=$2) AND ($3::date IS NULL OR due_date=$3) AND ($4::text IS NULL OR visibility_scope=$4) AND ($5::text IS NULL OR team_id::text=$5) ORDER BY created_at DESC")
        .bind(actor.company_id).bind(filters.status.as_deref()).bind(filters.due_date).bind(filters.scope.as_deref()).bind(filters.team_id.as_deref()).fetch_all(&state.db).await)?;
    let mut visible = Vec::new();
    for row in rows {
        if !list_visible(&row, &actor)? {
            continue;
        }
        let scope: String = db(row.try_get("visibility_scope"))?;
        let team: Option<String> = db(row.try_get("team_id"))?;
        let permitted = if matches!(scope.as_str(), "personal" | "private") {
            true
        } else {
            api(has_capability(
                &state,
                &actor,
                "tasks.view",
                target(&scope),
                team.as_deref(),
            )
            .await)?
        };
        if !permitted {
            continue;
        }
        if let Some(priority) = filters.priority.as_deref() {
            let row_priority: String = db(row.try_get("priority"))?;
            if !row_priority.eq_ignore_ascii_case(priority) {
                continue;
            }
        }
        visible.push(row);
    }
    let truncated = visible.len() > limit;
    let mut items = Vec::new();
    for row in visible.into_iter().take(limit) {
        let mut item = api(task_response(&row))?;
        if filters.include_checklist.unwrap_or(false) {
            let task_id: i32 = db(row.try_get("id"))?;
            let checklist = db(sqlx::query("SELECT id,title,position,required,completed,completed_by,completed_at FROM task_checklist_items WHERE company_id=$1 AND task_id=$2 ORDER BY position,id")
                .bind(actor.company_id).bind(task_id).fetch_all(&state.db).await)?;
            let check_items: Vec<Value> = checklist.into_iter().map(|r| Ok(json!({"id":db(r.try_get::<i32,_>("id"))?,"title":db(r.try_get::<String,_>("title"))?,"position":db(r.try_get::<i32,_>("position"))?,"required":db(r.try_get::<bool,_>("required"))?,"completed":db(r.try_get::<bool,_>("completed"))?,"completed_by":db(r.try_get::<Option<String>,_>("completed_by"))?,"completed_at":db(r.try_get::<Option<NaiveDateTime>,_>("completed_at"))?}))).collect::<Result<_,Response>>()?;
            if let Some(object) = item.as_object_mut() {
                object.insert("checklist".into(), json!(check_items));
            }
        }
        items.push(item);
    }
    Ok(Json(json!({"company_id":actor.company_id,"count":items.len(),"truncated":truncated,"tasks":items,"read_only":true})).into_response())
}

async fn resolve_assignees(
    state: &AppState,
    actor: &ActorContext,
    ids: &[String],
    team: Option<&str>,
) -> Result<Vec<Value>, Response> {
    let clean = normalize(ids.to_vec());
    if clean.is_empty() {
        return Ok(vec![]);
    }
    let rows = db(sqlx::query("WITH team_affiliations AS (SELECT m.user_id,m.team_id FROM organization_team_memberships m WHERE m.company_id=$1 AND m.is_active AND (m.starts_at IS NULL OR m.starts_at<=CURRENT_TIMESTAMP) AND (m.ends_at IS NULL OR m.ends_at>CURRENT_TIMESTAMP) UNION SELECT tm.user_id,tm.team_id FROM team_members tm JOIN team_companies tc ON tc.team_id=tm.team_id AND tc.company_id=$1) SELECT u.id,COALESCE(NULLIF(u.name,''),NULLIF(u.email,''),'Pessoa') AS name FROM \"user\" u WHERE u.id=ANY($2::text[]) AND (($3::text IS NULL AND EXISTS(SELECT 1 FROM user_companies uc WHERE uc.company_id=$1 AND uc.user_id=u.id)) OR EXISTS(SELECT 1 FROM team_affiliations a WHERE a.user_id=u.id AND a.team_id::text=$3)) ORDER BY lower(name),u.id")
        .bind(actor.company_id).bind(&clean).bind(team).fetch_all(&state.db).await)?;
    if rows.len() != clean.len() {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "One or more assignees are not available in this company or team",
        ));
    }
    rows.into_iter().map(|r| Ok(json!({"id":db(r.try_get::<String,_>("id"))?,"name":db(r.try_get::<String,_>("name"))?}))).collect()
}

async fn create_task(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(input): Json<TaskCreate>,
) -> ApiResult {
    let actor = bot_actor(&headers, &state, "POST").await?;
    let title = input.title.trim();
    if title.is_empty() || title.chars().count() > 255 {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "title must contain 1 to 255 characters",
        ));
    }
    if input
        .description
        .as_ref()
        .is_some_and(|v| v.chars().count() > 5000)
        || input
            .project
            .as_ref()
            .is_some_and(|v| v.chars().count() > 100)
    {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "Task field exceeds its maximum length",
        ));
    }
    if input.tags.as_ref().is_some_and(|v| v.len() > 20)
        || input.assignee_ids.as_ref().is_some_and(|v| v.len() > 20)
        || input.checklist_items.as_ref().is_some_and(|v| v.len() > 50)
    {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "Task list exceeds its maximum length",
        ));
    }
    let scope = input.visibility_scope.as_deref().unwrap_or("general");
    if !["general", "team", "personal", "private"].contains(&scope) {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "Invalid task visibility scope",
        ));
    }
    if scope == "team" && input.team_id.as_deref().is_none_or(str::is_empty) {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "team_id is required for team-visible tasks",
        ));
    }
    if input.team_id.as_ref().is_some_and(|v| v.len() > 64) {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "team_id must contain at most 64 characters",
        ));
    }
    let status = input.status.as_deref().unwrap_or("todo");
    let priority = input.priority.as_deref().unwrap_or("medium");
    if !STATUSES.contains(&status) {
        return Err(fail(StatusCode::BAD_REQUEST, "Invalid task status"));
    }
    if !["low", "medium", "high", "urgent"].contains(&priority) {
        return Err(fail(StatusCode::BAD_REQUEST, "Invalid task priority"));
    }
    let team = input.team_id.as_deref();
    if !api(has_capability(&state, &actor, "tasks.create", target(scope), team).await)? {
        return Err(fail(StatusCode::FORBIDDEN, "Forbidden"));
    }
    if input.submit_for_approval.unwrap_or(false)
        && !api(has_capability(&state, &actor, "tasks.edit", target(scope), team).await)?
    {
        return Err(fail(StatusCode::FORBIDDEN, "Forbidden"));
    }
    let assignees = resolve_assignees(
        &state,
        &actor,
        input.assignee_ids.as_deref().unwrap_or_default(),
        team,
    )
    .await?;
    if !only_self_assigned(&assignees, &actor.user_id)
        && !api(has_capability(&state, &actor, "tasks.assign", target(scope), team).await)?
    {
        return Err(fail(StatusCode::FORBIDDEN, "Forbidden"));
    }
    let tags = normalize(input.tags.unwrap_or_default());
    let subtasks: Vec<Value> = input.checklist_items.unwrap_or_default().into_iter().enumerate().filter_map(|(i,t)| { let t=t.trim().to_owned(); (!t.is_empty()).then(|| json!({"id":format!("step-{}-{}",i+1,actor.user_id),"title":t,"completed":false})) }).collect();
    let owner = matches!(scope, "personal" | "private").then_some(actor.user_id.as_str());
    let mut tx = db(state.db.begin().await)?;
    let row = db(sqlx::query("INSERT INTO tasks(company_id,title,description,status,priority,approval_state,due_date,project,visibility_scope,owner_id,team_id,tags,assignees,subtasks,requires_evidence,waiting_third_party_since,version,created_at,updated_at) VALUES($1,$2,$3,$4,$5,'not_required',$6,$7,$8,$9,$10,$11,$12,$13,($14 OR $4='waiting_third_party'),CASE WHEN $4='waiting_third_party' THEN CURRENT_TIMESTAMP ELSE NULL END,1,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) RETURNING *")
        .bind(actor.company_id).bind(title).bind(input.description).bind(status).bind(priority).bind(input.due_date).bind(input.project).bind(scope).bind(owner).bind(team)
        .bind(serde_json::to_string(&tags).unwrap_or_default()).bind(serde_json::to_string(&assignees).unwrap_or_default()).bind(serde_json::to_string(&subtasks).unwrap_or_default()).bind(input.requires_evidence.unwrap_or(false)).fetch_one(&mut *tx).await)?;
    let task_id: i32 = db(row.try_get("id"))?;
    let mut response_row = row;
    let mut submitted = false;
    if input.submit_for_approval.unwrap_or(false) {
        let approval = request_review(&mut tx, &actor, &headers, &response_row, task_id).await?;
        response_row = approval;
        submitted = true;
    }
    write_audit(&mut tx,&actor,&headers,task_id,title,"mcp.task.created",json!({"status":status,"priority":priority,"approval_state":db(response_row.try_get::<String,_>("approval_state"))?,"submit_for_approval":submitted})).await?;
    let task = api(task_response(&response_row))?;
    db(tx.commit().await)?;
    Ok((StatusCode::CREATED,Json(json!({"company_id":actor.company_id,"task":task,"submitted_for_approval":submitted,"read_only":false}))).into_response())
}

async fn request_review(
    tx: &mut Transaction<'_, Postgres>,
    actor: &ActorContext,
    headers: &HeaderMap,
    current: &sqlx::postgres::PgRow,
    task_id: i32,
) -> Result<sqlx::postgres::PgRow, Response> {
    let approval: String = db(current.try_get("approval_state"))?;
    if matches!(approval.as_str(), "pending" | "approved") {
        return Err(fail(
            StatusCode::CONFLICT,
            "A tarefa já está aguardando ou possui uma aprovação ativa.",
        ));
    }
    let version: i32 = db(current.try_get("version"))?;
    let snapshot = json!({"task_id":task_id,"title":db(current.try_get::<String,_>("title"))?,"description":db(current.try_get::<Option<String>,_>("description"))?,"status":db(current.try_get::<String,_>("status"))?,"priority":db(current.try_get::<String,_>("priority"))?,"due_date":db(current.try_get::<Option<NaiveDate>,_>("due_date"))?,"visibility_scope":db(current.try_get::<String,_>("visibility_scope"))?,"owner_id":db(current.try_get::<Option<String>,_>("owner_id"))?,"team_id":db(current.try_get::<Option<String>,_>("team_id"))?,"tags":db(current.try_get::<Option<String>,_>("tags"))?.and_then(|s|serde_json::from_str::<Value>(&s).ok()).unwrap_or_else(||json!([])),"assignees":db(current.try_get::<Option<String>,_>("assignees"))?.and_then(|s|serde_json::from_str::<Value>(&s).ok()).unwrap_or_else(||json!([])),"subtasks":db(current.try_get::<Option<String>,_>("subtasks"))?.and_then(|s|serde_json::from_str::<Value>(&s).ok()).unwrap_or_else(||json!([]))});
    let updated=db(sqlx::query("UPDATE tasks SET approval_state='pending',approval_requested_by=$3,approval_requested_at=CURRENT_TIMESTAMP,approval_decided_by=NULL,approval_decided_at=NULL,approval_reason=NULL,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=$1 AND company_id=$2 AND version=$4 RETURNING *").bind(task_id).bind(actor.company_id).bind(&actor.user_id).bind(version).fetch_optional(&mut **tx).await)?.ok_or_else(||fail(StatusCode::CONFLICT,"A tarefa mudou durante o envio. Atualize e tente novamente."))?;
    let next: i32 = db(updated.try_get("version"))?;
    let request_id:i32=db(sqlx::query_scalar("INSERT INTO task_approval_requests(company_id,task_id,submitted_task_version,state,requested_by,requested_at,snapshot,created_at,updated_at) VALUES($1,$2,$3,'pending',$4,CURRENT_TIMESTAMP,$5,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) RETURNING id").bind(actor.company_id).bind(task_id).bind(next).bind(&actor.user_id).bind(snapshot.to_string()).fetch_one(&mut **tx).await)?;
    activity(
        tx,
        actor,
        task_id,
        "task_review_requested",
        json!({"request_id":request_id,"task_version":next}),
    )
    .await?;
    write_audit(
        tx,
        actor,
        headers,
        task_id,
        &db(updated.try_get::<String, _>("title"))?,
        "task.review_requested",
        json!({"approval_state":"pending"}),
    )
    .await?;
    Ok(updated)
}

async fn update_task(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(task_id): Path<i32>,
    Json(input): Json<TaskUpdate>,
) -> ApiResult {
    let actor = bot_actor(&headers, &state, "PATCH").await?;
    if input
        .title
        .as_ref()
        .is_some_and(|v| v.trim().is_empty() || v.chars().count() > 255)
        || input
            .description
            .as_ref()
            .is_some_and(|v| v.chars().count() > 5000)
        || input
            .priority
            .as_ref()
            .is_some_and(|v| v.chars().count() > 32)
        || input
            .comment
            .as_ref()
            .is_some_and(|v| v.chars().count() > 2000)
        || input.tags.as_ref().is_some_and(|v| v.len() > 20)
        || input.assignee_ids.as_ref().is_some_and(|v| v.len() > 20)
        || input.expected_version.is_some_and(|v| v < 1)
    {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "Task update contains an invalid field",
        ));
    }
    if input
        .status
        .as_deref()
        .is_some_and(|v| !STATUSES.contains(&v))
    {
        return Err(fail(StatusCode::BAD_REQUEST, "Invalid task status"));
    }
    if input
        .priority
        .as_deref()
        .is_some_and(|v| !["low", "medium", "high", "urgent"].contains(&v))
    {
        return Err(fail(StatusCode::BAD_REQUEST, "Invalid task priority"));
    }
    if input.title.is_none()
        && input.description.is_none()
        && input.status.is_none()
        && input.priority.is_none()
        && input.due_date.is_none()
        && input.tags.is_none()
        && input.assignee_ids.is_none()
        && input.comment.as_deref().is_none_or(|v| v.trim().is_empty())
    {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "Nenhum campo de atualização fornecido.",
        ));
    }
    let mut tx = db(state.db.begin().await)?;
    let current = db(sqlx::query(
        "SELECT * FROM tasks WHERE id=$1 AND company_id=$2 AND archived_at IS NULL FOR UPDATE",
    )
    .bind(task_id)
    .bind(actor.company_id)
    .fetch_optional(&mut *tx)
    .await)?;
    let Some(current) = current else {
        return Err(fail(StatusCode::NOT_FOUND, "Tarefa não encontrada."));
    };
    if !api(task_visible(&current, &actor.user_id))? {
        return Err(fail(StatusCode::NOT_FOUND, "Tarefa não encontrada."));
    }
    if !can_edit(&state, &actor, &current).await? {
        return Err(fail(StatusCode::FORBIDDEN, "Forbidden"));
    }
    let approval: String = db(current.try_get("approval_state"))?;
    if approval == "pending" {
        return Err(fail(
            StatusCode::LOCKED,
            "A tarefa está em revisão e não pode ser alterada.",
        ));
    }
    if locked_by_other(&current, &actor.user_id)? {
        return Err(fail(StatusCode::LOCKED, "Task is locked by another user"));
    }
    let version: i32 = db(current.try_get("version"))?;
    if input.expected_version.is_some_and(|v| v != version) {
        return Err(fail(
            StatusCode::CONFLICT,
            "task version conflict; reload before saving",
        ));
    }
    let status_now: String = db(current.try_get("status"))?;
    if input
        .status
        .as_deref()
        .is_some_and(|next| !valid_transition(&status_now, next))
    {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "Invalid task status transition",
        ));
    }
    if input.status.as_deref() == Some("done") && status_now != "done" {
        if let Some(message) =
            completion_conflict(&mut tx, actor.company_id, task_id, version).await?
        {
            return Err(fail(StatusCode::CONFLICT, message));
        }
    }
    if input
        .assignee_ids
        .as_ref()
        .is_some_and(|ids| ids.iter().any(|id| id.trim() != actor.user_id))
    {
        let scope: String = db(current.try_get("visibility_scope"))?;
        let team: Option<String> = db(current.try_get("team_id"))?;
        if !api(has_capability(
            &state,
            &actor,
            "tasks.assign",
            target(&scope),
            team.as_deref(),
        )
        .await)?
        {
            return Err(fail(StatusCode::FORBIDDEN, "Forbidden"));
        }
    }
    let assignees = if let Some(ids) = input.assignee_ids.as_ref() {
        Some(
            serde_json::to_string(
                &resolve_assignees(
                    &state,
                    &actor,
                    ids,
                    db(current.try_get::<Option<String>, _>("team_id"))?.as_deref(),
                )
                .await?,
            )
            .unwrap_or_default(),
        )
    } else {
        None
    };
    let comment = input
        .comment
        .map(|v| v.trim().to_owned())
        .filter(|v| !v.is_empty());
    let description_supplied = input.description.is_some() || comment.is_some();
    let tags = input
        .tags
        .clone()
        .map(normalize)
        .map(|v| serde_json::to_string(&v).unwrap_or_default());
    let mut description = input
        .description
        .clone()
        .or(db(current.try_get("description"))?)
        .unwrap_or_default();
    if let Some(c) = comment.as_deref() {
        let stamp = chrono::Utc::now().format("%d/%m/%Y %H:%M");
        if !description.is_empty() {
            description.push('\n');
        }
        description.push_str(&format!("[Nota MCP {stamp}]: {c}"));
    }
    let changes = json!({"title":input.title,"description":if description_supplied {Some(description.clone())} else {None},"status":input.status,"priority":input.priority,"due_date":input.due_date,"tags":input.tags,"assignee_ids":input.assignee_ids,"expected_version":input.expected_version,"comment":comment});
    let row=db(sqlx::query("UPDATE tasks SET title=COALESCE($3,title),description=CASE WHEN $4 THEN $5 ELSE description END,status=COALESCE($6,status),priority=COALESCE($7,priority),due_date=COALESCE($8,due_date),tags=COALESCE($9,tags),assignees=COALESCE($10,assignees),requires_evidence=CASE WHEN $6='waiting_third_party' THEN TRUE ELSE requires_evidence END,waiting_third_party_since=CASE WHEN $6='waiting_third_party' AND status<>'waiting_third_party' THEN CURRENT_TIMESTAMP WHEN $6 IS NOT NULL AND $6<>'waiting_third_party' THEN NULL ELSE waiting_third_party_since END,blocked_from_status=CASE WHEN $6='blocked' AND status<>'blocked' THEN status WHEN $6 IS NOT NULL AND $6<>'blocked' THEN NULL ELSE blocked_from_status END,blocked_at=CASE WHEN $6='blocked' AND status<>'blocked' THEN CURRENT_TIMESTAMP WHEN $6 IS NOT NULL AND $6<>'blocked' THEN NULL ELSE blocked_at END,blocked_by=CASE WHEN $6='blocked' AND status<>'blocked' THEN $12 WHEN $6 IS NOT NULL AND $6<>'blocked' THEN NULL ELSE blocked_by END,blocked_reason=CASE WHEN $6='blocked' AND status<>'blocked' THEN 'Bloqueio registrado pela alteração de estado.' WHEN $6 IS NOT NULL AND $6<>'blocked' THEN NULL ELSE blocked_reason END,completed_at=CASE WHEN $6='done' THEN COALESCE(completed_at,CURRENT_TIMESTAMP) WHEN $6 IS NOT NULL THEN NULL ELSE completed_at END,edit_lock_user_id=$12,edit_lock_at=CURRENT_TIMESTAMP,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=$1 AND company_id=$2 AND version=$11 AND archived_at IS NULL AND (edit_lock_user_id IS NULL OR edit_lock_user_id=$12 OR edit_lock_at IS NULL OR edit_lock_at<=CURRENT_TIMESTAMP-INTERVAL '15 minutes') RETURNING *")
        .bind(task_id).bind(actor.company_id).bind(input.title.as_deref().map(str::trim)).bind(description_supplied).bind(description).bind(input.status.as_deref()).bind(input.priority.as_deref()).bind(input.due_date).bind(tags).bind(assignees).bind(version).bind(&actor.user_id).fetch_optional(&mut *tx).await)?.ok_or_else(||fail(StatusCode::CONFLICT,"task version conflict; reload before saving"))?;
    if let Some(c) = comment.as_deref() {
        activity(
            &mut tx,
            &actor,
            task_id,
            "task_comment_added",
            json!({"comment":c}),
        )
        .await?;
    }
    write_audit(
        &mut tx,
        &actor,
        &headers,
        task_id,
        &db(row.try_get::<String, _>("title"))?,
        "mcp.task.updated",
        changes,
    )
    .await?;
    let task = api(task_response(&row))?;
    db(tx.commit().await)?;
    Ok(Json(json!({"company_id":actor.company_id,"task":task,"read_only":false})).into_response())
}

fn valid_transition(current: &str, next: &str) -> bool {
    if current == next {
        return true;
    }
    let allowed: &[&str] = match current {
        "backlog" | "inbox" => &[
            "backlog",
            "inbox",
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
            "blocked",
            "done",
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

fn locked_by_other(row: &sqlx::postgres::PgRow, actor_id: &str) -> Result<bool, Response> {
    let owner: Option<String> = db(row.try_get("edit_lock_user_id"))?;
    let locked_at: Option<NaiveDateTime> = db(row.try_get("edit_lock_at"))?;
    Ok(owner.as_deref().is_some_and(|value| value != actor_id)
        && locked_at
            .is_some_and(|at| chrono::Utc::now().naive_utc() - at < chrono::Duration::minutes(15)))
}

async fn completion_conflict(
    tx: &mut Transaction<'_, Postgres>,
    company: i64,
    task_id: i32,
    version: i32,
) -> Result<Option<&'static str>, Response> {
    let row = db(sqlx::query(
        "SELECT requires_evidence,evidence_text,evidence_url,evidence_protocol FROM tasks WHERE company_id=$1 AND id=$2 AND version=$3 AND archived_at IS NULL FOR UPDATE",
    )
    .bind(company)
    .bind(task_id)
    .bind(version)
    .fetch_optional(&mut **tx)
    .await)?;
    let Some(row) = row else {
        return Ok(Some("task version conflict; reload before saving"));
    };
    let requires: bool = db(row.try_get("requires_evidence"))?;
    let evidence: [Option<String>; 3] = [
        db(row.try_get("evidence_text"))?,
        db(row.try_get("evidence_url"))?,
        db(row.try_get("evidence_protocol"))?,
    ];
    if requires
        && !evidence
            .iter()
            .flatten()
            .any(|value| !value.trim().is_empty())
    {
        return Ok(Some(
            "Esta atividade externa requer registro de evidência (comentário, link ou protocolo) antes da conclusão.",
        ));
    }
    let blocked: bool = db(sqlx::query_scalar(
        "SELECT EXISTS(SELECT 1 FROM task_checklist_items WHERE company_id=$1 AND task_id=$2 AND required AND NOT completed) OR EXISTS(SELECT 1 FROM task_dependencies d JOIN tasks p ON p.company_id=d.company_id AND p.id=d.depends_on_task_id WHERE d.company_id=$1 AND d.task_id=$2 AND p.archived_at IS NULL AND p.status<>'done')",
    )
    .bind(company)
    .bind(task_id)
    .fetch_one(&mut **tx)
    .await)?;
    Ok(blocked.then_some("A tarefa possui checklist obrigatório ou dependência pendente."))
}

async fn evidence_review(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(task_id): Path<i32>,
    Json(input): Json<EvidenceReview>,
) -> ApiResult {
    let actor = bot_actor(&headers, &state, "POST").await?;
    if input
        .evidence_text
        .as_ref()
        .is_some_and(|v| v.chars().count() > 2000)
        || input
            .evidence_url
            .as_ref()
            .is_some_and(|v| v.chars().count() > 500)
        || input
            .evidence_protocol
            .as_ref()
            .is_some_and(|v| v.chars().count() > 100)
    {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "Evidence field exceeds its maximum length",
        ));
    }
    let has_evidence = [
        input.evidence_text.as_ref(),
        input.evidence_url.as_ref(),
        input.evidence_protocol.as_ref(),
    ]
    .into_iter()
    .flatten()
    .any(|v| !v.trim().is_empty());
    let submit = input.submit_for_review.unwrap_or(false);
    if !has_evidence && !submit {
        return Err(fail(
            StatusCode::CONFLICT,
            "Informe evidência ou solicite envio para revisão.",
        ));
    }
    let mut tx = db(state.db.begin().await)?;
    let current = db(sqlx::query(
        "SELECT * FROM tasks WHERE id=$1 AND company_id=$2 AND archived_at IS NULL FOR UPDATE",
    )
    .bind(task_id)
    .bind(actor.company_id)
    .fetch_optional(&mut *tx)
    .await)?;
    let Some(current) = current else {
        return Err(fail(StatusCode::NOT_FOUND, "Tarefa não encontrada."));
    };
    if !api(task_visible(&current, &actor.user_id))? {
        return Err(fail(StatusCode::NOT_FOUND, "Tarefa não encontrada."));
    }
    if !can_edit(&state, &actor, &current).await? {
        return Err(fail(StatusCode::FORBIDDEN, "Forbidden"));
    }
    let approval: String = db(current.try_get("approval_state"))?;
    if approval == "pending" {
        return Err(fail(
            StatusCode::CONFLICT,
            "A tarefa já está aguardando ou possui uma aprovação ativa.",
        ));
    }
    if locked_by_other(&current, &actor.user_id)? {
        return Err(fail(StatusCode::LOCKED, "Task is locked by another user"));
    }
    let merged = |new: Option<String>, old: Option<String>| {
        new.map(|v| v.trim().to_owned())
            .filter(|v| !v.is_empty())
            .or(old)
    };
    let text = merged(
        input.evidence_text.clone(),
        db(current.try_get("evidence_text"))?,
    );
    let url = merged(
        input.evidence_url.clone(),
        db(current.try_get("evidence_url"))?,
    );
    let protocol = merged(
        input.evidence_protocol.clone(),
        db(current.try_get("evidence_protocol"))?,
    );
    let title: String = db(current.try_get("title"))?;
    let updated = if has_evidence {
        let row=db(sqlx::query("UPDATE tasks SET evidence_text=$3,evidence_url=$4,evidence_protocol=$5,evidence_registered_by=$6,evidence_registered_at=CURRENT_TIMESTAMP,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=$1 AND company_id=$2 AND archived_at IS NULL RETURNING *")
            .bind(task_id).bind(actor.company_id).bind(&text).bind(&url).bind(&protocol).bind(&actor.user_id).fetch_one(&mut *tx).await)?;
        activity(
            &mut tx,
            &actor,
            task_id,
            "evidence_registered",
            json!({"evidence_text":text,"evidence_url":url,"evidence_protocol":protocol}),
        )
        .await?;
        row
    } else {
        current
    };
    let reviewed = if submit {
        request_review(&mut tx, &actor, &headers, &updated, task_id).await?
    } else {
        updated
    };
    let approval_state: String = db(reviewed.try_get("approval_state"))?;
    write_audit(&mut tx,&actor,&headers,task_id,&title,"mcp.task.evidence_review",json!({"has_evidence":has_evidence,"submit_for_review":submit,"approval_state":approval_state})).await?;
    let task = api(task_response(&reviewed))?;
    db(tx.commit().await)?;
    Ok(Json(json!({"company_id":actor.company_id,"task":task,"approval_state":approval_state,"read_only":false})).into_response())
}
