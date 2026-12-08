//! Upload, parsing and serving of finance attachments and boleto documents.
//! Paths and response fields mirror the legacy finance router.

mod parser;

use axum::{
    extract::{Multipart, Path, State},
    http::{header, HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use chrono::{DateTime, Utc};
use serde::Serialize;
use serde_json::json;
use std::{
    path::{Path as FsPath, PathBuf},
    sync::Arc,
};

use crate::{authenticate, authorized_company, AppState};

const MAX_SIZE: usize = 5 * 1024 * 1024;
const UPLOAD_DIR: &str = "uploads/finance";

#[derive(Debug)]
enum BoletoError {
    Unauthorized,
    Forbidden,
    BadRequest(String),
    NotFound,
    Internal,
}

impl IntoResponse for BoletoError {
    fn into_response(self) -> Response {
        let (status, detail) = match self {
            Self::Unauthorized => (
                StatusCode::UNAUTHORIZED,
                "authentication required or invalid".to_owned(),
            ),
            Self::Forbidden => (
                StatusCode::FORBIDDEN,
                "finance capability required".to_owned(),
            ),
            Self::BadRequest(message) => (StatusCode::BAD_REQUEST, message),
            Self::NotFound => (StatusCode::NOT_FOUND, "File not found".to_owned()),
            Self::Internal => (
                StatusCode::INTERNAL_SERVER_ERROR,
                "internal server error".to_owned(),
            ),
        };
        (status, Json(json!({"detail": detail}))).into_response()
    }
}

type ApiResult<T> = Result<T, BoletoError>;

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/finance/upload", post(upload_file))
        .route("/api/v1/finance/parse-boleto", post(parse_boleto))
        .route("/api/v1/finance/boletos/parse", post(parse_boleto))
        .route(
            "/api/v1/finance/uploads/:company_id/:filename",
            get(get_uploaded_file),
        )
}

async fn require_capability(
    headers: &HeaderMap,
    state: &AppState,
    company_id: i64,
    capability: &str,
) -> ApiResult<()> {
    let subject = authenticate(headers, state)
        .await
        .map_err(|_| BoletoError::Unauthorized)?;
    let allowed = sqlx::query_scalar::<_, bool>(
        r#"SELECT
          EXISTS (
            SELECT 1 FROM account a JOIN "user" u ON u.id=a."userId"
            JOIN user_access_role_assignments ura ON ura.user_id=u.id
            JOIN access_role_capabilities arc ON arc.role_id=ura.role_id
            JOIN access_capabilities ac ON ac.id=arc.capability_id
            WHERE a."accountId"=$1 AND a."providerId"='clerk'
              AND ura.company_id=$2 AND ura.is_active=TRUE
              AND (ura.starts_at IS NULL OR ura.starts_at<=now())
              AND (ura.ends_at IS NULL OR ura.ends_at>now()) AND ac.key=$3
          ) OR EXISTS (
            SELECT 1 FROM account a JOIN "user" u ON u.id=a."userId"
            JOIN team_members tm ON tm.user_id=u.id
            JOIN team_companies tc ON tc.team_id=tm.team_id AND tc.company_id=$2
            JOIN user_access_role_assignments ura ON ura.user_id=u.id AND ura.company_id=$2
            JOIN access_role_capabilities arc ON arc.role_id=ura.role_id
            JOIN access_capabilities ac ON ac.id=arc.capability_id
            WHERE a."accountId"=$1 AND a."providerId"='clerk'
              AND tm.is_active=TRUE AND ura.is_active=TRUE
              AND (ura.starts_at IS NULL OR ura.starts_at<=now())
              AND (ura.ends_at IS NULL OR ura.ends_at>now()) AND ac.key=$3
          ) OR EXISTS (
            SELECT 1 FROM account a JOIN "user" u ON u.id=a."userId"
            WHERE a."accountId"=$1 AND a."providerId"='clerk'
              AND lower(coalesce(u.role,'')) IN ('admin','administrator','administrador')
          )"#,
    )
    .bind(subject)
    .bind(company_id)
    .bind(capability)
    .fetch_one(&state.db)
    .await
    .map_err(|_| BoletoError::Internal)?;
    if allowed {
        Ok(())
    } else {
        Err(BoletoError::Forbidden)
    }
}

#[derive(Serialize)]
struct Attachment {
    name: String,
    url: String,
}

#[derive(Serialize)]
struct BoletoData {
    #[serde(rename = "type")]
    kind: String,
    barcode: String,
    barcode_formatted: String,
    barcode_44: Option<String>,
    bank_code: Option<String>,
    bank_name: Option<String>,
    due_date: Option<String>,
    amount: f64,
    beneficiary: Option<String>,
    cnpj: Option<String>,
    payer_name: Option<String>,
    payer_cnpj: Option<String>,
    is_valid: bool,
}

#[derive(Serialize)]
struct BoletoParseResponse {
    success: bool,
    message: String,
    attachment: Attachment,
    boleto: Option<BoletoData>,
}

fn extension(filename: &str) -> &str {
    FsPath::new(filename)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
}

fn validate_extension(filename: &str) -> ApiResult<&'static str> {
    match extension(filename).to_ascii_lowercase().as_str() {
        "pdf" => Ok(".pdf"),
        "png" => Ok(".png"),
        "jpg" => Ok(".jpg"),
        "jpeg" => Ok(".jpeg"),
        _ => Err(BoletoError::BadRequest(
            "Extensão não permitida. Use: .pdf, .png, .jpg, .jpeg".into(),
        )),
    }
}

async fn receive_file(mut multipart: Multipart) -> ApiResult<(String, Vec<u8>)> {
    while let Some(mut field) = multipart
        .next_field()
        .await
        .map_err(|_| BoletoError::BadRequest("invalid multipart form".into()))?
    {
        if field.name() != Some("file") {
            continue;
        }
        let filename = field
            .file_name()
            .filter(|n| !n.trim().is_empty())
            .unwrap_or("upload")
            .to_owned();
        let safe_filename = FsPath::new(&filename)
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("upload")
            .to_owned();
        validate_extension(&safe_filename)?;
        let mut bytes = Vec::new();
        while let Some(chunk) = field
            .chunk()
            .await
            .map_err(|_| BoletoError::BadRequest("invalid upload".into()))?
        {
            if bytes.len().saturating_add(chunk.len()) > MAX_SIZE {
                return Err(BoletoError::BadRequest(
                    "Arquivo muito grande (máx 5MB)".into(),
                ));
            }
            bytes.extend_from_slice(&chunk);
        }
        return Ok((safe_filename, bytes));
    }
    Err(BoletoError::BadRequest("file field is required".into()))
}

fn persist(company_id: i64, safe_filename: &str, bytes: &[u8]) -> ApiResult<Attachment> {
    let company_dir = PathBuf::from(UPLOAD_DIR).join(company_id.to_string());
    std::fs::create_dir_all(&company_dir).map_err(|_| BoletoError::Internal)?;
    let timestamp = DateTime::<Utc>::from(std::time::SystemTime::now()).timestamp();
    let filename = format!("{timestamp}_{safe_filename}");
    std::fs::write(company_dir.join(&filename), bytes).map_err(|_| BoletoError::Internal)?;
    Ok(Attachment {
        name: safe_filename.to_owned(),
        url: format!("/api/v1/finance/uploads/{company_id}/{filename}"),
    })
}

async fn upload_file(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    multipart: Multipart,
) -> ApiResult<Json<Attachment>> {
    let company_id = authorized_company(&headers, &state)
        .await
        .map_err(map_auth_error)?;
    require_capability(&headers, &state, company_id, "finance.manage").await?;
    let (filename, bytes) = receive_file(multipart).await?;
    Ok(Json(persist(company_id, &filename, &bytes)?))
}

async fn parse_boleto(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    multipart: Multipart,
) -> ApiResult<Json<BoletoParseResponse>> {
    let company_id = authorized_company(&headers, &state)
        .await
        .map_err(map_auth_error)?;
    require_capability(&headers, &state, company_id, "finance.boleto_parse").await?;
    let (filename, bytes) = receive_file(multipart).await?;
    let attachment = persist(company_id, &filename, &bytes)?;
    let parsed = if extension(&filename).eq_ignore_ascii_case("pdf") {
        parser::parse_pdf(&bytes)
    } else {
        // The legacy optical reader accepts images. The shared Rust engine currently parses textual PDFs only.
        None
    };
    let (success, message) = if parsed.is_some() {
        (true, "Boleto identificado e decodificado com sucesso.")
    } else {
        (
            true,
            "Arquivo anexado com sucesso (nenhum código de barras identificado automaticamente).",
        )
    };
    Ok(Json(BoletoParseResponse {
        success,
        message: message.into(),
        attachment,
        boleto: parsed,
    }))
}

async fn get_uploaded_file(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((company_id, filename)): Path<(i64, String)>,
) -> ApiResult<Response> {
    let user_company = authorized_company(&headers, &state)
        .await
        .map_err(map_auth_error)?;
    if user_company != company_id {
        return Err(BoletoError::Forbidden);
    }
    if filename.contains('/') || filename.contains('\\') || filename == "." || filename == ".." {
        return Err(BoletoError::NotFound);
    }
    let path = PathBuf::from(UPLOAD_DIR)
        .join(company_id.to_string())
        .join(&filename);
    let bytes = std::fs::read(path).map_err(|e| {
        if e.kind() == std::io::ErrorKind::NotFound {
            BoletoError::NotFound
        } else {
            BoletoError::Internal
        }
    })?;
    let content_type = match extension(&filename).to_ascii_lowercase().as_str() {
        "pdf" => "application/pdf",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        _ => "application/octet-stream",
    };
    let mut response = bytes.into_response();
    response.headers_mut().insert(
        header::CONTENT_TYPE,
        content_type.parse().map_err(|_| BoletoError::Internal)?,
    );
    Ok(response)
}

fn map_auth_error(error: crate::ApiError) -> BoletoError {
    match error {
        crate::ApiError::Unauthorized => BoletoError::Unauthorized,
        crate::ApiError::BadRequest(message) => BoletoError::BadRequest(message),
        _ => BoletoError::Forbidden,
    }
}
