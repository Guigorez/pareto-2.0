//! Tenant scoped operation document endpoints compatible with the Python router.
use axum::{
    body::Body,
    extract::{DefaultBodyLimit, Multipart, Path, Query, State},
    http::{header, HeaderMap, HeaderValue, StatusCode},
    response::{IntoResponse, Response},
    routing::{delete, get, post},
    Json, Router,
};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use std::{
    path::{Path as FsPath, PathBuf},
    sync::Arc,
};

use crate::AppState;

#[path = "operation_costs.rs"]
mod operation_costs;
#[path = "operation_items.rs"]
mod operation_items;

// Bound the multipart request, including its framing.
const MAX_BODY: usize = 100 * 1024 * 1024;
const UPLOAD_DIR: &str = "uploads/purchase";

#[derive(Deserialize)]
struct UploadQuery {
    doc_type: String,
}

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(
            "/api/v1/purchase/operations/:operation_id/documents",
            get(list),
        )
        .route(
            "/api/v1/purchase/operations/:operation_id/documents/upload",
            post(upload).layer(DefaultBodyLimit::max(MAX_BODY)),
        )
        .route(
            "/api/v1/purchase/operations/documents/file/:filename",
            get(read_file),
        )
        .route(
            "/api/v1/purchase/operations/documents/:document_id",
            delete(remove),
        )
        .merge(operation_costs::router())
        .merge(operation_items::router())
}

fn internal() -> Response {
    (
        StatusCode::INTERNAL_SERVER_ERROR,
        Json(json!({"detail":"internal server error"})),
    )
        .into_response()
}
fn missing(message: &str) -> Response {
    (StatusCode::NOT_FOUND, Json(json!({"detail":message}))).into_response()
}
fn bad(message: &str) -> Response {
    (StatusCode::BAD_REQUEST, Json(json!({"detail":message}))).into_response()
}

async fn write_context(headers: &HeaderMap, state: &AppState) -> Result<(i64, String), Response> {
    let company = super::ctx(headers, state).await?;
    let subject = crate::authenticate(headers, state)
        .await
        .map_err(IntoResponse::into_response)?;
    super::require_capability(&state.db, company, &subject, "procurement.documents_manage").await?;
    let actor = crate::resolve_user_id(state, &subject)
        .await
        .map_err(IntoResponse::into_response)?;
    Ok((company, actor))
}
async fn operation_exists(
    state: &AppState,
    company: i64,
    operation: i32,
) -> Result<bool, Response> {
    sqlx::query_scalar(
        "SELECT EXISTS(SELECT 1 FROM purchase_import_operation WHERE company_id=$1 AND id=$2)",
    )
    .bind(company)
    .bind(operation)
    .fetch_one(&state.db)
    .await
    .map_err(|_| internal())
}
struct Document {
    id: i32,
    operation_id: i32,
    doc_type: String,
    file_name: String,
    file_url: String,
    uploaded_at: chrono::NaiveDateTime,
}

impl<'row> sqlx::FromRow<'row, sqlx::postgres::PgRow> for Document {
    fn from_row(row: &sqlx::postgres::PgRow) -> Result<Self, sqlx::Error> {
        Ok(Self {
            id: row.try_get("id")?,
            operation_id: row.try_get("operation_id")?,
            doc_type: row.try_get("doc_type")?,
            file_name: row.try_get("file_name")?,
            file_url: row.try_get("file_url")?,
            uploaded_at: row.try_get("uploaded_at")?,
        })
    }
}

impl Document {
    fn body(&self) -> Value {
        json!({
            "id": self.id, "operation_id": self.operation_id, "doc_type": self.doc_type,
            "file_name": self.file_name, "file_url": self.file_url, "uploaded_at": self.uploaded_at
        })
    }
}

async fn audit(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    company: i64,
    actor: &str,
    headers: &HeaderMap,
    action: &str,
    document: &Document,
) -> Result<(), sqlx::Error> {
    let changes = json!({
        "operation_id": document.operation_id,
        "doc_type": document.doc_type,
        "file_name": document.file_name,
    });
    sqlx::query(
        r#"INSERT INTO audit_events
           (occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,
            entity_type,entity_id,entity_label_snapshot,outcome,changes_json,source_client,request_id,created_at)
           VALUES (now(),$1,'user',$2,(SELECT name FROM "user" WHERE id=$2),$3,
                   'operation_document',$4,$5,'success',$6,'web',$7,now())"#,
    )
    .bind(company)
    .bind(actor)
    .bind(action)
    .bind(document.id.to_string())
    .bind(&document.file_name)
    .bind(changes.to_string())
    .bind(headers.get("x-request-id").and_then(|value| value.to_str().ok()))
    .execute(&mut **tx)
    .await?;
    Ok(())
}

fn file_url(filename: &str) -> String {
    format!("/api/v1/purchase/operations/documents/file/{filename}")
}

fn is_file_segment(filename: &str) -> bool {
    !filename.contains(['/', '\\'])
        && FsPath::new(filename)
            .file_name()
            .and_then(|name| name.to_str())
            == Some(filename)
}

async fn list(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(operation): Path<i32>,
) -> Response {
    let company = match super::ctx(&headers, &state).await {
        Ok(c) => c,
        Err(e) => return e,
    };
    match operation_exists(&state, company, operation).await {
        Ok(true) => {}
        Ok(false) => return missing("Operação não encontrada."),
        Err(e) => return e,
    }
    match sqlx::query_as::<_, Document>("SELECT d.* FROM purchase_operation_document d JOIN purchase_import_operation o ON o.id=d.operation_id WHERE o.company_id=$1 AND d.operation_id=$2 ORDER BY d.uploaded_at DESC,d.id DESC")
        .bind(company).bind(operation).fetch_all(&state.db).await {
        Ok(rows)=>Json(Value::Array(rows.iter().map(Document::body).collect())).into_response(), Err(_)=>internal()
    }
}

async fn upload(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(operation): Path<i32>,
    Query(query): Query<UploadQuery>,
    mut multipart: Multipart,
) -> Response {
    let (company, actor) = match write_context(&headers, &state).await {
        Ok(v) => v,
        Err(e) => return e,
    };
    match operation_exists(&state, company, operation).await {
        Ok(true) => {}
        Ok(false) => return missing("Operação não encontrada."),
        Err(e) => return e,
    }
    let mut filename = None;
    let mut bytes = Vec::new();
    while let Some(mut field) = match multipart.next_field().await {
        Ok(f) => f,
        Err(_) => return bad("multipart invalido"),
    } {
        if field.name() != Some("file") {
            continue;
        }
        filename = field.file_name().map(str::to_owned);
        loop {
            match field.chunk().await {
                Ok(Some(chunk)) => bytes.extend_from_slice(&chunk),
                Ok(None) => break,
                Err(_) => return bad("upload invalido"),
            }
        }
        break;
    }
    let Some(original) = filename else {
        return bad("file field is required");
    };
    if original.trim().is_empty() {
        return bad("file field is required");
    }
    let original = FsPath::new(&original)
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("upload")
        .to_owned();
    let mut random = [0u8; 16];
    if getrandom::getrandom(&mut random).is_err() {
        return internal();
    }
    let token = random
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect::<String>();
    let extension = FsPath::new(&original)
        .extension()
        .and_then(|value| value.to_str())
        .filter(|extension| {
            !extension.is_empty()
                && extension.len() <= 8
                && extension.bytes().all(|byte| byte.is_ascii_alphanumeric())
        });
    let stored =
        extension.map_or_else(|| token.clone(), |extension| format!("{token}.{extension}"));
    let dir = PathBuf::from(UPLOAD_DIR);
    if std::fs::create_dir_all(&dir).is_err() {
        return internal();
    }
    let target = dir.join(&stored);
    let temp = dir.join(format!(".{stored}.tmp"));
    if std::fs::write(&temp, &bytes).is_err() {
        let _ = std::fs::remove_file(&temp);
        return internal();
    }
    let url = file_url(&stored);
    let mut tx = match state.db.begin().await {
        Ok(tx) => tx,
        Err(_) => {
            let _ = std::fs::remove_file(&temp);
            return internal();
        }
    };
    let row=match sqlx::query_as::<_, Document>("INSERT INTO purchase_operation_document(operation_id,doc_type,file_name,file_url,uploaded_at) SELECT id,$3,$4,$5,timezone('UTC',now()) FROM purchase_import_operation WHERE company_id=$1 AND id=$2 RETURNING *")
        .bind(company).bind(operation).bind(query.doc_type).bind(&original).bind(&url).fetch_optional(&mut *tx).await {
        Ok(Some(row)) => row,
        Ok(None) => {let _=std::fs::remove_file(&temp);return missing("Operação não encontrada.")}
        Err(_) => {let _=std::fs::remove_file(&temp);return internal()}
    };
    if audit(
        &mut tx,
        company,
        &actor,
        &headers,
        "purchase.operation_document_uploaded",
        &row,
    )
    .await
    .is_err()
    {
        let _ = std::fs::remove_file(&temp);
        return internal();
    }
    if std::fs::rename(&temp, &target).is_err() {
        let _ = std::fs::remove_file(&temp);
        return internal();
    }
    if tx.commit().await.is_err() {
        let _ = std::fs::remove_file(&target);
        return internal();
    }
    Json(row.body()).into_response()
}

async fn read_file(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(filename): Path<String>,
) -> Response {
    let company = match super::ctx(&headers, &state).await {
        Ok(c) => c,
        Err(e) => return e,
    };
    if !is_file_segment(&filename) {
        return missing("File not found");
    }
    let exists=sqlx::query_scalar::<_,bool>("SELECT EXISTS(SELECT 1 FROM purchase_operation_document d JOIN purchase_import_operation o ON o.id=d.operation_id WHERE o.company_id=$1 AND d.file_url=$2)")
        .bind(company).bind(file_url(&filename)).fetch_one(&state.db).await;
    match exists {
        Ok(true) => {}
        Ok(false) => return missing("File not found"),
        Err(_) => return internal(),
    }
    let path = PathBuf::from(UPLOAD_DIR).join(&filename);
    match std::fs::read(path) {
        Ok(data) => {
            let mut response = Response::new(Body::from(data));
            let content_type = if filename.to_ascii_lowercase().ends_with(".pdf") {
                "application/pdf"
            } else {
                "application/octet-stream"
            };
            response
                .headers_mut()
                .insert(header::CONTENT_TYPE, HeaderValue::from_static(content_type));
            response
        }
        Err(_) => missing("File not found"),
    }
}

async fn remove(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(document): Path<i32>,
) -> Response {
    let (company, actor) = match write_context(&headers, &state).await {
        Ok(v) => v,
        Err(e) => return e,
    };
    let mut tx = match state.db.begin().await {
        Ok(tx) => tx,
        Err(_) => return internal(),
    };
    let row=match sqlx::query_as::<_, Document>("SELECT d.* FROM purchase_operation_document d JOIN purchase_import_operation o ON o.id=d.operation_id WHERE o.company_id=$1 AND d.id=$2 FOR UPDATE OF d")
        .bind(company).bind(document).fetch_optional(&mut *tx).await {Ok(Some(r))=>r,Ok(None)=>return missing("Document not found"),Err(_)=>return internal()};
    let filename = row.file_url.rsplit('/').next().unwrap_or("");
    if !is_file_segment(filename) {
        return internal();
    }
    if audit(
        &mut tx,
        company,
        &actor,
        &headers,
        "purchase.operation_document_deleted",
        &row,
    )
    .await
    .is_err()
    {
        return internal();
    }
    let path = PathBuf::from(UPLOAD_DIR).join(filename);
    let backup = PathBuf::from(UPLOAD_DIR).join(format!(".{filename}.delete-tmp"));
    let had_file = path.exists();
    if had_file && std::fs::rename(&path, &backup).is_err() {
        return internal();
    }
    if sqlx::query("DELETE FROM purchase_operation_document WHERE id=$1")
        .bind(document)
        .execute(&mut *tx)
        .await
        .is_err()
    {
        if had_file {
            let _ = std::fs::rename(&backup, &path);
        }
        return internal();
    }
    if tx.commit().await.is_err() {
        if had_file {
            let _ = std::fs::rename(&backup, &path);
        }
        return internal();
    }
    if had_file {
        let _ = std::fs::remove_file(backup);
    }
    Json(json!({"ok":true})).into_response()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn path_segments_cannot_escape_upload_directory() {
        for name in ["../secret", "..\\secret", "/tmp/x"] {
            assert!(!is_file_segment(name));
        }
    }
}
