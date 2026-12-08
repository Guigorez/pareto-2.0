use axum::{
    extract::{Path, Query, State},
    http::{header, HeaderMap, HeaderValue, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Json, Router,
};
use chrono::{Datelike, Duration, FixedOffset, NaiveDate, Utc};
use jsonwebtoken::{decode, encode, Algorithm, DecodingKey, EncodingKey, Header, Validation};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    collections::BTreeMap,
    env,
    sync::Arc,
    time::{SystemTime, UNIX_EPOCH},
};

use crate::{ApiError, AppState};

const DOWNLOAD_TTL_SECONDS: i64 = 900;
const DOWNLOAD_TYPE: &str = "marketing_excel_download";
const XLSX_MIME: &str = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(
            "/api/v1/bot-query/marketing/export-excel",
            get(export_excel),
        )
        .route(
            "/api/v1/bot-query/marketing/export-excel/download",
            get(download_query),
        )
        .route(
            "/api/v1/bot-query/marketing/export-excel/download/:token/:filename",
            get(download_path),
        )
        .route("/api/v1/bot-query/marketing/guidance", get(guidance))
}

fn bad(message: impl Into<String>) -> ApiError {
    ApiError::BadRequest(message.into())
}

#[derive(Deserialize)]
struct ExportQuery {
    start_date: Option<NaiveDate>,
    end_date: Option<NaiveDate>,
    product_sku: Option<String>,
    channel: Option<String>,
    response_format: Option<String>,
    include_base64: Option<bool>,
}

#[derive(Deserialize)]
struct TokenQuery {
    token: String,
}

#[derive(Serialize, Deserialize)]
struct DownloadClaims {
    t: String,
    c: i64,
    s: String,
    e: String,
    iat: usize,
    exp: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    k: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    m: Option<String>,
}

fn signing_key() -> Result<Vec<u8>, ApiError> {
    let secret = env::var("SECRET_KEY").map_err(|_| ApiError::Internal)?;
    Ok(Sha256::digest(format!("pareto:marketing_excel_download:{secret}").as_bytes()).to_vec())
}

fn create_token(
    company: i64,
    start: NaiveDate,
    end: NaiveDate,
    sku: Option<String>,
    channel: Option<String>,
) -> Result<String, ApiError> {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|_| ApiError::Internal)?
        .as_secs() as usize;
    let claims = DownloadClaims {
        t: DOWNLOAD_TYPE.into(),
        c: company,
        s: start.to_string(),
        e: end.to_string(),
        iat: now,
        exp: now + DOWNLOAD_TTL_SECONDS as usize,
        k: sku,
        m: channel,
    };
    encode(
        &Header::new(Algorithm::HS256),
        &claims,
        &EncodingKey::from_secret(&signing_key()?),
    )
    .map_err(|_| ApiError::Internal)
}

fn verify_token(token: &str) -> Result<DownloadClaims, ApiError> {
    let key = signing_key().map_err(|_| ApiError::Unauthorized)?;
    let mut validation = Validation::new(Algorithm::HS256);
    validation.leeway = 0;
    let claims = decode::<DownloadClaims>(token, &DecodingKey::from_secret(&key), &validation)
        .map_err(|_| ApiError::Unauthorized)?
        .claims;
    if claims.t != DOWNLOAD_TYPE {
        return Err(ApiError::Unauthorized);
    }
    NaiveDate::parse_from_str(&claims.s, "%Y-%m-%d").map_err(|_| ApiError::Unauthorized)?;
    NaiveDate::parse_from_str(&claims.e, "%Y-%m-%d").map_err(|_| ApiError::Unauthorized)?;
    Ok(claims)
}

fn validate_export(
    q: &ExportQuery,
) -> Result<(NaiveDate, NaiveDate, Option<String>, Option<String>), ApiError> {
    let today = Utc::now()
        .with_timezone(&FixedOffset::west_opt(3 * 3600).expect("UTC-03"))
        .date_naive();
    let start = q.start_date.unwrap_or(today);
    let end = q.end_date.unwrap_or(start);
    if start > end || (end - start).num_days() >= 366 {
        return Err(bad("Período inválido ou superior a 366 dias."));
    }
    let sku = match q.product_sku.as_deref() {
        Some(raw) if raw.len() > 120 => {
            return Err(bad("product_sku excede o tamanho máximo permitido."))
        }
        Some(raw) if raw.trim().is_empty() => None,
        Some(raw) => Some(raw.trim().to_owned()),
        None => None,
    };
    let channel = match q.channel.as_deref() {
        Some(raw) if raw.len() > 80 => {
            return Err(bad("channel excede o tamanho máximo permitido."))
        }
        Some(raw) if raw.trim().is_empty() => return Err(bad("channel não pode estar vazio.")),
        Some(raw) => Some(raw.trim().to_uppercase()),
        None => None,
    };
    if let Some(format) = q.response_format.as_deref() {
        if format != "base64" && format != "binary" {
            return Err(bad("response_format must be base64 or binary"));
        }
    }
    Ok((start, end, sku, channel))
}

fn normalize_channel(raw: &str) -> String {
    let clean = raw
        .trim()
        .to_uppercase()
        .replace(" ANIMO SHOP", "")
        .replace(" ANIMO FILIAL", "");
    if [
        "MERCADO LIVRE",
        "MERCADO_LIVRE",
        "MERCADO",
        "MERCADOLIVRE",
        "ML ADS",
        "MERCADO LIVRE ADS",
    ]
    .contains(&clean.as_str())
        || clean.starts_with("MERCADO LIVRE")
        || clean.starts_with("MERCADOLIVRE")
        || clean.starts_with("MERCADO_LIVRE")
    {
        "ML".into()
    } else if ["SITE NOVO ON", "SITE NOVOON", "TRAY", "SITE"].contains(&clean.as_str()) {
        "SITE".into()
    } else if clean.starts_with("TIKTOK") || clean.starts_with("TIK TOK") {
        "TIKTOK".into()
    } else if clean.starts_with("SHOPEE") {
        "SHOPEE".into()
    } else if clean.starts_with("MAGALU") || clean.starts_with("MAGAZINE") {
        "MAGALU".into()
    } else if clean.starts_with("AMAZON") {
        "AMAZON".into()
    } else {
        clean
    }
}

#[derive(Default, Clone)]
struct Totals {
    spend: f64,
    ads_revenue: f64,
    sales: f64,
    ads_orders: i64,
    orders: i64,
}
impl Totals {
    fn add(&mut self, day: &Value) {
        self.spend += day["spent"].as_f64().unwrap_or(0.0);
        self.ads_revenue += day["revenue"].as_f64().unwrap_or(0.0);
        self.sales += day["total_sales_revenue"].as_f64().unwrap_or(0.0);
        self.ads_orders += day["orders_with_ads"].as_i64().unwrap_or(0);
        self.orders += day["total_orders"].as_i64().unwrap_or(0);
    }
    fn value(&self) -> Value {
        json!({"spent":round2(self.spend),"ads_orders":self.ads_orders,"total_orders":self.orders,"ads_revenue":round2(self.ads_revenue),"total_revenue":round2(self.sales),"acos_percent":if self.ads_revenue>0.0 {Some(round2(self.spend/self.ads_revenue*100.0))} else {None::<f64>},"tacos_percent":if self.sales>0.0 {Some(round2(self.spend/self.sales*100.0))} else {None::<f64>}})
    }
}
fn round2(v: f64) -> f64 {
    (v * 100.0).round_ties_even() / 100.0
}

async fn export_data(
    state: &AppState,
    company: i64,
    start: NaiveDate,
    end: NaiveDate,
    sku: Option<&str>,
    channel: Option<&str>,
) -> Result<(Vec<Value>, Vec<Value>, Vec<String>, Vec<u8>, Value, Value), ApiError> {
    let monday = |d: NaiveDate| d - Duration::days(d.weekday().num_days_from_monday() as i64);
    let mut rows = Vec::new();
    let mut week = monday(start);
    while week <= end {
        rows.extend(
            crate::domains::intelligence::ads::weekly::build_grid(&state.db, company, week, sku)
                .await
                .map_err(|_| ApiError::Internal)?,
        );
        week += Duration::days(7);
    }
    let norm_channel = channel.map(normalize_channel);
    let mut active_by_channel: BTreeMap<String, Totals> = BTreeMap::new();
    let mut month_by_channel: BTreeMap<String, Totals> = BTreeMap::new();
    let today = Utc::now()
        .with_timezone(&FixedOffset::west_opt(3 * 3600).expect("UTC-03"))
        .date_naive();
    let month_start = today.with_day(1).unwrap_or(today);
    let month_end = if end > today && end.year() == today.year() && end.month() == today.month() {
        end
    } else {
        today
    };
    let mut active_rows = Vec::new();
    let mut month_rows = Vec::new();
    for row in rows {
        let code = normalize_channel(
            row["marketplace"]
                .as_str()
                .or(row["channel"].as_str())
                .unwrap_or("GLOBAL"),
        );
        if norm_channel.as_deref().is_some_and(|c| c != code) {
            continue;
        }
        let days: Vec<Value> = row["days"]
            .as_array()
            .cloned()
            .unwrap_or_default()
            .into_iter()
            .filter(|d| {
                d["date"]
                    .as_str()
                    .and_then(|s| NaiveDate::parse_from_str(s, "%Y-%m-%d").ok())
                    .is_some_and(|d| d >= start && d <= end)
            })
            .collect();
        if days.is_empty() {
            continue;
        }
        let mut total = Totals::default();
        for d in &days {
            total.add(d);
        }
        let mut out = row.clone();
        out["marketplace"] = json!(code);
        out["period_spent"] = json!(round2(total.spend));
        out["period_revenue"] = json!(round2(total.ads_revenue));
        out["period_total_sales_revenue"] = json!(round2(total.sales));
        out["days"] = json!(days);
        active_by_channel
            .entry(code.clone())
            .or_default()
            .add_all(&total);
        active_rows.push(out);
    }
    let mut month_week = monday(month_start);
    while month_week <= month_end {
        for mut row in crate::domains::intelligence::ads::weekly::build_grid(
            &state.db, company, month_week, sku,
        )
        .await
        .map_err(|_| ApiError::Internal)?
        {
            let code = normalize_channel(
                row["marketplace"]
                    .as_str()
                    .or(row["channel"].as_str())
                    .unwrap_or("GLOBAL"),
            );
            if norm_channel.as_deref().is_some_and(|c| c != code) {
                continue;
            }
            let days: Vec<Value> = row["days"]
                .as_array()
                .cloned()
                .unwrap_or_default()
                .into_iter()
                .filter(|d| {
                    d["date"]
                        .as_str()
                        .and_then(|s| NaiveDate::parse_from_str(s, "%Y-%m-%d").ok())
                        .is_some_and(|d| d >= month_start && d <= month_end)
                })
                .collect();
            if days.is_empty() {
                continue;
            }
            let mut mt = Totals::default();
            for d in &days {
                mt.add(d);
            }
            month_by_channel
                .entry(code.clone())
                .or_default()
                .add_all(&mt);
            row["marketplace"] = json!(code);
            row["days"] = json!(days);
            month_rows.push(row);
        }
        month_week += Duration::days(7);
    }
    let mut total = Totals::default();
    for t in active_by_channel.values() {
        total.add_all(t);
    }
    let mut current_total = Totals::default();
    for t in month_by_channel.values() {
        current_total.add_all(t);
    }
    let channels: Vec<String> = active_by_channel.keys().cloned().collect();
    let sheets = vec![
        "Dados".into(),
        "Geral".into(),
        "Shopee".into(),
        "Mercado Livre".into(),
        "TikTok".into(),
        "Mês - Por Canal".into(),
        "Mês - Por Produto".into(),
    ];
    let xlsx = super::marketing_workbook::build(&active_rows, &month_rows, start, end, month_start, month_end)?;
    let summary = json!({"totals":total.value(),"by_channel":active_by_channel.iter().map(|(k,v)|json!({"channel":channel_label(k),"channel_code":k,"spent":round2(v.spend),"ads_orders":v.ads_orders,"total_orders":v.orders,"ads_revenue":round2(v.ads_revenue),"total_revenue":round2(v.sales),"acos_percent":if v.ads_revenue>0.0 {Some(round2(v.spend/v.ads_revenue*100.0))} else {None::<f64>},"tacos_percent":if v.sales>0.0 {Some(round2(v.spend/v.sales*100.0))} else {None::<f64>}})).collect::<Vec<_>>()});
    let month_summary = json!({"totals":current_total.value(),"by_channel":month_by_channel.iter().map(|(k,v)|json!({"channel":channel_label(k),"channel_code":k,"spent":round2(v.spend),"ads_orders":v.ads_orders,"total_orders":v.orders,"ads_revenue":round2(v.ads_revenue),"total_revenue":round2(v.sales),"acos_percent":if v.ads_revenue>0.0 {Some(round2(v.spend/v.ads_revenue*100.0))} else {None::<f64>},"tacos_percent":if v.sales>0.0 {Some(round2(v.spend/v.sales*100.0))} else {None::<f64>}})).collect::<Vec<_>>()});
    let _ = channels;
    Ok((
        active_rows,
        month_rows,
        sheets,
        xlsx,
        summary,
        month_summary,
    ))
}
impl Totals {
    fn add_all(&mut self, other: &Totals) {
        self.spend += other.spend;
        self.ads_revenue += other.ads_revenue;
        self.sales += other.sales;
        self.ads_orders += other.ads_orders;
        self.orders += other.orders;
    }
}
fn channel_label(code: &str) -> &'static str {
    match code {
        "ML" => "Mercado Livre",
        "SHOPEE" => "Shopee",
        "TIKTOK" => "TikTok",
        "AMAZON" => "Amazon",
        "MAGALU" => "Magalu",
        "SITE" => "Site",
        _ => "Global",
    }
}

async fn export_excel(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<ExportQuery>,
) -> Result<Response, ApiError> {
    let (start, end, sku, channel) = validate_export(&q)?;
    let company = crate::authorized_company_for_bot_query(&headers, &state, "GET").await?;
    let (active, month, sheets, xlsx, period_summary, current_month_summary) = export_data(
        &state,
        company,
        start,
        end,
        sku.as_deref(),
        channel.as_deref(),
    )
    .await?;
    let filename = format!(
        "Ads {} Geral.xlsx",
        if start == end {
            start.format("%d-%m").to_string()
        } else {
            format!("{} a {}", start.format("%d-%m"), end.format("%d-%m"))
        }
    );
    let response_format = q.response_format.as_deref().unwrap_or("base64");
    if response_format == "binary" {
        return binary_response(&filename, xlsx, false);
    }
    let token = create_token(
        company,
        start,
        end,
        sku.clone(),
        channel.as_deref().map(normalize_channel),
    )?;
    let today = Utc::now()
        .with_timezone(&FixedOffset::west_opt(3 * 3600).unwrap())
        .date_naive();
    let month_start = today.with_day(1).unwrap_or(today);
    let month_end = if end > today && end.year() == today.year() && end.month() == today.month() {
        end
    } else {
        today
    };
    let download_url = format!(
        "{}/api/v1/bot-query/marketing/export-excel/download/{token}/{}",
        public_origin(&headers),
        filename.replace(' ', "_")
    );
    let mut result = json!({"company_id":company,"filename":filename,"mime_type":XLSX_MIME,"size_bytes":xlsx.len(),"period":{"start":start,"end":end,"inclusive":true},"current_month_period":{"start":month_start,"end":month_end,"inclusive":true},"channel":channel.as_deref().map(normalize_channel).unwrap_or_else(||"ALL".into()),"sku":sku,"sheets":sheets,"rows_count":active.len(),"month_rows_count":month.len(),"period_summary":period_summary,"current_month_summary":current_month_summary,"download_url":download_url,"download_url_expires_in_seconds":DOWNLOAD_TTL_SECONDS,"read_only":true});
    if q.include_base64.unwrap_or(false) {
        result["file_base64"] = json!(base64_encode(&xlsx));
    }
    Ok((
        StatusCode::OK,
        [(header::CONTENT_TYPE, "application/json")],
        Json(result),
    )
        .into_response())
}
fn base64_encode(data: &[u8]) -> String {
    const T: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut o = String::new();
    for c in data.chunks(3) {
        let a = c[0] as usize;
        let b = *c.get(1).unwrap_or(&0) as usize;
        let d = *c.get(2).unwrap_or(&0) as usize;
        o.push(T[a >> 2] as char);
        o.push(T[((a & 3) << 4) | (b >> 4)] as char);
        o.push(if c.len() > 1 {
            T[((b & 15) << 2) | (d >> 6)] as char
        } else {
            '='
        });
        o.push(if c.len() > 2 { T[d & 63] as char } else { '=' });
    }
    o
}

fn public_origin(headers: &HeaderMap) -> String {
    let forwarded_proto = headers
        .get("x-forwarded-proto")
        .and_then(|v| v.to_str().ok())
        .map(str::trim)
        .filter(|v| !v.is_empty());
    let forwarded_host = headers
        .get("x-forwarded-host")
        .or_else(|| headers.get(header::HOST))
        .and_then(|v| v.to_str().ok())
        .map(str::trim)
        .filter(|v| !v.is_empty());
    if let (Some(proto), Some(host)) = (forwarded_proto, forwarded_host) {
        return format!("{proto}://{host}").trim_end_matches('/').to_owned();
    }
    if let Ok(resource) = env::var("PARETO_MCP_HTTP_RESOURCE_URL") {
        let resource = resource.trim();
        if let Some((scheme, rest)) = resource.split_once("://") {
            if !scheme.is_empty() && !rest.is_empty() {
                let host = rest.split('/').next().unwrap_or_default();
                if !host.is_empty() {
                    return format!("{scheme}://{host}");
                }
            }
        }
    }
    forwarded_host
        .map(|host| format!("http://{host}"))
        .unwrap_or_else(|| "http://localhost".into())
}
fn binary_response(filename: &str, bytes: Vec<u8>, no_store: bool) -> Result<Response, ApiError> {
    let mut response = (StatusCode::OK, bytes).into_response();
    response
        .headers_mut()
        .insert(header::CONTENT_TYPE, HeaderValue::from_static(XLSX_MIME));
    let value = format!(
        "attachment; filename=\"{}\"",
        filename.replace(['\r', '\n', '"'], "_")
    );
    response.headers_mut().insert(
        header::CONTENT_DISPOSITION,
        HeaderValue::from_str(&value).map_err(|_| ApiError::Internal)?,
    );
    if no_store {
        response
            .headers_mut()
            .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    }
    Ok(response)
}

async fn download_query(
    State(state): State<Arc<AppState>>,
    Query(q): Query<TokenQuery>,
) -> Result<Response, ApiError> {
    serve_download(&state, &q.token).await
}
async fn download_path(
    State(state): State<Arc<AppState>>,
    Path((token, _filename)): Path<(String, String)>,
) -> Result<Response, ApiError> {
    serve_download(&state, &token).await
}
async fn serve_download(state: &AppState, token: &str) -> Result<Response, ApiError> {
    let claims = verify_token(token)?;
    let start =
        NaiveDate::parse_from_str(&claims.s, "%Y-%m-%d").map_err(|_| ApiError::Unauthorized)?;
    let end =
        NaiveDate::parse_from_str(&claims.e, "%Y-%m-%d").map_err(|_| ApiError::Unauthorized)?;
    if start > end || (end - start).num_days() >= 366 {
        return Err(ApiError::Unauthorized);
    }
    let active = sqlx::query_scalar::<_, bool>("SELECT is_active FROM companies WHERE id=$1")
        .bind(claims.c)
        .fetch_optional(&state.db)
        .await
        .map_err(|_| ApiError::Internal)?;
    if active != Some(true) {
        return Err(ApiError::Forbidden);
    }
    let (_, _, _, xlsx, _, _) = export_data(
        state,
        claims.c,
        start,
        end,
        claims.k.as_deref(),
        claims.m.as_deref(),
    )
    .await?;
    let filename = format!(
        "Ads {} Geral.xlsx",
        if start == end {
            start.format("%d-%m").to_string()
        } else {
            format!("{} a {}", start.format("%d-%m"), end.format("%d-%m"))
        }
    );
    binary_response(&filename, xlsx, true)
}

#[derive(Deserialize)]
struct GuidanceQuery {
    sku: Option<String>,
    channel: Option<String>,
    period: Option<String>,
    include_safety_profiles: Option<bool>,
    window_days: Option<i32>,
    include_daily_snapshots: Option<bool>,
    start_date: Option<NaiveDate>,
    end_date: Option<NaiveDate>,
}
async fn guidance(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<GuidanceQuery>,
) -> Result<Json<Value>, ApiError> {
    let company = crate::authorized_company_for_bot_query(&headers, &state, "GET").await?;
    let sku = q.sku.as_deref().map(str::trim).filter(|s| !s.is_empty());
    if q.sku.as_deref().is_some_and(|s| s.len() > 120) {
        return Err(bad("sku excede o tamanho máximo permitido."));
    }
    let channel = q.channel.as_deref().unwrap_or("geral").trim();
    let channel = if channel.is_empty() { "geral" } else { channel };
    if channel.len() > 80 {
        return Err(bad("channel excede o tamanho máximo permitido."));
    }
    let period = q.period.as_deref().unwrap_or_else(|| "");
    let period = if period.is_empty() {
        Utc::now().date_naive().format("%Y-%m").to_string()
    } else {
        period.trim().to_owned()
    };
    if period.len() > 16 {
        return Err(bad("period excede o tamanho máximo permitido."));
    }
    let window = q.window_days.unwrap_or(90);
    if !(7..=365).contains(&window) {
        return Err(bad("window_days must be between 7 and 365"));
    }
    if (q.include_daily_snapshots.unwrap_or(false) || q.include_safety_profiles.unwrap_or(true))
        && q.start_date
            .zip(q.end_date)
            .is_some_and(|(s, e)| s > e || (e - s).num_days() >= 366)
    {
        return Err(bad("Período de snapshots inválido ou superior a 366 dias."));
    }
    let signals = if let Some(sku) = sku {
        vec![
            crate::domains::intelligence::ads::guidance::load_signal(
                &state.db, company, sku, channel, &period,
            )
            .await?,
        ]
    } else {
        let skus=sqlx::query_scalar::<_,String>("SELECT DISTINCT sku FROM inventory WHERE company_id=$1 AND sku IS NOT NULL AND sku <> '' LIMIT 50").bind(company).fetch_all(&state.db).await.map_err(|_|ApiError::Internal)?;
        let mut signals = Vec::new();
        for sku in skus {
            signals.push(
                crate::domains::intelligence::ads::guidance::load_signal(
                    &state.db, company, &sku, channel, &period,
                )
                .await?,
            );
        }
        signals.sort_by_key(|s| match s["state"].as_str() {
            Some("DECIDE") => 0,
            Some("INVESTIGATE") => 1,
            _ => 2,
        });
        signals
    };
    let safety_channel = if channel.eq_ignore_ascii_case("geral") {
        None
    } else {
        Some(normalize_channel(channel))
    };
    let safety_profiles = if q.include_safety_profiles.unwrap_or(true) {
        sqlx::query_scalar::<_,Value>("SELECT to_jsonb(p) FROM ads_safety_profile p WHERE company_id=$1 AND window_days=$2 AND ($3::text IS NULL OR product_sku=$3) AND ($4::text IS NULL OR channel=$4) ORDER BY suggested_buffer_percent DESC,product_sku")
            .bind(company).bind(window).bind(sku).bind(safety_channel.as_deref()).fetch_all(&state.db).await.map_err(|_|ApiError::Internal)?
    } else {
        Vec::new()
    };
    let mut daily_snapshots = Vec::new();
    if q.include_daily_snapshots.unwrap_or(false) {
        let today = Utc::now()
            .with_timezone(&FixedOffset::west_opt(3 * 3600).unwrap())
            .date_naive();
        let start = q
            .start_date
            .unwrap_or_else(|| today.with_day(1).unwrap_or(today));
        let end = q.end_date.unwrap_or(today);
        if start > end || (end - start).num_days() >= 366 {
            return Err(bad("Período de snapshots inválido ou superior a 366 dias."));
        }
        daily_snapshots=sqlx::query_scalar::<_,Value>("SELECT jsonb_build_object('id',id,'snapshot_date',snapshot_date,'ads_group_id',ads_group_id,'product_sku',product_sku,'channel',channel,'marketplace',marketplace,'budget_amount',budget_amount,'spent_amount',spent_amount,'gross_orders',gross_orders,'gross_orders_with_ads',gross_orders_with_ads,'gross_revenue',gross_revenue,'valid_orders',valid_orders,'valid_orders_with_ads',valid_orders_with_ads,'valid_revenue',valid_revenue,'cancelled_orders',cancelled_orders,'cancelled_revenue',cancelled_revenue,'acos_gross',acos_gross,'acos_valid',acos_valid,'tacos_gross',tacos_gross,'tacos_valid',tacos_valid,'safety_buffer_percent',safety_buffer_percent,'acos_adjusted',acos_adjusted,'tacos_adjusted',tacos_adjusted,'status',status,'calc_version',calc_version,'created_at',created_at,'updated_at',updated_at,'last_reprocessed_at',last_reprocessed_at) FROM ads_daily_snapshots WHERE company_id=$1 AND snapshot_date BETWEEN $2 AND $3 AND ($4::text IS NULL OR product_sku=$4) AND ($5::text IS NULL OR channel=$5) ORDER BY snapshot_date,product_sku")
            .bind(company).bind(start).bind(end).bind(sku).bind(safety_channel.as_deref()).fetch_all(&state.db).await.map_err(|_|ApiError::Internal)?;
        if daily_snapshots.is_empty() {
            let mut tx = state.db.begin().await.map_err(|_| ApiError::Internal)?;
            daily_snapshots = crate::domains::intelligence::ads::snapshots::rebuild(
                &mut tx,
                company,
                start,
                end,
                sku,
                safety_channel.as_deref(),
            )
            .await
            .map_err(|_| ApiError::Internal)?;
            tx.commit().await.map_err(|_| ApiError::Internal)?;
        }
    }
    Ok(Json(
        json!({"company_id":company,"period":period,"channel":channel,"sku":sku,"guidance":signals,"safety_profiles":safety_profiles,"daily_snapshots":daily_snapshots,"read_only":true}),
    ))
}
