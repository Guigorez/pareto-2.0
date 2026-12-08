use axum::{
    http::HeaderMap,
    response::{IntoResponse, Response},
    Json,
};
#[cfg(test)]
use sqlx::postgres::PgPoolOptions;
use sqlx::PgPool;
#[cfg(test)]
use std::sync::Arc;

fn main() {}

#[derive(Clone)]
pub(crate) struct AppState {
    pub db: PgPool,
    pub jwks_url: String,
    pub issuer: String,
    pub client: reqwest::Client,
}

#[derive(Debug)]
pub(crate) enum ApiError {
    Unauthorized,
    Forbidden,
    BadRequest(String),
    Internal,
}
impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let (status, detail) = match self {
            Self::Unauthorized => (
                axum::http::StatusCode::UNAUTHORIZED,
                "unauthorized".to_string(),
            ),
            Self::Forbidden => (axum::http::StatusCode::FORBIDDEN, "forbidden".to_string()),
            Self::BadRequest(message) => (axum::http::StatusCode::BAD_REQUEST, message),
            Self::Internal => (
                axum::http::StatusCode::INTERNAL_SERVER_ERROR,
                "internal".to_string(),
            ),
        };
        (status, Json(serde_json::json!({"detail":detail}))).into_response()
    }
}

pub(crate) async fn authenticate(_: &HeaderMap, _: &AppState) -> Result<String, ApiError> {
    Ok("clerk-u1".into())
}

pub(crate) struct AuthorizedActor {
    pub user_id: String,
    pub company_id: i64,
    pub is_superuser: bool,
}

pub(crate) async fn authorized_actor(
    _: &HeaderMap,
    _: &AppState,
) -> Result<AuthorizedActor, ApiError> {
    Ok(AuthorizedActor {
        user_id: "u1".into(),
        company_id: 1,
        is_superuser: true,
    })
}

#[path = "../domains/work.rs"]
mod work;

#[cfg(test)]
mod integration_tests {
    use super::*;
    use axum::{
        body::{to_bytes, Body},
        http::{Method, Request, StatusCode},
    };
    use tower::ServiceExt;

    fn database_url() -> String {
        let database_url = std::env::var("PARETO_TEST_DATABASE_URL")
            .expect("PARETO_TEST_DATABASE_URL must be configured for PostgreSQL fixtures");
        let host = database_url
            .split_once("://")
            .map(|(_, rest)| rest)
            .and_then(|rest| rest.rsplit_once('@').map(|(_, authority)| authority))
            .and_then(|authority| authority.split('/').next())
            .and_then(|authority| authority.split(':').next())
            .unwrap_or_default()
            .trim_start_matches('[')
            .trim_end_matches(']');
        assert!(
            matches!(host, "localhost" | "127.0.0.1" | "::1"),
            "PARETO_TEST_DATABASE_URL must point to a local disposable PostgreSQL database"
        );
        database_url
    }

    async fn app() -> axum::Router {
        let database_url = database_url();
        let db = PgPoolOptions::new()
            .max_connections(2)
            .connect(&database_url)
            .await
            .unwrap();
        work::router().with_state(Arc::new(AppState {
            db,
            jwks_url: String::new(),
            issuer: String::new(),
            client: reqwest::Client::new(),
        }))
    }

    async fn request(
        app: axum::Router,
        method: Method,
        uri: &str,
        body: Option<&str>,
    ) -> (StatusCode, serde_json::Value) {
        let mut builder = Request::builder()
            .method(method)
            .uri(uri)
            .header("x-company-slug", "pareto-test");
        let request_body = if let Some(body) = body {
            builder = builder.header("content-type", "application/json");
            Body::from(body.to_string())
        } else {
            Body::empty()
        };
        let response = app
            .oneshot(builder.body(request_body).unwrap())
            .await
            .unwrap();
        let status = response.status();
        let body = to_bytes(response.into_body(), usize::MAX).await.unwrap();
        let value = if body.is_empty() {
            serde_json::Value::Null
        } else {
            serde_json::from_slice(&body).unwrap()
        };
        (status, value)
    }

    #[tokio::test]
    async fn postgres_task_list_create_edit_and_private_visibility() {
        if std::env::var_os("PARETO_TEST_DATABASE_URL").is_none() {
            eprintln!("skipping PostgreSQL work fixtures: PARETO_TEST_DATABASE_URL is unset");
            return;
        }
        let app = app().await;
        let (status, created) = request(
            app.clone(),
            Method::POST,
            "/api/v1/tasks",
            Some(r#"{"title":"Fixture task","visibility_scope":"general","status":"todo"}"#),
        )
        .await;
        assert_eq!(status, StatusCode::CREATED);
        let id = created["id"].as_i64().unwrap();
        assert_eq!(created["version"], 1);

        let (status, list) = request(app.clone(), Method::GET, "/api/v1/tasks", None).await;
        assert_eq!(status, StatusCode::OK);
        assert!(list.as_array().unwrap().iter().any(|task| task["id"] == id));
        assert!(!list
            .as_array()
            .unwrap()
            .iter()
            .any(|task| task["title"] == "Other user's private task"));

        let (status, edited) = request(
            app.clone(),
            Method::PUT,
            &format!("/api/v1/tasks/{id}"),
            Some(r#"{"title":"Edited fixture task","expected_version":1}"#),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(edited["title"], "Edited fixture task");
        assert_eq!(edited["version"], 2);

        let (stale_status, _) = request(
            app,
            Method::PUT,
            &format!("/api/v1/tasks/{id}"),
            Some(r#"{"title":"Stale write","expected_version":1}"#),
        )
        .await;
        assert_eq!(stale_status, StatusCode::BAD_REQUEST);
    }

    #[tokio::test]
    async fn notification_and_company_scope_are_tenant_bound() {
        if std::env::var_os("PARETO_TEST_DATABASE_URL").is_none() {
            eprintln!("skipping PostgreSQL work fixtures: PARETO_TEST_DATABASE_URL is unset");
            return;
        }
        let (status, notifications) =
            request(app().await, Method::GET, "/api/v1/notifications", None).await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(notifications["notifications"].as_array().unwrap().len(), 1);
        assert_eq!(notifications["unread_count"], 1);
    }
}
