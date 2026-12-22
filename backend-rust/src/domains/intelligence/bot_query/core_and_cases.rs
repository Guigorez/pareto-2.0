use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use chrono::{NaiveDate, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use sqlx::{postgres::PgRow, Postgres, Row, Transaction};
use std::{
    collections::{BTreeMap, HashMap, HashSet},
    sync::Arc,
};

use crate::AppState;

const MAX_LIST_ROWS: i64 = 100;
const MAX_INVENTORY_ROWS: i64 = 200;
const ACTIVE_CASE_STATUSES: &[&str] =
    &["OPEN", "IN_ANALYSIS", "ACTION_PROPOSED", "WAITING_EVIDENCE"];
const CASE_CATEGORIES: &[&str] = &[
    "IMPORT_DELAY",
    "STOCKOUT_RISK",
    "HIGH_REFUND_SURGE",
    "ADS_OVERSPEND",
];

mod mcp_http;

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .merge(mcp_http::routes())
        .route("/api/v1/bot-query/companies", get(companies))
        .route("/api/v1/bot-query", get(query))
        .route("/api/v1/bot-query/cases", get(list_cases).post(upsert_case))
        .route(
            "/api/v1/bot-query/cases/:case_id/resolve",
            post(resolve_case),
        )
}

fn fail(status: StatusCode, detail: impl Into<String>) -> Response {
    (status, Json(json!({"detail": detail.into()}))).into_response()
}

fn db<T>(result: Result<T, sqlx::Error>) -> Result<T, Response> {
    result.map_err(|error| {
        tracing::error!(%error, "bot-query core/cases database error");
        fail(StatusCode::INTERNAL_SERVER_ERROR, "internal server error")
    })
}

async fn require_company_header(headers: &HeaderMap) -> Result<(), Response> {
    if headers
        .get("x-company-slug")
        .and_then(|value| value.to_str().ok())
        .is_none_or(|value| value.trim().is_empty())
    {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "x-company-slug explícito é obrigatório.",
        ));
    }
    Ok(())
}

async fn authorize_identity(
    headers: &HeaderMap,
    state: &AppState,
    method: &str,
) -> Result<(String, bool, bool), Response> {
    let claims = crate::verified_claims(headers, state)
        .await
        .map_err(IntoResponse::into_response)?;
    let oauth = crate::is_oauth_token(&claims);
    if oauth {
        if !crate::oauth_client_allowed(&claims) {
            return Err(crate::ApiError::Unauthorized.into_response());
        }
        let scopes = match claims.scope.as_ref() {
            Some(Value::String(value)) => value
                .split_whitespace()
                .map(str::to_owned)
                .collect::<Vec<_>>(),
            Some(Value::Array(values)) => values
                .iter()
                .filter_map(Value::as_str)
                .map(str::to_owned)
                .collect(),
            _ => Vec::new(),
        };
        let needed = if matches!(method, "GET" | "HEAD" | "OPTIONS") {
            "pareto:read"
        } else {
            "pareto:write"
        };
        if !scopes.iter().any(|scope| scope == needed) {
            return Err(crate::ApiError::Forbidden.into_response());
        }
    }
    let user_id = crate::resolve_user_id(state, &claims.sub)
        .await
        .map_err(IntoResponse::into_response)?;
    let email: Option<String> = db(
        sqlx::query_scalar(r#"SELECT email FROM "user" WHERE id=$1"#)
            .bind(&user_id)
            .fetch_optional(&state.db)
            .await,
    )?;
    let is_superuser = matches!(
        email
            .as_deref()
            .map(str::trim)
            .map(str::to_ascii_lowercase)
            .as_deref(),
        Some("guilherme.andrade@animoshop.com.br" | "caio.nunes@animoshop.com.br")
    );
    Ok((user_id, oauth, is_superuser))
}

async fn authorize_company(
    headers: &HeaderMap,
    state: &AppState,
    method: &str,
) -> Result<(i64, String), Response> {
    require_company_header(headers).await?;
    let (user_id, oauth, is_superuser) = authorize_identity(headers, state, method).await?;
    let slug = headers
        .get("x-company-slug")
        .and_then(|v| v.to_str().ok())
        .map(str::trim)
        .filter(|s| !s.is_empty());
    if oauth && slug.is_none() {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "x-company-slug is required for OAuth tokens",
        ));
    }
    let row = if is_superuser {
        db(sqlx::query(
            "SELECT id FROM companies WHERE is_active=TRUE AND slug=$1 ORDER BY name,id LIMIT 1",
        )
        .bind(slug)
        .fetch_optional(&state.db)
        .await)?
    } else {
        db(sqlx::query(r#"SELECT c.id FROM companies c WHERE c.is_active=TRUE AND c.slug=$1 AND (EXISTS(SELECT 1 FROM user_companies uc WHERE uc.company_id=c.id AND uc.user_id=$2) OR EXISTS(SELECT 1 FROM team_companies tc JOIN team_members tm ON tm.team_id=tc.team_id WHERE tc.company_id=c.id AND tm.user_id=$2)) ORDER BY c.name,c.id LIMIT 1"#)
            .bind(slug).bind(&user_id).fetch_optional(&state.db).await)?
    };
    let Some(row) = row else {
        return Err(crate::ApiError::Forbidden.into_response());
    };
    Ok((i64::from(row.get::<i32, _>("id")), user_id))
}

async fn companies(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Value>, Response> {
    let (user_id, _is_oauth, is_superuser) = authorize_identity(&headers, &state, "GET").await?;
    let rows = if is_superuser {
        db(sqlx::query(
            "SELECT id,slug,name,trading_name FROM companies WHERE is_active=TRUE ORDER BY name",
        )
        .fetch_all(&state.db)
        .await)?
    } else {
        db(sqlx::query(r#"SELECT c.id,c.slug,c.name,c.trading_name FROM companies c WHERE c.is_active=TRUE AND (EXISTS(SELECT 1 FROM user_companies uc WHERE uc.company_id=c.id AND uc.user_id=$1) OR EXISTS(SELECT 1 FROM team_companies tc JOIN team_members tm ON tm.team_id=tc.team_id WHERE tc.company_id=c.id AND tm.user_id=$1)) ORDER BY c.name"#)
            .bind(&user_id).fetch_all(&state.db).await)?
    };
    let items: Vec<Value> = rows.iter().map(|row| json!({
        "id": row.get::<i32,_>("id"), "slug": row.get::<String,_>("slug"),
        "name": row.get::<String,_>("name"), "trading_name": row.get::<Option<String>,_>("trading_name")
    })).collect();
    Ok(Json(
        json!({"companies":items,"count":items.len(),"read_only":true}),
    ))
}

#[derive(Deserialize)]
struct QueryParams {
    start_date: NaiveDate,
    end_date: NaiveDate,
    channel: Option<String>,
    sku: Option<String>,
    inventory_limit: Option<i64>,
}

async fn query(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(params): Query<QueryParams>,
) -> Result<Json<Value>, Response> {
    let (company, _) = authorize_company(&headers, &state, "GET").await?;
    if params
        .channel
        .as_ref()
        .is_some_and(|v| v.chars().count() > 80)
        || params.sku.as_ref().is_some_and(|v| v.chars().count() > 120)
        || params
            .inventory_limit
            .is_some_and(|v| !(1..=MAX_INVENTORY_ROWS).contains(&v))
    {
        return Err(fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Invalid query parameter.",
        ));
    }
    if params.start_date > params.end_date
        || (params.end_date - params.start_date).num_days() >= 366
    {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "Período inválido ou superior a 366 dias.",
        ));
    }
    let channel_raw = params.channel.map(|s| s.trim().to_ascii_uppercase());
    if channel_raw.as_deref().is_some_and(str::is_empty) {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "channel não pode estar vazio.",
        ));
    }
    let sku = params.sku.map(|s| s.trim().to_owned());
    if sku.as_deref().is_some_and(str::is_empty) {
        return Err(fail(StatusCode::BAD_REQUEST, "sku não pode estar vazio."));
    }
    let channel = channel_raw.as_deref().map(normalize_marketplace);
    let limit = params.inventory_limit.unwrap_or(MAX_INVENTORY_ROWS);

    let inventory_rows = db(sqlx::query(
        "SELECT sku,product_name,quantity::float8 AS quantity,reserved::float8 AS reserved,synced_at FROM inventory WHERE company_id=$1 AND ($2::text IS NULL OR trim(sku)=$2) ORDER BY id LIMIT $3"
    ).bind(company).bind(sku.as_deref()).bind(limit+1).fetch_all(&state.db).await)?;
    let truncated = inventory_rows.len() as i64 > limit;
    let inventory_rows = inventory_rows
        .into_iter()
        .take(limit as usize)
        .collect::<Vec<_>>();
    let mapped_materials = if let Some(ref sku) = sku {
        db(sqlx::query_scalar::<_, i32>("SELECT DISTINCT material_id FROM inventory WHERE company_id=$1 AND trim(sku)=$2 ORDER BY material_id LIMIT 2")
            .bind(company).bind(sku).fetch_all(&state.db).await)?
    } else {
        vec![]
    };
    let sku_link = if sku.is_none() {
        "not_requested"
    } else if mapped_materials.len() == 1 {
        "linked"
    } else if mapped_materials.is_empty() {
        "missing_inventory_mapping"
    } else {
        "ambiguous_inventory_mapping"
    };
    let sales = if sku.is_none() {
        db(sqlx::query("SELECT COALESCE(sum(total_value),0)::float8 AS revenue,count(*)::bigint AS n,max(synced_at) AS updated FROM sales WHERE company_id=$1 AND issue_date BETWEEN $2 AND $3 AND ($4::text IS NULL OR upper(trim(channel))=$4) AND upper(trim(coalesce(status,''))) NOT LIKE '%CANCEL%' AND upper(trim(coalesce(status,''))) NOT LIKE '%REFUND%' AND upper(trim(coalesce(status,''))) NOT LIKE '%REEMBOLS%' AND upper(trim(coalesce(status,''))) NOT LIKE '%RETURN%' AND upper(trim(coalesce(status,''))) NOT LIKE '%DEVOLV%' AND upper(trim(coalesce(status,''))) NOT LIKE '%ESTORN%' AND upper(trim(coalesce(status,''))) NOT IN ('CANCELED','CANCELLED','CANCELADO','CANCELADA','RETURNED','DEVOLVIDO','DEVOLVIDA','ESTORNADO','ESTORNADA','NOTFOUND','TO_CONFIRM')")
            .bind(company).bind(params.start_date).bind(params.end_date).bind(channel.as_deref()).fetch_one(&state.db).await)?
    } else if mapped_materials.len() == 1 {
        db(sqlx::query("SELECT COALESCE(sum(si.quantity*si.price),0)::float8 AS revenue,count(DISTINCT s.id)::bigint AS n,max(s.synced_at) AS updated FROM sales s JOIN sale_items si ON si.sale_id=s.id AND si.company_id=s.company_id WHERE s.company_id=$1 AND s.issue_date BETWEEN $2 AND $3 AND ($4::text IS NULL OR upper(trim(s.channel))=$4) AND trim(si.code)=$5 AND upper(trim(coalesce(s.status,''))) NOT LIKE '%CANCEL%' AND upper(trim(coalesce(s.status,''))) NOT LIKE '%REFUND%' AND upper(trim(coalesce(s.status,''))) NOT LIKE '%REEMBOLS%' AND upper(trim(coalesce(s.status,''))) NOT LIKE '%RETURN%' AND upper(trim(coalesce(s.status,''))) NOT LIKE '%DEVOLV%' AND upper(trim(coalesce(s.status,''))) NOT LIKE '%ESTORN%' AND upper(trim(coalesce(s.status,''))) NOT IN ('CANCELED','CANCELLED','CANCELADO','CANCELADA','RETURNED','DEVOLVIDO','DEVOLVIDA','ESTORNADO','ESTORNADA','NOTFOUND','TO_CONFIRM')")
            .bind(company).bind(params.start_date).bind(params.end_date).bind(channel.as_deref()).bind(mapped_materials[0].to_string()).fetch_one(&state.db).await)?
    } else {
        sqlx::query("SELECT NULL::float8 AS revenue,0::bigint AS n,NULL::timestamp AS updated")
            .fetch_one(&state.db)
            .await
            .map_err(|_| fail(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?
    };
    let sales_revenue: Option<f64> = sales.try_get("revenue").ok();
    let sales_count: i64 = sales.try_get("n").unwrap_or(0);
    let sales_updated: Option<chrono::NaiveDateTime> = sales.try_get("updated").ok();
    let ads = db(sqlx::query("SELECT COALESCE(sum(spent),0)::float8 AS spend,COALESCE(sum(revenue),0)::float8 AS revenue,COALESCE(sum(orders_with_ads),0)::bigint AS orders,count(*)::bigint AS n,max(updated_at) AS updated FROM ad_spend WHERE company_id=$1 AND spend_date BETWEEN $2 AND $3 AND ($4::text IS NULL OR upper(trim(coalesce(marketplace,channel,'')))=$4) AND ($5::text IS NULL OR trim(product_sku)=$5)")
        .bind(company).bind(params.start_date).bind(params.end_date).bind(channel.as_deref()).bind(sku.as_deref()).fetch_one(&state.db).await)?;
    let spend: f64 = ads.try_get("spend").unwrap_or(0.);
    let ads_revenue: f64 = ads.try_get("revenue").unwrap_or(0.);
    let orders: i64 = ads.try_get("orders").unwrap_or(0);
    let spend_rows: i64 = ads.try_get("n").unwrap_or(0);
    let ads_updated: Option<chrono::NaiveDateTime> = ads.try_get("updated").ok();
    let pareto_revenue = pareto_ads_revenue(
        &state,
        company,
        params.start_date,
        params.end_date,
        channel.as_deref(),
        sku.as_deref(),
    )
    .await?;
    let inventory_json:Vec<Value> = inventory_rows.iter().map(|row| json!({"sku":row.get::<Option<String>,_>("sku").unwrap_or_default().trim(),"product_name":row.get::<String,_>("product_name"),"quantity":row.get::<f64,_>("quantity"),"reserved":row.get::<f64,_>("reserved"),"synced_at":row.get::<Option<chrono::NaiveDateTime>,_>("synced_at")})).collect();
    let inventory_status = if sku.is_some() && mapped_materials.len() != 1 {
        "unavailable"
    } else if truncated {
        "truncated"
    } else if inventory_json.is_empty() {
        "unknown"
    } else {
        "available"
    };
    let tacos = sales_revenue
        .filter(|v| *v > 0.)
        .map(|v| round2(spend / v * 100.));
    Ok(Json(json!({
        "company_id":company,"period":{"start":params.start_date,"end":params.end_date,"inclusive":true},"channel":channel_raw.unwrap_or_else(||"all_channels".into()),"sku":sku,
        "ads":{"source":"ad_spend","spend":round2(spend),"attributed_revenue":round2(ads_revenue),"platform_attributed_revenue":round2(ads_revenue),"pareto_attributed_revenue":pareto_revenue,"orders_with_ads":orders,"spend_rows":spend_rows,"acos_percent":(ads_revenue>0.).then(||round2(spend/ads_revenue*100.)),"platform_acos_percent":(ads_revenue>0.).then(||round2(spend/ads_revenue*100.)),"pareto_acos_percent":(pareto_revenue>0.).then(||round2(spend/pareto_revenue*100.)),"last_updated_at":ads_updated,"acos_basis":"AdSpend.spent / AdSpend.revenue * 100 (platform GMV; None when denominator is zero).","status":if spend_rows>0 {"available"} else {"empty"}},
        "sales":{"source":if sku.is_some(){"sale_items"}else{"sales.total_value"},"revenue":sales_revenue.map(round2),"valid_order_count":sales_count,"revenue_basis":if sku.is_some(){"SUM(SaleItem.quantity * SaleItem.price) for exact mapped material_id; item revenue excludes order freight; valid statuses only"}else{"SUM(Sale.total_value); valid statuses only; stored order total; freight treatment can vary by source"},"tacos_percent":tacos,"last_updated_at":sales_updated,"tacos_basis":"AdSpend.spent / sales revenue * 100","sku_item_revenue":if sku.is_some(){sales_revenue.map(round2)}else{None},"sku_link_status":sku_link,"status":if sku.is_some() && mapped_materials.len()!=1 {"unavailable"} else if sales_count>0 {"available"} else {"empty"}},
        "inventory":{"source":"inventory","status":inventory_status,"truncated":truncated,"sku_link_status":sku_link,"scope":"current synchronized snapshot; independent of period and channel","rows":inventory_json},"read_only":true
    })))
}

fn normalize_marketplace(value: &str) -> String {
    let clean = value
        .trim()
        .to_ascii_uppercase()
        .replace(" ANIMO SHOP", "")
        .replace(" ANIMO FILIAL", "");
    if clean.starts_with("MERCADO LIVRE")
        || clean.starts_with("MERCADOLIVRE")
        || clean.starts_with("MERCADO_LIVRE")
    {
        "ML".into()
    } else if clean.starts_with("SHOPEE") {
        "SHOPEE".into()
    } else if clean.starts_with("MAGALU") || clean.starts_with("MAGAZINE") {
        "MAGALU".into()
    } else if clean.starts_with("TIKTOK") || clean.starts_with("TIK TOK") {
        "TIKTOK".into()
    } else {
        match clean.as_str() {
            "AMAZON.COM.BR" | "AMAZON BRASIL" => "AMAZON".into(),
            _ => clean,
        }
    }
}
async fn pareto_ads_revenue(
    state: &AppState,
    company: i64,
    start: NaiveDate,
    end: NaiveDate,
    channel: Option<&str>,
    sku_filter: Option<&str>,
) -> Result<f64, Response> {
    let spends = db(sqlx::query("SELECT trim(product_sku) AS sku,spend_date,COALESCE(NULLIF(trim(marketplace),''),NULLIF(trim(channel),''),'GLOBAL') AS marketplace,coalesce(orders_with_ads,0)::bigint AS orders_with_ads,coalesce(items_sold,0)::bigint AS items_sold,coalesce(revenue,0)::float8 AS revenue FROM ad_spend WHERE company_id=$1 AND spend_date BETWEEN $2 AND $3 AND (coalesce(revenue,0)>0 OR coalesce(items_sold,0)>0 OR coalesce(orders_with_ads,0)>0) AND ($4::text IS NULL OR upper(trim(coalesce(marketplace,channel,'')))=$4) AND ($5::text IS NULL OR trim(product_sku)=$5)")
        .bind(company).bind(start).bind(end).bind(channel).bind(sku_filter).fetch_all(&state.db).await)?;
    if spends.is_empty() {
        return Ok(0.0);
    }
    let mut spend_groups: BTreeMap<(String, String), BTreeMap<NaiveDate, (i64, i64, f64)>> =
        BTreeMap::new();
    let mut skus = HashSet::new();
    for row in &spends {
        let sku: String = row.get("sku");
        let date: NaiveDate = row.get("spend_date");
        let raw_mkt: String = row.get("marketplace");
        let market = normalize_marketplace(&raw_mkt);
        let orders_count: i64 = row.get("orders_with_ads");
        let items_count: i64 = row.get("items_sold");
        let reported_rev: f64 = row.get("revenue");
        let entry = spend_groups
            .entry((sku.clone(), market))
            .or_default()
            .entry(date)
            .or_default();
        entry.0 += orders_count;
        entry.1 += items_count;
        entry.2 += reported_rev;
        skus.insert(sku);
    }
    let mappings=db(sqlx::query("SELECT trim(sku) AS sku,material_id FROM inventory WHERE company_id=$1 AND trim(sku)=ANY($2)")
        .bind(company).bind(skus.iter().cloned().collect::<Vec<_>>()).fetch_all(&state.db).await)?;
    let mut material_to_sku = HashMap::<String, String>::new();
    let mut codes = skus.clone();
    for row in mappings {
        let code = row.get::<i32, _>("material_id").to_string();
        let product: String = row.get("sku");
        material_to_sku.insert(code.clone(), product);
        codes.insert(code);
    }
    let sales=db(sqlx::query("SELECT id,issue_date,upper(trim(channel)) AS channel,total_value::float8 AS total_value FROM sales WHERE company_id=$1 AND issue_date BETWEEN $2 AND $3 AND upper(trim(coalesce(status,''))) NOT IN ('CANCELED','CANCELLED','CANCELADO','CANCELADA','REFUNDED','REFUND','RETURNED','RETURN','DEVOLVIDO','DEVOLVIDA','REEMBOLSADO','REEMBOLSADA','ESTORNADO','ESTORNADA','NOTFOUND','TO_CONFIRM') AND upper(trim(coalesce(status,''))) NOT LIKE '%CANCEL%' AND upper(trim(coalesce(status,''))) NOT LIKE '%REFUND%' AND upper(trim(coalesce(status,''))) NOT LIKE '%RETURN%' AND upper(trim(coalesce(status,''))) NOT LIKE '%DEVOL%' AND upper(trim(coalesce(status,''))) NOT LIKE '%REEMB%' AND upper(trim(coalesce(status,''))) NOT LIKE '%ESTORN%'")
        .bind(company).bind(start).bind(end).fetch_all(&state.db).await)?;
    let sale_map: HashMap<i32, (NaiveDate, String, f64)> = sales
        .iter()
        .map(|row| {
            (
                row.get("id"),
                (
                    row.get("issue_date"),
                    normalize_marketplace(&row.get::<String, _>("channel")),
                    row.get("total_value"),
                ),
            )
        })
        .collect();
    let sale_ids = sale_map.keys().copied().collect::<Vec<_>>();
    let item_rows = if sale_ids.is_empty() {
        Vec::new()
    } else {
        db(sqlx::query("SELECT sale_id,trim(code) AS code,quantity::float8 AS quantity,price::float8 AS price FROM sale_items WHERE company_id=$1 AND sale_id=ANY($2)")
            .bind(company).bind(sale_ids).fetch_all(&state.db).await)?
    };
    let mut totals = HashMap::<i32, f64>::new();
    for row in &item_rows {
        let id: i32 = row.get("sale_id");
        *totals.entry(id).or_default() +=
            row.get::<f64, _>("quantity") * row.get::<f64, _>("price");
    }
    let mut valid_orders = HashMap::<(String, String, NaiveDate), HashSet<i32>>::new();
    let mut valid_items = HashMap::<(String, String, NaiveDate), i64>::new();
    let mut valid_revenue = HashMap::<(String, String, NaiveDate), f64>::new();
    for row in item_rows {
        let sale_id: i32 = row.get("sale_id");
        let code: String = row.get("code");
        let Some(sku) = (if skus.contains(&code) {
            Some(code.clone())
        } else {
            material_to_sku.get(&code).cloned()
        }) else {
            continue;
        };
        if !codes.contains(&code) {
            continue;
        }
        let Some((date, market, total)) = sale_map.get(&sale_id) else {
            continue;
        };
        let qty = row.get::<f64, _>("quantity");
        let qty_eff = if qty == 0.0 { 1.0 } else { qty };
        let raw = qty_eff * row.get::<f64, _>("price");
        let item_total = totals.get(&sale_id).copied().unwrap_or_default();
        let allocated = if item_total > 0.0 && *total > 0.0 {
            *total * (raw / item_total)
        } else {
            raw
        };
        let key = (sku, market.clone(), *date);
        valid_orders.entry(key.clone()).or_default().insert(sale_id);
        *valid_items.entry(key.clone()).or_default() += qty_eff as i64;
        *valid_revenue.entry(key).or_default() += allocated;
    }
    let mut total = 0.0;
    for ((sku, market), ads_by_date) in spend_groups {
        let mut dates = ads_by_date.keys().copied().collect::<HashSet<_>>();
        for ((sale_sku, sale_market, date), _) in &valid_orders {
            if sale_sku == &sku && sale_market == &market {
                dates.insert(*date);
            }
        }
        let mut reported_total = 0.0;
        let mut fallback_value = 0.0;
        let mut fallback_revenue = 0.0;
        let mut fallback_orders = 0i64;
        let mut fallback_ads = 0i64;
        let mut fallback_matched = 0i64;
        for date in dates {
            let key = (sku.clone(), market.clone(), date);
            let rev = valid_revenue.get(&key).copied().unwrap_or_default();
            let order_count = valid_orders.get(&key).map_or(0, |ids| ids.len() as i64);
            let item_count = valid_items.get(&key).copied().unwrap_or_default();
            let (ads_orders, ads_items, reported_rev) =
                ads_by_date.get(&date).copied().unwrap_or_default();
            if reported_rev > 0.0 {
                reported_total += reported_rev;
                continue;
            }
            if rev > 0.0 && ads_items > 0 && item_count > 0 {
                fallback_value += rev * (ads_items.min(item_count) as f64 / item_count as f64);
            } else if rev > 0.0 && ads_orders > 0 && order_count > 0 {
                fallback_value += rev * (ads_orders.min(order_count) as f64 / order_count as f64);
            }
            fallback_revenue += rev;
            fallback_orders += order_count;
            fallback_ads += ads_orders;
            if rev > 0.0 && order_count > 0 && ads_orders > 0 {
                fallback_matched += ads_orders.min(order_count);
            }
        }
        let effective = fallback_ads.min(fallback_orders);
        let fallback_final = if effective > fallback_matched
            && fallback_orders > fallback_matched
            && fallback_revenue > fallback_value
        {
            fallback_value
                + (fallback_revenue - fallback_value)
                    * ((effective - fallback_matched) as f64
                        / (fallback_orders - fallback_matched) as f64)
        } else {
            fallback_value
        };
        total += round2(reported_total + fallback_final);
    }
    Ok(round2(total))
}
fn round2(value: f64) -> f64 {
    (value * 100.0).round() / 100.0
}
fn encode_hex(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let mut output = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        output.push(HEX[(byte >> 4) as usize] as char);
        output.push(HEX[(byte & 15) as usize] as char);
    }
    output
}

#[derive(Deserialize)]
struct CasesQuery {
    status: Option<String>,
    category: Option<String>,
    limit: Option<i64>,
}
async fn list_cases(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<CasesQuery>,
) -> Result<Json<Value>, Response> {
    let (company, _) = authorize_company(&headers, &state, "GET").await?;
    if q.status.as_ref().is_some_and(|v| v.chars().count() > 32)
        || q.category.as_ref().is_some_and(|v| v.chars().count() > 64)
        || q.limit.is_some_and(|v| !(1..=MAX_LIST_ROWS).contains(&v))
    {
        return Err(fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Invalid query parameter.",
        ));
    }
    let limit = q.limit.unwrap_or(50);
    let rows=db(sqlx::query("SELECT id,case_id,company_id,category,cause_identifier,title,description,severity,status,affected_entities,assignee_user_id,assignee_user_name,task_id,last_processed_version,resolution_evidence,resolved_at,resolved_by,created_at,updated_at FROM operational_cases WHERE company_id=$1 AND ($2::text IS NULL OR status=$2) AND ($3::text IS NULL OR category=$3) ORDER BY created_at DESC LIMIT $4")
      .bind(company).bind(q.status.map(|s|s.trim().to_uppercase())).bind(q.category.map(|s|s.trim().to_uppercase())).bind(limit).fetch_all(&state.db).await)?;
    let cases: Vec<Value> = rows.iter().map(case_json).collect();
    Ok(Json(
        json!({"company_id":company,"count":cases.len(),"cases":cases,"read_only":true}),
    ))
}
fn case_json(row: &PgRow) -> Value {
    json!({"id":row.get::<i32,_>("id"),"case_id":row.get::<String,_>("case_id"),"company_id":row.get::<i32,_>("company_id"),"category":row.get::<String,_>("category"),"cause_identifier":row.get::<String,_>("cause_identifier"),"title":row.get::<String,_>("title"),"description":row.get::<String,_>("description"),"severity":row.get::<String,_>("severity"),"status":row.get::<String,_>("status"),"affected_entities":row.get::<Value,_>("affected_entities"),"assignee_user_id":row.get::<Option<String>,_>("assignee_user_id"),"assignee_user_name":row.get::<Option<String>,_>("assignee_user_name"),"task_id":row.get::<Option<i32>,_>("task_id"),"last_processed_version":row.get::<i32,_>("last_processed_version"),"resolution_evidence":row.get::<Option<String>,_>("resolution_evidence"),"resolved_at":row.get::<Option<chrono::NaiveDateTime>,_>("resolved_at"),"resolved_by":row.get::<Option<String>,_>("resolved_by"),"created_at":row.get::<chrono::NaiveDateTime,_>("created_at"),"updated_at":row.get::<chrono::NaiveDateTime,_>("updated_at")})
}

async fn submit_task_for_review(
    tx: &mut Transaction<'_, Postgres>,
    company: i64,
    task_id: i32,
    actor: &str,
) -> Result<String, Response> {
    let task = db(
        sqlx::query("SELECT * FROM tasks WHERE id=$1 AND company_id=$2 FOR UPDATE")
            .bind(task_id)
            .bind(company)
            .fetch_optional(&mut **tx)
            .await,
    )?
    .ok_or_else(|| fail(StatusCode::INTERNAL_SERVER_ERROR, "case task not found"))?;
    let approval: String = task
        .try_get("approval_state")
        .unwrap_or_else(|_| "not_required".into());
    if matches!(approval.as_str(), "pending" | "approved") {
        return Ok(approval);
    }
    let version: i32 = task.try_get("version").unwrap_or(1);
    let next_version = version + 1;
    let tags: Option<String> = task.try_get("tags").ok();
    let assignees: Option<String> = task.try_get("assignees").ok();
    let subtasks: Option<String> = task.try_get("subtasks").ok();
    let parse = |value: Option<String>| {
        value
            .and_then(|raw| serde_json::from_str::<Value>(&raw).ok())
            .unwrap_or_else(|| json!([]))
    };
    let snapshot = json!({
        "task_id":task_id,"title":task.try_get::<String,_>("title").unwrap_or_default(),
        "description":task.try_get::<Option<String>,_>("description").ok().flatten(),
        "status":task.try_get::<String,_>("status").unwrap_or_default(),"priority":task.try_get::<String,_>("priority").unwrap_or_default(),
        "start_date":task.try_get::<Option<NaiveDate>,_>("start_date").ok().flatten(),"due_date":task.try_get::<Option<NaiveDate>,_>("due_date").ok().flatten(),
        "project":task.try_get::<Option<String>,_>("project").ok().flatten(),"visibility_scope":task.try_get::<String,_>("visibility_scope").unwrap_or_else(|_|"general".into()),
        "owner_id":task.try_get::<Option<String>,_>("owner_id").ok().flatten(),"team_id":task.try_get::<Option<String>,_>("team_id").ok().flatten(),
        "responsibility_id":task.try_get::<Option<i32>,_>("responsibility_id").ok().flatten(),"tags":parse(tags),"assignees":parse(assignees),"subtasks":parse(subtasks)
    });
    db(sqlx::query("UPDATE tasks SET approval_state='pending',approval_requested_by=$1,approval_requested_at=now(),approval_decided_by=NULL,approval_decided_at=NULL,approval_reason=NULL,version=$2,updated_at=now() WHERE id=$3 AND company_id=$4")
        .bind(actor).bind(next_version).bind(task_id).bind(company).execute(&mut **tx).await)?;
    let request_id: i32 = db(sqlx::query_scalar("INSERT INTO task_approval_requests(company_id,task_id,submitted_task_version,state,requested_by,requested_at,snapshot,created_at,updated_at) VALUES($1,$2,$3,'pending',$4,now(),$5,now(),now()) RETURNING id")
        .bind(company).bind(task_id).bind(next_version).bind(actor).bind(snapshot.to_string()).fetch_one(&mut **tx).await)?;
    db(sqlx::query("INSERT INTO task_activity(company_id,task_id,actor_id,event_type,source_client,payload,created_at) VALUES($1,$2,$3,'task_review_requested','mcp',$4,now())")
        .bind(company).bind(task_id).bind(actor).bind(json!({"request_id":request_id,"task_version":next_version}).to_string()).execute(&mut **tx).await)?;
    let title: String = task.try_get("title").unwrap_or_default();
    db(sqlx::query("INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,source_client,created_at) VALUES(now(),$1,'agent',$2,'task.review_requested','task',$3,$4,'success',$5,'mcp',now())")
        .bind(company).bind(actor).bind(task_id.to_string()).bind(title).bind(json!({"approval_state":"pending"})).execute(&mut **tx).await)?;
    Ok("pending".into())
}

#[derive(Deserialize)]
struct UpsertCase {
    category: String,
    cause_identifier: String,
    title: String,
    description: String,
    severity: Option<String>,
    status: Option<String>,
    affected_skus: Option<Vec<String>>,
    submit_task_for_approval: Option<bool>,
}
async fn upsert_case(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(p): Json<UpsertCase>,
) -> Result<(StatusCode, Json<Value>), Response> {
    let (company, actor) = authorize_company(&headers, &state, "POST").await?;
    if p.category.chars().count() > 64
        || p.cause_identifier.chars().count() > 128
        || p.title.chars().count() > 255
        || p.description.chars().count() > 5000
        || p.severity.as_ref().is_some_and(|v| v.chars().count() > 32)
        || p.status.as_ref().is_some_and(|v| v.chars().count() > 32)
        || p.affected_skus.as_ref().is_some_and(|v| v.len() > 100)
        || p.category.is_empty()
        || p.cause_identifier.is_empty()
        || p.title.is_empty()
        || p.description.is_empty()
    {
        return Err(fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Invalid case payload.",
        ));
    }
    let category = p.category.trim().to_uppercase();
    let severity = p
        .severity
        .unwrap_or_else(|| "MEDIUM".into())
        .trim()
        .to_uppercase();
    let status = p
        .status
        .unwrap_or_else(|| "OPEN".into())
        .trim()
        .to_uppercase();
    if !CASE_CATEGORIES.contains(&category.as_str()) {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            format!(
                "Categoria inválida: {}. Permitidas: {:?}",
                p.category, CASE_CATEGORIES
            ),
        ));
    }
    if !["LOW", "MEDIUM", "HIGH", "CRITICAL"].contains(&severity.as_str()) {
        return Err(fail(StatusCode::BAD_REQUEST, "Invalid severity"));
    }
    if !ACTIVE_CASE_STATUSES.contains(&status.as_str()) {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "Invalid status for open/update",
        ));
    }
    let cause = p.cause_identifier.trim();
    let title = p.title.trim();
    let desc = p.description.trim();
    if cause.is_empty() || title.is_empty() || desc.is_empty() {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "cause_identifier, title e description são obrigatórios.",
        ));
    }
    let digest = encode_hex(&Sha256::digest(
        format!("{company}:{category}:{cause}").as_bytes(),
    ));
    let skus = p
        .affected_skus
        .unwrap_or_default()
        .into_iter()
        .map(|s| s.trim().to_owned())
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>();
    let mut tx = db(state.db.begin().await)?;
    let existing=db(sqlx::query("SELECT * FROM operational_cases WHERE company_id=$1 AND deduplication_hash=$2 AND status=ANY($3) ORDER BY id LIMIT 1 FOR UPDATE")
        .bind(company).bind(&digest).bind(ACTIVE_CASE_STATUSES).fetch_optional(&mut *tx).await)?;
    let (action, case, task_id, mut approval_state) = if let Some(row) = existing {
        let mut entities: Value = row.try_get("affected_entities").unwrap_or(json!([]));
        let arr = entities
            .as_array_mut()
            .ok_or_else(|| fail(StatusCode::INTERNAL_SERVER_ERROR, "invalid case entities"))?;
        for sku in &skus {
            if !arr
                .iter()
                .any(|v| v.get("entity_id").and_then(Value::as_str) == Some(sku))
            {
                arr.push(json!({"entity_type":"sku","entity_id":sku,"canonical_sku":sku,"impact_description":format!("Entidade afetada em {title}")}));
            }
        }
        let desc_new = format!(
            "{}\n[Atualização MCP {}]: {}",
            row.get::<String, _>("description"),
            Utc::now().format("%d/%m/%Y %H:%M"),
            desc
        );
        let updated=db(sqlx::query("UPDATE operational_cases SET last_processed_version=last_processed_version+1,severity=$1,status=$2,description=$3,affected_entities=$4,updated_at=now() WHERE id=$5 RETURNING *")
          .bind(&severity).bind(&status).bind(desc_new).bind(entities).bind(row.get::<i32,_>("id")).fetch_one(&mut *tx).await)?;
        let task_id: Option<i32> = updated.get("task_id");
        if let Some(tid) = task_id {
            db(sqlx::query("UPDATE tasks SET description=COALESCE(description,'') || $1,priority=$2,version=version+1,updated_at=now() WHERE id=$3 AND company_id=$4")
            .bind(format!("\n[Atualização MCP {}]: {}",Utc::now().format("%d/%m/%Y %H:%M"),desc)).bind(if ["HIGH","CRITICAL"].contains(&severity.as_str()){"urgent"}else{"high"}).bind(tid).bind(company).execute(&mut *tx).await)?;
        }
        ("updated", updated, task_id, None::<String>)
    } else {
        let prior: i64 = db(sqlx::query_scalar(
            "SELECT count(*) FROM operational_cases WHERE company_id=$1 AND deduplication_hash=$2",
        )
        .bind(company)
        .bind(&digest)
        .fetch_one(&mut *tx)
        .await)?;
        let case_id = format!(
            "case:{}:{}:{}{}",
            company,
            category.to_lowercase(),
            &digest[..10],
            if prior > 0 {
                format!("-{}", prior + 1)
            } else {
                String::new()
            }
        );
        let entities:Vec<Value>=skus.iter().map(|sku|json!({"entity_type":"sku","entity_id":sku,"canonical_sku":sku,"impact_description":format!("Entidade afetada em {title}")})).collect();
        let task_title = format!("[Caso Operacional] {title}");
        let task_desc=format!("Caso Operacional: {case_id}\n\n{desc}\n\nRegra de Encerramento: A resolução deste caso exige registro de evidência factual comprobatória.");
        let task=db(sqlx::query("INSERT INTO tasks(company_id,title,description,status,priority,approval_state,visibility_scope,tags,assignees,subtasks,requires_evidence,version,created_at,updated_at) VALUES($1,$2,$3,'todo',$4,'not_required','general','[]','[]','[]',TRUE,1,now(),now()) RETURNING id,approval_state")
            .bind(company).bind(&task_title).bind(task_desc).bind(if ["HIGH","CRITICAL"].contains(&severity.as_str()){"urgent"}else{"high"}).fetch_one(&mut *tx).await)?;
        let tid: i32 = task.get("id");
        let state: Option<String> = task.try_get("approval_state").ok();
        let row=db(sqlx::query("INSERT INTO operational_cases(case_id,company_id,deduplication_hash,cause_identifier,category,title,description,severity,status,affected_entities,task_id,last_processed_version,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,1,now(),now()) RETURNING *")
           .bind(&case_id).bind(company).bind(&digest).bind(cause).bind(&category).bind(title).bind(desc).bind(&severity).bind(&status).bind(json!(entities)).bind(tid).fetch_one(&mut *tx).await)?;
        ("created", row, Some(tid), state)
    };
    if approval_state.is_none() {
        if let Some(task_id) = task_id {
            approval_state = db(sqlx::query_scalar::<_, String>(
                "SELECT approval_state FROM tasks WHERE id=$1 AND company_id=$2",
            )
            .bind(task_id)
            .bind(company)
            .fetch_one(&mut *tx)
            .await)
            .ok();
        }
    }
    let should_submit = p.submit_task_for_approval.unwrap_or(false) || status == "ACTION_PROPOSED";
    if should_submit {
        if let Some(task_id) = task_id {
            approval_state = Some(submit_task_for_review(&mut tx, company, task_id, &actor).await?);
        }
    }
    let audit_changes = json!({"action":action,"category":case.get::<String,_>("category"),"severity":case.get::<String,_>("severity"),"status":case.get::<String,_>("status"),"task_id":task_id,"approval_state":approval_state});
    db(sqlx::query("INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,source_client,request_id,created_at) VALUES(now(),$1,'agent',$2,'mcp.case.upserted','operational_case',$3,$4,'success',$5,'mcp',$6,now())")
      .bind(company).bind(actor).bind(case.get::<String,_>("case_id")).bind(case.get::<String,_>("title")).bind(audit_changes).bind(headers.get("x-request-id").and_then(|v|v.to_str().ok())).execute(&mut *tx).await)?;
    tx.commit()
        .await
        .map_err(|_| fail(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;
    let response = json!({"company_id":company,"action":action,"case":case_json(&case),"task_id":task_id,"approval_state":approval_state,"read_only":false});
    Ok((StatusCode::CREATED, Json(response)))
}

#[derive(Deserialize)]
struct ResolveCase {
    resolution_evidence: String,
}
async fn resolve_case(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(case_id): Path<String>,
    Json(p): Json<ResolveCase>,
) -> Result<Json<Value>, Response> {
    let (company, actor) = authorize_company(&headers, &state, "POST").await?;
    if p.resolution_evidence.chars().count() < 5 || p.resolution_evidence.chars().count() > 5000 {
        return Err(fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Invalid resolution evidence.",
        ));
    }
    let evidence = p.resolution_evidence.trim();
    if evidence.len() < 5 {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "Evidência de resolução insuficiente. Detalhe as ações tomadas.",
        ));
    }
    let mut tx = db(state.db.begin().await)?;
    let row = db(sqlx::query(
        "SELECT * FROM operational_cases WHERE company_id=$1 AND case_id=$2 FOR UPDATE",
    )
    .bind(company)
    .bind(&case_id)
    .fetch_optional(&mut *tx)
    .await)?;
    let Some(row) = row else {
        return Err(fail(
            StatusCode::NOT_FOUND,
            format!("Caso {case_id} não encontrado para a empresa {company}."),
        ));
    };
    if let Some(task) = row.get::<Option<i32>, _>("task_id") {
        let pending:bool=db(sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM tasks WHERE id=$1 AND company_id=$2 AND approval_state='pending')").bind(task).bind(company).fetch_one(&mut *tx).await)?;
        if pending {
            return Err(fail(StatusCode::CONFLICT,"O caso possui uma proposta aguardando aprovação humana e não pode ser encerrado antes da decisão."));
        }
    }
    db(sqlx::query("INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,source_client,request_id,created_at) VALUES(now(),$1,'agent',$2,'mcp.case.resolved','operational_case',$3,$4,'success',$5,'mcp',$6,now())")
      .bind(company).bind(&actor).bind(&case_id).bind(row.get::<String,_>("title")).bind(json!({"resolution_evidence":evidence})).bind(headers.get("x-request-id").and_then(|v|v.to_str().ok())).execute(&mut *tx).await)?;
    let updated=db(sqlx::query("UPDATE operational_cases SET status='RESOLVED',resolved_at=now(),resolved_by=$1,resolution_evidence=$2,updated_at=now() WHERE id=$3 RETURNING *").bind(&actor).bind(evidence).bind(row.get::<i32,_>("id")).fetch_one(&mut *tx).await)?;
    if let Some(task_id) = row.get::<Option<i32>, _>("task_id") {
        db(sqlx::query("UPDATE tasks SET status='done',completed_at=now(),evidence_text=$1,evidence_registered_by=$2,evidence_registered_at=now(),version=version+1,updated_at=now() WHERE id=$3 AND company_id=$4")
            .bind(evidence).bind(&actor).bind(task_id).bind(company).execute(&mut *tx).await)?;
    }
    tx.commit()
        .await
        .map_err(|_| fail(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;
    Ok(Json(
        json!({"company_id":company,"case":case_json(&updated),"read_only":false}),
    ))
}
