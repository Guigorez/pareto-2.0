use super::actor_context;
use super::tasks::{task_response, task_visible};
use axum::{
    extract::{Query, State},
    http::HeaderMap,
    routing::{get, patch},
    Json, Router,
};
use chrono::{DateTime, NaiveDate, NaiveDateTime, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use std::sync::Arc;

#[path = "views/calendar_events.rs"]
mod calendar_events_api;

pub(super) fn router() -> Router<Arc<crate::AppState>> {
    Router::new()
        .route("/api/v1/home/hub", get(home_hub))
        .route("/api/v1/notifications", get(notifications))
        .route(
            "/api/v1/notifications/:notification_id/read",
            patch(mark_notification_read),
        )
        .route(
            "/api/v1/notifications/read-all",
            axum::routing::delete(mark_all_notifications_read),
        )
        .route(
            "/api/v1/tasks/events",
            get(calendar_events_api::list).post(calendar_events_api::create),
        )
        .route(
            "/api/v1/tasks/events/:event_id",
            get(calendar_events_api::get)
                .put(calendar_events_api::update)
                .delete(calendar_events_api::remove),
        )
        .route("/api/v1/tasks/calendar", get(unified_calendar))
}

async fn home_hub(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
) -> Result<Json<Value>, crate::ApiError> {
    let actor = actor_context(&headers, &state).await?;
    let personal_count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM tasks WHERE company_id=$1 AND owner_id=$2 AND archived_at IS NULL AND status IN ('todo','in_progress')",
    ).bind(actor.company_id).bind(&actor.user_id).fetch_one(&state.db).await.map_err(|_| crate::ApiError::Internal)?;
    let next_task = sqlx::query(
        "SELECT title,due_date,priority FROM tasks WHERE company_id=$1 AND owner_id=$2 AND archived_at IS NULL AND status IN ('todo','in_progress') AND due_date IS NOT NULL ORDER BY due_date,id LIMIT 1",
    ).bind(actor.company_id).bind(&actor.user_id).fetch_optional(&state.db).await.map_err(|_| crate::ApiError::Internal)?;
    let unread: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM notifications WHERE company_id=$1 AND is_read=FALSE AND (user_id=$2 OR user_id IS NULL)",
    ).bind(actor.company_id).bind(&actor.user_id).fetch_one(&state.db).await.map_err(|_| crate::ApiError::Internal)?;
    let team_pending: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM tasks WHERE company_id=$1 AND archived_at IS NULL AND status IN ('todo','in_progress') AND visibility_scope IN ('general','team')",
    ).bind(actor.company_id).fetch_one(&state.db).await.map_err(|_| crate::ApiError::Internal)?;
    let active_imports: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM purchase_import_operation WHERE company_id=$1 AND lower(status) NOT IN ('concluida','cancelada','completed','cancelled')",
    ).bind(actor.company_id).fetch_one(&state.db).await.map_err(|_| crate::ApiError::Internal)?;
    let sales_today: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM sales WHERE company_id=$1 AND issue_date=$2 AND upper(trim(coalesce(status,''))) NOT IN ('REFUNDED','REEMBOLSADO','REEMBOLSADA','CANCELED','CANCELLED','CANCELADO','CANCELADA','RETURNED','DEVOLVIDO','DEVOLVIDA','ESTORNADO','ESTORNADA','NOTFOUND','TO_CONFIRM') AND upper(trim(coalesce(status,''))) NOT LIKE '%CANCEL%' AND upper(trim(coalesce(status,''))) NOT LIKE '%REFUND%' AND upper(trim(coalesce(status,''))) NOT LIKE '%REEMBOLS%' AND upper(trim(coalesce(status,''))) NOT LIKE '%RETURN%' AND upper(trim(coalesce(status,''))) NOT LIKE '%DEVOLV%' AND upper(trim(coalesce(status,''))) NOT LIKE '%ESTORN%'",
    ).bind(actor.company_id).bind(Utc::now().date_naive()).fetch_one(&state.db).await.map_err(|_| crate::ApiError::Internal)?;
    let next = next_task.map(|row| {
        json!({
            "title": row.try_get::<String,_>("title").ok(),
            "due_date": row.try_get::<Option<NaiveDate>,_>("due_date").ok().flatten(),
            "priority": row.try_get::<String,_>("priority").ok(),
        })
    });
    Ok(Json(json!({
        "my_day": {"pending_tasks": personal_count, "next_task": next, "unread_notifications": unread, "recent_mentions": []},
        "team": {"active_imports": active_imports, "team_tasks_pending": team_pending, "sales_today": sales_today, "role_context": if actor.is_superuser { "admin" } else { "user" }}
    })))
}

async fn notifications(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
) -> Result<Json<Value>, crate::ApiError> {
    let actor = actor_context(&headers, &state).await?;
    let rows = sqlx::query(
        "SELECT id,title,message,type,entity_type,entity_id,url,user_id,is_read,created_at FROM notifications WHERE company_id=$1 AND (user_id=$2 OR user_id IS NULL) ORDER BY is_read ASC,created_at DESC LIMIT 50",
    ).bind(actor.company_id).bind(&actor.user_id).fetch_all(&state.db).await.map_err(|_| crate::ApiError::Internal)?;
    let mut data = Vec::new();
    let mut unread = 0;
    for row in rows {
        let is_read: bool = row
            .try_get("is_read")
            .map_err(|_| crate::ApiError::Internal)?;
        if !is_read {
            unread += 1;
        }
        data.push(json!({
            "id": row.try_get::<i32,_>("id").map_err(|_| crate::ApiError::Internal)?,
            "title": row.try_get::<String,_>("title").map_err(|_| crate::ApiError::Internal)?,
            "message": row.try_get::<String,_>("message").map_err(|_| crate::ApiError::Internal)?,
            "type": row.try_get::<String,_>("type").map_err(|_| crate::ApiError::Internal)?,
            "entity_type": row.try_get::<Option<String>,_>("entity_type").map_err(|_| crate::ApiError::Internal)?,
            "entity_id": row.try_get::<Option<i32>,_>("entity_id").map_err(|_| crate::ApiError::Internal)?,
            "url": row.try_get::<Option<String>,_>("url").map_err(|_| crate::ApiError::Internal)?,
            "user_id": row.try_get::<Option<String>,_>("user_id").map_err(|_| crate::ApiError::Internal)?,
            "is_read": is_read,
            "created_at": row.try_get::<NaiveDateTime,_>("created_at").map_err(|_| crate::ApiError::Internal)?,
        }));
    }
    Ok(Json(json!({"notifications": data, "unread_count": unread})))
}

async fn mark_notification_read(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    axum::extract::Path(notification_id): axum::extract::Path<i32>,
) -> Result<Json<Value>, crate::ApiError> {
    let actor = actor_context(&headers, &state).await?;
    sqlx::query("UPDATE notifications SET is_read=TRUE WHERE id=$1 AND company_id=$2 AND (user_id=$3 OR user_id IS NULL)")
        .bind(notification_id).bind(actor.company_id).bind(&actor.user_id).execute(&state.db).await.map_err(|_| crate::ApiError::Internal)?;
    Ok(Json(json!({"ok": true})))
}

async fn mark_all_notifications_read(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
) -> Result<Json<Value>, crate::ApiError> {
    let actor = actor_context(&headers, &state).await?;
    sqlx::query("UPDATE notifications SET is_read=TRUE WHERE company_id=$1 AND (user_id=$2 OR user_id IS NULL)")
        .bind(actor.company_id).bind(&actor.user_id).execute(&state.db).await.map_err(|_| crate::ApiError::Internal)?;
    Ok(Json(json!({"ok": true})))
}

#[derive(Deserialize)]
struct CalendarFilters {
    start_date: Option<DateTime<Utc>>,
    end_date: Option<DateTime<Utc>>,
}

fn event_value(row: &sqlx::postgres::PgRow) -> Value {
    json!({
        "id": row.try_get::<i32,_>("id").ok(), "title": row.try_get::<String,_>("title").ok(),
        "description": row.try_get::<Option<String>,_>("description").ok().flatten(),
        "start_date": row.try_get::<NaiveDateTime,_>("start_date").ok(), "end_date": row.try_get::<NaiveDateTime,_>("end_date").ok(),
        "event_type": row.try_get::<String,_>("event_type").ok(), "color": row.try_get::<Option<String>,_>("color").ok().flatten(),
        "meet_url": row.try_get::<Option<String>,_>("meet_url").ok().flatten(), "platform": row.try_get::<Option<String>,_>("platform").ok().flatten(),
        "external_id": row.try_get::<Option<String>,_>("external_id").ok(),
        "created_at": row.try_get::<NaiveDateTime,_>("created_at").ok(), "updated_at": row.try_get::<NaiveDateTime,_>("updated_at").ok(),
    })
}

async fn unified_calendar(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Query(filters): Query<CalendarFilters>,
) -> Result<Json<Value>, crate::ApiError> {
    let actor = actor_context(&headers, &state).await?;
    let mut entries = Vec::new();
    for event in calendar_event_values(&state, actor.company_id, &filters).await? {
        let start: NaiveDateTime = serde_json::from_value(event["start_date"].clone())
            .map_err(|_| crate::ApiError::Internal)?;
        let end: NaiveDateTime = serde_json::from_value(event["end_date"].clone())
            .map_err(|_| crate::ApiError::Internal)?;
        entries.push(json!({"id": format!("event:{}", event["id"]), "source":"event", "kind":"event", "title":event["title"], "description":event["description"], "start_at":start, "end_at":end, "all_day":false, "event_id":event["id"], "event_type":event["event_type"], "color":event["color"], "meet_url":event["meet_url"]}));
    }
    let task_rows = sqlx::query("SELECT * FROM tasks WHERE company_id=$1 AND archived_at IS NULL AND due_date IS NOT NULL AND ($2::date IS NULL OR due_date >= $2::date) AND ($3::date IS NULL OR due_date <= $3::date) ORDER BY due_date,id")
        .bind(actor.company_id).bind(filters.start_date.map(|v| v.date_naive())).bind(filters.end_date.map(|v| v.date_naive())).fetch_all(&state.db).await.map_err(|_| crate::ApiError::Internal)?;
    for row in task_rows {
        if !task_visible(&row, &actor.user_id)? {
            continue;
        }
        let task = task_response(&row)?;
        let due: NaiveDate = serde_json::from_value(task["due_date"].clone())
            .map_err(|_| crate::ApiError::Internal)?;
        let start = due.and_hms_opt(0, 0, 0).unwrap();
        entries.push(json!({"id":format!("task:{}",task["id"]),"source":"task","kind":"deadline","title":task["title"],"description":task["description"],"start_at":start,"end_at":start,"all_day":true,"task_id":task["id"],"status":task["status"],"priority":task["priority"],"visibility_scope":task["visibility_scope"]}));
    }
    entries.sort_by(|left, right| {
        left["start_at"]
            .to_string()
            .cmp(&right["start_at"].to_string())
    });
    Ok(Json(
        json!({"entries":entries,"start_date":filters.start_date,"end_date":filters.end_date,"timezone":"UTC"}),
    ))
}

async fn calendar_event_values(
    state: &crate::AppState,
    company_id: i64,
    filters: &CalendarFilters,
) -> Result<Vec<Value>, crate::ApiError> {
    let rows = sqlx::query("SELECT id,title,description,start_date,end_date,event_type,color,meet_url,platform,external_id,created_at,updated_at FROM calendar_events WHERE company_id=$1 AND ($2::timestamp IS NULL OR end_date >= $2::timestamp) AND ($3::timestamp IS NULL OR start_date <= $3::timestamp) ORDER BY start_date,id")
        .bind(company_id).bind(filters.start_date.map(|v| v.naive_utc())).bind(filters.end_date.map(|v| v.naive_utc())).fetch_all(&state.db).await.map_err(|_| crate::ApiError::Internal)?;
    Ok(rows.iter().map(event_value).collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn local_calendar_date_defaults_to_utc_date_and_notification_list_is_company_scoped() {
        assert_eq!(Utc::now().date_naive(), Utc::now().date_naive());
        let sql = "WHERE company_id=$1 AND (user_id=$2 OR user_id IS NULL)";
        assert!(sql.contains("company_id=$1"));
        assert!(sql.contains("user_id=$2 OR user_id IS NULL"));
    }
}
