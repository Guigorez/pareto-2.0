use super::support::{bad_request, internal, require};
use crate::AppState;
use axum::{
    body::{to_bytes, Body},
    extract::{Path, Request, State},
    http::{HeaderMap, Method, StatusCode},
    response::{IntoResponse, Response},
    routing::{delete, get},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use serde_json::json;
use sqlx::Row;
use std::{env, sync::Arc};
const PRESETS_KEY: &str = "correios_embalagens_presets";
pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/correios/setup", get(forward))
        .route("/api/v1/correios/cep/:cep", get(forward))
        .route("/api/v1/correios/pedidos/buscar", get(forward))
        .route("/api/v1/correios/prepostagens", get(forward).post(forward))
        .route("/api/v1/correios/prepostagens/rotulo/pdf", get(forward))
        .route(
            "/api/v1/correios/prepostagens/nota-fiscal/pdf",
            get(forward),
        )
        .route("/api/v1/correios/prepostagens/:id/declaracao", get(forward))
        .route("/api/v1/correios/prepostagens/:id", delete(forward))
        .route("/api/v1/correios/rastreio/:code", get(forward))
        .route("/api/v1/correios/embalagens", get(presets).post(add_preset))
        .route(
            "/api/v1/correios/embalagens/:preset_id",
            delete(remove_preset),
        )
}
async fn forward(State(s): State<Arc<AppState>>, req: Request) -> Result<Response, Response> {
    let headers = req.headers().clone();
    let path = req.uri().path().to_string();
    let method = req.method().clone();
    let query = req.uri().query().map(str::to_owned);
    let write = method != Method::GET;
    let capability = if write {
        "operations.manage"
    } else {
        "operations.view"
    };
    let (company, _) = require(&headers, &s, capability).await?;
    if write
        && headers
            .get("idempotency-key")
            .and_then(|x| x.to_str().ok())
            .is_none_or(|x| x.trim().is_empty())
    {
        return Err(bad_request(
            "Idempotency-Key is required for Correios mutations",
        ));
    }
    let mut adapter_path = path
        .strip_prefix("/api/v1/correios")
        .unwrap_or("")
        .to_owned();
    if let Some(q) = query {
        adapter_path.push('?');
        adapter_path.push_str(&q);
    }
    let body = to_bytes(req.into_body(), 4 * 1024 * 1024)
        .await
        .map_err(|_| bad_request("request body too large"))?;
    adapter_request(&s, company, method, &adapter_path, &headers, body).await
}

/// Forward a tenant-authorized Bot Correios operation through the same local
/// adapter boundary as the first-party Correios routes.
pub(crate) async fn adapter_request(
    s: &AppState,
    company: i64,
    method: Method,
    path_and_query: &str,
    headers: &HeaderMap,
    body: axum::body::Bytes,
) -> Result<Response, Response> {
    let base = env::var("CORREIOS_ADAPTER_URL").map_err(|_| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({"detail":"Correios adapter is not configured"})),
        )
            .into_response()
    })?;
    if !(base.starts_with("http://127.0.0.1:")
        || base.starts_with("http://localhost:")
        || base.starts_with("http://[::1]:"))
    {
        return Err((
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({"detail":"Correios adapter must be a loopback service"})),
        )
            .into_response());
    }
    let url = format!("{}{}", base.trim_end_matches('/'), path_and_query);
    let mut call = s
        .client
        .request(method, &url)
        .header("x-company-id", company.to_string());
    for key in ["content-type", "accept", "idempotency-key"] {
        if let Some(v) = headers.get(key) {
            call = call.header(key, v);
        }
    }
    let upstream = call.body(body).send().await.map_err(|_| {
        (
            StatusCode::BAD_GATEWAY,
            Json(json!({"detail":"Correios adapter unavailable"})),
        )
            .into_response()
    })?;
    let status =
        StatusCode::from_u16(upstream.status().as_u16()).unwrap_or(StatusCode::BAD_GATEWAY);
    let mut b = Response::builder().status(status);
    for key in ["content-type", "content-disposition", "cache-control"] {
        if let Some(v) = upstream.headers().get(key) {
            b = b.header(key, v);
        }
    }
    let bytes = upstream.bytes().await.map_err(|_| internal())?;
    b.body(Body::from(bytes)).map_err(|_| internal())
}
#[derive(Serialize, Deserialize, Clone)]
pub(crate) struct Preset {
    id: String,
    nome: String,
    formato_objeto: String,
    altura_cm: i32,
    largura_cm: i32,
    comprimento_cm: i32,
    diametro_cm: i32,
    peso_gramas: i32,
    valor_padrao: Option<f64>,
}
#[derive(Deserialize)]
struct NewPreset {
    nome: String,
    #[serde(default = "fmt")]
    formato_objeto: String,
    #[serde(default)]
    altura_cm: i32,
    #[serde(default)]
    largura_cm: i32,
    #[serde(default)]
    comprimento_cm: i32,
    #[serde(default)]
    diametro_cm: i32,
    peso_gramas: i32,
    valor_padrao: Option<f64>,
}
fn fmt() -> String {
    "2".into()
}
const DEFAULTS: &str = r#"[{"id":"preset-12l","nome":"12L","formato_objeto":"2","altura_cm":45,"largura_cm":40,"comprimento_cm":50,"diametro_cm":0,"peso_gramas":8000,"valor_padrao":449.9},{"id":"preset-2l","nome":"2L","formato_objeto":"2","altura_cm":28,"largura_cm":25,"comprimento_cm":25,"diametro_cm":0,"peso_gramas":2500,"valor_padrao":169.9},{"id":"preset-2-5l","nome":"2,5L","formato_objeto":"2","altura_cm":29,"largura_cm":25,"comprimento_cm":32,"diametro_cm":0,"peso_gramas":3000,"valor_padrao":199.9},{"id":"preset-4-5l","nome":"4,5L","formato_objeto":"2","altura_cm":35,"largura_cm":35,"comprimento_cm":32,"diametro_cm":0,"peso_gramas":4300,"valor_padrao":249.9},{"id":"preset-8l","nome":"8L","formato_objeto":"2","altura_cm":35,"largura_cm":36,"comprimento_cm":43,"diametro_cm":0,"peso_gramas":6200,"valor_padrao":329.9}]"#;
pub(crate) async fn get_presets(s: &AppState, c: i64) -> Result<Vec<Preset>, Response> {
    let row = sqlx::query("SELECT value FROM app_config WHERE company_id=$1 AND key=$2")
        .bind(c)
        .bind(PRESETS_KEY)
        .fetch_optional(&s.db)
        .await
        .map_err(|_| internal())?;
    if let Some(r) = row {
        let raw = r.try_get::<String, _>("value").map_err(|_| internal())?;
        if let Ok(p) = serde_json::from_str(&raw) {
            return Ok(p);
        }
    }
    let defaults: Vec<Preset> = serde_json::from_str(DEFAULTS).map_err(|_| internal())?;
    save(s, c, &defaults).await?;
    Ok(defaults)
}
async fn presets(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Vec<Preset>>, Response> {
    let (c, _) = require(&headers, &s, "operations.view").await?;
    Ok(Json(get_presets(&s, c).await?))
}
async fn save(s: &AppState, c: i64, p: &[Preset]) -> Result<(), Response> {
    let raw = serde_json::to_string(p).map_err(|_| internal())?;
    sqlx::query("INSERT INTO app_config(company_id,key,value,description) VALUES($1,$2,$3,'Correios packaging presets') ON CONFLICT(company_id,key) DO UPDATE SET value=EXCLUDED.value").bind(c).bind(PRESETS_KEY).bind(raw).execute(&s.db).await.map_err(|_|internal())?;
    Ok(())
}
async fn add_preset(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(n): Json<NewPreset>,
) -> Result<Json<Vec<Preset>>, Response> {
    let (c, _) = require(&headers, &s, "operations.manage").await?;
    if n.nome.trim().is_empty()
        || n.peso_gramas < 1
        || n.peso_gramas > 30000
        || !["1", "2", "3"].contains(&n.formato_objeto.as_str())
        || [n.altura_cm, n.largura_cm, n.comprimento_cm, n.diametro_cm]
            .iter()
            .any(|v| *v < 0 || *v > 200)
        || n.valor_padrao.is_some_and(|v| !v.is_finite() || v < 0.)
    {
        return Err(bad_request("invalid packaging preset"));
    }
    let mut tx = s.db.begin().await.map_err(|_| internal())?;
    sqlx::query("SELECT pg_advisory_xact_lock($1)")
        .bind(c as i64)
        .execute(&mut *tx)
        .await
        .map_err(|_| internal())?;
    let mut all = get_presets(&s, c).await?;
    let suffix = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_err(|_| internal())?
        .as_nanos();
    all.push(Preset {
        id: format!("preset-{suffix}"),
        nome: n.nome.trim().to_owned(),
        formato_objeto: n.formato_objeto,
        altura_cm: n.altura_cm,
        largura_cm: n.largura_cm,
        comprimento_cm: n.comprimento_cm,
        diametro_cm: n.diametro_cm,
        peso_gramas: n.peso_gramas,
        valor_padrao: n.valor_padrao,
    });
    save(&s, c, &all).await?;
    tx.commit().await.map_err(|_| internal())?;
    Ok(Json(all))
}
async fn remove_preset(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> Result<Json<Vec<Preset>>, Response> {
    let (c, _) = require(&headers, &s, "operations.manage").await?;
    let mut tx = s.db.begin().await.map_err(|_| internal())?;
    sqlx::query("SELECT pg_advisory_xact_lock($1)")
        .bind(c as i64)
        .execute(&mut *tx)
        .await
        .map_err(|_| internal())?;
    let mut all = get_presets(&s, c).await?;
    let n = all.len();
    all.retain(|x| x.id != id);
    if all.len() == n {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({"detail":"Embalagem não encontrada"})),
        )
            .into_response());
    }
    save(&s, c, &all).await?;
    tx.commit().await.map_err(|_| internal())?;
    Ok(Json(all))
}
