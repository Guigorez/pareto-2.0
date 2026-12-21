//! Finance routes ported from `backend/app/modules/finance`.
//!
//! Keep SQL tenant scoped: the company id always comes from the authenticated
//! request context, never from a request body or query parameter.

use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, put},
    Json, Router,
};
use chrono::{DateTime, Datelike, Local, NaiveDate, Utc};
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sqlx::{PgPool, Postgres, Row, Transaction};
use std::sync::Arc;

use crate::{authenticate, authorized_company, AppState};

mod boletos;
mod dre;
mod lisalog;
mod marketplace;
mod marketplace_ingest;

pub(crate) use marketplace_ingest::read_tabular_rows;

#[derive(Debug)]
enum FinanceError {
    Unauthorized,
    Forbidden,
    BadRequest(String),
    NotFound,
    Internal,
}

impl IntoResponse for FinanceError {
    fn into_response(self) -> Response {
        let (status, message) = match self {
            Self::Unauthorized => (
                StatusCode::UNAUTHORIZED,
                "authentication required or invalid".to_owned(),
            ),
            Self::Forbidden => (
                StatusCode::FORBIDDEN,
                "finance capability required".to_owned(),
            ),
            Self::BadRequest(message) => (StatusCode::BAD_REQUEST, message),
            Self::NotFound => (StatusCode::NOT_FOUND, "resource not found".to_owned()),
            Self::Internal => (
                StatusCode::INTERNAL_SERVER_ERROR,
                "internal server error".to_owned(),
            ),
        };
        (status, Json(json!({"detail": message}))).into_response()
    }
}

type ApiResult<T> = Result<T, FinanceError>;

async fn record_audit(
    tx: &mut Transaction<'_, Postgres>,
    company_id: i64,
    actor_id: &str,
    action: &str,
    entity_type: &str,
    entity_id: Option<i64>,
    label: Option<&str>,
    changes: Value,
) -> ApiResult<()> {
    sqlx::query(
        "INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,source_client,created_at) VALUES(now(),$1,'user',$2,$3,$4,$5,$6,'success',$7,'web',now())",
    )
    .bind(company_id)
    .bind(actor_id)
    .bind(action)
    .bind(entity_type)
    .bind(entity_id.map(|id| id.to_string()))
    .bind(label)
    .bind(changes.to_string())
    .execute(&mut **tx)
    .await
    .map_err(|_| FinanceError::Internal)?;
    Ok(())
}

pub(crate) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .merge(boletos::router())
        .merge(dre::router())
        .merge(lisalog::router())
        .merge(marketplace::router())
        .merge(marketplace_ingest::router())
        .route(
            "/api/v1/finance/categories",
            get(list_categories).post(create_category),
        )
        .route(
            "/api/v1/finance/categories/:id",
            get(get_category)
                .put(update_category)
                .delete(delete_category),
        )
        .route(
            "/api/v1/finance/dre/subcategories",
            get(list_dre_subcategories).post(create_dre_subcategory),
        )
        .route(
            "/api/v1/finance/dre/subcategories/:id",
            put(update_dre_subcategory).delete(delete_dre_subcategory),
        )
        .route(
            "/api/v1/finance/postings",
            get(list_postings).post(create_posting),
        )
        .route(
            "/api/v1/finance/postings/:id",
            get(get_posting).put(update_posting).delete(delete_posting),
        )
        .route(
            "/api/v1/finance/postings/recurrence/:recurrence_id",
            get(list_recurrence),
        )
        .route(
            "/api/v1/finance/postings/:id/comments",
            get(list_posting_comments).post(create_posting_comment),
        )
        .route(
            "/api/v1/finance/postings/:id/comments/:comment_id",
            axum::routing::delete(delete_posting_comment),
        )
        .route("/api/v1/finance/postings/:id/audit", get(get_posting_audit))
        .route(
            "/api/v1/finance/patrimonio",
            get(get_patrimonio).put(put_patrimonio),
        )
}

async fn company(headers: &HeaderMap, state: &AppState) -> ApiResult<i64> {
    authorized_company(headers, state).await.map_err(|e| {
        let response = e.into_response();
        match response.status() {
            StatusCode::UNAUTHORIZED => FinanceError::Unauthorized,
            StatusCode::BAD_REQUEST => {
                FinanceError::BadRequest("x-company-slug is required".into())
            }
            _ => FinanceError::Forbidden,
        }
    })
}

// Mirror the Python capability boundary. Company membership alone never
// grants a write through an active company assignment or a legacy admin role.
async fn require_capability(
    headers: &HeaderMap,
    state: &AppState,
    company_id: i64,
    capability: &str,
) -> ApiResult<String> {
    let subject = authenticate(headers, state)
        .await
        .map_err(|_| FinanceError::Unauthorized)?;
    let allowed = sqlx::query_scalar::<_, bool>(
        r#"SELECT
          EXISTS (
            SELECT 1 FROM account a
            JOIN "user" u ON u.id = a."userId"
            JOIN user_access_role_assignments ura ON ura.user_id = u.id
            JOIN access_role_capabilities arc ON arc.role_id = ura.role_id
            JOIN access_capabilities ac ON ac.id = arc.capability_id
            WHERE a."accountId" = $1 AND a."providerId" = 'clerk'
              AND ura.company_id = $2 AND ura.is_active = TRUE
              AND (ura.starts_at IS NULL OR ura.starts_at <= now())
              AND (ura.ends_at IS NULL OR ura.ends_at > now())
              AND ac.key = $3
          ) OR EXISTS (
            SELECT 1 FROM account a JOIN "user" u ON u.id = a."userId"
            WHERE a."accountId" = $1 AND a."providerId" = 'clerk'
              AND lower(coalesce(u.role, '')) IN ('admin','administrator','administrador')
          )"#,
    )
    .bind(&subject)
    .bind(company_id)
    .bind(capability)
    .fetch_one(&state.db)
    .await
    .map_err(|_| FinanceError::Internal)?;
    if !allowed {
        return Err(FinanceError::Forbidden);
    }
    Ok(subject)
}

#[derive(Serialize)]
struct Category {
    id: i64,
    name: String,
    color: String,
    description: Option<String>,
    created_at: DateTime<Utc>,
    updated_at: DateTime<Utc>,
}

#[derive(Deserialize)]
struct CategoryInput {
    name: String,
    #[serde(default = "default_color")]
    color: String,
    description: Option<String>,
}
fn default_color() -> String {
    "#64748b".to_owned()
}

async fn fetch_category(db: &PgPool, company_id: i64, id: i64) -> ApiResult<Category> {
    sqlx::query_as::<_, (i64, String, String, Option<String>, DateTime<Utc>, DateTime<Utc>)>(
        "SELECT id::bigint, name, color, description, created_at::timestamptz, updated_at::timestamptz FROM financial_categories WHERE company_id=$1 AND id=$2",
    ).bind(company_id).bind(id).fetch_optional(db).await.map_err(|err| {
        tracing::error!(?err, company_id, category_id = id, "failed to fetch financial category");
        FinanceError::Internal
    })?
        .map(|(id,name,color,description,created_at,updated_at)| Category{id,name,color,description,created_at,updated_at})
        .ok_or(FinanceError::NotFound)
}

async fn list_categories(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
) -> ApiResult<Json<Vec<Category>>> {
    let c = company(&headers, &s).await?;
    let rows = sqlx::query_as::<_, (i64,String,String,Option<String>,DateTime<Utc>,DateTime<Utc>)>(
        "SELECT id::bigint,name,color,description,created_at::timestamptz,updated_at::timestamptz FROM financial_categories WHERE company_id=$1 ORDER BY name,id",
    ).bind(c).fetch_all(&s.db).await.map_err(|err| {
        tracing::error!(?err, company_id = c, "failed to list financial categories");
        FinanceError::Internal
    })?;
    Ok(Json(
        rows.into_iter()
            .map(
                |(id, name, color, description, created_at, updated_at)| Category {
                    id,
                    name,
                    color,
                    description,
                    created_at,
                    updated_at,
                },
            )
            .collect(),
    ))
}

async fn get_category(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
) -> ApiResult<Json<Category>> {
    Ok(Json(
        fetch_category(&s.db, company(&headers, &s).await?, id).await?,
    ))
}

async fn create_category(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(input): Json<CategoryInput>,
) -> ApiResult<(StatusCode, Json<Category>)> {
    let c = company(&headers, &s).await?;
    let actor = require_capability(&headers, &s, c, "finance.categories_manage").await?;
    let mut tx = s.db.begin().await.map_err(|_| FinanceError::Internal)?;
    let row=sqlx::query_as::<_,(i64,String,String,Option<String>,DateTime<Utc>,DateTime<Utc>)>(
        "INSERT INTO financial_categories(company_id,name,color,description) VALUES($1,$2,$3,$4) RETURNING id::bigint,name,color,description,created_at::timestamptz,updated_at::timestamptz",
    ).bind(c).bind(&input.name).bind(&input.color).bind(&input.description).fetch_one(&mut *tx).await.map_err(db_write_error)?;
    record_audit(
        &mut tx,
        c,
        &actor,
        "finance.category_created",
        "financial_category",
        Some(row.0),
        Some(&row.1),
        json!({"name":row.1,"color":row.2}),
    )
    .await?;
    tx.commit().await.map_err(|_| FinanceError::Internal)?;
    Ok((
        StatusCode::CREATED,
        Json(Category {
            id: row.0,
            name: row.1,
            color: row.2,
            description: row.3,
            created_at: row.4,
            updated_at: row.5,
        }),
    ))
}

async fn update_category(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
    Json(input): Json<Value>,
) -> ApiResult<Json<Category>> {
    let c = company(&headers, &s).await?;
    let actor = require_capability(&headers, &s, c, "finance.categories_manage").await?;
    let obj = input
        .as_object()
        .ok_or_else(|| FinanceError::BadRequest("category update must be an object".into()))?;
    if obj
        .keys()
        .any(|k| !["name", "color", "description"].contains(&k.as_str()))
    {
        return Err(FinanceError::BadRequest("unknown category field".into()));
    }
    let name = obj
        .get("name")
        .map(|v| {
            v.as_str()
                .map(str::to_owned)
                .ok_or_else(|| FinanceError::BadRequest("name must be a string".into()))
        })
        .transpose()?;
    let color = obj
        .get("color")
        .map(|v| {
            v.as_str()
                .map(str::to_owned)
                .ok_or_else(|| FinanceError::BadRequest("color must be a string".into()))
        })
        .transpose()?;
    let description = obj
        .get("description")
        .map(|v| {
            if v.is_null() {
                Ok(None)
            } else {
                v.as_str().map(|s| Some(s.to_owned())).ok_or_else(|| {
                    FinanceError::BadRequest("description must be a string or null".into())
                })
            }
        })
        .transpose()?;
    let mut tx = s.db.begin().await.map_err(|_| FinanceError::Internal)?;
    let before = sqlx::query_as::<_,(String,String,Option<String>)>("SELECT name,color,description FROM financial_categories WHERE company_id=$1 AND id=$2 FOR UPDATE").bind(c).bind(id).fetch_optional(&mut *tx).await.map_err(|_|FinanceError::Internal)?.ok_or(FinanceError::NotFound)?;
    sqlx::query("UPDATE financial_categories SET name=COALESCE($3,name),color=COALESCE($4,color),description=CASE WHEN $5 THEN $6 ELSE description END,updated_at=now() WHERE company_id=$1 AND id=$2")
        .bind(c).bind(id).bind(name.clone()).bind(color.clone()).bind(description.is_some()).bind(description.clone().flatten()).execute(&mut *tx).await.map_err(db_write_error)?;
    let after = sqlx::query_as::<_,(String,String,Option<String>,DateTime<Utc>,DateTime<Utc>)>("SELECT name,color,description,created_at::timestamptz,updated_at::timestamptz FROM financial_categories WHERE company_id=$1 AND id=$2").bind(c).bind(id).fetch_one(&mut *tx).await.map_err(|err| {
        tracing::error!(?err, company_id = c, category_id = id, "failed to reload updated financial category");
        FinanceError::Internal
    })?;
    record_audit(&mut tx,c,&actor,"finance.category_updated","financial_category",Some(id),Some(&after.0),json!({"before":{"name":before.0,"color":before.1},"requested":input,"after":{"name":after.0,"color":after.1}})).await?;
    tx.commit().await.map_err(|_| FinanceError::Internal)?;
    Ok(Json(Category {
        id,
        name: after.0,
        color: after.1,
        description: after.2,
        created_at: after.3,
        updated_at: after.4,
    }))
}

async fn delete_category(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
) -> ApiResult<Json<Value>> {
    let c = company(&headers, &s).await?;
    let actor = require_capability(&headers, &s, c, "finance.categories_manage").await?;
    let mut tx = s.db.begin().await.map_err(|_| FinanceError::Internal)?;
    let snapshot = sqlx::query_as::<_, (String, String)>(
        "SELECT name,color FROM financial_categories WHERE company_id=$1 AND id=$2 FOR UPDATE",
    )
    .bind(c)
    .bind(id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| FinanceError::Internal)?
    .ok_or(FinanceError::NotFound)?;
    record_audit(
        &mut tx,
        c,
        &actor,
        "finance.category_deleted",
        "financial_category",
        Some(id),
        Some(&snapshot.0),
        json!({"name":snapshot.0,"color":snapshot.1}),
    )
    .await?;
    sqlx::query("DELETE FROM financial_categories WHERE company_id=$1 AND id=$2")
        .bind(c)
        .bind(id)
        .execute(&mut *tx)
        .await
        .map_err(|_| FinanceError::Internal)?;
    tx.commit().await.map_err(|_| FinanceError::Internal)?;
    Ok(Json(json!({"message":"Category deleted successfully"})))
}

#[derive(Serialize)]
struct Posting {
    id: i64,
    #[serde(rename = "type")]
    kind: String,
    title: String,
    category_id: Option<i64>,
    category_name: Option<String>,
    dre_subcategory: Option<String>,
    competence_date: Option<NaiveDate>,
    due_date: NaiveDate,
    payment_date: Option<NaiveDate>,
    amount: Decimal,
    fines: Decimal,
    interest: Decimal,
    status: String,
    barcode: Option<String>,
    beneficiary: String,
    payment_method: Option<String>,
    payment_pix_key: Option<String>,
    payment_bank: Option<String>,
    payment_agency: Option<String>,
    payment_account: Option<String>,
    observation: Option<String>,
    attachments: Value,
    recurrence_id: Option<String>,
    recurrence_period: Option<String>,
    created_at: DateTime<Utc>,
    updated_at: DateTime<Utc>,
}

const POSTING_SELECT: &str = r#"SELECT p.id::bigint AS id,p.company_id::bigint AS company_id,p.type,p.title,p.category_id::bigint AS category_id,c.name AS category_name,p.dre_subcategory,
 p.competence_date,p.due_date,p.payment_date,COALESCE(p.amount,0)::text AS amount,COALESCE(p.fines,0)::text AS fines,COALESCE(p.interest,0)::text AS interest,
 p.status,p.barcode,COALESCE(p.beneficiary,'') AS beneficiary,p.payment_method,p.payment_pix_key,p.payment_bank,p.payment_agency,p.payment_account,
 p.observation,COALESCE(p.attachments,'[]') AS attachments,p.recurrence_id,p.recurrence_period,p.created_at::timestamptz AS created_at,p.updated_at::timestamptz AS updated_at
 FROM financial_postings p LEFT JOIN financial_categories c ON c.id=p.category_id AND c.company_id=p.company_id"#;

fn required_column<T>(row: &sqlx::postgres::PgRow, column: &str) -> ApiResult<T>
where
    for<'r> T: sqlx::Decode<'r, Postgres> + sqlx::Type<Postgres>,
{
    row.try_get::<T, _>(column).map_err(|err| {
        tracing::error!(?err, column, "failed to decode financial posting column");
        FinanceError::Internal
    })
}

fn decode_i64(row: &sqlx::postgres::PgRow, column: &str) -> ApiResult<i64> {
    match row.try_get::<i64, _>(column) {
        Ok(value) => Ok(value),
        Err(big_err) => match row.try_get::<i32, _>(column) {
            Ok(value) => Ok(i64::from(value)),
            Err(int_err) => {
                tracing::error!(?big_err, ?int_err, column, "failed to decode integer column");
                Err(FinanceError::Internal)
            }
        },
    }
}

fn decode_optional_i64(
    row: &sqlx::postgres::PgRow,
    column: &str,
) -> ApiResult<Option<i64>> {
    match row.try_get::<Option<i64>, _>(column) {
        Ok(value) => Ok(value),
        Err(big_err) => match row.try_get::<Option<i32>, _>(column) {
            Ok(value) => Ok(value.map(i64::from)),
            Err(int_err) => {
                tracing::error!(
                    ?big_err,
                    ?int_err,
                    column,
                    "failed to decode optional integer column"
                );
                Err(FinanceError::Internal)
            }
        },
    }
}

fn posting_from_row(r: sqlx::postgres::PgRow) -> ApiResult<Posting> {
    let raw: String = r.try_get("attachments").unwrap_or_else(|_| "[]".into());
    Ok(Posting {
        id: decode_i64(&r, "id")?,
        kind: required_column(&r, "type")?,
        title: required_column(&r, "title")?,
        category_id: decode_optional_i64(&r, "category_id")?,
        category_name: required_column(&r, "category_name")?,
        dre_subcategory: required_column(&r, "dre_subcategory")?,
        competence_date: required_column(&r, "competence_date")?,
        due_date: required_column(&r, "due_date")?,
        payment_date: required_column(&r, "payment_date")?,
        amount: decimal_text(required_column(&r, "amount")?)?,
        fines: decimal_text(required_column(&r, "fines")?)?,
        interest: decimal_text(required_column(&r, "interest")?)?,
        status: required_column(&r, "status")?,
        barcode: required_column(&r, "barcode")?,
        beneficiary: required_column(&r, "beneficiary")?,
        payment_method: required_column(&r, "payment_method")?,
        payment_pix_key: required_column(&r, "payment_pix_key")?,
        payment_bank: required_column(&r, "payment_bank")?,
        payment_agency: required_column(&r, "payment_agency")?,
        payment_account: required_column(&r, "payment_account")?,
        observation: required_column(&r, "observation")?,
        attachments: serde_json::from_str(&raw).unwrap_or_else(|_| json!([])),
        recurrence_id: required_column(&r, "recurrence_id")?,
        recurrence_period: required_column(&r, "recurrence_period")?,
        created_at: decode_required_utc_timestamp(&r, "created_at")?,
        updated_at: decode_required_utc_timestamp(&r, "updated_at")?,
    })
}
fn decimal_text(raw: String) -> ApiResult<Decimal> {
    raw.parse().map_err(|err| {
        tracing::error!(?err, raw, "failed to parse monetary value");
        FinanceError::Internal
    })
}

#[derive(Deserialize)]
struct PostingQuery {
    status: Option<String>,
    #[serde(rename = "type")]
    kind: Option<String>,
    start_date: Option<NaiveDate>,
    end_date: Option<NaiveDate>,
    offset: Option<i64>,
    limit: Option<i64>,
    date_basis: Option<String>,
}
async fn list_postings(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<PostingQuery>,
) -> ApiResult<Json<Vec<Posting>>> {
    let c = company(&headers, &s).await?;
    if q.offset.unwrap_or(0) < 0 || q.limit.unwrap_or(50) < 1 || q.limit.unwrap_or(50) > 5000 {
        return Err(FinanceError::BadRequest("invalid pagination".into()));
    }
    let basis = match q.date_basis.as_deref().unwrap_or("due_date") {
        "due_date" => "p.due_date",
        "competence_date" => "p.competence_date",
        "payment_date" => "p.payment_date",
        _ => return Err(FinanceError::BadRequest("invalid date_basis".into())),
    };
    // Fixed SQL fragments above are selected from an allowlist; data stays bound.
    let sql=format!("{POSTING_SELECT} WHERE p.company_id=$1 AND ($2::text IS NULL OR p.status=$2) AND ($3::text IS NULL OR p.type=$3) AND ($4::date IS NULL OR {basis}>=$4) AND ($5::date IS NULL OR {basis}<=$5) ORDER BY {basis} DESC NULLS LAST LIMIT $6 OFFSET $7");
    let rows = sqlx::query(&sql)
        .bind(c)
        .bind(q.status)
        .bind(q.kind)
        .bind(q.start_date)
        .bind(q.end_date)
        .bind(q.limit.unwrap_or(50))
        .bind(q.offset.unwrap_or(0))
        .fetch_all(&s.db)
        .await
        .map_err(|err| {
            tracing::error!(?err, company_id = c, "failed to list financial postings");
            FinanceError::Internal
        })?;
    let mut postings = rows
        .into_iter()
        .map(posting_from_row)
        .collect::<ApiResult<Vec<_>>>()?;
    let today = Local::now().date_naive();
    for posting in &mut postings {
        if posting.status == "pending" && posting.due_date < today {
            let updated = sqlx::query_scalar::<_, DateTime<Utc>>(
                "UPDATE financial_postings SET status='overdue',updated_at=now() WHERE company_id=$1 AND id=$2 AND status='pending' RETURNING updated_at::timestamptz",
            )
            .bind(c)
            .bind(posting.id)
            .fetch_optional(&s.db)
            .await
            .map_err(|err| {
                tracing::error!(?err, company_id = c, posting_id = posting.id, "failed to mark financial posting as overdue");
                FinanceError::Internal
            })?;
            if let Some(updated_at) = updated {
                posting.status = "overdue".into();
                posting.updated_at = updated_at;
            }
        }
    }
    Ok(Json(postings))
}

async fn get_posting(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
) -> ApiResult<Json<Posting>> {
    let c = company(&headers, &s).await?;
    let row = sqlx::query(&format!(
        "{POSTING_SELECT} WHERE p.company_id=$1 AND p.id=$2"
    ))
    .bind(c)
    .bind(id)
    .fetch_optional(&s.db)
    .await
    .map_err(|_| FinanceError::Internal)?
    .ok_or(FinanceError::NotFound)?;
    Ok(Json(posting_from_row(row)?))
}

async fn list_recurrence(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(recurrence_id): Path<String>,
) -> ApiResult<Json<Vec<Posting>>> {
    let c = company(&headers, &s).await?;
    let rows = sqlx::query(&format!(
        "{POSTING_SELECT} WHERE p.company_id=$1 AND p.recurrence_id=$2 ORDER BY p.due_date,p.id"
    ))
    .bind(c)
    .bind(recurrence_id)
    .fetch_all(&s.db)
    .await
    .map_err(|_| FinanceError::Internal)?;
    Ok(Json(
        rows.into_iter()
            .map(posting_from_row)
            .collect::<ApiResult<Vec<_>>>()?,
    ))
}

#[derive(Serialize)]
struct PostingComment {
    id: i64,
    company_id: i64,
    posting_id: i64,
    user_id: String,
    user_name: String,
    user_avatar: Option<String>,
    content: String,
    created_at: DateTime<Utc>,
    updated_at: DateTime<Utc>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct PostingCommentInput {
    content: String,
}

async fn actor_profile(
    db: &PgPool,
    subject: &str,
) -> ApiResult<(String, String, Option<String>, bool)> {
    let rows = sqlx::query(r#"SELECT u.id,u.name,u.email,u.image,lower(coalesce(u.role,'')) IN ('admin','administrator','administrador') AS is_admin FROM account a JOIN "user" u ON u.id=a."userId" WHERE a."accountId"=$1 AND a."providerId"='clerk'"#)
        .bind(subject).fetch_all(db).await.map_err(|_|FinanceError::Internal)?;
    if rows.len() != 1 {
        return Err(FinanceError::Forbidden);
    }
    let row = &rows[0];
    let id: String = row.try_get("id").map_err(|_| FinanceError::Internal)?;
    let name: Option<String> = row.try_get("name").map_err(|_| FinanceError::Internal)?;
    let email: Option<String> = row.try_get("email").map_err(|_| FinanceError::Internal)?;
    let avatar: Option<String> = row.try_get("image").map_err(|_| FinanceError::Internal)?;
    let is_admin: bool = row
        .try_get("is_admin")
        .map_err(|_| FinanceError::Internal)?;
    Ok((
        id,
        name.or(email)
            .unwrap_or_else(|| "Usuário Financeiro".into()),
        avatar,
        is_admin,
    ))
}

async fn list_posting_comments(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
) -> ApiResult<Json<Vec<PostingComment>>> {
    let c = company(&headers, &s).await?;
    let exists = sqlx::query_scalar::<_, bool>(
        "SELECT EXISTS(SELECT 1 FROM financial_postings WHERE company_id=$1 AND id=$2)",
    )
    .bind(c)
    .bind(id)
    .fetch_one(&s.db)
    .await
    .map_err(|_| FinanceError::Internal)?;
    if !exists {
        return Err(FinanceError::NotFound);
    }
    let rows = sqlx::query("SELECT id::bigint,company_id::bigint,posting_id::bigint,user_id,user_name,user_avatar,content,created_at::timestamptz,updated_at::timestamptz FROM financial_posting_comments WHERE company_id=$1 AND posting_id=$2 ORDER BY created_at ASC,id ASC")
        .bind(c).bind(id).fetch_all(&s.db).await.map_err(|err| {
            tracing::error!(?err, company_id = c, posting_id = id, "failed to list financial posting comments");
            FinanceError::Internal
        })?;
    rows.into_iter()
        .map(|r| {
            Ok(PostingComment {
                id: r.try_get("id").map_err(|_| FinanceError::Internal)?,
                company_id: r
                    .try_get("company_id")
                    .map_err(|_| FinanceError::Internal)?,
                posting_id: r
                    .try_get("posting_id")
                    .map_err(|_| FinanceError::Internal)?,
                user_id: r.try_get("user_id").map_err(|_| FinanceError::Internal)?,
                user_name: r.try_get("user_name").map_err(|_| FinanceError::Internal)?,
                user_avatar: r
                    .try_get("user_avatar")
                    .map_err(|_| FinanceError::Internal)?,
                content: r.try_get("content").map_err(|_| FinanceError::Internal)?,
                created_at: r
                    .try_get("created_at")
                    .map_err(|_| FinanceError::Internal)?,
                updated_at: r
                    .try_get("updated_at")
                    .map_err(|_| FinanceError::Internal)?,
            })
        })
        .collect::<ApiResult<Vec<_>>>()
        .map(Json)
}

async fn create_posting_comment(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
    Json(input): Json<PostingCommentInput>,
) -> ApiResult<(StatusCode, Json<PostingComment>)> {
    let c = company(&headers, &s).await?;
    let subject = require_capability(&headers, &s, c, "finance.manage").await?;
    let content = input.content.trim();
    if content.is_empty() {
        return Err(FinanceError::BadRequest("comment cannot be empty".into()));
    }
    let (user_id, user_name, user_avatar, _) = actor_profile(&s.db, &subject).await?;
    let mut tx = s.db.begin().await.map_err(|_| FinanceError::Internal)?;
    let title = sqlx::query_scalar::<_, String>(
        "SELECT title FROM financial_postings WHERE company_id=$1 AND id=$2 FOR UPDATE",
    )
    .bind(c)
    .bind(id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| FinanceError::Internal)?
    .ok_or(FinanceError::NotFound)?;
    let r = sqlx::query("INSERT INTO financial_posting_comments(company_id,posting_id,user_id,user_name,user_avatar,content,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$6,now(),now()) RETURNING id::bigint,company_id::bigint,posting_id::bigint,user_id,user_name,user_avatar,content,created_at::timestamptz,updated_at::timestamptz")
        .bind(c).bind(id).bind(&user_id).bind(&user_name).bind(&user_avatar).bind(content).fetch_one(&mut *tx).await.map_err(db_write_error)?;
    let comment = PostingComment {
        id: r.try_get("id").map_err(|_| FinanceError::Internal)?,
        company_id: c,
        posting_id: id,
        user_id,
        user_name,
        user_avatar,
        content: content.into(),
        created_at: r
            .try_get("created_at")
            .map_err(|_| FinanceError::Internal)?,
        updated_at: r
            .try_get("updated_at")
            .map_err(|_| FinanceError::Internal)?,
    };
    record_audit(
        &mut tx,
        c,
        &subject,
        "finance.posting_comment_created",
        "financial_posting",
        Some(id),
        Some(&title),
        json!({"comment_id":comment.id,"content":comment.content}),
    )
    .await?;
    tx.commit().await.map_err(|_| FinanceError::Internal)?;
    Ok((StatusCode::CREATED, Json(comment)))
}

async fn delete_posting_comment(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((id, comment_id)): Path<(i64, i64)>,
) -> ApiResult<Json<Value>> {
    let c = company(&headers, &s).await?;
    let subject = require_capability(&headers, &s, c, "finance.manage").await?;
    let (user_id, _, _, is_admin) = actor_profile(&s.db, &subject).await?;
    let row = sqlx::query("SELECT user_id FROM financial_posting_comments WHERE company_id=$1 AND posting_id=$2 AND id=$3")
        .bind(c).bind(id).bind(comment_id).fetch_optional(&s.db).await.map_err(|_|FinanceError::Internal)?.ok_or(FinanceError::NotFound)?;
    let owner: String = row.try_get("user_id").map_err(|_| FinanceError::Internal)?;
    if !is_admin && owner != user_id {
        return Err(FinanceError::Forbidden);
    }
    sqlx::query(
        "DELETE FROM financial_posting_comments WHERE company_id=$1 AND posting_id=$2 AND id=$3",
    )
    .bind(c)
    .bind(id)
    .bind(comment_id)
    .execute(&s.db)
    .await
    .map_err(|_| FinanceError::Internal)?;
    Ok(Json(json!({"message":"Comment deleted successfully"})))
}

async fn get_posting_audit(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
) -> ApiResult<Json<Vec<Value>>> {
    let c = company(&headers, &s).await?;
    let exists = sqlx::query_scalar::<_, bool>(
        "SELECT EXISTS(SELECT 1 FROM financial_postings WHERE company_id=$1 AND id=$2)",
    )
    .bind(c)
    .bind(id)
    .fetch_one(&s.db)
    .await
    .map_err(|_| FinanceError::Internal)?;
    if !exists {
        return Err(FinanceError::NotFound);
    }
    let rows=sqlx::query("SELECT id::bigint AS id,occurred_at::timestamptz AS occurred_at,action,actor_id,actor_name_snapshot,changes_json,outcome,reason FROM audit_events WHERE company_id=$1 AND entity_type='financial_posting' AND entity_id=$2 ORDER BY occurred_at DESC,id DESC LIMIT 50").bind(c).bind(id.to_string()).fetch_all(&s.db).await.map_err(|err| {
        tracing::error!(?err, company_id = c, posting_id = id, "failed to load financial posting audit");
        FinanceError::Internal
    })?;
    rows.into_iter().map(|r| {
        let raw: Option<String> = r.try_get("changes_json").map_err(|_|FinanceError::Internal)?;
        let changes: Option<Value> = raw
            .map(|v| serde_json::from_str(&v).map_err(|_| FinanceError::Internal))
            .transpose()?;
        Ok(json!({"id":r.try_get::<i64,_>("id").map_err(|_|FinanceError::Internal)?,"occurred_at":r.try_get::<DateTime<Utc>,_>("occurred_at").map_err(|_|FinanceError::Internal)?,"action":r.try_get::<String,_>("action").map_err(|_|FinanceError::Internal)?,"actor_id":r.try_get::<Option<String>,_>("actor_id").map_err(|_|FinanceError::Internal)?,"actor_name":r.try_get::<Option<String>,_>("actor_name_snapshot").map_err(|_|FinanceError::Internal)?,"changes":changes,"outcome":r.try_get::<Option<String>,_>("outcome").map_err(|_|FinanceError::Internal)?,"reason":r.try_get::<Option<String>,_>("reason").map_err(|_|FinanceError::Internal)?}))
    }).collect::<ApiResult<Vec<_>>>().map(Json)
}

#[derive(Deserialize, Serialize, Clone)]
#[serde(deny_unknown_fields)]
struct Attachment {
    name: String,
    url: String,
}
#[derive(Deserialize, Clone, Debug)]
struct Recurrence {
    #[serde(
        default = "one",
        alias = "installments",
        alias = "installment_count",
        alias = "parcelas",
        deserialize_with = "flexible_i32"
    )]
    count: i32,
    #[serde(
        default = "monthly",
        alias = "frequency",
        alias = "interval",
        alias = "recurrence_frequency"
    )]
    period: String,
}
fn monthly() -> String {
    "monthly".into()
}
fn one() -> i32 {
    1
}
/// Recurrence fields may arrive as numbers or as numeric strings (the posting
/// sheet keeps the installment count in a text input).
fn flexible_i32<'de, D: serde::Deserializer<'de>>(deserializer: D) -> Result<i32, D::Error> {
    let value = serde_json::Value::deserialize(deserializer)?;
    match value {
        serde_json::Value::Number(number) => number
            .as_i64()
            .and_then(|value| i32::try_from(value).ok())
            .ok_or_else(|| serde::de::Error::custom("recurrence count must be an integer")),
        serde_json::Value::String(text) => parse_i32(&text)
            .ok_or_else(|| serde::de::Error::custom("recurrence count must be an integer")),
        _ => Err(serde::de::Error::custom(
            "recurrence count must be an integer",
        )),
    }
}
fn parse_i32(text: &str) -> Option<i32> {
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return None;
    }
    if let Ok(value) = trimmed.parse::<i32>() {
        return Some(value);
    }
    let number = trimmed.parse::<f64>().ok()?;
    if !number.is_finite() || number.fract() != 0.0 {
        return None;
    }
    i32::try_from(number as i64).ok()
}
fn flexible_optional_i32<'de, D: serde::Deserializer<'de>>(
    deserializer: D,
) -> Result<Option<i32>, D::Error> {
    let value = Option::<serde_json::Value>::deserialize(deserializer)?;
    match value {
        None | Some(serde_json::Value::Null) => Ok(None),
        Some(serde_json::Value::Number(number)) => {
            Ok(number.as_i64().and_then(|value| i32::try_from(value).ok()))
        }
        Some(serde_json::Value::String(text)) => Ok(parse_i32(&text)),
        _ => Err(serde::de::Error::custom(
            "recurrence count must be an integer",
        )),
    }
}
fn flexible_optional_bool<'de, D: serde::Deserializer<'de>>(
    deserializer: D,
) -> Result<Option<bool>, D::Error> {
    let value = Option::<serde_json::Value>::deserialize(deserializer)?;
    match value {
        None | Some(serde_json::Value::Null) => Ok(None),
        Some(serde_json::Value::Bool(flag)) => Ok(Some(flag)),
        Some(serde_json::Value::String(text)) => match text.trim().to_ascii_lowercase().as_str() {
            "true" | "1" | "yes" | "sim" => Ok(Some(true)),
            "false" | "0" | "no" | "nao" | "não" | "" => Ok(Some(false)),
            _ => Err(serde::de::Error::custom(
                "recurrence flag must be a boolean",
            )),
        },
        _ => Err(serde::de::Error::custom(
            "recurrence flag must be a boolean",
        )),
    }
}
/// Canonical recurrence periods used by the posting sheet; any other value is
/// stored as sent, matching the previous contract.
fn normalize_period(raw: &str) -> String {
    match raw.trim().to_lowercase().as_str() {
        "" => "monthly".into(),
        "mensal" | "mes" | "mês" | "month" => "monthly".into(),
        "semanal" | "semana" | "week" => "weekly".into(),
        "anual" | "ano" | "year" => "yearly".into(),
        other => other.to_owned(),
    }
}
#[derive(Clone, Debug)]
struct RecurrencePlan {
    count: i32,
    period: String,
}
#[derive(Deserialize)]
struct PostingInput {
    #[serde(rename = "type")]
    kind: String,
    title: String,
    category_id: Option<i64>,
    dre_subcategory: Option<String>,
    competence_date: Option<NaiveDate>,
    due_date: NaiveDate,
    payment_date: Option<NaiveDate>,
    amount: Decimal,
    #[serde(default = "zero_decimal")]
    fines: Decimal,
    #[serde(default = "zero_decimal")]
    interest: Decimal,
    #[serde(default = "pending")]
    status: String,
    barcode: Option<String>,
    beneficiary: String,
    payment_method: Option<String>,
    payment_pix_key: Option<String>,
    payment_bank: Option<String>,
    payment_agency: Option<String>,
    payment_account: Option<String>,
    observation: Option<String>,
    #[serde(default)]
    attachments: Vec<Attachment>,
    recurrence: Option<Recurrence>,
    /// Flat recurrence flags accepted for compatibility with clients that do
    /// not send the nested `recurrence` object.
    #[serde(
        default,
        alias = "is_recurrent",
        alias = "recurring",
        deserialize_with = "flexible_optional_bool"
    )]
    is_recurring: Option<bool>,
    #[serde(
        default,
        alias = "installments",
        alias = "installment_count",
        alias = "recurrence_installments",
        alias = "parcelas",
        deserialize_with = "flexible_optional_i32"
    )]
    recurrence_count: Option<i32>,
    #[serde(default, alias = "recurrence_frequency", alias = "frequency")]
    recurrence_period: Option<String>,
}
impl PostingInput {
    /// Merges the nested and flat recurrence contracts into one plan.
    ///
    /// The nested object wins when present; otherwise the flat fields are used,
    /// honoring an explicit `is_recurring=false` as "single posting".
    fn recurrence_plan(&self) -> Option<RecurrencePlan> {
        if let Some(recurrence) = &self.recurrence {
            return Some(RecurrencePlan {
                count: recurrence.count.max(1),
                period: normalize_period(&recurrence.period),
            });
        }
        let count = self.recurrence_count.map(|count| count.max(1));
        let active = self
            .is_recurring
            .unwrap_or_else(|| count.is_some_and(|count| count > 1));
        if !active {
            return None;
        }
        Some(RecurrencePlan {
            count: count.unwrap_or(1),
            period: self
                .recurrence_period
                .as_deref()
                .map(normalize_period)
                .unwrap_or_else(monthly),
        })
    }
}
fn pending() -> String {
    "pending".into()
}
fn zero_decimal() -> Decimal {
    Decimal::ZERO
}
fn validate_posting(p: &PostingInput) -> ApiResult<()> {
    if !["payable", "receivable"].contains(&p.kind.as_str())
        || !["pending", "paid", "overdue"].contains(&p.status.as_str())
    {
        return Err(FinanceError::BadRequest(
            "invalid posting type or status".into(),
        ));
    }
    if p.title.chars().count() < 1 || p.title.chars().count() > 200 {
        return Err(FinanceError::BadRequest(
            "title must be between 1 and 200 characters".into(),
        ));
    }
    if p.beneficiary.chars().count() < 1 {
        return Err(FinanceError::BadRequest(
            "beneficiary must be at least 1 character".into(),
        ));
    }
    if p.amount.is_sign_negative() || p.fines.is_sign_negative() || p.interest.is_sign_negative() {
        return Err(FinanceError::BadRequest(
            "monetary values must be >= 0".into(),
        ));
    }
    if let Some(count) = p
        .recurrence
        .as_ref()
        .map(|recurrence| recurrence.count)
        .or(p.recurrence_count)
    {
        if !(1..=60).contains(&count) {
            return Err(FinanceError::BadRequest(
                "recurrence count must be between 1 and 60".into(),
            ));
        }
    }
    Ok(())
}
async fn validate_category_and_subcategory(db: &PgPool, c: i64, p: &PostingInput) -> ApiResult<()> {
    ensure_default_dre_subcategories(db, c).await?;
    if let Some(id) = p.category_id {
        let exists = sqlx::query_scalar::<_, bool>(
            "SELECT EXISTS(SELECT 1 FROM financial_categories WHERE company_id=$1 AND id=$2)",
        )
        .bind(c)
        .bind(id)
        .fetch_one(db)
        .await
        .map_err(|_| FinanceError::Internal)?;
        if !exists {
            return Err(FinanceError::BadRequest(
                "category_id is not configured for this company".into(),
            ));
        }
    }
    if let Some(code) = &p.dre_subcategory {
        if code != "impostos_real" {
            let exists=sqlx::query_scalar::<_,bool>("SELECT EXISTS(SELECT 1 FROM dre_subcategory_definitions WHERE company_id=$1 AND code=$2 AND is_active=TRUE)").bind(c).bind(code).fetch_one(db).await.map_err(|_|FinanceError::Internal)?;
            if !exists {
                return Err(FinanceError::BadRequest(format!(
                    "dre_subcategory '{code}' is not configured for this company"
                )));
            }
        }
    }
    Ok(())
}

async fn ensure_default_dre_subcategories(db: &PgPool, company_id: i64) -> ApiResult<()> {
    sqlx::query(
        "INSERT INTO dre_subcategory_definitions(company_id,code,label,block,sort_order) VALUES \
         ($1,'lisa_variavel','Lisa Variavel','cogs',10), \
         ($1,'ads','ADS (Publicidade)','variable',10), \
         ($1,'lisa_fixo','Logistica: Lisa Fixo','fixed',10), \
         ($1,'salarios','Pessoal: Salarios Animoshop','fixed',20), \
         ($1,'pagamento_terceiros','Pagamento de Terceiros','fixed',30), \
         ($1,'tecnologia_sistemas','Tecnologia e Sistemas','fixed',40), \
         ($1,'outras_despesas_admin','Outras Despesas Admin','fixed',50), \
         ($1,'juros','Juros','financial',10), \
         ($1,'outras_despesas_financeiras','Outros custos financeiros','financial',20) \
         ON CONFLICT(company_id,code) DO NOTHING",
    )
    .bind(company_id)
    .execute(db)
    .await
    .map_err(|_| FinanceError::Internal)?;
    Ok(())
}
fn db_write_error(e: sqlx::Error) -> FinanceError {
    if let sqlx::Error::Database(db) = &e {
        if db.code().as_deref() == Some("23505") {
            return FinanceError::BadRequest("resource already exists".into());
        }
    }
    tracing::error!(?e, "financial database write failed");
    FinanceError::Internal
}

async fn create_posting(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(p): Json<PostingInput>,
) -> ApiResult<(StatusCode, Json<Posting>)> {
    let c = company(&headers, &s).await?;
    let actor = require_capability(&headers, &s, c, "finance.manage").await?;
    validate_posting(&p)?;
    validate_category_and_subcategory(&s.db, c, &p).await?;
    let mut tx = s.db.begin().await.map_err(|_| FinanceError::Internal)?;
    let plan = p.recurrence_plan();
    let count = plan.as_ref().map(|plan| plan.count).unwrap_or(1);
    let recurrence_id = if count > 1 {
        Some(
            sqlx::query_scalar::<_, String>("SELECT gen_random_uuid()::text")
                .fetch_one(&mut *tx)
                .await
                .map_err(|_| FinanceError::Internal)?,
        )
    } else {
        None
    };
    let period = plan.as_ref().map(|plan| plan.period.clone());
    let period_kind = plan.as_ref().map(|plan| plan.period.as_str());
    let mut first = None;
    for index in 0..count {
        let due = recurrence_date(p.due_date, index, period_kind);
        let comp = p
            .competence_date
            .unwrap_or_else(|| first_of_previous_month(p.due_date));
        let competence = recurrence_date(comp, index, period_kind);
        let title = if count > 1 {
            format!("{} ({}/{})", p.title, index + 1, count)
        } else {
            p.title.clone()
        };
        let status = if count > 1 {
            "pending"
        } else if p.status == "paid" && p.payment_date.is_none() {
            "paid"
        } else {
            p.status.as_str()
        };
        let payment = if status == "paid" {
            p.payment_date.or(Some(due))
        } else {
            p.payment_date
        };
        let id=sqlx::query_scalar::<_,i64>("INSERT INTO financial_postings(company_id,type,title,category_id,dre_subcategory,competence_date,due_date,payment_date,amount,fines,interest,status,barcode,beneficiary,payment_method,payment_pix_key,payment_bank,payment_agency,payment_account,observation,attachments,recurrence_id,recurrence_period) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23) RETURNING id::bigint")
        .bind(c).bind(&p.kind).bind(title).bind(p.category_id).bind(&p.dre_subcategory).bind(competence).bind(due).bind(payment).bind(p.amount).bind(p.fines).bind(p.interest).bind(status).bind(&p.barcode).bind(&p.beneficiary).bind(&p.payment_method).bind(&p.payment_pix_key).bind(&p.payment_bank).bind(&p.payment_agency).bind(&p.payment_account).bind(&p.observation).bind(serde_json::to_string(&p.attachments).unwrap_or_else(|_|"[]".into())).bind(&recurrence_id).bind(&period).fetch_one(&mut *tx).await.map_err(db_write_error)?;
        if first.is_none() {
            first = Some(id);
        }
    }
    let row = sqlx::query(&format!(
        "{POSTING_SELECT} WHERE p.company_id=$1 AND p.id=$2"
    ))
    .bind(c)
    .bind(first.ok_or(FinanceError::Internal)?)
    .fetch_one(&mut *tx)
    .await
    .map_err(|_| FinanceError::Internal)?;
    let posting = posting_from_row(row)?;
    record_audit(
        &mut tx,
        c,
        &actor,
        "finance.posting_created",
        "financial_posting",
        Some(posting.id),
        Some(&posting.title),
        posting_snapshot(&posting),
    )
    .await?;
    tx.commit().await.map_err(|_| FinanceError::Internal)?;
    Ok((StatusCode::CREATED, Json(posting)))
}

fn posting_snapshot(p: &Posting) -> Value {
    let mut changes = serde_json::Map::new();
    for (key, value) in [
        ("type", json!(p.kind)),
        ("title", json!(p.title)),
        ("category_id", json!(p.category_id)),
        ("dre_subcategory", json!(p.dre_subcategory)),
        ("competence_date", json!(p.competence_date)),
        ("due_date", json!(p.due_date)),
        ("payment_date", json!(p.payment_date)),
        ("amount", json!(p.amount)),
        ("fines", json!(p.fines)),
        ("interest", json!(p.interest)),
        ("status", json!(p.status)),
        ("beneficiary", json!(p.beneficiary)),
        ("payment_method", json!(p.payment_method)),
    ] {
        if !value.is_null() {
            changes.insert(key.into(), value);
        }
    }
    Value::Object(changes)
}
fn first_of_previous_month(d: NaiveDate) -> NaiveDate {
    let (y, m) = if d.month() == 1 {
        (d.year() - 1, 12)
    } else {
        (d.year(), d.month() - 1)
    };
    NaiveDate::from_ymd_opt(y, m, 1).unwrap_or(d)
}
fn add_months(d: NaiveDate, n: i32) -> NaiveDate {
    let ordinal = d.year() * 12 + d.month0() as i32 + n;
    let y = ordinal.div_euclid(12);
    let m = (ordinal.rem_euclid(12) + 1) as u32;
    let day = d.day().min(days_in_month(y, m));
    NaiveDate::from_ymd_opt(y, m, day).unwrap_or(d)
}
/// Advances a due/competence date by `index` recurrence periods.
fn recurrence_date(base: NaiveDate, index: i32, period: Option<&str>) -> NaiveDate {
    match period {
        Some("weekly") => base + chrono::Duration::days(7 * i64::from(index)),
        Some("yearly") => add_months(base, index * 12),
        _ => add_months(base, index),
    }
}
fn days_in_month(y: i32, m: u32) -> u32 {
    let next = if m == 12 {
        NaiveDate::from_ymd_opt(y + 1, 1, 1)
    } else {
        NaiveDate::from_ymd_opt(y, m + 1, 1)
    };
    next.and_then(|v| v.pred_opt())
        .map(|v| v.day())
        .unwrap_or(28)
}
async fn update_posting(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
    Json(p): Json<Value>,
) -> ApiResult<Json<Posting>> {
    let c = company(&headers, &s).await?;
    let actor = require_capability(&headers, &s, c, "finance.manage").await?;
    let allowed = [
        "type",
        "title",
        "category_id",
        "dre_subcategory",
        "competence_date",
        "due_date",
        "payment_date",
        "amount",
        "fines",
        "interest",
        "status",
        "barcode",
        "beneficiary",
        "payment_method",
        "payment_pix_key",
        "payment_bank",
        "payment_agency",
        "payment_account",
        "observation",
        "attachments",
        // Recurrence keys are accepted but not re-scheduled on edit, matching
        // the legacy contract (the sheet sends the same payload for create and
        // update).
        "recurrence",
        "is_recurring",
        "is_recurrent",
        "recurring",
        "recurrence_count",
        "recurrence_period",
        "recurrence_frequency",
        "frequency",
        "installments",
        "installment_count",
        "recurrence_installments",
        "parcelas",
    ];
    let patch = p
        .as_object()
        .ok_or_else(|| FinanceError::BadRequest("posting update must be an object".into()))?;
    if patch.keys().any(|k| !allowed.contains(&k.as_str())) {
        return Err(FinanceError::BadRequest("unknown posting field".into()));
    }
    let current = sqlx::query(&format!(
        "{POSTING_SELECT} WHERE p.company_id=$1 AND p.id=$2"
    ))
    .bind(c)
    .bind(id)
    .fetch_optional(&s.db)
    .await
    .map_err(|_| FinanceError::Internal)?
    .ok_or(FinanceError::NotFound)?;
    let before_posting = posting_from_row(current)?;
    let mut obj = serde_json::to_value(&before_posting).map_err(|_| FinanceError::Internal)?;
    if let (Some(dst), Some(src)) = (obj.as_object_mut(), p.as_object()) {
        for (k, v) in src {
            dst.insert(k.clone(), v.clone());
        }
    }
    // Preserve Python's partial update contract by using a typed merged payload.
    let merged: PostingInput = serde_json::from_value(obj)
        .map_err(|_| FinanceError::BadRequest("invalid posting update".into()))?;
    validate_posting(&merged)?;
    validate_category_and_subcategory(&s.db, c, &merged).await?;
    let due_changed = p.get("due_date").is_some();
    let competence = if due_changed
        && !p
            .as_object()
            .is_some_and(|m| m.contains_key("competence_date"))
    {
        Some(first_of_previous_month(merged.due_date))
    } else {
        merged.competence_date
    };
    let status = if p.get("payment_date").is_some_and(|v| !v.is_null()) {
        "paid".to_owned()
    } else {
        merged.status.clone()
    };
    let mut tx = s.db.begin().await.map_err(|_| FinanceError::Internal)?;
    let result=sqlx::query("UPDATE financial_postings SET type=$3,title=$4,category_id=$5,dre_subcategory=$6,competence_date=$7,due_date=$8,payment_date=$9,amount=$10,fines=$11,interest=$12,status=$13,barcode=$14,beneficiary=$15,payment_method=$16,payment_pix_key=$17,payment_bank=$18,payment_agency=$19,payment_account=$20,observation=$21,attachments=$22,updated_at=now() WHERE company_id=$1 AND id=$2")
        .bind(c).bind(id).bind(&merged.kind).bind(&merged.title).bind(merged.category_id).bind(&merged.dre_subcategory).bind(competence).bind(merged.due_date).bind(merged.payment_date).bind(merged.amount).bind(merged.fines).bind(merged.interest).bind(&status).bind(&merged.barcode).bind(&merged.beneficiary).bind(&merged.payment_method).bind(&merged.payment_pix_key).bind(&merged.payment_bank).bind(&merged.payment_agency).bind(&merged.payment_account).bind(&merged.observation).bind(serde_json::to_string(&merged.attachments).map_err(|_|FinanceError::Internal)?).execute(&mut *tx).await.map_err(db_write_error)?;
    if result.rows_affected() == 0 {
        return Err(FinanceError::NotFound);
    }
    let row = sqlx::query(&format!(
        "{POSTING_SELECT} WHERE p.company_id=$1 AND p.id=$2"
    ))
    .bind(c)
    .bind(id)
    .fetch_one(&mut *tx)
    .await
    .map_err(|_| FinanceError::Internal)?;
    let after = posting_from_row(row)?;
    record_audit(&mut tx,c,&actor,"finance.posting_updated","financial_posting",Some(id),Some(&after.title),json!({"before":posting_snapshot(&before_posting),"requested":p,"after":posting_snapshot(&after)})).await?;
    tx.commit().await.map_err(|_| FinanceError::Internal)?;
    Ok(Json(after))
}
async fn delete_posting(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
) -> ApiResult<Json<Value>> {
    let c = company(&headers, &s).await?;
    let actor = require_capability(&headers, &s, c, "finance.manage").await?;
    let mut tx = s.db.begin().await.map_err(|_| FinanceError::Internal)?;
    let row = sqlx::query(&format!(
        "{POSTING_SELECT} WHERE p.company_id=$1 AND p.id=$2 FOR UPDATE OF p"
    ))
    .bind(c)
    .bind(id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| FinanceError::Internal)?
    .ok_or(FinanceError::NotFound)?;
    let posting = posting_from_row(row)?;
    record_audit(
        &mut tx,
        c,
        &actor,
        "finance.posting_deleted",
        "financial_posting",
        Some(id),
        Some(&posting.title),
        posting_snapshot(&posting),
    )
    .await?;
    sqlx::query("DELETE FROM financial_postings WHERE company_id=$1 AND id=$2")
        .bind(c)
        .bind(id)
        .execute(&mut *tx)
        .await
        .map_err(|_| FinanceError::Internal)?;
    tx.commit().await.map_err(|_| FinanceError::Internal)?;
    Ok(Json(json!({"message":"Posting deleted successfully"})))
}

#[derive(Serialize)]
struct DreSubcategory {
    id: i64,
    code: String,
    label: String,
    block: String,
    sort_order: i32,
    is_active: bool,
}
#[derive(Deserialize)]
struct DreSubcategoryInput {
    code: Option<String>,
    label: Option<String>,
    block: Option<String>,
    sort_order: Option<i32>,
    is_active: Option<bool>,
}
async fn list_dre_subcategories(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
) -> ApiResult<Json<Vec<DreSubcategory>>> {
    let c = company(&headers, &s).await?;
    ensure_default_dre_subcategories(&s.db, c).await?;
    let rows=sqlx::query("SELECT id::bigint,code,label,block,sort_order,is_active FROM dre_subcategory_definitions WHERE company_id=$1 AND is_active=TRUE ORDER BY block,sort_order,label").bind(c).fetch_all(&s.db).await.map_err(|err| {
        tracing::error!(?err, company_id = c, "failed to list DRE subcategories");
        FinanceError::Internal
    })?;
    Ok(Json(
        rows.into_iter()
            .map(|r| DreSubcategory {
                id: r.get("id"),
                code: r.get("code"),
                label: r.get("label"),
                block: r.get("block"),
                sort_order: r.get("sort_order"),
                is_active: r.get("is_active"),
            })
            .collect(),
    ))
}
async fn create_dre_subcategory(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(p): Json<DreSubcategoryInput>,
) -> ApiResult<(StatusCode, Json<DreSubcategory>)> {
    let c = company(&headers, &s).await?;
    require_capability(&headers, &s, c, "finance.dre_manage").await?;
    let code = p
        .code
        .ok_or_else(|| FinanceError::BadRequest("code required".into()))?;
    let label = p
        .label
        .ok_or_else(|| FinanceError::BadRequest("label required".into()))?;
    let block = p
        .block
        .ok_or_else(|| FinanceError::BadRequest("block required".into()))?;
    if !["cogs", "variable", "fixed", "financial", "revenue_special"].contains(&block.as_str()) {
        return Err(FinanceError::BadRequest("invalid block".into()));
    }
    let r=sqlx::query("INSERT INTO dre_subcategory_definitions(company_id,code,label,block,sort_order,is_active) VALUES($1,$2,$3,$4,$5,$6) RETURNING id::bigint,code,label,block,sort_order,is_active").bind(c).bind(code).bind(label).bind(block).bind(p.sort_order.unwrap_or(0)).bind(p.is_active.unwrap_or(true)).fetch_one(&s.db).await.map_err(db_write_error)?;
    Ok((
        StatusCode::CREATED,
        Json(DreSubcategory {
            id: r.get("id"),
            code: r.get("code"),
            label: r.get("label"),
            block: r.get("block"),
            sort_order: r.get("sort_order"),
            is_active: r.get("is_active"),
        }),
    ))
}
async fn update_dre_subcategory(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
    Json(p): Json<DreSubcategoryInput>,
) -> ApiResult<Json<Value>> {
    let c = company(&headers, &s).await?;
    require_capability(&headers, &s, c, "finance.dre_manage").await?;
    let r=sqlx::query("UPDATE dre_subcategory_definitions SET label=COALESCE($3,label),block=COALESCE($4,block),sort_order=COALESCE($5,sort_order),is_active=COALESCE($6,is_active),updated_at=now() WHERE company_id=$1 AND id=$2 RETURNING id::bigint,code,label,block,sort_order,is_active").bind(c).bind(id).bind(p.label).bind(p.block).bind(p.sort_order).bind(p.is_active).fetch_optional(&s.db).await.map_err(|_|FinanceError::Internal)?.ok_or(FinanceError::NotFound)?;
    Ok(Json(
        json!({"id":r.get::<i64,_>("id"),"code":r.get::<String,_>("code"),"label":r.get::<String,_>("label"),"block":r.get::<String,_>("block"),"sort_order":r.get::<i32,_>("sort_order"),"is_active":r.get::<bool,_>("is_active")}),
    ))
}
async fn delete_dre_subcategory(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
) -> ApiResult<Json<Value>> {
    let c = company(&headers, &s).await?;
    require_capability(&headers, &s, c, "finance.dre_manage").await?;
    let r = sqlx::query("DELETE FROM dre_subcategory_definitions WHERE company_id=$1 AND id=$2")
        .bind(c)
        .bind(id)
        .execute(&s.db)
        .await
        .map_err(|_| FinanceError::Internal)?;
    if r.rows_affected() == 0 {
        return Err(FinanceError::NotFound);
    }
    Ok(Json(
        json!({"message":"DRE subcategory deleted successfully"}),
    ))
}

async fn get_patrimonio(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
) -> ApiResult<Json<Value>> {
    let c = company(&headers, &s).await?;
    let row=sqlx::query("SELECT scope,metric_overrides_json,animoshop_portfolio_json,bank_accounts_json,history_json,updated_at::timestamptz AS updated_at,updated_by_name FROM financial_patrimonio_states WHERE company_id=$1").bind(c).fetch_optional(&s.db).await.map_err(|err| {
        tracing::error!(?err, company_id = c, "failed to load financial patrimonio state");
        FinanceError::Internal
    })?;
    let Some(r) = row else {
        return Ok(Json(
            json!({"initialized":false,"scope":"propria","metric_overrides":{},"animoshop_portfolio":null,"bank_accounts":null,"history":[]}),
        ));
    };
    let scope = r
        .try_get::<String, _>("scope")
        .unwrap_or_else(|_| "propria".to_owned());
    let updated_by_name = r
        .try_get::<Option<String>, _>("updated_by_name")
        .ok()
        .flatten();
    let updated_at = decode_utc_timestamp(&r, "updated_at");
    Ok(Json(
        json!({"initialized":true,"scope":scope,"metric_overrides":parse_json(r.try_get("metric_overrides_json").ok(),json!({})),"animoshop_portfolio":parse_json(r.try_get("animoshop_portfolio_json").ok(),Value::Null),"bank_accounts":parse_json(r.try_get("bank_accounts_json").ok(),Value::Null),"history":parse_json(r.try_get("history_json").ok(),json!([])),"updated_at":updated_at,"updated_by_name":updated_by_name}),
    ))
}
/// Decode a timestamp column that may be stored as either `TIMESTAMPTZ` or
/// `TIMESTAMP` (without timezone, assumed UTC) without panicking.
fn decode_utc_timestamp(row: &sqlx::postgres::PgRow, column: &str) -> Option<DateTime<Utc>> {
    if let Ok(value) = row.try_get::<DateTime<Utc>, _>(column) {
        return Some(value);
    }
    row.try_get::<chrono::NaiveDateTime, _>(column)
        .ok()
        .map(|value| value.and_utc())
}

fn decode_required_utc_timestamp(
    row: &sqlx::postgres::PgRow,
    column: &str,
) -> ApiResult<DateTime<Utc>> {
    match row.try_get::<DateTime<Utc>, _>(column) {
        Ok(value) => Ok(value),
        Err(tz_err) => match row.try_get::<chrono::NaiveDateTime, _>(column) {
            Ok(value) => Ok(value.and_utc()),
            Err(naive_err) => {
                tracing::error!(
                    ?tz_err,
                    ?naive_err,
                    column,
                    "failed to decode timestamp column"
                );
                Err(FinanceError::Internal)
            }
        },
    }
}
#[derive(Deserialize)]
struct PatrimonioUpdate {
    scope: Option<String>,
    metric_overrides: Option<Value>,
    animoshop_portfolio: Option<Value>,
    bank_accounts: Option<Value>,
    history: Option<Vec<Value>>,
}
fn parse_json(raw: Option<String>, default: Value) -> Value {
    raw.and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or(default)
}
async fn put_patrimonio(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(p): Json<PatrimonioUpdate>,
) -> ApiResult<Json<Value>> {
    let c = company(&headers, &s).await?;
    let subject = require_capability(&headers, &s, c, "finance.manage").await?;
    if let Some(scope) = &p.scope {
        if !["propria", "animoshop", "consolidado"].contains(&scope.as_str()) {
            return Err(FinanceError::BadRequest("invalid scope".into()));
        }
    }
    let name = subject;
    sqlx::query("INSERT INTO financial_patrimonio_states(company_id,scope,metric_overrides_json,animoshop_portfolio_json,bank_accounts_json,history_json,updated_by_id,updated_by_name,created_at,updated_at) VALUES($1,COALESCE($2,'propria'),COALESCE($3,'{}'),$4,$5,COALESCE($6,'[]'),$7,$7,now(),now()) ON CONFLICT(company_id) DO UPDATE SET scope=COALESCE($2,financial_patrimonio_states.scope),metric_overrides_json=COALESCE($3,financial_patrimonio_states.metric_overrides_json),animoshop_portfolio_json=COALESCE($4,financial_patrimonio_states.animoshop_portfolio_json),bank_accounts_json=COALESCE($5,financial_patrimonio_states.bank_accounts_json),history_json=COALESCE($6,financial_patrimonio_states.history_json),updated_by_id=$7,updated_by_name=$7,updated_at=now()")
    .bind(c).bind(p.scope).bind(p.metric_overrides.map(|v|v.to_string())).bind(p.animoshop_portfolio.map(|v|v.to_string())).bind(p.bank_accounts.map(|v|v.to_string())).bind(p.history.map(|mut h|{h.truncate(100);Value::Array(h).to_string()})).bind(name).execute(&s.db).await.map_err(|_|FinanceError::Internal)?;
    get_patrimonio(State(s), headers).await
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn previous_month_is_first_day() {
        assert_eq!(
            first_of_previous_month(NaiveDate::from_ymd_opt(2026, 1, 8).unwrap()),
            NaiveDate::from_ymd_opt(2025, 12, 1).unwrap()
        );
    }
    #[test]
    fn recurrence_clamps_end_of_month() {
        assert_eq!(
            add_months(NaiveDate::from_ymd_opt(2026, 1, 31).unwrap(), 1),
            NaiveDate::from_ymd_opt(2026, 2, 28).unwrap()
        );
    }

    fn posting_input(payload: serde_json::Value) -> PostingInput {
        serde_json::from_value(payload).expect("posting payload")
    }

    fn base_payload() -> serde_json::Value {
        json!({
            "type": "payable",
            "title": "Aluguel",
            "due_date": "2026-01-31",
            "amount": 1000,
            "beneficiary": "Imobiliaria",
        })
    }

    #[test]
    fn flat_recurrence_fields_generate_installments() {
        // Payload sent by the posting sheet: flat flags and a string count.
        let mut payload = base_payload();
        let object = payload.as_object_mut().unwrap();
        object.insert("is_recurrent".into(), json!(true));
        object.insert("recurrence_count".into(), json!("6"));
        object.insert("recurrence_period".into(), json!("weekly"));
        let plan = posting_input(payload).recurrence_plan().unwrap();
        assert_eq!(plan.count, 6);
        assert_eq!(plan.period, "weekly");
        assert_eq!(
            recurrence_date(
                NaiveDate::from_ymd_opt(2026, 1, 31).unwrap(),
                2,
                Some("weekly")
            ),
            NaiveDate::from_ymd_opt(2026, 2, 14).unwrap()
        );
    }

    #[test]
    fn nested_recurrence_accepts_frequency_alias() {
        let mut payload = base_payload();
        payload.as_object_mut().unwrap().insert(
            "recurrence".into(),
            json!({"frequency": "yearly", "count": 3}),
        );
        let plan = posting_input(payload).recurrence_plan().unwrap();
        assert_eq!(plan.count, 3);
        assert_eq!(plan.period, "yearly");
    }

    #[test]
    fn disabled_flat_recurrence_keeps_single_posting() {
        let mut payload = base_payload();
        let object = payload.as_object_mut().unwrap();
        object.insert("is_recurring".into(), json!(false));
        object.insert("recurrence_count".into(), json!(12));
        assert!(posting_input(payload).recurrence_plan().is_none());
    }

    #[test]
    fn recurrence_count_out_of_range_is_rejected() {
        let mut payload = base_payload();
        payload
            .as_object_mut()
            .unwrap()
            .insert("recurrence".into(), json!({"count": 61}));
        let input = posting_input(payload);
        assert!(validate_posting(&input).is_err());
    }

    #[tokio::test]
    async fn unauthenticated_category_request_is_rejected_before_database_access() {
        use tower::ServiceExt;
        let db = sqlx::postgres::PgPoolOptions::new()
            .connect_lazy("postgres://pareto:pareto@127.0.0.1:1/unused")
            .expect("lazy pool configuration");
        let state = Arc::new(AppState {
            db,
            jwks_url: "http://127.0.0.1:1/jwks".into(),
            issuer: "https://issuer.invalid".into(),
            client: reqwest::Client::new(),
        });
        let response = router()
            .with_state(state)
            .oneshot(
                axum::http::Request::builder()
                    .uri("/api/v1/finance/categories")
                    .body(axum::body::Body::empty())
                    .expect("request"),
            )
            .await
            .expect("response");
        assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
    }
}
