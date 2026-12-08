use super::*;
use axum::{
    body::{to_bytes, Body},
    http::{Method, Request},
};
use std::sync::Arc;
use tower::ServiceExt;

async fn app() -> axum::Router {
    let url = std::env::var("PARETO_TEST_DATABASE_URL")
        .expect("fixture runner sets PARETO_TEST_DATABASE_URL");
    let options: sqlx::postgres::PgConnectOptions = url.parse().unwrap();
    assert!(matches!(
        options.get_host(),
        "127.0.0.1" | "localhost" | "::1"
    ));
    let db = sqlx::postgres::PgPoolOptions::new()
        .max_connections(2)
        .connect_with(options)
        .await
        .unwrap();
    super::super::router().with_state(Arc::new(crate::AppState {
        db,
        jwks_url: String::new(),
        issuer: String::new(),
        client: reqwest::Client::new(),
    }))
}

async fn call(
    app: axum::Router,
    method: Method,
    path: &str,
    body: Option<&str>,
) -> (StatusCode, Value) {
    let mut request = Request::builder()
        .method(method)
        .uri(path)
        .header("x-company-slug", "pareto-test");
    let body = if let Some(value) = body {
        request = request.header("content-type", "application/json");
        Body::from(value.to_owned())
    } else {
        Body::empty()
    };
    let response = app.oneshot(request.body(body).unwrap()).await.unwrap();
    let status = response.status();
    let bytes = to_bytes(response.into_body(), usize::MAX).await.unwrap();
    let value = if bytes.is_empty() {
        Value::Null
    } else {
        serde_json::from_slice(&bytes).unwrap()
    };
    (status, value)
}

#[tokio::test]
async fn focus_lifecycle_gates_isolation_and_persistence() {
    if std::env::var_os("PARETO_TEST_DATABASE_URL").is_none() {
        eprintln!("skip focus PostgreSQL parity fixture: PARETO_TEST_DATABASE_URL is unset");
        return;
    }
    let app = app().await;
    let (status, item) = call(
        app.clone(),
        Method::POST,
        "/api/v1/tasks/my-day/items?date=2026-12-04",
        Some(r#"{"task_id":102,"position":2}"#),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "add item response: {item}");
    assert_eq!(item["task_id"], 102);
    assert!(
        item.get("next_items").is_none(),
        "add returns one item, not state"
    );
    let (status, scheduled) = call(
        app.clone(),
        Method::PATCH,
        "/api/v1/tasks/my-day/items/102?date=2026-12-04",
        Some(r#"{"scheduled_start_at":"2026-12-04T09:00:00Z","scheduled_end_at":"2026-12-04T09:30:00Z"}"#),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "schedule response: {scheduled}");
    assert_eq!(
        scheduled["next_items"][0]["scheduled_start_at"],
        "2026-12-04T09:00:00"
    );
    let (status, reordered) = call(
        app.clone(),
        Method::PUT,
        "/api/v1/tasks/my-day/items?date=2026-12-04",
        Some(r#"{"task_ids":[102]}"#),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "reorder response: {reordered}");
    assert_eq!(reordered["next_items"][0]["task_id"], 102);
    let (status, started) = call(
        app.clone(),
        Method::POST,
        "/api/v1/tasks/focus/start",
        Some(r#"{"task_id":101,"local_date":"2026-12-04"}"#),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "start response: {started}");
    assert_eq!(started["active_session"]["task_id"], 101);
    assert_eq!(started["active_session"]["focus_plan"]["task_id"], 101);
    let (status, state) = call(
        app.clone(),
        Method::GET,
        "/api/v1/tasks/focus-state?date=2026-12-04",
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let (status, my_day) = call(
        app.clone(),
        Method::GET,
        "/api/v1/tasks/my-day?date=2026-12-04",
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(my_day["active_session"], state["active_session"]);
    assert!(!state["blocked_items"]
        .as_array()
        .unwrap()
        .iter()
        .any(|task| task["id"] == 202));
    let (status, _) = call(
        app.clone(),
        Method::POST,
        "/api/v1/tasks/focus/complete",
        Some(r#"{"task_id":101,"local_date":"2026-12-04"}"#),
    )
    .await;
    assert_eq!(
        status,
        StatusCode::CONFLICT,
        "required checklist must block completion"
    );
    let (status, switched) = call(
        app.clone(),
        Method::POST,
        "/api/v1/tasks/focus/switch",
        Some(r#"{"task_id":102,"local_date":"2026-12-04"}"#),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "switch response: {switched}");
    assert_eq!(switched["active_session"]["task_id"], 102);
    let (status, paused) = call(
        app.clone(),
        Method::POST,
        "/api/v1/tasks/focus/pause",
        Some(r#"{"local_date":"2026-12-04","reason":"paused"}"#),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert!(paused["active_session"].is_null());
    let db = sqlx::postgres::PgPoolOptions::new()
        .max_connections(1)
        .connect(&std::env::var("PARETO_TEST_DATABASE_URL").unwrap())
        .await
        .unwrap();
    let switched_end: Option<String> = sqlx::query_scalar("SELECT end_reason FROM focus_sessions WHERE company_id=1 AND user_id='u1' AND task_id=101 ORDER BY id ASC LIMIT 1").fetch_one(&db).await.unwrap();
    let schedule_activity:i64=sqlx::query_scalar("SELECT COUNT(*) FROM task_activity WHERE company_id=1 AND task_id=102 AND event_type='daily_plan_schedule_updated'").fetch_one(&db).await.unwrap();
    assert_eq!(
        switched_end.as_deref(),
        Some("switched"),
        "switch must persist previous session end"
    );
    assert_eq!(schedule_activity, 1, "schedule change must be recorded");
    sqlx::query("UPDATE task_checklist_items SET completed=TRUE,completed_by='u1',completed_at=CURRENT_TIMESTAMP WHERE company_id=1 AND task_id=101").execute(&db).await.unwrap();
    let (status, _) = call(
        app.clone(),
        Method::POST,
        "/api/v1/tasks/focus/start",
        Some(r#"{"task_id":101,"local_date":"2026-12-04"}"#),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let (status, completed) = call(
        app,
        Method::POST,
        "/api/v1/tasks/focus/complete",
        Some(r#"{"task_id":101,"local_date":"2026-12-04"}"#),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert!(completed["active_session"].is_null());
    assert!(completed["completed_items"]
        .as_array()
        .unwrap()
        .iter()
        .any(|item| item["task_id"] == 101));
    let persisted: String =
        sqlx::query_scalar("SELECT status FROM tasks WHERE company_id=1 AND id=101")
            .fetch_one(&db)
            .await
            .unwrap();
    assert_eq!(persisted, "done");
    let history:i64=sqlx::query_scalar("SELECT COUNT(*) FROM task_activity WHERE company_id=1 AND task_id=101 AND event_type IN ('focus_started','focus_paused','task_completed')").fetch_one(&db).await.unwrap();
    assert!(history >= 4);
}
