use axum::{
    extract::{Query, State},
    http::HeaderMap,
    response::{IntoResponse, Response},
    routing::get,
    Json, Router,
};
use chrono::{Duration, NaiveDate, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use std::{
    collections::{BTreeMap, HashMap},
    sync::Arc,
};

pub(super) fn router() -> Router<Arc<crate::AppState>> {
    Router::new().route(
        "/api/v1/forecasting/analytics/shadow-accuracy",
        get(get_shadow_accuracy),
    )
}

#[derive(Deserialize)]
struct ShadowAccuracyParams {
    #[serde(default = "default_lookback")]
    lookback_days: i32,
}

fn default_lookback() -> i32 {
    90
}

async fn get_shadow_accuracy(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Query(params): Query<ShadowAccuracyParams>,
) -> Result<Json<Value>, Response> {
    if !(7..=365).contains(&params.lookback_days) {
        return Err((axum::http::StatusCode::UNPROCESSABLE_ENTITY,
            Json(json!({"detail":[{"loc":["query","lookback_days"],"msg":"Input should be greater than or equal to 7 and less than or equal to 365","type":"greater_than_equal"}]}))).into_response());
    }
    evaluate(&state, &headers, params.lookback_days)
        .await
        .map(Json)
}

struct Point {
    id: i32,
    sku: String,
    start: NaiveDate,
    forecast: f64,
    p10: Option<f64>,
    p90: Option<f64>,
    actual: Option<f64>,
    duration: i64,
}

fn frequency_days(frequency: Option<&str>) -> i64 {
    let f = frequency.unwrap_or("W").trim().to_ascii_uppercase();
    if f.starts_with('W') {
        7
    } else if f.starts_with('M') {
        30
    } else if f.starts_with('D') {
        1
    } else {
        7
    }
}

fn rounded(value: f64, digits: i32) -> f64 {
    let scale = 10_f64.powi(digits);
    (value * scale).round() / scale
}

fn error_response() -> Response {
    crate::ApiError::Internal.into_response()
}

/// Shared implementation for the read endpoint and the sibling audit POST module.
pub(super) async fn evaluate(
    state: &crate::AppState,
    headers: &HeaderMap,
    lookback_days: i32,
) -> Result<Value, Response> {
    if !(7..=365).contains(&lookback_days) {
        return Err((
            axum::http::StatusCode::UNPROCESSABLE_ENTITY,
            Json(json!({"detail":"lookback_days must be between 7 and 365"})),
        )
            .into_response());
    }
    let actor = crate::authorized_actor(headers, state)
        .await
        .map_err(|e| e.into_response())?;
    let company = actor.company_id;
    if !actor.is_superuser
        && !super::has_procurement_manage(state, company, &actor.user_id)
            .await
            .map_err(|e| e.into_response())?
    {
        return Err((
            axum::http::StatusCode::FORBIDDEN,
            Json(json!({"detail":"Permissão necessária: procurement.orders_manage."})),
        )
            .into_response());
    }

    let mut tx = state.db.begin().await.map_err(|_| error_response())?;
    // Serialize this evaluator per tenant so simultaneous GET/POST requests cannot both
    // observe no active drift alert and create duplicates.
    sqlx::query("SELECT pg_advisory_xact_lock($1)")
        .bind(company)
        .execute(&mut *tx)
        .await
        .map_err(|_| error_response())?;

    let now = Utc::now();
    let today = now.date_naive();
    let earliest = today - Duration::days(i64::from(lookback_days));
    let rows = sqlx::query(
        "SELECT p.id,p.series_id,p.period_date,p.point_forecast::float8 AS point_forecast,p.p10::float8 AS p10,p.p90::float8 AS p90,p.actual_value::float8 AS actual_value,r.frequency FROM forecast_points p JOIN forecast_runs r ON r.id=p.run_id WHERE p.company_id=$1 AND r.company_id=$1 AND p.period_date >= $2 ORDER BY p.period_date ASC"
    ).bind(company).bind(earliest).fetch_all(&mut *tx).await.map_err(|_| error_response())?;
    let found_points = rows.len();

    let mut completed = Vec::new();
    let mut target_skus = Vec::new();
    let mut min_start: Option<NaiveDate> = None;
    let mut max_end: Option<NaiveDate> = None;
    for row in rows {
        let start: NaiveDate = row.try_get("period_date").map_err(|_| error_response())?;
        let duration = frequency_days(
            row.try_get::<Option<String>, _>("frequency")
                .map_err(|_| error_response())?
                .as_deref(),
        );
        let end = start + Duration::days(duration - 1);
        if end <= today {
            let sku: String = row.try_get("series_id").map_err(|_| error_response())?;
            let sku = sku.trim().to_owned();
            target_skus.push(sku.clone());
            min_start = Some(min_start.map_or(start, |v| v.min(start)));
            max_end = Some(max_end.map_or(end, |v| v.max(end)));
            completed.push(Point {
                id: row.try_get("id").map_err(|_| error_response())?,
                sku,
                start,
                forecast: row
                    .try_get("point_forecast")
                    .map_err(|_| error_response())?,
                p10: row.try_get("p10").map_err(|_| error_response())?,
                p90: row.try_get("p90").map_err(|_| error_response())?,
                actual: row.try_get("actual_value").map_err(|_| error_response())?,
                duration,
            });
        }
    }

    if completed.iter().any(|p| p.actual.is_none()) {
        let start = min_start.ok_or_else(error_response)?;
        let end = max_end.ok_or_else(error_response)?;
        let sales = sqlx::query(
            "SELECT trim(si.code) AS sku,s.issue_date,COALESCE(sum(si.quantity),0)::float8 AS quantity FROM sale_items si JOIN sales s ON s.id=si.sale_id AND s.company_id=si.company_id WHERE s.company_id=$1 AND trim(si.code)=ANY($2) AND s.issue_date >= $3 AND s.issue_date <= $4 AND lower(s.status) NOT IN ('cancelado','cancelled','devolvido','refunded') GROUP BY trim(si.code),s.issue_date"
        ).bind(company).bind(&target_skus).bind(start).bind(end)
            .fetch_all(&mut *tx).await.map_err(|_| error_response())?;
        let mut by_day: HashMap<(String, NaiveDate), f64> = HashMap::new();
        for row in sales {
            by_day.insert(
                (
                    row.try_get("sku").map_err(|_| error_response())?,
                    row.try_get("issue_date").map_err(|_| error_response())?,
                ),
                row.try_get("quantity").map_err(|_| error_response())?,
            );
        }
        for point in completed.iter_mut().filter(|p| p.actual.is_none()) {
            let actual = (0..point.duration)
                .map(|d| {
                    by_day
                        .get(&(point.sku.clone(), point.start + Duration::days(d)))
                        .copied()
                        .unwrap_or(0.0)
                })
                .sum::<f64>();
            sqlx::query("UPDATE forecast_points SET actual_value=$2 WHERE id=$1 AND company_id=$3 AND actual_value IS NULL")
                .bind(point.id).bind(actual).bind(company).execute(&mut *tx).await.map_err(|_| error_response())?;
            point.actual = Some(actual);
        }
    }

    let total_points = completed.len();
    let total_forecast: f64 = completed.iter().map(|p| p.forecast).sum();
    let total_actual: f64 = completed.iter().map(|p| p.actual.unwrap_or(0.0)).sum();
    let absolute_errors: Vec<f64> = completed
        .iter()
        .map(|p| (p.actual.unwrap_or(0.0) - p.forecast).abs())
        .collect();
    let absolute_error_sum: f64 = absolute_errors.iter().sum();
    let wape = if total_actual > 0.0 {
        absolute_error_sum / total_actual
    } else {
        0.0
    };
    let bias = if total_actual > 0.0 {
        (total_forecast - total_actual) / total_actual
    } else {
        0.0
    };
    let mae = if total_points > 0 {
        absolute_error_sum / total_points as f64
    } else {
        0.0
    };
    let bounded: Vec<&Point> = completed
        .iter()
        .filter(|p| p.p10.is_some() && p.p90.is_some())
        .collect();
    let coverage = if bounded.is_empty() {
        None
    } else {
        Some(
            bounded
                .iter()
                .filter(|p| {
                    p.p10.unwrap() <= p.actual.unwrap_or(0.0)
                        && p.actual.unwrap_or(0.0) <= p.p90.unwrap()
                })
                .count() as f64
                / bounded.len() as f64,
        )
    };

    let mut groups: BTreeMap<String, Vec<&Point>> = BTreeMap::new();
    for point in &completed {
        groups.entry(point.sku.clone()).or_default().push(point);
    }
    let mut sku_metrics = Vec::new();
    let mut drift_skus = Vec::new();
    for (sku, points) in groups {
        let actual: f64 = points.iter().map(|p| p.actual.unwrap_or(0.0)).sum();
        let forecast: f64 = points.iter().map(|p| p.forecast).sum();
        let error_sum: f64 = points
            .iter()
            .map(|p| (p.actual.unwrap_or(0.0) - p.forecast).abs())
            .sum();
        let sku_bias = if actual > 0.0 {
            (forecast - actual) / actual
        } else {
            0.0
        };
        let status = if points.len() >= 2 && sku_bias > 0.25 {
            drift_skus.push(format!("{sku} (+{:.0}%)", sku_bias * 100.0));
            "overforecasting"
        } else if points.len() >= 2 && sku_bias < -0.25 {
            drift_skus.push(format!("{sku} ({:.0}%)", sku_bias * 100.0));
            "underforecasting"
        } else {
            "stable"
        };
        sku_metrics.push(json!({"sku":sku,"points_count":points.len(),"actual_units":rounded(actual,1),"forecast_units":rounded(forecast,1),"wape":rounded(if actual>0.0 {error_sum/actual} else {0.0},4),"bias":rounded(sku_bias,4),"mae":rounded(error_sum/points.len() as f64,2),"drift_status":status}));
    }

    let drift = bias.abs() > 0.20 || !drift_skus.is_empty();
    let severity = if bias.abs() > 0.20 {
        if bias.abs() > 0.35 {
            "critical"
        } else {
            "warning"
        }
    } else if !drift_skus.is_empty() {
        "warning"
    } else {
        "none"
    };
    let coverage_text = coverage
        .map(|v| format!(" Cobertura P10-P90: {:.1}%.", v * 100.0))
        .unwrap_or_default();
    let summary = if total_points == 0 {
        if found_points == 0 {
            "Nenhum ponto de forecast encontrado na janela de avaliação.".to_owned()
        } else {
            "Todos os pontos registrados referem-se a períodos futuros em aberto.".to_owned()
        }
    } else if bias.abs() > 0.20 {
        let direction = if bias > 0.0 {
            "superestimação (risco de excesso)"
        } else {
            "subestimação (risco de ruptura)"
        };
        format!("Drift global detectado: viés realizado de {:+.1}% ({direction}). WAPE realizado: {:.1}%.{coverage_text}", bias*100.0, wape*100.0)
    } else if !drift_skus.is_empty() {
        format!("Drift focalizado em {} SKU(s): {}. Viés global estabilizado em {:+.1}%.{coverage_text}", drift_skus.len(), drift_skus.iter().take(5).cloned().collect::<Vec<_>>().join(", "), bias*100.0)
    } else {
        format!("Desempenho estável sem drift significativo. Viés global de {:+.1}% dentro da tolerância de ±20%. WAPE realizado: {:.1}%.{coverage_text}", bias*100.0, wape*100.0)
    };

    let mut alerts_created = 0;
    if drift {
        let suggested = format!("{summary} Recomendado calibrar os modelos do motor adaptativo e auditar desrepressão causal antes de aprovar novas ordens automáticas.");
        let financial_impact = (total_forecast - total_actual).abs();
        let existing = sqlx::query("SELECT id FROM forecast_alerts WHERE company_id=$1 AND alert_type='forecast_drift' AND status='active' ORDER BY id LIMIT 1 FOR UPDATE")
            .bind(company).fetch_optional(&mut *tx).await.map_err(|_| error_response())?;
        if let Some(row) = existing {
            let id: i32 = row.try_get("id").map_err(|_| error_response())?;
            sqlx::query("UPDATE forecast_alerts SET severity=$2,financial_impact=$3,revenue_at_risk=$3,suggested_action=$4,data_confidence='high',updated_at=$5 WHERE id=$1")
                .bind(id).bind(severity).bind(financial_impact).bind(suggested).bind(now.naive_utc())
                .execute(&mut *tx).await.map_err(|_| error_response())?;
        } else {
            sqlx::query("INSERT INTO forecast_alerts(company_id,sku,product_name,alert_type,severity,current_stock,inbound_stock,projected_weekly_demand,coverage_days,lead_time_days,financial_impact,revenue_at_risk,capital_at_risk,data_confidence,suggested_action,status,created_at,updated_at) VALUES($1,'PORTFOLIO_DRIFT','Portfólio Global de Forecasting (Shadow Mode)','forecast_drift',$2,0,0,$3,0,0,$4,$4,0,'high',$5,'active',$6,$6)")
                .bind(company).bind(severity).bind(total_forecast).bind(financial_impact).bind(suggested).bind(now.naive_utc())
                .execute(&mut *tx).await.map_err(|_| error_response())?;
            alerts_created = 1;
        }
    }
    tx.commit().await.map_err(|_| error_response())?;

    Ok(json!({
        "company_id":company,"evaluated_at":now.to_rfc3339(),"total_points_evaluated":total_points,
        "total_forecast_units":total_forecast,"total_actual_units":total_actual,
        "realized_wape":wape,"realized_bias":bias,"realized_mae":mae,
        "quantile_coverage_80":coverage,"drift_detected":drift,"drift_severity":severity,
        "drift_summary":summary,"sku_metrics":sku_metrics,"active_drift_alerts_created":alerts_created
    }))
}
