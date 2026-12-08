use std::sync::{Arc, LazyLock};

use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use chrono::{DateTime, Duration, FixedOffset, NaiveDateTime};
use regex::Regex;
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use sqlx::{postgres::PgRow, Postgres, Row, Transaction};

use super::super::{actor_context, has_capability, ActorContext};
use crate::{ApiError, AppState};

#[derive(Deserialize)]
#[serde(untagged)]
enum EventTime {
    WithOffset(DateTime<FixedOffset>),
    WithoutOffset(NaiveDateTime),
}

impl EventTime {
    fn to_utc(&self) -> NaiveDateTime {
        match self {
            Self::WithOffset(value) => value.naive_utc(),
            Self::WithoutOffset(value) => *value,
        }
    }
}

#[derive(Deserialize)]
pub(super) struct EventCreate {
    title: String,
    start_date: EventTime,
    end_date: EventTime,
    #[serde(default = "default_event_type")]
    event_type: String,
    description: Option<String>,
    color: Option<String>,
    meet_url: Option<String>,
    platform: Option<String>,
    external_id: Option<String>,
}

fn default_event_type() -> String {
    "other".into()
}

#[derive(Deserialize)]
struct EventUpdate {
    title: Option<String>,
    start_date: Option<EventTime>,
    end_date: Option<EventTime>,
    event_type: Option<String>,
    description: Option<String>,
    color: Option<String>,
    meet_url: Option<String>,
    platform: Option<String>,
}

#[derive(Deserialize)]
pub(super) struct EventFilters {
    start: Option<EventTime>,
    end: Option<EventTime>,
    start_date: Option<EventTime>,
    end_date: Option<EventTime>,
}

const RESPONSE_COLUMNS: &str =
    "id,title,start_date,end_date,event_type,description,color,meet_url,platform,created_at,updated_at";

#[derive(Serialize)]
pub(super) struct Event {
    id: i32,
    title: String,
    start_date: NaiveDateTime,
    end_date: NaiveDateTime,
    event_type: String,
    description: Option<String>,
    color: Option<String>,
    meet_url: Option<String>,
    platform: Option<String>,
    created_at: NaiveDateTime,
    updated_at: NaiveDateTime,
}

impl<'row> sqlx::FromRow<'row, PgRow> for Event {
    fn from_row(row: &PgRow) -> Result<Self, sqlx::Error> {
        Ok(Self {
            id: row.try_get("id")?,
            title: row.try_get("title")?,
            start_date: row.try_get("start_date")?,
            end_date: row.try_get("end_date")?,
            event_type: row.try_get("event_type")?,
            description: row.try_get("description")?,
            color: row.try_get("color")?,
            meet_url: row.try_get("meet_url")?,
            platform: row.try_get("platform")?,
            created_at: row.try_get("created_at")?,
            updated_at: row.try_get("updated_at")?,
        })
    }
}

impl Event {
    fn snapshot(&self) -> Value {
        json!({
            "title": self.title, "start_date": self.start_date, "end_date": self.end_date,
            "event_type": self.event_type, "color": self.color, "platform": self.platform,
        })
    }
}

pub(super) enum CalendarError {
    Api(ApiError),
    Missing,
    Permission,
    Invalid,
}

impl From<ApiError> for CalendarError {
    fn from(value: ApiError) -> Self {
        Self::Api(value)
    }
}

impl From<sqlx::Error> for CalendarError {
    fn from(_: sqlx::Error) -> Self {
        Self::Api(ApiError::Internal)
    }
}

impl IntoResponse for CalendarError {
    fn into_response(self) -> Response {
        let (status, detail) = match self {
            Self::Api(error) => return error.into_response(),
            Self::Missing => (StatusCode::NOT_FOUND, "Event not found"),
            Self::Permission => (
                StatusCode::FORBIDDEN,
                "Permissão necessária: tasks.calendar_manage.",
            ),
            Self::Invalid => (
                StatusCode::UNPROCESSABLE_ENTITY,
                "Dados de evento inválidos.",
            ),
        };
        (status, Json(json!({"detail":detail}))).into_response()
    }
}

async fn calendar_editor(
    headers: &HeaderMap,
    state: &AppState,
) -> Result<ActorContext, CalendarError> {
    let actor = actor_context(headers, state).await?;
    if !has_capability(state, &actor, "tasks.calendar_manage", "company", None).await? {
        return Err(CalendarError::Permission);
    }
    Ok(actor)
}

fn adjusted_end(start: NaiveDateTime, end: NaiveDateTime) -> Result<NaiveDateTime, CalendarError> {
    if end > start {
        Ok(end)
    } else {
        start
            .checked_add_signed(Duration::hours(1))
            .ok_or(CalendarError::Invalid)
    }
}

fn redact_audit_text(value: &str) -> String {
    static BEARER: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"(?i)(\bbearer\s+)[^\s,;]+").expect("valid audit pattern"));
    static ASSIGNMENT: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r#"(?i)(\b(?:token|password|secret|api[_-]?key|authorization)\s*[:=]\s*)(?:"[^\s,;'"]+"|'[^\s,;'"]+'|[^\s,;'"]+)"#)
            .expect("valid audit pattern")
    });
    let value = BEARER.replace_all(value, "${1}[REDACTED]");
    let value = ASSIGNMENT.replace_all(&value, "${1}[REDACTED]");
    if let Some((end, _)) = value.char_indices().nth(2_000) {
        format!("{}…", &value[..end])
    } else {
        value.into_owned()
    }
}

fn redact_audit_changes(value: &mut Value) {
    match value {
        Value::Object(fields) => fields.values_mut().for_each(redact_audit_changes),
        Value::String(text) => *text = redact_audit_text(text),
        _ => {}
    }
}

async fn audit(
    tx: &mut Transaction<'_, Postgres>,
    actor: &ActorContext,
    headers: &HeaderMap,
    action: &str,
    event: &Event,
    mut changes: Value,
) -> Result<(), CalendarError> {
    redact_audit_changes(&mut changes);
    let actor_name: Option<String> = sqlx::query_scalar(r#"SELECT name FROM "user" WHERE id=$1"#)
        .bind(&actor.user_id)
        .fetch_one(&mut **tx)
        .await?;
    let request_id = headers
        .get("x-request-id")
        .and_then(|value| value.to_str().ok())
        .map(|value| value.chars().take(128).collect::<String>());
    sqlx::query(
        r#"INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,
           action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,source_client,request_id,created_at)
           VALUES (now(),$1,'user',$2,$3,$4,'calendar_event',$5,$6,'success',$7,'web',$8,now())"#,
    )
    .bind(actor.company_id).bind(&actor.user_id).bind(actor_name.as_deref().map(redact_audit_text))
    .bind(action).bind(event.id.to_string()).bind(redact_audit_text(&event.title))
    .bind(changes.to_string()).bind(request_id)
    .execute(&mut **tx).await?;
    Ok(())
}

pub(super) async fn list(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(filters): Query<EventFilters>,
) -> Result<Json<Vec<Event>>, CalendarError> {
    let actor = actor_context(&headers, &state).await?;
    let events = sqlx::query_as(&format!(
        "SELECT {RESPONSE_COLUMNS} FROM calendar_events WHERE company_id=$1
         AND ($2::timestamp IS NULL OR start_date >= $2)
         AND ($3::timestamp IS NULL OR end_date <= $3)
         AND ($4::timestamp IS NULL OR end_date >= $4)
         AND ($5::timestamp IS NULL OR start_date <= $5)
         ORDER BY start_date,id"
    ))
    .bind(actor.company_id)
    .bind(filters.start.as_ref().map(EventTime::to_utc))
    .bind(filters.end.as_ref().map(EventTime::to_utc))
    .bind(filters.start_date.as_ref().map(EventTime::to_utc))
    .bind(filters.end_date.as_ref().map(EventTime::to_utc))
    .fetch_all(&state.db)
    .await?;
    Ok(Json(events))
}

pub(super) async fn get(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i32>,
) -> Result<Json<Event>, CalendarError> {
    let actor = actor_context(&headers, &state).await?;
    let event = sqlx::query_as(&format!(
        "SELECT {RESPONSE_COLUMNS} FROM calendar_events WHERE company_id=$1 AND id=$2"
    ))
    .bind(actor.company_id)
    .bind(id)
    .fetch_optional(&state.db)
    .await?
    .ok_or(CalendarError::Missing)?;
    Ok(Json(event))
}

pub(super) async fn create(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<EventCreate>,
) -> Result<(StatusCode, Json<Event>), CalendarError> {
    let actor = calendar_editor(&headers, &state).await?;
    let start = payload.start_date.to_utc();
    let end = adjusted_end(start, payload.end_date.to_utc())?;
    let mut tx = state.db.begin().await?;
    let event: Event = sqlx::query_as(&format!(
        "INSERT INTO calendar_events(company_id,title,start_date,end_date,event_type,description,color,
                meet_url,platform,external_id,created_at,updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,timezone('UTC',now()),timezone('UTC',now()))
         RETURNING {RESPONSE_COLUMNS}"
    ))
    .bind(actor.company_id).bind(payload.title).bind(start).bind(end).bind(payload.event_type)
    .bind(payload.description).bind(payload.color).bind(payload.meet_url).bind(payload.platform)
    .bind(payload.external_id).fetch_one(&mut *tx).await?;
    audit(
        &mut tx,
        &actor,
        &headers,
        "task.calendar_event_created",
        &event,
        event.snapshot(),
    )
    .await?;
    tx.commit().await?;
    Ok((StatusCode::CREATED, Json(event)))
}

pub(super) async fn update(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i32>,
    Json(mut requested): Json<Map<String, Value>>,
) -> Result<Json<Event>, CalendarError> {
    let actor = calendar_editor(&headers, &state).await?;
    requested.retain(|key, _| {
        matches!(
            key.as_str(),
            "title"
                | "start_date"
                | "end_date"
                | "event_type"
                | "description"
                | "color"
                | "meet_url"
                | "platform"
        )
    });
    if ["title", "start_date", "end_date", "event_type"]
        .iter()
        .any(|key| requested.get(*key) == Some(&Value::Null))
    {
        return Err(CalendarError::Invalid);
    }
    let payload: EventUpdate = serde_json::from_value(Value::Object(requested.clone()))
        .map_err(|_| CalendarError::Invalid)?;
    let mut tx = state.db.begin().await?;
    let existing: Event = sqlx::query_as(&format!(
        "SELECT {RESPONSE_COLUMNS} FROM calendar_events WHERE company_id=$1 AND id=$2 FOR UPDATE"
    ))
    .bind(actor.company_id)
    .bind(id)
    .fetch_optional(&mut *tx)
    .await?
    .ok_or(CalendarError::Missing)?;
    let start = payload
        .start_date
        .as_ref()
        .map_or(existing.start_date, EventTime::to_utc);
    let end = adjusted_end(
        start,
        payload
            .end_date
            .as_ref()
            .map_or(existing.end_date, EventTime::to_utc),
    )?;
    let event: Event = sqlx::query_as(&format!(
        "UPDATE calendar_events SET start_date=$3,end_date=$4,title=COALESCE($5,title),
                event_type=COALESCE($6,event_type),
                description=CASE WHEN $7 THEN $8 ELSE description END,
                color=CASE WHEN $9 THEN $10 ELSE color END,
                meet_url=CASE WHEN $11 THEN $12 ELSE meet_url END,
                platform=CASE WHEN $13 THEN $14 ELSE platform END,updated_at=timezone('UTC',now())
         WHERE company_id=$1 AND id=$2 RETURNING {RESPONSE_COLUMNS}"
    ))
    .bind(actor.company_id)
    .bind(id)
    .bind(start)
    .bind(end)
    .bind(payload.title)
    .bind(payload.event_type)
    .bind(requested.contains_key("description"))
    .bind(payload.description)
    .bind(requested.contains_key("color"))
    .bind(payload.color)
    .bind(requested.contains_key("meet_url"))
    .bind(payload.meet_url)
    .bind(requested.contains_key("platform"))
    .bind(payload.platform)
    .fetch_one(&mut *tx)
    .await?;
    let changes =
        json!({"before":existing.snapshot(),"requested":requested,"after":event.snapshot()});
    audit(
        &mut tx,
        &actor,
        &headers,
        "task.calendar_event_updated",
        &event,
        changes,
    )
    .await?;
    tx.commit().await?;
    Ok(Json(event))
}

pub(super) async fn remove(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i32>,
) -> Result<StatusCode, CalendarError> {
    let actor = calendar_editor(&headers, &state).await?;
    let mut tx = state.db.begin().await?;
    let event: Event = sqlx::query_as(&format!(
        "DELETE FROM calendar_events WHERE company_id=$1 AND id=$2 RETURNING {RESPONSE_COLUMNS}"
    ))
    .bind(actor.company_id)
    .bind(id)
    .fetch_optional(&mut *tx)
    .await?
    .ok_or(CalendarError::Missing)?;
    audit(
        &mut tx,
        &actor,
        &headers,
        "task.calendar_event_deleted",
        &event,
        event.snapshot(),
    )
    .await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}
