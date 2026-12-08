use axum::{
    extract::{Query, State},
    http::HeaderMap,
    response::{IntoResponse, Response},
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};
use std::sync::Arc;

#[derive(Deserialize)]
pub(super) struct AuditParams {
    #[serde(default = "default_lookback")]
    lookback_days: i32,
}

fn default_lookback() -> i32 {
    90
}

pub(super) async fn run_shadow_accuracy_audit(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Query(params): Query<AuditParams>,
) -> Result<Json<Value>, Response> {
    if !(7..=365).contains(&params.lookback_days) {
        return Err((
            axum::http::StatusCode::UNPROCESSABLE_ENTITY,
            Json(json!({"detail":[{"loc":["query","lookback_days"],"msg":"Input should be greater than or equal to 7 and less than or equal to 365","type":"greater_than_equal"}]})),
        )
            .into_response());
    }

    super::shadow_accuracy::evaluate(&state, &headers, params.lookback_days)
        .await
        .map(Json)
}
