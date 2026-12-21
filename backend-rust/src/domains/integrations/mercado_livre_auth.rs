use axum::{
    extract::{Query, State},
    http::{header, HeaderMap},
    response::{IntoResponse, Redirect, Response},
    routing::get,
    Json, Router,
};
use chrono::{Duration, Utc};
use jsonwebtoken::{decode, encode, Algorithm, DecodingKey, EncodingKey, Header, Validation};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sqlx::{PgPool, Row};
use std::{env, sync::Arc};

use crate::{
    domains::work::{actor_context, has_capability, ActorContext},
    ApiError, AppState,
};

const ML_AUTH_URL_DEFAULT: &str = "https://auth.mercadolivre.com.br/authorization";
const ML_API_BASE_DEFAULT: &str = "https://api.mercadolibre.com";
const STATE_PURPOSE: &str = "ml_oauth_state";
const STATE_TTL_SECONDS: usize = 600;
const CAPABILITY_KEY: &str = "integrations.mercadolivre_manage";

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/ml/auth/login", get(login_redirect))
        .route("/api/v1/ml/auth/callback", get(auth_callback))
}

#[derive(Debug, Deserialize)]
struct CallbackParams {
    code: Option<String>,
    state: Option<String>,
    company_id: Option<i64>,
    error: Option<String>,
    error_description: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
struct MlOAuthStateClaims {
    purpose: String,
    company_id: i64,
    user_id: String,
    nonce: String,
    iat: usize,
    exp: usize,
}

#[derive(Debug, Deserialize)]
struct MlTokenResponse {
    access_token: Option<String>,
    refresh_token: Option<String>,
    expires_in: Option<i64>,
    user_id: Option<Value>,
}

fn required_env(key: &str) -> Result<String, ApiError> {
    env::var(key)
        .ok()
        .map(|v| v.trim().to_owned())
        .filter(|v| !v.is_empty())
        .ok_or(ApiError::Internal)
}

fn optional_env(key: &str) -> Option<String> {
    env::var(key)
        .ok()
        .map(|v| v.trim().to_owned())
        .filter(|v| !v.is_empty())
}

fn state_signing_secret() -> Result<String, ApiError> {
    optional_env("ML_STATE_SECRET")
        .or_else(|| optional_env("SECRET_KEY"))
        .ok_or(ApiError::Internal)
}

fn is_allowed_base_url(url: &str) -> bool {
    if url.starts_with("https://") {
        return true;
    }
    for prefix in ["http://127.0.0.1", "http://localhost", "http://[::1]"] {
        if let Some(rest) = url.strip_prefix(prefix) {
            if rest.is_empty() || rest.starts_with(':') || rest.starts_with('/') {
                return true;
            }
        }
    }
    false
}

fn configured_url(key: &str, default_url: &str) -> Result<String, ApiError> {
    let raw = optional_env(key).unwrap_or_else(|| default_url.to_owned());
    let trimmed = raw.trim_end_matches('/').to_owned();
    if !is_allowed_base_url(&trimmed) {
        tracing::warn!(env_key = key, "rejected non-local insecure Mercado Livre URL override");
        return Err(ApiError::Internal);
    }
    Ok(trimmed)
}

pub(super) fn encode_component(value: &str) -> String {
    const HEX: &[u8; 16] = b"0123456789ABCDEF";
    let mut out = String::with_capacity(value.len());
    for byte in value.bytes() {
        if byte.is_ascii_alphanumeric() || b"-_.~".contains(&byte) {
            out.push(byte as char);
        } else {
            out.push('%');
            out.push(HEX[(byte >> 4) as usize] as char);
            out.push(HEX[(byte & 0x0f) as usize] as char);
        }
    }
    out
}

pub(super) fn random_hex(byte_len: usize) -> Result<String, getrandom::Error> {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let mut bytes = vec![0_u8; byte_len];
    getrandom::getrandom(&mut bytes)?;
    let mut out = String::with_capacity(byte_len * 2);
    for byte in bytes {
        out.push(HEX[(byte >> 4) as usize] as char);
        out.push(HEX[(byte & 0x0f) as usize] as char);
    }
    Ok(out)
}

fn build_authorization_url(
    auth_base: &str,
    client_id: &str,
    redirect_uri: &str,
    state: &str,
) -> String {
    let separator = if auth_base.contains('?') { '&' } else { '?' };
    format!(
        "{auth_base}{separator}response_type=code&client_id={}&redirect_uri={}&state={}",
        encode_component(client_id),
        encode_component(redirect_uri),
        encode_component(state),
    )
}

fn sign_oauth_state(company_id: i64, user_id: &str, secret: &str) -> Result<String, ApiError> {
    let nonce = random_hex(16).map_err(|_| ApiError::Internal)?;
    let now = Utc::now().timestamp().max(0) as usize;
    let claims = MlOAuthStateClaims {
        purpose: STATE_PURPOSE.to_owned(),
        company_id,
        user_id: user_id.to_owned(),
        nonce,
        iat: now,
        exp: now + STATE_TTL_SECONDS,
    };
    encode(
        &Header::new(Algorithm::HS256),
        &claims,
        &EncodingKey::from_secret(secret.as_bytes()),
    )
    .map_err(|_| ApiError::Internal)
}

fn verify_oauth_state(raw_state: &str, secret: &str) -> Result<MlOAuthStateClaims, ApiError> {
    let mut validation = Validation::new(Algorithm::HS256);
    validation.leeway = 0;
    validation.validate_exp = true;
    let claims = decode::<MlOAuthStateClaims>(
        raw_state,
        &DecodingKey::from_secret(secret.as_bytes()),
        &validation,
    )
    .map_err(|_| ApiError::BadRequest("invalid or expired OAuth state".into()))?
    .claims;
    if claims.purpose != STATE_PURPOSE
        || claims.company_id <= 0
        || claims.user_id.trim().is_empty()
        || claims.nonce.trim().is_empty()
    {
        return Err(ApiError::BadRequest("invalid or expired OAuth state".into()));
    }
    Ok(claims)
}

fn is_explicit_superuser_email(email: Option<&str>) -> bool {
    matches!(
        email.map(str::trim).map(str::to_ascii_lowercase).as_deref(),
        Some("guilherme.andrade@animoshop.com.br" | "caio.nunes@animoshop.com.br")
    )
}

async fn resolve_callback_actor(
    state: &AppState,
    company_id: i64,
    user_id: &str,
) -> Result<ActorContext, ApiError> {
    let company_id_i32 =
        i32::try_from(company_id).map_err(|_| ApiError::BadRequest("invalid company_id".into()))?;
    let company_active: Option<bool> =
        sqlx::query_scalar("SELECT is_active FROM companies WHERE id=$1")
            .bind(company_id_i32)
            .fetch_optional(&state.db)
            .await
            .map_err(|_| ApiError::Internal)?;
    if company_active != Some(true) {
        return Err(ApiError::Forbidden);
    }

    let user_row = sqlx::query(r#"SELECT email FROM "user" WHERE id=$1"#)
        .bind(user_id)
        .fetch_optional(&state.db)
        .await
        .map_err(|_| ApiError::Internal)?
        .ok_or(ApiError::Forbidden)?;
    let email: Option<String> = user_row.try_get("email").ok().flatten();
    let is_superuser = is_explicit_superuser_email(email.as_deref());

    if !is_superuser && !user_belongs_to_company(&state.db, company_id_i32, user_id).await? {
        return Err(ApiError::Forbidden);
    }

    let actor = ActorContext {
        user_id: user_id.to_owned(),
        company_id,
        is_superuser,
    };
    if !has_capability(state, &actor, CAPABILITY_KEY, "company", None).await? {
        return Err(ApiError::Forbidden);
    }
    Ok(actor)
}

async fn user_belongs_to_company(
    db: &PgPool,
    company_id: i32,
    user_id: &str,
) -> Result<bool, ApiError> {
    sqlx::query_scalar::<_, bool>(
        "SELECT EXISTS(
            SELECT 1 FROM user_companies WHERE company_id=$1 AND user_id=$2
            UNION ALL
            SELECT 1 FROM team_companies tc
            JOIN team_members tm ON tm.team_id=tc.team_id
            WHERE tc.company_id=$1 AND tm.user_id=$2
        )",
    )
    .bind(company_id)
    .bind(user_id)
    .fetch_one(db)
    .await
    .map_err(|_| ApiError::Internal)
}

fn sanitize_oauth_error_text(raw: &str) -> String {
    raw.chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, ' ' | '_' | '-' | '.'))
        .take(120)
        .collect::<String>()
        .trim()
        .to_owned()
}

fn extract_ml_user_id(value: Option<Value>) -> Option<String> {
    match value {
        Some(Value::Number(num)) => Some(num.to_string()),
        Some(Value::String(s)) => {
            let trimmed = s.trim();
            if trimmed.is_empty() {
                None
            } else {
                Some(trimmed.to_owned())
            }
        }
        _ => None,
    }
}

async fn login_redirect(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Response, ApiError> {
    let actor = actor_context(&headers, &state).await?;
    if !has_capability(&state, &actor, CAPABILITY_KEY, "company", None).await? {
        return Err(ApiError::Forbidden);
    }
    let client_id = required_env("ML_CLIENT_ID")?;
    let redirect_uri = required_env("ML_REDIRECT_URI")?;
    let secret = state_signing_secret()?;
    let auth_base = configured_url("ML_AUTH_URL", ML_AUTH_URL_DEFAULT)?;
    let signed_state = sign_oauth_state(actor.company_id, &actor.user_id, &secret)?;
    let url = build_authorization_url(&auth_base, &client_id, &redirect_uri, &signed_state);
    Ok(Redirect::temporary(&url).into_response())
}

async fn auth_callback(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(params): Query<CallbackParams>,
) -> Result<Json<Value>, ApiError> {
    let caller = if headers.contains_key(header::AUTHORIZATION) {
        Some(actor_context(&headers, &state).await?)
    } else {
        None
    };

    let raw_state = params
        .state
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| ApiError::BadRequest("missing OAuth state".into()))?;
    let secret = state_signing_secret()?;
    let claims = verify_oauth_state(raw_state, &secret)?;

    if let Some(query_company_id) = params.company_id {
        if query_company_id != claims.company_id {
            return Err(ApiError::BadRequest(
                "company_id does not match OAuth state".into(),
            ));
        }
    }

    if let Some(ref actor) = caller {
        if actor.user_id != claims.user_id || actor.company_id != claims.company_id {
            return Err(ApiError::Forbidden);
        }
    }

    if let Some(oauth_err) = params
        .error
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        let safe_err = sanitize_oauth_error_text(oauth_err);
        let safe_desc = params
            .error_description
            .as_deref()
            .map(sanitize_oauth_error_text)
            .filter(|s| !s.is_empty());
        tracing::warn!(
            company_id = claims.company_id,
            oauth_error = %safe_err,
            "mercado_livre oauth callback returned error"
        );
        let detail = match safe_desc {
            Some(desc) if !safe_err.is_empty() => {
                format!("Mercado Livre authorization failed: {safe_err} ({desc})")
            }
            _ if !safe_err.is_empty() => format!("Mercado Livre authorization failed: {safe_err}"),
            _ => "Mercado Livre authorization failed".to_owned(),
        };
        return Err(ApiError::BadRequest(detail));
    }

    let code = params
        .code
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| ApiError::BadRequest("missing authorization code".into()))?;

    let actor = resolve_callback_actor(&state, claims.company_id, &claims.user_id).await?;
    let company_id_i32 = i32::try_from(actor.company_id)
        .map_err(|_| ApiError::BadRequest("invalid company_id".into()))?;

    let client_id = required_env("ML_CLIENT_ID")?;
    let client_secret = required_env("ML_CLIENT_SECRET")?;
    let redirect_uri = required_env("ML_REDIRECT_URI")?;
    let api_base = configured_url("ML_API_BASE_URL", ML_API_BASE_DEFAULT)?;
    let token_url = format!("{api_base}/oauth/token");

    let response = state
        .client
        .post(&token_url)
        .header(reqwest::header::ACCEPT, "application/json")
        .form(&[
            ("grant_type", "authorization_code"),
            ("client_id", client_id.as_str()),
            ("client_secret", client_secret.as_str()),
            ("code", code),
            ("redirect_uri", redirect_uri.as_str()),
        ])
        .send()
        .await
        .map_err(|_| {
            tracing::warn!(
                company_id = actor.company_id,
                "mercado_livre oauth token request failed"
            );
            ApiError::BadRequest("Falha ao autenticar com o Mercado Livre.".into())
        })?;

    if !response.status().is_success() {
        let status = response.status().as_u16();
        tracing::warn!(
            company_id = actor.company_id,
            upstream_status = status,
            "mercado_livre oauth token endpoint rejected authorization code"
        );
        return Err(ApiError::BadRequest(format!(
            "Mercado Livre OAuth token exchange failed (HTTP {status})."
        )));
    }

    let token_data: MlTokenResponse = response.json().await.map_err(|_| {
        tracing::warn!(
            company_id = actor.company_id,
            "mercado_livre oauth token response was invalid JSON"
        );
        ApiError::BadRequest("Resposta inválida do Mercado Livre.".into())
    })?;

    let access_token = token_data
        .access_token
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| ApiError::BadRequest("Invalid token response from Mercado Livre.".into()))?
        .to_owned();
    let refresh_token = token_data
        .refresh_token
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| ApiError::BadRequest("Invalid token response from Mercado Livre.".into()))?
        .to_owned();
    let ml_user_id = extract_ml_user_id(token_data.user_id)
        .ok_or_else(|| ApiError::BadRequest("Invalid token response from Mercado Livre.".into()))?;
    let expires_in = token_data
        .expires_in
        .filter(|secs| (1..=315_360_000).contains(secs))
        .ok_or_else(|| ApiError::BadRequest("Invalid token response from Mercado Livre.".into()))?;

    let now = Utc::now().naive_utc();
    let expires_at = now
        .checked_add_signed(
            Duration::try_seconds(expires_in)
                .ok_or_else(|| ApiError::BadRequest("Invalid token expiration.".into()))?,
        )
        .ok_or_else(|| ApiError::BadRequest("Invalid token expiration.".into()))?;

    let mut tx = state.db.begin().await.map_err(|_| ApiError::Internal)?;

    let auth_id: i64 = sqlx::query_scalar(
        "INSERT INTO mercado_livre_auth (
            company_id, ml_user_id, access_token, refresh_token, expires_at, created_at, updated_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $6)
        ON CONFLICT (company_id) DO UPDATE
        SET ml_user_id = EXCLUDED.ml_user_id,
            access_token = EXCLUDED.access_token,
            refresh_token = EXCLUDED.refresh_token,
            expires_at = EXCLUDED.expires_at,
            updated_at = EXCLUDED.updated_at
        RETURNING id::bigint",
    )
    .bind(company_id_i32)
    .bind(&ml_user_id)
    .bind(&access_token)
    .bind(&refresh_token)
    .bind(expires_at)
    .bind(now)
    .fetch_one(&mut *tx)
    .await
    .map_err(|_| ApiError::Internal)?;

    let entity_label: String = format!("Mercado Livre ({ml_user_id})")
        .chars()
        .take(255)
        .collect();
    let changes_json = json!({
        "ml_user_id": &ml_user_id,
        "expires_at": expires_at.format("%Y-%m-%dT%H:%M:%S%.f").to_string(),
    })
    .to_string();
    let metadata_json = json!({
        "provider": "mercado_livre",
        "oauth_flow": "authorization_code",
    })
    .to_string();
    let request_id = headers
        .get("x-request-id")
        .and_then(|v| v.to_str().ok())
        .map(|s| s.trim().chars().take(128).collect::<String>())
        .filter(|s| !s.is_empty());

    sqlx::query(
        r#"INSERT INTO audit_events (
            occurred_at, company_id, actor_type, actor_id, actor_name_snapshot,
            action, entity_type, entity_id, entity_label_snapshot,
            outcome, changes_json, metadata_json, source_client, request_id, created_at
        )
        VALUES (
            $1, $2, 'user', $3, (SELECT name FROM "user" WHERE id=$3),
            'integration.mercadolivre_connected', 'mercado_livre_auth', $4, $5,
            'success', $6, $7, 'web', $8, $1
        )"#,
    )
    .bind(now)
    .bind(company_id_i32)
    .bind(&actor.user_id)
    .bind(auth_id.to_string())
    .bind(&entity_label)
    .bind(&changes_json)
    .bind(&metadata_json)
    .bind(request_id)
    .execute(&mut *tx)
    .await
    .map_err(|_| ApiError::Internal)?;

    tx.commit().await.map_err(|_| ApiError::Internal)?;

    tracing::info!(
        company_id = actor.company_id,
        ml_user_id = %ml_user_id,
        "mercado_livre oauth tokens persisted"
    );

    Ok(Json(json!({
        "status": "success",
        "message": "Tokens salvos com sucesso!",
        "ml_user_id": ml_user_id,
    })))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_ml_authorization_url_with_signed_state() {
        let secret = "unit-test-ml-state-secret-key-2026";
        let state = sign_oauth_state(42, "user-123", secret).unwrap();
        let url = build_authorization_url(
            ML_AUTH_URL_DEFAULT,
            "client 1",
            "https://app.pareto.test/api/v1/ml/auth/callback",
            &state,
        );
        assert!(url.starts_with("https://auth.mercadolivre.com.br/authorization?"));
        assert!(url.contains("response_type=code"));
        assert!(url.contains("client_id=client%201"));
        assert!(url.contains("redirect_uri=https%3A%2F%2Fapp.pareto.test%2Fapi%2Fv1%2Fml%2Fauth%2Fcallback"));
        assert!(url.contains(&format!("state={}", encode_component(&state))));

        let claims = verify_oauth_state(&state, secret).unwrap();
        assert_eq!(claims.company_id, 42);
        assert_eq!(claims.user_id, "user-123");
        assert_eq!(claims.purpose, STATE_PURPOSE);
    }

    #[test]
    fn rejects_tampered_wrong_secret_wrong_purpose_and_expired_state() {
        let secret = "unit-test-ml-state-secret-key-2026";
        let valid = sign_oauth_state(7, "user-1", secret).unwrap();
        assert!(verify_oauth_state(&format!("{valid}tamper"), secret).is_err());
        assert!(verify_oauth_state(&valid, "other-secret").is_err());

        let wrong_purpose = encode(
            &Header::new(Algorithm::HS256),
            &MlOAuthStateClaims {
                purpose: "other_flow".into(),
                company_id: 7,
                user_id: "user-1".into(),
                nonce: "abc".into(),
                iat: 1_800_000_000,
                exp: (Utc::now().timestamp() + 300) as usize,
            },
            &EncodingKey::from_secret(secret.as_bytes()),
        )
        .unwrap();
        assert!(verify_oauth_state(&wrong_purpose, secret).is_err());

        let expired = encode(
            &Header::new(Algorithm::HS256),
            &MlOAuthStateClaims {
                purpose: STATE_PURPOSE.into(),
                company_id: 7,
                user_id: "user-1".into(),
                nonce: "abc".into(),
                iat: 1,
                exp: 2,
            },
            &EncodingKey::from_secret(secret.as_bytes()),
        )
        .unwrap();
        assert!(verify_oauth_state(&expired, secret).is_err());
    }

    #[test]
    fn base_url_override_allows_https_and_loopback_http_only() {
        assert!(is_allowed_base_url("https://api.mercadolibre.com"));
        assert!(is_allowed_base_url("http://127.0.0.1:45678"));
        assert!(is_allowed_base_url("http://localhost:8000"));
        assert!(is_allowed_base_url("http://[::1]:9000"));
        assert!(!is_allowed_base_url("http://api.mercadolibre.com"));
        assert!(!is_allowed_base_url("http://localhost.evil.test:8000"));
    }
}
