//! DRE routes ported from `backend/app/modules/finance/routers/dre.py`.
//! The response and calculation contract is kept in `dre/compute.rs`.

mod compute;

use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Json, Router,
};
use chrono::{NaiveDate, Timelike, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::{postgres::PgRow, Row};
use std::sync::Arc;

use crate::{authenticate, authorized_company, AppState};

#[derive(Debug)]
enum DreError {
    Unauthorized,
    Forbidden(String),
    BadRequest(String),
    Internal,
}

impl IntoResponse for DreError {
    fn into_response(self) -> Response {
        let (status, detail) = match self {
            Self::Unauthorized => (
                StatusCode::UNAUTHORIZED,
                "authentication required or invalid".to_owned(),
            ),
            Self::Forbidden(message) => (StatusCode::FORBIDDEN, message),
            Self::BadRequest(message) => (StatusCode::BAD_REQUEST, message),
            Self::Internal => (
                StatusCode::INTERNAL_SERVER_ERROR,
                "internal server error".to_owned(),
            ),
        };
        (status, Json(json!({"detail": detail}))).into_response()
    }
}

type ApiResult<T> = Result<T, DreError>;

/// Merged into the finance router by the integration owner.
pub(super) fn router() -> Router<Arc<crate::AppState>> {
    Router::new()
        .route("/api/v1/finance/dre", get(get_dre))
        .route("/api/v1/finance/dre/comparative", get(get_comparative))
        .route("/api/v1/finance/dre/periods", get(list_periods))
        .route("/api/v1/finance/dre/periods/:year/:month", get(get_period))
        .route(
            "/api/v1/finance/dre/periods/:year/:month/submit-review",
            axum::routing::post(submit_review),
        )
        .route(
            "/api/v1/finance/dre/periods/:year/:month/decide",
            axum::routing::post(decide_review),
        )
        .route(
            "/api/v1/finance/dre/periods/:year/:month/present",
            axum::routing::post(present),
        )
}

async fn company(headers: &HeaderMap, state: &AppState) -> ApiResult<i64> {
    authorized_company(headers, state)
        .await
        .map_err(|error| match error.into_response().status() {
            StatusCode::UNAUTHORIZED => DreError::Unauthorized,
            StatusCode::BAD_REQUEST => DreError::BadRequest("x-company-slug is required".into()),
            _ => DreError::Forbidden("company access denied".into()),
        })
}

#[derive(Clone)]
struct Actor {
    id: String,
    name: Option<String>,
    is_admin: bool,
}

async fn actor(
    headers: &HeaderMap,
    state: &AppState,
    company_id: i64,
    capability: &str,
) -> ApiResult<Actor> {
    let subject = authenticate(headers, state)
        .await
        .map_err(|_| DreError::Unauthorized)?;
    let row = sqlx::query(
        r#"
        SELECT u.id::text AS user_id, u.name, u.email, COALESCE(u.role, '') AS role,
               COALESCE(u.is_superuser, FALSE) AS is_superuser
        FROM account a JOIN "user" u ON u.id=a."userId"
        WHERE a."accountId"=$1 AND a."providerId"='clerk'
    "#,
    )
    .bind(&subject)
    .fetch_optional(&state.db)
    .await
    .map_err(|error| {
        tracing::error!(error = %error, "DRE handler failure");
        DreError::Internal
    })?
    .ok_or_else(|| DreError::Forbidden("company access denied".into()))?;
    let user_id: String = row.try_get("user_id").map_err(|error| {
        tracing::error!(error = %error, "DRE handler failure");
        DreError::Internal
    })?;
    let role: String = row.try_get("role").map_err(|error| {
        tracing::error!(error = %error, "DRE handler failure");
        DreError::Internal
    })?;
    let is_superuser: bool = row.try_get("is_superuser").map_err(|error| {
        tracing::error!(error = %error, "DRE handler failure");
        DreError::Internal
    })?;
    let allowed = sqlx::query_scalar::<_, bool>(
        r#"
        SELECT
          EXISTS (
            SELECT 1 FROM user_access_role_assignments ura
            JOIN access_role_capabilities arc ON arc.role_id=ura.role_id
            JOIN access_capabilities ac ON ac.id=arc.capability_id
            WHERE ura.user_id=$1 AND ura.company_id=$2 AND ura.is_active=TRUE
              AND (ura.starts_at IS NULL OR ura.starts_at<=now())
              AND (ura.ends_at IS NULL OR ura.ends_at>now()) AND ac.key=$3
          ) OR EXISTS (
            SELECT 1 FROM team_members tm
            JOIN team_companies tc ON tc.team_id=tm.team_id AND tc.company_id=$2
            JOIN user_access_role_assignments ura ON ura.user_id=tm.user_id AND ura.company_id=$2
            JOIN access_role_capabilities arc ON arc.role_id=ura.role_id
            JOIN access_capabilities ac ON ac.id=arc.capability_id
            WHERE tm.user_id=$1 AND ura.is_active=TRUE
              AND (ura.starts_at IS NULL OR ura.starts_at<=now())
              AND (ura.ends_at IS NULL OR ura.ends_at>now()) AND ac.key=$3
          ) OR lower($4) IN ('admin','administrator','administrador') OR $5
    "#,
    )
    .bind(&user_id)
    .bind(company_id)
    .bind(capability)
    .bind(&role)
    .bind(is_superuser)
    .fetch_one(&state.db)
    .await
    .map_err(|error| {
        tracing::error!(error = %error, "DRE handler failure");
        DreError::Internal
    })?;
    if !allowed {
        return Err(DreError::Forbidden(format!(
            "Permissão necessária: {capability}."
        )));
    }
    let name: Option<String> = row
        .try_get("name")
        .ok()
        .flatten()
        .or_else(|| row.try_get::<Option<String>, _>("email").ok().flatten());
    let is_admin = is_superuser
        || matches!(
            role.to_lowercase().as_str(),
            "admin" | "administrator" | "administrador"
        );
    Ok(Actor {
        id: user_id,
        name,
        is_admin,
    })
}

#[derive(Deserialize)]
struct DreQuery {
    year: Option<i32>,
    month: Option<i32>,
    start_date: Option<NaiveDate>,
    end_date: Option<NaiveDate>,
    #[serde(default = "auto_mode")]
    taxes_mode: String,
    #[serde(default)]
    exclude_air_fryer: bool,
}
fn auto_mode() -> String {
    "auto".into()
}
#[derive(Deserialize)]
struct ComparativeQuery {
    year: i32,
    #[serde(default = "one")]
    month_start: i32,
    #[serde(default = "twelve")]
    month_end: i32,
    #[serde(default = "auto_mode")]
    taxes_mode: String,
    #[serde(default)]
    exclude_air_fryer: bool,
}
fn one() -> i32 {
    1
}
fn twelve() -> i32 {
    12
}
#[derive(Deserialize)]
struct YearQuery {
    #[serde(default = "default_year")]
    year: i32,
}
fn default_year() -> i32 {
    2026
}
#[derive(Deserialize)]
struct NotesInput {
    notes: Option<String>,
}
#[derive(Deserialize)]
struct DecisionInput {
    decision: String,
    notes: Option<String>,
}

async fn get_dre(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<DreQuery>,
) -> ApiResult<Json<Value>> {
    let company_id = company(&headers, &state).await?;
    if let Some(month) = q.month {
        if !(1..=12).contains(&month) {
            return Err(DreError::BadRequest(
                "month must be between 1 and 12".into(),
            ));
        }
    }
    validate_taxes(&q.taxes_mode)?;
    let exclude = q.exclude_air_fryer && is_animoshop(&headers, &state, company_id).await?;
    let data = compute::compute_single(
        &state,
        company_id,
        q.year,
        q.month,
        q.start_date,
        q.end_date,
        &q.taxes_mode,
        exclude,
    )
    .await?;
    Ok(Json(compute::single_response(
        data,
        q.year,
        q.month,
        q.start_date,
        q.end_date,
    )))
}

async fn get_comparative(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<ComparativeQuery>,
) -> ApiResult<Json<Value>> {
    let company_id = company(&headers, &state).await?;
    if !(1..=12).contains(&q.month_start) || !(1..=12).contains(&q.month_end) {
        return Err(DreError::BadRequest(
            "month_start and month_end must be between 1 and 12".into(),
        ));
    }
    if q.month_start > q.month_end {
        return Err(DreError::BadRequest(
            "month_start must be <= month_end".into(),
        ));
    }
    validate_taxes(&q.taxes_mode)?;
    let exclude = q.exclude_air_fryer && is_animoshop(&headers, &state, company_id).await?;
    Ok(Json(
        compute::comparative_response(
            &state,
            company_id,
            q.year,
            q.month_start,
            q.month_end,
            &q.taxes_mode,
            exclude,
        )
        .await?,
    ))
}

fn validate_taxes(mode: &str) -> ApiResult<()> {
    if !["auto", "estimated", "actual"].contains(&mode) {
        return Err(DreError::BadRequest(
            "taxes_mode must be 'auto', 'estimated', or 'actual'".into(),
        ));
    }
    Ok(())
}

async fn is_animoshop(headers: &HeaderMap, state: &AppState, company_id: i64) -> ApiResult<bool> {
    let slug = headers
        .get("x-company-slug")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_lowercase()
        .replace('-', "")
        .replace('_', "");
    if slug == "animoshop" {
        return Ok(true);
    }
    let name =
        sqlx::query_scalar::<_, String>("SELECT COALESCE(name, '') FROM companies WHERE id=$1")
            .bind(company_id)
            .fetch_optional(&state.db)
            .await
            .map_err(|error| {
                tracing::error!(error = %error, "DRE handler failure");
                DreError::Internal
            })?
            .unwrap_or_default();
    Ok(name.to_lowercase().contains("animo"))
}

async fn list_periods(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<YearQuery>,
) -> ApiResult<Json<Value>> {
    let company_id = company(&headers, &state).await?;
    actor(&headers, &state, company_id, "finance.view").await?;
    let rows = sqlx::query("SELECT * FROM dre_period_closings WHERE company_id=$1 AND year=$2")
        .bind(company_id)
        .bind(q.year)
        .fetch_all(&state.db)
        .await
        .map_err(|error| {
            tracing::error!(error = %error, "DRE handler failure");
            DreError::Internal
        })?;
    let by_month: std::collections::HashMap<i32, PgRow> = rows
        .into_iter()
        .filter_map(|r| r.try_get::<i32, _>("month").ok().map(|m| (m, r)))
        .collect();
    let items = (1..=12).map(|month| {
        let closing = by_month.get(&month).map(closing_json);
        let status = closing.as_ref().and_then(|c| c.get("status")).cloned().unwrap_or(json!("draft"));
        let (revenue, income, margin) = closing.as_ref().map(|c| (c["net_revenue_snapshot"].as_f64(), c["net_profit_snapshot"].as_f64(), c["margin_snapshot"].as_f64())).unwrap_or((None,None,None));
        json!({"year":q.year,"month":month,"month_name":month_name(month),"status":status,"net_revenue":revenue,"net_income":income,"profit_margin":margin,"closing":closing})
    }).collect::<Vec<_>>();
    Ok(Json(json!(items)))
}

async fn get_period(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((year, month)): Path<(i32, i32)>,
) -> ApiResult<Json<Value>> {
    let company_id = company(&headers, &state).await?;
    actor(&headers, &state, company_id, "finance.view").await?;
    validate_month(month)?;
    let row = sqlx::query(
        "SELECT * FROM dre_period_closings WHERE company_id=$1 AND year=$2 AND month=$3",
    )
    .bind(company_id)
    .bind(year)
    .bind(month)
    .fetch_optional(&state.db)
    .await
    .map_err(|error| {
        tracing::error!(error = %error, "DRE handler failure");
        DreError::Internal
    })?;
    Ok(Json(row.as_ref().map(closing_json).unwrap_or_else(|| json!({
        "id":null,"company_id":company_id,"year":year,"month":month,"status":"draft",
        "submitted_by":null,"submitted_by_name":null,"submitted_at":null,
        "reviewed_by":null,"reviewed_by_name":null,"reviewed_at":null,"review_decision":null,"review_notes":null,
        "presented_by":null,"presented_by_name":null,"presented_at":null,
        "net_revenue_snapshot":null,"net_profit_snapshot":null,"margin_snapshot":null,"created_at":null,"updated_at":null
    }))))
}

async fn submit_review(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((year, month)): Path<(i32, i32)>,
    Query(q): Query<ExcludeQuery>,
    payload: Option<Json<NotesInput>>,
) -> ApiResult<Json<Value>> {
    let company_id = company(&headers, &state).await?;
    let actor = actor(&headers, &state, company_id, "finance.manage").await?;
    validate_month(month)?;
    let notes = payload.and_then(|Json(p)| p.notes);
    if notes.as_ref().is_some_and(|v| v.chars().count() > 1000) {
        return Err(DreError::BadRequest(
            "notes must be at most 1000 characters".into(),
        ));
    }
    let exclude = q.exclude_air_fryer && is_animoshop(&headers, &state, company_id).await?;
    let mut tx = state.db.begin().await.map_err(|error| {
        tracing::error!(error = %error, "DRE handler failure");
        DreError::Internal
    })?;
    let row = sqlx::query("INSERT INTO dre_period_closings(company_id,year,month,status,created_at,updated_at) VALUES($1,$2,$3,'draft',now(),now()) ON CONFLICT(company_id,year,month) DO UPDATE SET updated_at=dre_period_closings.updated_at RETURNING *")
        .bind(company_id).bind(year).bind(month).fetch_one(&mut *tx).await.map_err(|error| { tracing::error!(error = %error, "DRE handler failure"); DreError::Internal })?;
    let id: i64 = i64::from(row.try_get::<i32, _>("id").map_err(|error| {
        tracing::error!(error = %error, "DRE handler failure");
        DreError::Internal
    })?);
    let locked = sqlx::query("SELECT * FROM dre_period_closings WHERE id=$1 FOR UPDATE")
        .bind(id)
        .fetch_one(&mut *tx)
        .await
        .map_err(|error| {
            tracing::error!(error = %error, "DRE handler failure");
            DreError::Internal
        })?;
    let status: String = locked.try_get("status").map_err(|error| {
        tracing::error!(error = %error, "DRE handler failure");
        DreError::Internal
    })?;
    if status == "presented" {
        return Err(DreError::BadRequest(
            "Esta DRE já foi apresentada e está travada.".into(),
        ));
    }
    if status == "in_review" {
        return Err(DreError::BadRequest(
            "Esta DRE já está em processo de revisão.".into(),
        ));
    }
    let data = compute::compute_single_tx(
        &mut tx,
        company_id,
        Some(year),
        Some(month),
        None,
        None,
        "auto",
        exclude,
    )
    .await?;
    let submitted_at = Utc::now();
    let updated = sqlx::query("UPDATE dre_period_closings SET status='in_review',submitted_by=$2,submitted_by_name=$3,submitted_at=$4,review_decision=NULL,review_notes=COALESCE($5,review_notes),net_revenue_snapshot=$6,net_profit_snapshot=$7,margin_snapshot=$8,updated_at=$4 WHERE id=$1 RETURNING *")
        .bind(id).bind(&actor.id).bind(actor.name.as_deref().unwrap_or("Executor Financeiro")).bind(submitted_at)
        .bind(&notes).bind(round2(data.net_revenue)).bind(round2(data.net_income)).bind(round2(data.net_margin_percent))
        .fetch_one(&mut *tx).await.map_err(|error| { tracing::error!(error = %error, "DRE handler failure"); DreError::Internal })?;
    audit(&mut tx, &headers, company_id, &actor, "finance.dre_review_submitted", &updated, json!({"status":"in_review","net_revenue":round2(data.net_revenue).to_string(),"net_profit":round2(data.net_income).to_string(),"notes":notes})) .await?;
    tx.commit().await.map_err(|error| {
        tracing::error!(error = %error, "DRE handler failure");
        DreError::Internal
    })?;
    let mut response = closing_json(&updated);
    response["net_revenue_snapshot"] = json!(python_decimal_text(round2(data.net_revenue)));
    response["net_profit_snapshot"] = json!(python_decimal_text(round2(data.net_income)));
    response["margin_snapshot"] = json!(python_decimal_text(round2(data.net_margin_percent)));
    Ok(Json(response))
}

#[derive(Deserialize)]
struct ExcludeQuery {
    #[serde(default)]
    exclude_air_fryer: bool,
}

async fn decide_review(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((year, month)): Path<(i32, i32)>,
    Json(payload): Json<DecisionInput>,
) -> ApiResult<Json<Value>> {
    let company_id = company(&headers, &state).await?;
    let actor = actor(&headers, &state, company_id, "finance.approve").await?;
    validate_month(month)?;
    if payload
        .notes
        .as_ref()
        .is_some_and(|v| v.chars().count() > 2000)
    {
        return Err(DreError::BadRequest(
            "notes must be at most 2000 characters".into(),
        ));
    }
    if !["approve", "changes_requested", "reopen"].contains(&payload.decision.as_str()) {
        return Err(DreError::BadRequest(format!(
            "Decisão inválida: {}",
            payload.decision
        )));
    }
    let mut tx = state.db.begin().await.map_err(|error| {
        tracing::error!(error = %error, "DRE handler failure");
        DreError::Internal
    })?;
    let mut row = sqlx::query(
        "SELECT * FROM dre_period_closings WHERE company_id=$1 AND year=$2 AND month=$3 FOR UPDATE",
    )
    .bind(company_id)
    .bind(year)
    .bind(month)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|error| {
        tracing::error!(error = %error, "DRE handler failure");
        DreError::Internal
    })?;
    if row.is_none() && payload.decision == "reopen" {
        row = Some(sqlx::query("INSERT INTO dre_period_closings(company_id,year,month,status,created_at,updated_at) VALUES($1,$2,$3,'draft',now(),now()) ON CONFLICT(company_id,year,month) DO UPDATE SET updated_at=dre_period_closings.updated_at RETURNING *")
            .bind(company_id).bind(year).bind(month).fetch_one(&mut *tx).await.map_err(|error| { tracing::error!(error = %error, "DRE handler failure"); DreError::Internal })?);
    }
    let row = row.ok_or_else(|| {
        DreError::BadRequest(
            "Não há uma revisão pendente ou ativa para este período da DRE.".into(),
        )
    })?;
    let id: i64 = i64::from(row.try_get::<i32, _>("id").map_err(|error| {
        tracing::error!(error = %error, "DRE handler failure");
        DreError::Internal
    })?);
    let status: String = row.try_get("status").map_err(|error| {
        tracing::error!(error = %error, "DRE handler failure");
        DreError::Internal
    })?;
    if status == "presented" {
        return Err(DreError::BadRequest(
            "Esta DRE já foi apresentada e não pode ser alterada sem reabertura.".into(),
        ));
    }
    if !["in_review", "approved", "changes_requested", "draft"].contains(&status.as_str())
        || (status == "draft" && payload.decision != "reopen")
    {
        return Err(DreError::BadRequest(
            "Não há uma revisão pendente ou ativa para este período da DRE.".into(),
        ));
    }
    let submitted_by: Option<String> = row.try_get("submitted_by").ok();
    if payload.decision == "approve"
        && !actor.is_admin
        && submitted_by.as_deref() == Some(actor.id.as_str())
    {
        return Err(DreError::Forbidden(
            "A pessoa que preparou e enviou a DRE não pode autoaprovar.".into(),
        ));
    }
    let (new_status, review_decision) = match payload.decision.as_str() {
        "approve" => ("approved", "approved"),
        "changes_requested" => ("changes_requested", "changes_requested"),
        _ => ("draft", "reopened"),
    };
    let updated = sqlx::query("UPDATE dre_period_closings SET status=$2,review_decision=$3,reviewed_by=$4,reviewed_by_name=$5,reviewed_at=now(),review_notes=COALESCE($6,review_notes),updated_at=now() WHERE id=$1 RETURNING *")
        .bind(id).bind(new_status).bind(review_decision).bind(&actor.id).bind(actor.name.as_deref().unwrap_or("Supervisor Financeiro")).bind(&payload.notes)
        .fetch_one(&mut *tx).await.map_err(|error| { tracing::error!(error = %error, "DRE handler failure"); DreError::Internal })?;
    audit(
        &mut tx,
        &headers,
        company_id,
        &actor,
        &format!("finance.dre_review_{}", payload.decision),
        &updated,
        json!({"decision":payload.decision,"status":new_status,"notes":payload.notes}),
    )
    .await?;
    tx.commit().await.map_err(|error| {
        tracing::error!(error = %error, "DRE handler failure");
        DreError::Internal
    })?;
    Ok(Json(closing_json(&updated)))
}

async fn present(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((year, month)): Path<(i32, i32)>,
    payload: Option<Json<NotesInput>>,
) -> ApiResult<Json<Value>> {
    let company_id = company(&headers, &state).await?;
    let actor = actor(&headers, &state, company_id, "finance.approve").await?;
    validate_month(month)?;
    let notes = payload.and_then(|Json(p)| p.notes);
    if notes.as_ref().is_some_and(|v| v.chars().count() > 1000) {
        return Err(DreError::BadRequest(
            "notes must be at most 1000 characters".into(),
        ));
    }
    let mut tx = state.db.begin().await.map_err(|error| {
        tracing::error!(error = %error, "DRE handler failure");
        DreError::Internal
    })?;
    let row = sqlx::query(
        "SELECT * FROM dre_period_closings WHERE company_id=$1 AND year=$2 AND month=$3 FOR UPDATE",
    )
    .bind(company_id)
    .bind(year)
    .bind(month)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|error| {
        tracing::error!(error = %error, "DRE handler failure");
        DreError::Internal
    })?
    .ok_or_else(|| {
        DreError::BadRequest(
            "A DRE precisa estar previamente aprovada para ser marcada como apresentada.".into(),
        )
    })?;
    let id: i64 = i64::from(row.try_get::<i32, _>("id").map_err(|error| {
        tracing::error!(error = %error, "DRE handler failure");
        DreError::Internal
    })?);
    let status: String = row.try_get("status").map_err(|error| {
        tracing::error!(error = %error, "DRE handler failure");
        DreError::Internal
    })?;
    if status != "approved" {
        return Err(DreError::BadRequest(
            "A DRE precisa estar previamente aprovada para ser marcada como apresentada.".into(),
        ));
    }
    let updated = sqlx::query("UPDATE dre_period_closings SET status='presented',presented_by=$2,presented_by_name=$3,presented_at=now(),review_notes=CASE WHEN $4::text IS NULL THEN review_notes WHEN review_notes IS NULL OR review_notes='' THEN $4 ELSE review_notes || E'\\n[Apresentação]: ' || $4 END,updated_at=now() WHERE id=$1 RETURNING *")
        .bind(id).bind(&actor.id).bind(actor.name.as_deref().unwrap_or("Gerente Financeiro")).bind(&notes)
        .fetch_one(&mut *tx).await.map_err(|error| { tracing::error!(error = %error, "DRE handler failure"); DreError::Internal })?;
    let presented_at: Option<chrono::DateTime<Utc>> = updated.try_get("presented_at").ok();
    audit(
        &mut tx,
        &headers,
        company_id,
        &actor,
        "finance.dre_presented",
        &updated,
        json!({"status":"presented","presented_at":presented_at,"notes":notes}),
    )
    .await?;
    tx.commit().await.map_err(|error| {
        tracing::error!(error = %error, "DRE handler failure");
        DreError::Internal
    })?;
    Ok(Json(closing_json(&updated)))
}

fn validate_month(month: i32) -> ApiResult<()> {
    if !(1..=12).contains(&month) {
        return Err(DreError::BadRequest("Mês inválido (1-12).".into()));
    }
    Ok(())
}

fn round2(v: f64) -> f64 {
    let scaled = v * 100.0;
    let lower = scaled.floor();
    let fraction = scaled - lower;
    let rounded = if fraction == 0.5 {
        if lower as i64 % 2 == 0 {
            lower
        } else {
            lower + 1.0
        }
    } else {
        scaled.round()
    };
    rounded / 100.0
}

fn python_decimal_text(v: f64) -> String {
    let mut text = v.to_string();
    if !text.contains('.') {
        text.push_str(".0");
    }
    text
}

fn closing_timestamp(value: chrono::NaiveDateTime) -> String {
    let format = if value.nanosecond() == 0 {
        "%Y-%m-%dT%H:%M:%S"
    } else {
        "%Y-%m-%dT%H:%M:%S%.6f"
    };
    value.format(format).to_string()
}

#[cfg(test)]
mod timestamp_tests {
    use super::*;

    #[test]
    fn closing_dates_match_python_microsecond_precision() {
        let day = NaiveDate::from_ymd_opt(2026, 8, 1).unwrap();
        for (micros, expected) in [
            (0, "2026-08-01T12:00:00"),
            (123000, "2026-08-01T12:00:00.123000"),
            (120, "2026-08-01T12:00:00.000120"),
        ] {
            let timestamp = day.and_hms_micro_opt(12, 0, 0, micros).unwrap();
            assert_eq!(closing_timestamp(timestamp), expected);
        }
    }
}

fn closing_json(row: &PgRow) -> Value {
    let get = |key: &str| {
        row.try_get::<Option<String>, _>(key)
            .ok()
            .flatten()
            .map(Value::String)
            .unwrap_or(Value::Null)
    };
    let timestamp = |key: &str| {
        row.try_get::<Option<chrono::NaiveDateTime>, _>(key)
            .ok()
            .flatten()
            .map(|value| Value::String(closing_timestamp(value)))
            .unwrap_or(Value::Null)
    };
    let money = |key: &str| {
        row.try_get::<Option<rust_decimal::Decimal>, _>(key)
            .ok()
            .flatten()
            .map(|v| Value::String(format!("{v:.2}")))
            .unwrap_or(Value::Null)
    };
    json!({"id":row.try_get::<i32,_>("id").ok().map(i64::from),"company_id":row.try_get::<i32,_>("company_id").ok().map(i64::from),"year":row.try_get::<i32,_>("year").ok(),"month":row.try_get::<i32,_>("month").ok(),"status":row.try_get::<String,_>("status").ok().unwrap_or_else(||"draft".into()),
        "submitted_by":get("submitted_by"),"submitted_by_name":get("submitted_by_name"),"submitted_at":timestamp("submitted_at"),
        "reviewed_by":get("reviewed_by"),"reviewed_by_name":get("reviewed_by_name"),"reviewed_at":timestamp("reviewed_at"),"review_decision":get("review_decision"),"review_notes":get("review_notes"),
        "presented_by":get("presented_by"),"presented_by_name":get("presented_by_name"),"presented_at":timestamp("presented_at"),
        "net_revenue_snapshot":money("net_revenue_snapshot"),"net_profit_snapshot":money("net_profit_snapshot"),"margin_snapshot":money("margin_snapshot"),"created_at":timestamp("created_at"),"updated_at":timestamp("updated_at")})
}

async fn audit(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    headers: &HeaderMap,
    company_id: i64,
    actor: &Actor,
    action: &str,
    row: &PgRow,
    changes: Value,
) -> ApiResult<()> {
    let id: i64 = i64::from(row.try_get::<i32, _>("id").map_err(|error| {
        tracing::error!(error = %error, "DRE handler failure");
        DreError::Internal
    })?);
    let year: i32 = row.try_get("year").map_err(|error| {
        tracing::error!(error = %error, "DRE handler failure");
        DreError::Internal
    })?;
    let month: i32 = row.try_get("month").map_err(|error| {
        tracing::error!(error = %error, "DRE handler failure");
        DreError::Internal
    })?;
    let request_id = headers.get("x-request-id").and_then(|v| v.to_str().ok());
    sqlx::query("INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,source_client,request_id,created_at) VALUES(now(),$1,'user',$2,$3,$4,'dre_period_closing',$5,$6,'success',$7,'web',$8,now())")
        .bind(company_id).bind(&actor.id).bind(&actor.name).bind(action).bind(id.to_string()).bind(format!("DRE {month:02}/{year}"))
        .bind(changes.to_string()).bind(request_id).execute(&mut **tx).await.map_err(|error| { tracing::error!(error = %error, "DRE handler failure"); DreError::Internal })?;
    Ok(())
}

fn month_name(month: i32) -> &'static str {
    [
        "",
        "Janeiro",
        "Fevereiro",
        "Marco",
        "Abril",
        "Maio",
        "Junho",
        "Julho",
        "Agosto",
        "Setembro",
        "Outubro",
        "Novembro",
        "Dezembro",
    ]
    .get(month as usize)
    .copied()
    .unwrap_or("Mês inválido")
}
