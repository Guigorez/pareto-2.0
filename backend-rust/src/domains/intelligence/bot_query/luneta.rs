use axum::{
    Json, Router,
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
};
use chrono::{Datelike, Duration, NaiveDate, Utc};
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::{Postgres, Row, Transaction};
use std::sync::Arc;

use crate::AppState;

type BotResult<T> = Result<T, Response>;

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/bot-query/luneta/cycles", get(cycles))
        .route(
            "/api/v1/bot-query/luneta/:year/:month",
            get(read_period).post(save_goal),
        )
        .route(
            "/api/v1/bot-query/luneta/:year/:month/logs",
            get(read_logs).post(create_log),
        )
}

fn fail(status: StatusCode, detail: impl Into<String>) -> Response {
    (status, Json(json!({"detail": detail.into()}))).into_response()
}

fn invalid(detail: impl Into<String>) -> Response {
    fail(StatusCode::UNPROCESSABLE_ENTITY, detail)
}

fn db<T>(result: Result<T, sqlx::Error>) -> BotResult<T> {
    result.map_err(|error| {
        tracing::error!(%error, "Bot Luneta database operation failed");
        fail(StatusCode::INTERNAL_SERVER_ERROR, "internal server error")
    })
}

async fn company(headers: &HeaderMap, state: &AppState, method: &str) -> BotResult<i64> {
    if headers
        .get("authorization")
        .and_then(|value| value.to_str().ok())
        .is_none_or(|value| !value.starts_with("Bearer "))
    {
        return Err(fail(
            StatusCode::UNAUTHORIZED,
            "Nao autorizado. Token de autenticacao ausente.",
        ));
    }
    if headers
        .get("x-company-slug")
        .and_then(|value| value.to_str().ok())
        .is_none_or(|value| value.trim().is_empty())
    {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "x-company-slug explícito é obrigatório.",
        ));
    }
    crate::authorized_company_for_bot_query(headers, state, method)
        .await
        .map_err(IntoResponse::into_response)
}

async fn write_context(headers: &HeaderMap, state: &AppState) -> BotResult<(i64, String, String)> {
    let company = company(headers, state, "POST").await?;
    let (subject, _) = crate::authenticate_bot_query(headers, state, "POST")
        .await
        .map_err(IntoResponse::into_response)?;
    let actor = crate::resolve_user_id(state, &subject)
        .await
        .map_err(IntoResponse::into_response)?;
    let author = actor.clone();
    Ok((company, actor, author))
}

fn validate_period(year: i32, month: u32) -> BotResult<(NaiveDate, NaiveDate)> {
    if !(2020..=2100).contains(&year) || !(1..=12).contains(&month) {
        return Err(invalid("Invalid year or month"));
    }
    let Some(first) = NaiveDate::from_ymd_opt(year, month, 1) else {
        return Err(fail(StatusCode::BAD_REQUEST, "Invalid year or month"));
    };
    let next = if month == 12 {
        NaiveDate::from_ymd_opt(year + 1, 1, 1).unwrap()
    } else {
        NaiveDate::from_ymd_opt(year, month + 1, 1).unwrap()
    };
    Ok((first, next - Duration::days(1)))
}

fn period_number(date: NaiveDate) -> i32 {
    let anchor = NaiveDate::from_ymd_opt(2025, 10, 22).unwrap();
    283 + (date - anchor).num_days().div_euclid(7) as i32
}

fn periods(year: i32, month: u32) -> BotResult<Vec<Value>> {
    let (first, last) = validate_period(year, month)?;
    let mut output = Vec::new();
    for number in period_number(first)..=period_number(last) + 1 {
        let start = NaiveDate::from_ymd_opt(2025, 10, 22).unwrap()
            + Duration::days(i64::from(number - 283) * 7);
        let end = start + Duration::days(6);
        let overlap_start = start.max(first);
        let overlap_end = end.min(last);
        if overlap_start <= overlap_end
            && (overlap_end - overlap_start).num_days() + 1 >= 4
            && overlap_start.month() == month
        {
            output.push(json!({"number":number,"start":start.to_string(),"end":end.to_string(),"days_in_month":(overlap_end-overlap_start).num_days()+1}));
        }
    }
    Ok(output)
}

fn optional_sku(value: Option<String>) -> Option<String> {
    value
        .map(|value| value.trim().to_owned())
        .filter(|value| !value.is_empty())
}

fn luneta_insights(performance: &Value) -> Value {
    let products = performance["products"]
        .as_array()
        .cloned()
        .unwrap_or_default();
    if products.is_empty() {
        return json!({"macro":{"headline":"Sem dados de metas consolidadas para este ciclo.","summary":"Configure as metas e volumes semanais para que a IA gere recomendações táticas de pricing e estoque.","health_score":0,"top_opportunities":[],"alerts":[]},"micro":{}});
    }
    let mut target_total = 0.0;
    let mut real_total = 0.0;
    let mut gainers = Vec::new();
    let mut underperformers = Vec::new();
    let mut micro = serde_json::Map::new();
    for product in products {
        let sku = product["product_code"]
            .as_str()
            .unwrap_or("")
            .trim()
            .to_owned();
        let name = product["product_name"]
            .as_str()
            .filter(|v| !v.is_empty())
            .unwrap_or(&sku)
            .to_owned();
        let target = product["target_volume"].as_f64().unwrap_or(0.0);
        let periods = product["periods"].as_array().cloned().unwrap_or_default();
        let real: f64 = periods
            .iter()
            .map(|p| p["real_vol"].as_f64().unwrap_or(0.0))
            .sum();
        let latest = periods
            .iter()
            .rev()
            .find(|p| p["real_vol"].as_f64().unwrap_or(0.0) > 0.0)
            .or_else(|| periods.first());
        let latest_price = latest.and_then(|p| {
            p["real_price"]
                .as_f64()
                .or_else(|| p["plan_price"].as_f64())
        });
        let pct = if target > 0.0 {
            real / target * 100.0
        } else {
            0.0
        };
        let (action, detail, badge, kind) = if pct >= 110.0 {
            gainers.push(json!({"sku":sku.clone(),"name":name.clone(),"pct":round1(pct)}));
            (
                "Aumentar Margem / Subir Preço",
                format!(
                    "Ritmo acima do planejado ({pct:.0}% atingido). Recomendado subir preço em +3% a +5% no próximo período para capturar margem sem perder tração."
                ),
                "Oportunidade de Margem",
                "positive",
            )
        } else if pct >= 80.0 {
            (
                "Manter Estratégia Atual",
                format!(
                    "Desempenho em linha com a meta ({pct:.0}% atingido). Mantenha o equilíbrio de preços nos canais principais."
                ),
                "No Alvo",
                "neutral",
            )
        } else if pct >= 40.0 {
            underperformers.push(json!({"sku":sku.clone(),"name":name.clone(),"pct":round1(pct)}));
            (
                "Acelerar Volume / Conceder Desconto",
                format!(
                    "Ritmo ligeiramente abaixo do ritmo ideal ({pct:.0}% atingido). Avalie usar margem de spend para cupons ou baixar levemente o preço no Marketplace mais elástico."
                ),
                "Atenção",
                "warning",
            )
        } else {
            underperformers.push(json!({"sku":sku.clone(),"name":name.clone(),"pct":round1(pct)}));
            (
                "Revisão Tática Urgente",
                format!(
                    "Baixa conversão ({pct:.0}% atingido). Verifique competitividade de BuyBox, frete e considere ação promocional ou ajuste de meta no S&OP."
                ),
                "Risco de Meta",
                "danger",
            )
        };
        target_total += target;
        real_total += real;
        micro.insert(sku.clone(),json!({"sku":sku,"product_name":name,"progress_pct":round1(pct),"real_volume":real,"target_volume":target,"latest_price":latest_price,"recommendation_action":action,"recommendation_detail":detail,"recommendation_badge":badge,"recommendation_type":kind}));
    }
    let global_pct = if target_total > 0.0 {
        real_total / target_total * 100.0
    } else {
        0.0
    };
    let summary = if global_pct >= 90.0 {
        format!(
            "Excelente ritmo operacional! {} produtos estão com tração acima do alvo. O foco atual deve ser otimização de margem média e rentabilidade.",
            gainers.len()
        )
    } else if global_pct >= 60.0 {
        format!(
            "Ritmo moderado. {} SKUs exigem atenção tática em precificação e ativação de Ads para fechar o gap da meta mensal.",
            underperformers.len()
        )
    } else {
        "Ritmo abaixo do planejado. Recomendamos revisão das metas de volume ou aplicação de estímulos de preço nos canais de maior conversão.".into()
    };
    json!({"macro":{"headline":format!("Desempenho Geral em {global_pct:.1}% do Volume Planejado"),"summary":summary,"health_score":global_pct.clamp(0.0,100.0) as i64,"global_progress_pct":round1(global_pct),"total_target_vol":target_total,"total_real_vol":real_total,"top_opportunities":gainers.into_iter().take(3).collect::<Vec<_>>(),"alerts":underperformers.into_iter().take(3).collect::<Vec<_>>()},"micro":micro})
}

async fn cycles(State(state): State<Arc<AppState>>, headers: HeaderMap) -> BotResult<Json<Value>> {
    let company = company(&headers, &state, "GET").await?;
    let rows = db(sqlx::query("SELECT g.id,g.year,g.month,g.target_revenue::float8 AS target_revenue,g.target_items,g.status,COALESCE(d.actual_revenue,0)::float8 AS actual_revenue FROM smart_goals g LEFT JOIN (SELECT EXTRACT(YEAR FROM summary_date)::int AS y,EXTRACT(MONTH FROM summary_date)::int AS m,SUM(total_revenue) AS actual_revenue FROM daily_summary WHERE company_id=$1 GROUP BY 1,2) d ON d.y=g.year AND d.m=g.month WHERE g.company_id=$1 ORDER BY g.year DESC,g.month DESC")
        .bind(company).fetch_all(&state.db).await)?;
    let month_names = [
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
    ];
    let values: Vec<Value> = rows.into_iter().map(|row| {
        let year: i32 = row.get("year"); let month: i32 = row.get("month");
        json!({"id":row.get::<i32,_>("id"),"period":format!("{year:04}-{month:02}"),"month_name":month_names.get(month as usize).unwrap_or(&""),"year":year,"target_revenue":row.get::<f64,_>("target_revenue"),"actual_revenue":round2(row.get("actual_revenue")),"target_items":row.get::<i32,_>("target_items"),"status":row.get::<String,_>("status")})
    }).collect();
    let count = values.len();
    Ok(Json(
        json!({"company_id":company,"cycles":values,"count":count,"read_only":true}),
    ))
}

#[derive(Deserialize)]
struct PeriodQuery {
    sku: Option<String>,
    include_context: Option<bool>,
    include_ai_insights: Option<bool>,
    include_sop_preview: Option<bool>,
    sheet_id: Option<i32>,
}

async fn read_period(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((year, month)): Path<(i32, u32)>,
    Query(query): Query<PeriodQuery>,
) -> BotResult<Json<Value>> {
    let company = company(&headers, &state, "GET").await?;
    let sku_filter = query
        .sku
        .as_ref()
        .map(|sku| sku.trim().to_owned())
        .filter(|sku| !sku.is_empty());
    let weeks = periods(year, month)?;
    let current_goal = db(sqlx::query("SELECT id,company_id,year,month,target_revenue::float8 AS target_revenue,target_orders,target_items,status,created_at AT TIME ZONE 'UTC' AS created_at,updated_at AT TIME ZONE 'UTC' AS updated_at FROM smart_goals WHERE company_id=$1 AND year=$2 AND month=$3")
        .bind(company).bind(year).bind(month as i32).fetch_optional(&state.db).await)?;
    let (goal, mut products) = if let Some(goal) = current_goal {
        let goal_id: i32 = goal.get("id");
        let rows = db(sqlx::query("SELECT id,goal_id,product_code,product_name,target_volume,weekly_config,created_at AT TIME ZONE 'UTC' AS created_at,updated_at AT TIME ZONE 'UTC' AS updated_at FROM goal_products WHERE goal_id=$1 ORDER BY id").bind(goal_id).fetch_all(&state.db).await)?;
        let products: Vec<Value> = rows.into_iter().map(|row| {
            let config: Value = serde_json::from_str(&row.get::<String,_>("weekly_config")).unwrap_or(json!([]));
            json!({"id":row.get::<i32,_>("id"),"goal_id":row.get::<i32,_>("goal_id"),"product_code":row.get::<String,_>("product_code"),"product_name":row.get::<String,_>("product_name"),"target_volume":row.get::<i32,_>("target_volume"),"weekly_config":config,"created_at":row.get::<chrono::DateTime<Utc>,_>("created_at"),"updated_at":row.get::<chrono::DateTime<Utc>,_>("updated_at")})
        }).collect();
        (
            Some(
                json!({"id":goal_id,"company_id":company,"year":goal.get::<i32,_>("year"),"month":goal.get::<i32,_>("month"),"target_revenue":goal.get::<f64,_>("target_revenue"),"target_orders":goal.get::<i32,_>("target_orders"),"target_items":goal.get::<i32,_>("target_items"),"status":goal.get::<String,_>("status"),"created_at":goal.get::<chrono::DateTime<Utc>,_>("created_at"),"updated_at":goal.get::<chrono::DateTime<Utc>,_>("updated_at")}),
            ),
            products,
        )
    } else {
        (None, Vec::new())
    };
    let period = format!("{year:04}-{month:02}");
    let (mut performance, mut progress) = if let Some(goal) = goal.as_ref() {
        let id = goal["id"].as_i64().unwrap_or_default() as i32;
        let rows = db(sqlx::query("SELECT product_code,product_name,target_volume,weekly_config FROM goal_products WHERE goal_id=$1 ORDER BY id").bind(id).fetch_all(&state.db).await)?;
        let goal_status = goal["status"].as_str().unwrap_or("draft");
        let performance = json!({"year":year,"month":month,"goal_status":goal_status,"products":rows.iter().map(|row| {
            let config: Value = serde_json::from_str(&row.get::<String,_>("weekly_config")).unwrap_or(json!([]));
            json!({"product_code":row.get::<String,_>("product_code"),"product_name":row.get::<String,_>("product_name"),"target_volume":row.get::<i32,_>("target_volume"),"periods":config.as_array().cloned().unwrap_or_default().into_iter().filter_map(|item| { let number=item.get("period").or_else(||item.get("week"))?.as_i64()?; let plan=item.get("volume").and_then(Value::as_i64).unwrap_or(0); Some(json!({"period":number,"plan_vol":plan,"plan_price":item.get("price").and_then(Value::as_f64).unwrap_or(0.0),"real_vol":0,"real_price":null,"margin_brl":null,"margin_percent":null,"status":if plan>0 {Some("danger")} else {None}})) }).collect::<Vec<_>>()})
        }).collect::<Vec<_>>()});
        let mut total_volume = 0_i64;
        let mut total_target_revenue = 0.0;
        let progress_products: Vec<Value> = rows.iter().map(|row| {
            let code: String = row.get("product_code");
            let name: String = row.get("product_name");
            let target = row.get::<i32,_>("target_volume");
            let config: Value = serde_json::from_str(&row.get::<String,_>("weekly_config")).unwrap_or(json!([]));
            let target_revenue = config.as_array().into_iter().flatten().map(|week|week.get("volume").and_then(Value::as_f64).unwrap_or(0.0)*week.get("price").and_then(Value::as_f64).unwrap_or(0.0)).sum::<f64>();
            total_volume += i64::from(target);
            total_target_revenue += target_revenue;
            json!({"name":name,"product_code":code,"target_volume":target,"target_revenue":round2(target_revenue),"sold_volume":0,"actual_revenue":0.0,"weekly_config":config,"progress_pct":0,"actual_margin_brl":0.0,"actual_margin_pct":0.0})
        }).collect();
        let month_periods = weeks.clone();
        let end = month_periods
            .last()
            .and_then(|p| NaiveDate::parse_from_str(p["end"].as_str()?, "%Y-%m-%d").ok())
            .unwrap_or(validate_period(year, month)?.1)
            .max(validate_period(year, month)?.1);
        let today = Utc::now().date_naive();
        let days_remaining = if today <= end {
            (end - today).num_days().max(0)
        } else {
            0
        };
        let evolution: Vec<Value> = month_periods.iter().map(|p| {
            let start=p["start"].as_str().unwrap_or(""); let finish=p["end"].as_str().unwrap_or("");
            json!({"period":p["number"],"label":format!("{}/{}-{}/{}",&start[8..10],&start[5..7],&finish[8..10],&finish[5..7]),"cumulative_sold":0})
        }).collect();
        let progress = json!({"year":year,"month":month,"goal_status":goal_status,"total_target_volume":total_volume,"total_sold_volume":0,"total_target_revenue":round2(total_target_revenue),"total_actual_revenue":0.0,"total_actual_margin_brl":0.0,"total_actual_margin_pct":0.0,"progress_pct":0,"days_remaining":days_remaining,"current_period":period_number(today),"products":progress_products,"period_evolution":evolution});
        (performance, progress)
    } else {
        (
            json!({"year":year,"month":month,"goal_status":"none","products":[]}),
            json!({"year":year,"month":month,"goal_status":"none","total_target_volume":0,"total_sold_volume":0,"total_target_revenue":0.0,"total_actual_revenue":0.0,"progress_pct":0,"days_remaining":0,"current_period":0,"products":[],"period_evolution":[]}),
        )
    };
    if let Some(sku) = sku_filter.as_deref() {
        products.retain(|item| {
            item["product_code"]
                .as_str()
                .is_some_and(|code| code.eq_ignore_ascii_case(sku))
        });
        for projection in [&mut performance, &mut progress] {
            if let Some(items) = projection["products"].as_array_mut() {
                items.retain(|item| {
                    item["product_code"]
                        .as_str()
                        .is_some_and(|code| code.eq_ignore_ascii_case(sku))
                });
            }
        }
    }
    let mut context = if query.include_context.unwrap_or(false) {
        Some(goal_context(&state, company, year, month).await?)
    } else {
        None
    };
    if let (Some(sku), Some(context)) = (sku_filter.as_deref(), context.as_mut()) {
        if let Some(items) = context["products"].as_array_mut() {
            items.retain(|item| {
                item["product_code"]
                    .as_str()
                    .is_some_and(|code| code.eq_ignore_ascii_case(sku))
            });
        }
    }
    let mut sop = if query.include_sop_preview.unwrap_or(false) {
        Some(sop_preview(&state, company, year, month, query.sheet_id).await?)
    } else {
        None
    };
    if let (Some(sku), Some(sop)) = (sku_filter.as_deref(), sop.as_mut()) {
        if let Some(items) = sop["products"].as_array_mut() {
            items.retain(|item| {
                item["sku"]
                    .as_str()
                    .is_some_and(|code| code.eq_ignore_ascii_case(sku))
            });
        }
    }
    let mut ai_insights = query
        .include_ai_insights
        .unwrap_or(true)
        .then(|| luneta_insights(&performance));
    if let (Some(sku), Some(insights)) = (sku_filter.as_deref(), ai_insights.as_mut()) {
        if let Some(micro) = insights["micro"].as_object_mut() {
            micro.retain(|key, value| {
                key.eq_ignore_ascii_case(sku)
                    || value["sku"]
                        .as_str()
                        .is_some_and(|value_sku| value_sku.eq_ignore_ascii_case(sku))
            });
        }
    }
    Ok(Json(
        json!({"company_id":company,"year":year,"month":month,"period":period,"sku_filter":sku_filter,"periods":{"periods":weeks,"current_period":period_number(Utc::now().date_naive())},"goal":goal,"products":products,"performance":performance,"progress":progress,"context":context,"ai_insights":ai_insights,"sop_preview":sop,"read_only":true}),
    ))
}

#[derive(Deserialize)]
struct GoalBody {
    products: Vec<GoalProductInput>,
    #[serde(default = "draft")]
    status: String,
}
#[derive(Deserialize)]
struct GoalProductInput {
    product_code: String,
    product_name: Option<String>,
    #[serde(default)]
    target_volume: i64,
    #[serde(default)]
    weekly_config: Value,
}
fn draft() -> String {
    "draft".into()
}

async fn save_goal(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((year, month)): Path<(i32, u32)>,
    Json(body): Json<GoalBody>,
) -> BotResult<Json<Value>> {
    let (company, actor, author) = write_context(&headers, &state).await?;
    validate_period(year, month)?;
    let status = body.status.trim().to_lowercase();
    if !["draft", "active", "completed"].contains(&status.as_str()) {
        return Err(invalid(format!(
            "Status inválido para meta da Luneta: {}",
            body.status
        )));
    }
    if body.products.len() > 500 {
        return Err(invalid("Luneta goal supports at most 500 products"));
    }
    let mut cleaned = Vec::new();
    let mut total_revenue = 0.0;
    let mut total_items = 0_i64;
    for item in body.products {
        let code = item.product_code.trim().to_owned();
        if code.is_empty() {
            return Err(fail(
                StatusCode::BAD_REQUEST,
                "Cada produto da Luneta precisa informar product_code não vazio.",
            ));
        }
        if code.chars().count() > 120
            || item
                .product_name
                .as_ref()
                .is_some_and(|name| name.chars().count() > 255)
            || item.target_volume < 0
        {
            return Err(invalid("Luneta product fields exceed their allowed limits"));
        }
        let config = if item.weekly_config.is_null() {
            json!([])
        } else {
            item.weekly_config
        };
        let Some(weeks) = config.as_array() else {
            return Err(fail(
                StatusCode::BAD_REQUEST,
                "weekly_config must be an array",
            ));
        };
        if weeks.len() > 12 {
            return Err(invalid("weekly_config supports at most 12 entries"));
        }
        let volume: i64 = if weeks.is_empty() {
            item.target_volume
        } else {
            weeks
                .iter()
                .map(|w| w.get("volume").and_then(Value::as_i64).unwrap_or(0))
                .sum()
        };
        total_items += volume;
        total_revenue += weeks
            .iter()
            .map(|w| {
                w.get("volume").and_then(Value::as_f64).unwrap_or(0.0)
                    * w.get("price").and_then(Value::as_f64).unwrap_or(0.0)
            })
            .sum::<f64>();
        cleaned.push((
            code.clone(),
            item.product_name
                .map(|n| n.trim().to_owned())
                .filter(|n| !n.is_empty())
                .unwrap_or(code),
            volume,
            config,
        ));
    }
    let period = format!("{year:04}-{month:02}");
    let mut tx = db(state.db.begin().await)?;
    let old = db(sqlx::query("SELECT id,status,target_revenue::float8 AS target_revenue,target_items FROM smart_goals WHERE company_id=$1 AND year=$2 AND month=$3 FOR UPDATE").bind(company).bind(year).bind(month as i32).fetch_optional(&mut *tx).await)?;
    let old_products: Vec<(String, String, i32, Value)> = if let Some(row) = old.as_ref() {
        let old_rows = db(sqlx::query("SELECT product_code,product_name,target_volume,weekly_config FROM goal_products WHERE goal_id=$1 ORDER BY id").bind(row.get::<i32,_>("id")).fetch_all(&mut *tx).await)?;
        old_rows
            .into_iter()
            .map(|row| {
                let config = serde_json::from_str(&row.get::<String, _>("weekly_config"))
                    .unwrap_or(json!([]));
                (
                    row.get("product_code"),
                    row.get("product_name"),
                    row.get("target_volume"),
                    config,
                )
            })
            .collect()
    } else {
        Vec::new()
    };
    let before = if let Some(row) = old.as_ref() {
        Some(
            json!({"id":row.get::<i32,_>("id"),"status":row.get::<String,_>("status"),"target_revenue":row.get::<f64,_>("target_revenue"),"target_items":row.get::<i32,_>("target_items")}),
        )
    } else {
        None
    };
    let goal_id: i32 = if let Some(row) = old {
        let id = row.get::<i32, _>("id");
        db(sqlx::query("UPDATE smart_goals SET status=$2,target_revenue=$3,target_items=$4,updated_at=now() WHERE id=$1").bind(id).bind(&status).bind(round2(total_revenue)).bind(total_items as i32).execute(&mut *tx).await)?;
        db(sqlx::query("DELETE FROM goal_products WHERE goal_id=$1")
            .bind(id)
            .execute(&mut *tx)
            .await)?;
        id
    } else {
        db(sqlx::query_scalar("INSERT INTO smart_goals(company_id,year,month,status,target_revenue,target_items,target_orders,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$6,0,now(),now()) RETURNING id").bind(company).bind(year).bind(month as i32).bind(&status).bind(round2(total_revenue)).bind(total_items as i32).fetch_one(&mut *tx).await)?
    };
    if before.is_none() {
        db(sqlx::query("INSERT INTO goal_activity_logs(company_id,goal_id,period,action_type,author,description,created_at) VALUES($1,$2,$3,'goal_created',$4,$5,now())").bind(company).bind(goal_id).bind(&period).bind(&author).bind(format!("Meta de {period} criada com {} produtos.",cleaned.len())).execute(&mut *tx).await)?;
    }
    for (code, name, volume, config) in &cleaned {
        if let Some((_, _, old_volume, old_config)) =
            old_products.iter().find(|product| product.0 == *code)
        {
            if old_volume != &(*volume as i32) {
                db(sqlx::query("INSERT INTO goal_activity_logs(company_id,goal_id,period,sku,product_name,action_type,old_value,new_value,author,description,created_at) VALUES($1,$2,$3,$4,$5,'volume_change',$6,$7,$8,$9,now())")
                    .bind(company).bind(goal_id).bind(&period).bind(code).bind(name).bind(old_volume.to_string()).bind(volume.to_string()).bind(&author).bind(format!("Meta de volume alterada de {old_volume} para {volume} un.")).execute(&mut *tx).await)?;
            }
            let old_weeks = old_config.as_array().cloned().unwrap_or_default();
            for week in config.as_array().into_iter().flatten() {
                let number = week
                    .get("week")
                    .or_else(|| week.get("period"))
                    .and_then(Value::as_i64)
                    .unwrap_or(0);
                if number == 0 {
                    continue;
                }
                if let Some(previous) = old_weeks.iter().find(|old_week| {
                    old_week
                        .get("week")
                        .or_else(|| old_week.get("period"))
                        .and_then(Value::as_i64)
                        == Some(number)
                }) {
                    let old_price = previous.get("price").and_then(Value::as_f64).unwrap_or(0.0);
                    let new_price = week.get("price").and_then(Value::as_f64).unwrap_or(0.0);
                    if (old_price - new_price).abs() > 0.01 && old_price > 0.0 {
                        let old_label = format!("R$ {old_price:.2}");
                        let new_label = format!("R$ {new_price:.2}");
                        db(sqlx::query("INSERT INTO goal_activity_logs(company_id,goal_id,period,sku,product_name,week_number,action_type,old_value,new_value,author,description,created_at) VALUES($1,$2,$3,$4,$5,$6,'price_change',$7,$8,$9,$10,now())")
                            .bind(company).bind(goal_id).bind(&period).bind(code).bind(name).bind(number as i32).bind(&old_label).bind(&new_label).bind(&author).bind(format!("Preço no P{number} alterado de {old_label} para {new_label}.")).execute(&mut *tx).await)?;
                    }
                }
            }
        }
        db(sqlx::query("INSERT INTO goal_products(goal_id,product_code,product_name,target_volume,weekly_config,created_at,updated_at) VALUES($1,$2,$3,$4,$5,now(),now())").bind(goal_id).bind(code).bind(name).bind(*volume as i32).bind(config.to_string()).execute(&mut *tx).await)?;
    }
    audit(&mut tx,company,&actor,&headers,"mcp.luneta.goal_saved","smart_goal",Some(goal_id),&period,json!({"before":before,"after":{"status":status,"target_revenue":round2(total_revenue),"target_items":total_items},"product_count":cleaned.len()})).await?;
    db(tx.commit().await)?;
    let goal = db(sqlx::query("SELECT id,company_id,year,month,target_revenue::float8 AS target_revenue,target_orders,target_items,status,created_at AT TIME ZONE 'UTC' AS created_at,updated_at AT TIME ZONE 'UTC' AS updated_at FROM smart_goals WHERE id=$1").bind(goal_id).fetch_one(&state.db).await)?;
    let products: Vec<Value> = db(sqlx::query("SELECT id,goal_id,product_code,product_name,target_volume,weekly_config,created_at AT TIME ZONE 'UTC' AS created_at,updated_at AT TIME ZONE 'UTC' AS updated_at FROM goal_products WHERE goal_id=$1 ORDER BY id").bind(goal_id).fetch_all(&state.db).await)?.into_iter().map(|row|{let config:Value=serde_json::from_str(&row.get::<String,_>("weekly_config")).unwrap_or(json!([]));json!({"id":row.get::<i32,_>("id"),"goal_id":row.get::<i32,_>("goal_id"),"product_code":row.get::<String,_>("product_code"),"product_name":row.get::<String,_>("product_name"),"target_volume":row.get::<i32,_>("target_volume"),"weekly_config":config,"created_at":row.get::<chrono::DateTime<Utc>,_>("created_at"),"updated_at":row.get::<chrono::DateTime<Utc>,_>("updated_at")})}).collect();
    Ok(Json(
        json!({"company_id":company,"period":period,"goal":{"id":goal.get::<i32,_>("id"),"company_id":company,"year":year,"month":month,"target_revenue":goal.get::<f64,_>("target_revenue"),"target_orders":goal.get::<i32,_>("target_orders"),"target_items":goal.get::<i32,_>("target_items"),"status":goal.get::<String,_>("status"),"created_at":goal.get::<chrono::DateTime<Utc>,_>("created_at"),"updated_at":goal.get::<chrono::DateTime<Utc>,_>("updated_at")},"products":products,"read_only":false}),
    ))
}

async fn audit(
    tx: &mut Transaction<'_, Postgres>,
    company: i64,
    actor: &str,
    headers: &HeaderMap,
    action: &str,
    entity: &str,
    id: Option<i32>,
    label: &str,
    changes: Value,
) -> BotResult<()> {
    db(sqlx::query("INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,source_client,request_id,created_at) VALUES(now(),$1,'agent',$2,(SELECT name FROM \"user\" WHERE id=$2),$3,$4,$5,$6,'success',$7,'mcp',$8,now())")
        .bind(company).bind(actor).bind(action).bind(entity).bind(id.map(|v|v.to_string())).bind(label).bind(changes.to_string()).bind(headers.get("x-request-id").and_then(|v|v.to_str().ok())).execute(&mut **tx).await)?;
    Ok(())
}

#[derive(Deserialize)]
struct LogQuery {
    sku: Option<String>,
    limit: Option<i64>,
}
async fn read_logs(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((year, month)): Path<(i32, u32)>,
    Query(query): Query<LogQuery>,
) -> BotResult<Json<Value>> {
    let company = company(&headers, &state, "GET").await?;
    validate_period(year, month)?;
    let period = format!("{year:04}-{month:02}");
    let sku = optional_sku(query.sku);
    let limit = query.limit.unwrap_or(50);
    if sku
        .as_ref()
        .is_some_and(|value| value.chars().count() > 120)
    {
        return Err(invalid("sku exceeds the maximum length of 120"));
    }
    if !(1..=100).contains(&limit) {
        return Err(invalid("limit must be between 1 and 100"));
    }
    let rows=db(sqlx::query("SELECT id,company_id,goal_id,period,sku,product_name,week_number,action_type,old_value,new_value,author,description,created_at AT TIME ZONE 'UTC' AS created_at FROM goal_activity_logs WHERE company_id=$1 AND period=$2 AND ($3::text IS NULL OR sku=$3) ORDER BY created_at DESC,id DESC LIMIT $4").bind(company).bind(&period).bind(&sku).bind(limit).fetch_all(&state.db).await)?;
    let logs:Vec<Value>=rows.into_iter().map(|r|json!({"id":r.get::<i32,_>("id"),"company_id":r.get::<i32,_>("company_id"),"goal_id":r.get::<Option<i32>,_>("goal_id"),"period":r.get::<String,_>("period"),"sku":r.get::<Option<String>,_>("sku"),"product_name":r.get::<Option<String>,_>("product_name"),"week_number":r.get::<Option<i32>,_>("week_number"),"action_type":r.get::<String,_>("action_type"),"old_value":r.get::<Option<String>,_>("old_value"),"new_value":r.get::<Option<String>,_>("new_value"),"author":r.get::<String,_>("author"),"description":r.get::<Option<String>,_>("description"),"created_at":r.get::<chrono::DateTime<Utc>,_>("created_at")})).collect();
    let count = logs.len();
    Ok(Json(
        json!({"company_id":company,"period":period,"logs":logs,"count":count,"read_only":true}),
    ))
}

#[derive(Deserialize)]
struct NewLog {
    description: String,
    #[serde(default = "note")]
    action_type: String,
    sku: Option<String>,
    product_name: Option<String>,
    week_number: Option<i32>,
    old_value: Option<String>,
    new_value: Option<String>,
}
fn note() -> String {
    "note".into()
}
async fn create_log(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((year, month)): Path<(i32, u32)>,
    Json(body): Json<NewLog>,
) -> BotResult<(StatusCode, Json<Value>)> {
    let (company, actor, author) = write_context(&headers, &state).await?;
    validate_period(year, month)?;
    let description = body.description.trim().to_owned();
    if description.is_empty() {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "description não pode estar vazia.",
        ));
    }
    let action = body.action_type.trim().to_owned();
    if action.is_empty() {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "action_type não pode estar vazio.",
        ));
    }
    if action.chars().count() > 64
        || body.description.chars().count() > 2000
        || body
            .sku
            .as_ref()
            .is_some_and(|value| value.chars().count() > 120)
        || body
            .product_name
            .as_ref()
            .is_some_and(|value| value.chars().count() > 255)
        || body
            .old_value
            .as_ref()
            .is_some_and(|value| value.chars().count() > 255)
        || body
            .new_value
            .as_ref()
            .is_some_and(|value| value.chars().count() > 255)
        || body
            .week_number
            .is_some_and(|week| !(1..=53).contains(&week))
    {
        return Err(invalid("Luneta log fields exceed their allowed limits"));
    }
    let sku = optional_sku(body.sku);
    let name = body
        .product_name
        .map(|v| v.trim().to_owned())
        .filter(|v| !v.is_empty());
    let old = body
        .old_value
        .map(|v| v.trim().to_owned())
        .filter(|v| !v.is_empty());
    let new = body
        .new_value
        .map(|v| v.trim().to_owned())
        .filter(|v| !v.is_empty());
    let period = format!("{year:04}-{month:02}");
    let mut tx = db(state.db.begin().await)?;
    let row=db(sqlx::query("INSERT INTO goal_activity_logs(company_id,period,sku,product_name,week_number,action_type,old_value,new_value,author,description,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,now()) RETURNING id,created_at AT TIME ZONE 'UTC' AS created_at").bind(company).bind(&period).bind(&sku).bind(&name).bind(body.week_number).bind(&action).bind(&old).bind(&new).bind(&author).bind(&description).fetch_one(&mut *tx).await)?;
    let id: i32 = row.get("id");
    audit(&mut tx,company,&actor,&headers,"mcp.luneta.log_created","goal_activity_log",Some(id),sku.as_deref().unwrap_or(&period),json!({"action_type":action.clone(),"sku":sku.clone(),"week_number":body.week_number,"old_value":old.clone(),"new_value":new.clone()})).await?;
    db(tx.commit().await)?;
    Ok((
        StatusCode::CREATED,
        Json(
            json!({"company_id":company,"period":period.clone(),"log":{"id":id,"company_id":company,"goal_id":null,"period":period,"sku":sku,"product_name":name,"week_number":body.week_number,"action_type":action,"old_value":old,"new_value":new,"author":author,"description":description,"created_at":row.get::<chrono::DateTime<Utc>,_>("created_at")},"read_only":false}),
        ),
    ))
}

fn round2(value: f64) -> f64 {
    (value * 100.0).round() / 100.0
}

fn round1(value: f64) -> f64 {
    (value * 10.0).round() / 10.0
}

async fn goal_context(state: &AppState, company: i64, year: i32, month: u32) -> BotResult<Value> {
    let (previous_year, previous_month) = if month == 1 {
        (year - 1, 12)
    } else {
        (year, month - 1)
    };
    let (start, end) = validate_period(previous_year, previous_month)?;
    let goals = db(sqlx::query("SELECT gp.product_code,gp.target_volume FROM smart_goals g JOIN goal_products gp ON gp.goal_id=g.id WHERE g.company_id=$1 AND g.year=$2 AND g.month=$3")
        .bind(company).bind(previous_year).bind(previous_month as i32).fetch_all(&state.db).await)?;
    let sales = db(sqlx::query("SELECT si.code,si.quantity::float8 AS quantity FROM sales s JOIN sale_items si ON si.sale_id=s.id AND si.company_id=s.company_id WHERE s.company_id=$1 AND s.issue_date::date BETWEEN $2 AND $3 AND lower(coalesce(s.status,''))<>'cancelada'")
        .bind(company).bind(start).bind(end).fetch_all(&state.db).await)?;
    let inventory = db(sqlx::query(
        "SELECT material_id::text AS material_id,sku FROM inventory WHERE company_id=$1",
    )
    .bind(company)
    .fetch_all(&state.db)
    .await)?;
    let material_to_sku: std::collections::HashMap<String, String> = inventory
        .into_iter()
        .filter_map(|row| {
            Some((
                row.get::<String, _>("material_id"),
                row.try_get::<Option<String>, _>("sku")
                    .ok()
                    .flatten()?
                    .trim()
                    .to_owned(),
            ))
        })
        .collect();
    let mut values: std::collections::BTreeMap<String, (i64, Option<i64>)> =
        std::collections::BTreeMap::new();
    for row in goals {
        values.entry(row.get("product_code")).or_default().1 =
            Some(row.get::<i32, _>("target_volume") as i64);
    }
    for row in sales {
        let raw: Option<String> = row
            .try_get("code")
            .map_err(|_| fail(StatusCode::INTERNAL_SERVER_ERROR, "internal server error"))?;
        let Some(raw) = raw.map(|v| v.trim().to_owned()).filter(|v| !v.is_empty()) else {
            continue;
        };
        let code = material_to_sku.get(&raw).cloned().unwrap_or(raw);
        values.entry(code).or_default().0 += row.get::<f64, _>("quantity") as i64;
    }
    let products:Vec<Value>=values.into_iter().map(|(code,(sales,goal))|json!({"product_code":code,"last_month_sales":sales,"last_month_goal":goal,"success_rate":goal.filter(|value|*value>0).map(|goal|round2(sales as f64/goal as f64*100.0))})).collect();
    Ok(
        json!({"year":year,"month":month,"previous_year":previous_year,"previous_month":previous_month,"products":products}),
    )
}

async fn sop_preview(
    state: &AppState,
    company: i64,
    year: i32,
    month: u32,
    requested_sheet_id: Option<i32>,
) -> BotResult<Value> {
    let sheet = if let Some(id) = requested_sheet_id {
        db(
            sqlx::query("SELECT id,name FROM sop_sheets WHERE id=$1 AND company_id=$2")
                .bind(id)
                .bind(company)
                .fetch_optional(&state.db)
                .await,
        )?
    } else {
        db(sqlx::query(
            "SELECT id,name FROM sop_sheets WHERE company_id=$1 ORDER BY display_order LIMIT 1",
        )
        .bind(company)
        .fetch_optional(&state.db)
        .await)?
    };
    let Some(sheet) = sheet else {
        return Ok(
            json!({"sheet_id":null,"sheet_name":"Nenhuma aba S&OP cadastrada","year":year,"month":month,"total_products_count":0,"matched_skus_count":0,"unmatched_skus_count":0,"total_target_volume":0,"projected_revenue":0.0,"products":[]}),
        );
    };
    let sheet_id: i32 = sheet.get("id");
    let sheet_name: String = sheet.get("name");
    let current=db(sqlx::query("SELECT gp.product_code,gp.target_volume FROM smart_goals g JOIN goal_products gp ON gp.goal_id=g.id WHERE g.company_id=$1 AND g.year=$2 AND g.month=$3").bind(company).bind(year).bind(month as i32).fetch_all(&state.db).await)?;
    let current_by_sku: std::collections::HashMap<String, i32> = current
        .into_iter()
        .map(|row| {
            (
                row.get::<String, _>("product_code")
                    .trim()
                    .to_ascii_uppercase(),
                row.get("target_volume"),
            )
        })
        .collect();
    let rows=db(sqlx::query("SELECT sp.material_id,sp.display_order,st.target_qty,i.sku,i.product_name,i.cost_price::float8 AS cost_price FROM sop_sheet_products sp LEFT JOIN sop_targets st ON st.material_id=sp.material_id AND st.company_id=$2 AND st.year=$3 AND st.month=$4 LEFT JOIN inventory i ON i.material_id=sp.material_id AND i.company_id=$2 WHERE sp.sheet_id=$1 ORDER BY sp.display_order").bind(sheet_id).bind(company).bind(year).bind(month as i32).fetch_all(&state.db).await)?;
    let mut matched = 0_i64;
    let mut unmatched = 0_i64;
    let mut total = 0_i64;
    let mut revenue = 0.0;
    let mut products = Vec::new();
    for row in rows {
        let material: i32 = row.get("material_id");
        let volume: i32 = row
            .try_get::<Option<i32>, _>("target_qty")
            .ok()
            .flatten()
            .unwrap_or(0);
        let sku = row
            .try_get::<Option<String>, _>("sku")
            .ok()
            .flatten()
            .filter(|value| !value.trim().is_empty())
            .map(|value| value.trim().to_owned())
            .unwrap_or_else(|| format!("MAT-{material}"));
        let name = row
            .try_get::<Option<String>, _>("product_name")
            .ok()
            .flatten()
            .filter(|value| !value.trim().is_empty())
            .unwrap_or_else(|| format!("Material {material}"));
        let cost = row
            .try_get::<Option<f64>, _>("cost_price")
            .ok()
            .flatten()
            .unwrap_or(0.0);
        let price = if cost > 0.0 { cost * 1.6 } else { 50.0 };
        if row
            .try_get::<Option<String>, _>("sku")
            .ok()
            .flatten()
            .is_some()
        {
            matched += 1
        } else {
            unmatched += 1
        };
        let current_volume = *current_by_sku.get(&sku.to_ascii_uppercase()).unwrap_or(&0);
        let is_new_in_goal = !current_by_sku.contains_key(&sku.to_ascii_uppercase());
        let projected = round2(f64::from(volume) * price);
        total += i64::from(volume);
        revenue += projected;
        products.push(json!({"material_id":material,"sku":sku,"product_name":name,"sop_target_volume":volume,"current_goal_volume":current_volume,"delta_volume":volume-current_volume,"unit_cost":cost,"projected_revenue":projected,"is_new_in_goal":is_new_in_goal}));
    }
    Ok(
        json!({"sheet_id":sheet_id,"sheet_name":sheet_name,"year":year,"month":month,"total_products_count":products.len(),"matched_skus_count":matched,"unmatched_skus_count":unmatched,"total_target_volume":total,"projected_revenue":round2(revenue),"products":products}),
    )
}
