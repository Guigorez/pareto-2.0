//! LisaLog statement workflow: upload, review, classification and posting.
//! The parser is shared with `extratores_boleto`; persistence remains tenant scoped.

use axum::{
    body::Body,
    extract::{DefaultBodyLimit, Multipart, Path, Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use chrono::{Datelike, NaiveDate, NaiveDateTime};
use rust_decimal::Decimal;
use rust_xlsxwriter::Workbook;
use serde::{Deserialize, Serialize};
use serde_json::json;
use sqlx::Row;
use std::{path::Path as FsPath, sync::Arc};

use super::{company, FinanceError};
use crate::AppState;

const MAX_SIZE: usize = 15 * 1024 * 1024;
const CLASSIFICATIONS: [&str; 3] = ["fixed", "variable", "ignore"];

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(
            "/api/v1/finance/lisalog/upload",
            post(upload).layer(DefaultBodyLimit::max(MAX_SIZE + 64 * 1024)),
        )
        .route("/api/v1/finance/lisalog/uploads", get(list_uploads))
        .route(
            "/api/v1/finance/lisalog/uploads/:upload_id",
            get(get_upload),
        )
        .route(
            "/api/v1/finance/lisalog/uploads/:upload_id/apply",
            post(apply),
        )
        .route(
            "/api/v1/finance/lisalog/uploads/:upload_id/unit-rates",
            get(unit_rates),
        )
        .route(
            "/api/v1/finance/lisalog/uploads/:upload_id/export-xlsx",
            post(export_xlsx),
        )
}

#[derive(Debug)]
enum LisaError {
    Unauthorized,
    Forbidden,
    BadRequest(String),
    Unprocessable(String),
    NotFound,
    Internal,
}
impl IntoResponse for LisaError {
    fn into_response(self) -> Response {
        let (status, detail) = match self {
            Self::Unauthorized => (
                StatusCode::UNAUTHORIZED,
                "authentication required or invalid".to_owned(),
            ),
            Self::Forbidden => (
                StatusCode::FORBIDDEN,
                "finance capability required".to_owned(),
            ),
            Self::BadRequest(s) => (StatusCode::BAD_REQUEST, s),
            Self::Unprocessable(s) => (StatusCode::UNPROCESSABLE_ENTITY, s),
            Self::NotFound => (StatusCode::NOT_FOUND, "Upload nao encontrado.".to_owned()),
            Self::Internal => (
                StatusCode::INTERNAL_SERVER_ERROR,
                "internal server error".to_owned(),
            ),
        };
        (status, Json(json!({"detail": detail}))).into_response()
    }
}
type Result<T> = std::result::Result<T, LisaError>;

async fn tenant(
    headers: &HeaderMap,
    state: &AppState,
    capability: Option<&str>,
) -> Result<(i64, String)> {
    let company_id = company(headers, state).await.map_err(map_finance_error)?;
    let subject = crate::authenticate(headers, state)
        .await
        .map_err(|_| LisaError::Unauthorized)?;
    if let Some(capability) = capability {
        super::super::supply::require_capability(&state.db, company_id, &subject, capability)
            .await
            .map_err(|response| match response.status() {
                StatusCode::FORBIDDEN => LisaError::Forbidden,
                _ => LisaError::Internal,
            })?;
    }
    let user_id = crate::resolve_user_id(state, &subject)
        .await
        .map_err(|error| match error {
            crate::ApiError::Forbidden => LisaError::Forbidden,
            _ => LisaError::Internal,
        })?;
    Ok((company_id, user_id))
}
fn map_finance_error(e: FinanceError) -> LisaError {
    match e {
        FinanceError::Unauthorized => LisaError::Unauthorized,
        FinanceError::Forbidden => LisaError::Forbidden,
        FinanceError::BadRequest(s) => LisaError::BadRequest(s),
        _ => LisaError::Internal,
    }
}
fn db_error<T>(r: std::result::Result<T, sqlx::Error>) -> Result<T> {
    r.map_err(|_| LisaError::Internal)
}

#[derive(Serialize)]
struct LineOut {
    id: i32,
    service_name: String,
    unit_price: Decimal,
    quantity: Decimal,
    line_total: Decimal,
    suggested_class: String,
    final_class: String,
}
#[derive(Serialize)]
struct UploadOut {
    upload_id: i32,
    original_filename: String,
    reference_start: Option<NaiveDate>,
    reference_end: Option<NaiveDate>,
    total_services: Decimal,
    fixed_suggested_total: Decimal,
    variable_suggested_total: Decimal,
    lines: Vec<LineOut>,
    created_at: NaiveDateTime,
    applied_at: Option<NaiveDateTime>,
}
#[derive(Serialize)]
struct UploadListOut {
    upload_id: i32,
    original_filename: String,
    reference_start: Option<NaiveDate>,
    reference_end: Option<NaiveDate>,
    total_services: Decimal,
    fixed_suggested_total: Decimal,
    variable_suggested_total: Decimal,
    total_lines: i64,
    created_at: NaiveDateTime,
    applied_at: Option<NaiveDateTime>,
    status: String,
}

async fn receive_pdf(mut multipart: Multipart) -> Result<(String, Vec<u8>)> {
    while let Some(mut field) = multipart
        .next_field()
        .await
        .map_err(|_| LisaError::BadRequest("multipart invalido".into()))?
    {
        if field.name() != Some("file") {
            continue;
        }
        let filename = field
            .file_name()
            .filter(|s| !s.trim().is_empty())
            .unwrap_or("extrato.pdf");
        let filename = FsPath::new(filename)
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("extrato.pdf")
            .to_owned();
        if FsPath::new(&filename)
            .extension()
            .and_then(|s| s.to_str())
            .unwrap_or("")
            .to_ascii_lowercase()
            != "pdf"
        {
            return Err(LisaError::BadRequest(
                "Apenas arquivos PDF sao permitidos.".into(),
            ));
        }
        let mut bytes = Vec::new();
        while let Some(chunk) = field
            .chunk()
            .await
            .map_err(|_| LisaError::BadRequest("upload invalido".into()))?
        {
            if bytes.len().saturating_add(chunk.len()) > MAX_SIZE {
                return Err(LisaError::BadRequest("Arquivo excede 15MB.".into()));
            }
            bytes.extend_from_slice(&chunk);
        }
        if bytes.is_empty() {
            return Err(LisaError::BadRequest("Arquivo vazio.".into()));
        }
        return Ok((filename, bytes));
    }
    Err(LisaError::BadRequest("file field is required".into()))
}

async fn upload(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    multipart: Multipart,
) -> Result<Json<UploadOut>> {
    let (c, _) = tenant(&headers, &s, Some("finance.lisalog_manage")).await?;
    let (filename, bytes) = receive_pdf(multipart).await?;
    let parsed = boleto_extractor_rust::lisalog::extrair_fatura_lisalog(&bytes);
    if parsed.linhas.is_empty() {
        return Err(LisaError::Unprocessable(
            "Nenhuma linha de servico foi identificada no extrato.".into(),
        ));
    }
    let start = parse_date(parsed.periodo_inicio.as_deref())?;
    let end = parse_date(parsed.periodo_fim.as_deref())?;
    let total = Decimal::from_f64_retain(parsed.total_servicos).unwrap_or(Decimal::ZERO);
    let fixed = Decimal::from_f64_retain(parsed.total_fixo).unwrap_or(Decimal::ZERO);
    let variable = Decimal::from_f64_retain(parsed.total_variavel).unwrap_or(Decimal::ZERO);
    let mut tx = s.db.begin().await.map_err(|_| LisaError::Internal)?;
    let row = db_error(sqlx::query("INSERT INTO lisalog_uploads(company_id,original_filename,reference_start,reference_end,total_services,fixed_suggested_total,variable_suggested_total,status,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,'parsed',now()) RETURNING id")
        .bind(c).bind(&filename).bind(start).bind(end).bind(total).bind(fixed).bind(variable).fetch_one(&mut *tx).await)?;
    let id: i32 = db_error(row.try_get("id"))?;
    let mut service_names: Vec<String> = Vec::with_capacity(parsed.linhas.len());
    let mut unit_prices: Vec<Decimal> = Vec::with_capacity(parsed.linhas.len());
    let mut quantities: Vec<Decimal> = Vec::with_capacity(parsed.linhas.len());
    let mut line_totals: Vec<Decimal> = Vec::with_capacity(parsed.linhas.len());
    let mut suggested_classes: Vec<String> = Vec::with_capacity(parsed.linhas.len());
    for line in &parsed.linhas {
        let cat = if CLASSIFICATIONS.contains(&line.categoria.as_str()) {
            line.categoria.as_str()
        } else {
            "ignore"
        };
        service_names.push(line.servico.clone());
        unit_prices.push(Decimal::from_f64_retain(line.valor_unitario).unwrap_or(Decimal::ZERO));
        quantities.push(Decimal::from_f64_retain(line.quantidade).unwrap_or(Decimal::ZERO));
        line_totals.push(Decimal::from_f64_retain(line.valor_total).unwrap_or(Decimal::ZERO));
        suggested_classes.push(cat.to_owned());
    }
    db_error(sqlx::query("INSERT INTO lisalog_upload_lines(upload_id,company_id,service_name,unit_price,quantity,line_total,suggested_class,final_class,created_at) SELECT $1,$2,t.service_name,t.unit_price,t.quantity,t.line_total,t.suggested_class,t.suggested_class,now() FROM UNNEST($3::text[],$4::numeric[],$5::numeric[],$6::numeric[],$7::text[]) AS t(service_name,unit_price,quantity,line_total,suggested_class)")
        .bind(id).bind(c).bind(&service_names).bind(&unit_prices).bind(&quantities).bind(&line_totals).bind(&suggested_classes).execute(&mut *tx).await)?;
    tx.commit().await.map_err(|_| LisaError::Internal)?;
    Ok(Json(load_upload(&s.db, c, id).await?))
}
fn parse_date(s: Option<&str>) -> Result<Option<NaiveDate>> {
    s.map(|v| {
        NaiveDate::parse_from_str(v, "%Y-%m-%d")
            .map_err(|_| LisaError::BadRequest("Data de referencia invalida no extrato.".into()))
    })
    .transpose()
}

async fn load_upload(db: &sqlx::PgPool, c: i64, id: i32) -> Result<UploadOut> {
    let r = sqlx::query("SELECT id,original_filename,reference_start,reference_end,total_services,fixed_suggested_total,variable_suggested_total,created_at,applied_at FROM lisalog_uploads WHERE company_id=$1 AND id=$2")
        .bind(c).bind(id).fetch_optional(db).await.map_err(|_| LisaError::Internal)?.ok_or(LisaError::NotFound)?;
    let rows = db_error(sqlx::query("SELECT id,service_name,unit_price,quantity,line_total,suggested_class,final_class FROM lisalog_upload_lines WHERE company_id=$1 AND upload_id=$2 ORDER BY id")
        .bind(c).bind(id).fetch_all(db).await)?;
    Ok(UploadOut {
        upload_id: r.get("id"),
        original_filename: r.get("original_filename"),
        reference_start: r.get("reference_start"),
        reference_end: r.get("reference_end"),
        total_services: db_error(r.try_get("total_services"))?,
        fixed_suggested_total: db_error(r.try_get("fixed_suggested_total"))?,
        variable_suggested_total: db_error(r.try_get("variable_suggested_total"))?,
        created_at: r.get("created_at"),
        applied_at: r.get("applied_at"),
        lines: rows
            .into_iter()
            .map(|x| {
                Ok(LineOut {
                    id: db_error(x.try_get("id"))?,
                    service_name: db_error(x.try_get("service_name"))?,
                    unit_price: db_error(x.try_get("unit_price"))?,
                    quantity: db_error(x.try_get("quantity"))?,
                    line_total: db_error(x.try_get("line_total"))?,
                    suggested_class: db_error(x.try_get("suggested_class"))?,
                    final_class: db_error(x.try_get("final_class"))?,
                })
            })
            .collect::<Result<Vec<_>>>()?,
    })
}
fn as_f64(d: Decimal) -> f64 {
    d.to_string().parse().unwrap_or(0.0)
}

#[derive(Deserialize)]
struct ListParams {
    offset: Option<i64>,
    limit: Option<i64>,
}
async fn list_uploads(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<ListParams>,
) -> Result<Json<Vec<UploadListOut>>> {
    let (c, _) = tenant(&headers, &s, None).await?;
    let offset = q.offset.unwrap_or(0).max(0);
    let limit = q.limit.unwrap_or(20).clamp(1, 100);
    let rows=db_error(sqlx::query("SELECT u.id,u.original_filename,u.reference_start,u.reference_end,u.total_services,u.fixed_suggested_total,u.variable_suggested_total,u.created_at,u.applied_at,u.status,count(l.id)::bigint AS total_lines FROM lisalog_uploads u LEFT JOIN lisalog_upload_lines l ON l.upload_id=u.id AND l.company_id=u.company_id WHERE u.company_id=$1 GROUP BY u.id ORDER BY u.created_at DESC OFFSET $2 LIMIT $3")
        .bind(c).bind(offset).bind(limit).fetch_all(&s.db).await)?;
    Ok(Json(
        rows.into_iter()
            .map(|r| UploadListOut {
                upload_id: r.get("id"),
                original_filename: r.get("original_filename"),
                reference_start: r.get("reference_start"),
                reference_end: r.get("reference_end"),
                total_services: r.get("total_services"),
                fixed_suggested_total: r.get("fixed_suggested_total"),
                variable_suggested_total: r.get("variable_suggested_total"),
                total_lines: r.get("total_lines"),
                created_at: r.get("created_at"),
                applied_at: r.get("applied_at"),
                status: r.get("status"),
            })
            .collect(),
    ))
}
async fn get_upload(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i32>,
) -> Result<Json<UploadOut>> {
    let (c, _) = tenant(&headers, &s, None).await?;
    Ok(Json(load_upload(&s.db, c, id).await?))
}

#[derive(Deserialize, Default)]
struct Classification {
    line_id: i32,
    final_class: String,
}
#[derive(Deserialize)]
struct ApplyRequest {
    due_date: NaiveDate,
    competence_date: Option<NaiveDate>,
    reference_label: Option<String>,
    beneficiary: Option<String>,
    #[serde(default)]
    line_classifications: Vec<Classification>,
}
#[derive(Serialize)]
struct ApplyResponse {
    upload_id: i32,
    fixed_total: Decimal,
    variable_total: Decimal,
    postings_created: Vec<i32>,
    message: String,
}
async fn apply(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i32>,
    Json(p): Json<ApplyRequest>,
) -> Result<Json<ApplyResponse>> {
    let (c, actor) = tenant(&headers, &s, Some("finance.lisalog_manage")).await?;
    let mut tx = s.db.begin().await.map_err(|_| LisaError::Internal)?;
    let upload=db_error(sqlx::query("SELECT original_filename,reference_start,reference_end,status,applied_at FROM lisalog_uploads WHERE company_id=$1 AND id=$2 FOR UPDATE").bind(c).bind(id).fetch_optional(&mut *tx).await)?.ok_or(LisaError::NotFound)?;
    let status: String = db_error(upload.try_get("status"))?;
    if upload
        .try_get::<Option<NaiveDateTime>, _>("applied_at")
        .map_err(|_| LisaError::Internal)?
        .is_some()
        || status == "applied"
    {
        return Err(LisaError::BadRequest(
            "Este upload ja foi aplicado em lancamentos.".into(),
        ));
    }
    // Atomic claim: only one concurrent request can flip status to applied.
    let claimed = db_error(sqlx::query("UPDATE lisalog_uploads SET status='applied',applied_at=now() WHERE id=$1 AND company_id=$2 AND status <> 'applied' RETURNING id").bind(id).bind(c).fetch_optional(&mut *tx).await)?;
    if claimed.is_none() {
        return Err(LisaError::BadRequest(
            "Este upload ja foi aplicado em lancamentos.".into(),
        ));
    }
    let lines=db_error(sqlx::query("SELECT id,line_total,suggested_class,final_class FROM lisalog_upload_lines WHERE company_id=$1 AND upload_id=$2 ORDER BY id FOR UPDATE").bind(c).bind(id).fetch_all(&mut *tx).await)?;
    if lines.is_empty() {
        return Err(LisaError::BadRequest(
            "Upload sem linhas para aplicar.".into(),
        ));
    }
    let mut fixed = Decimal::ZERO;
    let mut variable = Decimal::ZERO;
    let mut line_ids: Vec<i32> = Vec::with_capacity(lines.len());
    let mut final_classes: Vec<String> = Vec::with_capacity(lines.len());
    for line in &lines {
        let line_id: i32 = db_error(line.try_get("id"))?;
        let inherited: String = line
            .get::<Option<String>, _>("final_class")
            .unwrap_or_else(|| line.get("suggested_class"));
        let cls = p
            .line_classifications
            .iter()
            .find(|x| x.line_id == line_id)
            .map(|x| x.final_class.as_str())
            .unwrap_or(&inherited);
        if !CLASSIFICATIONS.contains(&cls) {
            return Err(LisaError::BadRequest("Classificacao invalida.".into()));
        }
        let amount: Decimal = line.get("line_total");
        if cls == "fixed" {
            fixed += amount
        } else if cls == "variable" {
            variable += amount;
        }
        line_ids.push(line_id);
        final_classes.push(cls.to_owned());
    }
    db_error(sqlx::query("UPDATE lisalog_upload_lines AS l SET final_class=v.final_class FROM UNNEST($3::int[],$4::text[]) AS v(line_id,final_class) WHERE l.company_id=$1 AND l.upload_id=$2 AND l.id=v.line_id")
        .bind(c).bind(id).bind(&line_ids).bind(&final_classes).execute(&mut *tx).await)?;
    let start: Option<NaiveDate> = upload.get("reference_start");
    let end: Option<NaiveDate> = upload.get("reference_end");
    let label = p.reference_label.unwrap_or_else(|| match (start, end) {
        (Some(a), Some(b)) => format!("{} a {}", a.format("%d/%m/%Y"), b.format("%d/%m/%Y")),
        _ => p.due_date.format("%m/%Y").to_string(),
    });
    let competence = p.competence_date.unwrap_or_else(|| {
        let first =
            NaiveDate::from_ymd_opt(p.due_date.year(), p.due_date.month(), 1).unwrap_or(p.due_date);
        let previous = first.pred_opt().unwrap_or(first);
        NaiveDate::from_ymd_opt(previous.year(), previous.month(), 1).unwrap_or(previous)
    });
    let beneficiary = p
        .beneficiary
        .filter(|x| !x.trim().is_empty())
        .unwrap_or_else(|| "LisaLog".into());
    let filename: String = upload.get("original_filename");
    let mut created = Vec::new();
    for (kind, amount, subcategory) in [
        ("Fixo", fixed, "lisa_fixo"),
        ("Variavel", variable, "lisa_variavel"),
    ] {
        if amount <= Decimal::ZERO {
            continue;
        }
        let r=db_error(sqlx::query("INSERT INTO financial_postings(company_id,type,title,due_date,competence_date,amount,status,beneficiary,observation,dre_subcategory,fines,interest,attachments,created_at,updated_at) VALUES($1,'payable',$2,$3,$4,$5,'pending',$6,$7,$8,0,0,'[]',now(),now()) RETURNING id")
            .bind(c).bind(format!("LisaLog {kind} - {label}")).bind(p.due_date).bind(competence).bind(amount).bind(&beneficiary).bind(format!("Gerado automaticamente a partir do extrato {filename}")).bind(subcategory).fetch_one(&mut *tx).await)?;
        let posting_id: i32 = db_error(r.try_get("id"))?;
        created.push(posting_id);
        // Audit is part of the same transaction as each payable.
        db_error(sqlx::query("INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,source_client,created_at) VALUES(now(),$1,'user',$2,'create','financial_posting',$3,$4,'success',$5,'web',now())")
            .bind(c).bind(&actor).bind(posting_id.to_string()).bind(format!("LisaLog {kind} - {label}")).bind(json!({"amount":amount.to_string(),"source_upload_id":id}).to_string()).execute(&mut *tx).await)?;
    }
    tx.commit().await.map_err(|_| LisaError::Internal)?;
    Ok(Json(ApplyResponse {
        upload_id: id,
        fixed_total: fixed,
        variable_total: variable,
        postings_created: created,
        message: "Extrato aplicado com sucesso em lancamentos do DRE.".into(),
    }))
}

#[derive(Serialize)]
struct Rates {
    picking_master: f64,
    picking_fracionado: f64,
    etiqueta: f64,
    impressao: f64,
    expedicao: f64,
}
async fn unit_rates(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i32>,
) -> Result<Json<Rates>> {
    let (c, _) = tenant(&headers, &s, None).await?;
    let upload = load_upload(&s.db, c, id).await?;
    if upload.lines.is_empty() {
        return Err(LisaError::NotFound);
    }
    let mut r = Rates {
        picking_master: 1.60,
        picking_fracionado: 1.28,
        etiqueta: 0.48,
        impressao: 0.48,
        expedicao: 1.60,
    };
    let mut picking = None;
    let mut picking_master = None;
    for line in upload.lines {
        let n = normalize(&line.service_name);
        let unit_price = as_f64(line.unit_price);
        if n.contains("PICKING POR CAIXA MASTER") {
            picking_master = Some(unit_price);
        } else if n.contains("PICKING POR UNIDADE FRACIONADA") {
            r.picking_fracionado = unit_price
        } else if n.contains("PICKING") && picking.is_none() {
            picking = Some(unit_price)
        }
        if n.contains("ETIQUETA") {
            r.etiqueta = unit_price
        }
        if n.contains("IMPRESSAO") {
            r.impressao = unit_price
        }
        if n.contains("EXPEDICAO POR VOLUME") || n.contains("EXPEDICAO POR CAIXA") {
            r.expedicao = unit_price
        }
    }
    r.picking_master = picking_master.or(picking).unwrap_or(r.picking_master);
    Ok(Json(r))
}
fn normalize(s: &str) -> String {
    let folded = s.chars().flat_map(char::to_lowercase).collect::<String>();
    folded
        .replace('ç', "c")
        .replace('ã', "a")
        .replace('á', "a")
        .replace('é', "e")
        .replace('ê', "e")
        .replace('í', "i")
        .replace('ó', "o")
        .replace('ô', "o")
        .replace('ú', "u")
        .to_ascii_uppercase()
}

#[derive(Deserialize, Default)]
struct ExportRequest {
    reference_label: Option<String>,
    #[serde(default)]
    line_classifications: Vec<Classification>,
}
async fn export_xlsx(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i32>,
    Json(p): Json<ExportRequest>,
) -> Result<Response> {
    let (c, _) = tenant(&headers, &s, Some("finance.lisalog_export")).await?;
    let upload = load_upload(&s.db, c, id).await?;
    if upload.lines.is_empty() {
        return Err(LisaError::Unprocessable(
            "Upload sem linhas para exportar.".into(),
        ));
    }
    let mut fixed = Decimal::ZERO;
    let mut variable = Decimal::ZERO;
    let mut ignored = Decimal::ZERO;
    let mut classes = Vec::with_capacity(upload.lines.len());
    for line in &upload.lines {
        let cls = p
            .line_classifications
            .iter()
            .find(|x| x.line_id == line.id)
            .map(|x| x.final_class.as_str())
            .unwrap_or(&line.final_class);
        if !CLASSIFICATIONS.contains(&cls) {
            return Err(LisaError::BadRequest("Classificacao invalida.".into()));
        }
        match cls {
            "fixed" => fixed += line.line_total,
            "variable" => variable += line.line_total,
            _ => ignored += line.line_total,
        }
        classes.push(cls.to_owned());
    }
    let mut workbook = Workbook::new();
    {
        let summary = workbook.add_worksheet();
        summary
            .set_name("Resumo")
            .map_err(|_| LisaError::Internal)?;
        summary
            .write_string(0, 0, "Indicador")
            .and_then(|sheet| sheet.write_string(0, 1, "Valor"))
            .map_err(|_| LisaError::Internal)?;
        let entries = [
            ("Arquivo", upload.original_filename.clone()),
            (
                "Referencia Inicio",
                upload
                    .reference_start
                    .map(|x| x.to_string())
                    .unwrap_or_default(),
            ),
            (
                "Referencia Fim",
                upload
                    .reference_end
                    .map(|x| x.to_string())
                    .unwrap_or_default(),
            ),
            ("Referencia Label", p.reference_label.unwrap_or_default()),
        ];
        for (i, (k, v)) in entries.iter().enumerate() {
            summary
                .write_string(i as u32 + 1, 0, *k)
                .map_err(|_| LisaError::Internal)?;
            summary
                .write_string(i as u32 + 1, 1, v)
                .map_err(|_| LisaError::Internal)?;
        }
        for (i, (k, v)) in [
            ("Total Extrato", upload.total_services),
            ("Total Lisa Fixo", fixed),
            ("Total Lisa Variavel", variable),
        ]
        .iter()
        .enumerate()
        {
            summary
                .write_string((i + 5) as u32, 0, *k)
                .map_err(|_| LisaError::Internal)?;
            summary
                .write_number((i + 5) as u32, 1, as_f64(*v))
                .map_err(|_| LisaError::Internal)?;
        }
        summary
            .write_string(8, 0, "Total Ignorado")
            .map_err(|_| LisaError::Internal)?;
        summary
            .write_number(8, 1, as_f64(ignored))
            .map_err(|_| LisaError::Internal)?;
        summary
            .write_string(10, 0, "Classificacao")
            .and_then(|sheet| sheet.write_string(10, 1, "Linhas"))
            .map_err(|_| LisaError::Internal)?;
        let mut counts: Vec<(&str, u32)> = Vec::new();
        for class in &classes {
            if let Some((_, count)) = counts.iter_mut().find(|(name, _)| *name == class) {
                *count += 1;
            } else {
                counts.push((class, 1));
            }
        }
        for (i, (class, count)) in counts.into_iter().enumerate() {
            let row = i as u32 + 11;
            summary
                .write_string(row, 0, class)
                .and_then(|sheet| sheet.write_number(row, 1, count))
                .map_err(|_| LisaError::Internal)?;
        }
    }
    {
        let details = workbook.add_worksheet();
        details
            .set_name("Linhas")
            .map_err(|_| LisaError::Internal)?;
        let headers_out = [
            "Servico",
            "Valor Unitario",
            "Quantidade",
            "Valor Total",
            "Classificacao Sugerida",
            "Classificacao Final",
        ];
        for (i, h) in headers_out.iter().enumerate() {
            details
                .write_string(0, i as u16, *h)
                .map_err(|_| LisaError::Internal)?;
        }
        for (i, line) in upload.lines.iter().enumerate() {
            let cls = &classes[i];
            let row = (i + 1) as u32;
            details
                .write_string(row, 0, &line.service_name)
                .map_err(|_| LisaError::Internal)?;
            details
                .write_number(row, 1, as_f64(line.unit_price))
                .map_err(|_| LisaError::Internal)?;
            details
                .write_number(row, 2, as_f64(line.quantity))
                .map_err(|_| LisaError::Internal)?;
            details
                .write_number(row, 3, as_f64(line.line_total))
                .map_err(|_| LisaError::Internal)?;
            details
                .write_string(row, 4, &line.suggested_class)
                .map_err(|_| LisaError::Internal)?;
            details
                .write_string(row, 5, cls)
                .map_err(|_| LisaError::Internal)?;
        }
    }
    let bytes = workbook.save_to_buffer().map_err(|_| LisaError::Internal)?;
    let stem = FsPath::new(&upload.original_filename)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("upload");
    let safe = stem
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '_' || c == '-' {
                c
            } else {
                '_'
            }
        })
        .collect::<String>();
    let filename = format!(
        "lisalog_{}.xlsx",
        if safe.is_empty() {
            id.to_string()
        } else {
            safe
        }
    );
    let disposition =
        axum::http::HeaderValue::from_str(&format!("attachment; filename=\"{filename}\""))
            .map_err(|_| LisaError::Internal)?;
    Response::builder()
        .status(StatusCode::OK)
        .header(
            axum::http::header::CONTENT_TYPE,
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        .header(axum::http::header::CONTENT_DISPOSITION, disposition)
        .body(Body::from(bytes))
        .map_err(|_| LisaError::Internal)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn date_and_classification_contract() {
        assert_eq!(
            parse_date(Some("2026-08-01")).unwrap(),
            Some(NaiveDate::from_ymd_opt(2026, 8, 1).unwrap())
        );
        assert!(parse_date(Some("not-date")).is_err());
        assert!(CLASSIFICATIONS.contains(&"fixed"));
        assert!(!CLASSIFICATIONS.contains(&"other"));
    }
}
