//! Cross-domain realtime event fan-out.
//!
//! Mutating API requests are mapped to a coarse domain (finance, work, ...) and
//! published to a process-local `broadcast` channel as well as to a PostgreSQL
//! `NOTIFY` channel (`pareto_domain_events`) so other backend processes can
//! forward the same event to their own SSE clients. A background listener
//! subscribed to PostgreSQL republishes events heard from other processes,
//! skipping the echo of events published by this process.

use std::{
    collections::HashMap,
    convert::Infallible,
    sync::{
        atomic::{AtomicU64, Ordering},
        Arc, Mutex, OnceLock,
    },
    time::{Duration, Instant},
};

use axum::{
    extract::{Query, Request, State},
    http::{HeaderMap, Method},
    middleware::Next,
    response::{
        sse::{Event, KeepAlive, Sse},
        Response,
    },
    routing::get,
    Router,
};
use chrono::{SecondsFormat, Utc};
use serde::{Deserialize, Serialize};
use sqlx::{postgres::PgListener, PgPool};
use tokio::sync::broadcast;
use tokio_stream::{wrappers::BroadcastStream, StreamExt};

const BROADCAST_CAPACITY: usize = 256;
const PG_CHANNEL: &str = "pareto_domain_events";
const KEEP_ALIVE_SECONDS: u64 = 15;
const MIN_BACKOFF_SECONDS: u64 = 2;
const MAX_BACKOFF_SECONDS: u64 = 30;
/// Local echo/dedup window. Events are keyed by their unique `id`.
const SEEN_TTL: Duration = Duration::from_secs(120);

static HUB: OnceLock<broadcast::Sender<RealtimeEvent>> = OnceLock::new();
static SEEN_IDS: OnceLock<Mutex<HashMap<String, Instant>>> = OnceLock::new();
static EVENT_COUNTER: AtomicU64 = AtomicU64::new(0);

/// A single domain mutation notification delivered to SSE clients.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct RealtimeEvent {
    pub id: String,
    pub company_slug: String,
    pub domain: String,
    pub path: String,
    pub method: String,
    pub updated_at: String,
}

impl RealtimeEvent {
    pub fn new(
        company_slug: impl Into<String>,
        domain: impl Into<String>,
        path: impl Into<String>,
        method: impl Into<String>,
    ) -> Self {
        let method: String = method.into();
        Self {
            id: next_event_id(),
            company_slug: company_slug.into(),
            domain: domain.into(),
            path: path.into(),
            method: method.to_ascii_uppercase(),
            updated_at: Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true),
        }
    }
}

fn next_event_id() -> String {
    let nanos = Utc::now()
        .timestamp_nanos_opt()
        .unwrap_or_else(|| Utc::now().timestamp_micros() * 1_000);
    let sequence = EVENT_COUNTER.fetch_add(1, Ordering::Relaxed);
    format!("{nanos}-{sequence}")
}

fn hub() -> &'static broadcast::Sender<RealtimeEvent> {
    HUB.get_or_init(|| broadcast::channel(BROADCAST_CAPACITY).0)
}

fn seen_ids() -> &'static Mutex<HashMap<String, Instant>> {
    SEEN_IDS.get_or_init(|| Mutex::new(HashMap::new()))
}

fn prune_seen(seen: &mut HashMap<String, Instant>, now: Instant) {
    seen.retain(|_, inserted_at| now.duration_since(*inserted_at) < SEEN_TTL);
    if seen.len() > 4096 {
        // Keep the dedup map bounded even under a burst of unique events.
        let mut oldest: Vec<(String, Instant)> = seen
            .iter()
            .map(|(id, inserted_at)| (id.clone(), *inserted_at))
            .collect();
        oldest.sort_by_key(|(_, inserted_at)| *inserted_at);
        let excess = seen.len().saturating_sub(2048);
        for (id, _) in oldest.into_iter().take(excess) {
            seen.remove(&id);
        }
    }
}

/// Remembers an event id published by this process so the PostgreSQL listener
/// does not echo it back into the local broadcast channel.
fn mark_seen_locally(id: &str) {
    let now = Instant::now();
    let mut seen = seen_ids()
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    prune_seen(&mut seen, now);
    seen.insert(id.to_owned(), now);
}

/// Returns `true` when an event id received from PostgreSQL is new (or from
/// another process). IDs previously published locally are dropped as echoes,
/// and duplicate deliveries within [`SEEN_TTL`] are suppressed.
fn accept_remote_event(id: &str) -> bool {
    let now = Instant::now();
    let mut seen = seen_ids()
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    prune_seen(&mut seen, now);
    if seen.contains_key(id) {
        return false;
    }
    seen.insert(id.to_owned(), now);
    true
}

fn subscribe() -> broadcast::Receiver<RealtimeEvent> {
    hub().subscribe()
}

/// Spawns the background PostgreSQL `LISTEN` task. Reconnects automatically
/// with exponential backoff from 2s up to 30s.
pub fn spawn_pg_listener(db_url: String) {
    tokio::spawn(async move {
        let mut backoff = Duration::from_secs(MIN_BACKOFF_SECONDS);
        loop {
            match PgListener::connect(&db_url).await {
                Ok(mut listener) => match listener.listen(PG_CHANNEL).await {
                    Ok(()) => {
                        tracing::info!(
                            channel = PG_CHANNEL,
                            "realtime PostgreSQL listener connected"
                        );
                        backoff = Duration::from_secs(MIN_BACKOFF_SECONDS);
                        loop {
                            match listener.recv().await {
                                Ok(notification) => {
                                    let payload = notification.payload();
                                    match serde_json::from_str::<RealtimeEvent>(payload) {
                                        Ok(event) => {
                                            if accept_remote_event(&event.id) {
                                                let _ = hub().send(event);
                                            }
                                        }
                                        Err(error) => {
                                            tracing::warn!(
                                                %error,
                                                "discarding malformed realtime event payload"
                                            );
                                        }
                                    }
                                }
                                Err(error) => {
                                    tracing::warn!(
                                        %error,
                                        "realtime PostgreSQL listener failed; reconnecting"
                                    );
                                    break;
                                }
                            }
                        }
                    }
                    Err(error) => {
                        tracing::warn!(
                            %error,
                            "failed to LISTEN on realtime PostgreSQL channel"
                        );
                    }
                },
                Err(error) => {
                    tracing::warn!(
                        %error,
                        "failed to connect realtime PostgreSQL listener"
                    );
                }
            }
            tokio::time::sleep(backoff).await;
            backoff = (backoff * 2).min(Duration::from_secs(MAX_BACKOFF_SECONDS));
        }
    });
}

/// Publishes an event to local SSE subscribers immediately and asynchronously
/// forwards it through PostgreSQL `NOTIFY`. Failures never propagate to the
/// originating HTTP request.
pub fn publish_event(db: PgPool, event: RealtimeEvent) {
    mark_seen_locally(&event.id);
    let _ = hub().send(event.clone());

    tokio::spawn(async move {
        let payload = match serde_json::to_string(&event) {
            Ok(payload) => payload,
            Err(error) => {
                tracing::warn!(%error, "failed to serialize realtime event for pg_notify");
                return;
            }
        };
        if let Err(error) = sqlx::query("SELECT pg_notify($1, $2)")
            .bind(PG_CHANNEL)
            .bind(payload)
            .execute(&db)
            .await
        {
            tracing::warn!(%error, "failed to publish realtime event via pg_notify");
        }
    });
}

/// Maps an API path to the coarse domain used by the frontend invalidation
/// strategy. Uses a segment boundary so `/api/v1/finance-x` does not match
/// `/api/v1/finance`.
pub fn map_path_to_domain(path: &str) -> Option<&'static str> {
    let path = path.split('?').next().unwrap_or(path);
    const RULES: &[(&str, &str)] = &[
        ("/api/v1/finance", "finance"),
        ("/api/v1/work", "work"),
        ("/api/v1/aurora", "aurora"),
        ("/api/v1/sales", "sales"),
        ("/api/v1/purchase", "purchases"),
        ("/api/v1/organization", "organization"),
        ("/api/v1/users", "organization"),
        ("/api/v1/config", "organization"),
        ("/api/v1/inventory", "operations"),
        ("/api/v1/logistics", "operations"),
        ("/api/v1/lisalog", "operations"),
        ("/api/v1/marketing", "marketing"),
        ("/api/v1/ads", "marketing"),
        ("/api/v1/sop", "sop"),
    ];
    for (prefix, domain) in RULES {
        let matches = path == *prefix
            || path
                .strip_prefix(prefix)
                .is_some_and(|rest| rest.starts_with('/'));
        if matches {
            return Some(domain);
        }
    }
    None
}

fn is_excluded_path(path: &str) -> bool {
    let path = path.split('?').next().unwrap_or(path);
    let excluded = ["/api/v1/presence", "/api/v1/events"];
    excluded.iter().any(|prefix| {
        path == *prefix
            || path
                .strip_prefix(prefix)
                .is_some_and(|rest| rest.starts_with('/'))
    })
}

/// `true` when a client scoped to `client_company_slug` should receive an event
/// owned by `event_company_slug`. Empty event slug means a global event; an
/// unscoped client only sees global events.
fn event_matches_company(event_company_slug: &str, client_company_slug: &str) -> bool {
    let event_slug = event_company_slug.trim();
    let client_slug = client_company_slug.trim();
    event_slug.is_empty() || event_slug.eq_ignore_ascii_case(client_slug)
}

fn render_event(event: &RealtimeEvent) -> Event {
    Event::default()
        .event(event.domain.clone())
        .id(event.id.clone())
        .json_data(event)
        .unwrap_or_else(|_| {
            Event::default()
                .event(event.domain.clone())
                .data(r#"{"error":"unserializable"}"#)
        })
}

fn lagged_event() -> Event {
    Event::default()
        .event("stream.lagged")
        .data(r#"{"kind":"stream.lagged"}"#)
}

/// Middleware that observes successful mutating requests and publishes a
/// [`RealtimeEvent`] for known API domains.
pub async fn realtime_mutation_middleware(
    State(state): State<Arc<crate::AppState>>,
    req: Request,
    next: Next,
) -> Response {
    let method = req.method().clone();
    let path = req.uri().path().to_owned();
    let company_slug = req
        .headers()
        .get("x-company-slug")
        .and_then(|value| value.to_str().ok())
        .map(str::trim)
        .unwrap_or_default()
        .to_owned();

    let response = next.run(req).await;

    let is_mutation = matches!(
        method,
        Method::POST | Method::PUT | Method::PATCH | Method::DELETE
    );
    if is_mutation && response.status().is_success() && !is_excluded_path(&path) {
        if let Some(domain) = map_path_to_domain(&path) {
            let event = RealtimeEvent::new(company_slug, domain, path, method.as_str());
            publish_event(state.db.clone(), event);
        }
    }
    response
}

#[derive(Debug, Default, Deserialize)]
struct StreamQuery {
    #[serde(default)]
    company_slug: Option<String>,
}

/// `GET /api/v1/events/stream` — SSE stream of domain mutation events scoped to
/// the client's `company_slug`.
async fn stream(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Query(query): Query<StreamQuery>,
) -> Result<Sse<impl tokio_stream::Stream<Item = Result<Event, Infallible>>>, crate::ApiError> {
    crate::verified_claims(&headers, &state).await?;

    let header_slug = headers
        .get("x-company-slug")
        .and_then(|value| value.to_str().ok())
        .map(str::trim)
        .filter(|slug| !slug.is_empty())
        .map(str::to_owned);
    let query_slug = query
        .company_slug
        .as_deref()
        .map(str::trim)
        .filter(|slug| !slug.is_empty())
        .map(str::to_owned);
    let company_slug = header_slug.or(query_slug).unwrap_or_default();

    let stream = BroadcastStream::new(subscribe()).filter_map(move |result| match result {
        Ok(event) if event_matches_company(&event.company_slug, &company_slug) => {
            Some(Ok::<Event, Infallible>(render_event(&event)))
        }
        Ok(_) => None,
        Err(_) => Some(Ok(lagged_event())),
    });

    Ok(Sse::new(stream).keep_alive(
        KeepAlive::new()
            .interval(Duration::from_secs(KEEP_ALIVE_SECONDS))
            .text("ping"),
    ))
}

/// Routes owned by this module.
pub fn routes() -> Router<Arc<crate::AppState>> {
    Router::new().route("/api/v1/events/stream", get(stream))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn maps_every_api_prefix_to_expected_domain() {
        let cases = [
            ("/api/v1/finance/dashboard", "finance"),
            ("/api/v1/work/tasks/1", "work"),
            ("/api/v1/aurora/stream", "aurora"),
            ("/api/v1/sales/dashboard", "sales"),
            ("/api/v1/purchase/operations", "purchases"),
            ("/api/v1/organization/members", "organization"),
            ("/api/v1/users/me", "organization"),
            ("/api/v1/config", "organization"),
            ("/api/v1/inventory/sync", "operations"),
            ("/api/v1/logistics/shipments", "operations"),
            ("/api/v1/lisalog/orders", "operations"),
            ("/api/v1/marketing/campaigns", "marketing"),
            ("/api/v1/ads/summary", "marketing"),
            ("/api/v1/sop/sheets", "sop"),
            ("/api/v1/finance", "finance"),
        ];
        for (path, expected) in cases {
            assert_eq!(map_path_to_domain(path), Some(expected), "path {path}");
        }
    }

    #[test]
    fn ignores_unknown_and_partial_prefix_paths() {
        assert_eq!(map_path_to_domain("/api/v1/health"), None);
        assert_eq!(map_path_to_domain("/api/v1/financeiro"), None);
        assert_eq!(map_path_to_domain("/api/v1/salesforce"), None);
        assert_eq!(map_path_to_domain("/api/v1/sop-v2"), None);
        assert_eq!(map_path_to_domain("/api/v1/events/stream"), None);
        assert_eq!(map_path_to_domain(""), None);
    }

    #[test]
    fn realtime_event_serializes_to_the_wire_contract() {
        let event = RealtimeEvent {
            id: "123-0".into(),
            company_slug: "acme".into(),
            domain: "finance".into(),
            path: "/api/v1/finance/entries".into(),
            method: "POST".into(),
            updated_at: "2026-12-21T12:00:00.000Z".into(),
        };
        let value = serde_json::to_value(&event).expect("serializable");
        assert_eq!(value["id"], "123-0");
        assert_eq!(value["company_slug"], "acme");
        assert_eq!(value["domain"], "finance");
        assert_eq!(value["path"], "/api/v1/finance/entries");
        assert_eq!(value["method"], "POST");
        assert_eq!(value["updated_at"], "2026-12-21T12:00:00.000Z");

        let decoded: RealtimeEvent = serde_json::from_value(value).expect("round trip");
        assert_eq!(decoded, event);
    }

    #[test]
    fn new_event_builds_unique_ids_and_rfc3339_utc_timestamp() {
        let first = RealtimeEvent::new("acme", "work", "/api/v1/work/tasks", "post");
        let second = RealtimeEvent::new("acme", "work", "/api/v1/work/tasks", "post");
        assert_ne!(first.id, second.id);
        assert_eq!(first.method, "POST");
        assert!(chrono::DateTime::parse_from_rfc3339(&first.updated_at).is_ok());
        assert!(first.updated_at.ends_with('Z'));
    }

    #[test]
    fn filters_events_by_company_slug_including_global_events() {
        // Scoped client receives its own company's event only.
        assert!(event_matches_company("acme", "acme"));
        assert!(event_matches_company("ACME", "acme"));
        assert!(!event_matches_company("other", "acme"));

        // Global events (empty event slug) reach every client.
        assert!(event_matches_company("", "acme"));
        assert!(event_matches_company("", ""));

        // An unscoped client must not receive company-scoped events.
        assert!(!event_matches_company("acme", ""));
    }

    #[tokio::test]
    async fn stream_filter_drops_other_company_events() {
        let (sender, receiver) = broadcast::channel::<RealtimeEvent>(8);
        let client_slug = "acme".to_owned();
        let mut filtered = BroadcastStream::new(receiver).filter_map(move |result| match result {
            Ok(event) if event_matches_company(&event.company_slug, &client_slug) => Some(event),
            _ => None,
        });

        sender
            .send(RealtimeEvent::new(
                "other",
                "finance",
                "/api/v1/finance",
                "POST",
            ))
            .expect("send other");
        sender
            .send(RealtimeEvent::new("", "sales", "/api/v1/sales", "PUT"))
            .expect("send global");
        sender
            .send(RealtimeEvent::new("acme", "work", "/api/v1/work", "PATCH"))
            .expect("send own");

        let first = tokio::time::timeout(Duration::from_millis(100), filtered.next())
            .await
            .expect("event")
            .expect("payload");
        assert_eq!(first.domain, "sales");
        assert_eq!(first.company_slug, "");

        let second = tokio::time::timeout(Duration::from_millis(100), filtered.next())
            .await
            .expect("event")
            .expect("payload");
        assert_eq!(second.domain, "work");
        assert_eq!(second.company_slug, "acme");
    }

    #[test]
    fn dedup_drops_local_echo_and_accepts_new_remote_event() {
        let local_id = next_event_id();
        mark_seen_locally(&local_id);
        assert!(
            !accept_remote_event(&local_id),
            "local echo must be dropped"
        );

        let remote_id = next_event_id();
        assert!(accept_remote_event(&remote_id), "remote event is accepted");
        assert!(
            !accept_remote_event(&remote_id),
            "duplicate remote delivery is suppressed"
        );
    }

    #[test]
    fn excludes_presence_and_events_paths() {
        assert!(is_excluded_path("/api/v1/presence/heartbeat"));
        assert!(is_excluded_path("/api/v1/events/stream"));
        assert!(!is_excluded_path("/api/v1/presencex/foo"));
        assert!(!is_excluded_path("/api/v1/finance/entries"));
    }
}
