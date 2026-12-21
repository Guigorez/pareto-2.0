//! Company-scoped realtime fan-out for Aurora collaboration.
//!
//! The hub is an in-memory, single-process `broadcast` channel per
//! `company_id`, mirroring `purchase_notes.rs`. Handlers publish a lightweight
//! [`AuroraRealtimeEvent`] after every mutation and browsers listen on
//! `GET /api/v1/aurora/stream` (SSE) to invalidate the Aurora React Query cache.
//!
//! Isolation is structural: a subscriber only ever receives events emitted for
//! its own company, because both the subscription and the publication are keyed
//! by `company_id` and the stream handler derives that key from
//! `authorized_actor`, never from the request body.

use std::collections::HashMap;
use std::convert::Infallible;
use std::sync::Arc;
use std::sync::{Mutex, OnceLock};
use std::time::Duration;

use axum::extract::State;
use axum::http::HeaderMap;
use axum::response::sse::{Event, KeepAlive, Sse};
use axum::response::{IntoResponse, Response};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use tokio::sync::broadcast;
use tokio_stream::wrappers::BroadcastStream;
use tokio_stream::StreamExt;

use crate::AppState;

/// Per-company buffer. A slow client that falls further behind is told to
/// resync instead of buffering without bound.
const BUFFER: usize = 256;
/// Heartbeat cadence for proxies that close idle streams.
const KEEP_ALIVE_SECONDS: u64 = 15;
/// Synthetic event sent when a client missed frames and must refetch.
const LAGGED_KIND: &str = "stream.lagged";

static HUB: OnceLock<Mutex<HashMap<i64, broadcast::Sender<AuroraRealtimeEvent>>>> = OnceLock::new();

/// One Aurora mutation, scoped to a single company.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub(crate) struct AuroraRealtimeEvent {
    /// Dotted event name, e.g. `message.created` or `task.updated`.
    pub kind: String,
    /// Owner company. Never serialised into another company's stream.
    pub company_id: i64,
    pub channel_id: Option<i64>,
    pub entity_id: Option<String>,
    pub timestamp: DateTime<Utc>,
}

impl AuroraRealtimeEvent {
    pub(crate) fn new(
        kind: impl Into<String>,
        company_id: i64,
        channel_id: Option<i64>,
        entity_id: Option<String>,
    ) -> Self {
        Self {
            kind: kind.into(),
            company_id,
            channel_id,
            entity_id,
            timestamp: Utc::now(),
        }
    }
}

fn hub() -> &'static Mutex<HashMap<i64, broadcast::Sender<AuroraRealtimeEvent>>> {
    HUB.get_or_init(|| Mutex::new(HashMap::new()))
}

fn prune_empty(channels: &mut HashMap<i64, broadcast::Sender<AuroraRealtimeEvent>>) {
    channels.retain(|_, sender| sender.receiver_count() > 0);
}

struct SubscriptionGuard {
    company_id: i64,
}

impl Drop for SubscriptionGuard {
    fn drop(&mut self) {
        let mut channels = hub()
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        let empty = channels
            .get(&self.company_id)
            .is_some_and(|sender| sender.receiver_count() == 0);
        if empty {
            channels.remove(&self.company_id);
        }
    }
}

/// Subscribes to the events of exactly one company, returning a guard that
/// evicts the channel once its last subscriber disconnects.
fn subscribe_with_guard(
    company_id: i64,
) -> (broadcast::Receiver<AuroraRealtimeEvent>, SubscriptionGuard) {
    let mut channels = hub()
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    prune_empty(&mut channels);
    let sender = channels
        .entry(company_id)
        .or_insert_with(|| broadcast::channel(BUFFER).0);
    let receiver = sender.subscribe();
    (receiver, SubscriptionGuard { company_id })
}

/// Subscribes to the events of exactly one company.
#[cfg(test)]
pub(crate) fn subscribe(company_id: i64) -> broadcast::Receiver<AuroraRealtimeEvent> {
    subscribe_with_guard(company_id).0
}

/// Publishes to the company of the event. With no live subscriber the event is
/// dropped, so a late connection never replays history.
pub(crate) fn publish(event: AuroraRealtimeEvent) {
    let mut channels = hub()
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    prune_empty(&mut channels);
    if let Some(sender) = channels.get(&event.company_id) {
        let _ = sender.send(event);
    }
}

/// Number of live SSE connections for `company_id`. Test-only introspection.
#[cfg(test)]
pub(crate) fn subscriber_count(company_id: i64) -> usize {
    let mut channels = hub()
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    prune_empty(&mut channels);
    channels
        .get(&company_id)
        .map(|sender| sender.receiver_count())
        .unwrap_or(0)
}

fn render(event: &AuroraRealtimeEvent) -> Event {
    let named = Event::default().event(event.kind.clone());
    named
        .json_data(event)
        .unwrap_or_else(|_| Event::default().event("event.unserializable"))
}

fn resync() -> Event {
    Event::default()
        .event(LAGGED_KIND)
        .data(format!(r#"{{"kind":"{LAGGED_KIND}"}}"#))
}

/// `GET /api/v1/aurora/stream` — server-sent events scoped to the authenticated
/// company. `KeepAlive` provides the heartbeat comments.
pub(crate) async fn stream(State(state): State<Arc<AppState>>, headers: HeaderMap) -> Response {
    let company_id = match crate::authorized_actor(&headers, &state).await {
        Ok(actor) => actor.company_id,
        Err(error) => return error.into_response(),
    };
    let (receiver, guard) = subscribe_with_guard(company_id);
    let stream = BroadcastStream::new(receiver).filter_map(move |result| {
        let _guard = &guard;
        match result {
            Ok(event) if event.company_id == company_id => {
                Some(Ok::<Event, Infallible>(render(&event)))
            }
            Ok(_) => None,
            Err(_) => Some(Ok::<Event, Infallible>(resync())),
        }
    });
    Sse::new(stream)
        .keep_alive(
            KeepAlive::new()
                .interval(Duration::from_secs(KEEP_ALIVE_SECONDS))
                .text("keep-alive"),
        )
        .into_response()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn event(company_id: i64, kind: &str) -> AuroraRealtimeEvent {
        AuroraRealtimeEvent::new(kind, company_id, Some(10), Some("42".into()))
    }

    #[tokio::test]
    async fn events_are_isolated_by_company() {
        let mut first = subscribe(90_001);
        let mut second = subscribe(90_002);
        let mut third = subscribe(90_003);

        publish(event(90_001, "message.created"));

        let received = tokio::time::timeout(Duration::from_millis(100), first.recv())
            .await
            .expect("subscriber of the same company receives the event")
            .expect("event payload");
        assert_eq!(received.kind, "message.created");
        assert_eq!(received.company_id, 90_001);
        assert_eq!(
            (received.channel_id, received.entity_id.as_deref()),
            (Some(10), Some("42"))
        );

        assert!(
            tokio::time::timeout(Duration::from_millis(20), second.recv())
                .await
                .is_err(),
            "another company must not observe the event"
        );
        assert!(
            tokio::time::timeout(Duration::from_millis(20), third.recv())
                .await
                .is_err(),
            "a third company must not observe the event"
        );
    }

    #[tokio::test]
    async fn published_events_keep_the_wire_contract() {
        let mut receiver = subscribe(90_010);
        assert_eq!(subscriber_count(90_010), 1);

        publish(event(90_010, "task.updated"));

        let received = tokio::time::timeout(Duration::from_millis(100), receiver.recv())
            .await
            .expect("event")
            .expect("payload");
        let value = serde_json::to_value(&received).expect("serializable");
        assert_eq!(value["kind"], "task.updated");
        assert_eq!(value["company_id"], 90_010);
        assert_eq!(value["channel_id"], 10);
        assert_eq!(value["entity_id"], "42");
        assert!(value["timestamp"]
            .as_str()
            .is_some_and(|timestamp| timestamp.ends_with('Z')));

        let decoded: AuroraRealtimeEvent =
            serde_json::from_value(value).expect("round trip keeps the payload");
        assert_eq!(decoded, received);
    }

    #[tokio::test]
    async fn late_subscribers_do_not_replay_history() {
        publish(event(90_020, "doc.updated"));

        let mut receiver = subscribe(90_020);
        assert!(
            tokio::time::timeout(Duration::from_millis(20), receiver.recv())
                .await
                .is_err(),
            "events published before subscribing must not be replayed"
        );
    }

    #[tokio::test]
    async fn each_company_gets_its_own_events_only() {
        let mut first = subscribe(90_030);
        let mut second = subscribe(90_031);

        publish(event(90_030, "event.created"));
        publish(event(90_031, "snapshot.created"));

        let first_event = tokio::time::timeout(Duration::from_millis(100), first.recv())
            .await
            .expect("first event")
            .expect("payload");
        let second_event = tokio::time::timeout(Duration::from_millis(100), second.recv())
            .await
            .expect("second event")
            .expect("payload");

        assert_eq!(first_event.company_id, 90_030);
        assert_eq!(first_event.kind, "event.created");
        assert_eq!(second_event.company_id, 90_031);
        assert_eq!(second_event.kind, "snapshot.created");
    }
}
