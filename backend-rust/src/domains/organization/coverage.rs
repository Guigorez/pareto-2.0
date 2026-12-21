//! Company-scoped coverage plans used by organization settings.

use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    routing::{get, post},
    Json, Router,
};
use chrono::{DateTime, NaiveDateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sqlx::{postgres::PgRow, Postgres, Row, Transaction};
use std::sync::Arc;

use crate::AppState;

use super::{failure, require_company_admin, selected_company, user_id_for_subject};

type ApiError = (StatusCode, Json<Value>);

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(
            "/api/v1/organization/coverage",
            get(list_coverage).post(create_coverage),
        )
        .route(
            "/api/v1/organization/coverage/:coverage_id/activate",
            post(activate_coverage),
        )
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
#[serde(try_from = "String", into = "String")]
enum CoverageMode {
    Share,
    Replace,
    ReadOnly,
}

impl TryFrom<String> for CoverageMode {
    type Error = String;
    fn try_from(value: String) -> Result<Self, Self::Error> {
        match value.as_str() {
            "share" => Ok(Self::Share),
            "replace" => Ok(Self::Replace),
            "read_only" => Ok(Self::ReadOnly),
            _ => Err("invalid coverage mode".into()),
        }
    }
}

impl From<CoverageMode> for String {
    fn from(value: CoverageMode) -> Self {
        match value {
            CoverageMode::Share => "share",
            CoverageMode::Replace => "replace",
            CoverageMode::ReadOnly => "read_only",
        }
        .to_owned()
    }
}

impl std::str::FromStr for CoverageMode {
    type Err = String;
    fn from_str(value: &str) -> Result<Self, Self::Err> {
        value.to_owned().try_into()
    }
}

#[derive(Deserialize, Serialize)]
struct CoverageAssignmentInput {
    responsibility_id: i32,
    target_user_id: String,
    #[serde(default = "default_mode")]
    mode: CoverageMode,
}

fn default_mode() -> CoverageMode {
    CoverageMode::Share
}

#[derive(Deserialize, Serialize)]
struct CoverageCreate {
    absent_user_id: String,
    starts_at: DateTime<Utc>,
    ends_at: DateTime<Utc>,
    reason: Option<String>,
    #[serde(default)]
    assignments: Vec<CoverageAssignmentInput>,
}

#[derive(Serialize)]
struct CoveragePlan {
    id: i32,
    company_id: i32,
    absent_user_id: String,
    starts_at: NaiveDateTime,
    ends_at: NaiveDateTime,
    status: String,
    reason: Option<String>,
    created_by: String,
    assignments: Vec<CoverageAssignmentInput>,
    created_at: NaiveDateTime,
    updated_at: NaiveDateTime,
}

async fn authorize(
    state: &AppState,
    headers: &HeaderMap,
    edit: bool,
) -> Result<(i64, String), ApiError> {
    let company_id = selected_company(headers, state).await?;
    let subject = crate::authenticate(headers, state).await.map_err(|_| {
        failure(
            StatusCode::UNAUTHORIZED,
            "authentication required or invalid",
        )
    })?;
    let actor_id = user_id_for_subject(state, &subject).await?;
    let email = sqlx::query_scalar::<_, Option<String>>(r#"SELECT email FROM "user" WHERE id=$1"#)
        .bind(&actor_id)
        .fetch_optional(&state.db)
        .await
        .map_err(|_| db_error())?
        .flatten();
    if !crate::is_explicit_superuser_email(email.as_deref()) {
        require_company_admin(state, company_id, &actor_id).await.map_err(|_| {
            let permission = if edit { "can_edit" } else { "can_view" };
            failure(StatusCode::FORBIDDEN, format!("Permissão negada. Acesso '{permission}' no recurso 'PermissionsRegistry.PAGE_SYSTEM_SETTINGS' é necessário."))
        })?;
    }
    Ok((company_id, actor_id))
}

async fn list_coverage(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Vec<CoveragePlan>>, ApiError> {
    let (company_id, _) = authorize(&state, &headers, false).await?;
    let rows = sqlx::query("SELECT id,company_id,absent_user_id,starts_at,ends_at,status,reason,created_by,created_at,updated_at FROM coverage_plans WHERE company_id=$1 ORDER BY created_at DESC LIMIT 50")
        .bind(company_id).fetch_all(&state.db).await.map_err(|_| db_error())?;
    let ids: Vec<i32> = rows
        .iter()
        .map(|r| r.try_get("id").map_err(|_| db_error()))
        .collect::<Result<_, _>>()?;
    let assignment_rows = if ids.is_empty() {
        Vec::new()
    } else {
        sqlx::query("SELECT coverage_plan_id,responsibility_id,target_user_id,mode FROM coverage_assignments WHERE coverage_plan_id=ANY($1) ORDER BY id")
            .bind(&ids).fetch_all(&state.db).await.map_err(|_| db_error())?
    };
    let mut grouped = std::collections::HashMap::<i32, Vec<CoverageAssignmentInput>>::new();
    for row in assignment_rows {
        let plan_id: i32 = row.try_get("coverage_plan_id").map_err(|_| db_error())?;
        let mode: String = row.try_get("mode").map_err(|_| db_error())?;
        grouped
            .entry(plan_id)
            .or_default()
            .push(CoverageAssignmentInput {
                responsibility_id: row.try_get("responsibility_id").map_err(|_| db_error())?,
                target_user_id: row.try_get("target_user_id").map_err(|_| db_error())?,
                mode: mode.parse().map_err(|_| db_error())?,
            });
    }
    rows.into_iter()
        .map(|row| {
            plan_from_row(
                &row,
                grouped
                    .remove(&row.try_get("id").map_err(|_| db_error())?)
                    .unwrap_or_default(),
            )
        })
        .collect::<Result<Vec<_>, _>>()
        .map(Json)
}

async fn create_coverage(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<CoverageCreate>,
) -> Result<(StatusCode, Json<CoveragePlan>), ApiError> {
    let (company_id, actor_id) = authorize(&state, &headers, true).await?;
    if payload.ends_at <= payload.starts_at {
        return Err(failure(
            StatusCode::UNPROCESSABLE_ENTITY,
            "ends_at deve ser posterior a starts_at",
        ));
    }
    if payload.absent_user_id.trim().is_empty() || payload.absent_user_id.len() > 64 {
        return Err(failure(
            StatusCode::UNPROCESSABLE_ENTITY,
            "absent_user_id inválido",
        ));
    }
    if payload
        .assignments
        .iter()
        .any(|a| a.target_user_id == payload.absent_user_id)
    {
        return Err(failure(
            StatusCode::UNPROCESSABLE_ENTITY,
            "A pessoa ausente não pode ser sua própria cobertura",
        ));
    }
    if payload.reason.as_ref().is_some_and(|r| r.len() > 500)
        || payload
            .assignments
            .iter()
            .any(|a| a.target_user_id.trim().is_empty() || a.target_user_id.len() > 64)
    {
        return Err(failure(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Dados da cobertura inválidos",
        ));
    }
    let mut required_users = Vec::with_capacity(payload.assignments.len() + 1);
    required_users.push(payload.absent_user_id.as_str());
    required_users.extend(
        payload
            .assignments
            .iter()
            .map(|assignment| assignment.target_user_id.as_str()),
    );
    let found_users: std::collections::HashSet<String> =
        sqlx::query_scalar("SELECT user_id FROM user_companies WHERE company_id=$1 AND user_id=ANY($2)")
            .bind(company_id)
            .bind(&required_users)
            .fetch_all(&state.db)
            .await
            .map_err(|_| db_error())?
            .into_iter()
            .collect();
    if !found_users.contains(payload.absent_user_id.as_str())
        || payload
            .assignments
            .iter()
            .any(|assignment| !found_users.contains(assignment.target_user_id.as_str()))
    {
        return Err(failure(
            StatusCode::NOT_FOUND,
            "Pessoa não encontrada nesta empresa.",
        ));
    }
    if payload.assignments.is_empty() {
        return Err(failure(
            StatusCode::BAD_REQUEST,
            "A cobertura precisa de pelo menos uma atribuição.",
        ));
    }
    let mut responsibility_ids: Vec<i32> = payload
        .assignments
        .iter()
        .map(|a| a.responsibility_id)
        .collect();
    responsibility_ids.sort_unstable();
    responsibility_ids.dedup();
    let found: Vec<i32> = sqlx::query_scalar("SELECT id FROM operational_responsibilities WHERE company_id=$1 AND id=ANY($2) AND is_active=TRUE")
        .bind(company_id).bind(&responsibility_ids).fetch_all(&state.db).await.map_err(|_| db_error())?;
    let missing: Vec<i32> = responsibility_ids
        .into_iter()
        .filter(|id| !found.contains(id))
        .collect();
    if !missing.is_empty() {
        return Err(failure(
            StatusCode::BAD_REQUEST,
            format!("Responsabilidades inexistentes: {missing:?}"),
        ));
    }

    let mut tx = state.db.begin().await.map_err(|_| db_error())?;
    let inserted = sqlx::query("INSERT INTO coverage_plans(company_id,absent_user_id,starts_at,ends_at,status,reason,created_by,created_at,updated_at) VALUES($1,$2,$3,$4,'draft',$5,$6,now(),now()) RETURNING id,company_id,absent_user_id,starts_at,ends_at,status,reason,created_by,created_at,updated_at")
        .bind(company_id).bind(&payload.absent_user_id).bind(payload.starts_at.naive_utc()).bind(payload.ends_at.naive_utc()).bind(&payload.reason).bind(&actor_id)
        .fetch_one(&mut *tx).await.map_err(|e| if is_unique_violation(&e) { failure(StatusCode::CONFLICT, "A cobertura contém atribuições duplicadas.") } else { db_error() })?;
    let plan_id: i32 = inserted.try_get("id").map_err(|_| db_error())?;
    if !payload.assignments.is_empty() {
        let assignment_responsibility_ids: Vec<i32> = payload
            .assignments
            .iter()
            .map(|assignment| assignment.responsibility_id)
            .collect();
        let target_user_ids: Vec<&str> = payload
            .assignments
            .iter()
            .map(|assignment| assignment.target_user_id.as_str())
            .collect();
        let modes: Vec<String> = payload
            .assignments
            .iter()
            .map(|assignment| assignment.mode.clone().into())
            .collect();
        sqlx::query("INSERT INTO coverage_assignments(coverage_plan_id,responsibility_id,source_user_id,target_user_id,mode,created_at) SELECT $1, t.responsibility_id, $2, t.target_user_id, t.mode, now() FROM unnest($3::integer[], $4::text[], $5::text[]) AS t(responsibility_id, target_user_id, mode)")
            .bind(plan_id)
            .bind(&payload.absent_user_id)
            .bind(&assignment_responsibility_ids)
            .bind(&target_user_ids)
            .bind(&modes)
            .execute(&mut *tx)
            .await
            .map_err(|e| if is_unique_violation(&e) { failure(StatusCode::CONFLICT, "A cobertura contém atribuições duplicadas.") } else { db_error() })?;
    }
    let snapshot = serde_json::to_value(&payload).map_err(|_| db_error())?;
    record_audit(
        &mut tx,
        company_id,
        &actor_id,
        &payload.absent_user_id,
        "coverage_plan_created",
        plan_id,
        payload.reason.as_deref(),
        Some(snapshot),
    )
    .await?;
    tx.commit().await.map_err(|_| db_error())?;
    let response = plan_from_row(&inserted, payload.assignments)?;
    Ok((StatusCode::CREATED, Json(response)))
}

async fn activate_coverage(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(coverage_id): Path<i32>,
) -> Result<Json<CoveragePlan>, ApiError> {
    let (company_id, actor_id) = authorize(&state, &headers, true).await?;
    let mut tx = state.db.begin().await.map_err(|_| db_error())?;
    let plan = sqlx::query("SELECT id,company_id,absent_user_id,starts_at,ends_at,status,reason,created_by,created_at,updated_at FROM coverage_plans WHERE id=$1 AND company_id=$2 FOR UPDATE")
        .bind(coverage_id).bind(company_id).fetch_optional(&mut *tx).await.map_err(|_| db_error())?
        .ok_or_else(|| failure(StatusCode::NOT_FOUND, "Plano de cobertura não encontrado."))?;
    let status: String = plan.try_get("status").map_err(|_| db_error())?;
    if status != "draft" && status != "active" {
        return Err(failure(
            StatusCode::CONFLICT,
            "Este plano não pode ser ativado.",
        ));
    }
    let updated = sqlx::query("UPDATE coverage_plans SET status='active',updated_at=now() WHERE id=$1 AND company_id=$2 RETURNING id,company_id,absent_user_id,starts_at,ends_at,status,reason,created_by,created_at,updated_at")
        .bind(coverage_id).bind(company_id).fetch_one(&mut *tx).await.map_err(|_| db_error())?;
    let absent: String = updated.try_get("absent_user_id").map_err(|_| db_error())?;
    record_audit(
        &mut tx,
        company_id,
        &actor_id,
        &absent,
        "coverage_plan_activated",
        coverage_id,
        None,
        None,
    )
    .await?;
    let assignments = assignment_rows(&mut tx, coverage_id).await?;
    tx.commit().await.map_err(|_| db_error())?;
    plan_from_row(&updated, assignments).map(Json)
}

async fn assignment_rows(
    tx: &mut Transaction<'_, Postgres>,
    coverage_id: i32,
) -> Result<Vec<CoverageAssignmentInput>, ApiError> {
    sqlx::query("SELECT responsibility_id,target_user_id,mode FROM coverage_assignments WHERE coverage_plan_id=$1 ORDER BY id")
        .bind(coverage_id).fetch_all(&mut **tx).await.map_err(|_| db_error())?.into_iter().map(|row| {
            let mode: String = row.try_get("mode").map_err(|_| db_error())?;
            Ok(CoverageAssignmentInput { responsibility_id: row.try_get("responsibility_id").map_err(|_| db_error())?, target_user_id: row.try_get("target_user_id").map_err(|_| db_error())?, mode: mode.parse().map_err(|_| db_error())? })
        }).collect()
}

async fn record_audit(
    tx: &mut Transaction<'_, Postgres>,
    company_id: i64,
    actor: &str,
    subject: &str,
    event: &str,
    id: i32,
    reason: Option<&str>,
    after: Option<Value>,
) -> Result<(), ApiError> {
    sqlx::query("INSERT INTO organization_audit_events(company_id,actor_user_id,subject_user_id,event_type,resource_type,resource_id,reason,after_state,created_at) VALUES($1,$2,$3,$4,'coverage_plan',$5,$6,$7,now())")
        .bind(company_id).bind(actor).bind(subject).bind(event).bind(id.to_string()).bind(reason).bind(after.as_ref().map(Value::to_string))
        .execute(&mut **tx).await.map_err(|_| db_error())?;
    let metadata = json!({"subject_user_id":subject});
    let changes = after.map(|value| json!({"after":value}).to_string());
    sqlx::query("INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,action,entity_type,entity_id,outcome,reason,changes_json,metadata_json,source_client,created_at) VALUES(now(),$1,'user',$2,$3,'coverage_plan',$4,'success',$5,$6,$7,'web',now())")
        .bind(company_id).bind(actor).bind(format!("organization.{event}")).bind(id.to_string()).bind(reason).bind(changes).bind(metadata.to_string())
        .execute(&mut **tx).await.map_err(|_| db_error())?;
    Ok(())
}

fn plan_from_row(
    row: &PgRow,
    assignments: Vec<CoverageAssignmentInput>,
) -> Result<CoveragePlan, ApiError> {
    Ok(CoveragePlan {
        id: row.try_get("id").map_err(|_| db_error())?,
        company_id: row.try_get("company_id").map_err(|_| db_error())?,
        absent_user_id: row.try_get("absent_user_id").map_err(|_| db_error())?,
        starts_at: row.try_get("starts_at").map_err(|_| db_error())?,
        ends_at: row.try_get("ends_at").map_err(|_| db_error())?,
        status: row.try_get("status").map_err(|_| db_error())?,
        reason: row.try_get("reason").map_err(|_| db_error())?,
        created_by: row.try_get("created_by").map_err(|_| db_error())?,
        assignments,
        created_at: row.try_get("created_at").map_err(|_| db_error())?,
        updated_at: row.try_get("updated_at").map_err(|_| db_error())?,
    })
}

fn is_unique_violation(error: &sqlx::Error) -> bool {
    error
        .as_database_error()
        .and_then(|e| e.code())
        .is_some_and(|code| code == "23505")
}

fn db_error() -> ApiError {
    failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error")
}
