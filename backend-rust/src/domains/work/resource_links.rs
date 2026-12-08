//! Operational selectors attached to tasks.

use std::sync::Arc;

use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{delete, get},
    Json, Router,
};
use chrono::NaiveDate;
use serde::Deserialize;
use serde_json::{json, Map, Value};
use sqlx::{PgExecutor, Postgres, Transaction};

use super::super::{actor_context, has_capability, ActorContext};
use crate::{ApiError, AppState};

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(
            "/api/v1/tasks/:task_id/resource-links",
            get(list).post(create),
        )
        .route(
            "/api/v1/tasks/:task_id/resource-links/:link_id",
            delete(remove),
        )
}

#[derive(Deserialize)]
struct CreateLink {
    resource_type: String,
    resource_id: Option<String>,
    #[serde(default)]
    parameters: Map<String, Value>,
    #[serde(default = "default_purpose")]
    purpose: String,
}

fn default_purpose() -> String {
    "verification".into()
}

enum LinkError {
    Api(ApiError),
    Detail(StatusCode, String),
}

impl From<ApiError> for LinkError {
    fn from(error: ApiError) -> Self {
        Self::Api(error)
    }
}

impl From<sqlx::Error> for LinkError {
    fn from(_: sqlx::Error) -> Self {
        Self::Api(ApiError::Internal)
    }
}

impl IntoResponse for LinkError {
    fn into_response(self) -> Response {
        match self {
            Self::Api(error) => error.into_response(),
            Self::Detail(status, detail) => {
                (status, Json(json!({"detail":detail}))).into_response()
            }
        }
    }
}

fn invalid(detail: impl Into<String>) -> LinkError {
    LinkError::Detail(StatusCode::BAD_REQUEST, detail.into())
}

fn missing_task() -> LinkError {
    LinkError::Detail(StatusCode::NOT_FOUND, "Task not found".into())
}

#[derive(PartialEq)]
struct TaskAccess {
    scope: String,
    owner: Option<String>,
    team: Option<String>,
}

async fn access<'e>(
    executor: impl PgExecutor<'e>,
    actor: &ActorContext,
    task: i32,
    lock: bool,
) -> Result<TaskAccess, LinkError> {
    let query = if lock {
        "SELECT visibility_scope,owner_id,team_id FROM tasks
         WHERE id=$1 AND company_id=$2 AND archived_at IS NULL FOR SHARE"
    } else {
        "SELECT visibility_scope,owner_id,team_id FROM tasks
         WHERE id=$1 AND company_id=$2 AND archived_at IS NULL"
    };
    let (scope, owner, team) = sqlx::query_as::<_, (String, Option<String>, Option<String>)>(query)
        .bind(task)
        .bind(actor.company_id)
        .fetch_optional(executor)
        .await?
        .ok_or_else(missing_task)?;
    let visible = matches!(scope.as_str(), "general" | "team")
        || (matches!(scope.as_str(), "personal" | "private")
            && owner.as_deref() == Some(&actor.user_id));
    if !visible {
        return Err(missing_task());
    }
    Ok(TaskAccess { scope, owner, team })
}

async fn checked_write(
    state: &AppState,
    actor: &ActorContext,
    task: i32,
    denied: &str,
) -> Result<Transaction<'static, Postgres>, LinkError> {
    let prior = access(&state.db, actor, task, false).await?;
    let allowed = match prior.scope.as_str() {
        "personal" | "private" => true,
        "team" => has_capability(state, actor, "tasks.edit", "team", prior.team.as_deref()).await?,
        _ => has_capability(state, actor, "tasks.edit", "company", None).await?,
    };
    if !allowed {
        return Err(LinkError::Detail(StatusCode::FORBIDDEN, denied.into()));
    }
    let mut tx = state.db.begin().await?;
    if access(&mut *tx, actor, task, true).await? != prior {
        return Err(missing_task());
    }
    Ok(tx)
}

fn date_parameter(parameters: &Map<String, Value>, field: &str) -> Result<NaiveDate, LinkError> {
    let value = parameters
        .get(field)
        .and_then(Value::as_str)
        .filter(|value| !value.trim().is_empty())
        .ok_or_else(|| {
            invalid(format!(
                "O parâmetro '{field}' é obrigatório e deve ser uma string no formato AAAA-MM-DD."
            ))
        })?;
    value.trim().parse().map_err(|_| {
        invalid(format!(
            "Formato de data inválido para {field}: deve ser AAAA-MM-DD."
        ))
    })
}

impl CreateLink {
    fn validate(mut self) -> Result<Self, LinkError> {
        if self.resource_type.is_empty()
            || self.resource_type.chars().count() > 64
            || self
                .resource_id
                .as_ref()
                .is_some_and(|id| id.chars().count() > 128)
            || self.purpose.chars().count() > 64
        {
            return Err(LinkError::Detail(
                StatusCode::UNPROCESSABLE_ENTITY,
                "Dados do vínculo inválidos.".into(),
            ));
        }
        self.resource_type = self.resource_type.trim().to_lowercase();
        self.resource_id = self
            .resource_id
            .filter(|id| !id.is_empty())
            .map(|id| id.trim().to_owned());
        if self.purpose.is_empty() {
            self.purpose = default_purpose();
        }
        match self.resource_type.as_str() {
            "financial_period" => {
                let base = match self.parameters.get("date_basis") {
                    None | Some(Value::Null | Value::Bool(false)) => "due_date".into(),
                    Some(Value::String(value)) if value.is_empty() => "due_date".into(),
                    Some(Value::String(value)) => value.trim().to_lowercase(),
                    Some(value) => value.to_string().to_lowercase(),
                };
                if !matches!(base.as_str(), "due_date" | "competence_date" | "payment_date") {
                    return Err(invalid(format!("Base temporal '{base}' inválida. Permitidas: competence_date, due_date, payment_date")));
                }
                let start = date_parameter(&self.parameters, "start_date")?;
                let end = date_parameter(&self.parameters, "end_date")?;
                if start > end {
                    let start_value = self.parameters["start_date"].as_str().unwrap_or_default();
                    let end_value = self.parameters["end_date"].as_str().unwrap_or_default();
                    return Err(invalid(format!("Intervalo de datas inválido: start_date ({start_value}) não pode ser posterior a end_date ({end_value}).")));
                }
                self.parameters.insert("date_basis".into(), json!(base));
                self.parameters.insert("start_date".into(), json!(start));
                self.parameters.insert("end_date".into(), json!(end));
            }
            kind @ ("financial_posting" | "purchase_operation") => {
                let label = if kind == "financial_posting" { "do lançamento financeiro" } else { "da operação de compra" };
                let id = self.resource_id.as_deref().filter(|id| !id.is_empty()).ok_or_else(|| {
                    invalid(format!("O identificador {label} (resource_id) é obrigatório."))
                })?;
                if id.parse::<i64>().is_err() {
                    return Err(invalid(format!("O identificador {label} deve ser um número inteiro.")));
                }
            }
            kind => return Err(invalid(format!(
                "Tipo de recurso '{kind}' não suportado. Tipos permitidos: financial_period, financial_posting, purchase_operation"
            ))),
        }
        self.parameters.retain(|_, value| {
            matches!(value, Value::String(_) | Value::Bool(_) | Value::Number(_))
        });
        Ok(self)
    }
}

fn response(mut link: Value) -> Value {
    link["parameters"] = link["parameters"]
        .as_str()
        .and_then(|raw| serde_json::from_str::<Map<String, Value>>(raw).ok())
        .unwrap_or_default()
        .into();
    link
}

async fn activity(
    tx: &mut Transaction<'_, Postgres>,
    actor: &ActorContext,
    task: i32,
    event: &str,
    payload: Value,
) -> Result<(), LinkError> {
    sqlx::query("INSERT INTO task_activity(company_id,task_id,actor_id,event_type,source_client,payload,created_at)
                  VALUES($1,$2,$3,$4,'web',$5,timezone('UTC',now()))")
        .bind(actor.company_id).bind(task).bind(&actor.user_id).bind(event).bind(payload.to_string())
        .execute(&mut **tx).await?;
    Ok(())
}

async fn list(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(task): Path<i32>,
) -> Result<Json<Vec<Value>>, LinkError> {
    let actor = actor_context(&headers, &state).await?;
    let mut tx = state.db.begin().await?;
    access(&mut *tx, &actor, task, true).await?;
    let links = sqlx::query_scalar::<_, Value>(
        "SELECT to_jsonb(l) FROM task_resource_links l WHERE company_id=$1 AND task_id=$2 ORDER BY id",
    )
    .bind(actor.company_id).bind(task).fetch_all(&mut *tx).await?;
    tx.commit().await?;
    Ok(Json(links.into_iter().map(response).collect()))
}

async fn create(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(task): Path<i32>,
    Json(input): Json<CreateLink>,
) -> Result<Json<Value>, LinkError> {
    let actor = actor_context(&headers, &state).await?;
    let mut tx = checked_write(
        &state,
        &actor,
        task,
        "Você não tem permissão para vincular recursos a esta tarefa.",
    )
    .await?;
    let input = input.validate()?;
    let link = sqlx::query_scalar::<_, Value>(
        "INSERT INTO task_resource_links AS l(company_id, task_id, resource_type, resource_id, parameters, purpose,
            created_by, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,timezone('UTC',now()),timezone('UTC',now()))
          RETURNING to_jsonb(l)",
    )
    .bind(actor.company_id).bind(task).bind(&input.resource_type).bind(&input.resource_id)
    .bind(Value::Object(input.parameters).to_string()).bind(&input.purpose).bind(&actor.user_id)
    .fetch_one(&mut *tx).await?;
    activity(&mut tx, &actor, task, "resource_link_added", json!({
        "resource_type":input.resource_type, "resource_id":input.resource_id, "purpose":input.purpose
    })).await?;
    tx.commit().await?;
    Ok(Json(response(link)))
}

async fn remove(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((task, link)): Path<(i32, i32)>,
) -> Result<Json<Value>, LinkError> {
    let actor = actor_context(&headers, &state).await?;
    let mut tx = checked_write(
        &state,
        &actor,
        task,
        "Você não tem permissão para remover vínculos desta tarefa.",
    )
    .await?;
    let resource_type = sqlx::query_scalar::<_, String>(
        "DELETE FROM task_resource_links WHERE company_id=$1 AND task_id=$2 AND id=$3 RETURNING resource_type",
    )
    .bind(actor.company_id).bind(task).bind(link).fetch_optional(&mut *tx).await?
    .ok_or_else(|| LinkError::Detail(StatusCode::NOT_FOUND, "Vínculo de recurso não encontrado.".into()))?;
    activity(
        &mut tx,
        &actor,
        task,
        "resource_link_removed",
        json!({
            "link_id":link, "resource_type":resource_type
        }),
    )
    .await?;
    tx.commit().await?;
    Ok(Json(json!({"ok":true,"deleted_id":link})))
}
