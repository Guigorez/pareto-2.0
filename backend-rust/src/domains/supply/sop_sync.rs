//! Purchasing operation to S&OP target synchronization.
//!
//! Mirrors `purchase/sync_service.py`: eligible operation delivery dates pick
//! the target month, item quantities are grouped by material and period, and
//! missing SKUs/materials are returned as skipped rows.

use axum::{
    extract::State,
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::post,
    Json, Router,
};
use chrono::{Datelike, NaiveDate};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use std::{collections::HashMap, sync::Arc};

use crate::{authenticate, authorized_company, AppState};

pub(crate) fn router() -> Router<Arc<AppState>> {
    Router::new().route("/api/v1/purchase/sync-to-sop", post(sync_to_sop))
}

#[derive(Deserialize)]
struct Input {
    operation_ids: Vec<i64>,
    #[serde(default = "default_mode")]
    mode: String,
}

fn default_mode() -> String {
    "overwrite".to_owned()
}

#[derive(Clone)]
struct Aggregate {
    material_id: i32,
    sku: String,
    qty: i64,
    year: i32,
    month: i32,
}

fn internal() -> Response {
    (
        StatusCode::INTERNAL_SERVER_ERROR,
        Json(json!({"detail":"internal server error"})),
    )
        .into_response()
}

async fn sync_to_sop(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(input): Json<Input>,
) -> Response {
    let company_id = match authorized_company(&headers, &state).await {
        Ok(company) => company,
        Err(error) => return error.into_response(),
    };
    let subject = match authenticate(&headers, &state).await {
        Ok(subject) => subject,
        Err(error) => return error.into_response(),
    };
    if let Err(error) =
        super::require_capability(&state.db, company_id, &subject, "procurement.sync_sop").await
    {
        return error;
    }

    let mut tx = match state.db.begin().await {
        Ok(tx) => tx,
        Err(_) => return internal(),
    };

    // Python first filters by company and non-null delivery date. Keep the
    // operation lookup separate so an invalid date remains a skipped result.
    let operations = match sqlx::query(
        "SELECT id,name,date_entregue::text AS delivery_date FROM purchase_import_operation \
         WHERE company_id=$1 AND id::bigint=ANY($2) AND date_entregue IS NOT NULL ORDER BY id",
    )
    .bind(company_id)
    .bind(&input.operation_ids)
    .fetch_all(&mut *tx)
    .await
    {
        Ok(rows) => rows,
        Err(error) => {
            tracing::error!(error = %error, "S&OP sync operation lookup failed");
            return internal();
        }
    };

    if operations.is_empty() {
        let _ = tx.rollback().await;
        return Json(json!({
            "synced": [],
            "skipped": [{"sku":"N/A","reason":"Nenhuma operação válida (com data de entrega) encontrada"}]
        }))
        .into_response();
    }

    let mut skipped = Vec::<Value>::new();
    let mut valid = Vec::<(i32, i32, i32)>::new();
    for row in operations {
        let id: i32 = row.get("id");
        let name: String = row.get("name");
        let delivery_date: String = row.get("delivery_date");
        let date_prefix = delivery_date.get(..10).unwrap_or("");
        match NaiveDate::parse_from_str(date_prefix, "%Y-%m-%d") {
            Ok(date) => valid.push((id, date.year(), date.month() as i32)),
            Err(_) => skipped.push(json!({
                "sku":"N/A",
                "reason":format!("Operação {name} com formato de data inválido")
            })),
        }
    }

    // If all dated operations have malformed dates, Python returns those skips
    // without loading or writing any targets.
    if valid.is_empty() {
        let _ = tx.rollback().await;
        return Json(json!({"synced": [], "skipped": skipped})).into_response();
    }

    let operation_ids: Vec<i32> = valid.iter().map(|(id, _, _)| *id).collect();
    let period_by_operation: HashMap<i32, (i32, i32)> = valid
        .into_iter()
        .map(|(id, year, month)| (id, (year, month)))
        .collect();
    let item_rows = match sqlx::query(
        "SELECT o.id AS operation_id, o.name AS operation_name, po.id AS order_id, \
                pi.id AS item_id, pi.product_name, pi.product_sku, pi.quantity \
         FROM purchase_import_operation o \
         JOIN purchase_order po ON po.company_id=o.company_id AND po.operation_id=o.id \
         JOIN purchase_item pi ON pi.company_id=po.company_id AND pi.order_id=po.id \
         WHERE o.company_id=$1 AND o.id=ANY($2) \
         ORDER BY o.id, po.id, pi.id",
    )
    .bind(company_id)
    .bind(&operation_ids)
    .fetch_all(&mut *tx)
    .await
    {
        Ok(rows) => rows,
        Err(error) => {
            tracing::error!(error = %error, "S&OP sync purchase tree lookup failed");
            return internal();
        }
    };

    let mut clean_skus = Vec::<String>::new();
    let mut seen_skus = std::collections::HashSet::<String>::new();
    for row in &item_rows {
        if let Some(sku) = row.get::<Option<String>, _>("product_sku") {
            let clean = sku.trim().to_owned();
            if !clean.is_empty() && seen_skus.insert(clean.clone()) {
                clean_skus.push(clean);
            }
        }
    }
    let mut inventory_by_sku = HashMap::<String, i32>::new();
    if !clean_skus.is_empty() {
        let inventory_rows = match sqlx::query(
            "SELECT material_id,sku FROM inventory WHERE company_id=$1 \
             AND trim(sku)=ANY($2) ORDER BY id",
        )
        .bind(company_id)
        .bind(&clean_skus)
        .fetch_all(&mut *tx)
        .await
        {
            Ok(rows) => rows,
            Err(error) => {
                tracing::error!(error = %error, "S&OP sync inventory lookup failed");
                return internal();
            }
        };
        for row in inventory_rows {
            let sku: Option<String> = row.get("sku");
            if let Some(sku) = sku {
                inventory_by_sku
                    .entry(sku.trim().to_owned())
                    .or_insert_with(|| row.get("material_id"));
            }
        }
    }

    let mut aggregates = Vec::<Aggregate>::new();
    let mut aggregate_index = HashMap::<(i32, i32, i32), usize>::new();
    for row in item_rows {
        let operation_id: i32 = row.get("operation_id");
        let (year, month) = period_by_operation[&operation_id];
        let product_name: String = row.get("product_name");
        let product_sku: Option<String> = row.get("product_sku");
        let Some(sku) = product_sku.filter(|sku| !sku.trim().is_empty()) else {
            skipped.push(json!({"sku":"N/A","reason":format!("Item '{product_name}' sem SKU")}));
            continue;
        };
        let clean_sku = sku.trim();
        let Some(material_id) = inventory_by_sku.get(clean_sku).copied() else {
            skipped.push(
                json!({"sku":sku,"reason":format!("SKU {sku} não encontrado no Inventário")}),
            );
            continue;
        };
        let key = (material_id, year, month);
        let qty: i32 = row.get("quantity");
        if let Some(index) = aggregate_index.get(&key).copied() {
            aggregates[index].qty += i64::from(qty);
        } else {
            aggregate_index.insert(key, aggregates.len());
            aggregates.push(Aggregate {
                material_id,
                sku,
                qty: i64::from(qty),
                year,
                month,
            });
        }
    }

    let overwrite = input.mode == "overwrite";
    let mut synced = Vec::<Value>::with_capacity(aggregates.len());
    let mut material_ids = Vec::with_capacity(aggregates.len());
    let mut years = Vec::with_capacity(aggregates.len());
    let mut months = Vec::with_capacity(aggregates.len());
    let mut quantities = Vec::with_capacity(aggregates.len());
    for item in &aggregates {
        let Ok(qty) = i32::try_from(item.qty) else {
            return internal();
        };
        material_ids.push(item.material_id);
        years.push(item.year);
        months.push(item.month);
        quantities.push(qty);
        synced.push(json!({
            "material_id":item.material_id,
            "sku":&item.sku,
            "qty":item.qty,
            "year":item.year,
            "month":item.month
        }));
    }
    if !material_ids.is_empty() {
        let write = sqlx::query(
            "INSERT INTO sop_targets(company_id,material_id,year,month,target_qty,target_price,planned_purchase_qty,created_at,updated_at) \
             SELECT $1,t.material_id,t.year,t.month,0,0,t.qty,now(),now() \
             FROM unnest($2::integer[],$3::integer[],$4::integer[],$5::integer[]) AS t(material_id,year,month,qty) \
             ON CONFLICT(company_id,material_id,year,month) DO UPDATE \
             SET planned_purchase_qty=CASE WHEN $6 THEN EXCLUDED.planned_purchase_qty \
                 ELSE sop_targets.planned_purchase_qty+EXCLUDED.planned_purchase_qty END, updated_at=now()",
        )
        .bind(company_id)
        .bind(&material_ids)
        .bind(&years)
        .bind(&months)
        .bind(&quantities)
        .bind(overwrite)
        .execute(&mut *tx)
        .await;
        if let Err(error) = write {
            tracing::error!(error = %error, "S&OP sync target write failed");
            return internal();
        }
    }

    if let Err(error) = tx.commit().await {
        tracing::error!(error = %error, "S&OP sync transaction commit failed");
        return internal();
    }
    Json(json!({"synced":synced,"skipped":skipped})).into_response()
}
