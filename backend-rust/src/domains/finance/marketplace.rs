//! Read-only marketplace finance endpoints, matching the Python contract.

use axum::{
    extract::{Path, Query, State},
    http::HeaderMap,
    routing::get,
    Json, Router,
};
use chrono::{Datelike, NaiveDate};
use rust_decimal::Decimal;
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use std::sync::Arc;

mod consolidation;

use super::{company, ApiResult, FinanceError};
use crate::AppState;

const CHOICES: &[(&str, &str)] = &[
    ("shopee", "Shopee"),
    ("amazon", "Amazon"),
    ("mercado_livre", "Mercado Livre"),
    ("magalu", "Magalu"),
    ("olist", "Olist"),
    ("madeira_madeira", "MadeiraMadeira"),
    ("site", "Site"),
    ("tiktok", "TikTok"),
];

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .merge(consolidation::router())
        .route("/api/v1/finance/marketplace/uploads", get(list_uploads))
        .route(
            "/api/v1/finance/marketplace/uploads/:upload_id",
            get(get_upload),
        )
        .route("/api/v1/finance/marketplace/summary", get(summary))
        .route("/api/v1/finance/marketplace/coverage", get(coverage))
        .route("/api/v1/finance/marketplace/gap-report", get(gap_report))
}

fn label(slug: &str) -> &str {
    CHOICES
        .iter()
        .find(|(key, _)| *key == slug)
        .map(|(_, label)| *label)
        .unwrap_or(slug)
}

fn validate_marketplace(slug: &str) -> ApiResult<()> {
    if slug == "auto" || CHOICES.iter().any(|(key, _)| *key == slug) {
        Ok(())
    } else {
        Err(FinanceError::BadRequest(format!(
            "Marketplace invalido: '{slug}'. Opcoes: {:?}",
            CHOICES.iter().map(|(key, _)| key).collect::<Vec<_>>()
        )))
    }
}

fn decimal(row: &sqlx::postgres::PgRow, name: &str) -> ApiResult<String> {
    let value: Decimal = row.try_get(name).map_err(|_| FinanceError::Internal)?;
    Ok(value.to_string())
}

fn upload_item(row: &sqlx::postgres::PgRow, confirmed: i64) -> ApiResult<Value> {
    let slug: String = row
        .try_get("marketplace")
        .map_err(|_| FinanceError::Internal)?;
    let total: i32 = row
        .try_get("total_records")
        .map_err(|_| FinanceError::Internal)?;
    let status = if confirmed == 0 {
        "none"
    } else if confirmed >= i64::from(total) {
        "confirmed"
    } else {
        "partial"
    };
    Ok(json!({
        "upload_id": i64::from(row.try_get::<i32, _>("id").map_err(|_| FinanceError::Internal)?),
        "marketplace": slug,
        "marketplace_label": label(&slug),
        "original_filename": row.try_get::<String, _>("original_filename").map_err(|_| FinanceError::Internal)?,
        "total_records": total,
        "total_faturamento": decimal(row, "total_faturamento")?,
        "total_frete": decimal(row, "total_frete")?,
        "total_comissoes": decimal(row, "total_comissoes")?,
        "total_lucro_liquido": decimal(row, "total_lucro_liquido")?,
        "created_at": row.try_get::<chrono::NaiveDateTime, _>("created_at").map_err(|_| FinanceError::Internal)?.format("%Y-%m-%dT%H:%M:%S%.f").to_string(),
        "confirmed_count": confirmed,
        "consolidation_status": status,
    }))
}

#[derive(Deserialize)]
struct UploadQuery {
    marketplace: Option<String>,
    offset: Option<i64>,
    limit: Option<i64>,
}

async fn list_uploads(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<UploadQuery>,
) -> ApiResult<Json<Vec<Value>>> {
    let company_id = company(&headers, &state).await?;
    let offset = q.offset.unwrap_or(0);
    let limit = q.limit.unwrap_or(50);
    if let Some(slug) = q.marketplace.as_deref() {
        validate_marketplace(slug)?;
    }
    let rows = sqlx::query(
        r#"SELECT u.id,u.marketplace,u.original_filename,u.total_records,
                  u.total_faturamento,u.total_frete,u.total_comissoes,u.total_lucro_liquido,u.created_at,
                  COALESCE(c.confirmed_count,0)::bigint AS confirmed_count
           FROM marketplace_sales_uploads u
           LEFT JOIN (
             SELECT consolidation_upload_id,COUNT(DISTINCT sale_id) AS confirmed_count
             FROM sale_items WHERE company_id=$1 AND consolidated_at IS NOT NULL
             GROUP BY consolidation_upload_id
           ) c ON c.consolidation_upload_id=u.id
           WHERE u.company_id=$1 AND ($2::text IS NULL OR u.marketplace=$2)
           ORDER BY u.created_at DESC OFFSET $3 LIMIT $4"#,
    ).bind(company_id).bind(q.marketplace).bind(offset).bind(limit).fetch_all(&state.db).await.map_err(|_| FinanceError::Internal)?;
    let items = rows
        .iter()
        .map(|row| upload_item(row, row.try_get("confirmed_count").unwrap_or(0)))
        .collect::<ApiResult<Vec<_>>>()?;
    Ok(Json(items))
}

async fn get_upload(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(upload_id): Path<i64>,
) -> ApiResult<Json<Value>> {
    let company_id = company(&headers, &state).await?;
    let row = sqlx::query(
        "SELECT id,marketplace,original_filename,total_records,total_faturamento,total_frete,total_comissoes,total_lucro_liquido,segregation_summary,created_at FROM marketplace_sales_uploads WHERE company_id=$1 AND id=$2",
    ).bind(company_id).bind(upload_id).fetch_optional(&state.db).await.map_err(|_| FinanceError::Internal)?.ok_or(FinanceError::NotFound)?;
    let slug: String = row
        .try_get("marketplace")
        .map_err(|_| FinanceError::Internal)?;
    let raw_summary: Option<String> = row
        .try_get("segregation_summary")
        .map_err(|_| FinanceError::Internal)?;
    let segregation: Value = raw_summary
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .filter(Value::is_array)
        .unwrap_or_else(|| json!([]));
    let records = sqlx::query(
        "SELECT order_id,product_name,sku,faturamento,frete,comissoes,lucro_liquido,contagem_pedidos,dia,mes,ano,empresa_tag,marketplace FROM marketplace_sales_records WHERE company_id=$1 AND upload_id=$2 ORDER BY id",
    ).bind(company_id).bind(upload_id).fetch_all(&state.db).await.map_err(|_| FinanceError::Internal)?;
    let records = records.iter().map(|record| -> ApiResult<Value> { Ok(json!({
        "order_id":record.try_get::<Option<String>,_>("order_id").map_err(|_|FinanceError::Internal)?,
        "product_name":record.try_get::<Option<String>,_>("product_name").map_err(|_|FinanceError::Internal)?,
        "sku":record.try_get::<Option<String>,_>("sku").map_err(|_|FinanceError::Internal)?,
        "faturamento":decimal(record,"faturamento")?,"frete":decimal(record,"frete")?,"comissoes":decimal(record,"comissoes")?,"lucro_liquido":decimal(record,"lucro_liquido")?,
        "contagem_pedidos":record.try_get::<i32,_>("contagem_pedidos").map_err(|_|FinanceError::Internal)?,
        "dia":record.try_get::<Option<i32>,_>("dia").map_err(|_|FinanceError::Internal)?,
        "mes":record.try_get::<Option<String>,_>("mes").map_err(|_|FinanceError::Internal)?,
        "ano":record.try_get::<Option<i32>,_>("ano").map_err(|_|FinanceError::Internal)?,
        "empresa_tag":record.try_get::<String,_>("empresa_tag").map_err(|_|FinanceError::Internal)?,
        "marketplace":record.try_get::<String,_>("marketplace").map_err(|_|FinanceError::Internal)?,
    })) }).collect::<ApiResult<Vec<_>>>()?;
    Ok(Json(json!({
        "upload_id":upload_id,"marketplace":slug,"marketplace_label":label(&slug),
        "original_filename":row.try_get::<String,_>("original_filename").map_err(|_|FinanceError::Internal)?,
        "total_records":row.try_get::<i32,_>("total_records").map_err(|_|FinanceError::Internal)?,
        "total_faturamento":decimal(&row,"total_faturamento")?,"total_frete":decimal(&row,"total_frete")?,"total_comissoes":decimal(&row,"total_comissoes")?,"total_lucro_liquido":decimal(&row,"total_lucro_liquido")?,
        "segregation":segregation,"records":records,
        "created_at":row.try_get::<chrono::NaiveDateTime,_>("created_at").map_err(|_|FinanceError::Internal)?.format("%Y-%m-%dT%H:%M:%S%.f").to_string(),
    })))
}

#[derive(Deserialize)]
struct SummaryQuery {
    mes: Option<String>,
    ano: Option<i32>,
}

async fn summary(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<SummaryQuery>,
) -> ApiResult<Json<Vec<Value>>> {
    let company_id = company(&headers, &state).await?;
    let rows = if q.mes.is_some() || q.ano.is_some() {
        sqlx::query(r#"SELECT marketplace,COUNT(DISTINCT upload_id)::bigint AS total_uploads,COUNT(id)::bigint AS total_records,
            COALESCE(SUM(faturamento),0)::numeric AS total_faturamento,COALESCE(SUM(frete),0)::numeric AS total_frete,
            COALESCE(SUM(comissoes),0)::numeric AS total_comissoes,COALESCE(SUM(lucro_liquido),0)::numeric AS total_lucro_liquido
            FROM marketplace_sales_records WHERE company_id=$1 AND ($2::text IS NULL OR mes=$2) AND ($3::int IS NULL OR ano=$3) GROUP BY marketplace"#)
            .bind(company_id).bind(q.mes).bind(q.ano).fetch_all(&state.db).await.map_err(|_| FinanceError::Internal)?
    } else {
        sqlx::query(r#"SELECT marketplace,COUNT(id)::bigint AS total_uploads,COALESCE(SUM(total_records),0)::bigint AS total_records,
            COALESCE(SUM(total_faturamento),0)::numeric AS total_faturamento,COALESCE(SUM(total_frete),0)::numeric AS total_frete,
            COALESCE(SUM(total_comissoes),0)::numeric AS total_comissoes,COALESCE(SUM(total_lucro_liquido),0)::numeric AS total_lucro_liquido
            FROM marketplace_sales_uploads WHERE company_id=$1 GROUP BY marketplace"#)
            .bind(company_id).fetch_all(&state.db).await.map_err(|_| FinanceError::Internal)?
    };
    let result = rows.iter().map(|row| -> ApiResult<Value> { let slug: String=row.try_get("marketplace").map_err(|_|FinanceError::Internal)?; Ok(json!({
        "marketplace":slug,"marketplace_label":label(&slug),"total_uploads":row.try_get::<i64,_>("total_uploads").map_err(|_|FinanceError::Internal)?,"total_records":row.try_get::<i64,_>("total_records").map_err(|_|FinanceError::Internal)?,
        "total_faturamento":decimal(row,"total_faturamento")?,"total_frete":decimal(row,"total_frete")?,"total_comissoes":decimal(row,"total_comissoes")?,"total_lucro_liquido":decimal(row,"total_lucro_liquido")?,
    })) }).collect::<ApiResult<Vec<_>>>()?;
    Ok(Json(result))
}

fn channels(marketplace: &str) -> Vec<String> {
    let base = match marketplace {
        "shopee" => "SHOPEE",
        "amazon" => "AMAZON",
        "mercado_livre" => "MERCADO LIVRE",
        "magalu" => "MAGALU",
        "olist" => "OLIST",
        "madeira_madeira" => "MADEIRA MADEIRA",
        "site" => "SITE",
        "tiktok" => "TIKTOK",
        other => {
            return vec![
                other.to_uppercase(),
                format!("{} ANIMO SHOP", other.to_uppercase()),
            ]
        }
    };
    let title = base
        .split(' ')
        .map(|part| {
            let mut chars = part.chars();
            chars
                .next()
                .map(|c| c.to_uppercase().to_string() + chars.as_str())
                .unwrap_or_default()
        })
        .collect::<Vec<_>>()
        .join(" ");
    let mut result = vec![
        base.to_string(),
        title.clone(),
        format!("{base} ANIMO SHOP"),
        format!("{title} Animo Shop"),
    ];
    match marketplace {
        "mercado_livre" => {
            result.extend(["ML", "ML ANIMO SHOP", "MERCADO LIVRE ANIMO SHOP"].map(str::to_owned))
        }
        "site" => result.extend(["SITE NOVO ON", "SITE NOVOON", "TRAY"].map(str::to_owned)),
        "tiktok" => {
            result.extend(["TIK TOK", "TIKTOK ANIMO SHOP", "TIKTOK NOVOON"].map(str::to_owned))
        }
        _ => (),
    }
    result.sort();
    result.dedup();
    result
}

#[derive(Deserialize)]
struct PeriodQuery {
    start_date: Option<NaiveDate>,
    end_date: Option<NaiveDate>,
    /// Optional month selectors. When the explicit range is absent, the whole
    /// month is used, ending on its real last day (28/29/30/31).
    mes: Option<String>,
    ano: Option<i32>,
    marketplace: Option<String>,
}

/// Last calendar day of `month`, computed from the following month instead of
/// assuming day 28.
pub(super) fn last_day_of_month(year: i32, month: u32) -> Option<NaiveDate> {
    let (next_year, next_month) = if month == 12 {
        (year + 1, 1)
    } else {
        (year, month + 1)
    };
    NaiveDate::from_ymd_opt(next_year, next_month, 1)?.pred_opt()
}

pub(super) fn month_bounds(year: i32, month: u32) -> Option<(NaiveDate, NaiveDate)> {
    let start = NaiveDate::from_ymd_opt(year, month, 1)?;
    Some((start, last_day_of_month(year, month)?))
}

pub(super) fn parse_month(value: &str) -> Option<u32> {
    if let Ok(number) = value.trim().parse::<u32>() {
        return (1..=12).contains(&number).then_some(number);
    }
    match value.trim().to_lowercase().as_str() {
        "janeiro" | "jan" => Some(1),
        "fevereiro" | "fev" => Some(2),
        "março" | "marco" | "mar" => Some(3),
        "abril" | "abr" => Some(4),
        "maio" | "mai" => Some(5),
        "junho" | "jun" => Some(6),
        "julho" | "jul" => Some(7),
        "agosto" | "ago" => Some(8),
        "setembro" | "set" => Some(9),
        "outubro" | "out" => Some(10),
        "novembro" | "nov" => Some(11),
        "dezembro" | "dez" => Some(12),
        _ => None,
    }
}

/// Resolves the reporting window. Explicit dates win; otherwise the selected
/// month is expanded to its real last day.
fn period_bounds(q: &PeriodQuery) -> ApiResult<(NaiveDate, NaiveDate)> {
    if let (Some(start), Some(end)) = (q.start_date, q.end_date) {
        if start > end {
            return Err(FinanceError::BadRequest(
                "start_date must be <= end_date".into(),
            ));
        }
        return Ok((start, end));
    }
    if let (Some(month), Some(year)) = (
        q.mes.as_deref().and_then(parse_month),
        q.ano.or_else(|| q.start_date.map(|date| date.year())),
    ) {
        return month_bounds(year, month).ok_or(FinanceError::Internal);
    }
    match (q.start_date, q.end_date) {
        (Some(start), None) => Ok((
            start,
            last_day_of_month(start.year(), start.month()).ok_or(FinanceError::Internal)?,
        )),
        (None, Some(end)) => Ok((
            NaiveDate::from_ymd_opt(end.year(), end.month(), 1).ok_or(FinanceError::Internal)?,
            end,
        )),
        _ => Err(FinanceError::BadRequest(
            "start_date/end_date or mes/ano is required".into(),
        )),
    }
}

async fn coverage(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<PeriodQuery>,
) -> ApiResult<Json<Value>> {
    let company_id = company(&headers, &state).await?;
    if let Some(slug) = q.marketplace.as_deref() {
        validate_marketplace(slug)?;
    }
    let (start_date, end_date) = period_bounds(&q)?;
    let names = q
        .marketplace
        .as_deref()
        .filter(|slug| *slug != "auto")
        .map(channels);
    let row = sqlx::query(
        "SELECT COALESCE(SUM(total_value),0)::numeric AS total_value,COALESCE(SUM(total_value) FILTER (WHERE consolidated_at IS NOT NULL),0)::numeric AS consolidated_value,COUNT(*)::bigint AS total_sales,COUNT(*) FILTER (WHERE consolidated_at IS NOT NULL)::bigint AS consolidated_sales FROM sales WHERE company_id=$1 AND issue_date >= $2 AND issue_date <= $3 AND ($4::text[] IS NULL OR btrim(channel)=ANY($4))",
    )
    .bind(company_id)
    .bind(start_date)
    .bind(end_date)
    .bind(names)
    .fetch_one(&state.db)
    .await
    .map_err(|_| FinanceError::Internal)?;
    let total: Decimal = row
        .try_get("total_value")
        .map_err(|_| FinanceError::Internal)?;
    let consolidated: Decimal = row
        .try_get("consolidated_value")
        .map_err(|_| FinanceError::Internal)?;
    let total_sales: i64 = row
        .try_get("total_sales")
        .map_err(|_| FinanceError::Internal)?;
    let consolidated_count: i64 = row
        .try_get("consolidated_sales")
        .map_err(|_| FinanceError::Internal)?;
    let pct = if total > Decimal::ZERO {
        (consolidated / total * Decimal::from(100)).round_dp(1)
    } else {
        Decimal::ZERO
    };
    Ok(Json(
        json!({"start_date":start_date.to_string(),"end_date":end_date.to_string(),"total_revenue":total.round_dp(2).to_string().parse::<f64>().unwrap_or(0.0),"consolidated_revenue":consolidated.round_dp(2).to_string().parse::<f64>().unwrap_or(0.0),"coverage_pct":pct.to_string().parse::<f64>().unwrap_or(0.0),"total_sales":total_sales,"consolidated_sales":consolidated_count}),
    ))
}

async fn gap_report(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<PeriodQuery>,
) -> ApiResult<Json<Value>> {
    let company_id = company(&headers, &state).await?;
    let slug = q
        .marketplace
        .as_deref()
        .ok_or_else(|| FinanceError::BadRequest("marketplace is required".into()))?;
    validate_marketplace(slug)?;
    let (start_date, end_date) = period_bounds(&q)?;
    let names = channels(slug);
    let rows = sqlx::query(
        "WITH scoped AS (SELECT id,erp_order_id,marketplace_order_id,issue_date,total_value::numeric AS total_value,channel,status,consolidated_at FROM sales WHERE company_id=$1 AND issue_date >= $2 AND issue_date <= $3 AND btrim(channel)=ANY($4)),counts AS (SELECT COUNT(*)::bigint AS total_erp_sales,COUNT(*) FILTER (WHERE consolidated_at IS NOT NULL)::bigint AS consolidated_sales FROM scoped) SELECT c.total_erp_sales,c.consolidated_sales,s.id,s.erp_order_id,s.marketplace_order_id,s.issue_date,s.total_value,s.channel,s.status FROM counts c LEFT JOIN scoped s ON s.consolidated_at IS NULL ORDER BY s.issue_date DESC",
    )
    .bind(company_id)
    .bind(start_date)
    .bind(end_date)
    .bind(names)
    .fetch_all(&state.db)
    .await
    .map_err(|_| FinanceError::Internal)?;
    let first = rows.first().ok_or(FinanceError::Internal)?;
    let total_erp_sales: i64 = first
        .try_get("total_erp_sales")
        .map_err(|_| FinanceError::Internal)?;
    let consolidated: i64 = first
        .try_get("consolidated_sales")
        .map_err(|_| FinanceError::Internal)?;
    let mut items = Vec::new();
    for row in &rows {
        let Some(sale_id) = row
            .try_get::<Option<i32>, _>("id")
            .map_err(|_| FinanceError::Internal)?
        else {
            continue;
        };
        let value: Decimal = row
            .try_get("total_value")
            .map_err(|_| FinanceError::Internal)?;
        items.push(json!({
            "sale_id":i64::from(sale_id),"erp_order_id":i64::from(row.try_get::<i32,_>("erp_order_id").map_err(|_|FinanceError::Internal)?),"marketplace_order_id":row.try_get::<Option<String>,_>("marketplace_order_id").map_err(|_|FinanceError::Internal)?,"issue_date":row.try_get::<NaiveDate,_>("issue_date").map_err(|_|FinanceError::Internal)?.to_string(),"total_value":value.to_string().parse::<f64>().unwrap_or(0.0),"channel":row.try_get::<String,_>("channel").map_err(|_|FinanceError::Internal)?,"status":row.try_get::<String,_>("status").map_err(|_|FinanceError::Internal)?,"posicao":Value::Null
    }));
    }
    Ok(Json(
        json!({"marketplace":slug,"start_date":start_date.to_string(),"end_date":end_date.to_string(),"total_erp_sales":total_erp_sales,"consolidated_sales":consolidated,"gap_sales":items.len(),"items":items}),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn month_bounds_use_the_real_last_day() {
        for (year, month, day) in [(2026, 1, 31), (2026, 2, 28), (2028, 2, 29), (2026, 4, 30)] {
            let (start, end) = month_bounds(year, month).unwrap();
            assert_eq!(start.day(), 1);
            assert_eq!(end.day(), day, "unexpected last day for {year}-{month}");
        }
    }

    #[test]
    fn period_query_expands_selected_month_and_rejects_inverted_range() {
        let query = PeriodQuery {
            start_date: None,
            end_date: None,
            mes: Some("Fevereiro".into()),
            ano: Some(2028),
            marketplace: Some("shopee".into()),
        };
        let (start, end) = period_bounds(&query).unwrap();
        assert_eq!(start, NaiveDate::from_ymd_opt(2028, 2, 1).unwrap());
        assert_eq!(end, NaiveDate::from_ymd_opt(2028, 2, 29).unwrap());

        let inverted = PeriodQuery {
            start_date: Some(NaiveDate::from_ymd_opt(2026, 3, 10).unwrap()),
            end_date: Some(NaiveDate::from_ymd_opt(2026, 3, 1).unwrap()),
            mes: None,
            ano: None,
            marketplace: Some("shopee".into()),
        };
        assert!(period_bounds(&inverted).is_err());
    }

    #[test]
    fn period_query_accepts_numeric_month_and_explicit_dates() {
        let query = PeriodQuery {
            start_date: None,
            end_date: None,
            mes: Some("04".into()),
            ano: Some(2026),
            marketplace: None,
        };
        let (_, end) = period_bounds(&query).unwrap();
        assert_eq!(end, NaiveDate::from_ymd_opt(2026, 4, 30).unwrap());

        let explicit = PeriodQuery {
            start_date: Some(NaiveDate::from_ymd_opt(2026, 4, 3).unwrap()),
            end_date: Some(NaiveDate::from_ymd_opt(2026, 4, 9).unwrap()),
            mes: Some("01".into()),
            ano: Some(2020),
            marketplace: None,
        };
        assert_eq!(
            period_bounds(&explicit).unwrap(),
            (
                NaiveDate::from_ymd_opt(2026, 4, 3).unwrap(),
                NaiveDate::from_ymd_opt(2026, 4, 9).unwrap()
            )
        );
    }
}
