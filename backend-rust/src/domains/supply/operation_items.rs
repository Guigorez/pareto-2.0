//! Company scoped item mutations belonging to an import operation.
//!
//! This endpoint keeps membership checks, item/variant writes, the supported
//! deterministic recalculation, and the audit event in one database transaction.

use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{patch, post},
    Json, Router,
};
use serde_json::{json, Map, Value};
use sqlx::{Postgres, Row, Transaction};
use std::sync::Arc;

use super::super::purchase_item_defaults::ZERO_DEFAULTS;
use crate::AppState;

const ITEM_FIELDS: &[&str] = &[
    "order_id",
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
    "sale_price",
    "market_price_comp",
    "our_price",
    "voltage_mode",
    "voltage",
    "sku_127v",
    "sku_220v",
    "sku_bivolt",
    "is_spare_part",
    "spare_parts_json",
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
    "extra_cost",
    "fca_cost",
    "inland_cost",
    "coaching_cost",
    "ml_link_1",
    "ml_link_2",
    "ml_link_3",
];

const CREATE_ONLY_FIELDS: &[&str] = &[
    "ii_tax_rate",
    "ipi_tax_rate",
    "pis_tax_rate",
    "cofins_tax_rate",
    "icms_rate",
    "is_catalog_deleted",
    "shopee_fixed_cost",
    "channel_metrics",
];

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(
            "/api/v1/purchase/operations/:operation_id/items",
            post(create),
        )
        .route(
            "/api/v1/purchase/operations/:operation_id/items/:item_id",
            patch(update).delete(remove),
        )
}

fn error(status: StatusCode, detail: impl Into<String>) -> Response {
    (status, Json(json!({"detail":detail.into()}))).into_response()
}
fn internal() -> Response {
    error(StatusCode::INTERNAL_SERVER_ERROR, "internal server error")
}
fn db_error(error: sqlx::Error) -> Response {
    if let sqlx::Error::Database(database_error) = &error {
        tracing::error!(code = ?database_error.code(), table = ?database_error.table(),
            constraint = ?database_error.constraint(), "purchase item database operation failed");
    } else {
        tracing::error!(%error, "purchase item database operation failed");
    }
    internal()
}
fn not_found(detail: &str) -> Response {
    error(StatusCode::NOT_FOUND, detail)
}
fn bad(detail: &str) -> Response {
    error(StatusCode::UNPROCESSABLE_ENTITY, detail)
}

async fn write_context(headers: &HeaderMap, state: &AppState) -> Result<(i64, String), Response> {
    let actor = crate::authorized_actor(headers, state)
        .await
        .map_err(IntoResponse::into_response)?;
    if !actor.is_superuser {
        let subject = crate::authenticate(headers, state)
            .await
            .map_err(IntoResponse::into_response)?;
        super::super::require_explicit_capability(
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
                    "Permissão necessária: procurement.operations_manage.",
                )
            } else {
                response
            }
        })?;
    }
    Ok((actor.company_id, actor.user_id))
}

fn object(body: Value) -> Result<Map<String, Value>, Response> {
    body.as_object()
        .cloned()
        .ok_or_else(|| bad("Input should be a valid dictionary"))
}

fn item_snapshot(item: &Value) -> Value {
    json!({
        "product_name": item["product_name"],
        "product_code": item["product_code"],
        "product_sku": item["product_sku"],
        "ncm_code": item["ncm_code"],
        "quantity": item["quantity"],
        "unit_fob": item["unit_fob"],
        "operation_id": item["operation_id"],
        "order_id": item["order_id"],
    })
}

async fn audit(
    tx: &mut Transaction<'_, Postgres>,
    company: i64,
    actor: &str,
    headers: &HeaderMap,
    action: &str,
    id: i64,
    label: &str,
    changes: Value,
) -> Result<(), sqlx::Error> {
    sqlx::query(
        r#"INSERT INTO audit_events
      (occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,
       entity_id,entity_label_snapshot,outcome,changes_json,source_client,request_id,created_at)
      VALUES(now(),$1,'user',$2,(SELECT name FROM "user" WHERE id=$2),$3,'purchase_item',
       $4,$5,'success',$6,'web',$7,now())"#,
    )
    .bind(company)
    .bind(actor)
    .bind(action)
    .bind(id.to_string())
    .bind(label)
    .bind(changes.to_string())
    .bind(
        headers
            .get("x-request-id")
            .and_then(|v| v.to_str().ok())
            .map(|v| v.chars().take(128).collect::<String>()),
    )
    .execute(&mut **tx)
    .await?;
    Ok(())
}

async fn return_item(
    tx: &mut Transaction<'_, Postgres>,
    company: i64,
    id: i64,
) -> Result<Value, sqlx::Error> {
    let row = sqlx::query(
        r#"SELECT (to_jsonb(i) - 'company_id')||jsonb_build_object('variants',
      coalesce((SELECT jsonb_agg(to_jsonb(v) - 'company_id' ORDER BY v.id) FROM purchase_item_variant v
                WHERE v.company_id=i.company_id AND v.item_id=i.id),'[]'::jsonb)) AS value
      FROM purchase_item i WHERE i.company_id=$1 AND i.id=$2"#,
    )
    .bind(company)
    .bind(id)
    .fetch_one(&mut **tx)
    .await?;
    row.try_get("value")
}

async fn insert_item(
    tx: &mut Transaction<'_, Postgres>,
    company: i64,
    operation: i64,
    body: &Map<String, Value>,
) -> Result<i64, Response> {
    if body.get("product_name").and_then(Value::as_str).is_none()
        || body.get("ncm_code").and_then(Value::as_str).is_none()
        || body
            .get("quantity")
            .and_then(Value::as_i64)
            .and_then(|v| i32::try_from(v).ok())
            .is_none()
    {
        return Err(bad(
            "product_name, ncm_code and integer quantity are required",
        ));
    }
    let mut record: Map<String, Value> = ZERO_DEFAULTS
        .iter()
        .map(|field| ((*field).to_owned(), json!(0)))
        .collect();
    record.extend([
        ("company_id".into(), json!(company)),
        ("operation_id".into(), json!(operation)),
        ("is_spare_part".into(), json!(false)),
        ("is_catalog_deleted".into(), json!(false)),
        ("voltage_mode".into(), json!("single")),
        ("quantity_per_carton".into(), json!(1)),
    ]);
    for &field in ITEM_FIELDS
        .iter()
        .chain(CREATE_ONLY_FIELDS)
        .filter(|&&field| field != "order_id")
    {
        if let Some(value) = body.get(field) {
            record.insert(field.to_owned(), value.clone());
        }
    }
    // Column identifiers come exclusively from the above constants and fixed
    // defaults, while values are bound separately as a jsonb parameter.
    let fields = record
        .keys()
        .map(String::as_str)
        .collect::<Vec<_>>()
        .join(",");
    let sql = format!(
        "INSERT INTO purchase_item({fields}) SELECT {fields}
        FROM jsonb_populate_record(NULL::purchase_item,$1) RETURNING id::bigint"
    );
    sqlx::query_scalar(&sql)
        .bind(Value::Object(record))
        .fetch_one(&mut **tx)
        .await
        .map_err(db_error)
}

async fn sync_variants(
    tx: &mut Transaction<'_, Postgres>,
    company: i64,
    item: i64,
    body: &Map<String, Value>,
    mode: &str,
) -> Result<(), Response> {
    let Some(value) = body.get("variants").filter(|v| !v.is_null()) else {
        return Ok(());
    };
    let Some(variants) = value.as_array() else {
        return Err(bad("variants should be a list"));
    };
    sqlx::query("DELETE FROM purchase_item_variant WHERE company_id=$1 AND item_id=$2")
        .bind(company)
        .bind(item)
        .execute(&mut **tx)
        .await
        .map_err(db_error)?;
    let mut total_qty = 0_i64;
    let mut total_fob = 0.0_f64;
    let mut total_sale = 0.0_f64;
    let mut voltages = Vec::with_capacity(variants.len());
    let mut quantities = Vec::with_capacity(variants.len());
    let mut fobs = Vec::with_capacity(variants.len());
    let mut sales = Vec::with_capacity(variants.len());
    let mut skus = Vec::with_capacity(variants.len());
    for variant in variants {
        let voltage = variant
            .get("voltage")
            .and_then(Value::as_str)
            .ok_or_else(|| bad("variant voltage required"))?;
        let quantity = match variant.get("quantity") {
            Some(value) => value
                .as_i64()
                .and_then(|value| i32::try_from(value).ok())
                .ok_or_else(|| bad("variant quantity must be an integer"))?,
            None => 0,
        };
        let fob = variant
            .get("fob_unit_price")
            .and_then(Value::as_f64)
            .unwrap_or(0.0);
        let sale = variant
            .get("selling_price")
            .and_then(Value::as_f64)
            .unwrap_or(0.0);
        voltages.push(voltage);
        quantities.push(quantity);
        fobs.push(fob);
        sales.push(sale);
        skus.push(variant.get("sku").and_then(Value::as_str));
        total_qty += i64::from(quantity);
        total_fob += quantity as f64 * fob;
        total_sale += quantity as f64 * sale;
    }
    if !variants.is_empty() {
        sqlx::query(
            "INSERT INTO purchase_item_variant(company_id,item_id,voltage,quantity,fob_unit_price,selling_price,sku,unit_import_cost,unit_final_cost,margin_contribution,margin_contribution_percent,margin_net,margin_net_percent,margin_no_difal,margin_no_difal_percent) SELECT $1,$2,t.voltage,t.quantity,t.fob_unit_price,t.selling_price,t.sku,0,0,0,0,0,0,0,0 FROM unnest($3::text[],$4::integer[],$5::float8[],$6::float8[],$7::text[]) AS t(voltage,quantity,fob_unit_price,selling_price,sku)",
        )
        .bind(company)
        .bind(item)
        .bind(&voltages)
        .bind(&quantities)
        .bind(&fobs)
        .bind(&sales)
        .bind(&skus)
        .execute(&mut **tx)
        .await
        .map_err(db_error)?;
    }
    if mode == "dual" {
        sqlx::query("UPDATE purchase_item SET quantity=$3,unit_fob=$4,sale_price=$5 WHERE company_id=$1 AND id=$2")
            .bind(company).bind(item).bind(total_qty)
            .bind(if total_qty > 0 { (total_fob / total_qty as f64 * 10_000.0).round() / 10_000.0 } else { 0.0 })
            .bind(if total_qty > 0 { (total_sale / total_qty as f64 * 100.0).round() / 100.0 } else { 0.0 })
            .execute(&mut **tx).await.map_err(db_error)?;
    }
    Ok(())
}

async fn update_fields(
    tx: &mut Transaction<'_, Postgres>,
    company: i64,
    item: i64,
    body: &Map<String, Value>,
) -> Result<(), Response> {
    let fields: Vec<&str> = ITEM_FIELDS
        .iter()
        .copied()
        .filter(|field| body.contains_key(*field))
        .collect();
    if fields.is_empty() {
        return Ok(());
    }
    let assignments = fields
        .iter()
        .map(|field| format!("{field}=(jsonb_populate_record(NULL::purchase_item,$3)).{field}"))
        .collect::<Vec<_>>()
        .join(",");
    let sql = format!("UPDATE purchase_item SET {assignments} WHERE company_id=$1 AND id=$2");
    sqlx::query(&sql)
        .bind(company)
        .bind(item)
        .bind(Value::Object(body.clone()))
        .execute(&mut **tx)
        .await
        .map_err(db_error)?;
    Ok(())
}

async fn apply_ncm(
    tx: &mut Transaction<'_, Postgres>,
    company: i64,
    item: i64,
    code: Option<&str>,
) -> Result<(), Response> {
    let Some(code) = code.filter(|code| !code.is_empty()) else {
        return Ok(());
    };
    sqlx::query(r#"UPDATE purchase_item i SET ii_tax_rate=n.ii_rate,ipi_tax_rate=n.ipi_rate,
       pis_tax_rate=n.pis_rate,cofins_tax_rate=n.cofins_rate,icms_rate=n.icms_rate
       FROM purchase_ncm_tax n WHERE i.company_id=$1 AND i.id=$2 AND n.company_id=$1 AND n.ncm_code=$3"#)
        .bind(company).bind(item).bind(code).execute(&mut **tx).await.map_err(db_error)?;
    Ok(())
}

/// Recalculate item and container costs. The per-marketplace profitability
/// simulation still uses its own formulas in the Python reference.
async fn recalculate(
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
    sqlx::query(r#"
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
        WHERE i.id=t.id AND i.company_id=$1"#)
        .bind(company).bind(operation).bind(exchange_rate).execute(&mut **tx).await.map_err(db_error)?;
    let definitive_total = if mode == "preco_definitivo" {
        sqlx::query_scalar::<_, f64>(r#"SELECT (ii_value+ipi_value+pis_value+cofins_value+siscomex_value+
          icms_value+afrmm_value+armazenagem_dtc+armazenagem_clif+transporte_dtc+scanner_ioa+
          honorarios_despacho+emissao_li+taxa_li+sda_value+transporte_value+tarifas_bancarias+
          inmetro_value+recebimento_lisa+inspecao_qima+produtos_pi+produtos_mold+frete_gnh_value+
          CASE WHEN jsonb_typeof(dynamic_costs::jsonb)='object' THEN COALESCE((SELECT sum((value #>> '{}')::numeric)
            FROM jsonb_each(dynamic_costs::jsonb) WHERE value<>'null'::jsonb),0) ELSE 0 END)::float8 AS value
          FROM purchase_definitive_cost WHERE operation_id=$1"#)
            .bind(operation).fetch_optional(&mut **tx).await.map_err(db_error)?.unwrap_or(0.0)
    } else {
        0.0
    };
    recalculate_landed_cost(tx, company, operation, exchange_rate, definitive_total).await?;
    sqlx::query(r#"UPDATE purchase_order po SET
       total_products_value=x.fob,total_freight=x.freight,total_insurance=x.insurance,
       total_cif=x.cif,total_ii=x.ii,total_ipi=x.ipi,total_pis=x.pis,total_cofins=x.cofins,
       total_siscomex=x.siscomex,total_import_cost=x.import_cost,final_total_cost=x.final_cost,
       total_di_taxes=x.di_taxes,total_handling=x.handling,exchange_rate=$3,updated_at=now()
       FROM (SELECT po2.id order_id,coalesce(sum(i.total_fob),0) fob,
         coalesce(sum(i.freight_cost),0) freight,coalesce(sum(i.insurance_cost),0) insurance,
         coalesce(sum(i.customs_value),0) cif,coalesce(sum(i.ii_value),0) ii,coalesce(sum(i.ipi_value),0) ipi,
         coalesce(sum(i.pis_value),0) pis,coalesce(sum(i.cofins_value),0) cofins,coalesce(sum(i.siscomex_value),0) siscomex,
         coalesce(sum(i.total_import_cost),0) import_cost,coalesce(sum(i.final_total_cost),0) final_cost,
         coalesce(sum(i.di_taxes_value),0) di_taxes,coalesce(sum(i.handling_cost),0) handling
         FROM purchase_order po2 LEFT JOIN purchase_item i ON i.company_id=po2.company_id AND i.order_id=po2.id
         WHERE po2.company_id=$1 AND po2.operation_id=$2 GROUP BY po2.id) x
       WHERE po.company_id=$1 AND po.operation_id=$2 AND po.id=x.order_id"#)
        .bind(company).bind(operation).bind(exchange_rate).execute(&mut **tx).await.map_err(db_error)?;
    Ok(())
}

async fn recalculate_landed_cost(
    tx: &mut Transaction<'_, Postgres>,
    company: i64,
    operation: i64,
    exchange_rate: f64,
    definitive_total: f64,
) -> Result<(), Response> {
    sqlx::query(r#"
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
      FROM amounts a WHERE i.id=a.id AND i.company_id=$1"#)
        .bind(company).bind(operation).bind(exchange_rate).bind(definitive_total)
        .execute(&mut **tx).await.map_err(db_error)?;
    sqlx::query(r#"UPDATE purchase_item_variant v SET unit_import_cost =
        (CASE WHEN v.fob_unit_price>0 THEN v.fob_unit_price ELSE i.unit_fob END)*$3 +
        CASE WHEN i.quantity>0 THEN (i.final_total_cost-i.total_fob*$3)/i.quantity ELSE 0 END
      FROM purchase_item i LEFT JOIN purchase_order p ON p.id=i.order_id AND p.company_id=i.company_id
      WHERE v.item_id=i.id AND v.company_id=$1 AND i.company_id=$1
        AND i.voltage_mode='dual' AND (i.operation_id=$2 OR p.operation_id=$2)"#)
        .bind(company).bind(operation).bind(exchange_rate).execute(&mut **tx).await.map_err(db_error)?;
    Ok(())
}

async fn create(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(operation): Path<i64>,
    Json(body): Json<Value>,
) -> Result<Response, Response> {
    let (company, actor) = write_context(&headers, &state).await?;
    let body = object(body)?;
    if body
        .get("variants")
        .is_some_and(|variants| !variants.is_null() && !variants.is_array())
    {
        return Err(bad("variants should be a list"));
    }
    let mut tx = state.db.begin().await.map_err(db_error)?;
    let exists = sqlx::query(
        "SELECT id FROM purchase_import_operation WHERE company_id=$1 AND id=$2 FOR UPDATE",
    )
    .bind(company)
    .bind(operation)
    .fetch_optional(&mut *tx)
    .await
    .map_err(db_error)?;
    if exists.is_none() {
        return Err(not_found("Operation not found"));
    }
    let id = insert_item(&mut tx, company, operation, &body).await?;
    apply_ncm(
        &mut tx,
        company,
        id,
        body.get("ncm_code").and_then(Value::as_str),
    )
    .await?;
    let mode = body
        .get("voltage_mode")
        .and_then(Value::as_str)
        .unwrap_or("single");
    if mode == "dual"
        && body
            .get("variants")
            .and_then(Value::as_array)
            .is_some_and(|variants| !variants.is_empty())
    {
        sync_variants(&mut tx, company, id, &body, mode).await?;
    }
    recalculate(&mut tx, company, operation).await?;
    let item = return_item(&mut tx, company, id).await.map_err(db_error)?;
    audit(
        &mut tx,
        company,
        &actor,
        &headers,
        "purchase.item_created",
        id,
        item["product_name"].as_str().unwrap_or(""),
        item_snapshot(&item),
    )
    .await
    .map_err(db_error)?;
    tx.commit().await.map_err(db_error)?;
    Ok(Json(item).into_response())
}

async fn update(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((operation, item)): Path<(i64, i64)>,
    Json(body): Json<Value>,
) -> Result<Response, Response> {
    let (company, actor) = write_context(&headers, &state).await?;
    let body = object(body)?;
    let mut tx = state.db.begin().await.map_err(db_error)?;
    if sqlx::query(
        "SELECT id FROM purchase_import_operation WHERE company_id=$1 AND id=$2 FOR UPDATE",
    )
    .bind(company)
    .bind(operation)
    .fetch_optional(&mut *tx)
    .await
    .map_err(db_error)?
    .is_none()
    {
        return Err(not_found("Operation not found"));
    }
    let before_row = sqlx::query(
        r#"SELECT to_jsonb(i) AS value FROM purchase_item i LEFT JOIN purchase_order po
       ON po.company_id=i.company_id AND po.id=i.order_id WHERE i.company_id=$1 AND i.id=$2
       AND (i.operation_id=$3 OR po.operation_id=$3) FOR UPDATE OF i"#,
    )
    .bind(company)
    .bind(item)
    .bind(operation)
    .fetch_optional(&mut *tx)
    .await
    .map_err(db_error)?;
    let Some(before_row) = before_row else {
        return Err(not_found("Item not found"));
    };
    let before: Value = before_row.try_get("value").map_err(db_error)?;
    if let Some(target) = body.get("order_id").filter(|value| !value.is_null()) {
        let target = target
            .as_i64()
            .ok_or_else(|| bad("order_id must be an integer"))?;
        let allowed = sqlx::query_scalar::<_, bool>(
            "SELECT EXISTS(SELECT 1 FROM purchase_order WHERE company_id=$1 AND operation_id=$2 AND id=$3)",
        ).bind(company).bind(operation).bind(target).fetch_one(&mut *tx).await.map_err(db_error)?;
        if !allowed {
            return Err(not_found("Order not found"));
        }
    }
    if body
        .get("operation_id")
        .is_some_and(|value| !value.is_null() && value.as_i64() != Some(operation))
    {
        return Err(bad("operation_id must match the operation in the path"));
    }
    sqlx::query("UPDATE purchase_item SET operation_id=coalesce(operation_id,$3) WHERE company_id=$1 AND id=$2")
        .bind(company).bind(item).bind(operation).execute(&mut *tx).await.map_err(db_error)?;
    let mode = body
        .get("voltage_mode")
        .and_then(Value::as_str)
        .unwrap_or("single");
    sync_variants(&mut tx, company, item, &body, mode).await?;
    update_fields(&mut tx, company, item, &body).await?;
    apply_ncm(
        &mut tx,
        company,
        item,
        body.get("ncm_code").and_then(Value::as_str),
    )
    .await?;
    if body.get("sync_to_catalog").and_then(Value::as_bool) == Some(true) {
        let changes = ["description", "product_code", "photo_url"]
            .into_iter()
            .filter(|key| body.get(*key).is_some_and(|value| !value.is_null()))
            .collect::<Vec<_>>();
        if !changes.is_empty() {
            let assignments = changes
                .iter()
                .map(|key| format!("{key}=(jsonb_populate_record(NULL::purchase_item,$2)).{key}"))
                .collect::<Vec<_>>()
                .join(",");
            let sql=format!("UPDATE purchase_item SET {assignments} WHERE company_id=$1 AND product_name=(SELECT product_name FROM purchase_item WHERE company_id=$1 AND id=$3)");
            sqlx::query(&sql)
                .bind(company)
                .bind(Value::Object(body.clone()))
                .bind(item)
                .execute(&mut *tx)
                .await
                .map_err(db_error)?;
        }
    }
    recalculate(&mut tx, company, operation).await?;
    let after = return_item(&mut tx, company, item)
        .await
        .map_err(db_error)?;
    let requested: Map<String, Value> = body
        .into_iter()
        .filter(|(field, _)| {
            ITEM_FIELDS.contains(&field.as_str())
                || matches!(field.as_str(), "sync_to_catalog" | "operation_id")
        })
        .collect();
    audit(
        &mut tx,
        company,
        &actor,
        &headers,
        "purchase.item_updated",
        item,
        after["product_name"].as_str().unwrap_or(""),
        json!({
            "before":item_snapshot(&before), "requested":requested, "after":item_snapshot(&after)
        }),
    )
    .await
    .map_err(db_error)?;
    tx.commit().await.map_err(db_error)?;
    Ok(Json(after).into_response())
}

async fn remove(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((operation, item)): Path<(i64, i64)>,
    axum::extract::Query(query): axum::extract::Query<RemoveQuery>,
) -> Result<Response, Response> {
    let (company, actor) = write_context(&headers, &state).await?;
    let mut tx = state.db.begin().await.map_err(db_error)?;
    if sqlx::query(
        "SELECT id FROM purchase_import_operation WHERE company_id=$1 AND id=$2 FOR UPDATE",
    )
    .bind(company)
    .bind(operation)
    .fetch_optional(&mut *tx)
    .await
    .map_err(db_error)?
    .is_none()
    {
        return Err(not_found("Operation not found"));
    }
    let row = sqlx::query_scalar::<_, Value>(
        r#"SELECT to_jsonb(i) FROM purchase_item i LEFT JOIN purchase_order po
      ON po.company_id=i.company_id AND po.id=i.order_id WHERE i.company_id=$1 AND i.id=$2
      AND (i.operation_id=$3 OR po.operation_id=$3) FOR UPDATE OF i"#,
    )
    .bind(company)
    .bind(item)
    .bind(operation)
    .fetch_optional(&mut *tx)
    .await
    .map_err(db_error)?;
    let Some(row) = row else {
        tx.rollback().await.map_err(db_error)?;
        return Ok((StatusCode::NO_CONTENT, ()).into_response());
    };
    let mut snapshot = item_snapshot(&row);
    snapshot["keep_in_catalog"] = json!(query.keep_in_catalog);
    audit(
        &mut tx,
        company,
        &actor,
        &headers,
        if query.keep_in_catalog {
            "purchase.item_detached_from_operation"
        } else {
            "purchase.item_deleted"
        },
        item,
        row["product_name"].as_str().unwrap_or(""),
        snapshot,
    )
    .await
    .map_err(db_error)?;
    if query.keep_in_catalog {
        sqlx::query("UPDATE purchase_item SET operation_id=NULL,order_id=NULL WHERE company_id=$1 AND id=$2").bind(company).bind(item).execute(&mut *tx).await.map_err(db_error)?;
    } else {
        sqlx::query("DELETE FROM purchase_item_variant WHERE company_id=$1 AND item_id=$2")
            .bind(company)
            .bind(item)
            .execute(&mut *tx)
            .await
            .map_err(db_error)?;
        sqlx::query("DELETE FROM purchase_item WHERE company_id=$1 AND id=$2")
            .bind(company)
            .bind(item)
            .execute(&mut *tx)
            .await
            .map_err(db_error)?;
    }
    recalculate(&mut tx, company, operation).await?;
    tx.commit().await.map_err(db_error)?;
    Ok((StatusCode::NO_CONTENT, ()).into_response())
}

#[derive(serde::Deserialize)]
struct RemoveQuery {
    #[serde(default)]
    keep_in_catalog: bool,
}
