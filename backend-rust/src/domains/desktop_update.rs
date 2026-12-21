use std::{
    sync::{Arc, OnceLock},
    time::{Duration, Instant},
};

use axum::{
    extract::State,
    http::{header, HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Json, Router,
};
use serde::{Deserialize, Serialize};
use tokio::sync::{mpsc, RwLock};
use tokio_stream::wrappers::ReceiverStream;

use crate::AppState;

const GITHUB_CACHE_TTL: Duration = Duration::from_secs(5 * 60);
const GITHUB_API_BASE: &str = "https://api.github.com";
const GITHUB_REQUEST_TIMEOUT: Duration = Duration::from_secs(10);
const ASSET_API_TIMEOUT: Duration = Duration::from_secs(30);
const ASSET_DOWNLOAD_TIMEOUT: Duration = Duration::from_secs(10 * 60);

const ENV_VERSION: &str = "PARETO_DESKTOP_VERSION";
const ENV_DOWNLOAD_URL: &str = "PARETO_DESKTOP_DOWNLOAD_URL";
const ENV_NOTES: &str = "PARETO_DESKTOP_NOTES";
const ENV_PUBLISHED_AT: &str = "PARETO_DESKTOP_PUBLISHED_AT";
const ENV_SHA256: &str = "PARETO_DESKTOP_SHA256";
const ENV_MANIFEST_PATH: &str = "PARETO_DESKTOP_MANIFEST_PATH";
const ENV_GITHUB_REPO: &str = "PARETO_DESKTOP_GITHUB_REPO";
const ENV_GITHUB_TOKEN: &str = "PARETO_DESKTOP_GITHUB_TOKEN";
const ENV_PUBLIC_API_URL: &str = "PARETO_PUBLIC_API_URL";
const DEFAULT_PUBLIC_API_BASE: &str =
    "https://pareto-backend.kindgrass-6cb50414.brazilsouth.azurecontainerapps.io";
const PROXY_DOWNLOAD_FILENAME_FALLBACK: &str = "pareto-update.exe";

pub(crate) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/desktop/update", get(get_desktop_update))
        .route(
            "/api/v1/desktop/update/download",
            get(download_desktop_update),
        )
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct DesktopUpdateManifest {
    version: String,
    #[serde(default, alias = "download_url")]
    download_url: Option<String>,
    #[serde(default)]
    notes: Option<String>,
    #[serde(default, alias = "published_at")]
    published_at: Option<String>,
    #[serde(default)]
    sha256: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
struct GitHubAsset {
    #[serde(default)]
    id: u64,
    name: String,
    #[serde(default)]
    browser_download_url: Option<String>,
    #[serde(default)]
    digest: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
struct GitHubRelease {
    tag_name: String,
    #[serde(default)]
    body: Option<String>,
    #[serde(default)]
    published_at: Option<String>,
    #[serde(default)]
    assets: Vec<GitHubAsset>,
}

#[derive(Debug, Clone)]
struct GitHubReleaseSelection {
    manifest: DesktopUpdateManifest,
    asset_id: u64,
    asset_name: String,
}

#[derive(Debug, Clone)]
struct CachedGitHubManifest {
    repo: String,
    fetched_at: Instant,
    manifest: DesktopUpdateManifest,
    asset_id: u64,
    asset_name: String,
}

impl CachedGitHubManifest {
    fn selection(&self) -> GitHubReleaseSelection {
        GitHubReleaseSelection {
            manifest: self.manifest.clone(),
            asset_id: self.asset_id,
            asset_name: self.asset_name.clone(),
        }
    }
}

fn github_cache() -> &'static RwLock<Option<CachedGitHubManifest>> {
    static CACHE: OnceLock<RwLock<Option<CachedGitHubManifest>>> = OnceLock::new();
    CACHE.get_or_init(|| RwLock::new(None))
}

static ASSET_API_CLIENT: OnceLock<Result<reqwest::Client, String>> = OnceLock::new();
static ASSET_DOWNLOAD_CLIENT: OnceLock<Result<reqwest::Client, String>> = OnceLock::new();

fn asset_api_client() -> Result<&'static reqwest::Client, &'static String> {
    match ASSET_API_CLIENT.get_or_init(|| {
        reqwest::Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .connect_timeout(Duration::from_secs(5))
            .timeout(ASSET_API_TIMEOUT)
            .build()
            .map_err(|err| err.to_string())
    }) {
        Ok(client) => Ok(client),
        Err(err) => Err(err),
    }
}

fn asset_download_client() -> Result<&'static reqwest::Client, &'static String> {
    match ASSET_DOWNLOAD_CLIENT.get_or_init(|| {
        reqwest::Client::builder()
            .connect_timeout(Duration::from_secs(10))
            .timeout(ASSET_DOWNLOAD_TIMEOUT)
            .build()
            .map_err(|err| err.to_string())
    }) {
        Ok(client) => Ok(client),
        Err(err) => Err(err),
    }
}

async fn get_desktop_update(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Json<DesktopUpdateManifest> {
    let public_base = public_api_base(&headers);
    Json(resolve_manifest(&state.client, &public_base).await)
}

async fn resolve_manifest(client: &reqwest::Client, public_base: &str) -> DesktopUpdateManifest {
    if let Some(manifest) = manifest_from_env(|key| std::env::var(key).ok()) {
        return manifest;
    }

    if let Some(path) = env_non_empty(ENV_MANIFEST_PATH) {
        match tokio::fs::read_to_string(&path).await {
            Ok(raw) => match manifest_from_json_str(&raw) {
                Some(manifest) => return manifest,
                None => {
                    tracing::warn!(
                        path = %path,
                        "Desktop update manifest file is invalid; falling back."
                    );
                }
            },
            Err(err) => {
                tracing::warn!(
                    path = %path,
                    error = %err,
                    "Failed to read desktop update manifest file; falling back."
                );
            }
        }
    }

    if let Some(repo) = env_non_empty(ENV_GITHUB_REPO) {
        let token = env_non_empty(ENV_GITHUB_TOKEN);
        match fetch_github_release(client, &repo, token.as_deref()).await {
            Some(selection) => {
                let mut manifest = selection.manifest;
                apply_private_download_url(&mut manifest, token.is_some(), public_base);
                return manifest;
            }
            None => {
                tracing::warn!(
                    repo = %repo,
                    "Failed to resolve desktop update from GitHub Releases; falling back."
                );
            }
        }
    }

    default_manifest()
}

fn apply_private_download_url(
    manifest: &mut DesktopUpdateManifest,
    has_token: bool,
    public_base: &str,
) {
    if has_token {
        manifest.download_url = Some(proxy_download_url(public_base, &manifest.version));
    }
}

fn public_api_base(headers: &HeaderMap) -> String {
    resolve_public_api_base(env_non_empty(ENV_PUBLIC_API_URL), headers)
}

fn resolve_public_api_base(env_public_api_url: Option<String>, headers: &HeaderMap) -> String {
    if let Some(base) = non_empty_trimmed(env_public_api_url) {
        return base;
    }

    if let Some(host) = headers
        .get(header::HOST)
        .and_then(|value| value.to_str().ok())
        .map(str::trim)
        .filter(|host| !host.is_empty())
    {
        let proto = headers
            .get("x-forwarded-proto")
            .and_then(|value| value.to_str().ok())
            .and_then(|value| value.split(',').next())
            .map(str::trim)
            .filter(|proto| {
                proto.eq_ignore_ascii_case("http") || proto.eq_ignore_ascii_case("https")
            })
            .map(str::to_ascii_lowercase)
            .unwrap_or_else(|| "https".to_string());
        return format!("{proto}://{host}");
    }

    DEFAULT_PUBLIC_API_BASE.to_string()
}

fn proxy_download_url(public_base: &str, version: &str) -> String {
    let base = public_base.trim().trim_end_matches('/');
    let path = if base.ends_with("/api/v1") {
        format!("{base}/desktop/update/download")
    } else {
        format!("{base}/api/v1/desktop/update/download")
    };
    format!("{path}?v={}", encode_query_component(version.trim()))
}

fn encode_query_component(value: &str) -> String {
    let mut encoded = String::with_capacity(value.len());
    for byte in value.bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                encoded.push(byte as char);
            }
            _ => encoded.push_str(&format!("%{byte:02X}")),
        }
    }
    encoded
}

fn default_manifest() -> DesktopUpdateManifest {
    DesktopUpdateManifest {
        version: env!("CARGO_PKG_VERSION").to_string(),
        download_url: None,
        notes: None,
        published_at: None,
        sha256: None,
    }
}

fn env_non_empty(key: &str) -> Option<String> {
    non_empty_trimmed(std::env::var(key).ok())
}

fn non_empty_trimmed(value: Option<String>) -> Option<String> {
    value
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
}

fn normalize_manifest(mut manifest: DesktopUpdateManifest) -> Option<DesktopUpdateManifest> {
    manifest.version = manifest.version.trim().to_string();
    if manifest.version.is_empty() {
        return None;
    }
    manifest.download_url = non_empty_trimmed(manifest.download_url);
    manifest.notes = non_empty_trimmed(manifest.notes);
    manifest.published_at = non_empty_trimmed(manifest.published_at);
    manifest.sha256 = non_empty_trimmed(manifest.sha256);
    Some(manifest)
}

fn manifest_from_env<F>(get_env: F) -> Option<DesktopUpdateManifest>
where
    F: Fn(&str) -> Option<String>,
{
    let version = non_empty_trimmed(get_env(ENV_VERSION))?;
    let manifest = DesktopUpdateManifest {
        version,
        download_url: non_empty_trimmed(get_env(ENV_DOWNLOAD_URL)),
        notes: non_empty_trimmed(get_env(ENV_NOTES)),
        published_at: non_empty_trimmed(get_env(ENV_PUBLISHED_AT)),
        sha256: non_empty_trimmed(get_env(ENV_SHA256)),
    };
    normalize_manifest(manifest)
}

fn manifest_from_json_str(raw: &str) -> Option<DesktopUpdateManifest> {
    let manifest: DesktopUpdateManifest = serde_json::from_str(raw).ok()?;
    normalize_manifest(manifest)
}

async fn fetch_github_release(
    client: &reqwest::Client,
    repo: &str,
    token: Option<&str>,
) -> Option<GitHubReleaseSelection> {
    let repo = repo.trim().trim_matches('/').to_string();
    if repo.is_empty() || !repo.contains('/') {
        return None;
    }

    {
        let guard = github_cache().read().await;
        if let Some(cached) = guard.as_ref() {
            if cached.repo == repo && cached.fetched_at.elapsed() < GITHUB_CACHE_TTL {
                return Some(cached.selection());
            }
        }
    }

    // Hold the write lock across the refresh so concurrent requests wait for
    // one upstream call instead of stampeding GitHub.
    let mut guard = github_cache().write().await;
    if let Some(cached) = guard.as_ref() {
        if cached.repo == repo && cached.fetched_at.elapsed() < GITHUB_CACHE_TTL {
            return Some(cached.selection());
        }
    }

    let url = format!("{GITHUB_API_BASE}/repos/{repo}/releases/latest");
    let mut request = client
        .get(&url)
        .timeout(GITHUB_REQUEST_TIMEOUT)
        .header("Accept", "application/vnd.github+json")
        .header("User-Agent", "pareto-sales-api")
        .header("X-GitHub-Api-Version", "2022-11-28");
    if let Some(token) = token.map(str::trim).filter(|token| !token.is_empty()) {
        request = request.header("Authorization", format!("Bearer {token}"));
    }

    let response = match request.send().await {
        Ok(response) => response,
        Err(err) => {
            tracing::warn!(repo = %repo, error = %err, "GitHub Releases request failed.");
            return None;
        }
    };
    if !response.status().is_success() {
        tracing::warn!(
            repo = %repo,
            status = %response.status(),
            "GitHub Releases returned an error status."
        );
        return None;
    }
    let bytes = match response.bytes().await {
        Ok(bytes) => bytes,
        Err(err) => {
            tracing::warn!(repo = %repo, error = %err, "Failed to read GitHub Releases body.");
            return None;
        }
    };
    let selection = selection_from_github_release_bytes(&bytes)?;

    *guard = Some(CachedGitHubManifest {
        repo,
        fetched_at: Instant::now(),
        manifest: selection.manifest.clone(),
        asset_id: selection.asset_id,
        asset_name: selection.asset_name.clone(),
    });
    Some(selection)
}

fn selection_from_github_release_bytes(raw: &[u8]) -> Option<GitHubReleaseSelection> {
    let release: GitHubRelease = serde_json::from_slice(raw).ok()?;
    selection_from_github_release(&release)
}

#[cfg(test)]
fn selection_from_github_release_json(raw: &str) -> Option<GitHubReleaseSelection> {
    selection_from_github_release_bytes(raw.as_bytes())
}

#[cfg(test)]
fn manifest_from_github_release_json(raw: &str) -> Option<DesktopUpdateManifest> {
    selection_from_github_release_bytes(raw.as_bytes()).map(|selection| selection.manifest)
}

fn selection_from_github_release(release: &GitHubRelease) -> Option<GitHubReleaseSelection> {
    let version = release
        .tag_name
        .trim()
        .trim_start_matches(['v', 'V'])
        .trim()
        .to_string();
    if version.is_empty() {
        return None;
    }

    let asset = select_windows_installer(&release.assets)?;
    let download_url = non_empty_trimmed(asset.browser_download_url.clone())?;
    let sha256 = sha256_from_digest(asset.digest.as_deref());

    let manifest = normalize_manifest(DesktopUpdateManifest {
        version,
        download_url: Some(download_url),
        notes: release.body.clone(),
        published_at: release.published_at.clone(),
        sha256,
    })?;

    Some(GitHubReleaseSelection {
        manifest,
        asset_id: asset.id,
        asset_name: asset.name.trim().to_string(),
    })
}

async fn download_desktop_update(State(state): State<Arc<AppState>>) -> Response {
    let Some(repo) = env_non_empty(ENV_GITHUB_REPO) else {
        return status_response(
            StatusCode::NOT_FOUND,
            "desktop update release is not configured",
        );
    };
    let token = env_non_empty(ENV_GITHUB_TOKEN);
    let Some(selection) = fetch_github_release(&state.client, &repo, token.as_deref()).await else {
        return status_response(
            StatusCode::NOT_FOUND,
            "desktop update release is not available",
        );
    };
    if selection.asset_id == 0 {
        return status_response(
            StatusCode::NOT_FOUND,
            "desktop update asset is not available",
        );
    }

    let repo = repo.trim().trim_matches('/');
    let asset_url = format!(
        "{GITHUB_API_BASE}/repos/{repo}/releases/assets/{}",
        selection.asset_id
    );
    let api_client = match asset_api_client() {
        Ok(client) => client,
        Err(err) => {
            tracing::warn!(repo = %repo, error = %err, "Failed to build GitHub asset client.");
            return status_response(
                StatusCode::INTERNAL_SERVER_ERROR,
                "failed to initialize download client",
            );
        }
    };

    let mut request = api_client
        .get(&asset_url)
        .header("Accept", "application/octet-stream")
        .header("User-Agent", "pareto-sales-api");
    if let Some(token) = token.as_deref() {
        request = request.header("Authorization", format!("Bearer {token}"));
    }

    let response = match request.send().await {
        Ok(response) => response,
        Err(err) => {
            tracing::warn!(repo = %repo, error = %err, "GitHub asset request failed.");
            return status_response(
                StatusCode::BAD_GATEWAY,
                "failed to reach GitHub release asset",
            );
        }
    };

    let upstream = if response.status().is_success() {
        response
    } else if response.status().is_redirection() {
        let Some(location) = response
            .headers()
            .get(header::LOCATION)
            .and_then(|value| value.to_str().ok())
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .map(str::to_string)
        else {
            tracing::warn!(repo = %repo, "GitHub asset redirect had no Location header.");
            return status_response(
                StatusCode::BAD_GATEWAY,
                "invalid GitHub release asset redirect",
            );
        };

        let download_client = match asset_download_client() {
            Ok(client) => client,
            Err(err) => {
                tracing::warn!(repo = %repo, error = %err, "Failed to build asset download client.");
                return status_response(
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "failed to initialize download client",
                );
            }
        };

        // The signed storage URL authenticates itself; forwarding the GitHub
        // Authorization header would make S3/GitHub reject the request.
        match download_client
            .get(&location)
            .header("User-Agent", "pareto-sales-api")
            .send()
            .await
        {
            Ok(response) if response.status().is_success() => response,
            Ok(response) => {
                let status = response.status();
                tracing::warn!(
                    repo = %repo,
                    status = %status,
                    "Signed release asset URL returned an error status."
                );
                if status == StatusCode::NOT_FOUND {
                    return status_response(
                        StatusCode::NOT_FOUND,
                        "desktop update asset not found",
                    );
                }
                return status_response(
                    StatusCode::BAD_GATEWAY,
                    "failed to download GitHub release asset",
                );
            }
            Err(err) => {
                tracing::warn!(repo = %repo, error = %err, "Signed release asset request failed.");
                return status_response(
                    StatusCode::BAD_GATEWAY,
                    "failed to download GitHub release asset",
                );
            }
        }
    } else if response.status() == StatusCode::NOT_FOUND {
        return status_response(StatusCode::NOT_FOUND, "desktop update asset not found");
    } else {
        tracing::warn!(
            repo = %repo,
            status = %response.status(),
            "GitHub asset request returned an error status."
        );
        return status_response(
            StatusCode::BAD_GATEWAY,
            "GitHub release asset request failed",
        );
    };

    stream_asset_response(upstream, &selection.asset_name)
}

fn stream_asset_response(mut upstream: reqwest::Response, asset_name: &str) -> Response {
    let (tx, rx) = mpsc::channel::<Result<axum::body::Bytes, std::io::Error>>(8);
    tokio::spawn(async move {
        loop {
            match upstream.chunk().await {
                Ok(Some(chunk)) => {
                    if tx.send(Ok(chunk)).await.is_err() {
                        break;
                    }
                }
                Ok(None) => break,
                Err(err) => {
                    let _ = tx
                        .send(Err(std::io::Error::new(
                            std::io::ErrorKind::Other,
                            format!("upstream asset stream failed: {err}"),
                        )))
                        .await;
                    break;
                }
            }
        }
    });

    let filename = sanitize_filename(asset_name);
    let disposition = format!("attachment; filename=\"{filename}\"");
    match Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, "application/octet-stream")
        .header(header::CONTENT_DISPOSITION, disposition)
        .body(axum::body::Body::from_stream(ReceiverStream::new(rx)))
    {
        Ok(response) => response,
        Err(_) => status_response(
            StatusCode::INTERNAL_SERVER_ERROR,
            "failed to build download response",
        ),
    }
}

fn sanitize_filename(name: &str) -> String {
    let cleaned: String = name
        .trim()
        .chars()
        .map(|ch| {
            if ch == '"' || ch == '\r' || ch == '\n' || ch == '\\' || ch == '/' {
                '_'
            } else {
                ch
            }
        })
        .collect();
    if cleaned.is_empty() {
        PROXY_DOWNLOAD_FILENAME_FALLBACK.to_string()
    } else {
        cleaned
    }
}

fn status_response(status: StatusCode, message: &'static str) -> Response {
    (status, message).into_response()
}

fn select_windows_installer(assets: &[GitHubAsset]) -> Option<&GitHubAsset> {
    let mut msi = None;
    for asset in assets {
        let has_url = asset
            .browser_download_url
            .as_deref()
            .is_some_and(|url| !url.trim().is_empty());
        if !has_url {
            continue;
        }
        if has_installer_extension(&asset.name, ".exe") {
            return Some(asset);
        }
        if msi.is_none() && has_installer_extension(&asset.name, ".msi") {
            msi = Some(asset);
        }
    }
    msi
}

fn has_installer_extension(name: &str, extension: &str) -> bool {
    let name = name.trim();
    name.len() >= extension.len()
        && name
            .get(name.len() - extension.len()..)
            .is_some_and(|suffix| suffix.eq_ignore_ascii_case(extension))
}

fn sha256_from_digest(digest: Option<&str>) -> Option<String> {
    let digest = digest?.trim();
    let (algorithm, value) = digest.split_once(':')?;
    if !algorithm.trim().eq_ignore_ascii_case("sha256") {
        return None;
    }
    let value = value.trim();
    if value.is_empty() {
        None
    } else {
        Some(value.to_ascii_lowercase())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn env_map(entries: &[(&str, &str)]) -> impl Fn(&str) -> Option<String> {
        let entries: Vec<(String, String)> = entries
            .iter()
            .map(|(key, value)| ((*key).to_string(), (*value).to_string()))
            .collect();
        move |key: &str| {
            entries
                .iter()
                .find(|(entry_key, _)| entry_key == key)
                .map(|(_, value)| value.clone())
        }
    }

    #[test]
    fn manifest_from_env_requires_version_and_trims_values() {
        let manifest = manifest_from_env(env_map(&[
            (ENV_VERSION, " 0.2.0 "),
            (ENV_DOWNLOAD_URL, " https://example.com/pareto.exe "),
            (ENV_NOTES, " Melhorias "),
            (ENV_PUBLISHED_AT, " 2026-01-01T00:00:00Z "),
            (ENV_SHA256, " abcdef "),
        ]))
        .expect("env manifest should resolve");

        assert_eq!(manifest.version, "0.2.0");
        assert_eq!(
            manifest.download_url.as_deref(),
            Some("https://example.com/pareto.exe")
        );
        assert_eq!(manifest.notes.as_deref(), Some("Melhorias"));
        assert_eq!(
            manifest.published_at.as_deref(),
            Some("2026-01-01T00:00:00Z")
        );
        assert_eq!(manifest.sha256.as_deref(), Some("abcdef"));
    }

    #[test]
    fn manifest_from_env_disables_mode_without_version() {
        assert!(manifest_from_env(env_map(&[(
            ENV_DOWNLOAD_URL,
            "https://example.com/pareto.exe"
        )]))
        .is_none());
        assert!(manifest_from_env(env_map(&[(ENV_VERSION, "   ")])).is_none());
    }

    #[test]
    fn manifest_from_env_drops_empty_optional_fields() {
        let manifest = manifest_from_env(env_map(&[
            (ENV_VERSION, "0.2.0"),
            (ENV_DOWNLOAD_URL, "  "),
            (ENV_NOTES, ""),
            (ENV_PUBLISHED_AT, " "),
            (ENV_SHA256, ""),
        ]))
        .expect("env manifest should resolve");

        assert_eq!(manifest.version, "0.2.0");
        assert_eq!(manifest.download_url, None);
        assert_eq!(manifest.notes, None);
        assert_eq!(manifest.published_at, None);
        assert_eq!(manifest.sha256, None);
    }

    #[test]
    fn manifest_from_json_accepts_camel_case_and_snake_case() {
        let camel = manifest_from_json_str(
            r#"{
                "version": "0.3.0",
                "downloadUrl": "https://example.com/pareto.exe",
                "notes": "Notas",
                "publishedAt": "2026-02-01T00:00:00Z",
                "sha256": "deadbeef"
            }"#,
        )
        .expect("camelCase manifest should parse");
        assert_eq!(camel.version, "0.3.0");
        assert_eq!(
            camel.download_url.as_deref(),
            Some("https://example.com/pareto.exe")
        );
        assert_eq!(camel.notes.as_deref(), Some("Notas"));
        assert_eq!(camel.published_at.as_deref(), Some("2026-02-01T00:00:00Z"));
        assert_eq!(camel.sha256.as_deref(), Some("deadbeef"));

        let snake = manifest_from_json_str(
            r#"{
                "version": " 0.3.1 ",
                "download_url": "https://example.com/pareto.msi",
                "published_at": "2026-02-02T00:00:00Z"
            }"#,
        )
        .expect("snake_case manifest should parse");
        assert_eq!(snake.version, "0.3.1");
        assert_eq!(
            snake.download_url.as_deref(),
            Some("https://example.com/pareto.msi")
        );
        assert_eq!(snake.notes, None);
        assert_eq!(snake.published_at.as_deref(), Some("2026-02-02T00:00:00Z"));
        assert_eq!(snake.sha256, None);
    }

    #[test]
    fn manifest_from_json_rejects_invalid_or_empty_version() {
        assert!(manifest_from_json_str("not json").is_none());
        assert!(manifest_from_json_str(r#"{"notes":"sem versão"}"#).is_none());
        assert!(manifest_from_json_str(r#"{"version":"   "}"#).is_none());
    }

    #[test]
    fn default_manifest_uses_package_version_and_null_fields() {
        let manifest = default_manifest();
        assert_eq!(manifest.version, env!("CARGO_PKG_VERSION"));
        assert_eq!(manifest.download_url, None);
        assert_eq!(manifest.notes, None);
        assert_eq!(manifest.published_at, None);
        assert_eq!(manifest.sha256, None);
    }

    #[test]
    fn github_release_prefers_exe_over_msi() {
        let manifest = manifest_from_github_release_json(
            r#"{
                "tag_name": "v0.4.0",
                "body": "Correções",
                "published_at": "2026-03-01T12:00:00Z",
                "assets": [
                    {"name": "Pareto_0.4.0.msi", "browser_download_url": "https://example.com/pareto.msi"},
                    {"name": "Pareto_0.4.0_x64-setup.exe", "browser_download_url": "https://example.com/pareto.exe", "digest": "sha256:ABCDEF1234"},
                    {"name": "source.zip", "browser_download_url": "https://example.com/source.zip"}
                ]
            }"#,
        )
        .expect("github release should resolve");

        assert_eq!(manifest.version, "0.4.0");
        assert_eq!(
            manifest.download_url.as_deref(),
            Some("https://example.com/pareto.exe")
        );
        assert_eq!(manifest.notes.as_deref(), Some("Correções"));
        assert_eq!(
            manifest.published_at.as_deref(),
            Some("2026-03-01T12:00:00Z")
        );
        assert_eq!(manifest.sha256.as_deref(), Some("abcdef1234"));
    }

    #[test]
    fn github_release_falls_back_to_msi_and_ignores_assets_without_url() {
        let manifest = manifest_from_github_release_json(
            r#"{
                "tag_name": "0.5.0",
                "assets": [
                    {"name": "Pareto.exe", "browser_download_url": "   "},
                    {"name": "Pareto_0.5.0.msi", "browser_download_url": "https://example.com/pareto.msi", "digest": "sha512:ignored"}
                ]
            }"#,
        )
        .expect("github release should resolve");

        assert_eq!(manifest.version, "0.5.0");
        assert_eq!(
            manifest.download_url.as_deref(),
            Some("https://example.com/pareto.msi")
        );
        assert_eq!(manifest.notes, None);
        assert_eq!(manifest.published_at, None);
        assert_eq!(manifest.sha256, None);
    }

    #[test]
    fn github_release_requires_installer_asset_and_version() {
        assert!(manifest_from_github_release_json(
            r#"{"tag_name":"v0.6.0","assets":[{"name":"source.zip","browser_download_url":"https://example.com/source.zip"}]}"#
        )
        .is_none());
        assert!(manifest_from_github_release_json(
            r#"{"tag_name":"  ","assets":[{"name":"Pareto.exe","browser_download_url":"https://example.com/pareto.exe"}]}"#
        )
        .is_none());
        assert!(manifest_from_github_release_json("not json").is_none());
    }

    #[test]
    fn manifest_serializes_camel_case_for_desktop_client() {
        let manifest = DesktopUpdateManifest {
            version: "0.1.0".to_string(),
            download_url: Some("https://example.com/pareto.exe".to_string()),
            notes: Some("Notas".to_string()),
            published_at: Some("2026-01-01T00:00:00Z".to_string()),
            sha256: Some("deadbeef".to_string()),
        };
        let value = serde_json::to_value(&manifest).unwrap();
        assert_eq!(value["version"], "0.1.0");
        assert_eq!(value["downloadUrl"], "https://example.com/pareto.exe");
        assert_eq!(value["notes"], "Notas");
        assert_eq!(value["publishedAt"], "2026-01-01T00:00:00Z");
        assert_eq!(value["sha256"], "deadbeef");
    }

    fn header_map_with(host: Option<&str>, proto: Option<&str>) -> HeaderMap {
        let mut headers = HeaderMap::new();
        if let Some(host) = host {
            headers.insert(header::HOST, host.parse().unwrap());
        }
        if let Some(proto) = proto {
            headers.insert("x-forwarded-proto", proto.parse().unwrap());
        }
        headers
    }

    #[test]
    fn github_release_selection_extracts_asset_id_and_asset_name() {
        let selection = selection_from_github_release_json(
            r#"{
                "tag_name": "v0.7.0",
                "assets": [
                    {"id": 111, "name": "Pareto_0.7.0.msi", "browser_download_url": "https://example.com/pareto.msi"},
                    {"id": 222, "name": "Pareto_0.7.0_x64-setup.exe", "browser_download_url": "https://example.com/pareto.exe"},
                    {"id": 333, "name": "source.zip", "browser_download_url": "https://example.com/source.zip"}
                ]
            }"#,
        )
        .expect("github release selection should resolve");

        assert_eq!(selection.asset_id, 222);
        assert_eq!(selection.asset_name, "Pareto_0.7.0_x64-setup.exe");
        assert_eq!(selection.manifest.version, "0.7.0");
        assert_eq!(
            selection.manifest.download_url.as_deref(),
            Some("https://example.com/pareto.exe")
        );
    }

    #[test]
    fn private_github_mode_points_download_url_to_backend_proxy() {
        let selection = selection_from_github_release_json(
            r#"{
                "tag_name": "v0.8.0",
                "assets": [
                    {"id": 42, "name": "Pareto_0.8.0_x64-setup.exe", "browser_download_url": "https://example.com/pareto.exe"}
                ]
            }"#,
        )
        .expect("github release selection should resolve");
        let mut manifest = selection.manifest;

        let public_base = resolve_public_api_base(
            None,
            &header_map_with(Some("api.pareto.test"), Some("https")),
        );
        apply_private_download_url(&mut manifest, true, &public_base);

        assert_eq!(
            manifest.download_url.as_deref(),
            Some("https://api.pareto.test/api/v1/desktop/update/download?v=0.8.0")
        );
    }

    #[test]
    fn public_github_mode_keeps_browser_download_url() {
        let mut manifest = selection_from_github_release_json(
            r#"{
                "tag_name": "v0.8.0",
                "assets": [
                    {"id": 42, "name": "Pareto_0.8.0_x64-setup.exe", "browser_download_url": "https://example.com/pareto.exe"}
                ]
            }"#,
        )
        .expect("github release selection should resolve")
        .manifest;

        apply_private_download_url(&mut manifest, false, "https://api.pareto.test");

        assert_eq!(
            manifest.download_url.as_deref(),
            Some("https://example.com/pareto.exe")
        );
    }

    #[test]
    fn proxy_download_url_uses_env_public_api_url_and_fallback() {
        assert_eq!(
            proxy_download_url("https://api.pareto.test", "0.8.0"),
            "https://api.pareto.test/api/v1/desktop/update/download?v=0.8.0"
        );
        assert_eq!(
            proxy_download_url("https://api.pareto.test/api/v1/", "0.8.0"),
            "https://api.pareto.test/api/v1/desktop/update/download?v=0.8.0"
        );
        assert_eq!(
            resolve_public_api_base(
                Some("https://custom.pareto.test".to_string()),
                &header_map_with(Some("ignored.test"), None),
            ),
            "https://custom.pareto.test"
        );
        assert_eq!(
            resolve_public_api_base(
                None,
                &header_map_with(Some("proxy.local:8788"), Some("http")),
            ),
            "http://proxy.local:8788"
        );
        assert_eq!(
            resolve_public_api_base(None, &header_map_with(None, None)),
            DEFAULT_PUBLIC_API_BASE
        );
        assert_eq!(
            proxy_download_url(DEFAULT_PUBLIC_API_BASE, "0.8.0"),
            "https://pareto-backend.kindgrass-6cb50414.brazilsouth.azurecontainerapps.io/api/v1/desktop/update/download?v=0.8.0"
        );
    }
}
