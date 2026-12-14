//! Sales sync status, job history and the manually queued sync worker.
mod source;
mod worker;
mod historical;
mod reconcile_recent;

use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use chrono::{DateTime, Datelike, Duration, FixedOffset, NaiveDate, NaiveDateTime, TimeZone, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use std::sync::Arc;

use crate::{authenticate, authorized_company, AppState};
use worker::CompanySyncClaim;

pub(crate) async fn check_erp_sales(pool: &sqlx::PgPool, day: NaiveDate) -> bool {
    let companies: Vec<(i64, String)> =
        match sqlx::query_as("SELECT id::bigint, slug FROM companies WHERE is_active = TRUE ORDER BY id")
            .fetch_all(pool)
            .await
        {
            Ok(companies) if !companies.is_empty() => companies,
            _ => {
                eprintln!("Could not load active ERP companies");
                return false;
            }
        };

    let mut all_ok = true;
    for (company_id, slug) in companies {
        let Ok(Some(credentials)) = source::company_credentials(pool, company_id).await else {
            eprintln!("{slug}: ERP connection settings unavailable");
            all_ok = false;
            continue;
        };
        match tokio::time::timeout(
            std::time::Duration::from_secs(30),
            source::source_for_company(credentials).sales(day, day, true),
        )
        .await
        {
            Ok(Ok(sales)) => println!("{slug}: {} ERP sales records ({day})", sales.len()),
            Ok(Err(error)) => {
                eprintln!("{slug}: {}", error.0);
                all_ok = false;
            }
            Err(_) => {
                eprintln!("{slug}: ERP sales query timed out");
                all_ok = false;
            }
        }
    }
    all_ok
}

pub(super) async fn queue_cron_company(
    pool: &sqlx::PgPool,
    company_id: i64,
    start: NaiveDate,
    end: NaiveDate,
) -> Result<Option<(String, tokio::task::JoinHandle<()>)>, &'static str> {
    let claim = CompanySyncClaim::acquire(company_id).ok_or("sales sync already active")?;
    let credentials = source::company_credentials(pool, company_id)
        .await
        .map_err(|_| "ERP connection settings could not be loaded")?;
    #[cfg(feature = "sales-sync-fixture")]
    let source: Box<dyn source::SalesSource> =
        if std::env::var("PARETO_SALES_SYNC_FIXTURE").as_deref() == Ok("1") {
            source::fixture_source()
        } else if let Some(credentials) = credentials {
            source::source_for_company(credentials)
        } else {
            return Ok(None);
        };
    #[cfg(not(feature = "sales-sync-fixture"))]
    let source: Box<dyn source::SalesSource> = match credentials {
        Some(credentials) => source::source_for_company(credentials),
        None => {
            return Ok(None);
        }
    };
    let (job_id, created) = worker::enqueue(pool, company_id, start, end, true)
        .await
        .map_err(|_| "sales sync could not be queued")?;
    if !created {
        return Err("sales sync already active");
    }
    let pool = pool.clone();
    let job_id_for_worker = job_id.clone();
    let handle = tokio::spawn(async move {
        let _claim = claim;
        worker::run_worker(
            &pool,
            company_id,
            &job_id_for_worker,
            start,
            end,
            true,
            source.as_ref(),
        )
        .await;
    });
    Ok(Some((job_id, handle)))
}

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .merge(reconcile_recent::router())
        .route("/api/v1/sync/status", get(status))
        .route("/api/v1/sync/jobs", get(list_jobs))
        .route("/api/v1/sync/jobs/:job_id", get(get_job))
        .route("/api/v1/sync/next", get(next_sync))
        .route("/api/v1/sync/resync-range", post(resync_range))
        .merge(historical::router())
}

#[derive(Deserialize)]
struct ResyncRangeQuery {
    start_date: NaiveDate,
    end_date: NaiveDate,
    #[serde(default = "default_include_cancellations")]
    include_cancellations: bool,
}

fn default_include_cancellations() -> bool {
    true
}

async fn resync_range(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(query): Query<ResyncRangeQuery>,
) -> Response {
    let company_id = match authorized_company(&headers, &state).await {
        Ok(id) => id,
        Err(error) => return error.into_response(),
    };
    let subject = match authenticate(&headers, &state).await {
        Ok(subject) => subject,
        Err(error) => return error.into_response(),
    };
    if let Err(response) =
        super::super::supply::require_capability(&state.db, company_id, &subject, "sales.sync")
            .await
    {
        return response;
    }
    if query.start_date > query.end_date {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"detail":"start_date deve ser anterior ou igual a end_date"})),
        )
            .into_response();
    }
    if (query.end_date - query.start_date).num_days() > 365 * 3 {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"detail":"Intervalo máximo permitido: 1095 dias"})),
        )
            .into_response();
    }

    let claim = match CompanySyncClaim::acquire(company_id) {
        Some(claim) => claim,
        None => return existing_job_response(&state, company_id).await,
    };
    let (job_id, created) = match worker::enqueue(
        &state.db,
        company_id,
        query.start_date,
        query.end_date,
        query.include_cancellations,
    )
    .await
    {
        Ok(job) => job,
        Err(_) => {
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({"detail":"Internal server error"})),
            )
                .into_response()
        }
    };
    if !created {
        drop(claim);
        return Json(json!({"message":"Re-sync já está em execução ou na fila","status":"queued","job_id":job_id})).into_response();
    }
    let db = state.db.clone();
    let id = job_id.clone();
    let start = query.start_date;
    let end = query.end_date;
    let cancellations = query.include_cancellations;
    tokio::spawn(async move {
        let _claim = claim;
        let source: Box<dyn source::SalesSource> = {
            #[cfg(feature = "sales-sync-fixture")]
            if std::env::var("PARETO_SALES_SYNC_FIXTURE").as_deref() == Ok("1") {
                source::fixture_source()
            } else {
                match source::company_credentials(&db, company_id).await {
                    Ok(Some(credentials)) => source::source_for_company(credentials),
                    _ => {
                        let _ = worker::mark_failed(
                            &db,
                            company_id,
                            &id,
                            "ERP credentials unavailable",
                        )
                        .await;
                        return;
                    }
                }
            }
            #[cfg(not(feature = "sales-sync-fixture"))]
            {
                match source::company_credentials(&db, company_id).await {
                    Ok(Some(credentials)) => source::source_for_company(credentials),
                    _ => {
                        let _ = worker::mark_failed(
                            &db,
                            company_id,
                            &id,
                            "ERP credentials unavailable",
                        )
                        .await;
                        return;
                    }
                }
            }
        };
        worker::run_worker(
            &db,
            company_id,
            &id,
            start,
            end,
            cancellations,
            source.as_ref(),
        )
        .await;
    });
    Json(json!({"message":format!("Re-sync em fila: {} até {}", query.start_date, query.end_date),"status":"queued","job_id":job_id,"start_date":query.start_date.to_string(),"end_date":query.end_date.to_string(),"include_cancellations":query.include_cancellations})).into_response()
}

async fn existing_job_response(state: &AppState, company_id: i64) -> Response {
    match sqlx::query_scalar::<_, String>("SELECT id FROM system_jobs WHERE company_id=$1 AND job_type='sales_sync' AND status IN ('queued','running') ORDER BY created_at DESC LIMIT 1")
        .bind(company_id).fetch_optional(&state.db).await {
        Ok(Some(job_id)) => Json(json!({"message":"Re-sync já está em execução ou na fila","status":"queued","job_id":job_id})).into_response(),
        _ => (StatusCode::CONFLICT, Json(json!({"detail":"Sincronização de vendas já está em execução"}))).into_response(),
    }
}

#[derive(Deserialize)]
struct JobsQuery {
    limit: Option<i64>,
}

fn next_at(now: DateTime<FixedOffset>) -> DateTime<FixedOffset> {
    let schedule = [0, 2, 8, 10, 12, 14, 16, 18, 20, 22];
    for offset in 0..=1 {
        let day = now.date_naive() + Duration::days(offset);
        for hour in schedule {
            if let Some(candidate) = now
                .timezone()
                .with_ymd_and_hms(day.year(), day.month(), day.day(), hour, 0, 0)
                .single()
            {
                if candidate > now {
                    return candidate;
                }
            }
        }
    }
    now + Duration::days(1)
}

async fn next_sync() -> Json<Value> {
    // Python scheduler uses America/Bahia (UTC-03:00); its future schedule is fixed UTC-03.
    let tz = FixedOffset::west_opt(3 * 3600).expect("valid offset");
    let next = next_at(Utc::now().with_timezone(&tz));
    Json(
        json!({"next_sync": next.to_rfc3339(), "in_minutes": ((next - Utc::now().with_timezone(&tz)).num_seconds() / 60).max(0)}),
    )
}

async fn status(State(s): State<Arc<AppState>>, headers: HeaderMap) -> Response {
    let company = match authorized_company(&headers, &s).await {
        Ok(id) => id,
        Err(e) => return e.into_response(),
    };
    let tz = FixedOffset::west_opt(3 * 3600).expect("valid offset");
    let next = next_at(Utc::now().with_timezone(&tz)).to_rfc3339();
    let query = sqlx::query("SELECT (SELECT MAX(synced_at) FROM sales WHERE company_id=$1) AS last_sync, (SELECT COUNT(*)::bigint FROM sales WHERE company_id=$1) AS total_cached_sales")
        .bind(company).fetch_one(&s.db).await;
    match query {
        Ok(row) => {
            let last = row
                .try_get::<Option<NaiveDateTime>, _>("last_sync")
                .ok()
                .flatten()
                .map(|v| format!("{}Z", v.format("%Y-%m-%dT%H:%M:%S%.f")));
            Json(json!({"last_sync":last,"next_sync":next,"total_cached_sales":row.try_get::<i64,_>("total_cached_sales").unwrap_or(0),"status":"healthy"})).into_response()
        }
        Err(_) => Json(
            json!({"last_sync":null,"next_sync":next,"total_cached_sales":0,"status":"no_data"}),
        )
        .into_response(),
    }
}

async fn list_jobs(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(query): Query<JobsQuery>,
) -> Response {
    let company = match authorized_company(&headers, &s).await {
        Ok(id) => id,
        Err(e) => return e.into_response(),
    };
    let limit = query.limit.unwrap_or(20).clamp(1, 100);
    let result = sqlx::query("SELECT id,company_id,job_type,status,progress,params,result,error_message,created_at,started_at,completed_at,expires_at FROM system_jobs WHERE company_id=$1 ORDER BY created_at DESC LIMIT $2")
        .bind(company).bind(limit).fetch_all(&s.db).await;
    match result {
        Ok(rows) => Json(Value::Array(rows.iter().map(job_json).collect())).into_response(),
        Err(_) => (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"detail":"Internal server error"})),
        )
            .into_response(),
    }
}

async fn get_job(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(job_id): Path<String>,
) -> Response {
    let company = match authorized_company(&headers, &s).await {
        Ok(id) => id,
        Err(e) => return e.into_response(),
    };
    let row = sqlx::query("SELECT id,company_id,job_type,status,progress,params,result,error_message,created_at,started_at,completed_at,expires_at FROM system_jobs WHERE company_id=$1 AND id=$2")
        .bind(company).bind(job_id).fetch_optional(&s.db).await;
    match row {
        Ok(Some(row)) => Json(job_json(&row)).into_response(),
        Ok(None) => (
            StatusCode::NOT_FOUND,
            Json(json!({"detail":"Trabalho de sincronização não encontrado."})),
        )
            .into_response(),
        Err(_) => (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"detail":"Internal server error"})),
        )
            .into_response(),
    }
}

fn job_json(row: &sqlx::postgres::PgRow) -> Value {
    json!({
        "id":row.try_get::<String,_>("id").ok(), "company_id":row.try_get::<i32,_>("company_id").ok(),
        "job_type":row.try_get::<String,_>("job_type").ok(), "status":row.try_get::<String,_>("status").ok(),
        "progress":row.try_get::<i32,_>("progress").ok(), "params":row.try_get::<Option<String>,_>("params").ok().flatten(),
        "result":row.try_get::<Option<String>,_>("result").ok().flatten(), "error_message":row.try_get::<Option<String>,_>("error_message").ok().flatten(),
        "created_at":row.try_get::<NaiveDateTime,_>("created_at").ok(), "started_at":row.try_get::<Option<NaiveDateTime>,_>("started_at").ok().flatten(),
        "completed_at":row.try_get::<Option<NaiveDateTime>,_>("completed_at").ok().flatten(), "expires_at":row.try_get::<Option<NaiveDateTime>,_>("expires_at").ok().flatten()
    })
}
