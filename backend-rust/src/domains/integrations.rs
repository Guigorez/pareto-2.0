//! Third-party integration routes. Paths mirror the existing Python API.

mod cron;
mod cron_extra;
mod mercado_livre_auth;
mod microsoft;
mod sales_sync;

pub(crate) use sales_sync::check_erp_sales;

use axum::Router;
use std::sync::Arc;

pub(crate) fn router() -> Router<Arc<crate::AppState>> {
    Router::new()
        .merge(microsoft::router())
        .merge(sales_sync::router())
        .merge(cron::router())
        .merge(cron_extra::router())
        .merge(mercado_livre_auth::router())
}
