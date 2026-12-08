use axum::{
    extract::{Query, State},
    http::HeaderMap,
    routing::get,
    Json, Router,
};
use chrono::NaiveDate;
use serde::Deserialize;
use serde_json::{json, Value};
use std::sync::Arc;

pub(super) fn router() -> Router<Arc<crate::AppState>> {
    Router::new()
        .route("/api/v1/bot-query/sales/dashboard", get(sales_dashboard))
        .merge(marketing_reads::router())
        .merge(marketing_writes::router())
        .merge(core_and_cases::router())
        .merge(correios::router())
        .merge(inventory::router())
        .merge(luneta::router())
        .merge(marketing_extra::router())
        .merge(sales_margin::router())
        .merge(tasks::router())
}

mod core_and_cases;
mod correios;
mod inventory;
mod luneta;
mod marketing_extra;
mod marketing_workbook;
mod marketing_reads;
mod marketing_writes;
mod sales_margin;
mod tasks;

#[derive(Deserialize)]
struct DashboardQuery {
    start_date: NaiveDate,
    end_date: NaiveDate,
    product_search: Option<String>,
    channels: Option<String>,
    comparison: Option<String>,
    previous_start: Option<NaiveDate>,
    previous_end: Option<NaiveDate>,
    include_products: Option<bool>,
    include_goal: Option<bool>,
}

async fn sales_dashboard(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Query(query): Query<DashboardQuery>,
) -> Result<Json<Value>, crate::ApiError> {
    if query.comparison.as_deref().is_some_and(|value| {
        !["previous_period", "same_period_last_year", "custom"].contains(&value)
    }) {
        return Err(crate::ApiError::BadRequest(
            "comparison must be previous_period, same_period_last_year or custom".into(),
        ));
    }
    if query.include_goal.unwrap_or(false) {
        return Err(crate::ApiError::BadRequest(
            "include_goal is not supported by the migrated dashboard slice".into(),
        ));
    }
    if query.start_date > query.end_date || (query.end_date - query.start_date).num_days() >= 366 {
        return Err(crate::ApiError::BadRequest(
            "invalid period or period exceeds 366 days".into(),
        ));
    }
    let custom = query.comparison.as_deref() == Some("custom");
    if custom {
        if query
            .previous_start
            .zip(query.previous_end)
            .is_none_or(|(start, end)| start > end || (end - start).num_days() >= 366)
        {
            return Err(crate::ApiError::BadRequest(
                "provide a valid comparison period of at most 366 days".into(),
            ));
        }
    } else if query.previous_start.is_some() || query.previous_end.is_some() {
        return Err(crate::ApiError::BadRequest(
            "comparison dates require comparison=custom".into(),
        ));
    }
    let start_date = query.start_date;
    let end_date = query.end_date;
    let params = crate::DashboardParams {
        start_date: Some(query.start_date),
        end_date: Some(query.end_date),
        product_search: query.product_search,
        channel: None,
        channels: query.channels,
        include_products: query.include_products.unwrap_or(true),
        include_goal: false,
        include_previous: query.comparison.is_some(),
        include_month: false,
        previous_start: query.previous_start,
        previous_end: query.previous_end,
        comparison_type: query.comparison,
    };
    let company = crate::authorized_company_for_bot_query(&headers, &state, "GET").await?;
    let result = crate::dashboard_for_company(state.clone(), company, params).await?;
    let mut payload = serde_json::to_value(result.0).map_err(|_| crate::ApiError::Internal)?;
    if let Value::Object(ref mut object) = payload {
        object.insert("start_date".into(), json!(start_date));
        object.insert("end_date".into(), json!(end_date));
    }
    Ok(Json(payload))
}
