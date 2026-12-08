use axum::{
    extract::{Query, State},
    http::HeaderMap,
    routing::post,
    Json, Router,
};
use chrono::{Datelike, Duration, NaiveDate, NaiveDateTime, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use std::{
    collections::{BTreeMap, HashMap},
    sync::Arc,
};

pub(super) fn router() -> Router<Arc<crate::AppState>> {
    Router::new().route("/api/v1/forecasting/alerts/scan", post(scan_inventory))
}

#[derive(Deserialize)]
struct ScanParams {
    #[serde(default = "default_lead_time")]
    lead_time_days: i32,
}
fn default_lead_time() -> i32 {
    84
}

struct StockItem {
    material_id: i32,
    sku: String,
    name: String,
    quantity: f64,
    reserved: f64,
    cost: f64,
    synced_at: NaiveDateTime,
}

async fn scan_inventory(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Query(params): Query<ScanParams>,
) -> Result<Json<Value>, super::AlertError> {
    let actor = crate::authorized_actor(&headers, &state).await?;
    let company = actor.company_id;
    if !actor.is_superuser
        && !super::has_procurement_manage(&state, company, &actor.user_id).await?
    {
        return Err(super::AlertError::PermissionDenied);
    }

    let now = Utc::now().naive_utc();
    let today = now.date();
    let start = today - Duration::days(364);
    let items = sqlx::query("SELECT material_id, trim(sku) AS sku, product_name, quantity, reserved, cost_price::float8 AS cost_price, synced_at FROM inventory WHERE company_id=$1 AND sku IS NOT NULL ORDER BY material_id")
        .bind(company).fetch_all(&state.db).await.map_err(|_| crate::ApiError::Internal)?
        .into_iter().map(|r| Ok(StockItem {
            material_id: r.try_get("material_id").map_err(|_| crate::ApiError::Internal)?,
            sku: r.try_get("sku").map_err(|_| crate::ApiError::Internal)?,
            name: r.try_get("product_name").map_err(|_| crate::ApiError::Internal)?,
            quantity: r.try_get("quantity").map_err(|_| crate::ApiError::Internal)?,
            reserved: r.try_get("reserved").map_err(|_| crate::ApiError::Internal)?,
            cost: r.try_get("cost_price").map_err(|_| crate::ApiError::Internal)?,
            synced_at: r.try_get("synced_at").map_err(|_| crate::ApiError::Internal)?,
        })).collect::<Result<Vec<_>, crate::ApiError>>()?;

    let sku_to_material: HashMap<String, i32> = items
        .iter()
        .map(|i| (i.sku.clone(), i.material_id))
        .collect();
    let material_to_sku: HashMap<i32, String> = items
        .iter()
        .map(|i| (i.material_id, i.sku.clone()))
        .collect();
    let mut inbound: HashMap<String, f64> = HashMap::new();
    for row in sqlx::query("SELECT trim(pi.product_sku) AS sku, sum(pi.quantity)::float8 AS quantity FROM purchase_item pi JOIN purchase_order po ON po.id=pi.order_id AND po.company_id=pi.company_id JOIN purchase_import_operation op ON op.id=po.operation_id AND op.company_id=po.company_id WHERE pi.company_id=$1 AND pi.product_sku IS NOT NULL AND lower(po.status) NOT IN ('entregue','completed','concluida','cancelada','cancelled','archived') AND lower(op.status) NOT IN ('entregue','completed','concluida','cancelada','cancelled','archived') GROUP BY trim(pi.product_sku)")
        .bind(company).fetch_all(&state.db).await.map_err(|_| crate::ApiError::Internal)? {
        inbound.insert(row.try_get("sku").map_err(|_| crate::ApiError::Internal)?, row.try_get::<Option<f64>,_>("quantity").map_err(|_| crate::ApiError::Internal)?.unwrap_or(0.0).max(0.0));
    }
    let mut prices = HashMap::new();
    for row in sqlx::query("SELECT trim(si.code) AS sku, (sum(si.price*si.quantity)/nullif(sum(si.quantity),0))::float8 AS price FROM sale_items si JOIN sales s ON s.id=si.sale_id AND s.company_id=si.company_id WHERE si.company_id=$1 AND si.code IS NOT NULL AND s.issue_date >= $2 AND lower(s.status) NOT IN ('cancelado','cancelada','cancelled','canceled','devolvido','refunded') AND si.price>0 AND si.quantity>0 GROUP BY trim(si.code)")
        .bind(company).bind(today-Duration::days(365)).fetch_all(&state.db).await.map_err(|_| crate::ApiError::Internal)? {
        prices.insert(row.try_get::<String,_>("sku").map_err(|_| crate::ApiError::Internal)?, row.try_get::<Option<f64>,_>("price").map_err(|_| crate::ApiError::Internal)?.unwrap_or(0.0).max(0.0));
    }

    let mut weekly: HashMap<String, BTreeMap<NaiveDate, f64>> = HashMap::new();
    for row in sqlx::query("SELECT trim(si.code) AS sku, s.issue_date, sum(si.quantity)::float8 AS quantity FROM sale_items si JOIN sales s ON s.id=si.sale_id AND s.company_id=si.company_id WHERE si.company_id=$1 AND si.code IS NOT NULL AND s.issue_date BETWEEN $2 AND $3 AND lower(s.status) NOT IN ('cancelado','cancelada','cancelled','canceled','devolvido','refunded') GROUP BY trim(si.code),s.issue_date")
        .bind(company).bind(start).bind(today).fetch_all(&state.db).await.map_err(|_| crate::ApiError::Internal)? {
        let raw_sku: String = row.try_get("sku").map_err(|_| crate::ApiError::Internal)?;
        let sku = if let Ok(id) = raw_sku.parse::<i32>() { material_to_sku.get(&id).cloned().unwrap_or(raw_sku) } else { raw_sku };
        let sale_date: NaiveDate = row.try_get("issue_date").map_err(|_| crate::ApiError::Internal)?;
        let week = sale_date - Duration::days(sale_date.weekday().num_days_from_monday() as i64);
        let quantity: f64 = row.try_get("quantity").map_err(|_| crate::ApiError::Internal)?;
        *weekly.entry(sku).or_default().entry(week).or_default() += quantity;
    }

    // Stockout flags use only complete tenant snapshot dates, matching the Python monitor's
    // require_complete_snapshots behavior and avoiding inference from partial syncs.
    let complete_dates: Vec<NaiveDate> = sqlx::query_scalar("SELECT h.snapshot_date FROM inventory_history h WHERE h.company_id=$1 AND h.snapshot_date BETWEEN $2 AND $3 AND h.total_items_count>0")
        .bind(company).bind(start).bind(today).fetch_all(&state.db).await.map_err(|_| crate::ApiError::Internal)?;
    let mut stockout_weeks: HashMap<String, Vec<bool>> = HashMap::new();
    for item in &items {
        stockout_weeks.insert(item.sku.clone(), vec![false; 53]);
    }
    if !complete_dates.is_empty() {
        let snapshots = sqlx::query("SELECT material_id,snapshot_date,quantity,reserved FROM inventory_item_history WHERE company_id=$1 AND snapshot_date BETWEEN $2 AND $3")
            .bind(company).bind(start).bind(today).fetch_all(&state.db).await.map_err(|_| crate::ApiError::Internal)?;
        let mut present = HashMap::new();
        for row in snapshots {
            let id: i32 = row
                .try_get("material_id")
                .map_err(|_| crate::ApiError::Internal)?;
            let date: NaiveDate = row
                .try_get("snapshot_date")
                .map_err(|_| crate::ApiError::Internal)?;
            let q: f64 = row
                .try_get("quantity")
                .map_err(|_| crate::ApiError::Internal)?;
            let reserved: f64 = row
                .try_get("reserved")
                .map_err(|_| crate::ApiError::Internal)?;
            if let Some(sku) = material_to_sku.get(&id) {
                if q - reserved <= 0.0 {
                    let week = date - Duration::days(date.weekday().num_days_from_monday() as i64);
                    if let Some(v) = stockout_weeks.get_mut(sku) {
                        let n = (week
                            - start
                            - Duration::days(start.weekday().num_days_from_monday() as i64))
                        .num_days()
                            / 7;
                        if (0..53).contains(&n) {
                            v[n as usize] = true;
                        }
                    }
                }
                present.insert((id, date), ());
            }
        }
        for item in &items {
            for date in &complete_dates {
                if !present.contains_key(&(item.material_id, *date)) {
                    let week = *date - Duration::days(date.weekday().num_days_from_monday() as i64);
                    let n = (week
                        - start
                        - Duration::days(start.weekday().num_days_from_monday() as i64))
                    .num_days()
                        / 7;
                    if (0..53).contains(&n) {
                        if let Some(v) = stockout_weeks.get_mut(&item.sku) {
                            v[n as usize] = true;
                        }
                    }
                }
            }
        }
    }

    let mut tx = state
        .db
        .begin()
        .await
        .map_err(|_| crate::ApiError::Internal)?;
    sqlx::query("UPDATE forecast_alerts SET status='resolved',updated_at=$2 WHERE company_id=$1 AND status='active'").bind(company).bind(now).execute(&mut *tx).await.map_err(|_| crate::ApiError::Internal)?;
    let mut critical = 0;
    let mut warning = 0;
    let mut info = 0;
    let mut stale = 0;
    let mut revenue_risk = 0.0;
    let mut capital_risk = 0.0;
    for item in &items {
        let sku = item.sku.trim();
        if sku.is_empty() {
            continue;
        }
        let stock = (item.quantity - item.reserved).max(0.0);
        let cost = item.cost.max(0.0);
        let inb = inbound.get(sku).copied().unwrap_or(0.0);
        let series_key = if weekly.contains_key(sku) {
            sku.to_owned()
        } else {
            sku_to_material
                .get(sku)
                .map(|v| v.to_string())
                .unwrap_or_else(|| sku.to_owned())
        };
        let mut history = vec![0.0; 53];
        if let Some(rows) = weekly.get(&series_key) {
            for (week, q) in rows {
                let first = start - Duration::days(start.weekday().num_days_from_monday() as i64);
                let idx = (*week - first).num_days() / 7;
                if (0..53).contains(&idx) {
                    history[idx as usize] = *q;
                }
            }
        }
        if let Some(flags) = stockout_weeks.get(sku) {
            for i in 0..history.len() {
                if flags[i] {
                    let from = i.saturating_sub(4);
                    let values: Vec<f64> = (from..i)
                        .filter(|j| !flags[*j] && history[*j] > 0.0)
                        .map(|j| history[j])
                        .collect();
                    let expected = if values.is_empty() {
                        0.0
                    } else {
                        values.iter().sum::<f64>() / values.len() as f64
                    };
                    history[i] = history[i].max(expected);
                }
            }
        }
        let context = history.iter().filter(|v| **v != 0.0).count();
        let zeros = if context == 0 {
            1.0
        } else {
            history.iter().filter(|v| **v == 0.0).count() as f64 / history.len() as f64
        };
        let forecast = if context < 4 || history.iter().sum::<f64>() <= 0.0 {
            0.0
        } else if zeros >= 0.35 {
            let indexes: Vec<usize> = history
                .iter()
                .enumerate()
                .filter(|(_, v)| **v > 0.0)
                .map(|(i, _)| i)
                .collect();
            if indexes.is_empty() {
                0.0
            } else {
                let first = indexes[0];
                let mut size = history[first];
                let mut interval = (first + 1) as f64;
                let mut last = first;
                for idx in first + 1..history.len() {
                    if history[idx] > 0.0 {
                        let gap = (idx - last) as f64;
                        size += 0.1 * (history[idx] - size);
                        interval += 0.1 * (gap - interval);
                        last = idx;
                    }
                }
                ((1.0 - 0.1 / 2.0) * size / interval.max(1e-12)).max(0.0)
            }
        } else {
            let mut recent = history[history.len().saturating_sub(12)..].to_vec();
            recent.sort_by(f64::total_cmp);
            let mid = recent.len() / 2;
            let anchor = if recent.len() % 2 == 0 {
                (recent[mid - 1] + recent[mid]) / 2.0
            } else {
                recent[mid]
            };
            let shock = history[history.len() - 1] - anchor;
            (anchor + 0.5_f64.powi(12) * shock).max(0.0)
        };
        let weekly_demand = forecast;
        let burn = weekly_demand / 7.0;
        let coverage = if burn > 1e-4 { stock / burn } else { 999.0 };
        let stale_snapshot = (now - item.synced_at).num_seconds() > 48 * 3600;
        if stale_snapshot {
            stale += 1;
        }
        let confidence = if stale_snapshot {
            "low"
        } else if context >= 26 {
            "high"
        } else if context >= 8 {
            "medium"
        } else {
            "low"
        };
        let sale = prices
            .get(sku)
            .or_else(|| prices.get(&item.material_id.to_string()))
            .copied()
            .unwrap_or(0.0);
        let mut alert: Option<(
            &str,
            &str,
            f64,
            f64,
            Option<f64>,
            f64,
            Option<NaiveDate>,
            String,
        )> = None;
        let suffix = if stale_snapshot {
            " [AVISO: SNAPSHOT DEFASADO (>48h sem sync ERP). Confirmar estoque físico antes de emitir compras.]"
        } else {
            ""
        };
        let unavailable = if sale <= 0.0 {
            " Preço de venda observado indisponível; receita e margem não foram estimadas."
        } else {
            ""
        };
        if stock <= 0.0 && weekly_demand > 0.0 {
            let risk = params.lead_time_days as f64 * burn * sale;
            alert=Some(("out_of_stock","critical",0.0,0.0,if sale>0.0{Some(params.lead_time_days as f64*burn*(sale-cost).max(0.0))}else{None},risk,Some(today),format!("Ruptura em andamento! Demanda semanal projetada de {:.0} un. Há {:.0} un. em pedidos abertos. Validar ETA e reposição emergencial para cobrir {} dias de lead time.{}{}",weekly_demand,inb,params.lead_time_days,unavailable,suffix)));
            critical += 1;
            revenue_risk += risk;
        } else if coverage <= params.lead_time_days as f64 && weekly_demand > 0.0 {
            let gap = (params.lead_time_days as f64 - coverage).max(0.0);
            let risk = gap * burn * sale;
            let date = today + Duration::days(coverage as i64);
            alert=Some(("imminent_stockout","critical",coverage,risk,if sale>0.0{Some(gap*burn*(sale-cost).max(0.0))}else{None},0.0,Some(date),format!("Estoque esgotará em ~{} dias (data estimada: {}), antes da chegada do ciclo de importação de {} dias. Validar {:.0} un. em trânsito antes de disparar nova ordem.{}{}",coverage as i64,date,params.lead_time_days,inb,unavailable,suffix)));
            critical += 1;
            revenue_risk += risk;
        } else if coverage <= params.lead_time_days as f64 + 14.0 && weekly_demand > 0.0 {
            let risk = weekly_demand * sale;
            let date = today + Duration::days(coverage as i64);
            alert=Some(("reorder_approaching","warning",coverage,risk,if sale>0.0{Some(weekly_demand*(sale-cost).max(0.0))}else{None},0.0,Some(date),format!("Ponto de Pedido se aproximando ({} dias de estoque restante). Planejar consolidação no próximo contêiner.{}{}",coverage as i64,unavailable,suffix)));
            warning += 1;
            revenue_risk += risk;
        } else if coverage > 180.0 && stock > 20.0 && burn > 0.0 {
            let capital = (stock - 90.0 * burn).max(0.0) * cost;
            if capital >= 2000.0 {
                alert=Some(("overstock_excess","warning",coverage,0.0,None,capital,None,format!("Excesso de estoque com cobertura de {} dias (> 6 meses). Pausar compras futuras. Avaliar campanhas de aceleração para liberar R$ {:.2} de capital.{}",coverage as i64,capital,suffix)));
                warning += 1;
                capital_risk += capital;
            }
        } else if stock > 0.0 && weekly_demand == 0.0 {
            let capital = stock * cost;
            if capital >= 500.0 {
                alert=Some(("dead_stock","info",999.0,0.0,None,capital,None,format!("Estoque inativo com {:.0} unidades sem vendas nos últimos 12 meses. R$ {:.2} parados em armazém. Avaliar liquidação ou devolução.{}",stock,capital,suffix)));
                info += 1;
                capital_risk += capital;
            }
        }
        if let Some((kind, severity, days, revenue, margin, capital, date, action)) = alert {
            let financial = if kind == "overstock_excess" || kind == "dead_stock" {
                capital
            } else {
                revenue
            };
            sqlx::query("INSERT INTO forecast_alerts(company_id,sku,product_name,alert_type,severity,current_stock,inbound_stock,projected_weekly_demand,coverage_days,lead_time_days,stockout_date,financial_impact,revenue_at_risk,margin_at_risk,capital_at_risk,price_source,data_confidence,suggested_action,status,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,'active',$19,$19)")
                .bind(company).bind(sku).bind(&item.name).bind(kind).bind(severity).bind(stock).bind(inb).bind(weekly_demand).bind(days).bind(params.lead_time_days).bind(date).bind(financial).bind(revenue).bind(margin).bind(capital).bind(if sale>0.0{"observed_sale_item_weighted_365d"}else{"unavailable"}).bind(confidence).bind(action).bind(now).execute(&mut *tx).await.map_err(|_|crate::ApiError::Internal)?;
        }
    }
    tx.commit().await.map_err(|_| crate::ApiError::Internal)?;
    Ok(Json(
        json!({"company_id":company,"scanned_at":now.format("%Y-%m-%dT%H:%M:%S%.f").to_string(),"total_skus_scanned":items.len(),"critical_alerts":critical,"warning_alerts":warning,"info_alerts":info,"total_revenue_at_risk":revenue_risk,"total_idle_capital_at_risk":capital_risk,"alerts_count":critical+warning+info,"stale_skus_count":stale}),
    ))
}
