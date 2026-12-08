use axum::{
    extract::{RawQuery, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Json, Router,
};
use rust_decimal::{prelude::ToPrimitive, Decimal, RoundingStrategy};
use serde_json::{json, Value};
use sqlx::Row;
use std::{
    collections::{BTreeMap, HashMap},
    str::FromStr,
    sync::Arc,
};

use crate::{authorized_company_for_bot_query, AppState};

type ApiResult = Result<Response, Response>;

const MAX_AMOUNT: f64 = 1_000_000_000.0;
const ALLOWED_MARKETPLACES: [&str; 7] = [
    "GERAL", "ML", "SHOPEE", "AMAZON", "MAGALU", "SITE", "TIKTOK",
];
const DEFAULT_MARKETPLACE_COMMISSION_PERCENT: [(&str, f64); 6] = [
    ("ML", 16.0),
    ("SHOPEE", 18.0),
    ("AMAZON", 13.0),
    ("MAGALU", 13.0),
    ("SITE", 5.0),
    ("TIKTOK", 10.0),
];

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new().route(
        "/api/v1/bot-query/sales/margin/simulation",
        get(simulate_margin),
    )
}

#[derive(Debug, Clone)]
struct MarginScenario {
    marketplace: String,
    volume: i64,
    sku: Option<String>,
    unit_cost: Option<f64>,
    unit_price: Option<f64>,
    target_margin_percent: Option<f64>,
    tax_credit_per_unit: Option<f64>,
    freight_per_unit: Option<f64>,
    ads_cost: f64,
    other_costs: f64,
}

#[derive(Debug, Clone)]
enum ConfigVal {
    Num(f64),
    Text(String),
}

struct FinancialConfigs {
    order: Vec<String>,
    map: HashMap<String, ConfigVal>,
}

impl FinancialConfigs {
    fn new() -> Self {
        Self {
            order: Vec::new(),
            map: HashMap::new(),
        }
    }

    fn set(&mut self, key: String, val: ConfigVal) {
        if !self.map.contains_key(&key) {
            self.order.push(key.clone());
        }
        self.map.insert(key, val);
    }

    fn set_default_num(&mut self, key: &str, val: f64) {
        self.set(key.to_owned(), ConfigVal::Num(val));
    }

    fn contains(&self, key: &str) -> bool {
        self.map.contains_key(key)
    }

    fn get(&self, key: &str) -> Option<&ConfigVal> {
        self.map.get(key)
    }

    fn text(&self, key: &str) -> Option<&str> {
        match self.map.get(key)? {
            ConfigVal::Text(s) => Some(s.as_str()),
            ConfigVal::Num(_) => None,
        }
    }

    fn float(&self, key: &str) -> Result<Option<f64>, Response> {
        match self.map.get(key) {
            None => Ok(None),
            Some(ConfigVal::Num(v)) => Ok(Some(*v)),
            Some(ConfigVal::Text(_)) => Err(fail(
                StatusCode::BAD_REQUEST,
                "As premissas financeiras geraram valores inválidos.",
            )),
        }
    }

    fn safe_float(&self, key: &str, default: f64) -> f64 {
        match self.map.get(key) {
            Some(ConfigVal::Num(v)) => *v,
            Some(ConfigVal::Text(s)) => s.trim().parse::<f64>().unwrap_or(default),
            None => default,
        }
    }
}

struct ProductDetail {
    product_sku: String,
    weight_kg: Option<f64>,
    length_cm: Option<f64>,
    width_cm: Option<f64>,
    height_cm: Option<f64>,
    cost_price: f64,
    tax_credit: f64,
}

fn fail(status: StatusCode, message: impl Into<String>) -> Response {
    (status, Json(json!({ "detail": message.into() }))).into_response()
}

fn internal(err: sqlx::Error) -> Response {
    tracing::error!(%err, "bot-query sales margin simulation failed");
    fail(StatusCode::INTERNAL_SERVER_ERROR, "internal server error")
}

fn decode_form_component(raw: &str) -> Result<String, Response> {
    let bytes = raw.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        match bytes[i] {
            b'+' => {
                out.push(b' ');
                i += 1;
            }
            b'%' if i + 2 < bytes.len() => {
                let hex = &raw[i + 1..i + 3];
                let byte = u8::from_str_radix(hex, 16)
                    .map_err(|_| fail(StatusCode::UNPROCESSABLE_ENTITY, "Parâmetro de consulta inválido."))?;
                out.push(byte);
                i += 3;
            }
            b'%' => {
                return Err(fail(
                    StatusCode::UNPROCESSABLE_ENTITY,
                    "Parâmetro de consulta inválido.",
                ));
            }
            b => {
                out.push(b);
                i += 1;
            }
        }
    }
    String::from_utf8(out).map_err(|_| {
        fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Parâmetro de consulta inválido.",
        )
    })
}

fn parse_query_params(raw: Option<&str>) -> Result<BTreeMap<String, String>, Response> {
    let mut params = BTreeMap::new();
    let Some(raw_str) = raw else {
        return Ok(params);
    };
    for pair in raw_str.split('&') {
        if pair.is_empty() {
            continue;
        }
        let (k, v) = match pair.split_once('=') {
            Some((k, v)) => (k, v),
            None => (pair, ""),
        };
        let key = decode_form_component(k)?;
        let val = decode_form_component(v)?;
        params.insert(key, val);
    }
    Ok(params)
}

fn parse_finite_f64(raw: &str, name: &str, min: f64, max: f64, max_exclusive: bool) -> Result<f64, Response> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err(fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            format!("{name} deve ser um número válido."),
        ));
    }
    let val = trimmed.parse::<f64>().map_err(|_| {
        fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            format!("{name} deve ser um número válido."),
        )
    })?;
    let max_ok = if max_exclusive { val < max } else { val <= max };
    if !val.is_finite() || val < min || !max_ok {
        return Err(fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            format!("{name} fora do intervalo permitido."),
        ));
    }
    Ok(val)
}

fn parse_scenario(raw_query: Option<&str>) -> Result<MarginScenario, Response> {
    let params = parse_query_params(raw_query)?;
    const ALLOWED_KEYS: [&str; 10] = [
        "marketplace",
        "volume",
        "sku",
        "unit_cost",
        "unit_price",
        "target_margin_percent",
        "tax_credit_per_unit",
        "freight_per_unit",
        "ads_cost",
        "other_costs",
    ];
    for key in params.keys() {
        if !ALLOWED_KEYS.contains(&key.as_str()) {
            return Err(fail(
                StatusCode::UNPROCESSABLE_ENTITY,
                format!("Parâmetro não permitido: {key}."),
            ));
        }
    }

    let marketplace = match params.get("marketplace") {
        None => "GERAL".to_owned(),
        Some(val) if ALLOWED_MARKETPLACES.contains(&val.as_str()) => val.clone(),
        Some(_) => {
            return Err(fail(
                StatusCode::UNPROCESSABLE_ENTITY,
                "marketplace inválido.",
            ));
        }
    };

    let volume_raw = params.get("volume").ok_or_else(|| {
        fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            "volume é obrigatório.",
        )
    })?;
    let volume = volume_raw.trim().parse::<i64>().map_err(|_| {
        fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            "volume deve ser um inteiro válido.",
        )
    })?;
    if !(1..=10_000_000).contains(&volume) {
        return Err(fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            "volume deve estar entre 1 e 10000000.",
        ));
    }

    let sku = match params.get("sku") {
        None => None,
        Some(raw) => {
            let trimmed = raw.trim();
            let char_len = trimmed.chars().count();
            if char_len == 0 || char_len > 120 {
                return Err(fail(
                    StatusCode::UNPROCESSABLE_ENTITY,
                    "sku deve ter entre 1 e 120 caracteres.",
                ));
            }
            Some(trimmed.to_owned())
        }
    };

    let unit_cost = params
        .get("unit_cost")
        .map(|v| parse_finite_f64(v, "unit_cost", 0.0, MAX_AMOUNT, false))
        .transpose()?;
    let unit_price = params
        .get("unit_price")
        .map(|v| parse_finite_f64(v, "unit_price", 0.01, MAX_AMOUNT, false))
        .transpose()?;
    let target_margin_percent = params
        .get("target_margin_percent")
        .map(|v| parse_finite_f64(v, "target_margin_percent", 0.0, 100.0, true))
        .transpose()?;
    let tax_credit_per_unit = params
        .get("tax_credit_per_unit")
        .map(|v| parse_finite_f64(v, "tax_credit_per_unit", 0.0, MAX_AMOUNT, false))
        .transpose()?;
    let freight_per_unit = params
        .get("freight_per_unit")
        .map(|v| parse_finite_f64(v, "freight_per_unit", 0.0, MAX_AMOUNT, false))
        .transpose()?;
    let ads_cost = match params.get("ads_cost") {
        None => 0.0,
        Some(v) => parse_finite_f64(v, "ads_cost", 0.0, MAX_AMOUNT, false)?,
    };
    let other_costs = match params.get("other_costs") {
        None => 0.0,
        Some(v) => parse_finite_f64(v, "other_costs", 0.0, MAX_AMOUNT, false)?,
    };

    if unit_price.is_some() == target_margin_percent.is_some() {
        return Err(fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Informe exatamente um entre unit_price e target_margin_percent.",
        ));
    }
    if sku.is_none() && unit_cost.is_none() {
        return Err(fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Informe sku ou unit_cost para definir o CMV.",
        ));
    }

    Ok(MarginScenario {
        marketplace,
        volume,
        sku,
        unit_cost,
        unit_price,
        target_margin_percent,
        tax_credit_per_unit,
        freight_per_unit,
        ads_cost,
        other_costs,
    })
}

fn round_py(val: f64, decimals: i32) -> f64 {
    let factor = 10_f64.powi(decimals);
    let res = (val * factor).round_ties_even() / factor;
    if res == 0.0 {
        0.0
    } else {
        res
    }
}

fn round_ceil_2(val: f64) -> Result<f64, Response> {
    let clamped = val.max(0.01);
    let dec = Decimal::from_str(&clamped.to_string()).map_err(|_| {
        fail(
            StatusCode::BAD_REQUEST,
            "As premissas financeiras geraram valores inválidos.",
        )
    })?;
    dec.round_dp_with_strategy(2, RoundingStrategy::ToPositiveInfinity)
        .to_f64()
        .filter(|v| v.is_finite())
        .ok_or_else(|| {
            fail(
                StatusCode::BAD_REQUEST,
                "As premissas financeiras geraram valores inválidos.",
            )
        })
}

fn parse_material_id(sku: &str) -> Option<i32> {
    if sku.is_empty() || !sku.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let stripped = sku.trim_start_matches('0');
    let numeric = if stripped.is_empty() { "0" } else { stripped };
    if numeric.len() > 10 {
        return None;
    }
    let val = numeric.parse::<i64>().ok()?;
    if val <= i32::MAX as i64 {
        Some(val as i32)
    } else {
        None
    }
}

async fn load_product_detail(
    state: &AppState,
    company_id: i64,
    product_sku: &str,
) -> Result<Option<ProductDetail>, Response> {
    let clean_sku = product_sku.trim();
    let material_id = parse_material_id(clean_sku);

    let inv_row = if let Some(mat_id) = material_id {
        sqlx::query(
            "SELECT sku, cost_price::float8 AS cost_price \
             FROM inventory \
             WHERE company_id = $1 AND (trim(sku) = $2 OR material_id = $3) \
             ORDER BY (trim(sku) = $2) DESC NULLS LAST, material_id \
             LIMIT 1",
        )
        .bind(company_id)
        .bind(clean_sku)
        .bind(mat_id)
        .fetch_optional(&state.db)
        .await
        .map_err(internal)?
    } else {
        sqlx::query(
            "SELECT sku, cost_price::float8 AS cost_price \
             FROM inventory \
             WHERE company_id = $1 AND trim(sku) = $2 \
             ORDER BY material_id \
             LIMIT 1",
        )
        .bind(company_id)
        .bind(clean_sku)
        .fetch_optional(&state.db)
        .await
        .map_err(internal)?
    };

    let inv_sku = inv_row
        .as_ref()
        .and_then(|r| r.try_get::<Option<String>, _>("sku").ok().flatten())
        .map(|s| s.trim().to_owned())
        .filter(|s| !s.is_empty());
    let inv_cost = inv_row
        .as_ref()
        .and_then(|r| r.try_get::<Option<f64>, _>("cost_price").ok().flatten())
        .unwrap_or(0.0);

    let actual_sku = inv_sku.unwrap_or_else(|| clean_sku.to_owned());

    let profile_row = sqlx::query(
        "SELECT weight_kg::float8 AS weight_kg, \
                length_cm::float8 AS length_cm, \
                width_cm::float8 AS width_cm, \
                height_cm::float8 AS height_cm, \
                cost_price::float8 AS cost_price, \
                tax_credit::float8 AS tax_credit \
         FROM product_profiles \
         WHERE company_id = $1 AND trim(product_sku) = $2",
    )
    .bind(company_id)
    .bind(&actual_sku)
    .fetch_optional(&state.db)
    .await
    .map_err(internal)?;

    if inv_row.is_none() && profile_row.is_none() {
        return Ok(None);
    }

    let p_item = sqlx::query(
        "SELECT quantity_per_carton, \
                carton_gross_weight::float8 AS carton_gross_weight, \
                unit_gross_weight::float8 AS unit_gross_weight, \
                carton_length::float8 AS carton_length, \
                carton_width::float8 AS carton_width, \
                carton_height::float8 AS carton_height \
         FROM purchase_item \
         WHERE company_id = $1 AND product_sku = $2 \
         ORDER BY id DESC \
         LIMIT 1",
    )
    .bind(company_id)
    .bind(&actual_sku)
    .fetch_optional(&state.db)
    .await
    .map_err(internal)?;

    let (mut p_wt, mut p_l, mut p_w, mut p_h) = (None, None, None, None);
    if let Some(ref item) = p_item {
        let qty_ctn = item
            .try_get::<Option<i32>, _>("quantity_per_carton")
            .ok()
            .flatten()
            .unwrap_or(1)
            .max(1) as f64;
        let ctn_gw = item
            .try_get::<Option<f64>, _>("carton_gross_weight")
            .ok()
            .flatten()
            .unwrap_or(0.0);
        let unit_gw = item
            .try_get::<Option<f64>, _>("unit_gross_weight")
            .ok()
            .flatten()
            .unwrap_or(0.0);
        if ctn_gw > 0.0 {
            p_wt = Some(round_py(ctn_gw / qty_ctn, 3));
        } else if unit_gw > 0.0 {
            p_wt = Some(round_py(
                if unit_gw > 50.0 {
                    unit_gw / 1000.0
                } else {
                    unit_gw
                },
                3,
            ));
        }
        let cl = item
            .try_get::<Option<f64>, _>("carton_length")
            .ok()
            .flatten()
            .unwrap_or(0.0);
        let cw = item
            .try_get::<Option<f64>, _>("carton_width")
            .ok()
            .flatten()
            .unwrap_or(0.0);
        let ch = item
            .try_get::<Option<f64>, _>("carton_height")
            .ok()
            .flatten()
            .unwrap_or(0.0);
        if cl > 0.0 {
            p_l = Some(cl);
        }
        if cw > 0.0 {
            p_w = Some(cw);
        }
        if ch > 0.0 {
            p_h = Some(round_py(ch / qty_ctn, 2));
        }
    }

    let prof_wt = profile_row
        .as_ref()
        .and_then(|r| r.try_get::<Option<f64>, _>("weight_kg").ok().flatten());
    let prof_l = profile_row
        .as_ref()
        .and_then(|r| r.try_get::<Option<f64>, _>("length_cm").ok().flatten());
    let prof_w = profile_row
        .as_ref()
        .and_then(|r| r.try_get::<Option<f64>, _>("width_cm").ok().flatten());
    let prof_h = profile_row
        .as_ref()
        .and_then(|r| r.try_get::<Option<f64>, _>("height_cm").ok().flatten());
    let prof_cost = profile_row
        .as_ref()
        .and_then(|r| r.try_get::<Option<f64>, _>("cost_price").ok().flatten());
    let prof_tax_credit = profile_row
        .as_ref()
        .and_then(|r| r.try_get::<Option<f64>, _>("tax_credit").ok().flatten())
        .unwrap_or(0.0);

    let eff_weight = prof_wt.filter(|v| *v > 0.0).or(p_wt);
    let eff_length = prof_l.filter(|v| *v > 0.0).or(p_l);
    let eff_width = prof_w.filter(|v| *v > 0.0).or(p_w);
    let eff_height = prof_h.filter(|v| *v > 0.0).or(p_h);

    let cost_price = prof_cost.unwrap_or(inv_cost);
    let tax_credit = if profile_row.is_some() {
        prof_tax_credit
    } else {
        0.0
    };

    Ok(Some(ProductDetail {
        product_sku: actual_sku,
        weight_kg: eff_weight,
        length_cm: eff_length,
        width_cm: eff_width,
        height_cm: eff_height,
        cost_price,
        tax_credit,
    }))
}

async fn load_financial_configs(
    state: &AppState,
    company_id: i64,
    channel: &str,
) -> Result<FinancialConfigs, Response> {
    let mut configs = FinancialConfigs::new();
    configs.set_default_num("tax_percent", 8.5);
    configs.set_default_num("marketplace_SHOPEE_difal", 1.0);
    configs.set_default_num("marketplace_ML_difal", 1.5);
    configs.set_default_num("state_PE_difal", 5.0);
    configs.set_default_num("commission_percent", 0.0);
    configs.set_default_num("ads_percent", 0.0);
    configs.set_default_num("logistics_fixed_per_order", 0.0);
    configs.set_default_num("logistics_fixed_per_item", 0.0);
    configs.set_default_num("freight_percent", 0.0);

    let rows = sqlx::query("SELECT key, value FROM app_config WHERE company_id = $1 ORDER BY id")
        .bind(company_id)
        .fetch_all(&state.db)
        .await
        .map_err(internal)?;

    for row in rows {
        let key: String = row.try_get("key").map_err(internal)?;
        let value: String = row.try_get("value").map_err(internal)?;
        if let Ok(num) = value.trim().parse::<f64>() {
            configs.set(key, ConfigVal::Num(num));
        } else {
            configs.set(key, ConfigVal::Text(value));
        }
    }

    // Replicate _marketplace_configs(configs, channel)
    let mut marketplace_names: Vec<String> = Vec::new();
    for key in &configs.order {
        if let Some(rest) = key.strip_prefix("marketplace_") {
            if let Some((name, _)) = rest.split_once('_') {
                if !marketplace_names.iter().any(|existing| existing == name) {
                    marketplace_names.push(name.to_owned());
                }
            }
        }
    }

    let alias = match channel {
        "ML" => Some("MERCADO"),
        "MAGALU" => Some("MAGAZINE"),
        _ => None,
    };
    let matching_sources: Vec<String> = marketplace_names
        .into_iter()
        .filter(|name| {
            let up = name.to_uppercase();
            up == channel || alias.is_some_and(|a| up.contains(a))
        })
        .collect();

    for field in [
        "commission",
        "commission_rules",
        "freight",
        "freight_rules",
        "difal",
    ] {
        let canonical_key = format!("marketplace_{channel}_{field}");
        if configs.contains(&canonical_key) {
            continue;
        }
        for source in &matching_sources {
            let source_key = format!("marketplace_{source}_{field}");
            if let Some(val) = configs.get(&source_key).cloned() {
                configs.set(canonical_key.clone(), val);
                break;
            }
        }
    }

    for (ch, pct) in DEFAULT_MARKETPLACE_COMMISSION_PERCENT {
        if ch == channel {
            let canonical_key = format!("marketplace_{channel}_commission");
            if !configs.contains(&canonical_key) {
                configs.set_default_num(&canonical_key, pct);
            }
            break;
        }
    }

    Ok(configs)
}

fn channel_config_lookup(key: &str) -> Option<&'static str> {
    match key {
        "MERCADO LIVRE" | "MERCADO_LIVRE" | "MERCADO" | "MERCADOLIVRE" | "ML ADS"
        | "MERCADO LIVRE ADS" => Some("ML"),
        "SITE" | "SITE NOVO ON" | "SITE NOVOON" | "TRAY" => Some("SITE"),
        "TIK TOK" | "TIKTOK SHOP" | "TIK TOK SHOP" | "TIKTOK ANIMO SHOP" | "TIKTOK NOVOON" => {
            Some("TIKTOK")
        }
        _ => None,
    }
}

fn normalize_channel_for_config(raw_channel: &str) -> String {
    if raw_channel.is_empty() {
        return String::new();
    }
    let clean = raw_channel
        .trim()
        .to_uppercase()
        .replace(" ANIMO SHOP", "")
        .replace(" ANIMO FILIAL", "")
        .trim()
        .to_owned();
    if let Some(mapped) = channel_config_lookup(&clean) {
        return mapped.to_owned();
    }
    if clean.starts_with("TIKTOK") || clean.starts_with("TIK TOK") {
        return "TIKTOK".to_owned();
    }
    if clean.starts_with("MERCADO LIVRE")
        || clean.starts_with("MERCADOLIVRE")
        || clean.starts_with("MERCADO_LIVRE")
    {
        return "ML".to_owned();
    }
    if clean.starts_with("SHOPEE") {
        return "SHOPEE".to_owned();
    }
    if clean.starts_with("MAGALU") || clean.starts_with("MAGAZINE") {
        return "MAGALU".to_owned();
    }
    if clean.starts_with("AMAZON") {
        return "AMAZON".to_owned();
    }
    if let Some(mapped) = channel_config_lookup(raw_channel) {
        return mapped.to_owned();
    }
    if clean.is_empty() {
        raw_channel.to_owned()
    } else {
        clean
    }
}

fn json_f64(value: &Value) -> Option<f64> {
    match value {
        Value::Number(num) => num.as_f64(),
        Value::String(s) => s.trim().parse::<f64>().ok(),
        _ => None,
    }
}

fn json_f64_safe(value: &Value, default: f64) -> f64 {
    if value.is_null() {
        return default;
    }
    json_f64(value).unwrap_or(default)
}

fn find_matching_commission_rule(
    price: f64,
    channel_name: &str,
    configs: &FinancialConfigs,
) -> Option<serde_json::Map<String, Value>> {
    let config_ch = normalize_channel_for_config(channel_name);
    let rules_str = configs.text(&format!("marketplace_{config_ch}_commission_rules"))?;
    let rules: Vec<Value> = serde_json::from_str(rules_str).ok()?;
    for rule in rules {
        let Some(obj) = rule.as_object() else {
            continue;
        };
        let min_ok = match obj.get("minPrice").filter(|v| !v.is_null()) {
            Some(v) => match json_f64(v) {
                Some(min_price) => price >= min_price,
                None => return None,
            },
            None => true,
        };
        let max_ok = match obj.get("maxPrice").filter(|v| !v.is_null()) {
            Some(v) => match json_f64(v) {
                Some(max_price) => price <= max_price,
                None => return None,
            },
            None => true,
        };
        if min_ok && max_ok {
            return Some(obj.clone());
        }
    }
    None
}

fn resolve_commission_rule(
    price: f64,
    channel_name: &str,
    configs: &FinancialConfigs,
) -> Result<(f64, f64, f64), Response> {
    if let Some(rule) = find_matching_commission_rule(price, channel_name, configs) {
        let commission_percent = rule
            .get("percent")
            .map(|v| {
                json_f64(v).ok_or_else(|| {
                    fail(
                        StatusCode::BAD_REQUEST,
                        "As premissas financeiras geraram valores inválidos.",
                    )
                })
            })
            .transpose()?
            .unwrap_or(0.0);
        let fixed_fee = rule
            .get("fixedFee")
            .map(|v| {
                json_f64(v).ok_or_else(|| {
                    fail(
                        StatusCode::BAD_REQUEST,
                        "As premissas financeiras geraram valores inválidos.",
                    )
                })
            })
            .transpose()?
            .unwrap_or(0.0);
        let pix_subsidy_percent = rule
            .get("pixSubsidyPercent")
            .map(|v| {
                json_f64(v).ok_or_else(|| {
                    fail(
                        StatusCode::BAD_REQUEST,
                        "As premissas financeiras geraram valores inválidos.",
                    )
                })
            })
            .transpose()?
            .unwrap_or(0.0);
        Ok((commission_percent, fixed_fee, pix_subsidy_percent))
    } else {
        let config_ch = normalize_channel_for_config(channel_name);
        let commission_percent = match configs.float(&format!("marketplace_{config_ch}_commission"))? {
            Some(v) => v,
            None => configs.float("commission_percent")?.unwrap_or(0.0),
        };
        Ok((commission_percent, 0.0, 0.0))
    }
}

fn resolve_commission(
    unit_price: f64,
    quantity: f64,
    channel_name: &str,
    configs: &FinancialConfigs,
) -> Result<f64, Response> {
    if unit_price <= 0.0 || quantity <= 0.0 {
        return Ok(0.0);
    }
    let (commission_percent, fixed_fee, pix_subsidy_percent) =
        resolve_commission_rule(unit_price, channel_name, configs)?;
    let unit_commission = (unit_price * (commission_percent / 100.0))
        + fixed_fee
        + (unit_price * (pix_subsidy_percent / 100.0));
    Ok(unit_commission * quantity)
}

fn resolve_billed_weight_kg(
    weight_kg: Option<f64>,
    length_cm: Option<f64>,
    width_cm: Option<f64>,
    height_cm: Option<f64>,
) -> Option<f64> {
    let physical = weight_kg.unwrap_or(0.0);
    let length = length_cm.unwrap_or(0.0);
    let width = width_cm.unwrap_or(0.0);
    let height = height_cm.unwrap_or(0.0);
    if length > 0.0 && width > 0.0 && height > 0.0 {
        let cubic = (length * width * height) / 6000.0;
        if cubic >= 5.0 {
            return Some(round_py(physical.max(cubic), 4));
        }
    }
    if physical > 0.0 {
        Some(physical)
    } else {
        None
    }
}

fn resolve_freight_rule_amount(
    unit_price: f64,
    weight_kg: Option<f64>,
    channel_name: &str,
    configs: &FinancialConfigs,
) -> Option<f64> {
    let weight = weight_kg.filter(|w| *w > 0.0)?;
    if unit_price <= 0.0 {
        return None;
    }
    let config_ch = normalize_channel_for_config(channel_name);
    let rules_str = configs.text(&format!("marketplace_{config_ch}_freight_rules"))?;
    let parsed: Value = serde_json::from_str(rules_str).ok()?;
    let obj = parsed.as_object()?;
    let mut price_tiers = obj.get("priceTiers")?.as_array()?.clone();
    let mut weight_rows = obj.get("weightRows")?.as_array()?.clone();
    if price_tiers.is_empty() || weight_rows.is_empty() {
        return None;
    }

    price_tiers.sort_by(|a, b| {
        let ma = a
            .get("minPrice")
            .map(|v| json_f64_safe(v, 0.0))
            .unwrap_or(0.0);
        let mb = b
            .get("minPrice")
            .map(|v| json_f64_safe(v, 0.0))
            .unwrap_or(0.0);
        ma.total_cmp(&mb)
    });
    weight_rows.sort_by(|a, b| {
        let wa = a
            .get("minWeightKg")
            .map(|v| json_f64_safe(v, 0.0))
            .unwrap_or(0.0);
        let wb = b
            .get("minWeightKg")
            .map(|v| json_f64_safe(v, 0.0))
            .unwrap_or(0.0);
        wa.total_cmp(&wb)
    });

    let first_min_price = price_tiers[0]
        .get("minPrice")
        .map(|v| json_f64_safe(v, 0.0))
        .unwrap_or(0.0);
    if unit_price < first_min_price {
        return Some(0.0);
    }

    let mut tier_idx = 0usize;
    for (idx, tier) in price_tiers.iter().enumerate() {
        let min_price = tier
            .get("minPrice")
            .map(|v| json_f64_safe(v, 0.0))
            .unwrap_or(0.0);
        if unit_price >= min_price {
            tier_idx = idx;
        } else {
            break;
        }
    }

    let mut matched_row = &weight_rows[0];
    for row in &weight_rows {
        let min_weight = row
            .get("minWeightKg")
            .map(|v| json_f64_safe(v, 0.0))
            .unwrap_or(0.0);
        if weight >= min_weight {
            matched_row = row;
        } else {
            break;
        }
    }

    let values = matched_row.get("values")?.as_array()?;
    let val = values.get(tier_idx)?;
    Some(json_f64_safe(val, 0.0))
}

fn resolve_freight(
    item_total: f64,
    configs: &FinancialConfigs,
    channel_name: &str,
    unit_price: Option<f64>,
    quantity: f64,
    weight_kg: Option<f64>,
) -> Result<f64, Response> {
    let config_ch = normalize_channel_for_config(channel_name);
    let default_freight = configs.float("freight_percent")?.unwrap_or(0.0);
    let freight_rate = configs
        .float(&format!("marketplace_{config_ch}_freight"))?
        .unwrap_or(default_freight)
        / 100.0;

    if let Some(weight) = weight_kg.filter(|w| *w > 0.0) {
        let eff_unit_price = match unit_price {
            Some(up) => up,
            None => {
                if quantity > 0.0 {
                    item_total / quantity
                } else {
                    item_total
                }
            }
        };
        if let Some(rule_unit_freight) =
            resolve_freight_rule_amount(eff_unit_price, Some(weight), &config_ch, configs)
        {
            return Ok(rule_unit_freight * (if quantity > 0.0 { quantity } else { 1.0 }));
        }
    }

    Ok(item_total * freight_rate)
}

fn resolve_logistics(
    revenue_ratio: f64,
    quantity: f64,
    configs: &FinancialConfigs,
) -> Result<f64, Response> {
    let order_fixed = configs.float("logistics_fixed_per_order")?.unwrap_or(0.0);
    let item_fixed = configs.float("logistics_fixed_per_item")?.unwrap_or(0.0);
    Ok((order_fixed * revenue_ratio) + (item_fixed * quantity))
}

fn resolve_tax_rate(configs: &FinancialConfigs, channel_name: &str) -> f64 {
    let base_tax_pct = configs.safe_float("tax_percent", 0.0);
    let config_ch = normalize_channel_for_config(channel_name);
    let key_canonical = format!("marketplace_{config_ch}_difal");
    let key_upper = format!("marketplace_{}_difal", channel_name.trim().to_uppercase());
    let channel_difal_pct = if configs.contains(&key_canonical) {
        configs.safe_float(&key_canonical, 0.0)
    } else {
        configs.safe_float(&key_upper, 0.0)
    };
    (base_tax_pct + channel_difal_pct) / 100.0
}

#[allow(clippy::too_many_arguments)]
fn estimate_marketplace_target_price(
    seed_price: f64,
    fixed_unit_costs: f64,
    freight_rate: f64,
    tax_rate: f64,
    target_margin_pct: f64,
    config_ch: &str,
    configs: &FinancialConfigs,
    weight_kg: Option<f64>,
) -> Result<f64, Response> {
    let mut guess = if seed_price > 0.0 {
        seed_price
    } else {
        (fixed_unit_costs * 2.0).max(1.0)
    };

    for _ in 0..16 {
        let (commission_percent, fixed_fee, pix_subsidy_percent) =
            resolve_commission_rule(guess, config_ch, configs)?;
        let rule_freight = resolve_freight_rule_amount(guess, weight_kg, config_ch, configs);
        let effective_freight_rate = if rule_freight.is_some() {
            0.0
        } else {
            freight_rate
        };
        let effective_fixed_freight = rule_freight.unwrap_or(0.0);

        let total_var_rates = (commission_percent / 100.0)
            + (pix_subsidy_percent / 100.0)
            + effective_freight_rate
            + tax_rate
            + target_margin_pct;

        if total_var_rates >= 1.0 {
            return Ok(guess);
        }

        let next_guess = (fixed_unit_costs + fixed_fee + effective_fixed_freight)
            / (1.0 - total_var_rates);

        if (next_guess - guess).abs() < 0.01 {
            return Ok(next_guess);
        }

        guess = next_guess;
    }

    Ok(guess)
}

async fn simulate_margin(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    RawQuery(raw_query): RawQuery,
) -> ApiResult {
    let company_id = authorized_company_for_bot_query(&headers, &state, "GET")
        .await
        .map_err(IntoResponse::into_response)?;

    if headers
        .get("x-company-slug")
        .and_then(|v| v.to_str().ok())
        .is_none_or(|v| v.trim().is_empty())
    {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "x-company-slug explícito é obrigatório.",
        ));
    }

    let scenario = parse_scenario(raw_query.as_deref())?;

    let product = if let Some(ref sku) = scenario.sku {
        let found = load_product_detail(&state, company_id, sku).await?;
        if found.is_none() {
            return Err(fail(StatusCode::NOT_FOUND, "Produto não encontrado."));
        }
        found
    } else {
        None
    };

    let (unit_cost, unit_cost_source) = match scenario.unit_cost {
        Some(cost) => (cost, "input"),
        None => {
            let Some(ref prod) = product else {
                return Err(fail(
                    StatusCode::BAD_REQUEST,
                    "CMV indisponível para o SKU. Informe unit_cost explicitamente.",
                ));
            };
            if prod.cost_price <= 0.0 {
                return Err(fail(
                    StatusCode::BAD_REQUEST,
                    "CMV indisponível para o SKU. Informe unit_cost explicitamente.",
                ));
            }
            (prod.cost_price, "inventory_catalog")
        }
    };

    let tax_credit = scenario
        .tax_credit_per_unit
        .unwrap_or_else(|| product.as_ref().map(|p| p.tax_credit).unwrap_or(0.0));

    let channel = &scenario.marketplace;
    let configs = load_financial_configs(&state, company_id, channel).await?;

    let volume = scenario.volume as f64;
    let freight_per_unit = scenario.freight_per_unit;
    let fixed_costs = scenario.ads_cost + scenario.other_costs;
    let logistics_per_unit = resolve_logistics(1.0, 1.0, &configs)?;
    let billed_weight_kg = product.as_ref().and_then(|p| {
        resolve_billed_weight_kg(p.weight_kg, p.length_cm, p.width_cm, p.height_cm)
    });

    let mut price = scenario.unit_price;
    let target_margin = scenario.target_margin_percent;

    if let Some(target_pct) = target_margin {
        let seed = unit_cost * 1.5;
        let seed_price = if seed != 0.0 { seed } else { 100.0 };
        let fixed_unit_costs = unit_cost + logistics_per_unit - tax_credit
            + freight_per_unit.unwrap_or(0.0)
            + fixed_costs / volume;
        let freight_rate = if freight_per_unit.is_none() {
            resolve_freight(1.0, &configs, channel, None, 1.0, None)?
        } else {
            0.0
        };
        let tax_rate = resolve_tax_rate(&configs, channel);
        let weight_for_est = if freight_per_unit.is_some() {
            None
        } else {
            billed_weight_kg
        };

        let estimated_price = estimate_marketplace_target_price(
            seed_price,
            fixed_unit_costs,
            freight_rate,
            tax_rate,
            target_pct / 100.0,
            channel,
            &configs,
            weight_for_est,
        )?;

        if !estimated_price.is_finite() || estimated_price > MAX_AMOUNT {
            return Err(fail(
                StatusCode::BAD_REQUEST,
                "Não foi possível calcular um preço para a margem solicitada.",
            ));
        }

        price = Some(round_ceil_2(estimated_price)?);
    }

    let price = price.ok_or_else(|| {
        fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Informe exatamente um entre unit_price e target_margin_percent.",
        )
    })?;

    let revenue = price * volume;
    let cmv = unit_cost * volume;
    let commission = resolve_commission(price, volume, channel, &configs)?;
    let freight = match freight_per_unit {
        Some(f) => f * volume,
        None => resolve_freight(
            revenue,
            &configs,
            channel,
            Some(price),
            volume,
            billed_weight_kg,
        )?,
    };
    let logistics = logistics_per_unit * volume;
    let taxes = revenue * resolve_tax_rate(&configs, channel);
    let credits = tax_credit * volume;
    let total_costs = cmv + commission + freight + logistics + taxes + fixed_costs;
    let profit = revenue - total_costs + credits;
    let margin_percent = profit / revenue * 100.0;

    if ![unit_cost, tax_credit, revenue, total_costs, credits, margin_percent]
        .into_iter()
        .all(f64::is_finite)
    {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "As premissas financeiras geraram valores inválidos.",
        ));
    }

    if let Some(target_pct) = target_margin {
        if margin_percent + 1e-7 < target_pct {
            return Err(fail(
                StatusCode::BAD_REQUEST,
                "O preço calculado não atingiu a margem solicitada com as regras vigentes.",
            ));
        }
    }

    Ok(Json(json!({
        "currency": "BRL",
        "sku": product.as_ref().map(|p| p.product_sku.as_str()),
        "marketplace": channel,
        "volume": scenario.volume,
        "unit_price": price,
        "unit_cost": unit_cost,
        "unit_cost_source": unit_cost_source,
        "tax_credit_per_unit": tax_credit,
        "freight_per_unit_override": freight_per_unit,
        "target_margin_percent": target_margin,
        "gross_revenue": round_py(revenue, 2),
        "cmv": round_py(cmv, 2),
        "commission": round_py(commission, 2),
        "freight": round_py(freight, 2),
        "logistics": round_py(logistics, 2),
        "taxes": round_py(taxes, 2),
        "tax_credits": round_py(credits, 2),
        "ads_cost": round_py(scenario.ads_cost, 2),
        "other_costs": round_py(scenario.other_costs, 2),
        "total_costs": round_py(total_costs, 2),
        "net_profit": round_py(profit, 2),
        "margin_percent": round_py(margin_percent, 4),
    }))
    .into_response())
}
