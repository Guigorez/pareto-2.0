//! Configuration write routes migrated from `backend/app/modules/config`.
//!
//! Values are tenant scoped, and data plus its audit event commit atomically.

use axum::{
    extract::State,
    http::{HeaderMap, StatusCode},
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::{Postgres, Row, Transaction};
use std::{collections::HashMap, sync::Arc};

use crate::{authenticate, authorized_company, AppState};

use super::{failure, user_id_for_subject};

type ApiResult<T> = Result<Json<T>, (StatusCode, Json<Value>)>;

#[derive(Deserialize)]
pub(super) struct ConfigWrite {
    #[serde(default)]
    id: Option<i32>,
    key: String,
    value: String,
    #[serde(default)]
    description: Option<String>,
}

#[derive(Clone)]
struct ExistingConfig {
    value: String,
    description: Option<String>,
}

async fn authorize_write(
    state: &AppState,
    headers: &HeaderMap,
) -> Result<(i32, String), (StatusCode, Json<Value>)> {
    let company_id = authorized_company(headers, state).await.map_err(|error| {
        let status = match error {
            crate::ApiError::Unauthorized => StatusCode::UNAUTHORIZED,
            crate::ApiError::BadRequest(_) => StatusCode::BAD_REQUEST,
            _ => StatusCode::FORBIDDEN,
        };
        failure(
            status,
            if status == StatusCode::UNAUTHORIZED {
                "authentication required or invalid"
            } else if status == StatusCode::BAD_REQUEST {
                "x-company-slug is required"
            } else {
                "company access denied"
            },
        )
    })?;
    let subject = authenticate(headers, state).await.map_err(|_| {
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
        .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?
        .flatten();
    if crate::is_explicit_superuser_email(email.as_deref()) {
        return Ok((company_id as i32, user_id));
    }

    // `allow_any_active_team=true` is used for this legacy company-owned
    // record. Team-scoped responsibility grants are eligible when their team
    // binding is explicit; read-only coverage cannot authorize a write.
    let allowed = sqlx::query_scalar::<_, bool>(r#"
        SELECT
          EXISTS (
            SELECT 1 FROM user_access_role_assignments a
            JOIN access_roles r ON r.id=a.role_id AND r.company_id=a.company_id AND r.is_active
            JOIN access_role_capabilities rc ON rc.role_id=r.id
            JOIN access_capabilities c ON c.id=rc.capability_id AND c.key='config.manage'
            WHERE a.company_id=$1 AND a.user_id=$2 AND a.is_active
              AND (a.starts_at IS NULL OR a.starts_at<=now())
              AND (a.ends_at IS NULL OR a.ends_at>now())
              AND r.default_scope IN ('company','global')
          )
          OR EXISTS (
            SELECT 1 FROM user_responsibility_assignments a
            JOIN operational_responsibilities r ON r.id=a.responsibility_id AND r.company_id=a.company_id AND r.is_active
            JOIN responsibility_capabilities rc ON rc.responsibility_id=r.id
            JOIN access_capabilities c ON c.id=rc.capability_id AND c.key='config.manage'
            WHERE a.company_id=$1 AND a.user_id=$2 AND a.is_active
              AND (a.starts_at IS NULL OR a.starts_at<=now())
              AND (a.ends_at IS NULL OR a.ends_at>now())
              AND (r.default_scope IN ('company','global')
                   OR (r.default_scope='team' AND r.team_id IS NOT NULL))
              AND NOT EXISTS (
                SELECT 1 FROM coverage_plans cp JOIN coverage_assignments ca ON ca.coverage_plan_id=cp.id
                WHERE cp.company_id=$1 AND cp.absent_user_id=$2 AND cp.status='active'
                  AND ca.mode='replace' AND ca.responsibility_id=r.id
                  AND cp.starts_at<=now() AND cp.ends_at>now()
              )
          )
          OR EXISTS (
            SELECT 1 FROM coverage_plans cp
            JOIN coverage_assignments ca ON ca.coverage_plan_id=cp.id
            JOIN operational_responsibilities r ON r.id=ca.responsibility_id AND r.company_id=cp.company_id AND r.is_active
            JOIN responsibility_capabilities rc ON rc.responsibility_id=r.id
            JOIN access_capabilities c ON c.id=rc.capability_id AND c.key='config.manage'
            WHERE cp.company_id=$1 AND cp.status='active' AND ca.target_user_id=$2
              AND cp.starts_at<=now() AND cp.ends_at>now()
              AND (r.default_scope IN ('company','global')
                   OR (r.default_scope='team' AND r.team_id IS NOT NULL))
              AND (ca.mode<>'read_only' OR c.action IN ('view','view_own','view_team','view_company'))
          )
    "#)
    .bind(company_id as i32)
    .bind(&user_id)
    .fetch_one(&state.db)
    .await
    .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;
    if allowed {
        Ok((company_id as i32, user_id))
    } else {
        Err(failure(
            StatusCode::FORBIDDEN,
            "Permissão necessária: config.manage.",
        ))
    }
}

pub(super) async fn set_config(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(input): Json<ConfigWrite>,
) -> ApiResult<Value> {
    let (company_id, actor) = authorize_write(&state, &headers).await?;
    let mut tx = state
        .db
        .begin()
        .await
        .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;
    let previous = load_config(&mut tx, company_id, &input.key).await?;
    let row = if previous.is_some() {
        sqlx::query("UPDATE app_config SET value=$3,description=COALESCE($4,description) WHERE company_id=$1 AND key=$2 RETURNING id,value,description")
            .bind(company_id).bind(&input.key).bind(&input.value).bind(&input.description)
            .fetch_one(&mut *tx).await
            .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?
    } else if let Some(id) = input.id {
        sqlx::query("INSERT INTO app_config(id,company_id,key,value,description) VALUES($1,$2,$3,$4,$5) RETURNING id,value,description")
            .bind(id).bind(company_id).bind(&input.key).bind(&input.value).bind(&input.description)
            .fetch_one(&mut *tx).await
            .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?
    } else {
        sqlx::query("INSERT INTO app_config(company_id,key,value,description) VALUES($1,$2,$3,$4) RETURNING id,value,description")
            .bind(company_id).bind(&input.key).bind(&input.value).bind(&input.description)
            .fetch_one(&mut *tx).await
            .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?
    };
    let id: i32 = row
        .try_get("id")
        .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;
    let description: Option<String> = row
        .try_get("description")
        .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;
    let changed_fields =
        changed_fields(previous.as_ref(), &input.value, input.description.as_ref());
    audit(&mut tx, &headers, company_id, &actor, "configuration.updated", "app_config", Some(id.to_string()), Some(&input.key), json!({
        "key": input.key,
        "created": previous.is_none(),
        "changed_fields": changed_fields,
        "description_present_before": previous.as_ref().and_then(|v|v.description.as_ref()).is_some_and(|v|!v.is_empty()),
        "description_present_after": description.as_ref().is_some_and(|v|!v.is_empty())
    })).await?;
    commit(tx).await?;
    Ok(Json(json!({"message":"Config updated","key":input.key})))
}

pub(super) async fn set_configs_batch(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(inputs): Json<Vec<ConfigWrite>>,
) -> ApiResult<Value> {
    let (company_id, actor) = authorize_write(&state, &headers).await?;
    let mut tx = state
        .db
        .begin()
        .await
        .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;
    let mut existing: HashMap<String, ExistingConfig> = HashMap::new();
    let keys: Vec<String> = inputs.iter().map(|item| item.key.clone()).collect();
    if !keys.is_empty() {
        let rows = sqlx::query(
            "SELECT key,value,description FROM app_config WHERE company_id=$1 AND key=ANY($2)",
        )
        .bind(company_id)
        .bind(&keys)
        .fetch_all(&mut *tx)
        .await
        .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;
        for row in rows {
            let key: String = row
                .try_get("key")
                .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;
            existing.insert(
                key,
                ExistingConfig {
                    value: row.try_get("value").map_err(|_| {
                        failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error")
                    })?,
                    description: row.try_get("description").map_err(|_| {
                        failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error")
                    })?,
                },
            );
        }
    }
    let mut audited_items = Vec::with_capacity(inputs.len());
    for input in inputs {
        let previous = existing.get(&input.key).cloned();
        let row = sqlx::query(
            r#"
            INSERT INTO app_config(company_id,key,value,description)
            VALUES($1,$2,$3,$4)
            ON CONFLICT(company_id,key) DO UPDATE SET
              value=EXCLUDED.value,
              description=COALESCE(EXCLUDED.description,app_config.description)
            RETURNING id,value,description
        "#,
        )
        .bind(company_id)
        .bind(&input.key)
        .bind(&input.value)
        .bind(&input.description)
        .fetch_one(&mut *tx)
        .await
        .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;
        let next = ExistingConfig {
            value: row
                .try_get("value")
                .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?,
            description: row
                .try_get("description")
                .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?,
        };
        let fields = changed_fields(previous.as_ref(), &input.value, input.description.as_ref());
        audited_items
            .push(json!({"key":input.key,"created":previous.is_none(),"changed_fields":fields}));
        existing.insert(input.key, next);
    }
    if !audited_items.is_empty() {
        audit(
            &mut tx,
            &headers,
            company_id,
            &actor,
            "configuration.batch_updated",
            "app_config_batch",
            None,
            Some("batch"),
            json!({"items":audited_items,"count":audited_items.len()}),
        )
        .await?;
    }
    commit(tx).await?;
    Ok(Json(json!({"message":"Configs batch updated"})))
}

async fn load_config(
    tx: &mut Transaction<'_, Postgres>,
    company_id: i32,
    key: &str,
) -> Result<Option<ExistingConfig>, (StatusCode, Json<Value>)> {
    let row = sqlx::query(
        "SELECT value,description FROM app_config WHERE company_id=$1 AND key=$2 FOR UPDATE",
    )
    .bind(company_id)
    .bind(key)
    .fetch_optional(&mut **tx)
    .await
    .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;
    row.map(|r| {
        Ok(ExistingConfig {
            value: r
                .try_get("value")
                .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?,
            description: r
                .try_get("description")
                .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?,
        })
    })
    .transpose()
}

fn changed_fields(
    previous: Option<&ExistingConfig>,
    value: &str,
    description: Option<&String>,
) -> Vec<&'static str> {
    let mut fields = Vec::new();
    if previous.is_none_or(|old| old.value != value) {
        fields.push("value");
    }
    if let Some(description) = description {
        if previous.is_none_or(|old| old.description.as_ref() != Some(description)) {
            fields.push("description");
        }
    }
    fields
}

async fn audit(
    tx: &mut Transaction<'_, Postgres>,
    headers: &HeaderMap,
    company_id: i32,
    actor: &str,
    action: &str,
    entity_type: &str,
    entity_id: Option<String>,
    label: Option<&str>,
    changes: Value,
) -> Result<(), (StatusCode, Json<Value>)> {
    let request_id = headers
        .get("rndr-id")
        .or_else(|| headers.get("x-request-id"))
        .and_then(|v| v.to_str().ok())
        .filter(|value| {
            !value.is_empty()
                && value.len() <= 128
                && value
                    .chars()
                    .all(|c| c.is_ascii_alphanumeric() || "._:-".contains(c))
        })
        .map(str::to_owned)
        .unwrap_or_else(generated_request_id);
    let deployment_sha = ["RENDER_GIT_COMMIT", "GITHUB_SHA", "DEPLOYMENT_SHA"]
        .iter()
        .filter_map(|name| std::env::var(name).ok())
        .find(|value| {
            !value.is_empty()
                && value.len() <= 64
                && value
                    .chars()
                    .all(|c| c.is_ascii_alphanumeric() || ".-_".contains(c))
        });
    sqlx::query("INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,metadata_json,source_client,request_id,deployment_sha,created_at) VALUES(now(),$1,'user',$2,(SELECT name FROM \"user\" WHERE id=$2),$3,$4,$5,$6,'success',$7,$8,'web',$9,$10,now())")
        .bind(company_id).bind(actor).bind(action).bind(entity_type).bind(entity_id).bind(label)
        .bind(changes.to_string()).bind(json!({"route":"config","values_omitted":true}).to_string())
        .bind(request_id).bind(deployment_sha).execute(&mut **tx).await
        .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;
    Ok(())
}

fn generated_request_id() -> String {
    let mut bytes = [0_u8; 16];
    if getrandom::getrandom(&mut bytes).is_ok() {
        bytes[6] = (bytes[6] & 0x0f) | 0x40;
        bytes[8] = (bytes[8] & 0x3f) | 0x80;
        format!("{:02x}{:02x}{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}{:02x}{:02x}{:02x}{:02x}",
            bytes[0],bytes[1],bytes[2],bytes[3],bytes[4],bytes[5],bytes[6],bytes[7],
            bytes[8],bytes[9],bytes[10],bytes[11],bytes[12],bytes[13],bytes[14],bytes[15])
    } else {
        format!(
            "config-{}",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or_default()
        )
    }
}

async fn commit(tx: Transaction<'_, Postgres>) -> Result<(), (StatusCode, Json<Value>)> {
    tx.commit()
        .await
        .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))
}
