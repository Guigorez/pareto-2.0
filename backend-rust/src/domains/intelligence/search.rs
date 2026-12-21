use axum::{
    extract::{Query, State},
    http::HeaderMap,
    routing::get,
    Json, Router,
};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use std::sync::Arc;

#[derive(Deserialize)]
struct SearchParams {
    q: String,
}

pub(super) fn router() -> Router<Arc<crate::AppState>> {
    Router::new()
        .route("/api/v1/search", get(search))
        .route("/api/v1/search/", get(search))
}

async fn search(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Query(params): Query<SearchParams>,
) -> Result<Json<Value>, crate::ApiError> {
    let company_id = crate::authorized_company(&headers, &state).await?;
    let query = params.q.trim();
    if query.chars().count() < 2 {
        return Err(crate::ApiError::BadRequest(
            "q must contain at least 2 characters".into(),
        ));
    }
    let terms: Vec<&str> = query.split_whitespace().collect();
    // Keep the Python search's entity ordering, per-entity five-row cap, AND
    // semantics across query terms, and tenant predicate on every query.
    // The five entity queries are independent, so run them concurrently.
    let (operations, containers, tasks, products, sales) = tokio::try_join!(
        search_entity(
            &state,
            company_id,
            &terms,
            "purchase_import_operation",
            &["name", "description", "status"],
            "operation",
        ),
        search_entity(
            &state,
            company_id,
            &terms,
            "purchase_order",
            &["name", "supplier"],
            "container",
        ),
        search_entity(
            &state,
            company_id,
            &terms,
            "tasks",
            &["title", "project"],
            "task",
        ),
        search_entity(
            &state,
            company_id,
            &terms,
            "product_profiles",
            &["display_name", "product_sku"],
            "product",
        ),
        search_entity(
            &state,
            company_id,
            &terms,
            "sales",
            &["marketplace_order_id", "channel"],
            "sale",
        ),
    )?;
    let mut results = Vec::new();
    results.extend(operations);
    results.extend(containers);
    results.extend(tasks);
    results.extend(products);
    results.extend(sales);
    Ok(Json(json!({"results":results})))
}

async fn search_entity(
    state: &crate::AppState,
    company_id: i64,
    terms: &[&str],
    table: &str,
    fields: &[&str],
    kind: &str,
) -> Result<Vec<Value>, crate::ApiError> {
    let mut predicates = Vec::new();
    for (term_index, _term) in terms.iter().enumerate() {
        let pattern_param = 2 + term_index * 2;
        let term_param = pattern_param + 1;
        let mut alternatives = Vec::new();
        for field in fields {
            alternatives.push(format!(
                "(unaccent(COALESCE({field}::text,'')) ILIKE unaccent(${pattern_param}) OR similarity(unaccent(COALESCE({field}::text,'')), unaccent(${term_param})) > 0.25)"
            ));
        }
        predicates.push(format!("({})", alternatives.join(" OR ")));
    }
    let sql = search_sql(table, kind, &predicates);
    let mut query = sqlx::query(&sql).bind(company_id);
    for term in terms {
        query = query.bind(format!("%{term}%")).bind(*term);
    }
    let rows = query
        .fetch_all(&state.db)
        .await
        .map_err(|_| crate::ApiError::Internal)?;
    let mut results = Vec::with_capacity(rows.len());
    for row in rows {
        let id: i64 = row.try_get("id").map_err(|_| crate::ApiError::Internal)?;
        let title: Option<String> = row
            .try_get("title")
            .map_err(|_| crate::ApiError::Internal)?;
        let aux: Option<String> = row.try_get("aux").map_err(|_| crate::ApiError::Internal)?;
        let result = match kind {
            "operation" => {
                json!({"id":format!("op_{id}"),"type":"operation","title":title,"subtitle":format!("Status: {}",aux.as_deref().unwrap_or("")),"url":format!("/purchases/planning?operationId={id}")})
            }
            "container" => {
                let operation_id: Option<i64> = row
                    .try_get("operation_id")
                    .map_err(|_| crate::ApiError::Internal)?;
                let url = operation_id
                    .map(|op| format!("/purchases/planning?operationId={op}&tab=containers"))
                    .unwrap_or_else(|| "/purchases".into());
                let supplier = aux
                    .as_deref()
                    .filter(|value| !value.is_empty())
                    .unwrap_or("N/A");
                json!({"id":format!("po_{id}"),"type":"container","title":title,"subtitle":format!("Fornecedor: {supplier}"),"url":url})
            }
            "task" => {
                let project = aux
                    .as_deref()
                    .filter(|value| !value.is_empty())
                    .unwrap_or("N/A");
                json!({"id":format!("task_{id}"),"type":"task","title":title,"subtitle":format!("Projeto: {project}"),"url":"/tasks"})
            }
            "product" => {
                json!({"id":format!("prod_{id}"),"type":"product","title":title,"subtitle":format!("SKU: {}",aux.as_deref().unwrap_or("")),"url":"/sales/products"})
            }
            _ => {
                let order: Option<String> = row
                    .try_get("order_ref")
                    .map_err(|_| crate::ApiError::Internal)?;
                let channel: Option<String> = row
                    .try_get("channel")
                    .map_err(|_| crate::ApiError::Internal)?;
                let total: Option<f64> = row
                    .try_get("total")
                    .map_err(|_| crate::ApiError::Internal)?;
                let subtitle = match total {
                    Some(v) if v != 0.0 => format!(
                        "Canal: {} - Total: R$ {:.2}",
                        channel.as_deref().unwrap_or(""),
                        v
                    ),
                    _ => format!("Canal: {}", channel.as_deref().unwrap_or("")),
                };
                json!({"id":format!("sale_{id}"),"type":"sale","title":format!("Pedido {}",order.unwrap_or_else(|| id.to_string())),"subtitle":subtitle,"url":"/sales"})
            }
        };
        results.push(result);
    }
    Ok(results)
}

fn search_sql(table: &str, kind: &str, predicates: &[String]) -> String {
    let (title, aux) = match kind {
        "operation" => ("name", "status"),
        "container" => ("name", "supplier"),
        "task" => ("title", "project"),
        "product" => (
            "COALESCE(NULLIF(display_name, ''), product_sku)",
            "product_sku",
        ),
        _ => (
            "COALESCE(NULLIF(marketplace_order_id, ''), erp_order_id::text)",
            "channel",
        ),
    };
    let extra = match kind {
        "container" => ", operation_id::bigint AS operation_id, NULL::text AS order_ref, NULL::text AS channel, NULL::float8 AS total",
        "sale" => ", NULL::bigint AS operation_id, COALESCE(NULLIF(marketplace_order_id, ''), erp_order_id::text) AS order_ref, channel, total_value::float8 AS total",
        _ => ", NULL::bigint AS operation_id, NULL::text AS order_ref, NULL::text AS channel, NULL::float8 AS total",
    };
    let predicate = if predicates.is_empty() {
        "TRUE".into()
    } else {
        predicates.join(" AND ")
    };
    format!("SELECT id::bigint AS id, {title}::text AS title, {aux}::text AS aux{extra} FROM {table} WHERE company_id=$1 AND {predicate} LIMIT 5")
}
