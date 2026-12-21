//! HTTP surface for Aurora collaboration: channels, messages, docs, tasks,
//! events and frozen chart snapshots.
//!
//! Paths are absolute (`/api/v1/aurora/...`) because the integration binary
//! mounts this router without adding a prefix. Every handler resolves the
//! company through `authorized_actor` and then filters by `company_id`, so
//! cross-company access is rejected at the SQL predicate level.

use std::sync::Arc;

use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, patch, post},
    Json, Router,
};
use chrono::{DateTime, Duration as ChronoDuration, NaiveDate, NaiveDateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sqlx::{postgres::PgRow, PgPool, Row};

use crate::{authorized_actor, ApiError, AppState, AuthorizedActor};

use super::realtime::{self, AuroraRealtimeEvent};

pub(crate) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/aurora/stream", get(realtime::stream))
        .route(
            "/api/v1/aurora/channels",
            get(list_channels).post(create_channel),
        )
        .route(
            "/api/v1/aurora/channels/:channel_id/messages",
            get(list_messages).post(create_message),
        )
        .route(
            "/api/v1/aurora/messages/:message_id/reactions",
            post(toggle_reaction),
        )
        .route(
            "/api/v1/aurora/channels/:channel_id/read",
            post(mark_channel_read),
        )
        .route("/api/v1/aurora/messages/:message_id/pin", patch(set_pin))
        .route(
            "/api/v1/aurora/channels/:channel_id/docs",
            get(list_docs).put(upsert_doc),
        )
        .route("/api/v1/aurora/tasks", get(list_tasks).post(create_task))
        .route(
            "/api/v1/aurora/tasks/:task_id",
            patch(update_task).delete(delete_task),
        )
        .route("/api/v1/aurora/events", get(list_events).post(create_event))
        .route(
            "/api/v1/aurora/events/:event_id",
            patch(update_event).delete(delete_event),
        )
        .route(
            "/api/v1/aurora/chart-snapshots",
            get(list_snapshots).post(create_snapshot),
        )
        .route(
            "/api/v1/aurora/chart-snapshots/:snapshot_id",
            patch(update_snapshot),
        )
        .route_layer(axum::middleware::from_fn(require_schema))
}

/// Module name used in 503 bodies and startup logs.
const MODULE: &str = "aurora_collab";

/// Blocks the whole module when its schema was not verified at startup. The
/// recorded cause travels in the response, so a missing table is reported as an
/// unavailable module instead of an empty channel, task list or snapshot list.
async fn require_schema(request: axum::extract::Request, next: axum::middleware::Next) -> Response {
    match super::schema::unavailable_reason(MODULE) {
        None => next.run(request).await,
        Some(cause) => Err::SchemaUnavailable(cause).into_response(),
    }
}

const TASK_SELECT: &str = "SELECT id, title, description, status, priority, assignee_name, \
     due_date, due_time, area_label, steps, checked, details_saved, source_type, source_id, my_day_date, created_by, created_at, updated_at";
const EVENT_SELECT: &str = "SELECT id, title, description, start_at, end_at, all_day, category, \
     created_by, created_at, updated_at";
const TASK_STATUSES: [&str; 4] = ["todo", "doing", "blocked", "done"];
const TASK_PRIORITIES: [&str; 4] = ["low", "medium", "high", "urgent"];
const CHART_TYPES: [&str; 7] = ["line", "bar", "area", "pie", "kpi", "table", "funnel"];

#[derive(Debug)]
enum Err {
    Unauthorized,
    Forbidden,
    NotFound,
    Bad(String),
    Internal,
    /// The module cannot serve because its schema was not verified.
    SchemaUnavailable(String),
}

impl IntoResponse for Err {
    fn into_response(self) -> Response {
        let (status, message) = match self {
            Self::Unauthorized => (StatusCode::UNAUTHORIZED, "Unauthorized".to_owned()),
            Self::Forbidden => (StatusCode::FORBIDDEN, "Permission denied".to_owned()),
            Self::NotFound => (StatusCode::NOT_FOUND, "Resource not found".to_owned()),
            Self::Bad(message) => (StatusCode::BAD_REQUEST, message),
            Self::Internal => (
                StatusCode::INTERNAL_SERVER_ERROR,
                "internal server error".to_owned(),
            ),
            Self::SchemaUnavailable(cause) => {
                return (
                    StatusCode::SERVICE_UNAVAILABLE,
                    Json(json!({
                        "detail": cause,
                        "code": "aurora_schema_unavailable",
                        "module": MODULE,
                        "status": "unavailable",
                    })),
                )
                    .into_response();
            }
        };
        (status, Json(json!({"detail": message}))).into_response()
    }
}

type R<T> = Result<T, Err>;

async fn context(headers: &HeaderMap, state: &AppState) -> R<AuthorizedActor> {
    authorized_actor(headers, state)
        .await
        .map_err(|error| match error {
            ApiError::Unauthorized => Err::Unauthorized,
            ApiError::Forbidden => Err::Forbidden,
            ApiError::BadRequest(message) => Err::Bad(message),
            ApiError::Internal => Err::Internal,
        })
}

// ---------------------------------------------------------------------------
// validation helpers (pure, covered by the unit tests at the bottom)
// ---------------------------------------------------------------------------

fn validate_len(value: &str, field: &str, max: usize) -> R<String> {
    let value = value.trim();
    if value.is_empty() {
        return Err(Err::Bad(format!("{field} is required")));
    }
    if value.chars().count() > max {
        return Err(Err::Bad(format!(
            "{field} must contain at most {max} characters"
        )));
    }
    Ok(value.to_owned())
}

fn validate_optional(value: Option<&str>, field: &str, max: usize) -> R<Option<String>> {
    let Some(value) = value.map(str::trim).filter(|value| !value.is_empty()) else {
        return Ok(None);
    };
    if value.chars().count() > max {
        return Err(Err::Bad(format!(
            "{field} must contain at most {max} characters"
        )));
    }
    Ok(Some(value.to_owned()))
}

fn normalize_slug(raw: &str) -> R<String> {
    let mut slug = String::new();
    for character in raw.trim().to_lowercase().chars() {
        if character.is_ascii_alphanumeric() {
            slug.push(character);
        } else if let Some(mapped) = transliterate(character) {
            slug.push(mapped);
        } else if matches!(character, '-' | '_' | ' ' | '.' | '/') && !slug.ends_with('-') {
            slug.push('-');
        }
    }
    let slug = slug.trim_matches('-').to_owned();
    if slug.is_empty() {
        return Err(Err::Bad("slug is required".into()));
    }
    if slug.chars().count() > 48 {
        return Err(Err::Bad("slug must contain at most 48 characters".into()));
    }
    Ok(slug)
}

/// Portuguese accents folded to ASCII so channel slugs stay readable.
fn transliterate(character: char) -> Option<char> {
    match character {
        'á' | 'à' | 'â' | 'ã' | 'ä' => Some('a'),
        'é' | 'è' | 'ê' | 'ë' => Some('e'),
        'í' | 'ì' | 'î' | 'ï' => Some('i'),
        'ó' | 'ò' | 'ô' | 'õ' | 'ö' => Some('o'),
        'ú' | 'ù' | 'û' | 'ü' => Some('u'),
        'ç' => Some('c'),
        'ñ' => Some('n'),
        _ => None,
    }
}

fn task_status(value: Option<&str>) -> R<String> {
    match value.map(str::trim).filter(|value| !value.is_empty()) {
        None => Ok("todo".into()),
        Some(value) if TASK_STATUSES.contains(&value) => Ok(value.to_owned()),
        Some(_) => Err(Err::Bad("invalid task status".into())),
    }
}

fn task_priority(value: Option<&str>) -> R<String> {
    match value.map(str::trim).filter(|value| !value.is_empty()) {
        None => Ok("medium".into()),
        Some(value) if TASK_PRIORITIES.contains(&value) => Ok(value.to_owned()),
        Some(_) => Err(Err::Bad("invalid task priority".into())),
    }
}

fn chart_type(value: Option<&str>) -> R<String> {
    match value.map(str::trim).filter(|value| !value.is_empty()) {
        None => Ok("line".into()),
        Some(value) if CHART_TYPES.contains(&value) => Ok(value.to_owned()),
        Some(_) => Err(Err::Bad("invalid chart type".into())),
    }
}

fn parse_day(value: &str, field: &str) -> R<NaiveDate> {
    NaiveDate::parse_from_str(value.trim(), "%Y-%m-%d")
        .map_err(|_| Err::Bad(format!("{field} must be an ISO date (YYYY-MM-DD)")))
}

fn optional_day(value: Option<&str>, field: &str) -> R<Option<NaiveDate>> {
    match value.map(str::trim).filter(|value| !value.is_empty()) {
        Some(value) => parse_day(value, field).map(Some),
        None => Ok(None),
    }
}

fn parse_timestamp(value: &str, field: &str) -> R<DateTime<Utc>> {
    let value = value.trim();
    if value.is_empty() {
        return Err(Err::Bad(format!("{field} is required")));
    }
    if let Ok(parsed) = DateTime::parse_from_rfc3339(value) {
        return Ok(parsed.with_timezone(&Utc));
    }
    for format in ["%Y-%m-%dT%H:%M:%S", "%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M"] {
        if let Ok(parsed) = NaiveDateTime::parse_from_str(value, format) {
            return Ok(parsed.and_utc());
        }
    }
    if let Ok(parsed) = NaiveDate::parse_from_str(value, "%Y-%m-%d") {
        return parsed
            .and_hms_opt(0, 0, 0)
            .map(|value| value.and_utc())
            .ok_or_else(|| Err::Bad(format!("{field} is invalid")));
    }
    Err(Err::Bad(format!("{field} is not a valid timestamp")))
}

fn normalized_end(start: DateTime<Utc>, end: DateTime<Utc>) -> DateTime<Utc> {
    if end > start {
        end
    } else {
        start + ChronoDuration::hours(1)
    }
}

/// Format a stored `reactions_json` payload. Corrupt values degrade to `[]`
/// instead of failing the whole message list.
fn parse_json(value: &str) -> Value {
    serde_json::from_str(value).unwrap_or_else(|_| json!([]))
}

/// Add or remove one emoji reaction for `user_id`. Pure so the toggle rules are
/// unit tested without a database.
fn toggle_reaction_json(raw: &str, emoji: &str, user_id: &str, user_name: &str) -> String {
    let mut list: Vec<Value> = serde_json::from_str(raw).unwrap_or_default();
    let mut found = false;
    for entry in list.iter_mut() {
        if entry.get("emoji").and_then(Value::as_str) != Some(emoji) {
            continue;
        }
        let Some(users) = entry.get_mut("users").and_then(Value::as_array_mut) else {
            continue;
        };
        found = true;
        if let Some(position) = users
            .iter()
            .position(|user| user.get("id").and_then(Value::as_str) == Some(user_id))
        {
            users.remove(position);
        } else {
            users.push(json!({"id": user_id, "name": user_name}));
        }
    }
    list.retain(|entry| {
        entry.get("emoji").and_then(Value::as_str) != Some(emoji)
            || entry
                .get("users")
                .and_then(Value::as_array)
                .is_some_and(|users| !users.is_empty())
    });
    if !found {
        list.push(json!({"emoji": emoji, "users": [{"id": user_id, "name": user_name}]}));
    }
    serde_json::to_string(&list).unwrap_or_else(|_| "[]".into())
}

/// Distinguishes `"field": null` (`Some(None)`) from an absent field (`None`),
/// which serde's plain `Option` collapses.
fn double_option<'de, T, D>(deserializer: D) -> Result<Option<Option<T>>, D::Error>
where
    T: serde::Deserialize<'de>,
    D: serde::Deserializer<'de>,
{
    Option::<T>::deserialize(deserializer).map(Some)
}

fn entity_type(value: Option<&str>) -> R<Option<String>> {
    match validate_optional(value, "linked_entity_type", 32)? {
        Some(value) => {
            let allowed = [
                "task",
                "event",
                "doc",
                "message",
                "chart_snapshot",
                "sale",
                "purchase",
                "invoice",
                "operation",
            ];
            if !allowed.contains(&value.as_str()) {
                return Err(Err::Bad("invalid linked_entity_type".into()));
            }
            Ok(Some(value))
        }
        None => Ok(None),
    }
}

// ---------------------------------------------------------------------------
// row serialisation
// ---------------------------------------------------------------------------

fn channel_json(row: &PgRow) -> Value {
    json!({
        "id": row.get::<i64, _>("id"),
        "slug": row.get::<String, _>("slug"),
        "name": row.get::<String, _>("name"),
        "sector": row.get::<String, _>("sector"),
        "description": row.get::<String, _>("description"),
        "created_at": row.get::<DateTime<Utc>, _>("created_at").to_rfc3339(),
        "unread_count": row.get::<i64, _>("unread_count"),
        "message_count": row.try_get::<i64, _>("message_count").unwrap_or(0),
        "last_message_at": row
            .try_get::<Option<DateTime<Utc>>, _>("last_message_at")
            .ok()
            .flatten()
            .map(|value| value.to_rfc3339()),
    })
}

fn message_json(row: &PgRow) -> Value {
    json!({
        "is_read": row.get::<bool, _>("is_read"),
        "id": row.get::<i64, _>("id"),
        "channel_id": row.get::<i64, _>("channel_id"),
        "parent_id": row.get::<Option<i64>, _>("parent_id"),
        "author_id": row.get::<String, _>("author_id"),
        "author_name": row.get::<String, _>("author_name"),
        "body": row.get::<String, _>("body"),
        "reactions": parse_json(&row.get::<String, _>("reactions_json")),
        "pinned": row.get::<bool, _>("pinned"),
        "linked_entity_type": row.get::<Option<String>, _>("linked_entity_type"),
        "linked_entity_id": row.get::<Option<String>, _>("linked_entity_id"),
        "created_at": row.get::<DateTime<Utc>, _>("created_at").to_rfc3339(),
        "updated_at": row.get::<DateTime<Utc>, _>("updated_at").to_rfc3339(),
        "reply_count": row.try_get::<i64, _>("reply_count").unwrap_or(0),
    })
}

/// One item encoded as a markdown task line inside `content_md`.
#[derive(Debug, Clone, PartialEq, Eq)]
struct ChecklistItem {
    done: bool,
    text: String,
}

/// Recognises `- [ ] text`, `- [x] text` and the `*`/`+` bullet variants the
/// editor may produce. Ordinary bullets and other markers stay in the body.
fn parse_checklist_line(line: &str) -> Option<ChecklistItem> {
    let trimmed = line.trim_start();
    let rest = trimmed
        .strip_prefix("- ")
        .or_else(|| trimmed.strip_prefix("* "))
        .or_else(|| trimmed.strip_prefix("+ "))?;
    let mut chars = rest.strip_prefix('[')?.chars();
    let done = match chars.next()? {
        ' ' => false,
        'x' | 'X' => true,
        _ => return None,
    };
    let text = chars.as_str().strip_prefix(']')?;
    Some(ChecklistItem {
        done,
        text: text.trim().to_owned(),
    })
}

/// Splits `content_md` into the prose body and the structured checklist. The
/// column itself is untouched (no DDL change): the split is derived on read so a
/// client that writes `body` plus `- [x] item` lines, like the desktop editor,
/// gets the same body and checklist back on the next load.
fn split_doc_content(content_md: &str) -> (String, Vec<ChecklistItem>) {
    let mut body_lines = Vec::new();
    let mut checklist = Vec::new();
    for line in content_md.lines() {
        match parse_checklist_line(line) {
            Some(item) => checklist.push(item),
            None => body_lines.push(line),
        }
    }
    (body_lines.join("\n").trim_end().to_owned(), checklist)
}

fn doc_json(row: &PgRow) -> Value {
    let id = row.get::<i64, _>("id");
    let content_md = row.get::<String, _>("content_md");
    let (body, checklist) = split_doc_content(&content_md);
    let checklist: Vec<Value> = checklist
        .iter()
        .enumerate()
        .map(|(index, item)| {
            json!({
                "id": format!("check-{id}-{index}"),
                "text": item.text,
                "done": item.done,
                // Markdown has no author column; the client falls back to null.
                "done_by": Value::Null,
            })
        })
        .collect();
    json!({
        "id": id,
        "channel_id": row.get::<i64, _>("channel_id"),
        "title": row.get::<String, _>("title"),
        "content_md": content_md,
        "body": body,
        "checklist": checklist,
        "updated_by": row.get::<String, _>("updated_by"),
        "created_at": row.get::<DateTime<Utc>, _>("created_at").to_rfc3339(),
        "updated_at": row.get::<DateTime<Utc>, _>("updated_at").to_rfc3339(),
    })
}

fn snapshot_json(row: &PgRow) -> Value {
    json!({
        "id": row.get::<i64, _>("id"),
        "channel_id": row.get::<Option<i64>, _>("channel_id"),
        "title": row.get::<String, _>("title"),
        "chart_type": row.get::<String, _>("chart_type"),
        "filters": parse_json_object(&row.get::<String, _>("filters_json")),
        "frozen_metrics": parse_json_object(&row.get::<String, _>("frozen_metrics_json")),
        "decision_note": row.get::<String, _>("decision_note"),
        "owner_name": row.get::<String, _>("owner_name"),
        "review_date": row.get::<Option<NaiveDate>, _>("review_date").map(|value| value.to_string()),
        "created_at": row.get::<DateTime<Utc>, _>("created_at").to_rfc3339(),
    })
}

fn parse_json_object(value: &str) -> Value {
    serde_json::from_str(value).unwrap_or_else(|_| json!({}))
}

/// Task row serialised with ISO dates; used by the list/create/patch handlers.
#[derive(Debug, Serialize)]
struct Task {
    id: i64,
    title: String,
    description: String,
    status: String,
    priority: String,
    assignee_name: Option<String>,
    due_date: Option<NaiveDate>,
    due_time: Option<String>,
    area_label: Option<String>,
    steps: Vec<String>,
    checked: Vec<i32>,
    details_saved: bool,
    source_type: Option<String>,
    source_id: Option<String>,
    my_day_date: Option<NaiveDate>,
    created_by: String,
    created_at: DateTime<Utc>,
    updated_at: DateTime<Utc>,
}

impl<'row> sqlx::FromRow<'row, PgRow> for Task {
    fn from_row(row: &PgRow) -> Result<Self, sqlx::Error> {
        Ok(Self {
            id: row.try_get("id")?,
            title: row.try_get("title")?,
            description: row.try_get("description")?,
            status: row.try_get("status")?,
            priority: row.try_get("priority")?,
            assignee_name: row.try_get("assignee_name")?,
            due_date: row.try_get("due_date")?,
            due_time: row.try_get("due_time")?,
            area_label: row.try_get("area_label")?,
            steps: row.try_get("steps")?,
            checked: row.try_get("checked")?,
            details_saved: row.try_get("details_saved")?,
            source_type: row.try_get("source_type")?,
            source_id: row.try_get("source_id")?,
            my_day_date: row.try_get("my_day_date")?,
            created_by: row.try_get("created_by")?,
            created_at: row.try_get("created_at")?,
            updated_at: row.try_get("updated_at")?,
        })
    }
}

/// Event row serialised with RFC3339 instants.
#[derive(Debug, Serialize)]
struct Event {
    id: i64,
    title: String,
    description: String,
    start_at: DateTime<Utc>,
    end_at: DateTime<Utc>,
    all_day: bool,
    category: String,
    created_by: String,
    created_at: DateTime<Utc>,
    updated_at: DateTime<Utc>,
}

impl<'row> sqlx::FromRow<'row, PgRow> for Event {
    fn from_row(row: &PgRow) -> Result<Self, sqlx::Error> {
        Ok(Self {
            id: row.try_get("id")?,
            title: row.try_get("title")?,
            description: row.try_get("description")?,
            start_at: row.try_get("start_at")?,
            end_at: row.try_get("end_at")?,
            all_day: row.try_get("all_day")?,
            category: row.try_get("category")?,
            created_by: row.try_get("created_by")?,
            created_at: row.try_get("created_at")?,
            updated_at: row.try_get("updated_at")?,
        })
    }
}

async fn user_name(pool: &PgPool, user_id: &str) -> String {
    sqlx::query_scalar::<_, Option<String>>(r#"SELECT name FROM "user" WHERE id=$1"#)
        .bind(user_id)
        .fetch_optional(pool)
        .await
        .ok()
        .flatten()
        .flatten()
        .unwrap_or_else(|| "Usuário".to_owned())
}

/// Publishes a company-scoped realtime hint so open Aurora streams invalidate
/// their cache. Best effort: failures never affect the HTTP response.
fn emit(kind: &str, company_id: i64, channel_id: Option<i64>, entity_id: Option<String>) {
    realtime::publish(AuroraRealtimeEvent::new(
        kind, company_id, channel_id, entity_id,
    ));
}

async fn channel_row(pool: &PgPool, company_id: i64, channel_id: i64, user_id: &str) -> R<Value> {
    let row = sqlx::query(
        "SELECT c.id, c.slug, c.name, c.sector, c.description, c.created_at,
                (SELECT COUNT(*) FROM aurora_messages m
                  WHERE m.company_id=c.company_id AND m.channel_id=c.id) AS message_count,
                (SELECT COUNT(*) FROM aurora_messages m
                  WHERE m.company_id=c.company_id AND m.channel_id=c.id
                    AND m.author_id<>$3 AND m.id>COALESCE((
                        SELECT last_message_id FROM aurora_channel_reads cr
                        WHERE cr.company_id=c.company_id AND cr.channel_id=c.id
                          AND cr.user_id=$3), 0)) AS unread_count,
                (SELECT MAX(m.created_at) FROM aurora_messages m
                  WHERE m.company_id=c.company_id AND m.channel_id=c.id) AS last_message_at
         FROM aurora_channels c WHERE c.company_id=$1 AND c.id=$2",
    )
    .bind(company_id)
    .bind(channel_id)
    .bind(user_id)
    .fetch_optional(pool)
    .await
    .map_err(|_| Err::Internal)?
    .ok_or(Err::NotFound)?;
    Ok(channel_json(&row))
}

async fn ensure_company_channels(pool: &PgPool, company_id: i64) -> R<()> {
    super::schema::seed_default_channels(pool, company_id)
        .await
        .map_err(|_| Err::Internal)
}

async fn require_channel(pool: &PgPool, company_id: i64, channel_id: i64) -> R<()> {
    let exists: bool = sqlx::query_scalar(
        "SELECT EXISTS(SELECT 1 FROM aurora_channels WHERE company_id=$1 AND id=$2)",
    )
    .bind(company_id)
    .bind(channel_id)
    .fetch_one(pool)
    .await
    .map_err(|_| Err::Internal)?;
    if exists {
        Ok(())
    } else {
        Err(Err::NotFound)
    }
}

async fn message_row(pool: &PgPool, company_id: i64, message_id: i64, user_id: &str) -> R<Value> {
    let row = sqlx::query(
        "SELECT m.id, m.channel_id, m.parent_id, m.author_id, m.author_name, m.body,
                m.reactions_json, m.pinned, m.linked_entity_type, m.linked_entity_id,
                m.created_at, m.updated_at,
                (m.author_id=$3 OR m.id<=COALESCE((
                    SELECT last_message_id FROM aurora_channel_reads cr
                    WHERE cr.company_id=m.company_id AND cr.channel_id=m.channel_id
                      AND cr.user_id=$3), 0)) AS is_read,
                (SELECT COUNT(*) FROM aurora_messages r
                  WHERE r.company_id=m.company_id AND r.parent_id=m.id) AS reply_count
         FROM aurora_messages m WHERE m.company_id=$1 AND m.id=$2",
    )
    .bind(company_id)
    .bind(message_id)
    .bind(user_id)
    .fetch_optional(pool)
    .await
    .map_err(|_| Err::Internal)?
    .ok_or(Err::NotFound)?;
    Ok(message_json(&row))
}

// ---------------------------------------------------------------------------
// channels
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
struct ChannelInput {
    #[serde(default)]
    slug: Option<String>,
    name: String,
    #[serde(default)]
    sector: Option<String>,
    #[serde(default)]
    description: Option<String>,
}

#[derive(Deserialize)]
struct ReadChannel {
    message_id: i64,
}

async fn mark_channel_read(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(channel_id): Path<i64>,
    Json(input): Json<ReadChannel>,
) -> R<Json<Value>> {
    let actor = context(&headers, &state).await?;
    require_channel(&state.db, actor.company_id, channel_id).await?;
    let last_message_id: i64 = sqlx::query_scalar(
        "INSERT INTO aurora_channel_reads (company_id, channel_id, user_id, last_message_id)
         SELECT company_id, channel_id, $3, id FROM aurora_messages
         WHERE company_id=$1 AND channel_id=$2 AND id=$4
         ON CONFLICT (company_id, channel_id, user_id) DO UPDATE
         SET last_message_id=GREATEST(aurora_channel_reads.last_message_id, EXCLUDED.last_message_id)
         RETURNING last_message_id",
    )
    .bind(actor.company_id)
    .bind(channel_id)
    .bind(&actor.user_id)
    .bind(input.message_id)
    .fetch_optional(&state.db)
    .await
    .map_err(|_| Err::Internal)?
    .ok_or(Err::NotFound)?;
    Ok(Json(
        json!({"channel_id": channel_id, "message_id": last_message_id}),
    ))
}

async fn list_channels(State(state): State<Arc<AppState>>, headers: HeaderMap) -> R<Json<Value>> {
    let actor = context(&headers, &state).await?;
    let sql = "SELECT c.id, c.slug, c.name, c.sector, c.description, c.created_at,
                (SELECT COUNT(*) FROM aurora_messages m
                  WHERE m.company_id=c.company_id AND m.channel_id=c.id) AS message_count,
                (SELECT COUNT(*) FROM aurora_messages m
                  WHERE m.company_id=c.company_id AND m.channel_id=c.id
                    AND m.author_id<>$2 AND m.id>COALESCE((
                        SELECT last_message_id FROM aurora_channel_reads cr
                        WHERE cr.company_id=c.company_id AND cr.channel_id=c.id
                          AND cr.user_id=$2), 0)) AS unread_count,
                (SELECT MAX(m.created_at) FROM aurora_messages m
                  WHERE m.company_id=c.company_id AND m.channel_id=c.id) AS last_message_at
         FROM aurora_channels c WHERE c.company_id=$1 ORDER BY c.id";
    let mut rows = sqlx::query(sql)
        .bind(actor.company_id)
        .bind(&actor.user_id)
        .fetch_all(&state.db)
        .await
        .map_err(|_| Err::Internal)?;
    if rows.is_empty() {
        ensure_company_channels(&state.db, actor.company_id).await?;
        rows = sqlx::query(sql)
            .bind(actor.company_id)
            .bind(&actor.user_id)
            .fetch_all(&state.db)
            .await
            .map_err(|_| Err::Internal)?;
    }
    Ok(Json(Value::Array(rows.iter().map(channel_json).collect())))
}

async fn create_channel(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(input): Json<ChannelInput>,
) -> R<(StatusCode, Json<Value>)> {
    let actor = context(&headers, &state).await?;
    let name = validate_len(&input.name, "name", 80)?;
    let slug = match input.slug.as_deref() {
        Some(raw) if !raw.trim().is_empty() => normalize_slug(raw)?,
        _ => normalize_slug(&name)?,
    };
    let sector =
        validate_optional(input.sector.as_deref(), "sector", 40)?.unwrap_or_else(|| "geral".into());
    let description =
        validate_optional(input.description.as_deref(), "description", 500)?.unwrap_or_default();
    ensure_company_channels(&state.db, actor.company_id).await?;
    let channel_id: i64 = sqlx::query_scalar(
        "INSERT INTO aurora_channels (company_id, slug, name, sector, description)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (company_id, slug)
         DO UPDATE SET name=EXCLUDED.name, sector=EXCLUDED.sector, description=EXCLUDED.description
         RETURNING id",
    )
    .bind(actor.company_id)
    .bind(&slug)
    .bind(&name)
    .bind(&sector)
    .bind(&description)
    .fetch_one(&state.db)
    .await
    .map_err(|_| Err::Internal)?;
    let channel = channel_row(&state.db, actor.company_id, channel_id, &actor.user_id).await?;
    emit(
        "channel.created",
        actor.company_id,
        Some(channel_id),
        Some(channel_id.to_string()),
    );
    Ok((StatusCode::CREATED, Json(channel)))
}

// ---------------------------------------------------------------------------
// messages
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
struct MessageQuery {
    #[serde(default)]
    limit: Option<i64>,
    #[serde(default)]
    before_id: Option<i64>,
    #[serde(default)]
    parent_id: Option<i64>,
    #[serde(default)]
    pinned: Option<bool>,
}

#[derive(Deserialize)]
struct MessageInput {
    body: String,
    #[serde(default)]
    parent_id: Option<i64>,
    #[serde(default)]
    linked_entity_type: Option<String>,
    #[serde(default)]
    linked_entity_id: Option<String>,
}

async fn list_messages(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(channel_id): Path<i64>,
    Query(query): Query<MessageQuery>,
) -> R<Json<Value>> {
    let actor = context(&headers, &state).await?;
    require_channel(&state.db, actor.company_id, channel_id).await?;
    let limit = query.limit.unwrap_or(50).clamp(1, 200);
    let parent_id = query.parent_id;
    let mut rows = sqlx::query(
        "SELECT m.id, m.channel_id, m.parent_id, m.author_id, m.author_name, m.body,
                m.reactions_json, m.pinned, m.linked_entity_type, m.linked_entity_id,
                m.created_at, m.updated_at,
                (m.author_id=$7 OR m.id<=COALESCE((
                    SELECT last_message_id FROM aurora_channel_reads cr
                    WHERE cr.company_id=m.company_id AND cr.channel_id=m.channel_id
                      AND cr.user_id=$7), 0)) AS is_read,
                (SELECT COUNT(*) FROM aurora_messages r
                  WHERE r.company_id=m.company_id AND r.parent_id=m.id) AS reply_count
         FROM aurora_messages m
         WHERE m.company_id=$1 AND m.channel_id=$2
           AND (CASE WHEN $3::bigint IS NULL THEN m.parent_id IS NULL ELSE m.parent_id=$3 END)
           AND ($4::bigint IS NULL OR m.id < $4)
           AND ($5::boolean IS NULL OR m.pinned = $5)
         ORDER BY m.id DESC
         LIMIT $6",
    )
    .bind(actor.company_id)
    .bind(channel_id)
    .bind(parent_id)
    .bind(query.before_id)
    .bind(query.pinned)
    .bind(limit)
    .bind(&actor.user_id)
    .fetch_all(&state.db)
    .await
    .map_err(|_| Err::Internal)?;
    rows.reverse();
    Ok(Json(Value::Array(rows.iter().map(message_json).collect())))
}

async fn create_message(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(channel_id): Path<i64>,
    Json(input): Json<MessageInput>,
) -> R<(StatusCode, Json<Value>)> {
    let actor = context(&headers, &state).await?;
    require_channel(&state.db, actor.company_id, channel_id).await?;
    let body = validate_len(&input.body, "body", 8000)?;
    let linked_type = entity_type(input.linked_entity_type.as_deref())?;
    let linked_id = validate_optional(input.linked_entity_id.as_deref(), "linked_entity_id", 64)?;
    if linked_type.is_some() != linked_id.is_some() {
        return Err(Err::Bad(
            "linked_entity_type and linked_entity_id must be sent together".into(),
        ));
    }
    if let Some(parent_id) = input.parent_id {
        let parent_matches: bool = sqlx::query_scalar(
            "SELECT EXISTS(SELECT 1 FROM aurora_messages
              WHERE company_id=$1 AND channel_id=$2 AND id=$3)",
        )
        .bind(actor.company_id)
        .bind(channel_id)
        .bind(parent_id)
        .fetch_one(&state.db)
        .await
        .map_err(|_| Err::Internal)?;
        if !parent_matches {
            return Err(Err::Bad("parent_id does not belong to this channel".into()));
        }
    }
    let author_name = user_name(&state.db, &actor.user_id).await;
    let message_id: i64 = sqlx::query_scalar(
        "INSERT INTO aurora_messages
            (company_id, channel_id, parent_id, author_id, author_name, body,
             linked_entity_type, linked_entity_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id",
    )
    .bind(actor.company_id)
    .bind(channel_id)
    .bind(input.parent_id)
    .bind(&actor.user_id)
    .bind(&author_name)
    .bind(&body)
    .bind(&linked_type)
    .bind(&linked_id)
    .fetch_one(&state.db)
    .await
    .map_err(|_| Err::Internal)?;
    let message = message_row(&state.db, actor.company_id, message_id, &actor.user_id).await?;
    emit(
        "message.created",
        actor.company_id,
        Some(channel_id),
        Some(message_id.to_string()),
    );
    Ok((StatusCode::CREATED, Json(message)))
}

#[derive(Deserialize)]
struct ReactionInput {
    emoji: String,
}

async fn toggle_reaction(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(message_id): Path<i64>,
    Json(input): Json<ReactionInput>,
) -> R<Json<Value>> {
    let actor = context(&headers, &state).await?;
    let emoji = validate_len(&input.emoji, "emoji", 32)?;
    let name = user_name(&state.db, &actor.user_id).await;
    let mut tx = state.db.begin().await.map_err(|_| Err::Internal)?;
    let current: Option<String> = sqlx::query_scalar(
        "SELECT reactions_json FROM aurora_messages
         WHERE company_id=$1 AND id=$2 FOR UPDATE",
    )
    .bind(actor.company_id)
    .bind(message_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| Err::Internal)?;
    let current = current.ok_or(Err::NotFound)?;
    let updated = toggle_reaction_json(&current, &emoji, &actor.user_id, &name);
    sqlx::query(
        "UPDATE aurora_messages SET reactions_json=$3, updated_at=now()
         WHERE company_id=$1 AND id=$2",
    )
    .bind(actor.company_id)
    .bind(message_id)
    .bind(&updated)
    .execute(&mut *tx)
    .await
    .map_err(|_| Err::Internal)?;
    tx.commit().await.map_err(|_| Err::Internal)?;
    let message = message_row(&state.db, actor.company_id, message_id, &actor.user_id).await?;
    emit(
        "message.reaction",
        actor.company_id,
        message.get("channel_id").and_then(Value::as_i64),
        Some(message_id.to_string()),
    );
    Ok(Json(message))
}

#[derive(Deserialize)]
struct PinInput {
    #[serde(default)]
    pinned: Option<bool>,
}

async fn set_pin(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(message_id): Path<i64>,
    Json(input): Json<PinInput>,
) -> R<Json<Value>> {
    let actor = context(&headers, &state).await?;
    let pinned = input.pinned.unwrap_or(true);
    let updated: Option<i64> = sqlx::query_scalar(
        "UPDATE aurora_messages SET pinned=$3, updated_at=now()
         WHERE company_id=$1 AND id=$2 RETURNING id",
    )
    .bind(actor.company_id)
    .bind(message_id)
    .bind(pinned)
    .fetch_optional(&state.db)
    .await
    .map_err(|_| Err::Internal)?;
    if updated.is_none() {
        return Err(Err::NotFound);
    }
    let message = message_row(&state.db, actor.company_id, message_id, &actor.user_id).await?;
    emit(
        "message.pinned",
        actor.company_id,
        message.get("channel_id").and_then(Value::as_i64),
        Some(message_id.to_string()),
    );
    Ok(Json(message))
}

// ---------------------------------------------------------------------------
// docs
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
struct DocInput {
    #[serde(default)]
    id: Option<i64>,
    title: String,
    #[serde(default)]
    content_md: Option<String>,
}

const DOC_SELECT: &str =
    "SELECT id, channel_id, title, content_md, updated_by, created_at, updated_at";

async fn list_docs(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(channel_id): Path<i64>,
) -> R<Json<Value>> {
    let actor = context(&headers, &state).await?;
    require_channel(&state.db, actor.company_id, channel_id).await?;
    let rows = sqlx::query(&format!(
        "{DOC_SELECT} FROM aurora_docs WHERE company_id=$1 AND channel_id=$2
         ORDER BY updated_at DESC, id DESC"
    ))
    .bind(actor.company_id)
    .bind(channel_id)
    .fetch_all(&state.db)
    .await
    .map_err(|_| Err::Internal)?;
    Ok(Json(Value::Array(rows.iter().map(doc_json).collect())))
}

async fn upsert_doc(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(channel_id): Path<i64>,
    Json(input): Json<DocInput>,
) -> R<Json<Value>> {
    let actor = context(&headers, &state).await?;
    require_channel(&state.db, actor.company_id, channel_id).await?;
    let title = validate_len(&input.title, "title", 200)?;
    if input
        .content_md
        .as_deref()
        .is_some_and(|content| content.chars().count() > 200_000)
    {
        return Err(Err::Bad(
            "content_md must contain at most 200000 characters".into(),
        ));
    }
    let content = input.content_md.unwrap_or_default();
    let author_name = user_name(&state.db, &actor.user_id).await;
    let row = match input.id {
        Some(doc_id) => sqlx::query(
            "UPDATE aurora_docs
             SET title=$4, content_md=$5, updated_by=$6, updated_at=now()
             WHERE company_id=$1 AND channel_id=$2 AND id=$3
             RETURNING id, channel_id, title, content_md, updated_by, created_at, updated_at",
        )
        .bind(actor.company_id)
        .bind(channel_id)
        .bind(doc_id)
        .bind(&title)
        .bind(&content)
        .bind(&author_name)
        .fetch_optional(&state.db)
        .await
        .map_err(|_| Err::Internal)?
        .ok_or(Err::NotFound)?,
        None => sqlx::query(
            "INSERT INTO aurora_docs (company_id, channel_id, title, content_md, updated_by)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING id, channel_id, title, content_md, updated_by, created_at, updated_at",
        )
        .bind(actor.company_id)
        .bind(channel_id)
        .bind(&title)
        .bind(&content)
        .bind(&author_name)
        .fetch_one(&state.db)
        .await
        .map_err(|_| Err::Internal)?,
    };
    emit(
        "doc.updated",
        actor.company_id,
        Some(channel_id),
        row.try_get::<i64, _>("id").ok().map(|id| id.to_string()),
    );
    Ok(Json(doc_json(&row)))
}

// ---------------------------------------------------------------------------
// tasks
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
struct TaskQuery {
    #[serde(default)]
    status: Option<String>,
    #[serde(default)]
    assignee: Option<String>,
    #[serde(default)]
    source_type: Option<String>,
    #[serde(default, alias = "my_day")]
    my_day_date: Option<String>,
    #[serde(default)]
    limit: Option<i64>,
}

#[derive(Deserialize)]
struct TaskInput {
    title: String,
    #[serde(default)]
    description: Option<String>,
    #[serde(default)]
    status: Option<String>,
    #[serde(default)]
    priority: Option<String>,
    #[serde(default)]
    assignee_name: Option<String>,
    #[serde(default)]
    due_date: Option<String>,
    due_time: Option<String>,
    area_label: Option<String>,
    steps: Option<Vec<String>>,
    checked: Option<Vec<i32>>,
    #[serde(default, alias = "my_day")]
    my_day_date: Option<String>,
    #[serde(default)]
    source_type: Option<String>,
    #[serde(default)]
    source_id: Option<String>,
    /// Shortcut for "create a task from this message".
    #[serde(default)]
    message_id: Option<i64>,
}

#[derive(Deserialize)]
struct TaskPatch {
    #[serde(default)]
    title: Option<String>,
    #[serde(default, deserialize_with = "double_option")]
    description: Option<Option<String>>,
    #[serde(default)]
    status: Option<String>,
    #[serde(default)]
    priority: Option<String>,
    #[serde(default, deserialize_with = "double_option")]
    assignee_name: Option<Option<String>>,
    #[serde(default, deserialize_with = "double_option")]
    due_date: Option<Option<String>>,
    #[serde(default, deserialize_with = "double_option")]
    due_time: Option<Option<String>>,
    #[serde(default, deserialize_with = "double_option")]
    area_label: Option<Option<String>>,
    #[serde(default, deserialize_with = "double_option")]
    steps: Option<Option<Vec<String>>>,
    #[serde(default, deserialize_with = "double_option")]
    checked: Option<Option<Vec<i32>>>,
    #[serde(default, alias = "my_day", deserialize_with = "double_option")]
    my_day_date: Option<Option<String>>,
}

async fn list_tasks(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(query): Query<TaskQuery>,
) -> R<Json<Vec<Task>>> {
    let actor = context(&headers, &state).await?;
    let my_day = optional_day(query.my_day_date.as_deref(), "my_day_date")?;
    let status = validate_optional(query.status.as_deref(), "status", 16)?;
    let assignee = validate_optional(query.assignee.as_deref(), "assignee", 120)?;
    let source_type = validate_optional(query.source_type.as_deref(), "source_type", 32)?;
    let limit = query.limit.unwrap_or(200).clamp(1, 500);
    let tasks = sqlx::query_as::<_, Task>(&format!(
        "{TASK_SELECT} FROM aurora_tasks WHERE company_id=$1
           AND ($2::text IS NULL OR status=$2)
           AND ($3::text IS NULL OR lower(assignee_name)=lower($3))
           AND ($4::date IS NULL OR my_day_date=$4)
           AND ($5::text IS NULL OR source_type=$5)
         ORDER BY COALESCE(due_date, my_day_date, created_at::date), id DESC
         LIMIT $6"
    ))
    .bind(actor.company_id)
    .bind(status)
    .bind(assignee)
    .bind(my_day)
    .bind(source_type)
    .bind(limit)
    .fetch_all(&state.db)
    .await
    .map_err(|_| Err::Internal)?;
    Ok(Json(tasks))
}

fn task_time(value: Option<String>) -> R<Option<String>> {
    let Some(time) = value.filter(|s| !s.is_empty()) else {
        return Ok(None);
    };
    let valid = matches!(
        time.as_bytes(),
        [b'0'..=b'2', b'0'..=b'9', b':', b'0'..=b'5', b'0'..=b'9']
    );
    if !valid || time.as_str() > "23:59" {
        return Err(Err::Bad("due_time must be HH:mm".into()));
    }
    Ok(Some(time))
}

fn task_checked(count: usize, checked: Vec<i32>) -> R<Vec<i32>> {
    if checked.iter().any(|&i| i < 0 || i as usize >= count) {
        return Err(Err::Bad("checked index outside steps".into()));
    }
    Ok(checked)
}

async fn create_task(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(input): Json<TaskInput>,
) -> R<(StatusCode, Json<Task>)> {
    let actor = context(&headers, &state).await?;
    let title = validate_len(&input.title, "title", 200)?;
    let description =
        validate_optional(input.description.as_deref(), "description", 4000)?.unwrap_or_default();
    let status = task_status(input.status.as_deref())?;
    let priority = task_priority(input.priority.as_deref())?;
    let assignee = validate_optional(input.assignee_name.as_deref(), "assignee_name", 120)?;
    let due_date = optional_day(input.due_date.as_deref(), "due_date")?;
    let my_day = optional_day(input.my_day_date.as_deref(), "my_day_date")?;
    let (source_type, source_id) = resolve_source(&state.db, actor.company_id, &input).await?;
    let steps = input.steps.unwrap_or_default();
    let checked = task_checked(steps.len(), input.checked.unwrap_or_default())?;
    let task = sqlx::query_as::<_, Task>(
        "INSERT INTO aurora_tasks
            (company_id, title, description, status, priority, assignee_name, due_date,
             source_type, source_id, my_day_date, created_by, due_time, area_label, steps, checked, details_saved)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, TRUE)
         RETURNING id, title, description, status, priority, assignee_name, due_date,
                   due_time, area_label, steps, checked, details_saved, source_type, source_id, my_day_date, created_by, created_at, updated_at",
    )
    .bind(actor.company_id)
    .bind(&title)
    .bind(&description)
    .bind(&status)
    .bind(&priority)
    .bind(&assignee)
    .bind(due_date)
    .bind(&source_type)
    .bind(&source_id)
    .bind(my_day)
    .bind(&actor.user_id)
    .bind(task_time(input.due_time)?)
    .bind(input.area_label.filter(|s| !s.is_empty()))
    .bind(steps)
    .bind(checked)
    .fetch_one(&state.db)
    .await
    .map_err(|_| Err::Internal)?;
    emit(
        "task.created",
        actor.company_id,
        None,
        Some(task.id.to_string()),
    );
    Ok((StatusCode::CREATED, Json(task)))
}

async fn resolve_source(
    pool: &PgPool,
    company_id: i64,
    input: &TaskInput,
) -> R<(Option<String>, Option<String>)> {
    if let Some(message_id) = input.message_id {
        let exists: bool = sqlx::query_scalar(
            "SELECT EXISTS(SELECT 1 FROM aurora_messages WHERE company_id=$1 AND id=$2)",
        )
        .bind(company_id)
        .bind(message_id)
        .fetch_one(pool)
        .await
        .map_err(|_| Err::Internal)?;
        if !exists {
            return Err(Err::Bad(
                "message_id does not belong to this company".into(),
            ));
        }
        return Ok((Some("message".into()), Some(message_id.to_string())));
    }
    let source_type = validate_optional(input.source_type.as_deref(), "source_type", 32)?;
    let source_id = validate_optional(input.source_id.as_deref(), "source_id", 64)?;
    if source_type.is_some() != source_id.is_some() {
        return Err(Err::Bad(
            "source_type and source_id must be sent together".into(),
        ));
    }
    if source_type.as_deref() == Some("message") {
        let message_id = source_id
            .as_deref()
            .and_then(|value| value.parse::<i64>().ok())
            .ok_or_else(|| Err::Bad("source_id must be a message id".into()))?;
        let exists: bool = sqlx::query_scalar(
            "SELECT EXISTS(SELECT 1 FROM aurora_messages WHERE company_id=$1 AND id=$2)",
        )
        .bind(company_id)
        .bind(message_id)
        .fetch_one(pool)
        .await
        .map_err(|_| Err::Internal)?;
        if !exists {
            return Err(Err::Bad("source_id does not belong to this company".into()));
        }
    }
    Ok((source_type, source_id))
}

async fn update_task(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(task_id): Path<i64>,
    Json(input): Json<TaskPatch>,
) -> R<Json<Task>> {
    let actor = context(&headers, &state).await?;
    let mut tx = state.db.begin().await.map_err(|_| Err::Internal)?;
    let mut task = sqlx::query_as::<_, Task>(&format!(
        "{TASK_SELECT} FROM aurora_tasks WHERE company_id=$1 AND id=$2 FOR UPDATE"
    ))
    .bind(actor.company_id)
    .bind(task_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| Err::Internal)?
    .ok_or(Err::NotFound)?;
    if let Some(title) = input.title {
        task.title = validate_len(&title, "title", 200)?;
    }
    if let Some(description) = input.description {
        task.description =
            validate_optional(description.as_deref(), "description", 4000)?.unwrap_or_default();
    }
    if let Some(status) = input.status {
        task.status = task_status(Some(&status))?;
    }
    if let Some(priority) = input.priority {
        task.priority = task_priority(Some(&priority))?;
    }
    if let Some(assignee) = input.assignee_name {
        task.assignee_name = validate_optional(assignee.as_deref(), "assignee_name", 120)?;
    }
    if let Some(due_date) = input.due_date {
        task.due_date = optional_day(due_date.as_deref(), "due_date")?;
    }
    if let Some(my_day) = input.my_day_date {
        task.my_day_date = optional_day(my_day.as_deref(), "my_day_date")?;
    }
    let details_changed = input.due_time.is_some() || input.area_label.is_some()
        || input.steps.is_some() || input.checked.is_some();
    if let Some(time) = input.due_time {
        task.due_time = task_time(time)?;
    }
    if let Some(area) = input.area_label {
        task.area_label = area.filter(|s| !s.is_empty());
    }
    if let Some(steps) = input.steps {
        task.steps = steps.unwrap_or_default();
        task.checked.retain(|&i| (i as usize) < task.steps.len());
    }
    if let Some(checked) = input.checked {
        task.checked = task_checked(task.steps.len(), checked.unwrap_or_default())?;
    }
    let task = sqlx::query_as::<_, Task>(
        "UPDATE aurora_tasks
         SET title=$3, description=$4, status=$5, priority=$6, assignee_name=$7,
             due_date=$8, my_day_date=$9, due_time=$10, area_label=$11,
             steps=$12, checked=$13, details_saved=details_saved OR $14, updated_at=now()
         WHERE company_id=$1 AND id=$2
         RETURNING id, title, description, status, priority, assignee_name, due_date,
                   due_time, area_label, steps, checked, details_saved, source_type, source_id, my_day_date, created_by, created_at, updated_at",
    )
    .bind(actor.company_id)
    .bind(task_id)
    .bind(&task.title)
    .bind(&task.description)
    .bind(&task.status)
    .bind(&task.priority)
    .bind(&task.assignee_name)
    .bind(task.due_date)
    .bind(task.my_day_date)
    .bind(&task.due_time)
    .bind(&task.area_label)
    .bind(&task.steps)
    .bind(&task.checked)
    .bind(details_changed)
    .fetch_one(&mut *tx)
    .await
    .map_err(|_| Err::Internal)?;
    tx.commit().await.map_err(|_| Err::Internal)?;
    emit(
        "task.updated",
        actor.company_id,
        None,
        Some(task.id.to_string()),
    );
    Ok(Json(task))
}

async fn delete_task(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(task_id): Path<i64>,
) -> R<StatusCode> {
    let actor = context(&headers, &state).await?;
    let deleted: Option<i64> =
        sqlx::query_scalar("DELETE FROM aurora_tasks WHERE company_id=$1 AND id=$2 RETURNING id")
            .bind(actor.company_id)
            .bind(task_id)
            .fetch_optional(&state.db)
            .await
            .map_err(|_| Err::Internal)?;
    if deleted.is_none() {
        return Err(Err::NotFound);
    }
    emit(
        "task.deleted",
        actor.company_id,
        None,
        Some(task_id.to_string()),
    );
    Ok(StatusCode::NO_CONTENT)
}

// ---------------------------------------------------------------------------
// events
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
struct EventQuery {
    #[serde(default)]
    start: Option<String>,
    #[serde(default)]
    end: Option<String>,
}

#[derive(Deserialize)]
struct EventInput {
    title: String,
    #[serde(default)]
    description: Option<String>,
    #[serde(default, alias = "start")]
    start_at: String,
    #[serde(default, alias = "end")]
    end_at: Option<String>,
    #[serde(default)]
    all_day: bool,
    #[serde(default)]
    category: Option<String>,
}

#[derive(Deserialize)]
struct EventPatch {
    #[serde(default)]
    title: Option<String>,
    #[serde(default, deserialize_with = "double_option")]
    description: Option<Option<String>>,
    #[serde(default, alias = "start")]
    start_at: Option<String>,
    #[serde(default, alias = "end", deserialize_with = "double_option")]
    end_at: Option<Option<String>>,
    #[serde(default)]
    all_day: Option<bool>,
    #[serde(default)]
    category: Option<String>,
}

async fn list_events(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(query): Query<EventQuery>,
) -> R<Json<Vec<Event>>> {
    let actor = context(&headers, &state).await?;
    let start = query
        .start
        .as_deref()
        .map(|value| parse_timestamp(value, "start"))
        .transpose()?;
    let end = query
        .end
        .as_deref()
        .map(|value| parse_timestamp(value, "end"))
        .transpose()?;
    let events = sqlx::query_as::<_, Event>(&format!(
        "{EVENT_SELECT} FROM aurora_events WHERE company_id=$1
           AND ($2::timestamptz IS NULL OR end_at >= $2)
           AND ($3::timestamptz IS NULL OR start_at <= $3)
         ORDER BY start_at, id"
    ))
    .bind(actor.company_id)
    .bind(start)
    .bind(end)
    .fetch_all(&state.db)
    .await
    .map_err(|_| Err::Internal)?;
    Ok(Json(events))
}

async fn create_event(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(input): Json<EventInput>,
) -> R<(StatusCode, Json<Event>)> {
    let actor = context(&headers, &state).await?;
    let title = validate_len(&input.title, "title", 200)?;
    let description =
        validate_optional(input.description.as_deref(), "description", 4000)?.unwrap_or_default();
    let category = validate_optional(input.category.as_deref(), "category", 40)?
        .unwrap_or_else(|| "geral".into());
    let start_at = parse_timestamp(&input.start_at, "start_at")?;
    let end_at = match input.end_at.as_deref() {
        Some(value) if !value.trim().is_empty() => parse_timestamp(value, "end_at")?,
        _ => start_at + ChronoDuration::hours(1),
    };
    let end_at = normalized_end(start_at, end_at);
    let event = sqlx::query_as::<_, Event>(
        "INSERT INTO aurora_events
            (company_id, title, description, start_at, end_at, all_day, category, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id, title, description, start_at, end_at, all_day, category,
                   created_by, created_at, updated_at",
    )
    .bind(actor.company_id)
    .bind(&title)
    .bind(&description)
    .bind(start_at)
    .bind(end_at)
    .bind(input.all_day)
    .bind(&category)
    .bind(&actor.user_id)
    .fetch_one(&state.db)
    .await
    .map_err(|_| Err::Internal)?;
    emit(
        "event.created",
        actor.company_id,
        None,
        Some(event.id.to_string()),
    );
    Ok((StatusCode::CREATED, Json(event)))
}

async fn update_event(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(event_id): Path<i64>,
    Json(input): Json<EventPatch>,
) -> R<Json<Event>> {
    let actor = context(&headers, &state).await?;
    let mut tx = state.db.begin().await.map_err(|_| Err::Internal)?;
    let mut event = sqlx::query_as::<_, Event>(&format!(
        "{EVENT_SELECT} FROM aurora_events WHERE company_id=$1 AND id=$2 FOR UPDATE"
    ))
    .bind(actor.company_id)
    .bind(event_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| Err::Internal)?
    .ok_or(Err::NotFound)?;
    if let Some(title) = input.title {
        event.title = validate_len(&title, "title", 200)?;
    }
    if let Some(description) = input.description {
        event.description =
            validate_optional(description.as_deref(), "description", 4000)?.unwrap_or_default();
    }
    if let Some(start_at) = input.start_at {
        event.start_at = parse_timestamp(&start_at, "start_at")?;
    }
    if let Some(end_at) = input.end_at {
        event.end_at = match end_at.as_deref() {
            Some(value) if !value.trim().is_empty() => parse_timestamp(value, "end_at")?,
            _ => event.start_at,
        };
    }
    event.end_at = normalized_end(event.start_at, event.end_at);
    if let Some(all_day) = input.all_day {
        event.all_day = all_day;
    }
    if let Some(category) = input.category {
        event.category = validate_len(&category, "category", 40)?;
    }
    let event = sqlx::query_as::<_, Event>(
        "UPDATE aurora_events
         SET title=$3, description=$4, start_at=$5, end_at=$6, all_day=$7, category=$8,
             updated_at=now()
         WHERE company_id=$1 AND id=$2
         RETURNING id, title, description, start_at, end_at, all_day, category,
                   created_by, created_at, updated_at",
    )
    .bind(actor.company_id)
    .bind(event_id)
    .bind(&event.title)
    .bind(&event.description)
    .bind(event.start_at)
    .bind(event.end_at)
    .bind(event.all_day)
    .bind(&event.category)
    .fetch_one(&mut *tx)
    .await
    .map_err(|_| Err::Internal)?;
    tx.commit().await.map_err(|_| Err::Internal)?;
    emit(
        "event.updated",
        actor.company_id,
        None,
        Some(event.id.to_string()),
    );
    Ok(Json(event))
}

async fn delete_event(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(event_id): Path<i64>,
) -> R<StatusCode> {
    let actor = context(&headers, &state).await?;
    let deleted: Option<i64> =
        sqlx::query_scalar("DELETE FROM aurora_events WHERE company_id=$1 AND id=$2 RETURNING id")
            .bind(actor.company_id)
            .bind(event_id)
            .fetch_optional(&state.db)
            .await
            .map_err(|_| Err::Internal)?;
    if deleted.is_none() {
        return Err(Err::NotFound);
    }
    emit(
        "event.deleted",
        actor.company_id,
        None,
        Some(event_id.to_string()),
    );
    Ok(StatusCode::NO_CONTENT)
}

// ---------------------------------------------------------------------------
// chart snapshots
// ---------------------------------------------------------------------------

/// Columns every snapshot response carries. Kept as one list so list, create and
/// patch cannot drift apart.
const SNAPSHOT_COLUMNS: &str = "id, channel_id, title, chart_type, filters_json, \
     frozen_metrics_json, decision_note, owner_name, review_date, created_at";

#[derive(Deserialize)]
struct SnapshotQuery {
    #[serde(default)]
    channel_id: Option<i64>,
    #[serde(default)]
    limit: Option<i64>,
}

#[derive(Deserialize)]
struct SnapshotInput {
    title: String,
    #[serde(default)]
    channel_id: Option<i64>,
    #[serde(default)]
    chart_type: Option<String>,
    #[serde(default)]
    filters: Option<Value>,
    #[serde(default)]
    frozen_metrics: Option<Value>,
    #[serde(default)]
    decision_note: Option<String>,
    #[serde(default)]
    owner_name: Option<String>,
    #[serde(default)]
    review_date: Option<String>,
}

/// Only the decision fields are patchable; each one distinguishes an absent
/// field (keep) from `null` (clear). `company_id` is always taken from the
/// authenticated actor, never from the body.
#[derive(Deserialize)]
struct SnapshotPatch {
    #[serde(default, deserialize_with = "double_option")]
    decision_note: Option<Option<String>>,
    #[serde(default, deserialize_with = "double_option")]
    owner_name: Option<Option<String>>,
    #[serde(default, deserialize_with = "double_option")]
    review_date: Option<Option<String>>,
}

async fn list_snapshots(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(query): Query<SnapshotQuery>,
) -> R<Json<Value>> {
    let actor = context(&headers, &state).await?;
    let limit = query.limit.unwrap_or(100).clamp(1, 200);
    let rows = sqlx::query(&format!(
        "SELECT {SNAPSHOT_COLUMNS}
         FROM aurora_chart_snapshots
         WHERE company_id=$1 AND ($2::bigint IS NULL OR channel_id=$2)
         ORDER BY id DESC LIMIT $3"
    ))
    .bind(actor.company_id)
    .bind(query.channel_id)
    .bind(limit)
    .fetch_all(&state.db)
    .await
    .map_err(|_| Err::Internal)?;
    Ok(Json(Value::Array(rows.iter().map(snapshot_json).collect())))
}

async fn create_snapshot(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(input): Json<SnapshotInput>,
) -> R<(StatusCode, Json<Value>)> {
    let actor = context(&headers, &state).await?;
    let title = validate_len(&input.title, "title", 160)?;
    let chart_type = chart_type(input.chart_type.as_deref())?;
    let decision_note = validate_optional(input.decision_note.as_deref(), "decision_note", 2000)?
        .unwrap_or_default();
    let owner_name = match validate_optional(input.owner_name.as_deref(), "owner_name", 120)? {
        Some(owner) => owner,
        None => user_name(&state.db, &actor.user_id).await,
    };
    let review_date = optional_day(input.review_date.as_deref(), "review_date")?;
    if let Some(channel_id) = input.channel_id {
        require_channel(&state.db, actor.company_id, channel_id).await?;
    }
    let filters = input.filters.unwrap_or_else(|| json!({})).to_string();
    let frozen_metrics = input
        .frozen_metrics
        .unwrap_or_else(|| json!({}))
        .to_string();
    let row = sqlx::query(&format!(
        "INSERT INTO aurora_chart_snapshots
            (company_id, channel_id, title, chart_type, filters_json, frozen_metrics_json,
             decision_note, owner_name, review_date)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING {SNAPSHOT_COLUMNS}"
    ))
    .bind(actor.company_id)
    .bind(input.channel_id)
    .bind(&title)
    .bind(&chart_type)
    .bind(&filters)
    .bind(&frozen_metrics)
    .bind(&decision_note)
    .bind(&owner_name)
    .bind(review_date)
    .fetch_one(&state.db)
    .await
    .map_err(|_| Err::Internal)?;
    emit(
        "snapshot.created",
        actor.company_id,
        input.channel_id,
        row.try_get::<i64, _>("id").ok().map(|id| id.to_string()),
    );
    Ok((StatusCode::CREATED, Json(snapshot_json(&row))))
}

/// `PATCH /api/v1/aurora/chart-snapshots/:snapshot_id` records the decision of a
/// frozen chart. The row is locked and matched by `company_id` and `id` in the
/// same statement, so a snapshot of another company is a 404 and is never
/// updated.
async fn update_snapshot(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(snapshot_id): Path<i64>,
    Json(input): Json<SnapshotPatch>,
) -> R<Json<Value>> {
    let actor = context(&headers, &state).await?;
    let mut tx = state.db.begin().await.map_err(|_| Err::Internal)?;
    let current = sqlx::query(
        "SELECT decision_note, owner_name, review_date
         FROM aurora_chart_snapshots
         WHERE company_id=$1 AND id=$2 FOR UPDATE",
    )
    .bind(actor.company_id)
    .bind(snapshot_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| Err::Internal)?
    .ok_or(Err::NotFound)?;

    let decision_note = match input.decision_note {
        Some(value) => {
            validate_optional(value.as_deref(), "decision_note", 2000)?.unwrap_or_default()
        }
        None => current.get::<String, _>("decision_note"),
    };
    let owner_name = match input.owner_name {
        Some(value) => validate_optional(value.as_deref(), "owner_name", 120)?.unwrap_or_default(),
        None => current.get::<String, _>("owner_name"),
    };
    let review_date = match input.review_date {
        Some(value) => optional_day(value.as_deref(), "review_date")?,
        None => current.get::<Option<NaiveDate>, _>("review_date"),
    };

    let row = sqlx::query(&format!(
        "UPDATE aurora_chart_snapshots
         SET decision_note=$3, owner_name=$4, review_date=$5
         WHERE company_id=$1 AND id=$2
         RETURNING {SNAPSHOT_COLUMNS}"
    ))
    .bind(actor.company_id)
    .bind(snapshot_id)
    .bind(&decision_note)
    .bind(&owner_name)
    .bind(review_date)
    .fetch_one(&mut *tx)
    .await
    .map_err(|_| Err::Internal)?;
    tx.commit().await.map_err(|_| Err::Internal)?;
    emit(
        "snapshot.updated",
        actor.company_id,
        row.try_get::<Option<i64>, _>("channel_id").ok().flatten(),
        Some(snapshot_id.to_string()),
    );
    Ok(Json(snapshot_json(&row)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn channel_read_requires_integer_message_id() {
        let input: ReadChannel = serde_json::from_value(json!({"message_id": 42})).unwrap();
        assert_eq!(input.message_id, 42);
        for invalid in [
            json!({}),
            json!({"message_id": "42"}),
            json!({"message_id": 1.5}),
        ] {
            assert!(serde_json::from_value::<ReadChannel>(invalid).is_err());
        }
    }

    #[test]
    fn text_validation_trims_and_bounds_field_length() {
        assert_eq!(validate_len("  hello  ", "body", 10).unwrap(), "hello");
        assert!(validate_len("   ", "body", 10).is_err());
        assert!(validate_len(&"x".repeat(11), "body", 10).is_err());
        assert_eq!(validate_len(&"x".repeat(10), "body", 10).unwrap().len(), 10);
        assert_eq!(validate_optional(Some("   "), "x", 5).unwrap(), None);
        assert_eq!(
            validate_optional(Some(" note "), "x", 5)
                .unwrap()
                .as_deref(),
            Some("note")
        );
        assert!(validate_optional(Some("toolong"), "x", 5).is_err());
    }

    #[test]
    fn slugs_are_normalized_and_bounded() {
        assert_eq!(normalize_slug("  Comercial  ").unwrap(), "comercial");
        assert_eq!(
            normalize_slug("Importações 2026").unwrap(),
            "importacoes-2026"
        );
        assert_eq!(normalize_slug("SOP / Processos").unwrap(), "sop-processos");
        assert!(normalize_slug("   ").is_err());
        assert!(normalize_slug(&"a".repeat(49)).is_err());
    }

    #[test]
    fn task_status_priority_and_chart_type_use_whitelists() {
        assert_eq!(task_status(None).unwrap(), "todo");
        assert_eq!(task_status(Some("doing")).unwrap(), "doing");
        assert!(task_status(Some("unknown")).is_err());
        assert_eq!(task_priority(None).unwrap(), "medium");
        assert_eq!(task_priority(Some("urgent")).unwrap(), "urgent");
        assert!(task_priority(Some("asap")).is_err());
        assert_eq!(chart_type(None).unwrap(), "line");
        assert_eq!(chart_type(Some("kpi")).unwrap(), "kpi");
        assert!(chart_type(Some("radar")).is_err());
    }

    #[test]
    fn dates_and_timestamps_accept_iso_and_rfc3339() {
        assert_eq!(
            parse_day("2026-12-14", "due_date").unwrap(),
            NaiveDate::from_ymd_opt(2026, 12, 14).unwrap()
        );
        assert!(parse_day("14/12/2026", "due_date").is_err());
        assert_eq!(optional_day(Some(""), "due_date").unwrap(), None);
        assert_eq!(optional_day(None, "due_date").unwrap(), None);
        let expected = DateTime::parse_from_rfc3339("2026-12-14T10:00:00Z")
            .unwrap()
            .with_timezone(&Utc);
        assert_eq!(
            parse_timestamp("2026-12-14T10:00:00Z", "start_at").unwrap(),
            expected
        );
        assert_eq!(
            parse_timestamp("2026-12-14T10:00:00", "start_at").unwrap(),
            expected
        );
        assert!(parse_timestamp("14/12/2026", "start_at").is_err());
    }

    #[test]
    fn end_is_never_before_start() {
        let start = parse_timestamp("2026-12-14T10:00:00Z", "start_at").unwrap();
        let before = parse_timestamp("2026-12-14T09:00:00Z", "end_at").unwrap();
        let after = parse_timestamp("2026-12-14T12:00:00Z", "end_at").unwrap();
        assert_eq!(
            normalized_end(start, before),
            start + ChronoDuration::hours(1)
        );
        assert_eq!(normalized_end(start, after), after);
        assert_eq!(
            normalized_end(start, start),
            start + ChronoDuration::hours(1)
        );
    }

    #[test]
    fn reactions_toggle_on_and_off_per_user() {
        let once = toggle_reaction_json("[]", "👍", "user-1", "Ana");
        let parsed = parse_json(&once);
        assert_eq!(parsed[0]["emoji"], "👍");
        assert_eq!(parsed[0]["users"][0]["id"], "user-1");
        assert_eq!(parsed[0]["users"][0]["name"], "Ana");

        let twice = toggle_reaction_json(&once, "👍", "user-1", "Ana");
        assert!(parse_json(&twice).as_array().unwrap().is_empty());

        let second_user = toggle_reaction_json(&once, "👍", "user-2", "Bia");
        assert_eq!(
            parse_json(&second_user)[0]["users"]
                .as_array()
                .unwrap()
                .len(),
            2
        );

        let other_emoji = toggle_reaction_json(&once, "🔥", "user-1", "Ana");
        assert_eq!(parse_json(&other_emoji).as_array().unwrap().len(), 2);
    }

    #[test]
    fn corrupt_reaction_payloads_degrade_to_empty() {
        assert_eq!(parse_json("not json"), json!([]));
        assert_eq!(parse_json_object("not json"), json!({}));
        let recovered = toggle_reaction_json("{broken", "👍", "user-1", "Ana");
        assert_eq!(parse_json(&recovered)[0]["users"][0]["name"], "Ana");
    }

    #[test]
    fn linked_entity_types_are_whitelisted() {
        assert_eq!(entity_type(None).unwrap(), None);
        assert_eq!(
            entity_type(Some(" task ")).unwrap().as_deref(),
            Some("task")
        );
        assert!(entity_type(Some("unknown_entity")).is_err());
    }

    #[test]
    fn doc_content_round_trips_body_and_checklist() {
        let content = "Ata da revisão\n- [x] Conferir lacre\n- [ ] Anexar cotação";
        let (body, checklist) = split_doc_content(content);
        assert_eq!(body, "Ata da revisão");
        assert_eq!(
            checklist,
            vec![
                ChecklistItem {
                    done: true,
                    text: "Conferir lacre".into(),
                },
                ChecklistItem {
                    done: false,
                    text: "Anexar cotação".into(),
                },
            ]
        );

        // Same rendering the desktop editor writes (`body` then one line per
        // item), so a read followed by a write preserves the document.
        let rendered = std::iter::once(body)
            .chain(
                checklist
                    .iter()
                    .map(|item| format!("- [{}] {}", if item.done { "x" } else { " " }, item.text)),
            )
            .filter(|line| !line.is_empty())
            .collect::<Vec<_>>()
            .join("\n");
        assert_eq!(rendered, content);
    }

    #[test]
    fn doc_without_checklist_keeps_the_whole_content_as_body() {
        let content = "Caderno de recebimento\n- item comum\n\n- [y] não é item";
        let (body, checklist) = split_doc_content(content);
        assert_eq!(body, content);
        assert!(checklist.is_empty());
    }

    #[test]
    fn checklist_lines_accept_bullet_variants_and_reject_other_markers() {
        assert_eq!(
            parse_checklist_line("* [X] Feito"),
            Some(ChecklistItem {
                done: true,
                text: "Feito".into(),
            })
        );
        assert_eq!(
            parse_checklist_line("  + [ ] Pendente"),
            Some(ChecklistItem {
                done: false,
                text: "Pendente".into(),
            })
        );
        assert_eq!(
            parse_checklist_line("- [ ] "),
            Some(ChecklistItem {
                done: false,
                text: String::new(),
            })
        );
        assert!(parse_checklist_line("- item comum").is_none());
        assert!(parse_checklist_line("- [y] inválido").is_none());
        assert!(parse_checklist_line("-[ ] sem espaço").is_none());
        assert!(parse_checklist_line("1. [ ] numerado").is_none());
    }

    #[test]
    fn snapshot_patch_distinguishes_absent_from_null() {
        let patch: SnapshotPatch = serde_json::from_str(
            r#"{"decision_note":"Fechar preço","owner_name":null,"review_date":"2027-01-15"}"#,
        )
        .expect("snapshot patch");
        assert_eq!(patch.decision_note, Some(Some("Fechar preço".into())));
        assert_eq!(patch.owner_name, Some(None));
        assert_eq!(patch.review_date, Some(Some("2027-01-15".into())));

        let untouched: SnapshotPatch = serde_json::from_str("{}").expect("empty patch");
        assert!(untouched.decision_note.is_none());
        assert!(untouched.owner_name.is_none());
        assert!(untouched.review_date.is_none());

        let cleared: SnapshotPatch =
            serde_json::from_str(r#"{"review_date":null}"#).expect("clearing patch");
        assert_eq!(cleared.review_date, Some(None));
        assert!(cleared.decision_note.is_none());
    }

    #[tokio::test]
    async fn missing_schema_answers_503_with_the_recorded_cause() {
        use axum::body::to_bytes;

        let response = Err::SchemaUnavailable(
            "aurora_collab schema could not be created or verified: permission denied".into(),
        )
        .into_response();
        assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
        let bytes = to_bytes(response.into_body(), 8 * 1024)
            .await
            .expect("body");
        let payload: Value = serde_json::from_slice(&bytes).expect("json body");
        assert_eq!(payload["code"], "aurora_schema_unavailable");
        assert_eq!(payload["module"], "aurora_collab");
        assert_eq!(payload["status"], "unavailable");
        assert!(payload["detail"]
            .as_str()
            .expect("detail")
            .contains("permission denied"));
    }

    #[test]
    fn payloads_deserialize_with_expected_defaults() {
        let message: MessageInput =
            serde_json::from_str(r#"{"body":"oi"}"#).expect("message payload");
        assert_eq!(message.body, "oi");
        assert!(message.parent_id.is_none());

        let task: TaskInput =
            serde_json::from_str(r#"{"title":"Revisar DRE","my_day":"2026-12-14"}"#)
                .expect("task payload");
        assert_eq!(task.my_day_date.as_deref(), Some("2026-12-14"));
        assert!(task.message_id.is_none());

        let patch: TaskPatch =
            serde_json::from_str(r#"{"description":null,"due_date":"2026-12-14"}"#)
                .expect("task patch");
        assert_eq!(patch.description, Some(None));
        assert_eq!(patch.due_date, Some(Some("2026-12-14".into())));
        assert!(patch.title.is_none());
        // An absent field stays distinguishable from an explicit null.
        let untouched: TaskPatch = serde_json::from_str("{}").expect("empty patch");
        assert_eq!(untouched.due_date, None);
        assert_eq!(untouched.checked, None);
        let clear: TaskPatch = serde_json::from_str(
            r#"{"due_time":null,"area_label":null,"steps":[],"checked":null}"#,
        )
        .unwrap();
        assert_eq!(clear.due_time, Some(None));
        assert_eq!(clear.area_label, Some(None));
        assert_eq!(clear.steps, Some(Some(vec![])));
        assert_eq!(clear.checked, Some(None));
    }

    #[test]
    fn task_time_and_checked_validate_boundaries() {
        for time in ["24:00", "12:60", "9:00", "12:00:00"] {
            assert!(task_time(Some(time.into())).is_err());
        }
        assert!(task_time(Some("23:59".into())).is_ok());
        assert!(task_checked(1, vec![0]).is_ok());
        assert!(task_checked(1, vec![1]).is_err());
        assert!(task_checked(1, vec![-1]).is_err());

        let event: EventInput =
            serde_json::from_str(r#"{"title":"Kickoff","start":"2026-12-14T10:00:00Z"}"#)
                .expect("event payload");
        assert!(event.end_at.is_none());
        assert!(!event.all_day);
    }

    #[test]
    fn task_and_event_serialization_uses_iso_dates() {
        let task = Task {
            id: 1,
            title: "Conferir boletos".into(),
            description: String::new(),
            status: "todo".into(),
            priority: "high".into(),
            assignee_name: Some("Ana".into()),
            due_date: NaiveDate::from_ymd_opt(2026, 12, 14),
            due_time: Some("09:30".into()),
            area_label: Some("Ops".into()),
            steps: vec!["Review".into()],
            checked: vec![0],
            details_saved: true,
            source_type: Some("message".into()),
            source_id: Some("7".into()),
            my_day_date: None,
            created_by: "user-1".into(),
            created_at: DateTime::parse_from_rfc3339("2026-12-14T10:00:00Z")
                .unwrap()
                .with_timezone(&Utc),
            updated_at: DateTime::parse_from_rfc3339("2026-12-14T10:00:00Z")
                .unwrap()
                .with_timezone(&Utc),
        };
        let value = serde_json::to_value(&task).unwrap();
        assert_eq!(value["due_date"], "2026-12-14");
        assert_eq!(value["due_time"], "09:30");
        assert_eq!(value["area_label"], "Ops");
        assert_eq!(value["steps"][0], "Review");
        assert_eq!(value["checked"][0], 0);
        assert_eq!(value["my_day_date"], Value::Null);
        assert_eq!(value["created_at"], "2026-12-14T10:00:00Z");

        let event = Event {
            id: 2,
            title: "Kickoff".into(),
            description: String::new(),
            start_at: task.created_at,
            end_at: task.created_at + ChronoDuration::hours(1),
            all_day: false,
            category: "geral".into(),
            created_by: "user-1".into(),
            created_at: task.created_at,
            updated_at: task.created_at,
        };
        let value = serde_json::to_value(&event).unwrap();
        assert_eq!(value["start_at"], "2026-12-14T10:00:00Z");
        assert_eq!(value["end_at"], "2026-12-14T11:00:00Z");
    }

    #[tokio::test]
    async fn unverified_schema_blocks_every_collab_route_with_503() {
        use axum::body::{to_bytes, Body};
        use axum::http::Request;
        use sqlx::postgres::PgPoolOptions;
        use tower::ServiceExt;

        let state = Arc::new(AppState {
            db: PgPoolOptions::new()
                .connect_lazy("postgres://user:pass@127.0.0.1:1/pareto")
                .expect("lazy pool"),
            jwks_url: String::new(),
            issuer: "test".into(),
            client: reqwest::Client::new(),
        });
        let app = router().with_state(state);
        let request = Request::builder()
            .uri("/api/v1/aurora/channels")
            .body(Body::empty())
            .expect("request");
        let response = app.oneshot(request).await.expect("response");
        assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
        let bytes = to_bytes(response.into_body(), 8 * 1024)
            .await
            .expect("body");
        let payload: Value = serde_json::from_slice(&bytes).expect("json body");
        assert_eq!(payload["code"], "aurora_schema_unavailable");
        assert_eq!(payload["module"], "aurora_collab");
        assert!(payload["detail"]
            .as_str()
            .expect("detail")
            .contains("not verified"));
    }

    #[tokio::test]
    async fn router_registers_every_aurora_route() {
        use axum::body::Body;
        use axum::http::{Request, StatusCode as HttpStatus};
        use sqlx::postgres::PgPoolOptions;
        use tower::ServiceExt;

        let state = Arc::new(AppState {
            db: PgPoolOptions::new()
                .connect_lazy("postgres://user:pass@127.0.0.1:1/pareto")
                .expect("lazy pool"),
            jwks_url: String::new(),
            issuer: "test".into(),
            client: reqwest::Client::new(),
        });
        let app = router().with_state(state);
        for (method, path) in [
            ("GET", "/api/v1/aurora/stream"),
            ("GET", "/api/v1/aurora/channels"),
            ("POST", "/api/v1/aurora/channels"),
            ("GET", "/api/v1/aurora/channels/1/messages"),
            ("POST", "/api/v1/aurora/channels/1/messages"),
            ("POST", "/api/v1/aurora/messages/1/reactions"),
            ("PATCH", "/api/v1/aurora/messages/1/pin"),
            ("GET", "/api/v1/aurora/channels/1/docs"),
            ("PUT", "/api/v1/aurora/channels/1/docs"),
            ("GET", "/api/v1/aurora/tasks"),
            ("POST", "/api/v1/aurora/tasks"),
            ("PATCH", "/api/v1/aurora/tasks/1"),
            ("DELETE", "/api/v1/aurora/tasks/1"),
            ("GET", "/api/v1/aurora/events"),
            ("POST", "/api/v1/aurora/events"),
            ("PATCH", "/api/v1/aurora/events/1"),
            ("DELETE", "/api/v1/aurora/events/1"),
            ("GET", "/api/v1/aurora/chart-snapshots"),
            ("POST", "/api/v1/aurora/chart-snapshots"),
            ("PATCH", "/api/v1/aurora/chart-snapshots/1"),
        ] {
            let request = Request::builder()
                .method(method)
                .uri(path)
                .body(Body::empty())
                .unwrap();
            let status = app.clone().oneshot(request).await.unwrap().status();
            assert_ne!(
                status,
                HttpStatus::NOT_FOUND,
                "route not registered: {method} {path}"
            );
            assert_ne!(
                status,
                HttpStatus::METHOD_NOT_ALLOWED,
                "method not registered: {method} {path}"
            );
        }
    }
}
