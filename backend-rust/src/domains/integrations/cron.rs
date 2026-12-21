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
use serde_json::{json, Map, Value};
use sqlx::Row;
use std::{collections::HashMap, env, sync::Arc};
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

pub(super) fn constant_time_eq(left: &[u8], right: &[u8]) -> bool {
    let mut difference = left.len() ^ right.len();
    for index in 0..left.len().max(right.len()) {
        difference |= usize::from(
            left.get(index).copied().unwrap_or(0) ^ right.get(index).copied().unwrap_or(0),
        );
    }
    difference == 0
}

pub(super) fn authorize(headers: &HeaderMap) -> Result<(), Response> {
    let Some(configured) = env::var("CRON_SECRET").ok().filter(|v| !v.is_empty()) else {
        return Err(internal_error_detail("CRON_SECRET not configured on this server."));
    };
    let supplied = headers
        .get("x-cron-secret")
        .and_then(|v| v.to_str().ok())
        .filter(|v| !v.is_empty());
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

fn internal_error() -> Response {
    (
        StatusCode::INTERNAL_SERVER_ERROR,
        Json(json!({"detail":"Internal server error"})),
    )
        .into_response()
}

fn internal_error_detail(detail: &str) -> Response {
    (
        StatusCode::INTERNAL_SERVER_ERROR,
        Json(json!({"detail": detail})),
    )
        .into_response()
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
    let targets = active_company_targets(&state).await?;
    let companies: Vec<i64> = targets.iter().map(|(id, _)| *id).collect();
    let jobs = queue_sales(&state, &companies, &query.sync_type).await;
    let sync_type = query.sync_type.clone();
    tokio::spawn(async move {
        run_full_sync(state, sync_type, targets, jobs).await;
    });
    Ok(Json(
        json!({"status":"accepted","message":format!("Full sync (sales {} + inventory) started in background.", query.sync_type),"sync_type":query.sync_type}),
    ))
}

async fn run_full_sync(
    state: Arc<AppState>,
    sync_type: String,
    targets: Vec<(i64, String)>,
    jobs: Vec<(i64, JoinHandle<()>)>,
) {
    let pool = state.db.clone();
    let started_at = Utc::now().naive_utc();
    let initial_metadata = json!({"target_date": null}).to_string();
    let run_id: Option<i32> = match sqlx::query_scalar(
        "INSERT INTO sync_runs \
         (company_id, sync_type, status, started_at, records_synced, records_updated, records_failed, triggered_by, run_metadata) \
         VALUES (NULL, $1, 'running', $2, 0, 0, 0, 'scheduler', $3) \
         RETURNING id",
    )
    .bind(&sync_type)
    .bind(started_at)
    .bind(&initial_metadata)
    .fetch_one(&pool)
    .await
    {
        Ok(id) => Some(id),
        Err(error) => {
            tracing::error!(%error, %sync_type, "failed to insert sync_runs start record");
            None
        }
    };

    let company_ids: Vec<i64> = targets.iter().map(|(id, _)| *id).collect();
    let mut jobs_by_company: HashMap<i64, JoinHandle<()>> = jobs.into_iter().collect();
    let mut total_records: i32 = 0;
    let mut company_details = Map::new();
    let mut failed_errors = Map::new();
    let mut has_failures = false;
    let mut has_successes = false;

    for (company_id, slug) in targets {
        if let Some(handle) = jobs_by_company.remove(&company_id) {
            if let Err(error) = handle.await {
                has_failures = true;
                let err_msg = format!("sales sync task panicked or cancelled: {error}");
                company_details.insert(
                    slug.clone(),
                    json!({ "status": "failed", "error": err_msg }),
                );
                failed_errors.insert(slug, json!(err_msg));
                continue;
            }
            match sqlx::query(
                "SELECT status, result, error_message FROM system_jobs \
                 WHERE company_id = $1 AND job_type = 'sales_sync' \
                 ORDER BY created_at DESC LIMIT 1",
            )
            .bind(company_id)
            .fetch_optional(&pool)
            .await
            {
                Ok(Some(row)) => {
                    let status: String = row.try_get("status").unwrap_or_default();
                    if status == "completed" {
                        let upserted = row
                            .try_get::<Option<String>, _>("result")
                            .ok()
                            .flatten()
                            .and_then(|raw| serde_json::from_str::<Value>(&raw).ok())
                            .and_then(|v| v.get("sales_upserted").and_then(|n| n.as_i64()))
                            .unwrap_or(0) as i32;
                        total_records = total_records.saturating_add(upserted);
                        company_details
                            .insert(slug, json!({ "status": "success", "records": upserted }));
                        has_successes = true;
                    } else {
                        has_failures = true;
                        let err_msg = row
                            .try_get::<Option<String>, _>("error_message")
                            .ok()
                            .flatten()
                            .unwrap_or_else(|| format!("sales_sync ended with status {status}"));
                        company_details.insert(
                            slug.clone(),
                            json!({ "status": "failed", "error": err_msg }),
                        );
                        failed_errors.insert(slug, json!(err_msg));
                    }
                }
                Ok(None) => {
                    company_details.insert(slug, json!({ "status": "success", "records": 0 }));
                    has_successes = true;
                }
                Err(error) => {
                    has_failures = true;
                    let err_msg = error.to_string();
                    company_details.insert(
                        slug.clone(),
                        json!({ "status": "failed", "error": err_msg }),
                    );
                    failed_errors.insert(slug, json!(err_msg));
                }
            }
        } else {
            let has_creds: bool = sqlx::query_scalar(
                "SELECT EXISTS(SELECT 1 FROM companies WHERE id = $1 AND is_active = TRUE \
                 AND NULLIF(BTRIM(COALESCE(erp_server, '')), '') IS NOT NULL \
                 AND NULLIF(BTRIM(COALESCE(erp_database, '')), '') IS NOT NULL \
                 AND COALESCE(erp_user, '') <> '')",
            )
            .bind(company_id)
            .fetch_one(&pool)
            .await
            .unwrap_or(false);
            if !has_creds {
                company_details.insert(slug, json!({ "status": "success", "records": 0 }));
                has_successes = true;
            } else {
                company_details.insert(
                    slug,
                    json!({ "status": "skipped", "reason": "sync_already_active" }),
                );
            }
        }
    }

    let run_status = if has_failures && has_successes {
        "partial"
    } else if has_failures {
        "failed"
    } else {
        "success"
    };
    if let Some(run_id) = run_id {
        let finished_at = Utc::now().naive_utc();
        let duration_seconds =
            ((finished_at - started_at).num_milliseconds() as f64 / 1000.0 * 100.0).round() / 100.0;
        let error_detail = if failed_errors.is_empty() {
            None
        } else {
            Some(Value::Object(failed_errors.clone()).to_string())
        };
        let final_metadata = json!({
            "target_date": null,
            "companies": Value::Object(company_details),
        })
        .to_string();
        if let Err(error) = sqlx::query(
            "UPDATE sync_runs \
             SET status = $2, finished_at = $3, duration_seconds = $4, \
                 records_synced = $5, records_failed = $6, error_detail = $7, run_metadata = $8 \
             WHERE id = $1",
        )
        .bind(run_id)
        .bind(run_status)
        .bind(finished_at)
        .bind(duration_seconds)
        .bind(total_records)
        .bind(failed_errors.len() as i32)
        .bind(error_detail)
        .bind(final_metadata)
        .execute(&pool)
        .await
        {
            tracing::error!(run_id, %error, "failed to update sync_runs finish record");
        }
    }

    run_inventory(state, company_ids).await;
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

async fn active_company_targets(state: &AppState) -> Result<Vec<(i64, String)>, Response> {
    let rows = sqlx::query(
        "SELECT id::bigint AS id, COALESCE(NULLIF(BTRIM(slug), ''), 'company_' || id::text) AS slug \
         FROM companies WHERE is_active=TRUE ORDER BY id",
    )
    .fetch_all(&state.db)
    .await
    .map_err(|_| internal_error())?;
    rows.iter()
        .map(|row| {
            Ok((
                row.try_get::<i64, _>("id").map_err(|_| internal_error())?,
                row.try_get::<String, _>("slug")
                    .map_err(|_| internal_error())?,
            ))
        })
        .collect()
}

async fn active_companies(state: &AppState) -> Result<Vec<i64>, Response> {
    Ok(active_company_targets(state)
        .await?
        .into_iter()
        .map(|(id, _)| id)
        .collect())
}

async fn queue_sales(
    state: &AppState,
    companies: &[i64],
    sync_type: &str,
) -> Vec<(i64, JoinHandle<()>)> {
    let target = Utc::now().date_naive();
    let (start, end) = if sync_type == "delta" {
        (target - Duration::days(7), target + Duration::days(1))
    } else {
        (target, target)
    };
    let mut jobs = Vec::new();
    for &company_id in companies {
        if let Some(job) = sales_sync::queue_cron_company(&state.db, company_id, start, end).await {
            jobs.push((company_id, job));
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
