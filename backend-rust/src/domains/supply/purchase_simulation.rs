//! Pure Rust implementation of the legacy purchase simulation contract.
//!
//! The route only reads company configuration and NCM tax rates. Simulation
//! results are deliberately transient and never create purchase records.

use crate::AppState;
use axum::{
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::post,
    Json, Router,
};
use serde_json::{json, Map, Value};
use sqlx::Row;
use std::{collections::HashMap, sync::Arc};

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new().route("/api/v1/purchase/simulate", post(simulate))
}

async fn simulate(
    headers: HeaderMap,
    state: axum::extract::State<Arc<AppState>>,
    Json(input): Json<Value>,
) -> Response {
    let company = match super::ctx(&headers, &state).await {
        Ok(c) => c,
        Err(e) => return e,
    };
    let subject = match crate::authenticate(&headers, &state).await {
        Ok(s) => s,
        Err(e) => return e.into_response(),
    };
    if let Err(error) =
        super::require_capability(&state.db, company, &subject, "procurement.simulate").await
    {
        return error;
    }
    let configs = match sqlx::query("SELECT key,value FROM app_config WHERE company_id=$1")
        .bind(company)
        .fetch_all(&state.db)
        .await
    {
        Ok(rows) => rows
            .into_iter()
            .filter_map(|r| {
                Some((
                    r.try_get::<String, _>("key").ok()?,
                    r.try_get::<Option<String>, _>("value")
                        .ok()?
                        .unwrap_or_default(),
                ))
            })
            .collect::<HashMap<_, _>>(),
        Err(_) => return internal(),
    };
    let mut items = input
        .get("items")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    let mut ncm_codes: Vec<String> = items
        .iter()
        .map(|item| s(item, "ncm_code"))
        .filter(|code| !code.is_empty())
        .collect();
    ncm_codes.sort();
    ncm_codes.dedup();
    let mut ncm_by_code: HashMap<String, NcmRates> = HashMap::new();
    if !ncm_codes.is_empty() {
        if let Ok(rows) = sqlx::query("SELECT ncm_code,ii_rate,ipi_rate,pis_rate,cofins_rate,icms_rate FROM purchase_ncm_tax WHERE company_id=$1 AND ncm_code=ANY($2)")
            .bind(company)
            .bind(&ncm_codes)
            .fetch_all(&state.db)
            .await
        {
            for row in rows {
                let Ok(ncm_code) = row.try_get::<String, _>("ncm_code") else {
                    continue;
                };
                let read_rate = |column: &str| -> Option<f64> {
                    row.try_get::<Option<f64>, _>(column).ok().flatten()
                };
                ncm_by_code.insert(
                    ncm_code,
                    NcmRates {
                        ii: read_rate("ii_rate"),
                        ipi: read_rate("ipi_rate"),
                        pis: read_rate("pis_rate"),
                        cofins: read_rate("cofins_rate"),
                        icms: read_rate("icms_rate"),
                    },
                );
            }
        }
    }
    for item in &mut items {
        let code = s(item, "ncm_code");
        if code.is_empty() {
            continue;
        }
        let Some(rates) = ncm_by_code.get(&code) else {
            continue;
        };
        for (field, value) in [
            ("ii_tax_rate", rates.ii),
            ("ipi_tax_rate", rates.ipi),
            ("pis_tax_rate", rates.pis),
            ("cofins_tax_rate", rates.cofins),
            ("icms_rate", rates.icms),
        ] {
            if n(item, field) == 0.0 {
                if let Some(value) = value {
                    put(item, field, json!(value));
                }
            }
        }
    }
    let operation = input
        .get("operation_params")
        .cloned()
        .unwrap_or_else(|| json!({}));
    Json(calculate(&mut items, &operation, &configs)).into_response()
}

fn internal() -> Response {
    (
        StatusCode::INTERNAL_SERVER_ERROR,
        Json(
            json!({"message":"Erro interno de banco de dados","path":"/api/v1/purchase/simulate"}),
        ),
    )
        .into_response()
}
fn n(v: &Value, k: &str) -> f64 {
    v.get(k).and_then(number).unwrap_or(0.0)
}
fn number(v: &Value) -> Option<f64> {
    match v {
        Value::Number(x) => x.as_f64(),
        Value::String(x) => x.parse().ok(),
        Value::Bool(x) => Some(if *x { 1.0 } else { 0.0 }),
        _ => None,
    }
}
fn s(v: &Value, k: &str) -> String {
    v.get(k)
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_owned()
}
fn put(v: &mut Value, k: &str, x: Value) {
    if let Some(m) = v.as_object_mut() {
        m.insert(k.to_owned(), x);
    }
}
fn val(v: &Value, k: &str, default: f64) -> f64 {
    v.get(k).and_then(number).unwrap_or(default)
}
fn round_excel(v: f64, d: i32) -> f64 {
    let f = 10_f64.powi(d);
    (v * f + 0.5).floor() / f
}
fn round_py(v: f64, d: i32) -> f64 {
    if !v.is_finite() || d < 0 {
        return v;
    }
    if let Some(dec) = rust_decimal::Decimal::from_f64_retain(v) {
        let rounded = dec.round_dp_with_strategy(
            d as u32,
            rust_decimal::RoundingStrategy::MidpointNearestEven,
        );
        if let Ok(out) = rounded.to_string().parse::<f64>() {
            return out;
        }
    }
    let f = 10_f64.powi(d);
    (v * f).round_ties_even() / f
}
fn set_default(v: &mut Value, k: &str, default: Value) {
    if v.get(k).is_none_or(Value::is_null) {
        put(v, k, default);
    }
}
fn rate(c: &HashMap<String, String>, key: &str, default: f64) -> f64 {
    c.get(key)
        .and_then(|x| x.parse::<f64>().ok())
        .map(|x| if x > 1.0 { x / 100.0 } else { x })
        .unwrap_or(default)
}
fn raw(c: &HashMap<String, String>, key: &str, default: f64) -> f64 {
    c.get(key).and_then(|x| x.parse().ok()).unwrap_or(default)
}

#[derive(Clone)]
struct NcmRates {
    ii: Option<f64>,
    ipi: Option<f64>,
    pis: Option<f64>,
    cofins: Option<f64>,
    icms: Option<f64>,
}

#[derive(Clone)]
struct CommissionBand {
    min_price: Option<f64>,
    max_price: Option<f64>,
    percent: Option<f64>,
    fixed_fee: Option<f64>,
    pix_subsidy_percent: Option<f64>,
}

#[derive(Clone)]
struct FreightTableRow {
    min_weight_kg: f64,
    values: Vec<Option<f64>>,
}

#[derive(Clone)]
struct FreightTable {
    tier_min_prices: Vec<f64>,
    weight_rows: Vec<FreightTableRow>,
}

#[derive(Clone)]
struct PreparedChannelRules {
    commission_rules: Vec<CommissionBand>,
    freight_rules: Option<FreightTable>,
}

#[derive(Clone)]
struct Channel {
    key: &'static str,
    name: &'static str,
    commission: f64,
    coupon: f64,
    freight: f64,
    fixed: f64,
    share: f64,
}

fn calculate(items: &mut [Value], op: &Value, cfg: &HashMap<String, String>) -> Value {
    let usd = if n(op, "exchange_rate") > 0.0 {
        n(op, "exchange_rate")
    } else {
        1.0
    };
    let channels = vec![
        Channel {
            key: "shopee",
            name: "Shopee",
            commission: rate(cfg, "marketplace_SHOPEE_commission", 0.14),
            coupon: rate(cfg, "marketplace_SHOPEE_coupon", 0.05),
            freight: rate(cfg, "marketplace_SHOPEE_freight", 0.),
            fixed: raw(
                cfg,
                "marketplace_SHOPEE_fixed_cost",
                raw(cfg, "shopee_fixed_cost", 26.),
            ),
            share: rate(cfg, "marketplace_SHOPEE_share", 0.60),
        },
        Channel {
            key: "mercado_livre",
            name: "Mercado Livre",
            commission: rate(cfg, "marketplace_ML_commission", 0.16),
            coupon: rate(cfg, "marketplace_ML_coupon", 0.),
            freight: rate(cfg, "marketplace_ML_freight", 0.12),
            fixed: raw(cfg, "marketplace_ML_fixed_cost", 0.),
            share: rate(cfg, "marketplace_ML_share", 0.30),
        },
        Channel {
            key: "amazon",
            name: "Amazon",
            commission: rate(cfg, "marketplace_AMAZON_commission", 0.12),
            coupon: rate(cfg, "marketplace_AMAZON_coupon", 0.),
            freight: rate(cfg, "marketplace_AMAZON_freight", 0.14),
            fixed: raw(cfg, "marketplace_AMAZON_fixed_cost", 0.),
            share: rate(cfg, "marketplace_AMAZON_share", 0.05),
        },
        Channel {
            key: "magalu",
            name: "Magalu",
            commission: rate(cfg, "marketplace_MAGALU_commission", 0.13),
            coupon: rate(cfg, "marketplace_MAGALU_coupon", 0.),
            freight: rate(cfg, "marketplace_MAGALU_freight", 0.12),
            fixed: raw(cfg, "marketplace_MAGALU_fixed_cost", 0.),
            share: rate(cfg, "marketplace_MAGALU_share", 0.05),
        },
        Channel {
            key: "site",
            name: "Site",
            commission: rate(cfg, "marketplace_SITE_commission", 0.05),
            coupon: rate(cfg, "marketplace_SITE_coupon", 0.),
            freight: rate(cfg, "marketplace_SITE_freight", 0.),
            fixed: raw(cfg, "marketplace_SITE_fixed_cost", 0.),
            share: rate(cfg, "marketplace_SITE_share", 0.),
        },
        Channel {
            key: "tiktok",
            name: "TikTok",
            commission: rate(cfg, "marketplace_TIKTOK_commission", 0.),
            coupon: rate(cfg, "marketplace_TIKTOK_coupon", 0.),
            freight: rate(cfg, "marketplace_TIKTOK_freight", 0.),
            fixed: raw(cfg, "marketplace_TIKTOK_fixed_cost", 0.),
            share: rate(cfg, "marketplace_TIKTOK_share", 0.),
        },
    ];
    let channel_rules: HashMap<&'static str, PreparedChannelRules> = channels
        .iter()
        .map(|channel| (channel.key, prepare_channel_rules(cfg, channel)))
        .collect();
    let raw_share_sum = channels.iter().map(|x| x.share).sum::<f64>();
    let share_sum = if raw_share_sum == 0.0 { 1.0 } else { raw_share_sum };
    let difal = rate(cfg, "difal_rate", 0.14);
    let icms_sale = rate(cfg, "icms_venda_rate", 0.01);
    let pis = rate(cfg, "pis_cofins_rate", 0.0925);
    let mut global_fob = 0.;
    let mut global_cbm = 0.;
    let mut global_nw = 0.;
    let mut global_payment = 0.;
    let mut product_qty: HashMap<String, (f64, usize)> = HashMap::new();
    for i in items.iter_mut() {
        let qty = n(i, "quantity");
        let input_quantity = qty;
        let qpc = val(i, "quantity_per_carton", 1.);
        let carton_qty = if qpc > 0. { qty / qpc } else { 0. };
        let cbm = if n(i, "carton_length") > 0.
            && n(i, "carton_width") > 0.
            && n(i, "carton_height") > 0.
        {
            n(i, "carton_length") * n(i, "carton_width") * n(i, "carton_height") / 1_000_000.
        } else {
            0.
        };
        let unit_nw = if qpc > 0. && n(i, "carton_net_weight") > 0. {
            n(i, "carton_net_weight") / qpc * 1000.
        } else {
            n(i, "unit_net_weight")
        };
        let unit_gw = if qpc > 0. && n(i, "carton_gross_weight") > 0. {
            n(i, "carton_gross_weight") / qpc * 1000.
        } else {
            n(i, "unit_gross_weight")
        };
        let mut total_qty = qty;
        let mut unit_fob = n(i, "unit_fob");
        let mut total_fob = round_excel(unit_fob * qty, 2);
        let mut total_exw = round_excel(round_excel(unit_fob * 0.3, 2) * qty, 2);
        if s(i, "voltage_mode") == "dual" {
            if let Some(vs) = i.get("variants").and_then(Value::as_array) {
                if !vs.is_empty() {
                    let vq = vs.iter().map(|v| n(v, "quantity")).sum::<f64>();
                    let vf = vs
                        .iter()
                        .map(|v| n(v, "fob_unit_price") * n(v, "quantity"))
                        .sum::<f64>();
                    if vq > 0. {
                        total_qty = vq;
                        unit_fob = vf / vq;
                    }
                    total_fob = vf;
                    total_exw = vs
                        .iter()
                        .map(|v| {
                            round_excel(round_excel(n(v, "fob_unit_price") * 0.3, 2) * n(v, "quantity"), 2)
                        })
                        .sum();
                }
            }
        }
        let total_cbm = cbm * carton_qty;
        let total_nw = if n(i, "carton_net_weight") > 0. {
            n(i, "carton_net_weight") * carton_qty
        } else {
            unit_nw / 1000. * input_quantity
        };
        let total_gw = if n(i, "carton_gross_weight") > 0. {
            n(i, "carton_gross_weight") * carton_qty
        } else {
            0.
        };
        put(i, "quantity", json!(total_qty));
        put(i, "unit_fob", json!(unit_fob));
        let payment = total_fob * usd;
        global_fob += total_fob;
        global_cbm += total_cbm;
        global_nw += total_nw;
        global_payment += payment;
        let key = s(i, "product_name").trim().to_lowercase();
        let entry = product_qty.entry(key).or_default();
        entry.0 += total_qty;
        entry.1 += 1;
        let fob_30 = round_excel(total_fob * 0.3, 2);
        for (k, v) in [
            ("carton_quantity", carton_qty),
            ("carton_cbm", cbm),
            ("total_cbm", total_cbm),
            ("unit_net_weight", unit_nw),
            ("unit_gross_weight", unit_gw),
            ("total_net_weight", total_nw),
            ("total_gross_weight", total_gw),
            ("total_fob", total_fob),
            ("unit_exw", round_excel(unit_fob * 0.3, 2)),
            ("total_exw", total_exw),
            ("fob_30_percent", fob_30),
            ("fob_70_percent", total_fob - fob_30),
            ("total_payment", payment),
            ("payment_exw", total_exw * usd),
            ("payment_est", payment),
            ("payment_100_usd", 0.),
        ] {
            put(i, k, json!(v));
        }
        put(
            i,
            "variants",
            i.get("variants")
                .filter(|x| x.is_array())
                .cloned()
                .unwrap_or(json!([])),
        );
    }
    let unique = product_qty.len().max(1) as f64;
    let total_freight = n(op, "freight_value") * usd;
    let insurance = n(op, "insurance_value") * usd;
    let mut thc = n(op, "thc_value");
    let mut sis = n(op, "siscomex_value");
    if sis == 0. {
        sis = if unique <= 1. {
            214.5
        } else if unique == 2. {
            246.
        } else {
            246. + (unique - 2.) * 31.5
        };
    }
    let marine = if n(op, "merchant_marine_tax") != 0. {
        n(op, "merchant_marine_tax")
    } else {
        (total_freight + insurance) * 0.08
    };
    let mut handling = n(op, "freight_agent_fee")
        + marine
        + n(op, "storage_fee")
        + sis
        + n(op, "customs_broker_fee")
        + n(op, "li_licensing_fee")
        + n(op, "national_transport_cost");
    if let Some(costs) = op.get("custom_costs").and_then(Value::as_array) {
        let standard = ["exchange_rate","freight_value","insurance_value","thc_value","freight_agent_fee","merchant_marine_tax","storage_fee","siscomex_value","customs_broker_fee","li_licensing_fee","other_customs_expenses","lisa_reception_fee","icms_fixed_cost","inspection_fee","advisory_fee","national_transport_cost"];
        for cost in costs {
            if cost.get("id").and_then(Value::as_str).is_some_and(|id|standard.contains(&id)) { continue; }
            let value = n(cost, "value");
            let brl = if s(cost, "currency") == "USD" { value * usd } else { value };
            let category = s(cost, "category");
            let cat = if category.is_empty() { "nacionalizacao" } else { category.as_str() };
            match cat {
                "nacionalizacao" => handling += brl,
                "origem" => thc += brl,
                _ => (),
            }
        }
    }
    let op_extra = n(op, "extra_cost") + n(op, "lisa_reception_fee");
    let op_icms = n(op, "icms_fixed_cost") / 100.;
    let mut rows = Vec::new();
    let mut enter_sum = 0.;
    for i in items.iter_mut() {
        let qty = n(i, "quantity");
        let key = s(i, "product_name").trim().to_lowercase();
        let (tot_qty, prod_count) = product_qty.get(&key).copied().unwrap_or((0., 1));
        let share = if tot_qty > 0. {
            qty / tot_qty
        } else {
            1.0 / (prod_count.max(1) as f64)
        };
        let cbm_ratio = if global_cbm > 0. {
            n(i, "total_cbm") / global_cbm
        } else {
            0.
        };
        let nw_ratio = if global_nw > 0. {
            n(i, "total_net_weight") / global_nw
        } else {
            0.
        };
        let freight = total_freight * cbm_ratio;
        let freight_di = total_freight * nw_ratio;
        let insurance_item = insurance / unique * share;
        let insurance_di = insurance * nw_ratio;
        let customs = n(i, "payment_exw") + freight_di + insurance_di;
        let ii = customs * n(i, "ii_tax_rate");
        let ipi = (customs + ii) * n(i, "ipi_tax_rate");
        let pisv = customs * n(i, "pis_tax_rate");
        let cof = customs * n(i, "cofins_tax_rate");
        // In Python math_helpers.py, op is always present in /simulate so total_siscomex_brl == 0.0
        // and Siscomex is allocated solely via total_handling_fees (handling_cost).
        let sis_item = 0.0;
        let taxes = ii + ipi + pisv + cof + sis_item;
        let handling_item = handling * nw_ratio;
        let enter = taxes + handling_item + customs;
        enter_sum += enter;
        for (k, v) in [
            ("freight_cost", freight),
            ("freight_di", freight_di),
            ("insurance_cost", insurance_item),
            ("insurance_di", insurance_di),
            ("customs_value", customs),
            ("ii_value", ii),
            ("ipi_value", ipi),
            ("pis_value", pisv),
            ("cofins_value", cof),
            ("siscomex_value", sis_item),
            ("di_taxes_value", taxes),
            ("handling_cost", handling_item),
            ("enter_invoice", enter),
        ] {
            put(i, k, json!(v));
        }
        rows.push((
            freight,
            insurance_item,
            enter,
            customs,
            ipi,
            ii,
            pisv,
            cof,
            taxes,
            handling_item,
            nw_ratio,
            cbm_ratio,
            share,
        ));
    }
    let mut total_import = 0.;
    let mut final_cost = 0.;
    let mut total_cbm = 0.;
    let mut total_freight_out = 0.;
    let mut total_insurance_out = 0.;
    let mut total_tax_out = 0.;
    let mut total_payment = 0.;
    for (idx, i) in items.iter_mut().enumerate() {
        let (
            freight,
            insurance_item,
            enter,
            _customs,
            ipi,
            _ii,
            pisv,
            cof,
            taxes,
            handling_item,
            nw_ratio,
            cbm_ratio,
            _share,
        ) = rows[idx];
        let qty = n(i, "quantity");
        let payment = n(i, "total_payment");
        let enter_pct = if enter_sum > 0. {
            enter / enter_sum
        } else {
            0.
        };
        let payment_pct = if global_payment > 0. {
            payment / global_payment
        } else {
            0.
        };
        let icms_rate = if op_icms > 0. {
            op_icms
        } else {
            n(i, "icms_rate")
        };
        let products = if icms_rate > 0. && icms_rate < 1. {
            enter / (1. - icms_rate)
        } else {
            enter
        };
        let icms_value = if icms_rate > 0. && icms_rate < 1. {
            products * icms_rate
        } else {
            0.
        };
        let thc_item = thc * nw_ratio;
        let coaching = n(op, "advisory_fee") / unique * rows[idx].12;
        let total_cost = payment
            + taxes
            + handling_item
            + icms_value
            + freight
            + thc_item
            + insurance_item
            + coaching;
        let real = total_cost + op_extra * enter_pct;
        let definitive = n(op, "definitive_total");
        let final_total = if definitive > 0. {
            definitive * enter_pct
        } else {
            real
        };
        let unit = if qty > 0. { final_total / qty } else { 0. };
        let sale = if s(i, "voltage_mode") == "dual" {
            i.get("variants")
                .and_then(Value::as_array)
                .filter(|x| !x.is_empty())
                .map(|vs| {
                    let q = vs.iter().map(|v| n(v, "quantity")).sum::<f64>();
                    if q > 0. {
                        round_py(
                            vs.iter()
                                .map(|v| n(v, "quantity") * n(v, "selling_price"))
                                .sum::<f64>()
                                / q,
                            2,
                        )
                    } else {
                        n(i, "sale_price")
                    }
                })
                .unwrap_or(n(i, "sale_price"))
        } else {
            n(i, "sale_price")
        };
        put(i, "sale_price", json!(sale));
        let unit_gw = n(i, "unit_gross_weight");
        let billed_weight = if unit_gw > 0. {
            let physical = unit_gw / 1000.0;
            if n(i, "quantity_per_carton") as i64 == 1
                && n(i, "carton_length") > 0.
                && n(i, "carton_width") > 0.
                && n(i, "carton_height") > 0.
            {
                let cubic =
                    n(i, "carton_length") * n(i, "carton_width") * n(i, "carton_height") / 6000.0;
                Some(if cubic >= 5. {
                    round_py(physical.max(cubic), 4)
                } else {
                    physical
                })
            } else {
                Some(physical)
            }
        } else {
            None
        };
        let ml_rules = channel_rules
            .get("mercado_livre")
            .expect("mercado_livre channel rules prepared");
        let (ml_rule_freight, _) = channel_freight(ml_rules, sale, billed_weight);
        let shipping = if let Some(rule_freight) = ml_rule_freight {
            rule_freight
        } else if sale > 79. {
            if unit_gw < 501. { 26.95 } else if unit_gw < 1001. { 29.95 } else if unit_gw < 2001. { 34.95 } else if unit_gw < 5001. { 42.45 } else if unit_gw < 9001. { 55.45 } else { 79.95 }
        } else { 0. };
        let our_price = if n(i, "our_price") == 0. {
            let mround = round_py((sale - shipping) * 0.9 / 5.0, 0) * 5.0;
            round_py(mround - 0.1, 2).max(0.)
        } else {
            n(i, "our_price")
        };
        put(i, "our_price", json!(our_price));
        let difal_cost = sale * difal;
        let icms_sale_cost = sale * icms_sale;
        let pis_sale = (sale - difal_cost - icms_sale_cost) * pis;
        let ipi_acre = if n(i, "ipi_acre_cost") != 0. {
            n(i, "ipi_acre_cost")
        } else if qty > 0. {
            ipi / qty
        } else {
            0.
        };
        let icms_acre = if qty > 0. { icms_value / qty } else { 0. };
        let pis_acre = if qty > 0. { (pisv + cof) / qty } else { 0. };
        let inland = if n(i, "inland_freight_cost") > 0. {
            n(i, "inland_freight_cost")
        } else {
            (sale * 0.06) * 0.0925
        };
        let mut metrics = Map::new();
        let mut sums = [0.; 4];
        let mut rate_sums = [0.; 3];
        for ch in &channels {
            let rules = channel_rules
                .get(ch.key)
                .expect("channel rules prepared for every channel");
            let (comm_rate, fixed, coupon_rate) = commission_rule(rules, ch, sale);
            let comm = round_py(sale * comm_rate, 2);
            let coupon = round_py(sale * coupon_rate, 2);
            let (freight_amount, freight_rate) = channel_freight(rules, sale, billed_weight);
            let c_freight = freight_amount.unwrap_or_else(|| round_py(sale * ch.freight, 2));
            let f_rate = freight_rate.unwrap_or(ch.freight);
            let fixed_rounded = round_py(fixed, 2);
            let comm_rate_rounded = round_py(comm_rate, 4);
            let coupon_rate_rounded = round_py(coupon_rate, 4);
            let freight_rate_rounded = round_py(f_rate, 4);
            let total = comm + coupon + c_freight + fixed;
            let sales_taxes = difal_cost + icms_sale_cost + pis_sale + total;
            let unit_final = unit + sales_taxes;
            let mc = sale - unit_final;
            let mc_pct = if sale > 0. { mc / sale } else { 0. };
            let net = mc + icms_acre + pis_acre + ipi_acre + comm * 0.0925 + inland;
            let net_pct = if sale > 0. { net / sale } else { 0. };
            let no_difal = net + difal_cost;
            metrics.insert(
                ch.key.to_owned(),
                json!({
                    "channel_key": ch.key,
                    "channel_name": ch.name,
                    "commission_rate": comm_rate_rounded,
                    "coupon_rate": coupon_rate_rounded,
                    "freight_rate": freight_rate_rounded,
                    "fixed_cost": fixed_rounded,
                    "share": ch.share,
                    "commission_cost": comm,
                    "coupon_cost": coupon,
                    "freight_cost": round_py(c_freight, 2),
                    "total_channel_cost": round_py(total, 2),
                    "sales_taxes_unit": round_py(sales_taxes, 2),
                    "unit_final_cost": round_py(unit_final, 2),
                    "markup": round_py(if unit_final > 0. { sale / unit_final } else { 0. }, 4),
                    "margin_contribution": round_py(mc, 2),
                    "margin_contribution_percent": round_py(mc_pct, 4),
                    "margin_net": round_py(net, 2),
                    "margin_net_percent": round_py(net_pct, 4),
                    "margin_no_difal": round_py(no_difal, 2),
                    "margin_no_difal_percent": round_py(if sale > 0. { no_difal / sale } else { 0. }, 4),
                }),
            );
            let w = ch.share / share_sum;
            sums[0] += comm * w;
            sums[1] += coupon * w;
            sums[2] += round_py(c_freight, 2) * w;
            sums[3] += fixed_rounded * w;
            rate_sums[0] += comm_rate_rounded * w;
            rate_sums[1] += coupon_rate_rounded * w;
            rate_sums[2] += freight_rate_rounded * w;
        }
        let mkt = sums.iter().sum::<f64>();
        let sales_taxes = difal_cost + icms_sale_cost + pis_sale + mkt;
        let unit_final = unit + sales_taxes;
        let mc = sale - unit_final;
        let net = mc + icms_acre + pis_acre + ipi_acre + sums[0] * 0.0925 + inland;
        let no_difal = net + difal_cost;
        metrics.insert(
            "ponderado".into(),
            json!({
                "channel_key": "ponderado",
                "channel_name": "Mix Ponderado",
                "commission_rate": round_py(rate_sums[0], 4),
                "coupon_rate": round_py(rate_sums[1], 4),
                "freight_rate": round_py(rate_sums[2], 4),
                "fixed_cost": round_py(sums[3], 2),
                "share": 1.0,
                "commission_cost": round_py(sums[0], 2),
                "coupon_cost": round_py(sums[1], 2),
                "freight_cost": round_py(sums[2], 2),
                "total_channel_cost": round_py(mkt, 2),
                "sales_taxes_unit": round_py(sales_taxes, 2),
                "unit_final_cost": round_py(unit_final, 2),
                "markup": round_py(if unit_final > 0. { sale / unit_final } else { 0. }, 4),
                "margin_contribution": round_py(mc, 2),
                "margin_contribution_percent": round_py(if sale > 0. { mc / sale } else { 0. }, 4),
                "margin_net": round_py(net, 2),
                "margin_net_percent": round_py(if sale > 0. { net / sale } else { 0. }, 4),
                "margin_no_difal": round_py(no_difal, 2),
                "margin_no_difal_percent": round_py(if sale > 0. { no_difal / sale } else { 0. }, 4),
            }),
        );
        let shopee = metrics.get("shopee").cloned().unwrap_or(json!({}));
        put(i, "channel_metrics", Value::Object(metrics));
        for (k, v) in [
            ("cbm_percent", cbm_ratio),
            ("enter_invoice_percent", enter_pct),
            ("payment_percent", payment_pct),
            ("net_weight_percent", nw_ratio),
            ("extra_cost", op_extra * enter_pct),
            ("total_extra_cost", op_extra * enter_pct),
            ("products_value_brl", products),
            ("icms_value", icms_value),
            ("thc_cost", thc_item),
            ("coaching_cost", coaching),
            ("total_import_cost", total_cost),
            ("real_total_import_cost", real),
            ("final_total_cost", final_total),
            ("unit_import_cost", unit),
            ("unit_final_cost", round_py(unit_final, 2)),
            ("difal_venda_cost", difal_cost),
            ("difal_cost", difal_cost),
            ("icms_venda_cost", icms_sale_cost),
            ("pis_cofins_venda_cost", pis_sale),
            ("icms_acre_cost", icms_acre),
            ("pis_cofins_acre_cost", pis_acre),
            ("ipi_acre_cost", ipi_acre),
            ("inland_freight_cost", inland),
            ("shopee_cost", n(&shopee, "commission_cost")),
            ("shopee_coupon_cost", n(&shopee, "coupon_cost")),
            ("shopee_fixed_cost", n(&shopee, "fixed_cost")),
            ("other_sales_cost", n(&shopee, "fixed_cost")),
            (
                "pis_cofins_shopee_cost",
                n(&shopee, "commission_cost") * 0.0925,
            ),
            (
                "markup",
                round_py(
                    if unit_final > 0. {
                        sale / unit_final
                    } else {
                        0.
                    },
                    4,
                ),
            ),
            ("margin_contribution", round_py(mc, 2)),
            (
                "margin_contribution_percent",
                round_py(if sale > 0. { mc / sale } else { 0. }, 4),
            ),
            ("margin_net", round_py(net, 2)),
            (
                "margin_net_percent",
                round_py(if sale > 0. { net / sale } else { 0. }, 4),
            ),
            ("margin_no_difal", round_py(no_difal, 2)),
            (
                "margin_no_difal_percent",
                round_py(if sale > 0. { no_difal / sale } else { 0. }, 4),
            ),
        ] {
            put(i, k, json!(v));
        }
        let cbm_base_to_use = if n(op, "cbm_base") > 0. {
            n(op, "cbm_base")
        } else {
            global_cbm
        };
        let cbm_ratio_base = if cbm_base_to_use > 0. {
            n(i, "total_cbm") / cbm_base_to_use
        } else {
            0.
        };
        let cv_cbm = n(i, "payment_exw") + cbm_ratio * total_freight + cbm_ratio * insurance;
        let ii_cbm = n(i, "ii_tax_rate") * cv_cbm;
        let ipi_cbm = n(i, "ipi_tax_rate") * (cv_cbm + ii_cbm);
        let pis_cbm = n(i, "pis_tax_rate") * cv_cbm;
        let cof_cbm = n(i, "cofins_tax_rate") * cv_cbm;
        let enter_cbm = cv_cbm
            + ii_cbm
            + ipi_cbm
            + pis_cbm
            + cof_cbm
            + n(i, "siscomex_value")
            + cbm_ratio * handling
            + cbm_ratio * thc;
        let icms_cbm = if icms_rate > 0. && icms_rate < 1. {
            enter_cbm / (1. - icms_rate) * icms_rate
        } else {
            0.
        };
        let recuperacao_cbm = if qty > 0. {
            (icms_cbm + pis_cbm + cof_cbm) / qty + ipi_acre
        } else {
            0.
        };
        let fob_cbm = n(i, "unit_fob") * qty * usd;
        let cv_cbm_base =
            fob_cbm + cbm_ratio_base * total_freight + cbm_ratio_base * insurance;
        let ii_cbm_base = n(i, "ii_tax_rate") * cv_cbm_base;
        let ipi_cbm_base = n(i, "ipi_tax_rate") * (cv_cbm_base + ii_cbm_base);
        let pis_cbm_base = n(i, "pis_tax_rate") * cv_cbm_base;
        let cof_cbm_base = n(i, "cofins_tax_rate") * cv_cbm_base;
        let enter_cbm_base = cv_cbm_base
            + ii_cbm_base
            + ipi_cbm_base
            + pis_cbm_base
            + cof_cbm_base
            + cbm_ratio_base * handling;
        let icms_cbm_base = if icms_rate > 0. && icms_rate < 1. {
            enter_cbm_base / (1. - icms_rate) * icms_rate
        } else {
            0.
        };
        let cost_cbm_base = fob_cbm
            + cbm_ratio_base * total_freight
            + cbm_ratio_base * insurance
            + cbm_ratio_base * thc
            + cbm_ratio_base * handling
            + cbm_ratio_base * op_extra
            + n(op, "advisory_fee") * cbm_ratio_base
            + ii_cbm_base
            + ipi_cbm_base
            + pis_cbm_base
            + cof_cbm_base
            + icms_cbm_base;
        let recup_unit_cbm = if qty > 0. {
            (icms_cbm_base + pis_cbm_base + cof_cbm_base + ipi_cbm_base) / qty
        } else {
            0.
        };
        let unit_cbm_raw = if qty > 0. { cost_cbm_base / qty } else { 0. };
        let unit_cbm_out = if definitive > 0. {
            if qty > 0. {
                cbm_ratio_base * definitive / qty
            } else {
                0.
            }
        } else {
            unit_cbm_raw
        };
        let mcb = if sale > 0. {
            (sale - (unit_cbm_raw + sales_taxes) + recup_unit_cbm + sums[0] * 0.0925 + inland)
                / sale
        } else {
            0.
        };
        if let Some(metrics_map) = i.get_mut("channel_metrics").and_then(Value::as_object_mut) {
            for (key, metric) in metrics_map.iter_mut() {
                if key == "ponderado" {
                    put(
                        metric,
                        "mc_cbm_sem_difal_percent",
                        json!(round_py(if sale > 0. { mcb + difal_cost / sale } else { 0. }, 4)),
                    );
                    continue;
                }
                let c_st = n(metric, "sales_taxes_unit");
                let c_comm = n(metric, "commission_cost");
                let cbm_margin = if sale > 0. {
                    (sale - (unit_cbm_raw + c_st) + recup_unit_cbm + c_comm * 0.0925 + inland)
                        / sale
                        + difal_cost / sale
                } else {
                    0.
                };
                put(metric, "mc_cbm_sem_difal_percent", json!(round_py(cbm_margin, 4)));
            }
        }
        put(i, "mc_cbm_com_difal_percent", json!(mcb));
        put(
            i,
            "mc_cbm_sem_difal_percent",
            json!(if sale > 0. {
                mcb + difal_cost / sale
            } else {
                0.
            }),
        );
        put(i, "mc_sem_prejuizo_percent", json!(0.));
        put(i, "enter_invoice_cbm_percent", json!(cbm_ratio_base));
        put(i, "unit_import_cost_cbm", json!(unit_cbm_out));
        put(
            i,
            "recup_impostos_cbm",
            json!(if qty > 0. {
                recuperacao_cbm
            } else {
                0.
            }),
        );
        // Python's response model requires persisted variant identifiers even
        // though a simulation variant has no database row. Use the parent item
        // id as its local association and a zero id to make the transient state
        // explicit. The Python handler currently raises Pydantic ValidationError
        // for this exact case (missing variants.0.id and variants.0.item_id).
        let source_variants = i
            .get("variants")
            .and_then(Value::as_array)
            .cloned()
            .unwrap_or_default();
        let item_id = i
            .get("id")
            .filter(|v| !v.is_null())
            .cloned()
            .unwrap_or(json!(0));
        let non_fob_total = final_total - n(i, "total_fob") * usd;
        let variant_non_fob = if qty > 0. { non_fob_total / qty } else { 0. };
        let mut response_variants = Vec::new();
        for mut variant in source_variants {
            let vfob = if n(&variant, "fob_unit_price") > 0. {
                n(&variant, "fob_unit_price")
            } else {
                n(i, "unit_fob")
            };
            let vprice = if n(&variant, "selling_price") > 0. {
                n(&variant, "selling_price")
            } else {
                sale
            };
            let vqty = if n(&variant, "quantity") > 0. {
                n(&variant, "quantity")
            } else {
                qty
            };
            let vimport = vfob * usd + variant_non_fob;
            let vdifal = vprice * difal;
            let vicms_sale = vprice * icms_sale;
            let vpis_sale = (vprice - vdifal - vicms_sale) * pis;
            let v_inland = if n(&variant, "inland_freight_cost") > 0. {
                n(&variant, "inland_freight_cost")
            } else {
                (vprice * 0.06) * 0.0925
            };
            let v_ipi_acre = if n(&variant, "ipi_acre_cost") != 0. {
                n(&variant, "ipi_acre_cost")
            } else if qty > 0. {
                ipi / qty
            } else {
                0.
            };
            let mut vweighted = [0.0; 4];
            for channel in &channels {
                let rules = channel_rules
                    .get(channel.key)
                    .expect("channel rules prepared for every channel");
                let (commission, fixed, coupon) = commission_rule(rules, channel, vprice);
                vweighted[0] += round_py(vprice * commission, 2) * channel.share / share_sum;
                vweighted[1] += round_py(vprice * coupon, 2) * channel.share / share_sum;
                let (amount, _) = channel_freight(rules, vprice, billed_weight);
                vweighted[2] += amount.unwrap_or_else(|| round_py(vprice * channel.freight, 2))
                    * channel.share
                    / share_sum;
                vweighted[3] += fixed * channel.share / share_sum;
            }
            let vunit_final =
                vimport + vdifal + vicms_sale + vpis_sale + vweighted.iter().sum::<f64>();
            let vmc = vprice - vunit_final;
            let vnet = vmc + icms_acre + pis_acre + vweighted[0] * 0.0925 + v_inland + v_ipi_acre;
            let vno_difal = vnet + vdifal;
            for (key, value) in [
                ("id", json!(0)),
                ("item_id", item_id.clone()),
                ("unit_import_cost", json!(vimport)),
                ("unit_final_cost", json!(vunit_final)),
                ("margin_contribution", json!(vmc)),
                (
                    "margin_contribution_percent",
                    json!(if vprice > 0. { vmc / vprice } else { 0. }),
                ),
                ("margin_net", json!(vnet)),
                (
                    "margin_net_percent",
                    json!(if vprice > 0. { vnet / vprice } else { 0. }),
                ),
                ("margin_no_difal", json!(vno_difal)),
                (
                    "margin_no_difal_percent",
                    json!(if vprice > 0. { vno_difal / vprice } else { 0. }),
                ),
            ] {
                put(&mut variant, key, value);
            }
            put(&mut variant, "quantity", json!(vqty));
            put(&mut variant, "fob_unit_price", json!(vfob));
            put(&mut variant, "selling_price", json!(vprice));
            set_default(&mut variant, "sku", Value::Null);
            response_variants.push(variant);
        }
        put(i, "variants", json!(response_variants));
        // Pydantic returns a full PurchaseItemResponse. Missing computed fields use the model defaults.
        let defaults = [
            "total_exw",
            "total_fob",
            "fob_30_percent",
            "fob_70_percent",
            "total_payment",
            "payment_percent",
            "payment_exw",
            "payment_est",
            "payment_100_usd",
            "carton_quantity",
            "carton_cbm",
            "total_cbm",
            "cbm_percent",
            "unit_net_weight",
            "unit_gross_weight",
            "total_net_weight",
            "total_gross_weight",
            "net_weight_percent",
            "freight_cost",
            "freight_di",
            "thc_cost",
            "insurance_cost",
            "insurance_di",
            "customs_value",
            "customs_value_percent",
            "ii_value",
            "ipi_value",
            "pis_value",
            "cofins_value",
            "siscomex_value",
            "di_taxes_value",
            "icms_value",
            "products_value_brl",
            "handling_cost",
            "enter_invoice",
            "enter_invoice_percent",
            "total_extra_cost",
            "real_total_import_cost",
            "total_import_cost",
            "unit_import_cost",
            "final_total_cost",
            "unit_final_cost",
            "markup",
            "margin_contribution",
            "margin_contribution_percent",
            "margin_net",
            "margin_net_percent",
            "margin_no_difal",
            "margin_no_difal_percent",
            "enter_invoice_cbm_percent",
            "unit_import_cost_cbm",
            "recup_impostos_cbm",
            "mc_cbm_com_difal_percent",
            "mc_cbm_sem_difal_percent",
            "mc_sem_prejuizo_percent",
            "pis_cofins_shopee_cost",
            "inland_freight_cost",
        ];
        for k in defaults {
            set_default(i, k, json!(0.));
        }
        set_default(i, "id", json!(0));
        put(i, "order_id", json!(0));
        put(i, "operation_id", Value::Null);
        set_default(i, "quantity_per_carton", json!(1));
        set_default(i, "voltage_mode", json!("single"));
        for key in ["product_code","product_sku","photo_url","description","supplier","exporter","mold_supplier","voltage","sku_127v","sku_220v","sku_bivolt","ml_link_1","ml_link_2","ml_link_3","spare_parts_json"] {
            set_default(i, key, Value::Null);
        }
        for key in ["carton_length","carton_width","carton_height","carton_net_weight","carton_gross_weight","ii_tax_rate","ipi_tax_rate","pis_tax_rate","cofins_tax_rate","icms_rate","unit_exw","inland_cost","fca_cost","coaching_cost","market_price_comp","difal_venda_cost","icms_venda_cost","pis_cofins_venda_cost","shopee_cost","shopee_fixed_cost","shopee_coupon_cost","other_sales_cost","icms_acre_cost","ipi_acre_cost","pis_cofins_acre_cost","difal_cost"] {
            set_default(i, key, json!(0.));
        }
        set_default(i, "is_catalog_deleted", json!(false));
        set_default(i, "is_spare_part", json!(false));
        set_default(i, "channel_metrics", Value::Null);
        total_import += total_cost;
        final_cost += final_total;
        total_cbm += n(i, "total_cbm");
        total_freight_out += freight;
        total_insurance_out += insurance_item;
        total_tax_out += taxes;
        total_payment += payment;
    }
    json!({"items":items,"total_fob":global_fob,"total_cbm":total_cbm,"total_import_cost":total_import,"final_total_cost":final_cost,"total_payment":total_payment,"total_freight":total_freight_out,"total_insurance":total_insurance_out,"total_taxes":total_tax_out})
}

fn canonical_channel_alias(raw: &str) -> &str {
    match raw {
        "shopee" => "shopee",
        "ml" | "mercado_livre" | "mercadolivre" => "mercado_livre",
        "amazon" => "amazon",
        "magalu" => "magalu",
        "site" | "tray" => "site",
        "tiktok" => "tiktok",
        other => other,
    }
}

fn find_channel_config<'a>(
    cfg: &'a HashMap<String, String>,
    canonical_key: &str,
    suffix: &str,
) -> Option<&'a str> {
    let mut best: Option<&'a str> = None;
    for (k, v) in cfg {
        if v.is_empty() {
            continue;
        }
        if let Some(rest) = k.strip_prefix("marketplace_").and_then(|s| s.strip_suffix(suffix)) {
            let lower = rest.to_ascii_lowercase();
            if canonical_channel_alias(&lower) == canonical_key {
                // Prefer exact canonical or ML/SHOPEE short prefix when multiple exist
                if rest == "ML" || rest == "SHOPEE" || rest == "AMAZON" || rest == "MAGALU" || rest == "SITE" || rest == "TIKTOK" {
                    return Some(v.as_str());
                }
                best = Some(v.as_str());
            }
        }
    }
    best
}

fn prepare_channel_rules(
    cfg: &HashMap<String, String>,
    channel: &Channel,
) -> PreparedChannelRules {
    let commission_rules =
        parse_commission_bands(find_channel_config(cfg, channel.key, "_commission_rules"));
    let channel_lower = channel.key.to_ascii_lowercase();
    let canonical = canonical_channel_alias(&channel_lower);
    let freight_rules =
        parse_freight_table(find_channel_config(cfg, canonical, "_freight_rules"));
    PreparedChannelRules {
        commission_rules,
        freight_rules,
    }
}

fn parse_commission_bands(text: Option<&str>) -> Vec<CommissionBand> {
    let Some(text) = text else {
        return Vec::new();
    };
    let Ok(parsed) = serde_json::from_str::<Value>(text) else {
        return Vec::new();
    };
    let Some(rules) = parsed.as_array() else {
        return Vec::new();
    };
    rules
        .iter()
        .map(|rule| CommissionBand {
            min_price: rule.get("minPrice").and_then(number),
            max_price: rule.get("maxPrice").and_then(number),
            percent: rule.get("percent").and_then(number).map(|x| x / 100.0),
            fixed_fee: rule.get("fixedFee").and_then(number),
            pix_subsidy_percent: rule
                .get("pixSubsidyPercent")
                .and_then(number)
                .map(|x| x / 100.0),
        })
        .collect()
}

fn parse_freight_table(text: Option<&str>) -> Option<FreightTable> {
    let text = text?;
    let parsed = serde_json::from_str::<Value>(text).ok()?;
    let price_tiers = parsed.get("priceTiers").and_then(Value::as_array)?;
    let weight_rows = parsed.get("weightRows").and_then(Value::as_array)?;
    if price_tiers.is_empty() || weight_rows.is_empty() {
        return None;
    }
    let mut tier_min_prices: Vec<f64> =
        price_tiers.iter().map(|tier| n(tier, "minPrice")).collect();
    tier_min_prices.sort_by(|a, b| a.total_cmp(b));
    let mut parsed_rows: Vec<FreightTableRow> = weight_rows
        .iter()
        .map(|row| FreightTableRow {
            min_weight_kg: n(row, "minWeightKg"),
            values: row
                .get("values")
                .and_then(Value::as_array)
                .map(|values| values.iter().map(number).collect())
                .unwrap_or_default(),
        })
        .collect();
    parsed_rows.sort_by(|a, b| a.min_weight_kg.total_cmp(&b.min_weight_kg));
    Some(FreightTable {
        tier_min_prices,
        weight_rows: parsed_rows,
    })
}

fn commission_rule(rules: &PreparedChannelRules, ch: &Channel, price: f64) -> (f64, f64, f64) {
    if price <= 0.0 {
        return (ch.commission, ch.fixed, ch.coupon);
    }
    for band in &rules.commission_rules {
        if band
            .min_price
            .map(|x| price >= x - 1e-5)
            .unwrap_or(true)
            && band
                .max_price
                .map(|x| price <= x + 1e-5)
                .unwrap_or(true)
        {
            return (
                band.percent.unwrap_or(ch.commission),
                band.fixed_fee.unwrap_or(ch.fixed),
                band.pix_subsidy_percent.unwrap_or(ch.coupon),
            );
        }
    }
    (ch.commission, ch.fixed, ch.coupon)
}

fn channel_freight(
    rules: &PreparedChannelRules,
    price: f64,
    weight: Option<f64>,
) -> (Option<f64>, Option<f64>) {
    if price <= 0. {
        return (None, None);
    }
    let Some(table) = &rules.freight_rules else {
        return (None, None);
    };
    let Some(weight) = weight.filter(|w| *w > 0.) else {
        return (None, None);
    };
    let first = table.tier_min_prices[0];
    if price < first {
        return (Some(0.), Some(0.));
    }
    let mut tier_idx = 0usize;
    for (idx, &min_price) in table.tier_min_prices.iter().enumerate() {
        if price >= min_price {
            tier_idx = idx;
        } else {
            break;
        }
    }
    let mut matched_row = &table.weight_rows[0];
    for row in &table.weight_rows {
        if weight >= row.min_weight_kg {
            matched_row = row;
        } else {
            break;
        }
    }
    let Some(Some(amount)) = matched_row.values.get(tier_idx) else {
        return (None, None);
    };
    let rounded = round_py(*amount, 2);
    (Some(rounded), Some(rounded / price))
}
