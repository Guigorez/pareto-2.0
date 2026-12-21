//! Public HTTP infrastructure shared by the Rust API.
//!
//! The OpenAPI document intentionally describes only routes mounted by this
//! Rust application. Python-only handlers are not implied by this document.

use axum::{
    body::Body,
    http::Request,
    middleware::Next,
    response::{Html, Response},
    routing::get,
    Json, Router,
};
use chrono::{SecondsFormat, Utc};
use serde_json::{json, Value};
use std::sync::{Arc, OnceLock};

mod observability;
mod aurora_openapi;

pub(crate) fn router() -> Router<Arc<crate::AppState>> {
    Router::new()
        .route("/", get(root))
        .route("/health", get(health))
        .route("/api/v1/health", get(health))
        .route("/docs", get(swagger_ui).head(swagger_ui))
        .route("/redoc", get(redoc).head(redoc))
        .route(
            "/docs/oauth2-redirect",
            get(oauth2_redirect).head(oauth2_redirect),
        )
        .route("/api/v1/openapi.json", get(openapi).head(openapi))
        .merge(observability::router())
}

async fn root() -> Json<Value> {
    Json(json!({
        "app": "Pareto 2.0 API",
        "status": "operational",
        "version": "2.4.0",
        "docs": "/docs"
    }))
}

async fn health() -> Json<Value> {
    Json(json!({
        "status": "ok",
        "timestamp": Utc::now().to_rfc3339_opts(SecondsFormat::AutoSi, false)
    }))
}

async fn openapi() -> Json<Value> {
    Json(openapi_document())
}

fn openapi_document() -> Value {
    static DOCUMENT: OnceLock<Value> = OnceLock::new();
    DOCUMENT.get_or_init(build_openapi_document).clone()
}

fn build_openapi_document() -> Value {
    let mut document = json!({
        "openapi": "3.1.0",
        "info": {
            "title": "Pareto Rust API",
            "version": "0.1.0",
            "description": "Rotas atualmente montadas pelo servidor Rust. Rotas disponíveis somente no backend Python não são anunciadas aqui."
        },
        "servers": [{ "url": "/" }],
        "paths": {
            "/": { "get": { "operationId": "root", "summary": "Identificação do serviço", "responses": { "200": { "description": "Serviço ativo", "content": { "application/json": { "schema": { "type": "object", "properties": { "app": { "type": "string" }, "status": { "type": "string" }, "version": { "type": "string" }, "docs": { "type": "string" } }, "required": ["app", "status", "version", "docs"] } } } } } } },
            "/health": { "get": { "operationId": "health", "summary": "Saúde da API", "responses": { "200": { "description": "Processo disponível", "content": { "application/json": { "schema": { "$ref": "#/components/schemas/Health" } } } } } } },
            "/api/v1/health": { "get": { "operationId": "apiV1Health", "summary": "Saúde da API (compatibilidade)", "responses": { "200": { "description": "Processo disponível", "content": { "application/json": { "schema": { "$ref": "#/components/schemas/Health" } } } } } } },
            "/api/v1/sales/dashboard": { "get": { "operationId": "salesDashboard", "summary": "Painel de vendas migrado", "security": [{ "BearerAuth": [] }], "parameters": [{ "name": "x-company-slug", "in": "header", "required": true, "schema": { "type": "string" } }], "responses": { "200": { "description": "Painel da empresa autorizada" }, "401": { "description": "Token ausente ou inválido" }, "403": { "description": "Acesso à empresa negado" } } } }
        },
        "components": {
            "securitySchemes": { "BearerAuth": { "type": "http", "scheme": "bearer", "bearerFormat": "JWT" } },
            "schemas": { "Health": { "type": "object", "properties": { "status": { "type": "string", "const": "ok" }, "timestamp": { "type": "string", "format": "date-time" } }, "required": ["status", "timestamp"] } }
        }
    });
    aurora_openapi::extend(&mut document["paths"]);
    document
}

async fn swagger_ui() -> Html<&'static str> {
    Html(
        r#"<!doctype html><html><head><meta charset="utf-8"><title>Pareto Rust API</title><link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css"></head><body><div id="swagger-ui"></div><script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script><script>SwaggerUIBundle({url:'/api/v1/openapi.json',dom_id:'#swagger-ui',oauth2RedirectUrl:window.location.origin+'/docs/oauth2-redirect'});</script></body></html>"#,
    )
}

async fn redoc() -> Html<&'static str> {
    Html(
        r#"<!doctype html><html><head><meta charset="utf-8"><title>Pareto Rust API</title></head><body><redoc spec-url="/api/v1/openapi.json"></redoc><script src="https://cdn.redoc.ly/redoc/latest/bundles/redoc.standalone.js"></script></body></html>"#,
    )
}

async fn oauth2_redirect() -> Html<&'static str> {
    Html(
        r#"<!doctype html><html><head><meta charset="utf-8"><title>OAuth2 redirect</title></head><body><script>;(function(){var m=window.location.hash.substring(1),p={},r=/([^&=]+)=([^&]*)/g,x;while((x=r.exec(m)))p[decodeURIComponent(x[1])]=decodeURIComponent(x[2]);if(window.opener)window.opener.postMessage({type:'oauth2-redirect',response:p},window.location.origin);window.close()})();</script></body></html>"#,
    )
}

pub(crate) fn register_app_state(state: &Arc<crate::AppState>) {
    observability::register_app_state(state);
}

/// Adds the optional timing header consumed by the technical console.
pub(crate) async fn process_time(request: Request<Body>, next: Next) -> Response {
    let meta = observability::capture_request_meta(&request);
    let started = std::time::Instant::now();
    let mut response = next.run(request).await;
    let elapsed = started.elapsed().as_secs_f64();
    if let Ok(value) = elapsed.to_string().parse() {
        response.headers_mut().insert("x-process-time", value);
    }
    let status = response.status().as_u16();
    if let Some(meta) = meta {
        let elapsed_ms = elapsed * 1000.0;
        if meta.requires_background_resolution(status) {
            // Never block the HTTP response on JWT re-verification and identity lookups.
            tokio::spawn(async move {
                observability::record_response(meta, status, elapsed_ms).await;
            });
        } else {
            observability::record_response(meta, status, elapsed_ms).await;
        }
    }
    response
}

#[cfg(test)]
#[path = "infra_http/tests.rs"]
mod tests;
