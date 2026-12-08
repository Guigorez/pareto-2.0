use std::{collections::HashSet, sync::Arc};

use axum::{
    extract::{rejection::JsonRejection, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use chrono::{NaiveDateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};

use crate::{authorized_actor, ApiError, AppState};

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/home/preferences", get(load).put(save))
        .route("/api/v1/home/preferences/reset", post(reset))
}

#[derive(Deserialize, Serialize)]
struct Widget {
    id: String,
    #[serde(default = "visible")]
    visible: bool,
    order: i64,
    #[serde(default = "half")]
    size: Option<String>,
    settings: Option<Map<String, Value>>,
}

fn visible() -> bool {
    true
}

fn half() -> Option<String> {
    Some("half".to_owned())
}

impl Widget {
    fn is_valid(&self) -> bool {
        !self.id.is_empty()
            && self.id.chars().count() <= 64
            && self.order >= 0
            && self
                .size
                .as_ref()
                .is_none_or(|size| size.chars().count() <= 32)
    }
}

#[derive(Deserialize)]
struct Update {
    widgets: Vec<Widget>,
    preset: Option<String>,
    version: Option<i32>,
}

#[derive(Deserialize)]
struct SavedLayout {
    #[serde(default)]
    widgets: Vec<Widget>,
    #[serde(default = "custom_preset")]
    preset: String,
}

fn custom_preset() -> String {
    "custom".into()
}

#[derive(Serialize)]
struct Preferences {
    version: i32,
    widgets: Vec<Widget>,
    preset: String,
    updated_at: Option<NaiveDateTime>,
}

#[derive(Serialize)]
struct Saved {
    status: &'static str,
    updated_at: NaiveDateTime,
}

fn defaults(is_superuser: bool) -> Preferences {
    let widgets = [
        ("my_day", true, "full"),
        ("sales_mtd", true, "half"),
        ("finance_dre", true, "half"),
        ("purchase_rupture", true, "half"),
        ("operations", true, "half"),
        ("executive", is_superuser, "full"),
    ]
    .into_iter()
    .enumerate()
    .map(|(order, (id, visible, size))| Widget {
        id: id.into(),
        order: order as i64,
        visible,
        size: Some(size.into()),
        settings: None,
    })
    .collect();
    // The authenticated Python request sets role to admin for superusers and user otherwise.
    Preferences {
        version: 1,
        widgets,
        preset: if is_superuser { "admin" } else { "default" }.into(),
        updated_at: None,
    }
}

async fn load(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Preferences>, ApiError> {
    let actor = authorized_actor(&headers, &state).await?;
    let saved: Option<(String, i32, NaiveDateTime)> = sqlx::query_as(
        "SELECT layout, version, updated_at FROM user_dashboard_preferences
         WHERE user_id=$1 AND company_id=$2 AND dashboard_key='home'",
    )
    .bind(actor.user_id)
    .bind(actor.company_id)
    .fetch_optional(&state.db)
    .await
    .map_err(|_| ApiError::Internal)?;
    if let Some((layout, version, updated_at)) = saved {
        if let Ok(layout) = serde_json::from_str::<SavedLayout>(&layout) {
            if version >= 0
                && layout.preset.chars().count() <= 64
                && layout.widgets.iter().all(Widget::is_valid)
            {
                return Ok(Json(Preferences {
                    version: version.max(1),
                    widgets: layout.widgets,
                    preset: layout.preset,
                    updated_at: Some(updated_at),
                }));
            }
        }
    }
    Ok(Json(defaults(actor.is_superuser)))
}

async fn save(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    body: Result<Json<Update>, JsonRejection>,
) -> Result<Json<Saved>, Response> {
    let actor = authorized_actor(&headers, &state)
        .await
        .map_err(IntoResponse::into_response)?;
    let Json(update) = body.map_err(|rejection| invalid(rejection.body_text()))?;
    if !(1..=50).contains(&update.widgets.len()) {
        return Err(invalid("O layout exige de 1 a 50 widgets.".into()));
    }
    if update.widgets.iter().any(|widget| !widget.is_valid()) {
        return Err(invalid("A configuração de um widget é inválida.".into()));
    }
    let version = update.version.unwrap_or(1);
    let preset = update
        .preset
        .filter(|name| !name.is_empty())
        .unwrap_or_else(custom_preset);
    if version < 1 || preset.chars().count() > 64 {
        return Err(invalid("A versão ou o nome do preset é inválido.".into()));
    }
    let mut ids = HashSet::new();
    for widget in &update.widgets {
        if !ids.insert(widget.id.as_str()) {
            return Err(invalid(format!(
                "Widget ID duplicado detectado: '{}'.",
                widget.id
            )));
        }
    }

    let now = Utc::now().naive_utc();
    let layout = json!({"version": version, "preset": preset, "widgets": update.widgets});
    sqlx::query(
        "INSERT INTO user_dashboard_preferences
         (user_id, company_id, dashboard_key, layout, version, created_at, updated_at)
         VALUES ($1, $2, 'home', $3, $4, $5, $5)
         ON CONFLICT (user_id, company_id, dashboard_key)
         DO UPDATE SET layout=EXCLUDED.layout, version=EXCLUDED.version, updated_at=EXCLUDED.updated_at",
    )
    .bind(actor.user_id)
    .bind(actor.company_id)
    .bind(layout.to_string())
    .bind(version)
    .bind(now)
    .execute(&state.db)
    .await
    .map_err(|_| ApiError::Internal.into_response())?;
    Ok(Json(Saved {
        status: "ok",
        updated_at: now,
    }))
}

async fn reset(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Preferences>, ApiError> {
    let actor = authorized_actor(&headers, &state).await?;
    sqlx::query(
        "DELETE FROM user_dashboard_preferences
         WHERE user_id=$1 AND company_id=$2 AND dashboard_key='home'",
    )
    .bind(actor.user_id)
    .bind(actor.company_id)
    .execute(&state.db)
    .await
    .map_err(|_| ApiError::Internal)?;
    Ok(Json(defaults(actor.is_superuser)))
}

fn invalid(message: String) -> Response {
    (
        StatusCode::UNPROCESSABLE_ENTITY,
        Json(json!({"detail": message})),
    )
        .into_response()
}
