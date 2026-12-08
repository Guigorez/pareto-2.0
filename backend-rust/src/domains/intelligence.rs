//! Tenant-scoped intelligence route modules.
mod ads;
mod bot_query;
mod forecasting;
mod reports;
mod search;

use axum::Router;

pub(crate) use ads::safety_profile::calculate_and_persist as rebuild_ads_safety_profiles_for_cron;

pub(crate) fn router() -> Router<std::sync::Arc<crate::AppState>> {
    Router::new()
        .merge(search::router())
        .merge(forecasting::router())
        .merge(ads::router())
        .merge(bot_query::router())
        .merge(reports::router())
}
