//! HTTP adapter for the tenant-scoped recent sales reconciliation.
use super::{source, worker};
use axum::{
    extract::{RawQuery, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use chrono::{Duration, Utc};
use serde_json::{json, Value};
use std::sync::Arc;

use crate::{authenticate, authorized_company, AppState};

pub(super) fn router() -> axum::Router<Arc<AppState>> {
    axum::Router::new().route(
        "/api/v1/sync/reconcile-recent",
        axum::routing::post(reconcile_recent),
    )
}

async fn reconcile_recent(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    RawQuery(raw_query): RawQuery,
) -> Response {
    let lookback_days = match parse_lookback_days(raw_query.as_deref()) {
        Ok(days) => days,
        Err(error) => return error,
    };
    let company_id = match authorized_company(&headers, &state).await {
        Ok(id) => id,
        Err(error) => return error.into_response(),
    };
    let subject = match authenticate(&headers, &state).await {
        Ok(subject) => subject,
        Err(error) => return error.into_response(),
    };
    if let Err(response) =
        super::super::super::supply::require_capability(
            &state.db,
            company_id,
            &subject,
            "sales.sync",
        )
        .await
    {
        return response;
    }

    let end_date = Utc::now().date_naive();
    let start_date = end_date - Duration::days(lookback_days);
    let Some(claim) = worker::CompanySyncClaim::acquire(company_id) else {
        return (
            StatusCode::CONFLICT,
            Json(json!({"detail":"Sincronização de vendas já está em execução"})),
        )
            .into_response();
    };
    let (job_id, created) = match worker::enqueue_reconciliation(
        &state.db,
        company_id,
        start_date,
        end_date,
        lookback_days,
    )
    .await
    {
        Ok(result) => result,
        Err(_) => {
            drop(claim);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({"detail":"Internal server error"})),
            )
                .into_response();
        }
    };

    if created {
        let db = state.db.clone();
        let worker_job_id = job_id.clone();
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
                            let _ = worker::mark_reconciliation_failed(
                                &db,
                                company_id,
                                &worker_job_id,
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
                            let _ = worker::mark_reconciliation_failed(
                                &db,
                                company_id,
                                &worker_job_id,
                                "ERP credentials unavailable",
                            )
                            .await;
                            return;
                        }
                    }
                }
            };
            worker::run_reconciliation_worker(
                &db,
                company_id,
                &worker_job_id,
                start_date,
                end_date,
                source.as_ref(),
            )
            .await;
        });
    } else {
        drop(claim);
    }

    let params = json!({
        "start_date":start_date.to_string(),
        "end_date":end_date.to_string(),
        "lookback_days":lookback_days,
        "include_cancellations":true,
        "job_id":job_id,
    });
    if let Err(error) = record_queue_audit(&state, company_id, &subject, headers, &params).await {
        tracing::warn!(company_id, error = %error, "sales reconciliation audit event could not be recorded");
    }

    Json(json!({
        "message":"Reconciliação de vendas colocada na fila.",
        "status":"queued",
        "job_id":job_id,
        "start_date":start_date.to_string(),
        "end_date":end_date.to_string(),
        "lookback_days":lookback_days,
        "include_cancellations":true,
    }))
    .into_response()
}

fn parse_lookback_days(query: Option<&str>) -> Result<i64, Response> {
    let mut value = None;
    if let Some(query) = query {
        for pair in query.split('&') {
            let (key, value_part) = pair.split_once('=').unwrap_or((pair, ""));
            if key == "lookback_days" {
                if value.is_some() {
                    return Err(validation_error("lookback_days", "int_parsing", "Input should be a valid integer, unable to parse string as an integer", json!([value_part])));
                }
                value = Some(value_part);
            }
        }
    }
    let days = match value {
        None => 60,
        Some(raw) => match raw.parse::<i64>() {
            Ok(days) => days,
            Err(_) => return Err(validation_error("lookback_days", "int_parsing", "Input should be a valid integer, unable to parse string as an integer", json!(raw))),
        },
    };
    if days < 7 {
        return Err(validation_error("lookback_days", "greater_than_equal", "Input should be greater than or equal to 7", json!(days)));
    }
    if days > 365 {
        return Err(validation_error("lookback_days", "less_than_equal", "Input should be less than or equal to 365", json!(days)));
    }
    Ok(days)
}

fn validation_error(field: &str, error_type: &str, message: &str, input: Value) -> Response {
    (
        StatusCode::UNPROCESSABLE_ENTITY,
        Json(json!({"detail":[{"type":error_type,"loc":["query",field],"msg":message,"input":input}]})),
    )
        .into_response()
}

async fn record_queue_audit(
    state: &AppState,
    company_id: i64,
    subject: &str,
    headers: HeaderMap,
    changes: &Value,
) -> Result<(), sqlx::Error> {
    sqlx::query(r#"INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,entity_label_snapshot,outcome,changes_json,metadata_json,source_client,request_id,created_at) VALUES(now(),$1,'user',(SELECT u.id::text FROM account a JOIN "user" u ON u.id=a."userId" WHERE a."providerId"='clerk' AND a."accountId"=$2),(SELECT u.name FROM account a JOIN "user" u ON u.id=a."userId" WHERE a."providerId"='clerk' AND a."accountId"=$2),'sales.reconciliation_queued','sales_sync',$3,'success',$4,$5,'web',$6,now())"#)
        .bind(company_id)
        .bind(subject)
        .bind(format!("{} to {}", changes["start_date"].as_str().unwrap_or_default(), changes["end_date"].as_str().unwrap_or_default()))
        .bind(changes.to_string())
        .bind(json!({"trigger":"manual","status":"queued","job_id":changes["job_id"]}).to_string())
        .bind(headers.get("x-request-id").and_then(|value| value.to_str().ok()))
        .execute(&state.db)
        .await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::parse_lookback_days;

    #[test]
    fn lookback_defaults_and_enforces_python_bounds() {
        assert_eq!(parse_lookback_days(None).unwrap(), 60);
        assert_eq!(parse_lookback_days(Some("lookback_days=7")).unwrap(), 7);
        assert_eq!(parse_lookback_days(Some("lookback_days=365")).unwrap(), 365);
        assert!(parse_lookback_days(Some("lookback_days=6")).is_err());
        assert!(parse_lookback_days(Some("lookback_days=366")).is_err());
        assert!(parse_lookback_days(Some("lookback_days=abc")).is_err());
    }
}
