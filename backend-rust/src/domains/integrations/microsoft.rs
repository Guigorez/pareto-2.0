use axum::{
    extract::{Query, State},
    http::HeaderMap,
    response::{IntoResponse, Redirect, Response},
    routing::{get, post},
    Json, Router,
};
use chrono::{DateTime, Duration, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use sqlx::{postgres::PgRow, PgPool, Row};
use std::{env, sync::Arc};

use super::mercado_livre_auth::{encode_component, random_hex};
use crate::{
    domains::work::{actor_context, has_capability, ActorContext},
    ApiError, AppState,
};

const SCOPES: &str =
    "openid profile email offline_access Calendars.ReadWrite OnlineMeetings.ReadWrite User.Read";
const GRAPH_DEFAULT: &str = "https://graph.microsoft.com/v1.0";

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/integrations/microsoft/authorize", get(authorize))
        .route("/api/v1/integrations/microsoft/callback", get(callback))
        .route("/api/v1/integrations/microsoft/status", get(status))
        .route("/api/v1/integrations/microsoft/sync", post(sync_calendar))
        .route(
            "/api/v1/integrations/microsoft/create-meeting",
            post(create_meeting),
        )
}

#[derive(Serialize)]
struct StatusResponse {
    connected: bool,
    email: Option<String>,
    tenant_id: Option<String>,
    last_synced_at: Option<DateTime<Utc>>,
    auth_url: Option<String>,
}

#[derive(Serialize)]
struct SyncResponse {
    success: bool,
    message: String,
    events_synced: usize,
    synced_at: DateTime<Utc>,
}

#[derive(Deserialize)]
struct CallbackParams {
    code: Option<String>,
    state: Option<String>,
    error: Option<String>,
    error_description: Option<String>,
}

#[derive(Deserialize)]
struct SyncParams {
    days_back: Option<i64>,
    days_forward: Option<i64>,
}

#[derive(Deserialize)]
struct MeetingRequest {
    subject: String,
    start_time: DateTime<Utc>,
    end_time: DateTime<Utc>,
    description: Option<String>,
}

#[derive(Serialize)]
struct MeetingResponse {
    id: String,
    subject: String,
    join_url: String,
    start_time: DateTime<Utc>,
    end_time: DateTime<Utc>,
}

#[derive(Deserialize)]
struct TokenResponse {
    access_token: String,
    refresh_token: Option<String>,
    expires_in: Option<i64>,
}

#[derive(Deserialize)]
struct GraphEvents {
    #[serde(default)]
    value: Vec<GraphEvent>,
    #[serde(rename = "@odata.nextLink")]
    next_link: Option<String>,
}

#[derive(Deserialize)]
struct GraphEvent {
    id: String,
    subject: Option<String>,
    #[serde(rename = "bodyPreview")]
    body_preview: Option<String>,
    start: Option<GraphTime>,
    end: Option<GraphTime>,
    #[serde(rename = "isCancelled")]
    is_cancelled: Option<bool>,
    #[serde(rename = "onlineMeeting")]
    online_meeting: Option<GraphOnlineMeeting>,
    #[serde(rename = "webLink")]
    web_link: Option<String>,
}

#[derive(Deserialize)]
struct GraphTime {
    #[serde(rename = "dateTime")]
    date_time: String,
    #[serde(rename = "timeZone")]
    #[allow(dead_code)]
    time_zone: Option<String>,
}

#[derive(Deserialize)]
struct GraphOnlineMeeting {
    #[serde(rename = "joinUrl")]
    join_url: Option<String>,
}

fn env_or(key: &str, fallback: &str) -> String {
    env::var(key)
        .ok()
        .filter(|v| !v.trim().is_empty())
        .unwrap_or_else(|| fallback.to_owned())
}

fn state_hash(state: &str) -> Vec<u8> {
    Sha256::digest(state.as_bytes()).to_vec()
}

async fn new_authorize_url(
    state: &AppState,
    company_id: i64,
    user_id: &str,
    email: &str,
) -> Result<String, ApiError> {
    let client_id = env::var("MICROSOFT_CLIENT_ID").map_err(|_| ApiError::Internal)?;
    let redirect_uri = env::var("MICROSOFT_REDIRECT_URI").map_err(|_| ApiError::Internal)?;
    let tenant = env_or("MICROSOFT_TENANT_ID", "common");
    let raw_state = random_hex(32).map_err(|_| ApiError::Internal)?;
    sqlx::query(
        "DELETE FROM microsoft_oauth_states WHERE expires_at<=now() OR consumed_at IS NOT NULL",
    )
    .execute(&state.db)
    .await
    .map_err(|_| ApiError::Internal)?;
    sqlx::query("INSERT INTO microsoft_oauth_states (state_hash, company_id, user_id, user_email, expires_at) VALUES ($1, $2, $3, $4, now() + interval '10 minutes')")
        .bind(state_hash(&raw_state)).bind(company_id).bind(user_id).bind(email)
        .execute(&state.db).await.map_err(|_| ApiError::Internal)?;
    let url = format!(
        "https://login.microsoftonline.com/{}/oauth2/v2.0/authorize?client_id={}&response_type=code&redirect_uri={}&response_mode=query&scope={}&state={}&prompt=select_account{}",
        encode_component(&tenant), encode_component(&client_id), encode_component(&redirect_uri),
        encode_component(SCOPES), encode_component(&raw_state),
        if email.is_empty() { String::new() } else { format!("&login_hint={}", encode_component(email)) }
    );
    Ok(url)
}

async fn authorize(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Value>, ApiError> {
    let actor = actor_context(&headers, &state).await?;
    ensure_manage_capability(&state, &actor).await?;
    let email = actor_email(&state.db, &actor.user_id).await?;
    let url = new_authorize_url(&state, actor.company_id, &actor.user_id, &email).await?;
    Ok(Json(json!({"url": url})))
}

async fn actor_email(db: &PgPool, user_id: &str) -> Result<String, ApiError> {
    let row = sqlx::query(r#"SELECT COALESCE(email, '') AS email FROM "user" WHERE id=$1"#)
        .bind(user_id)
        .fetch_optional(db)
        .await
        .map_err(|_| ApiError::Internal)?;
    Ok(row
        .and_then(|r| r.try_get::<String, _>("email").ok())
        .unwrap_or_default())
}

async fn status(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<StatusResponse>, ApiError> {
    let actor = actor_context(&headers, &state).await?;
    let row = sqlx::query("SELECT user_email, tenant_id, last_synced_at FROM microsoft_integrations WHERE company_id=$1 AND is_active=TRUE ORDER BY updated_at DESC, id DESC LIMIT 1")
        .bind(actor.company_id).fetch_optional(&state.db).await.map_err(|_| ApiError::Internal)?;
    let can_manage = has_capability(
        &state,
        &actor,
        "integrations.microsoft_manage",
        "company",
        None,
    )
    .await?;
    let auth_url = if can_manage {
        new_authorize_url(
            &state,
            actor.company_id,
            &actor.user_id,
            &actor_email(&state.db, &actor.user_id).await?,
        )
        .await
        .ok()
    } else {
        None
    };
    let response = match row {
        Some(row) => StatusResponse {
            connected: true,
            email: row.try_get("user_email").ok(),
            tenant_id: row.try_get("tenant_id").ok(),
            last_synced_at: row
                .try_get::<Option<DateTime<Utc>>, _>("last_synced_at")
                .ok()
                .flatten(),
            auth_url,
        },
        None => StatusResponse {
            connected: false,
            email: None,
            tenant_id: None,
            last_synced_at: None,
            auth_url,
        },
    };
    Ok(Json(response))
}

async fn callback(
    State(state): State<Arc<AppState>>,
    Query(params): Query<CallbackParams>,
) -> Response {
    let frontend = env_or("FRONTEND_URL", "http://localhost:3000")
        .trim_end_matches('/')
        .to_owned();
    let target = format!("{frontend}/tarefas/calendario");
    let Some(raw_state) = params.state.as_deref() else {
        return redirect(&target, "error", "missing_code_or_state");
    };
    let binding = match consume_state(&state.db, raw_state).await {
        Ok(Some(binding)) => binding,
        Ok(None) | Err(_) => return redirect(&target, "error", "invalid_or_expired_state"),
    };
    if let Some(error) = params.error {
        return redirect_with_description(
            &target,
            &error,
            params.error_description.as_deref().unwrap_or(""),
        );
    }
    let Some(code) = params.code else {
        return redirect(&target, "error", "missing_code_or_state");
    };
    if !company_user_still_authorized(&state.db, binding.company_id, &binding.user_id)
        .await
        .unwrap_or(false)
    {
        return redirect(&target, "error", "authorization_revoked");
    }
    let is_superuser: bool =
        sqlx::query_scalar(r#"SELECT COALESCE("isSuperuser",FALSE) FROM "user" WHERE id=$1"#)
            .bind(&binding.user_id)
            .fetch_optional(&state.db)
            .await
            .ok()
            .flatten()
            .unwrap_or(false);
    let callback_actor = ActorContext {
        user_id: binding.user_id.clone(),
        company_id: binding.company_id,
        is_superuser,
    };
    if !has_capability(
        &state,
        &callback_actor,
        "integrations.microsoft_manage",
        "company",
        None,
    )
    .await
    .unwrap_or(false)
    {
        return redirect(&target, "error", "authorization_revoked");
    }
    match exchange_code(&state, binding.company_id, &binding.user_email, &code).await {
        Ok(()) => {
            let now = Utc::now();
            match sync_events(
                &state,
                binding.company_id,
                now - Duration::days(7),
                now + Duration::days(35),
            )
            .await
            {
                Ok(_) => redirect(&target, "sync", "success&provider=microsoft"),
                Err(_) => redirect_with_description(
                    &target,
                    "sync_failed",
                    "A conta foi conectada, mas a sincronização inicial falhou.",
                ),
            }
        }
        Err(_) => redirect(&target, "error", "auth_failed"),
    }
}

#[derive(Debug)]
struct OAuthBinding {
    company_id: i64,
    user_id: String,
    user_email: String,
}

async fn consume_state(
    db: &PgPool,
    state_value: &str,
) -> Result<Option<OAuthBinding>, sqlx::Error> {
    let row = sqlx::query("UPDATE microsoft_oauth_states SET consumed_at=now() WHERE state_hash=$1 AND consumed_at IS NULL AND expires_at>now() RETURNING company_id,user_id,user_email")
        .bind(state_hash(state_value)).fetch_optional(db).await?;
    row.map(|r| {
        Ok(OAuthBinding {
            company_id: i64::from(r.try_get::<i32, _>("company_id")?),
            user_id: r.try_get("user_id")?,
            user_email: r.try_get("user_email")?,
        })
    })
    .transpose()
}

async fn company_user_still_authorized(
    db: &PgPool,
    company_id: i64,
    user_id: &str,
) -> Result<bool, sqlx::Error> {
    let row = sqlx::query("SELECT EXISTS(SELECT 1 FROM companies c WHERE c.id=$1 AND c.is_active AND (EXISTS(SELECT 1 FROM user_companies uc WHERE uc.company_id=c.id AND uc.user_id=$2) OR EXISTS(SELECT 1 FROM team_companies tc JOIN team_members tm ON tm.team_id=tc.team_id WHERE tc.company_id=c.id AND tm.user_id=$2))) AS allowed")
        .bind(company_id as i32).bind(user_id).fetch_one(db).await?;
    row.try_get("allowed")
}

fn redirect(target: &str, key: &str, value: &str) -> Response {
    let suffix = if value.contains('&') {
        format!("{key}={value}")
    } else {
        format!("{key}={}", encode_component(value))
    };
    let url = format!("{target}?{suffix}");
    Redirect::to(&url).into_response()
}

fn redirect_with_description(target: &str, error: &str, description: &str) -> Response {
    let url = format!(
        "{target}?error={}&error_description={}",
        encode_component(error),
        encode_component(description)
    );
    Redirect::to(&url).into_response()
}

async fn ensure_manage_capability(state: &AppState, actor: &ActorContext) -> Result<(), ApiError> {
    if has_capability(
        state,
        actor,
        "integrations.microsoft_manage",
        "company",
        None,
    )
    .await?
    {
        Ok(())
    } else {
        Err(ApiError::Forbidden)
    }
}

async fn exchange_code(
    state: &AppState,
    company_id: i64,
    user_email: &str,
    code: &str,
) -> Result<(), ()> {
    let client_id = env::var("MICROSOFT_CLIENT_ID").map_err(|_| ())?;
    let client_secret = env::var("MICROSOFT_CLIENT_SECRET").map_err(|_| ())?;
    let redirect_uri = env::var("MICROSOFT_REDIRECT_URI").map_err(|_| ())?;
    let tenant = env_or("MICROSOFT_TENANT_ID", "common");
    let token_url = env_or(
        "MICROSOFT_TOKEN_URL",
        &format!("https://login.microsoftonline.com/{tenant}/oauth2/v2.0/token"),
    );
    let response = state
        .client
        .post(token_url)
        .form(&[
            ("client_id", client_id.as_str()),
            ("client_secret", client_secret.as_str()),
            ("code", code),
            ("redirect_uri", redirect_uri.as_str()),
            ("grant_type", "authorization_code"),
            ("scope", SCOPES),
        ])
        .send()
        .await
        .map_err(|_| ())?
        .error_for_status()
        .map_err(|_| ())?;
    let tokens: TokenResponse = response.json().await.map_err(|_| ())?;
    let profile_response = state
        .client
        .get(format!("{}/me", graph_base()))
        .bearer_auth(&tokens.access_token)
        .send()
        .await
        .map_err(|_| ())?;
    let profile: Value = if profile_response.status().is_success() {
        profile_response.json().await.unwrap_or(Value::Null)
    } else {
        Value::Null
    };
    let email = profile
        .get("mail")
        .and_then(Value::as_str)
        .or_else(|| profile.get("userPrincipalName").and_then(Value::as_str))
        .unwrap_or(user_email);
    let expires = Utc::now()
        + Duration::seconds(
            tokens
                .expires_in
                .unwrap_or(3600)
                .saturating_sub(120)
                .max(60),
        );
    sqlx::query("INSERT INTO microsoft_integrations (company_id,user_email,tenant_id,access_token,refresh_token,token_expires_at,scopes,is_active,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,TRUE,now(),now()) ON CONFLICT (company_id) DO UPDATE SET user_email=EXCLUDED.user_email,tenant_id=EXCLUDED.tenant_id,access_token=EXCLUDED.access_token,refresh_token=COALESCE(EXCLUDED.refresh_token,microsoft_integrations.refresh_token),token_expires_at=EXCLUDED.token_expires_at,scopes=EXCLUDED.scopes,is_active=TRUE,updated_at=now()")
        .bind(company_id as i32).bind(email).bind(tenant).bind(tokens.access_token).bind(tokens.refresh_token).bind(expires).bind(SCOPES)
        .execute(&state.db).await.map_err(|_| ())?;
    Ok(())
}

fn graph_base() -> String {
    env_or("MICROSOFT_GRAPH_BASE_URL", GRAPH_DEFAULT)
        .trim_end_matches('/')
        .to_owned()
}

async fn valid_access_token(state: &AppState, company_id: i64) -> Result<String, String> {
    let row = sqlx::query("SELECT id,tenant_id,access_token,refresh_token,token_expires_at FROM microsoft_integrations WHERE company_id=$1 AND is_active=TRUE ORDER BY updated_at DESC,id DESC LIMIT 1")
        .bind(company_id as i32).fetch_optional(&state.db).await.map_err(|_| "Erro ao consultar a integração Microsoft.".to_owned())?
        .ok_or_else(|| "Integração com Microsoft não configurada ou inativa.".to_owned())?;
    let id: i32 = row
        .try_get("id")
        .map_err(|_| "Registro de integração inválido.".to_owned())?;
    let mut access: String = row
        .try_get("access_token")
        .map_err(|_| "Token Microsoft indisponível.".to_owned())?;
    let expires: DateTime<Utc> = row
        .try_get("token_expires_at")
        .map_err(|_| "Expiração do token inválida.".to_owned())?;
    if expires > Utc::now() + Duration::minutes(5) {
        return Ok(access);
    }
    let refresh: Option<String> = row
        .try_get("refresh_token")
        .map_err(|_| "Refresh token inválido.".to_owned())?;
    let Some(refresh) = refresh else {
        return Err("Refresh token não disponível. Reconecte a conta da Microsoft.".into());
    };
    let tenant: String = row
        .try_get("tenant_id")
        .map_err(|_| "Tenant Microsoft inválido.".to_owned())?;
    let client_id =
        env::var("MICROSOFT_CLIENT_ID").map_err(|_| "Microsoft não configurada.".to_owned())?;
    let client_secret =
        env::var("MICROSOFT_CLIENT_SECRET").map_err(|_| "Microsoft não configurada.".to_owned())?;
    let url = env_or(
        "MICROSOFT_TOKEN_URL",
        &format!("https://login.microsoftonline.com/{tenant}/oauth2/v2.0/token"),
    );
    let response = state
        .client
        .post(url)
        .form(&[
            ("client_id", client_id.as_str()),
            ("client_secret", client_secret.as_str()),
            ("refresh_token", refresh.as_str()),
            ("grant_type", "refresh_token"),
            ("scope", SCOPES),
        ])
        .send()
        .await
        .map_err(|_| "Falha ao renovar token da Microsoft.".to_owned())?;
    if !response.status().is_success() {
        let status = response.status();
        if status == reqwest::StatusCode::BAD_REQUEST
            || status == reqwest::StatusCode::UNAUTHORIZED
        {
            let _ = sqlx::query(
                "UPDATE microsoft_integrations SET is_active=FALSE,updated_at=now() WHERE id=$1",
            )
            .bind(id)
            .execute(&state.db)
            .await;
        }
        return Err("Falha ao renovar token da Microsoft. Reconecte a conta.".into());
    }
    let tokens: TokenResponse = response
        .json()
        .await
        .map_err(|_| "Resposta de renovação Microsoft inválida.".to_owned())?;
    access = tokens.access_token;
    let expiry = Utc::now()
        + Duration::seconds(
            tokens
                .expires_in
                .unwrap_or(3600)
                .saturating_sub(120)
                .max(60),
        );
    sqlx::query("UPDATE microsoft_integrations SET access_token=$2,refresh_token=COALESCE($3,refresh_token),token_expires_at=$4,updated_at=now() WHERE id=$1")
        .bind(id).bind(&access).bind(tokens.refresh_token).bind(expiry).execute(&state.db).await.map_err(|_| "Erro ao salvar o token Microsoft renovado.".to_owned())?;
    Ok(access)
}

async fn sync_calendar(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(params): Query<SyncParams>,
) -> Result<Json<SyncResponse>, ApiError> {
    let actor = actor_context(&headers, &state).await?;
    ensure_manage_capability(&state, &actor).await?;
    let back = params.days_back.unwrap_or(7);
    let forward = params.days_forward.unwrap_or(35);
    if !(0..=60).contains(&back) || !(1..=90).contains(&forward) {
        return Err(ApiError::BadRequest(
            "days_back must be 0..60 and days_forward 1..90".into(),
        ));
    }
    let now = Utc::now();
    let count = sync_events(
        &state,
        actor.company_id,
        now - Duration::days(back),
        now + Duration::days(forward),
    )
    .await
    .map_err(ApiError::BadRequest)?;
    Ok(Json(SyncResponse {
        success: true,
        message: format!(
            "{count} eventos e reuniões do Microsoft Teams/Outlook sincronizados com sucesso."
        ),
        events_synced: count,
        synced_at: now,
    }))
}

struct PendingCalendarEvent {
    external_id: String,
    title: String,
    description: String,
    start_at: DateTime<Utc>,
    end_at: DateTime<Utc>,
    meet_url: Option<String>,
    platform: &'static str,
}

async fn sync_events(
    state: &AppState,
    company_id: i64,
    start: DateTime<Utc>,
    end: DateTime<Utc>,
) -> Result<usize, String> {
    let token = valid_access_token(state, company_id).await?;
    let graph_base = graph_base();
    let next_prefix = format!("{graph_base}/");
    let mut url = format!(
        "{graph_base}/me/calendarView?startDateTime={}&endDateTime={}&%24top=250&%24select=id%2Csubject%2CbodyPreview%2Cstart%2Cend%2ConlineMeeting%2CisCancelled%2Clocation%2CwebLink",
        encode_component(&start.to_rfc3339()),
        encode_component(&end.to_rfc3339())
    );
    let mut events = std::collections::BTreeMap::<String, PendingCalendarEvent>::new();
    loop {
        let response = state
            .client
            .get(&url)
            .bearer_auth(&token)
            .header("Prefer", "outlook.timezone=\"UTC\"")
            .send()
            .await
            .map_err(|_| "Erro ao buscar reuniões do Microsoft Graph.".to_owned())?;
        if !response.status().is_success() {
            return Err(format!(
                "Erro ao buscar reuniões do Microsoft Graph (HTTP {}).",
                response.status()
            ));
        }
        let page: GraphEvents = response
            .json()
            .await
            .map_err(|_| "Resposta do calendário Microsoft inválida.".to_owned())?;
        for event in page.value {
            if event.is_cancelled.unwrap_or(false) {
                continue;
            }
            let (Some(event_start), Some(event_end)) = (event.start, event.end) else {
                continue;
            };
            let (Some(start_at), Some(end_at)) =
                (parse_graph_datetime(&event_start), parse_graph_datetime(&event_end))
            else {
                continue;
            };
            let meet_url = event
                .online_meeting
                .and_then(|m| m.join_url)
                .or(event.web_link);
            let platform = if meet_url
                .as_deref()
                .is_some_and(|u| u.to_lowercase().contains("teams"))
            {
                "microsoft_teams"
            } else {
                "none"
            };
            events.insert(
                event.id.clone(),
                PendingCalendarEvent {
                    external_id: event.id,
                    title: event.subject.unwrap_or_else(|| "(Sem título)".into()),
                    description: event.body_preview.unwrap_or_default(),
                    start_at,
                    end_at,
                    meet_url,
                    platform,
                },
            );
        }
        match page.next_link {
            Some(next) if next.starts_with(&next_prefix) => url = next,
            _ => break,
        }
    }

    let count = events.len();
    let mut tx = state
        .db
        .begin()
        .await
        .map_err(|_| "Erro ao iniciar a sincronização Microsoft.".to_owned())?;
    if !events.is_empty() {
        let mut external_ids = Vec::with_capacity(count);
        let mut titles = Vec::with_capacity(count);
        let mut descriptions = Vec::with_capacity(count);
        let mut starts = Vec::with_capacity(count);
        let mut ends = Vec::with_capacity(count);
        let mut meet_urls = Vec::with_capacity(count);
        let mut platforms = Vec::with_capacity(count);
        for event in events.into_values() {
            external_ids.push(event.external_id);
            titles.push(event.title);
            descriptions.push(event.description);
            starts.push(event.start_at);
            ends.push(event.end_at);
            meet_urls.push(event.meet_url);
            platforms.push(event.platform.to_owned());
        }
        sqlx::query(
            "INSERT INTO calendar_events (company_id,title,description,start_date,end_date,event_type,meet_url,platform,external_id,created_at,updated_at) \
             SELECT $1,u.title,u.description,u.start_date,u.end_date,'meeting',u.meet_url,u.platform,u.external_id,now(),now() \
             FROM UNNEST($2::text[],$3::text[],$4::timestamptz[],$5::timestamptz[],$6::text[],$7::text[],$8::text[]) \
             AS u(title,description,start_date,end_date,meet_url,platform,external_id) \
             ON CONFLICT (company_id,external_id) WHERE external_id IS NOT NULL DO UPDATE SET title=EXCLUDED.title,description=EXCLUDED.description,start_date=EXCLUDED.start_date,end_date=EXCLUDED.end_date,meet_url=EXCLUDED.meet_url,platform=EXCLUDED.platform,event_type='meeting',updated_at=now()",
        )
        .bind(company_id as i32)
        .bind(&titles)
        .bind(&descriptions)
        .bind(&starts)
        .bind(&ends)
        .bind(&meet_urls)
        .bind(&platforms)
        .bind(&external_ids)
        .execute(&mut *tx)
        .await
        .map_err(|_| "Erro ao persistir eventos Microsoft.".to_owned())?;
    }
    sqlx::query("UPDATE microsoft_integrations SET last_synced_at=now(),updated_at=now() WHERE company_id=$1 AND is_active=TRUE")
        .bind(company_id as i32)
        .execute(&mut *tx)
        .await
        .map_err(|_| "Erro ao atualizar a data de sincronização Microsoft.".to_owned())?;
    tx.commit()
        .await
        .map_err(|_| "Erro ao confirmar a sincronização Microsoft.".to_owned())?;
    Ok(count)
}

fn parse_graph_datetime(value: &GraphTime) -> Option<DateTime<Utc>> {
    DateTime::parse_from_rfc3339(&value.date_time)
        .ok()
        .map(|d| d.with_timezone(&Utc))
        .or_else(|| {
            chrono::NaiveDateTime::parse_from_str(&value.date_time, "%Y-%m-%dT%H:%M:%S%.f")
                .ok()
                .map(|d| DateTime::from_naive_utc_and_offset(d, Utc))
        })
}

async fn create_meeting(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<MeetingRequest>,
) -> Result<Json<MeetingResponse>, ApiError> {
    let actor = actor_context(&headers, &state).await?;
    ensure_manage_capability(&state, &actor).await?;
    if payload.subject.trim().is_empty()
        || payload.subject.chars().count() > 255
        || payload.end_time <= payload.start_time
    {
        return Err(ApiError::BadRequest(
            "subject must be 1..255 characters and end_time must follow start_time".into(),
        ));
    }
    let token = valid_access_token(&state, actor.company_id)
        .await
        .map_err(ApiError::BadRequest)?;
    let response = state.client.post(format!("{}/me/onlineMeetings", graph_base())).bearer_auth(token)
        .json(&json!({"startDateTime":payload.start_time.to_rfc3339(),"endDateTime":payload.end_time.to_rfc3339(),"subject":payload.subject}))
        .send().await.map_err(|_| ApiError::BadRequest("Erro ao criar reunião no Teams.".into()))?;
    if !response.status().is_success() {
        return Err(ApiError::BadRequest(format!(
            "Erro ao criar reunião no Teams (HTTP {}).",
            response.status()
        )));
    }
    let graph: Value = response
        .json()
        .await
        .map_err(|_| ApiError::BadRequest("Resposta do Teams inválida.".into()))?;
    let join_url = graph
        .get("joinWebUrl")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_owned();
    let external_id = format!(
        "teams:{}",
        graph.get("id").and_then(Value::as_str).unwrap_or_default()
    );
    let inserted: PgRow = sqlx::query("INSERT INTO calendar_events (company_id,title,description,start_date,end_date,event_type,meet_url,platform,external_id,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,'meeting',$6,'microsoft_teams',$7,now(),now()) RETURNING id")
        .bind(actor.company_id as i32).bind(&payload.subject).bind(&payload.description).bind(payload.start_time).bind(payload.end_time).bind(&join_url).bind(external_id)
        .fetch_one(&state.db).await.map_err(|_| ApiError::Internal)?;
    let id: i32 = inserted.try_get("id").map_err(|_| ApiError::Internal)?;
    Ok(Json(MeetingResponse {
        id: id.to_string(),
        subject: payload.subject,
        join_url,
        start_time: payload.start_time,
        end_time: payload.end_time,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn state_hash_is_fixed_length_and_encoded_state_is_url_safe() {
        assert_eq!(state_hash("abc").len(), 32);
        assert_eq!(encode_component("a b+é"), "a%20b%2B%C3%A9");
    }

    #[test]
    fn parses_graph_utc_timestamps_and_skips_invalid_values() {
        let valid = GraphTime {
            date_time: "2026-11-02T10:30:00Z".into(),
            time_zone: None,
        };
        let invalid = GraphTime {
            date_time: "not-a-date".into(),
            time_zone: None,
        };
        assert_eq!(
            parse_graph_datetime(&valid).unwrap().to_rfc3339(),
            "2026-11-02T10:30:00+00:00"
        );
        assert!(parse_graph_datetime(&invalid).is_none());
    }

    #[tokio::test]
    async fn callback_router_exchanges_tokens_syncs_and_rejects_replay() {
        let Ok(database_url) = env::var("PARETO_TEST_DATABASE_URL") else {
            eprintln!("skipping PostgreSQL router fixture: PARETO_TEST_DATABASE_URL is unset");
            return;
        };
        use axum::http::{header, StatusCode};
        use axum::{body::Body, http::Request as HttpRequest};
        use sqlx::{postgres::PgConnectOptions, postgres::PgPoolOptions};
        use std::str::FromStr;
        use tower::ServiceExt;

        let mock = Router::new()
            .route("/token", post(|| async { Json(json!({"access_token":"fixture-access","refresh_token":"fixture-refresh","expires_in":3600})) }))
            .route("/v1.0/me", get(|| async { Json(json!({"mail":"fixture@example.test"})) }))
            .route("/v1.0/me/calendarView", get(|| async { Json(json!({"value":[]})) }));
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let provider_base = format!("http://{}", listener.local_addr().unwrap());
        let provider_task = tokio::spawn(async move { axum::serve(listener, mock).await.unwrap() });

        let admin = PgPoolOptions::new()
            .max_connections(2)
            .connect(&database_url)
            .await
            .unwrap();
        let mut random = [0_u8; 8];
        getrandom::getrandom(&mut random).unwrap();
        let schema = format!(
            "pareto_it_{}",
            random
                .iter()
                .map(|b| format!("{b:02x}"))
                .collect::<String>()
        );
        sqlx::query(&format!("CREATE SCHEMA {schema}"))
            .execute(&admin)
            .await
            .unwrap();
        let options = PgConnectOptions::from_str(&database_url)
            .unwrap()
            .options([("search_path", schema.as_str())]);
        let db = PgPoolOptions::new()
            .max_connections(2)
            .connect_with(options)
            .await
            .unwrap();
        sqlx::raw_sql("CREATE TABLE companies(id INTEGER PRIMARY KEY,is_active BOOLEAN NOT NULL); CREATE TABLE \"user\"(id TEXT PRIMARY KEY,\"isSuperuser\" BOOLEAN NOT NULL DEFAULT FALSE); CREATE TABLE user_companies(company_id INTEGER,user_id TEXT); CREATE TABLE team_companies(company_id INTEGER,team_id TEXT); CREATE TABLE team_members(team_id TEXT,user_id TEXT); CREATE TABLE microsoft_oauth_states(state_hash BYTEA PRIMARY KEY,company_id INTEGER,user_id TEXT,user_email TEXT,expires_at TIMESTAMPTZ,consumed_at TIMESTAMPTZ); CREATE TABLE microsoft_integrations(id SERIAL PRIMARY KEY,company_id INTEGER UNIQUE,user_email TEXT,tenant_id TEXT,access_token TEXT,refresh_token TEXT,token_expires_at TIMESTAMPTZ,scopes TEXT,is_active BOOLEAN,last_synced_at TIMESTAMPTZ,created_at TIMESTAMPTZ,updated_at TIMESTAMPTZ); CREATE TABLE calendar_events(id SERIAL PRIMARY KEY,company_id INTEGER,title TEXT,description TEXT,start_date TIMESTAMPTZ,end_date TIMESTAMPTZ,event_type TEXT,meet_url TEXT,platform TEXT,external_id TEXT,created_at TIMESTAMPTZ,updated_at TIMESTAMPTZ); CREATE UNIQUE INDEX uq_calendar_events_company_external ON calendar_events(company_id,external_id) WHERE external_id IS NOT NULL;")
            .execute(&db).await.unwrap();
        sqlx::query("INSERT INTO companies VALUES (77,TRUE)")
            .execute(&db)
            .await
            .unwrap();
        sqlx::query(r#"INSERT INTO "user" VALUES ('user-abc',TRUE)"#)
            .execute(&db)
            .await
            .unwrap();
        sqlx::query("INSERT INTO user_companies VALUES (77,'user-abc')")
            .execute(&db)
            .await
            .unwrap();
        let callback_state = "fixture-state-not-a-company-id";
        sqlx::query("INSERT INTO microsoft_oauth_states(state_hash,company_id,user_id,user_email,expires_at) VALUES ($1,77,'user-abc','origin@example.test',now()+interval '5 minutes')")
            .bind(state_hash(callback_state)).execute(&db).await.unwrap();

        let previous = [
            ("MICROSOFT_CLIENT_ID", env::var("MICROSOFT_CLIENT_ID").ok()),
            (
                "MICROSOFT_CLIENT_SECRET",
                env::var("MICROSOFT_CLIENT_SECRET").ok(),
            ),
            (
                "MICROSOFT_REDIRECT_URI",
                env::var("MICROSOFT_REDIRECT_URI").ok(),
            ),
            ("MICROSOFT_TOKEN_URL", env::var("MICROSOFT_TOKEN_URL").ok()),
            (
                "MICROSOFT_GRAPH_BASE_URL",
                env::var("MICROSOFT_GRAPH_BASE_URL").ok(),
            ),
            ("FRONTEND_URL", env::var("FRONTEND_URL").ok()),
        ];
        env::set_var("MICROSOFT_CLIENT_ID", "fixture-client");
        env::set_var("MICROSOFT_CLIENT_SECRET", "fixture-secret");
        env::set_var("MICROSOFT_REDIRECT_URI", "http://localhost/callback");
        env::set_var("MICROSOFT_TOKEN_URL", format!("{provider_base}/token"));
        env::set_var("MICROSOFT_GRAPH_BASE_URL", format!("{provider_base}/v1.0"));
        env::set_var("FRONTEND_URL", "http://frontend.test");

        let app = super::router().with_state(Arc::new(AppState {
            db: db.clone(),
            jwks_url: String::new(),
            issuer: String::new(),
            client: reqwest::Client::new(),
        }));
        let request = || {
            HttpRequest::builder()
            .uri(format!("/api/v1/integrations/microsoft/callback?state={callback_state}&code=fixture-code"))
            .body(Body::empty()).unwrap()
        };
        let first = app.clone().oneshot(request()).await.unwrap();
        assert_eq!(first.status(), StatusCode::SEE_OTHER);
        assert_eq!(
            first.headers().get(header::LOCATION).unwrap(),
            "http://frontend.test/tarefas/calendario?sync=success&provider=microsoft"
        );
        let second = app.oneshot(request()).await.unwrap();
        assert_eq!(
            second.headers().get(header::LOCATION).unwrap(),
            "http://frontend.test/tarefas/calendario?error=invalid_or_expired_state"
        );
        let connected: bool =
            sqlx::query("SELECT is_active FROM microsoft_integrations WHERE company_id=77")
                .fetch_one(&db)
                .await
                .unwrap()
                .try_get(0)
                .unwrap();
        assert!(connected);

        for (key, value) in previous {
            if let Some(value) = value {
                env::set_var(key, value);
            } else {
                env::remove_var(key);
            }
        }
        provider_task.abort();
        db.close().await;
        sqlx::query(&format!("DROP SCHEMA {schema} CASCADE"))
            .execute(&admin)
            .await
            .unwrap();
        admin.close().await;
    }
}
