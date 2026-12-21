use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::sync::OnceLock;
use std::time::Duration;
use tauri::Manager;

mod tabs;

const UPDATE_CHECK_TIMEOUT: Duration = Duration::from_secs(5);
const UPDATE_DOWNLOAD_TIMEOUT: Duration = Duration::from_secs(180);

/// Shared HTTP client reused across commands; per-request timeouts are set by callers.
fn http_client() -> Result<&'static reqwest::Client, String> {
    static CLIENT: OnceLock<Result<reqwest::Client, String>> = OnceLock::new();
    CLIENT
        .get_or_init(|| {
            reqwest::Client::builder()
                .build()
                .map_err(|err| format!("Failed to initialize HTTP client: {err}"))
        })
        .as_ref()
        .map_err(|err| err.clone())
}

/// Runtime metadata exposed to the Pareto webview.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    pub version: String,
    pub os: String,
    pub arch: String,
    pub desktop_mode: bool,
}

/// Result of comparing the running desktop app against a release manifest.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AppUpdateStatus {
    pub current_version: String,
    pub latest_version: String,
    pub has_update: bool,
    pub download_url: Option<String>,
    pub notes: Option<String>,
    pub published_at: Option<String>,
    pub sha256: Option<String>,
    pub error: Option<String>,
}

/// Result of downloading and launching a desktop update installer.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInstallResult {
    pub file_path: String,
    pub launched: bool,
}

/// Result of downloading an update installer in the background.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct UpdateDownloadResult {
    pub file_path: String,
    pub version: String,
    pub already_cached: bool,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct UpdateManifest {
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

fn parse_semver(version: &str) -> Option<(u64, u64, u64)> {
    let trimmed = version.trim().trim_start_matches(['v', 'V']);
    let core = trimmed.split(['-', '+']).next()?.trim();
    if core.is_empty() {
        return None;
    }
    let mut parts = core.split('.');
    let major = parts.next()?.parse::<u64>().ok()?;
    let minor = parts.next().unwrap_or("0").parse::<u64>().ok()?;
    let patch = parts.next().unwrap_or("0").parse::<u64>().ok()?;
    Some((major, minor, patch))
}

/// Return true when `latest` is a strictly newer `major.minor.patch` version.
///
/// A leading `v` and pre-release/build suffixes (`-...`, `+...`) are ignored.
pub fn is_newer_version(current: &str, latest: &str) -> bool {
    match (parse_semver(current), parse_semver(latest)) {
        (Some(current), Some(latest)) => latest > current,
        _ => false,
    }
}

/// Validate an update URL: HTTPS is required, except for local loopback HTTP.
pub fn validate_update_url(url: &str) -> Result<String, String> {
    let trimmed = url.trim();
    if trimmed.is_empty() {
        return Err("Update URL must not be empty".to_string());
    }
    let parsed =
        reqwest::Url::parse(trimmed).map_err(|err| format!("Invalid update URL: {err}"))?;
    let host = parsed.host_str().unwrap_or_default();
    if host.is_empty() {
        return Err("Update URL must include a host".to_string());
    }
    match parsed.scheme() {
        "https" => Ok(trimmed.to_string()),
        "http" => {
            if host.eq_ignore_ascii_case("localhost") || host == "127.0.0.1" {
                Ok(trimmed.to_string())
            } else {
                Err(
                    "Update URL must use https:// (http:// is only allowed for localhost)"
                        .to_string(),
                )
            }
        }
        _ => Err("Update URL must use https:// or a loopback http:// address".to_string()),
    }
}

fn sanitize_version(version: &str) -> String {
    version
        .trim()
        .trim_start_matches(['v', 'V'])
        .chars()
        .filter(|ch| ch.is_ascii_alphanumeric() || matches!(ch, '.' | '-' | '_'))
        .take(32)
        .collect()
}

/// Verify that `bytes` match the expected SHA-256 hex digest (case-insensitive).
pub fn verify_sha256(bytes: &[u8], expected_hex: &str) -> Result<(), String> {
    let expected = expected_hex.trim().to_ascii_lowercase();
    let digest = Sha256::digest(bytes);
    let actual: String = digest.iter().map(|byte| format!("{byte:02x}")).collect();
    if actual == expected {
        Ok(())
    } else {
        Err(format!(
            "SHA-256 mismatch: expected {expected}, got {actual}"
        ))
    }
}

fn escape_powershell_single_quoted(value: &str) -> String {
    value.replace('\'', "''")
}

/// Build a PowerShell script that silently applies a downloaded update after
/// the running app exits and relaunches the updated executable.
pub fn build_silent_update_script(
    pid: u32,
    installer_path: &str,
    relaunch_exe: &str,
    is_msi: bool,
) -> String {
    let installer = escape_powershell_single_quoted(installer_path);
    let relaunch = escape_powershell_single_quoted(relaunch_exe);
    let install_line = if is_msi {
        format!(
            "Start-Process -FilePath 'msiexec.exe' -ArgumentList '/i','{installer}','/qn','/norestart' -Wait -WindowStyle Hidden"
        )
    } else {
        format!(
            "Start-Process -FilePath '{installer}' -ArgumentList '/S' -Wait -WindowStyle Hidden"
        )
    };

    format!(
        r#"$ErrorActionPreference = 'SilentlyContinue'
Wait-Process -Id {pid} -Timeout 20 -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 400
{install_line}
if (Test-Path -LiteralPath '{relaunch}') {{
    Start-Process -FilePath '{relaunch}'
}} elseif (Test-Path -LiteralPath (Join-Path $env:LOCALAPPDATA 'Pareto Aurora\pareto-app.exe')) {{
    Start-Process -FilePath (Join-Path $env:LOCALAPPDATA 'Pareto Aurora\pareto-app.exe')
}}
Remove-Item -LiteralPath '{installer}' -Force -ErrorAction SilentlyContinue
Remove-Item -LiteralPath $PSCommandPath -Force -ErrorAction SilentlyContinue
"#
    )
}

mod commands {
    use super::*;

    /// Return application version, host OS/architecture, and desktop mode flag.
    #[tauri::command]
    pub fn get_app_info(app: tauri::AppHandle) -> AppInfo {
        AppInfo {
            version: app.package_info().version.to_string(),
            os: std::env::consts::OS.to_string(),
            arch: std::env::consts::ARCH.to_string(),
            desktop_mode: true,
        }
    }

    fn update_error_status(current_version: &str, error: String) -> AppUpdateStatus {
        AppUpdateStatus {
            current_version: current_version.to_string(),
            latest_version: current_version.to_string(),
            has_update: false,
            download_url: None,
            notes: None,
            published_at: None,
            sha256: None,
            error: Some(error),
        }
    }

    /// Fetch the release manifest and compare it with the running app version.
    ///
    /// Offline/404/invalid responses are reported through `error` instead of
    /// failing the command, so the desktop app never breaks while checking.
    #[tauri::command]
    pub async fn check_app_update(
        app: tauri::AppHandle,
        manifest_url: String,
    ) -> Result<AppUpdateStatus, String> {
        let current_version = app.package_info().version.to_string();

        let manifest_url = match validate_update_url(&manifest_url) {
            Ok(url) => url,
            Err(err) => return Ok(update_error_status(&current_version, err)),
        };

        let client = match http_client() {
            Ok(client) => client,
            Err(err) => return Ok(update_error_status(&current_version, err)),
        };

        let response = match client
            .get(&manifest_url)
            .timeout(UPDATE_CHECK_TIMEOUT)
            .send()
            .await
        {
            Ok(response) => response,
            Err(err) => return Ok(update_error_status(&current_version, err.to_string())),
        };

        let status = response.status();
        if !status.is_success() {
            return Ok(update_error_status(
                &current_version,
                format!("Update manifest returned HTTP {status}"),
            ));
        }

        let bytes = match response.bytes().await {
            Ok(bytes) => bytes,
            Err(err) => return Ok(update_error_status(&current_version, err.to_string())),
        };

        let manifest: UpdateManifest = match serde_json::from_slice(&bytes) {
            Ok(manifest) => manifest,
            Err(err) => {
                return Ok(update_error_status(
                    &current_version,
                    format!("Invalid update manifest: {err}"),
                ))
            }
        };

        let latest_version = manifest
            .version
            .trim()
            .trim_start_matches(['v', 'V'])
            .to_string();
        let has_update = is_newer_version(&current_version, &latest_version);
        let download_url = manifest
            .download_url
            .map(|url| url.trim().to_string())
            .filter(|url| !url.is_empty());
        let notes = manifest
            .notes
            .map(|notes| notes.trim().to_string())
            .filter(|notes| !notes.is_empty());
        let published_at = manifest
            .published_at
            .map(|value| value.trim().to_string())
            .filter(|value| !value.is_empty());
        let sha256 = manifest
            .sha256
            .map(|value| value.trim().to_ascii_lowercase())
            .filter(|value| !value.is_empty());

        Ok(AppUpdateStatus {
            current_version,
            latest_version,
            has_update,
            download_url,
            notes,
            published_at,
            sha256,
            error: None,
        })
    }

    /// Download a release installer in the background and cache it in the temp
    /// directory. Reuses a cached installer when the expected digest matches.
    #[tauri::command]
    pub async fn download_update_in_background(
        download_url: String,
        version: Option<String>,
        expected_sha256: Option<String>,
    ) -> Result<UpdateDownloadResult, String> {
        let url = validate_update_url(&download_url)?;
        let expected = expected_sha256
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .map(|value| value.to_ascii_lowercase());

        let path_part = url
            .split(['?', '#'])
            .next()
            .unwrap_or(&url)
            .to_ascii_lowercase();
        let is_msi = path_part.ends_with(".msi");
        let extension = if is_msi { "msi" } else { "exe" };
        let version_suffix = version
            .as_deref()
            .map(sanitize_version)
            .filter(|value| !value.is_empty())
            .unwrap_or_else(|| "latest".to_string());
        let file_name = format!("pareto-update-{version_suffix}.{extension}");
        let file_path = std::env::temp_dir().join(&file_name);

        if file_path.is_file() {
            let cached_ok = match expected.as_deref() {
                Some(expected_hex) => std::fs::read(&file_path)
                    .map(|bytes| verify_sha256(&bytes, expected_hex).is_ok())
                    .unwrap_or(false),
                None => true,
            };
            if cached_ok {
                return Ok(UpdateDownloadResult {
                    file_path: file_path.to_string_lossy().to_string(),
                    version: version_suffix,
                    already_cached: true,
                });
            }
        }

        let client = http_client()?;

        let response = client
            .get(&url)
            .timeout(UPDATE_DOWNLOAD_TIMEOUT)
            .send()
            .await
            .map_err(|err| format!("Failed to download update: {err}"))?;
        let status = response.status();
        if !status.is_success() {
            return Err(format!("Update download returned HTTP {status}"));
        }

        let bytes = response
            .bytes()
            .await
            .map_err(|err| format!("Failed to read update installer: {err}"))?;
        if bytes.is_empty() {
            return Err("Downloaded update installer is empty".to_string());
        }

        let part_path = std::env::temp_dir().join(format!("{file_name}.part"));
        std::fs::write(&part_path, &bytes)
            .map_err(|err| format!("Failed to write update installer: {err}"))?;

        if let Some(expected_hex) = expected.as_deref() {
            if let Err(err) = verify_sha256(&bytes, expected_hex) {
                let _ = std::fs::remove_file(&part_path);
                return Err(err);
            }
        }

        if file_path.exists() {
            let _ = std::fs::remove_file(&file_path);
        }
        if let Err(err) = std::fs::rename(&part_path, &file_path) {
            let _ = std::fs::remove_file(&part_path);
            return Err(format!("Failed to finalize update installer: {err}"));
        }

        Ok(UpdateDownloadResult {
            file_path: file_path.to_string_lossy().to_string(),
            version: version_suffix,
            already_cached: false,
        })
    }

    /// Launch a hidden PowerShell helper that waits for the current app to
    /// exit, installs the cached update silently, and relaunches the app.
    #[tauri::command]
    pub async fn apply_downloaded_update(
        app: tauri::AppHandle,
        file_path: String,
    ) -> Result<UpdateInstallResult, String> {
        let canonical_temp = std::fs::canonicalize(std::env::temp_dir())
            .map_err(|err| format!("Failed to resolve temp directory: {err}"))?;
        let canonical_installer = std::fs::canonicalize(&file_path)
            .map_err(|err| format!("Update installer not found: {err}"))?;
        if !canonical_installer.is_file() {
            return Err("Update installer path is not a file".to_string());
        }
        if !canonical_installer.starts_with(&canonical_temp) {
            return Err("Update installer must be inside the temp directory".to_string());
        }

        let pid = std::process::id();
        let current_exe = std::env::current_exe()
            .map_err(|err| format!("Failed to resolve current executable: {err}"))?;
        let relaunch_exe = current_exe.to_string_lossy().to_string();
        let installer_str = canonical_installer.to_string_lossy().to_string();
        let is_msi = canonical_installer
            .extension()
            .and_then(|ext| ext.to_str())
            .map(|ext| ext.eq_ignore_ascii_case("msi"))
            .unwrap_or(false);

        let script = build_silent_update_script(pid, &installer_str, &relaunch_exe, is_msi);
        let script_path = std::env::temp_dir().join(format!("pareto-update-apply-{pid}.ps1"));
        std::fs::write(&script_path, script)
            .map_err(|err| format!("Failed to write update helper script: {err}"))?;

        let mut command = std::process::Command::new("powershell.exe");
        command.args([
            "-NoProfile",
            "-ExecutionPolicy",
            "Bypass",
            "-WindowStyle",
            "Hidden",
            "-File",
        ]);
        command.arg(&script_path);
        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            command.creation_flags(CREATE_NO_WINDOW);
        }
        command
            .spawn()
            .map_err(|err| format!("Failed to launch update helper: {err}"))?;

        // Give the IPC response time to reach the webview before exiting so the
        // helper can wait on this PID and replace `pareto-app.exe` cleanly.
        let app_handle = app.clone();
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(250));
            app_handle.exit(0);
        });

        Ok(UpdateInstallResult {
            file_path: installer_str,
            launched: true,
        })
    }

    /// Download a release installer to the temp directory and launch it
    /// silently via the background helper (kept for backwards compatibility).
    #[tauri::command]
    pub async fn download_and_install_update(
        app: tauri::AppHandle,
        download_url: String,
        version: Option<String>,
        expected_sha256: Option<String>,
    ) -> Result<UpdateInstallResult, String> {
        let downloaded =
            download_update_in_background(download_url, version, expected_sha256).await?;
        apply_downloaded_update(app, downloaded.file_path).await
    }
}

/// Configure and run the Pareto Tauri desktop application.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_shell::init())
        .setup(tabs::setup)
        .invoke_handler(tauri::generate_handler![
            commands::get_app_info,
            commands::check_app_update,
            commands::download_and_install_update,
            commands::download_update_in_background,
            commands::apply_downloaded_update
        ])
        .run(tauri::generate_context!())
        .expect("error while running Pareto Aurora desktop application");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn is_newer_version_compares_major_minor_patch() {
        assert!(is_newer_version("0.1.0", "0.2.0"));
        assert!(is_newer_version("0.1.0", "v0.1.1"));
        assert!(is_newer_version("v1.2.3", "1.10.0"));
        assert!(is_newer_version("1.2.9", "1.3.0"));
        assert!(is_newer_version("0.1.0", "0.2.0-beta.1"));
        assert!(!is_newer_version("0.2.0", "0.2.0"));
        assert!(!is_newer_version("0.2.0-rc.1", "v0.2.0"));
        assert!(!is_newer_version("0.3.0", "0.2.9"));
        assert!(!is_newer_version("1.0.0", "v0.9.9"));
        assert!(!is_newer_version("not-a-version", "1.0.0"));
        assert!(!is_newer_version("1.0.0", "not-a-version"));
    }

    #[test]
    fn validate_update_url_accepts_https_and_loopback_http() {
        assert_eq!(
            validate_update_url("  https://releases.pareto.app/pareto.exe  ").unwrap(),
            "https://releases.pareto.app/pareto.exe"
        );
        assert_eq!(
            validate_update_url("http://127.0.0.1:8080/pareto.exe").unwrap(),
            "http://127.0.0.1:8080/pareto.exe"
        );
        assert_eq!(
            validate_update_url("http://localhost:8080/pareto.msi").unwrap(),
            "http://localhost:8080/pareto.msi"
        );
    }

    #[test]
    fn validate_update_url_rejects_insecure_or_invalid_urls() {
        assert!(validate_update_url("").is_err());
        assert!(validate_update_url("   ").is_err());
        assert!(validate_update_url("http://example.com/pareto.exe").is_err());
        assert!(validate_update_url("http://127.0.0.1.evil.com/pareto.exe").is_err());
        assert!(validate_update_url("ftp://example.com/pareto.exe").is_err());
        assert!(validate_update_url("file:///C:/temp/pareto.exe").is_err());
        assert!(validate_update_url("not a url").is_err());
    }

    #[test]
    fn update_manifest_accepts_camel_case_and_snake_case_fields() {
        let camel: UpdateManifest = serde_json::from_str(
            r#"{"version":"0.2.0","downloadUrl":"https://example.com/app.exe","notes":"Melhorias","publishedAt":"2026-01-01T00:00:00Z"}"#,
        )
        .unwrap();
        assert_eq!(camel.version, "0.2.0");
        assert_eq!(
            camel.download_url.as_deref(),
            Some("https://example.com/app.exe")
        );
        assert_eq!(camel.notes.as_deref(), Some("Melhorias"));
        assert_eq!(camel.published_at.as_deref(), Some("2026-01-01T00:00:00Z"));

        let snake: UpdateManifest = serde_json::from_str(
            r#"{"version":"0.2.0","download_url":"https://example.com/app.msi","published_at":"2026-01-02T00:00:00Z"}"#,
        )
        .unwrap();
        assert_eq!(
            snake.download_url.as_deref(),
            Some("https://example.com/app.msi")
        );
        assert_eq!(snake.published_at.as_deref(), Some("2026-01-02T00:00:00Z"));
    }

    #[test]
    fn verify_sha256_accepts_valid_digest_case_insensitively() {
        // SHA-256("abc")
        let expected = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
        assert!(verify_sha256(b"abc", expected).is_ok());
        assert!(verify_sha256(b"abc", &expected.to_uppercase()).is_ok());
        assert!(verify_sha256(
            b"abc",
            "  BA7816BF8F01CFEA414140DE5DAE2223B00361A396177A9CB410FF61F20015AD  "
        )
        .is_ok());
    }

    #[test]
    fn verify_sha256_rejects_mismatched_digest() {
        let expected = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
        assert!(verify_sha256(b"abd", expected).is_err());
        assert!(verify_sha256(b"abc", "0000").is_err());
        assert!(verify_sha256(b"abc", "").is_err());
    }

    #[test]
    fn build_silent_update_script_nsis_waits_installs_silently_and_relaunches() {
        let script = build_silent_update_script(
            4321,
            r"C:\Temp\pareto-update-0.1.2.exe",
            r"C:\Users\Teste\AppData\Local\Pareto Aurora\pareto-app.exe",
            false,
        );
        assert!(script.contains("Wait-Process -Id 4321 -Timeout 20"));
        assert!(script.contains("Start-Sleep -Milliseconds 400"));
        assert!(script.contains(
            r"Start-Process -FilePath 'C:\Temp\pareto-update-0.1.2.exe' -ArgumentList '/S' -Wait -WindowStyle Hidden"
        ));
        assert!(script.contains(
            r"Start-Process -FilePath 'C:\Users\Teste\AppData\Local\Pareto Aurora\pareto-app.exe'"
        ));
        assert!(script.contains(r"Pareto Aurora\pareto-app.exe"));
        assert!(script.contains(r"Remove-Item -LiteralPath 'C:\Temp\pareto-update-0.1.2.exe'"));
        assert!(script.contains("Remove-Item -LiteralPath $PSCommandPath"));
        assert!(!script.contains("msiexec.exe"));
    }

    #[test]
    fn build_silent_update_script_msi_uses_msiexec_quiet_flags() {
        let script = build_silent_update_script(
            99,
            r"C:\Temp\pareto-update-0.1.2.msi",
            r"C:\Program Files\Pareto Aurora\pareto-app.exe",
            true,
        );
        assert!(script.contains("Wait-Process -Id 99 -Timeout 20"));
        assert!(script.contains(
            r"Start-Process -FilePath 'msiexec.exe' -ArgumentList '/i','C:\Temp\pareto-update-0.1.2.msi','/qn','/norestart' -Wait -WindowStyle Hidden"
        ));
        assert!(script.contains(
            r"Start-Process -FilePath 'C:\Program Files\Pareto Aurora\pareto-app.exe'"
        ));
        assert!(!script.contains("-ArgumentList '/S'"));
    }

    #[test]
    fn build_silent_update_script_escapes_single_quotes() {
        let script = build_silent_update_script(
            1,
            r"C:\Temp\O'Brien\pareto.exe",
            r"C:\Users\O'Brien\pareto-app.exe",
            false,
        );
        assert!(script.contains(r"'C:\Temp\O''Brien\pareto.exe'"));
        assert!(script.contains(r"'C:\Users\O''Brien\pareto-app.exe'"));
    }

    #[test]
    fn update_download_result_serializes_with_camel_case_fields() {
        let result = UpdateDownloadResult {
            file_path: r"C:\Temp\pareto-update-0.1.2.exe".to_string(),
            version: "0.1.2".to_string(),
            already_cached: true,
        };
        let json = serde_json::to_value(&result).unwrap();
        assert_eq!(json["filePath"], r"C:\Temp\pareto-update-0.1.2.exe");
        assert_eq!(json["version"], "0.1.2");
        assert_eq!(json["alreadyCached"], true);
    }

    #[test]
    fn update_manifest_parses_sha256_and_defaults_to_none() {
        let with_sha: UpdateManifest = serde_json::from_str(
            r#"{"version":"0.2.0","downloadUrl":"https://example.com/app.exe","sha256":"BA7816BF8F01CFEA414140DE5DAE2223B00361A396177A9CB410FF61F20015AD"}"#,
        )
        .unwrap();
        assert_eq!(
            with_sha.sha256.as_deref(),
            Some("BA7816BF8F01CFEA414140DE5DAE2223B00361A396177A9CB410FF61F20015AD")
        );

        let without_sha: UpdateManifest =
            serde_json::from_str(r#"{"version":"0.2.0"}"#).unwrap();
        assert_eq!(without_sha.sha256, None);
    }

    #[test]
    fn app_info_serializes_with_camel_case_fields() {
        let info = AppInfo {
            version: "0.1.0".to_string(),
            os: "windows".to_string(),
            arch: "x86_64".to_string(),
            desktop_mode: true,
        };
        let json = serde_json::to_value(&info).unwrap();
        assert_eq!(json["version"], "0.1.0");
        assert_eq!(json["os"], "windows");
        assert_eq!(json["arch"], "x86_64");
        assert_eq!(json["desktopMode"], true);
    }
}
