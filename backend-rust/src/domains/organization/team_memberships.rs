//! Organization team and access-role assignments.

use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    routing::{delete, get, post},
    Json, Router,
};
use chrono::{DateTime, NaiveDateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sqlx::{Postgres, Row, Transaction};
use std::sync::Arc;

use crate::AppState;

use super::{directory, failure};
use directory::ApiError;

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(
            "/api/v1/organization/users/:user_id/teams",
            get(list_user_teams).post(assign_user_team),
        )
        .route(
            "/api/v1/organization/users/:user_id/teams/:team_id",
            delete(remove_user_team),
        )
        .route(
            "/api/v1/organization/users/:user_id/roles",
            post(assign_user_role),
        )
}

#[derive(Deserialize, Serialize)]
struct TeamAssignment {
    team_id: i32,
    #[serde(default = "default_membership_role")]
    membership_role: String,
    #[serde(default = "default_authority_level")]
    authority_level: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    starts_at: Option<DateTime<Utc>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    ends_at: Option<DateTime<Utc>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    reason: Option<String>,
}

fn default_membership_role() -> String {
    "member".to_owned()
}
fn default_authority_level() -> String {
    "execution".to_owned()
}

#[derive(Deserialize, Serialize)]
struct RoleAssignment {
    role_id: i32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    starts_at: Option<DateTime<Utc>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    ends_at: Option<DateTime<Utc>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    reason: Option<String>,
}

async fn assert_user_in_company(
    state: &AppState,
    company_id: i64,
    user_id: &str,
) -> Result<(), ApiError> {
    let exists = sqlx::query_scalar::<_, i64>(
        "SELECT 1::bigint FROM user_companies WHERE company_id=$1 AND user_id=$2",
    )
    .bind(company_id)
    .bind(user_id)
    .fetch_optional(&state.db)
    .await
    .map_err(|_| db_error())?;
    if exists.is_none() {
        return Err(failure(
            StatusCode::NOT_FOUND,
            "Pessoa não encontrada nesta empresa.",
        ));
    }
    Ok(())
}

async fn assert_team_in_company(
    state: &AppState,
    company_id: i64,
    team_id: i32,
) -> Result<(), ApiError> {
    let exists = sqlx::query_scalar::<_, i64>("SELECT 1::bigint FROM teams t JOIN team_companies tc ON tc.team_id=t.id WHERE t.id=$1 AND tc.company_id=$2")
        .bind(team_id).bind(company_id).fetch_optional(&state.db).await.map_err(|_| db_error())?;
    if exists.is_none() {
        return Err(failure(
            StatusCode::NOT_FOUND,
            "Equipe não encontrada nesta empresa.",
        ));
    }
    Ok(())
}

async fn list_user_teams(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(user_id): Path<String>,
) -> Result<Json<Vec<Value>>, ApiError> {
    let company_id = directory::authorize(&state, &headers).await?;
    assert_user_in_company(&state, company_id, &user_id).await?;
    let rows = sqlx::query("SELECT id,company_id,team_id,user_id,membership_role,authority_level,is_active,starts_at,ends_at,created_at,updated_at FROM organization_team_memberships WHERE company_id=$1 AND user_id=$2 AND is_active=TRUE ORDER BY created_at")
        .bind(company_id).bind(&user_id).fetch_all(&state.db).await.map_err(|_| db_error())?;
    Ok(Json(rows.iter().map(team_membership_value).collect()))
}

fn team_membership_value(row: &sqlx::postgres::PgRow) -> Value {
    json!({"id":row.try_get::<i32,_>("id").unwrap_or_default(),"company_id":row.try_get::<i32,_>("company_id").unwrap_or_default(),"team_id":row.try_get::<i32,_>("team_id").unwrap_or_default(),"user_id":row.try_get::<String,_>("user_id").unwrap_or_default(),"membership_role":row.try_get::<String,_>("membership_role").unwrap_or_default(),"authority_level":row.try_get::<String,_>("authority_level").unwrap_or_default(),"is_active":row.try_get::<bool,_>("is_active").unwrap_or(false),"starts_at":row.try_get::<Option<NaiveDateTime>,_>("starts_at").ok().flatten(),"ends_at":row.try_get::<Option<NaiveDateTime>,_>("ends_at").ok().flatten(),"created_at":row.try_get::<NaiveDateTime,_>("created_at").ok(),"updated_at":row.try_get::<NaiveDateTime,_>("updated_at").ok()})
}

async fn assign_user_team(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(user_id): Path<String>,
    Json(payload): Json<TeamAssignment>,
) -> Result<(StatusCode, Json<Value>), ApiError> {
    let (company_id, actor_id) = directory::authorize_editor(&state, &headers).await?;
    assert_user_in_company(&state, company_id, &user_id).await?;
    assert_team_in_company(&state, company_id, payload.team_id).await?;
    if payload.membership_role.trim().len() < 2
        || payload.membership_role.len() > 32
        || payload
            .reason
            .as_ref()
            .is_some_and(|reason| reason.len() > 500)
        || !matches!(
            payload.authority_level.as_str(),
            "execution" | "supervision" | "management" | "director"
        )
        || payload
            .starts_at
            .zip(payload.ends_at)
            .is_some_and(|(s, e)| e <= s)
    {
        return Err(failure(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Invalid team assignment.",
        ));
    }
    let mut tx = state.db.begin().await.map_err(|_| db_error())?;
    let existing = sqlx::query("SELECT id FROM organization_team_memberships WHERE company_id=$1 AND team_id=$2 AND user_id=$3 FOR UPDATE")
        .bind(company_id).bind(payload.team_id).bind(&user_id).fetch_optional(&mut *tx).await.map_err(|_| db_error())?;
    let membership_id: i32;
    if let Some(row) = existing {
        membership_id = row.try_get("id").map_err(|_| db_error())?;
        sqlx::query("UPDATE organization_team_memberships SET membership_role=$1,authority_level=$2,is_active=TRUE,starts_at=$3,ends_at=$4,updated_at=now() WHERE id=$5")
            .bind(payload.membership_role.trim()).bind(&payload.authority_level).bind(payload.starts_at.map(|x|x.naive_utc())).bind(payload.ends_at.map(|x|x.naive_utc())).bind(membership_id).execute(&mut *tx).await.map_err(|_| db_error())?;
    } else {
        let row = sqlx::query("INSERT INTO organization_team_memberships(company_id,team_id,user_id,membership_role,authority_level,starts_at,ends_at) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id")
            .bind(company_id).bind(payload.team_id).bind(&user_id).bind(payload.membership_role.trim()).bind(&payload.authority_level).bind(payload.starts_at.map(|x|x.naive_utc())).bind(payload.ends_at.map(|x|x.naive_utc())).fetch_one(&mut *tx).await.map_err(|e| { if e.as_database_error().is_some_and(|d| d.is_unique_violation()) { failure(StatusCode::CONFLICT,"Este vínculo de equipe já existe.") } else { db_error() } })?;
        membership_id = row.try_get("id").map_err(|_| db_error())?;
    }
    let legacy = sqlx::query_scalar::<_, i64>(
        "SELECT 1::bigint FROM team_members WHERE team_id=$1 AND user_id=$2 LIMIT 1",
    )
    .bind(payload.team_id)
    .bind(&user_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| db_error())?;
    if legacy.is_none() {
        sqlx::query("INSERT INTO team_members(team_id,user_id) VALUES($1,$2)")
            .bind(payload.team_id)
            .bind(&user_id)
            .execute(&mut *tx)
            .await
            .map_err(|_| db_error())?;
    }
    let after = serde_json::to_string(&payload).map_err(|_| db_error())?;
    audit(
        &mut tx,
        company_id,
        &actor_id,
        &user_id,
        "organization_team_membership_assigned",
        "organization_team_membership",
        membership_id,
        &payload.reason,
        Some(&after),
    )
    .await?;
    tx.commit().await.map_err(|_| db_error())?;
    let row = sqlx::query("SELECT id,company_id,team_id,user_id,membership_role,authority_level,is_active,starts_at,ends_at,created_at,updated_at FROM organization_team_memberships WHERE id=$1")
        .bind(membership_id).fetch_one(&state.db).await.map_err(|_| db_error())?;
    Ok((StatusCode::CREATED, Json(team_membership_value(&row))))
}

async fn remove_user_team(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((user_id, team_id)): Path<(String, i32)>,
) -> Result<StatusCode, ApiError> {
    let (company_id, actor_id) = directory::authorize_editor(&state, &headers).await?;
    assert_user_in_company(&state, company_id, &user_id).await?;
    assert_team_in_company(&state, company_id, team_id).await?;
    let mut tx = state.db.begin().await.map_err(|_| db_error())?;
    let row = sqlx::query("UPDATE organization_team_memberships SET is_active=FALSE,updated_at=now() WHERE company_id=$1 AND team_id=$2 AND user_id=$3 AND is_active=TRUE RETURNING id")
        .bind(company_id).bind(team_id).bind(&user_id).fetch_optional(&mut *tx).await.map_err(|_| db_error())?;
    let Some(row) = row else {
        return Err(failure(
            StatusCode::NOT_FOUND,
            "Vínculo de equipe não encontrado.",
        ));
    };
    let membership_id: i32 = row.try_get("id").map_err(|_| db_error())?;
    sqlx::query("DELETE FROM team_members WHERE team_id=$1 AND user_id=$2")
        .bind(team_id)
        .bind(&user_id)
        .execute(&mut *tx)
        .await
        .map_err(|_| db_error())?;
    audit(
        &mut tx,
        company_id,
        &actor_id,
        &user_id,
        "organization_team_membership_removed",
        "organization_team_membership",
        membership_id,
        &None,
        None,
    )
    .await?;
    tx.commit().await.map_err(|_| db_error())?;
    Ok(StatusCode::NO_CONTENT)
}

async fn assign_user_role(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(user_id): Path<String>,
    Json(payload): Json<RoleAssignment>,
) -> Result<(StatusCode, Json<Value>), ApiError> {
    if payload
        .reason
        .as_ref()
        .is_some_and(|reason| reason.len() > 500)
    {
        return Err(failure(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Invalid role assignment.",
        ));
    }
    let (company_id, actor_id) = directory::authorize_editor(&state, &headers).await?;
    assert_user_in_company(&state, company_id, &user_id).await?;
    let role_exists = sqlx::query_scalar::<_, i64>(
        "SELECT 1::bigint FROM access_roles WHERE id=$1 AND company_id=$2",
    )
    .bind(payload.role_id)
    .bind(company_id)
    .fetch_optional(&state.db)
    .await
    .map_err(|_| db_error())?;
    if role_exists.is_none() {
        return Err(failure(
            StatusCode::NOT_FOUND,
            "Papel não encontrado nesta empresa.",
        ));
    }
    let mut tx = state.db.begin().await.map_err(|_| db_error())?;
    let after = serde_json::to_string(&payload).map_err(|_| db_error())?;
    let row=sqlx::query("INSERT INTO user_access_role_assignments(company_id,user_id,role_id,starts_at,ends_at,granted_by,reason) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id")
        .bind(company_id).bind(&user_id).bind(payload.role_id).bind(payload.starts_at.map(|x|x.naive_utc())).bind(payload.ends_at.map(|x|x.naive_utc())).bind(&actor_id).bind(&payload.reason).fetch_one(&mut *tx).await.map_err(|_|db_error())?;
    let assignment_id: i32 = row.try_get("id").map_err(|_| db_error())?;
    audit(
        &mut tx,
        company_id,
        &actor_id,
        &user_id,
        "access_role_assigned",
        "access_role_assignment",
        assignment_id,
        &payload.reason,
        Some(&after),
    )
    .await?;
    tx.commit().await.map_err(|_| db_error())?;
    Ok((
        StatusCode::CREATED,
        Json(json!({"id":assignment_id,"user_id":user_id,"role_id":payload.role_id})),
    ))
}

async fn audit(
    tx: &mut Transaction<'_, Postgres>,
    company_id: i64,
    actor_id: &str,
    subject_id: &str,
    event: &str,
    resource: &str,
    resource_id: i32,
    reason: &Option<String>,
    after: Option<&str>,
) -> Result<(), ApiError> {
    sqlx::query("INSERT INTO organization_audit_events(company_id,actor_user_id,subject_user_id,event_type,resource_type,resource_id,reason,after_state,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,now())")
        .bind(company_id).bind(actor_id).bind(subject_id).bind(event).bind(resource).bind(resource_id.to_string()).bind(reason).bind(after).execute(&mut **tx).await.map_err(|_|db_error())?;
    Ok(())
}

fn db_error() -> ApiError {
    failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error")
}
