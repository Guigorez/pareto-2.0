//! TikTok Ads import preview, reconciliation and confirmation.
use crate::{authorized_actor, AppState};
use axum::{
    extract::{DefaultBodyLimit, Multipart, Query, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    routing::post,
    Json, Router,
};
use chrono::NaiveDate;
use regex::Regex;
use serde::Deserialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use sqlx::{PgConnection, PgPool, Row};
use std::{
    collections::{BTreeMap, BTreeSet, HashMap},
    sync::{Arc, OnceLock},
};

const MAX_UPLOAD: usize = 20 * 1024 * 1024;
type ApiResult<T> = Result<T, Response>;

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/ads/upload/tiktok/preview", post(preview))
        .route("/api/v1/ads/upload/tiktok", post(confirm))
        .layer(DefaultBodyLimit::max(MAX_UPLOAD + 64 * 1024))
}

#[derive(Deserialize)]
struct Options {
    spend_date: Option<String>,
    resolution: Option<String>,
    distinct: Option<bool>,
    preview_token: Option<String>,
    replace_policy: Option<String>,
}

fn fail(status: StatusCode, detail: impl Into<String>) -> Response {
    (status, Json(json!({ "detail": detail.into() }))).into_response()
}

fn bad(detail: impl Into<String>) -> Response {
    fail(StatusCode::BAD_REQUEST, detail)
}

fn internal() -> Response {
    fail(StatusCode::INTERNAL_SERVER_ERROR, "internal server error")
}

fn db<T>(r: Result<T, sqlx::Error>) -> ApiResult<T> {
    r.map_err(|e| {
        tracing::error!(%e, "TikTok Ads import query failed");
        internal()
    })
}

fn parse_spend_date(raw: Option<&str>) -> ApiResult<Option<NaiveDate>> {
    let Some(text) = raw.map(str::trim).filter(|s| !s.is_empty()) else {
        return Ok(None);
    };
    NaiveDate::parse_from_str(text, "%Y-%m-%d")
        .ok()
        .filter(|d| d.to_string() == text)
        .map(Some)
        .ok_or_else(|| fail(StatusCode::UNPROCESSABLE_ENTITY, "Data inválida. Use YYYY-MM-DD."))
}

async fn preview(
    State(s): State<Arc<AppState>>,
    h: axum::http::HeaderMap,
    Query(o): Query<Options>,
    mut form: Multipart,
) -> ApiResult<Json<Value>> {
    let actor = authorized_actor(&h, &s)
        .await
        .map_err(IntoResponse::into_response)?;
    if !actor.is_superuser {
        require_import(&s.db, actor.company_id, &actor.user_id).await?;
    }
    let spend_date = parse_spend_date(o.spend_date.as_deref())?;
    let resolution = o.resolution.unwrap_or_else(|| "update".into());
    if !["update", "merge", "replace"].contains(&resolution.as_str()) {
        return Err(bad(
            "Escolha atualizar a origem, unificar origens distintas ou substituir os dados do dia.",
        ));
    }
    let distinct = o.distinct.unwrap_or(false);
    let (filename, bytes) = receive(&mut form).await?;
    let ext = validate_extension(&filename)?;
    let rows = crate::domains::finance::read_tabular_rows(&filename, &bytes).map_err(bad)?;
    let parsed = parse_tiktok_rows(&rows, &filename, spend_date).map_err(bad)?;
    let mut conn = db(s.db.acquire().await)?;
    let mut result = plan(
        &mut conn,
        actor.company_id,
        &filename,
        parsed,
        &resolution,
        distinct,
    )
    .await?;
    if let Some(obj) = result.as_object_mut() {
        obj.remove("_writer");
        obj.remove("_operations");
        obj.remove("_skipped");
        obj.remove("_semantic");
        let token = obj
            .get("reconciliation")
            .and_then(|value| value.get("preview_token"))
            .cloned();
        if let Some(token) = token {
            obj.insert("preview_token".into(), token);
        }
    }
    audit_preview(
        &mut conn,
        &h,
        actor.company_id,
        &actor.user_id,
        &filename,
        &ext,
        &result,
    )
    .await?;
    Ok(Json(result))
}

async fn confirm(
    State(s): State<Arc<AppState>>,
    h: axum::http::HeaderMap,
    Query(o): Query<Options>,
    mut form: Multipart,
) -> ApiResult<Json<Value>> {
    let actor = authorized_actor(&h, &s)
        .await
        .map_err(IntoResponse::into_response)?;
    if !actor.is_superuser {
        require_import(&s.db, actor.company_id, &actor.user_id).await?;
    }
    let spend_date = parse_spend_date(o.spend_date.as_deref())?;
    if o.resolution
        .as_deref()
        .is_some_and(|value| !["update", "merge", "replace"].contains(&value))
    {
        return Err(fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Resolução de importação inválida.",
        ));
    }
    let resolution = o
        .resolution
        .or(o.replace_policy)
        .filter(|v| ["update", "merge", "replace"].contains(&v.as_str()))
        .unwrap_or_else(|| "update".into());
    let distinct = o.distinct.unwrap_or(false);
    let expected = o.preview_token.unwrap_or_default();
    let (filename, bytes) = receive(&mut form).await?;
    let ext = validate_extension(&filename)?;
    let rows = crate::domains::finance::read_tabular_rows(&filename, &bytes).map_err(bad)?;
    let parsed = parse_tiktok_rows(&rows, &filename, spend_date).map_err(bad)?;

    let company = actor.company_id;
    let mut tx = db(s.db.begin().await)?;
    let mut hasher = Sha256::new();
    hasher.update(format!("ads-import:{company}").as_bytes());
    let digest_bytes = hasher.finalize();
    let lock = i64::from_be_bytes(digest_bytes[..8].try_into().unwrap());
    db(sqlx::query("SELECT pg_advisory_xact_lock($1)")
        .bind(lock)
        .execute(&mut *tx)
        .await)?;

    let result = plan(&mut tx, company, &filename, parsed, &resolution, distinct).await?;
    if !expected.is_empty()
        && result["reconciliation"]["preview_token"].as_str() != Some(expected.as_str())
    {
        return Err(fail(
            StatusCode::CONFLICT,
            "Os dados ou a escolha mudaram. Gere uma nova prévia antes de confirmar.",
        ));
    }
    let errors = result["reconciliation"]["errors"]
        .as_array()
        .cloned()
        .unwrap_or_default();
    if !errors.is_empty() {
        return Err(bad(errors
            .iter()
            .filter_map(Value::as_str)
            .collect::<Vec<_>>()
            .join(" ")));
    }
    let writer = result["_writer"].as_array().ok_or_else(internal)?;
    let operations = result["_operations"].as_array().ok_or_else(internal)?;
    let skipped = result["_skipped"].as_u64().ok_or_else(internal)?;
    let day = NaiveDate::parse_from_str(
        result["summary"]["period_start"].as_str().unwrap_or(""),
        "%Y-%m-%d",
    )
    .map_err(|_| bad("Data de referência inválida."))?;

    let batch = if operations.is_empty() {
        None
    } else {
        let sha = format!("{:x}", Sha256::digest(&bytes));
        let semantic = result["_semantic"].as_str().ok_or_else(internal)?;
        let changes = json!({
            "sources": operations,
            "totals": result["reconciliation"]["rows"],
        })
        .to_string();
        Some(db(sqlx::query_scalar::<_, i64>(
            "INSERT INTO ads_import_batches(company_id,channel,spend_date,filename,file_sha256,semantic_sha256,resolution,distinct_sources_confirmed,changes_json,created_at)
             VALUES($1,'TIKTOK',$2,$3,$4,$5,$6,$7,$8,now()) RETURNING id::bigint",
        )
        .bind(company)
        .bind(day)
        .bind(&filename)
        .bind(sha)
        .bind(semantic)
        .bind(&resolution)
        .bind(distinct)
        .bind(changes)
        .fetch_one(&mut *tx)
        .await)?)
    };

    let inserted = operations
        .iter()
        .filter(|item| item["old"].is_null())
        .count();
    let updated = operations.len() - inserted;
    let inserted_skus: BTreeSet<_> = operations
        .iter()
        .filter(|item| item["old"].is_null())
        .filter_map(|item| item["sku"].as_str())
        .collect();
    let updated_skus: BTreeSet<_> = operations
        .iter()
        .filter(|item| !item["old"].is_null())
        .filter_map(|item| item["sku"].as_str())
        .collect();
    let total_spent = operations
        .iter()
        .filter_map(|item| item["data"]["spent"].as_i64())
        .sum::<i64>() as f64
        / 100.;
    let total_gmv = operations
        .iter()
        .filter_map(|item| item["data"]["revenue"].as_i64())
        .sum::<i64>() as f64
        / 100.;

    let group_ids: Vec<i64> = writer
        .iter()
        .filter_map(|item| item["group_id"].as_i64())
        .collect::<BTreeSet<_>>()
        .into_iter()
        .collect();
    let mut group_members: HashMap<i64, Vec<String>> = HashMap::new();
    if !group_ids.is_empty() {
        for row in db(sqlx::query(
            "SELECT group_id::bigint AS group_id, btrim(product_sku) AS sku FROM ads_product_group_items WHERE company_id=$1 AND group_id=ANY($2) AND btrim(product_sku)<>'' ORDER BY group_id, is_primary DESC, id",
        )
        .bind(company)
        .bind(&group_ids)
        .fetch_all(&mut *tx)
        .await)?
        {
            let group_id: i64 = db(row.try_get("group_id"))?;
            let member: String = db(row.try_get("sku"))?;
            group_members.entry(group_id).or_default().push(member);
        }
    }
    let mut retired_ids: Vec<i64> = Vec::new();
    let mut pending_contributions: Vec<PendingContribution> = Vec::new();
    let mut contribution_index: HashMap<(String, String), usize> = HashMap::new();
    for item in writer {
        let sku = item["sku"].as_str().unwrap_or("");
        let after = &item["after"];
        let retired = item["retired"].as_array().ok_or_else(internal)?;
        retired_ids.extend(retired.iter().filter_map(Value::as_i64));
        let category = item["category"].as_str().ok_or_else(internal)?;
        let existing: Option<i64> = db(sqlx::query_scalar(
            "SELECT id::bigint FROM ad_spend WHERE company_id=$1 AND btrim(product_sku)=$2 AND channel='TIKTOK' AND spend_date=$3 ORDER BY id LIMIT 1 FOR UPDATE",
        )
        .bind(company)
        .bind(sku)
        .bind(day)
        .fetch_optional(&mut *tx)
        .await)?;

        let id = if let Some(id) = existing {
            db(sqlx::query(
                "UPDATE ad_spend SET ads_group_id=coalesce($1,ads_group_id),marketplace='TIKTOK',ads_category=$2,spent=$3,revenue=$4,impressions=$5,clicks=$6,orders_with_ads=$7,items_sold=$8,add_to_cart=$9,import_managed=true,updated_at=now() WHERE id=$10 AND company_id=$11",
            )
            .bind(item["group_id"].as_i64())
            .bind(category)
            .bind(after["spent"].as_f64().unwrap_or(0.))
            .bind(after["revenue"].as_f64().unwrap_or(0.))
            .bind(after["impressions"].as_i64().unwrap_or(0))
            .bind(after["clicks"].as_i64().unwrap_or(0))
            .bind(after["orders"].as_i64().unwrap_or(0))
            .bind(after["items_sold"].as_i64().unwrap_or(0))
            .bind(after["add_to_cart"].as_i64().unwrap_or(0))
            .bind(id)
            .bind(company)
            .execute(&mut *tx)
            .await)?;
            id
        } else {
            db(sqlx::query_scalar(
                "INSERT INTO ad_spend(company_id,ads_group_id,product_sku,channel,spend_date,marketplace,ads_category,budget,spent,orders_with_ads,total_orders,impressions,clicks,revenue,items_sold,add_to_cart,import_managed,created_at,updated_at)
                 VALUES($1,$2,$3,'TIKTOK',$4,'TIKTOK',$5,0,$6,$7,0,$8,$9,$10,$11,$12,true,now(),now()) RETURNING id::bigint",
            )
            .bind(company)
            .bind(item["group_id"].as_i64())
            .bind(sku)
            .bind(day)
            .bind(category)
            .bind(after["spent"].as_f64().unwrap_or(0.))
            .bind(after["orders"].as_i64().unwrap_or(0))
            .bind(after["impressions"].as_i64().unwrap_or(0))
            .bind(after["clicks"].as_i64().unwrap_or(0))
            .bind(after["revenue"].as_f64().unwrap_or(0.))
            .bind(after["items_sold"].as_i64().unwrap_or(0))
            .bind(after["add_to_cart"].as_i64().unwrap_or(0))
            .fetch_one(&mut *tx)
            .await)?
        };

        let mut members = item["group_id"]
            .as_i64()
            .and_then(|group| group_members.get(&group).cloned())
            .unwrap_or_default();
        if members.is_empty() {
            members.push(sku.to_owned());
        }
        let spend = super::weekly::SpendResponse {
            id,
            ads_group_id: item["group_id"].as_i64(),
            product_sku: sku.to_owned(),
            channel: "TIKTOK".into(),
            spend_date: day,
            budget: 0.,
            spent: after["spent"].as_f64().unwrap_or(0.),
            orders_with_ads: after["orders"].as_i64().unwrap_or(0),
            total_orders: 0,
            marketplace: Some("TIKTOK".into()),
        };
        if spend.orders_with_ads > 0 {
            super::weekly::apply_ads_cost(&mut tx, company, &members, &spend).await?;
        }
        for source in item["writes"].as_array().ok_or_else(internal)? {
            let metrics = source["data"].to_string();
            let source_key = source["source_key"].as_str().unwrap_or("").to_owned();
            let external_id = source["external_id"].as_str().unwrap_or("").to_owned();
            let report_type = source["kind"]
                .as_str()
                .unwrap_or("TIKTOK_PRODUCT")
                .to_owned();
            let key = (source_key.clone(), external_id.clone());
            if let Some(&index) = contribution_index.get(&key) {
                let pending = &mut pending_contributions[index];
                pending.sku = sku.to_owned();
                pending.ad_spend_id = id;
                pending.report_type = report_type;
                pending.metrics_json = metrics;
                pending.writes += 1;
            } else {
                contribution_index.insert(key, pending_contributions.len());
                pending_contributions.push(PendingContribution {
                    source_key,
                    external_id,
                    sku: sku.to_owned(),
                    ad_spend_id: id,
                    report_type,
                    metrics_json: metrics,
                    writes: 1,
                });
            }
        }
    }
    if !retired_ids.is_empty() {
        db(sqlx::query(
            "DELETE FROM ads_import_contributions WHERE company_id=$1 AND channel='TIKTOK' AND spend_date=$2 AND id::bigint=ANY($3)",
        )
        .bind(company)
        .bind(day)
        .bind(&retired_ids)
        .execute(&mut *tx)
        .await)?;
    }
    if !pending_contributions.is_empty() {
        let source_keys: Vec<String> = pending_contributions
            .iter()
            .map(|item| item.source_key.clone())
            .collect();
        let external_ids: Vec<String> = pending_contributions
            .iter()
            .map(|item| item.external_id.clone())
            .collect();
        let skus: Vec<String> = pending_contributions
            .iter()
            .map(|item| item.sku.clone())
            .collect();
        let ad_spend_ids: Vec<i64> = pending_contributions
            .iter()
            .map(|item| item.ad_spend_id)
            .collect();
        let report_types: Vec<String> = pending_contributions
            .iter()
            .map(|item| item.report_type.clone())
            .collect();
        let writes: Vec<i64> = pending_contributions
            .iter()
            .map(|item| item.writes)
            .collect();
        let metrics_jsons: Vec<String> = pending_contributions
            .iter()
            .map(|item| item.metrics_json.clone())
            .collect();
        db(sqlx::query(
            r#"INSERT INTO ads_import_contributions(company_id,channel,spend_date,source_key,external_id,product_sku,ad_spend_id,batch_id,report_type,revision,metrics_json)
               SELECT $1,'TIKTOK',$2,t.source_key,t.external_id,t.product_sku,t.ad_spend_id,$3,t.report_type,t.revision_inc::integer,t.metrics_json
               FROM UNNEST($4::text[],$5::text[],$6::text[],$7::bigint[],$8::text[],$9::bigint[],$10::text[])
               AS t(source_key,external_id,product_sku,ad_spend_id,report_type,revision_inc,metrics_json)
               ON CONFLICT(company_id,channel,spend_date,source_key,external_id)
               DO UPDATE SET product_sku=EXCLUDED.product_sku,ad_spend_id=EXCLUDED.ad_spend_id,batch_id=EXCLUDED.batch_id,report_type=EXCLUDED.report_type,revision=ads_import_contributions.revision+EXCLUDED.revision,metrics_json=EXCLUDED.metrics_json"#,
        )
        .bind(company)
        .bind(day)
        .bind(batch)
        .bind(&source_keys)
        .bind(&external_ids)
        .bind(&skus)
        .bind(&ad_spend_ids)
        .bind(&report_types)
        .bind(&writes)
        .bind(&metrics_jsons)
        .execute(&mut *tx)
        .await)?;
    }

    db(sqlx::query(
        r#"INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,entity_label_snapshot,changes_json,metadata_json,source_client,request_id,outcome,created_at)
           VALUES(now(),$1,'user',$2,(SELECT name FROM "user" WHERE id=$2),'sales.ads_csv_uploaded','ad_spend',$3,$4,$5,'web',$6,'success',now())"#,
    )
    .bind(company)
    .bind(&actor.user_id)
    .bind(&filename)
    .bind(
        json!({
            "period": day,
            "inserted_count": inserted,
            "unmapped_count": result["unmapped_products"].as_array().map(Vec::len).unwrap_or(0),
            "replace_policy": resolution,
            "report_type": result["summary"]["report_type"],
        })
        .to_string(),
    )
    .bind(json!({ "filename": filename, "format": ext, "provider": "tiktok" }).to_string())
    .bind(h.get("x-request-id").and_then(|v| v.to_str().ok()))
    .execute(&mut *tx)
    .await)?;

    db(tx.commit().await)?;
    Ok(Json(json!({
        "success": true,
        "period": day,
        "report_type": result["summary"]["report_type"],
        "inserted_count": inserted,
        "updated_count": updated,
        "skipped_count": skipped,
        "no_changes": operations.is_empty(),
        "replace_policy": resolution,
        "batch_id": batch,
        "total_spent": total_spent,
        "total_gmv": total_gmv,
        "unmapped_products": result["unmapped_products"],
        "overlap_notes": [],
        "updated_skus": updated_skus,
        "inserted_skus": inserted_skus,
    })))
}

fn validate_extension(filename: &str) -> ApiResult<String> {
    let ext = filename
        .rsplit_once('.')
        .map(|(_, e)| e.to_ascii_lowercase())
        .unwrap_or_default();
    if ext == "xls" {
        return Err(bad(
            "Formato binário legado .xls não é suportado. Exporte em .xlsx ou .csv.",
        ));
    }
    if !["csv", "xlsx"].contains(&ext.as_str()) {
        return Err(bad(
            "Arquivo deve ser CSV ou XLSX (.xlsx). Formato binário legado .xls não é suportado.",
        ));
    }
    Ok(ext)
}

async fn receive(form: &mut Multipart) -> ApiResult<(String, Vec<u8>)> {
    while let Some(f) = form
        .next_field()
        .await
        .map_err(|_| bad("Multipart inválido."))?
    {
        if f.name() != Some("file") {
            continue;
        }
        let name = f.file_name().unwrap_or("tiktok_upload.xlsx").to_owned();
        let bytes = f
            .bytes()
            .await
            .map_err(|_| bad("Não foi possível ler o arquivo enviado."))?;
        if bytes.is_empty() {
            return Err(bad("Arquivo vazio."));
        }
        if bytes.len() > MAX_UPLOAD {
            return Err(bad("Arquivo muito grande. Máximo: 20 MB"));
        }
        return Ok((name, bytes.to_vec()));
    }
    Err(bad("Campo file obrigatório."))
}

async fn require_import(pool: &PgPool, company: i64, user_id: &str) -> ApiResult<()> {
    let allowed = db(sqlx::query_scalar::<_, bool>(
        r#"
        SELECT EXISTS(
            SELECT 1 FROM user_companies uc
            WHERE uc.company_id=$1 AND uc.user_id=$2
              AND lower(uc.role) IN ('admin','administrator','administrador')
        )
        OR EXISTS(
            SELECT 1 FROM user_access_role_assignments ua
            JOIN access_roles r ON r.id=ua.role_id AND r.company_id=ua.company_id AND r.is_active
            JOIN access_role_capabilities rc ON rc.role_id=r.id
            JOIN access_capabilities c ON c.id=rc.capability_id AND c.key='marketing.ads_import'
            WHERE ua.company_id=$1 AND ua.user_id=$2 AND ua.is_active
              AND r.default_scope IN ('company','global')
              AND (ua.starts_at IS NULL OR ua.starts_at<=now())
              AND (ua.ends_at IS NULL OR ua.ends_at>now())
        )
        OR EXISTS(
            SELECT 1 FROM user_responsibility_assignments ua
            JOIN operational_responsibilities r ON r.id=ua.responsibility_id AND r.company_id=ua.company_id AND r.is_active
            JOIN responsibility_capabilities rc ON rc.responsibility_id=r.id
            JOIN access_capabilities c ON c.id=rc.capability_id AND c.key='marketing.ads_import'
            WHERE ua.company_id=$1 AND ua.user_id=$2 AND ua.is_active
              AND (
                r.default_scope IN ('company','global')
                OR (r.default_scope='team' AND (
                  r.team_id IN (SELECT m.team_id FROM organization_team_memberships m WHERE m.company_id=$1 AND m.user_id=ua.user_id AND m.is_active)
                  OR r.team_id IN (SELECT tm.team_id FROM team_members tm JOIN team_companies tc ON tc.team_id=tm.team_id WHERE tc.company_id=$1 AND tm.user_id=ua.user_id)
                ))
              )
              AND (ua.starts_at IS NULL OR ua.starts_at<=now())
              AND (ua.ends_at IS NULL OR ua.ends_at>now())
        )
        "#,
    )
    .bind(company)
    .bind(user_id)
    .fetch_one(pool)
    .await)?;
    if allowed {
        Ok(())
    } else {
        Err(fail(
            StatusCode::FORBIDDEN,
            "permission denied: marketing.ads_import",
        ))
    }
}

#[derive(Debug, Clone)]
struct TikTokMetrics {
    spent: f64,
    revenue: f64,
    impressions: i64,
    clicks: i64,
    items_sold: i64,
    orders: i64,
    add_to_cart: i64,
    platform_roas: Option<f64>,
}

#[derive(Debug, Clone)]
struct TikTokItemRow {
    product_id: String,
    name: String,
    status: String,
    metrics: TikTokMetrics,
    source_row: BTreeMap<String, String>,
}

#[derive(Debug, Clone)]
struct TikTokAggregateRow {
    name: String,
    product_id: String,
    spent: f64,
    gmv: f64,
    impressions: i64,
    clicks: i64,
    orders: i64,
}

#[derive(Debug, Clone)]
struct TikTokInput {
    total_file_rows: usize,
    start_date: Option<NaiveDate>,
    end_date: Option<NaiveDate>,
    is_multi_day: bool,
    date_error: Option<String>,
    date_source: &'static str,
    has_revenue_column: bool,
    items: Vec<TikTokItemRow>,
    aggregates: Vec<TikTokAggregateRow>,
}

fn normalize_label(value: &str) -> String {
    value
        .trim()
        .to_lowercase()
        .chars()
        .map(|c| match c {
            'á' | 'à' | 'â' | 'ã' | 'ä' | 'Á' | 'À' | 'Â' | 'Ã' | 'Ä' => 'a',
            'é' | 'è' | 'ê' | 'ë' | 'É' | 'È' | 'Ê' | 'Ë' => 'e',
            'í' | 'ì' | 'î' | 'ï' | 'Í' | 'Ì' | 'Î' | 'Ï' => 'i',
            'ó' | 'ò' | 'ô' | 'õ' | 'ö' | 'Ó' | 'Ò' | 'Ô' | 'Õ' | 'Ö' => 'o',
            'ú' | 'ù' | 'û' | 'ü' | 'Ú' | 'Ù' | 'Û' | 'Ü' => 'u',
            'ç' | 'Ç' => 'c',
            'ñ' | 'Ñ' => 'n',
            other => other,
        })
        .collect()
}

fn safe_float(raw: &str) -> f64 {
    let mut value = raw
        .trim()
        .replace("R$", "")
        .replace('%', "")
        .trim()
        .to_owned();
    if value.is_empty() || value == "-" {
        return 0.0;
    }
    if value.contains('.') && value.contains(',') {
        if value.rfind(',') > value.rfind('.') {
            value = value.replace('.', "").replace(',', ".");
        } else {
            value = value.replace(',', "");
        }
    } else if value.contains(',') {
        let parts: Vec<_> = value.split(',').collect();
        value = if parts.last().map(|s| s.len()) == Some(3) && parts.len() > 1 {
            value.replace(',', "")
        } else {
            value.replace(',', ".")
        };
    } else if value.contains('.') {
        let parts: Vec<_> = value.split('.').collect();
        if parts.last().map(|s| s.len()) == Some(3) && parts.len() > 1 {
            value = value.replace('.', "");
        }
    }
    value.parse::<f64>().unwrap_or(0.0)
}

fn safe_int(raw: &str) -> i64 {
    safe_float(raw) as i64
}

fn has_non_digit_bounds(text: &str, start: usize, end: usize) -> bool {
    let before_ok = start == 0 || !text[..start].chars().next_back().is_some_and(|c| c.is_ascii_digit());
    let after_ok = end == text.len() || !text[end..].chars().next().is_some_and(|c| c.is_ascii_digit());
    before_ok && after_ok
}

fn extract_tiktok_date(raw: &str) -> (Option<NaiveDate>, Option<NaiveDate>, bool, Option<String>) {
    static ISO_RE: OnceLock<Regex> = OnceLock::new();
    static BR_RE: OnceLock<Regex> = OnceLock::new();
    static COMPACT_RE: OnceLock<Regex> = OnceLock::new();

    let clean_name = raw.trim();
    if clean_name.is_empty() {
        return (None, None, false, None);
    }

    let iso_re = ISO_RE.get_or_init(|| {
        Regex::new(r"(20\d{2})[-_/.](0[1-9]|1[0-2])[-_/.](0[1-9]|[12]\d|3[01])").unwrap()
    });
    let br_re = BR_RE.get_or_init(|| {
        Regex::new(r"(0[1-9]|[12]\d|3[01])[-_/.](0[1-9]|1[0-2])[-_/.](20\d{2})").unwrap()
    });
    let compact_re = COMPACT_RE.get_or_init(|| {
        Regex::new(r"(20\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])").unwrap()
    });

    let mut candidates = Vec::new();
    for cap in iso_re.captures_iter(clean_name) {
        let m = cap.get(0).unwrap();
        if !has_non_digit_bounds(clean_name, m.start(), m.end()) {
            continue;
        }
        if let (Ok(y), Ok(mth), Ok(d)) = (
            cap[1].parse::<i32>(),
            cap[2].parse::<u32>(),
            cap[3].parse::<u32>(),
        ) {
            if let Some(dt) = NaiveDate::from_ymd_opt(y, mth, d) {
                candidates.push(dt);
            }
        }
    }

    if candidates.is_empty() {
        for cap in br_re.captures_iter(clean_name) {
            let m = cap.get(0).unwrap();
            if !has_non_digit_bounds(clean_name, m.start(), m.end()) {
                continue;
            }
            if let (Ok(d), Ok(mth), Ok(y)) = (
                cap[1].parse::<u32>(),
                cap[2].parse::<u32>(),
                cap[3].parse::<i32>(),
            ) {
                if let Some(dt) = NaiveDate::from_ymd_opt(y, mth, d) {
                    candidates.push(dt);
                }
            }
        }
    }

    if candidates.is_empty() {
        for cap in compact_re.captures_iter(clean_name) {
            let m = cap.get(0).unwrap();
            if !has_non_digit_bounds(clean_name, m.start(), m.end()) {
                continue;
            }
            if let (Ok(y), Ok(mth), Ok(d)) = (
                cap[1].parse::<i32>(),
                cap[2].parse::<u32>(),
                cap[3].parse::<u32>(),
            ) {
                if let Some(dt) = NaiveDate::from_ymd_opt(y, mth, d) {
                    candidates.push(dt);
                }
            }
        }
    }

    if candidates.is_empty() {
        return (None, None, false, None);
    }

    let mut start_date = candidates[0];
    let mut end_date = *candidates.last().unwrap();
    let is_multi_day = start_date != end_date;
    let date_error = if is_multi_day {
        if start_date > end_date {
            std::mem::swap(&mut start_date, &mut end_date);
        }
        Some(format!(
            "Período agregado de múltiplos dias ({} a {}) detectado no nome do arquivo. Exporte relatórios com granularidade de um único dia.",
            start_date.format("%d/%m/%Y"),
            end_date.format("%d/%m/%Y")
        ))
    } else {
        None
    };

    (Some(start_date), Some(end_date), is_multi_day, date_error)
}

fn is_revenue_column(normalized_col: &str) -> bool {
    let excluded = ["taxa", "custo", "rate", "cost"];
    ["receita", "gmv", "vendas", "revenue"]
        .iter()
        .any(|tok| normalized_col.contains(tok))
        && !excluded.iter().any(|ex| normalized_col.contains(ex))
}

fn select_metric(
    columns: &[(String, String)],
    predicate: &dyn Fn(&str) -> bool,
    default: Option<&str>,
) -> Result<Option<String>, String> {
    static PLACED_RE: OnceLock<Regex> = OnceLock::new();
    static PAID_RE: OnceLock<Regex> = OnceLock::new();
    static CONFIRMED_RE: OnceLock<Regex> = OnceLock::new();

    let placed_re = PLACED_RE.get_or_init(|| Regex::new(r"\bplaced\b|realizad").unwrap());
    let paid_re = PAID_RE.get_or_init(|| Regex::new(r"\bpaid\b|\bpag[oa]s?\b").unwrap());
    let confirmed_re =
        CONFIRMED_RE.get_or_init(|| Regex::new(r"\bconfirmed\b|confirmad").unwrap());

    let candidates: Vec<_> = columns
        .iter()
        .filter(|(label, _)| predicate(label))
        .collect();
    if candidates.is_empty() {
        return Ok(default.map(str::to_owned));
    }
    let mut families = BTreeSet::new();
    for (label, _) in &candidates {
        let family = if placed_re.is_match(label) {
            "placed"
        } else if paid_re.is_match(label) {
            "paid"
        } else if confirmed_re.is_match(label) {
            "confirmed"
        } else {
            "unspecified"
        };
        families.insert(family);
    }
    if families.len() > 1 {
        return Err("Relatório com métricas de pedidos realizados, pagos ou confirmados misturadas. Exporte apenas uma dessas bases para importar os resultados sem ambiguidade.".into());
    }
    let direct: Vec<_> = candidates
        .iter()
        .copied()
        .filter(|(label, _)| label.contains("diret") || label.contains("direct"))
        .collect();
    let selected = if direct.is_empty() {
        candidates
    } else {
        direct
    };
    let values: BTreeSet<u64> = selected
        .iter()
        .map(|(_, value)| safe_float(value).to_bits())
        .collect();
    if values.len() > 1 {
        return Err("Relatório com colunas conflitantes para a mesma métrica de Ads.".into());
    }
    Ok(Some(selected[0].1.clone()))
}

fn parse_tiktok_metrics(row: &BTreeMap<String, String>) -> Result<TikTokMetrics, String> {
    static ROAS_ROI_RE: OnceLock<Regex> = OnceLock::new();
    let roas_roi_re = ROAS_ROI_RE.get_or_init(|| Regex::new(r"\b(roas|roi)\b").unwrap());

    let columns: Vec<(String, String)> = row
        .iter()
        .map(|(k, v)| (normalize_label(k), v.trim().to_owned()))
        .collect();
    let excluded = ["taxa", "custo", "rate", "cost"];
    let pick = |predicate: &dyn Fn(&str) -> bool, default: Option<&str>| {
        select_metric(&columns, predicate, default)
    };

    let spent = safe_float(
        pick(
            &|k| ["despesas", "custo", "investimento", "cost", "ad cost"].contains(&k),
            Some("0"),
        )?
        .as_deref()
        .unwrap_or("0"),
    );
    let impressions = safe_int(
        pick(&|k| ["impressoes", "impressions"].contains(&k), Some("0"))?
            .as_deref()
            .unwrap_or("0"),
    );
    let clicks = safe_int(
        pick(&|k| ["cliques", "clicks"].contains(&k), Some("0"))?
            .as_deref()
            .unwrap_or("0"),
    );
    let items_sold = safe_int(
        pick(
            &|k| k.contains("itens vendidos") || k.contains("items sold"),
            Some("0"),
        )?
        .as_deref()
        .unwrap_or("0"),
    );
    let orders_val = pick(
        &|k| {
            (k.contains("convers") || k.contains("pedido") || k.contains("order"))
                && !excluded.iter().any(|x| k.contains(x))
        },
        None,
    )?;
    let revenue = safe_float(
        pick(&|k| is_revenue_column(k), Some("0"))?
            .as_deref()
            .unwrap_or("0"),
    );
    let add_to_cart = safe_int(
        pick(
            &|k| {
                (k.contains("carrinho") || k.contains("add to cart"))
                    && !excluded.iter().any(|x| k.contains(x))
            },
            Some("0"),
        )?
        .as_deref()
        .unwrap_or("0"),
    );
    let roas = pick(&|k| roas_roi_re.is_match(k), None)?;

    Ok(TikTokMetrics {
        spent,
        revenue,
        impressions,
        clicks,
        items_sold,
        orders: orders_val.map(|v| safe_int(&v)).unwrap_or(items_sold),
        add_to_cart,
        platform_roas: roas.filter(|v| v != "-").map(|v| safe_float(&v)),
    })
}

fn find_tiktok_column(header: &[String], exact: &[&str], contains: &str) -> Option<usize> {
    header.iter().position(|col| {
        let norm = normalize_label(col);
        exact.contains(&norm.as_str()) || (!contains.is_empty() && norm.contains(contains))
    })
}

fn parse_tiktok_rows(
    raw_rows: &[Vec<String>],
    filename: &str,
    spend_date: Option<NaiveDate>,
) -> Result<TikTokInput, String> {
    if raw_rows.is_empty() {
        return Err("Arquivo vazio ou sem dados legíveis.".into());
    }

    let mut period_str: Option<String> = None;
    let mut found_header: Option<(usize, Vec<String>)> = None;

    for (idx, row) in raw_rows.iter().enumerate() {
        if row.is_empty() {
            continue;
        }
        let first_col_clean = row[0].trim().trim_start_matches('\u{feff}');
        let first_col_norm = normalize_label(first_col_clean);

        if first_col_norm.starts_with("periodo")
            || first_col_norm.starts_with("period")
            || first_col_norm.starts_with("data")
        {
            if let Some(second) = row.get(1).map(|s| s.trim()).filter(|s| !s.is_empty()) {
                period_str = Some(second.to_owned());
            } else if let Some((_, rhs)) = first_col_clean.split_once(':') {
                let rhs = rhs.trim();
                if !rhs.is_empty() {
                    period_str = Some(rhs.to_owned());
                }
            }
        }

        let normalized_cols: Vec<String> = row
            .iter()
            .filter(|s| !s.trim().is_empty())
            .map(|s| normalize_label(s))
            .collect();
        let has_product_id = normalized_cols.iter().any(|c| {
            ["id do produto", "id de produto", "product id", "id do item"].contains(&c.as_str())
                || c.contains("id do produto")
        });
        let has_name = normalized_cols.iter().any(|c| {
            ["nome do produto", "product name", "nome do item"].contains(&c.as_str())
                || c.contains("nome do produto")
        });
        if has_product_id && has_name {
            found_header = Some((
                idx,
                row.iter()
                    .map(|c| c.trim().trim_start_matches('\u{feff}').to_owned())
                    .collect(),
            ));
            break;
        }
    }

    let (header_index, header) = found_header.ok_or_else(|| {
        "Cabeçalho da tabela TikTok não encontrado (esperado 'Nome do produto' e 'ID do produto').".to_owned()
    })?;

    let (fn_start, fn_end, fn_multi, fn_error) = extract_tiktok_date(filename);
    let (start_date, end_date, is_multi_day, date_error, date_source) =
        if fn_multi && fn_start.is_some() && fn_end.is_some() {
            (fn_start, fn_end, true, fn_error, "filename")
        } else if let Some(sd) = spend_date {
            (Some(sd), Some(sd), false, None, "manual")
        } else if fn_start.is_some() {
            (fn_start, fn_end, false, None, "filename")
        } else if let Some(ref ps) = period_str {
            let (p_start, p_end, p_multi, p_error) = extract_tiktok_date(ps);
            let source = if p_start.is_some() {
                "metadata"
            } else {
                "missing"
            };
            let err = if p_start.is_none() && p_error.is_none() {
                Some("Data não identificada no arquivo nem no nome da planilha. Informe a data manualmente.".into())
            } else {
                p_error
            };
            (p_start, p_end, p_multi, err, source)
        } else {
            (
                None,
                None,
                false,
                Some("Data não identificada no nome do arquivo. Selecione a data dos dados manualmente.".into()),
                "missing",
            )
        };

    let has_revenue_column = header.iter().any(|col| is_revenue_column(&normalize_label(col)));
    let id_col = find_tiktok_column(
        &header,
        &["id do produto", "id de produto", "product id", "id do item"],
        "id do produto",
    );
    let name_col = find_tiktok_column(
        &header,
        &["nome do produto", "product name", "nome do item"],
        "nome do produto",
    );
    let status_col = find_tiktok_column(&header, &["status", "situacao"], "");

    let mut aggregates = Vec::new();
    let mut items: Vec<TikTokItemRow> = Vec::new();
    let mut item_index_by_id: HashMap<String, usize> = HashMap::new();

    for row in raw_rows.iter().skip(header_index + 1) {
        if row.is_empty() || row.iter().all(|c| c.trim().is_empty()) {
            continue;
        }
        let source_row: BTreeMap<String, String> =
            header.iter().cloned().zip(row.iter().cloned()).collect();
        let tiktok_id = id_col
            .and_then(|i| row.get(i))
            .map(|v| v.trim().to_owned())
            .unwrap_or_default();
        let ad_name = name_col
            .and_then(|i| row.get(i))
            .map(|v| v.trim().to_owned())
            .unwrap_or_default();
        let status = status_col
            .and_then(|i| row.get(i))
            .map(|v| v.trim().to_owned())
            .unwrap_or_default();

        let metrics = parse_tiktok_metrics(&source_row)?;
        let is_aggregate = tiktok_id.is_empty()
            || tiktok_id == "-"
            || ["total", "resumo", "summary"].contains(&ad_name.to_lowercase().as_str());

        if is_aggregate {
            aggregates.push(TikTokAggregateRow {
                name: if ad_name.is_empty() {
                    "Resumo TikTok Ads".into()
                } else {
                    ad_name
                },
                product_id: if tiktok_id.is_empty() {
                    "-".into()
                } else {
                    tiktok_id
                },
                spent: metrics.spent,
                gmv: metrics.revenue,
                impressions: metrics.impressions,
                clicks: metrics.clicks,
                orders: metrics.orders,
            });
            continue;
        }

        if metrics.spent == 0.0
            && metrics.revenue == 0.0
            && metrics.orders == 0
            && metrics.items_sold == 0
            && metrics.impressions == 0
            && metrics.clicks == 0
            && metrics.add_to_cart == 0
        {
            continue;
        }

        if let Some(&existing_idx) = item_index_by_id.get(&tiktok_id) {
            let ex = &mut items[existing_idx].metrics;
            ex.spent = ((ex.spent + metrics.spent) * 100.0).round() / 100.0;
            ex.revenue = ((ex.revenue + metrics.revenue) * 100.0).round() / 100.0;
            ex.impressions += metrics.impressions;
            ex.clicks += metrics.clicks;
            ex.items_sold += metrics.items_sold;
            ex.orders += metrics.orders;
            ex.add_to_cart += metrics.add_to_cart;
        } else {
            let idx = items.len();
            item_index_by_id.insert(tiktok_id.clone(), idx);
            items.push(TikTokItemRow {
                name: if ad_name.is_empty() {
                    format!("TikTok ID {tiktok_id}")
                } else {
                    ad_name
                },
                product_id: tiktok_id,
                status,
                metrics,
                source_row,
            });
        }
    }

    Ok(TikTokInput {
        total_file_rows: raw_rows.len(),
        start_date,
        end_date,
        is_multi_day,
        date_error,
        date_source,
        has_revenue_column,
        items,
        aggregates,
    })
}

type Metrics = BTreeMap<String, Value>;

fn metric_set(
    spent: f64,
    revenue: f64,
    impressions: i64,
    clicks: i64,
    orders: i64,
    items: i64,
    cart: i64,
) -> Metrics {
    BTreeMap::from([
        ("spent".into(), json!(spent)),
        ("revenue".into(), json!(revenue)),
        ("impressions".into(), json!(impressions)),
        ("clicks".into(), json!(clicks)),
        ("orders".into(), json!(orders)),
        ("items_sold".into(), json!(items)),
        ("add_to_cart".into(), json!(cart)),
    ])
}

fn sum_metrics<'a>(sets: impl Iterator<Item = &'a Metrics>) -> Metrics {
    let mut sum = metric_set(0., 0., 0, 0, 0, 0, 0);
    for set in sets {
        for (k, v) in &mut sum {
            let a = v.as_f64().unwrap_or(0.);
            let b = set.get(k).and_then(Value::as_f64).unwrap_or(0.);
            *v = if k == "spent" || k == "revenue" {
                json!(((a + b) * 100.).round() / 100.)
            } else {
                json!((a + b) as i64)
            };
        }
    }
    sum
}

fn metrics_value(value: &Metrics) -> Value {
    Value::Object(value.clone().into_iter().collect())
}

fn token_metrics(value: &Metrics) -> Value {
    json!({
        "spent": (value.get("spent").and_then(Value::as_f64).unwrap_or(0.) * 100.).round() as i64,
        "revenue": (value.get("revenue").and_then(Value::as_f64).unwrap_or(0.) * 100.).round() as i64,
        "impressions": value.get("impressions").and_then(Value::as_i64).unwrap_or(0),
        "clicks": value.get("clicks").and_then(Value::as_i64).unwrap_or(0),
        "orders": value.get("orders").and_then(Value::as_i64).unwrap_or(0),
        "items_sold": value.get("items_sold").and_then(Value::as_i64).unwrap_or(0),
        "add_to_cart": value.get("add_to_cart").and_then(Value::as_i64).unwrap_or(0),
    })
}

fn stored_metrics(raw: &str) -> Option<Metrics> {
    let mut value = serde_json::from_str::<Metrics>(raw).ok()?;
    for key in ["spent", "revenue"] {
        let cents = value.get(key)?.as_i64()?;
        value.insert(key.into(), json!(cents as f64 / 100.));
    }
    Some(value)
}

fn paused_without_activity(item: &TikTokItemRow) -> bool {
    let status = item.status.trim().to_lowercase();
    ["pausado", "pausada", "paused"].contains(&status.as_str())
        && item.metrics.spent == 0.
        && item.metrics.revenue == 0.
        && item.metrics.clicks == 0
        && item.metrics.orders == 0
        && item.metrics.items_sold == 0
        && item.metrics.add_to_cart == 0
        && item.source_row.iter().all(|(label, value)| {
            let label = normalize_label(label);
            if ["taxa", "rate", "custo por", "cost per"]
                .iter()
                .any(|s| label.contains(s))
            {
                return true;
            }
            if [
                "despesas",
                "investimento",
                "cliques",
                "clicks",
                "receita",
                "gmv",
                "vendas",
                "convers",
                "pedido",
                "itens vendidos",
                "items sold",
                "carrinho",
            ]
            .iter()
            .any(|s| label.contains(s))
            {
                return safe_float(value) == 0.;
            }
            true
        })
}

fn digest(v: &Value) -> String {
    format!(
        "{:x}",
        Sha256::digest(serde_json::to_vec(v).unwrap_or_default())
    )
}

fn metrics_diff(after: &Metrics, before: &Metrics) -> Value {
    let mut out = serde_json::Map::new();
    for (k, a) in after {
        let x = a.as_f64().unwrap_or(0.);
        let y = before.get(k).and_then(Value::as_f64).unwrap_or(0.);
        out.insert(
            k.clone(),
            if k == "spent" || k == "revenue" {
                json!(((x - y) * 100.).round() / 100.)
            } else {
                json!((x - y) as i64)
            },
        );
    }
    Value::Object(out)
}

fn validate_metrics(m: &Metrics) -> Result<(), Response> {
    for (k, v) in m {
        let n = v.as_f64().unwrap_or(0.);
        if !n.is_finite()
            || n < 0.
            || (!["spent", "revenue"].contains(&k.as_str()) && n.fract() != 0.)
        {
            return Err(bad(
                "O relatório contém valores negativos, inválidos ou contagens fracionárias.",
            ));
        }
    }
    Ok(())
}

#[derive(Clone)]
struct Spend {
    id: i64,
    group: Option<i64>,
    managed: bool,
    category: String,
    metrics: Metrics,
}

#[derive(Clone)]
struct Contribution {
    id: i64,
    source: String,
    external: String,
    sku: String,
    revision: i64,
    kind: String,
    metrics_json: String,
}

struct PendingContribution {
    source_key: String,
    external_id: String,
    sku: String,
    ad_spend_id: i64,
    report_type: String,
    metrics_json: String,
    writes: i64,
}

type Incoming = (String, String, String, Metrics, String, Option<i64>, String);

fn source_label(kind: &str) -> &str {
    match kind {
        "TIKTOK_PRODUCT" => "Anúncios de produto TikTok",
        _ => kind,
    }
}

fn legacy_source(
    spend: &Spend,
    incoming: &Incoming,
    groups: &HashMap<i64, (String, Option<String>)>,
) -> Option<&'static str> {
    let group_id = spend.group?;
    let (code, external) = groups.get(&group_id)?;
    let shared_product =
        external.as_deref() == Some(incoming.1.as_str()) || incoming.5 == Some(group_id);
    match spend.category.as_str() {
        "CAMPANHA" if shared_product || code.starts_with("CAMP-") => Some("TIKTOK_PRODUCT"),
        "DIARIO" if shared_product || code == &format!("TT-{}", incoming.1) => {
            Some("TIKTOK_PRODUCT")
        }
        _ => None,
    }
}

async fn plan(
    pool: &mut PgConnection,
    company: i64,
    filename: &str,
    input: TikTokInput,
    resolution: &str,
    distinct: bool,
) -> ApiResult<Value> {
    let day = input.start_date;
    let report = "TIKTOK_PRODUCT";
    let valid_date = day.is_some() && input.date_error.is_none() && !input.is_multi_day;

    let mut ext_sku = HashMap::<String, String>::new();
    for r in db(sqlx::query(
        "SELECT btrim(tiktok_product_id) ext, btrim(product_sku) sku FROM product_profiles WHERE company_id=$1 AND nullif(btrim(tiktok_product_id),'') IS NOT NULL",
    )
    .bind(company)
    .fetch_all(&mut *pool)
    .await)?
    {
        ext_sku.insert(db(r.try_get("ext"))?, db(r.try_get("sku"))?);
    }

    let group_rows = db(sqlx::query(
        "SELECT id::bigint id, code, tiktok_product_id FROM ads_product_groups WHERE company_id=$1 AND channel IN ('TIKTOK','GLOBAL')",
    )
    .bind(company)
    .fetch_all(&mut *pool)
    .await)?;
    let mut ext_group = HashMap::<String, i64>::new();
    let mut groups_by_ext = HashMap::<String, Vec<i64>>::new();
    let mut group_by_code = HashMap::<String, i64>::new();
    let mut group_sources = HashMap::new();
    let mut camp_groups = BTreeSet::new();
    for r in group_rows {
        let id: i64 = db(r.try_get("id"))?;
        let code: String = db(r.try_get("code"))?;
        let ext: Option<String> = db(r.try_get("tiktok_product_id"))?;
        if code.starts_with("CAMP-") {
            camp_groups.insert(id);
        }
        let ext = ext.map(|s| s.trim().to_owned()).filter(|s| !s.is_empty());
        if let Some(ext_val) = &ext {
            ext_group.insert(ext_val.clone(), id);
            groups_by_ext.entry(ext_val.clone()).or_default().push(id);
        }
        group_by_code.insert(code.clone(), id);
        group_sources.insert(id, (code, ext));
    }

    let mut sku_group = HashMap::<String, i64>::new();
    let skus: Vec<String> = ext_sku.values().cloned().collect();
    if !skus.is_empty() {
        for r in db(sqlx::query(
            "SELECT group_id::bigint group_id, btrim(product_sku) sku, is_primary FROM ads_product_group_items WHERE company_id=$1 AND btrim(product_sku)=ANY($2)",
        )
        .bind(company)
        .bind(&skus)
        .fetch_all(&mut *pool)
        .await)?
        {
            let sku: String = db(r.try_get("sku"))?;
            let id: i64 = db(r.try_get("group_id"))?;
            let primary: bool = db(r.try_get("is_primary"))?;
            if !camp_groups.contains(&id) && (primary || !sku_group.contains_key(&sku)) {
                sku_group.insert(sku, id);
            }
        }
    }

    for (ext_id, sku) in &ext_sku {
        if !sku_group.contains_key(sku) {
            if let Some(&gid) = group_by_code.get(&format!("TT-{ext_id}")) {
                sku_group.insert(sku.clone(), gid);
            }
        }
    }

    let unresolved_group_ids: Vec<i64> = groups_by_ext
        .iter()
        .filter(|(ext_id, ids)| !ext_sku.contains_key(*ext_id) && ids.len() == 1)
        .map(|(_, ids)| ids[0])
        .collect();
    if !unresolved_group_ids.is_empty() {
        let mut items_by_gid: HashMap<i64, BTreeSet<String>> = HashMap::new();
        let mut primary_by_gid: HashMap<i64, BTreeSet<String>> = HashMap::new();
        for r in db(sqlx::query(
            "SELECT group_id::bigint group_id, btrim(product_sku) sku, is_primary FROM ads_product_group_items WHERE company_id=$1 AND group_id=ANY($2)",
        )
        .bind(company)
        .bind(&unresolved_group_ids)
        .fetch_all(&mut *pool)
        .await)?
        {
            let gid: i64 = db(r.try_get("group_id"))?;
            let sku: String = db(r.try_get("sku"))?;
            let primary: bool = db(r.try_get("is_primary"))?;
            if sku.is_empty() {
                continue;
            }
            items_by_gid.entry(gid).or_default().insert(sku.clone());
            if primary {
                primary_by_gid.entry(gid).or_default().insert(sku);
            }
        }
        for (ext_id, ids) in &groups_by_ext {
            if ext_sku.contains_key(ext_id) || ids.len() != 1 {
                continue;
            }
            let gid = ids[0];
            let Some(candidates) = items_by_gid.get(&gid) else {
                continue;
            };
            let primaries = primary_by_gid.get(&gid);
            if candidates.is_empty() || primaries.is_some_and(|p| p.len() > 1) {
                continue;
            }
            let chosen = primaries
                .and_then(|p| p.iter().next())
                .or_else(|| candidates.iter().next())
                .cloned();
            if let Some(sku) = chosen {
                ext_sku.insert(ext_id.clone(), sku.clone());
                sku_group.insert(sku, gid);
            }
        }
    }

    for item in &input.items {
        if let (Some(sku), Some(group)) = (
            ext_sku.get(&item.product_id),
            ext_group.get(&item.product_id),
        ) {
            sku_group.entry(sku.clone()).or_insert(*group);
        }
    }

    let mut spends = HashMap::<String, Spend>::new();
    let mut contributions = Vec::<Contribution>::new();
    if let Some(day) = day {
        for r in db(sqlx::query(
            "SELECT id::bigint,btrim(product_sku) sku,ads_group_id::bigint ads_group_id,import_managed,ads_category,spent::float8 spent,revenue::float8 revenue,impressions::bigint impressions,clicks::bigint clicks,orders_with_ads::bigint orders_with_ads,items_sold::bigint items_sold,add_to_cart::bigint add_to_cart
             FROM ad_spend WHERE company_id=$1 AND channel='TIKTOK' AND spend_date=$2 ORDER BY id",
        )
        .bind(company)
        .bind(day)
        .fetch_all(&mut *pool)
        .await)?
        {
            let sku: String = db(r.try_get("sku"))?;
            let m = metric_set(
                db(r.try_get("spent"))?,
                db(r.try_get("revenue"))?,
                db(r.try_get("impressions"))?,
                db(r.try_get("clicks"))?,
                db(r.try_get("orders_with_ads"))?,
                db(r.try_get("items_sold"))?,
                db(r.try_get("add_to_cart"))?,
            );
            spends.insert(
                sku,
                Spend {
                    id: db(r.try_get("id"))?,
                    group: db(r.try_get("ads_group_id"))?,
                    managed: db(r.try_get("import_managed"))?,
                    category: db(r.try_get::<Option<String>, _>("ads_category"))?
                        .unwrap_or_else(|| "DIARIO".into()),
                    metrics: m,
                },
            );
        }
        for r in db(sqlx::query(
            "SELECT id::bigint,source_key,external_id,btrim(product_sku) sku,revision::bigint revision,report_type,metrics_json
             FROM ads_import_contributions WHERE company_id=$1 AND channel='TIKTOK' AND spend_date=$2 ORDER BY id",
        )
        .bind(company)
        .bind(day)
        .fetch_all(&mut *pool)
        .await)?
        {
            contributions.push(Contribution {
                id: db(r.try_get("id"))?,
                source: db(r.try_get("source_key"))?,
                external: db(r.try_get("external_id"))?,
                sku: db(r.try_get("sku"))?,
                revision: db(r.try_get("revision"))?,
                kind: db(r.try_get("report_type"))?,
                metrics_json: db(r.try_get("metrics_json"))?,
            });
        }
    }

    let mut matches = Vec::<Value>::new();
    let mut unmapped = Vec::<Value>::new();
    let mut incoming = Vec::<Incoming>::new();
    let mut semantic_rows = Vec::<Value>::new();
    let mut seen_sources = HashMap::new();
    let mut totals_in = metric_set(0., 0., 0, 0, 0, 0, 0);
    let mut same_origin_updates = 0usize;
    let mut errors = Vec::<String>::new();
    let mut notes = Vec::<String>::new();
    let mut source_ids = BTreeSet::new();
    let mut aggregate = Vec::new();

    for a in &input.aggregates {
        aggregate.push(json!({
            "name": a.name,
            "shopee_product_id": a.product_id,
            "spent": a.spent,
            "gmv": a.gmv,
            "impressions": a.impressions,
            "clicks": a.clicks,
            "orders": a.orders,
            "note": "Linha totalizadora de campanha identificada; detalhamento garantido pelos itens individuais.",
            "excluded_from_spend_to_prevent_duplication": true,
        }));
    }
    if !aggregate.is_empty() {
        notes.push(
            "Linhas agregadas isoladas dos anúncios individuais para evitar soma duplicada.".into(),
        );
    }

    let campaign_collections: Vec<BTreeSet<String>> = input
        .items
        .iter()
        .map(|item| {
            item.source_row
                .iter()
                .filter(|(k, v)| {
                    let k = normalize_label(k);
                    [
                        "id da campanha",
                        "campaign id",
                        "id do anuncio",
                        "ad id",
                        "id do grupo de anuncios",
                        "ad group id",
                    ]
                    .contains(&k.as_str())
                        && !v.trim().is_empty()
                        && v.trim() != "-"
                })
                .map(|(_, v)| v.trim().to_owned())
                .collect()
        })
        .collect();

    for (idx, item) in input.items.iter().enumerate() {
        let m = &item.metrics;
        let im = metric_set(
            m.spent,
            m.revenue,
            m.impressions,
            m.clicks,
            m.orders,
            m.items_sold,
            m.add_to_cart,
        );
        validate_metrics(&im)?;
        for (k, v) in &im {
            let a = totals_in.get(k).and_then(Value::as_f64).unwrap_or(0.);
            let b = v.as_f64().unwrap_or(0.);
            totals_in.insert(
                k.clone(),
                if k == "spent" || k == "revenue" {
                    json!(((a + b) * 100.).round() / 100.)
                } else {
                    json!((a + b) as i64)
                },
            );
        }
        let Some(sku) = ext_sku.get(&item.product_id).cloned() else {
            unmapped.push(json!({
                "tiktok_product_id": item.product_id,
                "name": item.name,
                "spent": m.spent,
                "gmv": m.revenue,
                "orders": m.orders,
                "impressions": m.impressions,
                "clicks": m.clicks,
                "reason": "TikTok ID não mapeado no ProductProfile ou catálogo de SKU",
            }));
            continue;
        };
        let ids = &campaign_collections[idx];
        if ids.len() > 1 {
            return Err(bad(
                "Identificadores de campanha ambíguos. Exporte uma campanha por vez.",
            ));
        }
        let src = format!(
            "TIKTOK:{report}:{}",
            ids.iter().next().map(String::as_str).unwrap_or("default")
        );
        source_ids.insert(src.clone());
        let group = sku_group
            .get(&sku)
            .copied()
            .or_else(|| ext_group.get(&item.product_id).copied());
        let current = spends.get(&sku);
        let prior = contributions
            .iter()
            .find(|c| c.source == src && c.external == item.product_id);
        let has_other = contributions.iter().any(|c| c.sku == sku);
        let mut provenance = "new";
        let before = current.map(|c| Value::Object(c.metrics.clone().into_iter().collect()));
        let after = metrics_value(&im);
        let mut manual = false;
        let mut divergent = false;
        if let Some(c) = current {
            if !c.managed {
                provenance = "manual";
                manual = true;
            } else if !has_other {
                provenance = "manual_or_unproven";
            } else {
                match resolution {
                    "merge" if prior.is_some() => {
                        provenance = "same_source_in_merge";
                    }
                    "merge" => {
                        provenance = "distinct_source";
                    }
                    "update" if prior.is_none() => {
                        provenance = "cross_source";
                    }
                    "replace" => {
                        provenance = "replace";
                    }
                    _ if c.metrics == im => {
                        provenance = "identical_match";
                    }
                    _ if c.category == "DIARIO" => {
                        provenance = "proven_same_origin";
                    }
                    _ => {
                        provenance = "divergent_report";
                        divergent = true;
                    }
                }
            }
        }
        let diff = current.map(|c| metrics_diff(&im, &c.metrics));
        let proven_same_origin =
            current.is_some_and(|c| c.managed && c.group == group && c.category == "DIARIO");
        let preview_provenance = if proven_same_origin {
            "proven_same_origin"
        } else {
            provenance
        };
        if proven_same_origin {
            same_origin_updates += 1;
        }
        matches.push(json!({
            "tiktok_product_id": item.product_id,
            "ad_name": item.name,
            "product_sku": sku,
            "group_id": group,
            "spent": m.spent,
            "gmv": m.revenue,
            "impressions": m.impressions,
            "clicks": m.clicks,
            "orders": m.orders,
            "items_sold": m.items_sold,
            "add_to_cart": m.add_to_cart,
            "category": "DIARIO",
            "status": item.status,
            "platform_roas": m.platform_roas,
            "has_manual_collision": manual,
            "has_divergent_collision": divergent,
            "action": "source_reconciliation",
            "provenance_status": preview_provenance,
            "before_metrics": before,
            "after_metrics": after,
            "diff_metrics": diff,
        }));
        let semantic_row = json!({
            "source_key": src,
            "external_id": item.product_id,
            "sku": sku,
            "group_id": group,
            "kind": report,
            "data": token_metrics(&im),
            "name": item.name,
            "paused_without_activity": paused_without_activity(item),
        });
        let key = (src.clone(), item.product_id.clone());
        if let Some(&previous) = seen_sources.get(&key) {
            if semantic_rows[previous] != semantic_row {
                return Err(bad("O mesmo anúncio aparece com valores diferentes no arquivo; revise as linhas duplicadas."));
            }
            continue;
        }
        seen_sources.insert(key, semantic_rows.len());
        semantic_rows.push(semantic_row);
        incoming.push((
            src,
            item.product_id.clone(),
            sku,
            im,
            item.name.clone(),
            group,
            provenance.to_owned(),
        ));
    }

    let mut incoming_by_sku = BTreeMap::<String, Vec<usize>>::new();
    for (i, item) in incoming.iter().enumerate() {
        incoming_by_sku.entry(item.2.clone()).or_default().push(i);
    }
    let mut rows_out = Vec::new();
    let mut writer_rows = Vec::new();
    let mut cross = BTreeSet::new();
    let mut same = BTreeSet::new();
    let mut manual_skus = BTreeSet::new();
    let mut existing_labels = BTreeSet::new();
    let mut requires_distinct = false;
    let mut operations = Vec::new();
    let mut skipped = 0;
    let zero = metric_set(0., 0., 0, 0, 0, 0, 0);

    for (sku, indices) in &incoming_by_sku {
        let before = spends
            .get(sku)
            .map(|s| s.metrics.clone())
            .unwrap_or_else(|| metric_set(0., 0., 0, 0, 0, 0, 0));
        let old = contributions
            .iter()
            .filter(|c| c.sku == *sku)
            .collect::<Vec<_>>();
        let mut source_metrics = BTreeMap::<(String, String), Metrics>::new();
        for c in &old {
            if let Some(v) = stored_metrics(&c.metrics_json) {
                source_metrics.insert((c.source.clone(), c.external.clone()), v);
            }
            existing_labels.insert(source_label(&c.kind));
        }
        let first = &incoming[indices[0]];
        let mut seeds = Vec::new();
        if let Some(record) = spends.get(sku) {
            if record.managed {
                if source_metrics.is_empty() || sum_metrics(source_metrics.values()) != record.metrics
                {
                    errors.push(format!(
                        "Os dados de {sku} foram alterados fora das origens registradas; é necessária conciliação."
                    ));
                    manual_skus.insert(sku.as_str());
                }
            } else if let Some(old_kind) = legacy_source(record, first, &group_sources) {
                if indices.len() > 1 {
                    errors.push(format!(
                        "Há vários anúncios para {sku}, mas o histórico não separa suas origens. Concilie o histórico primeiro."
                    ));
                    manual_skus.insert(sku.as_str());
                } else {
                    let source_key = format!("TIKTOK:{old_kind}:default");
                    source_metrics.insert((source_key.clone(), first.1.clone()), before.clone());
                    existing_labels.insert(source_label(old_kind));
                    if resolution != "replace" {
                        let mut seed = semantic_rows[indices[0]].clone();
                        seed["source_key"] = json!(source_key);
                        seed["kind"] = json!(old_kind);
                        seed["data"] = token_metrics(&before);
                        seeds.push(seed);
                    }
                }
            } else {
                errors.push(format!(
                    "Origem dos dados existentes de {sku} não comprovada ou manual. Preserve o registro e revise a origem."
                ));
                manual_skus.insert(sku.as_str());
            }
        }
        let mut retired = Vec::new();
        let mut has_retired = false;
        if resolution == "replace" {
            let prior_count = source_metrics.len();
            source_metrics.retain(|(source, external), _| {
                seen_sources.contains_key(&(source.clone(), external.clone()))
            });
            has_retired = source_metrics.len() < prior_count;
            retired.extend(
                old.iter()
                    .filter(|c| !seen_sources.contains_key(&(c.source.clone(), c.external.clone())))
                    .map(|c| c.id),
            );
        }
        let mut changes = Vec::new();
        for index in indices {
            let i = &incoming[*index];
            let key = (i.0.clone(), i.1.clone());
            if contributions
                .iter()
                .any(|c| c.source == i.0 && c.external == i.1 && c.sku != *sku)
            {
                errors.push(format!(
                    "O vínculo do anúncio {} mudou. Revise o catálogo antes de importar.",
                    i.1
                ));
                manual_skus.insert(sku.as_str());
                continue;
            }
            let previous = source_metrics.get(&key);
            if (previous == Some(&i.3) || (previous.is_none() && i.3 == zero)) && !has_retired {
                skipped += 1;
                continue;
            }
            if previous.is_none()
                && !source_metrics.is_empty()
                && semantic_rows[*index]["paused_without_activity"] == true
                && resolution != "replace"
            {
                skipped += 1;
                continue;
            }
            if resolution == "merge" && previous.is_some() {
                same.insert(sku.as_str());
                errors.push(format!(
                    "A origem de {sku} já foi importada. Use Atualizar para substituir somente essa parcela."
                ));
            }
            if resolution == "merge" && !source_metrics.is_empty() && previous.is_none() {
                requires_distinct = true;
            }
            if resolution == "update" && !source_metrics.is_empty() && previous.is_none() {
                cross.insert(sku.as_str());
                errors.push(format!(
                    "O arquivo traz outra origem para {sku}. Se forem campanhas distintas, escolha Unificar."
                ));
            }
            let mut operation = semantic_rows[*index].clone();
            operation["old"] = previous.map(token_metrics).unwrap_or(Value::Null);
            changes.push(operation.clone());
            operations.push((*index, operation));
            source_metrics.insert(key, i.3.clone());
        }
        let after_sets = source_metrics.values().collect::<Vec<_>>();
        let after = sum_metrics(after_sets.into_iter());
        let inc = sum_metrics(indices.iter().map(|i| &incoming[*i].3));
        rows_out.push(json!({
            "product_sku": sku,
            "before": metrics_value(&before),
            "after": metrics_value(&after),
            "incoming": metrics_value(&inc),
        }));
        if !changes.is_empty() {
            let category = if source_metrics.len() > 1 {
                "UNIFICADO"
            } else {
                "DIARIO"
            };
            seeds.extend(changes);
            writer_rows.push(json!({
                "sku": sku,
                "group_id": first.5,
                "after": metrics_value(&after),
                "category": category,
                "retired": retired,
                "writes": seeds,
            }));
        }
    }

    if requires_distinct && resolution == "merge" && !distinct {
        errors.push(
            "Confirme que as origens são campanhas distintas, sem valores sobrepostos.".into(),
        );
    }
    if !valid_date {
        notes.push(
            input
                .date_error
                .clone()
                .unwrap_or_else(|| "Exporte um único dia válido.".into()),
        );
    }
    let total_item_spent = totals_in["spent"].as_f64().unwrap_or(0.);
    let agg_spent_sum: f64 = input.aggregates.iter().map(|a| a.spent).sum();
    let check_spent = if input.items.is_empty() {
        agg_spent_sum
    } else {
        total_item_spent
    };
    if check_spent > 0. && !input.has_revenue_column {
        return Err(bad(format!(
            "Coluna de receita/GMV não reconhecida no arquivo '{filename}' apesar de haver investimento registrado (R$ {check_spent:.2}). Verifique o cabeçalho da planilha antes de importar para evitar gravação silenciosa de receita zerada."
        )));
    }
    if incoming.is_empty() {
        errors.push(
            "Nenhum anúncio foi vinculado ao catálogo. Confira os IDs e os grupos de voltagens."
                .into(),
        );
    }

    let zero_rev_skus: BTreeSet<String> = matches
        .iter()
        .filter(|item| {
            item["spent"].as_f64().unwrap_or(0.) > 0. && item["gmv"].as_f64().unwrap_or(0.) <= 0.
        })
        .filter_map(|item| item["product_sku"].as_str().map(str::to_owned))
        .collect();
    let has_neighbor_revenue = matches
        .iter()
        .any(|m| m["gmv"].as_f64().unwrap_or(0.) > 0.)
        || unmapped
            .iter()
            .any(|u| u["gmv"].as_f64().unwrap_or(0.) > 0.)
        || spends.iter().any(|(sku, rec)| {
            !zero_rev_skus.contains(sku)
                && rec.metrics.get("revenue").and_then(Value::as_f64).unwrap_or(0.) > 0.
        });
    if !zero_rev_skus.is_empty() && has_neighbor_revenue {
        let skus_str = zero_rev_skus.iter().cloned().collect::<Vec<_>>().join(", ");
        notes.push(format!(
            "Alerta de receita zerada com gasto: os SKUs {skus_str} possuem investimento > 0 e receita = R$ 0,00 em uma data onde outros SKUs têm receita registrada. Verifique se o relatório está completo antes de confirmar."
        ));
    } else if total_item_spent > 0.
        && totals_in["revenue"].as_f64().unwrap_or(0.) == 0.
        && totals_in["orders"].as_i64().unwrap_or(0) == 0
    {
        notes.push(format!(
            "Atenção: o arquivo informa investimento de R$ {total_item_spent:.2} com receita e pedidos zerados. Confirme se a planilha exportada já contém as conversões do dia antes de gravar."
        ));
    }

    if same_origin_updates > 0 {
        let skus = matches
            .iter()
            .filter(|m| m["provenance_status"] == "proven_same_origin")
            .filter_map(|m| m["product_sku"].as_str())
            .collect::<BTreeSet<_>>()
            .into_iter()
            .collect::<Vec<_>>()
            .join(", ");
        notes.push(format!(
            "Atualização legítima do mesmo relatório comprovada para os SKUs: {skus}. Prévia antes/depois calculada com sucesso; importação explícita habilitada."
        ));
    }
    errors.sort();
    errors.dedup();
    notes.sort();
    notes.dedup();

    semantic_rows.sort_by_key(|v| serde_json::to_vec(v).unwrap_or_default());
    let semantic = digest(&json!({
        "company": company,
        "day": day.map(|d| d.to_string()),
        "rows": semantic_rows,
    }));
    let source_snap: Vec<Value> = contributions
        .iter()
        .map(|c| json!([c.id, c.revision, c.source, c.external, c.metrics_json]))
        .collect();
    let mut legacy: Vec<Value> = spends
        .values()
        .map(|s| {
            json!([
                s.id,
                s.category,
                s.group,
                s.managed,
                token_metrics(&s.metrics),
            ])
        })
        .collect();
    legacy.sort_by_key(|v| serde_json::to_vec(v).unwrap_or_default());
    let token = if valid_date {
        digest(&json!({
            "semantic": semantic,
            "resolution": resolution,
            "distinct": distinct,
            "rows": rows_out,
            "sources": source_snap,
            "legacy": legacy,
        }))
    } else {
        String::new()
    };

    let ops = operations.len();
    operations.sort_by_key(|(index, _)| *index);
    let operations = operations
        .into_iter()
        .map(|(_, operation)| operation)
        .collect::<Vec<_>>();
    let can_import = valid_date && errors.is_empty() && ops > 0;
    let no_changes = valid_date && errors.is_empty() && ops == 0;
    let total = if input.items.is_empty() {
        let aggs = input
            .aggregates
            .iter()
            .map(|a| metric_set(a.spent, a.gmv, a.impressions, a.clicks, a.orders, 0, 0))
            .collect::<Vec<_>>();
        sum_metrics(aggs.iter())
    } else {
        totals_in
    };

    let summary = json!({
        "filename": filename,
        "format": if ext_is_xlsx(filename) { "xlsx" } else { "csv" },
        "report_type": report,
        "period_start": day.map(|d| d.to_string()),
        "period_end": input.end_date.map(|d| d.to_string()),
        "is_multi_day": input.is_multi_day,
        "date_valid": valid_date,
        "date_error": input.date_error,
        "date_source": input.date_source,
        "can_import": can_import,
        "total_file_rows": input.total_file_rows,
        "valid_data_rows": input.items.len() + input.aggregates.len(),
        "matched_rows_count": matches.len(),
        "ignored_rows_count": 0,
        "ignored_skus": [],
        "importable_rows_count": ops,
        "no_changes": no_changes,
        "unmapped_rows_count": unmapped.len(),
        "aggregate_rows_count": aggregate.len(),
        "total_spent": total["spent"],
        "total_gmv": total["revenue"],
        "total_impressions": total["impressions"],
        "total_clicks": total["clicks"],
        "total_orders": total["orders"],
        "overlap_risk_detected": !valid_date || !manual_skus.is_empty() || matches.iter().any(|m| m["has_divergent_collision"] == true),
        "overlap_notes": notes,
        "has_manual_collision": !manual_skus.is_empty(),
        "manual_collision_skus": manual_skus,
        "has_divergent_collision": matches.iter().any(|m| m["has_divergent_collision"] == true),
        "divergent_collision_skus": matches.iter().filter(|m| m["has_divergent_collision"] == true).filter_map(|m| m["product_sku"].as_str()).collect::<BTreeSet<_>>(),
        "has_updates": false,
        "updated_rows_count": same_origin_updates,
        "identical_rows_count": 0,
        "has_ambiguous_collision": false,
        "ambiguous_collision_skus": [],
        "has_regressive_collision": false,
        "regressive_collision_skus": [],
        "before_after_preview": [],
    });

    let src_labels: BTreeSet<String> = source_ids
        .iter()
        .map(|s| {
            let tail = s.splitn(3, ':').nth(2).unwrap_or("default");
            if tail == "default" {
                "Anúncios de produto TikTok".into()
            } else {
                format!("Anúncios de produto TikTok · {tail}")
            }
        })
        .collect();
    let conflict = if !valid_date {
        "invalid_date"
    } else if !manual_skus.is_empty() {
        "manual_or_unproven"
    } else if !cross.is_empty() {
        "cross_source"
    } else if !same.is_empty() {
        "same_source_in_merge"
    } else if requires_distinct && !distinct {
        "distinct_confirmation_required"
    } else if !errors.is_empty() {
        "source_conflict"
    } else {
        "none"
    };
    let duplicate = no_changes;

    Ok(json!({
        "success": true,
        "summary": summary,
        "matches": matches,
        "unmapped_products": unmapped,
        "aggregate_rows": aggregate,
        "replace_policy_options": ["update", "merge", "replace"],
        "reconciliation": {
            "resolution": resolution,
            "preview_token": token,
            "errors": errors,
            "requires_distinct_confirmation": requires_distinct,
            "conflict_type": conflict,
            "cross_source_skus": cross,
            "same_source_skus": same,
            "manual_or_unproven_skus": manual_skus,
            "existing_sources": existing_labels,
            "duplicate": duplicate,
            "rows": rows_out,
            "sources": src_labels,
        },
        "_writer": writer_rows,
        "_operations": operations,
        "_skipped": skipped,
        "_semantic": semantic,
    }))
}

fn ext_is_xlsx(filename: &str) -> bool {
    filename.to_ascii_lowercase().ends_with(".xlsx")
}

async fn audit_preview(
    connection: &mut PgConnection,
    h: &axum::http::HeaderMap,
    company: i64,
    actor: &str,
    filename: &str,
    ext: &str,
    result: &Value,
) -> ApiResult<()> {
    let sum = &result["summary"];
    db(sqlx::query(
        r#"INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,entity_label_snapshot,changes_json,metadata_json,source_client,request_id,outcome,created_at)
           VALUES(now(),$1,'user',$2,(SELECT name FROM "user" WHERE id=$2),'sales.ads_file_previewed','ad_spend_preview',$3,$4,$5,'web',$6,'success',now())"#,
    )
    .bind(company)
    .bind(actor)
    .bind(filename)
    .bind(
        json!({
            "period_start": sum["period_start"],
            "period_end": sum["period_end"],
            "matched_count": sum["matched_rows_count"],
            "unmapped_count": sum["unmapped_rows_count"],
            "report_type": sum["report_type"],
        })
        .to_string(),
    )
    .bind(json!({ "filename": filename, "format": ext, "provider": "tiktok" }).to_string())
    .bind(h.get("x-request-id").and_then(|v| v.to_str().ok()))
    .execute(&mut *connection)
    .await)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extracts_tiktok_dates_from_filenames_without_campaign_id_false_positives() {
        assert_eq!(
            extract_tiktok_date(
                "Product_data_2026-11-12_-_2026-11-12_-_Campaign_1878331700154385.xlsx"
            ),
            (
                NaiveDate::from_ymd_opt(2026, 11, 12),
                NaiveDate::from_ymd_opt(2026, 11, 12),
                false,
                None
            )
        );
        let (s, e, multi, err) = extract_tiktok_date(
            "Product_data_2026-11-01_-_2026-11-12_-_Campaign_1878331700154385.xlsx",
        );
        assert_eq!(
            (s, e, multi),
            (
                NaiveDate::from_ymd_opt(2026, 11, 1),
                NaiveDate::from_ymd_opt(2026, 11, 12),
                true
            )
        );
        assert!(err.as_deref().unwrap().contains("múltiplos dias"));
        assert_eq!(
            extract_tiktok_date("Product_data_Campaign_1878331700154385.xlsx"),
            (None, None, false, None)
        );
        assert_eq!(
            extract_tiktok_date("tiktok_12-11-2026.csv"),
            (
                NaiveDate::from_ymd_opt(2026, 11, 12),
                NaiveDate::from_ymd_opt(2026, 11, 12),
                false,
                None
            )
        );
    }

    #[test]
    fn parses_tiktok_csv_rows_and_aggregates_duplicate_product_ids() {
        let rows = vec![
            vec![
                "Nome do produto".into(),
                "ID do produto".into(),
                "Custo".into(),
                "Pedidos de SKU".into(),
                "Custo por pedido".into(),
                "Receita bruta".into(),
                "ROI".into(),
            ],
            vec![
                "Air Fryer 12L".into(),
                "1738256861360391805".into(),
                "40.07".into(),
                "1".into(),
                "40.07".into(),
                "406.34".into(),
                "10.14".into(),
            ],
            vec![
                "Air Fryer 12L".into(),
                "1738256861360391805".into(),
                "10.00".into(),
                "1".into(),
                "10.00".into(),
                "100.00".into(),
                "10.00".into(),
            ],
            vec![
                "Total".into(),
                "-".into(),
                "50.07".into(),
                "2".into(),
                "25.03".into(),
                "506.34".into(),
                "10.11".into(),
            ],
        ];
        let parsed = parse_tiktok_rows(
            &rows,
            "Product_data_2026-11-12_-_2026-11-12.csv",
            None,
        )
        .unwrap();
        assert_eq!(parsed.date_source, "filename");
        assert_eq!(parsed.start_date, NaiveDate::from_ymd_opt(2026, 11, 12));
        assert!(parsed.has_revenue_column);
        assert_eq!(parsed.items.len(), 1);
        assert_eq!(parsed.items[0].metrics.spent, 50.07);
        assert_eq!(parsed.items[0].metrics.revenue, 506.34);
        assert_eq!(parsed.items[0].metrics.orders, 2);
        assert_eq!(parsed.aggregates.len(), 1);
    }
}
