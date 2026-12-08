//! Purchasing product photos, preserving the URL served by the Python API.

use axum::{
    body::Body,
    extract::{DefaultBodyLimit, Multipart, Path, State},
    http::{header, HeaderMap, HeaderValue, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use serde_json::json;
use std::{
    env,
    ffi::OsStr,
    fs::{self, OpenOptions},
    io::Write,
    path::{Path as FsPath, PathBuf},
    sync::Arc,
};

use crate::{authorized_company, AppState};

const MAX_FILE_SIZE: usize = 10 * 1024 * 1024;
// The body cap includes multipart headers and boundaries in addition to file bytes.
const MAX_REQUEST_SIZE: usize = MAX_FILE_SIZE + 64 * 1024;
const ALLOWED_EXTENSIONS: &[&str] = &["avif", "gif", "jpeg", "jpg", "png", "svg", "webp"];

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/purchase/upload-photo", post(upload_product_photo))
        .route("/uploads/products/:filename", get(serve_product_photo))
        .layer(DefaultBodyLimit::max(MAX_REQUEST_SIZE))
}

async fn upload_product_photo(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    mut multipart: Multipart,
) -> Response {
    if let Err(error) = authorized_company(&headers, &state).await {
        return error.into_response();
    }

    let mut image: Option<(String, Vec<u8>)> = None;
    loop {
        let field = match multipart.next_field().await {
            Ok(Some(field)) => field,
            Ok(None) => break,
            Err(_) => return bad_request("Multipart inválido"),
        };
        if field.name() != Some("file") {
            continue;
        }

        let filename = field.file_name().unwrap_or("image.jpg").to_owned();
        let extension = FsPath::new(&filename)
            .extension()
            .and_then(|value| value.to_str())
            .map(str::to_ascii_lowercase)
            .unwrap_or_default();
        if !ALLOWED_EXTENSIONS.contains(&extension.as_str()) {
            return bad_request(&format!(
                "Extensão de arquivo inválida ({}). Permitidas: .avif, .gif, .jpeg, .jpg, .png, .svg, .webp",
                if extension.is_empty() { String::new() } else { format!(".{extension}") }
            ));
        }

        let mut bytes = Vec::new();
        let mut field = field;
        loop {
            match field.chunk().await {
                Ok(Some(chunk)) => {
                    if bytes.len().saturating_add(chunk.len()) > MAX_FILE_SIZE {
                        return bad_request("O arquivo não pode exceder 10MB.");
                    }
                    bytes.extend_from_slice(&chunk);
                }
                Ok(None) => break,
                Err(_) => return bad_request("Multipart inválido"),
            }
        }
        image = Some((extension, bytes));
        break;
    }

    let Some((extension, bytes)) = image else {
        return bad_request("Campo 'file' é obrigatório");
    };
    let size = bytes.len();
    let persisted = tokio::task::spawn_blocking(move || persist_photo(&extension, &bytes))
        .await
        .map_err(std::io::Error::other)
        .and_then(|result| result);
    let filename = match persisted {
        Ok(filename) => filename,
        Err(error) => {
            tracing::error!(%error, "failed to persist product photo");
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({"detail":"Erro ao salvar imagem"})),
            )
                .into_response();
        }
    };

    Json(json!({
        "status": "success",
        "url": format!("/uploads/products/{filename}"),
        "filename": filename,
        "size": size,
    }))
    .into_response()
}

async fn serve_product_photo(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(filename): Path<String>,
) -> Response {
    if let Err(error) = authorized_company(&headers, &state).await {
        return error.into_response();
    }

    let Some(extension) = recognized_photo_extension(&filename) else {
        return StatusCode::NOT_FOUND.into_response();
    };
    let root = photo_directory();
    let bytes = match tokio::task::spawn_blocking(move || {
        let root = fs::canonicalize(root).ok()?;
        let path = fs::canonicalize(root.join(filename)).ok()?;
        if path.parent() == Some(root.as_path()) && path.is_file() {
            fs::read(path).ok()
        } else {
            None
        }
    })
    .await
    {
        Ok(Some(bytes)) => bytes,
        _ => return StatusCode::NOT_FOUND.into_response(),
    };

    let mut response = Response::new(Body::from(bytes));
    *response.status_mut() = StatusCode::OK;
    response.headers_mut().insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static(content_type(extension)),
    );
    response.headers_mut().insert(
        header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    // SVG remains supported, but is inert if opened directly and cannot load remote content.
    response.headers_mut().insert(
        header::CONTENT_SECURITY_POLICY,
        HeaderValue::from_static(
            "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox",
        ),
    );
    response
}

fn persist_photo(extension: &str, bytes: &[u8]) -> std::io::Result<String> {
    let directory = photo_directory();
    fs::create_dir_all(&directory)?;

    let mut random = [0_u8; 16];
    getrandom::getrandom(&mut random)
        .map_err(|error| std::io::Error::other(format!("random generation failed: {error}")))?;
    let id = random
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect::<String>();
    let filename = format!("{id}.{extension}");
    let temporary = directory.join(format!(".{id}.upload"));
    let target = directory.join(&filename);

    let mut file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&temporary)?;
    let result = (|| {
        file.write_all(bytes)?;
        file.sync_all()?;
        drop(file);
        // Publish the fully flushed file atomically without replacing a name if
        // the random identifier ever collides.
        fs::hard_link(&temporary, &target)?;
        Ok(filename)
    })();
    let _ = fs::remove_file(temporary);
    result
}

fn photo_directory() -> PathBuf {
    let cwd = env::current_dir().ok();
    resolve_photo_directory(
        env::var_os("PARETO_PRODUCT_PHOTO_DIR").as_deref(),
        cwd.as_deref(),
        FsPath::new(env!("CARGO_MANIFEST_DIR")),
    )
}

fn resolve_photo_directory(
    configured: Option<&OsStr>,
    cwd: Option<&FsPath>,
    manifest_dir: &FsPath,
) -> PathBuf {
    if let Some(directory) = configured.filter(|value| !value.is_empty()) {
        return PathBuf::from(directory);
    }

    if let Some(cwd) = cwd {
        let cwd_products = cwd.join("uploads").join("products");
        if cwd_products.is_dir() || cwd.join("uploads").is_dir() {
            return cwd_products;
        }
    }

    manifest_dir
        .parent()
        .unwrap_or_else(|| FsPath::new("."))
        .join("backend")
        .join("uploads")
        .join("products")
}

fn recognized_photo_extension(filename: &str) -> Option<&'static str> {
    let (id, extension) = filename.rsplit_once('.')?;
    if id.len() != 32 || !id.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return None;
    }
    ALLOWED_EXTENSIONS
        .iter()
        .copied()
        .find(|allowed| *allowed == extension)
}

fn content_type(extension: &str) -> &'static str {
    match extension {
        "avif" => "image/avif",
        "gif" => "image/gif",
        "jpeg" | "jpg" => "image/jpeg",
        "png" => "image/png",
        "svg" => "image/svg+xml",
        "webp" => "image/webp",
        _ => "application/octet-stream",
    }
}

fn bad_request(detail: &str) -> Response {
    (StatusCode::BAD_REQUEST, Json(json!({"detail": detail}))).into_response()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_generated_photo_names_can_be_served() {
        assert_eq!(
            recognized_photo_extension(&format!("{}.svg", "a".repeat(32))),
            Some("svg")
        );
        assert_eq!(recognized_photo_extension("../secret.png"), None);
        assert_eq!(
            recognized_photo_extension(&format!("{}.exe", "a".repeat(32))),
            None
        );
        assert_eq!(
            recognized_photo_extension(&format!("{}.SVG", "a".repeat(32))),
            None
        );
    }

    #[test]
    fn resolves_photo_directory_from_env_cwd_or_dev_fallback() {
        struct TempDirGuard(PathBuf);
        impl Drop for TempDirGuard {
            fn drop(&mut self) {
                let _ = fs::remove_dir_all(&self.0);
            }
        }

        let unique = format!(
            "pareto-product-photos-test-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|duration| duration.as_nanos())
                .unwrap_or(0)
        );
        let root = env::temp_dir().join(unique);
        fs::create_dir_all(&root).expect("create temp test root");
        let _guard = TempDirGuard(root.clone());

        let manifest_dir = root.join("repo").join("backend-rust");
        let expected_fallback = root
            .join("repo")
            .join("backend")
            .join("uploads")
            .join("products");
        let cwd_without_uploads = root.join("empty-cwd");
        fs::create_dir_all(&cwd_without_uploads).expect("create empty cwd");

        // 1. No env var and no ./uploads in cwd -> development fallback.
        assert_eq!(
            resolve_photo_directory(None, Some(&cwd_without_uploads), &manifest_dir),
            expected_fallback
        );

        // 2. Empty env var behaves like unset.
        assert_eq!(
            resolve_photo_directory(
                Some(OsStr::new("")),
                Some(&cwd_without_uploads),
                &manifest_dir
            ),
            expected_fallback
        );

        // 3. ./uploads exists in cwd (e.g., WORKDIR /app) -> ./uploads/products.
        let cwd_with_uploads = root.join("app-uploads-only");
        fs::create_dir_all(cwd_with_uploads.join("uploads")).expect("create ./uploads");
        assert_eq!(
            resolve_photo_directory(None, Some(&cwd_with_uploads), &manifest_dir),
            cwd_with_uploads.join("uploads").join("products")
        );

        // 4. ./uploads/products exists in cwd -> ./uploads/products.
        let cwd_with_products = root.join("app-uploads-products");
        fs::create_dir_all(cwd_with_products.join("uploads").join("products"))
            .expect("create ./uploads/products");
        assert_eq!(
            resolve_photo_directory(None, Some(&cwd_with_products), &manifest_dir),
            cwd_with_products.join("uploads").join("products")
        );

        // 5. Explicit PARETO_PRODUCT_PHOTO_DIR always takes precedence.
        let explicit = root.join("custom-photo-dir");
        assert_eq!(
            resolve_photo_directory(
                Some(explicit.as_os_str()),
                Some(&cwd_with_products),
                &manifest_dir
            ),
            explicit
        );
    }
}
