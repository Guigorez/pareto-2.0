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

fn round2(value: Decimal) -> Decimal {
    value.round_dp(2)
}
fn num(value: Decimal) -> Value {
    json!(value.to_string().parse::<f64>().unwrap_or(0.0))
}

fn value_decimal(value: Option<&Value>) -> Option<Decimal> {
    value
        .and_then(Value::as_f64)
        .and_then(Decimal::from_f64_retain)
}

#[derive(Clone)]
struct CommissionRule {
    min: Option<Decimal>,
    max: Option<Decimal>,
    percent: Decimal,
    fixed_fee: Decimal,
    erp_subsidy_percent: Decimal,
    pix_subsidy_percent: Option<Decimal>,
}

#[derive(Clone)]
struct ChannelConfig {
    commission_pct: Decimal,
    freight_pct: Decimal,
    erp_subsidy_pct: Decimal,
    rules: Option<Vec<CommissionRule>>,
}

impl ChannelConfig {
    fn load(config_values: &HashMap<String, String>, channel: &str) -> Self {
        let commission_pct = config_values
            .get(&format!("marketplace_{channel}_commission"))
            .and_then(|value| value.parse::<Decimal>().ok())
            .or_else(|| {
                config_values
                    .get("commission_percent")
                    .and_then(|value| value.parse::<Decimal>().ok())
            })
            .unwrap_or(Decimal::new(175, 1));
        let freight_pct = config_values
            .get(&format!("marketplace_{channel}_freight"))
            .and_then(|value| value.parse::<Decimal>().ok())
            .or_else(|| {
                config_values
                    .get("freight_percent")
                    .and_then(|value| value.parse::<Decimal>().ok())
            })
            .unwrap_or(Decimal::from(8));
        let erp_subsidy_pct = config_values
            .get(&format!("marketplace_{channel}_erp_subsidy"))
            .and_then(|value| value.trim().parse::<Decimal>().ok())
            .unwrap_or(Decimal::ZERO)
            .max(Decimal::ZERO);
        let rules = config_values
            .get(&format!("marketplace_{channel}_commission_rules"))
            .and_then(|raw_rules| serde_json::from_str::<Value>(raw_rules).ok())
            .and_then(|rules| {
                rules.as_array().map(|rules| {
                    rules
                        .iter()
                        .map(|rule| CommissionRule {
                            min: value_decimal(rule.get("minPrice")),
                            max: value_decimal(rule.get("maxPrice")),
                            percent: value_decimal(rule.get("percent")).unwrap_or(Decimal::ZERO),
                            fixed_fee: value_decimal(rule.get("fixedFee")).unwrap_or(Decimal::ZERO),
                            erp_subsidy_percent: value_decimal(rule.get("erpSubsidyPercent"))
                                .map(|value| value.max(Decimal::ZERO))
                                .unwrap_or(erp_subsidy_pct),
                            pix_subsidy_percent: value_decimal(rule.get("pixSubsidyPercent")),
                        })
                        .collect()
                })
            });
        Self {
            commission_pct,
            freight_pct,
            erp_subsidy_pct,
            rules,
        }
    }

    fn rule_for(&self, unit_price: Decimal) -> Option<&CommissionRule> {
        self.rules.as_ref()?.iter().find(|rule| {
            rule.min.is_none_or(|min| unit_price >= min)
                && rule.max.is_none_or(|max| unit_price <= max)
        })
    }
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
        .filter_map(|m| super::parse_month(&m))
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
    let mut channel_configs: HashMap<String, ChannelConfig> = HashMap::new();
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
        let sale_items: &[&sqlx::postgres::PgRow] =
            by_sale.get(&sid).map(Vec::as_slice).unwrap_or(&[]);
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
        let channel_upper = channel.to_uppercase();
        let config_channel = if channel_upper.contains("MERCADO LIVRE") || channel_upper == "ML" {
            "ML"
        } else if channel_upper.contains("TIKTOK") || channel_upper.contains("TIK TOK") {
            "TIKTOK"
        } else if channel_upper.contains("SHOPEE") {
            "SHOPEE"
        } else if channel_upper.contains("MAGALU") {
            "MAGALU"
        } else if channel_upper.contains("AMAZON") {
            "AMAZON"
        } else if channel_upper.contains("SITE") || channel_upper.contains("TRAY") {
            "SITE"
        } else {
            channel.trim()
        };
        let channel_config = channel_configs
            .entry(config_channel.to_owned())
            .or_insert_with(|| ChannelConfig::load(&config_values, config_channel));
        let already_consolidated = sale
            .try_get::<Option<chrono::NaiveDateTime>, _>("consolidated_at")
            .map_err(|_| FinanceError::Internal)?
            .is_some();
        let existing_freight = sale
            .try_get::<Option<Decimal>, _>("real_freight")
            .map_err(|_| FinanceError::Internal)?;
        for item in sale_items {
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
            let mut effective_commission_pct = channel_config.commission_pct;
            let mut fixed_fee = Decimal::ZERO;
            let mut subsidy_pct = channel_config.erp_subsidy_pct;
            if let Some(rule) = channel_config.rule_for(unit_price) {
                effective_commission_pct = rule.percent;
                fixed_fee = rule.fixed_fee;
                subsidy_pct = rule.erp_subsidy_percent;
                if let Some(pix) = rule.pix_subsidy_percent {
                    effective_commission_pct += pix;
                }
            }
            let estimated_commission =
                -((unit_price * effective_commission_pct / Decimal::from(100) + fixed_fee) * qty
                    - alloc * subsidy_pct / Decimal::from(100));
            est_freight += if !already_consolidated && existing_freight.is_some() {
                existing_freight.unwrap_or_default().abs() * ratio
            } else {
                alloc * channel_config.freight_pct / Decimal::from(100)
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
    let unmatched_cancel_ids: HashSet<i64> = preview
        .get("unmatched_sales")
        .and_then(Value::as_array)
        .map(|sales| {
            sales
                .iter()
                .filter_map(|sale| sale.get("sale_id").and_then(Value::as_i64))
                .collect()
        })
        .unwrap_or_default();
    let mut cancel_errors = Vec::new();
    let allowed_cancel_sale_ids: Vec<i64> = input
        .cancel_sale_ids
        .iter()
        .copied()
        .filter(|sid| {
            if unmatched_cancel_ids.contains(sid) {
                true
            } else {
                cancel_errors.push(format!("Sale {sid} para cancelamento nao encontrada."));
                false
            }
        })
        .collect();
    let sale_ids: HashSet<i64> = chosen
        .iter()
        .filter_map(|m| m.get("sale_id").and_then(Value::as_i64))
        .chain(allowed_cancel_sale_ids.iter().copied())
        .collect();
    let mut tx = state.db.begin().await.map_err(|_| FinanceError::Internal)?;
    let mut sales_done = 0;
    let mut items_done = 0;
    let mut cancelled = 0;
    let mut errors = Vec::new();

    let mut sale_ids_to_update = Vec::with_capacity(chosen.len());
    let mut sale_freights = Vec::with_capacity(chosen.len());
    for m in &chosen {
        let sid = m["sale_id"].as_i64().ok_or(FinanceError::Internal)?;
        let freight = m["real_freight"].as_f64().ok_or(FinanceError::Internal)?;
        sale_ids_to_update.push(sid);
        sale_freights.push(Decimal::from_f64_retain(freight).ok_or(FinanceError::Internal)?);
    }
    let updated_sales: HashSet<i64> = if sale_ids_to_update.is_empty() {
        HashSet::new()
    } else {
        let rows = sqlx::query(
            "UPDATE sales AS s SET real_freight=u.freight,consolidated_at=now() FROM UNNEST($2::bigint[],$3::numeric[]) AS u(sale_id,freight) WHERE s.company_id=$1 AND s.id=u.sale_id RETURNING s.id::bigint AS id",
        )
        .bind(company_id)
        .bind(&sale_ids_to_update)
        .bind(&sale_freights)
        .fetch_all(&mut *tx)
        .await
        .map_err(|_| FinanceError::Internal)?;
        rows.iter()
            .map(|row| row.try_get::<i64, _>("id").map_err(|_| FinanceError::Internal))
            .collect::<ApiResult<_>>()?
    };

    let mut plans: Vec<(i64, Option<Vec<(i64, Decimal)>>)> = Vec::with_capacity(chosen.len());
    let mut item_sale_ids = Vec::new();
    let mut item_ids = Vec::new();
    let mut item_commissions = Vec::new();
    for m in &chosen {
        let sid = m["sale_id"].as_i64().ok_or(FinanceError::Internal)?;
        if !updated_sales.contains(&sid) {
            plans.push((sid, None));
            continue;
        }
        let mut match_items = Vec::new();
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
            match_items.push((iid, commission));
            item_sale_ids.push(sid);
            item_ids.push(iid);
            item_commissions.push(commission);
        }
        plans.push((sid, Some(match_items)));
    }
    let updated_items: HashSet<(i64, i64)> = if item_ids.is_empty() {
        HashSet::new()
    } else {
        let rows = sqlx::query(
            "UPDATE sale_items AS si SET real_commission=u.commission,consolidated_at=now(),consolidation_upload_id=$2 FROM UNNEST($3::bigint[],$4::bigint[],$5::numeric[]) AS u(sale_id,item_id,commission) WHERE si.company_id=$1 AND si.sale_id=u.sale_id AND si.id=u.item_id RETURNING si.sale_id::bigint AS sale_id,si.id::bigint AS id",
        )
        .bind(company_id)
        .bind(input.upload_id)
        .bind(&item_sale_ids)
        .bind(&item_ids)
        .bind(&item_commissions)
        .fetch_all(&mut *tx)
        .await
        .map_err(|_| FinanceError::Internal)?;
        rows.iter()
            .map(|row| {
                Ok((
                    row.try_get::<i64, _>("sale_id")
                        .map_err(|_| FinanceError::Internal)?,
                    row.try_get::<i64, _>("id")
                        .map_err(|_| FinanceError::Internal)?,
                ))
            })
            .collect::<ApiResult<_>>()?
    };
    for (sid, match_items) in plans {
        let Some(match_items) = match_items else {
            errors.push(format!("Sale {sid} nao encontrada."));
            continue;
        };
        sales_done += 1;
        for (iid, _) in match_items {
            if updated_items.contains(&(sid, iid)) {
                items_done += 1;
            } else {
                errors.push(format!("SaleItem {iid} nao encontrado."));
            }
        }
    }

    if !allowed_cancel_sale_ids.is_empty() {
        let rows = sqlx::query(
            "UPDATE sales SET status='Cancelado' WHERE company_id=$1 AND id=ANY($2) RETURNING id::bigint AS id",
        )
        .bind(company_id)
        .bind(&allowed_cancel_sale_ids)
        .fetch_all(&mut *tx)
        .await
        .map_err(|_| FinanceError::Internal)?;
        let cancelled_ids: HashSet<i64> = rows
            .iter()
            .map(|row| row.try_get::<i64, _>("id").map_err(|_| FinanceError::Internal))
            .collect::<ApiResult<_>>()?;
        for sid in &allowed_cancel_sale_ids {
            if cancelled_ids.contains(sid) {
                cancelled += 1;
            } else {
                errors.push(format!("Sale {sid} para cancelamento nao encontrada."));
            }
        }
    }
    errors.extend(cancel_errors);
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

#[cfg(test)]
mod tests {
    use super::*;

    fn config(entries: &[(&str, &str)]) -> HashMap<String, String> {
        entries
            .iter()
            .map(|(key, value)| ((*key).to_owned(), (*value).to_owned()))
            .collect()
    }

    #[test]
    fn rule_without_erp_subsidy_falls_back_to_channel_config() {
        let configs = config(&[
            ("marketplace_SHOPEE_erp_subsidy", "12.5"),
            (
                "marketplace_SHOPEE_commission_rules",
                r#"[{"minPrice":0,"maxPrice":500,"percent":10}]"#,
            ),
        ]);
        let channel = ChannelConfig::load(&configs, "SHOPEE");
        let rule = channel.rule_for(Decimal::from(100)).unwrap();
        assert_eq!(rule.erp_subsidy_percent, Decimal::new(125, 1));
        assert_eq!(channel.erp_subsidy_pct, Decimal::new(125, 1));
    }

    #[test]
    fn rule_with_erp_subsidy_overrides_channel_config() {
        let configs = config(&[
            ("marketplace_SHOPEE_erp_subsidy", "12.5"),
            (
                "marketplace_SHOPEE_commission_rules",
                r#"[{"minPrice":0,"maxPrice":500,"percent":10,"erpSubsidyPercent":5}]"#,
            ),
        ]);
        let channel = ChannelConfig::load(&configs, "SHOPEE");
        let rule = channel.rule_for(Decimal::from(100)).unwrap();
        assert_eq!(rule.erp_subsidy_percent, Decimal::from(5));
        assert_eq!(channel.erp_subsidy_pct, Decimal::new(125, 1));
    }
}
