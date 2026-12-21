use axum::{http::StatusCode, Json};
use chrono::Utc;
use serde_json::{json, Value};
use sqlx::Row;
use std::collections::BTreeSet;

use crate::AppState;

use super::failure;

type ApiError = (StatusCode, Json<Value>);

fn db_error() -> ApiError {
    failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error")
}

/// Resolves only persisted, active, company-scoped grants and their provenance.
/// Legacy administrator expansion follows Python's `legacy_is_admin` input,
/// derived here only from the user's existing company association role.
pub(super) async fn resolve(
    state: &AppState,
    company_id: i64,
    user_id: &str,
) -> Result<Value, ApiError> {
    if let Some(cached) = crate::db::auth_cache::get_access(company_id, user_id) {
        return Ok(cached);
    }
    let now = Utc::now();
    let company_role =
        sqlx::query("SELECT role FROM user_companies WHERE company_id=$1 AND user_id=$2")
            .bind(company_id)
            .bind(user_id)
            .fetch_optional(&state.db)
            .await
            .map_err(|_| db_error())?
            .and_then(|r| r.try_get::<String, _>("role").ok())
            .unwrap_or_default();
    let legacy_admin = matches!(
        company_role.trim().to_ascii_lowercase().as_str(),
        "admin" | "administrator" | "administrador"
    );
    let mut grants = Vec::<Value>::new();
    let mut team_ids = std::collections::BTreeSet::<String>::new();

    let role_rows = sqlx::query(r#"SELECT c.key,r.default_scope,r.id,r.name FROM user_access_role_assignments a JOIN access_roles r ON r.id=a.role_id AND r.company_id=a.company_id JOIN access_role_capabilities rc ON rc.role_id=r.id JOIN access_capabilities c ON c.id=rc.capability_id WHERE a.company_id=$1 AND a.user_id=$2 AND a.is_active=TRUE AND r.is_active=TRUE AND (a.starts_at IS NULL OR a.starts_at<=$3) AND (a.ends_at IS NULL OR a.ends_at>$3)"#)
        .bind(company_id).bind(user_id).bind(now).fetch_all(&state.db).await.map_err(|_| db_error())?;
    for row in role_rows {
        grants.push(json!({"capability": row.try_get::<String,_>("key").map_err(|_|db_error())?, "scope":row.try_get::<String,_>("default_scope").map_err(|_|db_error())?, "source_type":"access_role", "source_id":row.try_get::<i32,_>("id").map_err(|_|db_error())?.to_string(), "source_name":row.try_get::<String,_>("name").map_err(|_|db_error())?, "team_id":null}));
    }

    let replaced = sqlx::query(r#"SELECT ca.responsibility_id FROM coverage_plans cp JOIN coverage_assignments ca ON ca.coverage_plan_id=cp.id WHERE cp.company_id=$1 AND cp.absent_user_id=$2 AND cp.status='active' AND ca.mode='replace' AND cp.starts_at<=$3 AND cp.ends_at>$3"#)
        .bind(company_id).bind(user_id).bind(now).fetch_all(&state.db).await.map_err(|_| db_error())?;
    let replaced: Vec<i32> = replaced
        .into_iter()
        .filter_map(|r| r.try_get(0).ok())
        .collect();
    let responsibility_rows = sqlx::query(r#"SELECT c.key,r.default_scope,r.id,r.name,r.team_id FROM user_responsibility_assignments a JOIN operational_responsibilities r ON r.id=a.responsibility_id AND r.company_id=a.company_id JOIN responsibility_capabilities rc ON rc.responsibility_id=r.id JOIN access_capabilities c ON c.id=rc.capability_id WHERE a.company_id=$1 AND a.user_id=$2 AND a.is_active=TRUE AND r.is_active=TRUE AND (a.starts_at IS NULL OR a.starts_at<=$3) AND (a.ends_at IS NULL OR a.ends_at>$3) AND NOT (r.id=ANY($4))"#)
        .bind(company_id).bind(user_id).bind(now).bind(&replaced).fetch_all(&state.db).await.map_err(|_| db_error())?;
    for row in responsibility_rows {
        let team: Option<i32> = row.try_get("team_id").map_err(|_| db_error())?;
        if let Some(id) = team {
            team_ids.insert(id.to_string());
        }
        grants.push(json!({"capability":row.try_get::<String,_>("key").map_err(|_|db_error())?, "scope":row.try_get::<String,_>("default_scope").map_err(|_|db_error())?, "source_type":"responsibility", "source_id":row.try_get::<i32,_>("id").map_err(|_|db_error())?.to_string(), "source_name":row.try_get::<String,_>("name").map_err(|_|db_error())?, "team_id":team.map(|v|v.to_string())}));
    }

    let coverage_rows = sqlx::query(r#"SELECT c.key,c.action,r.default_scope,r.id,r.name,r.team_id,cp.id AS plan_id,cp.starts_at,cp.ends_at,ca.mode FROM coverage_plans cp JOIN coverage_assignments ca ON ca.coverage_plan_id=cp.id JOIN operational_responsibilities r ON r.id=ca.responsibility_id JOIN responsibility_capabilities rc ON rc.responsibility_id=r.id JOIN access_capabilities c ON c.id=rc.capability_id WHERE cp.company_id=$1 AND cp.status='active' AND ca.target_user_id=$2 AND cp.starts_at<=$3 AND cp.ends_at>$3 AND r.is_active=TRUE"#)
        .bind(company_id).bind(user_id).bind(now).fetch_all(&state.db).await.map_err(|_| db_error())?;
    for row in coverage_rows {
        let action: String = row.try_get("action").map_err(|_| db_error())?;
        let mode: String = row.try_get("mode").map_err(|_| db_error())?;
        if mode == "read_only"
            && !["view", "view_own", "view_team", "view_company"].contains(&action.as_str())
        {
            continue;
        }
        let team: Option<i32> = row.try_get("team_id").map_err(|_| db_error())?;
        if let Some(id) = team {
            team_ids.insert(id.to_string());
        }
        grants.push(json!({"capability":row.try_get::<String,_>("key").map_err(|_|db_error())?, "scope":row.try_get::<String,_>("default_scope").map_err(|_|db_error())?, "source_type":"coverage", "source_id":row.try_get::<i32,_>("plan_id").map_err(|_|db_error())?.to_string(), "source_name":row.try_get::<String,_>("name").map_err(|_|db_error())?, "team_id":team.map(|v|v.to_string())}));
    }

    let org_teams = sqlx::query("SELECT team_id,authority_level FROM organization_team_memberships WHERE company_id=$1 AND user_id=$2 AND is_active=TRUE AND (starts_at IS NULL OR starts_at<=$3) AND (ends_at IS NULL OR ends_at>$3)")
        .bind(company_id).bind(user_id).bind(now).fetch_all(&state.db).await.map_err(|_| db_error())?;
    for row in org_teams {
        let team_id: i32 = row.try_get("team_id").map_err(|_| db_error())?;
        let authority: String = row.try_get("authority_level").map_err(|_| db_error())?;
        let team = team_id.to_string();
        team_ids.insert(team.clone());
        if ["supervision", "management", "director"].contains(&authority.as_str()) {
            for key in [
                "tasks.create",
                "tasks.edit",
                "tasks.assign",
                "tasks.approve",
            ] {
                grants.push(json!({"capability":key,"scope":"team","source_type":"team_authority","source_id":team,"source_name":authority,"team_id":team}));
            }
        }
    }
    let legacy_teams = sqlx::query("SELECT tm.team_id FROM team_members tm JOIN team_companies tc ON tc.team_id=tm.team_id WHERE tc.company_id=$1 AND tm.user_id=$2")
        .bind(company_id).bind(user_id).fetch_all(&state.db).await.map_err(|_| db_error())?;
    for row in legacy_teams {
        team_ids.insert(
            row.try_get::<i32, _>(0)
                .map_err(|_| db_error())?
                .to_string(),
        );
    }

    if legacy_admin {
        let rows = sqlx::query("SELECT key FROM access_capabilities")
            .fetch_all(&state.db)
            .await
            .map_err(|_| db_error())?;
        for row in rows {
            grants.push(json!({"capability":row.try_get::<String,_>("key").map_err(|_|db_error())?,"scope":"global","source_type":"legacy_admin","source_id":user_id,"source_name":"Administrador legado","team_id":null}));
        }
    }
    let mut seen = std::collections::HashSet::<String>::new();
    let mut unique = Vec::<Value>::new();
    for grant in grants {
        let key = grant.to_string();
        if seen.insert(key) {
            unique.push(grant);
        }
    }
    let grants = unique;
    let capabilities: BTreeSet<String> = grants
        .iter()
        .filter_map(|g| {
            g.get("capability")
                .and_then(Value::as_str)
                .map(str::to_owned)
        })
        .collect();
    let resolved = json!({"user_id":user_id,"company_id":company_id,"team_ids":team_ids.into_iter().collect::<Vec<_>>(),"capabilities":capabilities,"grants":grants,"evaluated_at":now});
    crate::db::auth_cache::put_access(company_id, user_id, resolved.clone());
    Ok(resolved)
}
