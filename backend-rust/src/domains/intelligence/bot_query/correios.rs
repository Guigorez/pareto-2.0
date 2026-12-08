use axum::{
    body::to_bytes,
    extract::{rejection::QueryRejection, Query, State},
    http::{HeaderMap, Method, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use serde::Deserialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use sqlx::Row;
use std::sync::Arc;

use crate::AppState;

type ApiResult = Result<Response, Response>;

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/bot-query/correios/embalagens", get(embalagens))
        .route(
            "/api/v1/bot-query/correios/prepostagens",
            get(prepostagens).post(create_prepostagem),
        )
        .route("/api/v1/bot-query/correios/tracking", get(tracking))
        .route(
            "/api/v1/bot-query/correios/prepostagens/cancel",
            post(cancel_prepostagem),
        )
}

fn fail(status: StatusCode, detail: impl Into<String>) -> Response {
    (status, Json(json!({"detail": detail.into()}))).into_response()
}

fn internal() -> Response {
    fail(StatusCode::INTERNAL_SERVER_ERROR, "internal server error")
}

fn db<T>(result: Result<T, sqlx::Error>) -> Result<T, Response> {
    result.map_err(|error| {
        tracing::error!(%error, "Bot Correios database operation failed");
        internal()
    })
}

async fn context(
    headers: &HeaderMap,
    state: &AppState,
    method: &str,
    capability: &str,
) -> Result<(i64, String), Response> {
    let company = crate::authorized_company_for_bot_query(headers, state, method)
        .await
        .map_err(IntoResponse::into_response)?;
    let (subject, _) = crate::authenticate_bot_query(headers, state, method)
        .await
        .map_err(IntoResponse::into_response)?;
    crate::domains::supply::require_explicit_capability(&state.db, company, &subject, capability)
        .await?;
    let actor = crate::resolve_user_id(state, &subject)
        .await
        .map_err(IntoResponse::into_response)?;
    Ok((company, actor))
}

async fn adapter(
    state: &AppState,
    company: i64,
    method: Method,
    path_and_query: &str,
    headers: &HeaderMap,
    body: Vec<u8>,
) -> ApiResult {
    let body = axum::body::Bytes::from(body);
    crate::domains::logistics::correios::adapter_request(
        state,
        company,
        method,
        path_and_query,
        headers,
        body,
    )
    .await
}

async fn response_json(response: Response) -> Result<(StatusCode, Value), Response> {
    let status = response.status();
    let bytes = to_bytes(response.into_body(), 4 * 1024 * 1024)
        .await
        .map_err(|_| internal())?;
    let value = if bytes.is_empty() {
        Value::Null
    } else {
        serde_json::from_slice(&bytes).map_err(|_| internal())?
    };
    Ok((status, value))
}

#[derive(Deserialize)]
struct ListQuery {
    #[serde(default = "default_status")]
    status: String,
    codigo_objeto: Option<String>,
    eticket: Option<String>,
    logistica_reversa: Option<String>,
    #[serde(default)]
    page: i64,
    #[serde(default = "default_size")]
    size: i64,
}

fn default_status() -> String {
    "PREPOSTADO".into()
}
fn default_size() -> i64 {
    20
}

async fn embalagens(State(state): State<Arc<AppState>>, headers: HeaderMap) -> ApiResult {
    let (company, _) = context(&headers, &state, "GET", "operations.view").await?;
    let presets = crate::domains::logistics::correios::get_presets(&state, company).await?;
    let items = serde_json::to_value(presets).map_err(|_| internal())?;
    Ok(
        Json(json!({"count": items.as_array().map(Vec::len).unwrap_or(0), "items": items}))
            .into_response(),
    )
}

async fn prepostagens(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    query: Result<Query<ListQuery>, QueryRejection>,
) -> ApiResult {
    let Query(query) = query.map_err(|_| {
        fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Invalid Correios query parameters",
        )
    })?;
    let (company, _) = context(&headers, &state, "GET", "operations.view").await?;
    if ![
        "PREPOSTADO",
        "POSTADO",
        "PREATENDIDO",
        "EXPIRADO",
        "CANCELADO",
    ]
    .contains(&query.status.as_str())
        || query.page < 0
        || !(1..=50).contains(&query.size)
        || query
            .codigo_objeto
            .as_ref()
            .is_some_and(|code| !tracking_code_valid(code))
        || query
            .eticket
            .as_ref()
            .is_some_and(|value| value.is_empty() || value.chars().count() > 40)
        || query
            .logistica_reversa
            .as_deref()
            .is_some_and(|value| !["S", "N"].contains(&value))
    {
        return Err(fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Invalid Correios query parameters",
        ));
    }
    if query.codigo_objeto.is_some() && query.eticket.is_some() {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "Informe codigo_objeto ou eticket.",
        ));
    }
    let mut params = vec![
        format!("status={}", query.status),
        format!("page={}", query.page),
        format!("size={}", query.size),
    ];
    if let Some(code) = query.codigo_objeto {
        params.push(format!("codigo_objeto={}", code));
    }
    if let Some(ticket) = query.eticket {
        params.push(format!("eticket={}", percent_encode(&ticket)));
    }
    if let Some(reverse) = query.logistica_reversa {
        params.push(format!("logistica_reversa={reverse}"));
    }
    let response = adapter(
        &state,
        company,
        Method::GET,
        &format!("/prepostagens?{}", params.join("&")),
        &headers,
        Vec::new(),
    )
    .await?;
    let (status, mut value) = response_json(response).await?;
    if !status.is_success() {
        return Ok((status, Json(value)).into_response());
    }
    if !value.get("itens").is_some_and(Value::is_array) {
        value["itens"] = json!([]);
    }
    if let Some(items) = value.get_mut("itens").and_then(Value::as_array_mut) {
        const FIELDS: &[&str] = &[
            "id",
            "codigo_objeto",
            "eticket",
            "codigo_servico",
            "servico",
            "status_atual",
            "desc_status_atual",
            "data_hora",
            "prazo_postagem",
            "logistica_reversa",
            "remetente_cidade_uf",
            "destinatario_cidade_uf",
        ];
        for item in items {
            if let Some(object) = item.as_object_mut() {
                object.retain(|key, _| FIELDS.contains(&key.as_str()));
                for field in [
                    "codigo_objeto",
                    "eticket",
                    "codigo_servico",
                    "servico",
                    "desc_status_atual",
                    "data_hora",
                    "prazo_postagem",
                    "remetente_cidade_uf",
                    "destinatario_cidade_uf",
                ] {
                    object.entry(field).or_insert_with(|| json!(""));
                }
                if object
                    .get("logistica_reversa")
                    .and_then(Value::as_str)
                    .is_none_or(str::is_empty)
                {
                    object.insert("logistica_reversa".into(), json!("N"));
                }
                object.entry("status_atual").or_insert(Value::Null);
            }
        }
    }
    value["page"] = json!(query.page);
    value["size"] = json!(query.size);
    if !value.get("has_next").is_some_and(Value::is_boolean) {
        value["has_next"] = json!(false);
    }
    Ok((status, Json(value)).into_response())
}

#[derive(Deserialize)]
struct TrackingQuery {
    codigo_objeto: String,
}

async fn tracking(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    query: Result<Query<TrackingQuery>, QueryRejection>,
) -> ApiResult {
    let Query(query) =
        query.map_err(|_| fail(StatusCode::UNPROCESSABLE_ENTITY, "Invalid tracking query"))?;
    let (company, _) = context(&headers, &state, "GET", "operations.view").await?;
    if !tracking_code_valid(&query.codigo_objeto) {
        return Err(fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Invalid tracking code",
        ));
    }
    let code = query.codigo_objeto.to_ascii_uppercase();
    let response = adapter(
        &state,
        company,
        Method::GET,
        &format!("/rastreio/{code}"),
        &headers,
        Vec::new(),
    )
    .await?;
    if !response.status().is_success() {
        return Ok(response);
    }
    let (status, value) = response_json(response).await?;
    Ok((
        status,
        Json(json!({
            "codigo_objeto": value["codigo_objeto"].as_str().unwrap_or(&code),
            "categoria": value["categoria"].as_str().unwrap_or_default(),
            "dt_prevista": value["dt_prevista"].as_str().unwrap_or_default(),
            "peso": value["peso"],
            "eventos": value["eventos"].as_array().map(Vec::as_slice).unwrap_or_default(),
        })),
    )
        .into_response())
}

fn tracking_code_valid(code: &str) -> bool {
    let bytes = code.as_bytes();
    bytes.len() == 13
        && bytes[..2].iter().all(u8::is_ascii_alphabetic)
        && bytes[2..11].iter().all(u8::is_ascii_digit)
        && bytes[11..].iter().all(u8::is_ascii_alphabetic)
}

fn percent_encode(input: &str) -> String {
    input
        .bytes()
        .map(|byte| {
            if byte.is_ascii_alphanumeric() || b"-_.~".contains(&byte) {
                (byte as char).to_string()
            } else {
                format!("%{byte:02X}")
            }
        })
        .collect()
}

#[derive(Deserialize)]
struct CreateBody {
    payload: Value,
    idempotency_key: String,
}

#[derive(Deserialize)]
struct CancelBody {
    prepostagem_id: String,
    idempotency_key: String,
}

async fn create_prepostagem(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<CreateBody>,
) -> ApiResult {
    let (company, actor) = context(&headers, &state, "POST", "operations.manage").await?;
    validate_idempotency_key(&body.idempotency_key)?;
    let payload = normalized_create_payload(body.payload);
    validate_create_payload(&payload)?;
    let replay = reserve(
        &state,
        company,
        "correios.create",
        &body.idempotency_key,
        &payload,
    )
    .await?;
    if let Some(value) = replay {
        return Ok((StatusCode::CREATED, Json(value)).into_response());
    }
    let raw_body = serde_json::to_vec(&payload).map_err(|_| internal())?;
    let mut adapter_headers = headers.clone();
    adapter_headers.insert(
        "idempotency-key",
        body.idempotency_key
            .parse()
            .map_err(|_| fail(StatusCode::BAD_REQUEST, "invalid idempotency key"))?,
    );
    let response = match adapter(
        &state,
        company,
        Method::POST,
        "/prepostagens",
        &adapter_headers,
        raw_body,
    )
    .await
    {
        Ok(response) => response,
        Err(error) => return Err(error),
    };
    let (status, mut value) = response_json(response).await?;
    if !status.is_success() {
        if status.is_client_error() {
            clear_reservation(&state, company, "correios.create", &body.idempotency_key).await?;
        }
        return Ok((status, Json(value)).into_response());
    }
    if value
        .get("id")
        .and_then(Value::as_str)
        .is_none_or(str::is_empty)
        || !["id", "codigo_objeto", "eticket"].iter().any(|key| {
            value
                .get(key)
                .and_then(Value::as_str)
                .is_some_and(|v| !v.is_empty())
        })
    {
        return Err(fail(
            StatusCode::BAD_GATEWAY,
            "Correios não retornou um identificador da pré-postagem.",
        ));
    }
    if let Some(object) = value.as_object_mut() {
        object.remove("raw");
        for field in ["codigo_objeto", "eticket", "prazo_postagem", "servico"] {
            object.entry(field).or_insert(json!(""));
        }
        if object
            .get("codigo_servico")
            .and_then(Value::as_str)
            .is_none_or(str::is_empty)
        {
            object.insert("codigo_servico".into(), payload["codigo_servico"].clone());
        }
    }
    let label = value
        .get("codigo_objeto")
        .or_else(|| value.get("eticket"))
        .or_else(|| value.get("id"))
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_owned();
    let action = json!({"codigo_servico":payload["codigo_servico"],"logistica_reversa":payload["logistica_reversa"],"codigo_objeto":value["codigo_objeto"],"eticket":value["eticket"],"destinatario":payload["destinatario"]["nome"]});
    finish_write(
        &state,
        company,
        &actor,
        &headers,
        "correios.create",
        &body.idempotency_key,
        &value,
        "correios.prepostagem_created",
        value["id"].as_str(),
        Some(&label),
        &action,
    )
    .await?;
    Ok((StatusCode::CREATED, Json(value)).into_response())
}

async fn cancel_prepostagem(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<CancelBody>,
) -> ApiResult {
    let (company, actor) = context(&headers, &state, "POST", "operations.manage").await?;
    validate_idempotency_key(&body.idempotency_key)?;
    if !identifier_valid(&body.prepostagem_id, 1, 128) {
        return Err(fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Invalid pre-shipment ID",
        ));
    }
    let input = json!({"prepostagem_id":body.prepostagem_id});
    let replay = reserve(
        &state,
        company,
        "correios.cancel",
        &body.idempotency_key,
        &input,
    )
    .await?;
    if let Some(value) = replay {
        return Ok(Json(value).into_response());
    }
    let mut adapter_headers = headers.clone();
    adapter_headers.insert(
        "idempotency-key",
        body.idempotency_key
            .parse()
            .map_err(|_| fail(StatusCode::BAD_REQUEST, "invalid idempotency key"))?,
    );
    let response = adapter(
        &state,
        company,
        Method::DELETE,
        &format!("/prepostagens/{}", body.prepostagem_id),
        &adapter_headers,
        Vec::new(),
    )
    .await?;
    let (status, provider) = response_json(response).await?;
    if !status.is_success() {
        if status.is_client_error() {
            clear_reservation(&state, company, "correios.cancel", &body.idempotency_key).await?;
        }
        return Ok((status, Json(provider)).into_response());
    }
    let result = json!({"prepostagem_id":body.prepostagem_id,"request_accepted":true,"resultado_cancelamento":provider.get("resultadoCancelamento")});
    finish_write(
        &state,
        company,
        &actor,
        &headers,
        "correios.cancel",
        &body.idempotency_key,
        &result,
        "correios.prepostagem_cancelled",
        Some(&body.prepostagem_id),
        Some(&body.prepostagem_id),
        &json!({"resultado":provider}),
    )
    .await?;
    Ok(Json(result).into_response())
}

fn identifier_valid(value: &str, min: usize, max: usize) -> bool {
    let len = value.chars().count();
    (min..=max).contains(&len)
        && value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || b"_-".contains(&byte))
}

fn validate_idempotency_key(key: &str) -> Result<(), Response> {
    if identifier_valid(key, 16, 128) {
        Ok(())
    } else {
        Err(fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Invalid idempotency key",
        ))
    }
}

fn validate_create_payload(payload: &Value) -> Result<(), Response> {
    let err = || {
        fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Dados inválidos para emissão da pré-postagem.",
        )
    };
    let valid_string = |value: &Value, min: usize, max: usize| {
        value
            .as_str()
            .is_some_and(|s| (min..=max).contains(&s.chars().count()))
    };
    let party = |value: &Value| {
        valid_string(&value["nome"], 3, 50)
            && valid_string(&value["endereco"]["cep"], 8, 12)
            && valid_string(&value["endereco"]["logradouro"], 1, 50)
            && valid_string(&value["endereco"]["numero"], 1, 6)
            && valid_string(&value["endereco"]["bairro"], 1, 30)
            && valid_string(&value["endereco"]["cidade"], 1, 30)
            && valid_string(&value["endereco"]["uf"], 2, 2)
    };
    const FIELDS: &[&str] = &[
        "logistica_reversa",
        "codigo_servico",
        "remetente",
        "destinatario",
        "formato_objeto",
        "peso_gramas",
        "altura_cm",
        "largura_cm",
        "comprimento_cm",
        "diametro_cm",
        "solicitar_coleta",
        "observacao",
        "rfid_objeto",
        "chave_nfe",
        "numero_nota_fiscal",
        "valor_declarado",
        "itens_declaracao_conteudo",
        "ciente_objeto_nao_proibido",
        "prazo_postagem",
        "data_validade_log_reversa",
        "codigo_objeto_ida",
        "pedido_externo_origem",
        "emite_dce",
    ];
    if payload
        .as_object()
        .is_none_or(|object| object.keys().any(|key| !FIELDS.contains(&key.as_str())))
    {
        return Err(err());
    }
    if !valid_string(&payload["codigo_servico"], 4, 8)
        || !party(&payload["remetente"])
        || !party(&payload["destinatario"])
        || !["1", "2", "3"].contains(&payload["formato_objeto"].as_str().unwrap_or("2"))
        || payload["peso_gramas"]
            .as_i64()
            .is_none_or(|v| !(1..=30000).contains(&v))
        || payload["ciente_objeto_nao_proibido"] != true
    {
        return Err(err());
    }
    let format = payload["formato_objeto"].as_str().unwrap_or("2");
    let dimension = |field: &str| payload[field].as_i64().unwrap_or(0);
    if (format == "2"
        && ["altura_cm", "largura_cm", "comprimento_cm"]
            .iter()
            .any(|field| dimension(field) == 0))
        || (format == "3"
            && ["comprimento_cm", "diametro_cm"]
                .iter()
                .any(|field| dimension(field) == 0))
    {
        return Err(err());
    }
    for field in ["altura_cm", "largura_cm", "comprimento_cm", "diametro_cm"] {
        if !payload[field].is_null()
            && payload[field]
                .as_i64()
                .is_none_or(|v| !(0..=200).contains(&v))
        {
            return Err(err());
        }
    }
    if payload["valor_declarado"]
        .as_f64()
        .is_some_and(|v| !v.is_finite() || v < 0.0)
    {
        return Err(err());
    }
    if payload["logistica_reversa"] == true
        && payload["remetente"]["email"]
            .as_str()
            .is_none_or(str::is_empty)
    {
        return Err(err());
    }
    let nf_key: String = payload["chave_nfe"]
        .as_str()
        .unwrap_or("")
        .chars()
        .filter(char::is_ascii_digit)
        .collect();
    if !nf_key.is_empty() && nf_key.len() != 44 {
        return Err(err());
    }
    let items = payload["itens_declaracao_conteudo"]
        .as_array()
        .cloned()
        .unwrap_or_default();
    if items.is_empty()
        && nf_key.is_empty()
        && payload["numero_nota_fiscal"]
            .as_str()
            .is_none_or(str::is_empty)
    {
        return Err(err());
    }
    for item in items {
        if !valid_string(&item["conteudo"], 1, 60)
            || (!item["quantidade"].is_null() && !valid_string(&item["quantidade"], 1, 6))
            || !valid_string(&item["valor"], 1, 16)
            || item["valor"].as_str().is_some_and(|raw| {
                raw.replace(',', ".")
                    .parse::<f64>()
                    .map_or(true, |amount| !amount.is_finite() || amount < 0.0)
            })
        {
            return Err(err());
        }
    }
    Ok(())
}

fn normalized_create_payload(mut payload: Value) -> Value {
    let Some(object) = payload.as_object_mut() else {
        return payload;
    };
    for (field, default) in [
        ("logistica_reversa", json!(false)),
        ("formato_objeto", json!("2")),
        ("altura_cm", Value::Null),
        ("largura_cm", Value::Null),
        ("comprimento_cm", Value::Null),
        ("diametro_cm", Value::Null),
        ("solicitar_coleta", json!(false)),
        ("observacao", json!("")),
        ("rfid_objeto", json!("")),
        ("chave_nfe", json!("")),
        ("numero_nota_fiscal", json!("")),
        ("valor_declarado", json!(0.0)),
        ("itens_declaracao_conteudo", json!([])),
        ("prazo_postagem", Value::Null),
        ("data_validade_log_reversa", Value::Null),
        ("codigo_objeto_ida", Value::Null),
        ("pedido_externo_origem", Value::Null),
        ("emite_dce", json!("N")),
    ] {
        object.entry(field).or_insert(default);
    }
    if let Some(party) = object.get_mut("remetente").and_then(Value::as_object_mut) {
        normalize_party(party);
    }
    if let Some(party) = object
        .get_mut("destinatario")
        .and_then(Value::as_object_mut)
    {
        normalize_party(party);
    }
    if let Some(items) = object
        .get_mut("itens_declaracao_conteudo")
        .and_then(Value::as_array_mut)
    {
        for item in items {
            if let Some(item) = item.as_object_mut() {
                item.entry("quantidade").or_insert(json!("1"));
            }
        }
    }
    payload
}

fn normalize_party(party: &mut serde_json::Map<String, Value>) {
    for field in [
        "cpf_cnpj",
        "documento_estrangeiro",
        "email",
        "ddd_telefone",
        "telefone",
        "ddd_celular",
        "celular",
        "obs",
    ] {
        party.entry(field).or_insert(json!(""));
    }
    if let Some(address) = party.get_mut("endereco").and_then(Value::as_object_mut) {
        address.entry("complemento").or_insert(json!(""));
        address.entry("pais").or_insert(json!("Brasil"));
    }
}

async fn reserve(
    state: &AppState,
    company: i64,
    operation: &str,
    key: &str,
    payload: &Value,
) -> Result<Option<Value>, Response> {
    let canonical = serde_json::to_vec(payload).map_err(|_| internal())?;
    let hash = format!("{:x}", Sha256::digest(canonical));
    let mut tx = db(state.db.begin().await)?;
    let inserted = db(sqlx::query("INSERT INTO mcp_write_operations(company_id,operation,idempotency_key,payload_hash,created_at) VALUES($1,$2,$3,$4,now()) ON CONFLICT(company_id,operation,idempotency_key) DO NOTHING RETURNING idempotency_key")
        .bind(company).bind(operation).bind(key).bind(&hash).fetch_optional(&mut *tx).await)?.is_some();
    if inserted {
        db(tx.commit().await)?;
        return Ok(None);
    }
    let row = db(sqlx::query("SELECT payload_hash,response FROM mcp_write_operations WHERE company_id=$1 AND operation=$2 AND idempotency_key=$3 FOR UPDATE")
        .bind(company).bind(operation).bind(key).fetch_optional(&mut *tx).await)?.ok_or_else(|| fail(StatusCode::CONFLICT, "O estado da operação mudou durante esta tentativa."))?;
    let existing_hash: String = db(row.try_get("payload_hash"))?;
    let response: Option<Value> = db(row.try_get("response"))?;
    db(tx.commit().await)?;
    if existing_hash != hash {
        return Err(fail(
            StatusCode::CONFLICT,
            "Chave de idempotência já usada com outros dados.",
        ));
    }
    if response.is_none() {
        return Err(fail(
            StatusCode::LOCKED,
            "Confirme o estado da operação nos Correios antes de reenviar.",
        ));
    }
    Ok(response)
}

async fn clear_reservation(
    state: &AppState,
    company: i64,
    operation: &str,
    key: &str,
) -> Result<(), Response> {
    db(sqlx::query("DELETE FROM mcp_write_operations WHERE company_id=$1 AND operation=$2 AND idempotency_key=$3").bind(company).bind(operation).bind(key).execute(&state.db).await)?;
    Ok(())
}

async fn finish_write(
    state: &AppState,
    company: i64,
    actor: &str,
    headers: &HeaderMap,
    operation: &str,
    key: &str,
    result: &Value,
    action: &str,
    entity_id: Option<&str>,
    label: Option<&str>,
    changes: &Value,
) -> Result<(), Response> {
    let mut tx = db(state.db.begin().await)?;
    db(sqlx::query("UPDATE mcp_write_operations SET response=$4 WHERE company_id=$1 AND operation=$2 AND idempotency_key=$3")
        .bind(company).bind(operation).bind(key).bind(result).execute(&mut *tx).await)?;
    db(sqlx::query("INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,metadata_json,source_client,request_id,created_at) VALUES(now(),$1,'agent',$2,(SELECT name FROM \"user\" WHERE id=$2),$3,'correios_prepostagem',$4,$5,'success',$6,$7,'mcp',$8,now())")
        .bind(company).bind(actor).bind(action).bind(entity_id).bind(label).bind(changes.to_string()).bind(json!({"route":"bot-query/correios"}).to_string()).bind(headers.get("x-request-id").and_then(|v|v.to_str().ok())).execute(&mut *tx).await)?;
    db(tx.commit().await)?;
    Ok(())
}
