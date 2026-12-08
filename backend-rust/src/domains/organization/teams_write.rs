//! Company-scoped writes for the legacy teams screen.

use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    routing::delete,
    Json, Router,
};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::{Postgres, Row, Transaction};
use std::sync::Arc;

use crate::AppState;

use super::{directory, failure};
use directory::ApiError;

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new().route("/api/v1/teams/:team_id", delete(delete_team))
}

#[derive(Deserialize)]
pub(super) struct TeamCreate {
    name: String,
    description: Option<String>,
}

pub(super) async fn create_team(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<TeamCreate>,
) -> Result<(StatusCode, Json<Value>), ApiError> {
    let (company_id, actor_id) = directory::authorize_editor(&state, &headers).await?;
    let mut tx = state.db.begin().await.map_err(|_| db_error())?;

    // Team names are globally unique in the legacy schema. Reuse an existing
    // team only when this tenant already owns it; never grant access by name.
    let existing = sqlx::query("SELECT t.id,t.name,t.description,EXISTS(SELECT 1 FROM team_companies tc WHERE tc.team_id=t.id AND tc.company_id=$2) AS linked,EXISTS(SELECT 1 FROM team_companies tc WHERE tc.team_id=t.id) AS has_links FROM teams t WHERE t.name=$1 FOR UPDATE")
        .bind(&payload.name).bind(company_id).fetch_optional(&mut *tx).await.map_err(|_| db_error())?;
    if let Some(row) = existing {
        let team_id: i32 = row.try_get("id").map_err(|_| db_error())?;
        let linked: bool = row.try_get("linked").map_err(|_| db_error())?;
        let has_links: bool = row.try_get("has_links").map_err(|_| db_error())?;
        if has_links && !linked {
            return Err(failure(
                StatusCode::CONFLICT,
                "Uma equipe com esse nome já existe fora desta empresa.",
            ));
        }
        if !linked {
            sqlx::query("INSERT INTO team_companies(team_id,company_id) VALUES($1,$2)")
                .bind(team_id)
                .bind(company_id)
                .execute(&mut *tx)
                .await
                .map_err(|_| db_error())?;
            let name: String = row.try_get("name").map_err(|_| db_error())?;
            record_audit(
                &mut tx,
                company_id,
                &actor_id,
                "team.company_mapping_repaired",
                "team_company",
                &format!("{team_id}:{company_id}"),
                &name,
                json!({"team_id":team_id,"company_id":company_id}),
                "legacy_teams",
            )
            .await?;
        }
        let name: String = row.try_get("name").map_err(|_| db_error())?;
        let description: Option<String> = row.try_get("description").map_err(|_| db_error())?;
        tx.commit().await.map_err(|_| db_error())?;
        return Ok((
            StatusCode::OK,
            Json(json!({"id":team_id,"name":name,"description":description,"member_count":0})),
        ));
    }

    let inserted = sqlx::query(
        "INSERT INTO teams(name,description) VALUES($1,$2) RETURNING id,name,description",
    )
    .bind(&payload.name)
    .bind(&payload.description)
    .fetch_one(&mut *tx)
    .await
    .map_err(|e| {
        if e.as_database_error()
            .is_some_and(|d| d.is_unique_violation())
        {
            failure(StatusCode::CONFLICT, "Uma equipe com esse nome já existe.")
        } else {
            db_error()
        }
    })?;
    let team_id: i32 = inserted.try_get("id").map_err(|_| db_error())?;
    let name: String = inserted.try_get("name").map_err(|_| db_error())?;
    let description: Option<String> = inserted.try_get("description").map_err(|_| db_error())?;
    sqlx::query("INSERT INTO team_companies(team_id,company_id) VALUES($1,$2)")
        .bind(team_id)
        .bind(company_id)
        .execute(&mut *tx)
        .await
        .map_err(|_| db_error())?;
    record_audit(
        &mut tx,
        company_id,
        &actor_id,
        "team.created",
        "team",
        &team_id.to_string(),
        &name,
        json!({"name":name,"description":description}),
        "legacy_teams",
    )
    .await?;
    tx.commit().await.map_err(|_| db_error())?;
    Ok((
        StatusCode::OK,
        Json(json!({"id":team_id,"name":name,"description":description,"member_count":0})),
    ))
}

async fn delete_team(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(team_id): Path<i32>,
) -> Result<Json<Value>, ApiError> {
    let (company_id, actor_id) = directory::authorize_editor(&state, &headers).await?;
    let mut tx = state.db.begin().await.map_err(|_| db_error())?;
    let team = sqlx::query("SELECT t.id,t.name,t.description FROM teams t JOIN team_companies tc ON tc.team_id=t.id WHERE t.id=$1 AND tc.company_id=$2 FOR UPDATE OF t")
        .bind(team_id).bind(company_id).fetch_optional(&mut *tx).await.map_err(|_| db_error())?
        .ok_or_else(|| failure(StatusCode::NOT_FOUND, "Team not found"))?;
    let name: String = team.try_get("name").map_err(|_| db_error())?;
    let description: Option<String> = team.try_get("description").map_err(|_| db_error())?;
    sqlx::query("DELETE FROM team_companies WHERE team_id=$1 AND company_id=$2")
        .bind(team_id)
        .bind(company_id)
        .execute(&mut *tx)
        .await
        .map_err(|_| db_error())?;
    let remaining: bool =
        sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM team_companies WHERE team_id=$1)")
            .bind(team_id)
            .fetch_one(&mut *tx)
            .await
            .map_err(|_| db_error())?;
    if remaining {
        // Keep the global legacy team and members for its other company links,
        // while removing only this tenant's newer company-scoped projections.
        sqlx::query("DELETE FROM organization_team_memberships WHERE team_id=$1 AND company_id=$2")
            .bind(team_id)
            .bind(company_id)
            .execute(&mut *tx)
            .await
            .map_err(|_| db_error())?;
    } else {
        sqlx::query("DELETE FROM organization_team_memberships WHERE team_id=$1")
            .bind(team_id)
            .execute(&mut *tx)
            .await
            .map_err(|_| db_error())?;
        sqlx::query("DELETE FROM team_members WHERE team_id=$1")
            .bind(team_id)
            .execute(&mut *tx)
            .await
            .map_err(|_| db_error())?;
        sqlx::query("DELETE FROM teams WHERE id=$1")
            .bind(team_id)
            .execute(&mut *tx)
            .await
            .map_err(|_| db_error())?;
    }
    record_audit(
        &mut tx,
        company_id,
        &actor_id,
        "team.deleted",
        "team",
        &team_id.to_string(),
        &name,
        json!({"name":name,"description":description}),
        "legacy_teams",
    )
    .await?;
    tx.commit().await.map_err(|_| db_error())?;
    Ok(Json(json!({"message":"Team deleted"})))
}

async fn record_audit(
    tx: &mut Transaction<'_, Postgres>,
    company_id: i64,
    actor_id: &str,
    action: &str,
    entity_type: &str,
    entity_id: &str,
    label: &str,
    changes: Value,
    route: &str,
) -> Result<(), ApiError> {
    sqlx::query("INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,metadata_json,source_client,created_at) VALUES(now(),$1,'user',$2,$3,$4,$5,$6,'success',$7,$8,'web',now())")
        .bind(company_id).bind(actor_id).bind(action).bind(entity_type).bind(entity_id).bind(label)
        .bind(changes.to_string()).bind(json!({"route":route}).to_string())
        .execute(&mut **tx).await.map_err(|_| db_error())?;
    Ok(())
}

fn db_error() -> ApiError {
    failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error")
}
