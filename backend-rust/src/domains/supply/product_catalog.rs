//! Purchasing product catalog endpoints, kept separate from factory catalogs.

use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, put},
    Json, Router,
};
use serde_json::{json, Map, Value};
use sqlx::{Postgres, QueryBuilder, Row, Transaction};
use std::collections::{BTreeSet, HashMap};
use std::sync::Arc;

use crate::{authenticate, authorized_actor, authorized_company, AppState};

use super::purchase_item_defaults::ZERO_DEFAULTS;

fn round_decimal(value: f64, precision: usize) -> f64 {
    format!("{value:.precision$}").parse().unwrap_or(value)
}

const ITEM_FIELDS: &[&str] = &[
    "product_name",
    "product_code",
    "product_sku",
    "photo_url",
    "ncm_code",
    "description",
    "supplier",
    "exporter",
    "mold_supplier",
    "quantity",
    "unit_exw",
    "unit_fob",
    "quantity_per_carton",
    "carton_length",
    "carton_width",
    "carton_height",
    "carton_net_weight",
    "carton_gross_weight",
    "ii_tax_rate",
    "ipi_tax_rate",
    "pis_tax_rate",
    "cofins_tax_rate",
    "icms_rate",
    "extra_cost",
    "inland_cost",
    "fca_cost",
    "coaching_cost",
    "voltage_mode",
    "voltage",
    "sku_127v",
    "sku_220v",
    "sku_bivolt",
    "is_catalog_deleted",
    "sale_price",
    "market_price_comp",
    "our_price",
    "ml_link_1",
    "ml_link_2",
    "ml_link_3",
    "difal_venda_cost",
    "icms_venda_cost",
    "pis_cofins_venda_cost",
    "shopee_cost",
    "shopee_fixed_cost",
    "shopee_coupon_cost",
    "other_sales_cost",
    "icms_acre_cost",
    "ipi_acre_cost",
    "pis_cofins_acre_cost",
    "difal_cost",
    "channel_metrics",
    "is_spare_part",
    "spare_parts_json",
];
const UPDATE_FIELDS: &[&str] = &[
    "order_id",
    "operation_id",
    "product_name",
    "product_code",
    "product_sku",
    "photo_url",
    "voltage_mode",
    "voltage",
    "sku_127v",
    "sku_220v",
    "sku_bivolt",
    "ncm_code",
    "supplier",
    "exporter",
    "description",
    "mold_supplier",
    "quantity",
    "is_spare_part",
    "spare_parts_json",
    "unit_fob",
    "unit_exw",
    "quantity_per_carton",
    "carton_length",
    "carton_width",
    "carton_height",
    "carton_net_weight",
    "carton_gross_weight",
    "sale_price",
    "difal_venda_cost",
    "icms_venda_cost",
    "pis_cofins_venda_cost",
    "shopee_cost",
    "shopee_coupon_cost",
    "other_sales_cost",
    "icms_acre_cost",
    "ipi_acre_cost",
    "pis_cofins_acre_cost",
    "difal_cost",
    "inland_freight_cost",
    "pis_cofins_shopee_cost",
    "market_price_comp",
    "our_price",
    "extra_cost",
    "fca_cost",
    "inland_cost",
    "coaching_cost",
    "ml_link_1",
    "ml_link_2",
    "ml_link_3",
];
const ITEM_RESPONSE_FIELDS: &[&str] = &[
    "id",
    "order_id",
    "operation_id",
    "product_name",
    "product_code",
    "product_sku",
    "photo_url",
    "ncm_code",
    "description",
    "supplier",
    "exporter",
    "mold_supplier",
    "quantity",
    "unit_exw",
    "unit_fob",
    "quantity_per_carton",
    "carton_length",
    "carton_width",
    "carton_height",
    "carton_net_weight",
    "carton_gross_weight",
    "ii_tax_rate",
    "ipi_tax_rate",
    "pis_tax_rate",
    "cofins_tax_rate",
    "icms_rate",
    "extra_cost",
    "inland_cost",
    "fca_cost",
    "coaching_cost",
    "voltage_mode",
    "voltage",
    "sku_127v",
    "sku_220v",
    "sku_bivolt",
    "is_catalog_deleted",
    "sale_price",
    "market_price_comp",
    "our_price",
    "ml_link_1",
    "ml_link_2",
    "ml_link_3",
    "difal_venda_cost",
    "icms_venda_cost",
    "pis_cofins_venda_cost",
    "shopee_cost",
    "shopee_fixed_cost",
    "shopee_coupon_cost",
    "other_sales_cost",
    "icms_acre_cost",
    "ipi_acre_cost",
    "pis_cofins_acre_cost",
    "difal_cost",
    "channel_metrics",
    "is_spare_part",
    "spare_parts_json",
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
    "variants",
];
const VARIANT_RESPONSE_FIELDS: &[&str] = &[
    "id",
    "item_id",
    "voltage",
    "quantity",
    "fob_unit_price",
    "selling_price",
    "sku",
    "unit_import_cost",
    "unit_final_cost",
    "margin_contribution",
    "margin_contribution_percent",
    "margin_net",
    "margin_net_percent",
    "margin_no_difal",
    "margin_no_difal_percent",
];

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(
            "/api/v1/purchase/products/catalog",
            get(list_catalog).post(create_catalog_item),
        )
        .route(
            "/api/v1/purchase/products/catalog/:item_id",
            put(update_catalog_item).delete(delete_catalog_item),
        )
}

fn internal() -> Response {
    (
        StatusCode::INTERNAL_SERVER_ERROR,
        Json(json!({"detail":"internal server error"})),
    )
        .into_response()
}
fn not_found() -> Response {
    (
        StatusCode::NOT_FOUND,
        Json(json!({"detail":"Item do catálogo não encontrado"})),
    )
        .into_response()
}
fn validation_error() -> Response {
    (
        StatusCode::UNPROCESSABLE_ENTITY,
        Json(json!({"detail":[
            {"type":"missing","loc":["body","product_name"],"msg":"Field required","input":null},
            {"type":"missing","loc":["body","ncm_code"],"msg":"Field required","input":null},
            {"type":"missing","loc":["body","quantity"],"msg":"Field required","input":null}
        ]})),
    )
        .into_response()
}

async fn company(headers: &HeaderMap, state: &AppState) -> Result<i64, Response> {
    authenticate(headers, state)
        .await
        .map_err(IntoResponse::into_response)?;
    authorized_company(headers, state)
        .await
        .map_err(IntoResponse::into_response)
}
async fn actor(headers: &HeaderMap, state: &AppState, company_id: i64) -> Result<String, Response> {
    let actor = authorized_actor(headers, state)
        .await
        .map_err(IntoResponse::into_response)?;
    if actor.is_superuser {
        return Ok(actor.user_id);
    }
    let subject = authenticate(headers, state)
        .await
        .map_err(IntoResponse::into_response)?;
    match super::require_explicit_capability(
        &state.db,
        company_id,
        &subject,
        "procurement.catalog_manage",
    )
    .await
    {
        Ok(()) => Ok(actor.user_id),
        Err(error) if error.status() == StatusCode::FORBIDDEN => Err((
            StatusCode::FORBIDDEN,
            Json(json!({"detail":"Permissão necessária: procurement.catalog_manage."})),
        )
            .into_response()),
        Err(error) => Err(error),
    }
}

fn project_value(raw: &Value, fields: &[&str]) -> Value {
    let mut result = Map::new();
    for field in fields {
        if let Some(value) = raw.get(*field) {
            result.insert((*field).to_string(), value.clone());
        }
    }
    Value::Object(result)
}
fn projected(row: &sqlx::postgres::PgRow, fields: &[&str]) -> Result<Value, sqlx::Error> {
    let raw: Value = row.try_get("data")?;
    Ok(project_value(&raw, fields))
}
async fn insert_variant_rows(
    tx: &mut Transaction<'_, Postgres>,
    company_id: i64,
    item_id: i64,
    variants: &[Value],
) -> Result<(), sqlx::Error> {
    if variants.is_empty() {
        return Ok(());
    }
    let mut voltages = Vec::with_capacity(variants.len());
    let mut quantities = Vec::with_capacity(variants.len());
    let mut fob_prices = Vec::with_capacity(variants.len());
    let mut selling_prices = Vec::with_capacity(variants.len());
    let mut skus = Vec::with_capacity(variants.len());
    for variant in variants {
        voltages.push(
            variant
                .get("voltage")
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_owned(),
        );
        quantities.push(
            variant
                .get("quantity")
                .and_then(Value::as_i64)
                .unwrap_or(0),
        );
        fob_prices.push(
            variant
                .get("fob_unit_price")
                .and_then(Value::as_f64)
                .unwrap_or(0.0),
        );
        selling_prices.push(
            variant
                .get("selling_price")
                .and_then(Value::as_f64)
                .unwrap_or(0.0),
        );
        skus.push(
            variant
                .get("sku")
                .and_then(Value::as_str)
                .map(str::to_owned),
        );
    }
    sqlx::query(
        "INSERT INTO purchase_item_variant(company_id,item_id,voltage,quantity,fob_unit_price,selling_price,sku,unit_import_cost,unit_final_cost,margin_contribution,margin_contribution_percent,margin_net,margin_net_percent,margin_no_difal,margin_no_difal_percent) SELECT $1,$2,t.voltage,t.quantity,t.fob_unit_price,t.selling_price,t.sku,0,0,0,0,0,0,0,0 FROM unnest($3::text[],$4::bigint[],$5::float8[],$6::float8[],$7::text[]) AS t(voltage,quantity,fob_unit_price,selling_price,sku)",
    )
    .bind(company_id)
    .bind(item_id)
    .bind(&voltages)
    .bind(&quantities)
    .bind(&fob_prices)
    .bind(&selling_prices)
    .bind(&skus)
    .execute(&mut **tx)
    .await?;
    Ok(())
}
fn response_defaults(value: &mut Value) {
    let Some(object) = value.as_object_mut() else {
        return;
    };
    let nulls = [
        "product_code",
        "product_sku",
        "photo_url",
        "description",
        "supplier",
        "exporter",
        "mold_supplier",
        "voltage",
        "sku_127v",
        "sku_220v",
        "sku_bivolt",
        "ml_link_1",
        "ml_link_2",
        "ml_link_3",
        "channel_metrics",
        "spare_parts_json",
        "order_id",
        "operation_id",
    ];
    for key in nulls {
        object.entry(key).or_insert(Value::Null);
    }
    let numbers = [
        "unit_exw",
        "unit_fob",
        "carton_length",
        "carton_width",
        "carton_height",
        "carton_net_weight",
        "carton_gross_weight",
        "ii_tax_rate",
        "ipi_tax_rate",
        "pis_tax_rate",
        "cofins_tax_rate",
        "icms_rate",
        "extra_cost",
        "inland_cost",
        "fca_cost",
        "coaching_cost",
        "sale_price",
        "market_price_comp",
        "our_price",
        "difal_venda_cost",
        "icms_venda_cost",
        "pis_cofins_venda_cost",
        "shopee_cost",
        "shopee_fixed_cost",
        "shopee_coupon_cost",
        "other_sales_cost",
        "icms_acre_cost",
        "ipi_acre_cost",
        "pis_cofins_acre_cost",
        "difal_cost",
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
    for key in numbers {
        object.entry(key).or_insert(json!(0));
    }
    object.entry("quantity_per_carton").or_insert(json!(1));
    object.entry("voltage_mode").or_insert(json!("single"));
    object.entry("is_catalog_deleted").or_insert(json!(false));
    object.entry("is_spare_part").or_insert(json!(false));
}
fn variant_response_defaults(value: &mut Value) {
    let Some(object) = value.as_object_mut() else {
        return;
    };
    object.entry("sku").or_insert(Value::Null);
    for key in [
        "fob_unit_price",
        "selling_price",
        "unit_import_cost",
        "unit_final_cost",
        "margin_contribution",
        "margin_contribution_percent",
        "margin_net",
        "margin_net_percent",
        "margin_no_difal",
        "margin_no_difal_percent",
    ] {
        object.entry(key).or_insert(json!(0));
    }
    object.entry("quantity").or_insert(json!(0));
}
async fn item_value(
    pool: &sqlx::PgPool,
    id: i64,
    company_id: i64,
) -> Result<Option<Value>, sqlx::Error> {
    let Some(row) = sqlx::query(
        "SELECT to_jsonb(p) AS data FROM purchase_item p WHERE p.id=$1 AND p.company_id=$2",
    )
    .bind(id)
    .bind(company_id)
    .fetch_optional(pool)
    .await?
    else {
        return Ok(None);
    };
    let mut result = projected(&row, ITEM_RESPONSE_FIELDS)?;
    response_defaults(&mut result);
    let variants = sqlx::query("SELECT to_jsonb(v) AS data FROM purchase_item_variant v WHERE v.item_id=$1 AND v.company_id=$2 ORDER BY v.id")
        .bind(id).bind(company_id).fetch_all(pool).await?;
    let mut response_variants = variants
        .iter()
        .map(|r| projected(r, VARIANT_RESPONSE_FIELDS))
        .collect::<Result<Vec<_>, _>>()?;
    for variant in &mut response_variants {
        variant_response_defaults(variant);
    }
    result["variants"] = Value::Array(response_variants);
    Ok(Some(result))
}
async fn audit(
    tx: &mut Transaction<'_, Postgres>,
    company_id: i64,
    subject: &str,
    action: &str,
    id: i64,
    label: Option<&str>,
    changes: Value,
) -> Result<(), sqlx::Error> {
    sqlx::query("INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,source_client,created_at) VALUES(now(),$1,'user',$2,$3,'purchase_item',$4,$5,'success',$6,'web',now())")
        .bind(company_id).bind(subject).bind(action).bind(id.to_string()).bind(label).bind(changes.to_string())
        .execute(&mut **tx).await?;
    Ok(())
}
fn snapshot(item: &Value) -> Value {
    let mut result = Map::new();
    for key in [
        "product_name",
        "product_code",
        "product_sku",
        "quantity",
        "ncm_code",
    ] {
        if let Some(value) = item.get(key) {
            result.insert(key.to_string(), value.clone());
        }
    }
    Value::Object(result)
}
fn valid_required(payload: &Value) -> bool {
    payload
        .get("product_name")
        .and_then(Value::as_str)
        .is_some()
        && payload.get("ncm_code").and_then(Value::as_str).is_some()
        && payload.get("quantity").and_then(Value::as_i64).is_some()
}
fn append_fields(
    builder: &mut QueryBuilder<'_, Postgres>,
    payload: &Value,
    fields: &[&str],
    first: bool,
) -> bool {
    let mut added = false;
    for field in fields {
        let Some(value) = payload.get(*field) else {
            continue;
        };
        if !first || added {
            builder.push(",");
        }
        builder.push(*field).push("=");
        push_value(builder, field, value);
        added = true;
    }
    added
}
fn push_value(builder: &mut QueryBuilder<'_, Postgres>, field: &str, value: &Value) {
    match value {
        Value::Null => {
            builder.push("NULL");
        }
        Value::Bool(v) => {
            builder.push_bind(*v);
        }
        Value::Number(v) if v.as_i64().is_some() => {
            builder.push_bind(v.as_i64().unwrap());
        }
        Value::Number(v) if v.as_u64().is_some() => {
            builder.push_bind(v.as_u64().unwrap() as i64);
        }
        Value::Number(v) => {
            builder.push_bind(v.as_f64().unwrap_or_default());
        }
        Value::String(v) => {
            builder.push_bind(v.clone());
        }
        Value::Array(_) | Value::Object(_) if field == "channel_metrics" => {
            builder.push_bind(value.clone());
        }
        Value::Array(_) | Value::Object(_) => {
            builder.push("NULL");
        }
    }
}
fn create_defaults(payload: &mut Value) {
    let Some(object) = payload.as_object_mut() else {
        return;
    };
    let nulls = [
        "product_code",
        "product_sku",
        "photo_url",
        "description",
        "supplier",
        "exporter",
        "mold_supplier",
        "voltage",
        "sku_127v",
        "sku_220v",
        "sku_bivolt",
        "ml_link_1",
        "ml_link_2",
        "ml_link_3",
        "channel_metrics",
        "spare_parts_json",
    ];
    for field in nulls {
        object.entry(field).or_insert(Value::Null);
    }
    let numbers = [
        "unit_exw",
        "unit_fob",
        "ii_tax_rate",
        "ipi_tax_rate",
        "pis_tax_rate",
        "cofins_tax_rate",
        "icms_rate",
        "extra_cost",
        "inland_cost",
        "fca_cost",
        "coaching_cost",
        "sale_price",
        "market_price_comp",
        "our_price",
        "difal_venda_cost",
        "icms_venda_cost",
        "pis_cofins_venda_cost",
        "shopee_cost",
        "shopee_fixed_cost",
        "shopee_coupon_cost",
        "other_sales_cost",
        "icms_acre_cost",
        "ipi_acre_cost",
        "pis_cofins_acre_cost",
        "difal_cost",
    ];
    for field in numbers.into_iter().chain(ZERO_DEFAULTS.iter().copied()) {
        object.entry(field).or_insert(json!(0));
    }
    object.entry("quantity_per_carton").or_insert(json!(1));
    object.entry("voltage_mode").or_insert(json!("single"));
    object.entry("is_catalog_deleted").or_insert(json!(false));
    object.entry("is_spare_part").or_insert(json!(false));
}
fn variants(payload: &Value) -> Option<&Vec<Value>> {
    payload.get("variants")?.as_array()
}

async fn list_catalog(State(state): State<Arc<AppState>>, headers: HeaderMap) -> Response {
    let company_id = match company(&headers, &state).await {
        Ok(id) => id,
        Err(e) => return e,
    };
    let rows = match sqlx::query(r#"SELECT to_jsonb(p) AS data FROM purchase_item p
      JOIN (SELECT lower(trim(product_name)) norm, max(id) id FROM purchase_item
        WHERE company_id=$1 AND coalesce(is_catalog_deleted,false)=false GROUP BY lower(trim(product_name))) latest ON latest.id=p.id
      WHERE p.company_id=$1 AND coalesce(p.is_catalog_deleted,false)=false ORDER BY p.product_name"#)
        .bind(company_id)
        .fetch_all(&state.db)
        .await
    {
        Ok(rows) => rows,
        Err(_) => return internal(),
    };
    let mut raw_items = Vec::with_capacity(rows.len());
    let mut item_ids = Vec::with_capacity(rows.len());
    for row in rows {
        let raw: Value = match row.try_get("data") {
            Ok(value) => value,
            Err(_) => return internal(),
        };
        let Some(id) = raw.get("id").and_then(Value::as_i64) else {
            return internal();
        };
        item_ids.push(id);
        raw_items.push(raw);
    }
    let variant_rows = if item_ids.is_empty() {
        Vec::new()
    } else {
        match sqlx::query(
            "SELECT v.item_id::bigint AS item_id, to_jsonb(v) AS data FROM purchase_item_variant v WHERE v.company_id=$1 AND v.item_id::bigint=ANY($2) ORDER BY v.item_id, v.id",
        )
        .bind(company_id)
        .bind(&item_ids)
        .fetch_all(&state.db)
        .await
        {
            Ok(rows) => rows,
            Err(_) => return internal(),
        }
    };
    let mut variants_by_item: HashMap<i64, Vec<Value>> = HashMap::new();
    for row in variant_rows {
        let item_id: i64 = match row.try_get("item_id") {
            Ok(value) => value,
            Err(_) => return internal(),
        };
        let raw: Value = match row.try_get("data") {
            Ok(value) => value,
            Err(_) => return internal(),
        };
        let mut variant = project_value(&raw, VARIANT_RESPONSE_FIELDS);
        variant_response_defaults(&mut variant);
        variants_by_item.entry(item_id).or_default().push(variant);
    }
    let mut items = Vec::with_capacity(raw_items.len());
    for (raw, id) in raw_items.iter().zip(item_ids) {
        let mut item = project_value(raw, ITEM_RESPONSE_FIELDS);
        response_defaults(&mut item);
        item["variants"] = Value::Array(variants_by_item.remove(&id).unwrap_or_default());
        items.push(item);
    }
    Json(items).into_response()
}

async fn create_catalog_item(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(mut payload): Json<Value>,
) -> Response {
    let company_id = match company(&headers, &state).await {
        Ok(id) => id,
        Err(e) => return e,
    };
    let subject = match actor(&headers, &state, company_id).await {
        Ok(s) => s,
        Err(e) => return e,
    };
    if !valid_required(&payload) {
        return validation_error();
    }
    create_defaults(&mut payload);
    let mut tx = match state.db.begin().await {
        Ok(tx) => tx,
        Err(_) => return internal(),
    };
    let mut builder =
        QueryBuilder::<Postgres>::new("INSERT INTO purchase_item(company_id,order_id,operation_id");
    let fields: BTreeSet<&str> = ITEM_FIELDS
        .iter()
        .chain(ZERO_DEFAULTS)
        .copied()
        .filter(|&field| payload.get(field).is_some())
        .collect();
    for &field in &fields {
        builder.push(",").push(field);
    }
    builder
        .push(") VALUES (")
        .push_bind(company_id)
        .push(",NULL,NULL");
    for field in fields {
        builder.push(",");
        push_value(&mut builder, field, &payload[field]);
    }
    builder.push(") RETURNING id::bigint");
    let id: i64 = match builder.build().fetch_one(&mut *tx).await {
        Ok(row) => match row.try_get("id") {
            Ok(id) => id,
            Err(error) => {
                tracing::error!(%error, "failed to read purchase catalog item id");
                return internal();
            }
        },
        Err(error) => {
            tracing::error!(%error, "failed to create purchase catalog item");
            return internal();
        }
    };
    let ncm = payload
        .get("ncm_code")
        .and_then(Value::as_str)
        .unwrap_or("");
    if let Ok(Some(r))=sqlx::query("SELECT ii_rate,ipi_rate,pis_rate,cofins_rate,icms_rate FROM purchase_ncm_tax WHERE company_id=$1 AND ncm_code=$2").bind(company_id).bind(ncm).fetch_optional(&mut *tx).await {
        if sqlx::query("UPDATE purchase_item SET ii_tax_rate=$1,ipi_tax_rate=$2,pis_tax_rate=$3,cofins_tax_rate=$4,icms_rate=$5 WHERE id=$6 AND company_id=$7")
            .bind(r.get::<f64,_>("ii_rate")).bind(r.get::<f64,_>("ipi_rate")).bind(r.get::<f64,_>("pis_rate")).bind(r.get::<f64,_>("cofins_rate")).bind(r.get::<f64,_>("icms_rate")).bind(id).bind(company_id).execute(&mut *tx).await.is_err() { return internal(); }
    }
    let quantity = payload.get("quantity").and_then(Value::as_i64).unwrap_or(0);
    let qpc = payload
        .get("quantity_per_carton")
        .and_then(Value::as_i64)
        .unwrap_or(1);
    let (length, width, height) = (
        payload
            .get("carton_length")
            .and_then(Value::as_f64)
            .unwrap_or(0.0),
        payload
            .get("carton_width")
            .and_then(Value::as_f64)
            .unwrap_or(0.0),
        payload
            .get("carton_height")
            .and_then(Value::as_f64)
            .unwrap_or(0.0),
    );
    let carton_qty = if qpc > 0 { quantity / qpc } else { 0 };
    let carton_cbm = if length != 0.0 && width != 0.0 && height != 0.0 {
        length * width * height / 1_000_000.0
    } else {
        0.0
    };
    let total_fob = payload
        .get("unit_fob")
        .and_then(Value::as_f64)
        .unwrap_or(0.0)
        * quantity as f64;
    if sqlx::query("UPDATE purchase_item SET carton_quantity=$1,carton_cbm=$2,total_cbm=$3,total_fob=$4 WHERE id=$5 AND company_id=$6")
        .bind(carton_qty).bind(carton_cbm).bind(carton_cbm*carton_qty as f64).bind(round_decimal(total_fob, 2)).bind(id).bind(company_id).execute(&mut *tx).await.is_err(){tracing::error!("failed to set purchase catalog totals");return internal();}
    if let Some(variants) = variants(&payload) {
        let dual = payload.get("voltage_mode").and_then(Value::as_str) == Some("dual");
        if dual && !variants.is_empty() {
            let total_qty: i64 = variants
                .iter()
                .filter_map(|v| v.get("quantity").and_then(Value::as_i64))
                .sum();
            let total_fob: f64 = variants
                .iter()
                .map(|v| {
                    v.get("quantity").and_then(Value::as_f64).unwrap_or(0.0)
                        * v.get("fob_unit_price")
                            .and_then(Value::as_f64)
                            .unwrap_or(0.0)
                })
                .sum();
            let total_sale: f64 = variants
                .iter()
                .map(|v| {
                    v.get("quantity").and_then(Value::as_f64).unwrap_or(0.0)
                        * v.get("selling_price")
                            .and_then(Value::as_f64)
                            .unwrap_or(0.0)
                })
                .sum();
            let qpc = payload
                .get("quantity_per_carton")
                .and_then(Value::as_i64)
                .unwrap_or(1);
            let carton_quantity = if qpc > 0 { total_qty / qpc } else { 0 };
            if sqlx::query("UPDATE purchase_item SET quantity=$1,unit_fob=$2,sale_price=$3,total_fob=$4,carton_quantity=$5,total_cbm=carton_cbm*$5 WHERE id=$6 AND company_id=$7")
            .bind(total_qty).bind(if total_qty>0 {round_decimal(total_fob / total_qty as f64, 4)}else{0.0})
            .bind(if total_qty>0 {round_decimal(total_sale / total_qty as f64, 2)}else{0.0})
            .bind(round_decimal(total_fob, 2)).bind(carton_quantity).bind(id).bind(company_id).execute(&mut *tx).await.is_err(){return internal();}
        }
        if dual && !variants.is_empty() {
            if insert_variant_rows(&mut tx, company_id, id, variants)
                .await
                .is_err()
            {
                return internal();
            }
        }
    }
    let data = match sqlx::query(
        "SELECT to_jsonb(p) AS data FROM purchase_item p WHERE p.id=$1 AND p.company_id=$2",
    )
    .bind(id)
    .bind(company_id)
    .fetch_one(&mut *tx)
    .await
    {
        Ok(r) => r.get::<Value, _>("data"),
        Err(error) => {
            tracing::error!(%error, "failed to read created purchase catalog item");
            return internal();
        }
    };
    let label = data.get("product_name").and_then(Value::as_str);
    let audit_snapshot = json!({"product_name":data.get("product_name"),"product_code":data.get("product_code"),"product_sku":data.get("product_sku"),"ncm_code":data.get("ncm_code"),"supplier":data.get("supplier"),"exporter":data.get("exporter"),"quantity":data.get("quantity"),"unit_fob":data.get("unit_fob"),"unit_exw":data.get("unit_exw"),"sale_price":data.get("sale_price"),"voltage_mode":data.get("voltage_mode"),"order_id":null,"operation_id":null});
    let aud=sqlx::query("INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,source_client,created_at) VALUES(now(),$1,'user',$2,'purchase.catalog_item_created','purchase_item',$3,$4,'success',$5,'web',now())")
        .bind(company_id).bind(&subject).bind(id.to_string()).bind(label).bind(audit_snapshot.to_string()).execute(&mut *tx).await;
    if let Err(error) = aud {
        tracing::error!(%error, "failed to audit purchase catalog item creation");
        return internal();
    }
    if let Err(error) = tx.commit().await {
        tracing::error!(%error, "failed to commit purchase catalog item creation");
        return internal();
    }
    match item_value(&state.db, id, company_id).await {
        Ok(Some(v)) => (StatusCode::CREATED, Json(v)).into_response(),
        Err(error) => {
            tracing::error!(%error, "failed to project created purchase catalog item");
            internal()
        }
        _ => internal(),
    }
}

async fn update_catalog_item(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
    Json(payload): Json<Value>,
) -> Response {
    let company_id = match company(&headers, &state).await {
        Ok(id) => id,
        Err(e) => return e,
    };
    let subject = match actor(&headers, &state, company_id).await {
        Ok(s) => s,
        Err(e) => return e,
    };
    let mut tx = match state.db.begin().await {
        Ok(tx) => tx,
        Err(_) => return internal(),
    };
    let before_row=match sqlx::query("SELECT to_jsonb(p) AS data FROM purchase_item p WHERE p.id=$1 AND p.company_id=$2 FOR UPDATE").bind(id).bind(company_id).fetch_optional(&mut *tx).await {Ok(Some(r))=>r,Ok(None)=>return not_found(),Err(_)=>return internal()};
    let before: Value = before_row.get("data");
    for (field, query) in [
        (
            "order_id",
            "SELECT EXISTS(SELECT 1 FROM purchase_order WHERE id=$1 AND company_id=$2)",
        ),
        (
            "operation_id",
            "SELECT EXISTS(SELECT 1 FROM purchase_import_operation WHERE id=$1 AND company_id=$2)",
        ),
    ] {
        if let Some(requested) = payload.get(field).filter(|value| !value.is_null()) {
            let Some(destination) = requested.as_i64() else {
                return validation_error();
            };
            match sqlx::query_scalar::<_, bool>(query)
                .bind(destination)
                .bind(company_id)
                .fetch_one(&mut *tx)
                .await
            {
                Ok(true) => (),
                Ok(false) => return not_found(),
                Err(_) => return internal(),
            }
        }
    }
    if let Some(vs) = variants(&payload) {
        if sqlx::query("DELETE FROM purchase_item_variant WHERE item_id=$1 AND company_id=$2")
            .bind(id)
            .bind(company_id)
            .execute(&mut *tx)
            .await
            .is_err()
        {
            return internal();
        }
        if payload
            .get("voltage_mode")
            .and_then(Value::as_str)
            .map(|mode| {
                if mode.is_empty() {
                    before
                        .get("voltage_mode")
                        .and_then(Value::as_str)
                        .unwrap_or("single")
                } else {
                    mode
                }
            })
            .unwrap_or("single")
            == "dual"
        {
            let total_qty: i64 = vs
                .iter()
                .filter_map(|v| v.get("quantity").and_then(Value::as_i64))
                .sum();
            let total_fob: f64 = vs
                .iter()
                .map(|v| {
                    v.get("quantity").and_then(Value::as_f64).unwrap_or(0.0)
                        * v.get("fob_unit_price")
                            .and_then(Value::as_f64)
                            .unwrap_or(0.0)
                })
                .sum();
            let total_sale: f64 = vs
                .iter()
                .map(|v| {
                    v.get("quantity").and_then(Value::as_f64).unwrap_or(0.0)
                        * v.get("selling_price")
                            .and_then(Value::as_f64)
                            .unwrap_or(0.0)
                })
                .sum();
            if sqlx::query("UPDATE purchase_item SET quantity=$1,unit_fob=$2,sale_price=$3 WHERE id=$4 AND company_id=$5").bind(total_qty).bind(if total_qty>0{round_decimal(total_fob / total_qty as f64, 4)}else{0.0}).bind(if total_qty>0{round_decimal(total_sale / total_qty as f64, 2)}else{0.0}).bind(id).bind(company_id).execute(&mut *tx).await.is_err(){return internal();}
        }
        if insert_variant_rows(&mut tx, company_id, id, vs)
            .await
            .is_err()
        {
            return internal();
        }
    }
    let mut builder = QueryBuilder::<Postgres>::new("UPDATE purchase_item SET ");
    if append_fields(&mut builder, &payload, UPDATE_FIELDS, true) {
        builder
            .push(" WHERE id=")
            .push_bind(id)
            .push(" AND company_id=")
            .push_bind(company_id)
            .push(" RETURNING id");
        if builder.build().fetch_optional(&mut *tx).await.is_err() {
            return internal();
        }
    }
    if let Some(ncm) = payload
        .get("ncm_code")
        .and_then(Value::as_str)
        .filter(|s| !s.is_empty())
    {
        if let Ok(Some(r))=sqlx::query("SELECT ii_rate,ipi_rate,pis_rate,cofins_rate,icms_rate FROM purchase_ncm_tax WHERE company_id=$1 AND ncm_code=$2").bind(company_id).bind(ncm).fetch_optional(&mut *tx).await {
            if sqlx::query("UPDATE purchase_item SET ii_tax_rate=$1,ipi_tax_rate=$2,pis_tax_rate=$3,cofins_tax_rate=$4,icms_rate=$5 WHERE id=$6 AND company_id=$7").bind(r.get::<f64,_>("ii_rate")).bind(r.get::<f64,_>("ipi_rate")).bind(r.get::<f64,_>("pis_rate")).bind(r.get::<f64,_>("cofins_rate")).bind(r.get::<f64,_>("icms_rate")).bind(id).bind(company_id).execute(&mut *tx).await.is_err(){return internal();}
        }
    }
    let after: Value = match sqlx::query(
        "SELECT to_jsonb(p) AS data FROM purchase_item p WHERE p.id=$1 AND p.company_id=$2",
    )
    .bind(id)
    .bind(company_id)
    .fetch_one(&mut *tx)
    .await
    {
        Ok(r) => r.get("data"),
        Err(_) => return internal(),
    };
    let requested: Value = Value::Object(
        payload
            .as_object()
            .cloned()
            .unwrap_or_default()
            .into_iter()
            .filter(|(k, _)| k != "variants")
            .collect(),
    );
    let audit_changes =
        json!({"before":snapshot(&before),"requested":requested,"after":snapshot(&after)});
    if audit(
        &mut tx,
        company_id,
        &subject,
        "purchase.catalog_item_updated",
        id,
        after.get("product_name").and_then(Value::as_str),
        audit_changes,
    )
    .await
    .is_err()
        || tx.commit().await.is_err()
    {
        return internal();
    }
    match item_value(&state.db, id, company_id).await {
        Ok(Some(v)) => Json(v).into_response(),
        Ok(None) => not_found(),
        Err(_) => internal(),
    }
}

async fn delete_catalog_item(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
) -> Response {
    let company_id = match company(&headers, &state).await {
        Ok(id) => id,
        Err(e) => return e,
    };
    let subject = match actor(&headers, &state, company_id).await {
        Ok(s) => s,
        Err(e) => return e,
    };
    let mut tx = match state.db.begin().await {
        Ok(tx) => tx,
        Err(_) => return internal(),
    };
    let row=match sqlx::query("SELECT to_jsonb(p) AS data FROM purchase_item p WHERE p.id=$1 AND p.company_id=$2 FOR UPDATE").bind(id).bind(company_id).fetch_optional(&mut *tx).await{Ok(Some(r))=>r,Ok(None)=>return not_found(),Err(_)=>return internal()};
    let item: Value = row.get("data");
    let product_name = item
        .get("product_name")
        .and_then(Value::as_str)
        .unwrap_or("");
    let snap = snapshot(&item);
    let aud=sqlx::query("INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,source_client,created_at) VALUES(now(),$1,'user',$2,'purchase.catalog_item_deleted','purchase_item',$3,$4,'success',$5,'web',now())")
        .bind(company_id).bind(&subject).bind(id.to_string()).bind(item.get("product_name").and_then(Value::as_str)).bind(snap.to_string()).execute(&mut *tx).await;
    if aud.is_err() {
        return internal();
    }
    if product_name.trim().is_empty() {
        if sqlx::query("UPDATE purchase_item SET is_catalog_deleted=true WHERE id=$1 AND company_id=$2").bind(id).bind(company_id).execute(&mut *tx).await.is_err(){return internal();}
    } else if sqlx::query("UPDATE purchase_item SET is_catalog_deleted=true WHERE company_id=$1 AND lower(trim(product_name))=lower(trim($2))").bind(company_id).bind(product_name).execute(&mut *tx).await.is_err(){return internal();}
    let result = if product_name.trim().is_empty() {
        if sqlx::query("DELETE FROM purchase_item_variant WHERE item_id=$1")
            .bind(id)
            .execute(&mut *tx)
            .await
            .is_err()
        {
            return internal();
        }
        sqlx::query("DELETE FROM purchase_item WHERE id=$1 AND company_id=$2 AND order_id IS NULL AND operation_id IS NULL").bind(id).bind(company_id).execute(&mut *tx).await
    } else {
        if sqlx::query("DELETE FROM purchase_item_variant v USING purchase_item p WHERE v.item_id=p.id AND p.company_id=$1 AND p.order_id IS NULL AND p.operation_id IS NULL AND lower(trim(p.product_name))=lower(trim($2))").bind(company_id).bind(product_name).execute(&mut *tx).await.is_err(){return internal();}
        sqlx::query("DELETE FROM purchase_item WHERE company_id=$1 AND order_id IS NULL AND operation_id IS NULL AND lower(trim(product_name))=lower(trim($2))").bind(company_id).bind(product_name).execute(&mut *tx).await
    };
    if result.is_err() || tx.commit().await.is_err() {
        return internal();
    }
    StatusCode::NO_CONTENT.into_response()
}
