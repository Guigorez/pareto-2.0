//! HTTP CRUD and realtime transport for operation notes.
use crate::{authenticate, authorized_actor, AppState};
use axum::{
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        Path, Query, State,
    },
    http::{header, HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{delete, get},
    Json, Router,
};
use chrono::Utc;
use jsonwebtoken::{decode, encode, Algorithm, DecodingKey, EncodingKey, Header, Validation};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sqlx::Row;
use std::{
    collections::{BTreeSet, HashMap},
    env,
    sync::{Arc, Mutex, OnceLock},
    time::Duration,
};
use tokio::sync::broadcast;

const REALTIME_CHANNEL: &str = "purchase_operation_chat";
const REALTIME_TTL_SECONDS: usize = 60;
static HUB: OnceLock<Mutex<HashMap<String, broadcast::Sender<Value>>>> = OnceLock::new();

const CATEGORIES: [&str; 5] = ["geral", "logistica", "financeiro", "documentos", "urgente"];
const NOTE_SELECT: &str = "SELECT n.*,n.id::bigint AS note_id,n.operation_id::bigint AS note_operation_id,u.name,u.image FROM purchase_operation_notes n LEFT JOIN \"user\" u ON u.id=n.author_id";
const AUDIT_INSERT: &str = "INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,source_client,created_at) VALUES(now(),$1,'user',$2,(SELECT name FROM \"user\" WHERE id=$2),$3,'operation_note',$4,$5,'success',$6,'web',now())";
#[derive(Debug)]
enum Err {
    Unauthorized,
    Forbidden,
    NotFound,
    Bad(String),
    Internal,
}
impl IntoResponse for Err {
    fn into_response(self) -> Response {
        let (s, m) = match self {
            Self::Unauthorized => (StatusCode::UNAUTHORIZED, "Unauthorized".to_owned()),
            Self::Forbidden => (StatusCode::FORBIDDEN, "Permission denied".to_owned()),
            Self::NotFound => (
                StatusCode::NOT_FOUND,
                "Operation or note not found".to_owned(),
            ),
            Self::Bad(m) => (StatusCode::BAD_REQUEST, m),
            Self::Internal => (
                StatusCode::INTERNAL_SERVER_ERROR,
                "internal server error".to_owned(),
            ),
        };
        (s, Json(json!({"detail":m}))).into_response()
    }
}
type R<T> = Result<T, Err>;
#[derive(Deserialize)]
struct List {
    limit: Option<i64>,
    before_id: Option<i64>,
    since_id: Option<i64>,
    category: Option<String>,
}
#[derive(Deserialize)]
struct Input {
    content: String,
    #[serde(default = "default_category")]
    category: String,
    #[serde(default = "default_mentions")]
    mentions: String,
    client_id: Option<String>,
}
fn default_category() -> String {
    "geral".into()
}
fn default_mentions() -> String {
    "[]".into()
}
pub(crate) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(
            "/api/v1/purchase/operations/users/mentionable",
            get(mentionable),
        )
        .route(
            "/api/v1/purchase/operations/:operation_id/notes/counts",
            get(counts),
        )
        .route(
            "/api/v1/purchase/operations/:operation_id/notes",
            get(list).post(create),
        )
        .route(
            "/api/v1/purchase/operations/:operation_id/notes/realtime-session",
            axum::routing::post(create_realtime_session),
        )
        .route(
            "/api/v1/purchase/operations/:operation_id/notes/ws",
            get(notes_websocket),
        )
        .route(
            "/api/v1/purchase/operations/:operation_id/notes/:note_id",
            delete(remove).put(update),
        )
}

#[derive(Serialize, Deserialize)]
struct RealtimeClaims {
    #[serde(rename = "type")]
    ticket_type: String,
    channel: String,
    company_id: i64,
    resource_id: i64,
    sub: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    clerk_sub: Option<String>,
    iat: usize,
    exp: usize,
}

fn realtime_secret() -> Result<String, Err> {
    env::var("SECRET_KEY")
        .ok()
        .filter(|secret| !secret.trim().is_empty())
        .ok_or(Err::Internal)
}

fn prune_empty(channels: &mut HashMap<String, broadcast::Sender<Value>>) {
    channels.retain(|_, sender| sender.receiver_count() > 0);
}

fn hub_subscribe(key: &str) -> (broadcast::Sender<Value>, broadcast::Receiver<Value>) {
    let hub = HUB.get_or_init(|| Mutex::new(HashMap::new()));
    let mut channels = hub.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    prune_empty(&mut channels);
    let sender = channels
        .entry(key.to_owned())
        .or_insert_with(|| broadcast::channel(128).0)
        .clone();
    let receiver = sender.subscribe();
    (sender, receiver)
}

#[cfg(test)]
fn hub_sender(key: &str) -> broadcast::Sender<Value> {
    hub_subscribe(key).0
}

fn prune_hub_key(key: &str) {
    let hub = HUB.get_or_init(|| Mutex::new(HashMap::new()));
    let mut channels = hub.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    let empty = channels
        .get(key)
        .is_some_and(|sender| sender.receiver_count() == 0);
    if empty {
        channels.remove(key);
    }
}

fn chat_key(company: i64, operation: i64) -> String {
    format!("{REALTIME_CHANNEL}:{company}:{operation}")
}

fn ticket_matches(claims: &RealtimeClaims, operation_id: i64) -> bool {
    claims.ticket_type == "realtime_ticket"
        && claims.channel == REALTIME_CHANNEL
        && claims.resource_id == operation_id
        && !claims.sub.is_empty()
        && claims
            .clerk_sub
            .as_deref()
            .is_none_or(|sub| !sub.is_empty())
}

fn publish(company: i64, operation: i64, event: Value) {
    let key = chat_key(company, operation);
    let hub = HUB.get_or_init(|| Mutex::new(HashMap::new()));
    let mut channels = hub.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    prune_empty(&mut channels);
    if let Some(sender) = channels.get(&key) {
        let _ = sender.send(event);
    }
}

async fn create_realtime_session(
    State(s): State<Arc<AppState>>,
    h: HeaderMap,
    Path(operation_id): Path<i64>,
) -> R<Json<Value>> {
    let (company_id, clerk_sub, user_id) = context(&h, &s, false).await?;
    operation(&s, company_id, operation_id).await?;
    let now = Utc::now().timestamp().max(0) as usize;
    let claims = RealtimeClaims {
        ticket_type: "realtime_ticket".into(),
        channel: REALTIME_CHANNEL.into(),
        company_id,
        resource_id: operation_id,
        sub: user_id,
        clerk_sub: Some(clerk_sub),
        iat: now,
        exp: now + REALTIME_TTL_SECONDS,
    };
    let token = encode(
        &Header::new(Algorithm::HS256),
        &claims,
        &EncodingKey::from_secret(realtime_secret()?.as_bytes()),
    )
    .map_err(|_| Err::Internal)?;
    Ok(Json(
        json!({"ticket":token,"expires_in":REALTIME_TTL_SECONDS}),
    ))
}

async fn notes_websocket(
    State(s): State<Arc<AppState>>,
    Path(operation_id): Path<i64>,
    headers: HeaderMap,
    ws: WebSocketUpgrade,
) -> Response {
    if !websocket_origin_allowed(&headers) {
        return (
            StatusCode::FORBIDDEN,
            Json(json!({"detail":"Origin not allowed"})),
        )
            .into_response();
    }
    ws.on_upgrade(move |socket| run_notes_socket(socket, s, operation_id))
}

fn websocket_origin_allowed(headers: &HeaderMap) -> bool {
    headers
        .get(header::ORIGIN)
        .is_some_and(crate::cors_origin_allowed)
}

async fn run_notes_socket(mut socket: WebSocket, state: Arc<AppState>, operation_id: i64) {
    let authentication = tokio::time::timeout(Duration::from_secs(10), socket.recv()).await;
    let Ok(Some(Ok(Message::Text(text)))) = authentication else {
        let _ = socket
            .send(Message::Close(Some(axum::extract::ws::CloseFrame {
                code: 4401,
                reason: "Authentication required".into(),
            })))
            .await;
        return;
    };
    let Ok(message) = serde_json::from_str::<Value>(&text) else {
        close_socket(&mut socket, 4401, "Invalid authentication").await;
        return;
    };
    if message.get("type").and_then(Value::as_str) != Some("authenticate") {
        close_socket(&mut socket, 4401, "Invalid authentication").await;
        return;
    }
    let Some(ticket) = message.get("ticket").and_then(Value::as_str) else {
        close_socket(&mut socket, 4401, "Invalid ticket").await;
        return;
    };
    let secret = match realtime_secret() {
        Ok(secret) => secret,
        Err(_) => {
            close_socket(&mut socket, 1011, "Realtime unavailable").await;
            return;
        }
    };
    let mut validation = Validation::new(Algorithm::HS256);
    validation.validate_exp = true;
    validation.leeway = 0;
    let claims = match decode::<RealtimeClaims>(
        ticket,
        &DecodingKey::from_secret(secret.as_bytes()),
        &validation,
    ) {
        Ok(claims) => claims.claims,
        Err(_) => {
            close_socket(&mut socket, 4401, "Invalid or expired ticket").await;
            return;
        }
    };
    if !ticket_matches(&claims, operation_id) {
        close_socket(&mut socket, 4401, "Ticket does not match operation").await;
        return;
    }
    if !socket_user_authorized(&state, &claims).await {
        close_socket(&mut socket, 4403, "Access denied").await;
        return;
    }
    let key = chat_key(claims.company_id, operation_id);
    let (sender, mut receiver) = hub_subscribe(&key);
    let online_count = sender.receiver_count();
    let _ = socket.send(Message::Text(json!({"type":"connection.ready","operation_id":operation_id,"online_count":online_count}).to_string().into())).await;
    let _ = sender.send(
        json!({"type":"presence.updated","operation_id":operation_id,"online_count":online_count}),
    );
    let mut revalidate = tokio::time::interval(Duration::from_secs(30));
    revalidate.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
    revalidate.tick().await;
    loop {
        tokio::select! {
            incoming = socket.recv() => match incoming {
                Some(Ok(Message::Text(text))) if serde_json::from_str::<Value>(&text).ok().and_then(|v| v.get("type").and_then(Value::as_str).map(str::to_owned)).as_deref() == Some("ping") => {
                    let _ = socket.send(Message::Text(json!({"type":"pong","server_time":Utc::now().to_rfc3339()}).to_string().into())).await;
                }
                Some(Ok(Message::Close(_))) | None | Some(Err(_)) => break,
                _ => {}
            },
            event = receiver.recv() => match event {
                Ok(value) => if socket.send(Message::Text(value.to_string().into())).await.is_err() { break; },
                Err(broadcast::error::RecvError::Lagged(_)) => {},
                Err(broadcast::error::RecvError::Closed) => break,
            },
            _ = revalidate.tick() => {
                if !socket_user_authorized(&state, &claims).await { close_socket(&mut socket, 4403, "Access revoked").await; break; }
            }
        }
    }
    drop(receiver);
    let online_count = sender.receiver_count();
    if online_count > 0 {
        let _ = sender.send(
            json!({"type":"presence.updated","operation_id":operation_id,"online_count":online_count}),
        );
    }
    prune_hub_key(&key);
}

async fn close_socket(socket: &mut WebSocket, code: u16, reason: &str) {
    let _ = socket
        .send(Message::Text(
            json!({"type":"connection.error","message":reason})
                .to_string()
                .into(),
        ))
        .await;
    let _ = socket
        .send(Message::Close(Some(axum::extract::ws::CloseFrame {
            code,
            reason: reason.to_owned().into(),
        })))
        .await;
}

async fn socket_user_authorized(state: &AppState, claims: &RealtimeClaims) -> bool {
    let user = match sqlx::query(
        r#"SELECT email, to_jsonb(u)->>'is_active' AS is_active_raw FROM "user" u WHERE id=$1"#,
    )
    .bind(&claims.sub)
    .fetch_optional(&state.db)
    .await
    {
        Ok(Some(user)) => user,
        _ => return false,
    };
    if matches!(
        user.try_get::<Option<String>, _>("is_active_raw")
            .ok()
            .flatten()
            .map(|v| v.trim().to_ascii_lowercase())
            .as_deref(),
        Some("false" | "0")
    ) {
        return false;
    }
    let operation_exists: bool = sqlx::query_scalar(
        "SELECT EXISTS(SELECT 1 FROM purchase_import_operation WHERE id=$1 AND company_id=$2)",
    )
    .bind(claims.resource_id)
    .bind(claims.company_id)
    .fetch_one(&state.db)
    .await
    .unwrap_or(false);
    if !operation_exists {
        return false;
    }
    let email: Option<String> = user.try_get("email").ok().flatten();
    if crate::is_explicit_superuser_email(email.as_deref()) {
        return true;
    }
    let member: bool = sqlx::query_scalar(r#"SELECT EXISTS(
        SELECT 1 FROM user_companies WHERE company_id=$1 AND user_id=$2
        UNION SELECT 1 FROM team_members tm JOIN team_companies tc ON tc.team_id=tm.team_id WHERE tc.company_id=$1 AND tm.user_id=$2
        UNION SELECT 1 FROM organization_team_memberships WHERE company_id=$1 AND user_id=$2 AND is_active=TRUE
    )"#).bind(claims.company_id).bind(&claims.sub).fetch_one(&state.db).await.unwrap_or(false);
    if !member {
        return false;
    }
    let resolved_clerk_sub = match claims
        .clerk_sub
        .as_deref()
        .filter(|value| !value.is_empty())
    {
        Some(sub) => sub.to_owned(),
        None => match sqlx::query_scalar::<_, String>(
            r#"SELECT "accountId" FROM "account" WHERE "userId"=$1 AND "providerId"='clerk' LIMIT 1"#,
        )
        .bind(&claims.sub)
        .fetch_optional(&state.db)
        .await
        {
            Ok(Some(account_id)) => account_id,
            _ => return false,
        },
    };
    for capability in [
        "procurement.view",
        "procurement.notes_manage",
        "procurement.operations_manage",
    ] {
        if super::supply::require_capability(
            &state.db,
            claims.company_id,
            &resolved_clerk_sub,
            capability,
        )
        .await
        .is_ok()
        {
            return true;
        }
    }
    false
}

async fn mentionable(State(s): State<Arc<AppState>>, h: HeaderMap) -> R<Json<Value>> {
    let (company, _, _) = match context(&h, &s, false).await {
        Ok(ctx) => ctx,
        Err(error) => return Err(error),
    };
    let rows = sqlx::query(r#"SELECT DISTINCT u.id,u.name,u.email,u.image AS avatar,u.nickname FROM "user" u WHERE u.id IN (SELECT uc.user_id FROM user_companies uc WHERE uc.company_id=$1 UNION SELECT tm.user_id FROM team_members tm JOIN team_companies tc ON tc.team_id=tm.team_id WHERE tc.company_id=$1 UNION SELECT otm.user_id FROM organization_team_memberships otm WHERE otm.company_id=$1 AND otm.is_active=TRUE) ORDER BY u.name ASC"#)
        .bind(company)
        .fetch_all(&s.db)
        .await
        .map_err(|_| Err::Internal)?;
    Ok(Json(Value::Array(rows.iter().map(|r| json!({
        "id": r.get::<String, _>("id"), "name": r.get::<Option<String>, _>("name"),
        "email": r.get::<Option<String>, _>("email"), "avatar": r.get::<Option<String>, _>("avatar"),
        "nickname": r.get::<Option<String>, _>("nickname")
    })).collect())))
}
async fn context(h: &HeaderMap, s: &AppState, write: bool) -> R<(i64, String, String)> {
    let clerk = authenticate(h, s).await.map_err(|_| Err::Unauthorized)?;
    let a = authorized_actor(h, s).await.map_err(|_| Err::Forbidden)?;
    if a.is_superuser {
        return Ok((a.company_id, clerk, a.user_id));
    }
    let capabilities: &[&str] = if write {
        &["procurement.notes_manage"]
    } else {
        &[
            "procurement.notes_manage",
            "procurement.operations_manage",
            "procurement.view",
        ]
    };
    let mut allowed = false;
    for capability in capabilities {
        match super::supply::require_capability(&s.db, a.company_id, &clerk, capability).await {
            Ok(()) => {
                allowed = true;
                break;
            }
            Err(response) if response.status() == StatusCode::FORBIDDEN => {}
            Err(_) => return Err(Err::Internal),
        }
    }
    if !allowed {
        return Err(Err::Forbidden);
    }
    Ok((a.company_id, clerk, a.user_id))
}
async fn operation(s: &AppState, c: i64, id: i64) -> R<String> {
    sqlx::query_scalar("SELECT name FROM purchase_import_operation WHERE id=$1 AND company_id=$2")
        .bind(id)
        .bind(c)
        .fetch_optional(&s.db)
        .await
        .map_err(|_| Err::Internal)?
        .ok_or(Err::NotFound)
}
fn effective_category(category: &str, content: &str) -> String {
    if category != "geral" {
        return category.to_owned();
    }
    for (prefix, cat) in [
        ("[LOG\u{00CD}STICA]", "logistica"),
        ("[LOGISTICA]", "logistica"),
        ("[FINANCEIRO]", "financeiro"),
        ("[DOCUMENTOS]", "documentos"),
        ("[URGENTE]", "urgente"),
    ] {
        if content.starts_with(prefix) {
            return cat.into();
        }
    }
    "geral".into()
}
fn note_json(r: &sqlx::postgres::PgRow) -> Value {
    let content: String = r.get("content");
    let category: String = r.get("category");
    let cat = effective_category(&category, &content);
    let content = if category == "geral" && cat != "geral" {
        content
            .split_once(']')
            .map(|(_, v)| v.trim().to_owned())
            .unwrap_or(content)
    } else {
        content
    };
    let created_at: chrono::NaiveDateTime = r.get("created_at");
    let edited_at: Option<chrono::NaiveDateTime> = r.get("edited_at");
    json!({"id":r.get::<i64,_>("note_id"),"operation_id":r.get::<i64,_>("note_operation_id"),"author_id":r.get::<String,_>("author_id"),"author_name":r.get::<Option<String>,_>("name").or_else(||r.get::<Option<String>,_>("author_name")).unwrap_or_else(||"Usuário".into()),"author_avatar":r.get::<Option<String>,_>("image"),"content":content,"category":cat,"mentions":r.get::<String,_>("mentions"),"created_at":created_at.and_utc().to_rfc3339(),"edited_at":edited_at.map(|v|v.and_utc().to_rfc3339()),"client_id":r.get::<Option<String>,_>("client_id")})
}
async fn list(
    State(s): State<Arc<AppState>>,
    h: HeaderMap,
    Path(id): Path<i64>,
    Query(q): Query<List>,
) -> R<Response> {
    let (c, _, _) = context(&h, &s, false).await?;
    operation(&s, c, id).await?;
    let limit = q.limit.unwrap_or(50).clamp(1, 500);
    let category = q.category.filter(|x| x != "all");
    let rows = sqlx::query(&format!(
        "{NOTE_SELECT} JOIN purchase_import_operation o ON o.id=n.operation_id AND o.company_id=$1 WHERE n.operation_id=$2 AND ($3::bigint IS NULL OR n.id<$3) AND ($4::bigint IS NULL OR n.id>=$4) AND ($5::text IS NULL OR CASE WHEN n.category<>'geral' THEN n.category WHEN n.content LIKE '[LOG\u{00CD}STICA]%' OR n.content LIKE '[LOGISTICA]%' THEN 'logistica' WHEN n.content LIKE '[FINANCEIRO]%' THEN 'financeiro' WHEN n.content LIKE '[DOCUMENTOS]%' THEN 'documentos' WHEN n.content LIKE '[URGENTE]%' THEN 'urgente' ELSE 'geral' END=$5) ORDER BY CASE WHEN $4::bigint IS NOT NULL THEN n.id END ASC,CASE WHEN $4::bigint IS NULL THEN n.id END DESC LIMIT $6"
    ))
    .bind(c).bind(id).bind(q.before_id).bind(q.since_id).bind(category).bind(limit+1).fetch_all(&s.db).await.map_err(|_|Err::Internal)?;
    let more = rows.len() > limit as usize;
    let mut rows = rows.into_iter().take(limit as usize).collect::<Vec<_>>();
    if q.since_id.is_none() {
        rows.reverse()
    }
    let vals = rows.iter().map(note_json).collect::<Vec<_>>();
    let mut out = Json(vals).into_response();
    out.headers_mut().insert(
        "x-has-more",
        if more { "true" } else { "false" }.parse().unwrap(),
    );
    if let Some(first) = rows.first() {
        out.headers_mut().insert(
            "x-oldest-id",
            first.get::<i64, _>("note_id").to_string().parse().unwrap(),
        );
    }
    if let Some(last) = rows.last() {
        out.headers_mut().insert(
            "x-newest-id",
            last.get::<i64, _>("note_id").to_string().parse().unwrap(),
        );
    }
    Ok(out)
}
async fn counts(
    State(s): State<Arc<AppState>>,
    h: HeaderMap,
    Path(id): Path<i64>,
) -> R<Json<Value>> {
    let (c, _, _) = context(&h, &s, false).await?;
    operation(&s, c, id).await?;
    let rows=sqlx::query("SELECT CASE WHEN category<>'geral' THEN category WHEN content LIKE '[LOG\u{00CD}STICA]%' OR content LIKE '[LOGISTICA]%' THEN 'logistica' WHEN content LIKE '[FINANCEIRO]%' THEN 'financeiro' WHEN content LIKE '[DOCUMENTOS]%' THEN 'documentos' WHEN content LIKE '[URGENTE]%' THEN 'urgente' ELSE 'geral' END category,count(*)::bigint amount FROM purchase_operation_notes WHERE operation_id=$1 GROUP BY 1").bind(id).fetch_all(&s.db).await.map_err(|_|Err::Internal)?;
    let mut cats = json!({"geral":0,"logistica":0,"financeiro":0,"documentos":0,"urgente":0});
    let mut total = 0i64;
    for r in rows {
        let k: String = r.get("category");
        let n: i64 = r.get("amount");
        total += n;
        if CATEGORIES.contains(&k.as_str()) {
            cats[&k] = json!(n)
        }
    }
    Ok(Json(json!({"total":total,"categories":cats})))
}
fn validate(input: &Input) -> R<(String, String, Vec<String>)> {
    let content = input.content.trim();
    if content.is_empty() || content.len() > 4000 {
        return Err(Err::Bad("content must contain 1 to 4000 characters".into()));
    }
    if !CATEGORIES.contains(&input.category.as_str()) {
        return Err(Err::Bad("invalid category".into()));
    }
    let ids: Vec<Value> = serde_json::from_str(&input.mentions)
        .map_err(|_| Err::Bad("mentions must be a JSON array".into()))?;
    if ids.len() > 20 {
        return Err(Err::Bad("mentions must contain at most 20 users".into()));
    }
    Ok((
        content.into(),
        input.category.clone(),
        ids.into_iter()
            .filter_map(|v| {
                v.as_str()
                    .map(str::to_owned)
                    .or_else(|| v.as_i64().map(|x| x.to_string()))
            })
            .collect(),
    ))
}
async fn valid_mentions(s: &AppState, c: i64, ids: Vec<String>, author: &str) -> R<Vec<String>> {
    let candidates: Vec<String> = ids.into_iter().filter(|id| id != author).collect();
    if candidates.is_empty() {
        return Ok(Vec::new());
    }
    let rows: Vec<String> = sqlx::query_scalar(
        "SELECT DISTINCT user_id FROM (
            SELECT user_id FROM user_companies
              WHERE company_id=$1 AND user_id = ANY($2)
            UNION
            SELECT tm.user_id FROM team_members tm
              JOIN team_companies tc ON tc.team_id=tm.team_id
              WHERE tc.company_id=$1 AND tm.user_id = ANY($2)
            UNION
            SELECT user_id FROM organization_team_memberships
              WHERE company_id=$1 AND is_active=TRUE AND user_id = ANY($2)
        ) valid_users",
    )
    .bind(c)
    .bind(&candidates)
    .fetch_all(&s.db)
    .await
    .map_err(|_| Err::Internal)?;
    let out: BTreeSet<String> = rows.into_iter().collect();
    Ok(out.into_iter().take(20).collect())
}
async fn create(
    State(s): State<Arc<AppState>>,
    h: HeaderMap,
    Path(id): Path<i64>,
    Json(input): Json<Input>,
) -> R<Json<Value>> {
    let (c, _, author) = context(&h, &s, true).await?;
    let name = operation(&s, c, id).await?;
    let (content, category, mentions) = validate(&input)?;
    let mentions = valid_mentions(&s, c, mentions, &author).await?;
    if let Some(cid) = input.client_id.as_deref().filter(|x| !x.is_empty()) {
        if cid.len() > 100 {
            return Err(Err::Bad("client_id is too long".into()));
        }
        let existing = sqlx::query(&format!(
            "{NOTE_SELECT} WHERE n.operation_id=$1 AND n.author_id=$2 AND n.client_id=$3"
        ))
        .bind(id)
        .bind(&author)
        .bind(cid)
        .fetch_optional(&s.db)
        .await
        .map_err(|_| Err::Internal)?;
        if let Some(r) = existing {
            if r.get::<String, _>("content") == content
                && r.get::<String, _>("category") == category
            {
                return Ok(Json(note_json(&r)));
            }
            return Err(Err::Bad(
                "idempotency key conflicts with existing message".into(),
            ));
        }
    }
    let mut tx = s.db.begin().await.map_err(|_| Err::Internal)?;
    let row=sqlx::query("INSERT INTO purchase_operation_notes(operation_id,author_id,author_name,content,category,mentions,client_id,created_at) VALUES($1,$2,(SELECT name FROM \"user\" WHERE id=$2),$3,$4,$5,$6,now()) RETURNING id::bigint AS note_id,author_name").bind(id).bind(&author).bind(&content).bind(&category).bind(serde_json::to_string(&mentions).unwrap()).bind(input.client_id).fetch_one(&mut *tx).await.map_err(|_|Err::Internal)?;
    let note_id: i64 = row.get("note_id");
    let author_name: &str = row.try_get("author_name").map_err(|_| Err::Internal)?;
    for target in &mentions {
        notify_mention(&mut tx, c, id, target, author_name, &name).await?;
    }
    let note_id_text = note_id.to_string();
    insert_audit_event(
        &mut tx,
        c,
        &author,
        "purchase.operation_note_created",
        &note_id_text,
        &name,
        json!({"operation_id":id,"content_length":content.len(),"mentions_length":mentions.len()}),
    )
    .await?;
    tx.commit().await.map_err(|_| Err::Internal)?;
    let note = fetch_note(&s.db, note_id).await?;
    publish(
        c,
        id,
        json!({"type":"message.created","operation_id":id,"message":note}),
    );
    Ok(Json(note))
}
async fn remove(
    State(s): State<Arc<AppState>>,
    h: HeaderMap,
    Path((id, nid)): Path<(i64, i64)>,
) -> R<Json<Value>> {
    let (c, _, author) = context(&h, &s, true).await?;
    operation(&s, c, id).await?;
    let mut tx = s.db.begin().await.map_err(|_| Err::Internal)?;
    let r=sqlx::query("DELETE FROM purchase_operation_notes n USING purchase_import_operation o WHERE n.id=$1 AND n.operation_id=$2 AND o.id=n.operation_id AND o.company_id=$3 AND n.author_id=$4 RETURNING n.id::bigint AS note_id").bind(nid).bind(id).bind(c).bind(&author).fetch_optional(&mut *tx).await.map_err(|_|Err::Internal)?.ok_or(Err::NotFound)?;
    let note_id = r.get::<i64, _>("note_id");
    let note_id_text = note_id.to_string();
    let operation_label = id.to_string();
    insert_audit_event(
        &mut tx,
        c,
        &author,
        "purchase.operation_note_deleted",
        &note_id_text,
        &operation_label,
        json!({"operation_id": id}),
    )
    .await?;
    tx.commit().await.map_err(|_| Err::Internal)?;
    publish(
        c,
        id,
        json!({"type":"message.deleted","operation_id":id,"message_id":note_id}),
    );
    Ok(Json(json!({"ok":true})))
}
async fn update(
    State(s): State<Arc<AppState>>,
    h: HeaderMap,
    Path((id, nid)): Path<(i64, i64)>,
    Json(input): Json<Input>,
) -> R<Json<Value>> {
    let (c, _, author) = context(&h, &s, true).await?;
    let name = operation(&s, c, id).await?;
    let (content, category, mentions) = validate(&input)?;
    let mentions = valid_mentions(&s, c, mentions, &author).await?;
    let mut tx = s.db.begin().await.map_err(|_| Err::Internal)?;
    let previous = sqlx::query("SELECT n.mentions,n.author_name FROM purchase_operation_notes n JOIN purchase_import_operation o ON o.id=n.operation_id AND o.company_id=$3 WHERE n.id=$1 AND n.operation_id=$2 AND n.author_id=$4 AND n.created_at>=now()-interval '135 seconds' FOR UPDATE")
        .bind(nid).bind(id).bind(c).bind(&author).fetch_optional(&mut *tx).await.map_err(|_| Err::Internal)?.ok_or(Err::NotFound)?;
    let old_mentions: Vec<String> =
        serde_json::from_str(previous.get::<String, _>("mentions").as_str()).unwrap_or_default();
    let author_name: &str = previous.try_get("author_name").map_err(|_| Err::Internal)?;
    for target in mentions
        .iter()
        .filter(|target| !old_mentions.contains(target))
    {
        notify_mention(&mut tx, c, id, target, author_name, &name).await?;
    }
    let row=sqlx::query("UPDATE purchase_operation_notes n SET content=$5,category=$6,mentions=$7,edited_at=now() FROM purchase_import_operation o WHERE n.id=$1 AND n.operation_id=$2 AND o.id=n.operation_id AND o.company_id=$3 AND n.author_id=$4 AND n.created_at>=now()-interval '135 seconds' RETURNING n.id::bigint AS note_id").bind(nid).bind(id).bind(c).bind(&author).bind(&content).bind(&category).bind(serde_json::to_string(&mentions).unwrap()).fetch_optional(&mut *tx).await.map_err(|_|Err::Internal)?.ok_or(Err::NotFound)?;
    let note_id = row.get::<i64, _>("note_id");
    let note_id_text = note_id.to_string();
    insert_audit_event(
        &mut tx,
        c,
        &author,
        "purchase.operation_note_updated",
        &note_id_text,
        &name,
        json!({"operation_id":id,"fields":["content","mentions"],"content_length":{"after":content.len()},"mentions_length":{"after":mentions.len()}}),
    )
    .await?;
    tx.commit().await.map_err(|_| Err::Internal)?;
    let note = fetch_note(&s.db, note_id).await?;
    publish(
        c,
        id,
        json!({"type":"message.updated","operation_id":id,"message":note}),
    );
    Ok(Json(note))
}

async fn fetch_note(pool: &sqlx::PgPool, note_id: i64) -> R<Value> {
    let row = sqlx::query(&format!("{NOTE_SELECT} WHERE n.id=$1"))
        .bind(note_id)
        .fetch_one(pool)
        .await
        .map_err(|_| Err::Internal)?;
    Ok(note_json(&row))
}

async fn insert_audit_event(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    company_id: i64,
    actor_id: &str,
    action: &str,
    entity_id: &str,
    entity_label: &str,
    changes: Value,
) -> R<()> {
    sqlx::query(AUDIT_INSERT)
        .bind(company_id)
        .bind(actor_id)
        .bind(action)
        .bind(entity_id)
        .bind(entity_label)
        .bind(changes.to_string())
        .execute(&mut **tx)
        .await
        .map_err(|_| Err::Internal)?;
    Ok(())
}

async fn notify_mention(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    company_id: i64,
    operation_id: i64,
    target: &str,
    author_name: &str,
    operation_name: &str,
) -> R<()> {
    sqlx::query("INSERT INTO notifications(company_id,user_id,title,message,type,entity_type,entity_id,url,created_at) VALUES($1,$2,'Nova menção em Operação',$3,'info','operation',$4,$5,now())")
        .bind(company_id)
        .bind(target)
        .bind(format!("{author_name} mencionou você na operação {operation_name}"))
        .bind(operation_id)
        .bind(format!("/compras/planejamento?operationId={operation_id}&tab=notas"))
        .execute(&mut **tx).await.map_err(|_| Err::Internal)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::http::HeaderValue;

    fn test_claims() -> RealtimeClaims {
        RealtimeClaims {
            ticket_type: "realtime_ticket".into(),
            channel: REALTIME_CHANNEL.into(),
            company_id: 12,
            resource_id: 34,
            sub: "user-56".into(),
            clerk_sub: Some("clerk-78".into()),
            iat: 1_800_000_000,
            exp: 1_800_000_060,
        }
    }

    #[test]
    fn realtime_ticket_is_signed_and_bound_to_company_user_operation_and_expiry() {
        let secret = b"local test secret; never used as a configured fallback";
        let token = encode(
            &Header::new(Algorithm::HS256),
            &test_claims(),
            &EncodingKey::from_secret(secret),
        )
        .unwrap();
        let mut validation = Validation::new(Algorithm::HS256);
        validation.validate_exp = false;
        let claims =
            decode::<RealtimeClaims>(&token, &DecodingKey::from_secret(secret), &validation)
                .unwrap()
                .claims;
        assert_eq!(claims.ticket_type, "realtime_ticket");
        assert_eq!(claims.channel, REALTIME_CHANNEL);
        assert_eq!((claims.company_id, claims.resource_id), (12, 34));
        assert_eq!(
            (claims.sub.as_str(), claims.clerk_sub.as_deref()),
            ("user-56", Some("clerk-78"))
        );
        assert_eq!(claims.exp - claims.iat, REALTIME_TTL_SECONDS);
        assert!(ticket_matches(&claims, 34));
        assert!(!ticket_matches(&claims, 35));
        assert!(decode::<RealtimeClaims>(
            &token,
            &DecodingKey::from_secret(b"different secret"),
            &validation
        )
        .is_err());

        let python_compat = RealtimeClaims {
            clerk_sub: None,
            ..test_claims()
        };
        assert!(ticket_matches(&python_compat, 34));
    }

    #[test]
    fn realtime_ticket_expiration_is_enforced() {
        let mut claims = test_claims();
        claims.iat = 1;
        claims.exp = 2;
        let secret = b"local test secret";
        let token = encode(
            &Header::new(Algorithm::HS256),
            &claims,
            &EncodingKey::from_secret(secret),
        )
        .unwrap();
        let mut validation = Validation::new(Algorithm::HS256);
        validation.leeway = 0;
        assert!(
            decode::<RealtimeClaims>(&token, &DecodingKey::from_secret(secret), &validation)
                .is_err()
        );
    }

    #[tokio::test]
    async fn operation_chat_broadcasts_are_isolated_by_company_and_operation() {
        let mut first = hub_sender(&chat_key(99001, 99002)).subscribe();
        let mut other = hub_sender(&chat_key(99001, 99003)).subscribe();
        publish(99001, 99002, json!({"type":"message.created"}));
        assert_eq!(first.recv().await.unwrap()["type"], "message.created");
        assert!(
            tokio::time::timeout(Duration::from_millis(10), other.recv())
                .await
                .is_err()
        );
    }

    #[test]
    fn websocket_origin_uses_the_same_allowlist_as_http_cors() {
        let mut headers = HeaderMap::new();
        headers.insert(header::ORIGIN, HeaderValue::from_static("null"));
        assert!(!websocket_origin_allowed(&headers));
        headers.remove(header::ORIGIN);
        assert!(!websocket_origin_allowed(&headers));
    }

    #[test]
    fn payload_validation_and_category_compatibility() {
        let input = Input {
            content: "  synthetic message  ".into(),
            category: "geral".into(),
            mentions: r#"["u_a", "u_a", "u_b"]"#.into(),
            client_id: None,
        };
        let (content, category, mentions) = validate(&input).unwrap();
        assert_eq!(content, "synthetic message");
        assert_eq!(category, "geral");
        assert_eq!(mentions, ["u_a", "u_a", "u_b"]);
        assert_eq!(effective_category("geral", "[URGENTE] prazo"), "urgente");
        assert_eq!(effective_category("financeiro", "texto"), "financeiro");
    }

    #[test]
    fn invalid_and_oversized_payloads_are_rejected() {
        let empty = Input {
            content: "   ".into(),
            category: "geral".into(),
            mentions: "[]".into(),
            client_id: None,
        };
        assert!(validate(&empty).is_err());
        let too_many_mentions = Input {
            content: "fixture".into(),
            category: "geral".into(),
            mentions: serde_json::to_string(&(0..21).map(|i| format!("u{i}")).collect::<Vec<_>>())
                .unwrap(),
            client_id: None,
        };
        assert!(validate(&too_many_mentions).is_err());
    }
}
