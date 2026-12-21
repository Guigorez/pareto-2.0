//! Definitive import costs for a purchase operation.
//!
//! Writes follow the Python router's company authorization, capability check,
//! audit event, and single-transaction recalculation behavior.

use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Json, Router,
};
use serde_json::{json, Value};
use sqlx::Row;
use std::sync::Arc;

use crate::AppState;

const COST_FIELDS: &[&str] = &[
    "ii_value",
    "ipi_value",
    "pis_value",
    "cofins_value",
    "siscomex_value",
    "icms_value",
    "afrmm_value",
    "armazenagem_dtc",
    "armazenagem_clif",
    "transporte_dtc",
    "scanner_ioa",
    "honorarios_despacho",
    "emissao_li",
    "taxa_li",
    "sda_value",
    "transporte_value",
    "tarifas_bancarias",
    "inmetro_name",
    "inmetro_value",
    "recebimento_lisa",
    "inspecao_qima",
    "produtos_pi",
    "produtos_mold",
    "frete_gnh_value",
    "dynamic_costs",
];

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new().route(
        "/api/v1/purchase/operations/:operation_id/definitive-costs",
        get(get_costs).put(put_costs),
    )
}

fn internal() -> Response {
    (
        StatusCode::INTERNAL_SERVER_ERROR,
        Json(json!({"detail":"internal server error"})),
    )
        .into_response()
}

fn error(status: StatusCode, detail: impl Into<String>) -> Response {
    (status, Json(json!({"detail":detail.into()}))).into_response()
}

async fn get_costs(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(operation_id): Path<i64>,
) -> Response {
    let company_id = match super::super::ctx(&headers, &state).await {
        Ok(company_id) => company_id,
        Err(response) => return response,
    };
    let operation = sqlx::query_scalar::<_, i64>(
        "SELECT id::bigint FROM purchase_import_operation WHERE company_id=$1 AND id=$2",
    )
    .bind(company_id)
    .bind(operation_id)
    .fetch_optional(&state.db)
    .await;
    match operation {
        Ok(None) => {
            return error(
                StatusCode::NOT_FOUND,
                "Opera\u{00e7}\u{00e3}o n\u{00e3}o encontrada.",
            )
        }
        Err(_) => return internal(),
        Ok(Some(_)) => {}
    }
    let row = sqlx::query(
        "SELECT to_jsonb(c) AS value FROM purchase_definitive_cost c WHERE c.operation_id=$1",
    )
    .bind(operation_id)
    .fetch_optional(&state.db)
    .await;
    match row {
        Ok(Some(row)) => {
            Json(row.try_get::<Value, _>("value").unwrap_or(Value::Null)).into_response()
        }
        Ok(None) => Json(default_costs(operation_id)).into_response(),
        Err(_) => internal(),
    }
}

fn default_costs(operation_id: i64) -> Value {
    let mut value = json!({"id":null,"operation_id":operation_id,"dynamic_costs":{}});
    for field in COST_FIELDS {
        if *field != "dynamic_costs" && *field != "inmetro_name" {
            value[field] = json!(0.0);
        }
    }
    value["inmetro_name"] = Value::Null;
    value
}

async fn put_costs(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(operation_id): Path<i64>,
    Json(body): Json<Value>,
) -> Result<Response, Response> {
    let company_id = super::super::ctx(&headers, &state).await?;
    let subject = crate::authenticate(&headers, &state)
        .await
        .map_err(IntoResponse::into_response)?;
    if let Err(response) = super::super::require_capability(
        &state.db,
        company_id,
        &subject,
        "procurement.taxes_manage",
    )
    .await
    {
        return Err(if response.status() == StatusCode::FORBIDDEN {
            error(
                StatusCode::FORBIDDEN,
                "Permiss\u{00e3}o necess\u{00e1}ria: procurement.taxes_manage.",
            )
        } else {
            response
        });
    }
    let Some(body) = body.as_object() else {
        return Err(error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Input should be a valid dictionary",
        ));
    };
    let mut tx = state.db.begin().await.map_err(|_| internal())?;
    if sqlx::query(
        "SELECT id FROM purchase_import_operation WHERE company_id=$1 AND id=$2 FOR UPDATE",
    )
    .bind(company_id)
    .bind(operation_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| internal())?
    .is_none()
    {
        return Err(error(
            StatusCode::NOT_FOUND,
            "Opera\u{00e7}\u{00e3}o n\u{00e3}o encontrada.",
        ));
    }

    // The SQLModel defaults are client-side in Python, so explicitly seed them
    // when the operation has no definitive-cost row yet.
    sqlx::query(
        r#"INSERT INTO purchase_definitive_cost
        (operation_id,ii_value,ipi_value,pis_value,cofins_value,siscomex_value,icms_value,
         afrmm_value,armazenagem_dtc,armazenagem_clif,transporte_dtc,scanner_ioa,
         honorarios_despacho,emissao_li,taxa_li,sda_value,transporte_value,tarifas_bancarias,
         inmetro_name,inmetro_value,recebimento_lisa,inspecao_qima,produtos_pi,produtos_mold,
         frete_gnh_value,dynamic_costs)
        VALUES($1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,NULL,0,0,0,0,0,0,'{}'::json)
        ON CONFLICT(operation_id) DO NOTHING"#,
    )
    .bind(operation_id)
    .execute(&mut *tx)
    .await
    .map_err(|_| internal())?;

    let mut assignments = Vec::new();
    for field in COST_FIELDS {
        let source = if *field == "dynamic_costs" {
            format!("($2->'{field}')::json")
        } else {
            format!("p.{field}")
        };
        assignments.push(format!(
            "{field}=CASE WHEN $2 ? '{field}' THEN {source} ELSE c.{field} END"
        ));
    }
    let update_sql = format!(
        "UPDATE purchase_definitive_cost c SET {} FROM jsonb_populate_record(NULL::purchase_definitive_cost,$2) p WHERE c.operation_id=$1",
        assignments.join(",")
    );
    sqlx::query(&update_sql)
        .bind(operation_id)
        .bind(Value::Object(body.clone()))
        .execute(&mut *tx)
        .await
        .map_err(|_| internal())?;

    let definitive_total: f64 = sqlx::query_scalar(
        r#"SELECT (ii_value+ipi_value+pis_value+cofins_value+siscomex_value+
           icms_value+afrmm_value+armazenagem_dtc+armazenagem_clif+transporte_dtc+
           scanner_ioa+honorarios_despacho+emissao_li+taxa_li+sda_value+transporte_value+
           tarifas_bancarias+inmetro_value+recebimento_lisa+inspecao_qima+produtos_pi+
           produtos_mold+frete_gnh_value+
           CASE WHEN jsonb_typeof(dynamic_costs::jsonb)='object' THEN
             COALESCE((SELECT sum((value #>> '{}')::numeric)
                       FROM jsonb_each(dynamic_costs::jsonb) WHERE value<>'null'::jsonb),0)
             ELSE 0 END)::float8
           FROM purchase_definitive_cost WHERE operation_id=$1"#,
    )
    .bind(operation_id)
    .fetch_one(&mut *tx)
    .await
    .map_err(|_| internal())?;

    let mode: String = sqlx::query_scalar(
        "SELECT calculation_mode FROM purchase_import_operation WHERE company_id=$1 AND id=$2",
    )
    .bind(company_id)
    .bind(operation_id)
    .fetch_one(&mut *tx)
    .await
    .map_err(|_| internal())?;
    let containers: Vec<i64> = sqlx::query_scalar(
        "SELECT id::bigint FROM purchase_order WHERE company_id=$1 AND operation_id=$2 ORDER BY id",
    )
    .bind(company_id)
    .bind(operation_id)
    .fetch_all(&mut *tx)
    .await
    .map_err(|_| internal())?;

    // Python recalculates operation items once and then aggregates each order.
    // The definitive total replaces landed cost using the operation-wide
    // enter-invoice share; ordinary mode keeps each item's computed landed cost.
    sqlx::query(
        r#"WITH operation_items AS (
          SELECT i.id,i.quantity,i.enter_invoice,i.real_total_import_cost
          FROM purchase_item i
          LEFT JOIN purchase_order po ON po.id=i.order_id AND po.company_id=i.company_id
          WHERE i.company_id=$1 AND (i.operation_id=$2 OR po.operation_id=$2)
        ), shares AS (
          SELECT id,CASE WHEN sum(enter_invoice) OVER ()>0
            THEN enter_invoice/sum(enter_invoice) OVER () ELSE 0 END AS share
          FROM operation_items
        )
        UPDATE purchase_item i SET
          final_total_cost=CASE WHEN $3='preco_definitivo' AND $4>0
            THEN $4*s.share ELSE coalesce(i.real_total_import_cost,0) END,
          unit_import_cost=CASE WHEN coalesce(i.quantity,0)>0 THEN
            (CASE WHEN $3='preco_definitivo' AND $4>0
              THEN $4*s.share ELSE coalesce(i.real_total_import_cost,0) END)/i.quantity ELSE 0 END
        FROM shares s WHERE i.id=s.id AND i.company_id=$1"#,
    )
    .bind(company_id)
    .bind(operation_id)
    .bind(&mode)
    .bind(definitive_total)
    .execute(&mut *tx)
    .await
    .map_err(|_| internal())?;
    sqlx::query(
        r#"UPDATE purchase_order po SET
         total_products_value=x.total_fob,total_freight=x.total_freight,
         total_insurance=x.total_insurance,total_cif=x.total_cif,
         total_ii=x.total_ii,total_ipi=x.total_ipi,total_pis=x.total_pis,
         total_cofins=x.total_cofins,total_siscomex=x.total_siscomex,
         total_import_cost=x.total_import_cost,final_total_cost=x.final_total_cost,
         total_di_taxes=x.total_di_taxes,total_handling=x.total_handling,updated_at=now()
       FROM (SELECT po2.id AS order_id,
         coalesce(sum(i.total_fob),0) AS total_fob,
         coalesce(sum(i.freight_cost),0) AS total_freight,
         coalesce(sum(i.insurance_cost),0) AS total_insurance,
         coalesce(sum(i.customs_value),0) AS total_cif,
         coalesce(sum(i.ii_value),0) AS total_ii,coalesce(sum(i.ipi_value),0) AS total_ipi,
         coalesce(sum(i.pis_value),0) AS total_pis,coalesce(sum(i.cofins_value),0) AS total_cofins,
         coalesce(sum(i.siscomex_value),0) AS total_siscomex,
         coalesce(sum(i.total_import_cost),0) AS total_import_cost,
         coalesce(sum(i.final_total_cost),0) AS final_total_cost,
         coalesce(sum(i.di_taxes_value),0) AS total_di_taxes,
         coalesce(sum(i.handling_cost),0) AS total_handling
         FROM purchase_order po2
         LEFT JOIN purchase_item i ON i.company_id=po2.company_id AND i.order_id=po2.id
         WHERE po2.company_id=$1 AND po2.operation_id=$2
         GROUP BY po2.id) x
       WHERE po.company_id=$1 AND po.operation_id=$2 AND po.id=x.order_id"#,
    )
    .bind(company_id)
    .bind(operation_id)
    .execute(&mut *tx)
    .await
    .map_err(|_| internal())?;

    let row = sqlx::query(
        "SELECT to_jsonb(c) AS value FROM purchase_definitive_cost c WHERE c.operation_id=$1",
    )
    .bind(operation_id)
    .fetch_one(&mut *tx)
    .await
    .map_err(|_| internal())?;
    let costs = row.try_get::<Value, _>("value").unwrap_or(Value::Null);
    let mut fields = body.keys().cloned().collect::<Vec<_>>();
    fields.sort();
    let actor = sqlx::query(
        r#"SELECT u.id::text AS id,u.name FROM "account" a JOIN "user" u ON u.id=a."userId"
           WHERE a."providerId"='clerk' AND a."accountId"=$1"#,
    )
    .bind(&subject)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| internal())?
    .ok_or_else(|| error(StatusCode::FORBIDDEN, "permission denied"))?;
    let actor_id: String = actor.try_get("id").map_err(|_| internal())?;
    let actor_name: Option<String> = actor.try_get("name").ok();
    let audit_changes = json!({
        "fields": fields,
        "operation_id": operation_id,
        "recalculated_containers": containers.len(),
    });
    let request_id = headers
        .get("x-request-id")
        .and_then(|v| v.to_str().ok())
        .map(|v| v.chars().take(128).collect::<String>());
    sqlx::query(
        r#"INSERT INTO audit_events
        (occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,
         entity_id,entity_label_snapshot,outcome,changes_json,source_client,request_id,created_at)
        VALUES(now(),$1,'user',$2,$3,'purchase.definitive_costs_updated',
          'operation_definitive_cost',$4,$5,'success',$6,'web',$7,now())"#,
    )
    .bind(company_id)
    .bind(actor_id)
    .bind(actor_name)
    .bind(costs["id"].as_i64().unwrap_or_default().to_string())
    .bind(operation_id.to_string())
    .bind(audit_changes.to_string())
    .bind(request_id)
    .execute(&mut *tx)
    .await
    .map_err(|_| internal())?;
    tx.commit().await.map_err(|_| internal())?;
    Ok(Json(costs).into_response())
}
