use axum::{
    extract::{Query, State},
    http::HeaderMap,
    routing::get,
    Json, Router,
};
use chrono::NaiveDate;
use serde::Deserialize;
use serde_json::Value;
use sqlx::Row;
use std::sync::Arc;

pub(super) fn router() -> Router<Arc<crate::AppState>> {
    Router::new()
        .route("/api/v1/ads/spend", get(list_spend))
        .merge(spend::router())
        .merge(safety_profile::router())
        .merge(snapshots::router())
        .merge(weekly::router())
        .merge(analytics::router())
        .merge(guidance::router())
        .merge(groups::router())
        .merge(shopee_preview::router())
        .merge(mercadolivre_import::router())
        .merge(tiktok_import::router())
}

pub(crate) mod analytics;
mod groups;
pub(crate) mod guidance;
mod mercadolivre_import;
pub(crate) mod safety_profile;
pub(crate) mod snapshots;
mod shopee_input;
mod shopee_preview;
pub(crate) mod spend;
mod tiktok_import;
pub(crate) mod weekly;

#[derive(Deserialize)]
struct SpendParams {
    start_date: Option<NaiveDate>,
    end_date: Option<NaiveDate>,
    product_sku: Option<String>,
    channel: Option<String>,
}

async fn list_spend(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Query(params): Query<SpendParams>,
) -> Result<Json<Value>, crate::ApiError> {
    let company_id = crate::authorized_company(&headers, &state).await?;
    let rows = sqlx::query(
        "SELECT jsonb_build_object('id',id,'ads_group_id',ads_group_id,'product_sku',product_sku,'channel',channel,'spend_date',spend_date,'budget',budget,'spent',spent,'orders_with_ads',orders_with_ads,'total_orders',total_orders,'marketplace',marketplace) AS item FROM ad_spend WHERE company_id=$1 AND ($2::date IS NULL OR spend_date >= $2) AND ($3::date IS NULL OR spend_date <= $3) AND ($4::text IS NULL OR btrim(product_sku)=$4) AND ($5::text IS NULL OR channel=$5) ORDER BY spend_date DESC, product_sku"
    ).bind(company_id).bind(params.start_date).bind(params.end_date).bind(params.product_sku.as_deref().map(str::trim).filter(|value| !value.is_empty())).bind(params.channel.as_deref().map(str::trim).filter(|value| !value.is_empty()).map(normalize_channel)).fetch_all(&state.db).await.map_err(|_| crate::ApiError::Internal)?;
    let mut result = Vec::with_capacity(rows.len());
    for row in rows {
        let item: Value = row.try_get("item").map_err(|_| crate::ApiError::Internal)?;
        result.push(item);
    }
    Ok(Json(Value::Array(result)))
}

fn normalize_channel(raw: &str) -> String {
    let clean = raw
        .trim()
        .to_uppercase()
        .replace(" ANIMO SHOP", "")
        .replace(" ANIMO FILIAL", "")
        .trim()
        .to_owned();
    if [
        "MERCADO LIVRE",
        "MERCADO_LIVRE",
        "MERCADO",
        "MERCADOLIVRE",
        "ML ADS",
        "MERCADO LIVRE ADS",
    ]
    .contains(&clean.as_str())
        || clean.starts_with("MERCADO LIVRE")
        || clean.starts_with("MERCADOLIVRE")
        || clean.starts_with("MERCADO_LIVRE")
    {
        return "ML".into();
    }
    if clean == "SITE NOVO ON" || clean == "SITE NOVOON" || clean == "TRAY" {
        return "SITE".into();
    }
    if clean.starts_with("TIKTOK") || clean.starts_with("TIK TOK") {
        return "TIKTOK".into();
    }
    if clean.starts_with("SHOPEE") {
        return "SHOPEE".into();
    }
    if clean.starts_with("MAGALU") || clean.starts_with("MAGAZINE") {
        return "MAGALU".into();
    }
    if clean.starts_with("AMAZON") {
        return "AMAZON".into();
    }
    clean
}
