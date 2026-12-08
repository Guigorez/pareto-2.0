use super::support::{context, internal, not_found};
use crate::AppState;
use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, put},
    Json, Router,
};
use chrono::{DateTime, NaiveDateTime, Utc};
use serde::{Deserialize, Deserializer};
use serde_json::{json, Value};
use sqlx::{postgres::PgRow, Row};
use std::{collections::BTreeSet, sync::Arc};

#[derive(Deserialize)]
struct Create {
    product_sku: String,
    product_name: Option<String>,
    #[serde(default = "one")]
    quantity: i32,
    #[serde(default = "initial")]
    status: String,
    customer_info: Option<String>,
    order_id: Option<String>,
    technician: Option<String>,
    scheduled_date: Option<TicketDateTime>,
    due_date: Option<TicketDateTime>,
    notes: Option<String>,
}

#[derive(Deserialize)]
#[serde(untagged)]
enum TicketDateTime {
    Zoned(DateTime<Utc>),
    Naive(NaiveDateTime),
}

impl TicketDateTime {
    fn into_utc(self) -> NaiveDateTime {
        match self {
            Self::Zoned(timestamp) => timestamp.naive_utc(),
            Self::Naive(timestamp) => timestamp,
        }
    }
}

#[derive(Default)]
enum Patch<T> {
    #[default]
    Missing,
    Present(Option<T>),
}

impl<'de, T: Deserialize<'de>> Deserialize<'de> for Patch<T> {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        Option::<T>::deserialize(deserializer).map(Self::Present)
    }
}

#[derive(Deserialize, Default)]
struct Update {
    #[serde(default)]
    product_sku: Patch<String>,
    #[serde(default)]
    product_name: Patch<String>,
    #[serde(default)]
    quantity: Patch<i32>,
    #[serde(default)]
    status: Patch<String>,
    #[serde(default)]
    customer_info: Patch<String>,
    #[serde(default)]
    order_id: Patch<String>,
    #[serde(default)]
    technician: Patch<String>,
    #[serde(default)]
    scheduled_date: Patch<TicketDateTime>,
    #[serde(default)]
    due_date: Patch<TicketDateTime>,
    #[serde(default)]
    notes: Patch<String>,
}

fn one() -> i32 {
    1
}
fn initial() -> String {
    "estoque".into()
}
fn validation_error(message: &str) -> Response {
    (
        StatusCode::UNPROCESSABLE_ENTITY,
        Json(json!({"detail":message})),
    )
        .into_response()
}
fn permission_denied() -> Response {
    (
        StatusCode::FORBIDDEN,
        Json(json!({"detail":"Permissão necessária: rma.manage."})),
    )
        .into_response()
}

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/rma/tickets", get(list).post(create))
        .route("/api/v1/rma/tickets/:ticket_id", put(update).delete(remove))
}

const FIELDS: &str = "id,company_id,product_sku,product_name,quantity,status,customer_info,order_id,technician,scheduled_date,due_date,notes,created_at,updated_at";

fn data(r: &PgRow) -> Result<Value, Response> {
    let scheduled_date: Option<NaiveDateTime> =
        r.try_get("scheduled_date").map_err(|_| internal())?;
    let due_date: Option<NaiveDateTime> = r.try_get("due_date").map_err(|_| internal())?;
    let created_at: NaiveDateTime = r.try_get("created_at").map_err(|_| internal())?;
    let updated_at: NaiveDateTime = r.try_get("updated_at").map_err(|_| internal())?;
    Ok(json!({
        "id":r.try_get::<i32,_>("id").ok(), "company_id":r.try_get::<i32,_>("company_id").ok(),
        "product_sku":r.try_get::<String,_>("product_sku").ok(), "product_name":r.try_get::<Option<String>,_>("product_name").ok().flatten(),
        "quantity":r.try_get::<i32,_>("quantity").ok(), "status":r.try_get::<String,_>("status").ok(),
        "customer_info":r.try_get::<Option<String>,_>("customer_info").ok().flatten(), "order_id":r.try_get::<Option<String>,_>("order_id").ok().flatten(),
        "technician":r.try_get::<Option<String>,_>("technician").ok().flatten(), "scheduled_date":scheduled_date,
        "due_date":due_date, "notes":r.try_get::<Option<String>,_>("notes").ok().flatten(),
        "created_at":created_at, "updated_at":updated_at
    }))
}

fn audited_state(ticket: &Value) -> Value {
    let mut state = serde_json::Map::new();
    for field in [
        "product_sku",
        "product_name",
        "quantity",
        "status",
        "order_id",
        "technician",
        "scheduled_date",
        "due_date",
    ] {
        state.insert(
            field.to_string(),
            ticket.get(field).cloned().unwrap_or(Value::Null),
        );
    }
    Value::Object(state)
}

/// Match Python's company permission plus `allow_any_active_team` behavior.
/// A team-scoped grant only applies to a team explicitly present on the
/// responsibility; a team role without a team binding cannot open company data.
async fn require_manage(headers: &HeaderMap, s: &AppState) -> Result<(i64, String), Response> {
    let (company, user) = context(headers, s).await?;
    let allowed: bool = sqlx::query_scalar(r#"
        SELECT
          EXISTS (
            SELECT 1 FROM user_access_role_assignments a
            JOIN access_roles r ON r.id=a.role_id AND r.company_id=a.company_id AND r.is_active
            JOIN access_role_capabilities rc ON rc.role_id=r.id
            JOIN access_capabilities c ON c.id=rc.capability_id AND c.key='rma.manage'
            WHERE a.company_id=$1 AND a.user_id=$2 AND a.is_active
              AND (a.starts_at IS NULL OR a.starts_at<=NOW()) AND (a.ends_at IS NULL OR a.ends_at>NOW())
              AND r.default_scope IN ('company','global')
          ) OR EXISTS (
            SELECT 1 FROM user_responsibility_assignments a
            JOIN operational_responsibilities r ON r.id=a.responsibility_id AND r.company_id=a.company_id AND r.is_active
            JOIN responsibility_capabilities rc ON rc.responsibility_id=r.id
            JOIN access_capabilities c ON c.id=rc.capability_id AND c.key='rma.manage'
            WHERE a.company_id=$1 AND a.user_id=$2 AND a.is_active
              AND (a.starts_at IS NULL OR a.starts_at<=NOW()) AND (a.ends_at IS NULL OR a.ends_at>NOW())
              AND (r.default_scope IN ('company','global') OR (r.default_scope='team' AND r.team_id IS NOT NULL))
              AND NOT EXISTS (
                SELECT 1 FROM coverage_plans cp JOIN coverage_assignments ca ON ca.coverage_plan_id=cp.id
                WHERE cp.company_id=$1 AND cp.absent_user_id=$2 AND cp.status='active' AND ca.mode='replace'
                  AND ca.responsibility_id=r.id AND cp.starts_at<=NOW() AND cp.ends_at>NOW()
              )
          ) OR EXISTS (
            SELECT 1 FROM coverage_plans cp
            JOIN coverage_assignments ca ON ca.coverage_plan_id=cp.id
            JOIN operational_responsibilities r ON r.id=ca.responsibility_id AND r.company_id=cp.company_id AND r.is_active
            JOIN responsibility_capabilities rc ON rc.responsibility_id=r.id
            JOIN access_capabilities c ON c.id=rc.capability_id AND c.key='rma.manage'
            WHERE cp.company_id=$1 AND cp.status='active' AND ca.target_user_id=$2
              AND cp.starts_at<=NOW() AND cp.ends_at>NOW()
              AND (ca.mode<>'read_only' OR c.action IN ('view','view_own','view_team','view_company'))
              AND (r.default_scope IN ('company','global') OR (r.default_scope='team' AND r.team_id IS NOT NULL))
          ) OR EXISTS (
            SELECT 1 FROM "user" u WHERE u.id=$2 AND u.is_superuser
          )
    "#).bind(company).bind(&user).fetch_one(&s.db).await.map_err(|_|internal())?;
    if allowed {
        Ok((company, user))
    } else {
        Err(permission_denied())
    }
}

async fn audit(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    company: i64,
    actor: &str,
    action: &str,
    id: i32,
    label: &str,
    changes: Value,
    metadata: Option<Value>,
) -> Result<(), Response> {
    sqlx::query("INSERT INTO audit_events(company_id,actor_type,actor_id,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,metadata_json,source_client,occurred_at,created_at) VALUES($1,'user',$2,$3,'rma_ticket',$4,$5,'success',$6,$7,'web',NOW(),NOW())")
        .bind(company).bind(actor).bind(action).bind(id.to_string()).bind(label)
        .bind(changes.to_string()).bind(metadata.map(|v|v.to_string()))
        .execute(&mut **tx).await.map_err(|_|internal())?;
    Ok(())
}

async fn list(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Vec<Value>>, Response> {
    let (company, _) = context(&headers, &s).await?;
    let rows = sqlx::query(&format!(
        "SELECT {FIELDS} FROM rma_ticket WHERE company_id=$1 ORDER BY updated_at DESC"
    ))
    .bind(company)
    .fetch_all(&s.db)
    .await
    .map_err(|_| internal())?;
    Ok(Json(rows.iter().map(data).collect::<Result<_, _>>()?))
}

async fn create(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(p): Json<Create>,
) -> Result<Json<Value>, Response> {
    let (company, actor) = require_manage(&headers, &s).await?;
    if !valid(&p.status) {
        return Err(validation_error(
            "status must be one of: estoque, bancada, aguardando_envio, finalizado, sucata",
        ));
    }
    let mut tx = s.db.begin().await.map_err(|_| internal())?;
    let row=sqlx::query(&format!("INSERT INTO rma_ticket(company_id,product_sku,product_name,quantity,status,customer_info,order_id,technician,scheduled_date,due_date,notes,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW(),NOW()) RETURNING {FIELDS}"))
        .bind(company).bind(p.product_sku).bind(p.product_name).bind(p.quantity).bind(&p.status).bind(&p.customer_info).bind(&p.order_id).bind(&p.technician)
        .bind(p.scheduled_date.map(TicketDateTime::into_utc)).bind(p.due_date.map(TicketDateTime::into_utc)).bind(&p.notes)
        .fetch_one(&mut *tx).await.map_err(|_|internal())?;
    let value = data(&row)?;
    let id = value["id"].as_i64().ok_or_else(internal)? as i32;
    let sku = value["product_sku"].as_str().unwrap_or_default();
    let has_sensitive_data = [&p.customer_info, &p.notes]
        .into_iter()
        .any(|value| value.as_ref().is_some_and(|text| !text.is_empty()));
    audit(
        &mut tx,
        company,
        &actor,
        "rma.ticket_created",
        id,
        sku,
        audited_state(&value),
        Some(json!({"sensitive_fields_present":has_sensitive_data,"route":"rma"})),
    )
    .await?;
    tx.commit().await.map_err(|_| internal())?;
    Ok(Json(value))
}

async fn update(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i32>,
    Json(p): Json<Update>,
) -> Result<Json<Value>, Response> {
    let (company, actor) = require_manage(&headers, &s).await?;
    if matches!(&p.status,Patch::Present(Some(st)) if !valid(st)) {
        return Err(validation_error(
            "status must be one of: estoque, bancada, aguardando_envio, finalizado, sucata",
        ));
    }
    let changed: BTreeSet<&'static str> = [
        ("product_sku", !matches!(&p.product_sku, Patch::Missing)),
        ("product_name", !matches!(&p.product_name, Patch::Missing)),
        ("quantity", !matches!(&p.quantity, Patch::Missing)),
        ("status", !matches!(&p.status, Patch::Missing)),
        ("customer_info", !matches!(&p.customer_info, Patch::Missing)),
        ("order_id", !matches!(&p.order_id, Patch::Missing)),
        ("technician", !matches!(&p.technician, Patch::Missing)),
        (
            "scheduled_date",
            !matches!(&p.scheduled_date, Patch::Missing),
        ),
        ("due_date", !matches!(&p.due_date, Patch::Missing)),
        ("notes", !matches!(&p.notes, Patch::Missing)),
    ]
    .into_iter()
    .filter_map(|(key, yes)| yes.then_some(key))
    .collect();
    let mut tx = s.db.begin().await.map_err(|_| internal())?;
    let before_row = sqlx::query(&format!(
        "SELECT {FIELDS} FROM rma_ticket WHERE company_id=$1 AND id=$2 FOR UPDATE"
    ))
    .bind(company)
    .bind(id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| internal())?
    .ok_or_else(|| not_found("Ticket não encontrado"))?;
    let before = audited_state(&data(&before_row)?);
    let (sku_set, sku) = present(p.product_sku);
    let (name_set, name) = present(p.product_name);
    let (quantity_set, quantity) = present(p.quantity);
    let (status_set, status) = present(p.status);
    let (customer_set, customer) = present(p.customer_info);
    let (order_set, order) = present(p.order_id);
    let (technician_set, technician) = present(p.technician);
    let (scheduled_set, scheduled) = present(p.scheduled_date);
    let (due_set, due) = present(p.due_date);
    let (notes_set, notes) = present(p.notes);
    let row=sqlx::query(&format!("UPDATE rma_ticket SET product_sku=CASE WHEN $3 THEN $4 ELSE product_sku END,product_name=CASE WHEN $5 THEN $6 ELSE product_name END,quantity=CASE WHEN $7 THEN $8 ELSE quantity END,status=CASE WHEN $9 THEN $10 ELSE status END,customer_info=CASE WHEN $11 THEN $12 ELSE customer_info END,order_id=CASE WHEN $13 THEN $14 ELSE order_id END,technician=CASE WHEN $15 THEN $16 ELSE technician END,scheduled_date=CASE WHEN $17 THEN $18 ELSE scheduled_date END,due_date=CASE WHEN $19 THEN $20 ELSE due_date END,notes=CASE WHEN $21 THEN $22 ELSE notes END,updated_at=NOW() WHERE company_id=$1 AND id=$2 RETURNING {FIELDS}"))
        .bind(company).bind(id).bind(sku_set).bind(sku).bind(name_set).bind(name).bind(quantity_set).bind(quantity).bind(status_set).bind(status)
        .bind(customer_set).bind(customer).bind(order_set).bind(order).bind(technician_set).bind(technician)
        .bind(scheduled_set).bind(scheduled.map(TicketDateTime::into_utc)).bind(due_set).bind(due.map(TicketDateTime::into_utc)).bind(notes_set).bind(notes)
        .fetch_optional(&mut *tx).await.map_err(|_|internal())?.ok_or_else(||not_found("Ticket não encontrado"))?;
    let value = data(&row)?;
    let changes = json!({"before":before,"after":audited_state(&value)});
    let id_value = value["id"].as_i64().ok_or_else(internal)? as i32;
    let label = value["product_sku"].as_str().unwrap_or_default();
    let metadata =
        json!({"updated_fields":changed.iter().copied().collect::<Vec<_>>(),"route":"rma"});
    audit(
        &mut tx,
        company,
        &actor,
        "rma.ticket_updated",
        id_value,
        label,
        changes,
        Some(metadata),
    )
    .await?;
    tx.commit().await.map_err(|_| internal())?;
    Ok(Json(value))
}

fn present<T>(value: Patch<T>) -> (bool, Option<T>) {
    match value {
        Patch::Missing => (false, None),
        Patch::Present(v) => (true, v),
    }
}

async fn remove(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i32>,
) -> Result<Json<Value>, Response> {
    let (company, actor) = require_manage(&headers, &s).await?;
    let mut tx = s.db.begin().await.map_err(|_| internal())?;
    let row = sqlx::query(&format!(
        "SELECT {FIELDS} FROM rma_ticket WHERE company_id=$1 AND id=$2 FOR UPDATE"
    ))
    .bind(company)
    .bind(id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| internal())?
    .ok_or_else(|| not_found("Ticket não encontrado"))?;
    let ticket = data(&row)?;
    sqlx::query("DELETE FROM rma_ticket WHERE company_id=$1 AND id=$2")
        .bind(company)
        .bind(id)
        .execute(&mut *tx)
        .await
        .map_err(|_| internal())?;
    audit(
        &mut tx,
        company,
        &actor,
        "rma.ticket_deleted",
        id,
        ticket["product_sku"].as_str().unwrap_or_default(),
        audited_state(&ticket),
        Some(json!({"route":"rma"})),
    )
    .await?;
    tx.commit().await.map_err(|_| internal())?;
    Ok(Json(json!({"ok":true})))
}

fn valid(s: &str) -> bool {
    matches!(
        s,
        "estoque" | "bancada" | "aguardando_envio" | "finalizado" | "sucata"
    )
}
