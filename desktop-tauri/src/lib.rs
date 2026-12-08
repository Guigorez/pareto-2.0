use serde::Serialize;
use std::time::Duration;
use tauri::Manager;

const HEALTH_CHECK_TIMEOUT: Duration = Duration::from_secs(3);

/// Runtime metadata exposed to the Pareto webview.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    pub version: String,
    pub os: String,
    pub arch: String,
    pub desktop_mode: bool,
}

/// Structured result of probing the Rust backend `/health` endpoint.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ApiHealthStatus {
    pub ok: bool,
    pub status_code: Option<u16>,
    pub url: String,
    pub error: Option<String>,
}

/// Normalize an API base URL and append `/health`.
pub fn build_health_url(api_base_url: &str) -> Result<String, String> {
    let trimmed = api_base_url.trim().trim_end_matches('/');
    if trimmed.is_empty() {
        return Err("API base URL must not be empty".to_string());
    }
    if !(trimmed.starts_with("http://") || trimmed.starts_with("https://")) {
        return Err("API base URL must start with http:// or https://".to_string());
    }
    Ok(format!("{trimmed}/health"))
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

    /// Check `<api_base_url>/health` via reqwest with a 3-second timeout.
    #[tauri::command]
    pub async fn check_api_health(api_base_url: String) -> Result<ApiHealthStatus, String> {
        let url = build_health_url(&api_base_url)?;
        let client = reqwest::Client::builder()
            .timeout(HEALTH_CHECK_TIMEOUT)
            .build()
            .map_err(|err| format!("Failed to initialize HTTP client: {err}"))?;

        match client.get(&url).send().await {
            Ok(response) => {
                let status = response.status();
                Ok(ApiHealthStatus {
                    ok: status.is_success(),
                    status_code: Some(status.as_u16()),
                    url,
                    error: if status.is_success() {
                        None
                    } else {
                        Some(format!("Unexpected HTTP status: {status}"))
                    },
                })
            }
            Err(err) => Ok(ApiHealthStatus {
                ok: false,
                status_code: None,
                url,
                error: Some(err.to_string()),
            }),
        }
    }
}

/// Configure and run the Pareto Tauri desktop application.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_shell::init())
        .invoke_handler(tauri::generate_handler![
            commands::get_app_info,
            commands::check_api_health
        ])
        .run(tauri::generate_context!())
        .expect("error while running Pareto desktop application");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn build_health_url_normalizes_trailing_slashes_and_whitespace() {
        assert_eq!(
            build_health_url("  http://127.0.0.1:8080///  ").unwrap(),
            "http://127.0.0.1:8080/health"
        );
        assert_eq!(
            build_health_url("https://api.pareto.local").unwrap(),
            "https://api.pareto.local/health"
        );
    }

    #[test]
    fn build_health_url_rejects_empty_or_non_http_urls() {
        assert!(build_health_url("").is_err());
        assert!(build_health_url("   ").is_err());
        assert!(build_health_url("ftp://127.0.0.1:8080").is_err());
        assert!(build_health_url("127.0.0.1:8080").is_err());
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
