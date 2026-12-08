//! Organization admin company provisioning and legacy member deletion routes.

use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    routing::{delete, post},
    Json, Router,
};
use chrono::NaiveDateTime;
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::{Postgres, Row, Transaction};
use std::sync::Arc;

use crate::{authenticate, is_explicit_superuser_email, AppState};

use super::{failure, require_company_admin, selected_company, user_id_for_subject};

type ApiError = (StatusCode, Json<Value>);

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/members/:user_id", delete(delete_member))
        .route("/api/v1/admin/companies/", post(create_company))
        .route(
            "/api/v1/admin/companies/:company_id/users",
            post(assign_user_to_company),
        )
}

#[derive(Deserialize)]
struct CompanyCreate {
    #[serde(default)]
    slug: Option<String>,
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    trading_name: Option<String>,
    #[serde(default)]
    erp_server: Option<String>,
    #[serde(default)]
    erp_database: Option<String>,
    #[serde(default)]
    erp_user: Option<String>,
    #[serde(default)]
    erp_password: Option<String>,
    #[serde(default)]
    erp_driver: Option<String>,
}

#[derive(Deserialize)]
struct AssignUserPayload {
    user_id: String,
    #[serde(default)]
    role: Option<String>,
}

async fn actor_identity(
    state: &AppState,
    headers: &HeaderMap,
) -> Result<(String, Option<String>, Option<String>), ApiError> {
    let subject = authenticate(headers, state).await.map_err(|_| {
        failure(
            StatusCode::UNAUTHORIZED,
            "authentication required or invalid",
        )
    })?;
    let actor_id = user_id_for_subject(state, &subject).await?;
    let row = sqlx::query(r#"SELECT email, name FROM "user" WHERE id=$1"#)
        .bind(&actor_id)
        .fetch_optional(&state.db)
        .await
        .map_err(|_| db_error())?;
    let email = row
        .as_ref()
        .and_then(|r| r.try_get::<Option<String>, _>("email").ok())
        .flatten();
    let name = row
        .as_ref()
        .and_then(|r| r.try_get::<Option<String>, _>("name").ok())
        .flatten();
    Ok((actor_id, email, name))
}

async fn require_superuser(
    state: &AppState,
    headers: &HeaderMap,
) -> Result<(String, Option<String>), ApiError> {
    let (actor_id, actor_email, actor_name) = actor_identity(state, headers).await?;
    if !is_explicit_superuser_email(actor_email.as_deref()) {
        return Err(failure(
            StatusCode::FORBIDDEN,
            "Acesso restrito a superusuários.",
        ));
    }
    if let Some(slug) = headers
        .get("x-company-slug")
        .and_then(|value| value.to_str().ok())
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        let active = sqlx::query_scalar::<_, bool>(
            "SELECT EXISTS(SELECT 1 FROM companies WHERE slug=$1 AND is_active=TRUE)",
        )
        .bind(slug)
        .fetch_one(&state.db)
        .await
        .map_err(|_| db_error())?;
        if !active {
            return Err(failure(StatusCode::FORBIDDEN, "company access denied"));
        }
    }
    Ok((actor_id, actor_name))
}

async fn delete_member(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(user_id): Path<String>,
) -> Result<Json<Value>, ApiError> {
    let company_id = selected_company(&headers, &state).await?;
    let (actor_id, actor_email, actor_name) = actor_identity(&state, &headers).await?;
    if !is_explicit_superuser_email(actor_email.as_deref()) {
        require_company_admin(&state, company_id, &actor_id).await?;
    }
    if user_id == "user_2sZ9R09B3tq3HhT9sUa3lC22xXx" {
        return Err(failure(
            StatusCode::FORBIDDEN,
            "The root administrator cannot be deleted.",
        ));
    }

    let mut tx = state.db.begin().await.map_err(|_| db_error())?;
    let target = sqlx::query(
        r#"
        SELECT u.id, u.email, u.name,
          (EXISTS(SELECT 1 FROM user_companies uc WHERE uc.company_id=$2 AND uc.user_id=u.id)
           OR EXISTS(SELECT 1 FROM team_members tm JOIN team_companies tc ON tc.team_id=tm.team_id
                     WHERE tc.company_id=$2 AND tm.user_id=u.id)) AS in_company
        FROM "user" u WHERE u.id=$1 FOR UPDATE
    "#,
    )
    .bind(&user_id)
    .bind(company_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| db_error())?
    .ok_or_else(|| failure(StatusCode::NOT_FOUND, "Membro não encontrado"))?;

    let in_company: bool = target.try_get("in_company").map_err(|_| db_error())?;
    if !in_company {
        return Err(failure(StatusCode::NOT_FOUND, "Membro não encontrado"));
    }

    let target_email: Option<String> = target.try_get("email").map_err(|_| db_error())?;
    let target_name: Option<String> = target.try_get("name").map_err(|_| db_error())?;
    if is_explicit_superuser_email(target_email.as_deref())
        && !is_explicit_superuser_email(actor_email.as_deref())
    {
        return Err(failure(
            StatusCode::FORBIDDEN,
            "Apenas superusuários podem remover este usuário.",
        ));
    }

    sqlx::query("DELETE FROM user_companies WHERE user_id=$1 AND company_id=$2")
        .bind(&user_id)
        .bind(company_id)
        .execute(&mut *tx)
        .await
        .map_err(|_| db_error())?;

    sqlx::query(
        "DELETE FROM team_members WHERE user_id=$1 AND team_id IN (SELECT team_id FROM team_companies WHERE company_id=$2)",
    )
    .bind(&user_id)
    .bind(company_id)
    .execute(&mut *tx)
    .await
    .map_err(|_| db_error())?;

    let remaining: bool = sqlx::query_scalar(
        r#"
        SELECT EXISTS(SELECT 1 FROM user_companies WHERE user_id=$1)
            OR EXISTS(SELECT 1 FROM team_members tm JOIN team_companies tc ON tc.team_id=tm.team_id WHERE tm.user_id=$1)
    "#,
    )
    .bind(&user_id)
    .fetch_one(&mut *tx)
    .await
    .map_err(|_| db_error())?;

    if !remaining {
        sqlx::query("DELETE FROM team_members WHERE user_id=$1")
            .bind(&user_id)
            .execute(&mut *tx)
            .await
            .map_err(|_| db_error())?;
        sqlx::query(r#"DELETE FROM "account" WHERE "userId"=$1"#)
            .bind(&user_id)
            .execute(&mut *tx)
            .await
            .map_err(|_| db_error())?;
        sqlx::query(r#"DELETE FROM "user" WHERE id=$1"#)
            .bind(&user_id)
            .execute(&mut *tx)
            .await
            .map_err(|_| db_error())?;
    }

    write_audit(
        &mut tx,
        &headers,
        company_id,
        &actor_id,
        actor_name.as_deref(),
        "member.deleted",
        "member",
        &user_id,
        target_email.as_deref(),
        json!({"email": target_email, "name": target_name}),
        json!({"route": "legacy_members"}),
    )
    .await?;

    tx.commit().await.map_err(|_| db_error())?;
    Ok(Json(json!({"message": "Member deleted"})))
}

async fn create_company(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<CompanyCreate>,
) -> Result<Json<Value>, ApiError> {
    let (actor_id, actor_name) = require_superuser(&state, &headers).await?;
    let slug = payload
        .slug
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| failure(StatusCode::BAD_REQUEST, "Slug é obrigatório"))?;
    let name = payload
        .name
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| failure(StatusCode::BAD_REQUEST, "Nome é obrigatório"))?;
    let trading_name = payload
        .trading_name
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty());
    let erp_server = payload.erp_server.as_deref().unwrap_or("");
    let erp_database = payload.erp_database.as_deref().unwrap_or("");
    let erp_user = payload.erp_user.as_deref().unwrap_or("");
    let erp_password = payload.erp_password.as_deref().unwrap_or("");
    let erp_driver = payload
        .erp_driver
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .unwrap_or("ODBC Driver 17 for SQL Server");
    let schema_name = format!("company_{slug}");

    let mut tx = state.db.begin().await.map_err(|_| db_error())?;
    sqlx::query("SELECT pg_advisory_xact_lock(hashtextextended(lower($1),0))")
        .bind(slug)
        .execute(&mut *tx)
        .await
        .map_err(|_| db_error())?;

    let existing = sqlx::query_scalar::<_, bool>(
        "SELECT EXISTS(SELECT 1 FROM companies WHERE lower(slug)=lower($1))",
    )
    .bind(slug)
    .fetch_one(&mut *tx)
    .await
    .map_err(|_| db_error())?;
    if existing {
        return Err(failure(
            StatusCode::CONFLICT,
            "Empresa com este slug já existe",
        ));
    }

    let row = sqlx::query(
        r#"
        INSERT INTO companies (
            slug, name, trading_name, erp_server, erp_database, erp_user, erp_password,
            erp_driver, schema_name, is_active, created_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, TRUE, now())
        RETURNING id, slug, name, trading_name, erp_server, erp_database, erp_user,
                  erp_driver, schema_name, is_active, created_at
    "#,
    )
    .bind(slug)
    .bind(name)
    .bind(trading_name)
    .bind(erp_server)
    .bind(erp_database)
    .bind(erp_user)
    .bind(erp_password)
    .bind(erp_driver)
    .bind(&schema_name)
    .fetch_one(&mut *tx)
    .await
    .map_err(|error| unique_or_db(error, "Empresa com este slug já existe"))?;

    let new_company_id: i32 = row.try_get("id").map_err(|_| db_error())?;
    let erp_credentials_present = !erp_server.is_empty()
        || !erp_database.is_empty()
        || !erp_user.is_empty()
        || !erp_password.is_empty();

    write_audit(
        &mut tx,
        &headers,
        i64::from(new_company_id),
        &actor_id,
        actor_name.as_deref(),
        "organization.company_created",
        "company",
        &new_company_id.to_string(),
        Some(slug),
        json!({
            "slug": slug,
            "name": name,
            "trading_name": trading_name,
            "schema_name": &schema_name,
            "erp_credentials_present": erp_credentials_present,
        }),
        json!({"route": "admin_companies", "schema_creation": "requested"}),
    )
    .await?;

    tx.commit().await.map_err(|_| db_error())?;

    if is_valid_pg_ident(&schema_name) {
        let _ = sqlx::query(&format!("CREATE SCHEMA IF NOT EXISTS {schema_name}"))
            .execute(&state.db)
            .await;
    }

    let created_at: NaiveDateTime = row.try_get("created_at").map_err(|_| db_error())?;
    let is_active: bool = row.try_get("is_active").map_err(|_| db_error())?;

    Ok(Json(json!({
        "id": new_company_id,
        "slug": row.try_get::<String, _>("slug").map_err(|_| db_error())?,
        "name": row.try_get::<String, _>("name").map_err(|_| db_error())?,
        "trading_name": row.try_get::<Option<String>, _>("trading_name").map_err(|_| db_error())?,
        "erp_server": row.try_get::<String, _>("erp_server").map_err(|_| db_error())?,
        "erp_database": row.try_get::<String, _>("erp_database").map_err(|_| db_error())?,
        "erp_user": row.try_get::<String, _>("erp_user").map_err(|_| db_error())?,
        "erp_driver": row.try_get::<String, _>("erp_driver").map_err(|_| db_error())?,
        "schema_name": row.try_get::<String, _>("schema_name").map_err(|_| db_error())?,
        "is_active": is_active,
        "created_at": created_at.format("%Y-%m-%dT%H:%M:%S%.f").to_string(),
    })))
}

async fn assign_user_to_company(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(company_id): Path<i32>,
    Json(payload): Json<AssignUserPayload>,
) -> Result<Json<Value>, ApiError> {
    let (actor_id, actor_name) = require_superuser(&state, &headers).await?;
    let target_user_id = payload.user_id.trim();
    if target_user_id.is_empty() {
        return Err(failure(
            StatusCode::BAD_REQUEST,
            "user_id é obrigatório",
        ));
    }
    let role = payload
        .role
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .unwrap_or("Admin");

    let mut tx = state.db.begin().await.map_err(|_| db_error())?;
    let company_exists =
        sqlx::query_scalar::<_, bool>("SELECT EXISTS(SELECT 1 FROM companies WHERE id=$1)")
            .bind(company_id)
            .fetch_one(&mut *tx)
            .await
            .map_err(|_| db_error())?;
    if !company_exists {
        return Err(failure(StatusCode::NOT_FOUND, "Empresa não encontrada"));
    }

    let user_exists =
        sqlx::query_scalar::<_, bool>(r#"SELECT EXISTS(SELECT 1 FROM "user" WHERE id=$1)"#)
            .bind(target_user_id)
            .fetch_one(&mut *tx)
            .await
            .map_err(|_| db_error())?;
    if !user_exists {
        return Err(failure(StatusCode::NOT_FOUND, "Usuário não encontrado"));
    }

    let already_linked = sqlx::query_scalar::<_, bool>(
        "SELECT EXISTS(SELECT 1 FROM user_companies WHERE user_id=$1 AND company_id=$2)",
    )
    .bind(target_user_id)
    .bind(company_id)
    .fetch_one(&mut *tx)
    .await
    .map_err(|_| db_error())?;
    if already_linked {
        return Err(failure(
            StatusCode::CONFLICT,
            "Usuário já vinculado a esta empresa",
        ));
    }

    sqlx::query(
        "INSERT INTO user_companies(user_id, company_id, role, is_default) VALUES($1, $2, $3, FALSE)",
    )
    .bind(target_user_id)
    .bind(company_id)
    .bind(role)
    .execute(&mut *tx)
    .await
    .map_err(|error| unique_or_db(error, "Usuário já vinculado a esta empresa"))?;

    let entity_id = format!("{target_user_id}:{company_id}");
    write_audit(
        &mut tx,
        &headers,
        i64::from(company_id),
        &actor_id,
        actor_name.as_deref(),
        "organization.access_granted",
        "user_company",
        &entity_id,
        Some(target_user_id),
        json!({
            "user_id": target_user_id,
            "company_id": company_id,
            "role": role,
        }),
        json!({"route": "admin_companies"}),
    )
    .await?;

    tx.commit().await.map_err(|_| db_error())?;
    Ok(Json(json!({"message": "Usuário vinculado com sucesso"})))
}

#[allow(clippy::too_many_arguments)]
async fn write_audit(
    tx: &mut Transaction<'_, Postgres>,
    headers: &HeaderMap,
    company_id: i64,
    actor_id: &str,
    actor_name: Option<&str>,
    action: &str,
    entity_type: &str,
    entity_id: &str,
    label: Option<&str>,
    changes: Value,
    metadata: Value,
) -> Result<(), ApiError> {
    let request_id = headers
        .get("rndr-id")
        .or_else(|| headers.get("x-request-id"))
        .and_then(|value| value.to_str().ok())
        .filter(|value| {
            !value.is_empty()
                && value.len() <= 128
                && value
                    .chars()
                    .all(|ch| ch.is_ascii_alphanumeric() || "._:-".contains(ch))
        })
        .map(str::to_owned);

    sqlx::query(
        r#"
        INSERT INTO audit_events(
            occurred_at, company_id, actor_type, actor_id, actor_name_snapshot,
            action, entity_type, entity_id, entity_label_snapshot, outcome,
            changes_json, metadata_json, source_client, request_id, created_at
        )
        VALUES(now(), $1, 'user', $2, $3, $4, $5, $6, $7, 'success', $8, $9, 'web', $10, now())
    "#,
    )
    .bind(company_id)
    .bind(actor_id)
    .bind(actor_name)
    .bind(action)
    .bind(entity_type)
    .bind(entity_id)
    .bind(label)
    .bind(changes.to_string())
    .bind(metadata.to_string())
    .bind(request_id)
    .execute(&mut **tx)
    .await
    .map_err(|_| db_error())?;
    Ok(())
}

fn is_valid_pg_ident(value: &str) -> bool {
    let mut chars = value.chars();
    let Some(first) = chars.next() else {
        return false;
    };
    (first.is_ascii_alphabetic() || first == '_')
        && value.len() <= 63
        && chars.all(|ch| ch.is_ascii_alphanumeric() || ch == '_')
}

fn unique_or_db(error: sqlx::Error, duplicate_message: &str) -> ApiError {
    if error
        .as_database_error()
        .is_some_and(|db| db.is_unique_violation())
    {
        failure(StatusCode::CONFLICT, duplicate_message)
    } else {
        db_error()
    }
}

fn db_error() -> ApiError {
    failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error")
}
