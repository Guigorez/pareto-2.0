//! Marketplace upload reconciliation and confirmation.
use axum::{
    extract::{Path, State},
    http::HeaderMap,
    routing::{get, post},
    Json, Router,
};
use chrono::NaiveDate;
use rust_decimal::Decimal;
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use std::{
    collections::{BTreeMap, HashMap, HashSet},
    sync::Arc,
};

use super::super::{company, record_audit, require_capability, ApiResult, FinanceError};
use crate::AppState;

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(
            "/api/v1/finance/marketplace/uploads/:upload_id/consolidation-preview",
            get(preview),
        )
        .route(
            "/api/v1/finance/marketplace/consolidation-confirm",
            post(confirm),
        )
}

#[derive(Deserialize)]
struct ConfirmInput {
    upload_id: i64,
    #[serde(default)]
    accepted_match_ids: Vec<i64>,
    #[serde(default)]
    cancel_sale_ids: Vec<i64>,
}

fn normalized_order(value: Option<&str>, magalu: bool) -> String {
    let mut value = value.unwrap_or("").trim().to_owned();
    if value.ends_with(".0") {
        value.truncate(value.len() - 2);
    }
    let mut result: String = value
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .flat_map(char::to_uppercase)
        .collect();
    if magalu {
        result = result.replace("LU", "");
    }
    result
}

fn month(value: &str) -> Option<u32> {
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

fn round2(value: Decimal) -> Decimal {
    value.round_dp(2)
}
fn num(value: Decimal) -> Value {
    json!(value.to_string().parse::<f64>().unwrap_or(0.0))
}

async fn build_preview(state: &AppState, company_id: i64, upload_id: i64) -> ApiResult<Value> {
    let upload = sqlx::query(
        "SELECT marketplace FROM marketplace_sales_uploads WHERE company_id=$1 AND id=$2",
    )
    .bind(company_id)
    .bind(upload_id)
    .fetch_optional(&state.db)
    .await
    .map_err(|_| FinanceError::Internal)?
    .ok_or(FinanceError::NotFound)?;
    let marketplace: String = upload
        .try_get("marketplace")
        .map_err(|_| FinanceError::Internal)?;
    let magalu = marketplace == "magalu";
    let records = sqlx::query("SELECT id,order_id,product_name,sku,faturamento,frete,comissoes,lucro_liquido,contagem_pedidos,dia,mes,ano,empresa_tag,marketplace FROM marketplace_sales_records WHERE company_id=$1 AND upload_id=$2 ORDER BY id")
        .bind(company_id).bind(upload_id).fetch_all(&state.db).await.map_err(|_| FinanceError::Internal)?;
    let years: Vec<i32> = records
        .iter()
        .filter_map(|r| r.try_get::<Option<i32>, _>("ano").ok().flatten())
        .collect();
    let months: Vec<u32> = records
        .iter()
        .filter_map(|r| r.try_get::<Option<String>, _>("mes").ok().flatten())
        .filter_map(|m| month(&m))
        .collect();

    let to_record = |r: &sqlx::postgres::PgRow, blank_order: bool| -> ApiResult<Value> {
        Ok(json!({
            "order_id": if blank_order { None::<String> } else { r.try_get::<Option<String>,_>("order_id").map_err(|_|FinanceError::Internal)? },
            "product_name":r.try_get::<Option<String>,_>("product_name").map_err(|_|FinanceError::Internal)?,"sku":r.try_get::<Option<String>,_>("sku").map_err(|_|FinanceError::Internal)?,
            "faturamento":r.try_get::<Decimal,_>("faturamento").map_err(|_|FinanceError::Internal)?,"frete":r.try_get::<Decimal,_>("frete").map_err(|_|FinanceError::Internal)?,"comissoes":r.try_get::<Decimal,_>("comissoes").map_err(|_|FinanceError::Internal)?,"lucro_liquido":r.try_get::<Decimal,_>("lucro_liquido").map_err(|_|FinanceError::Internal)?,
            "contagem_pedidos":r.try_get::<i32,_>("contagem_pedidos").map_err(|_|FinanceError::Internal)?,"dia":r.try_get::<Option<i32>,_>("dia").map_err(|_|FinanceError::Internal)?,"mes":r.try_get::<Option<String>,_>("mes").map_err(|_|FinanceError::Internal)?,"ano":r.try_get::<Option<i32>,_>("ano").map_err(|_|FinanceError::Internal)?,"empresa_tag":r.try_get::<String,_>("empresa_tag").map_err(|_|FinanceError::Internal)?,"marketplace":r.try_get::<String,_>("marketplace").map_err(|_|FinanceError::Internal)?
        }))
    };
    let Some((&min_year, &max_year)) = years.iter().min().zip(years.iter().max()) else {
        return Ok(
            json!({"upload_id":upload_id,"marketplace":marketplace,"total_records":records.len(),"matched":[],"unmatched_sales":[],"unmatched_records":records.iter().map(|r|to_record(r,false)).collect::<ApiResult<Vec<_>>>()?}),
        );
    };
    let (Some(&min_month), Some(&max_month)) = (months.iter().min(), months.iter().max()) else {
        return Ok(
            json!({"upload_id":upload_id,"marketplace":marketplace,"total_records":records.len(),"matched":[],"unmatched_sales":[],"unmatched_records":records.iter().map(|r|to_record(r,false)).collect::<ApiResult<Vec<_>>>()?}),
        );
    };
    let start = NaiveDate::from_ymd_opt(min_year, min_month, 1).ok_or(FinanceError::Internal)?;
    // Close the window on the real last day of the month (28/29/30/31).
    let end = super::last_day_of_month(max_year, max_month).ok_or(FinanceError::Internal)?;
    let mut order_ids: Vec<String> = records
        .iter()
        .filter_map(|r| r.try_get::<Option<String>, _>("order_id").ok().flatten())
        .collect();
    order_ids.sort();
    order_ids.dedup();
    let lower = start - chrono::Duration::days(45);
    let upper = end + chrono::Duration::days(45);
    let variants = super::channels(&marketplace);
    let sales = sqlx::query("SELECT id,erp_order_id,marketplace_order_id,issue_date,total_value::numeric AS total_value,channel,real_freight,consolidated_at,uf FROM sales WHERE company_id=$1 AND (marketplace_order_id=ANY($2) OR issue_date BETWEEN $3 AND $4) AND btrim(channel)=ANY($5)")
        .bind(company_id).bind(&order_ids).bind(lower).bind(upper).bind(variants).fetch_all(&state.db).await.map_err(|_|FinanceError::Internal)?;
    let ids: Vec<i32> = sales.iter().filter_map(|s| s.try_get("id").ok()).collect();
    let items = if ids.is_empty() {
        vec![]
    } else {
        sqlx::query("SELECT id,sale_id,code,name,quantity::numeric AS quantity,price::numeric AS price,real_commission FROM sale_items WHERE company_id=$1 AND sale_id=ANY($2) ORDER BY id").bind(company_id).bind(&ids).fetch_all(&state.db).await.map_err(|_|FinanceError::Internal)?
    };
    let configs = sqlx::query("SELECT key,value FROM app_config WHERE company_id=$1")
        .bind(company_id)
        .fetch_all(&state.db)
        .await
        .map_err(|_| FinanceError::Internal)?;
    let config_values: HashMap<String, String> = configs
        .iter()
        .filter_map(|row| Some((row.try_get("key").ok()?, row.try_get("value").ok()?)))
        .collect();
    let mut by_sale: HashMap<i32, Vec<&sqlx::postgres::PgRow>> = HashMap::new();
    for item in &items {
        by_sale
            .entry(
                item.try_get("sale_id")
                    .map_err(|_| FinanceError::Internal)?,
            )
            .or_default()
            .push(item);
    }
    let mut sale_map = HashMap::new();
    for sale in &sales {
        if let Some(order) = sale
            .try_get::<Option<String>, _>("marketplace_order_id")
            .map_err(|_| FinanceError::Internal)?
        {
            let key = normalized_order(Some(&order), magalu);
            if !key.is_empty() {
                sale_map.insert(key, sale);
            }
        }
    }
    let mut grouped: BTreeMap<String, Vec<&sqlx::postgres::PgRow>> = BTreeMap::new();
    let mut no_order = Vec::new();
    for record in &records {
        let key = normalized_order(
            record
                .try_get::<Option<String>, _>("order_id")
                .map_err(|_| FinanceError::Internal)?
                .as_deref(),
            magalu,
        );
        if key.is_empty() {
            no_order.push(record)
        } else {
            grouped.entry(key).or_default().push(record)
        }
    }
    let mut matched = Vec::new();
    let mut unmatched = Vec::new();
    let mut matched_sales = HashSet::new();
    for r in no_order {
        unmatched.push(to_record(r, true)?);
    }
    for (key, recs) in grouped {
        let Some(sale) = sale_map.get(&key).copied() else {
            for r in recs {
                unmatched.push(to_record(r, false)?);
            }
            continue;
        };
        let sid: i32 = sale.try_get("id").map_err(|_| FinanceError::Internal)?;
        matched_sales.insert(sid);
        let total: Decimal = sale
            .try_get("total_value")
            .map_err(|_| FinanceError::Internal)?;
        let freight: Decimal = -recs
            .iter()
            .map(|r| r.try_get::<Decimal, _>("frete").unwrap_or(Decimal::ZERO))
            .sum::<Decimal>();
        let commission: Decimal = -recs
            .iter()
            .map(|r| {
                r.try_get::<Decimal, _>("comissoes")
                    .unwrap_or(Decimal::ZERO)
            })
            .sum::<Decimal>();
        let sale_items = by_sale.get(&sid).cloned().unwrap_or_default();
        let sum: Decimal = sale_items
            .iter()
            .map(|i| {
                i.try_get::<Decimal, _>("price").unwrap_or_default()
                    * i.try_get::<Decimal, _>("quantity").unwrap_or_default()
            })
            .sum();
        let mut match_items = Vec::new();
        let mut est_freight = Decimal::ZERO;
        let channel = sale
            .try_get::<String, _>("channel")
            .map_err(|_| FinanceError::Internal)?;
        let config_channel = if channel.to_uppercase().contains("MERCADO LIVRE")
            || channel.to_uppercase() == "ML"
        {
            "ML"
        } else if channel.to_uppercase().contains("TIKTOK")
            || channel.to_uppercase().contains("TIK TOK")
        {
            "TIKTOK"
        } else if channel.to_uppercase().contains("SHOPEE") {
            "SHOPEE"
        } else if channel.to_uppercase().contains("MAGALU") {
            "MAGALU"
        } else if channel.to_uppercase().contains("AMAZON") {
            "AMAZON"
        } else if channel.to_uppercase().contains("SITE") || channel.to_uppercase().contains("TRAY")
        {
            "SITE"
        } else {
            channel.trim()
        };
        let commission_pct = config_values
            .get(&format!("marketplace_{config_channel}_commission"))
            .and_then(|value| value.parse::<Decimal>().ok())
            .or_else(|| {
                config_values
                    .get("commission_percent")
                    .and_then(|value| value.parse::<Decimal>().ok())
            })
            .unwrap_or(Decimal::new(175, 1));
        let freight_pct = config_values
            .get(&format!("marketplace_{config_channel}_freight"))
            .and_then(|value| value.parse::<Decimal>().ok())
            .or_else(|| {
                config_values
                    .get("freight_percent")
                    .and_then(|value| value.parse::<Decimal>().ok())
            })
            .unwrap_or(Decimal::from(8));
        let already_consolidated = sale
            .try_get::<Option<chrono::NaiveDateTime>, _>("consolidated_at")
            .map_err(|_| FinanceError::Internal)?
            .is_some();
        let existing_freight = sale
            .try_get::<Option<Decimal>, _>("real_freight")
            .map_err(|_| FinanceError::Internal)?;
        for item in &sale_items {
            let qty: Decimal = item
                .try_get("quantity")
                .map_err(|_| FinanceError::Internal)?;
            let price: Decimal = item.try_get("price").map_err(|_| FinanceError::Internal)?;
            let ratio = if sum > Decimal::ZERO {
                price * qty / sum
            } else {
                Decimal::ONE / Decimal::from(sale_items.len().max(1))
            };
            let alloc = if total > Decimal::ZERO {
                total * ratio
            } else {
                price * qty
            };
            let unit_price = if qty > Decimal::ZERO {
                alloc / qty
            } else {
                Decimal::ZERO
            };
            let mut effective_commission_pct = commission_pct;
            let mut fixed_fee = Decimal::ZERO;
            let mut subsidy_pct = Decimal::ZERO;
            if let Some(raw_rules) =
                config_values.get(&format!("marketplace_{config_channel}_commission_rules"))
            {
                if let Ok(rules) = serde_json::from_str::<Value>(raw_rules) {
                    if let Some(rule) = rules.as_array().and_then(|rules| {
                        rules.iter().find(|rule| {
                            let min = rule
                                .get("minPrice")
                                .and_then(Value::as_f64)
                                .map(Decimal::from_f64_retain)
                                .flatten();
                            let max = rule
                                .get("maxPrice")
                                .and_then(Value::as_f64)
                                .map(Decimal::from_f64_retain)
                                .flatten();
                            min.is_none_or(|min| unit_price >= min)
                                && max.is_none_or(|max| unit_price <= max)
                        })
                    }) {
                        effective_commission_pct = rule
                            .get("percent")
                            .and_then(Value::as_f64)
                            .and_then(Decimal::from_f64_retain)
                            .unwrap_or(Decimal::ZERO);
                        fixed_fee = rule
                            .get("fixedFee")
                            .and_then(Value::as_f64)
                            .and_then(Decimal::from_f64_retain)
                            .unwrap_or(Decimal::ZERO);
                        subsidy_pct = rule
                            .get("erpSubsidyPercent")
                            .and_then(Value::as_f64)
                            .and_then(Decimal::from_f64_retain)
                            .unwrap_or(Decimal::ZERO)
                            .max(Decimal::ZERO);
                        if let Some(pix) = rule
                            .get("pixSubsidyPercent")
                            .and_then(Value::as_f64)
                            .and_then(Decimal::from_f64_retain)
                        {
                            effective_commission_pct += pix;
                        }
                    }
                }
            }
            let estimated_commission =
                -((unit_price * effective_commission_pct / Decimal::from(100) + fixed_fee) * qty
                    - alloc * subsidy_pct / Decimal::from(100));
            est_freight += if !already_consolidated && existing_freight.is_some() {
                existing_freight.unwrap_or_default().abs() * ratio
            } else {
                alloc * freight_pct / Decimal::from(100)
            };
            let real = round2(commission * ratio);
            match_items.push(json!({"sale_item_id":i64::from(item.try_get::<i32,_>("id").map_err(|_|FinanceError::Internal)?),"sku":item.try_get::<Option<String>,_>("code").map_err(|_|FinanceError::Internal)?,"product_name":item.try_get::<Option<String>,_>("name").map_err(|_|FinanceError::Internal)?,"quantity":num(qty),"estimated_commission":num(round2(estimated_commission)),"real_commission":num(real),"commission_delta":num(round2(real-estimated_commission))}));
        }
        if sale_items.is_empty() {
            est_freight = total * Decimal::new(8, 2);
        }
        let est_freight = -round2(est_freight);
        matched.push(json!({"sale_id":i64::from(sid),"erp_order_id":sale.try_get::<i32,_>("erp_order_id").map_err(|_|FinanceError::Internal)?,"marketplace_record_id":i64::from(recs[0].try_get::<i32,_>("id").map_err(|_|FinanceError::Internal)?),"upload_id":upload_id,"match_type":"exact","issue_date":sale.try_get::<NaiveDate,_>("issue_date").map_err(|_|FinanceError::Internal)?.to_string(),"channel":sale.try_get::<String,_>("channel").map_err(|_|FinanceError::Internal)?,"estimated_freight":num(est_freight),"real_freight":num(round2(freight)),"freight_delta":num(round2(freight-est_freight)),"items":match_items,"is_ghost":false}));
    }
    let ghost_start = start - chrono::Duration::days(2);
    let ghost_end = end + chrono::Duration::days(2);
    let unmatched_sales:Vec<Value>=sales.iter().filter_map(|s| { let id=s.try_get::<i32,_>("id").ok()?; let date=s.try_get::<NaiveDate,_>("issue_date").ok()?; if matched_sales.contains(&id)||date<ghost_start||date>ghost_end{return None} Some(json!({"sale_id":i64::from(id),"erp_order_id":s.try_get::<i32,_>("erp_order_id").ok()?,"issue_date":date.to_string(),"channel":s.try_get::<String,_>("channel").ok()?,"total_value":s.try_get::<Decimal,_>("total_value").ok().map(num)? ,"selected_for_cancellation":false})) }).collect();
    Ok(
        json!({"upload_id":upload_id,"marketplace":marketplace,"total_records":records.len(),"matched":matched,"unmatched_sales":unmatched_sales,"unmatched_records":unmatched}),
    )
}

async fn preview(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(upload_id): Path<i64>,
) -> ApiResult<Json<Value>> {
    let company_id = company(&headers, &state).await?;
    Ok(Json(build_preview(&state, company_id, upload_id).await?))
}

async fn confirm(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(input): Json<ConfirmInput>,
) -> ApiResult<Json<Value>> {
    let company_id = company(&headers, &state).await?;
    let subject =
        require_capability(&headers, &state, company_id, "finance.marketplace_confirm").await?;
    let actor = crate::resolve_user_id(&state, &subject)
        .await
        .map_err(|_| FinanceError::Unauthorized)?;
    // An empty selection is a valid outcome, not a confirmation: report it
    // explicitly instead of claiming consolidation work that never happened.
    if input.accepted_match_ids.is_empty() && input.cancel_sale_ids.is_empty() {
        return Ok(Json(json!({
            "status": "no_changes",
            "updated": 0,
            "message": "Nenhuma alteração selecionada",
            "sales_consolidated": 0,
            "items_consolidated": 0,
            "sales_cancelled": 0,
            "errors": [],
        })));
    }
    let preview = build_preview(&state, company_id, input.upload_id).await?;
    let matches = preview
        .get("matched")
        .and_then(Value::as_array)
        .ok_or(FinanceError::Internal)?;
    let accepted: HashSet<i64> = input.accepted_match_ids.into_iter().collect();
    let chosen: Vec<&Value> = matches
        .iter()
        .filter(|m| {
            m.get("sale_id")
                .and_then(Value::as_i64)
                .is_some_and(|id| accepted.contains(&id))
        })
        .collect();
    let sale_ids: HashSet<i64> = chosen
        .iter()
        .filter_map(|m| m.get("sale_id").and_then(Value::as_i64))
        .chain(input.cancel_sale_ids.iter().copied())
        .collect();
    let mut tx = state.db.begin().await.map_err(|_| FinanceError::Internal)?;
    let mut sales_done = 0;
    let mut items_done = 0;
    let mut cancelled = 0;
    let mut errors = Vec::new();
    for m in chosen {
        let sid = m["sale_id"].as_i64().ok_or(FinanceError::Internal)?;
        let freight = m["real_freight"].as_f64().ok_or(FinanceError::Internal)?;
        let row=sqlx::query("UPDATE sales SET real_freight=$3,consolidated_at=now() WHERE company_id=$1 AND id=$2 RETURNING id").bind(company_id).bind(sid).bind(Decimal::from_f64_retain(freight).ok_or(FinanceError::Internal)?).fetch_optional(&mut *tx).await.map_err(|_|FinanceError::Internal)?;
        if row.is_none() {
            errors.push(format!("Sale {sid} nao encontrada."));
            continue;
        }
        let mut count = 0;
        for item in m["items"].as_array().ok_or(FinanceError::Internal)? {
            let iid = item["sale_item_id"]
                .as_i64()
                .ok_or(FinanceError::Internal)?;
            let commission = Decimal::from_f64_retain(
                item["real_commission"]
                    .as_f64()
                    .ok_or(FinanceError::Internal)?,
            )
            .ok_or(FinanceError::Internal)?;
            let result=sqlx::query("UPDATE sale_items SET real_commission=$4,consolidated_at=now(),consolidation_upload_id=$3 WHERE company_id=$1 AND sale_id=$2 AND id=$5").bind(company_id).bind(sid).bind(input.upload_id).bind(commission).bind(iid).execute(&mut *tx).await.map_err(|_|FinanceError::Internal)?;
            if result.rows_affected() > 0 {
                count += 1;
            } else {
                errors.push(format!("SaleItem {iid} nao encontrado."));
            }
        }
        items_done += count;
        sales_done += 1;
    }
    for sid in &input.cancel_sale_ids {
        let result =
            sqlx::query("UPDATE sales SET status='Cancelado' WHERE company_id=$1 AND id=$2")
                .bind(company_id)
                .bind(sid)
                .execute(&mut *tx)
                .await
                .map_err(|_| FinanceError::Internal)?;
        if result.rows_affected() > 0 {
            cancelled += 1
        } else {
            errors.push(format!("Sale {sid} para cancelamento nao encontrada."));
        }
    }
    record_audit(&mut tx,company_id,&actor,"finance.marketplace_consolidation_confirmed","marketplace_sales_upload",Some(input.upload_id),None,json!({"sales_consolidated":sales_done,"items_consolidated":items_done,"sales_cancelled":cancelled,"sale_ids":sale_ids})).await?;
    tx.commit().await.map_err(|_| FinanceError::Internal)?;
    let updated = sales_done + cancelled;
    Ok(Json(json!({
        "status": if updated == 0 { "no_changes" } else { "applied" },
        "updated": updated,
        "message": if updated == 0 { "Nenhuma alteração aplicada" } else { "Alterações aplicadas" },
        "sales_consolidated":sales_done,
        "items_consolidated":items_done,
        "sales_cancelled":cancelled,
        "errors":errors,
    })))
}
