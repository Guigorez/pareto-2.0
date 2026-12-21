//! Backend route integration points. Empty routers are intentionally not migrated modules.

pub(crate) mod aurora_collab;
pub(crate) mod aurora_intelligence;
pub(crate) mod desktop_update;
pub(crate) mod finance;
mod home_preferences;
pub(crate) mod integrations;
pub(crate) mod intelligence;
pub(crate) mod logistics;
pub(crate) mod organization;
pub(crate) mod purchase_notes;
pub(crate) mod realtime_events;
pub(crate) mod sales_extra;
pub(crate) mod sales_goals;
pub(crate) mod sop_purchase;
pub(crate) mod sop_sheets;
pub(crate) mod sop_targets;
pub(crate) mod supply;
pub(crate) mod work;

use axum::Router;

pub(crate) fn router() -> Router<std::sync::Arc<crate::AppState>> {
    Router::new()
        .merge(sales_extra::router())
        .merge(sales_goals::router())
        .merge(sop_sheets::router())
        .merge(sop_purchase::router())
        .merge(sop_targets::router())
        .merge(finance::router())
        .merge(home_preferences::router())
        .merge(supply::router())
        .merge(work::router())
        .merge(organization::router())
        .merge(purchase_notes::router())
        .merge(logistics::router())
        .merge(integrations::router())
        .merge(intelligence::router())
        .merge(aurora_collab::router())
        .merge(aurora_intelligence::router())
}
