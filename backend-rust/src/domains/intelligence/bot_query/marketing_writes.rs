use axum::{
    extract::{Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::post,
    Json, Router,
};
use chrono::{Datelike, Duration, NaiveDate, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::{Postgres, Row, Transaction};
use std::sync::Arc;

use crate::AppState;

type ApiResult = Result<Response, Response>;

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(
            "/api/v1/bot-query/marketing/spend",
            post(upsert_spend).delete(delete_spend),
        )
        .route("/api/v1/bot-query/marketing/groups", post(manage_group))
        .route("/api/v1/bot-query/marketing/reprocess", post(reprocess))
}

fn fail(status: StatusCode, message: impl Into<String>) -> Response {
    (status, Json(json!({"detail": message.into()}))).into_response()
}

fn internal() -> Response {
    fail(StatusCode::INTERNAL_SERVER_ERROR, "internal server error")
}

fn db<T>(result: Result<T, sqlx::Error>) -> Result<T, Response> {
    result.map_err(|error| {
        tracing::error!(%error, "bot-query Ads write failed");
        internal()
    })
}

async fn write_context(
    headers: &HeaderMap,
    state: &AppState,
    capability: &str,
) -> Result<(i64, String), Response> {
    let company = crate::authorized_company_for_bot_query(headers, state, "POST")
        .await
        .map_err(IntoResponse::into_response)?;
    let (subject, _) = crate::authenticate_bot_query(headers, state, "POST")
        .await
        .map_err(IntoResponse::into_response)?;
    let user_id = crate::resolve_user_id(state, &subject)
        .await
        .map_err(IntoResponse::into_response)?;
    crate::domains::supply::require_explicit_capability(&state.db, company, &subject, capability)
        .await?;
    Ok((company, user_id))
}

async fn audit(
    tx: &mut Transaction<'_, Postgres>,
    company: i64,
    actor: &str,
    headers: &HeaderMap,
    action: &str,
    entity_type: &str,
    entity_id: Option<i64>,
    label: Option<&str>,
    changes: &Value,
) -> Result<(), Response> {
    db(sqlx::query("INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,source_client,request_id,created_at) VALUES(now(),$1,'agent',$2,(SELECT name FROM \"user\" WHERE id=$2),$3,$4,$5,$6,'success',$7,'mcp',$8,now())")
        .bind(company)
        .bind(actor)
        .bind(action)
        .bind(entity_type)
        .bind(entity_id.map(|id| id.to_string()))
        .bind(label)
        .bind(changes.to_string())
        .bind(headers.get("x-request-id").and_then(|value| value.to_str().ok()))
        .execute(&mut **tx).await)?;
    Ok(())
}

#[derive(Deserialize)]
struct SpendBody {
    #[serde(default = "daily")]
    mode: String,
    entries: Option<Vec<Value>>,
    weekly_entry: Option<Value>,
}

fn daily() -> String {
    "daily".into()
}

async fn upsert_spend(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<SpendBody>,
) -> ApiResult {
    let (company, actor) = write_context(&headers, &state, "marketing.ads_spend_manage").await?;
    if !["daily", "weekly"].contains(&body.mode.as_str()) {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "mode deve ser 'daily' ou 'weekly'.",
        ));
    }
    let mut tx = db(state.db.begin().await)?;
    crate::domains::intelligence::ads::weekly::lock_weekly_writes(&mut tx, company).await?;
    let (records, label, changes) = if body.mode == "weekly" {
        let entry = body.weekly_entry.as_ref().ok_or_else(|| {
            fail(
                StatusCode::BAD_REQUEST,
                "weekly_entry é obrigatório quando mode='weekly'.",
            )
        })?;
        let sku = strv(entry, "product_sku")
            .unwrap_or_default()
            .trim()
            .to_owned();
        let channel = normalize_channel(
            non_empty_str(entry, "marketplace")
                .or_else(|| non_empty_str(entry, "channel"))
                .unwrap_or("GLOBAL"),
        );
        let start = parse_date(strv(entry, "week_start_date").unwrap_or_default())?;
        let budget = number(entry, "weekly_budget").unwrap_or(0.0);
        let spent = number(entry, "weekly_spent").unwrap_or(0.0);
        let group_id = int(entry, "ads_group_id");
        if sku.is_empty() {
            return Err(fail(
                StatusCode::BAD_REQUEST,
                "product_sku não pode estar vazio.",
            ));
        }
        let mut rows = Vec::new();
        for offset in 0..7 {
            let day = start + Duration::days(offset);
            let row = db(sqlx::query("INSERT INTO ad_spend(company_id,ads_group_id,product_sku,channel,spend_date,marketplace,ads_category,import_managed,budget,spent,orders_with_ads,total_orders,impressions,clicks,revenue,items_sold,add_to_cart,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$4,'SEMANAL',false,$6/7.0,$7/7.0,0,0,0,0,0,0,0,now(),now()) ON CONFLICT(company_id,product_sku,channel,spend_date) DO UPDATE SET ads_group_id=coalesce(EXCLUDED.ads_group_id,ad_spend.ads_group_id),budget=EXCLUDED.budget,spent=EXCLUDED.spent,updated_at=now() WHERE NOT ad_spend.import_managed RETURNING jsonb_build_object('id',id,'ads_group_id',ads_group_id,'product_sku',product_sku,'channel',channel,'spend_date',spend_date,'budget',budget,'spent',spent,'orders_with_ads',orders_with_ads,'total_orders',total_orders,'marketplace',marketplace) AS value")
                .bind(company).bind(group_id).bind(&sku).bind(&channel).bind(day).bind(budget).bind(spent).fetch_optional(&mut *tx).await)?
                .ok_or_else(|| fail(StatusCode::BAD_REQUEST, "Registro gerenciado por importação não pode ser atualizado."))?;
            rows.push(db(row.try_get::<Value, _>("value"))?);
        }
        (
            rows,
            sku.clone(),
            json!({"mode":"weekly","product_sku":sku,"channel":channel,"week_start_date":start.to_string(),"weekly_budget":budget,"weekly_spent":spent,"affected_rows":7}),
        )
    } else {
        let entries = body
            .entries
            .as_ref()
            .filter(|items| !items.is_empty())
            .ok_or_else(|| {
                fail(
                    StatusCode::BAD_REQUEST,
                    "entries é obrigatório quando mode='daily'.",
                )
            })?;
        if entries.len() > 500 {
            return Err(fail(StatusCode::UNPROCESSABLE_ENTITY, "Too many entries"));
        }
        let mut rows = Vec::new();
        let mut skus = Vec::new();
        for entry in entries {
            let input_sku = strv(entry, "product_sku").unwrap_or_default().trim();
            let channel = normalize_channel(
                non_empty_str(entry, "marketplace")
                    .or_else(|| non_empty_str(entry, "channel"))
                    .unwrap_or("GLOBAL"),
            );
            let day = parse_date(strv(entry, "spend_date").unwrap_or_default())?;
            let group_id = int(entry, "ads_group_id");
            let sku = crate::domains::intelligence::ads::spend::resolve_sku(
                &mut tx, company, group_id, input_sku,
            )
            .await?;
            if sku.is_empty() {
                return Err(fail(
                    StatusCode::BAD_REQUEST,
                    "product_sku não pode estar vazio.",
                ));
            }
            let budget = number(entry, "budget");
            let spent = number(entry, "spent");
            let orders_with_ads = int(entry, "orders_with_ads");
            let total_orders = int(entry, "total_orders");
            let impressions = int(entry, "impressions");
            let clicks = int(entry, "clicks");
            let revenue = number(entry, "revenue");
            let items_sold = int(entry, "items_sold");
            let add_to_cart = int(entry, "add_to_cart");
            let existing = db(sqlx::query("SELECT id::bigint,import_managed FROM ad_spend WHERE company_id=$1 AND btrim(product_sku)=$2 AND channel=$3 AND spend_date=$4 FOR UPDATE")
                .bind(company).bind(&sku).bind(&channel).bind(day).fetch_optional(&mut *tx).await)?;
            let row = if let Some(existing_row) = existing {
                let existing_id: i64 = db(existing_row.try_get("id"))?;
                let import_managed: bool = db(existing_row.try_get("import_managed"))?;
                if import_managed {
                    let has_metrics = spent.is_some()
                        || orders_with_ads.is_some()
                        || total_orders.is_some()
                        || impressions.is_some()
                        || clicks.is_some()
                        || revenue.is_some()
                        || items_sold.is_some()
                        || add_to_cart.is_some();
                    if has_metrics {
                        return Err(fail(StatusCode::BAD_REQUEST, "Este total reúne origens de importação. Atualize o relatório da origem para preservar as demais parcelas."));
                    }
                    db(sqlx::query("UPDATE ad_spend SET budget=coalesce($3,budget),updated_at=now() WHERE company_id=$1 AND id=$2 RETURNING jsonb_build_object('id',id,'ads_group_id',ads_group_id,'product_sku',product_sku,'channel',channel,'spend_date',spend_date,'budget',budget,'spent',spent,'orders_with_ads',orders_with_ads,'total_orders',total_orders,'marketplace',marketplace) AS value")
                        .bind(company).bind(existing_id).bind(budget).fetch_one(&mut *tx).await)?
                } else {
                    db(sqlx::query("UPDATE ad_spend SET ads_group_id=coalesce($3,ads_group_id),budget=coalesce($4,budget),spent=coalesce($5,spent),orders_with_ads=coalesce($6,orders_with_ads),total_orders=coalesce($7,total_orders),impressions=coalesce($8,impressions),clicks=coalesce($9,clicks),revenue=coalesce($10,revenue),items_sold=coalesce($11,items_sold),add_to_cart=coalesce($12,add_to_cart),updated_at=now() WHERE company_id=$1 AND id=$2 RETURNING jsonb_build_object('id',id,'ads_group_id',ads_group_id,'product_sku',product_sku,'channel',channel,'spend_date',spend_date,'budget',budget,'spent',spent,'orders_with_ads',orders_with_ads,'total_orders',total_orders,'marketplace',marketplace) AS value")
                        .bind(company).bind(existing_id).bind(group_id).bind(budget).bind(spent).bind(orders_with_ads).bind(total_orders).bind(impressions).bind(clicks).bind(revenue).bind(items_sold).bind(add_to_cart).fetch_one(&mut *tx).await)?
                }
            } else {
                db(sqlx::query("INSERT INTO ad_spend(company_id,ads_group_id,product_sku,channel,spend_date,marketplace,ads_category,import_managed,budget,spent,orders_with_ads,total_orders,impressions,clicks,revenue,items_sold,add_to_cart,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$4,$6,false,coalesce($7,0::float8),coalesce($8,0::float8),coalesce($9,0::bigint),coalesce($10,0::bigint),coalesce($11,0::bigint),coalesce($12,0::bigint),coalesce($13,0::float8),coalesce($14,0::bigint),coalesce($15,0::bigint),now(),now()) RETURNING jsonb_build_object('id',id,'ads_group_id',ads_group_id,'product_sku',product_sku,'channel',channel,'spend_date',spend_date,'budget',budget,'spent',spent,'orders_with_ads',orders_with_ads,'total_orders',total_orders,'marketplace',marketplace) AS value")
                    .bind(company).bind(group_id).bind(&sku).bind(&channel).bind(day).bind(strv(entry,"ads_category").unwrap_or("DIARIO")).bind(budget).bind(spent).bind(orders_with_ads).bind(total_orders).bind(impressions).bind(clicks).bind(revenue).bind(items_sold).bind(add_to_cart).fetch_one(&mut *tx).await)?
            };
            let value: Value = db(row.try_get("value"))?;
            let spend_id = value["id"].as_i64().ok_or_else(internal)?;
            let spend: crate::domains::intelligence::ads::weekly::SpendResponse = db(sqlx::query_as("SELECT id::bigint,ads_group_id::bigint,product_sku,channel,spend_date,budget::float8,spent::float8,orders_with_ads::bigint,total_orders::bigint,marketplace FROM ad_spend WHERE id=$1 AND company_id=$2").bind(spend_id).bind(company).fetch_one(&mut *tx).await)?;
            if spend.orders_with_ads > 0 && spend.spent >= 0.0 {
                let members = crate::domains::intelligence::ads::spend::group_members(
                    &mut tx,
                    company,
                    spend.ads_group_id,
                    &spend.product_sku,
                )
                .await?;
                crate::domains::intelligence::ads::weekly::apply_ads_cost(
                    &mut tx, company, &members, &spend,
                )
                .await?;
            }
            rows.push(value);
            if !skus.contains(&sku) {
                skus.push(sku);
            }
        }
        skus.sort();
        let label = if skus.len() == 1 {
            skus[0].clone()
        } else {
            format!("{} SKUs", skus.len())
        };
        let changes = json!({"mode":"daily","sku_count":skus.len(),"sku_sample":skus.iter().take(20).collect::<Vec<_>>(),"affected_rows":rows.len()});
        (rows, label, changes)
    };
    audit(
        &mut tx,
        company,
        &actor,
        &headers,
        "mcp.marketing.spend_upserted",
        "ad_spend",
        None,
        Some(&label),
        &changes,
    )
    .await?;
    db(tx.commit().await)?;
    Ok(Json(json!({"company_id":company,"mode":body.mode,"records":records,"count":records.len(),"read_only":false})).into_response())
}

#[derive(Deserialize)]
struct DeleteSpend {
    spend_id: Option<i64>,
    product_sku: Option<String>,
    channel: Option<String>,
    week_start_date: Option<NaiveDate>,
    ads_group_id: Option<i64>,
    #[serde(default)]
    confirm_import_managed: bool,
}

async fn delete_spend(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<DeleteSpend>,
) -> ApiResult {
    let (company, actor) = write_context(&headers, &state, "marketing.ads_spend_manage").await?;
    let (count, label, changes);
    let mut tx = db(state.db.begin().await)?;
    if let Some(id) = q.spend_id {
        let before = db(sqlx::query("SELECT product_sku,import_managed FROM ad_spend WHERE company_id=$1 AND id=$2 FOR UPDATE").bind(company).bind(id).fetch_optional(&mut *tx).await)?.ok_or_else(|| fail(StatusCode::NOT_FOUND, "Registro de AdSpend não encontrado."))?;
        let sku: String = db(before.try_get("product_sku"))?;
        let managed: bool = db(before.try_get("import_managed"))?;
        if managed && !q.confirm_import_managed {
            return Err(fail(StatusCode::BAD_REQUEST, "Registro gerenciado por importação (import_managed=True). Defina confirm_import_managed=True para excluir explicitamente."));
        }
        count = db(
            sqlx::query("DELETE FROM ad_spend WHERE company_id=$1 AND id=$2")
                .bind(company)
                .bind(id)
                .execute(&mut *tx)
                .await,
        )?
        .rows_affected() as usize;
        label = sku.trim().to_owned();
        changes = json!({"mode":"single","spend_id":id,"product_sku":label});
    } else {
        let sku = q
            .product_sku
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .ok_or_else(|| {
                fail(
                    StatusCode::BAD_REQUEST,
                    "Informe spend_id ou (product_sku, channel, week_start_date).",
                )
            })?;
        let raw_channel = q
            .channel
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .ok_or_else(|| {
                fail(
                    StatusCode::BAD_REQUEST,
                    "Informe spend_id ou (product_sku, channel, week_start_date).",
                )
            })?;
        let channel = normalize_channel(raw_channel);
        let start = q.week_start_date.ok_or_else(|| {
            fail(
                StatusCode::BAD_REQUEST,
                "Informe spend_id ou (product_sku, channel, week_start_date).",
            )
        })?;
        let end = start + Duration::days(6);
        let target_skus = if let Some(gid) = q.ads_group_id {
            crate::domains::intelligence::ads::spend::group_members(
                &mut tx,
                company,
                Some(gid),
                sku,
            )
            .await?
        } else {
            vec![sku.to_owned()]
        };
        if !q.confirm_import_managed {
            let managed = db(sqlx::query_scalar::<_, bool>("SELECT EXISTS(SELECT 1 FROM ad_spend WHERE company_id=$1 AND channel=$2 AND spend_date BETWEEN $3 AND $4 AND import_managed AND ($5::bigint IS NULL OR ads_group_id=$5) AND btrim(product_sku)=ANY($6))").bind(company).bind(&channel).bind(start).bind(end).bind(q.ads_group_id).bind(&target_skus).fetch_one(&mut *tx).await)?;
            if managed {
                return Err(fail(StatusCode::BAD_REQUEST,"Há registros gerenciados por importação (import_managed=True) nesta semana. Defina confirm_import_managed=True para excluir explicitamente."));
            }
        }
        count = db(sqlx::query("DELETE FROM ad_spend WHERE company_id=$1 AND channel=$2 AND spend_date BETWEEN $3 AND $4 AND ($5::bigint IS NULL OR ads_group_id=$5) AND btrim(product_sku)=ANY($6) AND ($7 OR NOT import_managed)").bind(company).bind(&channel).bind(start).bind(end).bind(q.ads_group_id).bind(&target_skus).bind(q.confirm_import_managed).execute(&mut *tx).await)?.rows_affected() as usize;
        label = sku.to_owned();
        changes = json!({"mode":"weekly","product_sku":sku,"channel":q.channel,"week_start_date":start.to_string(),"ads_group_id":q.ads_group_id,"deleted_count":count});
    }
    audit(
        &mut tx,
        company,
        &actor,
        &headers,
        "mcp.marketing.spend_deleted",
        "ad_spend",
        None,
        Some(&label),
        &changes,
    )
    .await?;
    db(tx.commit().await)?;
    Ok(Json(json!({"company_id":company,"deleted_count":count,"read_only":false})).into_response())
}

#[derive(Deserialize)]
struct GroupBody {
    action: String,
    group_id: Option<i64>,
    item_id: Option<i64>,
    payload: Option<Value>,
}

async fn manage_group(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<GroupBody>,
) -> ApiResult {
    let (company, actor) = write_context(&headers, &state, "marketing.ads_groups_manage").await?;
    let data = body.payload.unwrap_or_else(|| json!({}));
    let mut tx = db(state.db.begin().await)?;
    let (entity_id, label, entity_type, result) = match body.action.as_str() {
        "create_group" => {
            let code = strv(&data, "code")
                .unwrap_or_default()
                .trim()
                .to_uppercase();
            let name = strv(&data, "name").unwrap_or_default().trim().to_owned();
            if code.is_empty() || name.is_empty() {
                return Err(fail(
                    StatusCode::BAD_REQUEST,
                    "code and name must not be empty",
                ));
            }
            let channel = non_empty_str(&data, "channel")
                .map(str::to_uppercase)
                .unwrap_or_else(|| "GLOBAL".into());
            let duplicate = db(sqlx::query_scalar::<_, bool>(
                "SELECT EXISTS(SELECT 1 FROM ads_product_groups WHERE company_id=$1 AND upper(btrim(code))=$2 AND channel=$3)",
            )
            .bind(company)
            .bind(&code)
            .bind(&channel)
            .fetch_one(&mut *tx)
            .await)?;
            if duplicate {
                return Err(fail(
                    StatusCode::BAD_REQUEST,
                    "Ja existe um grupo ADS com esse codigo nesse canal",
                ));
            }
            let allocation_rule = non_empty_str(&data, "allocation_rule");
            if let Some(rule) = allocation_rule {
                validate_allocation_rule(rule)?;
            }
            let row = db(sqlx::query("INSERT INTO ads_product_groups(company_id,code,name,channel,marketplace,allocation_rule,status,notes,shopee_product_id,tiktok_product_id,ml_product_id,created_at,updated_at) VALUES($1,$2,$3,$4,upper($5),coalesce($6,'equal_split'),coalesce($7,'active'),$8,$9,$10,$11,now(),now()) RETURNING id::bigint,to_jsonb(ads_product_groups) AS value")
                .bind(company)
                .bind(&code)
                .bind(&name)
                .bind(&channel)
                .bind(non_empty_str(&data, "marketplace"))
                .bind(allocation_rule)
                .bind(non_empty_str(&data, "status"))
                .bind(strv(&data, "notes"))
                .bind(non_empty_str(&data, "shopee_product_id"))
                .bind(non_empty_str(&data, "tiktok_product_id"))
                .bind(non_empty_str(&data, "ml_product_id"))
                .fetch_one(&mut *tx)
                .await)?;
            let id: i64 = db(row.try_get("id"))?;
            let value: Value = db(row.try_get("value"))?;
            (id, code, "ads_product_group", value)
        }
        "update_group" => {
            let id = body.group_id.ok_or_else(|| {
                fail(
                    StatusCode::BAD_REQUEST,
                    "group_id é obrigatório para update_group.",
                )
            })?;
            let allocation_rule = if data.get("allocation_rule").is_some_and(|v| !v.is_null()) {
                let rule = strv(&data, "allocation_rule").unwrap_or_default();
                validate_allocation_rule(rule)?;
                Some(rule)
            } else {
                None
            };
            let _before: Value = db(sqlx::query_scalar("SELECT to_jsonb(g) FROM ads_product_groups g WHERE company_id=$1 AND id=$2 FOR UPDATE").bind(company).bind(id).fetch_optional(&mut *tx).await)?.ok_or_else(|| fail(StatusCode::NOT_FOUND,"Grupo ADS não encontrado."))?;
            let row = db(sqlx::query("UPDATE ads_product_groups SET name=CASE WHEN $3 THEN btrim($4) ELSE name END,marketplace=CASE WHEN $5 THEN upper($6) ELSE marketplace END,allocation_rule=CASE WHEN $7 THEN $8 ELSE allocation_rule END,status=CASE WHEN $9 THEN $10 ELSE status END,notes=CASE WHEN $11 THEN $12 ELSE notes END,shopee_product_id=CASE WHEN $13 THEN nullif(btrim($14),'') ELSE shopee_product_id END,tiktok_product_id=CASE WHEN $15 THEN nullif(btrim($16),'') ELSE tiktok_product_id END,ml_product_id=CASE WHEN $17 THEN nullif(btrim($18),'') ELSE ml_product_id END,updated_at=now() WHERE company_id=$1 AND id=$2 RETURNING to_jsonb(ads_product_groups) AS value")
                .bind(company).bind(id)
                .bind(data.get("name").is_some_and(|v|!v.is_null())).bind(strv(&data,"name"))
                .bind(data.get("marketplace").is_some_and(|v|!v.is_null())).bind(non_empty_str(&data,"marketplace"))
                .bind(allocation_rule.is_some()).bind(allocation_rule)
                .bind(data.get("status").is_some_and(|v|!v.is_null())).bind(strv(&data,"status"))
                .bind(data.get("notes").is_some_and(|v|!v.is_null())).bind(strv(&data,"notes"))
                .bind(data.get("shopee_product_id").is_some()).bind(strv(&data,"shopee_product_id"))
                .bind(data.get("tiktok_product_id").is_some()).bind(strv(&data,"tiktok_product_id"))
                .bind(data.get("ml_product_id").is_some()).bind(strv(&data,"ml_product_id"))
                .fetch_one(&mut *tx).await)?;
            let value: Value = db(row.try_get("value"))?;
            (
                id,
                value["code"].as_str().unwrap_or_default().to_owned(),
                "ads_product_group",
                value,
            )
        }
        "delete_group" => {
            let id = body.group_id.ok_or_else(|| {
                fail(
                    StatusCode::BAD_REQUEST,
                    "group_id é obrigatório para delete_group.",
                )
            })?;
            let _before: Value = db(sqlx::query_scalar("SELECT to_jsonb(g) FROM ads_product_groups g WHERE company_id=$1 AND id=$2 FOR UPDATE").bind(company).bind(id).fetch_optional(&mut *tx).await)?.ok_or_else(|| fail(StatusCode::NOT_FOUND,"Grupo ADS não encontrado."))?;
            for sql in ["DELETE FROM ads_product_group_items WHERE company_id=$1 AND group_id=$2","DELETE FROM ads_plans WHERE company_id=$1 AND ads_group_id=$2","DELETE FROM ad_spend WHERE company_id=$1 AND ads_group_id=$2","UPDATE ads_daily_snapshots SET ads_group_id=NULL WHERE company_id=$1 AND ads_group_id=$2","UPDATE ads_allocation_audit SET ads_group_id=NULL WHERE company_id=$1 AND ads_group_id=$2","UPDATE ads_safety_profile SET ads_group_id=NULL WHERE company_id=$1 AND ads_group_id=$2"] { db(sqlx::query(sql).bind(company).bind(id).execute(&mut *tx).await)?; }
            db(
                sqlx::query("DELETE FROM ads_product_groups WHERE company_id=$1 AND id=$2")
                    .bind(company)
                    .bind(id)
                    .execute(&mut *tx)
                    .await,
            )?;
            (
                id,
                id.to_string(),
                "ads_product_group",
                json!({"deleted":true,"group_id":id}),
            )
        }
        "add_item" => {
            let group_id = body.group_id.ok_or_else(|| {
                fail(
                    StatusCode::BAD_REQUEST,
                    "group_id é obrigatório para add_item.",
                )
            })?;
            let sku = strv(&data, "product_sku").unwrap_or_default().trim();
            if sku.is_empty() {
                return Err(fail(
                    StatusCode::BAD_REQUEST,
                    "product_sku must not be empty",
                ));
            }
            let group_exists = db(sqlx::query_scalar::<_, bool>(
                "SELECT EXISTS(SELECT 1 FROM ads_product_groups WHERE company_id=$1 AND id=$2)",
            )
            .bind(company)
            .bind(group_id)
            .fetch_one(&mut *tx)
            .await)?;
            if !group_exists {
                return Err(fail(StatusCode::NOT_FOUND, "Grupo ADS não encontrado."));
            }
            let duplicate = db(sqlx::query_scalar::<_, bool>(
                "SELECT EXISTS(SELECT 1 FROM ads_product_group_items WHERE company_id=$1 AND group_id=$2 AND btrim(product_sku)=$3)",
            )
            .bind(company)
            .bind(group_id)
            .bind(sku)
            .fetch_one(&mut *tx)
            .await)?;
            if duplicate {
                return Err(fail(
                    StatusCode::BAD_REQUEST,
                    "SKU ja vinculado a esse grupo",
                ));
            }
            if data["is_primary"].as_bool() == Some(true) {
                db(sqlx::query("UPDATE ads_product_group_items SET is_primary=false,updated_at=now() WHERE company_id=$1 AND group_id=$2 AND is_primary").bind(company).bind(group_id).execute(&mut *tx).await)?;
            }
            let row = db(sqlx::query("INSERT INTO ads_product_group_items(company_id,group_id,product_sku,allocation_weight,is_primary,created_at,updated_at) VALUES($1,$2,$3,$4,coalesce($5,false),now(),now()) RETURNING id::bigint,to_jsonb(ads_product_group_items) AS value").bind(company).bind(group_id).bind(sku).bind(number(&data,"allocation_weight")).bind(data["is_primary"].as_bool()).fetch_one(&mut *tx).await)?;
            let id: i64 = db(row.try_get("id"))?;
            let value: Value = db(row.try_get("value"))?;
            (id, sku.to_owned(), "ads_product_group_item", value)
        }
        "update_item" => {
            let id = body.item_id.ok_or_else(|| {
                fail(
                    StatusCode::BAD_REQUEST,
                    "item_id é obrigatório para update_item.",
                )
            })?;
            let before: Value = db(sqlx::query_scalar("SELECT to_jsonb(i) FROM ads_product_group_items i WHERE company_id=$1 AND id=$2 FOR UPDATE").bind(company).bind(id).fetch_optional(&mut *tx).await)?.ok_or_else(|| fail(StatusCode::NOT_FOUND,"Item do grupo ADS não encontrado."))?;
            let group_id = before["group_id"].as_i64().ok_or_else(internal)?;
            if data["is_primary"].as_bool() == Some(true) {
                db(sqlx::query("UPDATE ads_product_group_items SET is_primary=false,updated_at=now() WHERE company_id=$1 AND group_id=$2 AND id<>$3 AND is_primary").bind(company).bind(group_id).bind(id).execute(&mut *tx).await)?;
            }
            let row = db(sqlx::query("UPDATE ads_product_group_items SET allocation_weight=coalesce($3,allocation_weight),is_primary=coalesce($4,is_primary),updated_at=now() WHERE company_id=$1 AND id=$2 RETURNING to_jsonb(ads_product_group_items) AS value").bind(company).bind(id).bind(number(&data,"allocation_weight")).bind(data["is_primary"].as_bool()).fetch_one(&mut *tx).await)?;
            let value: Value = db(row.try_get("value"))?;
            (
                id,
                value["product_sku"].as_str().unwrap_or_default().to_owned(),
                "ads_product_group_item",
                value,
            )
        }
        "delete_item" => {
            let id = body.item_id.ok_or_else(|| {
                fail(
                    StatusCode::BAD_REQUEST,
                    "item_id é obrigatório para delete_item.",
                )
            })?;
            let _before: Value = db(sqlx::query_scalar("SELECT to_jsonb(i) FROM ads_product_group_items i WHERE company_id=$1 AND id=$2 FOR UPDATE").bind(company).bind(id).fetch_optional(&mut *tx).await)?.ok_or_else(|| fail(StatusCode::NOT_FOUND,"Item do grupo ADS não encontrado."))?;
            db(
                sqlx::query("DELETE FROM ads_product_group_items WHERE company_id=$1 AND id=$2")
                    .bind(company)
                    .bind(id)
                    .execute(&mut *tx)
                    .await,
            )?;
            (
                id,
                id.to_string(),
                "ads_product_group_item",
                json!({"deleted":true,"item_id":id}),
            )
        }
        _ => return Err(fail(StatusCode::BAD_REQUEST, "action inválida para grupo")),
    };
    audit(&mut tx, company, &actor, &headers, &format!("mcp.marketing.{}",body.action), entity_type, Some(entity_id), Some(&label), &json!({"action":body.action,"group_id":body.group_id,"item_id":body.item_id,"payload":data})).await?;
    db(tx.commit().await)?;
    Ok(
        Json(json!({"company_id":company,"action":body.action,"data":result,"read_only":false}))
            .into_response(),
    )
}

#[derive(Deserialize)]
struct ReprocessBody {
    start_date: Option<NaiveDate>,
    end_date: Option<NaiveDate>,
    product_sku: Option<String>,
    channel: Option<String>,
    #[serde(default = "yes")]
    rebuild_snapshots: bool,
    #[serde(default = "yes")]
    rebuild_safety_profiles: bool,
    #[serde(default = "window")]
    window_days: i32,
}
fn yes() -> bool {
    true
}
fn window() -> i32 {
    90
}

async fn reprocess(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<ReprocessBody>,
) -> ApiResult {
    let (company, actor) = write_context(&headers, &state, "marketing.ads_reprocess").await?;
    let today = Utc::now()
        .with_timezone(&chrono::FixedOffset::west_opt(3 * 3600).expect("UTC-03"))
        .date_naive();
    let start = body
        .start_date
        .unwrap_or_else(|| today.with_day(1).unwrap_or(today));
    let end = body.end_date.unwrap_or(today);
    if start > end || (end - start).num_days() >= 366 {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "Período inválido ou superior a 366 dias.",
        ));
    }
    if !(7..=365).contains(&body.window_days) {
        return Err(fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            "window_days deve estar entre 7 e 365",
        ));
    }
    let sku = body
        .product_sku
        .as_deref()
        .map(str::trim)
        .filter(|v| !v.is_empty());
    let channel = match body.channel.as_deref() {
        Some(raw) => {
            let trimmed = raw.trim();
            if trimmed.is_empty() {
                return Err(fail(
                    StatusCode::BAD_REQUEST,
                    "channel não pode estar vazio.",
                ));
            }
            Some(normalize_channel(trimmed))
        }
        None => None,
    };
    let mut tx = db(state.db.begin().await)?;
    let mut snapshots = if body.rebuild_snapshots {
        crate::domains::intelligence::ads::snapshots::rebuild(
            &mut tx,
            company,
            start,
            end,
            sku,
            channel.as_deref(),
        )
        .await?
    } else {
        Vec::new()
    };
    let mut profiles = if body.rebuild_safety_profiles {
        crate::domains::intelligence::ads::safety_profile::calculate_in_transaction(
            &mut tx,
            company,
            end,
            body.window_days,
            sku,
            channel.as_deref(),
        )
        .await?
    } else {
        Vec::new()
    };
    for item in snapshots.iter_mut().chain(profiles.iter_mut()) {
        if let Some(obj) = item.as_object_mut() {
            obj.entry("company_id").or_insert_with(|| json!(company));
        }
    }
    let changes = json!({"start_date":start.to_string(),"end_date":end.to_string(),"channel":channel,"sku":sku,"snapshots_count":snapshots.len(),"safety_profiles_count":profiles.len()});
    let label = sku
        .map(str::to_owned)
        .unwrap_or_else(|| format!("{}..{}", start, end));
    audit(
        &mut tx,
        company,
        &actor,
        &headers,
        "mcp.marketing.reprocessed",
        "ads_snapshot_reprocess",
        None,
        Some(&label),
        &changes,
    )
    .await?;
    db(tx.commit().await)?;
    let snapshots_count = snapshots.len();
    let safety_profiles_count = profiles.len();
    Ok(Json(json!({"company_id":company,"period":{"start":start,"end":end},"snapshots_count":snapshots_count,"safety_profiles_count":safety_profiles_count,"snapshots":snapshots,"safety_profiles":profiles,"read_only":false})).into_response())
}

fn strv<'a>(value: &'a Value, key: &str) -> Option<&'a str> {
    value.get(key).and_then(Value::as_str)
}
fn non_empty_str<'a>(value: &'a Value, key: &str) -> Option<&'a str> {
    strv(value, key).map(str::trim).filter(|s| !s.is_empty())
}
fn validate_allocation_rule(rule: &str) -> Result<(), Response> {
    if matches!(
        rule,
        "equal_split" | "by_revenue" | "by_orders" | "by_units" | "manual_weight"
    ) {
        Ok(())
    } else {
        Err(fail(
            StatusCode::BAD_REQUEST,
            "allocation_rule deve ser equal_split, by_revenue, by_orders, by_units ou manual_weight.",
        ))
    }
}
fn number(value: &Value, key: &str) -> Option<f64> {
    value.get(key).and_then(Value::as_f64)
}
fn int(value: &Value, key: &str) -> Option<i64> {
    value.get(key).and_then(Value::as_i64)
}
fn parse_date(raw: &str) -> Result<NaiveDate, Response> {
    NaiveDate::parse_from_str(raw.get(..10).unwrap_or_default(), "%Y-%m-%d")
        .map_err(|_| fail(StatusCode::BAD_REQUEST, "invalid date value"))
}
fn normalize_channel(raw: &str) -> String {
    let clean = raw
        .trim()
        .to_uppercase()
        .replace(" ANIMO SHOP", "")
        .replace(" ANIMO FILIAL", "")
        .trim()
        .to_owned();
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
    } else if clean == "SITE NOVO ON" || clean == "SITE NOVOON" || clean == "TRAY" {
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
