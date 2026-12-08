//! Tenant-scoped writes for the legacy members settings/profile endpoints.

use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    routing::{post, put},
    Json, Router,
};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::{Postgres, Row, Transaction};
use std::sync::Arc;

use crate::{authenticate, is_explicit_superuser_email, AppState};

use super::{failure, require_company_admin, selected_company, user_id_for_subject};

type ApiError = (StatusCode, Json<Value>);

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/members/", post(create_member))
        .route("/api/v1/members/:user_id", put(update_member))
}

#[derive(Deserialize)]
struct MemberCreate {
    email: String,
    full_name: String,
    #[serde(default)]
    role_id: Option<i32>,
}

#[derive(Deserialize)]
struct MemberUpdate {
    #[serde(default)]
    full_name: Option<String>,
    #[serde(default)]
    nickname: Option<String>,
    #[serde(default)]
    email: Option<String>,
    #[serde(default)]
    avatar_base64: Option<String>,
}

async fn actor(
    state: &AppState,
    headers: &HeaderMap,
) -> Result<(String, Option<String>), ApiError> {
    let subject = authenticate(headers, state).await.map_err(|_| {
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
    Ok((actor_id, email))
}

fn new_user_id() -> Result<String, ApiError> {
    let mut bytes = [0_u8; 16];
    getrandom::getrandom(&mut bytes).map_err(|_| db_error())?;
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    Ok(format!("{:02x}{:02x}{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}{:02x}{:02x}{:02x}{:02x}",
        bytes[0],bytes[1],bytes[2],bytes[3],bytes[4],bytes[5],bytes[6],bytes[7],bytes[8],bytes[9],bytes[10],bytes[11],bytes[12],bytes[13],bytes[14],bytes[15]))
}

fn valid_email(email: &str) -> bool {
    let Some((local, domain)) = email.rsplit_once('@') else {
        return false;
    };
    !local.is_empty()
        && !domain.is_empty()
        && !email.chars().any(char::is_whitespace)
        && domain.contains('.')
}

fn member_value(row: &sqlx::postgres::PgRow) -> Value {
    json!({
        "id": row.try_get::<String,_>("id").unwrap_or_default(),
        "email": row.try_get::<String,_>("email").unwrap_or_default(),
        "full_name": row.try_get::<Option<String>,_>("full_name").ok().flatten(),
        "nickname": row.try_get::<Option<String>,_>("nickname").ok().flatten(),
        "is_active": row.try_get::<bool,_>("is_active").unwrap_or(true),
        "is_superuser": false,
        "role_id": null,
        "avatar_base64": row.try_get::<Option<String>,_>("avatar_base64").ok().flatten(),
    })
}

async fn create_member(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<MemberCreate>,
) -> Result<(StatusCode, Json<Value>), ApiError> {
    let company_id = selected_company(&headers, &state).await?;
    let (actor_id, actor_email) = actor(&state, &headers).await?;
    if !is_explicit_superuser_email(actor_email.as_deref()) {
        require_company_admin(&state, company_id, &actor_id).await?;
    }

    if !valid_email(&payload.email) {
        return Err(failure(
            StatusCode::UNPROCESSABLE_ENTITY,
            "value is not a valid email address",
        ));
    }
    if !payload.email.ends_with("@animoshop.com.br") {
        return Err(failure(
            StatusCode::BAD_REQUEST,
            "Only @animoshop.com.br emails are allowed",
        ));
    }
    if payload.role_id == Some(1) && !is_explicit_superuser_email(actor_email.as_deref()) {
        return Err(failure(
            StatusCode::FORBIDDEN,
            "Apenas administradores podem criar novos administradores.",
        ));
    }

    let mut tx = state.db.begin().await.map_err(|_| db_error())?;
    // Serialize by normalized email. An already-linked member makes a retry
    // idempotent; an unlinked/cross-company collision never creates a grant.
    sqlx::query("SELECT pg_advisory_xact_lock(hashtextextended(lower($1),0))")
        .bind(&payload.email)
        .execute(&mut *tx)
        .await
        .map_err(|_| db_error())?;
    if let Some(row) = sqlx::query(r#"
        SELECT u.id,u.email,u.name AS full_name,u.nickname,COALESCE(u.is_active,TRUE) AS is_active,
               u.image AS avatar_base64,
               (EXISTS(SELECT 1 FROM user_companies uc WHERE uc.user_id=u.id AND uc.company_id=$2)
                OR EXISTS(SELECT 1 FROM team_members tm JOIN team_companies tc ON tc.team_id=tm.team_id
                          WHERE tm.user_id=u.id AND tc.company_id=$2)) AS linked
        FROM "user" u WHERE lower(u.email)=lower($1) FOR UPDATE
    "#)
    .bind(&payload.email)
    .bind(company_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| db_error())? {
        let linked: bool = row.try_get("linked").map_err(|_| db_error())?;
        if linked {
            let value = member_value(&row);
            tx.commit().await.map_err(|_| db_error())?;
            return Ok((StatusCode::OK, Json(value)));
        }
        return Err(failure(StatusCode::CONFLICT, "Member already exists"));
    }

    let id = new_user_id()?;
    let row = sqlx::query(r#"
        INSERT INTO "user" (id,email,name,"emailVerified","createdAt","updatedAt")
        VALUES ($1,$2,$3,FALSE,now(),now())
        RETURNING id,email,name AS full_name,nickname,COALESCE(is_active,TRUE) AS is_active,image AS avatar_base64
    "#)
    .bind(&id)
    .bind(&payload.email)
    .bind(&payload.full_name)
    .fetch_one(&mut *tx)
    .await
    .map_err(|error| unique_or_db(error, "Member already exists"))?;

    sqlx::query(
        "INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES($1,$2,'user',FALSE)",
    )
    .bind(&id)
    .bind(company_id as i32)
    .execute(&mut *tx)
    .await
    .map_err(|_| db_error())?;
    write_audit(
        &mut tx,
        company_id,
        &actor_id,
        "member.created",
        &id,
        &payload.email,
        json!({"email":payload.email,"name":payload.full_name}),
        json!({"route":"legacy_members"}),
    )
    .await?;
    tx.commit().await.map_err(|_| db_error())?;
    Ok((StatusCode::OK, Json(member_value(&row))))
}

async fn update_member(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(user_id): Path<String>,
    Json(payload): Json<MemberUpdate>,
) -> Result<Json<Value>, ApiError> {
    let company_id = selected_company(&headers, &state).await?;
    let (actor_id, actor_email) = actor(&state, &headers).await?;
    let self_update = user_id == actor_id;
    if !self_update && !is_explicit_superuser_email(actor_email.as_deref()) {
        return Err(failure(
            StatusCode::FORBIDDEN,
            "Não autorizado a atualizar este membro",
        ));
    }

    let mut tx = state.db.begin().await.map_err(|_| db_error())?;
    let previous = sqlx::query(
        r#"
        SELECT u.id,u.email,u.name,u.nickname,u.image,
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
    let in_company: bool = previous.try_get("in_company").map_err(|_| db_error())?;
    if !in_company {
        return Err(failure(StatusCode::NOT_FOUND, "Membro não encontrado"));
    }
    if let Some(email) = payload.email.as_deref() {
        if !valid_email(email) {
            return Err(failure(
                StatusCode::UNPROCESSABLE_ENTITY,
                "value is not a valid email address",
            ));
        }
    }
    if payload.full_name.is_none()
        && payload.nickname.is_none()
        && payload.email.is_none()
        && payload.avatar_base64.is_none()
    {
        tx.commit().await.map_err(|_| db_error())?;
        return Ok(Json(json!({"message":"No fields to update"})));
    }

    let before_email: String = previous.try_get("email").map_err(|_| db_error())?;
    let before_name: Option<String> = previous.try_get("name").map_err(|_| db_error())?;
    let before_nickname: Option<String> = previous.try_get("nickname").map_err(|_| db_error())?;
    let before_image: Option<String> = previous.try_get("image").map_err(|_| db_error())?;
    let _updated = sqlx::query(r#"
        UPDATE "user" SET
          name=COALESCE($2,name), nickname=COALESCE($3,nickname), email=COALESCE($4,email),
          image=COALESCE($5,image), "updatedAt"=now()
        WHERE id=$1
        RETURNING id,email,name AS full_name,nickname,COALESCE(is_active,TRUE) AS is_active,image AS avatar_base64
    "#)
    .bind(&user_id)
    .bind(&payload.full_name)
    .bind(&payload.nickname)
    .bind(&payload.email)
    .bind(&payload.avatar_base64)
    .fetch_one(&mut *tx)
    .await
    .map_err(|error| unique_or_db(error, "Email already exists"))?;
    let mut changes = serde_json::Map::new();
    if let Some(value) = &payload.full_name {
        changes.insert(
            "full_name".into(),
            json!({"before":before_name,"after":value}),
        );
    }
    if let Some(value) = &payload.nickname {
        changes.insert(
            "nickname".into(),
            json!({"before":before_nickname,"after":value}),
        );
    }
    if let Some(value) = &payload.email {
        changes.insert("email".into(), json!({"before":before_email,"after":value}));
    }
    if payload.avatar_base64.is_some() {
        changes.insert(
            "avatar_base64".into(),
            json!({"before_present":before_image.is_some(),"after_present":true}),
        );
    }
    let label = payload.email.as_deref().unwrap_or(&before_email);
    write_audit(
        &mut tx,
        company_id,
        &actor_id,
        "member.updated",
        &user_id,
        label,
        Value::Object(changes),
        json!({"route":"legacy_members","self_update":self_update}),
    )
    .await?;
    tx.commit().await.map_err(|_| db_error())?;
    Ok(Json(json!({"message":"Member updated"})))
}

async fn write_audit(
    tx: &mut Transaction<'_, Postgres>,
    company_id: i64,
    actor_id: &str,
    action: &str,
    entity_id: &str,
    label: &str,
    changes: Value,
    metadata: Value,
) -> Result<(), ApiError> {
    sqlx::query("INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,metadata_json,source_client,created_at) VALUES(now(),$1,'user',$2,(SELECT name FROM \"user\" WHERE id=$2),$3,'member',$4,$5,'success',$6,$7,'web',now())")
        .bind(company_id).bind(actor_id).bind(action).bind(entity_id).bind(label)
        .bind(changes.to_string()).bind(metadata.to_string()).execute(&mut **tx).await.map_err(|_| db_error())?;
    Ok(())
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
