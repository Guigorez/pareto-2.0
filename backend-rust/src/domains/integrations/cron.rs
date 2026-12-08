//! Authenticated Render cron entry points for ERP synchronization.
use axum::{
    extract::{Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::post,
    Json, Router,
};
use chrono::{Duration, Utc};
use serde::Deserialize;
use serde_json::json;
use std::{env, sync::Arc};
use tokio::task::JoinHandle;

use super::sales_sync;
use crate::domains::supply::queue_inventory_sync;
use crate::AppState;

mod ads_safety;

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/cron/sync/sales", post(sync_sales))
        .route("/api/v1/cron/sync/inventory", post(sync_inventory))
        .route("/api/v1/cron/sync/all", post(sync_all))
        .merge(ads_safety::router())
}

#[derive(Deserialize)]
struct SalesQuery {
    #[serde(default = "default_sync_type")]
    sync_type: String,
}

fn default_sync_type() -> String {
    "delta".into()
}

fn constant_time_eq(left: &[u8], right: &[u8]) -> bool {
    let mut difference = left.len() ^ right.len();
    for index in 0..left.len().max(right.len()) {
        difference |= usize::from(
            left.get(index).copied().unwrap_or(0) ^ right.get(index).copied().unwrap_or(0),
        );
    }
    difference == 0
}

fn authorize(headers: &HeaderMap) -> Result<(), Response> {
    let Some(configured) = env::var("CRON_SECRET").ok().filter(|v| !v.is_empty()) else {
        return Err((
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"detail":"CRON_SECRET not configured on this server."})),
        )
            .into_response());
    };
    let supplied = headers.get("x-cron-secret").and_then(|v| v.to_str().ok());
    let Some(supplied) = supplied else {
        return Err((
            StatusCode::FORBIDDEN,
            Json(json!({"detail":"Forbidden. X-Cron-Secret header is missing."})),
        )
            .into_response());
    };
    if !constant_time_eq(supplied.as_bytes(), configured.as_bytes()) {
        return Err((
            StatusCode::FORBIDDEN,
            Json(json!({"detail":"Forbidden. Invalid X-Cron-Secret header value."})),
        )
            .into_response());
    }
    Ok(())
}

async fn sync_sales(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(query): Query<SalesQuery>,
) -> Result<Json<serde_json::Value>, Response> {
    authorize(&headers)?;
    validate_sync_type(&query.sync_type)?;
    let companies = active_companies(&state).await?;
    let jobs = queue_sales(&state, &companies, &query.sync_type).await;
    Ok(Json(
        json!({"status":"accepted","message":format!("Sales sync ({}) started in background.", query.sync_type),"sync_type":query.sync_type,"queued_companies":jobs.len()}),
    ))
}

async fn sync_inventory(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<serde_json::Value>, Response> {
    authorize(&headers)?;
    let companies = active_companies(&state).await?;
    tokio::spawn(run_inventory(state, companies));
    Ok(Json(
        json!({"status":"accepted","message":"Inventory sync started in background."}),
    ))
}

async fn sync_all(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(query): Query<SalesQuery>,
) -> Result<Json<serde_json::Value>, Response> {
    authorize(&headers)?;
    validate_sync_type(&query.sync_type)?;
    let companies = active_companies(&state).await?;
    let sync_type = query.sync_type.clone();
    tokio::spawn(async move {
        let (start, end) = sales_range(&sync_type);
        super::cron_extra::run_recorded_sales_sync(
            &state.db,
            &sync_type,
            start,
            end,
            json!({"target_date":null}),
        )
        .await;
        run_inventory(state, companies).await;
    });
    Ok(Json(
        json!({"status":"accepted","message":format!("Full sync (sales {} + inventory) started in background.", query.sync_type),"sync_type":query.sync_type}),
    ))
}

fn validate_sync_type(value: &str) -> Result<(), Response> {
    match value {
        "delta" | "full" => Ok(()),
        _ => Err((
            StatusCode::BAD_REQUEST,
            Json(json!({"detail":"sync_type must be 'delta' or 'full'"})),
        )
            .into_response()),
    }
}

async fn active_companies(state: &AppState) -> Result<Vec<i64>, Response> {
    sqlx::query_scalar("SELECT id::bigint FROM companies WHERE is_active=TRUE ORDER BY id")
        .fetch_all(&state.db)
        .await
        .map_err(|_| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({"detail":"Internal server error"})),
            )
                .into_response()
        })
}

fn sales_range(sync_type: &str) -> (chrono::NaiveDate, chrono::NaiveDate) {
    let target = Utc::now().date_naive();
    if sync_type == "delta" {
        (target - Duration::days(7), target + Duration::days(1))
    } else {
        (target, target)
    }
}

async fn queue_sales(state: &AppState, companies: &[i64], sync_type: &str) -> Vec<JoinHandle<()>> {
    let (start, end) = sales_range(sync_type);
    let mut jobs = Vec::new();
    for &company_id in companies {
        if let Ok(Some((_, job))) =
            sales_sync::queue_cron_company(&state.db, company_id, start, end).await
        {
            jobs.push(job);
        }
    }
    jobs
}

async fn run_inventory(state: Arc<AppState>, companies: Vec<i64>) {
    for company_id in companies {
        match queue_inventory_sync(&state.db, company_id).await {
            Ok(job) => {
                if let Err(error) = job.await {
                    tracing::warn!(company_id, %error, "scheduled inventory sync task stopped");
                }
            }
            Err(response) if response.status() == StatusCode::CONFLICT => (),
            Err(response) => {
                tracing::warn!(company_id, status = %response.status(), "could not queue scheduled inventory sync");
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::constant_time_eq;
    #[test]
    fn secret_comparison_requires_equal_content_and_length() {
        assert!(constant_time_eq(b"cron-secret", b"cron-secret"));
        assert!(!constant_time_eq(b"cron-secret", b"cron-secreT"));
        assert!(!constant_time_eq(b"short", b"shorter"));
    }
}
