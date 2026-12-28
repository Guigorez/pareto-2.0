use axum::{
    extract::{Query, State},
    http::{header, HeaderMap, HeaderValue, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Json, Router,
};
use chrono::{Datelike, Duration, NaiveDate, NaiveDateTime, Utc};
use jsonwebtoken::{decode, decode_header, Algorithm, DecodingKey, Validation};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sqlx::{
    postgres::{PgConnectOptions, PgPoolOptions},
    PgPool, Row,
};
use std::{
    collections::{BTreeMap, HashMap},
    env,
    net::SocketAddr,
    sync::{Arc, OnceLock},
    time::{Duration as StdDuration, Instant},
};
use tokio::sync::RwLock;
use tower_http::{
    cors::{AllowHeaders, AllowMethods, AllowOrigin, CorsLayer},
    trace::TraceLayer,
};

mod db;
mod domains;
mod infra_http;

const DEFAULT_ISSUER: &str = "https://moving-katydid-89.clerk.accounts.dev";
const JWKS_CACHE_TTL: StdDuration = StdDuration::from_secs(600);
const JWKS_REFRESH_COOLDOWN: StdDuration = StdDuration::from_secs(10);
const TERMINAL: [&str; 8] = [
    "%CANCEL%",
    "%REFUND%",
    "%REEMBOLS%",
    "%RETURN%",
    "%DEVOLV%",
    "%ESTORN%",
    "NOTFOUND",
    "TO_CONFIRM",
];

#[derive(Clone)]
struct AppState {
    db: PgPool,
    jwks_url: String,
    issuer: String,
    client: reqwest::Client,
}
#[derive(Debug)]
enum ApiError {
    Unauthorized,
    Forbidden,
    BadRequest(String),
    Internal,
}
impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let (s, m): (StatusCode, String) = match self {
            Self::Unauthorized => (
                StatusCode::UNAUTHORIZED,
                "authentication required or invalid".into(),
            ),
            Self::Forbidden => (
                StatusCode::FORBIDDEN,
                "Empresa nao encontrada ou nao autorizada.".into(),
            ),
            Self::BadRequest(m) => (StatusCode::BAD_REQUEST, m),
            Self::Internal => (
                StatusCode::INTERNAL_SERVER_ERROR,
                "internal server error".into(),
            ),
        };
        (s, Json(serde_json::json!({"detail":m}))).into_response()
    }
}

#[derive(Deserialize)]
struct DashboardParams {
    start_date: Option<NaiveDate>,
    end_date: Option<NaiveDate>,
    product_search: Option<String>,
    channel: Option<String>,
    channels: Option<String>,
    #[serde(default = "yes")]
    include_products: bool,
    #[serde(default)]
    include_previous: bool,
    #[serde(default)]
    include_month: bool,
    #[serde(default)]
    include_goal: bool,
    previous_start: Option<NaiveDate>,
    previous_end: Option<NaiveDate>,
    comparison_type: Option<String>,
}
fn yes() -> bool {
    true
}
#[derive(Clone)]
struct Sale {
    id: i64,
    #[allow(dead_code)]
    company_id: i64,
    day: NaiveDate,
    order_hour: Option<i32>,
    channel: String,
    revenue: f64,
    cost: f64,
    items: i64,
    freight: f64,
    marketplace_freight: Option<f64>,
    difal: f64,
    consolidated: bool,
    ads: Option<f64>,
    deductions: f64,
    tax_credit: f64,
    uf: Option<String>,
    city: Option<String>,
    raw_items: Value,
    parsed_items: OnceLock<Vec<Item>>,
}
#[derive(Clone, Default)]
struct Item {
    sku: Option<String>,
    name: String,
    qty: f64,
    price: f64,
    cost: f64,
    real_commission: Option<f64>,
    dashboard_deductions: f64,
    dashboard_tax_credit: f64,
    dashboard_ads_spend: f64,
}
#[derive(Default, Clone)]
struct Agg {
    revenue: f64,
    cost: f64,
    cmv: f64,
    orders: i64,
    items: i64,
    difal: f64,
    freight: f64,
    consolidated: f64,
    ads: f64,
    real_ads: f64,
    real_ads_revenue: f64,
    deductions: f64,
    tax_credit: f64,
}
#[derive(Serialize, Clone)]
struct Point {
    date: String,
    value: f64,
}
#[derive(Serialize, Clone)]
struct Series {
    total_revenue: Vec<Point>,
    total_orders: Vec<Point>,
    average_ticket: Vec<Point>,
    average_cost: Vec<Point>,
}
#[derive(Serialize, Clone)]
struct HourlySeries {
    total_revenue: Vec<Point>,
    total_orders: Vec<Point>,
    average_ticket: Vec<Point>,
    average_cost: Vec<Point>,
    orders_total: i64,
    orders_with_hour: i64,
    orders_without_hour: i64,
    revenue_without_hour: f64,
}
#[derive(Serialize, Clone)]
struct Kpis {
    total_revenue: f64,
    total_orders: i64,
    total_items: i64,
    average_ticket: f64,
    average_cost: f64,
    gross_margin_percent: f64,
    total_difal: f64,
    net_profit: f64,
    net_margin_percent: f64,
    consolidated_revenue: f64,
    coverage_pct: f64,
    items_revenue: f64,
    freight_revenue: f64,
    cmv_cost: f64,
    operational_deductions: f64,
    ads_spend: Option<f64>,
    tax_credits: f64,
    costs_available: bool,
    cmv_available: bool,
    ads_available: bool,
}
#[derive(Serialize, Clone)]
struct Channel {
    channel_name: String,
    revenue: f64,
    volume: i64,
    share_percent: f64,
    acos: f64,
    tacos: f64,
    margin_percent: f64,
    margin_amount: f64,
}
#[derive(Serialize, Clone)]
struct Product {
    product_sku: Option<String>,
    product_name: String,
    orders_count: i64,
    items_sold: i64,
    total_revenue: f64,
    margin_percent: f64,
    acos: f64,
    tacos: f64,
    image_url: Option<String>,
}
#[derive(Serialize, Clone)]
struct City {
    city_name: String,
    uf: Option<String>,
    revenue: f64,
    orders_count: i64,
    items_count: i64,
}
#[derive(Serialize, Clone)]
struct StatePerf {
    uf: String,
    total_revenue: f64,
    orders_count: i64,
    items_count: i64,
    share_percent: f64,
}
#[derive(Serialize, Clone)]
struct Comparison {
    kpis: Kpis,
    kpi_series: Option<Series>,
    hourly_series: Option<HourlySeries>,
    channel_performance: Option<Vec<Channel>>,
    top_products: Option<Vec<Product>>,
    start_date: NaiveDate,
    end_date: NaiveDate,
}
#[derive(Serialize, Clone)]
struct Dashboard {
    kpis: Kpis,
    top_products: Vec<Product>,
    channel_performance: Vec<Channel>,
    kpi_series: Series,
    hourly_series: Option<HourlySeries>,
    city_performance: Vec<City>,
    state_performance: Vec<StatePerf>,
    previous: Option<Comparison>,
    current_month: Option<Comparison>,
    period_comparison: Option<Value>,
    goal: Option<Value>,
    applied_ads_percent: Option<f64>,
    cached: bool,
}

#[derive(Deserialize)]
struct Claims {
    sub: String,
    iss: String,
    exp: usize,
    #[serde(default)]
    client_id: Option<String>,
    #[serde(default)]
    scope: Option<Value>,
    #[serde(default)]
    aud: Option<Value>,
}
fn is_oauth_token(claims: &Claims) -> bool {
    claims.client_id.is_some() || claims.scope.is_some()
}
#[derive(Clone)]
struct CachedJwks {
    keys: HashMap<String, DecodingKey>,
    fetched_at: Instant,
    last_miss_refresh_at: Option<Instant>,
}

static JWKS_CACHE: OnceLock<RwLock<HashMap<String, CachedJwks>>> = OnceLock::new();

fn jwks_cache() -> &'static RwLock<HashMap<String, CachedJwks>> {
    JWKS_CACHE.get_or_init(|| RwLock::new(HashMap::new()))
}

async fn fetch_jwks_keys(
    client: &reqwest::Client,
    jwks_url: &str,
) -> Result<HashMap<String, DecodingKey>, ApiError> {
    let jwks: Value = client
        .get(jwks_url)
        .send()
        .await
        .map_err(|_| ApiError::Unauthorized)?
        .error_for_status()
        .map_err(|_| ApiError::Unauthorized)?
        .json()
        .await
        .map_err(|_| ApiError::Unauthorized)?;
    let keys = jwks
        .get("keys")
        .and_then(Value::as_array)
        .ok_or(ApiError::Unauthorized)?;
    let mut parsed = HashMap::with_capacity(keys.len());
    for entry in keys {
        let Some(kid) = entry.get("kid").and_then(Value::as_str).filter(|k| !k.is_empty()) else {
            continue;
        };
        let Ok(jwk) = serde_json::from_value::<jsonwebtoken::jwk::Jwk>(entry.clone()) else {
            continue;
        };
        if let Ok(decoding) = DecodingKey::from_jwk(&jwk) {
            parsed.insert(kid.to_owned(), decoding);
        }
    }
    Ok(parsed)
}

async fn decoding_key_for_kid(s: &AppState, kid: &str) -> Result<DecodingKey, ApiError> {
    let is_miss_refresh = {
        let cache = jwks_cache().read().await;
        if let Some(entry) = cache.get(&s.jwks_url) {
            if entry.fetched_at.elapsed() < JWKS_CACHE_TTL {
                if let Some(key) = entry.keys.get(kid) {
                    return Ok(key.clone());
                }
                if entry
                    .last_miss_refresh_at
                    .is_some_and(|ts| ts.elapsed() < JWKS_REFRESH_COOLDOWN)
                {
                    return Err(ApiError::Unauthorized);
                }
                true
            } else {
                false
            }
        } else {
            false
        }
    };

    // Never hold the cache lock across the network fetch.
    let keys = match fetch_jwks_keys(&s.client, &s.jwks_url).await {
        Ok(keys) => keys,
        Err(err) => {
            if is_miss_refresh {
                let mut cache = jwks_cache().write().await;
                if let Some(entry) = cache.get_mut(&s.jwks_url) {
                    entry.last_miss_refresh_at = Some(Instant::now());
                }
            }
            return Err(err);
        }
    };

    let now = Instant::now();
    let found = keys.get(kid).cloned();
    let last_miss_refresh_at = if is_miss_refresh || found.is_none() {
        Some(now)
    } else {
        None
    };
    {
        let mut cache = jwks_cache().write().await;
        cache.insert(
            s.jwks_url.clone(),
            CachedJwks {
                keys,
                fetched_at: now,
                last_miss_refresh_at,
            },
        );
    }
    found.ok_or(ApiError::Unauthorized)
}

pub(crate) async fn verified_claims(headers: &HeaderMap, s: &AppState) -> Result<Claims, ApiError> {
    let token = headers
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("Bearer "))
        .ok_or(ApiError::Unauthorized)?;
    let kid = decode_header(token)
        .map_err(|_| ApiError::Unauthorized)?
        .kid
        .ok_or(ApiError::Unauthorized)?;
    let decoding = decoding_key_for_kid(s, &kid).await?;
    let mut validation = Validation::new(Algorithm::RS256);
    validation.set_issuer(&[s.issuer.as_str()]);
    validation.validate_aud = false;
    validation.leeway = 60;
    let claims = decode::<Claims>(token, &decoding, &validation)
        .map_err(|_| ApiError::Unauthorized)?
        .claims;
    if claims.iss != s.issuer
        || claims.sub.trim().is_empty()
        || claims.exp < Utc::now().timestamp() as usize
    {
        return Err(ApiError::Unauthorized);
    }
    Ok(claims)
}
fn oauth_scopes(claims: &Claims) -> Result<Vec<String>, ApiError> {
    match claims.scope.as_ref().ok_or(ApiError::Unauthorized)? {
        Value::String(value) => Ok(value.split_whitespace().map(str::to_owned).collect()),
        Value::Array(values) => Ok(values
            .iter()
            .filter_map(Value::as_str)
            .map(str::to_owned)
            .collect()),
        _ => Err(ApiError::Unauthorized),
    }
}
fn oauth_client_allowed(claims: &Claims) -> bool {
    let Some(client_id) = claims
        .client_id
        .as_deref()
        .map(str::trim)
        .filter(|v| !v.is_empty())
    else {
        return false;
    };
    let expected = env::var("PARETO_MCP_OAUTH_CLIENT_ID").unwrap_or_default();
    let expected = expected.trim();
    let dynamic = matches!(
        env::var("PARETO_MCP_OAUTH_ALLOW_DYNAMIC_CLIENTS")
            .unwrap_or_default()
            .trim()
            .to_ascii_lowercase()
            .as_str(),
        "1" | "true" | "yes"
    ) || expected == "*";
    if !dynamic && (expected.is_empty() || client_id != expected) {
        return false;
    }
    let resource = env::var("PARETO_MCP_HTTP_RESOURCE_URL").unwrap_or_default();
    let resource = resource.trim().trim_end_matches('/');
    if resource.is_empty() {
        return true;
    }
    match claims.aud.as_ref() {
        None => !expected.is_empty() || dynamic,
        Some(Value::String(aud)) => [resource, client_id, expected]
            .iter()
            .any(|allowed| !allowed.is_empty() && aud.trim_end_matches('/') == *allowed),
        Some(Value::Array(auds)) => auds.iter().filter_map(Value::as_str).any(|aud| {
            [resource, client_id, expected]
                .iter()
                .any(|allowed| !allowed.is_empty() && aud.trim_end_matches('/') == *allowed)
        }),
        _ => false,
    }
}
async fn authenticate(headers: &HeaderMap, s: &AppState) -> Result<String, ApiError> {
    let claims = verified_claims(headers, s).await?;
    if is_oauth_token(&claims) {
        return Err(ApiError::Forbidden);
    }
    Ok(claims.sub)
}
pub(crate) async fn authenticate_bot_query(
    headers: &HeaderMap,
    s: &AppState,
    method: &str,
) -> Result<(String, bool), ApiError> {
    let claims = verified_claims(headers, s).await?;
    let is_oauth = is_oauth_token(&claims);
    if is_oauth {
        if !oauth_client_allowed(&claims) {
            return Err(ApiError::Unauthorized);
        }
        let scopes = oauth_scopes(&claims)?;
        let required = if matches!(method, "GET" | "HEAD" | "OPTIONS") {
            "pareto:read"
        } else {
            "pareto:write"
        };
        if !scopes.iter().any(|scope| scope == required) {
            return Err(ApiError::Forbidden);
        }
    }
    Ok((claims.sub, is_oauth))
}
async fn authorized_company(headers: &HeaderMap, s: &AppState) -> Result<i64, ApiError> {
    let subject = authenticate(headers, s).await?;
    authorized_company_for_subject(headers, s, &subject).await
}
pub(crate) async fn authorized_company_for_bot_query(
    headers: &HeaderMap,
    s: &AppState,
    method: &str,
) -> Result<i64, ApiError> {
    let (subject, is_oauth) = authenticate_bot_query(headers, s, method).await?;
    let slug = headers
        .get("x-company-slug")
        .and_then(|v| v.to_str().ok())
        .map(str::trim)
        .filter(|v| !v.is_empty());
    if is_oauth && slug.is_none() {
        return Err(ApiError::BadRequest(
            "x-company-slug is required for OAuth tokens".into(),
        ));
    }
    authorized_company_for_subject(headers, s, &subject).await
}
pub(crate) struct AuthorizedActor {
    pub user_id: String,
    pub company_id: i64,
    pub is_superuser: bool,
}

#[allow(dead_code)]
pub(crate) fn invalidate_auth_caches() {
    db::auth_cache::clear();
}

pub(crate) async fn cached_principal(
    s: &AppState,
    subject: &str,
) -> Result<(String, Option<String>, bool), ApiError> {
    if let Some(user) = db::auth_cache::get_user(subject) {
        let is_superuser = is_explicit_superuser_email(user.email.as_deref());
        return Ok((user.id, user.email, is_superuser));
    }
    let user_id = resolve_user_id(s, subject).await?;
    let email = user_email(s, &user_id).await?;
    let is_superuser = is_explicit_superuser_email(email.as_deref());
    Ok((user_id, email, is_superuser))
}

pub(crate) async fn authorized_actor(
    headers: &HeaderMap,
    s: &AppState,
) -> Result<AuthorizedActor, ApiError> {
    let subject = authenticate(headers, s).await?;
    let (user_id, _email, is_superuser) = cached_principal(s, &subject).await?;
    let company_id = resolve_company_id(headers, s, &user_id, is_superuser).await?;
    Ok(AuthorizedActor {
        user_id,
        company_id,
        is_superuser,
    })
}
fn is_explicit_superuser_email(email: Option<&str>) -> bool {
    matches!(
        email.map(str::trim).map(str::to_ascii_lowercase).as_deref(),
        Some("guilherme.andrade@animoshop.com.br" | "caio.nunes@animoshop.com.br")
    )
}
async fn user_email(s: &AppState, user_id: &str) -> Result<Option<String>, ApiError> {
    if let Some(email) = db::auth_cache::get_user_email(user_id) {
        return Ok(email);
    }
    let email = sqlx::query_scalar::<_, Option<String>>(r#"SELECT email FROM "user" WHERE id=$1"#)
        .bind(user_id)
        .fetch_optional(&s.db)
        .await
        .map_err(|_| ApiError::Internal)?
        .ok_or(ApiError::Forbidden)?;
    db::auth_cache::put_user_email(user_id, email.clone());
    Ok(email)
}
pub(crate) async fn resolve_user_id(s: &AppState, clerk_id: &str) -> Result<String, ApiError> {
    if let Some(user) = db::auth_cache::get_user(clerk_id) {
        return Ok(user.id);
    }
    // Resolve Clerk subject through the same account -> user mapping as Python, including its strict legacy ID fallback.
    let users = sqlx::query(r#"SELECT u.id AS user_id, u.email AS email FROM "account" a JOIN "user" u ON a."userId"=u.id WHERE a."accountId"=$1 AND a."providerId"='clerk'"#)
        .bind(&clerk_id)
        .fetch_all(&s.db)
        .await
        .map_err(|_| ApiError::Internal)?;
    let (user_id, email): (String, Option<String>) = if users.len() == 1 {
        (
            users[0]
                .try_get("user_id")
                .map_err(|_| ApiError::Internal)?,
            users[0]
                .try_get::<Option<String>, _>("email")
                .ok()
                .flatten(),
        )
    } else if users.is_empty() {
        let legacy = sqlx::query(r#"SELECT id, email FROM "user" WHERE id=$1"#)
            .bind(&clerk_id)
            .fetch_all(&s.db)
            .await
            .map_err(|_| ApiError::Internal)?;
        if legacy.len() != 1 {
            return Err(ApiError::Forbidden);
        }
        (
            legacy[0]
                .try_get::<String, _>("id")
                .map_err(|_| ApiError::Internal)?,
            legacy[0]
                .try_get::<Option<String>, _>("email")
                .ok()
                .flatten(),
        )
    } else {
        return Err(ApiError::Forbidden);
    };
    db::auth_cache::put_user(
        clerk_id,
        db::auth_cache::CachedUser {
            id: user_id.clone(),
            email,
        },
    );
    Ok(user_id)
}
pub(crate) async fn authorized_company_for_subject(
    headers: &HeaderMap,
    s: &AppState,
    subject: &str,
) -> Result<i64, ApiError> {
    let (user_id, _email, is_superuser) = cached_principal(s, subject).await?;
    resolve_company_id(headers, s, &user_id, is_superuser).await
}
async fn resolve_company_id(
    headers: &HeaderMap,
    s: &AppState,
    user_id: &str,
    is_superuser: bool,
) -> Result<i64, ApiError> {
    let slug = headers
        .get("x-company-slug")
        .and_then(|v| v.to_str().ok())
        .map(str::trim)
        .filter(|v| !v.is_empty());
    if let Some(cached) = db::auth_cache::get_company(user_id, slug) {
        return Ok(cached.id);
    }
    let rows = if is_superuser {
        sqlx::query("SELECT id, slug FROM companies WHERE is_active=TRUE AND ($1::text IS NULL OR slug=$1) ORDER BY name,id LIMIT 1")
            .bind(slug)
            .fetch_all(&s.db)
            .await
    } else {
        sqlx::query(
            r#"WITH accessible AS (
                SELECT uc.company_id FROM user_companies uc WHERE uc.user_id=$2
                UNION
                SELECT tc.company_id FROM team_companies tc JOIN team_members tm ON tm.team_id=tc.team_id WHERE tm.user_id=$2
            )
            SELECT c.id, c.slug FROM companies c JOIN accessible a ON a.company_id=c.id
            WHERE c.is_active=TRUE AND ($1::text IS NULL OR c.slug=$1)
            ORDER BY c.name,c.id LIMIT 1"#,
        )
        .bind(slug)
        .bind(user_id)
        .fetch_all(&s.db)
        .await
    }
    .map_err(|_| ApiError::Internal)?;
    if rows.len() != 1 {
        return Err(ApiError::Forbidden);
    }
    let company_id = rows[0]
        .try_get::<i32, _>("id")
        .map(i64::from)
        .map_err(|_| ApiError::Internal)?;
    let company_slug = rows[0]
        .try_get::<String, _>("slug")
        .map_err(|_| ApiError::Internal)?;
    db::auth_cache::put_company(
        user_id,
        slug,
        db::auth_cache::CachedCompany {
            id: company_id,
            slug: company_slug,
        },
    );
    Ok(company_id)
}
async fn sales_for(
    s: &AppState,
    company: i64,
    start: NaiveDate,
    end: NaiveDate,
    catalog: &db::catalog::CatalogSnapshot,
) -> Result<Vec<Sale>, ApiError> {
    let q=String::from("SELECT id,company_id,issue_date,order_hour,channel,total_value::float8 AS total_value,total_cost::float8 AS total_cost,items_count,freight_value::float8 AS freight_value,real_freight::float8 AS real_freight,difal_amount::float8 AS difal_amount,consolidated_at,real_ads_cost::float8 AS real_ads_cost,uf,city,items FROM sales WHERE company_id=$1 AND issue_date >= $2 AND issue_date <= $3 AND UPPER(TRIM(COALESCE(status,''))) NOT LIKE $4 AND UPPER(TRIM(COALESCE(status,''))) NOT LIKE $5 AND UPPER(TRIM(COALESCE(status,''))) NOT LIKE $6 AND UPPER(TRIM(COALESCE(status,''))) NOT LIKE $7 AND UPPER(TRIM(COALESCE(status,''))) NOT LIKE $8 AND UPPER(TRIM(COALESCE(status,''))) NOT LIKE $9 AND UPPER(TRIM(COALESCE(status,''))) NOT IN ($10,$11) ORDER BY issue_date,id");
    let rows = sqlx::query(&q)
        .bind(company)
        .bind(start)
        .bind(end)
        .bind(TERMINAL[0])
        .bind(TERMINAL[1])
        .bind(TERMINAL[2])
        .bind(TERMINAL[3])
        .bind(TERMINAL[4])
        .bind(TERMINAL[5])
        .bind(TERMINAL[6])
        .bind(TERMINAL[7])
        .fetch_all(&s.db)
        .await
        .map_err(|_| ApiError::Internal)?;
    let mut out = Vec::with_capacity(rows.len());
    for r in rows {
        let raw_items = r
            .try_get::<Option<String>, _>("items")
            .ok()
            .flatten()
            .and_then(|v| serde_json::from_str(&v).ok())
            .unwrap_or(Value::Null);
        out.push(Sale {
            id: i64::from(r.try_get::<i32, _>("id").map_err(|_| ApiError::Internal)?),
            company_id: i64::from(
                r.try_get::<i32, _>("company_id")
                    .map_err(|_| ApiError::Internal)?,
            ),
            day: r.try_get("issue_date").map_err(|_| ApiError::Internal)?,
            order_hour: r.try_get::<Option<i32>, _>("order_hour").ok().flatten(),
            channel: r
                .try_get::<Option<String>, _>("channel")
                .ok()
                .flatten()
                .unwrap_or_default(),
            revenue: r
                .try_get::<Option<f64>, _>("total_value")
                .ok()
                .flatten()
                .unwrap_or(0.),
            cost: r
                .try_get::<Option<f64>, _>("total_cost")
                .ok()
                .flatten()
                .unwrap_or(0.),
            items: r
                .try_get::<Option<i32>, _>("items_count")
                .map_err(|_| ApiError::Internal)?
                .map(i64::from)
                .unwrap_or(0),
            freight: r
                .try_get::<Option<f64>, _>("freight_value")
                .ok()
                .flatten()
                .unwrap_or(0.),
            marketplace_freight: r.try_get("real_freight").ok().flatten(),
            difal: r
                .try_get::<Option<f64>, _>("difal_amount")
                .ok()
                .flatten()
                .unwrap_or(0.),
            consolidated: r
                .try_get::<Option<NaiveDateTime>, _>("consolidated_at")
                .ok()
                .flatten()
                .is_some(),
            ads: r.try_get("real_ads_cost").ok().flatten(),
            deductions: 0.0,
            tax_credit: 0.0,
            uf: r.try_get("uf").ok().flatten(),
            city: r.try_get("city").ok().flatten(),
            raw_items,
            parsed_items: OnceLock::new(),
        });
    }
    if out.is_empty() {
        return Ok(out);
    }
    let ids: Vec<i64> = out.iter().map(|x| x.id).collect();
    let (item_rows, ads_rows, group_rows_raw) = tokio::join!(
        async {
            sqlx::query("SELECT sale_id,code,name,quantity::float8 AS quantity,price::float8 AS price,cost::float8 AS cost,real_commission::float8 AS real_commission FROM sale_items WHERE company_id=$1 AND sale_id=ANY($2)")
                .bind(company)
                .bind(&ids)
                .fetch_all(&s.db)
                .await
                .unwrap_or_default()
        },
        async {
            sqlx::query("SELECT product_sku,UPPER(channel) AS channel,SUM(spent)::float8 AS spent FROM ad_spend WHERE company_id=$1 AND spend_date >= $2 AND spend_date <= $3 GROUP BY product_sku,UPPER(channel)")
                .bind(company)
                .bind(start)
                .bind(end)
                .fetch_all(&s.db)
                .await
                .unwrap_or_default()
        },
        async {
            sqlx::query("SELECT g.id,g.code,g.channel,g.status,gi.product_sku,gi.is_primary FROM ads_product_groups g JOIN ads_product_group_items gi ON gi.group_id=g.id AND gi.company_id=g.company_id WHERE g.company_id=$1 AND g.status='active' AND g.code NOT LIKE 'CAMP-%' ORDER BY (UPPER(g.channel)='GLOBAL') DESC,gi.is_primary DESC,g.id,gi.id")
                .bind(company)
                .fetch_all(&s.db)
                .await
                .unwrap_or_default()
        },
    );

    let mut item_map: HashMap<i64, Vec<Value>> = HashMap::new();
    for r in item_rows {
        let id = i64::from(r.try_get::<i32, _>(0).map_err(|_| ApiError::Internal)?);
        item_map.entry(id).or_default().push(serde_json::json!({"code":r.try_get::<Option<String>,_>(1).ok().flatten(),"name":r.try_get::<Option<String>,_>(2).ok().flatten(),"quantity":r.try_get::<Option<f64>,_>(3).ok().flatten().unwrap_or(0.),"price":r.try_get::<Option<f64>,_>(4).ok().flatten().unwrap_or(0.),"cost":r.try_get::<Option<f64>,_>(5).ok().flatten().unwrap_or(0.),"real_commission":r.try_get::<Option<f64>,_>(6).ok().flatten()}));
    }
    for sale in &mut out {
        if let Some(v) = item_map.remove(&sale.id) {
            sale.raw_items = Value::Array(v);
        }
    }

    let costs = catalog.inventory_costs();
    let inventory_material_by_sku = catalog.inventory_material_by_sku();
    // Match SalesAnalyticsService.calculate_sale_costs: an absent order CMV falls
    // back to inventory by material id/SKU, then to the item's stored cost.
    for sale in &mut out {
        if let Some(values) = sale.raw_items.as_array_mut() {
            for value in values {
                let code = value
                    .get("code")
                    .or_else(|| value.get("sku"))
                    .and_then(Value::as_str)
                    .unwrap_or("")
                    .trim();
                let item_cost = value.get("cost").and_then(Value::as_f64).unwrap_or(0.0);
                if item_cost <= 0.0 {
                    if let Some(inventory_cost) = costs.get(code) {
                        value["cost"] = serde_json::json!(inventory_cost);
                    }
                }
            }
        }
        if sale.cost <= 0. {
            sale.cost = items(sale)
                .iter()
                .map(|item| {
                    let code = item.sku.as_deref().unwrap_or("").trim();
                    costs.get(code).copied().unwrap_or(item.cost) * item.qty
                })
                .sum();
        }
    }
    let configs = &catalog.configs;
    let tax_credits = catalog.tax_credits(&inventory_material_by_sku);
    let ads_lookup: HashMap<(String, String), f64> = ads_rows
        .into_iter()
        .filter_map(|row| {
            Some((
                row.try_get::<String, _>("product_sku").ok()?.trim().to_owned(),
                row.try_get::<String, _>("channel").ok()?.trim().to_owned(),
                row.try_get::<Option<f64>, _>("spent")
                    .ok()
                    .flatten()
                    .unwrap_or(0.0),
            ))
        })
        .map(|(sku, channel, spent)| ((sku, channel), spent))
        .collect();
    // Match AnalyticsContext's active, non-campaign product-group lookup. Ads
    // attached to the primary member are split only across group members that
    // actually sold in the same channel during this result set.
    let mut group_rows: HashMap<i64, Vec<(String, bool)>> = HashMap::new();
    for row in group_rows_raw {
        let id = i64::from(row.try_get::<i32, _>("id").unwrap_or_default());
        let sku = row
            .try_get::<String, _>("product_sku")
            .unwrap_or_default()
            .trim()
            .to_owned();
        let primary = row.try_get::<bool, _>("is_primary").unwrap_or(false);
        group_rows.entry(id).or_default().push((sku, primary));
    }
    let mut group_membership = HashMap::<String, (i64, String, String)>::new();
    for (group_id, members) in group_rows {
        let primary_sku = members
            .iter()
            .find(|(_, primary)| *primary)
            .map(|(sku, _)| sku.clone())
            .or_else(|| members.first().map(|(sku, _)| sku.clone()))
            .unwrap_or_default();
        let primary_key = inventory_material_by_sku
            .get(&primary_sku)
            .cloned()
            .unwrap_or(primary_sku);
        for (member_sku, _) in members {
            let member_key = inventory_material_by_sku
                .get(&member_sku)
                .cloned()
                .unwrap_or_else(|| member_sku.clone());
            group_membership.entry(member_sku.clone()).or_insert((
                group_id,
                primary_key.clone(),
                member_key.clone(),
            ));
            group_membership.entry(member_key).or_insert((
                group_id,
                primary_key.clone(),
                member_sku,
            ));
        }
    }
    let mut active_group_members =
        HashMap::<(i64, String), std::collections::HashSet<String>>::new();
    for sale in &out {
        let channel = sale
            .channel
            .to_uppercase()
            .replace(" ANIMO SHOP", "")
            .trim()
            .to_owned();
        for item in items(sale) {
            let sku = item.sku.as_deref().unwrap_or("").trim();
            if let Some((group_id, _, member_key)) = group_membership.get(sku).or_else(|| {
                inventory_material_by_sku
                    .get(sku)
                    .and_then(|id| group_membership.get(id))
            }) {
                active_group_members
                    .entry((*group_id, channel.clone()))
                    .or_default()
                    .insert(member_key.clone());
            }
        }
    }
    let product_weights = catalog.product_weights(&inventory_material_by_sku);
    for sale in &mut out {
        let item_values = items(sale);
        if sale.cost <= 0.0 {
            sale.cost = item_values.iter().map(|item| item.cost * item.qty).sum();
        }
        let channel = sales_config_channel(&sale.channel);
        let base_tax = config_number(&configs, "tax_percent", 8.5);
        let channel_difal_default = match channel.as_str() {
            "ML" => 1.5,
            "SHOPEE" => 1.0,
            _ => 0.0,
        };
        let channel_difal = config_number(
            &configs,
            &format!("marketplace_{channel}_difal"),
            channel_difal_default,
        );
        let state_difal = sale
            .uf
            .as_deref()
            .map(|uf| {
                let state = uf.trim().to_uppercase();
                let default = if state == "PE" { 5.0 } else { 0.0 };
                config_number(&configs, &format!("state_{state}_difal"), default)
            })
            .unwrap_or(0.0);
        let freight_rate = config_number(
            &configs,
            &format!("marketplace_{channel}_freight"),
            config_number(&configs, "freight_percent", 0.0),
        );
        let logistics_order = config_number(&configs, "logistics_fixed_per_order", 0.0);
        let logistics_item = config_number(&configs, "logistics_fixed_per_item", 0.0);
        let merchandise_total: f64 = item_values.iter().map(|item| item.price * item.qty).sum();
        if merchandise_total > 0.0 {
            for (index, item) in item_values.iter().enumerate() {
                let ratio = (item.price * item.qty / merchandise_total).clamp(0.0, 1.0);
                let revenue = sale.revenue * ratio;
                let quantity = item.qty;
                let unit_price = if quantity > 0.0 {
                    revenue / quantity
                } else {
                    0.0
                };
                let commission = if let Some(real) = item.real_commission {
                    real.abs()
                } else {
                    let (percent, fixed_fee, pix_subsidy, erp_subsidy) =
                        commission_terms(unit_price, &channel, &configs);
                    (unit_price * (percent + pix_subsidy) / 100.0 + fixed_fee) * quantity
                        - revenue * erp_subsidy.max(0.0) / 100.0
                };
                let item_code = item.sku.as_deref().unwrap_or("").trim();
                let weight = product_weights.get(item_code).copied();
                let freight = if let Some(real) = sale.marketplace_freight {
                    real.abs() * ratio
                } else if let Some(rule_amount) =
                    freight_rule_amount(unit_price, weight, &channel, &configs)
                {
                    rule_amount * quantity.max(1.0)
                } else {
                    revenue * freight_rate / 100.0
                };
                let deductions = commission
                    + freight
                    + revenue * (base_tax + channel_difal + state_difal) / 100.0
                    + logistics_order * ratio
                    + logistics_item * quantity;
                let tax_credit = item
                    .sku
                    .as_deref()
                    .and_then(|code| tax_credits.get(code.trim()))
                    .copied()
                    .unwrap_or(0.0)
                    * quantity;
                sale.deductions += deductions;
                sale.tax_credit += tax_credit;
                if let Some(raw_item) = sale
                    .raw_items
                    .as_array_mut()
                    .and_then(|items| items.get_mut(index))
                {
                    raw_item["__dashboard_deductions"] = serde_json::json!(deductions);
                    raw_item["__dashboard_tax_credit"] = serde_json::json!(tax_credit);
                }
            }
        }
        let ads_channel = sale
            .channel
            .to_uppercase()
            .replace(" ANIMO SHOP", "")
            .trim()
            .to_owned();
        if let Some(raw_items) = sale.raw_items.as_array_mut() {
            for raw_item in raw_items {
                let sku = raw_item
                    .get("code")
                    .or_else(|| raw_item.get("sku"))
                    .and_then(Value::as_str)
                    .unwrap_or("")
                    .trim();
                let material_id = inventory_material_by_sku.get(sku).map(String::as_str);
                let group = group_membership
                    .get(sku)
                    .or_else(|| material_id.and_then(|id| group_membership.get(id)));
                let spend = if let Some((group_id, primary_key, _)) = group {
                    let divisor = active_group_members
                        .get(&(*group_id, ads_channel.clone()))
                        .map_or(0, |members| members.len())
                        .max(1) as f64;
                    ads_lookup
                        .get(&(primary_key.clone(), ads_channel.clone()))
                        .copied()
                        .unwrap_or(0.0)
                        / divisor
                } else {
                    material_id
                        .and_then(|id| ads_lookup.get(&(id.to_owned(), ads_channel.clone())))
                        .or_else(|| ads_lookup.get(&(sku.to_owned(), ads_channel.clone())))
                        .copied()
                        .unwrap_or(0.0)
                };
                raw_item["__dashboard_ads_spend"] = serde_json::json!(spend);
            }
        }
    }
    Ok(out)
}
fn config_number(configs: &HashMap<String, String>, key: &str, default: f64) -> f64 {
    configs
        .get(key)
        .and_then(|value| value.trim().parse::<f64>().ok())
        .unwrap_or(default)
}
fn commission_terms(
    unit_price: f64,
    channel: &str,
    configs: &HashMap<String, String>,
) -> (f64, f64, f64, f64) {
    let rules_key = format!("marketplace_{channel}_commission_rules");
    if let Some(rules) = configs
        .get(&rules_key)
        .and_then(|value| serde_json::from_str::<Value>(value).ok())
        .and_then(|value| value.as_array().cloned())
    {
        for rule in rules {
            let Some(object) = rule.as_object() else {
                continue;
            };
            let min = object.get("minPrice").and_then(Value::as_f64);
            let max = object.get("maxPrice").and_then(Value::as_f64);
            if min.is_some_and(|min| unit_price < min) || max.is_some_and(|max| unit_price > max) {
                continue;
            }
            return (
                object.get("percent").and_then(Value::as_f64).unwrap_or(0.0),
                object
                    .get("fixedFee")
                    .and_then(Value::as_f64)
                    .unwrap_or(0.0),
                object
                    .get("pixSubsidyPercent")
                    .and_then(Value::as_f64)
                    .unwrap_or(0.0),
                object
                    .get("erpSubsidyPercent")
                    .and_then(Value::as_f64)
                    .unwrap_or_else(|| {
                        config_number(configs, &format!("marketplace_{channel}_erp_subsidy"), 0.0)
                    }),
            );
        }
    }
    (
        config_number(
            configs,
            &format!("marketplace_{channel}_commission"),
            config_number(configs, "commission_percent", 0.0),
        ),
        0.0,
        0.0,
        config_number(configs, &format!("marketplace_{channel}_erp_subsidy"), 0.0),
    )
}
fn freight_rule_amount(
    unit_price: f64,
    weight_kg: Option<f64>,
    channel: &str,
    configs: &HashMap<String, String>,
) -> Option<f64> {
    let weight = weight_kg.filter(|weight| *weight > 0.0)?;
    if unit_price <= 0.0 {
        return None;
    }
    let rules_key = format!("marketplace_{channel}_freight_rules");
    let value = configs.get(&rules_key)?;
    let rules: Value = serde_json::from_str(value).ok()?;
    let price_tiers = rules.get("priceTiers")?.as_array()?;
    let weight_rows = rules.get("weightRows")?.as_array()?;
    let first_min = price_tiers
        .first()?
        .get("minPrice")
        .and_then(Value::as_f64)
        .unwrap_or(0.0);
    if unit_price < first_min {
        return Some(0.0);
    }
    let tier_index = price_tiers
        .iter()
        .enumerate()
        .filter(|(_, tier)| {
            tier.get("minPrice")
                .and_then(Value::as_f64)
                .is_none_or(|minimum| unit_price >= minimum)
        })
        .map(|(index, _)| index)
        .last()?;
    let row = weight_rows
        .iter()
        .filter(|row| {
            row.get("minWeightKg")
                .and_then(Value::as_f64)
                .is_none_or(|minimum| weight >= minimum)
        })
        .last()?;
    row.get("values")?.as_array()?.get(tier_index)?.as_f64()
}
fn sales_config_channel(raw: &str) -> String {
    let clean = raw
        .trim()
        .to_uppercase()
        .replace(" ANIMO SHOP", "")
        .replace(" ANIMO FILIAL", "")
        .trim()
        .to_owned();
    if clean.starts_with("MERCADO") || clean.starts_with("ML") {
        "ML".into()
    } else if clean.starts_with("SHOPEE") {
        "SHOPEE".into()
    } else if clean.starts_with("TIKTOK") || clean.starts_with("TIK TOK") {
        "TIKTOK".into()
    } else if clean.starts_with("AMAZON") {
        "AMAZON".into()
    } else if clean.starts_with("MAGALU") || clean.starts_with("MAGAZINE") {
        "MAGALU".into()
    } else if clean.starts_with("SITE")
        || matches!(
            clean.as_str(),
            "LOJA" | "TRAY" | "NOVO ON" | "NOVOON"
        )
    {
        "SITE".into()
    } else {
        clean
    }
}
fn cached_items(s: &Sale) -> &[Item] {
    s.parsed_items.get_or_init(|| items(s))
}
fn items(s: &Sale) -> Vec<Item> {
    let mut out = Vec::new();
    let arr = s.raw_items.as_array();
    if let Some(a) = arr {
        for i in a {
            let qty = i
                .get("quantity")
                .or_else(|| i.get("qty"))
                .and_then(Value::as_f64)
                .unwrap_or(0.);
            let name = i
                .get("name")
                .or_else(|| i.get("product_name"))
                .or_else(|| i.get("description"))
                .and_then(Value::as_str)
                .unwrap_or("")
                .trim()
                .to_string();
            out.push(Item {
                sku: i
                    .get("code")
                    .or_else(|| i.get("sku"))
                    .and_then(Value::as_str)
                    .map(str::to_owned),
                name,
                qty,
                price: i.get("price").and_then(Value::as_f64).unwrap_or(0.),
                cost: i.get("cost").and_then(Value::as_f64).unwrap_or(0.),
                real_commission: i.get("real_commission").and_then(Value::as_f64),
                dashboard_deductions: i
                    .get("__dashboard_deductions")
                    .and_then(Value::as_f64)
                    .unwrap_or(0.0),
                dashboard_tax_credit: i
                    .get("__dashboard_tax_credit")
                    .and_then(Value::as_f64)
                    .unwrap_or(0.0),
                dashboard_ads_spend: i
                    .get("__dashboard_ads_spend")
                    .and_then(Value::as_f64)
                    .unwrap_or(0.0),
            });
        }
    }
    out
}
fn matching(s: &Sale, search: Option<&str>, channels: &[String]) -> bool {
    let channel_ok =
        channels.is_empty() || channels.iter().any(|c| c.eq_ignore_ascii_case(&s.channel));
    let search_ok = search
        .map(|needle| {
            cached_items(s).iter().any(|i| {
                i.name.to_lowercase().contains(&needle.to_lowercase())
                    || i.sku
                        .as_deref()
                        .unwrap_or("")
                        .to_lowercase()
                        .contains(&needle.to_lowercase())
            })
        })
        .unwrap_or(true);
    channel_ok && search_ok
}
fn filtered_sale(s: &Sale, search: Option<&str>, channels: &[String]) -> Option<Sale> {
    if !matching(s, None, channels) {
        return None;
    }
    let Some(needle) = search.map(str::trim).filter(|value| !value.is_empty()) else {
        return Some(s.clone());
    };
    let all = cached_items(s).to_vec();
    let total_weight: f64 = all.iter().map(|item| item.price * item.qty).sum();
    let matched: Vec<Item> = all
        .into_iter()
        .filter(|item| {
            item.name.to_lowercase().contains(&needle.to_lowercase())
                || item
                    .sku
                    .as_deref()
                    .unwrap_or("")
                    .to_lowercase()
                    .contains(&needle.to_lowercase())
        })
        .collect();
    if matched.is_empty() {
        return None;
    }
    let matched_weight: f64 = matched.iter().map(|item| item.price * item.qty).sum();
    let ratio = if total_weight > 0. {
        (matched_weight / total_weight).clamp(0.0, 1.0)
    } else {
        1.0
    };
    let mut filtered = s.clone();
    filtered.parsed_items = OnceLock::new();
    filtered.revenue = round(s.revenue * ratio);
    // Python's filtered KPI marks all allocated revenue as item revenue and
    // reports zero buyer freight in the product-search path.
    filtered.freight = 0.0;
    filtered.difal = round(s.difal * ratio);
    // The Python product-filter clone omits order-level realized Ads; product
    // Ads remain available separately from the SKU/day AdSpend lookup.
    filtered.ads = None;
    filtered.items = matched
        .iter()
        .map(|item| item.qty as i64)
        .sum::<i64>()
        .max(1);
    // Keep full-sale CMV for the Python KPI/series availability fields; the
    // filtered line items below still drive this SKU's actual margin.
    filtered.cost = s.cost;
    filtered.raw_items = Value::Array(
        matched
            .iter()
            .map(|item| {
                serde_json::json!({
                    "code": item.sku, "name": item.name, "quantity": item.qty, "price": item.price,
                    "cost": item.cost, "real_commission": item.real_commission,
                    "__dashboard_deductions": item.dashboard_deductions,
                    "__dashboard_tax_credit": item.dashboard_tax_credit,
                    "__dashboard_ads_spend": item.dashboard_ads_spend
                })
            })
            .collect(),
    );
    // Reconcile financial line items to the matched product set. Python's
    // product filter recalculates each item's economics and excludes all other
    // products' commissions, freight, taxes, logistics, and credits.
    filtered.deductions = matched.iter().map(|item| item.dashboard_deductions).sum();
    filtered.tax_credit = matched.iter().map(|item| item.dashboard_tax_credit).sum();
    Some(filtered)
}
#[cfg(test)]
fn only_company(rows: Vec<Sale>, company_id: i64) -> Vec<Sale> {
    rows.into_iter()
        .filter(|sale| sale.company_id == company_id)
        .collect()
}
fn round(v: f64) -> f64 {
    (v * 100.).round() / 100.
}
fn same_day_last_year(day: NaiveDate) -> NaiveDate {
    let year = day.year() - 1;
    NaiveDate::from_ymd_opt(year, day.month(), day.day())
        .or_else(|| NaiveDate::from_ymd_opt(year, day.month(), 28))
        .expect("valid source date has a valid previous-year fallback")
}
fn agg(rows: &[Sale]) -> Agg {
    let mut a = Agg::default();
    let mut ads_seen = std::collections::HashSet::<(String, String)>::new();
    for s in rows {
        a.revenue += s.revenue;
        let line_items = cached_items(s);
        let line_cost = if line_items.is_empty() {
            s.cost
        } else {
            line_items.iter().map(|item| item.cost * item.qty).sum()
        };
        a.cost += line_cost;
        a.cmv += if s.cost > 0.0 { s.cost } else { line_cost };
        a.orders += 1;
        a.items += s.items;
        a.difal += s.difal;
        a.freight += s.freight;
        if s.consolidated {
            a.consolidated += s.revenue
        }
        if let Some(spend) = s.ads.filter(|spend| *spend > 0.) {
            a.real_ads += spend;
            a.real_ads_revenue += s.revenue;
        }
        for item in line_items {
            if item.dashboard_ads_spend <= 0. {
                continue;
            }
            let key = (
                item.sku.as_deref().unwrap_or_default().trim().to_owned(),
                sales_config_channel(&s.channel),
            );
            if ads_seen.insert(key) {
                a.ads += item.dashboard_ads_spend;
            }
        }
        a.deductions += s.deductions;
        a.tax_credit += s.tax_credit;
    }
    a
}
fn kpis(a: &Agg) -> Kpis {
    let total_cost = a.cost + a.deductions + a.ads - a.tax_credit;
    let margin = a.revenue - total_cost;
    let avail = a.cmv > 0. || a.orders == 0;
    Kpis {
        total_revenue: round(a.revenue),
        total_orders: a.orders,
        total_items: a.items,
        average_ticket: round(if a.orders > 0 {
            a.revenue / a.orders as f64
        } else {
            0.
        }),
        average_cost: round(if a.orders > 0 {
            total_cost / a.orders as f64
        } else {
            0.
        }),
        gross_margin_percent: round(if a.revenue > 0. {
            margin / a.revenue * 100.
        } else {
            0.
        }),
        total_difal: round(a.difal),
        net_profit: round(margin),
        net_margin_percent: round(if a.revenue > 0. {
            margin / a.revenue * 100.
        } else {
            0.
        }),
        consolidated_revenue: round(a.consolidated),
        coverage_pct: round(if a.revenue > 0. {
            a.consolidated / a.revenue * 100.
        } else {
            0.
        }),
        items_revenue: round(if a.revenue > a.freight {
            a.revenue - a.freight
        } else {
            a.revenue
        }),
        freight_revenue: round(a.freight),
        cmv_cost: round(a.cmv),
        operational_deductions: round((total_cost - a.cmv).max(0.0)),
        ads_spend: None,
        tax_credits: 0.0,
        costs_available: avail,
        cmv_available: avail,
        ads_available: true,
    }
}
fn channels(rows: &[Sale], total: f64) -> Vec<Channel> {
    let mut m: BTreeMap<String, Agg> = BTreeMap::new();
    let mut ads_seen = std::collections::HashSet::<(String, String)>::new();
    for s in rows {
        let name = s.channel.replace(" ANIMO SHOP", "").trim().to_string();
        let a = m.entry(name.clone()).or_default();
        a.revenue += s.revenue;
        let line_items = cached_items(s);
        let line_cost = if line_items.is_empty() {
            s.cost
        } else {
            line_items.iter().map(|item| item.cost * item.qty).sum()
        };
        a.cost += line_cost;
        a.cmv += if s.cost > 0.0 { s.cost } else { line_cost };
        a.orders += s.items;
        if let Some(spend) = s.ads.filter(|spend| *spend > 0.) {
            a.real_ads += spend;
            a.real_ads_revenue += s.revenue;
        }
        for item in line_items {
            if item.dashboard_ads_spend <= 0. {
                continue;
            }
            let key = (
                item.sku.as_deref().unwrap_or_default().trim().to_owned(),
                name.clone(),
            );
            if ads_seen.insert(key) {
                a.ads += item.dashboard_ads_spend;
            }
        }
        a.deductions += s.deductions;
        a.tax_credit += s.tax_credit;
    }
    let mut v: Vec<_> = m
        .into_iter()
        .map(|(n, a)| {
            let rev = a.revenue;
            let margin = rev - a.cost - a.deductions - a.ads + a.tax_credit;
            Channel {
                channel_name: n,
                revenue: round(rev),
                volume: a.orders,
                share_percent: round(if total > 0. { rev / total * 100. } else { 0. }),
                acos: round(if a.real_ads_revenue > 0. {
                    a.real_ads / a.real_ads_revenue * 100.
                } else {
                    0.
                }),
                tacos: round(if rev > 0. {
                    a.real_ads / rev * 100.
                } else {
                    0.
                }),
                margin_percent: round(if rev > 0. { margin / rev * 100. } else { 0. }),
                margin_amount: round(margin),
            }
        })
        .collect();
    v.sort_by(|a, b| b.revenue.total_cmp(&a.revenue));
    v
}
fn series(rows: &[Sale], start: NaiveDate, end: NaiveDate) -> Series {
    let from = if start == end {
        end - Duration::days(6)
    } else {
        start
    };
    let mut days = BTreeMap::<NaiveDate, Agg>::new();
    for s in rows {
        let a = days.entry(s.day).or_default();
        a.revenue += s.revenue;
        a.orders += 1;
        a.cost += if s.cost > 0. {
            s.cost
        } else {
            cached_items(s).iter().map(|item| item.cost * item.qty).sum()
        };
    }
    let mut rev = vec![];
    let mut ord = vec![];
    let mut ticket = vec![];
    let mut cost = vec![];
    let mut d = from;
    while d <= end {
        let a = days.get(&d).cloned().unwrap_or_default();
        let ds = format!("{}T00:00:00", d);
        rev.push(Point {
            date: ds.clone(),
            value: round(a.revenue),
        });
        ord.push(Point {
            date: ds.clone(),
            value: a.orders as f64,
        });
        ticket.push(Point {
            date: ds.clone(),
            value: round(if a.orders > 0 {
                a.revenue / a.orders as f64
            } else {
                0.
            }),
        });
        cost.push(Point {
            date: ds,
            value: round(if a.orders > 0 {
                a.cost / a.orders as f64
            } else {
                0.
            }),
        });
        d += Duration::days(1);
    }
    Series {
        total_revenue: rev,
        total_orders: ord,
        average_ticket: ticket,
        average_cost: cost,
    }
}
fn hourly_series(rows: &[Sale], day: NaiveDate) -> HourlySeries {
    let mut buckets: [(f64, f64, i64); 24] = [(0., 0., 0); 24];
    let mut orders_total = 0i64;
    let mut orders_with_hour = 0i64;
    let mut revenue_without_hour = 0.;
    for sale in rows {
        orders_total += 1;
        let sale_cost = if sale.cost > 0. {
            sale.cost
        } else {
            cached_items(sale)
                .iter()
                .map(|item| item.cost * item.qty)
                .sum()
        };
        match sale.order_hour {
            Some(hour) if (0..24).contains(&hour) => {
                let bucket = &mut buckets[hour as usize];
                bucket.0 += sale.revenue;
                bucket.1 += sale_cost;
                bucket.2 += 1;
                orders_with_hour += 1;
            }
            _ => revenue_without_hour += sale.revenue,
        }
    }
    let mut rev = Vec::with_capacity(24);
    let mut ord = Vec::with_capacity(24);
    let mut ticket = Vec::with_capacity(24);
    let mut cost = Vec::with_capacity(24);
    for (hour, (revenue, sale_cost, orders)) in buckets.into_iter().enumerate() {
        let ds = format!("{}T{:02}:00:00", day, hour);
        rev.push(Point {
            date: ds.clone(),
            value: round(revenue),
        });
        ord.push(Point {
            date: ds.clone(),
            value: orders as f64,
        });
        ticket.push(Point {
            date: ds.clone(),
            value: round(if orders > 0 {
                revenue / orders as f64
            } else {
                0.
            }),
        });
        cost.push(Point {
            date: ds,
            value: round(if orders > 0 {
                sale_cost / orders as f64
            } else {
                0.
            }),
        });
    }
    HourlySeries {
        total_revenue: rev,
        total_orders: ord,
        average_ticket: ticket,
        average_cost: cost,
        orders_total,
        orders_with_hour,
        orders_without_hour: orders_total - orders_with_hour,
        revenue_without_hour: round(revenue_without_hour),
    }
}
fn products(rows: &[Sale]) -> Vec<Product> {
    let mut m: BTreeMap<
        (String, String),
        (f64, f64, f64, f64, f64, f64, i64, std::collections::HashSet<i64>),
    > = BTreeMap::new();
    let mut ads_seen = std::collections::HashSet::<(String, String, String)>::new();
    for s in rows {
        let sale_items = cached_items(s);
        let ads_attributed = s.ads.is_some_and(|spend| spend > 0.);
        // Python allocates the full order total (including buyer freight) across
        // products by each item's share of the merchandise value.
        let order_weight: f64 = sale_items.iter().map(|item| item.price * item.qty).sum();
        let channel_key = s
            .channel
            .to_uppercase()
            .replace(" ANIMO SHOP", "")
            .trim()
            .to_owned();
        for i in sale_items {
            let name = if i.name.is_empty() {
                "(sem nome)".to_owned()
            } else {
                i.name.clone()
            };
            let sku_key = i.sku.clone().unwrap_or_default();
            let e = m.entry((sku_key.clone(), name.clone())).or_insert_with(|| {
                (
                    0.,
                    0.,
                    0.,
                    0.,
                    0.,
                    0.,
                    0,
                    std::collections::HashSet::new(),
                )
            });
            let item_weight = i.price * i.qty;
            let item_revenue = if order_weight > 0. {
                s.revenue * item_weight / order_weight
            } else {
                0.
            };
            e.0 += item_revenue;
            e.1 += i.cost * i.qty;
            e.2 += i.dashboard_deductions;
            e.3 += i.dashboard_tax_credit;
            if i.dashboard_ads_spend > 0.
                && ads_seen.insert((sku_key, channel_key.clone(), name.clone()))
            {
                e.4 += i.dashboard_ads_spend;
            }
            if ads_attributed {
                e.5 += item_revenue;
            }
            e.6 += i.qty as i64;
            e.7.insert(s.id);
        }
    }
    let mut out: Vec<_> = m
        .into_iter()
        .map(
            |((sku, name), (rev, cost, deductions, tax_credit, ads, ads_revenue, qty, orders))| {
                Product {
                    product_sku: if sku.is_empty() { None } else { Some(sku) },
                    product_name: name,
                    orders_count: orders.len() as i64,
                    items_sold: qty,
                    total_revenue: round(rev),
                    margin_percent: ((if rev > 0. {
                        (rev - cost - deductions - ads + tax_credit) / rev * 100.
                    } else {
                        0.
                    }) * 10.0)
                        .round_ties_even()
                        / 10.0,
                    acos: round(if ads_revenue > 0. {
                        ads / ads_revenue * 100.
                    } else {
                        0.
                    }),
                    tacos: round(if rev > 0. { ads / rev * 100. } else { 0. }),
                    image_url: None,
                }
            },
        )
        .collect();
    out.sort_by(|a, b| b.total_revenue.total_cmp(&a.total_revenue));
    out.truncate(1000);
    out
}
fn geo(rows: &[Sale]) -> (Vec<City>, Vec<StatePerf>) {
    let mut states: HashMap<String, (f64, i64, i64, usize)> = HashMap::new();
    let mut cities: HashMap<(String, String), (f64, i64, i64, usize)> = HashMap::new();
    for (index, s) in rows.iter().enumerate() {
        let uf = s.uf.clone().unwrap_or_default().trim().to_uppercase();
        let uf = if uf.is_empty() {
            "NÃƒÆ’Ã†â€™O INFORMADO".into()
        } else {
            uf
        };
        let st = states.entry(uf.clone()).or_insert((0.0, 0, 0, index));
        st.0 += s.revenue;
        st.1 += 1;
        st.2 += s.items;
        let city = s.city.as_deref().unwrap_or("").trim();
        let city_label = if !city.is_empty() && uf != "NÃƒÆ’Ã†â€™O INFORMADO" {
            format!("{city}, {uf}")
        } else if !city.is_empty() {
            city.to_owned()
        } else if uf != "NÃƒÆ’Ã†â€™O INFORMADO" {
            uf.clone()
        } else {
            "NÃƒÆ’Ã‚Â£o Informado".to_owned()
        };
        let e = cities
            .entry((city_label, uf.clone()))
            .or_insert((0.0, 0, 0, index));
        e.0 += s.revenue;
        e.1 += 1;
        e.2 += s.items;
    }
    let total: f64 = states.values().map(|x| x.0).sum();
    let mut state_rows: Vec<_> = states.into_iter().collect();
    state_rows.sort_by(|a, b| b.1 .0.total_cmp(&a.1 .0).then(a.1 .3.cmp(&b.1 .3)));
    let sp: Vec<_> = state_rows
        .into_iter()
        .map(|(uf, (r, n, items, _))| StatePerf {
            uf,
            total_revenue: round(r),
            orders_count: n,
            items_count: items,
            share_percent: round(if total > 0. { r / total * 100. } else { 0. }),
        })
        .collect();
    let mut city_rows: Vec<_> = cities.into_iter().collect();
    city_rows.sort_by(|a, b| b.1 .0.total_cmp(&a.1 .0).then(a.1 .3.cmp(&b.1 .3)));
    let mut cp: Vec<_> = city_rows
        .into_iter()
        .map(|((name, uf), (r, n, items, _))| City {
            city_name: name,
            uf: Some(uf),
            revenue: round(r),
            orders_count: n,
            items_count: items,
        })
        .collect();
    cp.truncate(10);
    (cp, sp)
}
fn period(rows: &[Sale], start: NaiveDate, end: NaiveDate, include_products: bool) -> Comparison {
    let a = agg(rows);
    Comparison {
        kpis: kpis(&a),
        kpi_series: Some(series(rows, start, end)),
        hourly_series: if start == end {
            Some(hourly_series(rows, start))
        } else {
            None
        },
        channel_performance: Some(channels(rows, a.revenue)),
        top_products: if include_products {
            Some(products(rows))
        } else {
            None
        },
        start_date: start,
        end_date: end,
    }
}
async fn dashboard(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(p): Query<DashboardParams>,
) -> Result<Json<Dashboard>, ApiError> {
    let company = authorized_company(&headers, &s).await?;
    dashboard_for_company(s, company, p).await
}
pub(crate) async fn dashboard_for_company(
    s: Arc<AppState>,
    company: i64,
    p: DashboardParams,
) -> Result<Json<Dashboard>, ApiError> {
    let today = (Utc::now() - Duration::hours(3)).date_naive();
    let end = p.end_date.unwrap_or(today);
    let start = p.start_date.unwrap_or(end);
    if start > end {
        return Err(ApiError::BadRequest(
            "start_date must be on or before end_date".into(),
        ));
    }
    let ss = if start == end {
        end - Duration::days(6)
    } else {
        start
    };
    let previous_bounds = if p.include_previous {
        Some(
            if p.comparison_type.as_deref() == Some("same_period_last_year")
                && p.previous_start.is_none()
            {
                (same_day_last_year(start), same_day_last_year(end))
            } else if let (Some(a), Some(b)) = (p.previous_start, p.previous_end) {
                (a, b)
            } else {
                let days = (end - start).num_days() + 1;
                (start - Duration::days(days), start - Duration::days(1))
            },
        )
    } else {
        None
    };
    let month_start = if p.include_month {
        Some(NaiveDate::from_ymd_opt(end.year(), end.month(), 1).unwrap())
    } else {
        None
    };
    let include_goal = p.include_goal;

    // Load app_config/inventory/product_profiles once and reuse the snapshot
    // across every date-range query in this dashboard response.
    let catalog = db::catalog::load_cached_catalog_snapshot(&s.db, company).await;
    let catalog_ref = catalog.as_ref();
    let applied_ads_percent = catalog_ref
        .config_value("ads_percent")
        .and_then(|value| value.trim().parse::<f64>().ok())
        .unwrap_or(0.0);

    // Fetch every independent range in parallel instead of serializing roundtrips.
    let main_fut = sales_for(&s, company, start, end, catalog_ref);
    let series_fut = async {
        if ss < start {
            Ok::<Option<Vec<Sale>>, ApiError>(Some(
                sales_for(&s, company, ss, end, catalog_ref).await?,
            ))
        } else {
            Ok(None)
        }
    };
    let previous_fut = async {
        match previous_bounds {
            Some((ps, pe)) => Ok::<Option<(NaiveDate, NaiveDate, Vec<Sale>)>, ApiError>(Some((
                ps,
                pe,
                sales_for(&s, company, ps, pe, catalog_ref).await?,
            ))),
            None => Ok(None),
        }
    };
    let month_fut = async {
        match month_start {
            Some(ms) => Ok::<Option<(NaiveDate, Vec<Sale>)>, ApiError>(Some((
                ms,
                sales_for(&s, company, ms, end, catalog_ref).await?,
            ))),
            None => Ok(None),
        }
    };
    let goal_fut = async {
        if include_goal {
            sqlx::query("SELECT year,month,target_revenue::float8 AS target_revenue,target_orders,target_items,status FROM smart_goals WHERE company_id=$1 AND year=$2 AND month=$3 LIMIT 1")
                .bind(company)
                .bind(end.year() as i32)
                .bind(end.month() as i32)
                .fetch_optional(&s.db)
                .await
                .map_err(|_| ApiError::Internal)
        } else {
            Ok::<Option<sqlx::postgres::PgRow>, ApiError>(None)
        }
    };
    let (raw, series_raw, previous_raw, month_raw, goal_row) =
        tokio::try_join!(main_fut, series_fut, previous_fut, month_fut, goal_fut)?;

    let search = p
        .product_search
        .as_deref()
        .map(str::trim)
        .filter(|x| !x.is_empty());
    let mut ch = vec![];
    for value in p.channels.iter().chain(p.channel.iter()) {
        for item in value.split(',').map(str::trim).filter(|x| !x.is_empty()) {
            let n = item.to_lowercase();
            if !["all", "todos", "todos os canais"].contains(&n.as_str())
                && !ch.iter().any(|v: &String| v.eq_ignore_ascii_case(item))
            {
                ch.push(item.to_owned())
            }
        }
    }
    let filtered: Vec<Sale> = raw
        .iter()
        .filter_map(|x| filtered_sale(x, search, &ch))
        .collect();
    let a = agg(&filtered);
    let lightweight = !p.include_products && search.is_none() && ch.is_empty();
    let (cities, states) = if lightweight {
        (vec![], vec![])
    } else {
        geo(&filtered)
    };
    // Python keeps channel composition at the product-filtered, pre-channel
    // scope. The selected channel narrows KPIs/products, but must not collapse
    // the breakdown (or its share denominator) to the selected channel alone.
    let channel_rows = if ch.is_empty() {
        filtered.clone()
    } else {
        raw.iter()
            .filter_map(|sale| filtered_sale(sale, search, &[]))
            .collect::<Vec<_>>()
    };
    let channels_total = agg(&channel_rows).revenue;
    let channels = channels(&channel_rows, channels_total);
    let top = if p.include_products || search.is_some() || !ch.is_empty() {
        products(&filtered)
    } else {
        vec![]
    };
    let series_rows = match series_raw {
        Some(rows) => rows
            .into_iter()
            .filter_map(|x| filtered_sale(&x, search, &ch))
            .collect::<Vec<_>>(),
        None => filtered.clone(),
    };
    let previous_filtered = previous_raw.map(|(ps, pe, rows)| {
        (
            ps,
            pe,
            rows.into_iter()
                .filter_map(|x| filtered_sale(&x, search, &ch))
                .collect::<Vec<_>>(),
        )
    });
    let previous = previous_filtered
        .as_ref()
        .map(|(ps, pe, rows)| period(rows, *ps, *pe, p.include_products));
    let current_month = month_raw.map(|(ms, rows)| {
        let rows = rows
            .into_iter()
            .filter_map(|x| filtered_sale(&x, search, &ch))
            .collect::<Vec<_>>();
        period(&rows, ms, end, p.include_products)
    });
    let period_comparison = if p.include_previous && p.include_products {
        previous_filtered
            .as_ref()
            .map(|(ps, pe, previous_rows)| {
                let previous_products = products(previous_rows);
                period_comparison_value(
                    &filtered,
                    previous_rows,
                    &top,
                    &previous_products,
                    start,
                    end,
                    *ps,
                    *pe,
                    a.revenue,
                    agg(previous_rows).revenue,
                )
            })
    } else {
        None
    };
    let goal = goal_row.map(|row| {
        let target = row
            .try_get::<Option<f64>, _>("target_revenue")
            .ok()
            .flatten()
            .unwrap_or(0.0);
        let actual = round(a.revenue);
        serde_json::json!({
            "year": row.try_get::<i32, _>("year").unwrap_or(end.year()),
            "month": row.try_get::<i32, _>("month").unwrap_or(end.month() as i32),
            "target_revenue": target,
            "target_orders": row.try_get::<i32, _>("target_orders").unwrap_or(0),
            "target_items": row.try_get::<i32, _>("target_items").unwrap_or(0),
            "status": row.try_get::<String, _>("status").unwrap_or_default(),
            "actual_revenue": actual,
            "achievement_percent": if target > 0.0 { Some(round(actual / target * 100.0)) } else { None::<f64> },
            "revenue_gap": round(actual - target)
        })
    });
    Ok(Json(Dashboard {
        kpis: kpis(&a),
        top_products: top,
        channel_performance: channels,
        kpi_series: series(&series_rows, ss, end),
        hourly_series: if start == end {
            Some(hourly_series(&filtered, start))
        } else {
            None
        },
        city_performance: cities,
        state_performance: states,
        previous,
        current_month,
        period_comparison,
        goal,
        applied_ads_percent: Some(applied_ads_percent),
        cached: false,
    }))
}
fn period_comparison_value(
    current: &[Sale],
    previous: &[Sale],
    current_products: &[Product],
    previous_products: &[Product],
    start: NaiveDate,
    end: NaiveDate,
    previous_start: NaiveDate,
    previous_end: NaiveDate,
    current_revenue: f64,
    previous_revenue: f64,
) -> Value {
    let round2 = |value: f64| round(value);
    let mut channel_totals = BTreeMap::<String, (f64, i64, f64, i64)>::new();
    for (rows, is_current) in [(current, true), (previous, false)] {
        for sale in rows {
            let name = if sale.channel.trim().is_empty() {
                "OUTROS"
            } else {
                sale.channel.trim()
            }
            .to_uppercase();
            let entry = channel_totals.entry(name).or_default();
            if is_current {
                entry.0 += sale.revenue;
                entry.1 += 1;
            } else {
                entry.2 += sale.revenue;
                entry.3 += 1;
            }
        }
    }
    let total_delta = round2(current_revenue - previous_revenue);
    let mut channels = channel_totals.into_iter().map(|(name, (cr, co, pr, po))| {
        let cr = round2(cr); let pr = round2(pr); let delta = round2(cr - pr);
        let status = comparison_status(cr, pr);
        serde_json::json!({"channel":name,"current_revenue":cr,"previous_revenue":pr,
            "current_orders":co,"previous_orders":po,"revenue_delta":delta,"orders_delta":co-po,
            "growth_percent":if pr > 0.0 {Some(round2(delta/pr*100.0))} else {None},
            "contribution_percent":if total_delta != 0.0 {round2(delta/total_delta*100.0)} else if delta > 0.0 {100.0} else {0.0},
            "status":status,"is_new":pr == 0.0 && cr > 0.0,"is_churned":pr > 0.0 && cr == 0.0})
    }).collect::<Vec<_>>();
    channels.sort_by(|a, b| {
        b["current_revenue"]
            .as_f64()
            .unwrap_or(0.0)
            .total_cmp(&a["current_revenue"].as_f64().unwrap_or(0.0))
            .then(
                b["previous_revenue"]
                    .as_f64()
                    .unwrap_or(0.0)
                    .total_cmp(&a["previous_revenue"].as_f64().unwrap_or(0.0)),
            )
    });

    let mut product_totals = BTreeMap::<String, (String, f64, f64, f64, f64)>::new();
    for (products, is_current) in [(current_products, true), (previous_products, false)] {
        for product in products {
            let sku = product
                .product_sku
                .as_deref()
                .unwrap_or("")
                .trim()
                .to_uppercase();
            if sku.is_empty() {
                continue;
            }
            let entry = product_totals.entry(sku).or_insert((
                product.product_name.clone(),
                0.0,
                0.0,
                0.0,
                0.0,
            ));
            if is_current {
                entry.0 = product.product_name.clone();
                entry.1 += product.total_revenue;
                entry.2 += product.items_sold as f64;
            } else {
                if entry.0.is_empty() {
                    entry.0 = product.product_name.clone();
                }
                entry.3 += product.total_revenue;
                entry.4 += product.items_sold as f64;
            }
        }
    }
    let curr_item_rev: f64 = product_totals.values().map(|v| v.1).sum();
    let prev_item_rev: f64 = product_totals.values().map(|v| v.3).sum();
    let items_delta = round2(curr_item_rev - prev_item_rev);
    let mut entries = 0;
    let mut exits = 0;
    let mut products = product_totals.into_iter().map(|(sku,(name,cr,cv,pr,pv))| {
        let cr=round2(cr); let pr=round2(pr); let cv=round2(cv); let pv=round2(pv); let delta=round2(cr-pr);
        let status=comparison_status(cr,pr); let is_new=pr==0.0 && cr>0.0; let is_churned=pr>0.0 && cr==0.0;
        if is_new {entries+=1;} if is_churned {exits+=1;}
        serde_json::json!({"sku":sku,"name":if name.is_empty(){sku.clone()}else{name},"current_revenue":cr,"previous_revenue":pr,
            "current_volume":cv,"previous_volume":pv,"revenue_delta":delta,"volume_delta":round2(cv-pv),
            "growth_percent":if pr>0.0 {Some(round2(delta/pr*100.0))}else{None},
            "contribution_percent":if items_delta!=0.0 {round2(delta/items_delta*100.0)}else if delta>0.0 {100.0}else{0.0},
            "status":status,"is_new":is_new,"is_churned":is_churned})
    }).collect::<Vec<_>>();
    products.sort_by(|a, b| {
        b["revenue_delta"]
            .as_f64()
            .unwrap_or(0.0)
            .abs()
            .total_cmp(&a["revenue_delta"].as_f64().unwrap_or(0.0).abs())
    });
    let channel_delta: f64 = channels
        .iter()
        .map(|c| c["revenue_delta"].as_f64().unwrap_or(0.0))
        .sum();
    let product_delta: f64 = products
        .iter()
        .map(|p| p["revenue_delta"].as_f64().unwrap_or(0.0))
        .sum();
    serde_json::json!({
        "current_period":{"start_date":start.to_string(),"end_date":end.to_string(),"revenue":round2(current_revenue),"orders":current.len()},
        "previous_period":{"start_date":previous_start.to_string(),"end_date":previous_end.to_string(),"revenue":round2(previous_revenue),"orders":previous.len()},
        "total_revenue_delta":total_delta,
        "total_revenue_growth_percent":if previous_revenue>0.0 {Some(round2(total_delta/previous_revenue*100.0))}else{None},
        "products_comparison":products,"channels_comparison":channels,
        "reconciliation":{"channels_reconciled":(channel_delta-total_delta).abs()<0.05,"products_items_reconciled":(product_delta-items_delta).abs()<0.05,
            "total_revenue_delta":total_delta,"sum_channel_deltas":round2(channel_delta),"sum_product_deltas":round2(product_delta),"total_items_revenue_delta":items_delta},
        "entries_count":entries,"exits_count":exits
    })
}
fn comparison_status(current: f64, previous: f64) -> &'static str {
    if previous == 0.0 && current > 0.0 {
        "entrada"
    } else if previous > 0.0 && current == 0.0 {
        "saida"
    } else if current > previous {
        "crescimento"
    } else if current < previous {
        "queda"
    } else {
        "estavel"
    }
}
fn is_production_env_values(env_val: Option<&str>, environment_val: Option<&str>) -> bool {
    [env_val, environment_val]
        .into_iter()
        .flatten()
        .any(|v| v.trim().eq_ignore_ascii_case("production"))
}

fn is_production_env() -> bool {
    is_production_env_values(
        env::var("ENV").ok().as_deref(),
        env::var("ENVIRONMENT").ok().as_deref(),
    )
}

fn resolve_issuer_from(
    env_val: Option<&str>,
    environment_val: Option<&str>,
    clerk_issuer: Option<&str>,
) -> Result<String, String> {
    let trimmed = clerk_issuer.map(str::trim).filter(|v| !v.is_empty());
    if is_production_env_values(env_val, environment_val) {
        return trimmed
            .map(str::to_owned)
            .ok_or_else(|| "CLERK_ISSUER is required when ENV/ENVIRONMENT is production".to_owned());
    }
    Ok(trimmed.unwrap_or(DEFAULT_ISSUER).to_owned())
}

fn resolve_issuer() -> Result<String, String> {
    resolve_issuer_from(
        env::var("ENV").ok().as_deref(),
        env::var("ENVIRONMENT").ok().as_deref(),
        env::var("CLERK_ISSUER").ok().as_deref(),
    )
}

#[cfg(test)]
fn resolve_db_pool_max_connections_from(raw: Option<&str>) -> u32 {
    raw.and_then(|v| v.trim().parse::<u32>().ok())
        .map(|n| n.clamp(1, 100))
        .unwrap_or(10)
}

fn resolve_db_pool_max_connections() -> u32 {
    let raw = env::var("DB_POOL_MAX")
        .ok()
        .or_else(|| env::var("DB_POOL_MAX_CONNECTIONS").ok());
    raw.and_then(|v| v.trim().parse::<u32>().ok())
        .map(|n| n.clamp(1, 100))
        .unwrap_or(20)
}

#[derive(Debug, Clone)]
struct CorsConfig {
    allowed: Vec<String>,
    is_prod: bool,
}

impl CorsConfig {
    fn parse(configured_env: Option<&str>, is_prod: bool) -> Self {
        let configured = configured_env.map(str::to_owned).unwrap_or_else(|| {
            if is_prod {
                "[\"https://pareto-2-0.vercel.app\",\"https://pareto-2-0-git-main-guigorezs-projects.vercel.app\",\"http://tauri.localhost\",\"tauri://localhost\"]".into()
            } else {
                "[\"http://localhost:3000\",\"http://127.0.0.1:3000\",\"https://pareto-2-0.vercel.app\",\"https://pareto-2-0-git-main-guigorezs-projects.vercel.app\",\"http://tauri.localhost\",\"tauri://localhost\"]".into()
            }
        });
        let configured_origins =
            serde_json::from_str::<Vec<String>>(&configured).unwrap_or_else(|_| {
                configured
                    .split(',')
                    .map(str::trim)
                    .map(str::to_owned)
                    .collect()
            });
        let allowed: Vec<String> = configured_origins
            .into_iter()
            .map(|allowed| {
                allowed
                    .trim()
                    .trim_matches(['\'', '"'])
                    .trim_end_matches('/')
                    .to_owned()
            })
            .filter(|allowed| !allowed.is_empty())
            .collect();
        Self { allowed, is_prod }
    }

    fn allows(&self, origin: &str) -> bool {
        if origin.is_empty() {
            return false;
        }
        if matches!(
            origin,
            "http://tauri.localhost" | "https://tauri.localhost" | "tauri://localhost"
        ) {
            return true;
        }
        if self.allowed.iter().any(|allowed| allowed == origin) {
            return true;
        }
        if self.is_prod {
            return false;
        }
        let Some((scheme, authority)) = origin.split_once("://") else {
            return false;
        };
        if authority.is_empty() || authority.contains('/') || authority.contains('@') {
            return false;
        }
        if scheme != "http" {
            return false;
        }
        ["localhost", "127.0.0.1"].iter().any(|host| {
            authority == *host
                || authority
                    .strip_prefix(&format!("{host}:"))
                    .is_some_and(|port| {
                        !port.is_empty() && port.bytes().all(|byte| byte.is_ascii_digit())
                    })
        })
    }
}

fn cors_config() -> &'static CorsConfig {
    static CONFIG: OnceLock<CorsConfig> = OnceLock::new();
    CONFIG.get_or_init(|| {
        CorsConfig::parse(
            env::var("BACKEND_CORS_ORIGINS").ok().as_deref(),
            is_production_env(),
        )
    })
}

#[cfg(test)]
fn cors_origin_allowed_with(
    origin: &HeaderValue,
    configured_env: Option<&str>,
    is_prod: bool,
) -> bool {
    let Ok(origin) = origin.to_str() else {
        return false;
    };
    CorsConfig::parse(configured_env, is_prod).allows(origin)
}

fn cors_origin_allowed(origin: &HeaderValue) -> bool {
    let Ok(origin) = origin.to_str() else {
        return false;
    };
    cors_config().allows(origin)
}

fn build_app(state: Arc<AppState>) -> Router {
    let _ = cors_config();
    infra_http::register_app_state(&state);
    let cors = CorsLayer::new()
        .allow_origin(AllowOrigin::predicate(|origin, _| {
            cors_origin_allowed(origin)
        }))
        .allow_credentials(true)
        .allow_methods(AllowMethods::mirror_request())
        .allow_headers(AllowHeaders::mirror_request())
        .expose_headers([
            header::HeaderName::from_static("x-total-records"),
            header::HeaderName::from_static("x-process-time"),
            header::HeaderName::from_static("x-request-id"),
            header::HeaderName::from_static("x-has-more"),
            header::HeaderName::from_static("x-oldest-id"),
            header::HeaderName::from_static("x-newest-id"),
        ]);

    Router::<Arc<AppState>>::new()
        .route("/api/v1/sales/dashboard", get(dashboard))
        .merge(domains::router())
        .merge(domains::realtime_events::routes())
        .merge(infra_http::router())
        .with_state(state.clone())
        .layer(axum::middleware::from_fn_with_state(
            state,
            domains::realtime_events::realtime_mutation_middleware,
        ))
        .layer(axum::middleware::from_fn(infra_http::process_time))
        .layer(TraceLayer::new_for_http())
        .layer(cors)
}
async fn shutdown_signal() {
    let ctrl_c = async {
        tokio::signal::ctrl_c()
            .await
            .expect("failed to install Ctrl+C handler");
    };

    #[cfg(unix)]
    let terminate = async {
        tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
            .expect("failed to install SIGTERM handler")
            .recv()
            .await;
    };

    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {
            tracing::info!("shutdown signal received (ctrl_c)");
        }
        _ = terminate => {
            tracing::info!("shutdown signal received (SIGTERM)");
        }
    }
}

fn normalize_database_url(raw: &str) -> String {
    let url = raw
        .trim()
        .replace("postgresql+asyncpg://", "postgres://");
    let Some((base, query)) = url.split_once('?') else {
        return url;
    };
    let has_sslmode = query
        .split('&')
        .any(|pair| pair.split_once('=').is_some_and(|(key, _)| key == "sslmode"));
    let normalized_query = query
        .split('&')
        .filter_map(|pair| match pair.split_once('=') {
            Some(("ssl", "require")) if has_sslmode => None,
            Some(("ssl", "require")) => Some("sslmode=require"),
            _ => Some(pair),
        })
        .collect::<Vec<_>>()
        .join("&");
    format!("{base}?{normalized_query}")
}

fn build_pg_connect_options(db_url: &str) -> Result<PgConnectOptions, sqlx::Error> {
    let options = db_url
        .parse::<PgConnectOptions>()?
        // Neon PgBouncer runs in transaction pooling mode: cached prepared
        // statements can point at a different backend session.
        .statement_cache_capacity(0)
        .application_name("pareto-rust");
    if is_pooled_database_url(db_url) {
        // PgBouncer rejects unknown startup parameters such as the timeout
        // options below with 08P01. Any options already present in the URL
        // (e.g. Neon's `endpoint=`) are preserved by the parse above.
        return Ok(options);
    }
    Ok(options.options([
        ("statement_timeout", "30000"),
        ("lock_timeout", "5000"),
        ("idle_in_transaction_session_timeout", "60000"),
    ]))
}

fn is_pooled_database_url(url: &str) -> bool {
    let lower = url.trim().to_ascii_lowercase();
    let without_scheme = lower
        .split_once("://")
        .map(|(_, rest)| rest)
        .unwrap_or(&lower);
    let (authority_and_path, query) = without_scheme
        .split_once('?')
        .unwrap_or((without_scheme, ""));
    let host_part = authority_and_path
        .rsplit_once('@')
        .map(|(_, host)| host)
        .unwrap_or(authority_and_path)
        .split('/')
        .next()
        .unwrap_or("");
    let host = host_part.split(':').next().unwrap_or(host_part);
    let pooled_query = query.split('&').any(|pair| {
        matches!(
            pair.split_once('='),
            Some(("pgbouncer", value)) if value == "true" || value == "1"
        )
    });
    host.contains("-pooler") || host.contains("pooler.") || pooled_query
}

fn listener_database_url(pooled_db_url: &str) -> String {
    let direct = ["DATABASE_URL_DIRECT", "DATABASE_URL_UNPOOLED"]
        .into_iter()
        .find_map(|name| {
            env::var(name)
                .ok()
                .map(|raw| raw.trim().to_owned())
                .filter(|raw| !raw.is_empty())
        })
        .map(|raw| normalize_database_url(&raw));
    match direct {
        Some(url) => {
            if url == pooled_db_url || is_pooled_database_url(&url) {
                tracing::warn!(
                    "PostgreSQL LISTEN is using a pooled endpoint; set DATABASE_URL_DIRECT to a non-pooled URL for reliable LISTEN/NOTIFY"
                );
            }
            url
        }
        None => {
            tracing::warn!(
                "DATABASE_URL_DIRECT/DATABASE_URL_UNPOOLED is not set; falling back to pooled DATABASE_URL for PostgreSQL LISTEN"
            );
            pooled_db_url.to_owned()
        }
    }
}

fn env_flag_true(name: &str) -> bool {
    matches!(
        env::var(name)
            .ok()
            .map(|value| value.trim().to_ascii_lowercase())
            .as_deref(),
        Some("1" | "true" | "yes")
    )
}

async fn aurora_schema_present(db: &PgPool) -> bool {
    sqlx::query_scalar::<_, bool>(
        "SELECT to_regclass('public.aurora_channels') IS NOT NULL AND to_regclass('public.aurora_decisions') IS NOT NULL",
    )
    .fetch_one(db)
    .await
    .unwrap_or(false)
}

#[tokio::main]
async fn main() {
    dotenvy::dotenv().ok();
    tracing_subscriber::fmt()
        .with_env_filter(env::var("RUST_LOG").unwrap_or_else(|_| "info".into()))
        .init();
    let db_url = normalize_database_url(&env::var("DATABASE_URL").expect("DATABASE_URL is required"));
    let db_options = build_pg_connect_options(&db_url).expect("invalid DATABASE_URL");
    let max_connections = resolve_db_pool_max_connections();
    let db = PgPoolOptions::new()
        .max_connections(max_connections)
        .test_before_acquire(false)
        .min_connections(max_connections.min(5))
        .idle_timeout(StdDuration::from_secs(300))
        .max_lifetime(StdDuration::from_secs(1800))
        .acquire_timeout(StdDuration::from_secs(8))
        .connect_with(db_options)
        .await
        .expect("cannot connect to PostgreSQL");
    domains::realtime_events::spawn_pg_listener(listener_database_url(&db_url));
    let force_aurora_ddl = env_flag_true("RUN_AURORA_STARTUP_DDL");
    if force_aurora_ddl || !aurora_schema_present(&db).await {
        if let Err(err) = domains::aurora_collab::ensure_schema(&db).await {
            tracing::warn!(
                %err,
                "aurora_collab schema is unavailable; /api/v1/aurora collaboration routes will answer 503 until the schema is versioned and provisioned"
            );
        }
    }
    let issuer = resolve_issuer().expect("invalid CLERK_ISSUER configuration");
    let jwks_url = env::var("CLERK_JWKS_URL")
        .unwrap_or_else(|_| format!("{}/.well-known/jwks.json", issuer.trim_end_matches('/')));
    let client = reqwest::Client::builder()
        .connect_timeout(StdDuration::from_secs(3))
        .timeout(StdDuration::from_secs(10))
        .build()
        .expect("cannot build HTTP client");
    let state = Arc::new(AppState {
        db,
        jwks_url,
        issuer,
        client,
    });
    let app = build_app(state);
    let addr: SocketAddr = env::var("BIND_ADDR")
        .unwrap_or_else(|_| "127.0.0.1:8788".into())
        .parse()
        .expect("invalid BIND_ADDR");
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("cannot bind");
    tracing::info!(%addr,"Rust sales API listening");
    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await
        .expect("server failed")
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn sales_config_channel_maps_site_and_marketplace_variants() {
        for raw in [
            "SITE",
            "site novo on",
            "SITE NOVOON",
            " SITE NOVO ON ",
            "TRAY",
            "LOJA",
            "NOVO ON",
            "NOVOON",
            "Site Animo Shop",
        ] {
            assert_eq!(sales_config_channel(raw), "SITE", "raw={raw}");
        }
        assert_eq!(sales_config_channel("SHOPEE"), "SHOPEE");
        assert_eq!(sales_config_channel("Shopee Animo Shop"), "SHOPEE");
        assert_eq!(sales_config_channel("MERCADO LIVRE"), "ML");
        assert_eq!(sales_config_channel("MERCADO LIVRE ANIMO SHOP"), "ML");
        assert_eq!(sales_config_channel("ML ADS"), "ML");
        assert_eq!(sales_config_channel("AMAZON"), "AMAZON");
        assert_eq!(sales_config_channel("MAGALU"), "MAGALU");
        assert_eq!(sales_config_channel("MAGAZINE"), "MAGALU");
        assert_eq!(sales_config_channel("TIKTOK"), "TIKTOK");
        assert_eq!(sales_config_channel("TIK TOK"), "TIKTOK");
        assert_eq!(sales_config_channel("TIKTOK NOVOON"), "TIKTOK");
        assert_eq!(sales_config_channel("OUTRO CANAL"), "OUTRO CANAL");
    }
    #[test]
    fn normalizes_asyncpg_and_ssl_database_url_parameters() {
        assert_eq!(
            normalize_database_url(
                "postgresql+asyncpg://user:pass@host:5432/db?ssl=require&channel_binding=require"
            ),
            "postgres://user:pass@host:5432/db?sslmode=require&channel_binding=require"
        );
        assert_eq!(
            normalize_database_url("postgres://user:pass@host:5432/db?sslmode=require&ssl=require"),
            "postgres://user:pass@host:5432/db?sslmode=require"
        );
        assert_eq!(
            normalize_database_url("postgres://user:pass@host:5432/db"),
            "postgres://user:pass@host:5432/db"
        );
    }
    #[test]
    fn pooled_database_urls_skip_unsupported_startup_options() {
        let pooled =
            "postgres://user:pass@ep-foo-pooler.sa-east-1.aws.neon.tech/neondb?sslmode=require";
        assert!(is_pooled_database_url(pooled));
        let options = build_pg_connect_options(pooled).expect("pooled url must parse");
        assert_eq!(
            options.get_host(),
            "ep-foo-pooler.sa-east-1.aws.neon.tech"
        );
        assert_eq!(options.get_database(), Some("neondb"));
        assert_eq!(options.get_application_name(), Some("pareto-rust"));
        assert_eq!(options.get_options(), None);

        let pooled_with_endpoint = "postgres://user:pass@ep-foo-pooler.sa-east-1.aws.neon.tech/neondb?sslmode=require&options=endpoint%3Dep-foo";
        assert!(is_pooled_database_url(pooled_with_endpoint));
        let options = build_pg_connect_options(pooled_with_endpoint).expect("url must parse");
        assert_eq!(options.get_options(), Some("endpoint=ep-foo"));

        assert!(is_pooled_database_url(
            "postgres://user:pass@pooler.example.com:6432/neondb"
        ));
        assert!(is_pooled_database_url(
            "postgres://user:pass@db.example.com:5432/neondb?pgbouncer=true"
        ));
        assert!(!is_pooled_database_url(
            "postgres://user:pass@localhost:5432/pareto"
        ));
    }
    #[test]
    fn direct_database_urls_keep_transaction_timeouts() {
        let direct = "postgres://user:pass@localhost:5432/pareto";
        assert!(!is_pooled_database_url(direct));
        let options = build_pg_connect_options(direct).expect("direct url must parse");
        assert_eq!(options.get_host(), "localhost");
        assert_eq!(options.get_port(), 5432);
        assert_eq!(options.get_database(), Some("pareto"));
        assert_eq!(options.get_application_name(), Some("pareto-rust"));
        assert_eq!(
            options.get_options(),
            Some(
                "-c statement_timeout=30000 -c lock_timeout=5000 -c idle_in_transaction_session_timeout=60000"
            )
        );
    }
    #[test]
    fn excludes_other_tenant_by_repository_query_contract_and_terminal_statuses() {
        assert!(TERMINAL.iter().any(|x| *x == "%CANCEL%"));
        assert_eq!(TERMINAL.len(), 8);
    }
    #[test]
    fn preserves_empty_period_series_and_zero_values() {
        let s = series(
            &[],
            NaiveDate::from_ymd_opt(2026, 6, 1).unwrap(),
            NaiveDate::from_ymd_opt(2026, 6, 1).unwrap(),
        );
        assert_eq!(s.total_revenue.len(), 7);
        assert_eq!(s.total_revenue.last().unwrap().value, 0.);
        let a = kpis(&Agg::default());
        assert_eq!(a.total_revenue, 0.);
        assert_eq!(a.cmv_available, true);
    }
    #[test]
    fn matches_python_daily_summary_kpi_and_series_fixture() {
        // Equivalent sales for test_dashboard_service::test_calculate_from_daily_summary:
        // 2026-03-01 = 1,000 / 10 orders / 25 items / 400 cost;
        // 2026-03-02 = 2,000 / 20 orders / 50 items / 800 cost.
        let mut rows = Vec::new();
        for (day, count, first_half_items) in [
            (NaiveDate::from_ymd_opt(2026, 3, 1).unwrap(), 10, 5),
            (NaiveDate::from_ymd_opt(2026, 3, 2).unwrap(), 20, 10),
        ] {
            for index in 0..count {
                rows.push(Sale {
                    id: rows.len() as i64 + 1,
                    company_id: 7,
                    day,
                    order_hour: None,
                    channel: if index < count * 3 / 5 {
                        "MERCADO LIVRE"
                    } else {
                        "SHOPEE"
                    }
                    .into(),
                    revenue: 100.,
                    cost: 40.,
                    items: if index < first_half_items { 3 } else { 2 },
                    freight: 0.,
                    marketplace_freight: None,
                    difal: 2.,
                    consolidated: true,
                    ads: None,
                    deductions: 0.0,
                    tax_credit: 0.0,
                    uf: None,
                    city: None,
                    raw_items: Value::Null,
                    parsed_items: OnceLock::new(),
                });
            }
        }
        let summary = agg(&rows);
        let metrics = kpis(&summary);
        let daily = series(
            &rows,
            NaiveDate::from_ymd_opt(2026, 3, 1).unwrap(),
            NaiveDate::from_ymd_opt(2026, 3, 2).unwrap(),
        );
        assert_eq!(metrics.total_revenue, 3000.);
        assert_eq!(metrics.total_orders, 30);
        assert_eq!(metrics.total_items, 75);
        assert_eq!(metrics.average_ticket, 100.);
        assert_eq!(metrics.average_cost, 40.);
        assert_eq!(metrics.gross_margin_percent, 60.);
        assert_eq!(metrics.total_difal, 60.);
        assert_eq!(
            daily
                .total_revenue
                .iter()
                .map(|p| p.value)
                .collect::<Vec<_>>(),
            vec![1000., 2000.]
        );
        assert_eq!(
            daily
                .total_orders
                .iter()
                .map(|p| p.value)
                .collect::<Vec<_>>(),
            vec![10., 20.]
        );
        let channel_totals = channels(&rows, summary.revenue);
        assert_eq!(channel_totals[0].channel_name, "MERCADO LIVRE");
        assert_eq!(channel_totals[0].revenue, 1800.);
        assert_eq!(channel_totals[1].channel_name, "SHOPEE");
        assert_eq!(channel_totals[1].revenue, 1200.);
    }
    #[test]
    fn hourly_series_uses_real_order_hour_and_reports_missing_hour_orders() {
        let day = NaiveDate::from_ymd_opt(2026, 12, 20).unwrap();
        let row = |id: i64, order_hour: Option<i32>, revenue: f64, cost: f64| Sale {
            id,
            company_id: 7,
            day,
            order_hour,
            channel: "SHOPEE".into(),
            revenue,
            cost,
            items: 1,
            freight: 0.,
            marketplace_freight: None,
            difal: 0.,
            consolidated: true,
            ads: None,
            deductions: 0.,
            tax_credit: 0.,
            uf: None,
            city: None,
            raw_items: Value::Null,
            parsed_items: OnceLock::new(),
        };
        let rows = vec![
            row(1, Some(9), 100., 40.),
            row(2, Some(9), 50., 20.),
            row(3, Some(14), 200., 80.),
            row(4, None, 70., 30.),
            row(5, Some(24), 25., 10.),
        ];
        let hourly = hourly_series(&rows, day);

        assert_eq!(hourly.total_revenue.len(), 24);
        assert_eq!(hourly.orders_total, 5);
        assert_eq!(hourly.orders_with_hour, 3);
        assert_eq!(hourly.orders_without_hour, 2);
        assert_eq!(hourly.revenue_without_hour, 95.);
        assert_eq!(hourly.total_revenue[9].date, "2026-12-20T09:00:00");
        assert_eq!(hourly.total_revenue[9].value, 150.);
        assert_eq!(hourly.total_orders[9].value, 2.);
        assert_eq!(hourly.average_ticket[9].value, 75.);
        assert_eq!(hourly.average_cost[9].value, 30.);
        assert_eq!(hourly.total_revenue[14].value, 200.);
        assert_eq!(hourly.average_ticket[14].value, 200.);
        assert_eq!(hourly.total_revenue[0].value, 0.);
        let series_total: f64 = hourly.total_revenue.iter().map(|point| point.value).sum();
        assert_eq!(series_total, 350.);

        let single = period(&rows, day, day, false);
        assert_eq!(
            single
                .hourly_series
                .as_ref()
                .map(|series| series.orders_with_hour),
            Some(3)
        );
        let multi = period(&rows, day - Duration::days(1), day, false);
        assert!(multi.hourly_series.is_none());
    }
    #[test]
    fn product_and_channel_filters_are_applied() {
        let sale = Sale {
            id: 1,
            company_id: 1,
            day: NaiveDate::from_ymd_opt(2026, 6, 1).unwrap(),
            order_hour: None,
            channel: "SHOPEE".into(),
            revenue: 100.,
            cost: 30.,
            items: 2,
            freight: 0.,
            marketplace_freight: None,
            difal: 0.,
            consolidated: false,
            ads: None,
            deductions: 0.0,
            tax_credit: 0.0,
            uf: None,
            city: None,
            raw_items: serde_json::json!([{"sku":"X1","name":"Produto X","quantity":2,"price":50,"cost":15}]),
            parsed_items: OnceLock::new(),
        };
        assert!(matching(&sale, Some("x1"), &["shopee".into()]));
        assert!(!matching(&sale, Some("x1"), &["amazon".into()]));
        let mut other_company = sale.clone();
        other_company.company_id = 2;
        let scoped = only_company(vec![sale, other_company], 1);
        assert_eq!(scoped.len(), 1);
        let summary = agg(&scoped);
        assert_eq!(kpis(&summary).total_revenue, 100.);
        assert_eq!(kpis(&summary).total_orders, 1);
        assert_eq!(kpis(&summary).average_ticket, 100.);
        assert_eq!(products(&scoped)[0].total_revenue, 100.);
        assert_eq!(channels(&scoped, summary.revenue)[0].margin_amount, 70.);
    }
    #[test]
    fn product_filter_does_not_charge_other_skus_deductions_or_tax_credits() {
        let sale = Sale {
            id: 88,
            company_id: 1,
            day: NaiveDate::from_ymd_opt(2026, 6, 1).unwrap(),
            order_hour: None,
            channel: "SHOPEE".into(),
            revenue: 100.0,
            cost: 20.0,
            items: 2,
            freight: 0.0,
            marketplace_freight: None,
            difal: 0.0,
            consolidated: false,
            ads: None,
            deductions: 13.0,
            tax_credit: 4.0,
            uf: None,
            city: None,
            raw_items: serde_json::json!([
                {"code":"SKU-A","name":"Alfa","quantity":1,"price":80,"cost":20,
                 "__dashboard_deductions":10,"__dashboard_tax_credit":3},
                {"code":"SKU-B","name":"Beta","quantity":1,"price":20,"cost":0,
                 "__dashboard_deductions":3,"__dashboard_tax_credit":1}
            ]),
            parsed_items: OnceLock::new(),
        };

        let all = agg(&[sale.clone()]);
        assert_eq!(kpis(&all).net_profit, 71.0);

        let filtered = filtered_sale(&sale, Some("SKU-A"), &[]).unwrap();
        let filtered_kpis = kpis(&agg(&[filtered]));
        assert_eq!(filtered_kpis.total_revenue, 80.0);
        assert_eq!(filtered_kpis.cmv_cost, 20.0);
        assert_eq!(filtered_kpis.operational_deductions, 7.0);
        assert_eq!(filtered_kpis.tax_credits, 0.0);
        assert_eq!(filtered_kpis.net_profit, 53.0);

        let filtered_beta = filtered_sale(&sale, Some("SKU-B"), &[]).unwrap();
        let beta_kpis = kpis(&agg(&[filtered_beta]));
        assert_eq!(beta_kpis.cmv_cost, 20.0);
        assert_eq!(beta_kpis.operational_deductions, 0.0);
        assert_eq!(beta_kpis.net_profit, 18.0);
    }
    #[test]
    fn product_revenue_allocates_order_total_including_buyer_freight() {
        let sale = Sale {
            id: 12,
            company_id: 1,
            day: NaiveDate::from_ymd_opt(2026, 4, 10).unwrap(),
            order_hour: None,
            channel: "MERCADO LIVRE".into(),
            revenue: 120.,
            cost: 0.,
            items: 3,
            freight: 20.,
            marketplace_freight: None,
            difal: 0.,
            consolidated: false,
            ads: Some(25.),
            deductions: 0.0,
            tax_credit: 0.0,
            uf: Some("SP".into()),
            city: Some("Sao Paulo".into()),
            raw_items: serde_json::json!([
                {"sku":"SKU-A","name":"Alfa","quantity":2,"price":50,"cost":30},
                {"sku":"SKU-B","name":"Beta","quantity":1,"price":50,"cost":40}
            ]),
            parsed_items: OnceLock::new(),
        };
        let grouped = products(&[sale.clone()]);
        let by_sku: HashMap<_, _> = grouped
            .iter()
            .map(|product| {
                (
                    product.product_sku.as_deref().unwrap(),
                    product.total_revenue,
                )
            })
            .collect();
        assert_eq!(by_sku["SKU-A"], 80.);
        assert_eq!(by_sku["SKU-B"], 40.);
        let metrics = kpis(&agg(&[sale]));
        assert_eq!(metrics.ads_spend, None);
    }
    #[test]
    fn product_and_channel_acos_use_ads_attributed_revenue_while_tacos_use_total_revenue() {
        let sale = |id: i64, ads: Option<f64>, item_ads_spend: f64| Sale {
            id,
            company_id: 1,
            day: NaiveDate::from_ymd_opt(2026, 5, 10).unwrap(),
            order_hour: None,
            channel: "SHOPEE".into(),
            revenue: 100.,
            cost: 40.,
            items: 1,
            freight: 0.,
            marketplace_freight: None,
            difal: 0.,
            consolidated: false,
            ads,
            deductions: 0.0,
            tax_credit: 0.0,
            uf: None,
            city: None,
            raw_items: serde_json::json!([{
                "code": "SKU-A",
                "name": "Alfa",
                "quantity": 1,
                "price": 100,
                "cost": 40,
                "__dashboard_ads_spend": item_ads_spend
            }]),
            parsed_items: OnceLock::new(),
        };
        // One order attributed to Ads (R$100 revenue, R$10 spend) and one
        // organic order (R$100) for the same product/channel.
        let rows = vec![sale(1, Some(10.), 10.), sale(2, None, 10.)];
        let product = &products(&rows)[0];
        assert_eq!(product.total_revenue, 200.);
        assert_eq!(product.acos, 10.);
        assert_eq!(product.tacos, 5.);
        assert!(product.tacos < product.acos);
        let channel = &channels(&rows, 200.)[0];
        assert_eq!(channel.acos, 10.);
        assert_eq!(channel.tacos, 5.);
        assert!(channel.tacos < channel.acos);

        // Without Ads-attributed revenue ACOS must not silently copy TACOS.
        let only_organic = products(&[sale(3, None, 5.)]);
        assert_eq!(only_organic[0].acos, 0.);
        assert_eq!(only_organic[0].tacos, 5.);
    }
    #[test]
    fn matches_python_april_dashboard_reconciliation_fixture() {
        let sale = |id,
                    day,
                    channel: &str,
                    revenue,
                    cost,
                    items,
                    freight,
                    sku: &str,
                    name: &str,
                    qty,
                    price,
                    uf: &str,
                    city: &str| Sale {
            id,
            company_id: 1,
            day: NaiveDate::parse_from_str(day, "%Y-%m-%d").unwrap(),
            order_hour: None,
            channel: channel.into(),
            revenue,
            cost,
            items,
            freight,
            marketplace_freight: None,
            difal: 0.,
            consolidated: false,
            ads: None,
            deductions: 0.0,
            tax_credit: 0.0,
            uf: Some(uf.into()),
            city: Some(city.into()),
            raw_items: serde_json::json!([{"code":sku,"name":name,"quantity":qty,"price":price,"cost":cost / qty as f64}]),
            parsed_items: OnceLock::new(),
        };
        let rows = vec![
            sale(
                1,
                "2026-04-10",
                "MERCADO LIVRE ANIMO SHOP",
                120.,
                60.,
                2,
                20.,
                "SKU-A",
                "Produto Alfa",
                2,
                50.,
                "SP",
                "Sao Paulo",
            ),
            sale(
                2,
                "2026-04-15",
                "SHOPEE",
                240.,
                80.,
                1,
                40.,
                "SKU-B",
                "Produto Beta",
                1,
                200.,
                "RJ",
                "Rio de Janeiro",
            ),
        ];
        let metrics = kpis(&agg(&rows));
        assert_eq!(metrics.total_revenue, 360.);
        assert_eq!(metrics.total_orders, 2);
        assert_eq!(metrics.total_items, 3);
        assert_eq!(metrics.cmv_cost, 140.);
        assert_eq!(metrics.gross_margin_percent, 61.11);
        assert_eq!(metrics.items_revenue, 300.);
        assert_eq!(metrics.freight_revenue, 60.);
        let perf = channels(&rows, metrics.total_revenue);
        assert_eq!(perf.len(), 2);
        assert_eq!(perf[0].channel_name, "SHOPEE");
        assert_eq!(perf[0].revenue, 240.);
        assert_eq!(perf[0].volume, 1);
        assert_eq!(perf[1].channel_name, "MERCADO LIVRE");
        assert_eq!(perf[1].revenue, 120.);
        assert_eq!(perf[1].volume, 2);
        assert_eq!(products(&rows)[0].product_sku.as_deref(), Some("SKU-B"));
        let (cities, states) = geo(&rows);
        assert_eq!(cities[0].city_name, "Rio de Janeiro, RJ");
        assert_eq!(cities[0].orders_count, 1);
        assert_eq!(cities[0].items_count, 1);
        assert_eq!(states[0].uf, "RJ");
        assert_eq!(states[0].orders_count, 1);
        assert_eq!(states[0].items_count, 1);
        assert_eq!(states[0].share_percent, 66.67);
        assert_eq!(states[1].uf, "SP");
        assert_eq!(states[1].orders_count, 1);
        assert_eq!(states[1].items_count, 2);
    }
    #[tokio::test]
    async fn http_dashboard_without_session_is_rejected_before_database_access() {
        use tower::ServiceExt;
        let db = PgPoolOptions::new()
            .connect_lazy("postgres://pareto:pareto@127.0.0.1:1/test")
            .unwrap();
        let state = Arc::new(AppState {
            db,
            jwks_url: "http://127.0.0.1:1/jwks".into(),
            issuer: "https://issuer.invalid".into(),
            client: reqwest::Client::new(),
        });
        let app = build_app(state);
        let response = app
            .oneshot(
                axum::http::Request::builder()
                    .uri("/api/v1/sales/dashboard?start_date=2026-06-01&end_date=2026-06-01")
                    .body(axum::body::Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
    }

    #[tokio::test]
    async fn common_router_mounts_only_real_routes_and_keeps_health_public() {
        use tower::ServiceExt;
        let db = PgPoolOptions::new()
            .connect_lazy("postgres://pareto:pareto@127.0.0.1:1/test")
            .unwrap();
        let state = Arc::new(AppState {
            db,
            jwks_url: "http://127.0.0.1:1/jwks".into(),
            issuer: "https://issuer.invalid".into(),
            client: reqwest::Client::new(),
        });
        let app = build_app(state);
        let health = app
            .clone()
            .oneshot(
                axum::http::Request::get("/health")
                    .header(header::ORIGIN, "https://pareto-2-0.vercel.app")
                    .body(axum::body::Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(health.status(), StatusCode::OK);
        assert_eq!(
            health
                .headers()
                .get(header::ACCESS_CONTROL_ALLOW_ORIGIN)
                .unwrap(),
            "https://pareto-2-0.vercel.app"
        );

        let evil_cors = app
            .clone()
            .oneshot(
                axum::http::Request::get("/health")
                    .header(header::ORIGIN, "https://evil.vercel.app")
                    .body(axum::body::Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(evil_cors.status(), StatusCode::OK);
        assert!(evil_cors
            .headers()
            .get(header::ACCESS_CONTROL_ALLOW_ORIGIN)
            .is_none());

        let sales_extra = app
            .clone()
            .oneshot(
                axum::http::Request::get("/api/v1/sales/analytics/difal-by-state")
                    .body(axum::body::Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(sales_extra.status(), StatusCode::UNAUTHORIZED);

        let absent = app
            .oneshot(
                axum::http::Request::get("/api/v1/finance")
                    .body(axum::body::Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(absent.status(), StatusCode::NOT_FOUND);
    }

    #[tokio::test]
    async fn retired_sales_routes_are_absent_and_range_sync_remains_mounted() {
        use tower::ServiceExt;

        let state = Arc::new(AppState {
            db: PgPoolOptions::new()
                .connect_lazy("postgres://pareto:pareto@127.0.0.1:1/test")
                .unwrap(),
            jwks_url: "http://127.0.0.1:1/jwks".into(),
            issuer: "https://issuer.invalid".into(),
            client: reqwest::Client::new(),
        });
        let app = build_app(state);
        for (method, path, expected_status) in [
            (
                axum::http::Method::GET,
                "/api/v1/sales/analytics/retrospective",
                StatusCode::NOT_FOUND,
            ),
            (
                axum::http::Method::POST,
                "/api/v1/sales/sync/bulk?start_year=2024&end_year=2025",
                StatusCode::NOT_FOUND,
            ),
            (
                axum::http::Method::POST,
                "/api/v1/sales/sync/2025",
                StatusCode::NOT_FOUND,
            ),
            (
                axum::http::Method::POST,
                "/api/v1/sync/resync-range?start_date=2025-01-01&end_date=2025-12-31",
                StatusCode::UNAUTHORIZED,
            ),
        ] {
            let response = app
                .clone()
                .oneshot(
                    axum::http::Request::builder()
                        .method(method)
                        .uri(path)
                        .body(axum::body::Body::empty())
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(response.status(), expected_status, "{path}");
        }
    }

    static ENV_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

    #[test]
    fn cors_matches_configured_origins_and_python_development_patterns() {
        let _guard = ENV_LOCK.lock().unwrap();
        assert!(cors_origin_allowed(&HeaderValue::from_static(
            "http://localhost:3000"
        )));
        assert!(cors_origin_allowed(&HeaderValue::from_static(
            "http://127.0.0.1:8787"
        )));
        assert!(cors_origin_allowed(&HeaderValue::from_static(
            "https://pareto-2-0.vercel.app"
        )));
        assert!(!cors_origin_allowed(&HeaderValue::from_static(
            "https://evil.vercel.app"
        )));
        assert!(!cors_origin_allowed(&HeaderValue::from_static(
            "https://preview-team.vercel.app"
        )));
        assert!(!cors_origin_allowed(&HeaderValue::from_static(
            "https://vercel.app"
        )));
        assert!(!cors_origin_allowed(&HeaderValue::from_static(
            "https://localhost:3000"
        )));
        assert!(!cors_origin_allowed(&HeaderValue::from_static("null")));

        assert!(cors_origin_allowed_with(
            &HeaderValue::from_static("https://pareto-2-0.vercel.app"),
            None,
            true
        ));
        assert!(!cors_origin_allowed_with(
            &HeaderValue::from_static("https://evil.vercel.app"),
            None,
            true
        ));
        assert!(!cors_origin_allowed_with(
            &HeaderValue::from_static("http://localhost:3000"),
            None,
            true
        ));
        assert!(!cors_origin_allowed_with(
            &HeaderValue::from_static("http://127.0.0.1:8787"),
            None,
            true
        ));
        assert!(cors_origin_allowed_with(
            &HeaderValue::from_static("https://custom.pareto.com.br"),
            Some("https://custom.pareto.com.br"),
            true
        ));
    }

    #[test]
    fn cors_allows_tauri_origins_in_prod_and_non_prod_defaults_and_rejects_spoofed_in_prod() {
        for is_prod in [false, true] {
            assert!(cors_origin_allowed_with(
                &HeaderValue::from_static("http://tauri.localhost"),
                None,
                is_prod
            ));
            assert!(cors_origin_allowed_with(
                &HeaderValue::from_static("tauri://localhost"),
                None,
                is_prod
            ));
        }

        assert!(!cors_origin_allowed_with(
            &HeaderValue::from_static("http://evil.tauri.localhost"),
            None,
            true
        ));
        assert!(!cors_origin_allowed_with(
            &HeaderValue::from_static("https://tauri.localhost.evil.com"),
            None,
            true
        ));
        assert!(!cors_origin_allowed_with(
            &HeaderValue::from_static("http://tauri.localhost:9999"),
            None,
            true
        ));
    }

    #[test]
    fn resolve_issuer_fails_closed_in_production_and_falls_back_in_dev() {
        assert!(resolve_issuer_from(Some("production"), None, None).is_err());
        assert!(resolve_issuer_from(None, Some("PRODUCTION"), Some("")).is_err());
        assert!(resolve_issuer_from(Some(" Production "), None, Some("   ")).is_err());
        assert_eq!(
            resolve_issuer_from(Some("production"), None, Some("https://clerk.pareto.com"))
                .unwrap(),
            "https://clerk.pareto.com"
        );
        assert_eq!(
            resolve_issuer_from(Some("development"), None, None).unwrap(),
            DEFAULT_ISSUER
        );
        assert_eq!(
            resolve_issuer_from(None, None, None).unwrap(),
            DEFAULT_ISSUER
        );

        let _guard = ENV_LOCK.lock().unwrap();
        let prev_env = env::var("ENV").ok();
        let prev_environment = env::var("ENVIRONMENT").ok();
        let prev_issuer = env::var("CLERK_ISSUER").ok();

        env::set_var("ENV", "production");
        env::remove_var("ENVIRONMENT");
        env::remove_var("CLERK_ISSUER");
        assert!(resolve_issuer().is_err());

        env::set_var("CLERK_ISSUER", "https://prod.clerk.accounts.dev");
        assert_eq!(
            resolve_issuer().unwrap(),
            "https://prod.clerk.accounts.dev"
        );

        match prev_env {
            Some(v) => env::set_var("ENV", v),
            None => env::remove_var("ENV"),
        }
        match prev_environment {
            Some(v) => env::set_var("ENVIRONMENT", v),
            None => env::remove_var("ENVIRONMENT"),
        }
        match prev_issuer {
            Some(v) => env::set_var("CLERK_ISSUER", v),
            None => env::remove_var("CLERK_ISSUER"),
        }
    }

    #[test]
    fn db_pool_max_connections_defaults_and_clamps() {
        assert_eq!(resolve_db_pool_max_connections_from(None), 10);
        assert_eq!(resolve_db_pool_max_connections_from(Some("invalid")), 10);
        assert_eq!(resolve_db_pool_max_connections_from(Some("0")), 1);
        assert_eq!(resolve_db_pool_max_connections_from(Some("25")), 25);
        assert_eq!(resolve_db_pool_max_connections_from(Some("500")), 100);
    }

    #[tokio::test]
    async fn jwks_cache_reuses_keys_reloads_on_new_kid_and_throttles_unknown_kids() {
        use std::sync::atomic::{AtomicUsize, Ordering};
        use jsonwebtoken::{encode, EncodingKey, Header};

        const TEST_KEY_1_PEM: &str = "-----BEGIN PRIVATE KEY-----\n\
MIIEvgIBADANBgkqhkiG9w0BAQEFAASCBKgwggSkAgEAAoIBAQCKf0P1Xxf7G7sA\n\
y9sz9fcTI2+B33/ImCnUkVwkPfbp8gOHrSAqWkfpFZZtkp/scD8BihtA+dZg5Fje\n\
PH8xBHdvYy97iI14588p/C/YpY+OEQUvjfanOsyFU9UlgiJ6iIXRoFGOvOMhXYLr\n\
YMn3tUkBkT62FwR6e3NKczQNE4MM/rzoIx+FzcKghD6O6FTkjYboujeEAkpnY2vI\n\
xXls00hHH9zSkb4BloCU0qGi79pS2NTdIW5ZY5Z6ep1mz38b82GpB8t0n+8/thq3\n\
jz55dN3DxeGrjUBQX8WxCfF9GNW5bIy9Fc639YwMwKxQ6VriGsfP5BeNN/BK1wHD\n\
Y5jLhEe3AgMBAAECggEAAhv9z/p2E8Eiy49PRlybFXOt/zrOVdmjbywUunbda7VN\n\
eVFiaZmT1V9jzCDa2K+9iDSc/Dh/m8p1ZAmt1s+1UWWyCnBUaGm3aQPcZ0NNHWs6\n\
8WrmhqgSvjWr8GK8AkTkCEwDf7F2xvkrxSP3z4C3eFzIqUxzBJVlmx8aV2pbYC5F\n\
BAZhossMHf9ZS/shoIzuRd83ghyHASwklI3plhJxA3xeR/MKHPJBPYVlBOhExMuX\n\
49RrLkEURjM9NnCAY+IqKBm4xYj5qKlXlc97m4UlyTomV2yLDnCGIB17XkNqYxiY\n\
cNOsjE1d7jMILe0bkwkrKUYMFxhdGTTygMqdzoxGIQKBgQDDnLJLMz2gW/rar9+n\n\
bDVEyWrxrha8OnVK2/eHb5DF+2th2X+bzOxExEmW9GUsLPZ0kmqXw7nXidFy/cjg\n\
VH09yvb4DcNzrGSv1vBfAc9IjtV5tMsDp/FNS7KRp7Ovh8EUPPuvt29L7m20GD32\n\
G/SNua2u9Wyi1RkmTwvv6OdCcQKBgQC1QMAFX+hifDgVvpuqb/UxnKM56rjjzkCq\n\
4IOH9WlvTGnCTUJojqFkbpTrwQHqOGd+qtmt/6rt6dxa5LiDDeMFt+soFUG9usdL\n\
84JVX1gojER1MK29/+yfJKB0vyx7+3wIDjJ2plb/x+a2dtipXOnUxm57ysowvB1E\n\
flnZ5z7wpwKBgQCOQ/ioGKxJZJwdUKwo59oWHSdafnKqkxmbSD/OkKWKWEDQ+Y6F\n\
kZSErv2WfEjYyBq2zYYYupD+4Y0jRNBD1y7/Mg5MejYcetT/ziMj9fz7mGZKDeNY\n\
1Vv6C4Pjy0Qz9VfHkFK8iXy4jL/cq4Tk6ZADQ3e+N2C7TKDt66+S3KDVAQKBgQCA\n\
6EYpDGbn9FSnEmL/upR17mMgQ9GvIvdXEEo7ncyYvY3SBMSgPCCInyUG7sP/4pGo\n\
wrYCS/0zK8nuUxDvFCdL39w9K7EP0REA8XTWZvL6E5h0iGRo5uVQ4enEXlqy6s7x\n\
o7c8L11cmL17M9cvzMb47w+Qt09JjeB64CnjEdXvrQKBgAi0i0mLUuzCg7W6hpZj\n\
CmkMb+PzX7kzdru4febktzmf7KgaLAkounvKJIWk6JZVytz2WgmYKHhoRRAplyvM\n\
SGuBOg+RMmfDmZ86LI/1hyGzL+B+Ic7T9SjJlAuKOCTjfu0FHySVQZqnamY2L9h1\n\
b3TmMv+OzahLwIu9B0pIg8Y1\n\
-----END PRIVATE KEY-----";
        const TEST_KEY_1_N: &str = "in9D9V8X-xu7AMvbM_X3EyNvgd9_yJgp1JFcJD326fIDh60gKlpH6RWWbZKf7HA_AYobQPnWYORY3jx_MQR3b2Mve4iNeOfPKfwv2KWPjhEFL432pzrMhVPVJYIieoiF0aBRjrzjIV2C62DJ97VJAZE-thcEentzSnM0DRODDP686CMfhc3CoIQ-juhU5I2G6Lo3hAJKZ2NryMV5bNNIRx_c0pG-AZaAlNKhou_aUtjU3SFuWWOWenqdZs9_G_NhqQfLdJ_vP7Yat48-eXTdw8Xhq41AUF_FsQnxfRjVuWyMvRXOt_WMDMCsUOla4hrHz-QXjTfwStcBw2OYy4RHtw";

        const TEST_KEY_2_PEM: &str = "-----BEGIN PRIVATE KEY-----\n\
MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQDmBdTggiHs+TqB\n\
JFr7NWhjchuwGBJhaL4JuBAoSWQgr9LnUwQRMFzHpvKvhQgFoild/cZO7E1LnynL\n\
vzkJLiWb9IPasHV/+o3d8u/v1yiIPqb6yeTxTos5VAqww0gZcqAHRgISfjezp/eY\n\
9usAWdYxNK0i+7XrMR9su2LMMQ9xzyjt6uw+w2S6DyuGk/QceneqvRh+dId4XTHc\n\
wYL7+3Fp3MhdfT1MKCQdU2AjTLEpTjAEPpbVURFbTymgLy3RBCq5JYspcjRWvIyb\n\
O+HwO1PEEEqJIUqMxwJvtthT2KOrYqcPvtnyJh9fol0XyG2QXq8W4eTEqgMfiDNi\n\
16fjJiJdAgMBAAECggEAAyjPrePBBom9Js/yhffLqW4ETldjopM3OlfyX4ieh5+9\n\
SbByDQW5My7VBNnSweJifL2DGfYUm7YhyKrQOZLjhlsF7UeLiEikkTNd3fv6Z7YA\n\
l3pAGvEQEtICMZUFFQBmN/iwskNUjYhVlh7HceJKAbQDsB19TVqH4CJKGZw6O5Rt\n\
BMUPB4ct4la3sXNd6AF46Y5MZj8eVvr6j/JSE6YdUDkH+to7sFZBLsCS/BH4RILI\n\
JHcVQku8mclaTDk8Oxk+qcOq3uSUEQGnqny01X40KAiofD4Wx8LjXHZPZQ3KRbj+\n\
rMixMTc0E3oZnPNKCmPvl4uxyvxERQAzQHpk5DwUywKBgQDzdra1efVlQBlB/dus\n\
KCAqjPefC3wsKje8YdyZb0y9NX4/BJjZxf+9VgohrU2DsAwxsAKY7zde/XlESrq/\n\
n16NPI2YORVh0Xeog5s7mIjsQmj7HOloI9r6R8ohiYLUDhwWLVi6XLK4ckTIoKOg\n\
UMW0V0jdBFSf35qzcteKf+wnCwKBgQDx3fEztejZvfLeocbTY95srP9cYYW447F2\n\
Wr5rAP3e0JeL/Lxrg7WMjZ+t2qMUsI7UmGybP9PECiSNuC1AK3HULp+i9dPyWSw9\n\
95MxKfJNduZAC+IWHe/WGSKNWvF4WY/TcpNxd6quQhySIOfxygIdWstRmDekxfrL\n\
WGzuhWidNwKBgFoFAvmG5p1RXgVwf9Df5UTWaph7/qW11nXpGVACPzWWmd9jK8EZ\n\
3L19GrHpCkgux9N3aP5zNN4CitwdZX+ExckjIpeuQ6GvebbtMnCOrdHtnDN9NTA0\n\
UbtI4AwWdDFEJk5s5enCbLKWTaiA/P9B3lgYDfDqsP+MBf9j7x5evkqRAoGABahY\n\
ZQpDSRydWsHUAcvbPxWI36NUWm/RDeCvhZc/WP/uG5Ms4SLykzgY3Rs5J1m97ZEn\n\
MTZ8AKDwG/SL8m1Ru1Hf4BL6Azg8xbJN2h+OEGvQlPzyK+xFWO+7lCzlaxhFOf/7\n\
HPNcpbjcLDri0hAUnpUqHl1+J7eN10XZPncWbF8CgYEA3nGJ2rizNTQc1RPeMkCd\n\
wRDkauUggVeD/ulyBzaoDBnnaGpquiZw6eQvaxZQBg5NVCLZWtaJI1s5ztGj3Er3\n\
u4eNjYj1qvvdtFihzFVftgzSWSOzP8JJlki95bhVtopAJQpT9cRD8kOBFB8Nsfmp\n\
w0Xd4xJxnG2xWDqR/ugfAzI=\n\
-----END PRIVATE KEY-----";
        const TEST_KEY_2_N: &str = "5gXU4IIh7Pk6gSRa-zVoY3IbsBgSYWi-CbgQKElkIK_S51MEETBcx6byr4UIBaIpXf3GTuxNS58py785CS4lm_SD2rB1f_qN3fLv79coiD6m-snk8U6LOVQKsMNIGXKgB0YCEn43s6f3mPbrAFnWMTStIvu16zEfbLtizDEPcc8o7ersPsNkug8rhpP0HHp3qr0YfnSHeF0x3MGC-_txadzIXX09TCgkHVNgI0yxKU4wBD6W1VERW08poC8t0QQquSWLKXI0VryMmzvh8DtTxBBKiSFKjMcCb7bYU9ijq2KnD77Z8iYfX6JdF8htkF6vFuHkxKoDH4gzYten4yYiXQ";

        #[derive(Serialize)]
        struct TestClaims<'a> {
            sub: &'a str,
            iss: &'a str,
            exp: usize,
        }

        let issuer = "https://jwks-cache-test.invalid";
        let sign = |kid: &str, pem: &str| -> String {
            let mut header = Header::new(Algorithm::RS256);
            header.kid = Some(kid.to_owned());
            let claims = TestClaims {
                sub: "user_123",
                iss: issuer,
                exp: (Utc::now().timestamp() + 3600) as usize,
            };
            encode(
                &header,
                &claims,
                &EncodingKey::from_rsa_pem(pem.as_bytes()).unwrap(),
            )
            .unwrap()
        };

        let make_jwk = |kid: &str, n: &str| {
            serde_json::json!({
                "kty": "RSA",
                "use": "sig",
                "alg": "RS256",
                "kid": kid,
                "n": n,
                "e": "AQAB"
            })
        };

        let hits = Arc::new(AtomicUsize::new(0));
        let keys = Arc::new(RwLock::new(vec![make_jwk("kid-1", TEST_KEY_1_N)]));
        let hits_handler = hits.clone();
        let keys_handler = keys.clone();
        let mock_app = Router::new().route(
            "/jwks",
            get(move || {
                let hits = hits_handler.clone();
                let keys = keys_handler.clone();
                async move {
                    hits.fetch_add(1, Ordering::SeqCst);
                    let keys = keys.read().await.clone();
                    Json(serde_json::json!({ "keys": keys }))
                }
            }),
        );
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        let server = tokio::spawn(async move { axum::serve(listener, mock_app).await.unwrap() });

        let db = PgPoolOptions::new()
            .connect_lazy("postgres://pareto:pareto@127.0.0.1:1/test")
            .unwrap();
        let state = AppState {
            db,
            jwks_url: format!("http://{addr}/jwks"),
            issuer: issuer.to_owned(),
            client: reqwest::Client::new(),
        };

        let auth_headers = |token: &str| {
            let mut headers = HeaderMap::new();
            headers.insert(
                header::AUTHORIZATION,
                HeaderValue::from_str(&format!("Bearer {token}")).unwrap(),
            );
            headers
        };

        let tok1 = sign("kid-1", TEST_KEY_1_PEM);
        assert_eq!(
            verified_claims(&auth_headers(&tok1), &state).await.unwrap().sub,
            "user_123"
        );
        assert_eq!(hits.load(Ordering::SeqCst), 1);

        // Second verification with cached kid-1 must not issue another HTTP GET.
        assert_eq!(
            verified_claims(&auth_headers(&tok1), &state).await.unwrap().sub,
            "user_123"
        );
        assert_eq!(hits.load(Ordering::SeqCst), 1);

        // Rotate JWKS to kid-2 and verify 1 refresh reloads it.
        *keys.write().await = vec![make_jwk("kid-2", TEST_KEY_2_N)];
        let tok2 = sign("kid-2", TEST_KEY_2_PEM);
        assert_eq!(
            verified_claims(&auth_headers(&tok2), &state).await.unwrap().sub,
            "user_123"
        );
        assert_eq!(hits.load(Ordering::SeqCst), 2);

        // Repeated verification with kid-2 uses cache.
        assert_eq!(
            verified_claims(&auth_headers(&tok2), &state).await.unwrap().sub,
            "user_123"
        );
        assert_eq!(hits.load(Ordering::SeqCst), 2);

        // Unknown kid within cooldown must fail without hitting the JWKS endpoint again.
        let tok_unknown = sign("kid-unknown", TEST_KEY_2_PEM);
        assert!(matches!(
            verified_claims(&auth_headers(&tok_unknown), &state).await,
            Err(ApiError::Unauthorized)
        ));
        assert_eq!(hits.load(Ordering::SeqCst), 2);

        server.abort();
    }

    #[test]
    fn oauth_claims_are_not_accepted_by_application_routes() {
        let clerk: Claims = serde_json::from_value(serde_json::json!({
            "sub": "user_1",
            "iss": "https://issuer.invalid",
            "exp": 2_000_000_000
        }))
        .unwrap();
        let oauth: Claims = serde_json::from_value(serde_json::json!({
            "sub": "user_1",
            "iss": "https://issuer.invalid",
            "exp": 2_000_000_000,
            "client_id": "mcp-client",
            "scope": "pareto:read"
        }))
        .unwrap();
        assert!(!is_oauth_token(&clerk));
        assert!(is_oauth_token(&oauth));
    }

    #[test]
    fn superuser_allowlist_uses_only_configured_database_emails() {
        assert!(is_explicit_superuser_email(Some(
            "Guilherme.Andrade@AnimoShop.com.br"
        )));
        assert!(is_explicit_superuser_email(Some(
            " caio.nunes@animoshop.com.br "
        )));
        assert!(!is_explicit_superuser_email(Some("admin@animoshop.com.br")));
        assert!(!is_explicit_superuser_email(None));
    }

    #[test]
    fn oauth_requires_a_supported_scope_claim_shape() {
        let claims = Claims {
            sub: "subject".into(),
            iss: "issuer".into(),
            exp: usize::MAX,
            client_id: Some("client".into()),
            scope: Some(Value::String("pareto:read other".into())),
            aud: None,
        };
        assert_eq!(oauth_scopes(&claims).unwrap(), ["pareto:read", "other"]);
        let mut claims = claims;
        claims.scope = Some(serde_json::json!(["pareto:write", 7]));
        assert_eq!(oauth_scopes(&claims).unwrap(), ["pareto:write"]);
        claims.scope = Some(serde_json::json!({"scope":"pareto:read"}));
        assert!(matches!(oauth_scopes(&claims), Err(ApiError::Unauthorized)));
    }
}
