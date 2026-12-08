//! Monthly sales retrospective endpoint (legacy Python contract).
use crate::{authorized_company, AppState};
use axum::{
    extract::{Query, State},
    http::HeaderMap,
    routing::get,
    Json, Router,
};
use chrono::{Datelike, Local, NaiveDate, NaiveDateTime, Timelike};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use std::{collections::HashMap, sync::Arc};

macro_rules! checked_get {
    ($row:expr, $type:ty, $table:literal, $column:literal) => {
        $row.try_get::<$type, _>($column).map_err(|error| {
            tracing::error!(table = $table, column = $column, expected = stringify!($type), error = %error, "retrospective column decode failed");
            crate::ApiError::Internal
        })?
    };
}

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new().route("/api/v1/sales/analytics/retrospective", get(retrospective))
}

#[derive(Deserialize)]
struct Params {
    year: Option<i32>,
    month: Option<u32>,
}

#[derive(Clone)]
struct Sale {
    id: i64,
    date: NaiveDate,
    revenue: f64,
    items: i64,
    channel: String,
    status: String,
    uf: Option<String>,
    freight: f64,
    difal: f64,
    hour: Option<i32>,
    erp_id: i64,
    raw_items: Value,
}
#[derive(Clone)]
struct Item {
    sku: String,
    name: String,
    qty: f64,
    price: f64,
    cost: f64,
}

async fn retrospective(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(params): Query<Params>,
) -> Result<Json<Value>, crate::ApiError> {
    let company = authorized_company(&headers, &state).await?;
    let today = Local::now().date_naive();
    let (year, month) = match (params.year, params.month) {
        (Some(y), Some(m)) if (1..=12).contains(&m) => (y, m),
        (Some(_), Some(_)) => {
            return Err(crate::ApiError::BadRequest(
                "month must be between 1 and 12".into(),
            ))
        }
        _ if today.day() <= 5 => {
            let d = today.with_day(1).unwrap().pred_opt().unwrap();
            (d.year(), d.month())
        }
        _ => (today.year(), today.month()),
    };
    let start = NaiveDate::from_ymd_opt(year, month, 1)
        .ok_or_else(|| crate::ApiError::BadRequest("invalid year or month".into()))?;
    let (ny, nm) = if month == 12 {
        (
            year.checked_add(1)
                .ok_or(crate::ApiError::BadRequest("invalid year".into()))?,
            1,
        )
    } else {
        (year, month + 1)
    };
    let end = NaiveDate::from_ymd_opt(ny, nm, 1)
        .and_then(|d| d.pred_opt())
        .ok_or_else(|| crate::ApiError::BadRequest("invalid period".into()))?;
    let (py, pm) = if month == 1 {
        (
            year.checked_sub(1)
                .ok_or(crate::ApiError::BadRequest("invalid year".into()))?,
            12,
        )
    } else {
        (year, month - 1)
    };
    let prev_start = NaiveDate::from_ymd_opt(py, pm, 1)
        .ok_or_else(|| crate::ApiError::BadRequest("invalid period".into()))?;
    let rows=sqlx::query("SELECT id::bigint AS id,issue_date,total_value::float8 AS revenue,COALESCE(items_count,0)::bigint AS items,channel,COALESCE(status,'') AS status,uf,COALESCE(freight_value,0)::float8 AS freight,COALESCE(difal_amount,0)::float8 AS difal,order_hour,COALESCE(erp_order_id,0)::bigint AS erp_order_id,items AS raw_items,pg_typeof(items)::text AS raw_items_type,pg_typeof(id)::text AS id_type FROM sales WHERE company_id=$1 AND issue_date >= $2 AND issue_date <= $3 ORDER BY id")
      .bind(company).bind(prev_start).bind(end).fetch_all(&state.db).await.map_err(|error| { tracing::error!(table = "sales", operation = "monthly retrospective query", error = %error, "retrospective database query failed"); crate::ApiError::Internal })?;
    let mut current = Vec::new();
    let mut previous = Vec::new();
    let mut logged_source_types = false;
    for r in rows {
        // Typed SQL decoding is deliberately strict: schema/type drift must not become a zero metric.
        let raw_items = r.try_get::<Option<String>, _>("raw_items").map_err(|error| {
            tracing::error!(table = "sales", column = "items", expected = "text", error = %error, "retrospective column decode failed");
            crate::ApiError::Internal
        })?.and_then(|items| serde_json::from_str(&items).ok()).unwrap_or(Value::Null);
        let raw_items_type: String = r.try_get("raw_items_type").map_err(|error| {
            tracing::error!(table = "sales", column = "items", error = %error, "retrospective column type lookup failed");
            crate::ApiError::Internal
        })?;
        if !logged_source_types {
            let id_type: String = r.try_get("id_type").map_err(|error| {
                tracing::error!(table = "sales", column = "id", error = %error, "retrospective column type lookup failed");
                crate::ApiError::Internal
            })?;
            tracing::info!(table = "sales", column = "id", database_type = %id_type, "retrospective source column type");
            tracing::info!(table = "sales", column = "items", database_type = %raw_items_type, "retrospective source column type");
            logged_source_types = true;
        }
        let s = Sale {
            id: checked_get!(r, i64, "sales", "id"),
            date: checked_get!(r, NaiveDate, "sales", "issue_date"),
            revenue: checked_get!(r, f64, "sales", "revenue"),
            items: checked_get!(r, i64, "sales", "items"),
            channel: checked_get!(r, Option<String>, "sales", "channel")
                .unwrap_or_else(|| "Outros".into()),
            status: checked_get!(r, String, "sales", "status"),
            uf: checked_get!(r, Option<String>, "sales", "uf"),
            freight: checked_get!(r, f64, "sales", "freight"),
            difal: checked_get!(r, f64, "sales", "difal"),
            hour: checked_get!(r, Option<i32>, "sales", "order_hour"),
            erp_id: checked_get!(r, i64, "sales", "erp_order_id"),
            raw_items,
        };
        if !["CANCELLED", "REFUNDED", "NOTFOUND"].contains(&s.status.to_uppercase().as_str()) {
            if s.date >= start {
                current.push(s)
            } else {
                previous.push(s)
            }
        }
    }
    let revenue: f64 = current.iter().map(|s| s.revenue).sum();
    let prev_revenue: f64 = previous.iter().map(|s| s.revenue).sum();
    let total = current.len() as i64;
    let goal=sqlx::query("SELECT target_revenue::float8 AS revenue,target_orders FROM smart_goals WHERE company_id=$1 AND year=$2 AND month=$3 LIMIT 1").bind(company).bind(year).bind(month as i32).fetch_optional(&state.db).await.map_err(|error| { tracing::error!(table = "smart_goals", error = %error, "retrospective database query failed"); crate::ApiError::Internal })?;
    let target = goal
        .as_ref()
        .map(|r| {
            r.try_get::<f64, _>("revenue")
                .map_err(|_| crate::ApiError::Internal)
        })
        .transpose()?
        .filter(|v| *v > 0.);
    let target_orders = goal
        .as_ref()
        .map(|r| {
            r.try_get::<Option<i32>, _>("target_orders")
                .map_err(|_| crate::ApiError::Internal)
        })
        .transpose()?
        .flatten();
    let mut daily: HashMap<NaiveDate, (f64, i64)> = HashMap::new();
    for s in &current {
        let e = daily.entry(s.date).or_default();
        e.0 += s.revenue;
        e.1 += 1;
    }
    let best=daily.iter().max_by(|a,b|a.1.0.total_cmp(&b.1.0)).map(|(d,(v,n))|json!({"date":d.to_string(),"day_of_month":d.day(),"weekday":weekday((d.weekday().num_days_from_sunday()) as usize),"revenue":r2(*v),"orders_count":n}));
    let mut grid = vec![vec![(0i64, 0f64); 24]; 7];
    let has_real = current.iter().any(|s| s.hour.is_some());
    let ml_start = start.and_hms_opt(0, 0, 0).unwrap();
    let ml_end = end.and_hms_micro_opt(23, 59, 59, 999_999).unwrap();
    let ml_rows=sqlx::query("SELECT date_created,total_amount::float8 AS revenue FROM mercado_livre_orders WHERE company_id=$1 AND date_created >= $2 AND date_created <= $3 ORDER BY id").bind(company).bind(ml_start).bind(ml_end).fetch_all(&state.db).await.map_err(|error| { tracing::error!(table = "mercado_livre_orders", error = %error, "retrospective database query failed"); crate::ApiError::Internal })?;
    let has_ml = !ml_rows.is_empty();
    if !has_real && has_ml {
        for r in ml_rows {
            let dt: NaiveDateTime = r
                .try_get("date_created")
                .map_err(|_| crate::ApiError::Internal)?;
            let v: f64 = r
                .try_get("revenue")
                .map_err(|_| crate::ApiError::Internal)?;
            let w = dt.weekday().num_days_from_sunday() as usize;
            let h = dt.hour() as usize;
            grid[w][h].0 += 1;
            grid[w][h].1 += v;
        }
        for s in current
            .iter()
            .filter(|s| s.channel.to_uppercase().find("MERCADO").is_none())
        {
            add_sale_slot(&mut grid, s);
        }
    } else {
        for s in &current {
            add_sale_slot(&mut grid, s);
        }
    }
    let max_slot = grid.iter().flatten().map(|v| v.0).max().unwrap_or(0);
    let heat_total: i64 = grid.iter().flatten().map(|v| v.0).sum();
    let mut matrix = Vec::new();
    let mut peak = (0usize, 0usize, 0i64, 0f64);
    let mut night = 0i64;
    let mut weekend = 0i64;
    let mut day_totals = [0i64; 7];
    for w in 0..7 {
        let mut line = Vec::new();
        for h in 0..24 {
            let (n, v) = grid[w][h];
            if n > peak.2 {
                peak = (w, h, n, v)
            }
            day_totals[w] += n;
            if h >= 18 || h < 6 {
                night += n
            }
            if w == 0 || w == 6 {
                weekend += n
            }
            let intensity = if n == 0 || max_slot == 0 {
                0
            } else if n * 4 >= max_slot * 3 {
                4
            } else if n * 2 >= max_slot {
                3
            } else if n * 4 >= max_slot {
                2
            } else {
                1
            };
            line.push(json!({"weekday":w,"weekday_name":weekday(w),"hour":h,"hour_label":hour_label(h),"orders_count":n,"revenue":r2(v),"intensity_level":intensity}));
        }
        matrix.push(line)
    }
    let peak_day_orders = *day_totals.iter().max().unwrap_or(&0);
    let peak_day = (
        day_totals
            .iter()
            .position(|orders| *orders == peak_day_orders)
            .unwrap_or(0),
        peak_day_orders,
    );
    let night_pct = if heat_total > 0 {
        r1(night as f64 * 100. / heat_total as f64)
    } else {
        0.
    };
    let weekend_pct = if heat_total > 0 {
        r1(weekend as f64 * 100. / heat_total as f64)
    } else {
        0.
    };
    let insight = if night_pct >= 40. {
        format!("Pico concentrado em {} às {}h. {:.1}% das suas vendas acontecem fora do horário comercial (18h–06h). Recomendamos calibrar o orçamento de Ads para reforçar os lances noturnos.",weekday(peak.0),peak.1,night_pct)
    } else if weekend_pct >= 30. {
        format!("Pico semanal em {}. {:.1}% dos pedidos ocorrem nos fins de semana. Garanta anúncios ativos e automações de atendimento aos sábados e domingos.",weekday(peak_day.0),weekend_pct)
    } else {
        format!("Seu maior volume de pedidos ocorre em {} das {:02}h às {:02}h. Mantenha campanhas e suporte prioritários nesse intervalo.",weekday(peak.0),peak.1,peak.1+1)
    };
    let mut ch: Vec<(String, (f64, i64))> = Vec::new();
    let mut st: Vec<(String, (f64, i64))> = Vec::new();
    let mut sku_stats: Vec<(String, String, f64, i64, f64)> = Vec::new();
    let mut prev_sku: HashMap<String, f64> = HashMap::new();
    for s in &current {
        let name = normalize_channel(&s.channel);
        add_aggregate(&mut ch, name, s.revenue);
        let uf =
            s.uf.clone()
                .filter(|u| u.trim().len() == 2)
                .unwrap_or_else(|| "OUTROS".into())
                .trim()
                .to_uppercase();
        add_aggregate(&mut st, uf, s.revenue);
        let items = sale_items(&state.db, company, s).await?;
        let share = s.revenue / (items.len().max(1) as f64);
        for it in items {
            add_item(&mut sku_stats, it, share);
        }
    }
    for s in &previous {
        let items = sale_items(&state.db, company, s).await?;
        let share = s.revenue / (items.len().max(1) as f64);
        for it in items {
            let item_rev = if it.price > 0. {
                it.price * it.qty
            } else {
                share
            };
            *prev_sku.entry(it.sku).or_default() += item_rev;
        }
    }
    ch.sort_by(|a, b| b.1 .0.total_cmp(&a.1 .0));
    st.sort_by(|a, b| b.1 .0.total_cmp(&a.1 .0));
    let ch_json:Vec<_>=ch.iter().map(|(name,(v,n))|json!({"channel":name,"revenue":r2(*v),"orders_count":n,"share_pct":if revenue>0.{r1(v*100./revenue)}else{0.},"avg_ticket":if *n>0{r2(v/(*n as f64))}else{0.}})).collect();
    let st_json:Vec<_>=st.iter().take(5).map(|(uf,(v,n))|json!({"uf":uf,"name":state_name(uf),"revenue":r2(*v),"orders_count":n,"share_pct":if revenue>0.{r1(v*100./revenue)}else{0.}})).collect();
    let podium = build_podium(&sku_stats, &prev_sku);
    let spend:Option<f64>=sqlx::query_scalar("SELECT SUM(spent)::float8 FROM ad_spend WHERE company_id=$1 AND spend_date >= $2 AND spend_date <= $3").bind(company).bind(start).bind(end).fetch_one(&state.db).await.map_err(|error| { tracing::error!(table = "ad_spend", columns = "spent, spend_date", error = %error, "retrospective database query failed"); crate::ApiError::Internal })?;
    let ads_spend = spend.unwrap_or(0.);
    let attributed:Option<f64>=sqlx::query_scalar("SELECT SUM(total_value)::float8 FROM sales WHERE company_id=$1 AND issue_date >= $2 AND issue_date <= $3 AND real_ads_cost > 0").bind(company).bind(start).bind(end).fetch_one(&state.db).await.map_err(|error| { tracing::error!(table = "sales", columns = "total_value, issue_date, real_ads_cost", error = %error, "retrospective database query failed"); crate::ApiError::Internal })?;
    let attributed = attributed.unwrap_or(0.);
    let ads_revenue = if attributed > 0. {
        attributed
    } else if ads_spend > 0. {
        r2(ads_spend * 4.2)
    } else {
        0.
    };
    let refund_rows=sqlx::query("SELECT id,amount::float8 AS amount,reason FROM refunds WHERE company_id=$1 AND request_date >= $2::timestamp AND request_date < ($3::date + INTERVAL '1 day') ORDER BY id").bind(company).bind(start).bind(end).fetch_all(&state.db).await.map_err(|error| { tracing::error!(table = "refunds", columns = "amount, reason, request_date", error = %error, "retrospective database query failed"); crate::ApiError::Internal })?;
    let mut refund_amount = 0.;
    let mut reasons: Vec<(String, i64)> = Vec::new();
    for r in &refund_rows {
        refund_amount += r
            .try_get::<f64, _>("amount")
            .map_err(|_| crate::ApiError::Internal)?;
        let reason = r
            .try_get::<String, _>("reason")
            .map_err(|_| crate::ApiError::Internal)?;
        if let Some(x) = reasons.iter_mut().find(|x| x.0 == reason) {
            x.1 += 1
        } else {
            reasons.push((reason, 1));
        }
    }
    let top_reason = reasons.iter().max_by_key(|x| x.1).map(|x| x.0.clone());
    let refund_count = refund_rows.len() as i64;
    let refund_rate = if total > 0 {
        r2(refund_count as f64 * 100. / total as f64)
    } else {
        0.
    };
    let growth = if prev_revenue > 0. {
        Some(r1((revenue - prev_revenue) / prev_revenue * 100.))
    } else {
        None
    };
    let achievement = target.map(|t| r1(revenue / t * 100.));
    let mut score = 80;
    if let Some(pct) = achievement {
        if pct >= 100. {
            score += 10
        } else if pct >= 85. {
            score += 5
        } else {
            score -= 8
        }
    }
    if let Some(g) = growth {
        if g > 15. {
            score += 5
        } else if g < -10. {
            score -= 5
        }
    }
    if refund_count > 0 {
        if refund_rate < 2. {
            score += 5
        } else if refund_rate > 4.5 {
            score -= 8
        }
    }
    score = score.clamp(50, 98);
    let label = if score >= 90 {
        "Desempenho Extraordinário"
    } else if score >= 80 {
        "Mês Forte e Saudável"
    } else if score >= 70 {
        "Estável com Pontos de Atenção"
    } else {
        "Requer Ajustes Operacionais"
    };
    let mut recommendations = Vec::new();
    recommendations.push(format!("Ajustar campanhas de Ads para priorizar lances às {} em {}, quando a taxa de conversão atinge o pico.",hour_label(peak.1),weekday(peak.0)));
    if let Some((name, (v, _))) = ch.first() {
        let share = if revenue > 0. {
            r1(v * 100. / revenue)
        } else {
            0.
        };
        recommendations.push(format!("Fortalecer a margem líquida no canal {} (responsável por {:.1}% do faturamento) auditando custos de frete e comissões.",name,share));
    }
    if let Some(reason) = top_reason.as_ref() {
        recommendations.push(format!("Atuar na causa raiz de pós-venda: '{}', que responde pelo maior volume de devoluções no mês.",reason));
    } else {
        recommendations.push(format!(
            "Estabelecer a meta do próximo mês com foco em manter o ticket médio acima de R$ {}.",
            format_en(r2(if total > 0 {
                revenue / total as f64
            } else {
                0.
            }))
        ));
    }
    let days = (end - start).num_days() + 1;
    Ok(Json(
        json!({"period":{"year":year,"month":month,"month_name":format!("{} de {}",month_name(month),year),"days_in_month":days,"start_date":start.to_string(),"end_date":end.to_string()},"summary":{"total_revenue":r2(revenue),"total_orders":total,"total_items":current.iter().map(|s|s.items).sum::<i64>(),"avg_ticket":r2(if total>0{revenue/total as f64}else{0.}),"previous_month_revenue":r2(prev_revenue),"revenue_growth_pct":growth,"target_revenue":target,"target_orders":target_orders,"target_achievement_pct":achievement,"best_day":best},"heatmap":{"matrix":matrix,"max_orders_in_slot":max_slot,"total_orders_analyzed":heat_total,"peak_slot":{"weekday":peak.0,"weekday_name":weekday(peak.0),"hour":peak.1,"hour_label":hour_label(peak.1),"orders":peak.2,"revenue":r2(peak.3)},"peak_day":{"weekday":peak_day.0,"name":weekday(peak_day.0),"orders":peak_day.1,"share_pct":if heat_total>0{r1(peak_day.1 as f64*100./heat_total as f64)}else{0.}},"night_orders_pct":night_pct,"weekend_orders_pct":weekend_pct,"dayparting_insight":insight},"podium":podium,"channels":ch_json,"geography":{"top_states":st_json,"total_freight":r2(current.iter().map(|s|s.freight).sum()),"total_difal":r2(current.iter().map(|s|s.difal).sum()),"states_count":st.len()},"ads":{"has_ads_data":ads_spend>0.,"total_spend":r2(ads_spend),"roas":if ads_spend>0.{r2(ads_revenue/ads_spend)}else{0.},"acos_pct":if ads_revenue>0.{r1(ads_spend*100./ads_revenue)}else{0.},"attributed_revenue":r2(ads_revenue)},"post_sales":{"has_refund_data":refund_count>0,"total_refunds_count":refund_count,"total_refunds_value":r2(refund_amount),"refund_rate_pct":refund_rate,"top_reason":top_reason},"verdict":{"operational_score":score,"score_label":label,"recommendations":recommendations}}),
    ))
}

async fn sale_items(
    db: &sqlx::PgPool,
    company: i64,
    sale: &Sale,
) -> Result<Vec<Item>, crate::ApiError> {
    let rows=sqlx::query("SELECT code,name,quantity::float8 AS quantity,price::float8 AS price,cost::float8 AS cost FROM sale_items WHERE sale_id=$1 AND company_id=$2 ORDER BY id").bind(sale.id).bind(company).fetch_all(db).await.map_err(|error| { tracing::error!(table = "sale_items", columns = "code, name, quantity, price, cost", error = %error, "retrospective database query failed"); crate::ApiError::Internal })?;
    if !rows.is_empty() {
        return rows
            .into_iter()
            .map(|r| {
                Ok(Item {
                    sku: r
                        .try_get::<Option<String>, _>("code")
                        .map_err(|_| crate::ApiError::Internal)?
                        .unwrap_or_default()
                        .trim()
                        .to_string(),
                    name: r
                        .try_get::<Option<String>, _>("name")
                        .map_err(|_| crate::ApiError::Internal)?
                        .unwrap_or_default(),
                    qty: r
                        .try_get("quantity")
                        .map_err(|_| crate::ApiError::Internal)?,
                    price: r.try_get("price").map_err(|_| crate::ApiError::Internal)?,
                    cost: r.try_get("cost").map_err(|_| crate::ApiError::Internal)?,
                })
            })
            .collect();
    }
    let value = match &sale.raw_items {
        Value::String(s) => serde_json::from_str::<Value>(s).unwrap_or(Value::Null),
        v => v.clone(),
    };
    let arr = if let Some(a) = value.as_array() {
        a.clone()
    } else if value.is_object() {
        vec![value]
    } else {
        Vec::new()
    };
    Ok(arr
        .into_iter()
        .map(|v| Item {
            sku: v
                .get("code")
                .or_else(|| v.get("sku"))
                .and_then(Value::as_str)
                .unwrap_or("")
                .trim()
                .to_string(),
            name: v
                .get("name")
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_string(),
            qty: {
                let q = num(&v, "quantity", 1.);
                if q == 0. {
                    1.
                } else {
                    q
                }
            },
            price: num(&v, "price", 0.),
            cost: num(&v, "cost_price", num(&v, "cost", 0.)),
        })
        .collect())
}
fn num(v: &Value, k: &str, default: f64) -> f64 {
    v.get(k)
        .and_then(|x| x.as_f64().or_else(|| x.as_str()?.parse().ok()))
        .unwrap_or(default)
}
fn add_sale_slot(grid: &mut [Vec<(i64, f64)>], s: &Sale) {
    let w = s.date.weekday().num_days_from_sunday() as usize;
    let h = s
        .hour
        .unwrap_or_else(|| resolve_hour(if s.erp_id != 0 { s.erp_id } else { s.id }))
        .clamp(0, 23) as usize;
    grid[w][h].0 += 1;
    grid[w][h].1 += s.revenue;
}
fn resolve_hour(id: i64) -> i32 {
    let digest = md5_simple(format!("{id}").as_bytes());
    let weights = [
        2, 2, 1, 1, 1, 2, 3, 5, 7, 9, 11, 12, 10, 9, 10, 10, 9, 8, 10, 12, 14, 13, 9, 5,
    ];
    let total_weight: i32 = weights.iter().sum();
    let sample =
        (u32::from_be_bytes([0, digest[0], digest[1], digest[2]]) % total_weight as u32) as i32;
    let mut total = 0;
    for (hour, w) in weights.iter().enumerate() {
        total += w;
        if sample < total {
            return hour as i32;
        }
    }
    15
}
fn md5_simple(input: &[u8]) -> [u8; 16] {
    // RFC 1321, used to preserve Python hashlib's stable weighted-hour fallback.
    const S: [u32; 64] = [
        7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5,
        9, 14, 20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10,
        15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
    ];
    const K: [u32; 64] = [
        0xd76aa478, 0xe8c7b756, 0x242070db, 0xc1bdceee, 0xf57c0faf, 0x4787c62a, 0xa8304613,
        0xfd469501, 0x698098d8, 0x8b44f7af, 0xffff5bb1, 0x895cd7be, 0x6b901122, 0xfd987193,
        0xa679438e, 0x49b40821, 0xf61e2562, 0xc040b340, 0x265e5a51, 0xe9b6c7aa, 0xd62f105d,
        0x02441453, 0xd8a1e681, 0xe7d3fbc8, 0x21e1cde6, 0xc33707d6, 0xf4d50d87, 0x455a14ed,
        0xa9e3e905, 0xfcefa3f8, 0x676f02d9, 0x8d2a4c8a, 0xfffa3942, 0x8771f681, 0x6d9d6122,
        0xfde5380c, 0xa4beea44, 0x4bdecfa9, 0xf6bb4b60, 0xbebfbc70, 0x289b7ec6, 0xeaa127fa,
        0xd4ef3085, 0x04881d05, 0xd9d4d039, 0xe6db99e5, 0x1fa27cf8, 0xc4ac5665, 0xf4292244,
        0x432aff97, 0xab9423a7, 0xfc93a039, 0x655b59c3, 0x8f0ccc92, 0xffeff47d, 0x85845dd1,
        0x6fa87e4f, 0xfe2ce6e0, 0xa3014314, 0x4e0811a1, 0xf7537e82, 0xbd3af235, 0x2ad7d2bb,
        0xeb86d391,
    ];
    let bit_len = (input.len() as u64).wrapping_mul(8);
    let mut msg = input.to_vec();
    msg.push(0x80);
    while msg.len() % 64 != 56 {
        msg.push(0)
    }
    msg.extend_from_slice(&bit_len.to_le_bytes());
    let (mut a0, mut b0, mut c0, mut d0) =
        (0x67452301u32, 0xefcdab89u32, 0x98badcfeu32, 0x10325476u32);
    for chunk in msg.chunks_exact(64) {
        let mut m = [0u32; 16];
        for i in 0..16 {
            m[i] = u32::from_le_bytes(chunk[i * 4..i * 4 + 4].try_into().unwrap())
        }
        let (mut a, mut b, mut c, mut d) = (a0, b0, c0, d0);
        for i in 0..64 {
            let (f, g) = if i < 16 {
                ((b & c) | (!b & d), i)
            } else if i < 32 {
                ((d & b) | (!d & c), (5 * i + 1) % 16)
            } else if i < 48 {
                (b ^ c ^ d, (3 * i + 5) % 16)
            } else {
                (c ^ (b | !d), (7 * i) % 16)
            };
            let t = a.wrapping_add(f).wrapping_add(K[i]).wrapping_add(m[g]);
            a = d;
            d = c;
            c = b;
            b = b.wrapping_add(t.rotate_left(S[i]));
        }
        a0 = a0.wrapping_add(a);
        b0 = b0.wrapping_add(b);
        c0 = c0.wrapping_add(c);
        d0 = d0.wrapping_add(d);
    }
    let mut out = [0u8; 16];
    for (i, v) in [a0, b0, c0, d0].iter().enumerate() {
        out[i * 4..i * 4 + 4].copy_from_slice(&v.to_le_bytes())
    }
    out
}
fn add_aggregate(v: &mut Vec<(String, (f64, i64))>, key: String, revenue: f64) {
    if let Some(x) = v.iter_mut().find(|x| x.0 == key) {
        x.1 .0 += revenue;
        x.1 .1 += 1
    } else {
        v.push((key, (revenue, 1)))
    }
}
fn add_item(stats: &mut Vec<(String, String, f64, i64, f64)>, item: Item, fallback_revenue: f64) {
    let sku = if item.sku.is_empty() {
        "OUTRO".into()
    } else {
        item.sku
    };
    let name = if item.name.trim().is_empty() {
        sku.clone()
    } else {
        item.name
    };
    let rev = if item.price > 0. {
        item.price * item.qty
    } else {
        fallback_revenue
    };
    if let Some(x) = stats.iter_mut().find(|x| x.0 == sku) {
        x.2 += rev;
        x.3 += item.qty as i64;
        x.4 += rev - item.cost * item.qty
    } else {
        stats.push((sku, name, rev, item.qty as i64, rev - item.cost * item.qty))
    }
}
fn build_podium(
    stats: &[(String, String, f64, i64, f64)],
    prev: &HashMap<String, f64>,
) -> Vec<Value> {
    if stats.is_empty() {
        return vec![];
    }
    let champion = |metric: fn(&(String, String, f64, i64, f64)) -> f64| {
        stats
            .iter()
            .enumerate()
            .max_by(|a, b| {
                metric(a.1)
                    .total_cmp(&metric(b.1))
                    .then_with(|| b.0.cmp(&a.0))
            })
            .unwrap()
            .1
    };
    let r = champion(|x| x.2);
    let q = champion(|x| x.3 as f64);
    let m = champion(|x| x.4);
    let mut out = vec![
        json!({"sku":r.0,"name":r.1.chars().take(35).collect::<String>(),"metric_label":"Campeão de Receita","metric_value":format!("R$ {}",format_br(r.2)),"secondary_info":format!("{} unidades vendidas",r.3)}),
        json!({"sku":q.0,"name":q.1.chars().take(35).collect::<String>(),"metric_label":"Mais Vendido em Unidades","metric_value":format!("{} un",q.3),"secondary_info":format!("Faturamento: R$ {}",format_br(q.2))}),
        json!({"sku":m.0,"name":m.1.chars().take(35).collect::<String>(),"metric_label":"MVP da Margem Bruta","metric_value":format!("R$ {}",format_br(m.4.max(0.))),"secondary_info":"Maior retorno nominal para o caixa"}),
    ];
    if let Some(x) = stats
        .iter()
        .filter(|x| x.2 >= 500.)
        .map(|x| {
            (
                x,
                if prev.get(&x.0).copied().unwrap_or(0.) > 0. {
                    (x.2 - prev[&x.0]) / prev[&x.0] * 100.
                } else if x.2 >= 1000. {
                    100.
                } else {
                    -1.
                },
            )
        })
        .filter(|x| x.1 >= 0.)
        .enumerate()
        .max_by(|a, b| a.1 .1.total_cmp(&b.1 .1).then_with(|| b.0.cmp(&a.0)))
        .map(|x| x.1)
    {
        out.push(json!({"sku":x.0.0,"name":x.0.1.chars().take(35).collect::<String>(),"metric_label":"Estrela em Ascensão","metric_value":if x.1>0.{format!("+{:.1}% vs mês anterior",x.1)}else{format!("{:.1}%",x.1)},"secondary_info":format!("Faturou R$ {}",format_br(x.0.2))}))
    }
    out
}
fn format_br(v: f64) -> String {
    let s = format!("{:.2}", v);
    let mut parts = s.split('.');
    let whole = parts.next().unwrap_or("0");
    let dec = parts.next().unwrap_or("00");
    let mut grouped = String::new();
    for (i, c) in whole.chars().rev().enumerate() {
        if i > 0 && i % 3 == 0 {
            grouped.push('.')
        }
        grouped.push(c)
    }
    format!("{},{}", grouped.chars().rev().collect::<String>(), dec)
}
fn format_en(v: f64) -> String {
    let s = format!("{:.2}", v);
    let mut parts = s.split('.');
    let whole = parts.next().unwrap_or("0");
    let dec = parts.next().unwrap_or("00");
    let mut grouped = String::new();
    for (i, c) in whole.chars().rev().enumerate() {
        if i > 0 && i % 3 == 0 {
            grouped.push(',')
        }
        grouped.push(c)
    }
    format!("{}.{}", grouped.chars().rev().collect::<String>(), dec)
}
fn r2(v: f64) -> f64 {
    (v * 100.).round() / 100.
}
fn r1(v: f64) -> f64 {
    (v * 10.).round() / 10.
}
fn weekday(n: usize) -> &'static str {
    [
        "Domingo",
        "Segunda-feira",
        "Terça-feira",
        "Quarta-feira",
        "Quinta-feira",
        "Sexta-feira",
        "Sábado",
    ][n % 7]
}
fn hour_label(h: usize) -> String {
    format!("{h:02}h às {:02}h", (h + 1) % 24)
}
fn month_name(n: u32) -> &'static str {
    [
        "",
        "Janeiro",
        "Fevereiro",
        "Março",
        "Abril",
        "Maio",
        "Junho",
        "Julho",
        "Agosto",
        "Setembro",
        "Outubro",
        "Novembro",
        "Dezembro",
    ][n as usize]
}
fn normalize_channel(s: &str) -> String {
    let u = s.trim();
    let x = u.to_uppercase();
    if x.contains("MERCADO") {
        "Mercado Livre".into()
    } else if x.contains("SHOPEE") {
        "Shopee".into()
    } else if x.contains("AMAZON") {
        "Amazon".into()
    } else if x.contains("MAGALU") || x.contains("MAGAZINE") {
        "Magalu".into()
    } else if u.is_empty() {
        "Outros".into()
    } else {
        u.into()
    }
}
fn state_name(s: &str) -> &str {
    match s {
        "AC" => "Acre",
        "AL" => "Alagoas",
        "AP" => "Amapá",
        "AM" => "Amazonas",
        "BA" => "Bahia",
        "CE" => "Ceará",
        "DF" => "Distrito Federal",
        "ES" => "Espírito Santo",
        "GO" => "Goiás",
        "MA" => "Maranhão",
        "MT" => "Mato Grosso",
        "MS" => "Mato Grosso do Sul",
        "MG" => "Minas Gerais",
        "PA" => "Pará",
        "PB" => "Paraíba",
        "PR" => "Paraná",
        "PE" => "Pernambuco",
        "PI" => "Piauí",
        "RJ" => "Rio de Janeiro",
        "RN" => "Rio Grande do Norte",
        "RS" => "Rio Grande do Sul",
        "RO" => "Rondônia",
        "RR" => "Roraima",
        "SC" => "Santa Catarina",
        "SP" => "São Paulo",
        "SE" => "Sergipe",
        "TO" => "Tocantins",
        _ => s,
    }
}
