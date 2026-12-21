//! Mercado Livre Ads import preview, validation, persistence and sales cost allocation.

use crate::{authorized_actor, AppState, AuthorizedActor};
use axum::{
    extract::{DefaultBodyLimit, Multipart, Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::post,
    Json, Router,
};
use chrono::{Duration, NaiveDate};
use quick_xml::{events::Event, Reader as XmlReader};
use regex::Regex;
use serde::Deserialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use sqlx::{PgConnection, PgPool, Row};
use std::{
    collections::{BTreeSet, HashMap, HashSet},
    io::{Cursor, Read},
    path::Path as FsPath,
    sync::{Arc, OnceLock},
};
use zip::ZipArchive;

const MAX_UPLOAD: usize = 20 * 1024 * 1024;
const MAX_XLSX_ENTRIES: usize = 200;
const MAX_XLSX_ENTRY: u64 = 32 * 1024 * 1024;
const MAX_XLSX_UNCOMPRESSED: u64 = 64 * 1024 * 1024;
const MAX_XLSX_ROWS: usize = 20_000;
const MAX_XLSX_COLUMNS: usize = 256;
const MAX_XLSX_CELLS: usize = 200_000;

type ApiResult<T> = Result<T, Response>;

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/ads/upload/mercadolivre/preview", post(preview))
        .route("/api/v1/ads/upload/mercadolivre", post(confirm))
        .layer(DefaultBodyLimit::max(MAX_UPLOAD + 64 * 1024))
}

#[derive(Deserialize)]
struct PreviewQuery {
    spend_date: Option<String>,
}

#[derive(Deserialize)]
struct ConfirmQuery {
    spend_date: Option<String>,
    replace_policy: Option<String>,
    preview_token: Option<String>,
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

fn db<T>(result: Result<T, sqlx::Error>) -> ApiResult<T> {
    result.map_err(|err| {
        tracing::error!(%err, "Mercado Livre Ads import query failed");
        internal()
    })
}

fn parse_spend_date(raw: Option<&str>) -> ApiResult<Option<NaiveDate>> {
    let Some(text) = raw.map(str::trim).filter(|v| !v.is_empty()) else {
        return Ok(None);
    };
    NaiveDate::parse_from_str(text, "%Y-%m-%d")
        .ok()
        .filter(|d| d.to_string() == text)
        .map(Some)
        .ok_or_else(|| fail(StatusCode::UNPROCESSABLE_ENTITY, "Data spend_date inválida. Use YYYY-MM-DD."))
}

/// Token determinístico da prévia do Mercado Livre.
///
/// Muda quando o arquivo, a data escolhida ou o estado já gravado para os SKUs
/// mudam, permitindo recusar (409) uma confirmação feita sobre uma prévia obsoleta.
fn import_token(company_id: i64, inspection: &MlInspection) -> String {
    const SUMMARY_KEYS: [&str; 22] = [
        "report_type",
        "period_start",
        "period_end",
        "is_multi_day",
        "date_valid",
        "can_import",
        "total_file_rows",
        "valid_data_rows",
        "matched_rows_count",
        "ignored_rows_count",
        "importable_rows_count",
        "no_changes",
        "unmapped_rows_count",
        "aggregate_rows_count",
        "total_spent",
        "total_gmv",
        "total_orders",
        "has_updates",
        "updated_rows_count",
        "identical_rows_count",
        "has_manual_collision",
        "has_divergent_collision",
    ];
    let summary: serde_json::Map<String, Value> = SUMMARY_KEYS
        .iter()
        .map(|key| {
            (
                (*key).to_owned(),
                inspection.summary.get(*key).cloned().unwrap_or(Value::Null),
            )
        })
        .collect();
    let payload = json!({
        "company_id": company_id,
        "channel": "ML",
        "day": inspection.target_date.map(|day| day.to_string()),
        "summary": Value::Object(summary),
        "matches": inspection.matches.clone(),
        "unmapped": inspection.unmapped_products.clone(),
    });
    format!("{:x}", Sha256::digest(payload.to_string().as_bytes()))
}

fn validate_extension(filename: &str, bytes: &[u8]) -> ApiResult<String> {
    let ext = filename
        .rsplit_once('.')
        .map(|(_, e)| e.to_ascii_lowercase())
        .unwrap_or_default();
    if ext == "xls" {
        return Err(bad(
            "Arquivo deve ser CSV ou XLSX (.xlsx). Formato binário legado .xls não é suportado.",
        ));
    }
    if !["csv", "xlsx"].contains(&ext.as_str()) {
        return Err(bad(
            "Arquivo deve ser CSV ou XLSX (.xlsx). Formato binário legado .xls não é suportado.",
        ));
    }
    if bytes.starts_with(b"\xd0\xcf\x11\xe0") {
        return Err(bad(
            "Arquivo detectado como formato binário legado .xls (BIFF8/OLE). O backend do Pareto aceita exclusivamente .xlsx (OpenXML) ou .csv.",
        ));
    }
    Ok(ext)
}

async fn preview(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(query): Query<PreviewQuery>,
    mut form: Multipart,
) -> ApiResult<Json<Value>> {
    let actor = authorized_actor(&headers, &state)
        .await
        .map_err(IntoResponse::into_response)?;
    require_import(&state.db, &actor).await?;
    let spend_date = parse_spend_date(query.spend_date.as_deref())?;
    let (filename, bytes) = receive_file(&mut form, "mercadolivre_upload.csv").await?;
    let ext = validate_extension(&filename, &bytes)?;

    let mut conn = db(state.db.acquire().await)?;
    let inspection = inspect_ml_file(
        &mut conn,
        actor.company_id,
        &bytes,
        &filename,
        spend_date,
    )
    .await?;

    let preview_token = import_token(actor.company_id, &inspection);
    let result = json!({
        "success": true,
        "summary": inspection.summary,
        "matches": inspection.matches,
        "unmapped_products": inspection.unmapped_products,
        "aggregate_rows": inspection.aggregate_rows,
        "replace_policy_options": ["upsert"],
        "preview_token": preview_token,
    });

    record_preview_audit(
        &mut conn,
        &headers,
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
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(query): Query<ConfirmQuery>,
    mut form: Multipart,
) -> ApiResult<Json<Value>> {
    let actor = authorized_actor(&headers, &state)
        .await
        .map_err(IntoResponse::into_response)?;
    require_import(&state.db, &actor).await?;
    let spend_date = parse_spend_date(query.spend_date.as_deref())?;
    let replace_policy = query
        .replace_policy
        .as_deref()
        .map(str::trim)
        .filter(|v| !v.is_empty())
        .unwrap_or("upsert")
        .to_owned();
    let (filename, bytes) = receive_file(&mut form, "mercadolivre_upload.csv").await?;
    let ext = validate_extension(&filename, &bytes)?;

    let mut tx = db(state.db.begin().await)?;
    let mut hasher = Sha256::new();
    hasher.update(format!("ads-import-ml:{}", actor.company_id).as_bytes());
    let digest = hasher.finalize();
    let lock = i64::from_be_bytes(digest[..8].try_into().unwrap());
    db(sqlx::query("SELECT pg_advisory_xact_lock($1)")
        .bind(lock)
        .execute(&mut *tx)
        .await)?;

    let mut inspection = inspect_ml_file(
        &mut tx,
        actor.company_id,
        &bytes,
        &filename,
        spend_date,
    )
    .await?;

    let current_token = import_token(actor.company_id, &inspection);
    if let Some(expected) = query
        .preview_token
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        if current_token != expected {
            return Err(fail(
                StatusCode::CONFLICT,
                "Os dados ou a escolha mudaram. Gere uma nova prévia antes de confirmar.",
            ));
        }
    }

    let target_date = match (
        inspection.target_date,
        inspection.date_error.as_deref(),
        inspection.is_multi_day,
    ) {
        (Some(day), None, false) => day,
        (_, Some(err), _) => return Err(bad(format!("Gravação bloqueada: {err}"))),
        _ => return Err(bad("Gravação bloqueada: Data do relatório ausente ou inválida.")),
    };

    if inspection.matches.is_empty() {
        return Err(bad(
            "Gravação bloqueada: nenhum SKU do relatório está mapeado no catálogo. Nenhum registro ou grupo foi alterado.",
        ));
    }

    if !inspection.manual_collision_skus.is_empty() {
        let skus = inspection.manual_collision_skus.join(", ");
        return Err(bad(format!(
            "Gravação bloqueada: Colisão detectada com registros manuais pré-existentes para os SKUs: {skus}. Nenhum registro ou grupo foi alterado para preservar a integridade dos lançamentos manuais."
        )));
    }

    if !inspection.divergent_collision_skus.is_empty() {
        let div_skus = inspection.divergent_collision_skus.join(", ");
        let detail = if !inspection.regressive_collision_skus.is_empty() {
            " (Sobrescrita regressiva / perda de telemetria)"
        } else if !inspection.ambiguous_collision_skus.is_empty() {
            " (Origem ambígua / vínculo não comprovável)"
        } else {
            ""
        };
        return Err(bad(format!(
            "Gravação bloqueada: Colisão de telemetria concorrente detectada para os SKUs: {div_skus}{detail}. Nenhum registro ou grupo foi alterado para impedir sobrescrita destrutiva entre relatórios concorrentes (last-write-wins)."
        )));
    }

    let applicable_indices: Vec<usize> = inspection
        .matches
        .iter()
        .enumerate()
        .filter_map(|(idx, m)| {
            (m.get("action").and_then(Value::as_str) != Some("ignore_paused_without_activity"))
                .then_some(idx)
        })
        .collect();

    let result = if applicable_indices.is_empty() {
        let no_changes = inspection
            .summary
            .get("no_changes")
            .and_then(Value::as_bool)
            .unwrap_or(false);
        if !no_changes {
            return Err(bad(
                "Nenhuma linha nova pode ser importada. Revise os IDs sem vínculo no catálogo.",
            ));
        }
        let ignored = inspection
            .summary
            .get("ignored_rows_count")
            .and_then(Value::as_i64)
            .unwrap_or(0);
        let overlap_notes = inspection
            .summary
            .get("overlap_notes")
            .cloned()
            .unwrap_or_else(|| json!([]));
        json!({
            "success": true,
            "period": target_date.to_string(),
            "report_type": "ML_PRODUCT",
            "inserted_count": 0,
            "updated_count": 0,
            "skipped_count": ignored,
            "no_changes": true,
            "replace_policy": "upsert",
            "total_spent": 0.0,
            "total_gmv": 0.0,
            "unmapped_products": [],
            "overlap_notes": overlap_notes,
            "updated_skus": [],
            "inserted_skus": [],
        })
    } else {
        let applicable_ids: HashSet<String> = applicable_indices
            .iter()
            .filter_map(|&idx| {
                inspection.matches[idx]
                    .get("ml_product_id")
                    .and_then(Value::as_str)
                    .map(str::to_owned)
            })
            .collect();

        let mut pending_groups: Vec<(usize, String)> = Vec::new();
        let mut pending_skus: HashSet<String> = HashSet::new();
        for (idx, item) in inspection.raw_item_records.iter().enumerate() {
            if !applicable_ids.contains(&item.external_id) {
                continue;
            }
            let Some(sku) = inspection.ext_to_sku.get(&item.external_id).cloned() else {
                continue;
            };
            if inspection.sku_to_group.contains_key(&sku) || !pending_skus.insert(sku.clone()) {
                continue;
            }
            pending_groups.push((idx, sku));
        }
        let mut existing_by_code = HashMap::<String, i64>::new();
        if !pending_groups.is_empty() {
            let codes: Vec<String> = pending_groups
                .iter()
                .map(|(idx, _)| format!("MLB-{}", inspection.raw_item_records[*idx].external_id))
                .collect();
            for row in db(sqlx::query(
                "SELECT id::bigint AS id, code FROM ads_product_groups WHERE company_id=$1 AND channel='ML' AND code=ANY($2)",
            )
            .bind(actor.company_id)
            .bind(&codes)
            .fetch_all(&mut *tx)
            .await)?
            {
                let id: i64 = db(row.try_get("id"))?;
                let code: String = db(row.try_get("code"))?;
                existing_by_code.entry(code).or_insert(id);
            }
        }
        for (idx, sku) in pending_groups {
            let external_id = inspection.raw_item_records[idx].external_id.clone();
            let code = format!("MLB-{external_id}");
            let grp_id = if let Some(&id) = existing_by_code.get(&code) {
                id
            } else {
                let item = &inspection.raw_item_records[idx];
                let group_name = if item.name.chars().count() > 100 {
                    format!("{}...", item.name.chars().take(97).collect::<String>())
                } else {
                    item.name.clone()
                };
                let new_id: i64 = db(sqlx::query_scalar(
                    "INSERT INTO ads_product_groups(company_id,code,name,channel,marketplace,allocation_rule,status,ml_product_id,created_at,updated_at) VALUES($1,$2,$3,'ML','ML','equal_split','active',$4,now(),now()) RETURNING id::bigint",
                )
                .bind(actor.company_id)
                .bind(&code)
                .bind(&group_name)
                .bind(&external_id)
                .fetch_one(&mut *tx)
                .await)?;

                db(sqlx::query(
                    "INSERT INTO ads_product_group_items(company_id,group_id,product_sku,is_primary,allocation_weight,created_at,updated_at) VALUES($1,$2,$3,true,1.0,now(),now())",
                )
                .bind(actor.company_id)
                .bind(new_id)
                .bind(&sku)
                .execute(&mut *tx)
                .await)?;
                new_id
            };
            inspection.sku_to_group.insert(sku, grp_id);
        }

        let mut inserted_count: i64 = 0;
        let mut updated_count: i64 = 0;
        let mut skipped_count: i64 = inspection
            .summary
            .get("ignored_rows_count")
            .and_then(Value::as_i64)
            .unwrap_or(0);
        let mut seen_sku_actions: HashSet<String> = HashSet::new();
        let mut sku_order: Vec<String> = Vec::new();
        let mut spends_by_sku: HashMap<String, UpsertSpendEntry> = HashMap::new();

        for &idx in &applicable_indices {
            let m = &inspection.matches[idx];
            let sku = m
                .get("product_sku")
                .and_then(Value::as_str)
                .unwrap_or("")
                .trim()
                .to_owned();
            let group_id = inspection
                .sku_to_group
                .get(&sku)
                .copied()
                .or_else(|| m.get("group_id").and_then(Value::as_i64));
            let action = m.get("action").and_then(Value::as_str).unwrap_or("insert");

            if seen_sku_actions.insert(sku.clone()) {
                match action {
                    "update" => updated_count += 1,
                    "identical" => skipped_count += 1,
                    _ => inserted_count += 1,
                }
            }

            let spent = m.get("spent").and_then(Value::as_f64).unwrap_or(0.0);
            let revenue = m.get("gmv").and_then(Value::as_f64).unwrap_or(0.0);
            let orders = m.get("orders").and_then(Value::as_i64).unwrap_or(0);
            let items_sold = m.get("items_sold").and_then(Value::as_i64).unwrap_or(0);
            let impressions = m.get("impressions").and_then(Value::as_i64).unwrap_or(0);
            let clicks = m.get("clicks").and_then(Value::as_i64).unwrap_or(0);
            let add_to_cart = m.get("add_to_cart").and_then(Value::as_i64).unwrap_or(0);

            if let Some(existing) = spends_by_sku.get_mut(&sku) {
                if existing.group_id.is_none() {
                    existing.group_id = group_id;
                }
                existing.spent = round2(existing.spent + spent);
                existing.revenue = round2(existing.revenue + revenue);
                existing.orders_with_ads += orders;
                existing.items_sold += items_sold;
                existing.impressions += impressions;
                existing.clicks += clicks;
                existing.add_to_cart += add_to_cart;
            } else {
                sku_order.push(sku.clone());
                spends_by_sku.insert(
                    sku.clone(),
                    UpsertSpendEntry {
                        group_id,
                        product_sku: sku,
                        spent,
                        revenue,
                        orders_with_ads: orders,
                        items_sold,
                        impressions,
                        clicks,
                        add_to_cart,
                    },
                );
            }
        }

        let group_ids: Vec<i64> = sku_order
            .iter()
            .filter_map(|sku| spends_by_sku.get(sku).and_then(|entry| entry.group_id))
            .collect::<BTreeSet<_>>()
            .into_iter()
            .collect();
        let mut group_members: HashMap<i64, Vec<String>> = HashMap::new();
        if !group_ids.is_empty() {
            for row in db(sqlx::query(
                "SELECT group_id::bigint AS group_id, btrim(product_sku) AS sku FROM ads_product_group_items WHERE company_id=$1 AND group_id=ANY($2) AND btrim(product_sku)<>'' ORDER BY group_id, is_primary DESC, CASE WHEN is_primary THEN -id ELSE id END",
            )
            .bind(actor.company_id)
            .bind(&group_ids)
            .fetch_all(&mut *tx)
            .await)?
            {
                let group_id: i64 = db(row.try_get("group_id"))?;
                let member: String = db(row.try_get("sku"))?;
                group_members.entry(group_id).or_default().push(member);
            }
        }
        for sku in &sku_order {
            let entry = &spends_by_sku[sku];
            let existing = db(sqlx::query(
                "SELECT id::bigint,import_managed,ads_category FROM ad_spend WHERE company_id=$1 AND btrim(product_sku)=$2 AND channel='ML' AND spend_date=$3 ORDER BY id LIMIT 1 FOR UPDATE",
            )
            .bind(actor.company_id)
            .bind(&entry.product_sku)
            .bind(target_date)
            .fetch_optional(&mut *tx)
            .await)?;

            let spend_id = if let Some(row) = existing {
                let id: i64 = db(row.try_get("id"))?;
                let import_managed: bool = db(row.try_get("import_managed"))?;
                if import_managed {
                    return Err(bad(
                        "Este total reúne origens de importação. Atualize o relatório da origem para preservar as demais parcelas.",
                    ));
                }
                db(sqlx::query(
                    "UPDATE ad_spend SET ads_group_id=coalesce($1,ads_group_id),channel='ML',marketplace='ML',ads_category=CASE WHEN ads_category='MANUAL' THEN ads_category ELSE 'DIARIO' END,spent=$2,revenue=$3,orders_with_ads=$4,items_sold=$5,impressions=$6,clicks=$7,add_to_cart=$8,updated_at=now() WHERE id=$9 AND company_id=$10",
                )
                .bind(entry.group_id)
                .bind(entry.spent)
                .bind(entry.revenue)
                .bind(entry.orders_with_ads)
                .bind(entry.items_sold)
                .bind(entry.impressions)
                .bind(entry.clicks)
                .bind(entry.add_to_cart)
                .bind(id)
                .bind(actor.company_id)
                .execute(&mut *tx)
                .await)?;
                id
            } else {
                db(sqlx::query_scalar::<_, i64>(
                    "INSERT INTO ad_spend(company_id,ads_group_id,product_sku,channel,spend_date,marketplace,ads_category,import_managed,budget,spent,orders_with_ads,total_orders,impressions,clicks,revenue,items_sold,add_to_cart,created_at,updated_at) VALUES($1,$2,$3,'ML',$4,'ML','DIARIO',false,0,$5,$6,0,$7,$8,$9,$10,$11,now(),now()) RETURNING id::bigint",
                )
                .bind(actor.company_id)
                .bind(entry.group_id)
                .bind(&entry.product_sku)
                .bind(target_date)
                .bind(entry.spent)
                .bind(entry.orders_with_ads)
                .bind(entry.impressions)
                .bind(entry.clicks)
                .bind(entry.revenue)
                .bind(entry.items_sold)
                .bind(entry.add_to_cart)
                .fetch_one(&mut *tx)
                .await)?
            };

            if entry.orders_with_ads > 0 && entry.spent >= 0.0 {
                let mut members = entry
                    .group_id
                    .and_then(|gid| group_members.get(&gid).cloned())
                    .unwrap_or_default();
                if members.is_empty() {
                    members.push(entry.product_sku.clone());
                }
                let spend = super::weekly::SpendResponse {
                    id: spend_id,
                    ads_group_id: entry.group_id,
                    product_sku: entry.product_sku.clone(),
                    channel: "ML".into(),
                    spend_date: target_date,
                    budget: 0.0,
                    spent: entry.spent,
                    orders_with_ads: entry.orders_with_ads,
                    total_orders: 0,
                    marketplace: Some("ML".into()),
                };
                super::weekly::apply_ads_cost(&mut tx, actor.company_id, &members, &spend).await?;
            }
        }

        let total_spent = inspection
            .summary
            .get("total_spent")
            .and_then(Value::as_f64)
            .unwrap_or(0.0);
        let total_gmv = inspection
            .summary
            .get("total_gmv")
            .and_then(Value::as_f64)
            .unwrap_or(0.0);
        let overlap_notes = inspection
            .summary
            .get("overlap_notes")
            .cloned()
            .unwrap_or_else(|| json!([]));

        json!({
            "success": true,
            "period": target_date.to_string(),
            "report_type": "ML_PRODUCT",
            "inserted_count": inserted_count,
            "updated_count": updated_count,
            "skipped_count": skipped_count,
            "no_changes": false,
            "replace_policy": "upsert",
            "total_spent": total_spent,
            "total_gmv": total_gmv,
            "unmapped_products": inspection.unmapped_products,
            "overlap_notes": overlap_notes,
            "updated_skus": inspection.updated_skus,
            "inserted_skus": inspection.inserted_skus,
        })
    };

    record_upload_audit(
        &mut tx,
        &headers,
        actor.company_id,
        &actor.user_id,
        &filename,
        &ext,
        &replace_policy,
        &result,
    )
    .await?;

    db(tx.commit().await)?;
    Ok(Json(result))
}

struct UpsertSpendEntry {
    group_id: Option<i64>,
    product_sku: String,
    spent: f64,
    revenue: f64,
    orders_with_ads: i64,
    items_sold: i64,
    impressions: i64,
    clicks: i64,
    add_to_cart: i64,
}

async fn receive_file(form: &mut Multipart, default_name: &str) -> ApiResult<(String, Vec<u8>)> {
    while let Some(field) = form
        .next_field()
        .await
        .map_err(|_| bad("Multipart inválido."))?
    {
        if field.name() != Some("file") {
            continue;
        }
        let name = field
            .file_name()
            .and_then(|v| FsPath::new(v).file_name())
            .and_then(|v| v.to_str())
            .filter(|v| !v.trim().is_empty())
            .unwrap_or(default_name)
            .to_owned();
        let bytes = field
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

async fn require_import(pool: &PgPool, actor: &AuthorizedActor) -> ApiResult<()> {
    if actor.is_superuser {
        return Ok(());
    }
    let allowed = db(sqlx::query_scalar::<_, bool>(
        r#"
        WITH active_teams AS (
          SELECT m.team_id
          FROM organization_team_memberships m
          WHERE m.company_id=$1 AND m.user_id=$2 AND m.is_active
            AND (m.starts_at IS NULL OR m.starts_at<=now())
            AND (m.ends_at IS NULL OR m.ends_at>now())
          UNION
          SELECT tm.team_id
          FROM team_members tm
          JOIN team_companies tc ON tc.team_id=tm.team_id
          WHERE tc.company_id=$1 AND tm.user_id=$2
        )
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
            AND (r.default_scope IN ('company','global')
              OR (r.default_scope='team' AND EXISTS(SELECT 1 FROM active_teams)))
            AND (ua.starts_at IS NULL OR ua.starts_at<=now())
            AND (ua.ends_at IS NULL OR ua.ends_at>now())
        )
        OR EXISTS(
          SELECT 1 FROM user_responsibility_assignments ua
          JOIN operational_responsibilities r ON r.id=ua.responsibility_id AND r.company_id=ua.company_id AND r.is_active
          JOIN responsibility_capabilities rc ON rc.responsibility_id=r.id
          JOIN access_capabilities c ON c.id=rc.capability_id AND c.key='marketing.ads_import'
          WHERE ua.company_id=$1 AND ua.user_id=$2 AND ua.is_active
            AND (r.default_scope IN ('company','global')
              OR (r.default_scope='team' AND r.team_id IN (SELECT team_id FROM active_teams)))
            AND (ua.starts_at IS NULL OR ua.starts_at<=now())
            AND (ua.ends_at IS NULL OR ua.ends_at>now())
        )
        "#,
    )
    .bind(actor.company_id)
    .bind(&actor.user_id)
    .fetch_one(pool)
    .await)?;
    if allowed {
        Ok(())
    } else {
        Err(fail(
            StatusCode::FORBIDDEN,
            "Permissão necessária: marketing.ads_import.",
        ))
    }
}

async fn record_preview_audit(
    conn: &mut PgConnection,
    headers: &HeaderMap,
    company_id: i64,
    actor_id: &str,
    filename: &str,
    ext: &str,
    result: &Value,
) -> ApiResult<()> {
    let summary = &result["summary"];
    db(sqlx::query(
        r#"INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,entity_label_snapshot,changes_json,metadata_json,source_client,request_id,outcome,created_at) VALUES(now(),$1,'user',$2,(SELECT name FROM "user" WHERE id=$2),'sales.ads_file_previewed','ad_spend_preview',$3,$4,$5,'web',$6,'success',now())"#,
    )
    .bind(company_id)
    .bind(actor_id)
    .bind(filename)
    .bind(
        json!({
            "period_start": summary["period_start"],
            "period_end": summary["period_end"],
            "matched_count": summary["matched_rows_count"],
            "unmapped_count": summary["unmapped_rows_count"],
            "report_type": summary["report_type"],
        })
        .to_string(),
    )
    .bind(json!({"filename": filename, "format": ext, "provider": "mercadolivre"}).to_string())
    .bind(headers.get("x-request-id").and_then(|v| v.to_str().ok()))
    .execute(&mut *conn)
    .await)?;
    Ok(())
}

async fn record_upload_audit(
    conn: &mut PgConnection,
    headers: &HeaderMap,
    company_id: i64,
    actor_id: &str,
    filename: &str,
    ext: &str,
    replace_policy: &str,
    result: &Value,
) -> ApiResult<()> {
    db(sqlx::query(
        r#"INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,entity_label_snapshot,changes_json,metadata_json,source_client,request_id,outcome,created_at) VALUES(now(),$1,'user',$2,(SELECT name FROM "user" WHERE id=$2),'sales.ads_csv_uploaded','ad_spend',$3,$4,$5,'web',$6,'success',now())"#,
    )
    .bind(company_id)
    .bind(actor_id)
    .bind(filename)
    .bind(
        json!({
            "period": result["period"],
            "inserted_count": result["inserted_count"],
            "unmapped_count": result["unmapped_products"].as_array().map(Vec::len).unwrap_or(0),
            "replace_policy": replace_policy,
            "report_type": result["report_type"],
        })
        .to_string(),
    )
    .bind(json!({"filename": filename, "format": ext, "provider": "mercadolivre"}).to_string())
    .bind(headers.get("x-request-id").and_then(|v| v.to_str().ok()))
    .execute(&mut *conn)
    .await)?;
    Ok(())
}

#[derive(Clone, Debug)]
struct MlMetrics {
    spent: f64,
    revenue: f64,
    impressions: i64,
    clicks: i64,
    items_sold: i64,
    orders: i64,
    add_to_cart: i64,
    platform_acos: Option<f64>,
    platform_roas: Option<f64>,
    direct_orders: i64,
    indirect_orders: i64,
    direct_revenue: f64,
    indirect_revenue: f64,
}

#[derive(Clone, Debug)]
struct MlItemRecord {
    external_id: String,
    name: String,
    campaign_name: String,
    campaigns: Vec<String>,
    status: String,
    metrics: MlMetrics,
}

#[derive(Clone, Debug)]
struct MlAggregateRow {
    name: String,
    ml_id: String,
    spent: f64,
    gmv: f64,
    impressions: i64,
    clicks: i64,
    orders: i64,
}

struct MlInspection {
    summary: Value,
    matches: Vec<Value>,
    unmapped_products: Vec<Value>,
    aggregate_rows: Vec<Value>,
    target_date: Option<NaiveDate>,
    date_error: Option<String>,
    is_multi_day: bool,
    manual_collision_skus: Vec<String>,
    divergent_collision_skus: Vec<String>,
    ambiguous_collision_skus: Vec<String>,
    regressive_collision_skus: Vec<String>,
    updated_skus: Vec<String>,
    inserted_skus: Vec<String>,
    raw_item_records: Vec<MlItemRecord>,
    ext_to_sku: HashMap<String, String>,
    sku_to_group: HashMap<String, i64>,
}

fn round2(value: f64) -> f64 {
    (value * 100.0).round() / 100.0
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
            other => other,
        })
        .collect()
}

fn collapse_spaces(value: &str) -> String {
    value.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn norm_collapsed(value: &str) -> String {
    collapse_spaces(&normalize_label(value))
}

fn safe_float(raw: &str) -> f64 {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed == "-" {
        return 0.0;
    }
    let mut s = trimmed.replace("R$", "").replace('%', "").trim().to_owned();
    if s.is_empty() {
        return 0.0;
    }
    if s.contains('.') && s.contains(',') {
        if s.rfind(',') > s.rfind('.') {
            s = s.replace('.', "").replace(',', ".");
        } else {
            s = s.replace(',', "");
        }
    } else if s.contains(',') {
        let parts: Vec<&str> = s.split(',').collect();
        if parts.last().map(|p| p.len()) == Some(3) && parts.len() > 1 {
            s = s.replace(',', "");
        } else {
            s = s.replace(',', ".");
        }
    } else if s.contains('.') {
        let parts: Vec<&str> = s.split('.').collect();
        if parts.last().map(|p| p.len()) == Some(3) && parts.len() > 1 {
            s = s.replace('.', "");
        }
    }
    s.parse::<f64>().unwrap_or(0.0)
}

fn safe_int(raw: &str) -> i64 {
    safe_float(raw) as i64
}

fn normalize_ml_product_id(value: &str) -> String {
    static RE: OnceLock<Regex> = OnceLock::new();
    let re = RE.get_or_init(|| Regex::new(r"^(ML[A-Z])-(\d+)$").unwrap());
    let clean = value.trim().to_uppercase();
    re.replace(&clean, "${1}${2}").into_owned()
}

fn split_external_ids(value: &str) -> Vec<String> {
    static RE: OnceLock<Regex> = OnceLock::new();
    let re = RE.get_or_init(|| Regex::new(r"[,;\s]+").unwrap());
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    for tok in re.split(value) {
        if tok.trim().is_empty() {
            continue;
        }
        let norm = normalize_ml_product_id(tok);
        if seen.insert(norm.clone()) {
            out.push(norm);
        }
    }
    out
}

fn decode_csv_bytes(bytes: &[u8]) -> String {
    let decoded = if let Some(stripped) = bytes.strip_prefix(&[0xEF, 0xBB, 0xBF]) {
        std::str::from_utf8(stripped).map(str::to_owned).ok()
    } else {
        std::str::from_utf8(bytes).map(str::to_owned).ok()
    };
    if let Some(text) = decoded {
        return text;
    }
    bytes
        .iter()
        .map(|&b| match b {
            0x80 => '\u{20AC}',
            0x82 => '\u{201A}',
            0x83 => '\u{0192}',
            0x84 => '\u{201E}',
            0x85 => '\u{2026}',
            0x86 => '\u{2020}',
            0x87 => '\u{2021}',
            0x88 => '\u{02C6}',
            0x89 => '\u{2030}',
            0x8A => '\u{0160}',
            0x8B => '\u{2039}',
            0x8C => '\u{0152}',
            0x8E => '\u{017D}',
            0x91 => '\u{2018}',
            0x92 => '\u{2019}',
            0x93 => '\u{201C}',
            0x94 => '\u{201D}',
            0x95 => '\u{2022}',
            0x96 => '\u{2013}',
            0x97 => '\u{2014}',
            0x98 => '\u{02DC}',
            0x99 => '\u{2122}',
            0x9A => '\u{0161}',
            0x9B => '\u{203A}',
            0x9C => '\u{0153}',
            0x9E => '\u{017E}',
            0x9F => '\u{0178}',
            other => char::from(other),
        })
        .collect()
}

fn parse_csv_rows(text: &str, delimiter: char) -> Vec<Vec<String>> {
    let mut rows = Vec::new();
    let mut row = Vec::new();
    let mut field = String::new();
    let mut chars = text.chars().peekable();
    let mut in_quotes = false;
    let mut at_field_start = true;

    while let Some(c) = chars.next() {
        if in_quotes {
            if c == '"' {
                if chars.peek() == Some(&'"') {
                    chars.next();
                    field.push('"');
                } else {
                    in_quotes = false;
                }
            } else {
                field.push(c);
            }
        } else if c == '"' && at_field_start {
            in_quotes = true;
            at_field_start = false;
        } else if c == delimiter {
            row.push(field.trim().to_owned());
            field.clear();
            at_field_start = true;
        } else if c == '\r' {
            if chars.peek() == Some(&'\n') {
                chars.next();
            }
            row.push(field.trim().to_owned());
            field.clear();
            if row.iter().any(|cell| !cell.is_empty()) {
                rows.push(std::mem::take(&mut row));
            } else {
                row.clear();
            }
            at_field_start = true;
        } else if c == '\n' {
            row.push(field.trim().to_owned());
            field.clear();
            if row.iter().any(|cell| !cell.is_empty()) {
                rows.push(std::mem::take(&mut row));
            } else {
                row.clear();
            }
            at_field_start = true;
        } else {
            field.push(c);
            at_field_start = false;
        }
    }

    if !field.is_empty() || !row.is_empty() {
        row.push(field.trim().to_owned());
        if row.iter().any(|cell| !cell.is_empty()) {
            rows.push(row);
        }
    }
    rows
}

fn build_csv_rows_auto(text: &str) -> Vec<Vec<String>> {
    let mut cleaned_lines = Vec::new();
    for line in text.lines() {
        let mut s = line.trim().to_owned();
        if s.starts_with('"') && s.ends_with('"') && s.len() > 2 {
            let inner = &s[1..s.len() - 1];
            if inner.contains("\"\"") || inner.contains(',') || inner.contains(';') {
                s = inner.replace("\"\"", "\"");
            }
        }
        cleaned_lines.push(s);
    }
    let cleaned_text = cleaned_lines.join("\n");
    let sample_lines: Vec<&str> = cleaned_text
        .lines()
        .filter(|l| !l.trim().is_empty())
        .take(20)
        .collect();
    let best = [',', ';', '|', '\t']
        .into_iter()
        .max_by_key(|delim| {
            sample_lines
                .iter()
                .map(|line| line.matches(*delim).count())
                .sum::<usize>()
        })
        .filter(|delim| {
            sample_lines
                .iter()
                .map(|line| line.matches(*delim).count())
                .sum::<usize>()
                > 0
        })
        .unwrap_or(',');
    parse_csv_rows(&cleaned_text, best)
}

fn read_xlsx_entry(archive: &mut ZipArchive<Cursor<&[u8]>>, name: &str) -> Result<String, String> {
    let entry = archive
        .by_name(name)
        .map_err(|_| format!("Falha ao ler arquivo XLSX: entrada ausente ({name})"))?;
    if entry.encrypted() || entry.size() > MAX_XLSX_ENTRY {
        return Err("Falha ao ler arquivo XLSX: entrada excede limite permitido.".into());
    }
    let mut bytes = Vec::with_capacity(entry.size() as usize);
    entry
        .take(MAX_XLSX_ENTRY + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| "Falha ao ler arquivo XLSX: erro ao descompactar.".to_owned())?;
    if bytes.len() as u64 > MAX_XLSX_ENTRY {
        return Err("Falha ao ler arquivo XLSX: entrada excede limite permitido.".into());
    }
    String::from_utf8(bytes).map_err(|_| "Falha ao ler arquivo XLSX: XML não está em UTF-8.".into())
}

fn local_name(name: &[u8]) -> &[u8] {
    name.rsplit(|byte| *byte == b':').next().unwrap_or(name)
}

fn xml_attribute(
    event: &quick_xml::events::BytesStart<'_>,
    name: &[u8],
    decoder: quick_xml::encoding::Decoder,
) -> Result<Option<String>, String> {
    for attribute in event.attributes() {
        let attribute = attribute.map_err(|_| "Falha ao ler arquivo XLSX: atributo XML inválido.".to_owned())?;
        if attribute.key.local_name().as_ref() == name {
            return attribute
                .decode_and_unescape_value(decoder)
                .map(|value| Some(value.into_owned()))
                .map_err(|_| "Falha ao ler arquivo XLSX: valor de atributo inválido.".to_owned());
        }
    }
    Ok(None)
}

fn decode_xml_text(
    event: &quick_xml::events::BytesText<'_>,
) -> Result<String, String> {
    let decoded = event
        .decode()
        .map_err(|_| "Falha ao ler arquivo XLSX: texto XML inválido.".to_owned())?;
    quick_xml::escape::unescape(&decoded)
        .map(|value| value.into_owned())
        .map_err(|_| "Falha ao ler arquivo XLSX: entidade XML inválida.".to_owned())
}

fn parse_shared_strings_xml(xml: &str) -> Result<Vec<String>, String> {
    let mut reader = XmlReader::from_str(xml);
    let mut buffer = Vec::new();
    let mut strings = Vec::new();
    let mut in_item = false;
    let mut in_text = false;
    let mut current = String::new();
    loop {
        match reader.read_event_into(&mut buffer) {
            Ok(Event::Start(event)) => match local_name(event.name().as_ref()) {
                b"si" => {
                    in_item = true;
                    current.clear();
                }
                b"t" if in_item => in_text = true,
                _ => {}
            },
            Ok(Event::End(event)) => match local_name(event.name().as_ref()) {
                b"t" => in_text = false,
                b"si" => {
                    if strings.len() >= MAX_XLSX_CELLS {
                        return Err("Falha ao ler arquivo XLSX: tabela de textos excede o limite.".into());
                    }
                    strings.push(std::mem::take(&mut current));
                    in_item = false;
                }
                _ => {}
            },
            Ok(Event::Text(event)) if in_text => {
                current.push_str(&decode_xml_text(&event)?);
            }
            Ok(Event::CData(event)) if in_text => {
                let s = event
                    .decode()
                    .map_err(|_| "Falha ao ler arquivo XLSX: texto CDATA inválido.".to_owned())?;
                current.push_str(&s);
            }
            Ok(Event::Eof) => return Ok(strings),
            Err(_) => return Err("Falha ao ler arquivo XLSX: sharedStrings.xml inválido.".into()),
            _ => {}
        }
        buffer.clear();
    }
}

fn cell_reference_column(reference: &str) -> Option<usize> {
    let mut column = 0usize;
    let mut saw_letter = false;
    for byte in reference.bytes().take_while(|b| b.is_ascii_alphabetic()) {
        saw_letter = true;
        column = column
            .checked_mul(26)?
            .checked_add((byte.to_ascii_uppercase() - b'A' + 1) as usize)?;
    }
    saw_letter.then(|| column - 1)
}

fn parse_worksheet_rows(xml: &str, shared_strings: &[String]) -> Result<Vec<Vec<String>>, String> {
    let mut reader = XmlReader::from_str(xml);
    let mut buffer = Vec::new();
    let mut rows: Vec<Vec<String>> = Vec::new();
    let mut in_row = false;
    let mut current_cells: Vec<String> = Vec::new();
    let mut current_column: Option<usize> = None;
    let mut cell_type = String::new();
    let mut in_value = false;
    let mut in_is = false;
    let mut in_is_t = false;
    let mut cell_v = String::new();
    let mut cell_is = String::new();
    let mut cell_count = 0usize;

    loop {
        match reader.read_event_into(&mut buffer) {
            Ok(Event::Start(event)) => match local_name(event.name().as_ref()) {
                b"row" => {
                    if rows.len() >= MAX_XLSX_ROWS {
                        return Err("Arquivo excede o limite de linhas.".into());
                    }
                    in_row = true;
                    current_cells.clear();
                }
                b"c" if in_row => {
                    let col = xml_attribute(&event, b"r", reader.decoder())?
                        .as_deref()
                        .and_then(cell_reference_column)
                        .unwrap_or(current_cells.len());
                    if col >= MAX_XLSX_COLUMNS {
                        return Err("Arquivo excede o limite de colunas.".into());
                    }
                    cell_count += 1;
                    if cell_count > MAX_XLSX_CELLS {
                        return Err("Arquivo excede o limite de células.".into());
                    }
                    if col >= current_cells.len() {
                        current_cells.resize(col + 1, String::new());
                    }
                    current_column = Some(col);
                    cell_type = xml_attribute(&event, b"t", reader.decoder())?.unwrap_or_default();
                    cell_v.clear();
                    cell_is.clear();
                    in_value = false;
                    in_is = false;
                    in_is_t = false;
                }
                b"v" if current_column.is_some() => in_value = true,
                b"is" if current_column.is_some() => in_is = true,
                b"t" if current_column.is_some() && (in_is || cell_type == "inlineStr") => {
                    in_is_t = true;
                }
                _ => {}
            },
            Ok(Event::Empty(event)) if in_row && local_name(event.name().as_ref()) == b"c" => {
                let col = xml_attribute(&event, b"r", reader.decoder())?
                    .as_deref()
                    .and_then(cell_reference_column)
                    .unwrap_or(current_cells.len());
                if col >= MAX_XLSX_COLUMNS {
                    return Err("Arquivo excede o limite de colunas.".into());
                }
                cell_count += 1;
                if cell_count > MAX_XLSX_CELLS {
                    return Err("Arquivo excede o limite de células.".into());
                }
                if col >= current_cells.len() {
                    current_cells.resize(col + 1, String::new());
                }
            }
            Ok(Event::Text(event)) => {
                if in_value {
                    cell_v.push_str(&decode_xml_text(&event)?);
                } else if in_is_t {
                    cell_is.push_str(&decode_xml_text(&event)?);
                }
            }
            Ok(Event::CData(event)) => {
                let text = event
                    .decode()
                    .map_err(|_| "Falha ao ler arquivo XLSX: texto XML inválido.".to_owned())?;
                if in_value {
                    cell_v.push_str(&text);
                } else if in_is_t {
                    cell_is.push_str(&text);
                }
            }
            Ok(Event::End(event)) => match local_name(event.name().as_ref()) {
                b"v" => in_value = false,
                b"is" => in_is = false,
                b"t" => in_is_t = false,
                b"c" => {
                    if let Some(col) = current_column.take() {
                        let mut val = cell_v.clone();
                        if val.is_empty() && cell_type == "inlineStr" {
                            val = cell_is.clone();
                        }
                        if cell_type == "s" {
                            if let Ok(idx) = val.parse::<usize>() {
                                if let Some(shared) = shared_strings.get(idx) {
                                    val = shared.clone();
                                }
                            }
                        }
                        if col < current_cells.len() {
                            current_cells[col] = val;
                        }
                    }
                }
                b"row" => {
                    in_row = false;
                    if current_cells.len() == 1
                        && (current_cells[0].contains(',') || current_cells[0].contains(';'))
                    {
                        let delim = if current_cells[0].contains(';')
                            && !current_cells[0].contains(',')
                        {
                            ';'
                        } else {
                            ','
                        };
                        let parsed = parse_csv_rows(&current_cells[0], delim);
                        if let Some(first_row) = parsed.into_iter().next() {
                            rows.push(first_row);
                        } else {
                            rows.push(std::mem::take(&mut current_cells));
                        }
                    } else if !current_cells.is_empty() {
                        rows.push(
                            current_cells
                                .iter()
                                .map(|c| c.trim().to_owned())
                                .collect(),
                        );
                        current_cells.clear();
                    }
                }
                _ => {}
            },
            Ok(Event::Eof) => return Ok(rows),
            Err(_) => return Err("Falha ao ler arquivo XLSX: XML de aba inválido.".into()),
            _ => {}
        }
        buffer.clear();
    }
}

fn extract_sheets_from_xlsx(bytes: &[u8]) -> Result<Vec<Vec<Vec<String>>>, String> {
    let mut archive = ZipArchive::new(Cursor::new(bytes))
        .map_err(|_| "Falha ao ler arquivo XLSX: arquivo inválido ou corrompido.".to_owned())?;
    if archive.len() > MAX_XLSX_ENTRIES {
        return Err("Falha ao ler arquivo XLSX: arquivo possui entradas demais.".into());
    }
    let mut expanded = 0u64;
    let mut namelist = Vec::with_capacity(archive.len());
    for index in 0..archive.len() {
        let entry = archive
            .by_index(index)
            .map_err(|_| "Falha ao ler arquivo XLSX: arquivo inválido.".to_owned())?;
        if entry.encrypted() || entry.size() > MAX_XLSX_ENTRY {
            return Err("Falha ao ler arquivo XLSX: conteúdo excede limite permitido.".into());
        }
        expanded = expanded.saturating_add(entry.size());
        if expanded > MAX_XLSX_UNCOMPRESSED {
            return Err("Falha ao ler arquivo XLSX: conteúdo descompactado excede 64 MB.".into());
        }
        namelist.push(entry.name().to_owned());
    }

    let ss_name = namelist
        .iter()
        .find(|n| n.to_ascii_lowercase() == "xl/sharedstrings.xml")
        .cloned();
    let shared_strings = if let Some(name) = ss_name {
        parse_shared_strings_xml(&read_xlsx_entry(&mut archive, &name)?)?
    } else {
        Vec::new()
    };

    static SHEET_NUM_RE: OnceLock<Regex> = OnceLock::new();
    let sheet_num_re = SHEET_NUM_RE.get_or_init(|| Regex::new(r"(\d+)\.xml$").unwrap());

    let mut sheet_targets: Vec<String> = namelist
        .into_iter()
        .filter(|n| {
            let lower = n.to_ascii_lowercase();
            lower.starts_with("xl/worksheets/") && lower.ends_with(".xml")
        })
        .collect();
    sheet_targets.sort_by_key(|path| {
        let lower = path.to_ascii_lowercase();
        let num = sheet_num_re
            .captures(&lower)
            .and_then(|c| c.get(1))
            .and_then(|m| m.as_str().parse::<usize>().ok())
            .unwrap_or(999_999);
        (num, lower)
    });

    if sheet_targets.is_empty() {
        return Err("Nenhuma planilha encontrada no arquivo XLSX.".into());
    }

    let mut sheets = Vec::with_capacity(sheet_targets.len());
    for target in sheet_targets {
        let xml = read_xlsx_entry(&mut archive, &target)?;
        sheets.push(parse_worksheet_rows(&xml, &shared_strings)?);
    }
    Ok(sheets)
}

struct ParsedMlTable {
    period_str: Option<String>,
    header_row: Vec<String>,
    data_rows: Vec<Vec<String>>,
}

fn parse_ml_table(mut sheets: Vec<Vec<Vec<String>>>) -> Result<ParsedMlTable, String> {
    let mut period_str: Option<String> = None;
    let mut found: Option<(usize, usize, Vec<String>)> = None;

    for (sheet_idx, sheet_rows) in sheets.iter().enumerate() {
        for (idx, row) in sheet_rows.iter().enumerate() {
            if row.is_empty() {
                continue;
            }
            for (col_i, cell) in row.iter().enumerate() {
                let cell_clean = cell.trim().trim_start_matches('\u{feff}');
                let cell_norm = norm_collapsed(cell_clean);
                if cell_norm == "periodo"
                    || cell_norm == "period"
                    || cell_norm.starts_with("periodo:")
                    || cell_norm.starts_with("period:")
                {
                    if let Some((_, rhs)) = cell_clean.split_once(':') {
                        let candidate = rhs.trim();
                        if !candidate.is_empty() {
                            period_str = Some(candidate.to_owned());
                        }
                    }
                    if period_str.is_none() {
                        for next_cell in row.iter().skip(col_i + 1) {
                            let candidate = next_cell.trim();
                            if !candidate.is_empty() {
                                period_str = Some(candidate.to_owned());
                                break;
                            }
                        }
                    }
                }
            }

            if found.is_some() {
                continue;
            }

            let normalized_cols: Vec<String> = row
                .iter()
                .map(|c| norm_collapsed(c))
                .filter(|c| !c.is_empty())
                .collect();

            let has_ad_code = normalized_cols.iter().any(|c| {
                matches!(
                    c.as_str(),
                    "codigo do anuncio"
                        | "id do anuncio"
                        | "codigo anuncio"
                        | "ad code"
                        | "ad id"
                        | "item id"
                        | "listing id"
                        | "codigo da publicacao"
                        | "id da publicacao"
                ) || c.contains("codigo do anuncio")
                    || c.contains("id do anuncio")
            });
            let has_ad_title = normalized_cols.iter().any(|c| {
                matches!(
                    c.as_str(),
                    "titulo do anuncio patrocinado"
                        | "titulo do anuncio"
                        | "nome do anuncio"
                        | "anuncio patrocinado"
                        | "titulo da publicacao"
                        | "ad title"
                        | "listing title"
                ) || c.starts_with("titulo do anuncio")
                    || c.starts_with("nome do anuncio")
            });

            if has_ad_code && has_ad_title {
                found = Some((
                    sheet_idx,
                    idx,
                    row.iter()
                        .map(|c| c.trim().trim_start_matches('\u{feff}').to_owned())
                        .collect(),
                ));
            }
        }
    }

    let Some((sheet_idx, header_idx, header_row)) = found else {
        return Err(
            "Cabeçalho da tabela Mercado Livre não encontrado (esperado 'Código do anúncio' e 'Título do anúncio patrocinado')."
                .into(),
        );
    };
    let mut sheet_rows = sheets.swap_remove(sheet_idx);
    let data_rows = sheet_rows.split_off(header_idx + 1);
    Ok(ParsedMlTable {
        period_str,
        header_row,
        data_rows,
    })
}

fn ml_month_number(name: &str) -> Option<u32> {
    match name {
        "jan" | "janeiro" | "january" => Some(1),
        "fev" | "fevereiro" | "feb" | "february" => Some(2),
        "mar" | "marco" | "march" => Some(3),
        "abr" | "abril" | "apr" | "april" => Some(4),
        "mai" | "maio" | "may" => Some(5),
        "jun" | "junho" | "june" => Some(6),
        "jul" | "julho" | "july" => Some(7),
        "ago" | "agosto" | "aug" | "august" => Some(8),
        "set" | "setembro" | "sep" | "sept" | "september" => Some(9),
        "out" | "outubro" | "oct" | "october" => Some(10),
        "nov" | "novembro" | "november" => Some(11),
        "dez" | "dezembro" | "dec" | "december" => Some(12),
        _ => None,
    }
}

fn extract_ml_dates(value: &str) -> Vec<NaiveDate> {
    let text = normalize_label(value);
    if text.is_empty() || text == "-" {
        return Vec::new();
    }

    let bytes = text.as_bytes();
    let has_digit_boundary = |start: usize, end: usize| -> bool {
        let left_ok = start == 0 || !bytes[start - 1].is_ascii_digit();
        let right_ok = end >= bytes.len() || !bytes[end].is_ascii_digit();
        left_ok && right_ok
    };

    let mut found: Vec<(usize, NaiveDate)> = Vec::new();
    let mut used_spans: Vec<(usize, usize)> = Vec::new();
    let overlaps = |span: (usize, usize), spans: &[(usize, usize)]| -> bool {
        spans.iter().any(|&(s, e)| !(span.1 <= s || span.0 >= e))
    };

    static TEXT_RE: OnceLock<Regex> = OnceLock::new();
    let text_re = TEXT_RE.get_or_init(|| {
        Regex::new(r"(\d{1,2})[-/\s]+(?:de\s+)?([a-z]+)[-/\s]+(?:de\s+)?(20\d{2})").unwrap()
    });
    for cap in text_re.captures_iter(&text) {
        let whole = cap.get(0).unwrap();
        if !has_digit_boundary(whole.start(), whole.end()) {
            continue;
        }
        let Some(month) = ml_month_number(cap.get(2).unwrap().as_str()) else {
            continue;
        };
        let Ok(day) = cap.get(1).unwrap().as_str().parse::<u32>() else {
            continue;
        };
        let Ok(year) = cap.get(3).unwrap().as_str().parse::<i32>() else {
            continue;
        };
        if let Some(dt) = NaiveDate::from_ymd_opt(year, month, day) {
            found.push((whole.start(), dt));
            used_spans.push((whole.start(), whole.end()));
        }
    }

    static ISO_RE: OnceLock<Regex> = OnceLock::new();
    let iso_re = ISO_RE.get_or_init(|| {
        Regex::new(r"(20\d{2})[-/.](0?[1-9]|1[0-2])[-/.](0?[1-9]|[12]\d|3[01])").unwrap()
    });
    for cap in iso_re.captures_iter(&text) {
        let whole = cap.get(0).unwrap();
        if !has_digit_boundary(whole.start(), whole.end())
            || overlaps((whole.start(), whole.end()), &used_spans)
        {
            continue;
        }
        let Ok(year) = cap.get(1).unwrap().as_str().parse::<i32>() else {
            continue;
        };
        let Ok(month) = cap.get(2).unwrap().as_str().parse::<u32>() else {
            continue;
        };
        let Ok(day) = cap.get(3).unwrap().as_str().parse::<u32>() else {
            continue;
        };
        if let Some(dt) = NaiveDate::from_ymd_opt(year, month, day) {
            found.push((whole.start(), dt));
            used_spans.push((whole.start(), whole.end()));
        }
    }

    static BR_RE: OnceLock<Regex> = OnceLock::new();
    let br_re = BR_RE.get_or_init(|| {
        Regex::new(r"(0?[1-9]|[12]\d|3[01])[-/.](0?[1-9]|1[0-2])[-/.](20\d{2})").unwrap()
    });
    for cap in br_re.captures_iter(&text) {
        let whole = cap.get(0).unwrap();
        if !has_digit_boundary(whole.start(), whole.end())
            || overlaps((whole.start(), whole.end()), &used_spans)
        {
            continue;
        }
        let Ok(day) = cap.get(1).unwrap().as_str().parse::<u32>() else {
            continue;
        };
        let Ok(month) = cap.get(2).unwrap().as_str().parse::<u32>() else {
            continue;
        };
        let Ok(year) = cap.get(3).unwrap().as_str().parse::<i32>() else {
            continue;
        };
        if let Some(dt) = NaiveDate::from_ymd_opt(year, month, day) {
            found.push((whole.start(), dt));
            used_spans.push((whole.start(), whole.end()));
        }
    }

    static SERIAL_RE: OnceLock<Regex> = OnceLock::new();
    let serial_re = SERIAL_RE.get_or_init(|| Regex::new(r"^\d{5}(?:\.\d+)?$").unwrap());
    if found.is_empty() && serial_re.is_match(&text) {
        if let Ok(serial_f) = text.parse::<f64>() {
            let serial = serial_f as i64;
            if (30_000..=70_000).contains(&serial) {
                if let Some(dt) = NaiveDate::from_ymd_opt(1899, 12, 30)
                    .and_then(|origin| origin.checked_add_signed(Duration::days(serial)))
                {
                    found.push((0, dt));
                }
            }
        }
    }

    found.sort_by_key(|(pos, _)| *pos);
    found.into_iter().map(|(_, dt)| dt).collect()
}

fn is_ml_revenue_column(collapsed: &str) -> bool {
    let excluded = ["taxa", "custo", "rate", "cost"];
    (collapsed == "receita"
        || collapsed.starts_with("receita (")
        || collapsed.starts_with("receita por vendas"))
        && !excluded.iter().any(|ex| collapsed.contains(ex))
}

fn select_metric(
    columns: &[(String, String)],
    predicate: impl Fn(&str) -> bool,
    default: Option<&str>,
) -> Result<Option<String>, String> {
    let candidates: Vec<&(String, String)> = columns
        .iter()
        .filter(|(label, _)| predicate(label))
        .collect();
    if candidates.is_empty() {
        return Ok(default.map(str::to_owned));
    }

    static PLACED_RE: OnceLock<Regex> = OnceLock::new();
    static PAID_RE: OnceLock<Regex> = OnceLock::new();
    static CONFIRMED_RE: OnceLock<Regex> = OnceLock::new();
    let placed_re = PLACED_RE.get_or_init(|| Regex::new(r"\bplaced\b|realizad").unwrap());
    let paid_re = PAID_RE.get_or_init(|| Regex::new(r"\bpaid\b|\bpag[oa]s?\b").unwrap());
    let confirmed_re =
        CONFIRMED_RE.get_or_init(|| Regex::new(r"\bconfirmed\b|confirmad").unwrap());

    let mut families = BTreeSet::new();
    for (label, _) in &candidates {
        if placed_re.is_match(label) {
            families.insert("placed");
        } else if paid_re.is_match(label) {
            families.insert("paid");
        } else if confirmed_re.is_match(label) {
            families.insert("confirmed");
        } else {
            families.insert("unspecified");
        }
    }
    if families.len() > 1 {
        return Err("Relatório com métricas de pedidos realizados, pagos ou confirmados misturadas. Exporte apenas uma dessas bases para importar os resultados sem ambiguidade.".into());
    }

    let direct: Vec<&(String, String)> = candidates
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
        .map(|(_, v)| safe_float(v).to_bits())
        .collect();
    if values.len() > 1 {
        return Err("Relatório com colunas conflitantes para a mesma métrica de Ads.".into());
    }
    Ok(Some(selected[0].1.clone()))
}

fn parse_ml_row_metrics(row_map: &HashMap<&str, &str>) -> Result<MlMetrics, String> {
    let columns: Vec<(String, String)> = row_map
        .iter()
        .filter(|(k, _)| !k.is_empty())
        .map(|(k, v)| (norm_collapsed(k), v.trim().to_owned()))
        .collect();

    let despesas_str = select_metric(
        &columns,
        |k| {
            k == "investimento"
                || k.starts_with("investimento (")
                || matches!(k, "despesas" | "custo" | "cost")
        },
        Some("0"),
    )?
    .unwrap_or_else(|| "0".into());

    let impressoes_str = select_metric(
        &columns,
        |k| matches!(k, "impressoes" | "impressions"),
        Some("0"),
    )?
    .unwrap_or_else(|| "0".into());

    let cliques_str = select_metric(
        &columns,
        |k| matches!(k, "cliques" | "clicks"),
        Some("0"),
    )?
    .unwrap_or_else(|| "0".into());

    let direct_orders_str = select_metric(&columns, |k| k == "vendas diretas", None)?;
    let indirect_orders_str = select_metric(&columns, |k| k == "vendas indiretas", None)?;
    let total_ads_orders_str =
        select_metric(&columns, |k| k.starts_with("vendas por publicidade"), None)?;

    let direct_rev_str = select_metric(
        &columns,
        |k| k.starts_with("receita por vendas diretas"),
        None,
    )?;
    let indirect_rev_str = select_metric(
        &columns,
        |k| k.starts_with("receita por vendas indiretas"),
        None,
    )?;
    let total_rev_str = select_metric(
        &columns,
        |k| k == "receita" || k.starts_with("receita ("),
        None,
    )?;

    let direct_orders = direct_orders_str.as_deref().map(safe_int).unwrap_or(0);
    let indirect_orders = indirect_orders_str.as_deref().map(safe_int).unwrap_or(0);
    let orders = total_ads_orders_str
        .as_deref()
        .map(safe_int)
        .unwrap_or(direct_orders + indirect_orders);

    let direct_revenue = direct_rev_str.as_deref().map(safe_float).unwrap_or(0.0);
    let indirect_revenue = indirect_rev_str.as_deref().map(safe_float).unwrap_or(0.0);
    let revenue = total_rev_str
        .as_deref()
        .map(safe_float)
        .unwrap_or_else(|| round2(direct_revenue + indirect_revenue));

    let acos_str = select_metric(&columns, |k| k == "acos" || k.starts_with("acos ("), None)?;
    let roas_str = select_metric(&columns, |k| k == "roas" || k.starts_with("roas ("), None)?;

    let spent = safe_float(&despesas_str);
    let impressions = safe_int(&impressoes_str);
    let clicks = safe_int(&cliques_str);
    let platform_acos = acos_str
        .as_deref()
        .filter(|v| !v.is_empty() && *v != "-")
        .map(safe_float);
    let platform_roas = roas_str
        .as_deref()
        .filter(|v| !v.is_empty() && *v != "-")
        .map(safe_float);

    Ok(MlMetrics {
        spent,
        revenue,
        impressions,
        clicks,
        items_sold: 0,
        orders,
        add_to_cart: 0,
        platform_acos,
        platform_roas,
        direct_orders,
        indirect_orders,
        direct_revenue,
        indirect_revenue,
    })
}

fn find_col<'a>(
    header: &'a [String],
    exact_names: &[&str],
    prefix_tokens: &[&str],
) -> Option<&'a str> {
    for col in header {
        let norm = norm_collapsed(col);
        if exact_names.contains(&norm.as_str())
            || prefix_tokens.iter().any(|prefix| norm.starts_with(prefix))
        {
            return Some(col.as_str());
        }
    }
    None
}

async fn resolve_ml_catalog_mappings(
    conn: &mut PgConnection,
    company_id: i64,
) -> ApiResult<(HashMap<String, String>, HashMap<String, i64>, HashMap<String, i64>)> {
    let mut ext_to_sku = HashMap::<String, String>::new();
    let profiles = db(sqlx::query(
        "SELECT ml_product_id, product_sku FROM product_profiles WHERE company_id=$1 AND ml_product_id IS NOT NULL",
    )
    .bind(company_id)
    .fetch_all(&mut *conn)
    .await)?;
    for row in profiles {
        let ext_val: Option<String> = db(row.try_get("ml_product_id"))?;
        let sku: String = db(row.try_get("product_sku"))?;
        let Some(ext_val) = ext_val.map(|v| v.trim().to_owned()).filter(|v| !v.is_empty()) else {
            continue;
        };
        for token in split_external_ids(&ext_val) {
            ext_to_sku.insert(token, sku.clone());
        }
    }

    let mut sku_to_group = HashMap::<String, i64>::new();
    let skus: Vec<String> = ext_to_sku.values().cloned().collect();
    if !skus.is_empty() {
        let items = db(sqlx::query(
            "SELECT group_id::bigint AS group_id, product_sku, is_primary FROM ads_product_group_items WHERE company_id=$1 AND product_sku=ANY($2)",
        )
        .bind(company_id)
        .bind(&skus)
        .fetch_all(&mut *conn)
        .await)?;
        let group_ids: Vec<i64> = items
            .iter()
            .filter_map(|r| r.try_get::<i64, _>("group_id").ok())
            .collect::<BTreeSet<_>>()
            .into_iter()
            .collect();
        let mut camp_group_ids = HashSet::new();
        if !group_ids.is_empty() {
            for r in db(sqlx::query(
                "SELECT id::bigint AS id, code FROM ads_product_groups WHERE company_id=$1 AND id=ANY($2)",
            )
            .bind(company_id)
            .bind(&group_ids)
            .fetch_all(&mut *conn)
            .await)?
            {
                let id: i64 = db(r.try_get("id"))?;
                let code: Option<String> = db(r.try_get("code"))?;
                if code.unwrap_or_default().starts_with("CAMP-") {
                    camp_group_ids.insert(id);
                }
            }
        }
        for item in items {
            let group_id: i64 = db(item.try_get("group_id"))?;
            if camp_group_ids.contains(&group_id) {
                continue;
            }
            let sku: String = db(item.try_get("product_sku"))?;
            let is_primary: bool = db(item.try_get("is_primary"))?;
            if !sku_to_group.contains_key(&sku) || is_primary {
                sku_to_group.insert(sku, group_id);
            }
        }
    }

    let missing_groups: Vec<(String, String)> = ext_to_sku
        .iter()
        .filter(|(_, p_sku)| !sku_to_group.contains_key(p_sku.as_str()))
        .map(|(ext_id, p_sku)| (format!("MLB-{ext_id}"), p_sku.clone()))
        .collect();
    if !missing_groups.is_empty() {
        let codes: Vec<String> = missing_groups.iter().map(|(code, _)| code.clone()).collect();
        let rows = db(sqlx::query(
            "SELECT id::bigint AS id, code FROM ads_product_groups WHERE company_id=$1 AND channel='ML' AND code=ANY($2)",
        )
        .bind(company_id)
        .bind(&codes)
        .fetch_all(&mut *conn)
        .await)?;
        let mut by_code = HashMap::<String, i64>::new();
        for row in rows {
            let code: String = db(row.try_get("code"))?;
            let id: i64 = db(row.try_get("id"))?;
            by_code.entry(code).or_insert(id);
        }
        for (code, p_sku) in missing_groups {
            if !sku_to_group.contains_key(&p_sku) {
                if let Some(&grp_id) = by_code.get(&code) {
                    sku_to_group.insert(p_sku, grp_id);
                }
            }
        }
    }

    let groups = db(sqlx::query(
        "SELECT id::bigint AS id, ml_product_id FROM ads_product_groups WHERE company_id=$1 AND channel IN ('ML','GLOBAL') AND ml_product_id IS NOT NULL",
    )
    .bind(company_id)
    .fetch_all(&mut *conn)
    .await)?;
    let profile_ext_ids: HashSet<String> = ext_to_sku.keys().cloned().collect();
    let mut unresolved_group_ids = Vec::new();
    let mut groups_by_ext_id: HashMap<String, Vec<i64>> = HashMap::new();
    for group in groups {
        let id: i64 = db(group.try_get("id"))?;
        let raw_ext: Option<String> = db(group.try_get("ml_product_id"))?;
        let raw_ext = raw_ext.unwrap_or_default().trim().to_owned();
        if raw_ext.is_empty() {
            continue;
        }
        if !profile_ext_ids.contains(&raw_ext) {
            unresolved_group_ids.push(id);
        }
        for ext_id in split_external_ids(&raw_ext) {
            if !profile_ext_ids.contains(&ext_id) {
                groups_by_ext_id.entry(ext_id).or_default().push(id);
            }
        }
    }

    let mut items_by_group_id: HashMap<i64, BTreeSet<String>> = HashMap::new();
    let mut primary_skus_by_group_id: HashMap<i64, BTreeSet<String>> = HashMap::new();
    if !unresolved_group_ids.is_empty() {
        for item in db(sqlx::query(
            "SELECT group_id::bigint AS group_id, product_sku, is_primary FROM ads_product_group_items WHERE company_id=$1 AND group_id=ANY($2)",
        )
        .bind(company_id)
        .bind(&unresolved_group_ids)
        .fetch_all(&mut *conn)
        .await)?
        {
            let gid: i64 = db(item.try_get("group_id"))?;
            let sku: String = db(item.try_get("product_sku"))?;
            let sku = sku.trim().to_owned();
            if sku.is_empty() {
                continue;
            }
            let is_primary: bool = db(item.try_get("is_primary"))?;
            items_by_group_id.entry(gid).or_default().insert(sku.clone());
            if is_primary {
                primary_skus_by_group_id.entry(gid).or_default().insert(sku);
            }
        }
    }

    let mut ext_to_group_legacy = HashMap::new();
    for (ext_id, candidate_groups) in groups_by_ext_id {
        if candidate_groups.len() != 1 {
            continue;
        }
        let gid = candidate_groups[0];
        let Some(candidate_skus) = items_by_group_id.get(&gid) else {
            continue;
        };
        if candidate_skus.is_empty() {
            continue;
        }
        let primary_skus = primary_skus_by_group_id.get(&gid);
        if primary_skus.map(BTreeSet::len).unwrap_or(0) > 1 {
            continue;
        }
        let product_sku = primary_skus
            .and_then(|s| s.iter().next().cloned())
            .unwrap_or_else(|| candidate_skus.iter().next().unwrap().clone());
        ext_to_sku.insert(ext_id.clone(), product_sku.clone());
        sku_to_group.insert(product_sku, gid);
        ext_to_group_legacy.insert(ext_id, gid);
    }

    Ok((ext_to_sku, sku_to_group, ext_to_group_legacy))
}

struct ExistingSpend {
    ads_group_id: Option<i64>,
    ads_category: String,
    spent: f64,
    revenue: f64,
    impressions: i64,
    clicks: i64,
    orders: i64,
    items_sold: i64,
    add_to_cart: i64,
}

struct ExistingGroup {
    id: i64,
    code: String,
    ml_product_id: Option<String>,
}

struct SkuEval {
    action: String,
    provenance_status: String,
    is_manual_collision: bool,
    is_divergent_collision: bool,
    before_metrics: Value,
    after_metrics: Value,
    diff_metrics: Value,
}

fn metrics_json(
    spent: f64,
    revenue: f64,
    impressions: i64,
    clicks: i64,
    orders: i64,
    items_sold: i64,
    add_to_cart: i64,
) -> Value {
    json!({
        "spent": spent,
        "revenue": revenue,
        "impressions": impressions,
        "clicks": clicks,
        "orders": orders,
        "items_sold": items_sold,
        "add_to_cart": add_to_cart,
    })
}

async fn inspect_ml_file(
    conn: &mut PgConnection,
    company_id: i64,
    content: &[u8],
    filename: &str,
    spend_date: Option<NaiveDate>,
) -> ApiResult<MlInspection> {
    let is_xlsx =
        filename.to_ascii_lowercase().ends_with(".xlsx") || content.starts_with(b"PK\x03\x04");
    let mut total_file_rows: usize;
    let parsed = if is_xlsx {
        let sheets = extract_sheets_from_xlsx(content).map_err(bad)?;
        total_file_rows = sheets.iter().map(Vec::len).sum();
        if total_file_rows == 0 {
            return Err(bad("Arquivo vazio ou sem dados legíveis."));
        }
        parse_ml_table(sheets).map_err(bad)?
    } else {
        let text = decode_csv_bytes(content);
        let sheets = vec![build_csv_rows_auto(&text)];
        total_file_rows = sheets.iter().map(Vec::len).sum();
        if total_file_rows == 0 {
            return Err(bad("Arquivo vazio ou sem dados legíveis."));
        }
        match parse_ml_table(sheets) {
            Ok(table) => table,
            Err(err) => {
                let mut found = None;
                for delim in [';', '\t', '|', ','] {
                    let alt_rows = parse_csv_rows(&text, delim);
                    let alt_count = alt_rows.len();
                    let alt_sheets = vec![alt_rows];
                    if let Ok(table) = parse_ml_table(alt_sheets) {
                        total_file_rows = alt_count;
                        found = Some(table);
                        break;
                    }
                }
                match found {
                    Some(table) => table,
                    None => return Err(bad(err)),
                }
            }
        }
    };

    let header_row = parsed.header_row;
    let data_rows = parsed.data_rows;
    let period_str = parsed.period_str;

    let id_col = find_col(
        &header_row,
        &[
            "codigo do anuncio",
            "id do anuncio",
            "codigo anuncio",
            "ad code",
            "ad id",
            "item id",
            "listing id",
            "codigo da publicacao",
            "id da publicacao",
        ],
        &["codigo do anuncio", "id do anuncio"],
    )
    .unwrap_or("Código do anúncio");
    let name_col = find_col(
        &header_row,
        &[
            "titulo do anuncio patrocinado",
            "titulo do anuncio",
            "nome do anuncio",
            "anuncio patrocinado",
            "titulo da publicacao",
            "ad title",
            "listing title",
        ],
        &["titulo do anuncio", "nome do anuncio"],
    )
    .unwrap_or("Título do anúncio patrocinado");
    let campaign_col = find_col(&header_row, &["campanha", "campaign"], &[]);
    let status_col = find_col(&header_row, &["status", "situacao"], &[]);
    let from_col = find_col(&header_row, &["desde", "from"], &[]);
    let to_col = find_col(&header_row, &["ate", "to"], &[]);

    fn build_row_map<'a>(header: &'a [String], row: &'a [String]) -> HashMap<&'a str, &'a str> {
        header
            .iter()
            .zip(row.iter())
            .map(|(h, v)| (h.as_str(), v.as_str()))
            .collect()
    }

    let mut row_dates: Vec<NaiveDate> = Vec::new();
    let mut row_has_multi_day_span = false;
    for row in &data_rows {
        if row.is_empty() || row.iter().all(|v| v.trim().is_empty()) {
            continue;
        }
        let row_map = build_row_map(&header_row, row);
        let ml_code_raw = row_map.get(id_col).copied().unwrap_or("").trim();
        if ml_code_raw.is_empty() || ml_code_raw == "-" {
            continue;
        }
        let d_from = from_col
            .and_then(|c| row_map.get(c))
            .map(|v| extract_ml_dates(v))
            .unwrap_or_default();
        let d_to = to_col
            .and_then(|c| row_map.get(c))
            .map(|v| extract_ml_dates(v))
            .unwrap_or_default();
        if let Some(d1) = d_from.first().copied() {
            row_dates.push(d1);
        }
        if let Some(d2) = d_to.first().copied() {
            row_dates.push(d2);
        }
        if let (Some(d1), Some(d2)) = (d_from.first(), d_to.first()) {
            if d1 != d2 {
                row_has_multi_day_span = true;
            }
        }
    }

    let period_dates = period_str
        .as_deref()
        .map(extract_ml_dates)
        .unwrap_or_default();
    let all_detected_dates: Vec<NaiveDate> = period_dates
        .iter()
        .chain(row_dates.iter())
        .copied()
        .collect::<BTreeSet<_>>()
        .into_iter()
        .collect();

    let mut start_date: Option<NaiveDate> = None;
    let mut end_date: Option<NaiveDate> = None;
    let mut is_multi_day = false;
    let mut date_error: Option<String> = None;
    let date_source: &str;

    if row_has_multi_day_span || all_detected_dates.len() > 1 {
        start_date = all_detected_dates.first().copied();
        end_date = all_detected_dates.last().copied();
        is_multi_day = true;
        date_source = if !period_dates.is_empty() {
            "metadata"
        } else {
            "row_dates"
        };
        let range_txt = match (start_date, end_date) {
            (Some(s), Some(e)) => format!("{} a {}", s.format("%d/%m/%Y"), e.format("%d/%m/%Y")),
            _ => period_str.clone().unwrap_or_else(|| "múltiplos dias".into()),
        };
        date_error = Some(format!(
            "Período agregado de múltiplos dias ({range_txt}) detectado. Exporte relatórios do Mercado Livre com granularidade de um único dia."
        ));
    } else if let Some(manual) = spend_date {
        start_date = Some(manual);
        end_date = Some(manual);
        date_source = "manual";
    } else if all_detected_dates.len() == 1 {
        start_date = Some(all_detected_dates[0]);
        end_date = Some(all_detected_dates[0]);
        date_source = if !period_dates.is_empty() {
            "metadata"
        } else {
            "row_dates"
        };
    } else {
        date_source = "missing";
        date_error = Some(
            "Período/data não identificado na planilha do Mercado Livre. Informe a data manualmente."
                .into(),
        );
    }

    let (ext_to_sku, sku_to_group, ext_to_group_legacy) =
        resolve_ml_catalog_mappings(conn, company_id).await?;

    let mut aggregate_rows: Vec<MlAggregateRow> = Vec::new();
    let mut raw_item_records: Vec<MlItemRecord> = Vec::new();
    let mut index_by_ext_id: HashMap<String, usize> = HashMap::new();

    for row in &data_rows {
        if row.is_empty() || row.iter().all(|v| v.trim().is_empty()) {
            continue;
        }
        let row_map = build_row_map(&header_row, row);
        let ml_id = normalize_ml_product_id(row_map.get(id_col).copied().unwrap_or(""));
        let ad_name = row_map.get(name_col).copied().unwrap_or("").trim().to_owned();
        let campaign_name = campaign_col
            .and_then(|c| row_map.get(c))
            .copied()
            .unwrap_or("")
            .trim()
            .to_owned();
        let status_val = status_col
            .and_then(|c| row_map.get(c))
            .copied()
            .unwrap_or("")
            .trim()
            .to_owned();

        let metrics = parse_ml_row_metrics(&row_map).map_err(bad)?;
        let ad_name_lower = ad_name.to_lowercase();
        let is_aggregate_row = ml_id.is_empty()
            || ml_id == "-"
            || matches!(ad_name_lower.as_str(), "total" | "resumo" | "summary");

        if is_aggregate_row {
            let has_activity = metrics.spent > 0.0
                || metrics.revenue > 0.0
                || metrics.impressions > 0
                || metrics.clicks > 0
                || metrics.orders > 0;
            if has_activity || matches!(ad_name_lower.as_str(), "total" | "resumo" | "summary") {
                aggregate_rows.push(MlAggregateRow {
                    name: if ad_name.is_empty() {
                        "Resumo Mercado Livre Ads".into()
                    } else {
                        ad_name
                    },
                    ml_id: if ml_id.is_empty() { "-".into() } else { ml_id },
                    spent: metrics.spent,
                    gmv: metrics.revenue,
                    impressions: metrics.impressions,
                    clicks: metrics.clicks,
                    orders: metrics.orders,
                });
            }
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

        if let Some(&existing_idx) = index_by_ext_id.get(&ml_id) {
            let rec = &mut raw_item_records[existing_idx];
            rec.metrics.spent = round2(rec.metrics.spent + metrics.spent);
            rec.metrics.revenue = round2(rec.metrics.revenue + metrics.revenue);
            rec.metrics.direct_revenue = round2(rec.metrics.direct_revenue + metrics.direct_revenue);
            rec.metrics.indirect_revenue =
                round2(rec.metrics.indirect_revenue + metrics.indirect_revenue);
            rec.metrics.impressions += metrics.impressions;
            rec.metrics.clicks += metrics.clicks;
            rec.metrics.items_sold += metrics.items_sold;
            rec.metrics.orders += metrics.orders;
            rec.metrics.add_to_cart += metrics.add_to_cart;
            rec.metrics.direct_orders += metrics.direct_orders;
            rec.metrics.indirect_orders += metrics.indirect_orders;
            if !campaign_name.is_empty() && !rec.campaigns.contains(&campaign_name) {
                rec.campaigns.push(campaign_name);
                rec.campaign_name = rec.campaigns.join(", ");
            }
        } else {
            let campaigns = if campaign_name.is_empty() {
                Vec::new()
            } else {
                vec![campaign_name.clone()]
            };
            index_by_ext_id.insert(ml_id.clone(), raw_item_records.len());
            raw_item_records.push(MlItemRecord {
                external_id: ml_id.clone(),
                name: if ad_name.is_empty() {
                    format!("Anúncio {ml_id}")
                } else {
                    ad_name
                },
                campaign_name,
                campaigns,
                status: status_val,
                metrics,
            });
        }
    }

    let has_revenue_column = header_row.iter().any(|col| {
        let trimmed = col.trim();
        !trimmed.is_empty() && is_ml_revenue_column(&norm_collapsed(trimmed))
    });

    let mut overlap_notes: Vec<String> = Vec::new();
    let mut overlap_risk_detected = false;
    if let Some(err) = &date_error {
        overlap_notes.push(err.clone());
        overlap_risk_detected = true;
    }

    let mut aggregate_items_output: Vec<Value> = Vec::new();
    if !aggregate_rows.is_empty() && !raw_item_records.is_empty() {
        overlap_risk_detected = true;
        let items_spent: f64 = raw_item_records.iter().map(|it| it.metrics.spent).sum();
        for agg in &aggregate_rows {
            let cent_diff = round2((agg.spent - items_spent).abs());
            let rounding_msg = if cent_diff > 0.0 {
                format!(" (diferença de precisão/arredondamento: R$ {cent_diff:.2})")
            } else {
                String::new()
            };
            overlap_notes.push(format!(
                "Linha totalizadora '{}' (ID: -) isolada com sucesso: Despesas R$ {:.2} e GMV R$ {:.2} preservados sem soma duplicada aos itens individuais{}.",
                agg.name, agg.spent, agg.gmv, rounding_msg
            ));
            aggregate_items_output.push(json!({
                "name": agg.name,
                "shopee_product_id": agg.ml_id,
                "spent": agg.spent,
                "gmv": agg.gmv,
                "impressions": agg.impressions,
                "clicks": agg.clicks,
                "orders": agg.orders,
                "note": "Linha totalizadora de campanha identificada; detalhamento garantido pelos itens individuais.",
                "excluded_from_spend_to_prevent_duplication": true,
            }));
        }
    } else if !aggregate_rows.is_empty() {
        for agg in &aggregate_rows {
            overlap_notes.push(format!(
                "Linha agregada '{}' (ID: -) identificada no relatório sem detalhamento de SKU. Para alocação por SKU no Pareto, importe também o arquivo detalhado por produto.",
                agg.name
            ));
            aggregate_items_output.push(json!({
                "name": agg.name,
                "shopee_product_id": agg.ml_id,
                "spent": agg.spent,
                "gmv": agg.gmv,
                "impressions": agg.impressions,
                "clicks": agg.clicks,
                "orders": agg.orders,
                "note": "Agregado sem detalhamento de produto; excluído de itens de SKU para preservar consistência.",
                "excluded_from_spend_to_prevent_duplication": true,
            }));
        }
    }

    let mut existing_spends_map: HashMap<String, ExistingSpend> = HashMap::new();
    let mut existing_groups_map: HashMap<i64, ExistingGroup> = HashMap::new();
    if let Some(day) = start_date {
        let rows = db(sqlx::query(
            "SELECT product_sku,ads_group_id::bigint AS ads_group_id,ads_category,spent::float8 AS spent,revenue::float8 AS revenue,impressions::bigint AS impressions,clicks::bigint AS clicks,orders_with_ads::bigint AS orders_with_ads,items_sold::bigint AS items_sold,add_to_cart::bigint AS add_to_cart FROM ad_spend WHERE company_id=$1 AND channel='ML' AND spend_date=$2 ORDER BY id",
        )
        .bind(company_id)
        .bind(day)
        .fetch_all(&mut *conn)
        .await)?;

        let mut grp_ids = BTreeSet::new();
        for r in rows {
            let sku: String = db(r.try_get("product_sku"))?;
            let clean_sku = sku.trim().to_owned();
            if clean_sku.is_empty() {
                continue;
            }
            let ads_group_id: Option<i64> = db(r.try_get("ads_group_id"))?;
            if let Some(gid) = ads_group_id {
                grp_ids.insert(gid);
            }
            let ads_category: Option<String> = db(r.try_get("ads_category"))?;
            existing_spends_map.insert(
                clean_sku,
                ExistingSpend {
                    ads_group_id,
                    ads_category: ads_category.unwrap_or_else(|| "DIARIO".into()),
                    spent: db(r.try_get("spent"))?,
                    revenue: db(r.try_get("revenue"))?,
                    impressions: db(r.try_get("impressions"))?,
                    clicks: db(r.try_get("clicks"))?,
                    orders: db(r.try_get("orders_with_ads"))?,
                    items_sold: db(r.try_get("items_sold"))?,
                    add_to_cart: db(r.try_get("add_to_cart"))?,
                },
            );
        }

        if !grp_ids.is_empty() {
            let ids: Vec<i64> = grp_ids.into_iter().collect();
            for r in db(sqlx::query(
                "SELECT id::bigint AS id, code, ml_product_id FROM ads_product_groups WHERE company_id=$1 AND id=ANY($2)",
            )
            .bind(company_id)
            .bind(&ids)
            .fetch_all(&mut *conn)
            .await)?
            {
                let id: i64 = db(r.try_get("id"))?;
                existing_groups_map.insert(
                    id,
                    ExistingGroup {
                        id,
                        code: db(r.try_get::<Option<String>, _>("code"))?.unwrap_or_default(),
                        ml_product_id: db(r.try_get("ml_product_id"))?,
                    },
                );
            }
        }
    }

    #[derive(Default)]
    struct SkuBucket {
        spent: f64,
        revenue: f64,
        impressions: i64,
        clicks: i64,
        orders: i64,
        items_sold: i64,
        add_to_cart: i64,
    }
    let mut sku_incoming_totals: HashMap<String, SkuBucket> = HashMap::new();
    for it in &raw_item_records {
        let Some(p_sku) = ext_to_sku.get(&it.external_id) else {
            continue;
        };
        let b = sku_incoming_totals.entry(p_sku.clone()).or_default();
        b.spent = round2(b.spent + it.metrics.spent);
        b.revenue = round2(b.revenue + it.metrics.revenue);
        b.impressions += it.metrics.impressions;
        b.clicks += it.metrics.clicks;
        b.orders += it.metrics.orders;
        b.items_sold += it.metrics.items_sold;
        b.add_to_cart += it.metrics.add_to_cart;
    }

    let mut matched_items: Vec<Value> = Vec::new();
    let mut unmapped_items: Vec<Value> = Vec::new();
    let mut before_after_preview: Vec<Value> = Vec::new();

    let mut manual_collision_skus: BTreeSet<String> = BTreeSet::new();
    let mut divergent_collision_skus: BTreeSet<String> = BTreeSet::new();
    let mut ambiguous_collision_skus: BTreeSet<String> = BTreeSet::new();
    let mut regressive_collision_skus: BTreeSet<String> = BTreeSet::new();
    let mut updated_skus: BTreeSet<String> = BTreeSet::new();
    let mut identical_skus: BTreeSet<String> = BTreeSet::new();
    let mut inserted_skus: BTreeSet<String> = BTreeSet::new();

    let mut total_item_spent = 0.0;
    let mut total_item_gmv = 0.0;
    let mut total_item_impressions = 0i64;
    let mut total_item_clicks = 0i64;
    let mut total_item_orders = 0i64;
    let mut sku_eval_cache: HashMap<String, SkuEval> = HashMap::new();

    for it in &raw_item_records {
        let ext_id = &it.external_id;
        let m = &it.metrics;

        total_item_spent += m.spent;
        total_item_gmv += m.revenue;
        total_item_impressions += m.impressions;
        total_item_clicks += m.clicks;
        total_item_orders += m.orders;

        let Some(product_sku) = ext_to_sku.get(ext_id).cloned() else {
            unmapped_items.push(json!({
                "ml_product_id": ext_id,
                "name": it.name,
                "campaign_name": (!it.campaign_name.is_empty()).then_some(&it.campaign_name),
                "spent": m.spent,
                "gmv": m.revenue,
                "orders": m.orders,
                "impressions": m.impressions,
                "clicks": m.clicks,
                "reason": "Código MLB não mapeado no ProductProfile ou catálogo de SKU",
            }));
            continue;
        };

        let group_id = sku_to_group
            .get(&product_sku)
            .copied()
            .or_else(|| ext_to_group_legacy.get(ext_id).copied());

        let agg = &sku_incoming_totals[&product_sku];
        let inc_spent = round2(agg.spent);
        let inc_rev = round2(agg.revenue);
        let inc_impr = agg.impressions;
        let inc_clicks = agg.clicks;
        let inc_orders = agg.orders;
        let inc_items = agg.items_sold;
        let inc_cart = agg.add_to_cart;
        let inc_metrics = metrics_json(
            inc_spent,
            inc_rev,
            inc_impr,
            inc_clicks,
            inc_orders,
            inc_items,
            inc_cart,
        );

        let (
            action,
            provenance_status,
            is_manual_collision,
            is_divergent_collision,
            before_metrics,
            after_metrics,
            diff_metrics,
        ) = if let Some(cached) = sku_eval_cache.get(&product_sku) {
            (
                cached.action.clone(),
                cached.provenance_status.clone(),
                cached.is_manual_collision,
                cached.is_divergent_collision,
                Some(cached.before_metrics.clone()),
                cached.after_metrics.clone(),
                Some(cached.diff_metrics.clone()),
            )
        } else if let Some(existing) = existing_spends_map.get(&product_sku) {
            let ex_spent = round2(existing.spent);
            let ex_rev = round2(existing.revenue);
            let ex_impr = existing.impressions;
            let ex_clicks = existing.clicks;
            let ex_orders = existing.orders;
            let ex_items = existing.items_sold;
            let ex_cart = existing.add_to_cart;

            let before = metrics_json(
                ex_spent,
                ex_rev,
                ex_impr,
                ex_clicks,
                ex_orders,
                ex_items,
                ex_cart,
            );
            let diff = metrics_json(
                round2(inc_spent - ex_spent),
                round2(inc_rev - ex_rev),
                inc_impr - ex_impr,
                inc_clicks - ex_clicks,
                inc_orders - ex_orders,
                inc_items - ex_items,
                inc_cart - ex_cart,
            );

            let (act, prov, man, div) = if existing.ads_category == "MANUAL" {
                manual_collision_skus.insert(product_sku.clone());
                ("collision_manual", "manual", true, false)
            } else {
                let is_strictly_identical = existing.ads_category == "DIARIO"
                    && inc_spent == ex_spent
                    && inc_rev == ex_rev
                    && inc_impr == ex_impr
                    && inc_clicks == ex_clicks
                    && inc_orders == ex_orders
                    && inc_items == ex_items
                    && inc_cart == ex_cart;

                if is_strictly_identical {
                    identical_skus.insert(product_sku.clone());
                    ("identical", "identical_match", false, false)
                } else if existing.ads_category != "DIARIO" {
                    divergent_collision_skus.insert(product_sku.clone());
                    ("collision_divergent", "divergent_report", false, true)
                } else {
                    let ex_group = existing
                        .ads_group_id
                        .and_then(|gid| existing_groups_map.get(&gid));
                    let is_proven_origin = if let Some(grp) = ex_group {
                        let ex_group_exts: HashSet<String> = grp
                            .ml_product_id
                            .as_deref()
                            .map(split_external_ids)
                            .unwrap_or_default()
                            .into_iter()
                            .collect();
                        grp.code == format!("MLB-{ext_id}")
                            || ex_group_exts.contains(ext_id)
                            || (group_id.is_some() && Some(grp.id) == group_id)
                    } else {
                        false
                    };

                    if !is_proven_origin {
                        ambiguous_collision_skus.insert(product_sku.clone());
                        divergent_collision_skus.insert(product_sku.clone());
                        ("collision_ambiguous", "ambiguous_origin", false, true)
                    } else {
                        let is_non_decreasing = inc_spent >= ex_spent - 0.01
                            && inc_rev >= ex_rev - 0.01
                            && inc_impr >= ex_impr
                            && inc_clicks >= ex_clicks
                            && inc_orders >= ex_orders
                            && inc_items >= ex_items
                            && inc_cart >= ex_cart;
                        let is_strictly_greater = inc_spent > ex_spent + 0.005
                            || inc_rev > ex_rev + 0.005
                            || inc_impr > ex_impr
                            || inc_clicks > ex_clicks
                            || inc_orders > ex_orders
                            || inc_items > ex_items
                            || inc_cart > ex_cart;

                        if is_non_decreasing && is_strictly_greater {
                            updated_skus.insert(product_sku.clone());
                            ("update", "proven_same_origin", false, false)
                        } else {
                            regressive_collision_skus.insert(product_sku.clone());
                            divergent_collision_skus.insert(product_sku.clone());
                            ("collision_regressive", "proven_same_origin", false, true)
                        }
                    }
                }
            };

            before_after_preview.push(json!({
                "product_sku": product_sku,
                "ml_product_id": ext_id,
                "ad_name": it.name,
                "action": act,
                "provenance": prov,
                "before": before,
                "after": inc_metrics,
                "diff": diff,
            }));

            sku_eval_cache.insert(
                product_sku.clone(),
                SkuEval {
                    action: act.into(),
                    provenance_status: prov.into(),
                    is_manual_collision: man,
                    is_divergent_collision: div,
                    before_metrics: before.clone(),
                    after_metrics: inc_metrics.clone(),
                    diff_metrics: diff.clone(),
                },
            );

            (
                act.to_owned(),
                prov.to_owned(),
                man,
                div,
                Some(before),
                inc_metrics,
                Some(diff),
            )
        } else {
            inserted_skus.insert(product_sku.clone());
            (
                "insert".to_owned(),
                "new".to_owned(),
                false,
                false,
                None,
                inc_metrics,
                None,
            )
        };

        matched_items.push(json!({
            "ml_product_id": ext_id,
            "ad_name": it.name,
            "campaign_name": (!it.campaign_name.is_empty()).then_some(&it.campaign_name),
            "product_sku": product_sku,
            "group_id": group_id,
            "spent": m.spent,
            "gmv": m.revenue,
            "impressions": m.impressions,
            "clicks": m.clicks,
            "orders": m.orders,
            "direct_orders": m.direct_orders,
            "indirect_orders": m.indirect_orders,
            "direct_revenue": m.direct_revenue,
            "indirect_revenue": m.indirect_revenue,
            "items_sold": m.items_sold,
            "add_to_cart": m.add_to_cart,
            "category": "DIARIO",
            "status": it.status,
            "platform_acos": m.platform_acos,
            "platform_roas": m.platform_roas,
            "has_manual_collision": is_manual_collision,
            "has_divergent_collision": is_divergent_collision,
            "action": action,
            "provenance_status": provenance_status,
            "before_metrics": before_metrics,
            "after_metrics": after_metrics,
            "diff_metrics": diff_metrics,
        }));
    }

    let (final_spent, final_gmv, final_impr, final_clicks, final_orders) =
        if !raw_item_records.is_empty() {
            (
                round2(total_item_spent),
                round2(total_item_gmv),
                total_item_impressions,
                total_item_clicks,
                total_item_orders,
            )
        } else {
            (
                round2(aggregate_rows.iter().map(|a| a.spent).sum()),
                round2(aggregate_rows.iter().map(|a| a.gmv).sum()),
                aggregate_rows.iter().map(|a| a.impressions).sum(),
                aggregate_rows.iter().map(|a| a.clicks).sum(),
                aggregate_rows.iter().map(|a| a.orders).sum(),
            )
        };

    if !has_revenue_column && final_spent > 0.0 {
        let label = if filename.is_empty() {
            "upload"
        } else {
            filename
        };
        return Err(bad(format!(
            "Coluna de receita/GMV não reconhecida no arquivo '{label}' apesar de haver investimento registrado (R$ {final_spent:.2}). Verifique o cabeçalho da planilha antes de importar para evitar gravação silenciosa de receita zerada."
        )));
    }

    let fmt = if is_xlsx { "xlsx" } else { "csv" };

    let has_manual_collision = !manual_collision_skus.is_empty();
    if has_manual_collision {
        overlap_risk_detected = true;
        let skus = manual_collision_skus
            .iter()
            .cloned()
            .collect::<Vec<_>>()
            .join(", ");
        overlap_notes.push(format!(
            "Colisão com registro manual detectada para os SKUs: {skus}. Registros manuais possuem prioridade e não podem ser sobrescritos por upload automatizado sem conciliação explícita. Gravação bloqueada para proteger a integridade dos dados manuais."
        ));
    }

    let has_regressive_collision = !regressive_collision_skus.is_empty();
    if has_regressive_collision {
        overlap_risk_detected = true;
        let skus = regressive_collision_skus
            .iter()
            .cloned()
            .collect::<Vec<_>>()
            .join(", ");
        overlap_notes.push(format!(
            "Sobrescrita regressiva detectada para os SKUs: {skus}. Os dados existentes no banco possuem métricas mais consolidadas ou superiores que o arquivo informado. Gravação bloqueada para prevenir perda de telemetria."
        ));
    }

    let has_ambiguous_collision = !ambiguous_collision_skus.is_empty();
    if has_ambiguous_collision {
        overlap_risk_detected = true;
        let skus = ambiguous_collision_skus
            .iter()
            .cloned()
            .collect::<Vec<_>>()
            .join(", ");
        overlap_notes.push(format!(
            "Origem ambígua detectada para os SKUs: {skus}. Mesma categoria encontrada no banco, porém o registro existente não possui vínculo comprovável de grupo com este relatório. Gravação bloqueada para prevenir sobrescrita destrutiva."
        ));
    }

    let has_divergent_collision = !divergent_collision_skus.is_empty();
    if has_divergent_collision {
        overlap_risk_detected = true;
        let skus = divergent_collision_skus
            .iter()
            .cloned()
            .collect::<Vec<_>>()
            .join(", ");
        overlap_notes.push(format!(
            "Colisão de telemetria concorrente detectada para os SKUs: {skus}. Já existem registros gravados para a mesma data com valores ou categorias divergentes (ex: GMV Max vs Dados Gerais/CPC). Para impedir sobrescrita destrutiva (last-write-wins) e preservar a integridade da telemetria, toda a importação foi bloqueada."
        ));
    }

    let has_updates = !updated_skus.is_empty();
    if has_updates && !overlap_risk_detected {
        let skus = updated_skus.iter().cloned().collect::<Vec<_>>().join(", ");
        overlap_notes.push(format!(
            "Atualização legítima do mesmo relatório comprovada para os SKUs: {skus}. Prévia antes/depois calculada com sucesso; importação explícita habilitada."
        ));
    }

    let zero_rev_skus: BTreeSet<String> = matched_items
        .iter()
        .filter(|item| {
            item.get("action").and_then(Value::as_str) != Some("ignore_paused_without_activity")
                && item.get("spent").and_then(Value::as_f64).unwrap_or(0.0) > 0.0
                && item.get("gmv").and_then(Value::as_f64).unwrap_or(0.0) <= 0.0
        })
        .filter_map(|item| item.get("product_sku").and_then(Value::as_str))
        .map(str::to_owned)
        .collect();
    let has_neighbor_revenue = matched_items
        .iter()
        .any(|m| m.get("gmv").and_then(Value::as_f64).unwrap_or(0.0) > 0.0)
        || unmapped_items
            .iter()
            .any(|u| u.get("gmv").and_then(Value::as_f64).unwrap_or(0.0) > 0.0)
        || existing_spends_map
            .iter()
            .any(|(sku, rec)| !zero_rev_skus.contains(sku) && rec.revenue > 0.0);

    if !zero_rev_skus.is_empty() && has_neighbor_revenue {
        let skus = zero_rev_skus.iter().cloned().collect::<Vec<_>>().join(", ");
        overlap_notes.push(format!(
            "Alerta de receita zerada com gasto: os SKUs {skus} possuem investimento > 0 e receita = R$ 0,00 em uma data onde outros SKUs têm receita registrada. Verifique se o relatório está completo antes de confirmar."
        ));
    } else if final_spent > 0.0 && final_gmv == 0.0 && final_orders == 0 {
        overlap_notes.push(format!(
            "Atenção: o arquivo informa investimento de R$ {final_spent:.2} com receita e pedidos zerados. Confirme se a planilha exportada já contém as conversões do dia antes de gravar."
        ));
    }

    let date_valid = start_date.is_some() && date_error.is_none() && !is_multi_day;
    let importable_count = matched_items
        .iter()
        .filter(|m| m.get("action").and_then(Value::as_str) != Some("ignore_paused_without_activity"))
        .count();
    let ignored_count = matched_items.len() - importable_count;
    let no_changes = date_valid
        && ignored_count > 0
        && importable_count == 0
        && unmapped_items.is_empty()
        && !has_manual_collision
        && !has_divergent_collision;
    let can_import =
        date_valid && !has_manual_collision && !has_divergent_collision && importable_count > 0;

    let manual_vec: Vec<String> = manual_collision_skus.into_iter().collect();
    let divergent_vec: Vec<String> = divergent_collision_skus.into_iter().collect();
    let ambiguous_vec: Vec<String> = ambiguous_collision_skus.into_iter().collect();
    let regressive_vec: Vec<String> = regressive_collision_skus.into_iter().collect();
    let updated_vec: Vec<String> = updated_skus.into_iter().collect();
    let inserted_vec: Vec<String> = inserted_skus.into_iter().collect();

    let summary = json!({
        "filename": if filename.is_empty() { "upload" } else { filename },
        "format": fmt,
        "report_type": "ML_PRODUCT",
        "period_start": start_date.map(|d| d.to_string()),
        "period_end": end_date.map(|d| d.to_string()),
        "is_multi_day": is_multi_day,
        "date_valid": date_valid,
        "date_error": date_error,
        "can_import": can_import,
        "total_file_rows": total_file_rows,
        "valid_data_rows": raw_item_records.len() + aggregate_rows.len(),
        "matched_rows_count": matched_items.len(),
        "ignored_rows_count": ignored_count,
        "ignored_skus": [],
        "importable_rows_count": importable_count,
        "no_changes": no_changes,
        "unmapped_rows_count": unmapped_items.len(),
        "aggregate_rows_count": aggregate_rows.len(),
        "total_spent": final_spent,
        "total_gmv": final_gmv,
        "total_impressions": final_impr,
        "total_clicks": final_clicks,
        "total_orders": final_orders,
        "overlap_risk_detected": overlap_risk_detected,
        "overlap_notes": overlap_notes,
        "has_manual_collision": has_manual_collision,
        "manual_collision_skus": manual_vec,
        "has_divergent_collision": has_divergent_collision,
        "divergent_collision_skus": divergent_vec,
        "has_updates": has_updates,
        "updated_rows_count": updated_vec.len(),
        "identical_rows_count": identical_skus.len(),
        "has_ambiguous_collision": has_ambiguous_collision,
        "ambiguous_collision_skus": ambiguous_vec,
        "has_regressive_collision": has_regressive_collision,
        "regressive_collision_skus": regressive_vec,
        "before_after_preview": before_after_preview,
        "date_source": date_source,
    });

    Ok(MlInspection {
        summary,
        matches: matched_items,
        unmapped_products: unmapped_items,
        aggregate_rows: aggregate_items_output,
        target_date: start_date,
        date_error,
        is_multi_day,
        manual_collision_skus: manual_vec,
        divergent_collision_skus: divergent_vec,
        ambiguous_collision_skus: ambiguous_vec,
        regressive_collision_skus: regressive_vec,
        updated_skus: updated_vec,
        inserted_skus: inserted_vec,
        raw_item_records,
        ext_to_sku,
        sku_to_group,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn inspection() -> MlInspection {
        MlInspection {
            summary: json!({"can_import": true, "total_spent": 10.0, "filename": "a.csv"}),
            matches: vec![json!({"ml_product_id": "MLB1", "product_sku": "SKU", "spent": 10.0})],
            unmapped_products: vec![],
            aggregate_rows: vec![],
            target_date: NaiveDate::from_ymd_opt(2026, 12, 1),
            date_error: None,
            is_multi_day: false,
            manual_collision_skus: vec![],
            divergent_collision_skus: vec![],
            ambiguous_collision_skus: vec![],
            regressive_collision_skus: vec![],
            updated_skus: vec![],
            inserted_skus: vec![],
            raw_item_records: vec![],
            ext_to_sku: HashMap::new(),
            sku_to_group: HashMap::new(),
        }
    }

    #[test]
    fn preview_token_is_stable_only_while_state_is_unchanged() {
        let base = inspection();
        assert_eq!(import_token(1, &base), import_token(1, &base));
        assert_ne!(import_token(1, &base), import_token(2, &base));

        let mut changed = inspection();
        changed.matches = vec![json!({"ml_product_id": "MLB1", "product_sku": "SKU", "spent": 11.0})];
        assert_ne!(import_token(1, &base), import_token(1, &changed));
    }
}
