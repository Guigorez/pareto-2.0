//! Testable core for the procurement label export.
//!
//! The HTTP endpoint returns the JSON rows and counters consumed by the
//! frontend. ERP enrichment stays behind an injectable source seam.

use axum::{
    extract::{DefaultBodyLimit, Multipart, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::post,
    Json, Router,
};
use serde_json::json;
use std::{
    collections::{BTreeSet, HashSet},
    sync::Arc,
};

use async_trait::async_trait;
use chrono::{NaiveDateTime, Utc};
use rust_decimal::Decimal;
#[cfg(test)]
use rust_xlsxwriter::Workbook;
use serde::{Deserialize, Serialize};
use sqlx::{PgPool, Row};
use tiberius::{AuthMethod, Config, EncryptionLevel, Query};
use tokio_util::compat::TokioAsyncWriteCompatExt;

use crate::AppState;

const MAX_UPLOAD_BYTES: usize = 25 * 1024 * 1024;
/// BIFF (legacy) workbooks are OLE2 compound files. Shopee sometimes serves
/// them under an `.xlsx` name, so the signature matters as much as the suffix.
const OLE2_SIGNATURE: [u8; 8] = [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1];
const LEGACY_XLS_ERROR: &str =
    "Formato .xls legado (BIFF) não é suportado. Salve a planilha como .xlsx ou CSV e envie novamente.";

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new().route(
        "/api/v1/purchase/etiquetas/exportar",
        post(export_labels).layer(DefaultBodyLimit::max(MAX_UPLOAD_BYTES)),
    )
}

fn bad(message: &str) -> Response {
    (StatusCode::BAD_REQUEST, Json(json!({"detail": message}))).into_response()
}

fn internal(context: &str, error: impl std::fmt::Display) -> Response {
    tracing::error!(context, error = %error, "labels export failed");
    (
        StatusCode::INTERNAL_SERVER_ERROR,
        Json(json!({"detail": "internal server error"})),
    )
        .into_response()
}

fn erp_unavailable() -> Response {
    (
        StatusCode::SERVICE_UNAVAILABLE,
        Json(json!({
            "detail": "ERP não configurado para a empresa selecionada.",
            "status": "unavailable"
        })),
    )
        .into_response()
}

fn forbidden() -> Response {
    (
        StatusCode::FORBIDDEN,
        Json(json!({"detail": "permission denied"})),
    )
        .into_response()
}

/// Capability resolution for the label export mirrors the Python
/// `capability_guard` contract against the current Better Auth schema: the
/// `"user"` table has no `role` column, so authority comes from explicit
/// superuser identity and active company-scoped grants only.
const LABEL_CAPABILITY_QUERY: &str = r#"
    SELECT
      EXISTS (
        SELECT 1
        FROM user_access_role_assignments ura
        JOIN access_roles ar
          ON ar.id=ura.role_id AND ar.company_id=ura.company_id AND ar.is_active
        JOIN access_role_capabilities arc ON arc.role_id=ar.id
        JOIN access_capabilities ac ON ac.id=arc.capability_id AND ac.key=$3
        WHERE ura.company_id=$1 AND ura.user_id=$2 AND ura.is_active
          AND (ura.starts_at IS NULL OR ura.starts_at<=now())
          AND (ura.ends_at IS NULL OR ura.ends_at>now())
          AND ar.default_scope IN ('company','global')
      )
      OR EXISTS (
        SELECT 1
        FROM user_responsibility_assignments ura
        JOIN operational_responsibilities r
          ON r.id=ura.responsibility_id AND r.company_id=ura.company_id AND r.is_active
        JOIN responsibility_capabilities rc ON rc.responsibility_id=r.id
        JOIN access_capabilities ac ON ac.id=rc.capability_id AND ac.key=$3
        WHERE ura.company_id=$1 AND ura.user_id=$2 AND ura.is_active
          AND (ura.starts_at IS NULL OR ura.starts_at<=now())
          AND (ura.ends_at IS NULL OR ura.ends_at>now())
          AND (r.default_scope IN ('company','global')
            OR (r.default_scope='team' AND r.team_id IS NOT NULL))
          AND NOT EXISTS (
            SELECT 1 FROM coverage_plans cp
            JOIN coverage_assignments ca ON ca.coverage_plan_id=cp.id
            WHERE cp.company_id=$1 AND cp.absent_user_id=$2 AND cp.status='active'
              AND ca.mode='replace' AND ca.responsibility_id=r.id
              AND cp.starts_at<=now() AND cp.ends_at>now()
          )
      )
      OR EXISTS (
        SELECT 1
        FROM coverage_plans cp
        JOIN coverage_assignments ca ON ca.coverage_plan_id=cp.id
        JOIN operational_responsibilities r
          ON r.id=ca.responsibility_id AND r.company_id=cp.company_id AND r.is_active
        JOIN responsibility_capabilities rc ON rc.responsibility_id=r.id
        JOIN access_capabilities ac ON ac.id=rc.capability_id AND ac.key=$3
        WHERE cp.company_id=$1 AND ca.target_user_id=$2 AND cp.status='active'
          AND cp.starts_at<=now() AND cp.ends_at>now()
          AND NOT (
            ca.mode='read_only'
            AND ac.action NOT IN ('view','view_own','view_team','view_company')
          )
          AND (r.default_scope IN ('company','global')
            OR (r.default_scope='team' AND r.team_id IS NOT NULL))
      ) AS allowed
"#;

async fn require_labels_export_capability(
    pool: &PgPool,
    company_id: i64,
    clerk_sub: &str,
) -> Result<(), Response> {
    let user = sqlx::query(
        r#"SELECT u.id::text AS user_id, u.email AS email
           FROM "account" a JOIN "user" u ON u.id=a."userId"
           WHERE a."providerId"='clerk' AND a."accountId"=$1
           LIMIT 1"#,
    )
    .bind(clerk_sub)
    .fetch_optional(pool)
    .await
    .map_err(|err| internal("label_capability", err))?;
    let Some(user) = user else {
        return Err(forbidden());
    };
    let email: Option<String> = user
        .try_get("email")
        .map_err(|err| internal("label_capability", err))?;
    if crate::is_explicit_superuser_email(email.as_deref()) {
        return Ok(());
    }
    let user_id: String = user
        .try_get("user_id")
        .map_err(|err| internal("label_capability", err))?;
    let allowed = sqlx::query_scalar::<_, bool>(LABEL_CAPABILITY_QUERY)
        .bind(company_id)
        .bind(&user_id)
        .bind("procurement.labels_export")
        .fetch_one(pool)
        .await
        .map_err(|err| internal("label_capability", err))?;
    if allowed {
        Ok(())
    } else {
        Err(forbidden())
    }
}

async fn export_labels(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    mut multipart: Multipart,
) -> Response {
    let subject = match crate::authenticate(&headers, &state).await {
        Ok(subject) => subject,
        Err(error) => return error.into_response(),
    };
    let company_id = match crate::authorized_company(&headers, &state).await {
        Ok(company) => company,
        Err(error) => return error.into_response(),
    };
    if let Err(error) = require_labels_export_capability(&state.db, company_id, &subject).await {
        return error;
    }

    let mut filename = None;
    let mut bytes = Vec::new();
    while let Some(mut field) = match multipart.next_field().await {
        Ok(field) => field,
        Err(_) => return bad("multipart invalido"),
    } {
        if field.name() != Some("file") {
            continue;
        }
        filename = field.file_name().map(str::to_owned);
        loop {
            match field.chunk().await {
                Ok(Some(chunk)) => {
                    if bytes.len().saturating_add(chunk.len()) > MAX_UPLOAD_BYTES {
                        return (
                            StatusCode::PAYLOAD_TOO_LARGE,
                            Json(json!({"detail":"arquivo excede o limite de 25 MiB"})),
                        )
                            .into_response();
                    }
                    bytes.extend_from_slice(&chunk);
                }
                Ok(None) => break,
                Err(_) => return bad("upload invalido"),
            }
        }
        break;
    }
    let Some(filename) = filename.filter(|value| !value.trim().is_empty()) else {
        return bad("campo file obrigatório");
    };
    if is_legacy_xls(&filename, &bytes) {
        return bad(LEGACY_XLS_ERROR);
    }
    let upload = match parse_upload(&filename, &bytes) {
        Ok(upload) => upload,
        Err(error) => return bad(&error),
    };

    let company_row = sqlx::query("SELECT name FROM companies WHERE id=$1 AND is_active=TRUE")
        .bind(company_id)
        .fetch_optional(&state.db)
        .await;
    let company_name = match company_row {
        Ok(Some(row)) => row.try_get::<String, _>("name").unwrap_or_default(),
        Ok(None) => {
            return internal(
                "company_lookup",
                format!("active company {company_id} not found"),
            )
        }
        Err(err) => return internal("company_lookup", err),
    };

    #[cfg(feature = "labels-export-http-fixture")]
    let source: Box<dyn LabelOrderSource> = match std::env::var("PARETO_LABELS_FIXTURE_ERP_JSON") {
        Ok(json) => match serde_json::from_str::<Vec<LabelErpRow>>(&json) {
            Ok(rows) => Box::new(FixtureLabelOrderSource {
                rows,
                fail: std::env::var("PARETO_LABELS_FIXTURE_ERP_ERROR").is_ok(),
            }),
            Err(err) => return internal("fixture_erp_json", err),
        },
        Err(_) => match label_erp_credentials(&state.db, company_id).await {
            Ok(Some(credentials)) => Box::new(SqlServerLabelOrderSource::new(credentials)),
            Ok(None) => {
                tracing::warn!(
                    company_id,
                    "labels export requested without ERP credentials"
                );
                return erp_unavailable();
            }
            Err(error) => return error,
        },
    };
    #[cfg(not(feature = "labels-export-http-fixture"))]
    let source: Box<dyn LabelOrderSource> =
        match label_erp_credentials(&state.db, company_id).await {
            Ok(Some(credentials)) => Box::new(SqlServerLabelOrderSource::new(credentials)),
            Ok(None) => {
                tracing::warn!(
                    company_id,
                    "labels export requested without ERP credentials"
                );
                return erp_unavailable();
            }
            Err(error) => return error,
        };

    let (records, missing_ids) = match enrich(&upload, source.as_ref(), &company_name).await {
        Ok(result) => result,
        Err(err) => return internal("erp_enrich", err),
    };
    let mut history_labels = records
        .iter()
        .map(|record| record.order_id.clone())
        .collect::<Vec<_>>();
    history_labels.extend(upload.order_ids.iter().cloned());
    let recycled_ids = match persist_history(&state.db, company_id, &history_labels).await {
        Ok(ids) => ids,
        Err(err) => return internal("persist_history", err),
    };
    let total_uploaded = upload
        .rows
        .iter()
        .filter(|row| row.order_id.is_some())
        .count();
    Json(json!({
        "total_uploaded": total_uploaded,
        "total_records": records.len(),
        "missing_ids": missing_ids,
        "duplicate_ids": upload.duplicate_ids,
        "recycled_ids": recycled_ids,
        "records": records,
    }))
    .into_response()
}

#[cfg(feature = "labels-export-http-fixture")]
struct FixtureLabelOrderSource {
    rows: Vec<LabelErpRow>,
    fail: bool,
}

#[cfg(feature = "labels-export-http-fixture")]
#[async_trait]
impl LabelOrderSource for FixtureLabelOrderSource {
    async fn lookup(&self, search_terms: &[String]) -> Result<Vec<LabelErpRow>, String> {
        if self.fail {
            Err("synthetic ERP unavailable".into())
        } else {
            let terms: HashSet<&str> = search_terms.iter().map(String::as_str).collect();
            Ok(self
                .rows
                .iter()
                .filter(|row| {
                    terms.contains(row.order_id.trim()) || terms.contains(row.tracking_id.trim())
                })
                .cloned()
                .collect())
        }
    }
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub(crate) struct LabelErpRow {
    pub(crate) order_id: String,
    pub(crate) number: String,
    pub(crate) origin: String,
    pub(crate) date: Option<String>,
    pub(crate) customer: String,
    pub(crate) marketplace_shipping: String,
    pub(crate) has_labels: i32,
    pub(crate) invoice_issued_hour: Option<u32>,
    pub(crate) logistics: Option<i32>,
    pub(crate) tracking_id: String,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub(crate) struct LabelRecord {
    #[serde(rename = "SEUPEDIDO")]
    pub(crate) order_id: String,
    #[serde(rename = "Número")]
    pub(crate) number: String,
    #[serde(rename = "Origem")]
    pub(crate) origin: String,
    #[serde(rename = "Data")]
    pub(crate) date: Option<String>,
    #[serde(rename = "Nome Cliente")]
    pub(crate) customer: String,
    #[serde(rename = "Mktp Envio")]
    pub(crate) marketplace_shipping: String,
    #[serde(rename = "has_etiquetas_log")]
    pub(crate) has_labels: i32,
    #[serde(rename = "LOGISTICA")]
    pub(crate) logistics: i32,
    #[serde(rename = "Bloco")]
    pub(crate) block: String,
    #[serde(rename = "Empresa")]
    pub(crate) company: String,
}

#[async_trait]
pub(crate) trait LabelOrderSource: Send + Sync {
    async fn lookup(&self, search_terms: &[String]) -> Result<Vec<LabelErpRow>, String>;
}

/// Reads the selected company's ERP only. The legacy Python handler can retry
/// TikTok/Novoon lookups against Novoon when the active company's query is
/// empty; this adapter deliberately has no cross-company fallback.
pub(crate) struct SqlServerLabelOrderSource {
    credentials: LabelErpCredentials,
}

impl SqlServerLabelOrderSource {
    pub(crate) fn new(credentials: LabelErpCredentials) -> Self {
        Self { credentials }
    }
}

/// Company-scoped ERP credentials for the label export path.
///
/// Kept private to this module so the label export mirrors the Python
/// `pymssql` connection behavior without widening the inventory-sync surface.
#[derive(Clone)]
pub(crate) struct LabelErpCredentials {
    server: String,
    database: String,
    user: String,
    password: String,
}

fn split_erp_server(server: &str) -> Result<(String, u16), String> {
    let trimmed = server.trim();
    if trimmed.is_empty() {
        return Err("ERP server is not configured".into());
    }
    if let Some((host, port)) = trimmed
        .rsplit_once(',')
        .or_else(|| trimmed.rsplit_once(':'))
    {
        if let Ok(port) = port.trim().parse::<u16>() {
            let host = host.trim().trim_matches(['[', ']']);
            if !host.is_empty() {
                return Ok((host.to_string(), port));
            }
        }
    }
    Ok((trimmed.to_string(), 1433))
}

fn label_erp_config(credentials: &LabelErpCredentials) -> Result<Config, String> {
    let mut config = Config::new();
    let (host, port) = split_erp_server(&credentials.server)?;
    config.host(&host);
    config.port(port);
    config.database(&credentials.database);
    config.authentication(AuthMethod::sql_server(
        &credentials.user,
        &credentials.password,
    ));
    // Match the Python ERP gateway (`pymssql`/FreeTDS): encrypt the login
    // packet, then keep the connection unencrypted when the server does not
    // require full-session TLS. The legacy ERP server presents a self-signed
    // fallback certificate (`SSL_Self_Signed_Fallback`) without a trusted
    // chain, so validating it against the system roots breaks every login.
    config.encryption(EncryptionLevel::Off);
    config.trust_cert();
    Ok(config)
}

impl LabelErpCredentials {
    async fn client(
        &self,
    ) -> Result<tiberius::Client<tokio_util::compat::Compat<tokio::net::TcpStream>>, String> {
        let config = label_erp_config(self)?;
        let addr = config.get_addr();
        let connect_fut = async {
            let socket = tokio::net::TcpStream::connect(addr)
                .await
                .map_err(|err| format!("ERP connection failed: {err}"))?;
            socket
                .set_nodelay(true)
                .map_err(|err| format!("ERP connection setup failed: {err}"))?;
            tiberius::Client::connect(config, socket.compat_write())
                .await
                .map_err(|err| format!("ERP login failed: {err}"))
        };
        tokio::time::timeout(std::time::Duration::from_secs(15), connect_fut)
            .await
            .map_err(|_| "ERP connection timed out".to_string())?
    }
}

/// Load only the selected company's active ERP configuration. No context or
/// default-company fallback is allowed on this API path.
async fn label_erp_credentials(
    pool: &PgPool,
    company_id: i64,
) -> Result<Option<LabelErpCredentials>, Response> {
    let row = sqlx::query(
        "SELECT erp_server, erp_database, erp_user, erp_password FROM companies WHERE id=$1 AND is_active=TRUE",
    )
    .bind(company_id)
    .fetch_optional(pool)
    .await
    .map_err(|err| internal("label_erp_credentials", err))?;
    let Some(row) = row else { return Ok(None) };
    let server: Option<String> = row
        .try_get("erp_server")
        .map_err(|err| internal("label_erp_credentials", err))?;
    let database: Option<String> = row
        .try_get("erp_database")
        .map_err(|err| internal("label_erp_credentials", err))?;
    let user: Option<String> = row
        .try_get("erp_user")
        .map_err(|err| internal("label_erp_credentials", err))?;
    let password: Option<String> = row
        .try_get("erp_password")
        .map_err(|err| internal("label_erp_credentials", err))?;
    match (server, database, user, password) {
        (Some(server), Some(database), Some(user), Some(password))
            if !server.trim().is_empty() && !database.trim().is_empty() && !user.is_empty() =>
        {
            Ok(Some(LabelErpCredentials {
                server,
                database,
                user,
                password,
            }))
        }
        _ => Ok(None),
    }
}

const ERP_QUERY_BATCH_SIZE: usize = 500;

fn label_lookup_query(term_count: usize) -> String {
    let parameters = (1..=term_count)
        .map(|index| format!("@P{index}"))
        .collect::<Vec<_>>()
        .join(",");
    format!(
        r#"
        SELECT
            COALESCE(NULLIF(LTRIM(RTRIM(CAST(p.SEUPEDIDO AS NVARCHAR(100)))), ''),
                     LTRIM(RTRIM(CAST(p.INTEGRACAO AS NVARCHAR(100))))) AS order_id,
            LTRIM(RTRIM(CAST(p.PEDIDO AS VARCHAR(100)))) AS number,
            ISNULL(CAST(e.ORIGEM_NOME AS NVARCHAR(100)), CAST(p.ORIGEM AS NVARCHAR(100))) AS origin,
            CONVERT(VARCHAR(10), p.DATA, 103) AS order_date,
            CAST(c.NOME AS NVARCHAR(255)) AS customer,
            CAST(p.POSICAO_API AS NVARCHAR(100)) AS marketplace_shipping,
            ISNULL(TRY_CAST(p.POSICAO_ETQ AS INT), 0) AS has_labels,
            DATEPART(HOUR, TRY_CAST(nf.NF_DT_EMISSAO AS DATETIME)) AS invoice_issued_hour,
            TRY_CAST(nf.LOGISTICA AS INT) AS logistics,
            LTRIM(RTRIM(CAST(p.COD_RASTREAMENTO AS NVARCHAR(100)))) AS tracking_id
        FROM PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
        LEFT JOIN GESTOR_CLIENTE c WITH (NOLOCK) ON p.COD_CLIENTE = c.COD_CLIENTE
        LEFT JOIN ECOM_ORIGEM e WITH (NOLOCK) ON p.ORIGEM = e.ORIGEM_ID
        LEFT JOIN NOTA_FISCAL nf WITH (NOLOCK) ON p.NF_ID = nf.NF_ID
        WHERE LTRIM(RTRIM(CAST(p.SEUPEDIDO AS NVARCHAR(100)))) IN ({parameters})
           OR LTRIM(RTRIM(CAST(p.INTEGRACAO AS NVARCHAR(100)))) IN ({parameters})
           OR LTRIM(RTRIM(CAST(p.COD_RASTREAMENTO AS NVARCHAR(100)))) IN ({parameters})
        "#
    )
}

#[async_trait]
impl LabelOrderSource for SqlServerLabelOrderSource {
    async fn lookup(&self, search_terms: &[String]) -> Result<Vec<LabelErpRow>, String> {
        if search_terms.is_empty() {
            return Ok(Vec::new());
        }
        let mut client = self.credentials.client().await?;
        let mut rows = Vec::new();
        for batch in search_terms.chunks(ERP_QUERY_BATCH_SIZE) {
            if batch.is_empty() {
                continue;
            }
            let query_text = label_lookup_query(batch.len());
            let mut query = Query::new(query_text);
            for term in batch {
                query.bind(term.as_str());
            }
            let result = tokio::time::timeout(std::time::Duration::from_secs(60), async {
                query
                    .query(&mut client)
                    .await
                    .map_err(|err| format!("ERP label lookup failed: {err}"))?
                    .into_first_result()
                    .await
                    .map_err(|err| format!("ERP label result failed: {err}"))
            })
            .await
            .map_err(|_| "ERP label lookup timed out".to_owned())??;
            for row in result {
                let text = |column: &str| -> Result<String, String> {
                    let value: Option<&str> = row
                        .try_get(column)
                        .map_err(|err| format!("ERP label row invalid ({column}): {err}"))?;
                    Ok(value.unwrap_or_default().trim().to_owned())
                };
                let optional_text = |column: &str| -> Result<Option<String>, String> {
                    let value = text(column)?;
                    Ok((!value.is_empty()).then_some(value))
                };
                let issued_hour: Option<i32> = row
                    .try_get("invoice_issued_hour")
                    .map_err(|err| format!("ERP label row invalid (invoice_issued_hour): {err}"))?;
                let logistics: Option<i32> = row
                    .try_get("logistics")
                    .map_err(|err| format!("ERP label row invalid (logistics): {err}"))?;
                let has_labels: Option<i32> = row
                    .try_get("has_labels")
                    .map_err(|err| format!("ERP label row invalid (has_labels): {err}"))?;
                rows.push(LabelErpRow {
                    order_id: text("order_id")?,
                    number: text("number")?,
                    origin: text("origin")?,
                    date: optional_text("order_date")?,
                    customer: text("customer")?,
                    marketplace_shipping: text("marketplace_shipping")?,
                    has_labels: has_labels.unwrap_or_default(),
                    invoice_issued_hour: issued_hour.map(|hour| hour as u32),
                    logistics,
                    tracking_id: text("tracking_id")?,
                });
            }
        }
        Ok(rows)
    }
}

#[derive(Clone, Debug, PartialEq)]
pub(crate) struct ParsedLabelUpload {
    pub(crate) marketplace: String,
    pub(crate) order_ids: Vec<String>,
    pub(crate) duplicate_ids: Vec<String>,
    pub(crate) search_terms: Vec<String>,
    rows: Vec<LabelUploadIdentifiers>,
}

#[derive(Clone, Debug, Default, PartialEq)]
struct LabelUploadIdentifiers {
    order_id: Option<String>,
    tracking_id: Option<String>,
}

pub(crate) fn parse_upload(filename: &str, bytes: &[u8]) -> Result<ParsedLabelUpload, String> {
    let rows = crate::domains::finance::read_tabular_rows(filename, bytes)?;
    let (marketplace, header_row) = detect_label_layout(filename, &rows)?;
    let headers = rows[header_row]
        .iter()
        .map(|value| normalize_header(value))
        .collect::<Vec<_>>();
    let order_column = find_column(&headers, ORDER_ID_ALIASES);
    let tracking_column = find_column(&headers, TRACKING_ID_ALIASES);
    let mut line_identifiers = Vec::new();
    let mut seen = HashSet::new();
    let mut order_ids = Vec::new();
    let mut duplicate_ids = Vec::new();
    let mut all_identifiers = Vec::new();
    for values in rows.iter().skip(header_row + 1) {
        if label_row_is_filtered(&marketplace, &headers, values) {
            continue;
        }
        let order_id = order_column
            .and_then(|column| values.get(column))
            .map(|raw| normalize_identifier(raw, true))
            .filter(|value| !is_ignored_id(value));
        let tracking_id = tracking_column
            .and_then(|column| values.get(column))
            .map(|raw| normalize_identifier(raw, false))
            .filter(|value| !is_ignored_tracking_id(value));
        if let Some(value) = &order_id {
            if seen.insert(value.clone()) {
                order_ids.push(value.clone());
            } else if !duplicate_ids.contains(value) {
                duplicate_ids.push(value.clone());
            }
        }
        all_identifiers.extend(order_id.iter().cloned());
        all_identifiers.extend(tracking_id.iter().cloned());
        line_identifiers.push(LabelUploadIdentifiers {
            order_id,
            tracking_id,
        });
    }
    let search_terms = search_terms(&all_identifiers);
    if search_terms.is_empty() {
        return Err("Nenhum ID de pedido ou código de rastreamento encontrado na planilha.".into());
    }
    Ok(ParsedLabelUpload {
        marketplace,
        order_ids,
        duplicate_ids,
        search_terms,
        rows: line_identifiers,
    })
}

fn cell_for<'a>(headers: &[String], values: &'a [String], aliases: &[&str]) -> Option<&'a str> {
    find_column(headers, aliases)
        .and_then(|column| values.get(column))
        .map(String::as_str)
}

fn contains_any(value: &str, terms: &[&str]) -> bool {
    let value = value.to_ascii_lowercase();
    terms.iter().any(|term| value.contains(term))
}

fn label_row_is_filtered(marketplace: &str, headers: &[String], values: &[String]) -> bool {
    let status = cell_for(
        headers,
        values,
        &["Status do pedido", "Order Status", "Estado", "Status"],
    )
    .unwrap_or_default();
    let cancellation = cell_for(
        headers,
        values,
        &["Cancelation/Return Type", "Cancellation/Return Type"],
    )
    .unwrap_or_default();
    if contains_any(
        status,
        &["cancel", "refund", "return", "devolv", "reembols"],
    ) || contains_any(
        cancellation,
        &["cancel", "refund", "return", "devolv", "reembols"],
    ) {
        return true;
    }
    if marketplace == "shopee" {
        let refund = cell_for(
            headers,
            values,
            &[
                "Status da Devolução / Reembolso",
                "Return / Refund Status",
                "Return/Refund Status",
            ],
        )
        .unwrap_or_default()
        .trim()
        .to_lowercase();
        if !refund.is_empty()
            && !["nan", "none", "-", "não", "nao", "no"].contains(&refund.as_str())
            && !contains_any(
                &refund,
                &["cancel", "recus", "rejeit", "reject", "declin", "sem devol"],
            )
        {
            return true;
        }
    }
    if marketplace == "mercado_livre" {
        let finance_aliases: [&[&str]; 5] = [
            &["Receita por produtos (BRL)"],
            &["Tarifa de venda e impostos (BRL)"],
            &["Receita por envio (BRL)"],
            &["Tarifas de envio (BRL)"],
            &["Total (BRL)"],
        ];
        let present = finance_aliases.iter().any(|aliases| {
            cell_for(headers, values, aliases).is_some_and(|value| {
                !["", "nan", "none", "<na>", "-"]
                    .contains(&value.trim().to_ascii_lowercase().as_str())
            })
        });
        if !present {
            return true;
        }
    }
    false
}

const ORDER_ID_ALIASES: &[&str] = &[
    "Id do Pedido Unificado",
    "order_id",
    "Order ID",
    "ID do pedido",
    "Order Id",
    "Número do Pedido",
    "Numero do Pedido",
    "N.º de venda",
    "N.o de venda",
    "Número da venda",
    "Numero da venda",
];

const TRACKING_ID_ALIASES: &[&str] = &[
    "Tracking ID",
    "tracking_id",
    "Tracking Id",
    "Rastreio",
    "Código de rastreamento",
    "Codigo de rastreamento",
    "Número de rastreamento",
    "Numero de rastreamento",
    "Tracking number",
    "Package ID",
    "package_id",
];

fn normalize_header(value: &str) -> String {
    value.trim().trim_start_matches('\u{feff}').to_lowercase()
}

fn find_column(headers: &[String], aliases: &[&str]) -> Option<usize> {
    aliases.iter().find_map(|alias| {
        let normalized = normalize_header(alias);
        headers.iter().position(|header| header == &normalized)
    })
}

fn detect_label_layout(filename: &str, rows: &[Vec<String>]) -> Result<(String, usize), String> {
    let header_index = |predicate: &dyn Fn(&[String]) -> bool| {
        rows.iter().take(20).position(|row| {
            let headers = row
                .iter()
                .map(|value| normalize_header(value))
                .collect::<Vec<_>>();
            predicate(&headers)
        })
    };
    let all_text = rows
        .iter()
        .flatten()
        .map(|value| value.to_ascii_lowercase())
        .collect::<Vec<_>>()
        .join(" ");
    let filename_lower = filename.to_ascii_lowercase();
    let tiktok_marker = filename_lower.contains("tiktok")
        || [
            "creator handle",
            "tiktok",
            "package id",
            "delivery option",
            "buyer username",
            "warehouse name",
            "platform unique order id",
            "saldo do tiktok shop",
            "a ser enviado",
            "aguardando coleta",
        ]
        .iter()
        .any(|marker| all_text.contains(marker));
    if tiktok_marker {
        let header = header_index(&|headers| {
            find_column(
                headers,
                &[
                    "Order ID",
                    "ID do pedido",
                    "Order Id",
                    "order_id",
                    "Id do Pedido Unificado",
                ],
            )
            .is_some()
        });
        if let Some(index) = header {
            return Ok(("tiktok".into(), index));
        }
    }

    let shopee = header_index(&|headers| {
        find_column(headers, &["ID do pedido", "Order ID"]).is_some()
            && find_column(
                headers,
                &[
                    "Opção de envio",
                    "Shipping Option",
                    "Status do pedido",
                    "Order Status",
                ],
            )
            .is_some()
    });
    if let Some(index) = shopee {
        return Ok(("shopee".into(), index));
    }

    let mercado_livre = header_index(&|headers| {
        find_column(headers, &["Data de venda", "Data da venda"]).is_some()
            && find_column(headers, &["Receita por produtos (BRL)"]).is_some()
            && find_column(
                headers,
                &[
                    "Número da venda",
                    "Numero da venda",
                    "N.º de venda",
                    "N.o de venda",
                ],
            )
            .is_some()
    });
    if let Some(index) = mercado_livre {
        return Ok(("mercado_livre".into(), index));
    }
    Err(
        "Cabeçalho não corresponde aos layouts de etiquetas Shopee, Mercado Livre ou TikTok."
            .into(),
    )
}

fn is_legacy_xls(filename: &str, bytes: &[u8]) -> bool {
    let extension = filename.rsplit('.').next().unwrap_or_default().trim();
    extension.eq_ignore_ascii_case("xls") || bytes.starts_with(&OLE2_SIGNATURE)
}

fn normalize_identifier(raw: &str, order_id: bool) -> String {
    let trimmed = raw
        .trim_matches(|c: char| c.is_whitespace() || c == '\u{feff}' || c == '\u{00a0}')
        .trim();
    // Spreadsheet numeric cells may arrive as `123.0`; strip only that artifact
    // so identifiers keep their leading zeros as text.
    let trimmed = strip_integral_decimal(trimmed);
    if order_id {
        strip_lu_prefix(&trimmed)
    } else {
        trimmed
    }
}

fn strip_integral_decimal(value: &str) -> String {
    if let Some(digits) = value.strip_suffix(".0") {
        if !digits.is_empty() && digits.bytes().all(|byte| byte.is_ascii_digit()) {
            return digits.to_owned();
        }
    }
    value.to_owned()
}

fn strip_lu_prefix(value: &str) -> String {
    if value.len() >= 3 && value[..3].eq_ignore_ascii_case("LU-") {
        value[3..].trim().to_owned()
    } else {
        value.to_owned()
    }
}

fn is_ignored_id(value: &str) -> bool {
    value.is_empty()
        || value == "-"
        || value.eq_ignore_ascii_case("nan")
        || value.to_ascii_lowercase().starts_with("platform unique")
}

fn is_ignored_tracking_id(value: &str) -> bool {
    is_ignored_id(value) || value.to_ascii_lowercase().starts_with("the order's")
}

fn search_terms(order_ids: &[String]) -> Vec<String> {
    let mut terms = BTreeSet::new();
    for id in order_ids {
        terms.insert(id.clone());
        if id.to_ascii_lowercase().contains("e+") {
            if let Ok(number) = id.parse::<f64>() {
                if number.is_finite() {
                    terms.insert(format!("{number:.0}"));
                }
            }
        }
    }
    terms.into_iter().collect()
}

fn identifiers_match(row: &LabelUploadIdentifiers, found: &HashSet<String>) -> bool {
    [&row.order_id, &row.tracking_id]
        .into_iter()
        .flatten()
        .any(|id| {
            found.contains(id)
                || scientific_expansion(id).is_some_and(|expanded| found.contains(&expanded))
        })
}

fn scientific_expansion(value: &str) -> Option<String> {
    if !value.to_ascii_lowercase().contains('e') {
        return None;
    }
    Some(
        Decimal::from_scientific(value)
            .ok()?
            .round_dp(0)
            .to_string(),
    )
}

pub(crate) async fn enrich(
    upload: &ParsedLabelUpload,
    source: &dyn LabelOrderSource,
    company_name: &str,
) -> Result<(Vec<LabelRecord>, Vec<String>), String> {
    let rows = source.lookup(&upload.search_terms).await?;
    let mut found = HashSet::new();
    let mut records = Vec::new();
    let mut seen_records = HashSet::new();
    for row in rows {
        if row
            .marketplace_shipping
            .trim()
            .eq_ignore_ascii_case("CANCELADO")
            || row.logistics != Some(201)
        {
            continue;
        }
        let order_id = row.order_id.trim().to_owned();
        let tracking_id = row.tracking_id.trim().to_owned();
        // A single ERP order may match an order id in one parameter batch and
        // its tracking id in another. Keep one record while still counting the
        // upload lines independently below.
        let identity = (
            order_id.clone(),
            row.number.trim().to_owned(),
            tracking_id.clone(),
        );
        if !seen_records.insert(identity) {
            continue;
        }
        if !order_id.is_empty() {
            found.insert(order_id.clone());
            if let Some(expanded) = scientific_expansion(&order_id) {
                found.insert(expanded);
            }
        }
        if !tracking_id.is_empty() {
            found.insert(tracking_id.clone());
            if let Some(expanded) = scientific_expansion(&tracking_id) {
                found.insert(expanded);
            }
        }
        let origin = row.origin;
        // The endpoint only searches the authorized company's ERP database.
        // Report that active company instead of inferring a different tenant
        // from marketplace/origin text.
        let company = company_name.to_owned();
        records.push(LabelRecord {
            order_id,
            number: row.number,
            origin,
            date: row.date,
            customer: row.customer,
            marketplace_shipping: row.marketplace_shipping,
            has_labels: row.has_labels,
            logistics: 201,
            block: match row.invoice_issued_hour {
                Some(hour) if hour < 13 => "Manhã".to_owned(),
                Some(_) => "Tarde".to_owned(),
                None => "Sem NF".to_owned(),
            },
            company,
        });
    }
    let mut missing = Vec::new();
    for row in &upload.rows {
        if !identifiers_match(row, &found) {
            if let Some(order_id) = &row.order_id {
                if !missing.contains(order_id) {
                    missing.push(order_id.clone());
                }
            }
        }
    }
    Ok((records, missing))
}

const HISTORY_CLEANUP_SQL: &str = "DELETE FROM purchase_generated_labels WHERE company_id=$1::integer AND generated_date < ($2::timestamp - INTERVAL '20 days')";
const HISTORY_READ_SQL: &str = "SELECT id::bigint AS id, order_id::text AS order_id, generated_date::timestamp AS generated_date FROM purchase_generated_labels WHERE company_id=$1::integer AND order_id = ANY($2::text[]) ORDER BY generated_date DESC, id DESC FOR UPDATE";
#[allow(dead_code)]
const HISTORY_UPDATE_SQL: &str =
    "UPDATE purchase_generated_labels SET generated_date=$3::timestamp WHERE id=$1::bigint AND company_id=$2::integer";
#[allow(dead_code)]
const HISTORY_INSERT_SQL: &str = "INSERT INTO purchase_generated_labels(company_id,order_id,generated_date) VALUES($1::integer,$2::text,$3::timestamp)";

/// Persist label recycling history using the existing SQLModel table shape.
/// The caller passes SEUPEDIDO values and upload order IDs, matching the
/// Python contract. A tenant advisory lock serializes check/insert without
/// requiring a new uniqueness constraint on the legacy table.
pub(crate) async fn persist_history(
    pool: &PgPool,
    company_id: i64,
    labels: &[String],
) -> Result<Vec<String>, String> {
    let company_id = i32::try_from(company_id).map_err(|_| "label history company id invalid")?;
    let mut labels = labels
        .iter()
        .map(|label| label.trim().to_owned())
        .filter(|label| !label.is_empty())
        .collect::<Vec<_>>();
    labels.sort();
    labels.dedup();

    let mut tx = pool
        .begin()
        .await
        .map_err(|err| format!("local transaction failed: {err}"))?;
    sqlx::query("SELECT pg_advisory_xact_lock($1::bigint)")
        .bind(i64::from(company_id))
        .execute(&mut *tx)
        .await
        .map_err(|err| format!("local transaction lock failed: {err}"))?;

    let now: NaiveDateTime = Utc::now().naive_utc();
    // `$2` must be cast explicitly: without it PostgreSQL infers the bound
    // parameter as `interval` for `$2 - INTERVAL '20 days'` and fails the
    // whole statement with `timestamp without time zone < interval`.
    sqlx::query(HISTORY_CLEANUP_SQL)
        .bind(company_id)
        .bind(now)
        .execute(&mut *tx)
        .await
        .map_err(|err| format!("label history cleanup failed: {err}"))?;

    let existing = if labels.is_empty() {
        Vec::new()
    } else {
        sqlx::query(HISTORY_READ_SQL)
            .bind(company_id)
            .bind(&labels)
            .fetch_all(&mut *tx)
            .await
            .map_err(|err| format!("label history read failed: {err}"))?
    };
    let mut existing_by_order = std::collections::HashMap::new();
    for row in existing {
        let order_id: String = row
            .try_get("order_id")
            .map_err(|err| format!("label history row invalid (order_id): {err}"))?;
        existing_by_order.entry(order_id).or_insert((
            row.try_get::<i64, _>("id")
                .map_err(|err| format!("label history row invalid (id): {err}"))?,
            row.try_get::<NaiveDateTime, _>("generated_date")
                .map_err(|err| format!("label history row invalid (generated_date): {err}"))?,
        ));
    }

    let mut recycled = Vec::new();
    let mut update_ids = Vec::new();
    let mut insert_order_ids = Vec::new();
    for order_id in &labels {
        if let Some((id, generated_date)) = existing_by_order.get(order_id) {
            if generated_date.date() < now.date() {
                recycled.push(order_id.clone());
                update_ids.push(*id);
            }
        } else {
            insert_order_ids.push(order_id.as_str());
        }
    }
    if !update_ids.is_empty() {
        sqlx::query("UPDATE purchase_generated_labels SET generated_date=$3::timestamp WHERE company_id=$2::integer AND id::bigint=ANY($1::bigint[])")
            .bind(&update_ids)
            .bind(company_id)
            .bind(now)
            .execute(&mut *tx)
            .await
            .map_err(|err| format!("label history update failed: {err}"))?;
    }
    if !insert_order_ids.is_empty() {
        sqlx::query("INSERT INTO purchase_generated_labels(company_id,order_id,generated_date) SELECT $1::integer,t.order_id,$3::timestamp FROM unnest($2::text[]) AS t(order_id)")
            .bind(company_id)
            .bind(&insert_order_ids)
            .bind(now)
            .execute(&mut *tx)
            .await
            .map_err(|err| format!("label history insert failed: {err}"))?;
    }
    tx.commit()
        .await
        .map_err(|err| format!("local transaction commit failed: {err}"))?;
    Ok(recycled)
}

#[cfg(test)]
pub(crate) fn records_xlsx(records: &[LabelRecord]) -> Result<Vec<u8>, String> {
    let mut workbook = Workbook::new();
    let sheet = workbook.add_worksheet();
    for (column, value) in ["Número", "Origem", "Data", "Nome Cliente"]
        .into_iter()
        .enumerate()
    {
        sheet
            .write_string(0, column as u16, value)
            .map_err(|_| "Não foi possível gerar a planilha.".to_owned())?;
    }
    for (index, record) in records.iter().enumerate() {
        let row = u32::try_from(index + 1)
            .map_err(|_| "A planilha excede o limite de linhas.".to_owned())?;
        for (column, value) in [
            record.number.as_str(),
            record.origin.as_str(),
            record.date.as_deref().unwrap_or_default(),
            record.customer.as_str(),
        ]
        .into_iter()
        .enumerate()
        {
            sheet
                .write_string(row, column as u16, value)
                .map_err(|_| "Não foi possível gerar a planilha.".to_owned())?;
        }
    }
    workbook
        .save_to_buffer()
        .map_err(|_| "Não foi possível gerar a planilha.".to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;
    use async_trait::async_trait;
    use std::sync::Mutex;

    struct LocalSource {
        rows: Vec<LabelErpRow>,
        received_terms: Mutex<Vec<String>>,
    }

    #[async_trait]
    impl LabelOrderSource for LocalSource {
        async fn lookup(&self, search_terms: &[String]) -> Result<Vec<LabelErpRow>, String> {
            *self.received_terms.lock().unwrap() = search_terms.to_vec();
            Ok(self.rows.clone())
        }
    }

    fn shopee_xlsx() -> Vec<u8> {
        let mut workbook = Workbook::new();
        let sheet = workbook.add_worksheet();
        for (column, value) in ["ID do pedido", "Opção de envio", "Status do pedido"]
            .into_iter()
            .enumerate()
        {
            sheet.write_string(0, column as u16, value).unwrap();
        }
        sheet.write_string(0, 3, "Tracking ID").unwrap();
        for (row, id) in ["LU-123", "123", "9.0123E+12", "-"].into_iter().enumerate() {
            sheet.write_string(row as u32 + 1, 0, id).unwrap();
            sheet.write_string(row as u32 + 1, 1, "Jadlog").unwrap();
            sheet.write_string(row as u32 + 1, 2, "Enviado").unwrap();
            sheet
                .write_string(
                    row as u32 + 1,
                    3,
                    if id == "LU-123" { "BR-123" } else { "" },
                )
                .unwrap();
        }
        workbook.save_to_buffer().unwrap()
    }

    /// Builds an XLSX with the same structural traits as the real Shopee
    /// `Order.toship.20261121_20261221.xlsx` export: only `xl/worksheets/sheet2.xml`
    /// (absolute relationship target), inline strings with no sharedStrings table,
    /// and the `orders` sheet with the `Número de rastreamento` column.
    fn shopee_inline_xlsx(order_rows: &[(&str, &str)]) -> Vec<u8> {
        let headers = [
            "ID do pedido",
            "Status do pedido",
            "Hot Listing",
            "Status da Devolução / Reembolso",
            "Número de rastreamento",
            "Opção de envio",
            "Método de envio",
            "Data prevista de envio",
            "Data de criação do pedido",
            "Nome do destinatário",
        ];
        let column_name = |index: usize| -> String {
            let mut value = index;
            let mut name = String::new();
            loop {
                name.insert(0, (b'A' + (value % 26) as u8) as char);
                if value < 26 {
                    break;
                }
                value = value / 26 - 1;
            }
            name
        };
        let cell = |row: usize, column: usize, value: &str| {
            format!(
                r#"<c r="{}{}" s="4" t="inlineStr"><is><t>{}</t></is></c>"#,
                column_name(column),
                row,
                value
                    .replace('&', "&amp;")
                    .replace('<', "&lt;")
                    .replace('>', "&gt;")
            )
        };
        let mut sheet = String::from(
            r#"<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>"#,
        );
        sheet.push_str(r#"<row r="1" spans="1:10">"#);
        for (column, header) in headers.iter().enumerate() {
            sheet.push_str(&cell(1, column, header));
        }
        sheet.push_str("</row>");
        for (index, (order_id, tracking_id)) in order_rows.iter().enumerate() {
            let row = index + 2;
            sheet.push_str(&format!(r#"<row r="{row}" spans="1:10">"#));
            for (column, value) in [
                *order_id,
                "A Enviar",
                "N",
                "",
                *tracking_id,
                "Shopee Express",
                "Postagem",
                "2026-12-21 23:59",
                "2026-12-18 15:43",
                "Cliente Exemplo",
            ]
            .into_iter()
            .enumerate()
            {
                sheet.push_str(&cell(row, column, value));
            }
            sheet.push_str("</row>");
        }
        sheet.push_str("</sheetData></worksheet>");

        let workbook = r#"<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="orders" sheetId="2" r:id="rId4"></sheet></sheets></workbook>"#;
        let relationships = r#"<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId4" Target="/xl/worksheets/sheet2.xml" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet"></Relationship></Relationships>"#;

        let mut writer = zip::ZipWriter::new(std::io::Cursor::new(Vec::new()));
        let options = zip::write::SimpleFileOptions::default()
            .compression_method(zip::CompressionMethod::Deflated);
        for (name, body) in [
            ("xl/workbook.xml", workbook),
            ("xl/_rels/workbook.xml.rels", relationships),
            ("xl/worksheets/sheet2.xml", sheet.as_str()),
        ] {
            writer.start_file(name, options).unwrap();
            use std::io::Write;
            writer.write_all(body.as_bytes()).unwrap();
        }
        writer.finish().unwrap().into_inner()
    }

    #[tokio::test]
    async fn parses_order_toship_inline_shopee_xlsx_and_enriches_like_real_export() {
        let order_rows: Vec<(String, String)> = (0..15)
            .map(|index| {
                (
                    format!("261219{:02}PECERH", index),
                    format!("BR26{:011}BR", index),
                )
            })
            .collect();
        let fixtures: Vec<(&str, &str)> = order_rows
            .iter()
            .map(|(order, tracking)| (order.as_str(), tracking.as_str()))
            .collect();
        let bytes = shopee_inline_xlsx(&fixtures);
        let upload =
            parse_upload("Order.toship.20261121_20261221.xlsx", &bytes).unwrap();
        assert_eq!(upload.marketplace, "shopee");
        assert_eq!(upload.order_ids.len(), 15);
        assert!(upload.duplicate_ids.is_empty());
        let first_tracking = format!("BR26{:011}BR", 0);
        assert_eq!(
            upload.rows[0].tracking_id.as_deref(),
            Some(first_tracking.as_str())
        );
        assert!(upload
            .rows
            .iter()
            .all(|row| row.order_id.is_some() && row.tracking_id.is_some()));
        assert_eq!(upload.search_terms.len(), 30);
        assert!(upload.search_terms.contains(&first_tracking));
        assert!(upload
            .search_terms
            .contains(&"26121900PECERH".to_owned()));

        let erp_rows: Vec<LabelErpRow> = order_rows
            .iter()
            .enumerate()
            .map(|(index, (order_id, tracking_id))| LabelErpRow {
                order_id: order_id.clone(),
                number: (17362 + index as i32).to_string(),
                origin: "SHOPEE".into(),
                date: Some("18/12/2026".into()),
                customer: "Cliente Exemplo".into(),
                marketplace_shipping: "READY_TO_SHIP".into(),
                has_labels: -1,
                invoice_issued_hour: Some(if index == 0 { 15 } else { 11 }),
                logistics: Some(201),
                tracking_id: tracking_id.clone(),
            })
            .collect();
        let source = LocalSource {
            rows: erp_rows,
            received_terms: Mutex::new(Vec::new()),
        };
        let (records, missing) = enrich(&upload, &source, "Novoon").await.unwrap();
        assert_eq!(records.len(), 15);
        assert!(missing.is_empty());
        assert_eq!(records[0].block, "Tarde");
        assert_eq!(records[1].block, "Manhã");
        assert_eq!(records[0].has_labels, -1);
        assert_eq!(records[0].origin, "SHOPEE");
        assert_eq!(records[0].company, "Novoon");
        assert_eq!(*source.received_terms.lock().unwrap(), upload.search_terms);
    }

    #[test]
    fn history_cleanup_query_casts_bound_timestamp_before_interval_subtraction() {
        assert!(HISTORY_CLEANUP_SQL.contains("$2::timestamp - INTERVAL '20 days'"));
        assert!(!HISTORY_CLEANUP_SQL.contains("generated_date < $2 -"));
    }

    #[test]
    fn history_queries_cast_bound_parameter_types_explicitly() {
        assert!(HISTORY_CLEANUP_SQL.contains("company_id=$1::integer"));
        assert!(HISTORY_READ_SQL.contains("id::bigint AS id"));
        assert!(HISTORY_READ_SQL.contains("generated_date::timestamp AS generated_date"));
        assert!(HISTORY_READ_SQL.contains("order_id = ANY($2::text[])"));
        assert!(HISTORY_UPDATE_SQL.contains("id=$1::bigint"));
        assert!(HISTORY_UPDATE_SQL.contains("company_id=$2::integer"));
        assert!(HISTORY_UPDATE_SQL.contains("generated_date=$3::timestamp"));
        assert!(HISTORY_INSERT_SQL.contains("VALUES($1::integer,$2::text,$3::timestamp)"));
    }

    #[test]
    fn label_erp_client_trusts_self_signed_login_certificate() {
        let credentials = LabelErpCredentials {
            server: "erp.example.com,1500".into(),
            database: "ERP".into(),
            user: "user".into(),
            password: "secret".into(),
        };
        let config = label_erp_config(&credentials).unwrap();
        assert_eq!(config.get_addr(), "erp.example.com:1500");
        let debug = format!("{config:?}");
        assert!(debug.contains("TrustAll"), "unexpected trust config: {debug}");
        assert!(debug.contains("Off"), "unexpected encryption config: {debug}");
        assert_eq!(split_erp_server(" erp.example.com ").unwrap(), ("erp.example.com".into(), 1433));
        assert_eq!(split_erp_server("[::1]:1433").unwrap(), ("::1".into(), 1433));
    }

    #[test]
    fn parses_synthetic_xlsx_and_normalizes_deduplicates_and_sorts_query_terms() {
        let upload = parse_upload("shopee.xlsx", &shopee_xlsx()).unwrap();
        assert_eq!(upload.marketplace, "shopee");
        assert_eq!(upload.order_ids, ["123", "9.0123E+12"]);
        assert_eq!(upload.duplicate_ids, ["123"]);
        assert_eq!(
            upload.search_terms,
            ["123", "9.0123E+12", "9012300000000", "BR-123"]
        );
        assert_eq!(upload.rows[0].order_id.as_deref(), Some("123"));
        assert_eq!(upload.rows[0].tracking_id.as_deref(), Some("BR-123"));
        assert_eq!(
            scientific_expansion("9.007199254740993E+15").as_deref(),
            Some("9007199254740993")
        );
    }

    #[test]
    fn parses_mercado_livre_csv_layout_and_keeps_order_tracking_pairs() {
        let csv = "Data de venda,Número da venda,Receita por produtos (BRL),Tracking number\n2026-12-01,ML-1,100,TRK-1\n";
        let upload = parse_upload("mercado_livre.csv", csv.as_bytes()).unwrap();
        assert_eq!(upload.marketplace, "mercado_livre");
        assert_eq!(
            upload.rows,
            [LabelUploadIdentifiers {
                order_id: Some("ML-1".into()),
                tracking_id: Some("TRK-1".into())
            }]
        );
        assert_eq!(upload.search_terms, ["ML-1", "TRK-1"]);
    }

    #[tokio::test]
    async fn tiktok_csv_queries_tracking_only_rows_and_matches_each_line_by_either_id() {
        let csv = "Order ID,Package ID\nTT-1,TRK-1\n,TRK-ONLY\nTT-MISSING,TRK-MISSING\n";
        let upload = parse_upload("tiktok.csv", csv.as_bytes()).unwrap();
        assert_eq!(upload.marketplace, "tiktok");
        assert_eq!(upload.order_ids, ["TT-1", "TT-MISSING"]);
        assert_eq!(
            upload.search_terms,
            ["TRK-1", "TRK-MISSING", "TRK-ONLY", "TT-1", "TT-MISSING"]
        );
        let source = LocalSource {
            rows: vec![
                LabelErpRow {
                    order_id: "TT-1".into(),
                    tracking_id: "ERP-1".into(),
                    marketplace_shipping: "Enviado".into(),
                    logistics: Some(201),
                    ..Default::default()
                },
                LabelErpRow {
                    order_id: "ERP-ONLY".into(),
                    tracking_id: "TRK-ONLY".into(),
                    marketplace_shipping: "Enviado".into(),
                    logistics: Some(201),
                    ..Default::default()
                },
            ],
            received_terms: Mutex::new(Vec::new()),
        };
        let (_, missing) = enrich(&upload, &source, "Empresa A").await.unwrap();
        assert_eq!(missing, ["TT-MISSING"]);
        assert_eq!(*source.received_terms.lock().unwrap(), upload.search_terms);
    }

    #[test]
    fn erp_lookup_query_is_parameterized_and_uses_only_erp_identifiers() {
        let query = label_lookup_query(2);
        assert!(query.contains("p.SEUPEDIDO"));
        assert!(query.contains("p.INTEGRACAO"));
        assert!(query.contains("p.COD_RASTREAMENTO"));
        assert!(query.contains("IN (@P1,@P2)"));
        assert!(query.contains("TRY_CAST(nf.LOGISTICA AS INT)"));
        assert!(query.contains("TRY_CAST(p.POSICAO_ETQ AS INT)"));
        assert!(query.contains("TRY_CAST(nf.NF_DT_EMISSAO AS DATETIME)"));
        assert!(query.contains("CAST(c.NOME AS NVARCHAR(255))"));
        assert!(query.contains("CAST(p.POSICAO_API AS NVARCHAR(100))"));
        assert!(!query.contains("SELECT *"));
        assert_eq!(ERP_QUERY_BATCH_SIZE, 500);
    }

    #[test]
    fn erp_unavailable_returns_503_with_detail_instead_of_500() {
        let response = erp_unavailable();
        assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
    }

    #[test]
    fn forbidden_returns_403() {
        assert_eq!(forbidden().status(), StatusCode::FORBIDDEN);
    }

    #[test]
    fn label_capability_query_uses_existing_better_auth_schema() {
        // Production `"user"` has no `role` column; referencing it made every
        // labels export request fail with 500 before reading the upload.
        assert!(!LABEL_CAPABILITY_QUERY.contains("u.role"));
        assert!(!LABEL_CAPABILITY_QUERY.contains("\"user\".role"));
        assert!(LABEL_CAPABILITY_QUERY.contains("user_access_role_assignments"));
        assert!(LABEL_CAPABILITY_QUERY.contains("user_responsibility_assignments"));
        assert!(LABEL_CAPABILITY_QUERY.contains("coverage_assignments"));
        assert!(LABEL_CAPABILITY_QUERY.contains("access_capabilities"));
        assert!(LABEL_CAPABILITY_QUERY.contains("ca.mode='read_only'"));
        assert!(LABEL_CAPABILITY_QUERY.contains("ac.key=$3"));
    }

    #[test]
    fn legacy_xls_is_rejected_by_suffix_and_by_ole2_signature() {
        assert!(is_legacy_xls("etiquetas.xls", b"qualquer coisa"));
        assert!(is_legacy_xls("etiquetas.XLS", b""));
        assert!(is_legacy_xls(
            "etiquetas.xlsx",
            &[0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1, 0x00]
        ));
        assert!(!is_legacy_xls("etiquetas.csv", b"Order ID\n"));
        assert!(!is_legacy_xls("etiquetas.xlsx", b"PK\x03\x04"));
        assert!(LEGACY_XLS_ERROR.contains(".xlsx"));
    }

    #[test]
    fn identifiers_keep_leading_zeros_and_drop_only_transport_noise() {
        assert_eq!(normalize_identifier("000123", true), "000123");
        assert_eq!(normalize_identifier("LU-000987", true), "000987");
        assert_eq!(normalize_identifier("lu- 42", true), "42");
        assert_eq!(normalize_identifier(" 123.0 ", true), "123");
        assert_eq!(normalize_identifier("0012.0", true), "0012");
        assert_eq!(normalize_identifier("\u{feff}BR-77", false), "BR-77");
        assert_eq!(normalize_identifier("LU-9", false), "LU-9");
    }

    #[tokio::test]
    async fn enrichment_uses_injected_source_filters_rows_and_reports_missing_ids() {
        let upload = parse_upload("shopee.xlsx", &shopee_xlsx()).unwrap();
        let source = LocalSource {
            rows: vec![
                LabelErpRow {
                    order_id: "123".into(),
                    number: "5001".into(),
                    origin: "Shopee".into(),
                    date: Some("05/12/2026".into()),
                    customer: "Cliente".into(),
                    marketplace_shipping: "Enviado".into(),
                    has_labels: 0,
                    invoice_issued_hour: Some(12),
                    logistics: Some(201),
                    tracking_id: "BR123".into(),
                },
                LabelErpRow {
                    order_id: "cancelled".into(),
                    marketplace_shipping: "CANCELADO".into(),
                    logistics: Some(201),
                    ..Default::default()
                },
                LabelErpRow {
                    order_id: "not-ready".into(),
                    logistics: Some(100),
                    ..Default::default()
                },
            ],
            received_terms: Mutex::new(Vec::new()),
        };
        let (records, missing) = enrich(&upload, &source, "Empresa A").await.unwrap();
        assert_eq!(records.len(), 1);
        assert_eq!(records[0].block, "Manhã");
        assert_eq!(records[0].company, "Empresa A");
        assert_eq!(missing, ["9.0123E+12"]);
        assert_eq!(*source.received_terms.lock().unwrap(), upload.search_terms);
    }

    #[tokio::test]
    async fn enrichment_deduplicates_same_erp_order_returned_for_multiple_identifiers() {
        let upload = parse_upload(
            "shopee.csv",
            b"Order ID,Tracking ID,Order Status\nA-1,T-1,Shipped\nA-2,T-2,Shipped\n",
        )
        .unwrap();
        let matched = LabelErpRow {
            order_id: "A-1".into(),
            number: "501".into(),
            origin: "Shopee".into(),
            marketplace_shipping: "Shipped".into(),
            logistics: Some(201),
            tracking_id: "T-1".into(),
            ..Default::default()
        };
        // Represents the same ERP row returned by two identifier batches.
        let source = LocalSource {
            rows: vec![matched.clone(), matched],
            received_terms: Mutex::new(Vec::new()),
        };
        let (records, missing) = enrich(&upload, &source, "Empresa ativa").await.unwrap();
        assert_eq!(records.len(), 1);
        assert_eq!(records[0].company, "Empresa ativa");
        assert_eq!(records[0].has_labels, 0);
        assert_eq!(missing, ["A-2"]);
    }

    #[tokio::test]
    async fn history_persistence_is_company_scoped_repeated_safe_and_transactional() {
        let Ok(database_url) = std::env::var("PARETO_LABELS_TEST_DATABASE_URL") else {
            eprintln!("skipping label history PostgreSQL fixture: PARETO_LABELS_TEST_DATABASE_URL is unset");
            return;
        };
        let options: sqlx::postgres::PgConnectOptions = database_url
            .parse()
            .expect("label fixture database URL must be valid");
        assert!(
            matches!(options.get_host(), "localhost" | "127.0.0.1" | "::1"),
            "label history fixture must use loopback PostgreSQL"
        );
        assert_eq!(options.get_database(), Some("pareto_labels_test"));
        let pool = sqlx::postgres::PgPoolOptions::new()
            .max_connections(1)
            .connect_with(options)
            .await
            .expect("connect disposable PostgreSQL fixture");
        sqlx::query(
            "CREATE TABLE IF NOT EXISTS purchase_generated_labels (\
                id SERIAL PRIMARY KEY, company_id INTEGER NOT NULL, order_id VARCHAR NOT NULL, \
                generated_date TIMESTAMP WITHOUT TIME ZONE NOT NULL, \
                CONSTRAINT labels_fixture_reject_rollback CHECK (order_id <> 'rollback-fail'))",
        )
        .execute(&pool)
        .await
        .unwrap();
        sqlx::query("TRUNCATE purchase_generated_labels RESTART IDENTITY")
            .execute(&pool)
            .await
            .unwrap();

        let now = Utc::now().naive_utc();
        let yesterday = now - chrono::Duration::days(1);
        let expired = now - chrono::Duration::days(21);
        for (company, order_id, generated_date) in [
            (71001_i32, "recycled", yesterday),
            (71001, "today", now),
            (71001, "expired", expired),
            (71002, "expired-other-company", expired),
            (71002, "recycled", yesterday),
        ] {
            sqlx::query("INSERT INTO purchase_generated_labels(company_id,order_id,generated_date) VALUES($1,$2,$3)")
                .bind(company)
                .bind(order_id)
                .bind(generated_date)
                .execute(&pool)
                .await
                .unwrap();
        }

        let recycled = persist_history(
            &pool,
            71001,
            &[
                "new".into(),
                "new".into(),
                "recycled".into(),
                "today".into(),
            ],
        )
        .await
        .unwrap();
        assert_eq!(recycled, ["recycled"]);
        let counts = sqlx::query("SELECT company_id,order_id,COUNT(*) AS count FROM purchase_generated_labels GROUP BY company_id,order_id ORDER BY company_id,order_id")
            .fetch_all(&pool)
            .await
            .unwrap();
        let count_for = |company: i32, order_id: &str| {
            counts.iter().find_map(|row| {
                let row_company: i32 = row.try_get("company_id").ok()?;
                let row_order: String = row.try_get("order_id").ok()?;
                let count: i64 = row.try_get("count").ok()?;
                (row_company == company && row_order == order_id).then_some(count)
            })
        };
        assert_eq!(count_for(71001, "new"), Some(1));
        assert_eq!(count_for(71001, "expired"), None);
        assert_eq!(count_for(71002, "expired-other-company"), Some(1));
        assert_eq!(count_for(71002, "recycled"), Some(1));

        // Re-validating the same batch must be a no-op: existing same-day
        // labels stay untouched and no duplicates are inserted.
        let repeated = persist_history(
            &pool,
            71001,
            &["new".into(), "recycled".into(), "today".into()],
        )
        .await
        .unwrap();
        assert!(repeated.is_empty());
        let repeated_count = sqlx::query_scalar::<_, i64>(
            "SELECT COUNT(*) FROM purchase_generated_labels WHERE company_id=71001 AND order_id='new'",
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(repeated_count, 1);

        let before_rollback = sqlx::query_scalar::<_, i64>(
            "SELECT COUNT(*) FROM purchase_generated_labels WHERE company_id=71001 AND order_id='new'",
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(before_rollback, 1);
        sqlx::query("INSERT INTO purchase_generated_labels(company_id,order_id,generated_date) VALUES(71001,'expired-rollback',$1)")
            .bind(expired)
            .execute(&pool)
            .await
            .unwrap();
        let failed = persist_history(
            &pool,
            71001,
            &["rollback-added".into(), "rollback-fail".into()],
        )
        .await;
        assert!(failed.is_err());
        let after_rollback = sqlx::query_scalar::<_, i64>(
            "SELECT COUNT(*) FROM purchase_generated_labels WHERE company_id=71001 AND order_id IN ('rollback-added','expired-rollback')",
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(
            after_rollback, 1,
            "failed write must roll back both inserts and cleanup"
        );

        pool.close().await;
    }

    #[test]
    fn xlsx_writer_fixture_has_expected_export_cells() {
        let record = LabelRecord {
            order_id: "123".into(),
            number: "5001".into(),
            origin: "Shopee".into(),
            date: Some("05/12/2026".into()),
            customer: "Cliente".into(),
            marketplace_shipping: "Enviado".into(),
            has_labels: 0,
            logistics: 201,
            block: "Manhã".into(),
            company: "Empresa A".into(),
        };
        let bytes = records_xlsx(&[record]).unwrap();
        let mut archive = zip::ZipArchive::new(std::io::Cursor::new(bytes)).unwrap();
        assert!(archive.by_name("xl/worksheets/sheet1.xml").is_ok());
        let mut shared = String::new();
        use std::io::Read;
        archive
            .by_name("xl/sharedStrings.xml")
            .unwrap()
            .read_to_string(&mut shared)
            .unwrap();
        for cell in [
            "Número",
            "Origem",
            "Data",
            "Nome Cliente",
            "5001",
            "Shopee",
            "Cliente",
        ] {
            assert!(shared.contains(cell), "XLSX missing cell text {cell}");
        }
    }

}
