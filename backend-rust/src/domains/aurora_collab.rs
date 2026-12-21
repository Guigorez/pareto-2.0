//! Aurora collaboration domain: internal channels, threads, docs, tasks,
//! events and frozen chart snapshots.
//!
//! This module is intentionally self contained: the integration phase only has
//! to add `pub(crate) mod aurora_collab;` to `domains/mod.rs`, merge
//! `aurora_collab::router()` into the domain router and call
//! `aurora_collab::ensure_schema(&pool)` once on startup.

use std::sync::Arc;

use axum::Router;

use crate::AppState;

mod handlers;
pub(crate) mod realtime;
mod schema;

/// Mounts every `/api/v1/aurora/...` route. Paths are absolute, so the router
/// is merged without nesting.
pub(crate) fn router() -> Router<Arc<AppState>> {
    handlers::router()
}

/// Creates the Aurora tables and indexes. Idempotent (`IF NOT EXISTS`), safe to
/// run on every boot and on an already populated database.
///
/// The outcome is recorded process wide: when any statement fails, every
/// `/api/v1/aurora/...` route answered by this domain returns 503 with the
/// recorded cause instead of pretending the workspace is empty.
pub(crate) async fn ensure_schema(pool: &sqlx::PgPool) -> Result<(), sqlx::Error> {
    schema::ensure(pool).await
}
