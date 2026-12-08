//! Integration point for the sales_extra domain.
//! Additional sales analytics routes beyond the dashboard slice.

use axum::{
    extract::{Query, State},
    http::HeaderMap,
    routing::get,
    Json, Router,
};
use chrono::NaiveDate;
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use std::sync::Arc;

use crate::{authorized_company, AppState};

mod listings;
mod category_monthly;
mod buyer_analytics;
mod period_comparison;
mod product_channels;
mod product_trends;
mod retrospective;
mod sop_matrix;
mod elasticity;

pub(crate) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(
            "/api/v1/sales/analytics/difal-by-state",
            get(difal_by_state),
        )
        .merge(product_channels::router())
        .merge(product_trends::router())
        .merge(listings::router())
        .merge(category_monthly::router())
        .merge(buyer_analytics::router())
        .merge(period_comparison::router())
        .merge(retrospective::router())
        .merge(sop_matrix::router())
        .merge(elasticity::router())
}

#[derive(Deserialize)]
struct DifalParams {
    start_date: Option<NaiveDate>,
    end_date: Option<NaiveDate>,
}

async fn difal_by_state(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(params): Query<DifalParams>,
) -> Result<Json<Vec<Value>>, crate::ApiError> {
    let company_id = authorized_company(&headers, &state).await?;
    let rows = sqlx::query(
        "SELECT uf, SUM(COALESCE(difal_amount, 0))::float8 AS total_difal, COUNT(id)::bigint AS orders_count, SUM(total_value)::float8 AS total_revenue FROM sales WHERE company_id=$1 AND uf IS NOT NULL AND uf <> '' AND ($2::date IS NULL OR issue_date >= $2) AND ($3::date IS NULL OR issue_date <= $3) GROUP BY uf ORDER BY total_difal DESC",
    )
    .bind(company_id)
    .bind(params.start_date)
    .bind(params.end_date)
    .fetch_all(&state.db)
    .await
    .map_err(|_| crate::ApiError::Internal)?;
    let values = rows
        .into_iter()
        .map(|row| {
            let uf = row.try_get::<String, _>("uf").unwrap_or_default();
            let difal = row
                .try_get::<Option<f64>, _>("total_difal")
                .ok()
                .flatten()
                .unwrap_or(0.);
            let count = row.try_get::<i64, _>("orders_count").unwrap_or_default();
            let revenue = row
                .try_get::<Option<f64>, _>("total_revenue")
                .ok()
                .flatten()
                .unwrap_or(0.);
            json!({
                "uf": uf.trim().to_uppercase(),
                "total_difal": (difal * 100.).round() / 100.,
                "orders_count": count,
                "total_revenue": (revenue * 100.).round() / 100.
            })
        })
        .collect();
    Ok(Json(values))
}
