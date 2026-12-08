//! Cron trigger for rebuilding ADS safety profiles across active companies.

use axum::{
    extract::{Query, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    routing::post,
    Json, Router,
};
use chrono::{FixedOffset, Utc};
use serde::Deserialize;
use serde_json::json;
use std::sync::Arc;

use super::{active_companies, authorize};
use crate::{domains::intelligence::rebuild_ads_safety_profiles_for_cron, AppState};

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new().route("/api/v1/cron/ads/safety-profile/rebuild", post(rebuild))
}

#[derive(Deserialize)]
struct RebuildParams {
    window_days: Option<String>,
}

async fn rebuild(
    State(state): State<Arc<AppState>>,
    headers: axum::http::HeaderMap,
    Query(params): Query<RebuildParams>,
) -> Result<Response, Response> {
    authorize(&headers)?;
    let window_days = match params.window_days.as_deref() {
        None => 90,
        Some(value) => match value.trim().parse::<i32>() {
            Ok(value) => value,
            Err(_) => return Err((
                StatusCode::UNPROCESSABLE_ENTITY,
                Json(json!({"detail":[{
                    "type":"int_parsing",
                    "loc":["query","window_days"],
                    "msg":"Input should be a valid integer, unable to parse string as an integer",
                    "input":value,
                }]})),
            )
                .into_response()),
        },
    };
    if !(7..=365).contains(&window_days) {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({"detail":"window_days must be between 7 and 365"})),
        )
            .into_response());
    }

    tokio::spawn(async move {
        let companies = match active_companies(&state).await {
            Ok(companies) => companies,
            Err(_) => {
                tracing::error!(task = "ads_safety", "failed to select active companies");
                return;
            }
        };
        let end_date = Utc::now()
            .with_timezone(&FixedOffset::west_opt(3 * 3600).expect("UTC-03"))
            .date_naive();

        for company_id in companies {
            match rebuild_ads_safety_profiles_for_cron(
                &state,
                company_id,
                end_date,
                window_days,
                None,
                None,
            )
            .await
            {
                Ok(profiles) => tracing::info!(
                    task = "ads_safety",
                    company_id,
                    window_days,
                    profiles = profiles.len(),
                    "ADS safety profile rebuild completed"
                ),
                Err(_) => tracing::error!(
                    task = "ads_safety",
                    company_id,
                    window_days,
                    "ADS safety profile rebuild failed for company"
                ),
            }
        }
    });

    Ok(Json(json!({
        "status": "accepted",
        "message": "ADS safety profile rebuild started in background.",
        "window_days": window_days,
    }))
    .into_response())
}
