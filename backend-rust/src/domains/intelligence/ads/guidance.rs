//! Deterministic ADS guidance shared as a domain service for future consumers.
//!
//! This module owns data loading and the business rules. HTTP handlers only
//! resolve the authenticated company and serialize the same signal used by
//! other Rust domains.

use axum::{
    extract::{Path, Query, State},
    http::HeaderMap,
    routing::get,
    Json, Router,
};
use chrono::{Duration, FixedOffset, NaiveDate, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::{PgPool, Row};
use std::sync::Arc;

use crate::AppState;

pub(crate) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/ads/guidance", get(list_guidance))
        .route("/api/v1/ads/guidance/:sku", get(guidance_for_sku))
}

#[derive(Deserialize)]
struct GuidanceParams {
    product_sku: Option<String>,
    channel: Option<String>,
    period: Option<String>,
}

async fn list_guidance(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(params): Query<GuidanceParams>,
) -> Result<Json<Value>, crate::ApiError> {
    let company = crate::authorized_company(&headers, &state).await?;
    let channel = params.channel.as_deref().unwrap_or("geral");
    let period = params.period.as_deref().unwrap_or("2026-09");
    if let Some(sku) = params.product_sku.filter(|value| !value.is_empty()) {
        return Ok(Json(Value::Array(vec![
            load_signal(&state.db, company, &sku, channel, period).await?,
        ])));
    }
    let skus = sqlx::query_scalar::<_, String>(
        "SELECT DISTINCT sku FROM inventory WHERE company_id=$1 AND sku IS NOT NULL AND sku <> '' LIMIT 50",
    )
    .bind(company)
    .fetch_all(&state.db)
    .await
    .map_err(|_| crate::ApiError::Internal)?;
    let mut signals = Vec::with_capacity(skus.len());
    for sku in skus {
        signals.push(load_signal(&state.db, company, &sku, channel, period).await?);
    }
    signals.sort_by_key(|signal| match signal["state"].as_str() {
        Some("DECIDE") => 0,
        Some("INVESTIGATE") => 1,
        _ => 2,
    });
    Ok(Json(Value::Array(signals)))
}

async fn guidance_for_sku(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(sku): Path<String>,
    Query(params): Query<GuidanceParams>,
) -> Result<Json<Value>, crate::ApiError> {
    let company = crate::authorized_company(&headers, &state).await?;
    Ok(Json(
        load_signal(
            &state.db,
            company,
            &sku,
            params.channel.as_deref().unwrap_or("geral"),
            params.period.as_deref().unwrap_or("2026-09"),
        )
        .await?,
    ))
}

/// Load the canonical signal for one tenant/SKU. Bot integrations can call this
/// service instead of implementing a second stock or recommendation formula.
pub(crate) async fn load_signal(
    db: &PgPool,
    company_id: i64,
    sku: &str,
    channel: &str,
    period: &str,
) -> Result<Value, crate::ApiError> {
    let today = Utc::now()
        .with_timezone(&FixedOffset::west_opt(3 * 3600).expect("UTC-03"))
        .date_naive();
    let clean_sku = sku.trim();
    let inventory = sqlx::query(
        "SELECT product_name,quantity::float8 AS quantity,reserved::float8 AS reserved FROM inventory WHERE company_id=$1 AND sku=$2 LIMIT 1",
    )
    .bind(company_id)
    .bind(clean_sku)
    .fetch_optional(db)
    .await
    .map_err(|_| crate::ApiError::Internal)?;
    let physical_stock = inventory
        .as_ref()
        .and_then(|row| row.try_get::<f64, _>("quantity").ok())
        .unwrap_or(0.0);
    let reserved_stock = inventory
        .as_ref()
        .and_then(|row| row.try_get::<f64, _>("reserved").ok())
        .unwrap_or(0.0);
    let available_stock = (physical_stock - reserved_stock).max(0.0);
    let product_name = inventory
        .as_ref()
        .and_then(|row| row.try_get::<String, _>("product_name").ok())
        .filter(|name| !name.is_empty())
        .unwrap_or_else(|| clean_sku.to_owned());

    // The current Inventory model has no calibrated run-rate column. Preserve
    // Python's explicit conservative fallback rather than inventing another.
    let daily_sales_rate = 5.0_f64;
    let days_until_stockout = (available_stock / daily_sales_rate) as i64;
    let stockout_date = today + Duration::days(days_until_stockout);

    let inbound = sqlx::query(
        "SELECT COALESCE(op.date_entregue,op.date_aduana,op.date_transporte,op.date_embarcado,op.date_estufagem,op.date_fabricacao)::date AS arrival_date,pi.quantity::float8 AS quantity FROM purchase_item pi JOIN purchase_import_operation op ON op.id=pi.operation_id AND op.company_id=pi.company_id WHERE pi.company_id=$1 AND pi.product_sku=$2 AND op.status=ANY($3::text[]) ORDER BY COALESCE(op.date_entregue,op.date_aduana,op.date_transporte,op.date_embarcado,op.date_estufagem,op.date_fabricacao) ASC NULLS LAST",
    )
    .bind(company_id)
    .bind(clean_sku)
    .bind(["embarcado", "transporte", "aduana", "estufagem", "fabricacao"])
    .fetch_all(db)
    .await
    .map_err(|_| crate::ApiError::Internal)?;
    let next_inbound = inbound.into_iter().find_map(|row| {
        let arrival = row
            .try_get::<Option<NaiveDate>, _>("arrival_date")
            .ok()
            .flatten()?;
        (arrival >= today).then(|| {
            (
                arrival,
                row.try_get::<f64, _>("quantity").unwrap_or_default(),
            )
        })
    });
    let days_until_inbound = next_inbound.map(|(date, _)| (date - today).num_days());
    let inbound_date = next_inbound.map(|(date, _)| date);
    let inbound_quantity = next_inbound
        .map(|(_, quantity)| quantity)
        .unwrap_or_default();

    let mut has_supply_gap = false;
    let mut supply_gap_days = 0_i64;
    let mut severity = "NONE";
    if let Some(days) = days_until_inbound {
        if days > days_until_stockout {
            has_supply_gap = true;
            supply_gap_days = days - days_until_stockout;
            severity = if supply_gap_days >= 15 {
                "CRITICAL"
            } else if supply_gap_days >= 7 {
                "MEDIUM"
            } else {
                "LOW"
            };
        }
    }

    let cases = sqlx::query(
        "SELECT case_id,task_id::bigint AS task_id,affected_entities FROM operational_cases WHERE company_id=$1 AND status=ANY($2::text[]) ORDER BY created_at DESC",
    )
    .bind(company_id)
    .bind(["OPEN", "IN_ANALYSIS", "ACTION_PROPOSED", "WAITING_EVIDENCE"])
    .fetch_all(db)
    .await
    .map_err(|_| crate::ApiError::Internal)?;
    let linked = cases.into_iter().find_map(|row| {
        let entities: Value = row.try_get("affected_entities").ok()?;
        let matches = entities.as_array().is_some_and(|items| {
            items.iter().any(|item| {
                item.get("canonical_sku").and_then(Value::as_str) == Some(clean_sku)
                    || item.get("entity_id").and_then(Value::as_str) == Some(clean_sku)
            })
        });
        matches.then(|| {
            (
                row.try_get::<String, _>("case_id").ok(),
                row.try_get::<Option<i64>, _>("task_id").ok().flatten(),
            )
        })
    });
    let (linked_case_id, linked_task_id) = linked
        .map(|(case_id, task_id)| (case_id, task_id))
        .unwrap_or((None, None));

    let invalidation = sqlx::query(
        "SELECT invalidation_reason FROM decision_invalidations WHERE company_id=$1 AND sku=$2 ORDER BY invalidated_at DESC LIMIT 1",
    )
    .bind(company_id)
    .bind(clean_sku)
    .fetch_optional(db)
    .await
    .map_err(|_| crate::ApiError::Internal)?;
    let invalidation_reason = invalidation
        .as_ref()
        .and_then(|row| row.try_get::<String, _>("invalidation_reason").ok());
    let is_invalidated = invalidation_reason.is_some();

    let mut evidence = vec![
        format!(
            "Estoque disponível: {} un. (Físico: {}, Reservado: {})",
            available_stock as i64, physical_stock as i64, reserved_stock as i64
        ),
        format!("Ritmo de vendas diário estimado: {daily_sales_rate:.1} un./dia"),
        format!("Estimativa de ruptura: {stockout_date} (em ~{days_until_stockout} dias)"),
    ];
    if let (Some(date), Some(days)) = (inbound_date, days_until_inbound) {
        evidence.push(format!(
            "Próxima reposição elegível: {date} (em ~{days} dias, {} un.)",
            inbound_quantity as i64
        ));
    }
    if let Some(reason) = invalidation_reason.as_deref() {
        evidence.push(format!("Invalidação ativa: {reason}"));
    }

    let (state, title, summary, recommended_action, action_type) = if has_supply_gap {
        if let Some(case_id) = linked_case_id.as_deref() {
            (
                "MONITOR",
                format!("Ruptura Prevista — Caso {case_id} em Acompanhamento"),
                format!("Lacuna de abastecimento de {supply_gap_days} dias identificada. Incidente sob gestão com caso operacional e tarefa vinculada."),
                "Acompanhar prazo aduaneiro no Kanban e manter anúncios alinhados ao plano de contingência.".to_owned(),
                "MONITOR_CASE",
            )
        } else {
            (
                "DECIDE",
                format!("Risco de Ruptura — Lacuna de {supply_gap_days} dias antes da reposição"),
                format!("O estoque atual esgota em ~{days_until_stockout} dias, mas o lote de reposição só chega em ~{} dias (lacuna: {supply_gap_days} dias).", days_until_inbound.unwrap_or_default()),
                format!("Moderar investimento em campanhas de topo de funil para o SKU '{clean_sku}' para preservar estoque até a chegada do lote em {}.", inbound_date.map(|date| date.to_string()).unwrap_or_else(|| "data prevista".to_owned())),
                "MODERATE_BUDGET",
            )
        }
    } else if available_stock <= 0.0 && inbound_date.is_none() {
        (
            "INVESTIGATE",
            "Estoque Zerado sem Reposição no Pipeline".to_owned(),
            "Produto sem estoque físico disponível e sem importação ou compra em andamento no pipeline.".to_owned(),
            "Verificar com o setor de compras se haverá novo lote antes de qualquer ativação em tráfego pago.".to_owned(),
            "REQUEST_REVIEW",
        )
    } else {
        (
            "MONITOR",
            "Estoque e Reposição em Nível Adequado".to_owned(),
            "Nenhuma lacuna de abastecimento identificada no horizonte projetado.".to_owned(),
            "Manter teto de orçamento atual e acompanhar pacing diário de vendas e conversão."
                .to_owned(),
            "MAINTAIN",
        )
    };

    Ok(json!({
        "signal_id": format!("ads_guidance:{company_id}:{clean_sku}:{channel}:{period}"),
        "company_id": company_id,
        "sku": clean_sku,
        "product_name": product_name,
        "channel": channel,
        "period": period,
        "state": state,
        "title": title,
        "summary": summary,
        "recommended_action": recommended_action,
        "action_type": action_type,
        "supply_gap": {
            "current_stock": available_stock,
            "daily_sales_rate": daily_sales_rate,
            "days_until_stockout": days_until_stockout,
            "stockout_date": stockout_date,
            "next_inbound_arrival_date": inbound_date,
            "days_until_inbound": days_until_inbound,
            "supply_gap_days": supply_gap_days,
            "has_supply_gap": has_supply_gap,
            "gap_severity": severity,
        },
        "gate_gf": {
            "gate": "GF",
            "status": "PENDING",
            "details": "Demanda projetada sob contrato local (L1-03). Homologação de benchmark e quantis reais pendente.",
        },
        "gate_gr": {
            "gate": "GR",
            "status": "PENDING",
            "details": "Conciliação de devoluções em validação financeira (L1-04). Margem consolidada sujeita a ajustes de repasse.",
        },
        "linked_case_id": linked_case_id,
        "linked_task_id": linked_task_id,
        "is_invalidated": is_invalidated,
        "invalidation_reason": invalidation_reason,
        "evidence": evidence,
        "generated_at": Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Micros, true),
    }))
}
