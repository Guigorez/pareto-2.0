//! Process-local HTTP metrics collector and `GET /api/v1/observability/overview`.

use axum::{
    body::Body,
    extract::{MatchedPath, State},
    http::{header, HeaderMap, HeaderValue, Request, StatusCode},
    routing::get,
    Json, Router,
};
use chrono::{DateTime, Utc};
use regex::Regex;
use serde::Serialize;
use serde_json::{json, Value};
use std::{
    collections::{HashMap, VecDeque},
    sync::{Arc, Mutex, OnceLock},
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tokio::sync::OnceCell;

use crate::AppState;

pub(crate) const WINDOW_SECONDS: i64 = 15 * 60;
pub(crate) const MAX_SAMPLES_PER_ROUTE: usize = 60;
pub(crate) const MAX_ROUTE_KEYS: usize = 200;
pub(crate) const MAX_PATH_LENGTH: usize = 160;
const MAX_PENDING_SAMPLES: usize = 2000;

#[derive(Debug, Clone, Copy)]
struct RequestSample {
    duration_ms: f64,
    status_code: u16,
    observed_at: f64,
}

#[derive(Debug, Clone)]
struct RouteMetric {
    company_id: Option<i64>,
    method: String,
    path: String,
    samples: VecDeque<RequestSample>,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
pub(crate) struct ObservabilityRoute {
    pub(crate) method: String,
    pub(crate) path: String,
    pub(crate) samples: usize,
    pub(crate) errors: usize,
    pub(crate) client_errors: usize,
    pub(crate) error_rate: f64,
    pub(crate) p50_ms: Option<f64>,
    pub(crate) p95_ms: Option<f64>,
    pub(crate) last_status: u16,
    pub(crate) last_seen: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
pub(crate) struct ObservabilityOverview {
    pub(crate) generated_at: DateTime<Utc>,
    pub(crate) window_seconds: i64,
    pub(crate) sample_limit_per_route: usize,
    pub(crate) scope: &'static str,
    pub(crate) storage: &'static str,
    pub(crate) sampled_requests: usize,
    pub(crate) sampled_errors: usize,
    pub(crate) sampled_client_errors: usize,
    pub(crate) routes: Vec<ObservabilityRoute>,
}

pub(crate) struct RequestMeta {
    method: String,
    path: String,
    route_template: Option<String>,
    auth_header: Option<String>,
    company_slug: Option<String>,
}

impl RequestMeta {
    pub(crate) fn requires_background_resolution(&self, status_code: u16) -> bool {
        let has_bearer = self
            .auth_header
            .as_deref()
            .is_some_and(|value| value.starts_with("Bearer "));
        status_code != StatusCode::UNAUTHORIZED.as_u16()
            && has_bearer
            && !is_public_api_path(&self.path)
    }
}

struct PendingSample {
    meta: RequestMeta,
    status_code: u16,
    duration_ms: f64,
    observed_at: f64,
}

pub(crate) struct HttpMetricsCollector {
    window_seconds: i64,
    max_samples_per_route: usize,
    max_route_keys: usize,
    metrics: Mutex<HashMap<(Option<i64>, String, String), RouteMetric>>,
}

impl HttpMetricsCollector {
    pub(crate) fn new(
        window_seconds: i64,
        max_samples_per_route: usize,
        max_route_keys: usize,
    ) -> Self {
        Self {
            window_seconds,
            max_samples_per_route,
            max_route_keys,
            metrics: Mutex::new(HashMap::new()),
        }
    }

    pub(crate) fn record_at(
        &self,
        company_id: Option<i64>,
        method: &str,
        path: &str,
        status_code: u16,
        duration_ms: f64,
        route_template: Option<&str>,
        observed_at: f64,
    ) {
        if !should_collect_path(path) {
            return;
        }
        let normalized_path = normalize_path(path, route_template);
        let normalized_method: String = method.to_ascii_uppercase().chars().take(12).collect();
        let key = (company_id, normalized_method.clone(), normalized_path.clone());
        let sample = RequestSample {
            duration_ms: round2(duration_ms).max(0.0),
            status_code: status_code.max(100),
            observed_at,
        };

        let mut guard = self
            .metrics
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        Self::prune_locked(&mut guard, self.window_seconds, observed_at);
        if !guard.contains_key(&key) && guard.len() >= self.max_route_keys {
            if let Some(oldest_key) = guard
                .iter()
                .min_by(|(_, a), (_, b)| {
                    let at = a.samples.back().map_or(0.0, |s| s.observed_at);
                    let bt = b.samples.back().map_or(0.0, |s| s.observed_at);
                    at.total_cmp(&bt)
                })
                .map(|(k, _)| k.clone())
            {
                guard.remove(&oldest_key);
            }
        }

        let metric = guard.entry(key).or_insert_with(|| RouteMetric {
            company_id,
            method: normalized_method,
            path: normalized_path,
            samples: VecDeque::with_capacity(self.max_samples_per_route),
        });
        if self.max_samples_per_route > 0 {
            while metric.samples.len() >= self.max_samples_per_route {
                metric.samples.pop_front();
            }
            metric.samples.push_back(sample);
        }
    }

    pub(crate) fn snapshot(&self, company_id: i64) -> ObservabilityOverview {
        self.snapshot_at(company_id, now_secs())
    }

    pub(crate) fn snapshot_at(&self, company_id: i64, now: f64) -> ObservabilityOverview {
        let mut guard = self
            .metrics
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        Self::prune_locked(&mut guard, self.window_seconds, now);

        let mut routes = Vec::new();
        let mut sampled_requests = 0usize;
        let mut sampled_errors = 0usize;
        let mut sampled_client_errors = 0usize;

        for metric in guard.values() {
            if metric.company_id != Some(company_id) || metric.samples.is_empty() {
                continue;
            }
            let samples_count = metric.samples.len();
            let mut durations = Vec::with_capacity(samples_count);
            let mut errors = 0usize;
            let mut client_errors = 0usize;
            for sample in &metric.samples {
                durations.push(sample.duration_ms);
                if sample.status_code >= 500 {
                    errors += 1;
                } else if (400..500).contains(&sample.status_code) {
                    client_errors += 1;
                }
            }
            sampled_requests += samples_count;
            sampled_errors += errors;
            sampled_client_errors += client_errors;
            let latest = metric.samples.back().expect("non-empty samples");
            routes.push(ObservabilityRoute {
                method: metric.method.clone(),
                path: metric.path.clone(),
                samples: samples_count,
                errors,
                client_errors,
                error_rate: round2((errors as f64 / samples_count as f64) * 100.0),
                p50_ms: percentile(&durations, 0.5),
                p95_ms: percentile(&durations, 0.95),
                last_status: latest.status_code,
                last_seen: timestamp_from_secs(latest.observed_at),
            });
        }
        drop(guard);

        routes.sort_by(|a, b| {
            let ap = a.p95_ms.unwrap_or(0.0);
            let bp = b.p95_ms.unwrap_or(0.0);
            bp.total_cmp(&ap).then_with(|| b.errors.cmp(&a.errors))
        });

        ObservabilityOverview {
            generated_at: timestamp_from_secs(now),
            window_seconds: self.window_seconds,
            sample_limit_per_route: self.max_samples_per_route,
            scope: "active_company",
            storage: "process_local_memory",
            sampled_requests,
            sampled_errors,
            sampled_client_errors,
            routes,
        }
    }

    #[cfg(test)]
    pub(crate) fn clear(&self) {
        self.metrics
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .clear();
    }

    fn prune_locked(
        metrics: &mut HashMap<(Option<i64>, String, String), RouteMetric>,
        window_seconds: i64,
        now: f64,
    ) {
        let cutoff = now - window_seconds as f64;
        metrics.retain(|_, metric| {
            while let Some(front) = metric.samples.front() {
                if front.observed_at < cutoff {
                    metric.samples.pop_front();
                } else {
                    break;
                }
            }
            !metric.samples.is_empty()
        });
    }
}

pub(crate) fn http_metrics() -> &'static HttpMetricsCollector {
    static COLLECTOR: OnceLock<HttpMetricsCollector> = OnceLock::new();
    COLLECTOR.get_or_init(|| {
        HttpMetricsCollector::new(WINDOW_SECONDS, MAX_SAMPLES_PER_ROUTE, MAX_ROUTE_KEYS)
    })
}

fn uuid_regex() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| {
        Regex::new(
            r"(?i)\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b",
        )
        .expect("valid uuid regex")
    })
}

pub(crate) fn normalize_path(path: &str, route_template: Option<&str>) -> String {
    let template = route_template.filter(|s| !s.is_empty());
    let raw = match template {
        Some(tpl) => tpl,
        None => path.split('?').next().unwrap_or(""),
    };
    let candidate = if raw.starts_with('/') { raw } else { "/" };
    let normalized = if template.is_none() {
        let replaced_uuid = uuid_regex().replace_all(candidate, "{id}");
        if replaced_uuid == "/" {
            "/".to_owned()
        } else {
            let mut out = String::with_capacity(replaced_uuid.len());
            for seg in replaced_uuid[1..].split('/') {
                out.push('/');
                if seg.contains('@')
                    || (!seg.is_empty() && seg.chars().all(|c| c.is_ascii_digit()))
                    || seg.chars().count() >= 32
                {
                    out.push_str("{id}");
                } else {
                    out.push_str(seg);
                }
            }
            out
        }
    } else {
        candidate.to_owned()
    };
    normalized.chars().take(MAX_PATH_LENGTH).collect()
}

fn should_collect_path(path: &str) -> bool {
    path.starts_with("/api/") && !path.starts_with("/api/v1/observability")
}

fn is_public_api_path(path: &str) -> bool {
    path == "/api/v1/health"
        || path.starts_with("/api/v1/health/")
        || path.starts_with("/api/v1/cron")
        || path == "/api/v1/bot-query/marketing/export-excel/download"
        || path.starts_with("/api/v1/bot-query/marketing/export-excel/download/")
}

fn round2(value: f64) -> f64 {
    let rounded = (value * 100.0).round() / 100.0;
    if rounded == 0.0 {
        0.0
    } else {
        rounded
    }
}

fn percentile(values: &[f64], fraction: f64) -> Option<f64> {
    if values.is_empty() {
        return None;
    }
    let mut ordered = values.to_vec();
    ordered.sort_by(f64::total_cmp);
    let raw_idx = ((ordered.len() as f64) * fraction + 0.999999).floor() as isize - 1;
    let index = (raw_idx.max(0) as usize).min(ordered.len() - 1);
    Some(round2(ordered[index]))
}

fn now_secs() -> f64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs_f64()
}

fn timestamp_from_secs(secs: f64) -> DateTime<Utc> {
    let clamped = if secs.is_finite() && secs >= 0.0 {
        secs
    } else {
        0.0
    };
    let whole = clamped.trunc() as i64;
    let nanos = (clamped.fract() * 1_000_000_000.0).round() as u32;
    let (whole, nanos) = if nanos >= 1_000_000_000 {
        (whole + 1, 0)
    } else {
        (whole, nanos)
    };
    DateTime::<Utc>::from_timestamp(whole, nanos).unwrap_or_else(Utc::now)
}

static SHARED_APP_STATE: std::sync::RwLock<Option<Arc<AppState>>> =
    std::sync::RwLock::new(None);
static FALLBACK_APP_STATE: OnceCell<Option<Arc<AppState>>> = OnceCell::const_new();
static PENDING_SAMPLES: OnceLock<Mutex<VecDeque<PendingSample>>> = OnceLock::new();

fn pending_queue() -> &'static Mutex<VecDeque<PendingSample>> {
    PENDING_SAMPLES.get_or_init(|| Mutex::new(VecDeque::new()))
}

pub(crate) fn register_app_state(state: &Arc<AppState>) {
    *SHARED_APP_STATE
        .write()
        .unwrap_or_else(|poisoned| poisoned.into_inner()) = Some(Arc::clone(state));
}

async fn resolve_app_state() -> Option<Arc<AppState>> {
    if let Some(state) = SHARED_APP_STATE
        .read()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .clone()
    {
        return Some(state);
    }
    FALLBACK_APP_STATE
        .get_or_init(|| async {
            let db_url = crate::normalize_database_url(&std::env::var("DATABASE_URL").ok()?);
            let db_options = crate::build_pg_connect_options(&db_url).ok()?;
            let db = sqlx::postgres::PgPoolOptions::new()
                .max_connections(2)
                .acquire_timeout(Duration::from_secs(5))
                .connect_with(db_options)
                .await
                .ok()?;
            let issuer =
                std::env::var("CLERK_ISSUER").unwrap_or_else(|_| crate::DEFAULT_ISSUER.to_owned());
            let jwks_url = std::env::var("CLERK_JWKS_URL").unwrap_or_else(|_| {
                format!("{}/.well-known/jwks.json", issuer.trim_end_matches('/'))
            });
            Some(Arc::new(AppState {
                db,
                jwks_url,
                issuer,
                client: reqwest::Client::new(),
            }))
        })
        .await
        .clone()
}

pub(crate) fn capture_request_meta(request: &Request<Body>) -> Option<RequestMeta> {
    let path = request.uri().path();
    if !should_collect_path(path) {
        return None;
    }
    let route_template = request
        .extensions()
        .get::<MatchedPath>()
        .map(|matched| matched.as_str().to_owned());
    let auth_header = request
        .headers()
        .get(header::AUTHORIZATION)
        .and_then(|value| value.to_str().ok())
        .map(str::to_owned);
    let company_slug = request
        .headers()
        .get("x-company-slug")
        .and_then(|value| value.to_str().ok())
        .map(|value| value.trim().to_owned())
        .filter(|value| !value.is_empty());

    Some(RequestMeta {
        method: request.method().as_str().to_owned(),
        path: path.to_owned(),
        route_template,
        auth_header,
        company_slug,
    })
}

fn build_auth_headers(meta: &RequestMeta) -> HeaderMap {
    let mut headers = HeaderMap::new();
    if let Some(auth) = &meta.auth_header {
        if let Ok(value) = HeaderValue::from_str(auth) {
            headers.insert(header::AUTHORIZATION, value);
        }
    }
    if let Some(slug) = &meta.company_slug {
        if let Ok(value) = HeaderValue::from_str(slug) {
            headers.insert("x-company-slug", value);
        }
    }
    headers
}

async fn resolve_request_company_id(state: &AppState, meta: &RequestMeta) -> Option<i64> {
    let headers = build_auth_headers(meta);
    let claims = crate::verified_claims(&headers, state).await.ok()?;
    if crate::is_oauth_token(&claims) {
        if meta.path == "/api/v1/bot-query" || meta.path.starts_with("/api/v1/bot-query/") {
            return crate::authorized_company_for_bot_query(&headers, state, &meta.method)
                .await
                .ok();
        }
        return None;
    }
    let (user_id, _email, is_superuser) = crate::cached_principal(state, &claims.sub).await.ok()?;
    crate::resolve_company_id(&headers, state, &user_id, is_superuser)
        .await
        .ok()
}

pub(crate) async fn record_response(meta: RequestMeta, status_code: u16, duration_ms: f64) {
    let observed_at = now_secs();
    let has_bearer = meta
        .auth_header
        .as_deref()
        .is_some_and(|value| value.starts_with("Bearer "));
    if status_code == StatusCode::UNAUTHORIZED.as_u16()
        || !has_bearer
        || is_public_api_path(&meta.path)
    {
        http_metrics().record_at(
            None,
            &meta.method,
            &meta.path,
            status_code,
            duration_ms,
            meta.route_template.as_deref(),
            observed_at,
        );
        return;
    }

    if let Some(state) = resolve_app_state().await {
        let company_id = resolve_request_company_id(&state, &meta).await;
        http_metrics().record_at(
            company_id,
            &meta.method,
            &meta.path,
            status_code,
            duration_ms,
            meta.route_template.as_deref(),
            observed_at,
        );
    } else {
        let mut queue = pending_queue()
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        while queue.len() >= MAX_PENDING_SAMPLES {
            queue.pop_front();
        }
        queue.push_back(PendingSample {
            meta,
            status_code,
            duration_ms,
            observed_at,
        });
    }
}

async fn flush_pending_samples(state: &AppState) {
    let drained: Vec<PendingSample> = {
        let mut queue = pending_queue()
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        queue.drain(..).collect()
    };
    for pending in drained {
        let company_id = resolve_request_company_id(state, &pending.meta).await;
        http_metrics().record_at(
            company_id,
            &pending.meta.method,
            &pending.meta.path,
            pending.status_code,
            pending.duration_ms,
            pending.meta.route_template.as_deref(),
            pending.observed_at,
        );
    }
}

pub(crate) fn router() -> Router<Arc<AppState>> {
    Router::new().route("/api/v1/observability/overview", get(overview))
}

async fn authorize_observability(
    state: &AppState,
    headers: &HeaderMap,
) -> Result<i64, (StatusCode, Json<Value>)> {
    let actor = crate::authorized_actor(headers, state)
        .await
        .map_err(|err| match err {
            crate::ApiError::Unauthorized => (
                StatusCode::UNAUTHORIZED,
                Json(json!({ "detail": "authentication required or invalid" })),
            ),
            crate::ApiError::Forbidden => (
                StatusCode::FORBIDDEN,
                Json(json!({ "detail": "Empresa nao encontrada ou nao autorizada." })),
            ),
            crate::ApiError::BadRequest(msg) => {
                (StatusCode::BAD_REQUEST, Json(json!({ "detail": msg })))
            }
            crate::ApiError::Internal => (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "internal server error" })),
            ),
        })?;

    if !actor.is_superuser {
        let role = sqlx::query_scalar::<_, String>(
            "SELECT role FROM user_companies WHERE company_id=$1 AND user_id=$2",
        )
        .bind(actor.company_id)
        .bind(&actor.user_id)
        .fetch_optional(&state.db)
        .await
        .map_err(|_| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "internal server error" })),
            )
        })?
        .unwrap_or_default();

        if !matches!(
            role.trim().to_ascii_lowercase().as_str(),
            "admin" | "administrator" | "administrador"
        ) {
            return Err((
                StatusCode::FORBIDDEN,
                Json(json!({
                    "detail": "Permissão negada. Acesso 'can_view' no recurso 'PermissionsRegistry.PAGE_SYSTEM_OBSERVABILITY' é necessário."
                })),
            ));
        }
    }

    Ok(actor.company_id)
}

async fn overview(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<ObservabilityOverview>, (StatusCode, Json<Value>)> {
    register_app_state(&state);
    let company_id = authorize_observability(&state, &headers).await?;
    flush_pending_samples(&state).await;
    Ok(Json(http_metrics().snapshot(company_id)))
}

#[cfg(test)]
mod tests {
    use super::*;
    use sqlx::postgres::PgPoolOptions;
    use tower::ServiceExt;

    #[test]
    fn normalize_path_masks_ids_and_preserves_templates() {
        assert_eq!(normalize_path("relative", None), "/");
        assert_eq!(
            normalize_path("/api/v1/sales/12345?foo=bar", None),
            "/api/v1/sales/{id}"
        );
        assert_eq!(
            normalize_path("/api/v1/sales/123/456", None),
            "/api/v1/sales/{id}/{id}"
        );
        assert_eq!(
            normalize_path("/api/v1/users/alice@example.com/roles", None),
            "/api/v1/users/{id}/roles"
        );
        assert_eq!(
            normalize_path(
                "/api/v1/items/550e8400-e29b-41d4-a716-446655440000/detail",
                None
            ),
            "/api/v1/items/{id}/detail"
        );
        assert_eq!(
            normalize_path("/api/v1/items/abcdefghijklmnopqrstuvwxyz123456", None),
            "/api/v1/items/{id}"
        );
        assert_eq!(
            normalize_path("/api/v1/sales/123", Some("/api/v1/sales/{sale_id}")),
            "/api/v1/sales/{sale_id}"
        );
        let long_path = format!("/api/v1/{}", "x".repeat(200));
        assert_eq!(
            normalize_path(&long_path, Some(&long_path)).len(),
            MAX_PATH_LENGTH
        );
    }

    #[test]
    fn collector_isolates_companies_excludes_observability_and_aggregates_percentiles() {
        let collector = HttpMetricsCollector::new(900, 60, 200);
        let base = 1_700_000_000.0;

        collector.record_at(Some(1), "get", "/health", 200, 5.0, None, base);
        collector.record_at(
            Some(1),
            "get",
            "/api/v1/observability/overview",
            200,
            5.0,
            None,
            base,
        );
        collector.record_at(Some(1), "get", "/api/v1/sales/100", 200, 10.0, None, base);
        collector.record_at(
            Some(1),
            "get",
            "/api/v1/sales/200",
            404,
            20.0,
            None,
            base + 1.0,
        );
        collector.record_at(
            Some(1),
            "get",
            "/api/v1/sales/300",
            500,
            30.0,
            None,
            base + 2.0,
        );
        collector.record_at(
            Some(2),
            "post",
            "/api/v1/config/batch",
            200,
            40.0,
            None,
            base + 3.0,
        );

        let snap1 = collector.snapshot_at(1, base + 5.0);
        assert_eq!(snap1.scope, "active_company");
        assert_eq!(snap1.storage, "process_local_memory");
        assert_eq!(snap1.window_seconds, 900);
        assert_eq!(snap1.sample_limit_per_route, 60);
        assert_eq!(snap1.sampled_requests, 3);
        assert_eq!(snap1.sampled_errors, 1);
        assert_eq!(snap1.sampled_client_errors, 1);
        assert_eq!(snap1.routes.len(), 1);
        let route1 = &snap1.routes[0];
        assert_eq!(route1.method, "GET");
        assert_eq!(route1.path, "/api/v1/sales/{id}");
        assert_eq!(route1.samples, 3);
        assert_eq!(route1.errors, 1);
        assert_eq!(route1.client_errors, 1);
        assert_eq!(route1.error_rate, 33.33);
        assert_eq!(route1.p50_ms, Some(20.0));
        assert_eq!(route1.p95_ms, Some(30.0));
        assert_eq!(route1.last_status, 500);

        let snap2 = collector.snapshot_at(2, base + 5.0);
        assert_eq!(snap2.sampled_requests, 1);
        assert_eq!(snap2.routes.len(), 1);
        assert_eq!(snap2.routes[0].method, "POST");
        assert_eq!(snap2.routes[0].path, "/api/v1/config/batch");

        let expired = collector.snapshot_at(1, base + 905.0);
        assert_eq!(expired.sampled_requests, 0);
        assert!(expired.routes.is_empty());

        collector.clear();
        assert_eq!(collector.snapshot_at(2, base + 5.0).sampled_requests, 0);
    }

    #[test]
    fn collector_evicts_oldest_route_when_capacity_reached() {
        let collector = HttpMetricsCollector::new(900, 2, 2);
        let base = 1_700_000_000.0;
        collector.record_at(Some(1), "get", "/api/v1/a", 200, 10.0, None, base);
        collector.record_at(Some(1), "get", "/api/v1/b", 200, 20.0, None, base + 1.0);
        collector.record_at(Some(1), "get", "/api/v1/c", 200, 30.0, None, base + 2.0);
        let snap = collector.snapshot_at(1, base + 3.0);
        let paths: Vec<&str> = snap.routes.iter().map(|r| r.path.as_str()).collect();
        assert_eq!(paths, vec!["/api/v1/c", "/api/v1/b"]);
    }

    #[tokio::test]
    async fn overview_requires_authentication() {
        let db = PgPoolOptions::new()
            .connect_lazy("postgres://pareto:pareto@127.0.0.1:1/test")
            .unwrap();
        let state = Arc::new(AppState {
            db,
            jwks_url: "http://127.0.0.1:1/jwks".into(),
            issuer: "https://issuer.invalid".into(),
            client: reqwest::Client::new(),
        });
        let app = router().with_state(state);
        let response = app
            .oneshot(
                Request::builder()
                    .uri("/api/v1/observability/overview")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
    }
}
