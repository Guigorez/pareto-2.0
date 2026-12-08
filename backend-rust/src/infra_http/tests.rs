use super::*;
use axum::body::to_bytes;
use axum::http::StatusCode;
use chrono::{DateTime, Utc};
use sqlx::postgres::PgPoolOptions;
use tower::ServiceExt;

fn test_state() -> Arc<crate::AppState> {
    let db = PgPoolOptions::new()
        .connect_lazy("postgres://pareto:pareto@127.0.0.1:1/test")
        .unwrap();
    Arc::new(crate::AppState {
        db,
        jwks_url: "http://127.0.0.1:1/jwks".into(),
        issuer: "https://issuer.invalid".into(),
        client: reqwest::Client::new(),
    })
}

fn test_app() -> Router {
    router().with_state(test_state())
}

#[tokio::test]
async fn integrated_router_starts_and_serves_health() {
    let response = crate::build_app(test_state())
        .oneshot(
            axum::http::Request::builder()
                .uri("/health")
                .body(axum::body::Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
}

#[tokio::test]
async fn infrastructure_handlers_answer_over_loopback() {
    let app = test_app().layer(axum::middleware::from_fn(process_time));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let server = tokio::spawn(async move { axum::serve(listener, app).await.unwrap() });
    let client = reqwest::Client::new();

    let root: Value = client
        .get(format!("http://{addr}/"))
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    assert_eq!(root["app"], "Pareto 2.0 API");
    assert_eq!(root["status"], "operational");
    assert_eq!(root["docs"], "/docs");

    for path in ["/health", "/api/v1/health"] {
        let request_started_at = Utc::now();
        let response = client
            .get(format!("http://{addr}{path}"))
            .send()
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::OK);
        assert!(response.headers().contains_key("x-process-time"));
        let body: Value = response.json().await.unwrap();
        assert_eq!(body["status"], "ok");
        let timestamp = DateTime::parse_from_rfc3339(body["timestamp"].as_str().unwrap())
            .unwrap_or_else(|error| {
                panic!("{path} timestamp must follow the date-time contract: {error}")
            });
        assert_eq!(
            timestamp.offset().local_minus_utc(),
            0,
            "{path} timestamp must be UTC"
        );
        assert!(
            timestamp >= request_started_at,
            "{path} timestamp predates the request"
        );
        assert!(timestamp <= Utc::now(), "{path} timestamp is in the future");
    }

    for path in ["/docs", "/redoc", "/docs/oauth2-redirect"] {
        for method in [reqwest::Method::GET, reqwest::Method::HEAD] {
            let response = client
                .request(method, format!("http://{addr}{path}"))
                .send()
                .await
                .unwrap();
            assert_eq!(response.status(), StatusCode::OK, "{path}");
        }
    }

    let spec: Value = client
        .get(format!("http://{addr}/api/v1/openapi.json"))
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    assert!(spec["paths"]["/api/v1/sales/dashboard"]["get"].is_object());
    assert!(spec["paths"]["/api/v1/finance"].is_null());

    server.abort();
}

#[tokio::test]
async fn openapi_document_does_not_claim_python_only_handlers() {
    let spec = openapi_document();
    let paths = spec["paths"].as_object().unwrap();
    assert!(paths.contains_key("/api/v1/sales/dashboard"));
    assert!(!paths.contains_key("/api/v1/finance"));
    assert!(!paths.contains_key("/api/v1/observability/overview"));
}

#[test]
fn console_json_fixture_has_the_python_response_contract() {
    let fixture: Value =
        serde_json::from_str(include_str!("fixtures/console_overview.json")).unwrap();
    let required = [
        "generated_at",
        "window_seconds",
        "sample_limit_per_route",
        "scope",
        "storage",
        "sampled_requests",
        "sampled_errors",
        "sampled_client_errors",
        "routes",
    ];
    for key in required {
        assert!(fixture.get(key).is_some(), "missing {key}");
    }
    assert_eq!(fixture["scope"], "active_company");
    assert_eq!(fixture["storage"], "process_local_memory");
}

#[tokio::test]
async fn root_json_fixture_matches_the_python_contract() {
    let response = test_app()
        .oneshot(axum::http::Request::get("/").body(Body::empty()).unwrap())
        .await
        .unwrap();
    let bytes = to_bytes(response.into_body(), usize::MAX).await.unwrap();
    let body: Value = serde_json::from_slice(&bytes).unwrap();
    let fixture: Value = serde_json::from_str(include_str!("fixtures/root.json")).unwrap();
    assert_eq!(body, fixture);
}
