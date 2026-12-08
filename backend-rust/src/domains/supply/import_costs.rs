//! Shared import-cost assumptions exposed by the Python purchase router.
//!
//! `purchase_import_cost` has no company column: reads and writes address the
//! shared catalog. Writes still require the active company's
//! `procurement.taxes_manage` capability and are audited against that company.

use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, put},
    Json, Router,
};
use serde_json::{json, Map, Value};
use sqlx::Row;
use std::sync::Arc;

use crate::AppState;

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/purchase/costs", get(list_costs))
        .route("/api/v1/purchase/costs/:cost_id", put(update_cost))
}

async fn list_costs(State(state): State<Arc<AppState>>, headers: HeaderMap) -> Response {
    if headers.get(axum::http::header::AUTHORIZATION).is_none() {
        return unauthenticated();
    }
    let company_id = match super::ctx(&headers, &state).await {
        Ok(company_id) => company_id,
        Err(error) => return error,
    };
    let _active_company = company_id;
    let rows = match sqlx::query(
        "SELECT id,name,value,is_percentage,currency,description FROM purchase_import_cost ORDER BY id",
    )
    .fetch_all(&state.db)
    .await
    {
        Ok(rows) => rows,
        Err(_) => return internal("/api/v1/purchase/costs"),
    };
    let costs = rows
        .into_iter()
        .map(|row| cost_json(&row))
        .collect::<Vec<_>>();
    Json(Value::Array(costs)).into_response()
}

async fn update_cost(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(cost_id): Path<i64>,
    Json(payload): Json<Value>,
) -> Result<Response, Response> {
    let request_path = format!("/api/v1/purchase/costs/{cost_id}");
    if headers.get(axum::http::header::AUTHORIZATION).is_none() {
        return Err(unauthenticated());
    }
    let company_id = super::ctx(&headers, &state).await?;
    let clerk_sub = crate::authenticate(&headers, &state)
        .await
        .map_err(IntoResponse::into_response)?;
    if let Err(error) = super::require_capability(
        &state.db,
        company_id,
        &clerk_sub,
        "procurement.taxes_manage",
    )
    .await
    {
        return Err(if error.status() == StatusCode::FORBIDDEN {
            permission_denied()
        } else {
            error
        });
    }

    let requested = match update_fields(payload, &request_path) {
        Ok(fields) => fields,
        Err(response) => return Err(response),
    };

    let mut tx = state
        .db
        .begin()
        .await
        .map_err(|_| internal(&request_path))?;
    let before_row = sqlx::query(
        "SELECT id,name,value,is_percentage,currency,description FROM purchase_import_cost WHERE id=$1 FOR UPDATE",
    )
    .bind(cost_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| internal(&request_path))?
    .ok_or_else(|| not_found(&request_path, "Cost not found"))?;
    let before = cost_json(&before_row);

    let name = optional_string(&requested, "name", &request_path)?;
    let value = optional_number(&requested, "value", &request_path)?;
    let is_percentage = optional_bool(&requested, "is_percentage", &request_path)?;
    let currency = optional_string(&requested, "currency", &request_path)?;
    let description = optional_string(&requested, "description", &request_path)?;

    let update = sqlx::query(
        r#"UPDATE purchase_import_cost SET
             name=CASE WHEN $2 THEN $3 ELSE name END,
             value=CASE WHEN $4 THEN $5 ELSE value END,
             is_percentage=CASE WHEN $6 THEN $7 ELSE is_percentage END,
             currency=CASE WHEN $8 THEN $9 ELSE currency END,
             description=CASE WHEN $10 THEN $11 ELSE description END
           WHERE id=$1
           RETURNING id,name,value,is_percentage,currency,description"#,
    )
    .bind(cost_id)
    .bind(requested.contains_key("name"))
    .bind(name)
    .bind(requested.contains_key("value"))
    .bind(value)
    .bind(requested.contains_key("is_percentage"))
    .bind(is_percentage)
    .bind(requested.contains_key("currency"))
    .bind(currency)
    .bind(requested.contains_key("description"))
    .bind(description)
    .fetch_one(&mut *tx)
    .await
    .map_err(|_| internal(&request_path))?;
    let after = cost_json(&update);

    let actor = sqlx::query(
        r#"SELECT u.id::text AS id,u.name
           FROM "account" a JOIN "user" u ON u.id=a."userId"
           WHERE a."providerId"='clerk' AND a."accountId"=$1"#,
    )
    .bind(&clerk_sub)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| internal(&request_path))?
    .ok_or_else(permission_denied)?;
    let actor_id: String = actor.try_get("id").map_err(|_| internal(&request_path))?;
    let actor_name: Option<String> = actor.try_get("name").ok();
    let label: String = update
        .try_get("name")
        .map_err(|_| internal(&request_path))?;
    let audit_changes = json!({
        "before": audit_snapshot(&before),
        "requested": requested,
        "after": audit_snapshot(&after),
    });
    let request_id = headers
        .get("x-request-id")
        .and_then(|value| value.to_str().ok())
        .map(|value| value.chars().take(128).collect::<String>());
    sqlx::query(
        r#"INSERT INTO audit_events
           (occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,
            entity_type,entity_id,entity_label_snapshot,outcome,changes_json,
            source_client,request_id,created_at)
           VALUES(now(),$1,'user',$2,$3,'purchase.import_cost_updated',
            'import_cost',$4,$5,'success',$6,'web',$7,now())"#,
    )
    .bind(company_id)
    .bind(actor_id)
    .bind(actor_name)
    .bind(cost_id.to_string())
    .bind(label)
    .bind(audit_changes.to_string())
    .bind(request_id)
    .execute(&mut *tx)
    .await
    .map_err(|_| internal(&request_path))?;
    tx.commit().await.map_err(|_| internal(&request_path))?;
    Ok(Json(cost_json(&update)).into_response())
}

fn cost_json(row: &sqlx::postgres::PgRow) -> Value {
    json!({
        "id": row.try_get::<i32, _>("id").unwrap_or_default(),
        "name": row.try_get::<String, _>("name").unwrap_or_default(),
        "value": row.try_get::<f64, _>("value").unwrap_or_default(),
        "is_percentage": row.try_get::<bool, _>("is_percentage").unwrap_or(false),
        "currency": row.try_get::<String, _>("currency").unwrap_or_default(),
        "description": row.try_get::<Option<String>, _>("description").ok().flatten(),
    })
}

fn update_fields(payload: Value, path: &str) -> Result<Map<String, Value>, Response> {
    let Some(mut object) = payload.as_object().cloned() else {
        return Err(validation(
            path,
            "body",
            "model_attributes_type",
            "Input should be a valid dictionary or object",
            &payload,
        ));
    };
    object.retain(|key, _| {
        matches!(
            key.as_str(),
            "name" | "value" | "is_percentage" | "currency" | "description"
        )
    });
    for key in ["name", "currency", "description"] {
        if let Some(value) = object.get(key) {
            if !value.is_null() && !value.is_string() {
                return Err(validation(
                    path,
                    key,
                    "string_type",
                    "Input should be a valid string",
                    value,
                ));
            }
        }
    }
    if let Some(value) = object.get("value") {
        if !value.is_null() && number_value(value).is_none() {
            let kind = if value.is_object() || value.is_array() {
                "float_type"
            } else {
                "float_parsing"
            };
            return Err(validation(
                path,
                "value",
                kind,
                "Input should be a valid number",
                value,
            ));
        }
    }
    if let Some(value) = object.get("is_percentage") {
        if !value.is_null() && bool_value(value).is_none() {
            let kind = if value.is_object() || value.is_array() {
                "bool_type"
            } else {
                "bool_parsing"
            };
            return Err(validation(
                path,
                "is_percentage",
                kind,
                "Input should be a valid boolean",
                value,
            ));
        }
    }
    Ok(object)
}

fn optional_string(
    fields: &Map<String, Value>,
    key: &str,
    path: &str,
) -> Result<Option<String>, Response> {
    match fields.get(key) {
        None | Some(Value::Null) => Ok(None),
        Some(Value::String(value)) => Ok(Some(value.clone())),
        _ => Err(internal(path)),
    }
}

fn optional_number(
    fields: &Map<String, Value>,
    key: &str,
    path: &str,
) -> Result<Option<f64>, Response> {
    match fields.get(key) {
        None | Some(Value::Null) => Ok(None),
        Some(value) => number_value(value).map(Some).ok_or_else(|| internal(path)),
    }
}

fn optional_bool(
    fields: &Map<String, Value>,
    key: &str,
    path: &str,
) -> Result<Option<bool>, Response> {
    match fields.get(key) {
        None | Some(Value::Null) => Ok(None),
        Some(value) => bool_value(value).map(Some).ok_or_else(|| internal(path)),
    }
}

fn number_value(value: &Value) -> Option<f64> {
    match value {
        Value::Number(number) => number.as_f64(),
        Value::String(text) => text.parse::<f64>().ok().filter(|value| value.is_finite()),
        Value::Bool(value) => Some(if *value { 1.0 } else { 0.0 }),
        _ => None,
    }
}

fn bool_value(value: &Value) -> Option<bool> {
    match value {
        Value::Bool(value) => Some(*value),
        Value::Number(number) if number.as_i64() == Some(0) => Some(false),
        Value::Number(number) if number.as_i64() == Some(1) => Some(true),
        Value::String(value)
            if ["true", "1", "yes", "on"].contains(&value.to_lowercase().as_str()) =>
        {
            Some(true)
        }
        Value::String(value)
            if ["false", "0", "no", "off"].contains(&value.to_lowercase().as_str()) =>
        {
            Some(false)
        }
        _ => None,
    }
}

fn validation(path: &str, field: &str, kind: &str, message: &str, input: &Value) -> Response {
    let _validated_input = input;
    (
        StatusCode::UNPROCESSABLE_ENTITY,
        Json(json!({
            "message":"Erro de validação",
            "detail": [{"type":kind,"loc":["body",field],"msg":message}],
            "path":path
        })),
    )
        .into_response()
}

pub(super) fn permission_denied() -> Response {
    (
        StatusCode::FORBIDDEN,
        Json(json!({"detail":concat!("Permiss", "\u{00e3}", "o necess", "\u{00e1}", "ria: procurement.taxes_manage.")})),
    )
        .into_response()
}

fn not_found(path: &str, message: &str) -> Response {
    let _request_path = path;
    (StatusCode::NOT_FOUND, Json(json!({"detail":message}))).into_response()
}

fn unauthenticated() -> Response {
    (
        StatusCode::UNAUTHORIZED,
        Json(json!({"detail":"Nao autorizado. Token de autenticacao ausente."})),
    )
        .into_response()
}

fn internal(path: &str) -> Response {
    (
        StatusCode::INTERNAL_SERVER_ERROR,
        Json(json!({"message":"Erro interno de banco de dados","path":path})),
    )
        .into_response()
}

fn audit_snapshot(value: &Value) -> Value {
    json!({"name":value["name"],"value":value["value"],"is_percentage":value["is_percentage"],"currency":value["currency"]})
}
