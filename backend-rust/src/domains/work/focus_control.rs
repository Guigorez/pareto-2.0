//! Task block and unblock commands, matching the persisted focus service contract.

use super::{
    actor_context,
    focus::{self, Failure},
};
use axum::{
    extract::{Path, State},
    http::HeaderMap,
    routing::{get, post},
    Json, Router,
};
use chrono::{Duration, NaiveDate, NaiveDateTime, Utc};
use serde::Deserialize;
use serde_json::Value;
use sqlx::{Postgres, Row, Transaction};
use std::{collections::HashSet, sync::Arc};

pub(super) fn router() -> Router<Arc<crate::AppState>> {
    Router::new()
        .route("/api/v1/tasks/:task_id/block", post(block))
        .route("/api/v1/tasks/:task_id/unblock", post(unblock))
        .route("/api/v1/tasks/:task_id/context", get(context))
}

#[derive(Deserialize)]
struct BlockCommand {
    #[serde(default = "default_reason")]
    reason: String,
    #[serde(default = "default_client")]
    source_client: String,
}

fn default_reason() -> String {
    "Bloqueio registrado no Modo Foco".to_owned()
}
fn default_client() -> String {
    "web".to_owned()
}
fn db<T>(result: Result<T, sqlx::Error>) -> Result<T, Failure> {
    result.map_err(|_| Failure::Api(crate::ApiError::Internal))
}

async fn editable_task(
    state: &crate::AppState,
    actor: &super::ActorContext,
    task_id: i32,
    tx: &mut Transaction<'_, Postgres>,
) -> Result<sqlx::postgres::PgRow, Failure> {
    let task = db(sqlx::query(
        "SELECT * FROM tasks WHERE id=$1 AND company_id=$2 AND archived_at IS NULL FOR UPDATE",
    )
    .bind(task_id)
    .bind(actor.company_id)
    .fetch_optional(&mut **tx)
    .await)?
    .ok_or(Failure::NotFound("Task not found"))?;
    if !focus::visible(&task, &actor.user_id)? {
        return Err(Failure::NotFound("Task not found"));
    }
    if !focus::editable(state, actor, &task).await? {
        return Err(Failure::Api(crate::ApiError::Forbidden));
    }
    Ok(task)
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
    payload: Option<Value>,
) -> Result<(), Failure> {
    db(sqlx::query("INSERT INTO task_activity(company_id,task_id,actor_id,event_type,source_client,reason,from_status,to_status,payload,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,CURRENT_TIMESTAMP)")
        .bind(company).bind(task).bind(actor).bind(kind).bind(client).bind(reason).bind(from).bind(to).bind(payload.map(|value| value.to_string())).execute(&mut **tx).await)?;
    Ok(())
}

async fn block(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Path(task_id): Path<i32>,
    Json(payload): Json<BlockCommand>,
) -> Result<Json<Value>, Failure> {
    if payload.reason.chars().count() < 3 || payload.reason.chars().count() > 255 {
        return Err(Failure::Unprocessable(
            "reason must contain 3 to 255 characters",
        ));
    }
    if payload.source_client.chars().count() > 24 {
        return Err(Failure::Unprocessable(
            "source_client must contain at most 24 characters",
        ));
    }
    let reason = payload
        .reason
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    let actor = actor_context(&headers, &state).await?;
    let mut tx = db(state.db.begin().await)?;
    let task = editable_task(&state, &actor, task_id, &mut tx).await?;
    let current: String = task
        .try_get("status")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    if current == "blocked" {
        let response = super::tasks::task_response(&task).map_err(Failure::Api)?;
        db(tx.commit().await)?;
        return Ok(Json(response));
    }
    if matches!(current.as_str(), "done" | "canceled") {
        return Err(Failure::BadRequest(
            "Não é possível bloquear uma tarefa encerrada.",
        ));
    }
    if ![
        "backlog",
        "inbox",
        "planned",
        "todo",
        "in_progress",
        "waiting_third_party",
        "review",
    ]
    .contains(&current.as_str())
    {
        return Err(Failure::BadRequest("Estado atual de tarefa inválido."));
    }
    let updated = db(sqlx::query("UPDATE tasks SET status='blocked',blocked_from_status=$3,blocked_at=CURRENT_TIMESTAMP,blocked_by=$4,blocked_reason=$5,updated_at=CURRENT_TIMESTAMP,version=version+1 WHERE id=$1 AND company_id=$2 RETURNING *")
        .bind(task_id).bind(actor.company_id).bind(&current).bind(&actor.user_id).bind(if reason.is_empty(){None}else{Some(reason.as_str())}).fetch_one(&mut *tx).await)?;

    let sessions = db(sqlx::query("UPDATE focus_sessions SET ended_at=CURRENT_TIMESTAMP,end_reason='blocked',updated_at=CURRENT_TIMESTAMP WHERE company_id=$1 AND task_id=$2 AND ended_at IS NULL RETURNING user_id,source_client")
        .bind(actor.company_id).bind(task_id).fetch_all(&mut *tx).await)?;
    for session in sessions {
        let user: String = session
            .try_get("user_id")
            .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
        let client: String = session
            .try_get("source_client")
            .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
        record_activity(
            &mut tx,
            actor.company_id,
            task_id,
            &user,
            "focus_ended_blocked",
            &client,
            Some(&payload.reason),
            None,
            None,
            Some(serde_json::json!({"blocked_by":actor.user_id})),
        )
        .await?;
    }
    db(sqlx::query("UPDATE daily_plan_items i SET commitment_status='blocked',updated_at=CURRENT_TIMESTAMP FROM daily_plans p WHERE p.id=i.daily_plan_id AND p.company_id=$1 AND i.task_id=$2 AND i.commitment_status IN ('queued','active')")
        .bind(actor.company_id).bind(task_id).execute(&mut *tx).await)?;
    record_activity(
        &mut tx,
        actor.company_id,
        task_id,
        &actor.user_id,
        "task_blocked",
        &payload.source_client,
        Some(&payload.reason),
        Some(&current),
        Some("blocked"),
        None,
    )
    .await?;
    db(tx.commit().await)?;
    super::tasks::task_response(&updated)
        .map(Json)
        .map_err(Failure::Api)
}

async fn unblock(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Path(task_id): Path<i32>,
) -> Result<Json<Value>, Failure> {
    let actor = actor_context(&headers, &state).await?;
    let mut tx = db(state.db.begin().await)?;
    let task = editable_task(&state, &actor, task_id, &mut tx).await?;
    let current: String = task
        .try_get("status")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    if current != "blocked" {
        let response = super::tasks::task_response(&task).map_err(Failure::Api)?;
        db(tx.commit().await)?;
        return Ok(Json(response));
    }
    let previous: Option<String> = task
        .try_get("blocked_from_status")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    let restored = previous
        .filter(|value| {
            value != "blocked"
                && [
                    "backlog",
                    "inbox",
                    "planned",
                    "todo",
                    "in_progress",
                    "waiting_third_party",
                    "review",
                    "done",
                    "canceled",
                ]
                .contains(&value.as_str())
        })
        .unwrap_or_else(|| "todo".to_owned());
    let updated = db(sqlx::query("UPDATE tasks SET status=$3,blocked_from_status=NULL,blocked_at=NULL,blocked_by=NULL,blocked_reason=NULL,updated_at=CURRENT_TIMESTAMP,version=version+1 WHERE id=$1 AND company_id=$2 RETURNING *")
        .bind(task_id).bind(actor.company_id).bind(&restored).fetch_one(&mut *tx).await)?;
    db(sqlx::query("UPDATE daily_plan_items i SET commitment_status='queued',updated_at=CURRENT_TIMESTAMP FROM daily_plans p WHERE p.id=i.daily_plan_id AND p.company_id=$1 AND i.task_id=$2 AND i.commitment_status='blocked'")
        .bind(actor.company_id).bind(task_id).execute(&mut *tx).await)?;
    record_activity(
        &mut tx,
        actor.company_id,
        task_id,
        &actor.user_id,
        "task_unblocked",
        "web",
        Some("Desbloqueio registrado"),
        Some("blocked"),
        Some(&restored),
        None,
    )
    .await?;
    db(tx.commit().await)?;
    super::tasks::task_response(&updated)
        .map(Json)
        .map_err(Failure::Api)
}

fn parse_json(raw: Option<String>) -> Value {
    raw.and_then(|value| serde_json::from_str(&value).ok())
        .unwrap_or_else(|| serde_json::json!([]))
}

fn words(value: &str) -> String {
    value.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn context_action(key: &str, label: &str, allowed: bool, reason: Option<&str>) -> Value {
    serde_json::json!({"key":key,"label":label,"allowed":allowed,"reason":reason})
}

async fn normalize_legacy_checklist(
    state: &crate::AppState,
    company_id: i64,
    task_id: i32,
    task: &sqlx::postgres::PgRow,
) -> Result<(), Failure> {
    let legacy_subtasks = parse_json(
        task.try_get("subtasks")
            .map_err(|_| Failure::Api(crate::ApiError::Internal))?,
    );
    let mut tx = db(state.db.begin().await)?;
    let plan = db(sqlx::query("SELECT id,completion_criteria FROM task_focus_plans WHERE company_id=$1 AND task_id=$2 FOR UPDATE")
        .bind(company_id).bind(task_id).fetch_optional(&mut *tx).await)?;
    let legacy_criteria = plan
        .as_ref()
        .map(|row| -> Result<Value, Failure> {
            Ok(parse_json(
                row.try_get("completion_criteria")
                    .map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            ))
        })
        .transpose()?
        .unwrap_or_else(|| serde_json::json!([]));
    let rows = db(sqlx::query("SELECT id,title,required,completed,completed_by,completed_at FROM task_checklist_items WHERE company_id=$1 AND task_id=$2 ORDER BY position,id FOR UPDATE")
        .bind(company_id).bind(task_id).fetch_all(&mut *tx).await)?;
    let mut existing = Vec::new();
    for row in rows {
        existing.push((
            row.try_get::<i32, _>("id")
                .map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            row.try_get::<String, _>("title")
                .map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            row.try_get::<bool, _>("required")
                .map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            row.try_get::<bool, _>("completed")
                .map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            row.try_get::<Option<String>, _>("completed_by")
                .map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            row.try_get::<Option<NaiveDateTime>, _>("completed_at")
                .map_err(|_| Failure::Api(crate::ApiError::Internal))?,
        ));
    }
    let mut matched = HashSet::<i32>::new();
    let mut next_position = db(sqlx::query_scalar::<_, Option<i32>>(
        "SELECT max(position) FROM task_checklist_items WHERE company_id=$1 AND task_id=$2",
    )
    .bind(company_id)
    .bind(task_id)
    .fetch_one(&mut *tx)
    .await)?
    .unwrap_or(-1)
        + 1;
    let mut legacy_items = Vec::<Value>::new();
    if let Some(items) = legacy_criteria.as_array() {
        legacy_items.extend(items.iter().cloned());
    }
    let subtasks_present = legacy_subtasks
        .as_array()
        .is_some_and(|items| !items.is_empty());
    if let Some(items) = legacy_subtasks.as_array() {
        legacy_items.extend(items.iter().cloned());
    }
    for item in legacy_items {
        let Some(title) = item
            .get("title")
            .and_then(Value::as_str)
            .map(words)
            .filter(|title| !title.is_empty())
        else {
            continue;
        };
        let required = item
            .get("required")
            .and_then(Value::as_bool)
            .unwrap_or(true);
        let completed = item
            .get("completed")
            .and_then(Value::as_bool)
            .unwrap_or(false);
        let completed_by = item
            .get("completed_by")
            .filter(|value| !value.is_null())
            .map(|value| {
                value
                    .as_str()
                    .map(str::to_owned)
                    .unwrap_or_else(|| value.to_string())
            });
        let completed_at = item
            .get("completed_at")
            .and_then(Value::as_str)
            .and_then(|raw| {
                chrono::DateTime::parse_from_rfc3339(raw)
                    .ok()
                    .map(|value| value.naive_utc())
                    .or_else(|| NaiveDateTime::parse_from_str(raw, "%Y-%m-%dT%H:%M:%S%.f").ok())
            })
            .or_else(|| completed.then(|| Utc::now().naive_utc()));
        let requested_id = item
            .get("id")
            .and_then(|value| {
                value
                    .as_i64()
                    .or_else(|| value.as_str().and_then(|raw| raw.parse::<i64>().ok()))
            })
            .and_then(|value| i32::try_from(value).ok());
        let candidate = requested_id
            .and_then(|id| {
                existing
                    .iter()
                    .position(|row| row.0 == id && !matched.contains(&row.0))
            })
            .or_else(|| {
                existing.iter().position(|row| {
                    row.1.trim().eq_ignore_ascii_case(&title) && !matched.contains(&row.0)
                })
            });
        if let Some(index) = candidate {
            let (id, old_required, old_completed, old_by, old_at) = {
                let row = &existing[index];
                (row.0, row.2, row.3, row.4.clone(), row.5)
            };
            let mut new_required = old_required;
            let mut new_completed = old_completed;
            let mut new_by = old_by.clone();
            let mut new_at = old_at;
            if required && !new_required {
                new_required = true;
            }
            if required && !completed && new_completed {
                new_completed = false;
                new_by = None;
                new_at = None;
            } else if completed && !new_completed {
                new_completed = true;
                if completed_by.is_some() {
                    new_by = completed_by.clone();
                }
                if completed_at.is_some() {
                    new_at = completed_at;
                }
            }
            if new_by.is_none() && completed_by.is_some() {
                new_by = completed_by.clone();
            }
            if new_at.is_none() && completed_at.is_some() {
                new_at = completed_at;
            }
            if new_required != old_required
                || new_completed != old_completed
                || new_by != old_by
                || new_at != old_at
            {
                db(sqlx::query("UPDATE task_checklist_items SET required=$3,completed=$4,completed_by=$5,completed_at=$6,updated_at=CURRENT_TIMESTAMP WHERE id=$1 AND company_id=$2")
                    .bind(id).bind(company_id).bind(new_required).bind(new_completed).bind(new_by.clone()).bind(new_at).execute(&mut *tx).await)?;
                existing[index].2 = new_required;
                existing[index].3 = new_completed;
                existing[index].4 = new_by;
                existing[index].5 = new_at;
            }
            matched.insert(id);
        } else {
            let completed_at = if completed {
                completed_at.or_else(|| Some(Utc::now().naive_utc()))
            } else {
                None
            };
            let inserted = db(sqlx::query("INSERT INTO task_checklist_items(company_id,task_id,title,position,required,completed,completed_by,completed_at,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) RETURNING id")
                .bind(company_id).bind(task_id).bind(&title).bind(next_position).bind(required).bind(completed).bind(completed_by.clone()).bind(completed_at).fetch_one(&mut *tx).await)?;
            let id: i32 = inserted
                .try_get("id")
                .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
            existing.push((id, title, required, completed, completed_by, completed_at));
            matched.insert(id);
            next_position += 1;
        }
    }
    if let Some(plan) = plan {
        let completion_criteria: Option<String> = plan
            .try_get("completion_criteria")
            .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
        if completion_criteria
            .as_deref()
            .is_some_and(|raw| raw != "[]")
        {
            db(sqlx::query("UPDATE task_focus_plans SET completion_criteria='[]',updated_at=CURRENT_TIMESTAMP WHERE id=$1")
                .bind(plan.try_get::<i32,_>("id").map_err(|_| Failure::Api(crate::ApiError::Internal))?).execute(&mut *tx).await)?;
        }
    }
    if subtasks_present {
        db(sqlx::query("UPDATE tasks SET subtasks='[]',updated_at=CURRENT_TIMESTAMP WHERE id=$1 AND company_id=$2")
            .bind(task_id).bind(company_id).execute(&mut *tx).await)?;
    }
    db(tx.commit().await)
}

async fn context(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Path(task_id): Path<i32>,
) -> Result<Json<Value>, Failure> {
    let actor = actor_context(&headers, &state).await?;
    let task = db(sqlx::query(
        "SELECT * FROM tasks WHERE id=$1 AND company_id=$2 AND archived_at IS NULL",
    )
    .bind(task_id)
    .bind(actor.company_id)
    .fetch_optional(&state.db)
    .await)?
    .ok_or(Failure::NotFound("Task not found"))?;
    if !focus::visible(&task, &actor.user_id)? {
        return Err(Failure::NotFound("Task not found"));
    }
    let legacy_subtasks = parse_json(
        task.try_get("subtasks")
            .map_err(|_| Failure::Api(crate::ApiError::Internal))?,
    );
    let mut normalized_subtasks = Vec::new();
    if let Some(items) = legacy_subtasks.as_array() {
        for (index, item) in items.iter().enumerate() {
            let Some(raw_title) = item.get("title").and_then(Value::as_str) else {
                continue;
            };
            let cleaned = words(raw_title);
            if cleaned.is_empty() {
                continue;
            }
            normalized_subtasks.push(serde_json::json!({
                "id": item.get("id").filter(|id| !id.is_null() && id.as_str().map(|value| !value.is_empty()).unwrap_or(true)).map(|id| id.as_str().map(str::to_owned).unwrap_or_else(|| id.to_string())).unwrap_or_else(|| format!("subtask-{}", index + 1)),
                "title": cleaned,
                "completed": item.get("completed").and_then(Value::as_bool).unwrap_or(false)
            }));
            if normalized_subtasks.len() == 50 {
                break;
            }
        }
    }
    normalize_legacy_checklist(&state, actor.company_id, task_id, &task).await?;
    let task = db(sqlx::query(
        "SELECT * FROM tasks WHERE id=$1 AND company_id=$2 AND archived_at IS NULL",
    )
    .bind(task_id)
    .bind(actor.company_id)
    .fetch_optional(&state.db)
    .await)?
    .ok_or(Failure::NotFound("Task not found"))?;
    let task_value = super::tasks::task_response(&task).map_err(Failure::Api)?;
    let status: String = task
        .try_get("status")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    let version: i32 = task
        .try_get("version")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    let scope: String = task
        .try_get("visibility_scope")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    let team_id: Option<String> = task
        .try_get("team_id")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    let checklist_rows = db(sqlx::query("SELECT id,title,position,required,completed,completed_by,completed_at FROM task_checklist_items WHERE company_id=$1 AND task_id=$2 ORDER BY position,id LIMIT 100")
        .bind(actor.company_id).bind(task_id).fetch_all(&state.db).await)?;
    let mut checklist = Vec::new();
    for item in checklist_rows {
        checklist.push(serde_json::json!({
            "id": item.try_get::<i32,_>("id").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            "title": item.try_get::<String,_>("title").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            "position": item.try_get::<i32,_>("position").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            "required": item.try_get::<bool,_>("required").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            "completed": item.try_get::<bool,_>("completed").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            "completed_by": item.try_get::<Option<String>,_>("completed_by").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            "completed_at": item.try_get::<Option<NaiveDateTime>,_>("completed_at").map_err(|_| Failure::Api(crate::ApiError::Internal))?
        }));
    }
    if checklist.is_empty() {
        for (position, item) in normalized_subtasks.iter().enumerate().take(100) {
            checklist.push(serde_json::json!({"id":null,"title":item["title"],"position":position,"required":true,"completed":item["completed"],"completed_by":null,"completed_at":null}));
        }
    }

    let dep_rows = db(sqlx::query("SELECT d.id,d.task_id,d.depends_on_task_id,d.dependency_type,p.title,p.status,p.visibility_scope,p.owner_id FROM task_dependencies d JOIN tasks p ON p.id=d.depends_on_task_id AND p.company_id=d.company_id WHERE d.company_id=$1 AND d.task_id=$2 AND p.archived_at IS NULL ORDER BY d.created_at,d.id")
        .bind(actor.company_id).bind(task_id).fetch_all(&state.db).await)?;
    let mut dependencies = Vec::new();
    for dep in dep_rows {
        if !focus::visible(&dep, &actor.user_id)? {
            continue;
        }
        let prerequisite_status: String = dep
            .try_get("status")
            .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
        dependencies.push(serde_json::json!({
            "id": dep.try_get::<i32,_>("id").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            "task_id": dep.try_get::<i32,_>("task_id").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            "depends_on_task_id": dep.try_get::<i32,_>("depends_on_task_id").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            "dependency_type": dep.try_get::<String,_>("dependency_type").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            "title": dep.try_get::<String,_>("title").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            "status": prerequisite_status,
            "is_satisfied": prerequisite_status == "done"
        }));
    }

    let assignee_data = parse_json(
        task.try_get("assignees")
            .map_err(|_| Failure::Api(crate::ApiError::Internal))?,
    );
    let mut assignees = Vec::new();
    if let Some(items) = assignee_data.as_array() {
        for item in items {
            let Some(id) = item.get("id").filter(|id| !id.is_null()) else {
                continue;
            };
            assignees.push(serde_json::json!({
                "id": if let Some(value)=id.as_str(){value.to_owned()}else{id.to_string()},
                "name": words(item.get("name").and_then(Value::as_str).unwrap_or("Usuário")).as_str(),
                "avatar": item.get("avatar").cloned().unwrap_or(Value::Null),
                "role": item.get("role").cloned().unwrap_or(Value::Null)
            }));
            if assignees.len() == 25 {
                break;
            }
        }
    }

    let responsibility_id: Option<i32> = task
        .try_get("responsibility_id")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    let responsibility = if let Some(responsibility_id) = responsibility_id {
        if let Some(row) = db(sqlx::query("SELECT id,name,description,team_id,function_id FROM operational_responsibilities WHERE id=$1 AND company_id=$2")
            .bind(responsibility_id).bind(actor.company_id).fetch_optional(&state.db).await)? {
            Some(serde_json::json!({
                "id": row.try_get::<i32,_>("id").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
                "name": row.try_get::<String,_>("name").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
                "description": row.try_get::<Option<String>,_>("description").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
                "team_id": row.try_get::<Option<i32>,_>("team_id").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
                "function_id": row.try_get::<Option<i32>,_>("function_id").map_err(|_| Failure::Api(crate::ApiError::Internal))?
            }))
        } else { None }
    } else {
        None
    };

    let plan = db(sqlx::query(
        "SELECT * FROM task_focus_plans WHERE company_id=$1 AND task_id=$2",
    )
    .bind(actor.company_id)
    .bind(task_id)
    .fetch_optional(&state.db)
    .await)?;
    let focus_plan = if let Some(plan) = plan {
        let stored_criteria = parse_json(
            plan.try_get("completion_criteria")
                .map_err(|_| Failure::Api(crate::ApiError::Internal))?,
        );
        let criteria = if checklist.is_empty() {
            stored_criteria
        } else {
            checklist.iter().map(|item| serde_json::json!({
            "id": item["id"].as_i64().map(|id| id.to_string()).unwrap_or_else(|| format!("crit-{}", item["position"].as_i64().unwrap_or(0)+1)),
            "title": item["title"], "completed": item["completed"], "required": item["required"]
        })).collect::<Vec<_>>().into()
        };
        Some(serde_json::json!({
            "id": plan.try_get::<i32,_>("id").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            "task_id": task_id,
            "objective": plan.try_get::<String,_>("objective").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            "next_action": plan.try_get::<Option<String>,_>("next_action").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            "completion_criteria": criteria,
            "evidence": parse_json(plan.try_get("evidence").map_err(|_| Failure::Api(crate::ApiError::Internal))?),
            "source": plan.try_get::<String,_>("source").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            "version": plan.try_get::<i32,_>("version").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            "created_by": plan.try_get::<String,_>("created_by").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            "updated_by": plan.try_get::<String,_>("updated_by").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            "created_at": plan.try_get::<NaiveDateTime,_>("created_at").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            "updated_at": plan.try_get::<NaiveDateTime,_>("updated_at").map_err(|_| Failure::Api(crate::ApiError::Internal))?
        }))
    } else {
        None
    };

    let request = db(sqlx::query("SELECT id,requested_by,requested_at,submitted_task_version FROM task_approval_requests WHERE company_id=$1 AND task_id=$2 ORDER BY created_at DESC,id DESC LIMIT 1")
        .bind(actor.company_id).bind(task_id).fetch_optional(&state.db).await)?;
    let decisions_rows = db(sqlx::query("SELECT id,request_id,decision,decided_by,reason,evaluated_task_version,created_at FROM task_approval_decisions WHERE company_id=$1 AND task_id=$2 ORDER BY created_at DESC,id DESC LIMIT 10")
        .bind(actor.company_id).bind(task_id).fetch_all(&state.db).await)?;
    let mut decisions = Vec::new();
    for decision in decisions_rows {
        decisions.push(serde_json::json!({
            "id": decision.try_get::<i32,_>("id").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            "request_id": decision.try_get::<i32,_>("request_id").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            "decision": decision.try_get::<String,_>("decision").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            "decided_by": decision.try_get::<Option<String>,_>("decided_by").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            "reason": decision.try_get::<Option<String>,_>("reason").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            "evaluated_task_version": decision.try_get::<i32,_>("evaluated_task_version").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            "created_at": decision.try_get::<NaiveDateTime,_>("created_at").map_err(|_| Failure::Api(crate::ApiError::Internal))?
        }));
    }
    let requested_by = if let Some(request) = &request {
        request
            .try_get::<Option<String>, _>("requested_by")
            .map_err(|_| Failure::Api(crate::ApiError::Internal))?
    } else {
        task.try_get::<Option<String>, _>("approval_requested_by")
            .map_err(|_| Failure::Api(crate::ApiError::Internal))?
    };
    let approval = serde_json::json!({
        "state": task.try_get::<String,_>("approval_state").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
        "request_id": request.as_ref().map(|r| r.try_get::<i32,_>("id")).transpose().map_err(|_| Failure::Api(crate::ApiError::Internal))?,
        "requested_by": requested_by,
        "requested_at": if let Some(request)=&request { Some(request.try_get::<NaiveDateTime,_>("requested_at").map_err(|_| Failure::Api(crate::ApiError::Internal))?) } else { task.try_get::<Option<NaiveDateTime>,_>("approval_requested_at").map_err(|_| Failure::Api(crate::ApiError::Internal))? },
        "submitted_task_version": request.as_ref().map(|r| r.try_get::<i32,_>("submitted_task_version")).transpose().map_err(|_| Failure::Api(crate::ApiError::Internal))?,
        "latest_decision": decisions.first().cloned().unwrap_or(Value::Null),
        "decisions": decisions
    });

    let can_edit = focus::editable(&state, &actor, &task).await?;
    let own_scope = matches!(scope.as_str(), "personal" | "private");
    let capability_scope = if scope == "general" {
        "company"
    } else {
        "team"
    };
    let can_supervise = super::has_capability(
        &state,
        &actor,
        "tasks.assign",
        capability_scope,
        team_id.as_deref(),
    )
    .await?
        || super::has_capability(
            &state,
            &actor,
            "tasks.approve",
            capability_scope,
            team_id.as_deref(),
        )
        .await?;
    let can_approve = super::has_capability(
        &state,
        &actor,
        "tasks.approve",
        if own_scope { "own" } else { capability_scope },
        if scope == "team" {
            team_id.as_deref()
        } else {
            None
        },
    )
    .await?
        && !(requested_by.as_deref() == Some(actor.user_id.as_str()));
    let terminal = matches!(status.as_str(), "done" | "canceled");
    let approval_state: String = task
        .try_get("approval_state")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    let due_date: Option<NaiveDate> = task
        .try_get("due_date")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    let updated_at: NaiveDateTime = task
        .try_get("updated_at")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    let now = Utc::now();

    let mut missing = Vec::<String>::new();
    if team_id.is_none() {
        missing.push("team".into());
    }
    if responsibility.is_none() {
        missing.push("responsibility".into());
    }
    let owner_id: Option<String> = task
        .try_get("owner_id")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    if owner_id.is_none() && assignees.is_empty() {
        missing.push("responsible".into());
    }
    if due_date.is_none() {
        missing.push("due_date".into());
    }
    if focus_plan.is_none() {
        missing.push("focus_plan".into());
    }
    if checklist.is_empty() {
        missing.push("checklist".into());
    }
    let incomplete = checklist.iter().any(|item| {
        item["required"].as_bool().unwrap_or(true) && !item["completed"].as_bool().unwrap_or(false)
    });
    if incomplete {
        missing.push("incomplete_checklist".into());
    }
    if dependencies.iter().any(|item| {
        item["dependency_type"] == "blocks" && !item["is_satisfied"].as_bool().unwrap_or(false)
    }) {
        missing.push("dependencies".into());
    }

    let mut risks = Vec::<Value>::new();
    if owner_id.is_none() && assignees.is_empty() {
        risks.push(serde_json::json!({"code":"unassigned","label":"Sem responsável definido","severity":"warning"}));
    }
    if status == "blocked" {
        risks.push(
            serde_json::json!({"code":"blocked","label":"Tarefa bloqueada","severity":"critical"}),
        );
    }
    if approval_state == "changes_requested" {
        risks.push(serde_json::json!({"code":"changes_requested","label":"Aguardando correções","severity":"warning"}));
    }
    if let Some(due) = due_date.filter(|_| !terminal) {
        if due < now.date_naive() {
            risks.push(
                serde_json::json!({"code":"overdue","label":"Prazo vencido","severity":"critical"}),
            );
        } else if due <= now.date_naive() + Duration::days(2) {
            risks.push(
                serde_json::json!({"code":"due_soon","label":"Prazo próximo","severity":"warning"}),
            );
        }
    }
    if !terminal && updated_at < (now - Duration::days(3)).naive_utc() {
        risks.push(serde_json::json!({"code":"stale","label":"Sem atualização há mais de 3 dias","severity":"info"}));
    }
    if incomplete {
        risks.push(serde_json::json!({"code":"incomplete_checklist","label":"Checklist obrigatório pendente","severity":"warning"}));
    }
    if dependencies.iter().any(|item| {
        item["dependency_type"] == "blocks" && !item["is_satisfied"].as_bool().unwrap_or(false)
    }) {
        risks.push(serde_json::json!({"code":"blocked_by_dependency","label":"Aguardando tarefa predecessora","severity":"critical"}));
    }

    let self_approval = requested_by.as_deref() == Some(actor.user_id.as_str());
    let actions = vec![
        context_action(
            "start_focus",
            "Iniciar foco",
            can_edit && !terminal && status != "blocked",
            if terminal || status == "blocked" {
                Some("A tarefa está bloqueada ou encerrada.")
            } else if !can_edit {
                Some("Você não pode editar esta tarefa.")
            } else {
                None
            },
        ),
        context_action(
            "edit_task",
            "Editar tarefa",
            can_edit,
            if can_edit {
                None
            } else {
                Some("Você não pode editar esta tarefa.")
            },
        ),
        context_action(
            "submit_review",
            "Enviar para revisão",
            can_edit && !["pending", "approved"].contains(&approval_state.as_str()),
            if ["pending", "approved"].contains(&approval_state.as_str()) {
                Some("A tarefa já está aguardando ou possui uma aprovação ativa.")
            } else if !can_edit {
                Some("Você não pode alterar esta tarefa.")
            } else {
                None
            },
        ),
        context_action(
            "assign_task",
            "Delegar tarefa",
            can_supervise,
            if can_supervise {
                None
            } else {
                Some("Autoridade de supervisão necessária.")
            },
        ),
        context_action(
            "approve_review",
            "Aprovar revisão",
            can_approve && approval_state == "pending",
            if approval_state != "pending" {
                Some("Não há revisão pendente.")
            } else if self_approval {
                Some("A pessoa que enviou a entrega não pode aprová-la.")
            } else if !can_approve {
                Some("Autoridade de aprovação necessária.")
            } else {
                None
            },
        ),
        context_action(
            "block_task",
            "Bloquear tarefa",
            can_edit && !terminal && status != "blocked",
            if terminal || status == "blocked" {
                Some("A tarefa está encerrada ou já bloqueada.")
            } else if !can_edit {
                Some("Você não pode editar esta tarefa.")
            } else {
                None
            },
        ),
        context_action(
            "unblock_task",
            "Desbloquear tarefa",
            can_edit && status == "blocked",
            if status != "blocked" {
                Some("A tarefa não está bloqueada.")
            } else if !can_edit {
                Some("Você não pode editar esta tarefa.")
            } else {
                None
            },
        ),
        context_action(
            "reopen_review",
            "Reabrir entrega",
            can_approve && approval_state == "approved",
            if approval_state != "approved" {
                Some("Somente uma entrega aprovada pode ser reaberta.")
            } else if !can_approve {
                Some("Autoridade de aprovação necessária.")
            } else {
                None
            },
        ),
    ];

    let rows = db(sqlx::query("SELECT id,actor_id,event_type,source_client,reason,from_status,to_status,payload,created_at FROM task_activity WHERE company_id=$1 AND task_id=$2 ORDER BY created_at DESC,id DESC LIMIT 10")
        .bind(actor.company_id).bind(task_id).fetch_all(&state.db).await)?;
    let mut recent_activity = Vec::new();
    for activity in rows {
        let payload: Option<String> = activity
            .try_get("payload")
            .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
        recent_activity.push(serde_json::json!({
            "id": activity.try_get::<i32,_>("id").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            "task_id": task_id,
            "actor_id": activity.try_get::<String,_>("actor_id").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            "event_type": activity.try_get::<String,_>("event_type").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            "source_client": activity.try_get::<String,_>("source_client").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            "reason": activity.try_get::<Option<String>,_>("reason").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            "from_status": activity.try_get::<Option<String>,_>("from_status").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            "to_status": activity.try_get::<Option<String>,_>("to_status").map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            "payload": payload.map(|raw| match serde_json::from_str::<Value>(&raw) {
                Ok(value) if value.is_object() => value,
                Ok(value) => serde_json::json!({"value":value}),
                Err(_) => serde_json::json!({"raw":raw}),
            }),
            "created_at": activity.try_get::<NaiveDateTime,_>("created_at").map_err(|_| Failure::Api(crate::ApiError::Internal))?
        }));
    }
    let next_action = checklist
        .iter()
        .find(|item| {
            item["required"].as_bool().unwrap_or(true)
                && !item["completed"].as_bool().unwrap_or(false)
        })
        .and_then(|item| item["title"].as_str())
        .map(str::to_owned)
        .or_else(|| {
            focus_plan
                .as_ref()
                .and_then(|plan| plan["next_action"].as_str())
                .map(str::to_owned)
        })
        .or_else(|| {
            normalized_subtasks
                .iter()
                .find(|item| !item["completed"].as_bool().unwrap_or(false))
                .and_then(|item| item["title"].as_str())
                .map(str::to_owned)
        })
        .or_else(|| match status.as_str() {
            "blocked" => Some("Remover o bloqueio ou registrar o impedimento.".into()),
            "todo" => Some("Iniciar a execução da tarefa.".into()),
            "in_progress" => Some("Atualizar o progresso ou concluir a entrega.".into()),
            _ if approval_state == "pending" => Some("Aguardar a decisão da supervisão.".into()),
            _ if approval_state == "changes_requested" => {
                Some("Aplicar os ajustes solicitados e reenviar para revisão.".into())
            }
            "done" => Some("Revisar a entrega e registrar evidência, se necessário.".into()),
            _ => None,
        });
    Ok(Json(serde_json::json!({
        "context_version":"3", "generated_at":now, "task":task_value, "task_version":version,
        "focus_plan":focus_plan, "next_action":next_action, "subtasks":normalized_subtasks,
        "checklist":checklist, "dependencies":dependencies, "assignees":assignees,
        "responsibility":responsibility, "approval":approval, "risks":risks,
        "missing_context":missing, "next_actions":actions, "allowed_actions":actions,
        "recent_activity":recent_activity
    })))
}
