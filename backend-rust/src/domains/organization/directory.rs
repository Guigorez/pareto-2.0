//! Organization directory endpoints used by the organization settings screen.
//! The Python handlers guard all of these with PAGE_SYSTEM_SETTINGS/can_view;
//! this service preserves the Rust API's company-admin bridge for that legacy
//! permission during the migration.

use axum::{
    extract::{Path, State},
    http::StatusCode,
    routing::get,
    Json, Router,
};
use chrono::{DateTime, NaiveDateTime, Utc};
use serde_json::{json, Value};
use sqlx::{postgres::PgRow, Postgres, Row, Transaction};
use std::sync::Arc;

use crate::AppState;

use super::{failure, require_company_admin, selected_company, user_id_for_subject};

pub(super) type ApiError = (StatusCode, Json<Value>);

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/organization/overview", get(overview))
        .route(
            "/api/v1/organization/functions",
            get(functions).post(create_function),
        )
        .route(
            "/api/v1/organization/functions/:function_id",
            axum::routing::put(update_function),
        )
        .route("/api/v1/organization/capabilities", get(capabilities))
        .route("/api/v1/organization/roles", get(roles).post(create_role))
        .route(
            "/api/v1/organization/roles/:role_id",
            axum::routing::put(update_role),
        )
        .route(
            "/api/v1/organization/users/:user_id/functions",
            get(user_functions).post(assign_user_function),
        )
        .route(
            "/api/v1/organization/responsibilities",
            get(responsibilities).post(create_responsibility),
        )
        .route(
            "/api/v1/organization/responsibilities/:responsibility_id",
            axum::routing::put(update_responsibility),
        )
        .route(
            "/api/v1/organization/users/:user_id/responsibilities",
            axum::routing::post(assign_responsibility),
        )
}

pub(super) async fn authorize(
    state: &AppState,
    headers: &axum::http::HeaderMap,
) -> Result<i64, ApiError> {
    let company_id = selected_company(headers, state).await?;
    let subject = crate::authenticate(headers, state).await.map_err(|_| {
        failure(
            StatusCode::UNAUTHORIZED,
            "authentication required or invalid",
        )
    })?;
    let user_id = user_id_for_subject(state, &subject).await?;
    let email = sqlx::query_scalar::<_, Option<String>>(r#"SELECT email FROM "user" WHERE id=$1"#)
        .bind(&user_id)
        .fetch_optional(&state.db)
        .await
        .map_err(|_| db_error())?
        .flatten();
    let is_superuser = crate::is_explicit_superuser_email(email.as_deref());
    if !is_superuser {
        if let Err((status, _)) = require_company_admin(state, company_id, &user_id).await {
            return Err(failure(
                status,
                "Permissão negada. Acesso 'can_view' no recurso 'PermissionsRegistry.PAGE_SYSTEM_SETTINGS' é necessário.",
            ));
        }
    }
    Ok(company_id)
}

pub(super) async fn authorize_editor(
    state: &AppState,
    headers: &axum::http::HeaderMap,
) -> Result<(i64, String), ApiError> {
    let company_id = selected_company(headers, state).await?;
    let subject = crate::authenticate(headers, state).await.map_err(|_| {
        failure(
            StatusCode::UNAUTHORIZED,
            "authentication required or invalid",
        )
    })?;
    let user_id = user_id_for_subject(state, &subject).await?;
    let email = sqlx::query_scalar::<_, Option<String>>(r#"SELECT email FROM "user" WHERE id=$1"#)
        .bind(&user_id)
        .fetch_optional(&state.db)
        .await
        .map_err(|_| db_error())?
        .flatten();
    if !crate::is_explicit_superuser_email(email.as_deref()) {
        require_company_admin(state, company_id, &user_id).await.map_err(|_| {
            failure(
                StatusCode::FORBIDDEN,
                "Permissão negada. Acesso 'can_edit' no recurso 'PermissionsRegistry.PAGE_SYSTEM_SETTINGS' é necessário.",
            )
        })?;
    }
    Ok((company_id, user_id))
}

#[derive(serde::Deserialize)]
struct FunctionCreate {
    slug: String,
    name: String,
    description: Option<String>,
}

#[derive(serde::Deserialize, serde::Serialize)]
struct FunctionUpdate {
    #[serde(skip_serializing_if = "Option::is_none")]
    name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    description: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    is_active: Option<bool>,
}

#[derive(serde::Deserialize)]
struct RoleCreate {
    slug: String,
    name: String,
    description: Option<String>,
    #[serde(default = "company_scope")]
    default_scope: String,
    #[serde(default)]
    capability_ids: Vec<i32>,
}

#[derive(serde::Deserialize, serde::Serialize)]
struct RoleUpdate {
    #[serde(skip_serializing_if = "Option::is_none")]
    name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    description: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    default_scope: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    is_active: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    capability_ids: Option<Vec<i32>>,
}

#[derive(serde::Deserialize)]
struct ResponsibilityCreate {
    slug: String,
    name: String,
    description: Option<String>,
    function_id: Option<i32>,
    team_id: Option<i32>,
    #[serde(default = "team_scope")]
    default_scope: String,
    #[serde(default)]
    is_sensitive: bool,
    #[serde(default)]
    capability_ids: Vec<i32>,
}

#[derive(serde::Deserialize, serde::Serialize)]
struct ResponsibilityUpdate {
    name: Option<String>,
    description: Option<String>,
    function_id: Option<i32>,
    team_id: Option<i32>,
    default_scope: Option<String>,
    is_sensitive: Option<bool>,
    is_active: Option<bool>,
    capability_ids: Option<Vec<i32>>,
}

#[derive(serde::Deserialize, serde::Serialize)]
struct FunctionAssignmentCreate {
    function_id: i32,
    #[serde(default)]
    is_primary: bool,
    starts_at: Option<DateTime<Utc>>,
    ends_at: Option<DateTime<Utc>>,
    reason: Option<String>,
}

#[derive(serde::Deserialize, serde::Serialize)]
struct ResponsibilityAssignmentCreate {
    responsibility_id: i32,
    #[serde(default = "permanent_assignment")]
    assignment_kind: String,
    starts_at: Option<DateTime<Utc>>,
    ends_at: Option<DateTime<Utc>>,
    reason: Option<String>,
}

fn company_scope() -> String {
    "company".to_owned()
}

fn team_scope() -> String {
    "team".to_owned()
}

fn permanent_assignment() -> String {
    "permanent".to_owned()
}

fn valid_assignment_window(
    starts_at: Option<DateTime<Utc>>,
    ends_at: Option<DateTime<Utc>>,
) -> bool {
    starts_at
        .zip(ends_at)
        .is_none_or(|(start, end)| end > start)
}

fn valid_assignment_kind(
    kind: &str,
    starts_at: Option<DateTime<Utc>>,
    ends_at: Option<DateTime<Utc>>,
) -> bool {
    matches!(kind, "permanent" | "temporary")
        && valid_assignment_window(starts_at, ends_at)
        && (kind != "temporary" || ends_at.is_some())
}

async fn validate_responsibility_references(
    state: &AppState,
    company_id: i64,
    function_id: Option<i32>,
    team_id: Option<i32>,
) -> Result<(), ApiError> {
    if let Some(function_id) = function_id {
        let exists = sqlx::query_scalar::<_, i64>(
            "SELECT 1::bigint FROM organization_functions WHERE id=$1 AND company_id=$2",
        )
        .bind(function_id)
        .bind(company_id)
        .fetch_optional(&state.db)
        .await
        .map_err(|_| db_error())?;
        if exists.is_none() {
            return Err(failure(
                StatusCode::NOT_FOUND,
                "Função não encontrada nesta empresa.",
            ));
        }
    }
    if let Some(team_id) = team_id {
        let exists = sqlx::query_scalar::<_, i64>(
            "SELECT 1::bigint FROM team_companies WHERE team_id=$1 AND company_id=$2",
        )
        .bind(team_id)
        .bind(company_id)
        .fetch_optional(&state.db)
        .await
        .map_err(|_| db_error())?;
        if exists.is_none() {
            return Err(failure(
                StatusCode::NOT_FOUND,
                "Equipe não encontrada nesta empresa.",
            ));
        }
    }
    Ok(())
}

fn responsibility_value(row: &PgRow, capability_ids: Vec<i32>) -> Value {
    json!({
        "id": row.try_get::<i32,_>("id").unwrap_or_default(),
        "company_id": row.try_get::<i32,_>("company_id").unwrap_or_default(),
        "function_id": row.try_get::<Option<i32>,_>("function_id").ok().flatten(),
        "team_id": row.try_get::<Option<i32>,_>("team_id").ok().flatten(),
        "slug": row.try_get::<String,_>("slug").unwrap_or_default(),
        "name": row.try_get::<String,_>("name").unwrap_or_default(),
        "description": row.try_get::<Option<String>,_>("description").ok().flatten(),
        "default_scope": row.try_get::<String,_>("default_scope").unwrap_or_default(),
        "is_sensitive": row.try_get::<bool,_>("is_sensitive").unwrap_or(false),
        "is_active": row.try_get::<bool,_>("is_active").unwrap_or(false),
        "capability_ids": capability_ids,
        "created_at": naive(row,"created_at"),
        "updated_at": naive(row,"updated_at")
    })
}

fn validate_slug(slug: &str) -> Result<(), ApiError> {
    validate_slug_with_max(slug, 80)
}

fn validate_slug_with_max(slug: &str, max: usize) -> Result<(), ApiError> {
    let valid = (2..=max).contains(&slug.len())
        && slug.is_ascii()
        && slug.as_bytes()[0].is_ascii_alphanumeric()
        && slug
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'_' || b == b'-');
    if valid {
        Ok(())
    } else {
        Err(failure(StatusCode::UNPROCESSABLE_ENTITY, "Invalid request"))
    }
}

fn validate_name(name: &str, max: usize) -> Result<(), ApiError> {
    let len = name.chars().count();
    if (2..=max).contains(&len) {
        Ok(())
    } else {
        Err(failure(StatusCode::UNPROCESSABLE_ENTITY, "Invalid request"))
    }
}

fn validate_scope(scope: &str) -> Result<(), ApiError> {
    if ["own", "team", "company", "global"].contains(&scope) {
        Ok(())
    } else {
        Err(failure(StatusCode::UNPROCESSABLE_ENTITY, "Invalid request"))
    }
}

fn validate_description(description: Option<&str>) -> Result<(), ApiError> {
    if description.is_none_or(|value| value.chars().count() <= 2000) {
        Ok(())
    } else {
        Err(failure(StatusCode::UNPROCESSABLE_ENTITY, "Invalid request"))
    }
}

fn implemented_capability(key: &str) -> bool {
    matches!(
        key,
        "tasks.create"
            | "tasks.edit"
            | "tasks.assign"
            | "tasks.approve"
            | "tasks.boards_manage"
            | "tasks.columns_manage"
            | "tasks.tags_manage"
            | "tasks.calendar_manage"
            | "procurement.taxes_manage"
            | "procurement.orders_manage"
            | "procurement.operations_manage"
            | "procurement.documents_manage"
            | "procurement.notes_manage"
            | "procurement.factories_manage"
            | "procurement.catalog_manage"
            | "procurement.simulate"
            | "procurement.sync_sop"
            | "procurement.labels_export"
            | "procurement.reports_export"
            | "reports.export"
            | "inventory.update"
            | "inventory.view"
            | "inventory.manage_visibility"
            | "inventory.groups_manage"
            | "inventory.sync"
            | "operations.view"
            | "operations.manage"
            | "rma.manage"
            | "marketing.view"
            | "marketing.ads_groups_manage"
            | "marketing.ads_spend_manage"
            | "marketing.ads_import"
            | "marketing.ads_reprocess"
            | "marketing.ads_safety_manage"
            | "sales.view"
            | "sales.sync"
            | "sales.goals_manage"
            | "sales.goals_activity"
            | "sales.sop_manage"
            | "sales.sop_export"
            | "mcp.access"
            | "finance.manage"
            | "finance.categories_manage"
            | "finance.dre_manage"
            | "finance.boleto_parse"
            | "finance.marketplace_manage"
            | "finance.marketplace_confirm"
            | "finance.lisalog_manage"
            | "finance.lisalog_export"
    )
}

async fn validate_capability_ids(state: &AppState, ids: &[i32]) -> Result<Vec<i32>, ApiError> {
    let mut normalized = ids.to_vec();
    normalized.sort_unstable();
    normalized.dedup();
    if normalized.is_empty() {
        return Ok(normalized);
    }
    let rows = sqlx::query("SELECT id,key FROM access_capabilities WHERE id=ANY($1)")
        .bind(&normalized)
        .fetch_all(&state.db)
        .await
        .map_err(|_| db_error())?;
    let found: std::collections::HashSet<i32> =
        rows.iter().filter_map(|r| r.try_get("id").ok()).collect();
    let missing: Vec<i32> = normalized
        .iter()
        .copied()
        .filter(|id| !found.contains(id))
        .collect();
    if !missing.is_empty() {
        return Err(failure(
            StatusCode::BAD_REQUEST,
            format!("Capacidades inexistentes: {missing:?}"),
        ));
    }
    let planned: Vec<i32> = rows
        .into_iter()
        .filter_map(|r| {
            let id: i32 = r.try_get("id").ok()?;
            let key: String = r.try_get("key").ok()?;
            (!implemented_capability(&key)).then_some(id)
        })
        .collect();
    if !planned.is_empty() {
        return Err(failure(
            StatusCode::BAD_REQUEST,
            format!(
                "Estas capacidades ainda estão em planejamento e não podem ser atribuídas: {planned:?}"
            ),
        ));
    }
    Ok(normalized)
}

async fn record_mutation_audit(
    tx: &mut Transaction<'_, Postgres>,
    company_id: i64,
    actor_id: &str,
    event_type: &str,
    resource_type: &str,
    resource_id: i32,
    after: Value,
    subject_user_id: Option<&str>,
    reason: Option<&str>,
) -> Result<(), ApiError> {
    sqlx::query("INSERT INTO organization_audit_events(company_id,actor_user_id,subject_user_id,event_type,resource_type,resource_id,reason,after_state,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,now())")
        .bind(company_id).bind(actor_id).bind(subject_user_id).bind(event_type).bind(resource_type).bind(resource_id.to_string()).bind(reason).bind(after.to_string())
        .execute(&mut **tx).await.map_err(|_| db_error())?;
    let metadata = subject_user_id.map(|id| json!({"subject_user_id":id}));
    sqlx::query("INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,action,entity_type,entity_id,outcome,reason,changes_json,metadata_json,source_client,created_at) VALUES(now(),$1,'user',$2,$3,$4,$5,'success',$6,$7,$8,'web',now())")
        .bind(company_id).bind(actor_id).bind(format!("organization.{event_type}")).bind(resource_type).bind(resource_id.to_string()).bind(reason).bind(json!({"after":after}).to_string()).bind(metadata.map(|v|v.to_string()))
        .execute(&mut **tx).await.map_err(|_| db_error())?;
    Ok(())
}

fn db_error() -> ApiError {
    failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error")
}

fn naive(row: &PgRow, column: &str) -> Option<NaiveDateTime> {
    row.try_get::<Option<NaiveDateTime>, _>(column)
        .ok()
        .flatten()
}

fn timestamp(row: &PgRow, column: &str) -> Option<NaiveDateTime> {
    naive(row, column)
}

async fn overview(
    axum::extract::State(state): axum::extract::State<Arc<AppState>>,
    headers: axum::http::HeaderMap,
) -> Result<Json<Value>, ApiError> {
    let company_id = authorize(&state, &headers).await?;
    let (teams, functions, responsibilities) = tokio::try_join!(
        sqlx::query("SELECT id,company_id,team_id,user_id,membership_role,authority_level,is_active,starts_at,ends_at,created_at,updated_at FROM organization_team_memberships WHERE company_id=$1 AND is_active=TRUE ORDER BY created_at")
            .bind(company_id).fetch_all(&state.db),
        sqlx::query("SELECT id,company_id,user_id,function_id,is_primary,is_active,starts_at,ends_at,assigned_by,reason,created_at,updated_at FROM user_function_assignments WHERE company_id=$1 AND is_active=TRUE ORDER BY created_at")
            .bind(company_id).fetch_all(&state.db),
        sqlx::query("SELECT id,company_id,user_id,responsibility_id,assignment_kind,is_active,starts_at,ends_at,granted_by,reason,created_at,updated_at FROM user_responsibility_assignments WHERE company_id=$1 AND is_active=TRUE ORDER BY created_at")
            .bind(company_id).fetch_all(&state.db),
    )
    .map_err(|_| db_error())?;

    let team_memberships: Vec<Value> = teams.into_iter().map(|r| json!({
        "id": r.try_get::<i32,_>("id").unwrap_or_default(), "company_id": r.try_get::<i32,_>("company_id").unwrap_or_default(),
        "team_id": r.try_get::<i32,_>("team_id").unwrap_or_default(), "user_id": r.try_get::<String,_>("user_id").unwrap_or_default(),
        "membership_role": r.try_get::<String,_>("membership_role").unwrap_or_default(), "authority_level": r.try_get::<String,_>("authority_level").unwrap_or_else(|_| "execution".into()),
        "is_active": r.try_get::<bool,_>("is_active").unwrap_or(false), "starts_at": timestamp(&r,"starts_at"), "ends_at": timestamp(&r,"ends_at"),
        "created_at": naive(&r,"created_at"), "updated_at": naive(&r,"updated_at")
    })).collect();
    let function_assignments: Vec<Value> = functions.into_iter().map(|r| json!({
        "id": r.try_get::<i32,_>("id").unwrap_or_default(), "company_id": r.try_get::<i32,_>("company_id").unwrap_or_default(),
        "user_id": r.try_get::<String,_>("user_id").unwrap_or_default(), "function_id": r.try_get::<i32,_>("function_id").unwrap_or_default(),
        "is_primary": r.try_get::<bool,_>("is_primary").unwrap_or(false), "is_active": r.try_get::<bool,_>("is_active").unwrap_or(false),
        "starts_at": timestamp(&r,"starts_at"), "ends_at": timestamp(&r,"ends_at"), "assigned_by": r.try_get::<Option<String>,_>("assigned_by").ok().flatten(),
        "reason": r.try_get::<Option<String>,_>("reason").ok().flatten(), "created_at": naive(&r,"created_at"), "updated_at": naive(&r,"updated_at")
    })).collect();
    let responsibility_assignments: Vec<Value> = responsibilities.into_iter().map(|r| json!({
        "id": r.try_get::<i32,_>("id").unwrap_or_default(), "company_id": r.try_get::<i32,_>("company_id").unwrap_or_default(),
        "user_id": r.try_get::<String,_>("user_id").unwrap_or_default(), "responsibility_id": r.try_get::<i32,_>("responsibility_id").unwrap_or_default(),
        "assignment_kind": r.try_get::<String,_>("assignment_kind").unwrap_or_default(), "is_active": r.try_get::<bool,_>("is_active").unwrap_or(false),
        "starts_at": timestamp(&r,"starts_at"), "ends_at": timestamp(&r,"ends_at"), "granted_by": r.try_get::<Option<String>,_>("granted_by").ok().flatten(),
        "reason": r.try_get::<Option<String>,_>("reason").ok().flatten(), "created_at": naive(&r,"created_at"), "updated_at": naive(&r,"updated_at")
    })).collect();
    Ok(Json(
        json!({"team_memberships":team_memberships,"function_assignments":function_assignments,"responsibility_assignments":responsibility_assignments}),
    ))
}

async fn functions(
    axum::extract::State(state): axum::extract::State<Arc<AppState>>,
    headers: axum::http::HeaderMap,
) -> Result<Json<Vec<Value>>, ApiError> {
    let company_id = authorize(&state, &headers).await?;
    let rows = sqlx::query("SELECT id,company_id,slug,name,description,is_active,created_at,updated_at FROM organization_functions WHERE company_id=$1 ORDER BY name")
        .bind(company_id).fetch_all(&state.db).await.map_err(|_| db_error())?;
    Ok(Json(rows.into_iter().map(|r| json!({"id":r.try_get::<i32,_>("id").unwrap_or_default(),"company_id":r.try_get::<i32,_>("company_id").unwrap_or_default(),"slug":r.try_get::<String,_>("slug").unwrap_or_default(),"name":r.try_get::<String,_>("name").unwrap_or_default(),"description":r.try_get::<Option<String>,_>("description").ok().flatten(),"is_active":r.try_get::<bool,_>("is_active").unwrap_or(false),"created_at":naive(&r,"created_at"),"updated_at":naive(&r,"updated_at")})).collect()))
}

async fn user_functions(
    State(state): State<Arc<AppState>>,
    headers: axum::http::HeaderMap,
    Path(user_id): Path<String>,
) -> Result<Json<Vec<Value>>, ApiError> {
    let company_id = authorize(&state, &headers).await?;
    let in_company = sqlx::query_scalar::<_, i64>(
        "SELECT 1::bigint FROM user_companies WHERE company_id=$1 AND user_id=$2",
    )
    .bind(company_id)
    .bind(&user_id)
    .fetch_optional(&state.db)
    .await
    .map_err(|_| db_error())?;
    if in_company.is_none() {
        return Err(failure(
            StatusCode::NOT_FOUND,
            "Pessoa não encontrada nesta empresa.",
        ));
    }
    let rows = sqlx::query("SELECT id,company_id,user_id,function_id,is_primary,is_active,starts_at,ends_at,assigned_by,reason,created_at,updated_at FROM user_function_assignments WHERE company_id=$1 AND user_id=$2 AND is_active=TRUE ORDER BY is_primary DESC,created_at")
        .bind(company_id).bind(user_id).fetch_all(&state.db).await.map_err(|_| db_error())?;
    Ok(Json(rows.into_iter().map(|r| json!({
        "id":r.try_get::<i32,_>("id").unwrap_or_default(), "company_id":r.try_get::<i32,_>("company_id").unwrap_or_default(),
        "user_id":r.try_get::<String,_>("user_id").unwrap_or_default(), "function_id":r.try_get::<i32,_>("function_id").unwrap_or_default(),
        "is_primary":r.try_get::<bool,_>("is_primary").unwrap_or(false), "is_active":r.try_get::<bool,_>("is_active").unwrap_or(false),
        "starts_at":timestamp(&r,"starts_at"), "ends_at":timestamp(&r,"ends_at"), "assigned_by":r.try_get::<Option<String>,_>("assigned_by").ok().flatten(),
        "reason":r.try_get::<Option<String>,_>("reason").ok().flatten(), "created_at":naive(&r,"created_at"), "updated_at":naive(&r,"updated_at")
    })).collect()))
}

fn is_unique_violation(error: &sqlx::Error) -> bool {
    error
        .as_database_error()
        .and_then(|e| e.code())
        .is_some_and(|code| code == "23505")
}

async fn create_function(
    State(state): State<Arc<AppState>>,
    headers: axum::http::HeaderMap,
    Json(payload): Json<FunctionCreate>,
) -> Result<(StatusCode, Json<Value>), ApiError> {
    let (company_id, actor_id) = authorize_editor(&state, &headers).await?;
    validate_slug(&payload.slug)?;
    validate_name(&payload.name, 120)?;
    validate_description(payload.description.as_deref())?;
    let mut tx = state.db.begin().await.map_err(|_| db_error())?;
    let inserted = sqlx::query("INSERT INTO organization_functions(company_id,slug,name,description,is_active,created_at,updated_at) VALUES($1,$2,$3,$4,TRUE,now(),now()) RETURNING id,company_id,slug,name,description,is_active,created_at,updated_at")
        .bind(company_id).bind(&payload.slug).bind(payload.name.trim()).bind(&payload.description)
        .fetch_one(&mut *tx).await;
    let row = match inserted {
        Ok(row) => row,
        Err(error) => {
            let _ = tx.rollback().await;
            return if is_unique_violation(&error) {
                Err(failure(
                    StatusCode::CONFLICT,
                    "Já existe uma função com este identificador.",
                ))
            } else {
                Err(db_error())
            };
        }
    };
    let id: i32 = row.try_get("id").map_err(|_| db_error())?;
    let after = json!({"slug":payload.slug,"name":payload.name,"description":payload.description});
    record_mutation_audit(
        &mut tx,
        company_id,
        &actor_id,
        "organization_function_created",
        "organization_function",
        id,
        after,
        None,
        None,
    )
    .await?;
    tx.commit().await.map_err(|_| db_error())?;
    Ok((
        StatusCode::CREATED,
        Json(json!({
            "id":id,"company_id":company_id,"slug":row.try_get::<String,_>("slug").unwrap_or_default(),
            "name":row.try_get::<String,_>("name").unwrap_or_default(),"description":row.try_get::<Option<String>,_>("description").ok().flatten(),
            "is_active":true,"created_at":naive(&row,"created_at"),"updated_at":naive(&row,"updated_at")
        })),
    ))
}

async fn update_function(
    State(state): State<Arc<AppState>>,
    headers: axum::http::HeaderMap,
    Path(function_id): Path<i32>,
    Json(payload): Json<FunctionUpdate>,
) -> Result<Json<Value>, ApiError> {
    let (company_id, actor_id) = authorize_editor(&state, &headers).await?;
    if let Some(name) = &payload.name {
        validate_name(name, 120)?;
    }
    validate_description(payload.description.as_deref())?;
    let mut tx = state.db.begin().await.map_err(|_| db_error())?;
    let result = sqlx::query("UPDATE organization_functions SET name=COALESCE($3,name),description=COALESCE($4,description),is_active=COALESCE($5,is_active),updated_at=now() WHERE id=$1 AND company_id=$2 RETURNING id,company_id,slug,name,description,is_active,created_at,updated_at")
        .bind(function_id).bind(company_id).bind(payload.name.as_ref().map(|v| v.trim())).bind(&payload.description).bind(payload.is_active)
        .fetch_optional(&mut *tx).await.map_err(|_| db_error())?;
    let Some(row) = result else {
        let _ = tx.rollback().await;
        return Err(failure(StatusCode::NOT_FOUND, "Função não encontrada."));
    };
    let after = serde_json::to_value(&payload).map_err(|_| db_error())?;
    record_mutation_audit(
        &mut tx,
        company_id,
        &actor_id,
        "organization_function_updated",
        "organization_function",
        function_id,
        after,
        None,
        None,
    )
    .await?;
    tx.commit().await.map_err(|_| db_error())?;
    Ok(Json(json!({
        "id":function_id,"company_id":company_id,"slug":row.try_get::<String,_>("slug").unwrap_or_default(),
        "name":row.try_get::<String,_>("name").unwrap_or_default(),"description":row.try_get::<Option<String>,_>("description").ok().flatten(),
        "is_active":row.try_get::<bool,_>("is_active").unwrap_or(false),"created_at":naive(&row,"created_at"),"updated_at":naive(&row,"updated_at")
    })))
}

async fn create_role(
    State(state): State<Arc<AppState>>,
    headers: axum::http::HeaderMap,
    Json(payload): Json<RoleCreate>,
) -> Result<(StatusCode, Json<Value>), ApiError> {
    let (company_id, actor_id) = authorize_editor(&state, &headers).await?;
    validate_slug(&payload.slug)?;
    validate_name(&payload.name, 120)?;
    validate_description(payload.description.as_deref())?;
    validate_scope(&payload.default_scope)?;
    let capability_ids = validate_capability_ids(&state, &payload.capability_ids).await?;
    let mut tx = state.db.begin().await.map_err(|_| db_error())?;
    let inserted = sqlx::query("INSERT INTO access_roles(company_id,slug,name,description,default_scope,is_system,is_active,created_at,updated_at) VALUES($1,$2,$3,$4,$5,FALSE,TRUE,now(),now()) RETURNING id,company_id,slug,name,description,default_scope,is_system,is_active,created_at,updated_at")
        .bind(company_id).bind(&payload.slug).bind(payload.name.trim()).bind(&payload.description).bind(&payload.default_scope)
        .fetch_one(&mut *tx).await;
    let row = match inserted {
        Ok(row) => row,
        Err(error) => {
            let _ = tx.rollback().await;
            return if is_unique_violation(&error) {
                Err(failure(
                    StatusCode::CONFLICT,
                    "Já existe um papel com este identificador.",
                ))
            } else {
                Err(db_error())
            };
        }
    };
    let id: i32 = row.try_get("id").map_err(|_| db_error())?;
    if !capability_ids.is_empty() {
        sqlx::query("INSERT INTO access_role_capabilities(role_id,capability_id,created_at) SELECT $1, t.capability_id, timezone('UTC',now()) FROM unnest($2::integer[]) AS t(capability_id)")
            .bind(id)
            .bind(&capability_ids)
            .execute(&mut *tx)
            .await
            .map_err(|_| db_error())?;
    }
    let after = json!({"slug":payload.slug,"name":payload.name,"description":payload.description,"default_scope":payload.default_scope,"capability_ids":capability_ids});
    record_mutation_audit(
        &mut tx,
        company_id,
        &actor_id,
        "access_role_created",
        "access_role",
        id,
        after,
        None,
        None,
    )
    .await?;
    tx.commit().await.map_err(|_| db_error())?;
    Ok((
        StatusCode::CREATED,
        Json(json!({
            "id":id,"company_id":company_id,"slug":row.try_get::<String,_>("slug").unwrap_or_default(),"name":row.try_get::<String,_>("name").unwrap_or_default(),
            "description":row.try_get::<Option<String>,_>("description").ok().flatten(),"default_scope":row.try_get::<String,_>("default_scope").unwrap_or_default(),
            "is_system":false,"is_active":true,"capability_ids":capability_ids,"created_at":naive(&row,"created_at"),"updated_at":naive(&row,"updated_at")
        })),
    ))
}

async fn update_role(
    State(state): State<Arc<AppState>>,
    headers: axum::http::HeaderMap,
    Path(role_id): Path<i32>,
    Json(payload): Json<RoleUpdate>,
) -> Result<Json<Value>, ApiError> {
    let (company_id, actor_id) = authorize_editor(&state, &headers).await?;
    if let Some(name) = &payload.name {
        validate_name(name, 120)?;
    }
    if let Some(scope) = &payload.default_scope {
        validate_scope(scope)?;
    }
    validate_description(payload.description.as_deref())?;
    let mut tx = state.db.begin().await.map_err(|_| db_error())?;
    let existing =
        sqlx::query("SELECT is_system FROM access_roles WHERE id=$1 AND company_id=$2 FOR UPDATE")
            .bind(role_id)
            .bind(company_id)
            .fetch_optional(&mut *tx)
            .await
            .map_err(|_| db_error())?;
    let Some(existing) = existing else {
        let _ = tx.rollback().await;
        return Err(failure(StatusCode::NOT_FOUND, "Papel não encontrado."));
    };
    if existing.try_get::<bool, _>("is_system").unwrap_or(false) {
        let _ = tx.rollback().await;
        return Err(failure(
            StatusCode::FORBIDDEN,
            "Papéis do sistema não podem ser editados.",
        ));
    }
    let capability_ids = match &payload.capability_ids {
        Some(ids) => Some(validate_capability_ids(&state, ids).await?),
        None => None,
    };
    if let Some(ids) = &capability_ids {
        sqlx::query("DELETE FROM access_role_capabilities WHERE role_id=$1")
            .bind(role_id)
            .execute(&mut *tx)
            .await
            .map_err(|_| db_error())?;
        if !ids.is_empty() {
            sqlx::query("INSERT INTO access_role_capabilities(role_id,capability_id,created_at) SELECT $1, t.capability_id, timezone('UTC',now()) FROM unnest($2::integer[]) AS t(capability_id)")
                .bind(role_id)
                .bind(ids)
                .execute(&mut *tx)
                .await
                .map_err(|_| db_error())?;
        }
    }
    let row = sqlx::query("UPDATE access_roles SET name=COALESCE($3,name),description=COALESCE($4,description),default_scope=COALESCE($5,default_scope),is_active=COALESCE($6,is_active),updated_at=now() WHERE id=$1 AND company_id=$2 RETURNING id,company_id,slug,name,description,default_scope,is_system,is_active,created_at,updated_at")
        .bind(role_id).bind(company_id).bind(payload.name.as_ref().map(|v|v.trim())).bind(&payload.description).bind(&payload.default_scope).bind(payload.is_active)
        .fetch_one(&mut *tx).await.map_err(|_| db_error())?;
    let after = serde_json::to_value(&payload).map_err(|_| db_error())?;
    record_mutation_audit(
        &mut tx,
        company_id,
        &actor_id,
        "access_role_updated",
        "access_role",
        role_id,
        after,
        None,
        None,
    )
    .await?;
    tx.commit().await.map_err(|_| db_error())?;
    let ids = sqlx::query_scalar::<_, i32>("SELECT capability_id FROM access_role_capabilities WHERE role_id=$1 ORDER BY capability_id").bind(role_id).fetch_all(&state.db).await.map_err(|_| db_error())?;
    Ok(Json(json!({
        "id":role_id,"company_id":company_id,"slug":row.try_get::<String,_>("slug").unwrap_or_default(),"name":row.try_get::<String,_>("name").unwrap_or_default(),
        "description":row.try_get::<Option<String>,_>("description").ok().flatten(),"default_scope":row.try_get::<String,_>("default_scope").unwrap_or_default(),
        "is_system":row.try_get::<bool,_>("is_system").unwrap_or(false),"is_active":row.try_get::<bool,_>("is_active").unwrap_or(false),"capability_ids":ids,
        "created_at":naive(&row,"created_at"),"updated_at":naive(&row,"updated_at")
    })))
}

async fn capabilities(
    axum::extract::State(state): axum::extract::State<Arc<AppState>>,
    headers: axum::http::HeaderMap,
) -> Result<Json<Vec<Value>>, ApiError> {
    authorize(&state, &headers).await?;
    let rows = sqlx::query("SELECT id,key,resource,action,description,is_sensitive FROM access_capabilities ORDER BY resource,action")
        .fetch_all(&state.db).await.map_err(|_| db_error())?;
    Ok(Json(rows.into_iter().map(|r| {
        let key = r.try_get::<String,_>("key").unwrap_or_default();
        let implemented = matches!(key.as_str(),
            "tasks.create" | "tasks.edit" | "tasks.assign" | "tasks.approve" |
            "tasks.boards_manage" | "tasks.columns_manage" | "tasks.tags_manage" |
            "tasks.calendar_manage" | "procurement.taxes_manage" | "procurement.orders_manage" |
            "procurement.operations_manage" | "procurement.documents_manage" | "procurement.notes_manage" |
            "procurement.factories_manage" | "procurement.catalog_manage" | "procurement.simulate" |
            "procurement.sync_sop" | "procurement.labels_export" | "procurement.reports_export" |
            "reports.export" | "inventory.update" | "inventory.view" | "inventory.manage_visibility" |
            "inventory.groups_manage" | "inventory.sync" | "operations.view" | "operations.manage" |
            "rma.manage" | "marketing.view" | "marketing.ads_groups_manage" | "marketing.ads_spend_manage" |
            "marketing.ads_import" | "marketing.ads_reprocess" | "marketing.ads_safety_manage" |
            "sales.view" | "sales.sync" | "sales.goals_manage" | "sales.goals_activity" |
            "sales.sop_manage" | "sales.sop_export" | "mcp.access" | "finance.manage" |
            "finance.categories_manage" | "finance.dre_manage" | "finance.boleto_parse" |
            "finance.marketplace_manage" | "finance.marketplace_confirm" | "finance.lisalog_manage" |
            "finance.lisalog_export");
        json!({"id":r.try_get::<i32,_>("id").unwrap_or_default(),"key":key,"resource":r.try_get::<String,_>("resource").unwrap_or_default(),"action":r.try_get::<String,_>("action").unwrap_or_default(),"description":r.try_get::<Option<String>,_>("description").ok().flatten(),"is_sensitive":r.try_get::<bool,_>("is_sensitive").unwrap_or(false),"implemented":implemented})
    }).collect()))
}

async fn roles(
    axum::extract::State(state): axum::extract::State<Arc<AppState>>,
    headers: axum::http::HeaderMap,
) -> Result<Json<Vec<Value>>, ApiError> {
    let company_id = authorize(&state, &headers).await?;
    let rows = sqlx::query("SELECT r.id,r.company_id,r.slug,r.name,r.description,r.default_scope,r.is_system,r.is_active,r.created_at,r.updated_at,COALESCE(array_agg(rc.capability_id ORDER BY rc.capability_id) FILTER (WHERE rc.capability_id IS NOT NULL),'{}') AS capability_ids FROM access_roles r LEFT JOIN access_role_capabilities rc ON rc.role_id=r.id WHERE r.company_id=$1 GROUP BY r.id ORDER BY r.name")
        .bind(company_id).fetch_all(&state.db).await.map_err(|_| db_error())?;
    Ok(Json(rows.into_iter().map(|r| json!({"id":r.try_get::<i32,_>("id").unwrap_or_default(),"company_id":r.try_get::<i32,_>("company_id").unwrap_or_default(),"slug":r.try_get::<String,_>("slug").unwrap_or_default(),"name":r.try_get::<String,_>("name").unwrap_or_default(),"description":r.try_get::<Option<String>,_>("description").ok().flatten(),"default_scope":r.try_get::<String,_>("default_scope").unwrap_or_default(),"is_system":r.try_get::<bool,_>("is_system").unwrap_or(false),"is_active":r.try_get::<bool,_>("is_active").unwrap_or(false),"capability_ids":r.try_get::<Vec<i32>,_>("capability_ids").unwrap_or_default(),"created_at":naive(&r,"created_at"),"updated_at":naive(&r,"updated_at")})).collect()))
}

async fn responsibilities(
    axum::extract::State(state): axum::extract::State<Arc<AppState>>,
    headers: axum::http::HeaderMap,
) -> Result<Json<Vec<Value>>, ApiError> {
    let company_id = authorize(&state, &headers).await?;
    let rows = sqlx::query("SELECT r.id,r.company_id,r.function_id,r.team_id,r.slug,r.name,r.description,r.default_scope,r.is_sensitive,r.is_active,r.created_at,r.updated_at,COALESCE(array_agg(rc.capability_id ORDER BY rc.capability_id) FILTER (WHERE rc.capability_id IS NOT NULL),'{}') AS capability_ids FROM operational_responsibilities r LEFT JOIN responsibility_capabilities rc ON rc.responsibility_id=r.id WHERE r.company_id=$1 GROUP BY r.id ORDER BY r.name")
        .bind(company_id).fetch_all(&state.db).await.map_err(|_| db_error())?;
    Ok(Json(rows.into_iter().map(|r| json!({"id":r.try_get::<i32,_>("id").unwrap_or_default(),"company_id":r.try_get::<i32,_>("company_id").unwrap_or_default(),"function_id":r.try_get::<Option<i32>,_>("function_id").ok().flatten(),"team_id":r.try_get::<Option<i32>,_>("team_id").ok().flatten(),"slug":r.try_get::<String,_>("slug").unwrap_or_default(),"name":r.try_get::<String,_>("name").unwrap_or_default(),"description":r.try_get::<Option<String>,_>("description").ok().flatten(),"default_scope":r.try_get::<String,_>("default_scope").unwrap_or_default(),"is_sensitive":r.try_get::<bool,_>("is_sensitive").unwrap_or(false),"is_active":r.try_get::<bool,_>("is_active").unwrap_or(false),"capability_ids":r.try_get::<Vec<i32>,_>("capability_ids").unwrap_or_default(),"created_at":naive(&r,"created_at"),"updated_at":naive(&r,"updated_at")})).collect()))
}

async fn create_responsibility(
    State(state): State<Arc<AppState>>,
    headers: axum::http::HeaderMap,
    Json(payload): Json<ResponsibilityCreate>,
) -> Result<(StatusCode, Json<Value>), ApiError> {
    let (company_id, actor_id) = authorize_editor(&state, &headers).await?;
    validate_slug_with_max(&payload.slug, 100)?;
    validate_name(&payload.name, 160)?;
    validate_description(payload.description.as_deref())?;
    validate_scope(&payload.default_scope)?;
    if payload.default_scope == "team" && payload.team_id.is_none() {
        return Err(failure(StatusCode::UNPROCESSABLE_ENTITY, "Invalid request"));
    }
    validate_responsibility_references(&state, company_id, payload.function_id, payload.team_id)
        .await?;
    let capability_ids = validate_capability_ids(&state, &payload.capability_ids).await?;

    let mut tx = state.db.begin().await.map_err(|_| db_error())?;
    let inserted = sqlx::query("INSERT INTO operational_responsibilities(company_id,function_id,team_id,slug,name,description,default_scope,is_sensitive,is_active,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,TRUE,now(),now()) RETURNING id,company_id,function_id,team_id,slug,name,description,default_scope,is_sensitive,is_active,created_at,updated_at")
        .bind(company_id).bind(payload.function_id).bind(payload.team_id).bind(&payload.slug)
        .bind(payload.name.trim()).bind(&payload.description).bind(&payload.default_scope).bind(payload.is_sensitive)
        .fetch_one(&mut *tx).await;
    let row = match inserted {
        Ok(row) => row,
        Err(error) => {
            let _ = tx.rollback().await;
            return if is_unique_violation(&error) {
                Err(failure(
                    StatusCode::CONFLICT,
                    "Já existe uma responsabilidade com este identificador.",
                ))
            } else {
                Err(db_error())
            };
        }
    };
    let id: i32 = row.try_get("id").map_err(|_| db_error())?;
    if !capability_ids.is_empty() {
        sqlx::query("INSERT INTO responsibility_capabilities(responsibility_id,capability_id,created_at) SELECT $1, t.capability_id, now() FROM unnest($2::integer[]) AS t(capability_id)")
            .bind(id).bind(&capability_ids).execute(&mut *tx).await.map_err(|_| db_error())?;
    }
    let after = json!({"slug":payload.slug,"name":payload.name,"description":payload.description,
        "function_id":payload.function_id,"team_id":payload.team_id,"default_scope":payload.default_scope,
        "is_sensitive":payload.is_sensitive,"capability_ids":capability_ids});
    record_mutation_audit(
        &mut tx,
        company_id,
        &actor_id,
        "operational_responsibility_created",
        "operational_responsibility",
        id,
        after,
        None,
        None,
    )
    .await?;
    tx.commit().await.map_err(|_| db_error())?;
    Ok((
        StatusCode::CREATED,
        Json(responsibility_value(&row, capability_ids)),
    ))
}

async fn update_responsibility(
    State(state): State<Arc<AppState>>,
    headers: axum::http::HeaderMap,
    Path(responsibility_id): Path<i32>,
    Json(payload): Json<ResponsibilityUpdate>,
) -> Result<Json<Value>, ApiError> {
    let (company_id, actor_id) = authorize_editor(&state, &headers).await?;
    if let Some(name) = &payload.name {
        validate_name(name, 160)?;
    }
    validate_description(payload.description.as_deref())?;
    if let Some(scope) = &payload.default_scope {
        validate_scope(scope)?;
        if scope == "team" && payload.team_id.is_none() {
            return Err(failure(StatusCode::UNPROCESSABLE_ENTITY, "Invalid request"));
        }
    }
    validate_responsibility_references(&state, company_id, payload.function_id, payload.team_id)
        .await?;
    let capability_ids = match &payload.capability_ids {
        Some(ids) => Some(validate_capability_ids(&state, ids).await?),
        None => None,
    };
    let mut tx = state.db.begin().await.map_err(|_| db_error())?;
    let exists = sqlx::query_scalar::<_, i64>(
        "SELECT 1::bigint FROM operational_responsibilities WHERE id=$1 AND company_id=$2 FOR UPDATE",
    ).bind(responsibility_id).bind(company_id).fetch_optional(&mut *tx).await.map_err(|_| db_error())?;
    if exists.is_none() {
        let _ = tx.rollback().await;
        return Err(failure(
            StatusCode::NOT_FOUND,
            "Responsabilidade não encontrada.",
        ));
    }
    if let Some(ids) = &capability_ids {
        sqlx::query("DELETE FROM responsibility_capabilities WHERE responsibility_id=$1")
            .bind(responsibility_id)
            .execute(&mut *tx)
            .await
            .map_err(|_| db_error())?;
        if !ids.is_empty() {
            sqlx::query("INSERT INTO responsibility_capabilities(responsibility_id,capability_id,created_at) SELECT $1, t.capability_id, now() FROM unnest($2::integer[]) AS t(capability_id)")
                .bind(responsibility_id).bind(ids).execute(&mut *tx).await.map_err(|_| db_error())?;
        }
    }
    let row = sqlx::query("UPDATE operational_responsibilities SET name=COALESCE($3,name),description=COALESCE($4,description),function_id=COALESCE($5,function_id),team_id=COALESCE($6,team_id),default_scope=COALESCE($7,default_scope),is_sensitive=COALESCE($8,is_sensitive),is_active=COALESCE($9,is_active),updated_at=now() WHERE id=$1 AND company_id=$2 RETURNING id,company_id,function_id,team_id,slug,name,description,default_scope,is_sensitive,is_active,created_at,updated_at")
        .bind(responsibility_id).bind(company_id).bind(payload.name.as_ref().map(|v|v.trim())).bind(&payload.description)
        .bind(payload.function_id).bind(payload.team_id).bind(&payload.default_scope).bind(payload.is_sensitive).bind(payload.is_active)
        .fetch_one(&mut *tx).await.map_err(|_| db_error())?;
    let after = serde_json::to_value(&payload).map_err(|_| db_error())?;
    record_mutation_audit(
        &mut tx,
        company_id,
        &actor_id,
        "operational_responsibility_updated",
        "operational_responsibility",
        responsibility_id,
        after,
        None,
        None,
    )
    .await?;
    tx.commit().await.map_err(|_| db_error())?;
    let ids = if let Some(ids) = capability_ids {
        ids
    } else {
        sqlx::query_scalar::<_, i32>("SELECT capability_id FROM responsibility_capabilities WHERE responsibility_id=$1 ORDER BY capability_id")
            .bind(responsibility_id).fetch_all(&state.db).await.map_err(|_| db_error())?
    };
    Ok(Json(responsibility_value(&row, ids)))
}

async fn assign_user_function(
    State(state): State<Arc<AppState>>,
    headers: axum::http::HeaderMap,
    Path(user_id): Path<String>,
    Json(payload): Json<FunctionAssignmentCreate>,
) -> Result<(StatusCode, Json<Value>), ApiError> {
    let (company_id, actor_id) = authorize_editor(&state, &headers).await?;
    if user_id.is_empty()
        || user_id.len() > 64
        || payload
            .reason
            .as_ref()
            .is_some_and(|v| v.chars().count() > 500)
        || !valid_assignment_window(payload.starts_at, payload.ends_at)
    {
        return Err(failure(StatusCode::UNPROCESSABLE_ENTITY, "Invalid request"));
    }
    let mut tx = state.db.begin().await.map_err(|_| db_error())?;
    let member = sqlx::query_scalar::<_, String>(
        "SELECT user_id FROM user_companies WHERE company_id=$1 AND user_id=$2 FOR UPDATE",
    )
    .bind(company_id)
    .bind(&user_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| db_error())?;
    if member.is_none() {
        let _ = tx.rollback().await;
        return Err(failure(
            StatusCode::NOT_FOUND,
            "Pessoa não encontrada nesta empresa.",
        ));
    }
    let function = sqlx::query_scalar::<_, i64>("SELECT 1::bigint FROM organization_functions WHERE id=$1 AND company_id=$2 AND is_active=TRUE")
        .bind(payload.function_id).bind(company_id).fetch_optional(&mut *tx).await.map_err(|_| db_error())?;
    if function.is_none() {
        let _ = tx.rollback().await;
        return Err(failure(
            StatusCode::NOT_FOUND,
            "Função não encontrada nesta empresa.",
        ));
    }
    if payload.is_primary {
        sqlx::query("UPDATE user_function_assignments SET is_primary=FALSE,updated_at=now() WHERE company_id=$1 AND user_id=$2 AND is_active=TRUE")
            .bind(company_id).bind(&user_id).execute(&mut *tx).await.map_err(|_| db_error())?;
    }
    let inserted = sqlx::query("INSERT INTO user_function_assignments(company_id,user_id,function_id,is_primary,is_active,starts_at,ends_at,assigned_by,reason,created_at,updated_at) VALUES($1,$2,$3,$4,TRUE,$5,$6,$7,$8,now(),now()) RETURNING id,company_id,user_id,function_id,is_primary,is_active,starts_at,ends_at,assigned_by,reason,created_at,updated_at")
        .bind(company_id).bind(&user_id).bind(payload.function_id).bind(payload.is_primary)
        .bind(payload.starts_at.map(|v|v.naive_utc())).bind(payload.ends_at.map(|v|v.naive_utc())).bind(&actor_id).bind(&payload.reason)
        .fetch_one(&mut *tx).await;
    let row = match inserted {
        Ok(row) => row,
        Err(error) => {
            let _ = tx.rollback().await;
            return if is_unique_violation(&error) {
                Err(failure(
                    StatusCode::CONFLICT,
                    "Esta função já está atribuída a esta pessoa.",
                ))
            } else {
                Err(db_error())
            };
        }
    };
    let id: i32 = row.try_get("id").map_err(|_| db_error())?;
    let after = serde_json::to_value(&payload).map_err(|_| db_error())?;
    record_mutation_audit(
        &mut tx,
        company_id,
        &actor_id,
        "professional_function_assigned",
        "user_function_assignment",
        id,
        after,
        Some(&user_id),
        payload.reason.as_deref(),
    )
    .await?;
    tx.commit().await.map_err(|_| db_error())?;
    Ok((
        StatusCode::CREATED,
        Json(json!({
            "id":id,"company_id":company_id,"user_id":user_id,"function_id":payload.function_id,
            "is_primary":payload.is_primary,"is_active":true,"starts_at":payload.starts_at.map(|v|v.naive_utc()),
            "ends_at":payload.ends_at.map(|v|v.naive_utc()),"assigned_by":actor_id,"reason":payload.reason,
            "created_at":naive(&row,"created_at"),"updated_at":naive(&row,"updated_at")
        })),
    ))
}

async fn assign_responsibility(
    State(state): State<Arc<AppState>>,
    headers: axum::http::HeaderMap,
    Path(user_id): Path<String>,
    Json(payload): Json<ResponsibilityAssignmentCreate>,
) -> Result<(StatusCode, Json<Value>), ApiError> {
    let (company_id, actor_id) = authorize_editor(&state, &headers).await?;
    if user_id.is_empty()
        || user_id.len() > 64
        || payload
            .reason
            .as_ref()
            .is_some_and(|v| v.chars().count() > 500)
        || !valid_assignment_kind(&payload.assignment_kind, payload.starts_at, payload.ends_at)
    {
        return Err(failure(StatusCode::UNPROCESSABLE_ENTITY, "Invalid request"));
    }
    let mut tx = state.db.begin().await.map_err(|_| db_error())?;
    let member = sqlx::query_scalar::<_, String>(
        "SELECT user_id FROM user_companies WHERE company_id=$1 AND user_id=$2 FOR UPDATE",
    )
    .bind(company_id)
    .bind(&user_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| db_error())?;
    if member.is_none() {
        let _ = tx.rollback().await;
        return Err(failure(
            StatusCode::NOT_FOUND,
            "Pessoa não encontrada nesta empresa.",
        ));
    }
    let responsibility = sqlx::query_scalar::<_, i64>("SELECT 1::bigint FROM operational_responsibilities WHERE id=$1 AND company_id=$2 AND is_active=TRUE")
        .bind(payload.responsibility_id).bind(company_id).fetch_optional(&mut *tx).await.map_err(|_| db_error())?;
    if responsibility.is_none() {
        let _ = tx.rollback().await;
        return Err(failure(
            StatusCode::NOT_FOUND,
            "Responsabilidade não encontrada nesta empresa.",
        ));
    }
    let existing = sqlx::query("SELECT id FROM user_responsibility_assignments WHERE company_id=$1 AND user_id=$2 AND responsibility_id=$3 AND assignment_kind=$4 AND is_active=TRUE ORDER BY id LIMIT 1")
        .bind(company_id).bind(&user_id).bind(payload.responsibility_id).bind(&payload.assignment_kind)
        .fetch_optional(&mut *tx).await.map_err(|_| db_error())?;
    if let Some(existing) = existing {
        let id: i32 = existing.try_get("id").map_err(|_| db_error())?;
        tx.commit().await.map_err(|_| db_error())?;
        return Ok((
            StatusCode::CREATED,
            Json(json!({"id":id,"user_id":user_id,"responsibility_id":payload.responsibility_id})),
        ));
    }
    let inserted = sqlx::query("INSERT INTO user_responsibility_assignments(company_id,user_id,responsibility_id,assignment_kind,is_active,starts_at,ends_at,granted_by,reason,created_at,updated_at) VALUES($1,$2,$3,$4,TRUE,$5,$6,$7,$8,now(),now()) RETURNING id")
        .bind(company_id).bind(&user_id).bind(payload.responsibility_id).bind(&payload.assignment_kind)
        .bind(payload.starts_at.map(|v|v.naive_utc())).bind(payload.ends_at.map(|v|v.naive_utc())).bind(&actor_id).bind(&payload.reason)
        .fetch_one(&mut *tx).await.map_err(|_| db_error())?;
    let id: i32 = inserted.try_get("id").map_err(|_| db_error())?;
    let after = serde_json::to_value(&payload).map_err(|_| db_error())?;
    sqlx::query("INSERT INTO organization_audit_events(company_id,actor_user_id,subject_user_id,event_type,resource_type,resource_id,reason,after_state,created_at) VALUES($1,$2,$3,'responsibility_assigned','responsibility_assignment',$4,$5,$6,now())")
        .bind(company_id).bind(&actor_id).bind(&user_id).bind(id.to_string()).bind(&payload.reason).bind(after.to_string())
        .execute(&mut *tx).await.map_err(|_| db_error())?;
    sqlx::query("INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,action,entity_type,entity_id,outcome,reason,changes_json,metadata_json,source_client,created_at) VALUES(now(),$1,'user',$2,'responsibility_assigned','responsibility_assignment',$3,'success',$4,$5,$6,'web',now())")
        .bind(company_id).bind(&actor_id).bind(id.to_string()).bind(&payload.reason)
        .bind(json!({"after":after}).to_string()).bind(json!({"subject_user_id":user_id}).to_string())
        .execute(&mut *tx).await.map_err(|_| db_error())?;
    tx.commit().await.map_err(|_| db_error())?;
    Ok((
        StatusCode::CREATED,
        Json(json!({"id":id,"user_id":user_id,"responsibility_id":payload.responsibility_id})),
    ))
}
