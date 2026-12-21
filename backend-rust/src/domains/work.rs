//! Work, planning, calendar and notification endpoints.

#[path = "work/columns.rs"]
mod columns;
#[path = "work/execution_context.rs"]
mod execution_context;
#[path = "work/focus.rs"]
mod focus;
#[path = "work/focus_control.rs"]
mod focus_control;
#[path = "work/focus_plan.rs"]
mod focus_plan;
#[path = "work/legacy_and_notifications.rs"]
mod legacy_and_notifications;
#[path = "work/overview_api.rs"]
mod overview_api;
#[path = "work/redistribution_suggestions.rs"]
mod redistribution_suggestions;
#[path = "work/supervision_queue.rs"]
mod supervision_queue;
#[path = "work/task_details.rs"]
mod task_details;
#[path = "work/tasks.rs"]
mod tasks;
#[path = "work/views.rs"]
mod views;

#[allow(unused_imports)]
pub(super) use tasks::{task_response, task_visible};

use axum::Router;
use sqlx::Row;
use std::sync::Arc;

pub(crate) fn router() -> Router<Arc<crate::AppState>> {
    Router::new()
        .merge(tasks::router())
        .merge(columns::router())
        .merge(task_details::router())
        .merge(views::router())
        .merge(focus::router())
        .merge(focus_control::router())
        .merge(focus_plan::router())
        .merge(execution_context::router())
        .merge(overview_api::router())
        .merge(supervision_queue::router())
        .merge(redistribution_suggestions::router())
        .merge(legacy_and_notifications::router())
}

#[derive(Clone, Debug)]
pub(super) struct ActorContext {
    pub user_id: String,
    pub company_id: i64,
    pub is_superuser: bool,
}

pub(super) async fn actor_context(
    headers: &axum::http::HeaderMap,
    state: &crate::AppState,
) -> Result<ActorContext, crate::ApiError> {
    let actor = crate::authorized_actor(headers, state).await?;
    Ok(ActorContext {
        user_id: actor.user_id,
        company_id: actor.company_id,
        is_superuser: actor.is_superuser,
    })
}
pub(super) async fn has_capability(
    state: &crate::AppState,
    actor: &ActorContext,
    capability: &str,
    target_scope: &str,
    team_id: Option<&str>,
) -> Result<bool, crate::ApiError> {
    has_capability_using(&state.db, actor, capability, target_scope, team_id).await
}

pub(super) async fn has_capability_using<'e>(
    database: impl sqlx::Executor<'e, Database = sqlx::Postgres>,
    actor: &ActorContext,
    capability: &str,
    target_scope: &str,
    team_id: Option<&str>,
) -> Result<bool, crate::ApiError> {
    if actor.is_superuser {
        return Ok(true);
    }
    let row = sqlx::query(
        r#"SELECT
          EXISTS(
            SELECT 1 FROM user_access_role_assignments ura
            JOIN access_roles ar ON ar.id=ura.role_id
            JOIN access_role_capabilities arc ON arc.role_id=ar.id
            JOIN access_capabilities ac ON ac.id=arc.capability_id
            WHERE ura.company_id=$1 AND ura.user_id=$2 AND ura.is_active
              AND ar.company_id=$1 AND ar.is_active AND ac.key=$3
              AND (ura.starts_at IS NULL OR ura.starts_at<=CURRENT_TIMESTAMP)
              AND (ura.ends_at IS NULL OR ura.ends_at>CURRENT_TIMESTAMP)
              AND ((ar.default_scope='global') OR (ar.default_scope='company' AND $4='company')
                OR (ar.default_scope='team' AND $4='team' AND $5 IS NOT NULL
                    AND EXISTS(SELECT 1 FROM organization_team_memberships otm
                      WHERE otm.company_id=$1 AND otm.user_id=$2 AND otm.team_id::text=$5
                        AND otm.is_active AND (otm.starts_at IS NULL OR otm.starts_at<=CURRENT_TIMESTAMP)
                        AND (otm.ends_at IS NULL OR otm.ends_at>CURRENT_TIMESTAMP)))
                OR (ar.default_scope='own' AND $4='own'))
          )
          OR EXISTS(
            SELECT 1 FROM user_responsibility_assignments ura
            JOIN operational_responsibilities r ON r.id=ura.responsibility_id
            JOIN responsibility_capabilities rc ON rc.responsibility_id=r.id
            JOIN access_capabilities ac ON ac.id=rc.capability_id
            WHERE ura.company_id=$1 AND ura.user_id=$2 AND ura.is_active
              AND r.company_id=$1 AND r.is_active AND ac.key=$3
              AND (ura.starts_at IS NULL OR ura.starts_at<=CURRENT_TIMESTAMP)
              AND (ura.ends_at IS NULL OR ura.ends_at>CURRENT_TIMESTAMP)
              AND ((r.default_scope='global') OR (r.default_scope='company' AND $4='company')
                OR (r.default_scope='team' AND $4='team' AND $5 IS NOT NULL AND r.team_id::text=$5)
                OR (r.default_scope='own' AND $4='own'))
          )
          OR EXISTS(
            SELECT 1 FROM coverage_assignments ca
            JOIN coverage_plans cp ON cp.id=ca.coverage_plan_id
            JOIN operational_responsibilities r ON r.id=ca.responsibility_id
            JOIN responsibility_capabilities rc ON rc.responsibility_id=r.id
            JOIN access_capabilities ac ON ac.id=rc.capability_id
            WHERE cp.company_id=$1 AND cp.status='active' AND ca.target_user_id=$2
              AND cp.starts_at<=CURRENT_TIMESTAMP AND cp.ends_at>CURRENT_TIMESTAMP
              AND r.is_active AND ac.key=$3
              AND NOT (ca.mode='read_only' AND ac.action NOT IN ('view','view_own','view_team','view_company'))
              AND ((r.default_scope='global') OR (r.default_scope='company' AND $4='company')
                OR (r.default_scope='team' AND $4 IN ('team','own') AND $5 IS NOT NULL AND r.team_id::text=$5)
                OR (r.default_scope='own' AND $4='own'))
          )
          OR EXISTS(
            SELECT 1 FROM organization_team_memberships otm
            WHERE otm.company_id=$1 AND otm.user_id=$2 AND otm.is_active
              AND otm.authority_level IN ('supervision','management','director')
              AND ($5 IS NULL OR otm.team_id::text=$5)
              AND $3 IN ('tasks.create','tasks.edit','tasks.assign','tasks.approve')
              AND $4='team'
              AND (otm.starts_at IS NULL OR otm.starts_at<=CURRENT_TIMESTAMP)
              AND (otm.ends_at IS NULL OR otm.ends_at>CURRENT_TIMESTAMP)
          ) AS allowed"#,
    )
    .bind(actor.company_id)
    .bind(&actor.user_id)
    .bind(capability)
    .bind(target_scope)
    .bind(team_id)
    .fetch_one(database)
    .await
    .map_err(|_| crate::ApiError::Internal)?;
    row.try_get("allowed")
        .map_err(|_| crate::ApiError::Internal)
}

pub(super) fn bad_request(message: impl Into<String>) -> crate::ApiError {
    crate::ApiError::BadRequest(message.into())
}
