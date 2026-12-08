//! Recalculates global weighted commission and freight rates from the last 30 days of sales.

use axum::{
    extract::State,
    http::{HeaderMap, StatusCode},
    routing::post,
    Json, Router,
};
use chrono::{Duration, Local};
use serde_json::{json, Map, Value};
use sqlx::{Postgres, Row, Transaction};
use std::{collections::HashMap, sync::Arc};

use crate::{authenticate, authorized_company, AppState};

use super::{failure, user_id_for_subject};

type ApiResult<T> = Result<Json<T>, (StatusCode, Json<Value>)>;

const TAX_CONFIG_KEYS: [&str; 2] = ["commission_percent", "freight_percent"];

const EXCLUDED_SALE_STATUSES: [&str; 14] = [
    "REFUNDED",
    "REEMBOLSADO",
    "REEMBOLSADA",
    "CANCELED",
    "CANCELLED",
    "CANCELADO",
    "CANCELADA",
    "RETURNED",
    "DEVOLVIDO",
    "DEVOLVIDA",
    "ESTORNADO",
    "ESTORNADA",
    "NOTFOUND",
    "TO_CONFIRM",
];

const EXCLUDED_SALE_STATUS_TOKENS: [&str; 6] = [
    "CANCEL",
    "REFUND",
    "REEMBOLS",
    "RETURN",
    "DEVOLV",
    "ESTORN",
];

pub(super) fn router() -> Router<Arc<crate::AppState>> {
    Router::new().route("/api/v1/config/recalculate-taxes", post(recalculate_taxes))
}

#[derive(Clone)]
enum ConfigValue {
    Number(f64),
    Text(String),
}

struct FinancialConfigs {
    values: HashMap<String, ConfigValue>,
}

impl FinancialConfigs {
    fn from_rows(rows: Vec<(String, String)>) -> Self {
        let mut values = HashMap::new();
        values.insert("tax_percent".to_owned(), ConfigValue::Number(8.5));
        values.insert(
            "marketplace_SHOPEE_difal".to_owned(),
            ConfigValue::Number(1.0),
        );
        values.insert("marketplace_ML_difal".to_owned(), ConfigValue::Number(1.5));
        values.insert("state_PE_difal".to_owned(), ConfigValue::Number(5.0));
        values.insert("commission_percent".to_owned(), ConfigValue::Number(0.0));
        values.insert("ads_percent".to_owned(), ConfigValue::Number(0.0));
        values.insert(
            "logistics_fixed_per_order".to_owned(),
            ConfigValue::Number(0.0),
        );
        values.insert(
            "logistics_fixed_per_item".to_owned(),
            ConfigValue::Number(0.0),
        );
        values.insert("freight_percent".to_owned(), ConfigValue::Number(0.0));

        for (key, raw) in rows {
            let parsed = raw
                .trim()
                .parse::<f64>()
                .ok()
                .filter(|v| v.is_finite())
                .map(ConfigValue::Number)
                .unwrap_or(ConfigValue::Text(raw));
            values.insert(key, parsed);
        }
        Self { values }
    }

    fn number(&self, key: &str, default: f64) -> f64 {
        match self.values.get(key) {
            Some(ConfigValue::Number(v)) => *v,
            Some(ConfigValue::Text(s)) => s
                .trim()
                .parse::<f64>()
                .ok()
                .filter(|v| v.is_finite())
                .unwrap_or(default),
            None => default,
        }
    }

    fn text(&self, key: &str) -> Option<&str> {
        match self.values.get(key) {
            Some(ConfigValue::Text(s)) if !s.is_empty() => Some(s.as_str()),
            _ => None,
        }
    }
}

struct SaleRow {
    id: i32,
    total_value: f64,
    channel: Option<String>,
    real_freight: Option<f64>,
}

struct SaleItemRow {
    code: Option<String>,
    quantity: f64,
    price: f64,
    real_commission: Option<f64>,
}

async fn authorize_write(
    state: &AppState,
    headers: &HeaderMap,
) -> Result<(i32, String), (StatusCode, Json<Value>)> {
    let company_id = authorized_company(headers, state).await.map_err(|error| {
        let status = match error {
            crate::ApiError::Unauthorized => StatusCode::UNAUTHORIZED,
            crate::ApiError::BadRequest(_) => StatusCode::BAD_REQUEST,
            _ => StatusCode::FORBIDDEN,
        };
        failure(
            status,
            if status == StatusCode::UNAUTHORIZED {
                "authentication required or invalid"
            } else if status == StatusCode::BAD_REQUEST {
                "x-company-slug is required"
            } else {
                "company access denied"
            },
        )
    })?;
    let subject = authenticate(headers, state).await.map_err(|_| {
        failure(
            StatusCode::UNAUTHORIZED,
            "authentication required or invalid",
        )
    })?;
    let user_id = user_id_for_subject(state, &subject).await?;

    let email = sqlx::query_scalar::<_, Option<String>>(r#"SELECT email FROM "user" WHERE id=$1"#)
        .bind(&user_id)
        .fetch_optional(&state.db)
        .await
        .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?
        .flatten();
    if crate::is_explicit_superuser_email(email.as_deref()) {
        return Ok((company_id as i32, user_id));
    }

    let allowed = sqlx::query_scalar::<_, bool>(
        r#"
        SELECT
          EXISTS (
            SELECT 1 FROM user_access_role_assignments a
            JOIN access_roles r ON r.id=a.role_id AND r.company_id=a.company_id AND r.is_active
            JOIN access_role_capabilities rc ON rc.role_id=r.id
            JOIN access_capabilities c ON c.id=rc.capability_id AND c.key='config.manage'
            WHERE a.company_id=$1 AND a.user_id=$2 AND a.is_active
              AND (a.starts_at IS NULL OR a.starts_at<=now())
              AND (a.ends_at IS NULL OR a.ends_at>now())
              AND r.default_scope IN ('company','global')
          )
          OR EXISTS (
            SELECT 1 FROM user_responsibility_assignments a
            JOIN operational_responsibilities r ON r.id=a.responsibility_id AND r.company_id=a.company_id AND r.is_active
            JOIN responsibility_capabilities rc ON rc.responsibility_id=r.id
            JOIN access_capabilities c ON c.id=rc.capability_id AND c.key='config.manage'
            WHERE a.company_id=$1 AND a.user_id=$2 AND a.is_active
              AND (a.starts_at IS NULL OR a.starts_at<=now())
              AND (a.ends_at IS NULL OR a.ends_at>now())
              AND (r.default_scope IN ('company','global')
                   OR (r.default_scope='team' AND r.team_id IS NOT NULL))
              AND NOT EXISTS (
                SELECT 1 FROM coverage_plans cp JOIN coverage_assignments ca ON ca.coverage_plan_id=cp.id
                WHERE cp.company_id=$1 AND cp.absent_user_id=$2 AND cp.status='active'
                  AND ca.mode='replace' AND ca.responsibility_id=r.id
                  AND cp.starts_at<=now() AND cp.ends_at>now()
              )
          )
          OR EXISTS (
            SELECT 1 FROM coverage_plans cp
            JOIN coverage_assignments ca ON ca.coverage_plan_id=cp.id
            JOIN operational_responsibilities r ON r.id=ca.responsibility_id AND r.company_id=cp.company_id AND r.is_active
            JOIN responsibility_capabilities rc ON rc.responsibility_id=r.id
            JOIN access_capabilities c ON c.id=rc.capability_id AND c.key='config.manage'
            WHERE cp.company_id=$1 AND cp.status='active' AND ca.target_user_id=$2
              AND cp.starts_at<=now() AND cp.ends_at>now()
              AND (r.default_scope IN ('company','global')
                   OR (r.default_scope='team' AND r.team_id IS NOT NULL))
              AND (ca.mode<>'read_only' OR c.action IN ('view','view_own','view_team','view_company'))
          )
    "#,
    )
    .bind(company_id as i32)
    .bind(&user_id)
    .fetch_one(&state.db)
    .await
    .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;

    if allowed {
        Ok((company_id as i32, user_id))
    } else {
        Err(failure(
            StatusCode::FORBIDDEN,
            "Permissão necessária: config.manage.",
        ))
    }
}

async fn recalculate_taxes(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> ApiResult<Value> {
    let (company_id, actor) = authorize_write(&state, &headers).await?;
    let mut tx = state
        .db
        .begin()
        .await
        .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;

    let before = config_snapshot(&mut tx, company_id).await?;

    let today = Local::now().date_naive();
    let end_date = today;
    let start_date = end_date - Duration::days(30);

    let sales_rows = sqlx::query(
        r#"
        SELECT id, total_value::float8 AS total_value, channel, status, real_freight::float8 AS real_freight
        FROM sales
        WHERE company_id=$1 AND issue_date >= $2 AND issue_date <= $3
        ORDER BY id
        "#,
    )
    .bind(company_id)
    .bind(start_date)
    .bind(end_date)
    .fetch_all(&mut *tx)
    .await
    .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;

    let mut valid_sales = Vec::new();
    let mut channel_sales: Vec<(String, f64)> = Vec::new();
    let mut channel_index: HashMap<String, usize> = HashMap::new();
    let mut total_sales = 0.0_f64;

    for row in sales_rows {
        let status: Option<String> = row.try_get("status").ok().flatten();
        if !is_sale_status_valid(status.as_deref()) {
            continue;
        }
        let total_value = row
            .try_get::<Option<f64>, _>("total_value")
            .ok()
            .flatten()
            .unwrap_or(0.0);
        if total_value <= 0.0 {
            continue;
        }
        let id: i32 = row
            .try_get("id")
            .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;
        let channel: Option<String> = row.try_get("channel").ok().flatten();
        let real_freight: Option<f64> = row.try_get("real_freight").ok().flatten();

        let raw_ch = channel
            .as_deref()
            .filter(|s| !s.is_empty())
            .unwrap_or("Outros")
            .replace(" ANIMO SHOP", "")
            .trim()
            .to_uppercase();
        let weight_channel = if raw_ch.is_empty() {
            "OUTROS".to_owned()
        } else {
            raw_ch
        };
        if let Some(&idx) = channel_index.get(&weight_channel) {
            channel_sales[idx].1 += total_value;
        } else {
            channel_index.insert(weight_channel.clone(), channel_sales.len());
            channel_sales.push((weight_channel, total_value));
        }
        total_sales += total_value;
        valid_sales.push(SaleRow {
            id,
            total_value,
            channel,
            real_freight,
        });
    }

    if total_sales == 0.0 {
        return Err(failure(
            StatusCode::BAD_REQUEST,
            "Sem vendas nos últimos 30 dias para calcular média ponderada.",
        ));
    }

    let configs = load_financial_configs(&mut tx, company_id).await?;
    let product_weights = load_product_weights(&mut tx, company_id).await?;

    let sale_ids: Vec<i32> = valid_sales.iter().map(|s| s.id).collect();
    let mut items_by_sale: HashMap<i32, Vec<SaleItemRow>> = HashMap::new();
    if !sale_ids.is_empty() {
        let item_rows = sqlx::query(
            r#"
            SELECT sale_id, code, quantity::float8 AS quantity, price::float8 AS price, real_commission::float8 AS real_commission
            FROM sale_items
            WHERE company_id=$1 AND sale_id=ANY($2)
            ORDER BY id
            "#,
        )
        .bind(company_id)
        .bind(&sale_ids)
        .fetch_all(&mut *tx)
        .await
        .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;

        for row in item_rows {
            let sale_id: Option<i32> = row.try_get("sale_id").ok().flatten();
            let Some(sale_id) = sale_id else {
                continue;
            };
            items_by_sale.entry(sale_id).or_default().push(SaleItemRow {
                code: row.try_get("code").ok().flatten(),
                quantity: row
                    .try_get::<Option<f64>, _>("quantity")
                    .ok()
                    .flatten()
                    .unwrap_or(0.0),
                price: row
                    .try_get::<Option<f64>, _>("price")
                    .ok()
                    .flatten()
                    .unwrap_or(0.0),
                real_commission: row.try_get("real_commission").ok().flatten(),
            });
        }
    }

    let mut total_commission_brl = 0.0_f64;
    let mut total_freight_brl = 0.0_f64;

    for sale in &valid_sales {
        let sale_total = sale.total_value;
        let channel_name = sale.channel.as_deref().unwrap_or("");
        let sale_items = items_by_sale.get(&sale.id);

        if let Some(items) = sale_items.filter(|items| !items.is_empty()) {
            let raw_items_sum: f64 = items.iter().map(|si| si.price * si.quantity).sum();
            let item_count = items.len() as f64;
            for si in items {
                let qty = si.quantity;
                let raw_rev = si.price * qty;
                let share = if raw_items_sum > 0.0 {
                    raw_rev / raw_items_sum
                } else {
                    1.0 / item_count
                };
                let item_rev = sale_total * share;
                let sku_key = si.code.as_deref().unwrap_or("").trim();
                let weight_kg = if sku_key.is_empty() {
                    None
                } else {
                    product_weights.get(sku_key).copied()
                };
                let (commission, erp_subsidy, freight) = compute_commission_and_freight(
                    item_rev,
                    qty,
                    channel_name,
                    share,
                    &configs,
                    si.real_commission,
                    sale.real_freight,
                    weight_kg,
                );
                total_commission_brl += (commission - erp_subsidy).max(0.0);
                total_freight_brl += freight;
            }
        } else {
            let (commission, erp_subsidy, freight) = compute_commission_and_freight(
                sale_total,
                1.0,
                channel_name,
                1.0,
                &configs,
                None,
                sale.real_freight,
                None,
            );
            total_commission_brl += (commission - erp_subsidy).max(0.0);
            total_freight_brl += freight;
        }
    }

    let new_global_commission = (total_commission_brl / total_sales) * 100.0;
    let new_global_freight = (total_freight_brl / total_sales) * 100.0;

    let commission_rounded = round_py(new_global_commission, 2);
    let freight_rounded = round_py(new_global_freight, 2);
    let commission_str = format_py_float(commission_rounded);

    let mut weights_sorted = channel_sales.clone();
    weights_sorted.sort_by(|a, b| b.1.total_cmp(&a.1));
    let weights_desc = weights_sorted
        .iter()
        .filter(|(_, rev)| (*rev / total_sales) > 0.05)
        .map(|(ch, rev)| {
            let pct = format_py_float(round_py((*rev / total_sales) * 100.0, 1));
            format!("{ch} {pct}%")
        })
        .collect::<Vec<_>>()
        .join(", ");

    let mut weights_map = Map::new();
    for (ch, rev) in &channel_sales {
        weights_map.insert(ch.clone(), json!(round_py((*rev / total_sales) * 100.0, 1)));
    }
    let weights_value = Value::Object(weights_map);

    upsert_config(
        &mut tx,
        company_id,
        "commission_percent",
        &commission_str,
        &format!("Comissão global padrão (Média Ponderada: {weights_desc})"),
    )
    .await?;
    // Preserve the Python endpoint's observed persistence: its temporary
    // SQLModel session autoflushes commission during the next lookup, but the
    // final pending freight write is not flushed before the session is dropped.

    let after = config_snapshot(&mut tx, company_id).await?;
    let changes = json!({
        "commission_percent": {
            "before": before.get("commission_percent"),
            "after": after.get("commission_percent"),
        },
        "freight_percent": {
            "before": before.get("freight_percent"),
            "after": after.get("freight_percent"),
        }
    });
    let metadata = json!({
        "route": "config",
        "source": "weighted_sales_30_days",
        "weights": &weights_value,
    });

    insert_audit_event(
        &mut tx,
        &headers,
        company_id,
        &actor,
        changes,
        metadata,
    )
    .await?;

    tx.commit()
        .await
        .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;

    Ok(Json(json!({
        "success": true,
        "commission_percent": commission_rounded,
        "freight_percent": freight_rounded,
        "weights": weights_value,
    })))
}

async fn config_snapshot(
    tx: &mut Transaction<'_, Postgres>,
    company_id: i32,
) -> Result<HashMap<String, String>, (StatusCode, Json<Value>)> {
    let keys: Vec<&str> = TAX_CONFIG_KEYS.to_vec();
    let rows = sqlx::query(
        "SELECT key, value FROM app_config WHERE company_id=$1 AND key=ANY($2) FOR UPDATE",
    )
    .bind(company_id)
    .bind(&keys)
    .fetch_all(&mut **tx)
    .await
    .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;

    let mut out = HashMap::new();
    for row in rows {
        let key: String = row
            .try_get("key")
            .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;
        let value: String = row
            .try_get("value")
            .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;
        out.insert(key, value);
    }
    Ok(out)
}

async fn load_financial_configs(
    tx: &mut Transaction<'_, Postgres>,
    company_id: i32,
) -> Result<FinancialConfigs, (StatusCode, Json<Value>)> {
    let rows = sqlx::query("SELECT key, value FROM app_config WHERE company_id=$1")
        .bind(company_id)
        .fetch_all(&mut **tx)
        .await
        .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;

    let mut pairs = Vec::with_capacity(rows.len());
    for row in rows {
        let key: String = row
            .try_get("key")
            .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;
        let value: String = row
            .try_get("value")
            .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;
        pairs.push((key, value));
    }
    Ok(FinancialConfigs::from_rows(pairs))
}

async fn load_product_weights(
    tx: &mut Transaction<'_, Postgres>,
    company_id: i32,
) -> Result<HashMap<String, f64>, (StatusCode, Json<Value>)> {
    let has_table = sqlx::query_scalar::<_, bool>(
        "SELECT to_regclass('product_profiles') IS NOT NULL",
    )
    .fetch_one(&mut **tx)
    .await
    .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;

    if !has_table {
        return Ok(HashMap::new());
    }

    let rows = sqlx::query(
        r#"
        SELECT product_sku,
               weight_kg::float8 AS weight_kg,
               length_cm::float8 AS length_cm,
               width_cm::float8 AS width_cm,
               height_cm::float8 AS height_cm
        FROM product_profiles
        WHERE company_id=$1
        "#,
    )
    .bind(company_id)
    .fetch_all(&mut **tx)
    .await
    .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;

    let mut weights = HashMap::new();
    for row in rows {
        let sku: Option<String> = row.try_get("product_sku").ok().flatten();
        let Some(sku) = sku.filter(|s| !s.is_empty()) else {
            continue;
        };
        let weight_kg: Option<f64> = row.try_get("weight_kg").ok().flatten();
        let length_cm: Option<f64> = row.try_get("length_cm").ok().flatten();
        let width_cm: Option<f64> = row.try_get("width_cm").ok().flatten();
        let height_cm: Option<f64> = row.try_get("height_cm").ok().flatten();

        if let Some(billed) = resolve_billed_weight_kg(weight_kg, length_cm, width_cm, height_cm)
        {
            if billed > 0.0 {
                weights.insert(sku.trim().to_owned(), billed);
            }
        }
    }
    Ok(weights)
}

async fn upsert_config(
    tx: &mut Transaction<'_, Postgres>,
    company_id: i32,
    key: &str,
    value: &str,
    description: &str,
) -> Result<(), (StatusCode, Json<Value>)> {
    sqlx::query(
        r#"
        INSERT INTO app_config(company_id, key, value, description)
        VALUES($1, $2, $3, $4)
        ON CONFLICT(company_id, key) DO UPDATE SET
          value = EXCLUDED.value,
          description = EXCLUDED.description
        "#,
    )
    .bind(company_id)
    .bind(key)
    .bind(value)
    .bind(description)
    .execute(&mut **tx)
    .await
    .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;
    Ok(())
}

async fn insert_audit_event(
    tx: &mut Transaction<'_, Postgres>,
    headers: &HeaderMap,
    company_id: i32,
    actor: &str,
    changes: Value,
    metadata: Value,
) -> Result<(), (StatusCode, Json<Value>)> {
    let request_id = headers
        .get("rndr-id")
        .or_else(|| headers.get("x-request-id"))
        .and_then(|v| v.to_str().ok())
        .filter(|value| {
            !value.is_empty()
                && value.len() <= 128
                && value
                    .chars()
                    .all(|c| c.is_ascii_alphanumeric() || "._:-".contains(c))
        })
        .map(str::to_owned)
        .unwrap_or_else(generated_request_id);
    let deployment_sha = ["RENDER_GIT_COMMIT", "GITHUB_SHA", "DEPLOYMENT_SHA"]
        .iter()
        .filter_map(|name| std::env::var(name).ok())
        .find(|value| {
            !value.is_empty()
                && value.len() <= 64
                && value
                    .chars()
                    .all(|c| c.is_ascii_alphanumeric() || ".-_".contains(c))
        });

    sqlx::query(
        r#"
        INSERT INTO audit_events(
            occurred_at, company_id, actor_type, actor_id, actor_name_snapshot,
            action, entity_type, entity_id, entity_label_snapshot, outcome,
            changes_json, metadata_json, source_client, request_id, deployment_sha, created_at
        )
        VALUES(
            now(), $1, 'user', $2, (SELECT name FROM "user" WHERE id=$2),
            'configuration.taxes_recalculated', 'app_config', NULL, 'commission_percent,freight_percent', 'success',
            $3, $4, 'web', $5, $6, now()
        )
        "#,
    )
    .bind(company_id)
    .bind(actor)
    .bind(changes.to_string())
    .bind(metadata.to_string())
    .bind(request_id)
    .bind(deployment_sha)
    .execute(&mut **tx)
    .await
    .map_err(|_| failure(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;

    Ok(())
}

fn generated_request_id() -> String {
    let mut bytes = [0_u8; 16];
    if getrandom::getrandom(&mut bytes).is_ok() {
        bytes[6] = (bytes[6] & 0x0f) | 0x40;
        bytes[8] = (bytes[8] & 0x3f) | 0x80;
        format!(
            "{:02x}{:02x}{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}{:02x}{:02x}{:02x}{:02x}",
            bytes[0], bytes[1], bytes[2], bytes[3],
            bytes[4], bytes[5],
            bytes[6], bytes[7],
            bytes[8], bytes[9],
            bytes[10], bytes[11], bytes[12], bytes[13], bytes[14], bytes[15]
        )
    } else {
        format!(
            "config-{}",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or_default()
        )
    }
}

fn is_sale_status_valid(status: Option<&str>) -> bool {
    let normalized = status.unwrap_or("").trim().to_uppercase();
    if EXCLUDED_SALE_STATUSES.contains(&normalized.as_str()) {
        return false;
    }
    !EXCLUDED_SALE_STATUS_TOKENS
        .iter()
        .any(|token| normalized.contains(token))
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

fn json_f64(value: &Value) -> Option<f64> {
    match value {
        Value::Number(num) => num.as_f64().filter(|v| v.is_finite()),
        Value::String(s) => s.trim().parse::<f64>().ok().filter(|v| v.is_finite()),
        _ => None,
    }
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
                None => continue,
            },
            None => true,
        };
        let max_ok = match obj.get("maxPrice").filter(|v| !v.is_null()) {
            Some(v) => match json_f64(v) {
                Some(max_price) => price <= max_price,
                None => continue,
            },
            None => true,
        };
        if min_ok && max_ok {
            return Some(obj.clone());
        }
    }
    None
}

fn resolve_commission(
    unit_price: f64,
    quantity: f64,
    channel_name: &str,
    configs: &FinancialConfigs,
    real_commission: Option<f64>,
) -> f64 {
    if let Some(real) = real_commission {
        return real.abs();
    }
    if unit_price <= 0.0 || quantity <= 0.0 {
        return 0.0;
    }

    let (commission_percent, fixed_fee, pix_subsidy_percent) =
        if let Some(rule) = find_matching_commission_rule(unit_price, channel_name, configs) {
            (
                rule.get("percent").and_then(json_f64).unwrap_or(0.0),
                rule.get("fixedFee").and_then(json_f64).unwrap_or(0.0),
                rule.get("pixSubsidyPercent")
                    .and_then(json_f64)
                    .unwrap_or(0.0),
            )
        } else {
            let config_ch = normalize_channel_for_config(channel_name);
            let default_comm = configs.number("commission_percent", 0.0);
            (
                configs.number(&format!("marketplace_{config_ch}_commission"), default_comm),
                0.0,
                0.0,
            )
        };

    let unit_commission = (unit_price * (commission_percent / 100.0))
        + fixed_fee
        + (unit_price * (pix_subsidy_percent / 100.0));
    unit_commission * quantity
}

fn resolve_erp_subsidy_credit(
    item_total: f64,
    channel_name: &str,
    configs: &FinancialConfigs,
    real_commission: Option<f64>,
    unit_price: f64,
) -> f64 {
    if real_commission.is_some() || item_total <= 0.0 {
        return 0.0;
    }

    let mut raw_rate: Option<f64> = None;
    if unit_price > 0.0 {
        if let Some(rule) = find_matching_commission_rule(unit_price, channel_name, configs) {
            if let Some(val) = rule.get("erpSubsidyPercent").filter(|v| !v.is_null()) {
                raw_rate = Some(json_f64(val).unwrap_or(0.0));
            }
        }
    }

    let subsidy_pct = raw_rate
        .unwrap_or_else(|| {
            let config_ch = normalize_channel_for_config(channel_name);
            configs.number(&format!("marketplace_{config_ch}_erp_subsidy"), 0.0)
        })
        .max(0.0);

    if subsidy_pct <= 0.0 {
        0.0
    } else {
        item_total * (subsidy_pct / 100.0)
    }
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
    weight_kg: f64,
    config_ch: &str,
    configs: &FinancialConfigs,
) -> Option<f64> {
    if weight_kg <= 0.0 || unit_price <= 0.0 {
        return None;
    }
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
            .and_then(json_f64)
            .unwrap_or(0.0);
        let mb = b
            .get("minPrice")
            .and_then(json_f64)
            .unwrap_or(0.0);
        ma.total_cmp(&mb)
    });
    weight_rows.sort_by(|a, b| {
        let wa = a
            .get("minWeightKg")
            .and_then(json_f64)
            .unwrap_or(0.0);
        let wb = b
            .get("minWeightKg")
            .and_then(json_f64)
            .unwrap_or(0.0);
        wa.total_cmp(&wb)
    });

    let first_min_price = price_tiers[0]
        .get("minPrice")
        .and_then(json_f64)
        .unwrap_or(0.0);
    if unit_price < first_min_price {
        return Some(0.0);
    }

    let mut tier_idx = 0usize;
    for (idx, tier) in price_tiers.iter().enumerate() {
        let min_price = tier.get("minPrice").and_then(json_f64).unwrap_or(0.0);
        if unit_price >= min_price {
            tier_idx = idx;
        } else {
            break;
        }
    }

    let mut matched_row = &weight_rows[0];
    for row in &weight_rows {
        let min_weight = row.get("minWeightKg").and_then(json_f64).unwrap_or(0.0);
        if weight_kg >= min_weight {
            matched_row = row;
        } else {
            break;
        }
    }

    let values = matched_row.get("values")?.as_array()?;
    let val = values.get(tier_idx)?;
    Some(json_f64(val).unwrap_or(0.0))
}

fn resolve_freight(
    item_total: f64,
    revenue_ratio: f64,
    configs: &FinancialConfigs,
    channel_name: &str,
    real_freight: Option<f64>,
    unit_price: f64,
    quantity: f64,
    weight_kg: Option<f64>,
) -> f64 {
    if let Some(real) = real_freight {
        return real.abs() * revenue_ratio;
    }
    let config_ch = normalize_channel_for_config(channel_name);
    let default_freight = configs.number("freight_percent", 0.0);
    let freight_rate =
        configs.number(&format!("marketplace_{config_ch}_freight"), default_freight) / 100.0;

    if let Some(weight) = weight_kg.filter(|w| *w > 0.0) {
        if let Some(rule_unit_freight) =
            resolve_freight_rule_amount(unit_price, weight, &config_ch, configs)
        {
            return rule_unit_freight * (if quantity > 0.0 { quantity } else { 1.0 });
        }
    }

    item_total * freight_rate
}

fn compute_commission_and_freight(
    item_revenue: f64,
    quantity: f64,
    channel_name: &str,
    revenue_ratio: f64,
    configs: &FinancialConfigs,
    real_commission: Option<f64>,
    real_freight: Option<f64>,
    weight_kg: Option<f64>,
) -> (f64, f64, f64) {
    let unit_price = if quantity > 0.0 {
        item_revenue / quantity
    } else {
        0.0
    };
    let commission =
        resolve_commission(unit_price, quantity, channel_name, configs, real_commission);
    let erp_subsidy = resolve_erp_subsidy_credit(
        item_revenue,
        channel_name,
        configs,
        real_commission,
        unit_price,
    );
    let freight = resolve_freight(
        item_revenue,
        revenue_ratio,
        configs,
        channel_name,
        real_freight,
        unit_price,
        quantity,
        weight_kg,
    );
    (commission, erp_subsidy, freight)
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

fn format_py_float(val: f64) -> String {
    let v = if val == 0.0 { 0.0 } else { val };
    if v.fract() == 0.0 {
        format!("{v:.1}")
    } else {
        v.to_string()
    }
}
