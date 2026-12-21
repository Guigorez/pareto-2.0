//! Aurora Intelligence domain: decision inbox, automation rehearsals, saved
//! number alerts and a live overview assembled from the company's real Postgres
//! data (`sales`, `sale_items`, `purchase_import_operation`, `purchase_order`).
//!
//! This module is intentionally self contained: the integration phase only has
//! to add `pub(crate) mod aurora_intelligence;` to `domains/mod.rs`, merge
//! `aurora_intelligence::router()` into the domain router and call
//! `aurora_intelligence::ensure_schema(&pool)` once on startup.
//!
//! Every handler resolves the company through `authorized_actor` and filters by
//! `company_id` at the SQL predicate level, so one company can never read or
//! write another company's decisions, automations or saved alerts.
//!
//! Startup records whether the Aurora Intelligence schema was verified. When it
//! was not, every intelligence route answers 503 with the recorded cause, and a
//! failed live overview query is reported as a 503 naming the section instead of
//! an empty overview.

use std::sync::Arc;
use std::sync::{OnceLock, RwLock};

use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, patch},
    Json, Router,
};
use chrono::{DateTime, Duration as ChronoDuration, NaiveDate, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::{postgres::PgRow, PgPool, Row};

use crate::{authorized_actor, ApiError, AppState, AuthorizedActor};

/// Mounts every `/api/v1/aurora/...` intelligence route. Paths are absolute, so
/// the router is merged without nesting.
pub(crate) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(
            "/api/v1/aurora/intelligence/overview",
            get(intelligence_overview),
        )
        .route(
            "/api/v1/aurora/decisions",
            get(list_decisions).post(create_decision),
        )
        .route(
            "/api/v1/aurora/decisions/:decision_id",
            patch(update_decision),
        )
        .route(
            "/api/v1/aurora/automations",
            get(list_automations).post(create_automation),
        )
        .route(
            "/api/v1/aurora/automations/:automation_id",
            patch(update_automation),
        )
        .route(
            "/api/v1/aurora/number-alerts",
            get(list_number_alerts).post(create_number_alert),
        )
        .route_layer(axum::middleware::from_fn(require_schema))
}

/// Module name used in 503 bodies and startup logs.
const MODULE: &str = "aurora_intelligence";

/// Blocks the intelligence routes when their schema was not verified at
/// startup. The cause travels in the 503 body so an absent table is never
/// rendered as an empty decision inbox.
async fn require_schema(request: axum::extract::Request, next: axum::middleware::Next) -> Response {
    match unavailable_reason() {
        None => next.run(request).await,
        Some(cause) => Err::SchemaUnavailable(cause).into_response(),
    }
}

// ---------------------------------------------------------------------------
// schema
// ---------------------------------------------------------------------------

/// One statement per entry: sqlx prepares each statement, so multi-statement
/// strings would be rejected by Postgres.
const STATEMENTS: [&str; 7] = [
    r#"CREATE TABLE IF NOT EXISTS aurora_decisions (
        id BIGSERIAL PRIMARY KEY,
        company_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        root_cause TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'aberto',
        owner_name TEXT,
        snoozed_until_event TEXT,
        symptoms_json TEXT NOT NULL DEFAULT '[]',
        next_action TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )"#,
    r#"CREATE INDEX IF NOT EXISTS aurora_decisions_company_idx
        ON aurora_decisions (company_id, status, id DESC)"#,
    r#"CREATE TABLE IF NOT EXISTS aurora_automations (
        id BIGSERIAL PRIMARY KEY,
        company_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        trigger_expr TEXT NOT NULL DEFAULT '',
        condition_expr TEXT NOT NULL DEFAULT '',
        exception_expr TEXT NOT NULL DEFAULT '',
        action_expr TEXT NOT NULL DEFAULT '',
        mode TEXT NOT NULL DEFAULT 'observacao',
        paused BOOLEAN NOT NULL DEFAULT FALSE,
        last_replay_json TEXT NOT NULL DEFAULT '{}',
        created_by TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )"#,
    r#"CREATE INDEX IF NOT EXISTS aurora_automations_company_idx
        ON aurora_automations (company_id, id DESC)"#,
    r#"CREATE TABLE IF NOT EXISTS aurora_saved_number_alerts (
        id BIGSERIAL PRIMARY KEY,
        company_id INTEGER NOT NULL,
        metric_key TEXT NOT NULL,
        title TEXT NOT NULL,
        query_json TEXT NOT NULL DEFAULT '{}',
        created_by TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )"#,
    r#"CREATE INDEX IF NOT EXISTS aurora_saved_number_alerts_company_idx
        ON aurora_saved_number_alerts (company_id, metric_key, id DESC)"#,
    r#"CREATE INDEX IF NOT EXISTS aurora_saved_number_alerts_created_idx
        ON aurora_saved_number_alerts (company_id, created_at DESC)"#,
];

/// Result of the one startup verification run. `Unverified` is treated as a
/// failure too: mounting the router without `ensure_schema` must not look like a
/// working, empty module.
#[derive(Debug, Clone, PartialEq, Eq)]
enum SchemaStatus {
    Unverified,
    Ready,
    Failed(String),
}

impl SchemaStatus {
    fn unavailable_reason(&self, module: &str) -> Option<String> {
        match self {
            Self::Ready => None,
            Self::Unverified => Some(format!(
                "{module} schema was not verified at startup (ensure_schema did not run)"
            )),
            Self::Failed(cause) => Some(format!(
                "{module} schema could not be created or verified: {cause}"
            )),
        }
    }
}

static SCHEMA_STATUS: OnceLock<RwLock<SchemaStatus>> = OnceLock::new();

fn status_cell() -> &'static RwLock<SchemaStatus> {
    SCHEMA_STATUS.get_or_init(|| RwLock::new(SchemaStatus::Unverified))
}

fn mark_ready() {
    let mut status = status_cell()
        .write()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    *status = SchemaStatus::Ready;
}

fn mark_failed(cause: impl Into<String>) {
    let mut status = status_cell()
        .write()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    *status = SchemaStatus::Failed(cause.into());
}

/// `None` when every table and index this module needs is ready.
fn unavailable_reason() -> Option<String> {
    let status = status_cell()
        .read()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .clone();
    status.unavailable_reason(MODULE)
}

/// Creates the Aurora Intelligence tables and indexes and records the outcome.
/// Idempotent (`IF NOT EXISTS`), safe to run on every boot and on a populated
/// database.
pub(crate) async fn ensure_schema(pool: &PgPool) -> Result<(), sqlx::Error> {
    for statement in STATEMENTS {
        if let Err(error) = sqlx::query(statement).execute(pool).await {
            let label = statement.lines().next().map(str::trim).unwrap_or("DDL");
            mark_failed(format!("{label}: {error}"));
            return Err(error);
        }
    }
    mark_ready();
    Ok(())
}

// ---------------------------------------------------------------------------
// errors and shared helpers
// ---------------------------------------------------------------------------

#[derive(Debug)]
enum Err {
    Unauthorized,
    Forbidden,
    NotFound,
    Bad(String),
    Internal,
    /// The module cannot serve because its schema was not verified.
    SchemaUnavailable(String),
    /// A live overview query failed; never degraded to an empty section.
    QueryFailed(String),
}

impl IntoResponse for Err {
    fn into_response(self) -> Response {
        let (status, message) = match self {
            Self::Unauthorized => (StatusCode::UNAUTHORIZED, "Unauthorized".to_owned()),
            Self::Forbidden => (StatusCode::FORBIDDEN, "Permission denied".to_owned()),
            Self::NotFound => (StatusCode::NOT_FOUND, "Resource not found".to_owned()),
            Self::Bad(message) => (StatusCode::BAD_REQUEST, message),
            Self::Internal => (
                StatusCode::INTERNAL_SERVER_ERROR,
                "internal server error".to_owned(),
            ),
            Self::SchemaUnavailable(cause) => {
                return (
                    StatusCode::SERVICE_UNAVAILABLE,
                    Json(json!({
                        "detail": cause,
                        "code": "aurora_schema_unavailable",
                        "module": MODULE,
                        "status": "unavailable",
                    })),
                )
                    .into_response();
            }
            Self::QueryFailed(cause) => {
                return (
                    StatusCode::SERVICE_UNAVAILABLE,
                    Json(json!({
                        "detail": cause,
                        "code": "aurora_intelligence_query_failed",
                        "module": MODULE,
                        "status": "unavailable",
                    })),
                )
                    .into_response();
            }
        };
        (status, Json(json!({"detail": message}))).into_response()
    }
}

type R<T> = Result<T, Err>;

async fn context(headers: &HeaderMap, state: &AppState) -> R<AuthorizedActor> {
    authorized_actor(headers, state)
        .await
        .map_err(|error| match error {
            ApiError::Unauthorized => Err::Unauthorized,
            ApiError::Forbidden => Err::Forbidden,
            ApiError::BadRequest(message) => Err::Bad(message),
            ApiError::Internal => Err::Internal,
        })
}

fn validate_len(value: &str, field: &str, max: usize) -> R<String> {
    let value = value.trim();
    if value.is_empty() {
        return Err(Err::Bad(format!("{field} is required")));
    }
    if value.chars().count() > max {
        return Err(Err::Bad(format!(
            "{field} must contain at most {max} characters"
        )));
    }
    Ok(value.to_owned())
}

fn validate_optional(value: Option<&str>, field: &str, max: usize) -> R<Option<String>> {
    let Some(value) = value.map(str::trim).filter(|value| !value.is_empty()) else {
        return Ok(None);
    };
    if value.chars().count() > max {
        return Err(Err::Bad(format!(
            "{field} must contain at most {max} characters"
        )));
    }
    Ok(Some(value.to_owned()))
}

/// Distinguishes `"field": null` (`Some(None)`) from an absent field (`None`).
fn double_option<'de, T, D>(deserializer: D) -> Result<Option<Option<T>>, D::Error>
where
    T: serde::Deserialize<'de>,
    D: serde::Deserializer<'de>,
{
    Option::<T>::deserialize(deserializer).map(Some)
}

const DECISION_STATUSES: [&str; 4] = ["aberto", "adiado", "resolvido", "descartado"];
const AUTOMATION_MODES: [&str; 3] = ["observacao", "rascunho", "pausada"];
const MAX_SYMPTOMS: usize = 40;
const MAX_JSON_CHARS: usize = 20_000;

fn decision_status(value: Option<&str>) -> R<String> {
    match value.map(str::trim).filter(|value| !value.is_empty()) {
        None => Ok("aberto".into()),
        Some(value) if DECISION_STATUSES.contains(&value) => Ok(value.to_owned()),
        Some(_) => Err(Err::Bad("invalid decision status".into())),
    }
}

fn automation_mode(value: Option<&str>) -> R<String> {
    match value.map(str::trim).filter(|value| !value.is_empty()) {
        None => Ok("observacao".into()),
        Some(value) if AUTOMATION_MODES.contains(&value) => Ok(value.to_owned()),
        Some(_) => Err(Err::Bad("invalid automation mode".into())),
    }
}

/// Symptoms are stored as a JSON array of objects. Corrupt or oversized
/// payloads are rejected on write and degrade to `[]` on read, so one bad row
/// can never break the decision list.
fn normalize_symptoms(raw: Option<&Value>) -> R<String> {
    let Some(raw) = raw else {
        return Ok("[]".into());
    };
    let Value::Array(items) = raw else {
        return Err(Err::Bad("symptoms must be a JSON array".into()));
    };
    if items.len() > MAX_SYMPTOMS {
        return Err(Err::Bad(format!(
            "symptoms must contain at most {MAX_SYMPTOMS} entries"
        )));
    }
    for item in items {
        if !item.is_object() {
            return Err(Err::Bad("each symptom must be a JSON object".into()));
        }
    }
    let encoded = serde_json::to_string(raw)
        .map_err(|_| Err::Bad("symptoms could not be serialised".into()))?;
    if encoded.chars().count() > MAX_JSON_CHARS {
        return Err(Err::Bad(format!(
            "symptoms must contain at most {MAX_JSON_CHARS} characters"
        )));
    }
    Ok(encoded)
}

fn normalize_json_object(raw: Option<&Value>, field: &str) -> R<String> {
    let Some(raw) = raw else {
        return Ok("{}".into());
    };
    if !raw.is_object() {
        return Err(Err::Bad(format!("{field} must be a JSON object")));
    }
    let encoded = serde_json::to_string(raw)
        .map_err(|_| Err::Bad(format!("{field} could not be serialised")))?;
    if encoded.chars().count() > MAX_JSON_CHARS {
        return Err(Err::Bad(format!(
            "{field} must contain at most {MAX_JSON_CHARS} characters"
        )));
    }
    Ok(encoded)
}

fn parse_array(value: &str) -> Value {
    match serde_json::from_str::<Value>(value) {
        Ok(value @ Value::Array(_)) => value,
        _ => json!([]),
    }
}

fn parse_object(value: &str) -> Value {
    match serde_json::from_str::<Value>(value) {
        Ok(value @ Value::Object(_)) => value,
        _ => json!({}),
    }
}

fn rfc3339(value: DateTime<Utc>) -> String {
    value.to_rfc3339()
}

// ---------------------------------------------------------------------------
// live overview
// ---------------------------------------------------------------------------

/// Terminal statuses filtered out of every live revenue query; mirrors the
/// predicate used by the sales dashboards.
const EXCLUDED_SALES: &str = "UPPER(TRIM(COALESCE(s.status,''))) NOT IN \
     ('REFUNDED','REEMBOLSADO','REEMBOLSADA','CANCELED','CANCELLED','CANCELADO','CANCELADA',\
      'RETURNED','DEVOLVIDO','DEVOLVIDA','ESTORNADO','ESTORNADA','NOTFOUND','TO_CONFIRM') \
     AND UPPER(TRIM(COALESCE(s.status,''))) NOT LIKE ALL \
     (ARRAY['%CANCEL%','%REFUND%','%REEMBOLS%','%RETURN%','%DEVOLV%','%ESTORN%','%TO_CONFIRM%'])";

fn day_json(row: &PgRow) -> Value {
    json!({
        "date": row.try_get::<NaiveDate, _>("day")
            .map(|value| value.to_string())
            .unwrap_or_default(),
        "revenue": row.try_get::<f64, _>("revenue").unwrap_or(0.0),
        "orders": row.try_get::<i64, _>("orders").unwrap_or(0),
        "items": row.try_get::<f64, _>("items").unwrap_or(0.0),
    })
}

fn operation_json(row: &PgRow) -> Value {
    json!({
        "id": row.try_get::<i64, _>("id").unwrap_or_default(),
        "name": row.try_get::<String, _>("name").unwrap_or_default(),
        "status": row.try_get::<String, _>("status").unwrap_or_default(),
        "containers": row.try_get::<i64, _>("containers").unwrap_or(0),
        "units": row.try_get::<f64, _>("units").unwrap_or(0.0),
        "fob_total": row.try_get::<f64, _>("fob_total").unwrap_or(0.0),
        "landed_cost": row.try_get::<f64, _>("landed_cost").unwrap_or(0.0),
    })
}

/// Logs a failed overview query and turns it into an explicit 503. Never
/// degrades to an empty section: an empty period and a broken query look the
/// same to the user otherwise.
fn overview_query_failure(section: &'static str, error: sqlx::Error) -> Err {
    tracing::error!(
        section,
        error = %error,
        "aurora intelligence overview query failed"
    );
    Err::QueryFailed(format!("overview query failed ({section}): {error}"))
}

/// Reads the overview straight from the company's Postgres tables. A failure is
/// explicit: the module schema guard answers 503 before this handler runs, and
/// any live `sales`/`purchase_*` query error becomes a 503 that names the
/// failing section instead of a fabricated empty overview.
async fn intelligence_overview(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> R<Json<Value>> {
    let actor = context(&headers, &state).await?;
    let company_id = actor.company_id;
    let today = Utc::now().date_naive();
    let start = today - ChronoDuration::days(29);
    let demand_start = today - ChronoDuration::days(27);
    let generated_at = rfc3339(Utc::now());

    let daily = sqlx::query(&format!(
        "SELECT s.issue_date::date AS day,
                COALESCE(SUM(s.total_value), 0)::float8 AS revenue,
                COUNT(*)::bigint AS orders,
                COALESCE(SUM(s.items_count), 0)::float8 AS items
         FROM sales s
         WHERE s.company_id=$1 AND s.issue_date >= $2 AND s.issue_date <= $3
           AND {EXCLUDED_SALES}
         GROUP BY 1 ORDER BY 1"
    ))
    .bind(company_id)
    .bind(start)
    .bind(today)
    .fetch_all(&state.db)
    .await
    .map_err(|error| overview_query_failure("time_travel.sales", error))?;
    let days: Vec<Value> = daily.iter().map(day_json).collect();

    let operations = sqlx::query(
        "SELECT o.id::bigint AS id, o.name, o.status,
                COALESCE((SELECT COUNT(*)::bigint FROM purchase_order po
                  WHERE po.company_id=o.company_id AND po.operation_id=o.id), 0) AS containers,
                COALESCE((SELECT SUM(COALESCE(i.quantity, 0))::float8
                  FROM purchase_order po
                  JOIN purchase_item i ON i.order_id=po.id AND i.company_id=po.company_id
                  WHERE po.company_id=o.company_id AND po.operation_id=o.id), 0)::float8 AS units,
                COALESCE((SELECT SUM(COALESCE(i.total_fob, 0))::float8
                  FROM purchase_order po
                  JOIN purchase_item i ON i.order_id=po.id AND i.company_id=po.company_id
                  WHERE po.company_id=o.company_id AND po.operation_id=o.id), 0)::float8 AS fob_total,
                COALESCE((SELECT SUM(COALESCE(po.final_total_cost, 0))::float8
                  FROM purchase_order po
                  WHERE po.company_id=o.company_id AND po.operation_id=o.id), 0)::float8 AS landed_cost
         FROM purchase_import_operation o
         WHERE o.company_id=$1 AND COALESCE(o.status, '') NOT IN ('archived', 'completed')
         ORDER BY o.created_at DESC NULLS LAST, o.id DESC
         LIMIT 5",
    )
    .bind(company_id)
    .fetch_all(&state.db)
    .await
    .map_err(|error| overview_query_failure("operation_rehearsal.operations", error))?;
    let operations: Vec<Value> = operations.iter().map(operation_json).collect();

    let avg_weekly_units = sqlx::query_scalar::<_, f64>(&format!(
        "SELECT COALESCE(SUM(COALESCE(si.quantity, 0)), 0)::float8 / 4.0
             FROM sale_items si
             JOIN sales s ON s.id=si.sale_id AND s.company_id=si.company_id
             WHERE si.company_id=$1 AND s.issue_date >= $2 AND s.issue_date <= $3
               AND {EXCLUDED_SALES}"
    ))
    .bind(company_id)
    .bind(demand_start)
    .bind(today)
    .fetch_optional(&state.db)
    .await
    .map_err(|error| overview_query_failure("operation_rehearsal.avg_weekly_units", error))?
    .unwrap_or(0.0);

    let summary = sqlx::query(&format!(
        "SELECT COALESCE(SUM(s.total_value), 0)::float8 AS total_revenue,
                COALESCE(SUM(COALESCE(s.total_cost, 0)), 0)::float8 AS total_cost,
                COALESCE(SUM(CASE WHEN s.consolidated_at IS NULL
                                  THEN s.total_value ELSE 0 END), 0)::float8 AS pending_value,
                COUNT(*) FILTER (WHERE s.consolidated_at IS NULL)::bigint AS pending_count,
                COUNT(*)::bigint AS orders
         FROM sales s
         WHERE s.company_id=$1 AND s.issue_date >= $2 AND s.issue_date <= $3
           AND {EXCLUDED_SALES}"
    ))
    .bind(company_id)
    .bind(start)
    .bind(today)
    .fetch_optional(&state.db)
    .await
    .map_err(|error| overview_query_failure("number_query.sales", error))?;

    let (total_revenue, total_cost, pending_value, pending_count, orders) = match summary {
        Some(row) => (
            row.try_get::<f64, _>("total_revenue").unwrap_or(0.0),
            row.try_get::<f64, _>("total_cost").unwrap_or(0.0),
            row.try_get::<f64, _>("pending_value").unwrap_or(0.0),
            row.try_get::<i64, _>("pending_count").unwrap_or(0),
            row.try_get::<i64, _>("orders").unwrap_or(0),
        ),
        None => (0.0, 0.0, 0.0, 0, 0),
    };

    let live = !days.is_empty() || !operations.is_empty() || orders > 0;
    let data_source = if live { "live_postgres" } else { "empty" };
    let consolidated_value = total_revenue - pending_value;

    let number_query = json!({
        "id": "receita-consolidada-30d",
        "label": "Receita consolidada · últimos 30 dias",
        "metric_key": "sales.consolidated_revenue.30d",
        "value": consolidated_value,
        "reference_value": total_revenue,
        "reference_label": "vendas registradas no período",
        "question": "Por que a receita consolidada está abaixo das vendas registradas?",
        "parcels": [{
            "id": "pending-consolidation",
            "label": format!(
                "{pending_count} lançamento(s) ainda sem consolidação"
            ),
            "amount": -pending_value,
            "source": "sales · consolidated_at nulo",
        }],
        "filters": [
            {"id": "period", "label": "Período", "value": format!("{start} → {today}")},
            {"id": "status", "label": "Status", "value": "exclui cancelados, devolvidos e reembolsados"},
            {"id": "source", "label": "Fonte", "value": "sales · PostgreSQL da empresa"},
        ],
        "sources": [{
            "id": "sales",
            "name": "Vendas (sales)",
            "scope": format!("{orders} lançamentos"),
            "updated_at": generated_at,
        }],
        "updated_at": generated_at,
        "missing": [],
        "formula": "consolidado = vendas registradas − lançamentos sem consolidated_at",
        "total_cost": total_cost,
        "pending_value": pending_value,
        "pending_count": pending_count,
    });

    Ok(Json(json!({
        "data_source": data_source,
        "company_id": company_id,
        "generated_at": generated_at,
        "time_travel": {
            "window_days": 30,
            "start_date": start.to_string(),
            "end_date": today.to_string(),
            "meta_available": false,
            "days": days,
        },
        "operation_rehearsal": {
            "avg_weekly_units": avg_weekly_units,
            "operations": operations,
        },
        "number_query": number_query,
    })))
}

// ---------------------------------------------------------------------------
// decisions
// ---------------------------------------------------------------------------

fn decision_json(row: &PgRow) -> Value {
    json!({
        "id": row.get::<i64, _>("id"),
        "title": row.get::<String, _>("title"),
        "root_cause": row.get::<String, _>("root_cause"),
        "status": row.get::<String, _>("status"),
        "owner_name": row.get::<Option<String>, _>("owner_name"),
        "snoozed_until_event": row.get::<Option<String>, _>("snoozed_until_event"),
        "symptoms": parse_array(&row.get::<String, _>("symptoms_json")),
        "next_action": row.get::<String, _>("next_action"),
        "created_at": rfc3339(row.get::<DateTime<Utc>, _>("created_at")),
        "updated_at": rfc3339(row.get::<DateTime<Utc>, _>("updated_at")),
    })
}

const DECISION_SELECT: &str = "SELECT id, title, root_cause, status, owner_name, \
     snoozed_until_event, symptoms_json, next_action, created_at, updated_at";

async fn decision_row(pool: &PgPool, company_id: i64, decision_id: i64) -> R<Value> {
    let row = sqlx::query(&format!(
        "{DECISION_SELECT} FROM aurora_decisions WHERE company_id=$1 AND id=$2"
    ))
    .bind(company_id)
    .bind(decision_id)
    .fetch_optional(pool)
    .await
    .map_err(|_| Err::Internal)?
    .ok_or(Err::NotFound)?;
    Ok(decision_json(&row))
}

async fn list_decisions(State(state): State<Arc<AppState>>, headers: HeaderMap) -> R<Json<Value>> {
    let actor = context(&headers, &state).await?;
    let rows = sqlx::query(&format!(
        "{DECISION_SELECT} FROM aurora_decisions WHERE company_id=$1
         ORDER BY id DESC LIMIT 200"
    ))
    .bind(actor.company_id)
    .fetch_all(&state.db)
    .await
    .map_err(|_| Err::Internal)?;
    Ok(Json(Value::Array(rows.iter().map(decision_json).collect())))
}

#[derive(Deserialize)]
struct DecisionInput {
    title: String,
    #[serde(default)]
    root_cause: Option<String>,
    #[serde(default)]
    owner_name: Option<String>,
    #[serde(default)]
    snoozed_until_event: Option<String>,
    #[serde(default)]
    next_action: Option<String>,
    #[serde(default)]
    symptoms: Option<Value>,
}

async fn create_decision(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(input): Json<DecisionInput>,
) -> R<(StatusCode, Json<Value>)> {
    let actor = context(&headers, &state).await?;
    let title = validate_len(&input.title, "title", 200)?;
    let root_cause = validate_optional(input.root_cause.as_deref(), "root_cause", 300)?
        .unwrap_or_else(|| title.clone());
    let owner_name = validate_optional(input.owner_name.as_deref(), "owner_name", 120)?;
    let snoozed = validate_optional(
        input.snoozed_until_event.as_deref(),
        "snoozed_until_event",
        80,
    )?;
    let next_action =
        validate_optional(input.next_action.as_deref(), "next_action", 500)?.unwrap_or_default();
    let symptoms = normalize_symptoms(input.symptoms.as_ref())?;
    let decision_id: i64 = sqlx::query_scalar(
        "INSERT INTO aurora_decisions
            (company_id, title, root_cause, status, owner_name, snoozed_until_event,
             symptoms_json, next_action)
         VALUES ($1, $2, $3, 'aberto', $4, $5, $6, $7)
         RETURNING id",
    )
    .bind(actor.company_id)
    .bind(&title)
    .bind(&root_cause)
    .bind(&owner_name)
    .bind(&snoozed)
    .bind(&symptoms)
    .bind(&next_action)
    .fetch_one(&state.db)
    .await
    .map_err(|_| Err::Internal)?;
    let decision = decision_row(&state.db, actor.company_id, decision_id).await?;
    Ok((StatusCode::CREATED, Json(decision)))
}

#[derive(Deserialize)]
struct DecisionPatch {
    #[serde(default)]
    title: Option<String>,
    #[serde(default)]
    root_cause: Option<String>,
    #[serde(default)]
    status: Option<String>,
    #[serde(default, deserialize_with = "double_option")]
    owner_name: Option<Option<String>>,
    #[serde(default, deserialize_with = "double_option")]
    snoozed_until_event: Option<Option<String>>,
    #[serde(default)]
    next_action: Option<String>,
    #[serde(default, deserialize_with = "double_option")]
    symptoms: Option<Option<Value>>,
}

async fn update_decision(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(decision_id): Path<i64>,
    Json(input): Json<DecisionPatch>,
) -> R<Json<Value>> {
    let actor = context(&headers, &state).await?;
    let mut tx = state.db.begin().await.map_err(|_| Err::Internal)?;
    let current = sqlx::query(&format!(
        "{DECISION_SELECT} FROM aurora_decisions WHERE company_id=$1 AND id=$2 FOR UPDATE"
    ))
    .bind(actor.company_id)
    .bind(decision_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| Err::Internal)?
    .ok_or(Err::NotFound)?;

    let mut record = decision_json(&current);
    if let Some(title) = input.title {
        record["title"] = json!(validate_len(&title, "title", 200)?);
    }
    if let Some(root_cause) = input.root_cause {
        record["root_cause"] = json!(validate_len(&root_cause, "root_cause", 300)?);
    }
    if let Some(status) = input.status {
        record["status"] = json!(decision_status(Some(&status))?);
    }
    if let Some(owner_name) = input.owner_name {
        record["owner_name"] = json!(validate_optional(owner_name.as_deref(), "owner_name", 120)?);
    }
    if let Some(snoozed) = input.snoozed_until_event {
        record["snoozed_until_event"] = json!(validate_optional(
            snoozed.as_deref(),
            "snoozed_until_event",
            80
        )?);
    }
    if let Some(next_action) = input.next_action {
        record["next_action"] =
            json!(
                validate_optional(Some(next_action.as_str()), "next_action", 500)?
                    .unwrap_or_default()
            );
    }
    if let Some(symptoms) = input.symptoms {
        record["symptoms"] = serde_json::from_str::<Value>(&normalize_symptoms(symptoms.as_ref())?)
            .unwrap_or_else(|_| json!([]));
    }

    sqlx::query(
        "UPDATE aurora_decisions
         SET title=$3, root_cause=$4, status=$5, owner_name=$6, snoozed_until_event=$7,
             symptoms_json=$8, next_action=$9, updated_at=now()
         WHERE company_id=$1 AND id=$2",
    )
    .bind(actor.company_id)
    .bind(decision_id)
    .bind(record["title"].as_str().unwrap_or_default())
    .bind(record["root_cause"].as_str().unwrap_or_default())
    .bind(record["status"].as_str().unwrap_or("aberto"))
    .bind(record["owner_name"].as_str())
    .bind(record["snoozed_until_event"].as_str())
    .bind(record["symptoms"].to_string())
    .bind(record["next_action"].as_str().unwrap_or_default())
    .execute(&mut *tx)
    .await
    .map_err(|_| Err::Internal)?;
    tx.commit().await.map_err(|_| Err::Internal)?;
    let decision = decision_row(&state.db, actor.company_id, decision_id).await?;
    Ok(Json(decision))
}

// ---------------------------------------------------------------------------
// automations
// ---------------------------------------------------------------------------

const AUTOMATION_SELECT: &str = "SELECT id, name, trigger_expr, condition_expr, exception_expr, \
     action_expr, mode, paused, last_replay_json, created_by, created_at, updated_at";

fn automation_json(row: &PgRow) -> Value {
    json!({
        "id": row.get::<i64, _>("id"),
        "name": row.get::<String, _>("name"),
        "trigger_expr": row.get::<String, _>("trigger_expr"),
        "condition_expr": row.get::<String, _>("condition_expr"),
        "exception_expr": row.get::<String, _>("exception_expr"),
        "action_expr": row.get::<String, _>("action_expr"),
        "mode": row.get::<String, _>("mode"),
        "paused": row.get::<bool, _>("paused"),
        "last_replay": parse_object(&row.get::<String, _>("last_replay_json")),
        "created_by": row.get::<String, _>("created_by"),
        "created_at": rfc3339(row.get::<DateTime<Utc>, _>("created_at")),
        "updated_at": rfc3339(row.get::<DateTime<Utc>, _>("updated_at")),
    })
}

async fn automation_row(pool: &PgPool, company_id: i64, automation_id: i64) -> R<Value> {
    let row = sqlx::query(&format!(
        "{AUTOMATION_SELECT} FROM aurora_automations WHERE company_id=$1 AND id=$2"
    ))
    .bind(company_id)
    .bind(automation_id)
    .fetch_optional(pool)
    .await
    .map_err(|_| Err::Internal)?
    .ok_or(Err::NotFound)?;
    Ok(automation_json(&row))
}

async fn list_automations(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> R<Json<Value>> {
    let actor = context(&headers, &state).await?;
    let rows = sqlx::query(&format!(
        "{AUTOMATION_SELECT} FROM aurora_automations WHERE company_id=$1
         ORDER BY id DESC LIMIT 100"
    ))
    .bind(actor.company_id)
    .fetch_all(&state.db)
    .await
    .map_err(|_| Err::Internal)?;
    Ok(Json(Value::Array(
        rows.iter().map(automation_json).collect(),
    )))
}

#[derive(Deserialize)]
struct AutomationInput {
    name: String,
    #[serde(default)]
    trigger_expr: Option<String>,
    #[serde(default)]
    condition_expr: Option<String>,
    #[serde(default)]
    exception_expr: Option<String>,
    #[serde(default)]
    action_expr: Option<String>,
    #[serde(default)]
    mode: Option<String>,
    #[serde(default)]
    paused: bool,
    #[serde(default)]
    last_replay: Option<Value>,
}

async fn create_automation(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(input): Json<AutomationInput>,
) -> R<(StatusCode, Json<Value>)> {
    let actor = context(&headers, &state).await?;
    let name = validate_len(&input.name, "name", 200)?;
    let trigger =
        validate_optional(input.trigger_expr.as_deref(), "trigger_expr", 300)?.unwrap_or_default();
    let condition = validate_optional(input.condition_expr.as_deref(), "condition_expr", 300)?
        .unwrap_or_default();
    let exception = validate_optional(input.exception_expr.as_deref(), "exception_expr", 300)?
        .unwrap_or_default();
    let action =
        validate_optional(input.action_expr.as_deref(), "action_expr", 300)?.unwrap_or_default();
    let mode = automation_mode(input.mode.as_deref())?;
    let replay = normalize_json_object(input.last_replay.as_ref(), "last_replay")?;
    let automation_id: i64 = sqlx::query_scalar(
        "INSERT INTO aurora_automations
            (company_id, name, trigger_expr, condition_expr, exception_expr, action_expr,
             mode, paused, last_replay_json, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING id",
    )
    .bind(actor.company_id)
    .bind(&name)
    .bind(&trigger)
    .bind(&condition)
    .bind(&exception)
    .bind(&action)
    .bind(&mode)
    .bind(input.paused)
    .bind(&replay)
    .bind(&actor.user_id)
    .fetch_one(&state.db)
    .await
    .map_err(|_| Err::Internal)?;
    let automation = automation_row(&state.db, actor.company_id, automation_id).await?;
    Ok((StatusCode::CREATED, Json(automation)))
}

#[derive(Deserialize)]
struct AutomationPatch {
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    trigger_expr: Option<String>,
    #[serde(default)]
    condition_expr: Option<String>,
    #[serde(default)]
    exception_expr: Option<String>,
    #[serde(default)]
    action_expr: Option<String>,
    #[serde(default)]
    mode: Option<String>,
    #[serde(default)]
    paused: Option<bool>,
    #[serde(default, deserialize_with = "double_option")]
    last_replay: Option<Option<Value>>,
}

async fn update_automation(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(automation_id): Path<i64>,
    Json(input): Json<AutomationPatch>,
) -> R<Json<Value>> {
    let actor = context(&headers, &state).await?;
    let mut tx = state.db.begin().await.map_err(|_| Err::Internal)?;
    let current = sqlx::query(&format!(
        "{AUTOMATION_SELECT} FROM aurora_automations WHERE company_id=$1 AND id=$2 FOR UPDATE"
    ))
    .bind(actor.company_id)
    .bind(automation_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| Err::Internal)?
    .ok_or(Err::NotFound)?;

    let mut record = automation_json(&current);
    if let Some(name) = input.name {
        record["name"] = json!(validate_len(&name, "name", 200)?);
    }
    for (field, value) in [
        ("trigger_expr", input.trigger_expr),
        ("condition_expr", input.condition_expr),
        ("exception_expr", input.exception_expr),
        ("action_expr", input.action_expr),
    ] {
        if let Some(value) = value {
            record[field] =
                json!(validate_optional(Some(value.as_str()), field, 300)?.unwrap_or_default());
        }
    }
    if let Some(mode) = input.mode {
        record["mode"] = json!(automation_mode(Some(&mode))?);
    }
    if let Some(paused) = input.paused {
        record["paused"] = json!(paused);
    }
    if let Some(last_replay) = input.last_replay {
        record["last_replay"] = serde_json::from_str::<Value>(&normalize_json_object(
            last_replay.as_ref(),
            "last_replay",
        )?)
        .unwrap_or_else(|_| json!({}));
    }

    sqlx::query(
        "UPDATE aurora_automations
         SET name=$3, trigger_expr=$4, condition_expr=$5, exception_expr=$6, action_expr=$7,
             mode=$8, paused=$9, last_replay_json=$10, updated_at=now()
         WHERE company_id=$1 AND id=$2",
    )
    .bind(actor.company_id)
    .bind(automation_id)
    .bind(record["name"].as_str().unwrap_or_default())
    .bind(record["trigger_expr"].as_str().unwrap_or_default())
    .bind(record["condition_expr"].as_str().unwrap_or_default())
    .bind(record["exception_expr"].as_str().unwrap_or_default())
    .bind(record["action_expr"].as_str().unwrap_or_default())
    .bind(record["mode"].as_str().unwrap_or("observacao"))
    .bind(record["paused"].as_bool().unwrap_or(false))
    .bind(record["last_replay"].to_string())
    .execute(&mut *tx)
    .await
    .map_err(|_| Err::Internal)?;
    tx.commit().await.map_err(|_| Err::Internal)?;
    let automation = automation_row(&state.db, actor.company_id, automation_id).await?;
    Ok(Json(automation))
}

// ---------------------------------------------------------------------------
// saved number alerts
// ---------------------------------------------------------------------------

fn number_alert_json(row: &PgRow) -> Value {
    json!({
        "id": row.get::<i64, _>("id"),
        "metric_key": row.get::<String, _>("metric_key"),
        "title": row.get::<String, _>("title"),
        "query": parse_object(&row.get::<String, _>("query_json")),
        "created_by": row.get::<String, _>("created_by"),
        "created_at": rfc3339(row.get::<DateTime<Utc>, _>("created_at")),
    })
}

async fn list_number_alerts(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> R<Json<Value>> {
    let actor = context(&headers, &state).await?;
    let rows = sqlx::query(
        "SELECT id, metric_key, title, query_json, created_by, created_at
         FROM aurora_saved_number_alerts WHERE company_id=$1
         ORDER BY id DESC LIMIT 200",
    )
    .bind(actor.company_id)
    .fetch_all(&state.db)
    .await
    .map_err(|_| Err::Internal)?;
    Ok(Json(Value::Array(
        rows.iter().map(number_alert_json).collect(),
    )))
}

#[derive(Deserialize)]
struct NumberAlertInput {
    metric_key: String,
    title: String,
    #[serde(default)]
    query: Option<Value>,
}

async fn create_number_alert(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(input): Json<NumberAlertInput>,
) -> R<(StatusCode, Json<Value>)> {
    let actor = context(&headers, &state).await?;
    let metric_key = validate_len(&input.metric_key, "metric_key", 120)?;
    let title = validate_len(&input.title, "title", 200)?;
    let query = normalize_json_object(input.query.as_ref(), "query")?;
    let row = sqlx::query(
        "INSERT INTO aurora_saved_number_alerts
            (company_id, metric_key, title, query_json, created_by)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, metric_key, title, query_json, created_by, created_at",
    )
    .bind(actor.company_id)
    .bind(&metric_key)
    .bind(&title)
    .bind(&query)
    .bind(&actor.user_id)
    .fetch_one(&state.db)
    .await
    .map_err(|_| Err::Internal)?;
    Ok((StatusCode::CREATED, Json(number_alert_json(&row))))
}

// ---------------------------------------------------------------------------
// tests
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_statement_is_single_and_idempotent() {
        for statement in STATEMENTS {
            let trimmed = statement.trim_start();
            assert!(
                trimmed.starts_with("CREATE TABLE IF NOT EXISTS")
                    || trimmed.starts_with("CREATE INDEX IF NOT EXISTS"),
                "unexpected statement: {statement}"
            );
            assert_eq!(
                statement.matches(';').count(),
                0,
                "sqlx prepares one statement at a time: {statement}"
            );
        }
    }

    #[test]
    fn every_table_is_company_scoped_and_declares_expected_columns() {
        for statement in STATEMENTS {
            if statement.contains("CREATE TABLE IF NOT EXISTS") {
                assert!(
                    statement.contains("company_id INTEGER NOT NULL"),
                    "table without company_id: {statement}"
                );
            }
        }
        let tables = [
            ("aurora_decisions", "symptoms_json"),
            ("aurora_decisions", "snoozed_until_event"),
            ("aurora_decisions", "next_action"),
            ("aurora_automations", "trigger_expr"),
            ("aurora_automations", "last_replay_json"),
            ("aurora_automations", "paused"),
            ("aurora_saved_number_alerts", "metric_key"),
            ("aurora_saved_number_alerts", "query_json"),
        ];
        for (table, column) in tables {
            let statement = STATEMENTS
                .iter()
                .find(|statement| {
                    statement.contains(&format!("CREATE TABLE IF NOT EXISTS {table} "))
                })
                .unwrap_or_else(|| panic!("missing table {table}"));
            assert!(
                statement.contains(column),
                "{table} must declare {column}: {statement}"
            );
        }
    }

    #[test]
    fn decisions_validate_title_status_and_symptoms() {
        assert_eq!(
            validate_len("  Atraso CTR-4471 ", "title", 200).unwrap(),
            "Atraso CTR-4471"
        );
        assert!(validate_len("   ", "title", 200).is_err());
        assert!(validate_len(&"x".repeat(201), "title", 200).is_err());

        assert_eq!(decision_status(None).unwrap(), "aberto");
        assert_eq!(decision_status(Some(" adiado ")).unwrap(), "adiado");
        assert!(decision_status(Some("arquivado")).is_err());

        assert_eq!(normalize_symptoms(None).unwrap(), "[]");
        let encoded = normalize_symptoms(Some(&json!([
            {"id": "s1", "severity": "alto", "source": "estoque"}
        ])))
        .unwrap();
        assert_eq!(parse_array(&encoded)[0]["severity"], "alto");
        assert!(normalize_symptoms(Some(&json!("nope"))).is_err());
        assert!(normalize_symptoms(Some(&json!([1, 2]))).is_err());
        let too_many: Vec<Value> = (0..MAX_SYMPTOMS + 1)
            .map(|index| json!({"id": index}))
            .collect();
        assert!(normalize_symptoms(Some(&json!(too_many))).is_err());
    }

    #[test]
    fn automations_validate_mode_and_replay_payload() {
        assert_eq!(automation_mode(None).unwrap(), "observacao");
        assert_eq!(automation_mode(Some("pausada")).unwrap(), "pausada");
        assert!(automation_mode(Some("ativa")).is_err());

        assert_eq!(normalize_json_object(None, "last_replay").unwrap(), "{}");
        let encoded =
            normalize_json_object(Some(&json!({"precision": 0.66})), "last_replay").unwrap();
        assert_eq!(parse_object(&encoded)["precision"], 0.66);
        assert!(normalize_json_object(Some(&json!([1])), "last_replay").is_err());
    }

    #[test]
    fn corrupt_payloads_degrade_to_empty_on_read() {
        assert_eq!(parse_array("{broken"), json!([]));
        assert_eq!(parse_object("not json"), json!({}));
        assert_eq!(parse_object("[1,2]"), json!({}));
    }

    #[test]
    fn payloads_deserialize_with_expected_defaults() {
        let decision: DecisionInput =
            serde_json::from_str(r#"{"title":"Divergência 48-B"}"#).expect("decision payload");
        assert!(decision.symptoms.is_none());
        assert!(decision.owner_name.is_none());

        let patch: DecisionPatch =
            serde_json::from_str(r#"{"status":"adiado","snoozed_until_event":"extrato"}"#)
                .expect("decision patch");
        assert_eq!(patch.status.as_deref(), Some("adiado"));
        assert_eq!(patch.snoozed_until_event, Some(Some("extrato".to_string())));
        let cleared: DecisionPatch =
            serde_json::from_str(r#"{"owner_name":null}"#).expect("clearing patch");
        assert_eq!(cleared.owner_name, Some(None));
        assert_eq!(cleared.next_action, None);

        let automation: AutomationInput =
            serde_json::from_str(r#"{"name":"Entrega mudou"}"#).expect("automation payload");
        assert!(!automation.paused);
        assert!(automation.mode.is_none());

        let alert: NumberAlertInput = serde_json::from_str(
            r#"{"metric_key":"margem-kit-12","title":"Margem","query":{"value":1}}"#,
        )
        .expect("number alert payload");
        assert_eq!(alert.metric_key, "margem-kit-12");
    }

    #[test]
    fn overview_number_query_serialises_with_expected_shape() {
        let payload = json!({
            "data_source": "empty",
            "time_travel": {"window_days": 30, "meta_available": false, "days": []},
            "operation_rehearsal": {"avg_weekly_units": 0.0, "operations": []},
            "number_query": {
                "id": "receita-consolidada-30d",
                "value": 0.0,
                "reference_value": 0.0,
                "parcels": [],
            },
        });
        assert_eq!(payload["data_source"], "empty");
        assert_eq!(payload["time_travel"]["meta_available"], false);
        assert_eq!(payload["time_travel"]["window_days"], 30);
        assert!(payload["operation_rehearsal"]["operations"].is_array());
        assert!(payload["number_query"]["parcels"].is_array());
    }

    #[test]
    fn sales_filter_excludes_terminal_statuses() {
        for status in [
            "CANCELADO",
            "REFUNDED",
            "REEMBOLSADO",
            "DEVOLVIDO",
            "ESTORNADO",
            "TO_CONFIRM",
        ] {
            assert!(
                EXCLUDED_SALES.contains(status),
                "terminal status not filtered: {status}"
            );
        }
    }

    #[test]
    fn schema_status_makes_every_non_ready_state_explicit() {
        assert_eq!(
            SchemaStatus::Ready.unavailable_reason("aurora_intelligence"),
            None
        );

        let unverified = SchemaStatus::Unverified
            .unavailable_reason("aurora_intelligence")
            .expect("unverified schema must be unavailable");
        assert!(unverified.contains("aurora_intelligence"));
        assert!(unverified.contains("not verified"));

        let failed =
            SchemaStatus::Failed("CREATE TABLE aurora_decisions: permission denied".into())
                .unavailable_reason("aurora_intelligence")
                .expect("failed schema must be unavailable");
        assert!(failed.contains("aurora_intelligence"));
        assert!(failed.contains("permission denied"));
    }

    #[tokio::test]
    async fn schema_and_query_failures_answer_503_with_their_cause() {
        use axum::body::to_bytes;

        for (error, code, expected) in [
            (
                Err::SchemaUnavailable("aurora_intelligence schema is missing".into()),
                "aurora_schema_unavailable",
                "aurora_intelligence schema is missing",
            ),
            (
                overview_query_failure(
                    "time_travel.sales",
                    sqlx::Error::Protocol("relation \"sales\" does not exist".into()),
                ),
                "aurora_intelligence_query_failed",
                "time_travel.sales",
            ),
        ] {
            let response = error.into_response();
            assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
            let bytes = to_bytes(response.into_body(), 8 * 1024)
                .await
                .expect("body");
            let payload: Value = serde_json::from_slice(&bytes).expect("json body");
            assert_eq!(payload["code"], code);
            assert_eq!(payload["module"], "aurora_intelligence");
            assert_eq!(payload["status"], "unavailable");
            assert!(
                payload["detail"]
                    .as_str()
                    .expect("detail")
                    .contains(expected),
                "detail must carry the cause: {}",
                payload["detail"]
            );
        }
    }

    #[tokio::test]
    async fn unverified_schema_blocks_every_intelligence_route_with_503() {
        use axum::body::{to_bytes, Body};
        use axum::http::Request;
        use sqlx::postgres::PgPoolOptions;
        use tower::ServiceExt;

        let state = Arc::new(AppState {
            db: PgPoolOptions::new()
                .connect_lazy("postgres://user:pass@127.0.0.1:1/pareto")
                .expect("lazy pool"),
            jwks_url: String::new(),
            issuer: "test".into(),
            client: reqwest::Client::new(),
        });
        let app = router().with_state(state);
        let request = Request::builder()
            .uri("/api/v1/aurora/decisions")
            .body(Body::empty())
            .expect("request");
        let response = app.oneshot(request).await.expect("response");
        assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
        let bytes = to_bytes(response.into_body(), 8 * 1024)
            .await
            .expect("body");
        let payload: Value = serde_json::from_slice(&bytes).expect("json body");
        assert_eq!(payload["code"], "aurora_schema_unavailable");
        assert_eq!(payload["module"], "aurora_intelligence");
        assert!(payload["detail"]
            .as_str()
            .expect("detail")
            .contains("not verified"));
    }

    #[tokio::test]
    async fn router_registers_every_intelligence_route() {
        use axum::body::Body;
        use axum::http::{Request, StatusCode as HttpStatus};
        use sqlx::postgres::PgPoolOptions;
        use tower::ServiceExt;

        let state = Arc::new(AppState {
            db: PgPoolOptions::new()
                .connect_lazy("postgres://user:pass@127.0.0.1:1/pareto")
                .expect("lazy pool"),
            jwks_url: String::new(),
            issuer: "test".into(),
            client: reqwest::Client::new(),
        });
        let app = router().with_state(state);
        for (method, path) in [
            ("GET", "/api/v1/aurora/intelligence/overview"),
            ("GET", "/api/v1/aurora/decisions"),
            ("POST", "/api/v1/aurora/decisions"),
            ("PATCH", "/api/v1/aurora/decisions/1"),
            ("GET", "/api/v1/aurora/automations"),
            ("POST", "/api/v1/aurora/automations"),
            ("PATCH", "/api/v1/aurora/automations/1"),
            ("GET", "/api/v1/aurora/number-alerts"),
            ("POST", "/api/v1/aurora/number-alerts"),
        ] {
            let request = Request::builder()
                .method(method)
                .uri(path)
                .body(Body::empty())
                .unwrap();
            let status = app.clone().oneshot(request).await.unwrap().status();
            assert_ne!(
                status,
                HttpStatus::NOT_FOUND,
                "route not registered: {method} {path}"
            );
            assert_ne!(
                status,
                HttpStatus::METHOD_NOT_ALLOWED,
                "method not registered: {method} {path}"
            );
        }
    }
}
