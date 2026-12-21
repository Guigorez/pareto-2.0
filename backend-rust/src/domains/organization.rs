//! Organization and identity endpoints migrated from the Python API.
//!
//! This module intentionally consumes the crate's shared JWT and company
//! authorization functions. It does not interpret client supplied roles or
//! capability lists as authority.

use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    routing::get,
    Json, Router,
};
use chrono::{DateTime, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use std::sync::Arc;

use crate::{authenticate, authorized_company, AppState};

mod access;
mod admin_companies_and_members;
mod checklist_templates;
mod config_writes;
mod coverage;
mod directory;
mod erp_meta;
mod members_write;
mod presence;
mod recalculate_taxes;
mod team_memberships;
mod teams_write;

pub(crate) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/auth/me/companies", get(my_companies))
        .route("/api/v1/organization/access/me", get(my_access))
        .merge(directory::router())
        .merge(checklist_templates::router())
        .merge(coverage::router())
        .merge(team_memberships::router())
        .merge(teams_write::router())
        .merge(members_write::router())
        .merge(erp_meta::router())
        .merge(recalculate_taxes::router())
        .merge(admin_companies_and_members::router())
        .route(
            "/api/v1/organization/access/users/:user_id",
            get(user_access),
        )
        .route("/api/v1/members/me", get(member_me))
        .route("/api/v1/members/", get(members))
        .route("/api/v1/teams/mine", get(my_teams))
        .route("/api/v1/teams", get(teams).post(teams_write::create_team))
        .route("/api/v1/teams/", get(teams).post(teams_write::create_team))
        .route(
            "/api/v1/config/",
            get(config_all).post(config_writes::set_config),
        )
        .route(
            "/api/v1/config/batch",
            axum::routing::post(config_writes::set_configs_batch),
        )
        .route("/api/v1/config/:key", get(config_one))
        .route("/api/v1/audit/events", get(audit_events))
        .route("/api/v1/audit/events/:event_id", get(audit_event))
        .route("/api/v1/audit/requests/:request_id", get(audit_request))
        .merge(presence::router())
}

type ApiResult<T> = Result<Json<T>, (StatusCode, Json<Value>)>;

fn failure(status: StatusCode, detail: impl Into<String>) -> (StatusCode, Json<Value>) {
    (status, Json(json!({"detail": detail.into()})))
}

pub(super) async fn selected_company(
    headers: &HeaderMap,
    state: &AppState,
) -> Result<i64, (StatusCode, Json<Value>)> {
    authenticate(headers, state).await.map_err(|_| {
        failure(
            StatusCode::UNAUTHORIZED,
            "authentication required or invalid",
        )
    })?;
    if headers
        .get("x-company-slug")
        .and_then(|value| value.to_str().ok())
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .is_none()
    {
        return Err(failure(
            StatusCode::BAD_REQUEST,
            "x-company-slug is required",
        ));
    }
    authorized_company(headers, state)
        .await
        .map_err(|_| failure(StatusCode::FORBIDDEN, "company access denied"))
}

async fn user_id_for_subject(
    state: &AppState,
    subject: &str,
) -> Result<String, (StatusCode, Json<Value>)> {
    let rows = sqlx::query(r#"SELECT u.id FROM "account" a JOIN "user" u ON u.id=a."userId" WHERE a."accountId"=$1 AND a."providerId"='clerk'"#)
        .bind(subject).fetch_all(&state.db).await
        .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;
    match rows.as_slice() {
        [row] => row
            .try_get::<String, _>(0)
            .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error")),
        [] => {
            let rows = sqlx::query(r#"SELECT id FROM "user" WHERE id=$1"#)
                .bind(subject)
                .fetch_all(&state.db)
                .await
                .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;
            match rows.as_slice() {
                [row] => row.try_get::<String, _>(0).map_err(|_| {
                    failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error")
                }),
                _ => Err(failure(StatusCode::FORBIDDEN, "company access denied")),
            }
        }
        _ => Err(failure(StatusCode::FORBIDDEN, "company access denied")),
    }
}

/// Mirrors the Python settings/audit `RequirePermission` admin bypass.
/// The legacy granular permission tables were retired, so this crate does
/// not infer system rights from unrelated organization capabilities.
async fn require_company_admin(
    state: &AppState,
    company_id: i64,
    user_id: &str,
) -> Result<(), (StatusCode, Json<Value>)> {
    let role = sqlx::query("SELECT role FROM user_companies WHERE company_id=$1 AND user_id=$2")
        .bind(company_id)
        .bind(user_id)
        .fetch_optional(&state.db)
        .await
        .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?
        .and_then(|row| row.try_get::<String, _>("role").ok())
        .unwrap_or_default();
    if matches!(
        role.trim().to_ascii_lowercase().as_str(),
        "admin" | "administrator" | "administrador"
    ) {
        Ok(())
    } else {
        Err(failure(StatusCode::FORBIDDEN, "permission denied"))
    }
}

/// Mirrors Python's direct-over-team precedence and default/name ordering.
async fn my_companies(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> ApiResult<Vec<Value>> {
    let subject = authenticate(&headers, &state)
        .await
        .map_err(|_| failure(StatusCode::UNAUTHORIZED, "Não autenticado."))?;
    let user_id = user_id_for_subject(&state, &subject).await?;
    let rows = sqlx::query(
        r#"
        WITH accessible AS (
          SELECT c.id,c.slug,c.name,c.trading_name,tc.role,FALSE AS is_default,1 AS precedence
          FROM companies c JOIN team_companies tc ON tc.company_id=c.id
          JOIN team_members tm ON tm.team_id=tc.team_id
          WHERE tm.user_id=$1 AND c.is_active=TRUE
          UNION ALL
          SELECT c.id,c.slug,c.name,c.trading_name,uc.role,uc.is_default,2 AS precedence
          FROM companies c JOIN user_companies uc ON uc.company_id=c.id
          WHERE uc.user_id=$1 AND c.is_active=TRUE
        ), chosen AS (
          SELECT DISTINCT ON (id) id,slug,name,trading_name,role,is_default
          FROM accessible ORDER BY id,precedence DESC
        )
        SELECT id,slug,name,trading_name,role,is_default FROM chosen
        ORDER BY is_default DESC,name ASC
    "#,
    )
    .bind(user_id)
    .fetch_all(&state.db)
    .await
    .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;
    let companies = rows
        .into_iter()
        .map(|r| {
            json!({
                "id": r.try_get::<i32,_>("id").unwrap_or_default(),
                "slug": r.try_get::<String,_>("slug").unwrap_or_default(),
                "name": r.try_get::<String,_>("name").unwrap_or_default(),
                "trading_name": r.try_get::<Option<String>,_>("trading_name").ok().flatten(),
                "role": r.try_get::<String,_>("role").unwrap_or_default(),
                "is_default": r.try_get::<bool,_>("is_default").unwrap_or(false),
            })
        })
        .collect();
    Ok(Json(companies))
}

async fn my_access(State(state): State<Arc<AppState>>, headers: HeaderMap) -> ApiResult<Value> {
    let subject = authenticate(&headers, &state)
        .await
        .map_err(|_| failure(StatusCode::UNAUTHORIZED, "Não autenticado."))?;
    let user_id = user_id_for_subject(&state, &subject).await?;
    let company_id = selected_company(&headers, &state).await?;
    access::resolve(&state, company_id, &user_id)
        .await
        .map(Json)
}

async fn user_access(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(user_id): Path<String>,
) -> ApiResult<Value> {
    let company_id = selected_company(&headers, &state).await?;
    let subject = authenticate(&headers, &state)
        .await
        .map_err(|_| failure(StatusCode::UNAUTHORIZED, "Não autenticado."))?;
    let actor_id = user_id_for_subject(&state, &subject).await?;
    require_company_admin(&state, company_id, &actor_id).await?;
    let rows = sqlx::query(r#"SELECT 1 FROM user_companies WHERE company_id=$1 AND user_id=$2 UNION SELECT 1 FROM team_members tm JOIN team_companies tc ON tc.team_id=tm.team_id WHERE tc.company_id=$1 AND tm.user_id=$2 LIMIT 1"#)
        .bind(company_id).bind(&user_id).fetch_optional(&state.db).await
        .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;
    if rows.is_none() {
        return Err(failure(StatusCode::NOT_FOUND, "Membro não encontrado"));
    }
    access::resolve(&state, company_id, &user_id)
        .await
        .map(Json)
}

async fn member_me(State(state): State<Arc<AppState>>, headers: HeaderMap) -> ApiResult<Value> {
    let subject = authenticate(&headers, &state)
        .await
        .map_err(|_| failure(StatusCode::UNAUTHORIZED, "Não autenticado."))?;
    let user_id = user_id_for_subject(&state, &subject).await?;
    let row = sqlx::query(r#"SELECT id,email,name,nickname,image FROM "user" WHERE id=$1"#)
        .bind(user_id)
        .fetch_optional(&state.db)
        .await
        .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?
        .ok_or_else(|| failure(StatusCode::UNAUTHORIZED, "Não autenticado."))?;
    Ok(Json(
        json!({"id": row.try_get::<String,_>("id").unwrap_or_default(), "email": row.try_get::<String,_>("email").unwrap_or_default(), "name": row.try_get::<Option<String>,_>("name").ok().flatten().unwrap_or_else(|| "Usuário".into()), "nickname": row.try_get::<Option<String>,_>("nickname").ok().flatten(), "image": row.try_get::<Option<String>,_>("image").ok().flatten()}),
    ))
}

async fn members(State(state): State<Arc<AppState>>, headers: HeaderMap) -> ApiResult<Vec<Value>> {
    let company_id = selected_company(&headers, &state).await?;
    let subject = authenticate(&headers, &state)
        .await
        .map_err(|_| failure(StatusCode::UNAUTHORIZED, "Não autenticado."))?;
    let actor_id = user_id_for_subject(&state, &subject).await?;
    require_company_admin(&state, company_id, &actor_id).await?;
    let rows = sqlx::query(r#"SELECT u.id,u.email,u.name AS full_name,u.nickname,COALESCE(u.is_active,TRUE) AS is_active,FALSE AS is_superuser,NULL::integer AS role_id,u.image AS avatar_base64 FROM "user" u WHERE EXISTS (SELECT 1 FROM user_companies uc WHERE uc.user_id = u.id AND uc.company_id = $1) OR EXISTS (SELECT 1 FROM team_members tm JOIN team_companies tc ON tc.team_id = tm.team_id WHERE tm.user_id = u.id AND tc.company_id = $1) ORDER BY u.name,u.email"#)
        .bind(company_id)
        .fetch_all(&state.db).await.map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;
    Ok(Json(rows.into_iter().map(|r| json!({
        "id": r.try_get::<String,_>("id").unwrap_or_default(), "email": r.try_get::<String,_>("email").unwrap_or_default(),
        "full_name": r.try_get::<Option<String>,_>("full_name").ok().flatten(), "nickname": r.try_get::<Option<String>,_>("nickname").ok().flatten(),
        "is_active": r.try_get::<bool,_>("is_active").unwrap_or(true), "is_superuser": false, "role_id": null,
        "avatar_base64": r.try_get::<Option<String>,_>("avatar_base64").ok().flatten()
    })).collect()))
}

async fn team_rows(
    state: &AppState,
    company_id: i64,
    user: Option<&str>,
) -> Result<Vec<Value>, (StatusCode, Json<Value>)> {
    let rows = if let Some(user_id) = user {
        sqlx::query(r#"SELECT t.id,t.name,t.description,count(DISTINCT tm2.user_id)::integer AS member_count FROM teams t JOIN team_companies tc ON tc.team_id=t.id LEFT JOIN team_members tm2 ON tm2.team_id=t.id JOIN team_members mine ON mine.team_id=t.id AND mine.user_id=$2 WHERE tc.company_id=$1 GROUP BY t.id,t.name,t.description ORDER BY t.name"#)
            .bind(company_id).bind(user_id).fetch_all(&state.db).await
    } else {
        sqlx::query(r#"SELECT t.id,t.name,t.description,count(DISTINCT tm.user_id)::integer AS member_count FROM teams t JOIN team_companies tc ON tc.team_id=t.id LEFT JOIN team_members tm ON tm.team_id=t.id WHERE tc.company_id=$1 GROUP BY t.id,t.name,t.description ORDER BY t.name"#)
            .bind(company_id).fetch_all(&state.db).await
    }.map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;
    Ok(rows.into_iter().map(|r| json!({"id":r.try_get::<i32,_>("id").unwrap_or_default(),"name":r.try_get::<String,_>("name").unwrap_or_default(),"description":r.try_get::<Option<String>,_>("description").ok().flatten(),"member_count":r.try_get::<i32,_>("member_count").unwrap_or_default()})).collect())
}

async fn my_teams(State(state): State<Arc<AppState>>, headers: HeaderMap) -> ApiResult<Vec<Value>> {
    let subject = authenticate(&headers, &state)
        .await
        .map_err(|_| failure(StatusCode::UNAUTHORIZED, "Não autenticado."))?;
    let user_id = user_id_for_subject(&state, &subject).await?;
    let company_id = selected_company(&headers, &state).await?;
    Ok(Json(team_rows(&state, company_id, Some(&user_id)).await?))
}

async fn teams(State(state): State<Arc<AppState>>, headers: HeaderMap) -> ApiResult<Vec<Value>> {
    let company_id = selected_company(&headers, &state).await?;
    let subject = authenticate(&headers, &state)
        .await
        .map_err(|_| failure(StatusCode::UNAUTHORIZED, "Não autenticado."))?;
    let actor_id = user_id_for_subject(&state, &subject).await?;
    require_company_admin(&state, company_id, &actor_id).await?;
    Ok(Json(team_rows(&state, company_id, None).await?))
}

async fn config_all(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> ApiResult<Vec<Value>> {
    let company_id = selected_company(&headers, &state).await?;
    let rows = sqlx::query("SELECT id,company_id,key,value,description FROM app_config WHERE company_id=$1 ORDER BY key")
        .bind(company_id).fetch_all(&state.db).await.map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;
    Ok(Json(rows.into_iter().map(|r| json!({"id":r.try_get::<i32,_>("id").unwrap_or_default(),"company_id":r.try_get::<i32,_>("company_id").unwrap_or_default(),"key":r.try_get::<String,_>("key").unwrap_or_default(),"value":r.try_get::<String,_>("value").unwrap_or_default(),"description":r.try_get::<Option<String>,_>("description").ok().flatten()})).collect()))
}

async fn config_one(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(key): Path<String>,
) -> ApiResult<Option<Value>> {
    let company_id = selected_company(&headers, &state).await?;
    let row = sqlx::query(
        "SELECT id,company_id,key,value,description FROM app_config WHERE company_id=$1 AND key=$2",
    )
    .bind(company_id)
    .bind(key)
    .fetch_optional(&state.db)
    .await
    .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;
    Ok(Json(row.map(|r| json!({"id":r.try_get::<i32,_>("id").unwrap_or_default(),"company_id":r.try_get::<i32,_>("company_id").unwrap_or_default(),"key":r.try_get::<String,_>("key").unwrap_or_default(),"value":r.try_get::<String,_>("value").unwrap_or_default(),"description":r.try_get::<Option<String>,_>("description").ok().flatten()}))))
}

#[derive(Deserialize)]
struct AuditQuery {
    limit: Option<i64>,
    before_id: Option<i64>,
    actor_id: Option<String>,
    actor_type: Option<String>,
    action: Option<String>,
    entity_type: Option<String>,
    entity_id: Option<String>,
    outcome: Option<String>,
    request_id: Option<String>,
    date_from: Option<DateTime<Utc>>,
    date_to: Option<DateTime<Utc>>,
}

async fn audit_events(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<AuditQuery>,
) -> ApiResult<Value> {
    audit_list(&state, &headers, q, None).await.map(Json)
}
async fn audit_request(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(request_id): Path<String>,
    Query(q): Query<AuditQuery>,
) -> ApiResult<Value> {
    audit_list(&state, &headers, q, Some(request_id))
        .await
        .map(Json)
}
async fn audit_event(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(event_id): Path<i64>,
) -> ApiResult<Value> {
    let company_id = selected_company(&headers, &state).await?;
    let subject = authenticate(&headers, &state)
        .await
        .map_err(|_| failure(StatusCode::UNAUTHORIZED, "Não autenticado."))?;
    let actor_id = user_id_for_subject(&state, &subject).await?;
    require_company_admin(&state, company_id, &actor_id).await?;
    let row = sqlx::query("SELECT * FROM audit_events WHERE id=$1 AND company_id=$2")
        .bind(event_id)
        .bind(company_id)
        .fetch_optional(&state.db)
        .await
        .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?
        .ok_or_else(|| {
            failure(
                StatusCode::NOT_FOUND,
                "Evento de auditoria não encontrado.",
            )
        })?;
    Ok(Json(audit_json(&row)))
}

async fn audit_list(
    state: &AppState,
    headers: &HeaderMap,
    q: AuditQuery,
    request_id_path: Option<String>,
) -> Result<Value, (StatusCode, Json<Value>)> {
    let company_id = selected_company(headers, state).await?;
    let subject = authenticate(headers, state)
        .await
        .map_err(|_| failure(StatusCode::UNAUTHORIZED, "Não autenticado."))?;
    let actor_id = user_id_for_subject(state, &subject).await?;
    require_company_admin(state, company_id, &actor_id).await?;
    let limit = q
        .limit
        .unwrap_or(50)
        .clamp(1, 100);
    let request_id = request_id_path.or(q.request_id);
    let rows = sqlx::query(r#"SELECT * FROM audit_events WHERE company_id=$1 AND ($2::bigint IS NULL OR id<$2) AND ($3::text IS NULL OR actor_id=$3) AND ($4::text IS NULL OR actor_type=$4) AND ($5::text IS NULL OR action=$5) AND ($6::text IS NULL OR entity_type=$6) AND ($7::text IS NULL OR entity_id=$7) AND ($8::text IS NULL OR outcome=$8) AND ($9::text IS NULL OR request_id=$9) AND ($10::timestamptz IS NULL OR occurred_at >= $10) AND ($11::timestamptz IS NULL OR occurred_at <= $11) ORDER BY occurred_at DESC,id DESC LIMIT $12"#)
        .bind(company_id).bind(q.before_id).bind(q.actor_id).bind(q.actor_type).bind(q.action).bind(q.entity_type).bind(q.entity_id).bind(q.outcome).bind(request_id).bind(q.date_from).bind(q.date_to).bind(limit + 1).fetch_all(&state.db).await
        .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;
    let has_more = rows.len() as i64 > limit;
    let next_cursor = if has_more {
        rows.get(limit as usize)
            .and_then(|r| r.try_get::<i32, _>("id").ok())
            .map(i64::from)
    } else {
        None
    };
    let items: Vec<Value> = rows.iter().take(limit as usize).map(audit_json).collect();
    Ok(json!({"items":items,"next_cursor":next_cursor}))
}

fn audit_json(row: &sqlx::postgres::PgRow) -> Value {
    let decode = |column: &str| -> Option<Value> {
        row.try_get::<Option<String>, _>(column)
            .ok()
            .flatten()
            .and_then(|s| serde_json::from_str(&s).ok())
    };
    json!({"id":row.try_get::<i32,_>("id").ok(),"occurred_at":row.try_get::<DateTime<Utc>,_>("occurred_at").ok(),"company_id":row.try_get::<i32,_>("company_id").ok(),"actor_type":row.try_get::<String,_>("actor_type").ok(),"actor_id":row.try_get::<Option<String>,_>("actor_id").ok().flatten(),"actor_name_snapshot":row.try_get::<Option<String>,_>("actor_name_snapshot").ok().flatten(),"action":row.try_get::<String,_>("action").ok(),"entity_type":row.try_get::<String,_>("entity_type").ok(),"entity_id":row.try_get::<Option<String>,_>("entity_id").ok().flatten(),"entity_label_snapshot":row.try_get::<Option<String>,_>("entity_label_snapshot").ok().flatten(),"outcome":row.try_get::<String,_>("outcome").ok(),"reason":row.try_get::<Option<String>,_>("reason").ok().flatten(),"changes":decode("changes_json"),"metadata":decode("metadata_json"),"source_client":row.try_get::<String,_>("source_client").ok(),"request_id":row.try_get::<Option<String>,_>("request_id").ok().flatten(),"deployment_sha":row.try_get::<Option<String>,_>("deployment_sha").ok().flatten(),"agent_run_id":row.try_get::<Option<String>,_>("agent_run_id").ok().flatten(),"created_at":row.try_get::<DateTime<Utc>,_>("created_at").ok()})
}
