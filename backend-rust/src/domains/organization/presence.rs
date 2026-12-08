use axum::{
    extract::State,
    http::{HeaderMap, StatusCode},
    routing::{get, post},
    Json, Router,
};
use chrono::{DateTime, Duration, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use std::{
    collections::HashMap,
    sync::{Arc, Mutex, OnceLock},
};

use super::{failure, selected_company};
use crate::{authenticate, AppState};

const TTL_SECONDS: i64 = 120;
const AWAY_SECONDS: i64 = 50;

#[derive(Clone)]
struct Session {
    company_id: i64,
    company_slug: String,
    session_id: String,
    last_seen: DateTime<Utc>,
    status: String,
}

#[derive(Clone)]
struct User {
    id: String,
    name: String,
    nickname: Option<String>,
    email: String,
    avatar: Option<String>,
    sessions: Vec<Session>,
}

#[derive(Deserialize)]
struct Heartbeat {
    session_id: String,
    status: Option<String>,
}

#[derive(Deserialize)]
struct Leave {
    session_id: Option<String>,
}

#[derive(Default)]
struct Presence {
    users: HashMap<String, User>,
}

fn store() -> &'static Mutex<Presence> {
    static STORE: OnceLock<Mutex<Presence>> = OnceLock::new();
    STORE.get_or_init(|| Mutex::new(Presence::default()))
}

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/presence/heartbeat", post(heartbeat))
        .route("/api/v1/presence/active", get(active))
        .route("/api/v1/presence/leave", post(leave))
}

type ApiError = (StatusCode, Json<Value>);

fn listed(company_id: i64, now: DateTime<Utc>) -> Vec<Value> {
    let mut guard = store()
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    for user in guard.users.values_mut() {
        user.sessions
            .retain(|session| now - session.last_seen <= Duration::seconds(TTL_SECONDS));
    }
    guard.users.retain(|_, user| !user.sessions.is_empty());
    let mut result = Vec::new();
    for user in guard.users.values() {
        let sessions: Vec<&Session> = user
            .sessions
            .iter()
            .filter(|session| session.company_id == company_id)
            .collect();
        let Some(latest) = sessions.iter().max_by_key(|session| session.last_seen) else {
            continue;
        };
        let status = if sessions.iter().any(|session| {
            session.status == "online" && now - session.last_seen <= Duration::seconds(AWAY_SECONDS)
        }) {
            "online"
        } else {
            "away"
        };
        result.push(json!({"id":user.id,"name":user.name,"nickname":user.nickname,"email":user.email,"avatar_base64":user.avatar,"status":status,"company_id":latest.company_id,"company_slug":latest.company_slug,"last_seen":latest.last_seen}));
    }
    result.sort_by(|left, right| {
        let left_online = left.get("status").and_then(Value::as_str) == Some("online");
        let right_online = right.get("status").and_then(Value::as_str) == Some("online");
        right_online.cmp(&left_online).then_with(|| {
            left.get("name")
                .and_then(Value::as_str)
                .unwrap_or_default()
                .to_lowercase()
                .cmp(
                    &right
                        .get("name")
                        .and_then(Value::as_str)
                        .unwrap_or_default()
                        .to_lowercase(),
                )
        })
    });
    result
}

fn list_response(users: Vec<Value>) -> Json<Value> {
    Json(json!({"count":users.len(),"users":users}))
}

async fn heartbeat(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<Heartbeat>,
) -> Result<Json<Value>, ApiError> {
    let subject = authenticate(&headers, &state).await.map_err(|_| {
        failure(
            StatusCode::UNAUTHORIZED,
            "authentication required or invalid",
        )
    })?;
    let company_id = selected_company(&headers, &state).await?;
    let slug = headers
        .get("x-company-slug")
        .and_then(|value| value.to_str().ok())
        .unwrap_or_default()
        .trim()
        .to_owned();
    let row = sqlx::query(r#"SELECT u.id,u.name,u.nickname,u.email,u.image FROM "account" a JOIN "user" u ON u.id=a."userId" WHERE a."accountId"=$1 AND a."providerId"='clerk'"#)
        .bind(subject).fetch_optional(&state.db).await.map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?
        .ok_or_else(|| failure(StatusCode::FORBIDDEN, "company access denied"))?;
    let user_id: String = row
        .try_get("id")
        .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;
    let name: String = row
        .try_get::<Option<String>, _>("name")
        .ok()
        .flatten()
        .unwrap_or_else(|| "Usuário".into());
    let nickname: Option<String> = row.try_get("nickname").ok().flatten();
    let email: String = row
        .try_get::<Option<String>, _>("email")
        .ok()
        .flatten()
        .unwrap_or_default();
    let avatar: Option<String> = row.try_get("image").ok().flatten();
    let now = Utc::now();
    let mut guard = store()
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    let user = guard.users.entry(user_id.clone()).or_insert_with(|| User {
        id: user_id.clone(),
        name: name.clone(),
        nickname: nickname.clone(),
        email: email.clone(),
        avatar: avatar.clone(),
        sessions: Vec::new(),
    });
    user.name = name;
    user.nickname = nickname;
    user.email = email;
    user.avatar = avatar;
    user.sessions.retain(|session| {
        session.session_id != payload.session_id || session.company_id != company_id
    });
    user.sessions.push(Session {
        company_id,
        company_slug: slug,
        session_id: payload.session_id,
        last_seen: now,
        status: if payload.status.as_deref() == Some("away") {
            "away"
        } else {
            "online"
        }
        .into(),
    });
    drop(guard);
    Ok(list_response(listed(company_id, now)))
}

async fn active(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Value>, ApiError> {
    let company_id = selected_company(&headers, &state).await?;
    Ok(list_response(listed(company_id, Utc::now())))
}

async fn leave(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<Leave>,
) -> Result<Json<Value>, ApiError> {
    let subject = authenticate(&headers, &state).await.map_err(|_| {
        failure(
            StatusCode::UNAUTHORIZED,
            "authentication required or invalid",
        )
    })?;
    let rows = sqlx::query(r#"SELECT u.id FROM "account" a JOIN "user" u ON u.id=a."userId" WHERE a."accountId"=$1 AND a."providerId"='clerk'"#)
        .bind(subject).fetch_all(&state.db).await.map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;
    let user_id = match rows.as_slice() {
        [row] => row
            .try_get::<String, _>("id")
            .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?,
        _ => {
            return Err(failure(
                StatusCode::UNAUTHORIZED,
                "authentication required or invalid",
            ));
        }
    };
    let mut guard = store()
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    if let Some(user) = guard.users.get_mut(&user_id) {
        if let Some(session_id) = payload.session_id {
            user.sessions
                .retain(|session| session.session_id != session_id);
            if user.sessions.is_empty() {
                guard.users.remove(&user_id);
            }
        } else {
            guard.users.remove(&user_id);
        }
    }
    Ok(Json(json!({"ok":true})))
}
