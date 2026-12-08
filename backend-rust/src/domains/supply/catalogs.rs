//! Company-scoped CRUD for purchasing factories.

use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Json, Router,
};
use serde::Deserialize;
use serde_json::{json, Map, Value};
use sqlx::{Postgres, QueryBuilder, Row};
use std::sync::Arc;

use crate::{authenticate, authorized_company, AppState};

const FACTORY_FIELDS: &[&str] = &[
    "name",
    "signatory_company",
    "authorized_signatory",
    "authorized_signatory_2",
    "shipper_name",
    "shipper_address",
    "shipper_contact",
    "shipper_email",
    "port_of_loading",
    "factory_name",
    "factory_email",
    "factory_address",
    "beneficiary_name",
    "beneficiary_address",
    "beneficiary_account_number",
    "swift_code",
    "beneficiary_bank",
    "beneficiary_bank_address",
];
const MOLD_FIELDS: &[&str] = &[
    "name",
    "logo_url",
    "signatory_company",
    "authorized_signatory",
    "authorized_signatory_2",
    "seller_name",
    "seller_address",
    "seller_phone",
    "port_of_loading",
    "beneficiary_name",
    "beneficiary_account",
    "beneficiary_address",
    "swift_code",
    "beneficiary_bank",
    "beneficiary_bank_address",
    "bank_code",
    "branch_code",
];

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(
            "/api/v1/purchase/factories",
            get(list_factories).post(create_factory),
        )
        .route(
            "/api/v1/purchase/mold-factories",
            get(list_mold_factories).post(create_mold_factory),
        )
        .route(
            "/api/v1/purchase/mold-factories/:factory_id",
            get(get_mold_factory)
                .put(update_mold_factory)
                .delete(delete_mold_factory),
        )
        .route(
            "/api/v1/purchase/factories/:factory_id",
            get(get_factory).put(update_factory).delete(delete_factory),
        )
}

#[derive(Debug, Deserialize)]
struct ListQuery {
    skip: Option<String>,
    limit: Option<String>,
    search: Option<String>,
}

fn validation_error(field: &str, message: &str) -> Response {
    (StatusCode::UNPROCESSABLE_ENTITY, Json(json!({
        "detail": [{"type":"int_parsing", "loc":["query",field], "msg":message, "input":"invalid"}]
    }))).into_response()
}

async fn company(headers: &HeaderMap, state: &AppState) -> Result<i64, Response> {
    authenticate(headers, state)
        .await
        .map_err(IntoResponse::into_response)?;
    authorized_company(headers, state)
        .await
        .map_err(IntoResponse::into_response)
}

async fn can_manage(
    headers: &HeaderMap,
    state: &AppState,
    company_id: i64,
) -> Result<(), Response> {
    let subject = authenticate(headers, state)
        .await
        .map_err(IntoResponse::into_response)?;
    match super::require_capability(
        &state.db,
        company_id,
        &subject,
        "procurement.factories_manage",
    )
    .await
    {
        Ok(()) => Ok(()),
        Err(error) if error.status() == StatusCode::FORBIDDEN => Err((
            StatusCode::FORBIDDEN,
            Json(json!({"detail":"Permissão necessária: procurement.factories_manage."})),
        )
            .into_response()),
        Err(error) => Err(error),
    }
}

fn internal() -> Response {
    (
        StatusCode::INTERNAL_SERVER_ERROR,
        Json(json!({"detail":"internal server error"})),
    )
        .into_response()
}

fn not_found() -> Response {
    (
        StatusCode::NOT_FOUND,
        Json(json!({"detail":"Factory not found"})),
    )
        .into_response()
}

fn row_json(row: &sqlx::postgres::PgRow) -> Result<Value, sqlx::Error> {
    let mut result = Map::new();
    for (column, value) in [
        ("id", json!(row.try_get::<i32, _>("id")?)),
        ("company_id", json!(row.try_get::<i32, _>("company_id")?)),
    ] {
        result.insert(column.to_string(), value);
    }
    for field in FACTORY_FIELDS.iter().copied().filter(|f| *f != "name") {
        result.insert(
            field.to_string(),
            json!(row.try_get::<Option<String>, _>(field)?),
        );
    }
    result.insert("name".into(), json!(row.try_get::<String, _>("name")?));
    for field in ["created_at", "updated_at"] {
        let value: chrono::NaiveDateTime = row.try_get(field)?;
        result.insert(
            field.into(),
            json!(value.format("%Y-%m-%dT%H:%M:%S%.f").to_string()),
        );
    }
    Ok(Value::Object(result))
}

fn mold_row_json(row: &sqlx::postgres::PgRow) -> Result<Value, sqlx::Error> {
    let mut result = Map::new();
    result.insert("id".into(), json!(row.try_get::<i32, _>("id")?));
    result.insert(
        "company_id".into(),
        json!(row.try_get::<i32, _>("company_id")?),
    );
    result.insert("name".into(), json!(row.try_get::<String, _>("name")?));
    for field in MOLD_FIELDS.iter().copied().filter(|field| *field != "name") {
        result.insert(
            field.to_string(),
            json!(row.try_get::<Option<String>, _>(field)?),
        );
    }
    Ok(Value::Object(result))
}

async fn list_factories(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(query): Query<ListQuery>,
) -> Response {
    let company_id = match company(&headers, &state).await {
        Ok(id) => id,
        Err(e) => return e,
    };
    let skip = match query.skip.as_deref().unwrap_or("0").parse::<i64>() {
        Ok(v) => v,
        Err(_) => return validation_error("skip", "Input should be a valid integer"),
    };
    let limit = match query.limit.as_deref().unwrap_or("100").parse::<i64>() {
        Ok(v) => v,
        Err(_) => return validation_error("limit", "Input should be a valid integer"),
    };
    let result = sqlx::query(r#"SELECT * FROM purchase_supplier_factory WHERE company_id=$1 AND ($2::text IS NULL OR name ILIKE '%' || $2 || '%') ORDER BY id OFFSET $3 LIMIT $4"#)
        .bind(company_id).bind(query.search).bind(skip).bind(limit).fetch_all(&state.db).await;
    match result {
        Ok(rows) => rows
            .iter()
            .map(row_json)
            .collect::<Result<Vec<_>, _>>()
            .map(Json)
            .map(IntoResponse::into_response)
            .unwrap_or_else(|_| internal()),
        Err(_) => internal(),
    }
}

fn factory_input(
    payload: Value,
    create: bool,
    allowed_fields: &[&str],
) -> Result<Map<String, Value>, Response> {
    let Some(mut values) = payload.as_object().cloned() else {
        return Err((
            StatusCode::UNPROCESSABLE_ENTITY,
            Json(json!({"detail":"Input should be a valid dictionary"})),
        )
            .into_response());
    };
    values.remove("company_id");
    values.retain(|key, _| allowed_fields.contains(&key.as_str()));
    if create && !values.get("name").is_some_and(Value::is_string) {
        return Err((
            StatusCode::UNPROCESSABLE_ENTITY,
            Json(
                json!({"detail":[{"type":"missing","loc":["body","name"],"msg":"Field required"}]}),
            ),
        )
            .into_response());
    }
    if values.iter().any(|(key, value)| {
        (key == "name" && !value.is_string()) || (!value.is_null() && !value.is_string())
    }) {
        return Err((
            StatusCode::UNPROCESSABLE_ENTITY,
            Json(json!({"detail":"Factory fields must be strings or null"})),
        )
            .into_response());
    }
    Ok(values)
}

async fn create_factory(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<Value>,
) -> Response {
    let company_id = match company(&headers, &state).await {
        Ok(id) => id,
        Err(e) => return e,
    };
    if let Err(e) = can_manage(&headers, &state, company_id).await {
        return e;
    }
    let values = match factory_input(payload, true, FACTORY_FIELDS) {
        Ok(v) => v,
        Err(e) => return e,
    };
    let mut builder = QueryBuilder::<Postgres>::new(
        "INSERT INTO purchase_supplier_factory (company_id, created_at, updated_at, ",
    );
    let fields: Vec<_> = values.keys().map(String::as_str).collect();
    builder
        .push(fields.join(", "))
        .push(") VALUES (")
        .push_bind(company_id)
        .push(", now(), now(), ");
    for (index, field) in fields.iter().enumerate() {
        if index > 0 {
            builder.push(", ");
        }
        let value = &values[*field];
        if value.is_null() {
            builder.push_bind(Option::<String>::None);
        } else {
            builder.push_bind(value.as_str().map(str::to_owned));
        }
    }
    builder.push(") RETURNING *");
    match builder
        .build()
        .fetch_one(&state.db)
        .await
        .and_then(|row| row_json(&row))
    {
        Ok(body) => (StatusCode::CREATED, Json(body)).into_response(),
        Err(_) => internal(),
    }
}

async fn get_factory(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
) -> Response {
    let company_id = match company(&headers, &state).await {
        Ok(id) => id,
        Err(e) => return e,
    };
    match sqlx::query("SELECT * FROM purchase_supplier_factory WHERE id=$1 AND company_id=$2")
        .bind(id)
        .bind(company_id)
        .fetch_optional(&state.db)
        .await
    {
        Ok(Some(row)) => row_json(&row)
            .map(Json)
            .map(IntoResponse::into_response)
            .unwrap_or_else(|_| internal()),
        Ok(None) => not_found(),
        Err(_) => internal(),
    }
}

async fn update_factory(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
    Json(payload): Json<Value>,
) -> Response {
    let company_id = match company(&headers, &state).await {
        Ok(id) => id,
        Err(e) => return e,
    };
    if let Err(e) = can_manage(&headers, &state, company_id).await {
        return e;
    }
    let values = match factory_input(payload, false, FACTORY_FIELDS) {
        Ok(v) => v,
        Err(e) => return e,
    };
    if values.is_empty() {
        return match sqlx::query("UPDATE purchase_supplier_factory SET updated_at=now() WHERE id=$1 AND company_id=$2 RETURNING *").bind(id).bind(company_id).fetch_optional(&state.db).await {
        Ok(Some(row)) => row_json(&row).map(Json).map(IntoResponse::into_response).unwrap_or_else(|_| internal()), Ok(None) => not_found(), Err(_) => internal() };
    }
    let mut builder =
        QueryBuilder::<Postgres>::new("UPDATE purchase_supplier_factory SET updated_at=now(), ");
    let mut separated = builder.separated(", ");
    for (field, value) in &values {
        separated.push(field).push_unseparated("=");
        if value.is_null() {
            separated.push_bind_unseparated(Option::<String>::None);
        } else {
            separated.push_bind_unseparated(value.as_str().map(str::to_owned));
        }
    }
    drop(separated);
    builder
        .push(" WHERE id=")
        .push_bind(id)
        .push(" AND company_id=")
        .push_bind(company_id)
        .push(" RETURNING *");
    match builder.build().fetch_optional(&state.db).await {
        Ok(Some(row)) => row_json(&row)
            .map(Json)
            .map(IntoResponse::into_response)
            .unwrap_or_else(|_| internal()),
        Ok(None) => not_found(),
        Err(_) => internal(),
    }
}

async fn delete_factory(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
) -> Response {
    let company_id = match company(&headers, &state).await {
        Ok(id) => id,
        Err(e) => return e,
    };
    if let Err(e) = can_manage(&headers, &state, company_id).await {
        return e;
    }
    match sqlx::query("DELETE FROM purchase_supplier_factory WHERE id=$1 AND company_id=$2")
        .bind(id)
        .bind(company_id)
        .execute(&state.db)
        .await
    {
        Ok(result) if result.rows_affected() == 1 => StatusCode::NO_CONTENT.into_response(),
        Ok(_) => not_found(),
        Err(_) => internal(),
    }
}

fn mold_not_found() -> Response {
    (
        StatusCode::NOT_FOUND,
        Json(json!({"detail":"Mold Factory not found"})),
    )
        .into_response()
}

async fn list_mold_factories(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(query): Query<ListQuery>,
) -> Response {
    let company_id = match company(&headers, &state).await {
        Ok(id) => id,
        Err(error) => return error,
    };
    let skip = match query.skip.as_deref().unwrap_or("0").parse::<i64>() {
        Ok(value) => value,
        Err(_) => return validation_error("skip", "Input should be a valid integer"),
    };
    let limit = match query.limit.as_deref().unwrap_or("100").parse::<i64>() {
        Ok(value) => value,
        Err(_) => return validation_error("limit", "Input should be a valid integer"),
    };
    match sqlx::query("SELECT * FROM mold_factory WHERE company_id=$1 AND ($2::text IS NULL OR name ILIKE '%' || $2 || '%') ORDER BY id OFFSET $3 LIMIT $4")
        .bind(company_id).bind(query.search).bind(skip).bind(limit).fetch_all(&state.db).await {
        Ok(rows) => rows.iter().map(mold_row_json).collect::<Result<Vec<_>, _>>().map(Json).map(IntoResponse::into_response).unwrap_or_else(|_| internal()),
        Err(_) => internal(),
    }
}

async fn create_mold_factory(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<Value>,
) -> Response {
    let company_id = match company(&headers, &state).await {
        Ok(id) => id,
        Err(error) => return error,
    };
    if let Err(error) = can_manage(&headers, &state, company_id).await {
        return error;
    }
    let values = match factory_input(payload, true, MOLD_FIELDS) {
        Ok(values) => values,
        Err(error) => return error,
    };
    let mut builder = QueryBuilder::<Postgres>::new("INSERT INTO mold_factory (company_id, ");
    let fields: Vec<_> = values.keys().map(String::as_str).collect();
    builder
        .push(fields.join(", "))
        .push(") VALUES (")
        .push_bind(company_id)
        .push(", ");
    for (index, field) in fields.iter().enumerate() {
        if index > 0 {
            builder.push(", ");
        }
        let value = &values[*field];
        if value.is_null() {
            builder.push_bind(Option::<String>::None);
        } else {
            builder.push_bind(value.as_str().map(str::to_owned));
        }
    }
    builder.push(") RETURNING *");
    match builder
        .build()
        .fetch_one(&state.db)
        .await
        .and_then(|row| mold_row_json(&row))
    {
        Ok(body) => (StatusCode::CREATED, Json(body)).into_response(),
        Err(error) => {
            tracing::error!(%error, "mold factory create failed");
            internal()
        }
    }
}

async fn get_mold_factory(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
) -> Response {
    let company_id = match company(&headers, &state).await {
        Ok(id) => id,
        Err(error) => return error,
    };
    match sqlx::query("SELECT * FROM mold_factory WHERE id=$1 AND company_id=$2")
        .bind(id)
        .bind(company_id)
        .fetch_optional(&state.db)
        .await
    {
        Ok(Some(row)) => mold_row_json(&row)
            .map(Json)
            .map(IntoResponse::into_response)
            .unwrap_or_else(|_| internal()),
        Ok(None) => mold_not_found(),
        Err(_) => internal(),
    }
}

async fn update_mold_factory(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
    Json(payload): Json<Value>,
) -> Response {
    let company_id = match company(&headers, &state).await {
        Ok(id) => id,
        Err(error) => return error,
    };
    if let Err(error) = can_manage(&headers, &state, company_id).await {
        return error;
    }
    let values = match factory_input(payload, false, MOLD_FIELDS) {
        Ok(values) => values,
        Err(error) => return error,
    };
    if values.is_empty() {
        return match sqlx::query("SELECT * FROM mold_factory WHERE id=$1 AND company_id=$2")
            .bind(id)
            .bind(company_id)
            .fetch_optional(&state.db)
            .await
        {
            Ok(Some(row)) => mold_row_json(&row)
                .map(Json)
                .map(IntoResponse::into_response)
                .unwrap_or_else(|_| internal()),
            Ok(None) => mold_not_found(),
            Err(_) => internal(),
        };
    }
    let mut builder = QueryBuilder::<Postgres>::new("UPDATE mold_factory SET ");
    let mut separated = builder.separated(", ");
    for (field, value) in &values {
        separated.push(field.as_str()).push_unseparated("=");
        if value.is_null() {
            separated.push_bind_unseparated(Option::<String>::None);
        } else {
            separated.push_bind_unseparated(value.as_str().map(str::to_owned));
        }
    }
    drop(separated);
    builder
        .push(" WHERE id=")
        .push_bind(id)
        .push(" AND company_id=")
        .push_bind(company_id)
        .push(" RETURNING *");
    match builder.build().fetch_optional(&state.db).await {
        Ok(Some(row)) => mold_row_json(&row)
            .map(Json)
            .map(IntoResponse::into_response)
            .unwrap_or_else(|_| internal()),
        Ok(None) => mold_not_found(),
        Err(_) => internal(),
    }
}

async fn delete_mold_factory(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
) -> Response {
    let company_id = match company(&headers, &state).await {
        Ok(id) => id,
        Err(error) => return error,
    };
    if let Err(error) = can_manage(&headers, &state, company_id).await {
        return error;
    }
    match sqlx::query("DELETE FROM mold_factory WHERE id=$1 AND company_id=$2")
        .bind(id)
        .bind(company_id)
        .execute(&state.db)
        .await
    {
        Ok(result) if result.rows_affected() == 1 => StatusCode::NO_CONTENT.into_response(),
        Ok(_) => mold_not_found(),
        Err(_) => internal(),
    }
}
