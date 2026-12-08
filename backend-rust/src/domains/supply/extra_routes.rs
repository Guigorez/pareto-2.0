//! Remaining supply routes: ABC/XYZ analysis, payment forecast, container
//! linking, and trailing-slash aliases for purchase operations.

use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use chrono::{Datelike, NaiveDateTime};
use serde::Deserialize;
use serde_json::{json, Map, Value};
use sqlx::{Postgres, Row, Transaction};
use std::{
    collections::{HashMap, HashSet},
    sync::Arc,
};

use crate::{authenticate, authorized_actor, AppState};

const OPERATION_ALLOWED_FIELDS: &[&str] = &[
    "name",
    "description",
    "invoice_number",
    "incoterms",
    "status",
    "container_type",
    "calculation_mode",
    "dispatch_company",
    "dispatch_assessor",
    "dispatch_port",
    "dispatch_destination",
    "exchange_rate",
    "freight_value",
    "insurance_value",
    "thc_value",
    "siscomex_value",
    "extra_cost",
    "financeiro_pct_primeiro",
    "financeiro_pct_segundo",
    "date_planning",
    "date_negociacao",
    "date_fabricacao",
    "date_estufagem",
    "date_embarcado",
    "date_transporte",
    "date_aduana",
    "date_entregue",
    "date_primeiro_pagamento",
    "date_segundo_pagamento",
    "date_nacionalizacao",
    "freight_agent_fee",
    "merchant_marine_tax",
    "storage_fee",
    "li_licensing_fee",
    "li_emission_fee",
    "pro_employment_fund",
    "customs_broker_fee",
    "national_transport_cost",
    "lisa_reception_fee",
    "icms_fixed_cost",
    "inspection_fee",
    "advisory_fee",
    "custom_costs",
    "document_overrides",
];

const OPERATION_DATE_FIELDS: &[&str] = &[
    "date_planning",
    "date_negociacao",
    "date_fabricacao",
    "date_estufagem",
    "date_embarcado",
    "date_transporte",
    "date_aduana",
    "date_entregue",
    "date_primeiro_pagamento",
    "date_segundo_pagamento",
    "date_nacionalizacao",
];

const OPERATION_NUMERIC_DEFAULTS: &[(&str, f64)] = &[
    ("exchange_rate", 1.0),
    ("freight_value", 0.0),
    ("insurance_value", 0.0),
    ("thc_value", 0.0),
    ("siscomex_value", 0.0),
    ("extra_cost", 0.0),
    ("financeiro_pct_primeiro", 100.0),
    ("financeiro_pct_segundo", 0.0),
    ("freight_agent_fee", 0.0),
    ("merchant_marine_tax", 0.0),
    ("storage_fee", 0.0),
    ("li_licensing_fee", 0.0),
    ("li_emission_fee", 0.0),
    ("pro_employment_fund", 0.0),
    ("customs_broker_fee", 0.0),
    ("national_transport_cost", 0.0),
    ("lisa_reception_fee", 0.0),
    ("icms_fixed_cost", 0.0),
    ("inspection_fee", 0.0),
    ("advisory_fee", 0.0),
    ("other_customs_expenses", 0.0),
    ("prejuizo_estimado", 0.0),
    ("cbm_base", 0.0),
];

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/inventory/abc-xyz-analysis", get(abc_xyz_analysis))
        .route(
            "/api/v1/purchase/operations/forecast/payments",
            get(forecast_payments),
        )
        .route(
            "/api/v1/purchase/operations/:operation_id/containers/:container_id",
            post(link_container),
        )
        .route(
            "/api/v1/purchase/operations/",
            get(list_operations).post(create_operation),
        )
}

fn error(status: StatusCode, detail: impl Into<String>) -> Response {
    (status, Json(json!({ "detail": detail.into() }))).into_response()
}

fn internal() -> Response {
    error(StatusCode::INTERNAL_SERVER_ERROR, "internal server error")
}

fn not_found(detail: &str) -> Response {
    error(StatusCode::NOT_FOUND, detail)
}

fn validation_error(path: &str, detail: Value) -> Response {
    (
        StatusCode::UNPROCESSABLE_ENTITY,
        Json(json!({
            "message": "Erro de valida\u{00e7}\u{00e3}o",
            "detail": [detail],
            "path": path,
        })),
    )
        .into_response()
}

fn db_error(err: sqlx::Error) -> Response {
    if let sqlx::Error::Database(database_error) = &err {
        tracing::error!(
            code = ?database_error.code(),
            table = ?database_error.table(),
            constraint = ?database_error.constraint(),
            "supply extra route database operation failed"
        );
    } else {
        tracing::error!(%err, "supply extra route database operation failed");
    }
    internal()
}

async fn write_context(headers: &HeaderMap, state: &AppState) -> Result<(i64, String), Response> {
    let actor = authorized_actor(headers, state)
        .await
        .map_err(IntoResponse::into_response)?;
    if !actor.is_superuser {
        let subject = authenticate(headers, state)
            .await
            .map_err(IntoResponse::into_response)?;
        super::require_explicit_capability(
            &state.db,
            actor.company_id,
            &subject,
            "procurement.operations_manage",
        )
        .await
        .map_err(|response| {
            if response.status() == StatusCode::FORBIDDEN {
                error(
                    StatusCode::FORBIDDEN,
                    "Permiss\u{00e3}o necess\u{00e1}ria: procurement.operations_manage.",
                )
            } else {
                response
            }
        })?;
    }
    Ok((actor.company_id, actor.user_id))
}

fn header_request_id(headers: &HeaderMap) -> Option<String> {
    headers
        .get("x-request-id")
        .and_then(|v| v.to_str().ok())
        .map(|v| v.chars().take(128).collect::<String>())
}

async fn record_audit(
    tx: &mut Transaction<'_, Postgres>,
    company_id: i64,
    actor_id: &str,
    headers: &HeaderMap,
    action: &str,
    entity_type: &str,
    entity_id: i64,
    entity_label: Option<&str>,
    changes: Value,
) -> Result<(), Response> {
    sqlx::query(
        r#"INSERT INTO audit_events
           (occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,
            entity_id,entity_label_snapshot,outcome,changes_json,source_client,request_id,created_at)
           VALUES(now() AT TIME ZONE 'UTC',$1,'user',$2,(SELECT name FROM "user" WHERE id=$2),$3,$4,
            $5,$6,'success',$7,'web',$8,now() AT TIME ZONE 'UTC')"#,
    )
    .bind(company_id)
    .bind(actor_id)
    .bind(action)
    .bind(entity_type)
    .bind(entity_id.to_string())
    .bind(entity_label)
    .bind(changes.to_string())
    .bind(header_request_id(headers))
    .execute(&mut **tx)
    .await
    .map_err(db_error)?;
    Ok(())
}

// ---------------------------------------------------------------------------
// 1. GET /api/v1/inventory/abc-xyz-analysis
// ---------------------------------------------------------------------------

#[derive(Debug, Deserialize)]
struct AbcXyzQuery {
    months: Option<String>,
}

fn validated_months(raw: Option<&str>) -> Result<i64, Response> {
    const PATH: &str = "/api/v1/inventory/abc-xyz-analysis";
    let Some(raw) = raw else {
        return Ok(6);
    };
    let parsed = raw.parse::<i64>();
    let err = match parsed {
        Ok(value) if value <= 0 => Some(json!({
            "loc": ["query", "months"],
            "msg": "Input should be greater than 0",
            "type": "greater_than",
        })),
        Ok(value) if value > 24 => Some(json!({
            "loc": ["query", "months"],
            "msg": "Input should be less than or equal to 24",
            "type": "less_than_equal",
        })),
        Err(_) => Some(json!({
            "loc": ["query", "months"],
            "msg": "Input should be a valid integer, unable to parse string as an integer",
            "type": "int_parsing",
        })),
        _ => None,
    };
    if let Some(detail) = err {
        return Err(validation_error(PATH, detail));
    }
    parsed.map_err(|_| internal())
}

fn json_f64(value: Option<&Value>) -> f64 {
    match value {
        Some(Value::Number(n)) => n.as_f64().unwrap_or(0.0),
        Some(Value::String(s)) => s.trim().parse::<f64>().unwrap_or(0.0),
        Some(Value::Bool(b)) => {
            if *b {
                1.0
            } else {
                0.0
            }
        }
        _ => 0.0,
    }
}

fn json_code_str(value: Option<&Value>) -> String {
    match value {
        Some(Value::String(s)) => s.trim().to_owned(),
        Some(Value::Number(n)) => n.to_string(),
        Some(Value::Bool(true)) => "True".to_owned(),
        _ => String::new(),
    }
}

fn clean_zero(v: f64) -> f64 {
    if v == 0.0 {
        0.0
    } else {
        v
    }
}

fn round_decimals(v: f64, decimals: i32) -> f64 {
    let factor = 10_f64.powi(decimals);
    clean_zero((v * factor).round() / factor)
}

fn abc_xyz_strategy(abc: &str, xyz: &str) -> &'static str {
    match (abc, xyz) {
        ("A", "X") => "Estoque alto, recompra autom\u{00e1}tica",
        ("A", "Y") => "Estoque m\u{00e9}dio, monitorar quinzenal",
        ("A", "Z") => "Estoque sob demanda com buffer de seguran\u{00e7}a",
        ("B", "X") => "Estoque m\u{00e9}dio, recompra peri\u{00f3}dica",
        ("B", "Y") => "Revisar quinzenalmente",
        ("B", "Z") => "Estoque sob demanda",
        ("C", "X") => "Estoque m\u{00ed}nimo",
        ("C", "Y") => "Estoque sob demanda",
        ("C", "Z") => "Avaliar descontinua\u{00e7}\u{00e3}o (baixo giro e err\u{00e1}tico)",
        _ => "Sem estrat\u{00e9}gia definida",
    }
}

struct NormalizedSaleItem {
    code: Option<String>,
    name: Option<String>,
    quantity: f64,
    price: f64,
}

#[derive(Default)]
struct ProductStats {
    sku: String,
    name: String,
    revenue: f64,
    weekly_sales: HashMap<i64, f64>,
}

async fn abc_xyz_analysis(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(query): Query<AbcXyzQuery>,
) -> Result<Response, Response> {
    let company_id = super::ctx(&headers, &state).await?;
    let months = validated_months(query.months.as_deref())?;

    let end_date = chrono::Local::now().date_naive();
    let start_date = end_date - chrono::Duration::days(months * 30);
    let total_weeks = ((end_date - start_date).num_days() / 7 + 1).max(1) as usize;

    let inv_rows = sqlx::query(
        r#"SELECT material_id::bigint AS material_id,
                  product_name,
                  quantity::float8 AS quantity,
                  cost_price::float8 AS cost_price
           FROM inventory
           WHERE company_id=$1
           ORDER BY id"#,
    )
    .bind(company_id)
    .fetch_all(&state.db)
    .await
    .map_err(db_error)?;

    let mut inventory_dict: HashMap<String, (f64, f64)> = HashMap::new();
    for row in inv_rows {
        let material_id: i64 = row.try_get("material_id").unwrap_or_default();
        let product_name: String = row.try_get("product_name").unwrap_or_default();
        let qty: f64 = row.try_get("quantity").unwrap_or(0.0);
        let cost: f64 = row.try_get("cost_price").unwrap_or(0.0);
        inventory_dict.insert(material_id.to_string(), (qty, cost));
        let trimmed = product_name.trim();
        if !trimmed.is_empty() {
            inventory_dict.insert(trimmed.to_owned(), (qty, cost));
        }
    }

    let hidden_rows = sqlx::query_scalar::<_, i64>(
        r#"SELECT DISTINCT i.material_id::bigint
           FROM inventory i
           JOIN product_profiles p
             ON p.company_id = i.company_id
            AND trim(p.product_sku) = i.sku
           WHERE i.company_id=$1
             AND p.is_hidden=true
             AND p.product_sku IS NOT NULL"#,
    )
    .bind(company_id)
    .fetch_all(&state.db)
    .await
    .map_err(db_error)?;
    let hidden_ids: HashSet<String> = hidden_rows.into_iter().map(|m| m.to_string()).collect();

    let sales_rows = sqlx::query(
        r#"SELECT id::bigint AS id, issue_date, items
           FROM sales
           WHERE company_id=$1 AND issue_date >= $2
           ORDER BY id"#,
    )
    .bind(company_id)
    .bind(start_date)
    .fetch_all(&state.db)
    .await
    .map_err(db_error)?;

    let sale_ids: Vec<i64> = sales_rows
        .iter()
        .filter_map(|r| r.try_get::<i64, _>("id").ok())
        .collect();

    let mut sale_items_map: HashMap<i64, Vec<NormalizedSaleItem>> = HashMap::new();
    if !sale_ids.is_empty() {
        for chunk in sale_ids.chunks(500) {
            let chunk_vec: Vec<i64> = chunk.to_vec();
            let item_rows = sqlx::query(
                r#"SELECT sale_id::bigint AS sale_id,
                          code,
                          name,
                          quantity::float8 AS quantity,
                          price::float8 AS price
                   FROM sale_items
                   WHERE company_id=$1 AND sale_id = ANY($2)
                   ORDER BY id"#,
            )
            .bind(company_id)
            .bind(&chunk_vec)
            .fetch_all(&state.db)
            .await
            .map_err(db_error)?;
            for row in item_rows {
                let sale_id: i64 = row.try_get("sale_id").unwrap_or_default();
                sale_items_map
                    .entry(sale_id)
                    .or_default()
                    .push(NormalizedSaleItem {
                        code: row.try_get("code").ok().flatten(),
                        name: row.try_get("name").ok().flatten(),
                        quantity: row.try_get("quantity").unwrap_or(0.0),
                        price: row.try_get("price").unwrap_or(0.0),
                    });
            }
        }
    }

    let mut product_index: HashMap<String, usize> = HashMap::new();
    let mut products: Vec<ProductStats> = Vec::new();

    for sale in sales_rows {
        let sale_id: i64 = sale.try_get("id").unwrap_or_default();
        let issue_date: chrono::NaiveDate = sale.try_get("issue_date").unwrap_or(start_date);
        let week_index = (issue_date - start_date).num_days().div_euclid(7);

        if let Some(normalized) = sale_items_map.get(&sale_id) {
            for item in normalized {
                let sku = item.code.as_deref().unwrap_or("").trim().to_owned();
                let name = match item.name.as_deref() {
                    Some(n) if !n.is_empty() => n.trim().to_owned(),
                    _ => "Produto Desconhecido".to_owned(),
                };
                let qty = item.quantity;
                let revenue = item.price * item.quantity;
                accumulate_product_sale(
                    &sku,
                    &name,
                    revenue,
                    qty,
                    week_index,
                    &hidden_ids,
                    &mut product_index,
                    &mut products,
                );
            }
        } else {
            let raw_items: String = sale.try_get("items").unwrap_or_default();
            let parsed_items = match serde_json::from_str::<Value>(&raw_items) {
                Ok(Value::Array(arr)) => arr,
                Ok(Value::Object(obj)) if !obj.is_empty() => vec![Value::Object(obj)],
                _ => Vec::new(),
            };
            for item in parsed_items {
                let sku = json_code_str(item.get("code"));
                let name = item
                    .get("name")
                    .and_then(Value::as_str)
                    .filter(|s| !s.is_empty())
                    .unwrap_or("Produto Desconhecido")
                    .trim()
                    .to_owned();
                let qty = json_f64(item.get("quantity"));
                let total = json_f64(item.get("total"));
                let price = json_f64(item.get("price"));
                let revenue = if total != 0.0 { total } else { price * qty };
                accumulate_product_sale(
                    &sku,
                    &name,
                    revenue,
                    qty,
                    week_index,
                    &hidden_ids,
                    &mut product_index,
                    &mut products,
                );
            }
        }
    }

    products.sort_by(|a, b| b.revenue.total_cmp(&a.revenue));

    let total_revenue: f64 = products.iter().map(|p| p.revenue).sum();
    let mut accumulated_revenue = 0.0_f64;
    let mut results = Vec::with_capacity(products.len());

    for stats in products {
        accumulated_revenue += stats.revenue;
        let share = if total_revenue > 0.0 {
            accumulated_revenue / total_revenue
        } else {
            1.0
        };
        let abc = if share <= 0.80 {
            "A"
        } else if share <= 0.95 {
            "B"
        } else {
            "C"
        };

        let weekly_volumes: Vec<f64> = (0..total_weeks)
            .map(|w| stats.weekly_sales.get(&(w as i64)).copied().unwrap_or(0.0))
            .collect();
        let avg = weekly_volumes.iter().sum::<f64>() / weekly_volumes.len() as f64;
        let cv = if avg > 0.0 {
            let variance = weekly_volumes
                .iter()
                .map(|x| (x - avg).powi(2))
                .sum::<f64>()
                / weekly_volumes.len() as f64;
            (variance.sqrt() / avg) * 100.0
        } else {
            999.0
        };
        let xyz = if cv < 50.0 {
            "X"
        } else if cv < 100.0 {
            "Y"
        } else {
            "Z"
        };

        let (stock_qty_json, stock_value) = match inventory_dict.get(&stats.sku) {
            Some(&(qty, cost)) => (json!(clean_zero(qty)), qty * cost),
            None => (json!(0), 0.0),
        };
        let revenue_share_json = if total_revenue > 0.0 {
            json!(round_decimals((stats.revenue / total_revenue) * 100.0, 2))
        } else {
            json!(0)
        };
        let strategy = abc_xyz_strategy(abc, xyz);

        results.push(json!({
            "sku": stats.sku,
            "name": stats.name,
            "revenue": round_decimals(stats.revenue, 2),
            "revenue_share": revenue_share_json,
            "avg_weekly_qty": round_decimals(avg, 2),
            "cv_percentage": round_decimals(cv, 1),
            "abc": abc,
            "xyz": xyz,
            "stock_qty": stock_qty_json,
            "stock_value": round_decimals(stock_value, 2),
            "strategy": strategy,
        }));
    }

    Ok(Json(Value::Array(results)).into_response())
}

#[allow(clippy::too_many_arguments)]
fn accumulate_product_sale(
    sku: &str,
    name: &str,
    revenue: f64,
    qty: f64,
    week_index: i64,
    hidden_ids: &HashSet<String>,
    product_index: &mut HashMap<String, usize>,
    products: &mut Vec<ProductStats>,
) {
    let key = if !sku.is_empty() {
        sku.to_owned()
    } else {
        name.to_owned()
    };
    if hidden_ids.contains(&key) {
        return;
    }
    let idx = match product_index.get(&key) {
        Some(&idx) => idx,
        None => {
            let idx = products.len();
            products.push(ProductStats {
                sku: key.clone(),
                name: String::new(),
                revenue: 0.0,
                weekly_sales: HashMap::new(),
            });
            product_index.insert(key, idx);
            idx
        }
    };
    let stats = &mut products[idx];
    if stats.name.is_empty() {
        stats.name = name.to_owned();
    }
    stats.revenue += revenue;
    *stats.weekly_sales.entry(week_index).or_insert(0.0) += qty;
}

// ---------------------------------------------------------------------------
// 2. GET /api/v1/purchase/operations/forecast/payments
// ---------------------------------------------------------------------------

#[derive(Debug, Deserialize)]
struct ForecastQuery {
    year: Option<String>,
}

fn validated_year(raw: Option<&str>) -> Result<i32, Response> {
    const PATH: &str = "/api/v1/purchase/operations/forecast/payments";
    let Some(raw) = raw else {
        return Err(validation_error(
            PATH,
            json!({
                "loc": ["query", "year"],
                "msg": "Field required",
                "type": "missing",
            }),
        ));
    };
    raw.parse::<i32>().map_err(|_| {
        validation_error(
            PATH,
            json!({
                "loc": ["query", "year"],
                "msg": "Input should be a valid integer, unable to parse string as an integer",
                "type": "int_parsing",
            }),
        )
    })
}

fn week_idx(day: u32) -> usize {
    if day <= 7 {
        0
    } else if day <= 14 {
        1
    } else if day <= 21 {
        2
    } else {
        3
    }
}

fn record_payment_bucket(
    dt: Option<NaiveDateTime>,
    year: i32,
    amount: f64,
    monthly: &mut [f64; 12],
    weekly: &mut [[f64; 4]; 12],
    op_monthly: &mut [f64; 12],
    op_weekly: &mut [[f64; 4]; 12],
) {
    let Some(dt) = dt else { return };
    if dt.year() != year {
        return;
    }
    let m = (dt.month() - 1) as usize;
    let w = week_idx(dt.day());
    monthly[m] += amount;
    op_monthly[m] += amount;
    weekly[m][w] += amount;
    op_weekly[m][w] += amount;
}

async fn forecast_payments(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(query): Query<ForecastQuery>,
) -> Result<Response, Response> {
    let company_id = super::ctx(&headers, &state).await?;
    let year = validated_year(query.year.as_deref())?;

    let rows = sqlx::query(
        r#"SELECT o.name,
                  COALESCE(NULLIF(o.exchange_rate, 0), 1.0)::float8 AS dolar,
                  COALESCE(o.financeiro_pct_primeiro, 100.0)::float8 AS pct_p1,
                  COALESCE(o.financeiro_pct_segundo, 0.0)::float8 AS pct_p2,
                  o.date_primeiro_pagamento,
                  o.date_segundo_pagamento,
                  o.date_nacionalizacao,
                  COALESCE((
                      SELECT SUM(COALESCE(i.fob_30_percent, 0)::float8)
                      FROM purchase_order po
                      JOIN purchase_item i ON i.company_id=$1 AND i.order_id=po.id
                      WHERE po.company_id=$1 AND po.operation_id=o.id
                  ), 0.0)::float8 AS pi,
                  COALESCE((
                      SELECT SUM(COALESCE(i.fob_70_percent, 0)::float8)
                      FROM purchase_order po
                      JOIN purchase_item i ON i.company_id=$1 AND i.order_id=po.id
                      WHERE po.company_id=$1 AND po.operation_id=o.id
                  ), 0.0)::float8 AS mold,
                  COALESCE((
                      SELECT SUM(COALESCE(i.real_total_import_cost, 0)::float8)
                      FROM purchase_order po
                      JOIN purchase_item i ON i.company_id=$1 AND i.order_id=po.id
                      WHERE po.company_id=$1 AND po.operation_id=o.id
                  ), 0.0)::float8 AS real_total
           FROM purchase_import_operation o
           WHERE o.company_id=$1
           ORDER BY o.id"#,
    )
    .bind(company_id)
    .fetch_all(&state.db)
    .await
    .map_err(db_error)?;

    let mut monthly_payments = [0.0_f64; 12];
    let mut weekly_payments = [[0.0_f64; 4]; 12];
    let mut operations_breakdown = Vec::with_capacity(rows.len());

    for row in rows {
        let name: String = row.try_get("name").unwrap_or_default();
        let dolar: f64 = row.try_get("dolar").unwrap_or(1.0);
        let pct_p1: f64 = row.try_get("pct_p1").unwrap_or(100.0);
        let pct_p2: f64 = row.try_get("pct_p2").unwrap_or(0.0);
        let pi: f64 = row.try_get("pi").unwrap_or(0.0);
        let mold: f64 = row.try_get("mold").unwrap_or(0.0);
        let real_total: f64 = row.try_get("real_total").unwrap_or(0.0);

        let date_p1: Option<NaiveDateTime> = row
            .try_get::<Option<NaiveDateTime>, _>("date_primeiro_pagamento")
            .ok()
            .flatten();
        let date_p2: Option<NaiveDateTime> = row
            .try_get::<Option<NaiveDateTime>, _>("date_segundo_pagamento")
            .ok()
            .flatten();
        let date_nac: Option<NaiveDateTime> = row
            .try_get::<Option<NaiveDateTime>, _>("date_nacionalizacao")
            .ok()
            .flatten();

        let p1_usd = pi * (pct_p1 / 100.0);
        let p2_usd = pi * (pct_p2 / 100.0) + mold;
        let p1_brl = p1_usd * dolar;
        let p2_brl = p2_usd * dolar;
        let total_pagos_brl = (pi + mold) * dolar;
        let nac_brl = real_total - total_pagos_brl;

        let mut op_monthly = [0.0_f64; 12];
        let mut op_weekly = [[0.0_f64; 4]; 12];

        record_payment_bucket(
            date_p1,
            year,
            p1_brl,
            &mut monthly_payments,
            &mut weekly_payments,
            &mut op_monthly,
            &mut op_weekly,
        );
        record_payment_bucket(
            date_p2,
            year,
            p2_brl,
            &mut monthly_payments,
            &mut weekly_payments,
            &mut op_monthly,
            &mut op_weekly,
        );
        record_payment_bucket(
            date_nac,
            year,
            nac_brl,
            &mut monthly_payments,
            &mut weekly_payments,
            &mut op_monthly,
            &mut op_weekly,
        );

        operations_breakdown.push(json!({
            "operation_name": name,
            "monthly_payments": op_monthly,
            "weekly_payments": op_weekly,
        }));
    }

    Ok(Json(json!({
        "monthly_payments": monthly_payments,
        "weekly_payments": weekly_payments,
        "operations_breakdown": operations_breakdown,
    }))
    .into_response())
}

// ---------------------------------------------------------------------------
// 3. POST /api/v1/purchase/operations/:operation_id/containers/:container_id
// ---------------------------------------------------------------------------

async fn link_container(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((operation_id, container_id)): Path<(i64, i64)>,
) -> Result<Response, Response> {
    let (company_id, actor_id) = write_context(&headers, &state).await?;
    let mut tx = state.db.begin().await.map_err(db_error)?;

    if sqlx::query(
        "SELECT id FROM purchase_import_operation WHERE id=$1 AND company_id=$2 FOR UPDATE",
    )
    .bind(operation_id)
    .bind(company_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(db_error)?
    .is_none()
    {
        return Err(not_found("Operation not found"));
    }

    let container_row = sqlx::query(
        "SELECT name FROM purchase_order WHERE id=$1 AND company_id=$2 FOR UPDATE",
    )
    .bind(container_id)
    .bind(company_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(db_error)?
    .ok_or_else(|| not_found("Container not found"))?;
    let container_name: Option<String> = container_row.try_get("name").ok();

    sqlx::query(
        "UPDATE purchase_order SET operation_id=$3, updated_at=now() AT TIME ZONE 'UTC' WHERE id=$1 AND company_id=$2",
    )
    .bind(container_id)
    .bind(company_id)
    .bind(operation_id)
    .execute(&mut *tx)
    .await
    .map_err(db_error)?;

    recalculate_operation_tx(&mut tx, company_id, operation_id).await?;

    record_audit(
        &mut tx,
        company_id,
        &actor_id,
        &headers,
        "purchase.container_linked",
        "purchase_order",
        container_id,
        container_name.as_deref(),
        json!({ "operation_id": operation_id }),
    )
    .await?;

    tx.commit().await.map_err(db_error)?;
    Ok(Json(json!({ "ok": true })).into_response())
}

async fn recalculate_operation_tx(
    tx: &mut Transaction<'_, Postgres>,
    company: i64,
    operation: i64,
) -> Result<(), Response> {
    let op = sqlx::query(
        "SELECT calculation_mode,
                CASE WHEN exchange_rate>0 THEN exchange_rate ELSE 1.0 END::float8 AS exchange_rate
         FROM purchase_import_operation WHERE company_id=$1 AND id=$2",
    )
    .bind(company)
    .bind(operation)
    .fetch_optional(&mut **tx)
    .await
    .map_err(db_error)?
    .ok_or_else(|| not_found("Operation not found"))?;
    let mode: String = op.try_get("calculation_mode").map_err(db_error)?;
    let exchange_rate: f64 = op.try_get("exchange_rate").map_err(db_error)?;

    sqlx::query(
        r#"
        WITH item_input AS (
          SELECT i.id, i.quantity_per_carton AS qpc, i.carton_net_weight, i.carton_gross_weight,
                 i.unit_net_weight, i.unit_gross_weight,
                 CASE WHEN v.quantity>0 THEN v.quantity ELSE i.quantity END AS quantity,
                 CASE WHEN v.quantity>0 THEN v.fob/v.quantity ELSE i.unit_fob END AS unit_fob,
                 coalesce(v.fob,round(i.unit_fob*i.quantity,2)) AS fob,
                 CASE WHEN v.quantity>0 THEN round(v.sale/v.quantity,2) ELSE i.sale_price END AS sale_price,
                 v.exw AS variant_exw,
                 CASE WHEN i.carton_length>0 AND i.carton_width>0 AND i.carton_height>0
                      THEN i.carton_length*i.carton_width*i.carton_height/1000000.0 ELSE 0 END AS carton_cbm
          FROM purchase_item i
          LEFT JOIN LATERAL (
            SELECT sum(quantity) AS quantity, sum(fob_unit_price*quantity) AS fob,
                   sum(selling_price*quantity) AS sale, sum(round(fob_unit_price*0.30,2)*quantity) AS exw
            FROM purchase_item_variant v
            WHERE i.voltage_mode='dual' AND v.company_id=i.company_id AND v.item_id=i.id
          ) v ON true
          LEFT JOIN purchase_order po ON po.company_id=i.company_id AND po.id=i.order_id
          WHERE i.company_id=$1 AND (i.operation_id=$2 OR po.operation_id=$2)
        ), totals AS (
          SELECT t.*, CASE WHEN qpc>0 THEN quantity/qpc ELSE 0 END AS cartons,
                 round(unit_fob*0.30,2) AS unit_exw,
                 coalesce(variant_exw, round(unit_fob*0.30,2)*quantity) AS exw,
                 CASE WHEN qpc>0 AND carton_net_weight>0 THEN carton_net_weight/qpc*1000
                      ELSE unit_net_weight END AS net_weight,
                 CASE WHEN qpc>0 AND carton_gross_weight>0 THEN carton_gross_weight/qpc*1000
                      ELSE unit_gross_weight END AS gross_weight
          FROM item_input t
        )
        UPDATE purchase_item i SET
          quantity=t.quantity, unit_fob=t.unit_fob, total_fob=t.fob, sale_price=t.sale_price,
          unit_exw=t.unit_exw, total_exw=t.exw, carton_quantity=t.cartons,
          carton_cbm=t.carton_cbm, total_cbm=t.carton_cbm*t.cartons,
          unit_net_weight=t.net_weight, unit_gross_weight=t.gross_weight,
          total_net_weight=CASE WHEN t.carton_net_weight>0 THEN t.carton_net_weight*t.cartons
                                ELSE t.net_weight/1000*t.quantity END,
          total_gross_weight=t.carton_gross_weight*t.cartons,
          fob_30_percent=round(t.fob*0.30,2), fob_70_percent=t.fob-round(t.fob*0.30,2),
          payment_exw=t.exw*$3, payment_est=t.fob*$3, payment_100_usd=0, total_payment=t.fob*$3
        FROM totals t
        WHERE i.id=t.id AND i.company_id=$1"#,
    )
    .bind(company)
    .bind(operation)
    .bind(exchange_rate)
    .execute(&mut **tx)
    .await
    .map_err(db_error)?;

    let definitive_total = if mode == "preco_definitivo" {
        sqlx::query_scalar::<_, f64>(
            r#"SELECT (ii_value+ipi_value+pis_value+cofins_value+siscomex_value+
              icms_value+afrmm_value+armazenagem_dtc+armazenagem_clif+transporte_dtc+scanner_ioa+
              honorarios_despacho+emissao_li+taxa_li+sda_value+transporte_value+tarifas_bancarias+
              inmetro_value+recebimento_lisa+inspecao_qima+produtos_pi+produtos_mold+frete_gnh_value+
              CASE WHEN jsonb_typeof(dynamic_costs::jsonb)='object' THEN COALESCE((SELECT sum((value #>> '{}')::numeric)
                FROM jsonb_each(dynamic_costs::jsonb) WHERE value<>'null'::jsonb),0) ELSE 0 END)::float8 AS value
              FROM purchase_definitive_cost WHERE operation_id=$1"#,
        )
        .bind(operation)
        .fetch_optional(&mut **tx)
        .await
        .map_err(db_error)?
        .unwrap_or(0.0)
    } else {
        0.0
    };

    sqlx::query(
        r#"
      WITH items AS (
        SELECT i.*, lower(trim(i.product_name)) AS product_key
        FROM purchase_item i
        LEFT JOIN purchase_order p ON p.id=i.order_id AND p.company_id=i.company_id
        WHERE i.company_id=$1 AND (i.operation_id=$2 OR p.operation_id=$2)
      ), summary AS (
        SELECT count(DISTINCT product_key) AS products, sum(total_cbm) AS all_cbm,
               sum(total_net_weight) AS all_weight, sum(total_payment) AS payments
        FROM items
      ), operation_values AS (
        UPDATE purchase_import_operation o SET
          siscomex_value=CASE WHEN o.siscomex_value<>0 THEN o.siscomex_value
                              WHEN s.products=1 THEN 214.50 ELSE 246+(s.products-2)*31.50 END,
          merchant_marine_tax=coalesce(nullif(o.merchant_marine_tax,0),
              (o.freight_value+o.insurance_value)*$3*0.08)
        FROM summary s WHERE o.company_id=$1 AND o.id=$2 AND s.products>0
        RETURNING o.*
      ), inputs AS (
        SELECT i.*, o.freight_value*$3 AS operation_freight, o.insurance_value*$3 AS operation_insurance,
               o.thc_value+coalesce(custom.origin,0) AS operation_thc,
               o.advisory_fee AS operation_advisory, o.extra_cost+o.lisa_reception_fee AS operation_extra,
               o.freight_agent_fee+o.merchant_marine_tax+o.storage_fee+o.siscomex_value+
                   o.customs_broker_fee+o.li_licensing_fee+o.other_customs_expenses+
                   o.national_transport_cost+coalesce(custom.handling,0) AS operation_handling,
               CASE WHEN o.icms_fixed_cost>0 THEN o.icms_fixed_cost/100 ELSE i.icms_rate END AS icms,
               CASE WHEN s.all_cbm>0 THEN i.total_cbm/s.all_cbm ELSE 0 END AS cbm_share,
               CASE WHEN s.all_weight>0 THEN i.total_net_weight/s.all_weight ELSE 0 END AS weight_share,
               CASE WHEN s.payments>0 THEN i.total_payment/s.payments ELSE 0 END AS payment_share,
               (CASE WHEN sum(i.quantity) OVER (PARTITION BY i.product_key)>0
                     THEN i.quantity::float8/sum(i.quantity) OVER (PARTITION BY i.product_key)
                     ELSE 1.0/count(*) OVER (PARTITION BY i.product_key) END)/s.products AS product_share
        FROM items i CROSS JOIN summary s CROSS JOIN operation_values o
        LEFT JOIN LATERAL (
          SELECT sum(amount) FILTER (WHERE category='origem') AS origin,
                 sum(amount) FILTER (WHERE category='nacionalizacao') AS handling
          FROM (
            SELECT coalesce(x->>'category','nacionalizacao') AS category,
                   coalesce(nullif(x->>'value','')::numeric,0) *
                     CASE WHEN x->>'currency'='USD' THEN $3 ELSE 1 END AS amount
            FROM jsonb_array_elements(CASE WHEN jsonb_typeof(o.custom_costs::jsonb)='array'
                                           THEN o.custom_costs::jsonb ELSE '[]'::jsonb END) x
            WHERE coalesce(x->>'id','') NOT IN ('exchange_rate','freight_value','insurance_value',
              'thc_value','freight_agent_fee','merchant_marine_tax','storage_fee','siscomex_value',
              'customs_broker_fee','li_licensing_fee','other_customs_expenses','lisa_reception_fee',
              'icms_fixed_cost','inspection_fee','advisory_fee','national_transport_cost')
          ) custom_rows
        ) custom ON true
      ), distributed AS (
        SELECT i.*, operation_freight*cbm_share AS freight,
               operation_freight*weight_share AS customs_freight,
               operation_insurance*product_share AS insurance,
               operation_insurance*weight_share AS customs_insurance,
               operation_handling*weight_share AS handling,
               operation_thc*weight_share AS thc, operation_advisory*product_share AS advisory,
               payment_exw+(operation_freight+operation_insurance)*weight_share AS customs
        FROM inputs i
      ), taxes AS (
        SELECT d.*, customs*ii_tax_rate AS ii, customs*(1+ii_tax_rate)*ipi_tax_rate AS ipi,
               customs*pis_tax_rate AS pis, customs*cofins_tax_rate AS cofins
        FROM distributed d
      ), invoices AS (
        SELECT t.*, ii+ipi+pis+cofins AS di, customs+handling+ii+ipi+pis+cofins AS invoice
        FROM taxes t
      ), allocation AS (
        SELECT i.*, CASE WHEN sum(invoice) OVER ()>0 THEN invoice/sum(invoice) OVER () ELSE 0 END AS invoice_share,
               CASE WHEN icms>0 AND icms<1 THEN invoice/(1-icms) ELSE invoice END AS goods_value
        FROM invoices i
      ), landed AS (
        SELECT a.*, total_payment+di+handling+goods_value-invoice+freight+thc+insurance+advisory AS import_cost,
               operation_extra*invoice_share AS extra
        FROM allocation a
      ), amounts AS (
        SELECT l.*, CASE WHEN $4::float8>0 THEN $4*invoice_share ELSE import_cost+extra END AS final_cost
        FROM landed l
      )
      UPDATE purchase_item i SET
        cbm_percent=a.cbm_share,net_weight_percent=a.weight_share,payment_percent=a.payment_share,
        freight_cost=a.freight,freight_di=a.customs_freight,insurance_cost=a.insurance,
        insurance_di=a.customs_insurance,customs_value=a.customs,
        ii_value=a.ii,ipi_value=a.ipi,pis_value=a.pis,cofins_value=a.cofins,siscomex_value=0,
        di_taxes_value=a.di,handling_cost=a.handling,enter_invoice=a.invoice,
        enter_invoice_percent=a.invoice_share,products_value_brl=a.goods_value,
        icms_value=a.goods_value-a.invoice,thc_cost=a.thc,coaching_cost=a.advisory,
        extra_cost=a.extra,total_extra_cost=a.extra,total_import_cost=a.import_cost,
        real_total_import_cost=a.import_cost+a.extra,final_total_cost=a.final_cost,
        unit_import_cost=CASE WHEN a.quantity>0 THEN a.final_cost/a.quantity ELSE 0 END
      FROM amounts a WHERE i.id=a.id AND i.company_id=$1"#,
    )
    .bind(company)
    .bind(operation)
    .bind(exchange_rate)
    .bind(definitive_total)
    .execute(&mut **tx)
    .await
    .map_err(db_error)?;

    sqlx::query(
        r#"UPDATE purchase_item_variant v SET unit_import_cost =
            (CASE WHEN v.fob_unit_price>0 THEN v.fob_unit_price ELSE i.unit_fob END)*$3 +
            CASE WHEN i.quantity>0 THEN (i.final_total_cost-i.total_fob*$3)/i.quantity ELSE 0 END
           FROM purchase_item i LEFT JOIN purchase_order p ON p.id=i.order_id AND p.company_id=i.company_id
           WHERE v.item_id=i.id AND v.company_id=$1 AND i.company_id=$1
             AND i.voltage_mode='dual' AND (i.operation_id=$2 OR p.operation_id=$2)"#,
    )
    .bind(company)
    .bind(operation)
    .bind(exchange_rate)
    .execute(&mut **tx)
    .await
    .map_err(db_error)?;

    sqlx::query(
        r#"UPDATE purchase_order po SET
           total_products_value=x.fob,total_freight=x.freight,total_insurance=x.insurance,
           total_cif=x.cif,total_ii=x.ii,total_ipi=x.ipi,total_pis=x.pis,total_cofins=x.cofins,
           total_siscomex=x.siscomex,total_import_cost=x.import_cost,final_total_cost=x.final_cost,
           total_di_taxes=x.di_taxes,total_handling=x.handling,exchange_rate=$3,
           updated_at=now() AT TIME ZONE 'UTC'
           FROM (SELECT po2.id order_id,coalesce(sum(i.total_fob),0) fob,
             coalesce(sum(i.freight_cost),0) freight,coalesce(sum(i.insurance_cost),0) insurance,
             coalesce(sum(i.customs_value),0) cif,coalesce(sum(i.ii_value),0) ii,coalesce(sum(i.ipi_value),0) ipi,
             coalesce(sum(i.pis_value),0) pis,coalesce(sum(i.cofins_value),0) cofins,coalesce(sum(i.siscomex_value),0) siscomex,
             coalesce(sum(i.total_import_cost),0) import_cost,coalesce(sum(i.final_total_cost),0) final_cost,
             coalesce(sum(i.di_taxes_value),0) di_taxes,coalesce(sum(i.handling_cost),0) handling
             FROM purchase_order po2 LEFT JOIN purchase_item i ON i.company_id=po2.company_id AND i.order_id=po2.id
             WHERE po2.company_id=$1 AND po2.operation_id=$2 GROUP BY po2.id) x
           WHERE po.company_id=$1 AND po.operation_id=$2 AND po.id=x.order_id"#,
    )
    .bind(company)
    .bind(operation)
    .bind(exchange_rate)
    .execute(&mut **tx)
    .await
    .map_err(db_error)?;

    Ok(())
}

// ---------------------------------------------------------------------------
// 4 & 5. GET / POST /api/v1/purchase/operations/
// ---------------------------------------------------------------------------

async fn list_operations(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Response, Response> {
    let company_id = super::ctx(&headers, &state).await?;
    let rows = sqlx::query(
        r#"SELECT (to_jsonb(o) - 'company_id') || jsonb_build_object(
               'containers',
               COALESCE((
                   SELECT jsonb_agg(
                       (to_jsonb(po) - 'company_id') || jsonb_build_object(
                           'items',
                           COALESCE((
                               SELECT jsonb_agg(
                                   (to_jsonb(i) - 'company_id') || jsonb_build_object(
                                       'variants',
                                       COALESCE((
                                           SELECT jsonb_agg((to_jsonb(v) - 'company_id') ORDER BY v.id)
                                           FROM purchase_item_variant v
                                           WHERE v.company_id=$1 AND v.item_id=i.id
                                       ), '[]'::jsonb)
                                   )
                                   ORDER BY i.id
                               )
                               FROM purchase_item i
                               WHERE i.company_id=$1 AND i.order_id=po.id
                           ), '[]'::jsonb)
                       )
                       ORDER BY po.id
                   )
                   FROM purchase_order po
                   WHERE po.company_id=$1 AND po.operation_id=o.id
               ), '[]'::jsonb),
               'items',
               COALESCE((
                   SELECT jsonb_agg(
                       (to_jsonb(i) - 'company_id') || jsonb_build_object(
                           'variants',
                           COALESCE((
                               SELECT jsonb_agg((to_jsonb(v) - 'company_id') ORDER BY v.id)
                               FROM purchase_item_variant v
                               WHERE v.company_id=$1 AND v.item_id=i.id
                           ), '[]'::jsonb)
                       )
                       ORDER BY i.id
                   )
                   FROM purchase_item i
                   WHERE i.company_id=$1 AND i.operation_id=o.id
               ), '[]'::jsonb)
           ) AS v
           FROM purchase_import_operation o
           WHERE o.company_id=$1
           ORDER BY o.created_at DESC, o.id DESC"#,
    )
    .bind(company_id)
    .fetch_all(&state.db)
    .await
    .map_err(db_error)?;

    let list: Vec<Value> = rows
        .into_iter()
        .filter_map(|r| r.try_get::<Value, _>("v").ok())
        .collect();
    Ok(Json(Value::Array(list)).into_response())
}

fn normalize_naive_datetime(raw: &str) -> Result<String, Response> {
    const PATH: &str = "/api/v1/purchase/operations/";
    if let Ok(dt) = chrono::DateTime::parse_from_rfc3339(raw) {
        return Ok(dt
            .naive_utc()
            .format("%Y-%m-%dT%H:%M:%S%.f")
            .to_string());
    }
    if let Ok(dt) = NaiveDateTime::parse_from_str(raw, "%Y-%m-%dT%H:%M:%S%.f") {
        return Ok(dt.format("%Y-%m-%dT%H:%M:%S%.f").to_string());
    }
    if let Ok(dt) = NaiveDateTime::parse_from_str(raw, "%Y-%m-%dT%H:%M:%S") {
        return Ok(dt.format("%Y-%m-%dT%H:%M:%S").to_string());
    }
    if let Ok(d) = chrono::NaiveDate::parse_from_str(raw, "%Y-%m-%d") {
        return Ok(format!("{d}T00:00:00"));
    }
    Err(validation_error(
        PATH,
        json!({
            "loc": ["body"],
            "msg": "Input should be a valid datetime",
            "type": "datetime_parsing",
        }),
    ))
}

async fn create_operation(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> Result<Response, Response> {
    const PATH: &str = "/api/v1/purchase/operations/";
    let (company_id, actor_id) = write_context(&headers, &state).await?;

    let body = body.as_object().ok_or_else(|| {
        validation_error(
            PATH,
            json!({
                "loc": ["body"],
                "msg": "Input should be a valid dictionary",
                "type": "dict_type",
            }),
        )
    })?;

    match body.get("name") {
        None | Some(Value::Null) => {
            return Err(validation_error(
                PATH,
                json!({
                    "loc": ["body", "name"],
                    "msg": "Field required",
                    "type": "missing",
                }),
            ));
        }
        Some(Value::String(_)) => {}
        Some(_) => {
            return Err(validation_error(
                PATH,
                json!({
                    "loc": ["body", "name"],
                    "msg": "Input should be a valid string",
                    "type": "string_type",
                }),
            ));
        }
    }

    let mut record: Map<String, Value> = Map::new();
    record.insert("company_id".into(), json!(company_id));
    record.insert("incoterms".into(), json!("FOB"));
    record.insert("status".into(), json!("planning"));
    record.insert("container_type".into(), json!("40_hc"));
    record.insert("calculation_mode".into(), json!("premissas"));
    record.insert("approval_status".into(), json!("draft"));
    for &(field, default_val) in OPERATION_NUMERIC_DEFAULTS {
        record.insert(field.into(), json!(default_val));
    }

    for &field in OPERATION_ALLOWED_FIELDS {
        let Some(value) = body.get(field) else {
            continue;
        };
        if value.is_null() {
            // Keep required numeric/string defaults if client explicitly sends null for defaulted non-nullable fields,
            // except nullable fields (description, invoice_number, container_type, dispatch_*, date_*, custom_costs, document_overrides).
            let is_nullable = matches!(
                field,
                "description"
                    | "invoice_number"
                    | "container_type"
                    | "dispatch_company"
                    | "dispatch_assessor"
                    | "dispatch_port"
                    | "dispatch_destination"
                    | "custom_costs"
                    | "document_overrides"
            ) || OPERATION_DATE_FIELDS.contains(&field);
            if is_nullable {
                record.insert(field.into(), Value::Null);
            }
            continue;
        }
        if OPERATION_DATE_FIELDS.contains(&field) {
            let Some(raw) = value.as_str() else {
                return Err(validation_error(
                    PATH,
                    json!({
                        "loc": ["body", field],
                        "msg": "Input should be a valid datetime",
                        "type": "datetime_type",
                    }),
                ));
            };
            record.insert(field.into(), json!(normalize_naive_datetime(raw)?));
        } else if OPERATION_NUMERIC_DEFAULTS
            .iter()
            .any(|&(num_field, _)| num_field == field)
        {
            let parsed_num = match value {
                Value::Number(n) => n.as_f64(),
                Value::String(s) => s.trim().parse::<f64>().ok(),
                _ => None,
            };
            let Some(num) = parsed_num.filter(|v| v.is_finite()) else {
                return Err(validation_error(
                    PATH,
                    json!({
                        "loc": ["body", field],
                        "msg": "Input should be a valid number",
                        "type": "float_parsing",
                    }),
                ));
            };
            record.insert(field.into(), json!(num));
        } else if field == "custom_costs" && !value.is_array() {
            return Err(validation_error(
                PATH,
                json!({
                    "loc": ["body", "custom_costs"],
                    "msg": "Input should be a valid list",
                    "type": "list_type",
                }),
            ));
        } else if field == "document_overrides" && !value.is_object() {
            return Err(validation_error(
                PATH,
                json!({
                    "loc": ["body", "document_overrides"],
                    "msg": "Input should be a valid dictionary",
                    "type": "dict_type",
                }),
            ));
        } else {
            record.insert(field.into(), value.clone());
        }
    }

    let fields = record
        .keys()
        .map(String::as_str)
        .collect::<Vec<_>>()
        .join(",");
    let sql = format!(
        "INSERT INTO purchase_import_operation({fields},created_at,updated_at) \
         SELECT {fields},now() AT TIME ZONE 'UTC',now() AT TIME ZONE 'UTC' \
         FROM jsonb_populate_record(NULL::purchase_import_operation,$1) \
         RETURNING id::bigint AS id, \
         (to_jsonb(purchase_import_operation) - 'company_id') \
         || jsonb_build_object('containers','[]'::jsonb,'items','[]'::jsonb) AS v"
    );

    let mut tx = state.db.begin().await.map_err(db_error)?;
    let row = sqlx::query(&sql)
        .bind(Value::Object(record))
        .fetch_one(&mut *tx)
        .await
        .map_err(db_error)?;
    let op_id: i64 = row.try_get("id").map_err(db_error)?;
    let op_json: Value = row.try_get("v").map_err(db_error)?;

    let changes = json!({
        "name": op_json["name"],
        "status": op_json["status"],
        "container_type": op_json["container_type"],
        "calculation_mode": op_json["calculation_mode"],
        "invoice_number": op_json["invoice_number"],
        "exchange_rate": op_json["exchange_rate"],
        "dispatch_company": op_json["dispatch_company"],
        "dispatch_assessor": op_json["dispatch_assessor"],
        "dispatch_port": op_json["dispatch_port"],
        "dispatch_destination": op_json["dispatch_destination"],
    });
    record_audit(
        &mut tx,
        company_id,
        &actor_id,
        &headers,
        "purchase.operation_created",
        "import_operation",
        op_id,
        op_json["name"].as_str(),
        changes,
    )
    .await?;

    tx.commit().await.map_err(db_error)?;
    Ok(Json(op_json).into_response())
}
