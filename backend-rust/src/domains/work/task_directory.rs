//! Directory projections used by the task editor and assignment dialogs.

use std::sync::Arc;

use axum::{
    extract::{Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Json, Router,
};
use serde::Deserialize;
use serde_json::{json, Value};

use super::super::{actor_context, has_capability};
use crate::{ApiError, AppState};

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/tasks/assignees", get(assignees))
        .route("/api/v1/tasks/supervisors", get(supervisors))
        .route("/api/v1/tasks/responsibilities", get(responsibilities))
}

#[derive(Deserialize)]
struct TeamFilter {
    team_id: Option<String>,
}

impl TeamFilter {
    fn team_id(&self) -> Option<&str> {
        self.team_id.as_deref().filter(|value| !value.is_empty())
    }
}

async fn assignees(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(filters): Query<TeamFilter>,
) -> Result<Json<Vec<Value>>, Response> {
    let actor = actor_context(&headers, &state)
        .await
        .map_err(IntoResponse::into_response)?;
    let team_id = filters.team_id();
    let company_grant = has_capability(&state, &actor, "tasks.assign", "company", None)
        .await
        .map_err(IntoResponse::into_response)?;
    if !company_grant {
        let team_grant = match team_id {
            Some(team) => has_capability(&state, &actor, "tasks.assign", "team", Some(team))
                .await
                .map_err(IntoResponse::into_response)?,
            None => false,
        };
        if !team_grant {
            return Err((
                StatusCode::FORBIDDEN,
                Json(json!({"detail":"Permissão de distribuição necessária."})),
            )
                .into_response());
        }
    }
    let people = sqlx::query_scalar::<_, Value>(
        r#"WITH team_affiliations AS (
             SELECT m.user_id, m.team_id FROM organization_team_memberships m
             WHERE m.company_id=$1 AND m.is_active
               AND (m.starts_at IS NULL OR m.starts_at<=CURRENT_TIMESTAMP)
               AND (m.ends_at IS NULL OR m.ends_at>CURRENT_TIMESTAMP)
             UNION
             SELECT tm.user_id, tm.team_id FROM team_members tm
             JOIN team_companies tc ON tc.team_id=tm.team_id AND tc.company_id=$1
           ),
           eligible AS (
             SELECT u.id, COALESCE(NULLIF(u.name,''),NULLIF(u.email,''),'Pessoa') AS name,
                    u.image AS avatar, 'collaborator' AS role
             FROM "user" u
             WHERE ($2::text IS NULL AND EXISTS (
                 SELECT 1 FROM user_companies uc WHERE uc.company_id=$1 AND uc.user_id=u.id
               )) OR EXISTS (
                 SELECT 1 FROM team_affiliations t WHERE t.user_id=u.id AND ($2::text IS NULL OR t.team_id::text=$2)
               )
           )
           SELECT to_jsonb(eligible) FROM eligible ORDER BY lower(name),id"#,
    )
    .bind(actor.company_id)
    .bind(team_id)
    .fetch_all(&state.db)
    .await
    .map_err(|_| ApiError::Internal.into_response())?;
    Ok(Json(people))
}

async fn supervisors(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(filters): Query<TeamFilter>,
) -> Result<Json<Vec<Value>>, ApiError> {
    let actor = actor_context(&headers, &state).await?;
    let people = sqlx::query_scalar::<_, Value>(
        r#"WITH legacy_teams AS (
             SELECT DISTINCT tm.user_id,tm.team_id FROM team_members tm
             JOIN team_companies tc ON tc.team_id=tm.team_id AND tc.company_id=$1
           ),
           supervisors AS (
             SELECT m.user_id,m.team_id FROM organization_team_memberships m
             WHERE m.company_id=$1 AND m.is_active
               AND m.authority_level IN ('supervision','management','director')
               AND (m.starts_at IS NULL OR m.starts_at<=CURRENT_TIMESTAMP)
               AND (m.ends_at IS NULL OR m.ends_at>CURRENT_TIMESTAMP)
           ),
           eligible AS (
             SELECT u.id,COALESCE(NULLIF(u.name,''),'Supervisor') AS name,u.image AS avatar,'supervisor' AS role
             FROM "user" u
             LEFT JOIN user_companies uc ON uc.user_id=u.id AND uc.company_id=$1
             WHERE (uc.user_id IS NOT NULL OR EXISTS (SELECT 1 FROM legacy_teams l WHERE l.user_id=u.id))
               AND (lower(uc.role) LIKE '%supervisor%' OR lower(uc.role) LIKE '%gerente%'
                    OR EXISTS (SELECT 1 FROM supervisors s WHERE s.user_id=u.id))
               AND ($2::text IS NULL
                    OR EXISTS (SELECT 1 FROM supervisors s WHERE s.user_id=u.id AND s.team_id::text=$2)
                    OR EXISTS (SELECT 1 FROM legacy_teams l WHERE l.user_id=u.id AND l.team_id::text=$2))
           )
           SELECT to_jsonb(eligible) FROM eligible ORDER BY lower(name),id"#,
    )
    .bind(actor.company_id)
    .bind(filters.team_id())
    .fetch_all(&state.db)
    .await
    .map_err(|_| ApiError::Internal)?;
    Ok(Json(people))
}

async fn responsibilities(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(filters): Query<TeamFilter>,
) -> Result<Json<Vec<Value>>, ApiError> {
    let actor = actor_context(&headers, &state).await?;
    let team_id = match filters.team_id() {
        Some(value) => match value.trim().parse::<i32>() {
            Ok(id) => Some(id),
            Err(_) => return Ok(Json(Vec::new())),
        },
        None => None,
    };
    let data = sqlx::query_scalar::<_, Value>(
        r#"SELECT to_jsonb(r) FROM (
             SELECT id,name,description,team_id,function_id
             FROM operational_responsibilities
             WHERE company_id=$1 AND is_active AND ($2::integer IS NULL OR team_id IS NULL OR team_id=$2)
             ORDER BY name,id
           ) r"#,
    )
    .bind(actor.company_id)
    .bind(team_id)
    .fetch_all(&state.db)
    .await
    .map_err(|_| ApiError::Internal)?;
    Ok(Json(data))
}
