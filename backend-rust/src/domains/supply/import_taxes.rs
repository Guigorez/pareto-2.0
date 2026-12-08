//! Company-specific NCM tax records and the shared Siscomex fee table.
//!
//! This follows the purchase router's tenant contract: NCM rows belong to the
//! active company, while Siscomex rates are a global catalog. Mutations require
//! procurement.taxes_manage and persist their audit event with the data change.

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

const RATE_FIELDS: [&str; 5] = [
    "ii_rate",
    "ipi_rate",
    "pis_rate",
    "cofins_rate",
    "icms_rate",
];

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/purchase/ncms", get(list_ncms).post(create_ncm))
        .route(
            "/api/v1/purchase/ncms/:ncm_code",
            put(update_ncm).delete(delete_ncm),
        )
        .route("/api/v1/purchase/siscomex-fees", get(list_siscomex))
}

async fn company_context(headers: &HeaderMap, state: &AppState) -> Result<i64, Response> {
    if headers.get(axum::http::header::AUTHORIZATION).is_none() {
        return Err(unauthenticated());
    }
    crate::authorized_company(headers, state)
        .await
        .map_err(IntoResponse::into_response)
}

async fn list_ncms(State(state): State<Arc<AppState>>, headers: HeaderMap) -> Response {
    let company = match company_context(&headers, &state).await {
        Ok(company) => company,
        Err(error) => return error.into_response(),
    };
    match sqlx::query("SELECT id,company_id,ncm_code,ii_rate,ipi_rate,pis_rate,cofins_rate,icms_rate,description FROM purchase_ncm_tax WHERE company_id=$1 ORDER BY ncm_code")
        .bind(company).fetch_all(&state.db).await {
        Ok(rows) => Json(Value::Array(rows.iter().map(ncm_json).collect())).into_response(),
        Err(_) => internal("/api/v1/purchase/ncms"),
    }
}

async fn list_siscomex(State(state): State<Arc<AppState>>, headers: HeaderMap) -> Response {
    if let Err(error) = company_context(&headers, &state).await {
        return error;
    }
    match sqlx::query("SELECT num_ncms,value FROM purchase_siscomex_tax ORDER BY num_ncms").fetch_all(&state.db).await {
        Ok(rows) => Json(Value::Array(rows.iter().map(|row| {
            let value = row.try_get::<rust_decimal::Decimal, _>("value")
                .map(|v| v.to_string().parse::<f64>().unwrap_or_default())
                .unwrap_or_default();
            json!({"num_ncms": row.try_get::<i32,_>("num_ncms").unwrap_or_default(), "value": value})
        }).collect())).into_response(),
        Err(_) => internal("/api/v1/purchase/siscomex-fees"),
    }
}

async fn create_ncm(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<Value>,
) -> Response {
    let company = match company_context(&headers, &state).await {
        Ok(c) => c,
        Err(e) => return e.into_response(),
    };
    if let Err(e) = authorize_write(&headers, &state, company).await {
        return e;
    }
    let fields = match create_fields(payload) {
        Ok(v) => v,
        Err(e) => return e,
    };
    let code = fields
        .get("ncm_code")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_owned();
    let description = fields
        .get("description")
        .and_then(Value::as_str)
        .map(str::to_owned);
    let rates: Vec<f64> = RATE_FIELDS
        .iter()
        .map(|key| fields.get(*key).and_then(number_value).unwrap_or(0.0))
        .collect();
    let mut tx = match state.db.begin().await {
        Ok(tx) => tx,
        Err(_) => return internal("/api/v1/purchase/ncms"),
    };
    let exists = sqlx::query_scalar::<_, bool>(
        "SELECT EXISTS(SELECT 1 FROM purchase_ncm_tax WHERE company_id=$1 AND ncm_code=$2)",
    )
    .bind(company)
    .bind(&code)
    .fetch_one(&mut *tx)
    .await;
    match exists {
        Ok(true) => return bad_request("Código NCM já cadastrado nesta empresa"),
        Ok(false) => (),
        Err(_) => return internal("/api/v1/purchase/ncms"),
    }
    let row = match sqlx::query("INSERT INTO purchase_ncm_tax(company_id,ncm_code,ii_rate,ipi_rate,pis_rate,cofins_rate,icms_rate,description) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id,company_id,ncm_code,ii_rate,ipi_rate,pis_rate,cofins_rate,icms_rate,description")
        .bind(company).bind(&code).bind(rates[0]).bind(rates[1]).bind(rates[2]).bind(rates[3]).bind(rates[4]).bind(description).fetch_one(&mut *tx).await {
        Ok(row) => row, Err(_) => return internal("/api/v1/purchase/ncms")
    };
    let value = ncm_json(&row);
    if let Err(e) = audit(
        &mut tx,
        &headers,
        company,
        &state,
        "purchase.ncm_created",
        &code,
        &code,
        ncm_snapshot(&value),
    )
    .await
    {
        return e;
    }
    if tx.commit().await.is_err() {
        return internal("/api/v1/purchase/ncms");
    }
    (StatusCode::CREATED, Json(value)).into_response()
}

async fn update_ncm(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(code): Path<String>,
    Json(payload): Json<Value>,
) -> Response {
    let company = match company_context(&headers, &state).await {
        Ok(c) => c,
        Err(e) => return e.into_response(),
    };
    if let Err(e) = authorize_write(&headers, &state, company).await {
        return e;
    }
    let path = format!("/api/v1/purchase/ncms/{code}");
    let fields = match update_fields(payload.clone(), &path) {
        Ok(v) => v,
        Err(e) => return e,
    };
    if RATE_FIELDS
        .iter()
        .any(|key| fields.get(*key).is_some_and(Value::is_null))
    {
        // Python accepts null through Pydantic but the persisted rate columns
        // are non-nullable, so its flush fails with a 500 response.
        return internal(&path);
    }
    let mut tx = match state.db.begin().await {
        Ok(tx) => tx,
        Err(_) => return internal(&path),
    };
    let before_row = match sqlx::query("SELECT id,company_id,ncm_code,ii_rate,ipi_rate,pis_rate,cofins_rate,icms_rate,description FROM purchase_ncm_tax WHERE company_id=$1 AND ncm_code=$2 FOR UPDATE").bind(company).bind(&code).fetch_optional(&mut *tx).await {
        Ok(Some(row)) => row, Ok(None) => return not_found("NCM não encontrado"), Err(_) => return internal(&path)
    };
    let before = ncm_json(&before_row);
    let new_code = fields
        .get("ncm_code")
        .and_then(Value::as_str)
        .unwrap_or(&code)
        .to_owned();
    if new_code != code {
        let conflict = sqlx::query_scalar::<_, bool>(
            "SELECT EXISTS(SELECT 1 FROM purchase_ncm_tax WHERE company_id=$1 AND ncm_code=$2)",
        )
        .bind(company)
        .bind(&new_code)
        .fetch_one(&mut *tx)
        .await;
        match conflict {
            Ok(true) => return bad_request("Código NCM já cadastrado nesta empresa"),
            Ok(false) => (),
            Err(_) => return internal(&path),
        }
        if sqlx::query("UPDATE purchase_item SET ncm_code=$3 WHERE company_id=$1 AND ncm_code=$2")
            .bind(company)
            .bind(&code)
            .bind(&new_code)
            .execute(&mut *tx)
            .await
            .is_err()
        {
            return internal(&path);
        }
    }
    let mut query = sqlx::query("UPDATE purchase_ncm_tax SET ncm_code=$3,ii_rate=COALESCE($4,ii_rate),ipi_rate=COALESCE($5,ipi_rate),pis_rate=COALESCE($6,pis_rate),cofins_rate=COALESCE($7,cofins_rate),icms_rate=COALESCE($8,icms_rate),description=CASE WHEN $9 THEN $10 ELSE description END WHERE company_id=$1 AND ncm_code=$2 RETURNING id,company_id,ncm_code,ii_rate,ipi_rate,pis_rate,cofins_rate,icms_rate,description");
    query = query.bind(company).bind(&code).bind(&new_code);
    for key in RATE_FIELDS {
        query = query.bind(fields.get(key).and_then(number_value));
    }
    query = query
        .bind(fields.contains_key("description"))
        .bind(fields.get("description").and_then(Value::as_str));
    let row = match query.fetch_one(&mut *tx).await {
        Ok(row) => row,
        Err(_) => return internal(&path),
    };
    let after = ncm_json(&row);
    let changes =
        json!({"before":ncm_snapshot(&before),"requested":fields,"after":ncm_snapshot(&after)});
    if let Err(e) = audit(
        &mut tx,
        &headers,
        company,
        &state,
        "purchase.ncm_updated",
        &new_code,
        &new_code,
        changes,
    )
    .await
    {
        return e;
    }
    if tx.commit().await.is_err() {
        return internal(&path);
    }
    Json(after).into_response()
}

async fn delete_ncm(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(code): Path<String>,
) -> Response {
    let company = match company_context(&headers, &state).await {
        Ok(c) => c,
        Err(e) => return e.into_response(),
    };
    if let Err(e) = authorize_write(&headers, &state, company).await {
        return e;
    }
    let path = format!("/api/v1/purchase/ncms/{code}");
    let mut tx = match state.db.begin().await {
        Ok(tx) => tx,
        Err(_) => return internal(&path),
    };
    let row = match sqlx::query("SELECT id,company_id,ncm_code,ii_rate,ipi_rate,pis_rate,cofins_rate,icms_rate,description FROM purchase_ncm_tax WHERE company_id=$1 AND ncm_code=$2 FOR UPDATE").bind(company).bind(&code).fetch_optional(&mut *tx).await {
        Ok(Some(row)) => row, Ok(None) => return not_found("NCM não encontrado"), Err(_) => return internal(&path)
    };
    let snapshot = ncm_json(&row);
    if sqlx::query("DELETE FROM purchase_ncm_tax WHERE company_id=$1 AND ncm_code=$2")
        .bind(company)
        .bind(&code)
        .execute(&mut *tx)
        .await
        .is_err()
    {
        return internal(&path);
    }
    if let Err(e) = audit(
        &mut tx,
        &headers,
        company,
        &state,
        "purchase.ncm_deleted",
        &code,
        &code,
        ncm_snapshot(&snapshot),
    )
    .await
    {
        return e;
    }
    if tx.commit().await.is_err() {
        return internal(&path);
    }
    StatusCode::NO_CONTENT.into_response()
}

async fn authorize_write(
    headers: &HeaderMap,
    state: &AppState,
    company: i64,
) -> Result<(), Response> {
    let sub = crate::authenticate(headers, state)
        .await
        .map_err(IntoResponse::into_response)?;
    super::require_capability(&state.db, company, &sub, "procurement.taxes_manage")
        .await
        .map_err(|error| {
            if error.status() == StatusCode::FORBIDDEN {
                super::import_costs::permission_denied()
            } else {
                error
            }
        })
}

async fn audit(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    headers: &HeaderMap,
    company: i64,
    state: &AppState,
    action: &str,
    code: &str,
    label: &str,
    changes: Value,
) -> Result<(), Response> {
    let sub = crate::authenticate(headers, state)
        .await
        .map_err(IntoResponse::into_response)?;
    let actor = sqlx::query(r#"SELECT u.id::text AS id,u.name FROM account a JOIN "user" u ON u.id=a."userId" WHERE a."providerId"='clerk' AND a."accountId"=$1"#).bind(&sub).fetch_optional(&mut **tx).await.map_err(|_| internal("/api/v1/purchase/ncms"))?.ok_or_else(forbidden)?;
    let request_id = headers
        .get("x-request-id")
        .and_then(|v| v.to_str().ok())
        .map(|v| v.chars().take(128).collect::<String>());
    sqlx::query("INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,source_client,request_id,created_at) VALUES(now(),$1,'user',$2,$3,$4,'ncm_tax',$5,$6,'success',$7,'web',$8,now())")
        .bind(company).bind(actor.try_get::<String,_>("id").map_err(|_|internal("/api/v1/purchase/ncms"))?).bind(actor.try_get::<Option<String>,_>("name").ok().flatten()).bind(action).bind(code).bind(label).bind(changes.to_string()).bind(request_id).execute(&mut **tx).await.map_err(|_|internal("/api/v1/purchase/ncms"))?;
    Ok(())
}

fn ncm_json(row: &sqlx::postgres::PgRow) -> Value {
    json!({"id":row.try_get::<i32,_>("id").unwrap_or_default(),"company_id":row.try_get::<i32,_>("company_id").ok(),"ncm_code":row.try_get::<String,_>("ncm_code").unwrap_or_default(),"ii_rate":row.try_get::<f64,_>("ii_rate").unwrap_or_default(),"ipi_rate":row.try_get::<f64,_>("ipi_rate").unwrap_or_default(),"pis_rate":row.try_get::<f64,_>("pis_rate").unwrap_or_default(),"cofins_rate":row.try_get::<f64,_>("cofins_rate").unwrap_or_default(),"icms_rate":row.try_get::<f64,_>("icms_rate").unwrap_or_default(),"description":row.try_get::<Option<String>,_>("description").ok().flatten()})
}
fn ncm_snapshot(v: &Value) -> Value {
    json!({"ncm_code":v["ncm_code"],"ii_rate":v["ii_rate"],"ipi_rate":v["ipi_rate"],"pis_rate":v["pis_rate"],"cofins_rate":v["cofins_rate"],"icms_rate":v["icms_rate"]})
}
fn number_value(v: &Value) -> Option<f64> {
    match v {
        Value::Number(n) => n.as_f64().filter(|v| v.is_finite()),
        Value::String(s) => s.parse::<f64>().ok().filter(|v| v.is_finite()),
        Value::Bool(v) => Some(if *v { 1.0 } else { 0.0 }),
        _ => None,
    }
}
fn create_fields(payload: Value) -> Result<Map<String, Value>, Response> {
    let Some(mut m) = payload.as_object().cloned() else {
        return Err(validation(
            "/api/v1/purchase/ncms",
            "body",
            "model_attributes_type",
            "Input should be a valid dictionary or object",
            &payload,
        ));
    };
    if !m.get("ncm_code").is_some_and(Value::is_string) {
        let (kind, message) = if m.contains_key("ncm_code") {
            ("string_type", "Input should be a valid string")
        } else {
            ("missing", "Field required")
        };
        return Err(validation(
            "/api/v1/purchase/ncms",
            "ncm_code",
            kind,
            message,
            &payload,
        ));
    }
    m.retain(|k, _| k == "ncm_code" || k == "description" || RATE_FIELDS.contains(&k.as_str()));
    for k in RATE_FIELDS {
        if let Some(input) = m.get(k).filter(|v| number_value(v).is_none()) {
            let kind = if input.is_object() || input.is_array() {
                "float_type"
            } else {
                "float_parsing"
            };
            return Err(validation(
                "/api/v1/purchase/ncms",
                k,
                kind,
                "Input should be a valid number",
                input,
            ));
        }
    }
    if let Some(input) = m
        .get("description")
        .filter(|v| !v.is_null() && !v.is_string())
    {
        return Err(validation(
            "/api/v1/purchase/ncms",
            "description",
            "string_type",
            "Input should be a valid string",
            input,
        ));
    }
    Ok(m)
}
fn update_fields(payload: Value, path: &str) -> Result<Map<String, Value>, Response> {
    let Some(mut m) = payload.as_object().cloned() else {
        return Err(validation(
            path,
            "body",
            "model_attributes_type",
            "Input should be a valid dictionary or object",
            &payload,
        ));
    };
    m.retain(|k, _| k == "ncm_code" || k == "description" || RATE_FIELDS.contains(&k.as_str()));
    for k in RATE_FIELDS {
        if let Some(input) = m
            .get(k)
            .filter(|v| !v.is_null() && number_value(v).is_none())
        {
            let kind = if input.is_object() || input.is_array() {
                "float_type"
            } else {
                "float_parsing"
            };
            return Err(validation(
                path,
                k,
                kind,
                "Input should be a valid number",
                input,
            ));
        }
    }
    for key in ["ncm_code", "description"] {
        if let Some(input) = m.get(key).filter(|v| !v.is_null() && !v.is_string()) {
            return Err(validation(
                path,
                key,
                "string_type",
                "Input should be a valid string",
                input,
            ));
        }
    }
    Ok(m)
}
fn validation(path: &str, field: &str, kind: &str, message: &str, input: &Value) -> Response {
    (StatusCode::UNPROCESSABLE_ENTITY, Json(json!({"message":"Erro de validação","detail":[{"type":kind,"loc":if field=="body" {json!(["body"])} else {json!(["body",field])},"msg":message,"input":input}],"path":path}))).into_response()
}
fn bad_request(message: &str) -> Response {
    (StatusCode::BAD_REQUEST, Json(json!({"detail":message}))).into_response()
}
fn not_found(message: &str) -> Response {
    (StatusCode::NOT_FOUND, Json(json!({"detail":message}))).into_response()
}
fn forbidden() -> Response {
    (
        StatusCode::FORBIDDEN,
        Json(json!({"detail":"Permissão necessária: procurement.taxes_manage."})),
    )
        .into_response()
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
