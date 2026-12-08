//! Deprecated historical sales sync endpoints backed by the shared worker.
use super::{source, worker, CompanySyncClaim};
use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::post,
    Json, Router,
};
use chrono::NaiveDate;
use serde::Deserialize;
use serde_json::json;
use std::sync::Arc;

use crate::{authenticate, authorized_company, AppState};

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/sales/sync/bulk", post(sync_bulk))
        .route("/api/v1/sales/sync/:year", post(sync_year))
}

#[derive(Deserialize)]
struct BulkQuery {
    start_year: i32,
    end_year: i32,
}

async fn sync_bulk(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(query): Query<BulkQuery>,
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
        crate::domains::supply::require_capability(&state.db, company_id, &subject, "sales.sync")
            .await
    {
        return response;
    }
    if query.start_year > query.end_year {
        return Json(json!({"error":"start_year deve ser menor ou igual a end_year"}))
            .into_response();
    }

    let (Some(start), Some(end)) = (
        NaiveDate::from_ymd_opt(query.start_year, 1, 1),
        NaiveDate::from_ymd_opt(query.end_year, 12, 31),
    ) else {
        return (
            StatusCode::UNPROCESSABLE_ENTITY,
            Json(json!({"detail":"Invalid year"})),
        )
            .into_response();
    };
    let response = bulk_response(query.start_year, query.end_year);
    queue(&state, company_id, start, end, response).await
}

async fn sync_year(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(year): Path<i32>,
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
        crate::domains::supply::require_capability(&state.db, company_id, &subject, "sales.sync")
            .await
    {
        return response;
    }
    let (Some(start), Some(end)) = (
        NaiveDate::from_ymd_opt(year, 1, 1),
        NaiveDate::from_ymd_opt(year, 12, 31),
    ) else {
        return (
            StatusCode::UNPROCESSABLE_ENTITY,
            Json(json!({"detail":"Invalid year"})),
        )
            .into_response();
    };
    let response = json!({
        "message":format!("Sincronização de vendas de {year} iniciada em background."),
        "deprecated":true,
        "deprecated_message":format!("Use POST /sales/sync/resync-range?start_date={year}-01-01&end_date={year}-12-31 em vez deste endpoint.")
    });
    queue(&state, company_id, start, end, response).await
}

fn bulk_response(start_year: i32, end_year: i32) -> serde_json::Value {
    let years: Vec<i32> = (start_year..=end_year).collect();
    json!({
        "message":format!("Sincronização em background (High-Performance) iniciada para os anos: {years:?}"),
        "years":years,
        "note":"Acompanhe os logs para verificar o progresso.",
        "deprecated":true,
        "deprecated_message":"Use POST /sales/sync/resync-range?start_date=YYYY-01-01&end_date=YYYY-12-31 para sincronização por intervalo de datas."
    })
}

async fn queue(
    state: &AppState,
    company_id: i64,
    start: NaiveDate,
    end: NaiveDate,
    response: serde_json::Value,
) -> Response {
    let Some(claim) = CompanySyncClaim::acquire(company_id) else {
        return match sqlx::query_scalar::<_, String>("SELECT id FROM system_jobs WHERE company_id=$1 AND job_type='sales_sync' AND status IN ('queued','running') ORDER BY created_at DESC LIMIT 1")
            .bind(company_id)
            .fetch_optional(&state.db)
            .await
        {
            Ok(Some(_)) => Json(response).into_response(),
            Ok(None) => (
                StatusCode::CONFLICT,
                Json(json!({"detail":"Sincronização de vendas já está em execução"})),
            )
                .into_response(),
            Err(_) => (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({"detail":"Internal server error"})),
            )
                .into_response(),
        };
    };
    let (job_id, created) = match worker::enqueue(&state.db, company_id, start, end, true).await {
        Ok(job) => job,
        Err(_) => {
            drop(claim);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({"detail":"Internal server error"})),
            )
                .into_response();
        }
    };
    if !created {
        drop(claim);
        return Json(response).into_response();
    }

    let db = state.db.clone();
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
                            &job_id,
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
                            &job_id,
                            "ERP credentials unavailable",
                        )
                        .await;
                        return;
                    }
                }
            }
        };
        worker::run_worker(&db, company_id, &job_id, start, end, true, source.as_ref()).await;
    });
    Json(response).into_response()
}
