//! Task focus plan HTTP contract, ported from `tasks.focus_router`.

use super::{actor_context, focus};
use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Json, Router,
};
use chrono::{NaiveDateTime, Utc};
use serde::{Deserialize, Deserializer};
use serde_json::{json, Value};
use sqlx::{Postgres, Row, Transaction};
use std::{
    collections::{HashMap, HashSet},
    sync::Arc,
};

#[derive(Debug)]
enum Failure {
    Api(crate::ApiError),
    NotFound,
    Forbidden,
    BadRequest(&'static str),
    Unprocessable(&'static str),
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
            Self::Forbidden => (
                StatusCode::FORBIDDEN,
                Json(json!({"detail":"Você não pode alterar o plano desta tarefa."})),
            )
                .into_response(),
            Self::BadRequest(message) => {
                (StatusCode::BAD_REQUEST, Json(json!({"detail":message}))).into_response()
            }
            Self::Unprocessable(message) => (
                StatusCode::UNPROCESSABLE_ENTITY,
                Json(json!({"detail":message})),
            )
                .into_response(),
        }
    }
}
impl From<crate::ApiError> for Failure {
    fn from(error: crate::ApiError) -> Self {
        Self::Api(error)
    }
}
fn db<T>(result: Result<T, sqlx::Error>) -> Result<T, Failure> {
    result.map_err(|_| Failure::Api(crate::ApiError::Internal))
}

#[derive(Deserialize)]
struct Update {
    #[serde(default)]
    objective: Patch<String>,
    #[serde(default)]
    next_action: Patch<String>,
    #[serde(default)]
    completion_criteria: Patch<Vec<Criterion>>,
    #[serde(default)]
    evidence: Patch<Vec<Evidence>>,
    source: Option<String>,
}
enum Patch<T> {
    Missing,
    Null,
    Value(T),
}
impl<T> Default for Patch<T> {
    fn default() -> Self {
        Self::Missing
    }
}
impl<'de, T: Deserialize<'de>> Deserialize<'de> for Patch<T> {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        Ok(match Option::<T>::deserialize(deserializer)? {
            Some(value) => Self::Value(value),
            None => Self::Null,
        })
    }
}
#[derive(Deserialize)]
struct Criterion {
    id: String,
    title: String,
    #[serde(default)]
    completed: bool,
    #[serde(default = "yes")]
    required: bool,
}
#[derive(Deserialize)]
struct Evidence {
    id: String,
    title: String,
    note: Option<String>,
    url: Option<String>,
    created_at: Option<String>,
}
fn yes() -> bool {
    true
}

pub(super) fn router() -> Router<Arc<crate::AppState>> {
    Router::new().route(
        "/api/v1/tasks/:task_id/focus-plan",
        get(get_plan).put(put_plan),
    )
}

async fn get_plan(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Path(task_id): Path<i32>,
) -> Result<Json<Value>, Failure> {
    let actor = actor_context(&headers, &state).await?;
    let mut tx = db(state.db.begin().await)?;
    let value = load_plan(&mut tx, &state, &actor, task_id).await?;
    db(tx.commit().await)?;
    Ok(Json(value))
}

async fn put_plan(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Path(task_id): Path<i32>,
    Json(payload): Json<Update>,
) -> Result<Json<Value>, Failure> {
    let actor = actor_context(&headers, &state).await?;
    let task = task(&state, actor.company_id, task_id).await?;
    if !focus::visible(&task, &actor.user_id)
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?
    {
        return Err(Failure::NotFound);
    }
    if !focus::editable(&state, &actor, &task)
        .await
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?
    {
        return Err(Failure::Forbidden);
    }
    validate(&payload)?;
    let mut tx = db(state.db.begin().await)?;
    let current = ensure_plan(&mut tx, actor.company_id, &actor.user_id, &task).await?;
    let id: i32 = current
        .try_get("id")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    let mut objective: String = current
        .try_get("objective")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    let mut next_action: Option<String> = current
        .try_get("next_action")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    let mut criteria: Value = parse_json(
        current
            .try_get::<Option<String>, _>("completion_criteria")
            .map_err(|_| Failure::Api(crate::ApiError::Internal))?,
        json!([]),
    );
    let mut evidence: Value = parse_json(
        current
            .try_get::<Option<String>, _>("evidence")
            .map_err(|_| Failure::Api(crate::ApiError::Internal))?,
        json!([]),
    );
    let mut criteria_count = criteria.as_array().map_or(0, Vec::len);
    let mut source: String = current
        .try_get("source")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    if let Patch::Value(value) = &payload.objective {
        objective = normalize(value);
        if objective.is_empty() {
            return Err(Failure::BadRequest("O resultado esperado é obrigatório."));
        }
    } else if matches!(&payload.objective, Patch::Null) {
        return Err(Failure::BadRequest("O resultado esperado é obrigatório."));
    }
    if let Patch::Value(value) = &payload.next_action {
        next_action = nonempty_normalized(value);
    } else if matches!(&payload.next_action, Patch::Null) {
        next_action = None;
    }
    if let Patch::Value(items) = &payload.completion_criteria {
        // The Python context projection migrates these values to the canonical
        // checklist and clears the legacy JSON column before returning.
        sync_criteria(
            &mut tx,
            actor.company_id,
            task_id,
            &actor.user_id,
            items,
            payload.source.as_deref().unwrap_or(&source),
        )
        .await?;
        criteria = json!([]);
        criteria_count = items.len();
    } else if matches!(&payload.completion_criteria, Patch::Null) {
        criteria = json!([]);
        sync_criteria(
            &mut tx,
            actor.company_id,
            task_id,
            &actor.user_id,
            &[],
            payload.source.as_deref().unwrap_or(&source),
        )
        .await?;
        criteria_count = 0;
    }
    if let Patch::Value(items) = &payload.evidence {
        evidence = evidence_json(items);
    } else if matches!(&payload.evidence, Patch::Null) {
        evidence = json!([]);
    }
    if let Some(value) = &payload.source {
        source = value.clone();
    }
    db(sqlx::query("UPDATE task_focus_plans SET objective=$3,next_action=$4,completion_criteria=$5,evidence=$6,source=$7,version=version+1,updated_by=$8,updated_at=$9 WHERE company_id=$1 AND id=$2")
        .bind(actor.company_id).bind(id).bind(&objective).bind(&next_action).bind(criteria.to_string()).bind(evidence.to_string()).bind(&source).bind(&actor.user_id).bind(Utc::now().naive_utc()).execute(&mut *tx).await)?;
    db(sqlx::query("INSERT INTO task_activity(company_id,task_id,actor_id,event_type,source_client,from_status,to_status,payload,created_at) SELECT $1,$2,$3,'focus_plan_updated','web',NULL,NULL,$4,$5")
        .bind(actor.company_id).bind(task_id).bind(&actor.user_id).bind(json!({"version":current.try_get::<i32,_>("version").unwrap_or(1)+1,"criteria_count":criteria_count,"evidence_count":evidence.as_array().map_or(0,Vec::len),"source":source}).to_string()).bind(Utc::now().naive_utc()).execute(&mut *tx).await)?;
    let value = load_plan(&mut tx, &state, &actor, task_id).await?;
    db(tx.commit().await)?;
    Ok(Json(value))
}

fn validate(payload: &Update) -> Result<(), Failure> {
    if let Patch::Value(value) = &payload.objective {
        if value.is_empty() || value.chars().count() > 5000 {
            return Err(Failure::Unprocessable(
                "Input should have between 1 and 5000 characters.",
            ));
        }
    }
    if let Patch::Value(value) = &payload.next_action {
        if value.chars().count() > 2000 {
            return Err(Failure::Unprocessable(
                "String should have at most 2000 characters.",
            ));
        }
    }
    if let Patch::Value(items) = &payload.completion_criteria {
        if items.len() > 50 {
            return Err(Failure::Unprocessable("List should have at most 50 items."));
        }
        for item in items {
            if item.id.is_empty()
                || item.id.chars().count() > 64
                || item.title.is_empty()
                || item.title.chars().count() > 255
            {
                return Err(Failure::Unprocessable("Invalid completion criterion."));
            }
        }
    }
    if let Patch::Value(items) = &payload.evidence {
        if items.len() > 50 {
            return Err(Failure::Unprocessable("List should have at most 50 items."));
        }
        for item in items {
            if item.id.is_empty()
                || item.id.chars().count() > 64
                || item.title.is_empty()
                || item.title.chars().count() > 255
                || item.note.as_ref().is_some_and(|v| v.chars().count() > 2000)
                || item.url.as_ref().is_some_and(|v| v.chars().count() > 2000)
            {
                return Err(Failure::Unprocessable("Invalid focus evidence."));
            }
        }
    }
    if payload
        .source
        .as_ref()
        .is_some_and(|v| !matches!(v.as_str(), "manual" | "ai" | "imported"))
    {
        return Err(Failure::Unprocessable(
            "Input should be 'manual', 'ai' or 'imported'.",
        ));
    }
    Ok(())
}
fn normalize(value: &str) -> String {
    value.split_whitespace().collect::<Vec<_>>().join(" ")
}
fn nonempty_normalized(value: &str) -> Option<String> {
    let value = normalize(value);
    (!value.is_empty()).then_some(value)
}
fn evidence_json(items: &[Evidence]) -> Value {
    Value::Array(
        items
            .iter()
            .map(|item| {
                let mut value =
                    json!({"id":item.id,"title":item.title,"note":item.note,"url":item.url});
                if let Some(created_at) = &item.created_at {
                    value["created_at"] = json!(created_at);
                }
                value
            })
            .collect(),
    )
}
fn parse_json(value: Option<String>, fallback: Value) -> Value {
    value
        .and_then(|v| serde_json::from_str(&v).ok())
        .unwrap_or(fallback)
}
async fn task(
    state: &crate::AppState,
    company: i64,
    id: i32,
) -> Result<sqlx::postgres::PgRow, Failure> {
    db(
        sqlx::query("SELECT * FROM tasks WHERE id=$1 AND company_id=$2 AND archived_at IS NULL")
            .bind(id)
            .bind(company)
            .fetch_optional(&state.db)
            .await,
    )?
    .ok_or(Failure::NotFound)
}
async fn ensure_plan(
    tx: &mut Transaction<'_, Postgres>,
    company: i64,
    actor: &str,
    task: &sqlx::postgres::PgRow,
) -> Result<sqlx::postgres::PgRow, Failure> {
    let task_id: i32 = task
        .try_get("id")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    if let Some(row) = db(sqlx::query(
        "SELECT * FROM task_focus_plans WHERE company_id=$1 AND task_id=$2",
    )
    .bind(company)
    .bind(task_id)
    .fetch_optional(&mut **tx)
    .await)?
    {
        return Ok(row);
    }
    let title: String = task
        .try_get("title")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    let description: Option<String> = task
        .try_get("description")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    let objective = description
        .filter(|s| !s.trim().is_empty())
        .map(|s| normalize(&s))
        .filter(|s| !s.is_empty())
        .unwrap_or(title);
    db(sqlx::query("INSERT INTO task_focus_plans(company_id,task_id,objective,next_action,completion_criteria,evidence,source,version,created_by,updated_by,created_at,updated_at) VALUES($1,$2,$3,NULL,'[]','[]','manual',1,$4,$4,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) ON CONFLICT(task_id) DO UPDATE SET updated_at=task_focus_plans.updated_at RETURNING *").bind(company).bind(task_id).bind(objective).bind(actor).fetch_one(&mut **tx).await)
}
async fn load_plan(
    tx: &mut Transaction<'_, Postgres>,
    state: &crate::AppState,
    actor: &super::ActorContext,
    task_id: i32,
) -> Result<Value, Failure> {
    let task = task(state, actor.company_id, task_id).await?;
    if !focus::visible(&task, &actor.user_id)
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?
    {
        return Err(Failure::NotFound);
    }
    let row = ensure_plan(tx, actor.company_id, &actor.user_id, &task).await?;
    let rows=db(sqlx::query("SELECT id,title,required,completed FROM task_checklist_items WHERE company_id=$1 AND task_id=$2 ORDER BY position,id").bind(actor.company_id).bind(task_id).fetch_all(&mut **tx).await)?;
    if rows.is_empty() {
        let legacy = parse_json(
            row.try_get::<Option<String>, _>("completion_criteria")
                .map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            json!([]),
        );
        if let Some(items) = legacy.as_array().filter(|items| !items.is_empty()) {
            let criteria = items
                .iter()
                .filter_map(|v| serde_json::from_value::<Criterion>(v.clone()).ok())
                .collect::<Vec<_>>();
            sync_criteria(
                tx,
                actor.company_id,
                task_id,
                &actor.user_id,
                &criteria,
                "migration",
            )
            .await?;
            db(sqlx::query("UPDATE task_focus_plans SET completion_criteria='[]',updated_at=$3 WHERE company_id=$1 AND task_id=$2").bind(actor.company_id).bind(task_id).bind(Utc::now().naive_utc()).execute(&mut **tx).await)?;
        }
    }
    let checklist=db(sqlx::query("SELECT id,title,required,completed FROM task_checklist_items WHERE company_id=$1 AND task_id=$2 ORDER BY position,id").bind(actor.company_id).bind(task_id).fetch_all(&mut **tx).await)?;
    let criteria = if checklist.is_empty() {
        parse_json(
            row.try_get::<Option<String>, _>("completion_criteria")
                .map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            json!([]),
        )
    } else {
        Value::Array(checklist.iter().map(|r|json!({"id":r.try_get::<i32,_>("id").unwrap_or_default().to_string(),"title":r.try_get::<String,_>("title").unwrap_or_default(),"required":r.try_get::<bool,_>("required").unwrap_or(true),"completed":r.try_get::<bool,_>("completed").unwrap_or(false)})).collect())
    };
    let mut evidence = parse_json(
        row.try_get::<Option<String>, _>("evidence")
            .map_err(|_| Failure::Api(crate::ApiError::Internal))?,
        json!([]),
    );
    if let Some(items) = evidence.as_array_mut() {
        for item in items {
            if let Some(object) = item.as_object_mut() {
                object.entry("created_at").or_insert(Value::Null);
            }
        }
    }
    let created: NaiveDateTime = row
        .try_get("created_at")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    let updated: NaiveDateTime = row
        .try_get("updated_at")
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    Ok(
        json!({"id":row.try_get::<i32,_>("id").map_err(|_|Failure::Api(crate::ApiError::Internal))?,"task_id":task_id,"objective":row.try_get::<String,_>("objective").map_err(|_|Failure::Api(crate::ApiError::Internal))?,"next_action":row.try_get::<Option<String>,_>("next_action").map_err(|_|Failure::Api(crate::ApiError::Internal))?,"completion_criteria":criteria,"evidence":evidence,"source":row.try_get::<String,_>("source").map_err(|_|Failure::Api(crate::ApiError::Internal))?,"version":row.try_get::<i32,_>("version").map_err(|_|Failure::Api(crate::ApiError::Internal))?,"created_by":row.try_get::<String,_>("created_by").map_err(|_|Failure::Api(crate::ApiError::Internal))?,"updated_by":row.try_get::<String,_>("updated_by").map_err(|_|Failure::Api(crate::ApiError::Internal))?,"created_at":created,"updated_at":updated}),
    )
}
async fn sync_criteria(
    tx: &mut Transaction<'_, Postgres>,
    company: i64,
    task_id: i32,
    actor: &str,
    criteria: &[Criterion],
    source: &str,
) -> Result<(), Failure> {
    struct Existing {
        id: i32,
        title: String,
        required: bool,
    }
    let existing_rows = db(sqlx::query("SELECT id,title,required FROM task_checklist_items WHERE company_id=$1 AND task_id=$2 ORDER BY position,id FOR UPDATE").bind(company).bind(task_id).fetch_all(&mut **tx).await)?;
    let existing = existing_rows
        .iter()
        .map(|row| -> Result<Existing, Failure> {
            Ok(Existing {
                id: row
                    .try_get("id")
                    .map_err(|_| Failure::Api(crate::ApiError::Internal))?,
                title: row
                    .try_get("title")
                    .map_err(|_| Failure::Api(crate::ApiError::Internal))?,
                required: row
                    .try_get("required")
                    .map_err(|_| Failure::Api(crate::ApiError::Internal))?,
            })
        })
        .collect::<Result<Vec<_>, Failure>>()?;
    let mut by_id = HashMap::new();
    let mut by_title = HashMap::new();
    for (index, row) in existing.iter().enumerate() {
        by_id.insert(row.id, index);
        by_title
            .entry(row.title.trim().to_lowercase())
            .or_insert(index);
    }
    let now = Utc::now().naive_utc();
    let mut matched = HashSet::new();
    let mut updates: HashMap<i32, (String, bool, i32, bool)> = HashMap::new();
    let mut insert_titles = Vec::new();
    let mut insert_positions = Vec::new();
    let mut insert_required = Vec::new();
    let mut insert_completed = Vec::new();
    for (position, item) in criteria.iter().enumerate() {
        let title = normalize(&item.title);
        if title.is_empty() {
            continue;
        }
        let raw_id = item.id.parse::<i32>().ok();
        let matched_index = raw_id
            .and_then(|id| by_id.get(&id).copied())
            .or_else(|| by_title.get(&title.to_lowercase()).copied());
        if let Some(index) = matched_index {
            let row = &existing[index];
            matched.insert(row.id);
            updates.insert(
                row.id,
                (
                    title,
                    row.required || item.required,
                    position as i32,
                    item.completed,
                ),
            );
        } else {
            insert_titles.push(title);
            insert_positions.push(position as i32);
            insert_required.push(item.required);
            insert_completed.push(item.completed);
        }
    }
    let completed_by = if source == "migration" {
        None
    } else {
        Some(actor)
    };
    if !updates.is_empty() {
        let mut ids = Vec::with_capacity(updates.len());
        let mut titles = Vec::with_capacity(updates.len());
        let mut required = Vec::with_capacity(updates.len());
        let mut positions = Vec::with_capacity(updates.len());
        let mut completed = Vec::with_capacity(updates.len());
        for (id, (title, row_required, position, row_completed)) in &updates {
            ids.push(*id);
            titles.push(title.clone());
            required.push(*row_required);
            positions.push(*position);
            completed.push(*row_completed);
        }
        db(sqlx::query("UPDATE task_checklist_items AS t SET title=u.title,required=u.required,position=u.position,completed=u.completed,completed_by=CASE WHEN u.completed AND NOT t.completed THEN $7::text WHEN NOT u.completed THEN NULL ELSE t.completed_by END,completed_at=CASE WHEN u.completed AND NOT t.completed THEN $8::timestamp WHEN NOT u.completed THEN NULL ELSE t.completed_at END,updated_at=$8::timestamp FROM UNNEST($2::int[],$3::text[],$4::bool[],$5::int[],$6::bool[]) AS u(id,title,required,position,completed) WHERE t.id=u.id AND t.company_id=$1")
            .bind(company)
            .bind(&ids)
            .bind(&titles)
            .bind(&required)
            .bind(&positions)
            .bind(&completed)
            .bind(completed_by)
            .bind(now)
            .execute(&mut **tx)
            .await)?;
    }
    if !insert_titles.is_empty() {
        db(sqlx::query("INSERT INTO task_checklist_items(company_id,task_id,title,position,required,completed,completed_by,completed_at,created_at,updated_at) SELECT $1,$2,u.title,u.position,u.required,u.completed,CASE WHEN u.completed THEN $7::text ELSE NULL END,CASE WHEN u.completed THEN $8::timestamp ELSE NULL END,$8::timestamp,$8::timestamp FROM UNNEST($3::text[],$4::int[],$5::bool[],$6::bool[]) AS u(title,position,required,completed)")
            .bind(company)
            .bind(task_id)
            .bind(&insert_titles)
            .bind(&insert_positions)
            .bind(&insert_required)
            .bind(&insert_completed)
            .bind(completed_by)
            .bind(now)
            .execute(&mut **tx)
            .await)?;
    }
    if source != "ai" && source != "migration" {
        let delete_ids: Vec<i32> = existing
            .iter()
            .filter(|row| !row.required && !matched.contains(&row.id))
            .map(|row| row.id)
            .collect();
        if !delete_ids.is_empty() {
            db(sqlx::query(
                "DELETE FROM task_checklist_items WHERE company_id=$1 AND id = ANY($2::int[])",
            )
            .bind(company)
            .bind(&delete_ids)
            .execute(&mut **tx)
            .await)?;
        }
    }
    Ok(())
}
