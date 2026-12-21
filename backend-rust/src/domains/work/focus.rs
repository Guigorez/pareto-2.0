//! Daily plan and focus state machine, ported from `tasks.focus_service`.

use super::actor_context;
use super::tasks::task_response;
use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, patch, post},
    Json, Router,
};
use chrono::{DateTime, FixedOffset, NaiveDate, NaiveDateTime, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::{Postgres, Row, Transaction};
use std::sync::Arc;

const MAX_NEXT_COMMITMENTS: i64 = 3;

#[cfg(test)]
#[path = "focus/tests.rs"]
mod tests;

pub(super) fn router() -> Router<Arc<crate::AppState>> {
    Router::new()
        .route("/api/v1/tasks/focus-state", get(focus_state))
        .route("/api/v1/tasks/my-day", get(focus_state))
        .route("/api/v1/tasks/my-day/candidates", get(candidates))
        .route("/api/v1/tasks/my-day/items", post(add_item).put(reorder))
        .route(
            "/api/v1/tasks/my-day/items/:task_id",
            patch(schedule).delete(remove_item),
        )
        .route("/api/v1/tasks/my-day/quick-capture", post(quick_capture))
        .route("/api/v1/tasks/focus/start", post(start))
        .route("/api/v1/tasks/focus/switch", post(start))
        .route("/api/v1/tasks/focus/pause", post(pause))
        .route("/api/v1/tasks/focus/complete", post(complete))
}

#[derive(Debug)]
pub(super) enum Failure {
    Api(crate::ApiError),
    NotFound(&'static str),
    Conflict(&'static str),
    BadRequest(&'static str),
    Unprocessable(&'static str),
}
impl IntoResponse for Failure {
    fn into_response(self) -> Response {
        let (status, detail) = match self {
            Self::Api(error) => return error.into_response(),
            Self::NotFound(message) => (StatusCode::NOT_FOUND, message),
            Self::Conflict(message) => (StatusCode::CONFLICT, message),
            Self::BadRequest(message) => (StatusCode::BAD_REQUEST, message),
            Self::Unprocessable(message) => (StatusCode::UNPROCESSABLE_ENTITY, message),
        };
        (status, Json(json!({"detail": detail}))).into_response()
    }
}
impl From<crate::ApiError> for Failure {
    fn from(value: crate::ApiError) -> Self {
        Self::Api(value)
    }
}

#[derive(Deserialize)]
struct DateQuery {
    date: Option<NaiveDate>,
}
#[derive(Deserialize)]
struct FocusCommand {
    task_id: Option<i32>,
    local_date: Option<NaiveDate>,
    source_client: Option<String>,
    reason: Option<String>,
}
#[derive(Deserialize)]
struct Reorder {
    #[serde(default)]
    task_ids: Vec<i32>,
}
#[derive(Deserialize)]
struct PlanItem {
    task_id: i32,
    position: Option<i32>,
    scheduled_start_at: Option<ScheduleDateTime>,
    scheduled_end_at: Option<ScheduleDateTime>,
}
#[derive(Deserialize)]
struct Schedule {
    scheduled_start_at: Option<ScheduleDateTime>,
    scheduled_end_at: Option<ScheduleDateTime>,
}

/// Accept local ISO values and browser RFC3339 timestamps. The database column
/// is timezone-naive, so zoned instants are stored as UTC-naive values.
#[derive(Deserialize, Clone, Copy)]
#[serde(untagged)]
enum ScheduleDateTime {
    Zoned(DateTime<FixedOffset>),
    Local(NaiveDateTime),
}
impl ScheduleDateTime {
    fn naive(self) -> NaiveDateTime {
        match self {
            Self::Zoned(value) => value.naive_utc(),
            Self::Local(value) => value,
        }
    }
}
#[derive(Deserialize)]
struct QuickCapture {
    title: String,
    description: Option<String>,
    priority: Option<String>,
    due_date: Option<NaiveDate>,
    local_date: Option<NaiveDate>,
    position: Option<i32>,
}

fn db<T>(result: Result<T, sqlx::Error>) -> Result<T, Failure> {
    result.map_err(|error| {
        tracing::error!(error = %error, "focus db error");
        Failure::Api(crate::ApiError::Internal)
    })
}
fn dt(row: &sqlx::postgres::PgRow, key: &str) -> Result<NaiveDateTime, Failure> {
    row.try_get(key)
        .map_err(|_| Failure::Api(crate::ApiError::Internal))
}

async fn plan_id(
    tx: &mut Transaction<'_, Postgres>,
    company_id: i64,
    user_id: &str,
    date: NaiveDate,
) -> Result<i32, Failure> {
    db(sqlx::query_scalar("INSERT INTO daily_plans(company_id,user_id,local_date,timezone,created_at,updated_at) VALUES($1,$2,$3,'America/Sao_Paulo',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) ON CONFLICT(company_id,user_id,local_date) DO UPDATE SET updated_at=daily_plans.updated_at RETURNING id")
        .bind(company_id).bind(user_id).bind(date).fetch_one(&mut **tx).await)
}
async fn find_plan_id(
    tx: &mut Transaction<'_, Postgres>,
    company_id: i64,
    user_id: &str,
    date: NaiveDate,
) -> Result<Option<i32>, Failure> {
    db(sqlx::query_scalar(
        "SELECT id FROM daily_plans WHERE company_id=$1 AND user_id=$2 AND local_date=$3",
    )
    .bind(company_id)
    .bind(user_id)
    .bind(date)
    .fetch_optional(&mut **tx)
    .await)
}
async fn find_plan_id_pool(
    state: &crate::AppState,
    company_id: i64,
    user_id: &str,
    date: NaiveDate,
) -> Result<Option<i32>, Failure> {
    db(sqlx::query_scalar(
        "SELECT id FROM daily_plans WHERE company_id=$1 AND user_id=$2 AND local_date=$3",
    )
    .bind(company_id)
    .bind(user_id)
    .bind(date)
    .fetch_optional(&state.db)
    .await)
}

async fn get_task(
    state: &crate::AppState,
    company_id: i64,
    task_id: i32,
) -> Result<sqlx::postgres::PgRow, Failure> {
    db(
        sqlx::query("SELECT * FROM tasks WHERE id=$1 AND company_id=$2 AND archived_at IS NULL")
            .bind(task_id)
            .bind(company_id)
            .fetch_optional(&state.db)
            .await,
    )?
    .ok_or(Failure::NotFound("Task not found"))
}
pub(super) fn visible(row: &sqlx::postgres::PgRow, user_id: &str) -> Result<bool, Failure> {
    let scope: String = row
        .try_get("visibility_scope")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    let owner: Option<String> = row
        .try_get("owner_id")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    Ok(matches!(scope.as_str(), "general" | "team")
        || (matches!(scope.as_str(), "personal" | "private") && owner.as_deref() == Some(user_id)))
}
pub(super) async fn editable(
    state: &crate::AppState,
    actor: &super::ActorContext,
    row: &sqlx::postgres::PgRow,
) -> Result<bool, Failure> {
    editable_using(&state.db, actor, row).await
}

pub(super) async fn editable_using<'e>(
    database: impl sqlx::Executor<'e, Database = sqlx::Postgres>,
    actor: &super::ActorContext,
    row: &sqlx::postgres::PgRow,
) -> Result<bool, Failure> {
    let scope: String = row
        .try_get("visibility_scope")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    let owner: Option<String> = row
        .try_get("owner_id")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    if matches!(scope.as_str(), "personal" | "private") {
        return Ok(owner.as_deref() == Some(&actor.user_id));
    }
    if actor.is_superuser {
        return Ok(true);
    }
    let team: Option<String> = row
        .try_get("team_id")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    let assignees: Option<String> = row
        .try_get("assignees")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    if assignees
        .as_deref()
        .and_then(|s| serde_json::from_str::<Value>(s).ok())
        .and_then(|v| v.as_array().cloned())
        .is_some_and(|a| a.iter().any(|v| v["id"].as_str() == Some(&actor.user_id)))
    {
        return Ok(true);
    }
    super::has_capability_using(
        database,
        actor,
        "tasks.edit",
        if scope == "general" {
            "company"
        } else {
            "team"
        },
        team.as_deref(),
    )
    .await
    .map_err(Failure::Api)
}
async fn ensure_editable_task(
    state: &crate::AppState,
    actor: &super::ActorContext,
    task_id: i32,
) -> Result<sqlx::postgres::PgRow, Failure> {
    let row = get_task(state, actor.company_id, task_id).await?;
    if !visible(&row, &actor.user_id)? {
        return Err(Failure::NotFound("Task not found"));
    }
    if !editable(state, actor, &row).await? {
        return Err(Failure::Api(crate::ApiError::Forbidden));
    }
    Ok(row)
}
async fn record_activity(
    tx: &mut Transaction<'_, Postgres>,
    company: i64,
    task: i32,
    actor: &str,
    kind: &str,
    client: &str,
    reason: Option<&str>,
    from: Option<&str>,
    to: Option<&str>,
    payload: Value,
) -> Result<(), Failure> {
    db(sqlx::query("INSERT INTO task_activity(company_id,task_id,actor_id,event_type,source_client,reason,from_status,to_status,payload,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,CURRENT_TIMESTAMP)")
        .bind(company).bind(task).bind(actor).bind(kind).bind(client).bind(reason).bind(from).bind(to).bind(if payload.is_null(){None}else{Some(payload.to_string())}).execute(&mut **tx).await)?;
    Ok(())
}

async fn focus_plan(
    tx: &mut Transaction<'_, Postgres>,
    company: i64,
    actor: &str,
    task: &sqlx::postgres::PgRow,
) -> Result<Value, Failure> {
    let task_id: i32 = task
        .try_get("id")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    let existing = db(sqlx::query(
        "SELECT * FROM task_focus_plans WHERE company_id=$1 AND task_id=$2",
    )
    .bind(company)
    .bind(task_id)
    .fetch_optional(&mut **tx)
    .await)?;
    let row = if let Some(row) = existing {
        row
    } else {
        let title: String = task
            .try_get("title")
            .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
        let description: Option<String> = task
            .try_get("description")
            .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
        let objective = description
            .filter(|s| !s.trim().is_empty())
            .unwrap_or(title);
        db(sqlx::query("INSERT INTO task_focus_plans(company_id,task_id,objective,next_action,completion_criteria,evidence,source,version,created_by,updated_by,created_at,updated_at) VALUES($1,$2,$3,NULL,'[]','[]','manual',1,$4,$4,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) RETURNING *")
            .bind(company).bind(task_id).bind(objective).bind(actor).fetch_one(&mut **tx).await)?
    };
    let checklist = db(sqlx::query("SELECT id,title,required,completed FROM task_checklist_items WHERE company_id=$1 AND task_id=$2 ORDER BY position,id").bind(company).bind(task_id).fetch_all(&mut **tx).await)?;
    let mut criteria = Vec::new();
    for item in checklist {
        criteria.push(json!({"id":item.try_get::<i32,_>("id").map_err(|_| Failure::Api(crate::ApiError::Internal))?.to_string(),"title":item.try_get::<String,_>("title").map_err(|_| Failure::Api(crate::ApiError::Internal))?,"required":item.try_get::<bool,_>("required").map_err(|_| Failure::Api(crate::ApiError::Internal))?,"completed":item.try_get::<bool,_>("completed").map_err(|_| Failure::Api(crate::ApiError::Internal))?}));
    }
    let stored: Option<String> = row
        .try_get("evidence")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    let evidence: Value = stored
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_else(|| json!([]));
    Ok(
        json!({"id":row.try_get::<i32,_>("id").map_err(|_| Failure::Api(crate::ApiError::Internal))?,"task_id":task_id,"objective":row.try_get::<String,_>("objective").map_err(|_| Failure::Api(crate::ApiError::Internal))?,"next_action":row.try_get::<Option<String>,_>("next_action").map_err(|_| Failure::Api(crate::ApiError::Internal))?,"completion_criteria":if criteria.is_empty(){let s:Option<String>=row.try_get("completion_criteria").map_err(|_| Failure::Api(crate::ApiError::Internal))?; s.and_then(|v|serde_json::from_str::<Value>(&v).ok()).unwrap_or_else(||json!([]))}else{json!(criteria)},"evidence":evidence,"source":row.try_get::<String,_>("source").map_err(|_| Failure::Api(crate::ApiError::Internal))?,"version":row.try_get::<i32,_>("version").map_err(|_| Failure::Api(crate::ApiError::Internal))?,"created_by":row.try_get::<String,_>("created_by").map_err(|_| Failure::Api(crate::ApiError::Internal))?,"updated_by":row.try_get::<String,_>("updated_by").map_err(|_| Failure::Api(crate::ApiError::Internal))?,"created_at":dt(&row,"created_at")?,"updated_at":dt(&row,"updated_at")?}),
    )
}

async fn state_value(
    tx: &mut Transaction<'_, Postgres>,
    company: i64,
    user: &str,
    date: NaiveDate,
    create_plan: bool,
) -> Result<Value, Failure> {
    let id = if create_plan {
        Some(plan_id(tx, company, user, date).await?)
    } else {
        find_plan_id(tx, company, user, date).await?
    };
    let mut next = Vec::new();
    let mut completed = Vec::new();
    if let Some(id) = id {
        let rows = db(sqlx::query("SELECT t.*, i.id AS item_id, i.task_id AS item_task_id, i.position AS item_position, i.commitment_status AS item_commitment_status, i.source AS item_source, i.scheduled_start_at AS item_scheduled_start_at, i.scheduled_end_at AS item_scheduled_end_at FROM daily_plan_items i JOIN tasks t ON t.id=i.task_id AND t.company_id=$2 WHERE i.daily_plan_id=$1 AND t.archived_at IS NULL ORDER BY i.position,i.created_at")
            .bind(id).bind(company).fetch_all(&mut **tx).await)?;
        for item in rows {
            if !visible(&item, user)? {
                continue;
            }
            let value = plan_item_response_joined(&item, task_response(&item)?);
            let status: String = item
                .try_get("item_commitment_status")
                .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
            if status == "completed" {
                completed.push(value)
            } else if !matches!(status.as_str(), "blocked" | "displaced") {
                next.push(value)
            }
        }
    }
    let blocked_rows=db(sqlx::query("SELECT * FROM tasks WHERE company_id=$1 AND archived_at IS NULL AND status='blocked' ORDER BY due_date,updated_at DESC").bind(company).fetch_all(&mut **tx).await)?;
    let mut blocked = Vec::new();
    for row in blocked_rows {
        if visible(&row, user)? {
            blocked.push(task_response(&row)?);
        }
    }
    let active=db(sqlx::query("SELECT * FROM focus_sessions WHERE company_id=$1 AND user_id=$2 AND ended_at IS NULL ORDER BY started_at DESC LIMIT 1").bind(company).bind(user).fetch_optional(&mut **tx).await)?;
    let active_value = if let Some(session) = active {
        let task_id: i32 = session
            .try_get("task_id")
            .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
        let task = db(sqlx::query(
            "SELECT * FROM tasks WHERE id=$1 AND company_id=$2 AND archived_at IS NULL",
        )
        .bind(task_id)
        .bind(company)
        .fetch_optional(&mut **tx)
        .await)?;
        if let Some(task) = task.filter(|t| visible(t, user).unwrap_or(false)) {
            let started = dt(&session, "started_at")?;
            let elapsed = (Utc::now().naive_utc() - started).num_seconds().max(0);
            let plan = focus_plan(tx, company, user, &task).await?;
            Some(
                json!({"id":session.try_get::<i32,_>("id").map_err(|_| Failure::Api(crate::ApiError::Internal))?,"task_id":task_id,"started_at":started,"elapsed_seconds":elapsed,"source_client":session.try_get::<String,_>("source_client").map_err(|_| Failure::Api(crate::ApiError::Internal))?,"task":task_response(&task)?,"focus_plan":plan}),
            )
        } else {
            None
        }
    } else {
        None
    };
    Ok(
        json!({"date":date,"timezone":"America/Sao_Paulo","plan_id":id,"active_session":active_value,"next_items":next,"completed_items":completed,"blocked_items":blocked,"server_time":Utc::now()}),
    )
}
fn plan_item_response(row: &sqlx::postgres::PgRow, task: Value) -> Value {
    json!({"id":row.try_get::<i32,_>("id").ok(),"task_id":row.try_get::<i32,_>("task_id").ok(),"position":row.try_get::<i32,_>("position").ok(),"commitment_status":row.try_get::<String,_>("commitment_status").ok(),"source":row.try_get::<String,_>("source").ok(),"scheduled_start_at":row.try_get::<Option<NaiveDateTime>,_>("scheduled_start_at").ok().flatten(),"scheduled_end_at":row.try_get::<Option<NaiveDateTime>,_>("scheduled_end_at").ok().flatten(),"task":task})
}
fn plan_item_response_joined(row: &sqlx::postgres::PgRow, task: Value) -> Value {
    json!({"id":row.try_get::<i32,_>("item_id").ok(),"task_id":row.try_get::<i32,_>("item_task_id").ok(),"position":row.try_get::<i32,_>("item_position").ok(),"commitment_status":row.try_get::<String,_>("item_commitment_status").ok(),"source":row.try_get::<String,_>("item_source").ok(),"scheduled_start_at":row.try_get::<Option<NaiveDateTime>,_>("item_scheduled_start_at").ok().flatten(),"scheduled_end_at":row.try_get::<Option<NaiveDateTime>,_>("item_scheduled_end_at").ok().flatten(),"task":task})
}
async fn state(
    state: &crate::AppState,
    company: i64,
    user: &str,
    date: NaiveDate,
) -> Result<Value, Failure> {
    let mut tx = db(state.db.begin().await)?;
    let value = state_value(&mut tx, company, user, date, false).await?;
    db(tx.commit().await)?;
    Ok(value)
}
async fn focus_state(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Query(query): Query<DateQuery>,
) -> Result<Json<Value>, Failure> {
    let actor = actor_context(&headers, &state).await?;
    let date = query.date.unwrap_or_else(|| Utc::now().date_naive());
    Ok(Json(
        self::state(&state, actor.company_id, &actor.user_id, date).await?,
    ))
}

async fn start(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Json(payload): Json<FocusCommand>,
) -> Result<Response, Failure> {
    let actor = actor_context(&headers, &state).await?;
    let task_id = payload.task_id.ok_or(Failure::BadRequest(
        "task_id é obrigatório para iniciar foco.",
    ))?;
    let task = ensure_editable_task(&state, &actor, task_id).await?;
    let status: String = task
        .try_get("status")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    if matches!(status.as_str(), "done" | "canceled" | "blocked") {
        return Err(Failure::BadRequest(
            "Não é possível iniciar foco em uma tarefa encerrada ou bloqueada.",
        ));
    }
    let date = payload
        .local_date
        .unwrap_or_else(|| Utc::now().date_naive());
    let client = payload.source_client.as_deref().unwrap_or("web");
    let now = Utc::now().naive_utc();
    let mut tx = db(state.db.begin().await)?;
    let active=db(sqlx::query("SELECT * FROM focus_sessions WHERE company_id=$1 AND user_id=$2 AND ended_at IS NULL FOR UPDATE").bind(actor.company_id).bind(&actor.user_id).fetch_optional(&mut *tx).await)?;
    if let Some(session) = active {
        let active_task: i32 = session
            .try_get("task_id")
            .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
        if active_task == task_id {
            let value = state_value(&mut tx, actor.company_id, &actor.user_id, date, true).await?;
            db(tx.commit().await)?;
            return Ok((StatusCode::OK, Json(value)).into_response());
        }
        let started = dt(&session, "started_at")?;
        db(sqlx::query(
            "UPDATE focus_sessions SET ended_at=$2,end_reason='switched',updated_at=$2 WHERE id=$1",
        )
        .bind(
            session
                .try_get::<i32, _>("id")
                .map_err(|_| Failure::Api(crate::ApiError::Internal))?,
        )
        .bind(now)
        .execute(&mut *tx)
        .await)?;
        record_activity(&mut tx,actor.company_id,active_task,&actor.user_id,"focus_interrupted",session.try_get::<String,_>("source_client").map_err(|_|Failure::Api(crate::ApiError::Internal))?.as_str(),Some("interrupted_by_new_focus"),None,None,json!({"from_task_id":active_task,"to_task_id":task_id,"elapsed_seconds":(now-started).num_seconds().max(0)})).await?;
    }
    let pid = plan_id(&mut tx, actor.company_id, &actor.user_id, date).await?;
    db(sqlx::query("UPDATE daily_plan_items SET commitment_status='queued',updated_at=$2 WHERE daily_plan_id=$1 AND commitment_status='active'").bind(pid).bind(now).execute(&mut *tx).await)?;
    let item = db(sqlx::query(
        "SELECT * FROM daily_plan_items WHERE daily_plan_id=$1 AND task_id=$2 FOR UPDATE",
    )
    .bind(pid)
    .bind(task_id)
    .fetch_optional(&mut *tx)
    .await)?;
    if item.is_none()
        || item.as_ref().is_some_and(|r| {
            r.try_get::<String, _>("commitment_status").ok().as_deref() != Some("queued")
                && r.try_get::<String, _>("commitment_status").ok().as_deref() != Some("active")
        })
    {
        let count:i64=db(sqlx::query_scalar("SELECT COUNT(*) FROM daily_plan_items WHERE daily_plan_id=$1 AND commitment_status IN ('queued','active')").bind(pid).fetch_one(&mut *tx).await)?;
        if count >= MAX_NEXT_COMMITMENTS {
            return Err(Failure::BadRequest(
                "Meu dia aceita no máximo três próximos compromissos.",
            ));
        }
    }
    if let Some(item) = item {
        db(sqlx::query("UPDATE daily_plan_items SET commitment_status='active',source='focus',updated_at=$2 WHERE id=$1").bind(item.try_get::<i32,_>("id").map_err(|_|Failure::Api(crate::ApiError::Internal))?).bind(now).execute(&mut *tx).await)?;
    } else {
        db(sqlx::query("INSERT INTO daily_plan_items(daily_plan_id,task_id,position,commitment_status,source,created_at,updated_at) VALUES($1,$2,0,'active','focus',$3,$3)").bind(pid).bind(task_id).bind(now).execute(&mut *tx).await)?;
    }
    if matches!(status.as_str(), "todo" | "planned" | "inbox") {
        db(sqlx::query("UPDATE tasks SET status='in_progress',version=version+1,updated_at=$3 WHERE company_id=$1 AND id=$2").bind(actor.company_id).bind(task_id).bind(now).execute(&mut *tx).await)?;
    }
    match sqlx::query("INSERT INTO focus_sessions(company_id,user_id,task_id,started_at,source_client,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$4,$4)").bind(actor.company_id).bind(&actor.user_id).bind(task_id).bind(now).bind(client).execute(&mut *tx).await {
        Ok(_) => (),
        Err(error) if error.as_database_error().and_then(|e|e.code()).as_deref()==Some("23505") => return Err(Failure::Conflict("Já existe uma sessão de foco ativa para este usuário.")),
        Err(_) => return Err(Failure::Api(crate::ApiError::Internal)),
    }
    record_activity(
        &mut tx,
        actor.company_id,
        task_id,
        &actor.user_id,
        "focus_started",
        client,
        None,
        Some(&status),
        Some(if matches!(status.as_str(), "todo" | "planned" | "inbox") {
            "in_progress"
        } else {
            status.as_str()
        }),
        Value::Null,
    )
    .await?;
    let value = state_value(&mut tx, actor.company_id, &actor.user_id, date, true).await?;
    db(tx.commit().await)?;
    Ok((StatusCode::OK, Json(value)).into_response())
}

async fn pause(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    payload: Option<Json<FocusCommand>>,
) -> Result<Json<Value>, Failure> {
    let actor = actor_context(&headers, &state).await?;
    let command = payload.map(|v| v.0).unwrap_or(FocusCommand {
        task_id: None,
        local_date: None,
        source_client: None,
        reason: None,
    });
    let date = command
        .local_date
        .unwrap_or_else(|| Utc::now().date_naive());
    let reason = command.reason.as_deref().unwrap_or("paused");
    let client = command.source_client.as_deref().unwrap_or("web");
    let now = Utc::now().naive_utc();
    let mut tx = db(state.db.begin().await)?;
    let active=db(sqlx::query("SELECT * FROM focus_sessions WHERE company_id=$1 AND user_id=$2 AND ended_at IS NULL FOR UPDATE").bind(actor.company_id).bind(&actor.user_id).fetch_optional(&mut *tx).await)?.ok_or(Failure::Conflict("Não há sessão de foco ativa."))?;
    let task_id: i32 = active
        .try_get("task_id")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    let id: i32 = active
        .try_get("id")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    db(sqlx::query(
        "UPDATE focus_sessions SET ended_at=$2,end_reason=$3,updated_at=$2 WHERE id=$1",
    )
    .bind(id)
    .bind(now)
    .bind(reason)
    .execute(&mut *tx)
    .await)?;
    db(sqlx::query("UPDATE daily_plan_items i SET commitment_status='queued',updated_at=$2 FROM daily_plans p WHERE i.daily_plan_id=p.id AND p.company_id=$1 AND p.user_id=$3 AND p.local_date=$4 AND i.task_id=$5 AND i.commitment_status='active'").bind(actor.company_id).bind(now).bind(&actor.user_id).bind(date).bind(task_id).execute(&mut *tx).await)?;
    record_activity(
        &mut tx,
        actor.company_id,
        task_id,
        &actor.user_id,
        "focus_paused",
        client,
        Some(reason),
        None,
        None,
        Value::Null,
    )
    .await?;
    let value = state_value(&mut tx, actor.company_id, &actor.user_id, date, true).await?;
    db(tx.commit().await)?;
    Ok(Json(value))
}

async fn complete(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Json(payload): Json<FocusCommand>,
) -> Result<Json<Value>, Failure> {
    let actor = actor_context(&headers, &state).await?;
    let task_id = payload.task_id.ok_or(Failure::BadRequest(
        "task_id é obrigatório para concluir foco.",
    ))?;
    let task = ensure_editable_task(&state, &actor, task_id).await?;
    let status: String = task
        .try_get("status")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    if status == "blocked" {
        return Err(Failure::BadRequest(
            "Desbloqueie a tarefa antes de concluí-la.",
        ));
    }
    let mut tx = db(state.db.begin().await)?;
    // Lock and re-read the task before checking completion gates to serialize against checklist/dependency edits.
    let locked = db(sqlx::query(
        "SELECT * FROM tasks WHERE company_id=$1 AND id=$2 AND archived_at IS NULL FOR UPDATE",
    )
    .bind(actor.company_id)
    .bind(task_id)
    .fetch_optional(&mut *tx)
    .await)?
    .ok_or(Failure::NotFound("Task not found"))?;
    let evidence_required: bool = locked
        .try_get("requires_evidence")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    if evidence_required {
        let fields = ["evidence_text", "evidence_url", "evidence_protocol"];
        let mut any = false;
        for f in fields {
            let v: Option<String> = locked
                .try_get(f)
                .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
            any |= v.as_deref().is_some_and(|x| !x.trim().is_empty());
        }
        if !any {
            return Err(Failure::Conflict(
                "Esta atividade externa requer registro de evidência (comentário, link ou protocolo) antes da conclusão.",
            ));
        }
    }
    let pending:bool=db(sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM task_checklist_items WHERE company_id=$1 AND task_id=$2 AND required AND NOT completed)").bind(actor.company_id).bind(task_id).fetch_one(&mut *tx).await)?;
    if pending {
        return Err(Failure::Conflict(
            "Verifique todos os itens obrigatórios do checklist antes de concluir.",
        ));
    }
    let raw_subtasks: Option<String> = locked
        .try_get("subtasks")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    let legacy: Value = raw_subtasks
        .as_deref()
        .and_then(|value| serde_json::from_str(value).ok())
        .unwrap_or_else(|| json!([]));
    if legacy.as_array().is_some_and(|items| {
        items.iter().any(|item| {
            item["title"]
                .as_str()
                .is_some_and(|title| !title.trim().is_empty())
                && item["completed"].as_bool() != Some(true)
        })
    }) {
        return Err(Failure::Conflict(
            "Verifique todos os itens obrigatórios do checklist antes de concluir.",
        ));
    }
    let blocked:bool=db(sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM task_dependencies d JOIN tasks p ON p.id=d.depends_on_task_id AND p.company_id=d.company_id WHERE d.company_id=$1 AND d.task_id=$2 AND p.archived_at IS NULL AND p.status<>'done')").bind(actor.company_id).bind(task_id).fetch_one(&mut *tx).await)?;
    if blocked {
        return Err(Failure::Conflict(
            "Conclua as tarefas predecessoras antes de concluir esta entrega.",
        ));
    }
    let old: String = locked
        .try_get("status")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    let now = Utc::now().naive_utc();
    if legacy.as_array().is_some_and(|items| !items.is_empty()) {
        db(
            sqlx::query("UPDATE tasks SET subtasks='[]' WHERE company_id=$1 AND id=$2")
                .bind(actor.company_id)
                .bind(task_id)
                .execute(&mut *tx)
                .await,
        )?;
    }
    db(sqlx::query("UPDATE tasks SET status='done',completed_at=COALESCE(completed_at,$3),updated_at=$3,version=version+1 WHERE company_id=$1 AND id=$2").bind(actor.company_id).bind(task_id).bind(now).execute(&mut *tx).await)?;
    db(sqlx::query("UPDATE focus_sessions SET ended_at=$3,end_reason='completed',updated_at=$3 WHERE company_id=$1 AND user_id=$2 AND task_id=$4 AND ended_at IS NULL").bind(actor.company_id).bind(&actor.user_id).bind(now).bind(task_id).execute(&mut *tx).await)?;
    db(sqlx::query("UPDATE daily_plan_items i SET commitment_status='completed',updated_at=$3 FROM daily_plans p WHERE i.daily_plan_id=p.id AND p.company_id=$1 AND p.user_id=$2 AND p.local_date=$4 AND i.task_id=$5").bind(actor.company_id).bind(&actor.user_id).bind(now).bind(payload.local_date.unwrap_or_else(||now.date())).bind(task_id).execute(&mut *tx).await)?;
    record_activity(
        &mut tx,
        actor.company_id,
        task_id,
        &actor.user_id,
        "task_completed",
        payload.source_client.as_deref().unwrap_or("web"),
        None,
        Some(&old),
        Some("done"),
        Value::Null,
    )
    .await?;
    let value = state_value(
        &mut tx,
        actor.company_id,
        &actor.user_id,
        payload.local_date.unwrap_or_else(|| now.date()),
        true,
    )
    .await?;
    db(tx.commit().await)?;
    Ok(Json(value))
}

fn assignees_include(row: &sqlx::postgres::PgRow, user_id: &str) -> Result<bool, Failure> {
    let assignees: Option<String> = row
        .try_get("assignees")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    Ok(assignees
        .as_deref()
        .and_then(|s| serde_json::from_str::<Value>(s).ok())
        .and_then(|v| v.as_array().cloned())
        .is_some_and(|a| a.iter().any(|v| v["id"].as_str() == Some(user_id))))
}

async fn editable_team_ids(
    state: &crate::AppState,
    actor: &super::ActorContext,
    team_ids: &[String],
) -> Result<std::collections::HashSet<String>, Failure> {
    if actor.is_superuser || team_ids.is_empty() {
        return Ok(std::collections::HashSet::new());
    }
    let ids = db(sqlx::query_scalar::<_, String>(
        r#"SELECT DISTINCT t.team_id FROM unnest($3::text[]) AS t(team_id)
           WHERE EXISTS (
             SELECT 1 FROM user_access_role_assignments ura
             JOIN access_roles ar ON ar.id=ura.role_id
             JOIN access_role_capabilities arc ON arc.role_id=ar.id
             JOIN access_capabilities ac ON ac.id=arc.capability_id
             WHERE ura.company_id=$1 AND ura.user_id=$2 AND ura.is_active
               AND ar.company_id=$1 AND ar.is_active AND ac.key='tasks.edit'
               AND (ura.starts_at IS NULL OR ura.starts_at<=CURRENT_TIMESTAMP)
               AND (ura.ends_at IS NULL OR ura.ends_at>CURRENT_TIMESTAMP)
               AND (ar.default_scope='global' OR (ar.default_scope='team' AND EXISTS(
                 SELECT 1 FROM organization_team_memberships otm
                 WHERE otm.company_id=$1 AND otm.user_id=$2 AND otm.team_id::text=t.team_id
                   AND otm.is_active AND (otm.starts_at IS NULL OR otm.starts_at<=CURRENT_TIMESTAMP)
                   AND (otm.ends_at IS NULL OR otm.ends_at>CURRENT_TIMESTAMP))))
           )
           OR EXISTS (
             SELECT 1 FROM user_responsibility_assignments ura
             JOIN operational_responsibilities r ON r.id=ura.responsibility_id
             JOIN responsibility_capabilities rc ON rc.responsibility_id=r.id
             JOIN access_capabilities ac ON ac.id=rc.capability_id
             WHERE ura.company_id=$1 AND ura.user_id=$2 AND ura.is_active
               AND r.company_id=$1 AND r.is_active AND ac.key='tasks.edit'
               AND (ura.starts_at IS NULL OR ura.starts_at<=CURRENT_TIMESTAMP)
               AND (ura.ends_at IS NULL OR ura.ends_at>CURRENT_TIMESTAMP)
               AND (r.default_scope='global' OR (r.default_scope='team' AND r.team_id::text=t.team_id))
           )
           OR EXISTS (
             SELECT 1 FROM coverage_assignments ca
             JOIN coverage_plans cp ON cp.id=ca.coverage_plan_id
             JOIN operational_responsibilities r ON r.id=ca.responsibility_id
             JOIN responsibility_capabilities rc ON rc.responsibility_id=r.id
             JOIN access_capabilities ac ON ac.id=rc.capability_id
             WHERE cp.company_id=$1 AND cp.status='active' AND ca.target_user_id=$2
               AND cp.starts_at<=CURRENT_TIMESTAMP AND cp.ends_at>CURRENT_TIMESTAMP
               AND r.is_active AND ac.key='tasks.edit'
               AND NOT (ca.mode='read_only' AND ac.action NOT IN ('view','view_own','view_team','view_company'))
               AND (r.default_scope='global' OR (r.default_scope='team' AND r.team_id::text=t.team_id))
           )
           OR EXISTS (
             SELECT 1 FROM organization_team_memberships otm
             WHERE otm.company_id=$1 AND otm.user_id=$2 AND otm.team_id::text=t.team_id
               AND otm.is_active
               AND otm.authority_level IN ('supervision','management','director')
               AND (otm.starts_at IS NULL OR otm.starts_at<=CURRENT_TIMESTAMP)
               AND (otm.ends_at IS NULL OR otm.ends_at>CURRENT_TIMESTAMP)
           )"#,
    )
    .bind(actor.company_id)
    .bind(&actor.user_id)
    .bind(team_ids)
    .fetch_all(&state.db)
    .await)?;
    Ok(ids.into_iter().collect())
}

async fn candidates(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Query(query): Query<DateQuery>,
) -> Result<Json<Vec<Value>>, Failure> {
    let actor = actor_context(&headers, &state).await?;
    let date = query.date.unwrap_or_else(|| Utc::now().date_naive());
    let pid = find_plan_id_pool(&state, actor.company_id, &actor.user_id, date).await?;
    let rows=db(sqlx::query("SELECT t.* FROM tasks t WHERE t.company_id=$1 AND t.archived_at IS NULL AND t.owner_id=$2 AND t.status NOT IN ('done','canceled','blocked') AND NOT EXISTS(SELECT 1 FROM daily_plan_items i WHERE i.daily_plan_id=$3 AND i.task_id=t.id AND i.commitment_status IN ('queued','active')) ORDER BY CASE t.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 WHEN 'low' THEN 3 ELSE 9 END,t.due_date NULLS LAST,t.created_at LIMIT 30").bind(actor.company_id).bind(&actor.user_id).bind(pid).fetch_all(&state.db).await)?;
    let can_edit_company = if actor.is_superuser {
        true
    } else {
        super::has_capability_using(&state.db, &actor, "tasks.edit", "company", None)
            .await
            .map_err(Failure::Api)?
    };
    let team_ids: Vec<String> = rows
        .iter()
        .filter_map(|row| {
            let scope: String = row.try_get("visibility_scope").ok()?;
            if matches!(scope.as_str(), "personal" | "private" | "general") {
                None
            } else {
                row.try_get::<Option<String>, _>("team_id").ok().flatten()
            }
        })
        .collect::<std::collections::HashSet<_>>()
        .into_iter()
        .collect();
    let editable_teams = editable_team_ids(&state, &actor, &team_ids).await?;
    let needs_team_without_id = !actor.is_superuser
        && rows.iter().any(|row| {
            let scope: String = row.try_get("visibility_scope").unwrap_or_default();
            !matches!(scope.as_str(), "personal" | "private" | "general")
                && row
                    .try_get::<Option<String>, _>("team_id")
                    .ok()
                    .flatten()
                    .is_none()
        });
    let can_edit_team_without_id = if needs_team_without_id {
        super::has_capability_using(&state.db, &actor, "tasks.edit", "team", None)
            .await
            .map_err(Failure::Api)?
    } else {
        false
    };
    let mut result = Vec::new();
    for row in rows {
        let scope: String = row
            .try_get("visibility_scope")
            .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
        let owner: Option<String> = row
            .try_get("owner_id")
            .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
        let editable = if matches!(scope.as_str(), "personal" | "private") {
            owner.as_deref() == Some(&actor.user_id)
        } else if actor.is_superuser {
            true
        } else if assignees_include(&row, &actor.user_id)? {
            true
        } else if scope == "general" {
            can_edit_company
        } else {
            match row
                .try_get::<Option<String>, _>("team_id")
                .map_err(|_| Failure::Api(crate::ApiError::Internal))?
            {
                Some(team_id) => editable_teams.contains(&team_id),
                None => can_edit_team_without_id,
            }
        };
        if editable {
            result.push(task_response(&row)?);
        }
    }
    Ok(Json(result))
}
async fn add_item(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Query(query): Query<DateQuery>,
    Json(payload): Json<PlanItem>,
) -> Result<Response, Failure> {
    let actor = actor_context(&headers, &state).await?;
    if payload.scheduled_start_at.is_some() != payload.scheduled_end_at.is_some()
        || payload
            .scheduled_start_at
            .zip(payload.scheduled_end_at)
            .is_some_and(|(a, b)| b.naive() <= a.naive())
    {
        return Err(Failure::BadRequest(
            "Informe um intervalo planejado válido.",
        ));
    }
    if payload.position.is_some_and(|position| position < 0) {
        return Err(Failure::Unprocessable(
            "Input should be greater than or equal to 0.",
        ));
    }
    let task = ensure_editable_task(&state, &actor, payload.task_id).await?;
    let status: String = task
        .try_get("status")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    if matches!(status.as_str(), "done" | "canceled" | "blocked") {
        return Err(Failure::BadRequest(
            "Não é possível planejar uma tarefa encerrada ou bloqueada.",
        ));
    }
    let date = query.date.unwrap_or_else(|| Utc::now().date_naive());
    let mut tx = db(state.db.begin().await)?;
    let pid = plan_id(&mut tx, actor.company_id, &actor.user_id, date).await?;
    let existing = db(sqlx::query(
        "SELECT id FROM daily_plan_items WHERE daily_plan_id=$1 AND task_id=$2",
    )
    .bind(pid)
    .bind(payload.task_id)
    .fetch_optional(&mut *tx)
    .await)?;
    if existing.is_none() {
        let n:i64=db(sqlx::query_scalar("SELECT COUNT(*) FROM daily_plan_items WHERE daily_plan_id=$1 AND commitment_status IN ('queued','active')").bind(pid).fetch_one(&mut *tx).await)?;
        if n >= MAX_NEXT_COMMITMENTS {
            return Err(Failure::BadRequest(
                "Meu dia aceita no máximo três próximos compromissos.",
            ));
        }
    }
    let pos = payload.position.unwrap_or(0);
    let item = db(sqlx::query("INSERT INTO daily_plan_items(daily_plan_id,task_id,position,commitment_status,source,scheduled_start_at,scheduled_end_at,created_at,updated_at) VALUES($1,$2,$3,'queued','manual',$4,$5,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) ON CONFLICT(daily_plan_id,task_id) DO UPDATE SET position=EXCLUDED.position,scheduled_start_at=EXCLUDED.scheduled_start_at,scheduled_end_at=EXCLUDED.scheduled_end_at,commitment_status=CASE WHEN daily_plan_items.commitment_status='displaced' THEN 'queued' ELSE daily_plan_items.commitment_status END,updated_at=CURRENT_TIMESTAMP RETURNING *").bind(pid).bind(payload.task_id).bind(pos).bind(payload.scheduled_start_at.map(ScheduleDateTime::naive)).bind(payload.scheduled_end_at.map(ScheduleDateTime::naive)).fetch_one(&mut *tx).await)?;
    let value = plan_item_response(&item, task_response(&task)?);
    db(tx.commit().await)?;
    Ok((StatusCode::OK, Json(value)).into_response())
}
async fn reorder(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Query(query): Query<DateQuery>,
    Json(payload): Json<Reorder>,
) -> Result<Json<Value>, Failure> {
    let actor = actor_context(&headers, &state).await?;
    let date = query.date.unwrap_or_else(|| Utc::now().date_naive());
    if payload.task_ids.len() > 3
        || payload
            .task_ids
            .iter()
            .collect::<std::collections::HashSet<_>>()
            .len()
            != payload.task_ids.len()
    {
        return Err(Failure::BadRequest(
            "Meu dia aceita no máximo três compromissos diferentes.",
        ));
    }
    let mut tx = db(state.db.begin().await)?;
    let pid = plan_id(&mut tx, actor.company_id, &actor.user_id, date).await?;
    let rows = db(
        sqlx::query("SELECT * FROM daily_plan_items WHERE daily_plan_id=$1 FOR UPDATE")
            .bind(pid)
            .fetch_all(&mut *tx)
            .await,
    )?;
    let ids = payload
        .task_ids
        .iter()
        .copied()
        .collect::<std::collections::HashSet<_>>();
    for row in rows {
        let task_id: i32 = row
            .try_get("task_id")
            .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
        let status: String = row
            .try_get("commitment_status")
            .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
        if !ids.contains(&task_id) && status == "queued" {
            db(sqlx::query("UPDATE daily_plan_items SET commitment_status='displaced',updated_at=CURRENT_TIMESTAMP WHERE id=$1").bind(row.try_get::<i32,_>("id").map_err(|_|Failure::Api(crate::ApiError::Internal))?).execute(&mut *tx).await)?;
        }
    }
    for (pos, task_id) in payload.task_ids.iter().enumerate() {
        let task = get_task(&state, actor.company_id, *task_id).await?;
        let status: String = task
            .try_get("status")
            .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
        if !visible(&task, &actor.user_id)?
            || matches!(status.as_str(), "done" | "canceled" | "blocked")
        {
            return Err(Failure::NotFound(
                "Uma das tarefas não está disponível para este usuário.",
            ));
        }
        db(sqlx::query("INSERT INTO daily_plan_items(daily_plan_id,task_id,position,commitment_status,source,created_at,updated_at) VALUES($1,$2,$3,'queued','manual',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) ON CONFLICT(daily_plan_id,task_id) DO UPDATE SET position=EXCLUDED.position,commitment_status=CASE WHEN daily_plan_items.commitment_status='displaced' THEN 'queued' ELSE daily_plan_items.commitment_status END,updated_at=CURRENT_TIMESTAMP").bind(pid).bind(task_id).bind(pos as i32).execute(&mut *tx).await)?;
    }
    let value = state_value(&mut tx, actor.company_id, &actor.user_id, date, true).await?;
    db(tx.commit().await)?;
    Ok(Json(value))
}
async fn schedule(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Path(task_id): Path<i32>,
    Query(query): Query<DateQuery>,
    Json(payload): Json<Schedule>,
) -> Result<Json<Value>, Failure> {
    let actor = actor_context(&headers, &state).await?;
    if payload.scheduled_start_at.is_some() != payload.scheduled_end_at.is_some()
        || payload
            .scheduled_start_at
            .zip(payload.scheduled_end_at)
            .is_some_and(|(a, b)| b.naive() <= a.naive())
    {
        return Err(Failure::BadRequest(
            "Informe um intervalo planejado válido.",
        ));
    }
    ensure_editable_task(&state, &actor, task_id).await?;
    let date = query.date.unwrap_or_else(|| Utc::now().date_naive());
    let mut tx = db(state.db.begin().await)?;
    let pid = plan_id(&mut tx, actor.company_id, &actor.user_id, date).await?;
    let row=db(sqlx::query("UPDATE daily_plan_items SET scheduled_start_at=$3,scheduled_end_at=$4,updated_at=CURRENT_TIMESTAMP WHERE daily_plan_id=$1 AND task_id=$2 RETURNING id").bind(pid).bind(task_id).bind(payload.scheduled_start_at.map(ScheduleDateTime::naive)).bind(payload.scheduled_end_at.map(ScheduleDateTime::naive)).fetch_optional(&mut *tx).await)?;
    if row.is_none() {
        return Err(Failure::NotFound("Esta tarefa não está no Meu dia."));
    }
    record_activity(&mut tx,actor.company_id,task_id,&actor.user_id,"daily_plan_schedule_updated","web",None,None,None,json!({"scheduled_start_at":payload.scheduled_start_at.map(ScheduleDateTime::naive),"scheduled_end_at":payload.scheduled_end_at.map(ScheduleDateTime::naive)})).await?;
    let value = state_value(&mut tx, actor.company_id, &actor.user_id, date, true).await?;
    db(tx.commit().await)?;
    Ok(Json(value))
}
async fn remove_item(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Path(task_id): Path<i32>,
    Query(query): Query<DateQuery>,
) -> Result<Json<Value>, Failure> {
    let actor = actor_context(&headers, &state).await?;
    ensure_editable_task(&state, &actor, task_id).await?;
    let date = query.date.unwrap_or_else(|| Utc::now().date_naive());
    let mut tx = db(state.db.begin().await)?;
    let pid = plan_id(&mut tx, actor.company_id, &actor.user_id, date).await?;
    let row=db(sqlx::query("SELECT id,commitment_status FROM daily_plan_items WHERE daily_plan_id=$1 AND task_id=$2 FOR UPDATE").bind(pid).bind(task_id).fetch_optional(&mut *tx).await)?.ok_or(Failure::NotFound("Esta tarefa não está no Meu dia."))?;
    let status: String = row
        .try_get("commitment_status")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    if status == "active" {
        return Err(Failure::Conflict(
            "Pause o foco antes de remover este compromisso.",
        ));
    }
    db(sqlx::query("DELETE FROM daily_plan_items WHERE id=$1")
        .bind(
            row.try_get::<i32, _>("id")
                .map_err(|_| Failure::Api(crate::ApiError::Internal))?,
        )
        .execute(&mut *tx)
        .await)?;
    let value = state_value(&mut tx, actor.company_id, &actor.user_id, date, true).await?;
    db(tx.commit().await)?;
    Ok(Json(value))
}
async fn quick_capture(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Json(payload): Json<QuickCapture>,
) -> Result<Response, Failure> {
    let actor = actor_context(&headers, &state).await?;
    let title = payload.title.trim();
    if title.is_empty() || title.chars().count() > 255 {
        return Err(Failure::Unprocessable("O título é obrigatório."));
    }
    let priority = payload.priority.as_deref().unwrap_or("medium");
    if payload.position.is_some_and(|position| position < 0) {
        return Err(Failure::Unprocessable(
            "Input should be greater than or equal to 0.",
        ));
    }
    if !actor.is_superuser
        && !super::has_capability(&state, &actor, "tasks.create", "own", None).await?
    {
        return Err(Failure::Api(crate::ApiError::Forbidden));
    }
    let date = payload
        .local_date
        .unwrap_or_else(|| Utc::now().date_naive());
    let mut tx = db(state.db.begin().await)?;
    let pid = plan_id(&mut tx, actor.company_id, &actor.user_id, date).await?;
    let n:i64=db(sqlx::query_scalar("SELECT COUNT(*) FROM daily_plan_items WHERE daily_plan_id=$1 AND commitment_status IN ('queued','active')").bind(pid).fetch_one(&mut *tx).await)?;
    if n >= MAX_NEXT_COMMITMENTS {
        return Err(Failure::Conflict(
            "Meu dia aceita no máximo três próximos compromissos.",
        ));
    }
    let task=db(sqlx::query("INSERT INTO tasks(company_id,title,description,status,priority,approval_state,due_date,visibility_scope,owner_id,subtasks,tags,assignees,requires_evidence,version,created_at,updated_at) VALUES($1,$2,$3,'todo',$4,'not_required',$5,'personal',$6,'[]','[]','[]',FALSE,1,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) RETURNING *").bind(actor.company_id).bind(title).bind(payload.description).bind(priority).bind(payload.due_date).bind(&actor.user_id).fetch_one(&mut *tx).await)?;
    let id: i32 = task
        .try_get("id")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    record_activity(
        &mut tx,
        actor.company_id,
        id,
        &actor.user_id,
        "task_created",
        "web",
        None,
        None,
        Some("todo"),
        Value::Null,
    )
    .await?;
    db(sqlx::query("INSERT INTO daily_plan_items(daily_plan_id,task_id,position,commitment_status,source,created_at,updated_at) VALUES($1,$2,$3,'queued','manual',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)").bind(pid).bind(id).bind(payload.position.unwrap_or(0)).execute(&mut *tx).await)?;
    let value = state_value(&mut tx, actor.company_id, &actor.user_id, date, true).await?;
    db(tx.commit().await)?;
    Ok((StatusCode::CREATED, Json(value)).into_response())
}
