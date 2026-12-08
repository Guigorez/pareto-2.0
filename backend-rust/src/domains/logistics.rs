//! Logistics and post-sale HTTP routes. Paths intentionally match the Python API.
pub(crate) mod correios;
mod refunds;
mod rma;
mod romaneio;
mod shipping;
mod support;

use axum::Router;
use std::sync::Arc;

use crate::AppState;

pub(crate) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .merge(shipping::router())
        .merge(correios::router())
        .merge(refunds::router())
        .merge(rma::router())
        .merge(romaneio::router())
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{
        body::Body,
        http::{header, Method, Request, StatusCode},
    };
    use sqlx::postgres::PgPoolOptions;
    use tower::ServiceExt;

    fn state() -> Arc<AppState> {
        Arc::new(AppState {
            db: PgPoolOptions::new()
                .connect_lazy("postgres://nobody:nobody@127.0.0.1:1/unused")
                .unwrap(),
            jwks_url: "http://127.0.0.1:1/jwks".into(),
            issuer: "https://issuer.invalid".into(),
            client: reqwest::Client::new(),
        })
    }

    #[tokio::test]
    async fn absolute_routes_reject_requests_without_authentication() {
        let requests = [
            (Method::GET, "/api/v1/refunds/", None),
            (Method::GET, "/api/v1/rma/tickets", None),
            (Method::GET, "/api/v1/romaneio/items", None),
            (
                Method::POST,
                "/api/v1/shipping/calculate",
                Some(r#"{"dest_cep":"01310-100","quantity":1}"#),
            ),
            (Method::GET, "/api/v1/correios/setup", None),
        ];
        for (method, path, payload) in requests {
            let mut request = Request::builder().method(method.clone()).uri(path);
            let body = match payload {
                Some(payload) => {
                    request = request.header(header::CONTENT_TYPE, "application/json");
                    Body::from(payload)
                }
                None => Body::empty(),
            };
            let response = router()
                .with_state(state())
                .oneshot(request.body(body).unwrap())
                .await
                .unwrap();
            assert_eq!(
                response.status(),
                StatusCode::UNAUTHORIZED,
                "{method} {path}"
            );
        }
    }
}
