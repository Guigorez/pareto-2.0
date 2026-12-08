//! Monthly sales goal endpoints ported from `backend/app/modules/sales`.
//! All goal reads and writes are constrained by the authenticated company.

use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Json, Router,
};
use chrono::{DateTime, Datelike, Duration, NaiveDate, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::{Postgres, Row, Transaction};
use std::sync::Arc;

use crate::{authenticate, authorized_company, AppState};

#[derive(Debug)]
enum GoalError {
    Unauthorized,
    Forbidden(String),
    BadRequest(String),
    NotFound,
    Internal,
}
impl IntoResponse for GoalError {
    fn into_response(self) -> Response {
        let (status, detail) = match self {
            Self::Unauthorized => (
                StatusCode::UNAUTHORIZED,
                "Nao autorizado. Token de autenticacao ausente.".to_owned(),
            ),
            Self::Forbidden(detail) => (StatusCode::FORBIDDEN, detail),
            Self::BadRequest(s) => (StatusCode::BAD_REQUEST, s),
            Self::NotFound => (StatusCode::NOT_FOUND, "Meta não encontrada".to_owned()),
            Self::Internal => (
                StatusCode::INTERNAL_SERVER_ERROR,
                "internal server error".to_owned(),
            ),
        };
        (status, Json(json!({"detail":detail}))).into_response()
    }
}
type GoalResult<T> = Result<T, GoalError>;

pub(crate) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/sales/goals/cycles", get(cycles))
        .route("/api/v1/sales/goals/periods/:year/:month", get(periods))
        .route("/api/v1/sales/goals/context/:year/:month", get(context))
        .route("/api/v1/sales/goals/progress/:year/:month", get(progress))
        .route(
            "/api/v1/sales/goals/performance/:year/:month",
            get(performance),
        )
        .route(
            "/api/v1/sales/goals/sop-preview/:year/:month",
            get(sop_preview),
        )
        .route(
            "/api/v1/sales/goals/logs/:year/:month",
            get(logs).post(create_log),
        )
        .route(
            "/api/v1/sales/goals/:year/:month",
            get(read_goal).post(save_goal).delete(delete_goal),
        )
}

async fn company(headers: &HeaderMap, state: &AppState) -> GoalResult<i64> {
    authorized_company(headers, state)
        .await
        .map_err(|e| match e.into_response().status() {
            StatusCode::UNAUTHORIZED => GoalError::Unauthorized,
            StatusCode::BAD_REQUEST => GoalError::BadRequest("x-company-slug is required".into()),
            _ => GoalError::Forbidden("Empresa nao encontrada ou nao autorizada.".into()),
        })
}
async fn require_capability(
    headers: &HeaderMap,
    state: &AppState,
    company: i64,
    key: &str,
) -> GoalResult<String> {
    let subject = authenticate(headers, state)
        .await
        .map_err(|_| GoalError::Unauthorized)?;
    let ok = sqlx::query_scalar::<_, bool>(r#"SELECT
      EXISTS (SELECT 1 FROM account a JOIN "user" u ON u.id=a."userId"
        JOIN user_access_role_assignments ura ON ura.user_id=u.id
        JOIN access_roles ar ON ar.id=ura.role_id AND ar.company_id=ura.company_id AND ar.is_active
        JOIN access_role_capabilities arc ON arc.role_id=ura.role_id
        JOIN access_capabilities ac ON ac.id=arc.capability_id
        WHERE a."accountId"=$1 AND a."providerId"='clerk' AND ura.company_id=$2 AND ura.is_active
          AND (ura.starts_at IS NULL OR ura.starts_at<=now()) AND (ura.ends_at IS NULL OR ura.ends_at>now())
          AND ar.default_scope IN ('company','global') AND ac.key=$3)
      OR EXISTS (SELECT 1 FROM account a JOIN "user" u ON u.id=a."userId"
        WHERE a."accountId"=$1 AND a."providerId"='clerk' AND lower(coalesce(u.role,'')) IN ('admin','administrator','administrador'))"#)
        .bind(&subject).bind(company).bind(key).fetch_one(&state.db).await.map_err(|_| GoalError::Internal)?;
    if !ok {
        return Err(GoalError::Forbidden(format!(
            "Permissão necessária: {key}."
        )));
    }
    sqlx::query_scalar::<_, String>(
        r#"SELECT u.id FROM account a JOIN "user" u ON u.id=a."userId" WHERE a."accountId"=$1 AND a."providerId"='clerk' LIMIT 1"#,
    )
    .bind(&subject)
    .fetch_one(&state.db)
    .await
    .map_err(|_| GoalError::Internal)
}
fn validate_period(year: i32, month: u32) -> GoalResult<(NaiveDate, NaiveDate)> {
    let start = NaiveDate::from_ymd_opt(year, month, 1)
        .ok_or_else(|| GoalError::BadRequest("Invalid year or month".into()))?;
    let end = if month == 12 {
        NaiveDate::from_ymd_opt(year + 1, 1, 1).unwrap()
    } else {
        NaiveDate::from_ymd_opt(year, month + 1, 1).unwrap()
    } - Duration::days(1);
    Ok((start, end))
}
fn period_number(d: NaiveDate) -> i32 {
    let anchor = NaiveDate::from_ymd_opt(2025, 10, 22).unwrap();
    283 + (d - anchor).num_days().div_euclid(7) as i32
}
fn periods_for_month(year: i32, month: u32) -> GoalResult<Vec<Value>> {
    let (first, last) = validate_period(year, month)?;
    let anchor = NaiveDate::from_ymd_opt(2025, 10, 22).unwrap();
    let first_p = period_number(first);
    let last_p = period_number(last);
    let mut out = Vec::new();
    for p in first_p..=last_p + 1 {
        let start = anchor + Duration::days(i64::from(p - 283) * 7);
        let end = start + Duration::days(6);
        let overlap_start = start.max(first);
        let overlap_end = end.min(last);
        if overlap_start <= overlap_end {
            let overlap = (overlap_end - overlap_start).num_days() + 1;
            if overlap >= 4 && overlap_start.month() == month {
                out.push(json!({"number":p,"start":start.to_string(),"end":end.to_string(),"days_in_month":overlap}));
            }
        }
    }
    Ok(out)
}

async fn periods(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((year, month)): Path<(i32, u32)>,
) -> GoalResult<Json<Value>> {
    let _company_id = company(&headers, &s).await?;
    let p = periods_for_month(year, month)?;
    Ok(Json(
        json!({"periods":p,"current_period":period_number(Utc::now().date_naive())}),
    ))
}
async fn cycles(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
) -> GoalResult<Json<Vec<Value>>> {
    let c = company(&headers, &s).await?;
    let rows=sqlx::query("SELECT g.id,g.year,g.month,g.target_revenue::float8 target_revenue,g.target_items,g.status,COALESCE(d.actual_revenue,0)::float8 actual_revenue FROM smart_goals g LEFT JOIN (SELECT EXTRACT(YEAR FROM summary_date)::int y,EXTRACT(MONTH FROM summary_date)::int m,SUM(total_revenue) actual_revenue FROM daily_summary WHERE company_id=$1 GROUP BY 1,2) d ON d.y=g.year AND d.m=g.month WHERE g.company_id=$1 ORDER BY g.year DESC,g.month DESC")
        .bind(c).fetch_all(&s.db).await.map_err(|e| { tracing::error!(error=%e,"sales goal cycles query failed"); GoalError::Internal })?;
    let names = [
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
    Ok(Json(rows.into_iter().map(|r|{let y:i32=r.get("year");let m:i32=r.get("month");json!({"id":r.get::<i32,_>("id"),"period":format!("{y:04}-{m:02}"),"month_name":names.get(m as usize).unwrap_or(&""),"year":y,"target_revenue":r.get::<f64,_>("target_revenue"),"actual_revenue":round2(r.get("actual_revenue")),"target_items":r.get::<i32,_>("target_items"),"status":r.get::<String,_>("status")})}).collect()))
}
fn round2(v: f64) -> f64 {
    (v * 100.).round() / 100.
}
fn round1(v: f64) -> f64 {
    (v * 10.).round() / 10.
}
async fn read_goal(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((year, month)): Path<(i32, u32)>,
) -> GoalResult<Json<Value>> {
    validate_period(year, month)?;
    let c = company(&headers, &s).await?;
    let g=sqlx::query("SELECT id,company_id,year,month,target_revenue::float8 target_revenue,target_orders,target_items,status,created_at AT TIME ZONE 'UTC' AS created_at,updated_at AT TIME ZONE 'UTC' AS updated_at FROM smart_goals WHERE company_id=$1 AND year=$2 AND month=$3")
        .bind(c).bind(year).bind(month as i32).fetch_optional(&s.db).await.map_err(|_|GoalError::Internal)?;
    let Some(g) = g else {
        return Ok(Json(json!({"goal":null,"products":[]})));
    };
    let id: i32 = g.get("id");
    let rows=sqlx::query("SELECT id,goal_id,product_code,product_name,target_volume,weekly_config,created_at AT TIME ZONE 'UTC' AS created_at,updated_at AT TIME ZONE 'UTC' AS updated_at FROM goal_products WHERE goal_id=$1 ORDER BY id").bind(id).fetch_all(&s.db).await.map_err(|_|GoalError::Internal)?;
    let products:Vec<Value>=rows.into_iter().map(|r|{let cfg:Value=serde_json::from_str(&r.get::<String,_>("weekly_config")).unwrap_or(json!([]));json!({"id":r.get::<i32,_>("id"),"goal_id":r.get::<i32,_>("goal_id"),"product_code":r.get::<String,_>("product_code"),"product_name":r.get::<String,_>("product_name"),"target_volume":r.get::<i32,_>("target_volume"),"weekly_config":cfg,"created_at":r.get::<DateTime<Utc>,_>("created_at"),"updated_at":r.get::<DateTime<Utc>,_>("updated_at")})}).collect();
    let goal = json!({"id":id,"company_id":c,"year":year,"month":month,"target_revenue":g.get::<f64,_>("target_revenue"),"target_orders":g.get::<i32,_>("target_orders"),"target_items":g.get::<i32,_>("target_items"),"status":g.get::<String,_>("status"),"created_at":g.get::<DateTime<Utc>,_>("created_at"),"updated_at":g.get::<DateTime<Utc>,_>("updated_at")});
    Ok(Json(json!({"goal":goal,"products":products})))
}

#[derive(Deserialize)]
struct GoalInput {
    #[serde(default)]
    products: Vec<Value>,
    #[serde(default = "draft")]
    status: String,
}
fn draft() -> String {
    "draft".into()
}
fn snapshot(g: &sqlx::postgres::PgRow) -> Value {
    json!({"year":g.get::<i32,_>("year"),"month":g.get::<i32,_>("month"),"status":g.get::<String,_>("status"),"target_revenue":g.get::<f64,_>("target_revenue"),"target_items":g.get::<i32,_>("target_items"),"target_orders":g.get::<i32,_>("target_orders")})
}
async fn audit(
    tx: &mut Transaction<'_, Postgres>,
    c: i64,
    actor: &str,
    action: &str,
    entity: &str,
    id: Option<i32>,
    label: &str,
    changes: Value,
    request_id: Option<&str>,
) -> GoalResult<()> {
    sqlx::query("INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,source_client,request_id,created_at) VALUES(now(),$1,'user',$2,(SELECT name FROM \"user\" WHERE id=$2),$3,$4,$5,$6,'success',$7,'web',$8,now())")
        .bind(c).bind(actor).bind(action).bind(entity).bind(id.map(|v|v.to_string())).bind(label).bind(changes.to_string()).bind(request_id).execute(&mut **tx).await.map_err(|_|GoalError::Internal)?;
    Ok(())
}
async fn activity(
    tx: &mut Transaction<'_, Postgres>,
    c: i64,
    gid: i32,
    period: &str,
    sku: Option<&str>,
    name: Option<&str>,
    week: Option<i32>,
    kind: &str,
    old: Option<&str>,
    new: Option<&str>,
    author: &str,
    description: &str,
) -> GoalResult<()> {
    sqlx::query("INSERT INTO goal_activity_logs(company_id,goal_id,period,sku,product_name,week_number,action_type,old_value,new_value,author,description,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,now())").bind(c).bind(gid).bind(period).bind(sku).bind(name).bind(week).bind(kind).bind(old).bind(new).bind(author).bind(description).execute(&mut **tx).await.map_err(|_|GoalError::Internal)?;
    Ok(())
}
async fn save_goal(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((year, month)): Path<(i32, u32)>,
    Json(input): Json<GoalInput>,
) -> GoalResult<Json<Value>> {
    validate_period(year, month)?;
    if input.status.trim().is_empty() {
        return Err(GoalError::BadRequest("status must not be empty".into()));
    }
    let c = company(&headers, &s).await?;
    let actor = require_capability(&headers, &s, c, "sales.goals_manage").await?;
    let period = format!("{year:04}-{month:02}");
    let mut tx = s.db.begin().await.map_err(|_| GoalError::Internal)?;
    let before_row=sqlx::query("SELECT id,year,month,status,target_revenue::float8 target_revenue,target_items,target_orders FROM smart_goals WHERE company_id=$1 AND year=$2 AND month=$3 FOR UPDATE").bind(c).bind(year).bind(month as i32).fetch_optional(&mut *tx).await.map_err(|_|GoalError::Internal)?;
    let before = before_row.as_ref().map(snapshot).unwrap_or(Value::Null);
    let old_products: Vec<(String, String, i32, Value)> = if let Some(r) = before_row.as_ref() {
        let rows=sqlx::query("SELECT product_code,product_name,target_volume,weekly_config FROM goal_products WHERE goal_id=$1").bind(r.get::<i32,_>("id")).fetch_all(&mut *tx).await.map_err(|_|GoalError::Internal)?;
        rows.into_iter()
            .map(|x| {
                let cfg =
                    serde_json::from_str(&x.get::<String, _>("weekly_config")).unwrap_or(json!([]));
                (
                    x.get("product_code"),
                    x.get("product_name"),
                    x.get("target_volume"),
                    cfg,
                )
            })
            .collect()
    } else {
        vec![]
    };
    let mut total_revenue = 0.0;
    let mut total_items = 0_i64;
    let mut clean = Vec::new();
    for p in &input.products {
        let code = p
            .get("product_code")
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .ok_or_else(|| GoalError::BadRequest("product_code is required".into()))?
            .to_owned();
        let name = p
            .get("product_name")
            .and_then(Value::as_str)
            .unwrap_or(&code)
            .to_owned();
        let cfg = p.get("weekly_config").cloned().unwrap_or(json!([]));
        if !cfg.is_array() {
            return Err(GoalError::BadRequest(
                "weekly_config must be an array".into(),
            ));
        };
        let mut vol = 0_i64;
        for w in cfg.as_array().unwrap() {
            let v = w.get("volume").and_then(Value::as_i64).unwrap_or(0);
            let price = w.get("price").and_then(Value::as_f64).unwrap_or(0.);
            vol += v;
            total_revenue += v as f64 * price;
        }
        if cfg.as_array().unwrap().is_empty() {
            vol = p.get("target_volume").and_then(Value::as_i64).unwrap_or(0);
        }
        total_items += vol;
        clean.push((code, name, vol, cfg));
    }
    let gid: i32 = if let Some(r) = before_row.as_ref() {
        let id = r.get("id");
        sqlx::query("UPDATE smart_goals SET status=$2,target_revenue=$3,target_items=$4,updated_at=now() WHERE id=$1").bind(id).bind(&input.status).bind(round2(total_revenue)).bind(total_items as i32).execute(&mut *tx).await.map_err(|_|GoalError::Internal)?;
        sqlx::query("DELETE FROM goal_products WHERE goal_id=$1")
            .bind(id)
            .execute(&mut *tx)
            .await
            .map_err(|_| GoalError::Internal)?;
        id
    } else {
        sqlx::query_scalar("INSERT INTO smart_goals(company_id,year,month,status,target_revenue,target_items,target_orders,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$6,0,now(),now()) RETURNING id").bind(c).bind(year).bind(month as i32).bind(&input.status).bind(round2(total_revenue)).bind(total_items as i32).fetch_one(&mut *tx).await.map_err(|_|GoalError::Internal)?
    };
    if before_row.is_none() {
        activity(
            &mut tx,
            c,
            gid,
            &period,
            None,
            None,
            None,
            "goal_created",
            None,
            None,
            "Matheus",
            &format!("Meta de {period} criada com {} produtos.", clean.len()),
        )
        .await?;
    }
    for (code, name, vol, cfg) in &clean {
        if let Some((_, _, old_vol, old_cfg)) = old_products.iter().find(|x| x.0 == *code) {
            if old_vol != &(*vol as i32) {
                activity(
                    &mut tx,
                    c,
                    gid,
                    &period,
                    Some(code),
                    Some(name),
                    None,
                    "volume_change",
                    Some(&old_vol.to_string()),
                    Some(&vol.to_string()),
                    "Matheus",
                    &format!("Meta de volume alterada de {old_vol} para {vol} un."),
                )
                .await?;
            }
            let old_weeks = old_cfg.as_array().cloned().unwrap_or_default();
            for w in cfg.as_array().unwrap() {
                let num = w
                    .get("week")
                    .or_else(|| w.get("period"))
                    .and_then(Value::as_i64)
                    .unwrap_or(0);
                if num == 0 {
                    continue;
                }
                let old = old_weeks.iter().find(|ow| {
                    ow.get("week")
                        .or_else(|| ow.get("period"))
                        .and_then(Value::as_i64)
                        == Some(num)
                });
                if let Some(ow) = old {
                    let op = ow.get("price").and_then(Value::as_f64).unwrap_or(0.);
                    let np = w.get("price").and_then(Value::as_f64).unwrap_or(0.);
                    if (op - np).abs() > 0.01 && op > 0. {
                        let o = format!("R$ {op:.2}");
                        let n = format!("R$ {np:.2}");
                        activity(
                            &mut tx,
                            c,
                            gid,
                            &period,
                            Some(code),
                            Some(name),
                            Some(num as i32),
                            "price_change",
                            Some(&o),
                            Some(&n),
                            "Matheus",
                            &format!("Preço no P{num} alterado de R$ {op:.2} para R$ {np:.2}."),
                        )
                        .await?;
                    }
                }
            }
        }
        sqlx::query("INSERT INTO goal_products(goal_id,product_code,product_name,target_volume,weekly_config,created_at,updated_at) VALUES($1,$2,$3,$4,$5,now(),now())").bind(gid).bind(code).bind(name).bind(*vol as i32).bind(cfg.to_string()).execute(&mut *tx).await.map_err(|_|GoalError::Internal)?;
    }
    audit(&mut tx,c,&actor,"sales.goal_upserted","smart_goal",Some(gid),&period,json!({"before":before,"after":{"year":year,"month":month,"status":input.status,"target_revenue":round2(total_revenue),"target_items":total_items,"target_orders":before_row.as_ref().map(|r|r.get::<i32,_>("target_orders")).unwrap_or(0)},"product_count":clean.len(),"status":input.status}),headers.get("x-request-id").and_then(|v|v.to_str().ok())).await?;
    tx.commit().await.map_err(|_| GoalError::Internal)?;
    Ok(Json(
        json!({"message":"Meta salva com sucesso","goal_id":gid}),
    ))
}
async fn delete_goal(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((year, month)): Path<(i32, u32)>,
) -> GoalResult<Json<Value>> {
    validate_period(year, month)?;
    let c = company(&headers, &s).await?;
    let actor = require_capability(&headers, &s, c, "sales.goals_manage").await?;
    let label = format!("{year:04}-{month:02}");
    let mut tx = s.db.begin().await.map_err(|_| GoalError::Internal)?;
    let row=sqlx::query("SELECT id,year,month,status,target_revenue::float8 target_revenue,target_items,target_orders FROM smart_goals WHERE company_id=$1 AND year=$2 AND month=$3 FOR UPDATE").bind(c).bind(year).bind(month as i32).fetch_optional(&mut *tx).await.map_err(|_|GoalError::Internal)?.ok_or(GoalError::NotFound)?;
    let id: i32 = row.get("id");
    let before = snapshot(&row);
    sqlx::query("DELETE FROM goal_products WHERE goal_id=$1")
        .bind(id)
        .execute(&mut *tx)
        .await
        .map_err(|_| GoalError::Internal)?;
    sqlx::query("DELETE FROM smart_goals WHERE company_id=$1 AND id=$2")
        .bind(c)
        .bind(id)
        .execute(&mut *tx)
        .await
        .map_err(|_| GoalError::Internal)?;
    audit(
        &mut tx,
        c,
        &actor,
        "sales.goal_deleted",
        "smart_goal",
        Some(id),
        &label,
        json!({"before":before}),
        headers.get("x-request-id").and_then(|v| v.to_str().ok()),
    )
    .await?;
    tx.commit().await.map_err(|_| GoalError::Internal)?;
    Ok(Json(json!({"message":"Meta removida com sucesso"})))
}

#[derive(Deserialize)]
struct LogParams {
    sku: Option<String>,
    limit: Option<i64>,
}
async fn logs(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((year, month)): Path<(i32, u32)>,
    Query(q): Query<LogParams>,
) -> GoalResult<Json<Vec<Value>>> {
    validate_period(year, month)?;
    let c = company(&headers, &s).await?;
    let period = format!("{year:04}-{month:02}");
    let limit = q.limit.unwrap_or(50).clamp(0, 1000);
    let rows=sqlx::query("SELECT id,company_id,goal_id,period,sku,product_name,week_number,action_type,old_value,new_value,author,description,created_at AT TIME ZONE 'UTC' AS created_at FROM goal_activity_logs WHERE company_id=$1 AND period=$2 AND ($3::text IS NULL OR sku=$3) ORDER BY created_at DESC,id DESC LIMIT $4").bind(c).bind(period).bind(q.sku).bind(limit).fetch_all(&s.db).await.map_err(|_|GoalError::Internal)?;
    Ok(Json(rows.into_iter().map(|r|json!({"id":r.get::<i32,_>("id"),"company_id":r.get::<i32,_>("company_id"),"goal_id":r.get::<Option<i32>,_>("goal_id"),"period":r.get::<String,_>("period"),"sku":r.get::<Option<String>,_>("sku"),"product_name":r.get::<Option<String>,_>("product_name"),"week_number":r.get::<Option<i32>,_>("week_number"),"action_type":r.get::<String,_>("action_type"),"old_value":r.get::<Option<String>,_>("old_value"),"new_value":r.get::<Option<String>,_>("new_value"),"author":r.get::<String,_>("author"),"description":r.get::<Option<String>,_>("description"),"created_at":r.get::<DateTime<Utc>,_>("created_at")})).collect()))
}
#[derive(Deserialize)]
struct NewLog {
    sku: Option<String>,
    product_name: Option<String>,
    week_number: Option<i32>,
    action_type: Option<String>,
    old_value: Option<String>,
    new_value: Option<String>,
    author: Option<String>,
    description: Option<String>,
}
async fn create_log(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((year, month)): Path<(i32, u32)>,
    Json(p): Json<NewLog>,
) -> GoalResult<Json<Value>> {
    validate_period(year, month)?;
    let c = company(&headers, &s).await?;
    let actor = require_capability(&headers, &s, c, "sales.goals_activity").await?;
    let period = format!("{year:04}-{month:02}");
    let kind = p.action_type.unwrap_or_else(|| "price_change".into());
    let author = p.author.unwrap_or_else(|| "Matheus".into());
    let mut tx = s.db.begin().await.map_err(|_| GoalError::Internal)?;
    let r=sqlx::query("INSERT INTO goal_activity_logs(company_id,period,sku,product_name,week_number,action_type,old_value,new_value,author,description,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,now()) RETURNING id,created_at AT TIME ZONE 'UTC' AS created_at").bind(c).bind(&period).bind(&p.sku).bind(&p.product_name).bind(p.week_number).bind(&kind).bind(&p.old_value).bind(&p.new_value).bind(&author).bind(&p.description).fetch_one(&mut *tx).await.map_err(|_|GoalError::Internal)?;
    let id: i32 = r.get("id");
    audit(
        &mut tx,
        c,
        &actor,
        "sales.goal_activity_log_created",
        "goal_activity_log",
        Some(id),
        p.sku.as_deref().unwrap_or(&period),
        json!({"action_type":kind,"sku":p.sku,"week_number":p.week_number}),
        headers.get("x-request-id").and_then(|v| v.to_str().ok()),
    )
    .await?;
    tx.commit().await.map_err(|_| GoalError::Internal)?;
    Ok(Json(
        json!({"id":id,"company_id":c,"goal_id":null,"period":period,"sku":p.sku,"product_name":p.product_name,"week_number":p.week_number,"action_type":kind,"old_value":p.old_value,"new_value":p.new_value,"author":author,"description":p.description,"created_at":r.get::<DateTime<Utc>,_>("created_at")}),
    ))
}

async fn context(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((year, month)): Path<(i32, u32)>,
) -> GoalResult<Json<Value>> {
    validate_period(year, month)?;
    let c = company(&headers, &s).await?;
    let (py, pm) = if month == 1 {
        (year - 1, 12)
    } else {
        (year, month - 1)
    };
    let (start, end) = validate_period(py, pm)?;
    let goals=sqlx::query("SELECT gp.product_code,gp.target_volume FROM smart_goals g JOIN goal_products gp ON gp.goal_id=g.id WHERE g.company_id=$1 AND g.year=$2 AND g.month=$3").bind(c).bind(py).bind(pm as i32).fetch_all(&s.db).await.map_err(|_|GoalError::Internal)?;
    let sales=sqlx::query("SELECT si.code,si.quantity FROM sales s JOIN sale_items si ON si.sale_id=s.id AND si.company_id=s.company_id WHERE s.company_id=$1 AND s.issue_date::date BETWEEN $2 AND $3 AND lower(coalesce(s.status,''))<>'cancelada'").bind(c).bind(start).bind(end).fetch_all(&s.db).await.map_err(|_|GoalError::Internal)?;
    let inventory = sqlx::query(
        "SELECT material_id::text AS material_id,sku FROM inventory WHERE company_id=$1",
    )
    .bind(c)
    .fetch_all(&s.db)
    .await
    .map_err(|_| GoalError::Internal)?;
    let material_to_sku: std::collections::HashMap<String, String> = inventory
        .into_iter()
        .filter_map(|r| {
            Some((
                r.get::<String, _>("material_id"),
                r.try_get::<Option<String>, _>("sku")
                    .ok()
                    .flatten()?
                    .trim()
                    .to_owned(),
            ))
        })
        .collect();
    let mut map: std::collections::BTreeMap<String, (i64, Option<i64>)> =
        std::collections::BTreeMap::new();
    for r in goals {
        let code: String = r.get("product_code");
        map.entry(code).or_default().1 = Some(r.get::<i32, _>("target_volume") as i64);
    }
    for r in sales {
        let raw_code: Option<String> = r.try_get("code").map_err(|_| GoalError::Internal)?;
        let Some(raw_code) = raw_code
            .map(|v| v.trim().to_owned())
            .filter(|v| !v.is_empty())
        else {
            continue;
        };
        let code = material_to_sku.get(&raw_code).cloned().unwrap_or(raw_code);
        map.entry(code).or_default().0 += r.get::<f64, _>("quantity") as i64;
    }
    let products:Vec<Value>=map.into_iter().map(|(code,(sold,target))|json!({"product_code":code,"last_month_sales":sold,"last_month_goal":target,"success_rate":target.filter(|v|*v>0).map(|v|round2(sold as f64/v as f64*100.))})).collect();
    Ok(Json(
        json!({"year":year,"month":month,"previous_year":py,"previous_month":pm,"products":products}),
    ))
}

async fn progress(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((year, month)): Path<(i32, u32)>,
) -> GoalResult<Json<Value>> {
    validate_period(year, month)?;
    let c = company(&headers, &s).await?;
    let goal = sqlx::query(
        "SELECT id,status FROM smart_goals WHERE company_id=$1 AND year=$2 AND month=$3",
    )
    .bind(c)
    .bind(year)
    .bind(month as i32)
    .fetch_optional(&s.db)
    .await
    .map_err(|_| GoalError::Internal)?;
    let Some(goal) = goal else {
        return Ok(Json(
            json!({"year":year,"month":month,"goal_status":"none","total_target_volume":0,"total_sold_volume":0,"total_target_revenue":0.0,"total_actual_revenue":0.0,"progress_pct":0,"days_remaining":0,"current_period":0,"products":[],"period_evolution":[]}),
        ));
    };
    let gid: i32 = goal.get("id");
    let status: String = goal.get("status");
    let products=sqlx::query("SELECT product_code,product_name,target_volume,weekly_config FROM goal_products WHERE goal_id=$1 ORDER BY id").bind(gid).fetch_all(&s.db).await.map_err(|_|GoalError::Internal)?;
    let (first, last) = validate_period(year, month)?;
    let periods = periods_for_month(year, month)?;
    let start = periods
        .first()
        .and_then(|p| NaiveDate::parse_from_str(p["start"].as_str().unwrap_or(""), "%Y-%m-%d").ok())
        .unwrap_or(first)
        .min(first);
    let end = periods
        .last()
        .and_then(|p| NaiveDate::parse_from_str(p["end"].as_str().unwrap_or(""), "%Y-%m-%d").ok())
        .unwrap_or(last)
        .max(last);
    let mut evolution: std::collections::BTreeMap<i32, (i64, String)> = periods
        .iter()
        .filter_map(|p| {
            let n = p["number"].as_i64()? as i32;
            Some((
                n,
                (
                    0,
                    format!(
                        "{}/{}-{}/{}",
                        &p["start"].as_str()?[8..10],
                        &p["start"].as_str()?[5..7],
                        &p["end"].as_str()?[8..10],
                        &p["end"].as_str()?[5..7]
                    ),
                ),
            ))
        })
        .collect();
    let sales=sqlx::query("SELECT si.code,si.name,si.quantity::float8 quantity,(si.price*si.quantity)::float8 line_total,si.cost::float8 cost,s.issue_date::date sale_day,s.status FROM sales s JOIN sale_items si ON si.sale_id=s.id AND si.company_id=s.company_id WHERE s.company_id=$1 AND s.issue_date::date BETWEEN $2 AND $3")
        .bind(c).bind(start).bind(end).fetch_all(&s.db).await.map_err(|_|GoalError::Internal)?;
    let inventory = sqlx::query(
        "SELECT material_id::text AS material_id,sku FROM inventory WHERE company_id=$1",
    )
    .bind(c)
    .fetch_all(&s.db)
    .await
    .map_err(|_| GoalError::Internal)?;
    let material_to_sku: std::collections::HashMap<String, String> = inventory
        .into_iter()
        .filter_map(|r| {
            Some((
                r.get::<String, _>("material_id"),
                r.try_get::<Option<String>, _>("sku")
                    .ok()
                    .flatten()?
                    .trim()
                    .to_owned(),
            ))
        })
        .collect();
    let mut sold_by_code: std::collections::HashMap<String, (i64, f64, f64)> =
        std::collections::HashMap::new();
    let mut sold_by_code_period: std::collections::HashMap<(String, i32), (i64, f64, f64)> =
        std::collections::HashMap::new();
    let mut total_sold = 0_i64;
    let mut actual_revenue = 0.0;
    let mut actual_margin = 0.0;
    for row in sales {
        let sale_status: String = row.get("status");
        let normalized = sale_status.trim().to_ascii_uppercase();
        if [
            "CANCELADA",
            "CANCELLED",
            "REFUNDED",
            "DEVOLVIDA",
            "RETURNED",
            "ESTORNADA",
        ]
        .iter()
        .any(|x| normalized == *x)
            || ["CANCEL", "REFUND", "REEMBOLS", "RETURN", "DEVOLV", "ESTORN"]
                .iter()
                .any(|x| normalized.contains(x))
        {
            continue;
        }
        let raw_code: Option<String> = row.try_get("code").map_err(|_| GoalError::Internal)?;
        let Some(raw_code) = raw_code
            .map(|v| v.trim().to_owned())
            .filter(|v| !v.is_empty())
        else {
            continue;
        };
        let code = material_to_sku.get(&raw_code).cloned().unwrap_or(raw_code);
        let qty: f64 = row.get("quantity");
        let revenue: f64 = row.get("line_total");
        let cost: f64 = row.get("cost");
        let p = period_number(row.get("sale_day"));
        let volume = qty as i64;
        total_sold += volume;
        actual_revenue += revenue;
        actual_margin += revenue - qty * cost;
        let entry = sold_by_code.entry(code.clone()).or_default();
        entry.0 += volume;
        entry.1 += revenue;
        entry.2 += revenue - qty * cost;
        let period_entry = sold_by_code_period.entry((code, p)).or_default();
        period_entry.0 += volume;
        period_entry.1 += revenue;
        period_entry.2 += revenue - qty * cost;
        if let Some(e) = evolution.get_mut(&p) {
            e.0 += volume;
        }
    }
    let mut target_volume = 0_i64;
    let mut target_revenue = 0.0;
    let mut product_values = Vec::new();
    for row in products {
        let code: String = row.get("product_code");
        let name: String = row.get("product_name");
        let target: i32 = row.get("target_volume");
        let config: Value =
            serde_json::from_str(&row.get::<String, _>("weekly_config")).unwrap_or(json!([]));
        let weekly = config.as_array().cloned().unwrap_or_default();
        let product_target_revenue: f64 = weekly
            .iter()
            .map(|w| {
                w.get("volume").and_then(Value::as_f64).unwrap_or(0.)
                    * w.get("price").and_then(Value::as_f64).unwrap_or(0.)
            })
            .sum();
        target_volume += i64::from(target);
        target_revenue += product_target_revenue;
        let sold = sold_by_code.get(&code).copied().unwrap_or_default();
        let progress_pct = if target > 0 {
            (sold.0 as f64 / target as f64 * 100.).round() as i64
        } else {
            0
        };
        product_values.push((progress_pct,json!({"name":name,"product_code":code,"target_volume":target,"target_revenue":round2(product_target_revenue),"sold_volume":sold.0,"actual_revenue":round2(sold.1),"actual_margin_brl":round2(sold.2),"actual_margin_pct":if sold.1>0.{round2(sold.2/sold.1*100.)}else{0.},"progress_pct":progress_pct,"weekly_config":weekly})));
    }
    product_values.sort_by_key(|x| x.0);
    let mut cumulative = 0_i64;
    let evolution: Vec<Value> = evolution
        .into_iter()
        .map(|(period, (daily, label))| {
            cumulative += daily;
            json!({"period":period,"label":label,"cumulative_sold":cumulative})
        })
        .collect();
    let today = Utc::now().date_naive();
    let current_period = period_number(today);
    let days_remaining = if today <= end {
        (end - today).num_days().max(0)
    } else {
        0
    };
    let progress_pct = if target_volume > 0 {
        (total_sold as f64 / target_volume as f64 * 100.).round() as i64
    } else {
        0
    };
    Ok(Json(
        json!({"year":year,"month":month,"goal_status":status,"total_target_volume":target_volume,"total_sold_volume":total_sold,"total_target_revenue":round2(target_revenue),"total_actual_revenue":round2(actual_revenue),"total_actual_margin_brl":round2(actual_margin),"total_actual_margin_pct":if actual_revenue>0.{round2(actual_margin/actual_revenue*100.)}else{0.},"progress_pct":progress_pct,"days_remaining":days_remaining,"current_period":current_period,"products":product_values.into_iter().map(|x|x.1).collect::<Vec<_>>(),"period_evolution":evolution}),
    ))
}

#[derive(Deserialize)]
struct SopPreviewQuery {
    sheet_id: Option<i32>,
}
async fn sop_preview(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((year, month)): Path<(i32, u32)>,
    Query(q): Query<SopPreviewQuery>,
) -> GoalResult<Json<Value>> {
    validate_period(year, month)?;
    let c = company(&headers, &s).await?;
    let sheet = if let Some(id) = q.sheet_id {
        sqlx::query("SELECT id,name FROM sop_sheets WHERE id=$1 AND company_id=$2")
            .bind(id)
            .bind(c)
            .fetch_optional(&s.db)
            .await
            .map_err(|_| GoalError::Internal)?
    } else {
        sqlx::query(
            "SELECT id,name FROM sop_sheets WHERE company_id=$1 ORDER BY display_order LIMIT 1",
        )
        .bind(c)
        .fetch_optional(&s.db)
        .await
        .map_err(|_| GoalError::Internal)?
    };
    let Some(sheet) = sheet else {
        return Ok(Json(
            json!({"sheet_id":null,"sheet_name":"Nenhuma aba S&OP cadastrada","year":year,"month":month,"total_products_count":0,"matched_skus_count":0,"unmatched_skus_count":0,"total_target_volume":0,"projected_revenue":0.0,"products":[]}),
        ));
    };
    let sheet_id: i32 = sheet.get("id");
    let sheet_name: String = sheet.get("name");
    let current=sqlx::query("SELECT gp.product_code,gp.target_volume FROM smart_goals g JOIN goal_products gp ON gp.goal_id=g.id WHERE g.company_id=$1 AND g.year=$2 AND g.month=$3").bind(c).bind(year).bind(month as i32).fetch_all(&s.db).await.map_err(|_|GoalError::Internal)?;
    let current_by_sku: std::collections::HashMap<String, i32> = current
        .into_iter()
        .map(|r| {
            (
                r.get::<String, _>("product_code")
                    .trim()
                    .to_ascii_uppercase(),
                r.get("target_volume"),
            )
        })
        .collect();
    let rows=sqlx::query("SELECT sp.material_id,sp.display_order,st.target_qty, i.sku,i.product_name,i.cost_price::float8 AS cost_price FROM sop_sheet_products sp LEFT JOIN sop_targets st ON st.material_id=sp.material_id AND st.company_id=$2 AND st.year=$3 AND st.month=$4 LEFT JOIN inventory i ON i.material_id=sp.material_id AND i.company_id=$2 WHERE sp.sheet_id=$1 ORDER BY sp.display_order")
        .bind(sheet_id).bind(c).bind(year).bind(month as i32).fetch_all(&s.db).await.map_err(|_|GoalError::Internal)?;
    let mut matched = 0_i64;
    let mut unmatched = 0_i64;
    let mut total = 0_i64;
    let mut revenue = 0.0;
    let mut products = Vec::new();
    for r in rows {
        let material: i32 = r.get("material_id");
        let volume: i32 = r
            .try_get::<Option<i32>, _>("target_qty")
            .ok()
            .flatten()
            .unwrap_or(0);
        let sku = r
            .try_get::<Option<String>, _>("sku")
            .ok()
            .flatten()
            .filter(|v| !v.trim().is_empty())
            .map(|v| v.trim().to_owned())
            .unwrap_or_else(|| format!("MAT-{material}"));
        let name = r
            .try_get::<Option<String>, _>("product_name")
            .ok()
            .flatten()
            .filter(|v| !v.trim().is_empty())
            .unwrap_or_else(|| format!("Material {material}"));
        let cost = r
            .try_get::<Option<f64>, _>("cost_price")
            .ok()
            .flatten()
            .unwrap_or(0.);
        let price = if cost > 0. { cost * 1.6 } else { 50. };
        let exists = r
            .try_get::<Option<String>, _>("sku")
            .ok()
            .flatten()
            .is_some();
        if exists {
            matched += 1
        } else {
            unmatched += 1
        };
        let current_vol = *current_by_sku.get(&sku.to_ascii_uppercase()).unwrap_or(&0);
        let projected = round2(volume as f64 * price);
        total += i64::from(volume);
        revenue += projected;
        products.push(json!({"material_id":material,"sku":sku,"product_name":name,"sop_target_volume":volume,"current_goal_volume":current_vol,"delta_volume":volume-current_vol,"unit_cost":cost,"projected_revenue":projected,"is_new_in_goal":!current_by_sku.contains_key(&sku.to_ascii_uppercase())}));
    }
    Ok(Json(
        json!({"sheet_id":sheet_id,"sheet_name":sheet_name,"year":year,"month":month,"total_products_count":products.len(),"matched_skus_count":matched,"unmatched_skus_count":unmatched,"total_target_volume":total,"projected_revenue":round2(revenue),"products":products}),
    ))
}

async fn performance(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((year, month)): Path<(i32, u32)>,
) -> GoalResult<Json<Value>> {
    validate_period(year, month)?;
    let c = company(&headers, &s).await?;
    let goal = sqlx::query(
        "SELECT id,status FROM smart_goals WHERE company_id=$1 AND year=$2 AND month=$3",
    )
    .bind(c)
    .bind(year)
    .bind(month as i32)
    .fetch_optional(&s.db)
    .await
    .map_err(|_| GoalError::Internal)?;
    let Some(g) = goal else {
        return Ok(Json(
            json!({"year":year,"month":month,"goal_status":"none","products":[]}),
        ));
    };
    let gid: i32 = g.get("id");
    let status: String = g.get("status");
    let prows=sqlx::query("SELECT product_code,product_name,target_volume,weekly_config FROM goal_products WHERE goal_id=$1 ORDER BY id").bind(gid).fetch_all(&s.db).await.map_err(|_|GoalError::Internal)?;
    let periods = periods_for_month(year, month)?;
    if prows.is_empty() {
        return Ok(Json(
            json!({"year":year,"month":month,"goal_status":status,"products":[]}),
        ));
    }
    let (first, last) = validate_period(year, month)?;
    let anchor = NaiveDate::from_ymd_opt(2025, 10, 22).unwrap();
    let period_start = periods
        .first()
        .and_then(|p| p["number"].as_i64())
        .map(|n| anchor + Duration::days((n - 283) * 7))
        .unwrap_or(first)
        .min(first);
    let period_end = periods
        .last()
        .and_then(|p| p["number"].as_i64())
        .map(|n| anchor + Duration::days((n - 283) * 7 + 6))
        .unwrap_or(last)
        .max(last);
    let sales=sqlx::query("SELECT si.code,si.name,si.quantity::float8 quantity,(si.price*si.quantity)::float8 line_total,si.cost::float8 cost,s.issue_date::date sale_day FROM sales s JOIN sale_items si ON si.sale_id=s.id AND si.company_id=s.company_id WHERE s.company_id=$1 AND s.issue_date::date BETWEEN $2 AND $3 AND upper(trim(coalesce(s.status,''))) NOT LIKE '%CANCEL%' AND upper(trim(coalesce(s.status,''))) NOT LIKE '%REFUND%' AND upper(trim(coalesce(s.status,''))) NOT LIKE '%REEMBOLS%' AND upper(trim(coalesce(s.status,''))) NOT LIKE '%RETURN%' AND upper(trim(coalesce(s.status,''))) NOT LIKE '%DEVOLV%' AND upper(trim(coalesce(s.status,''))) NOT LIKE '%ESTORN%' AND upper(trim(coalesce(s.status,''))) NOT IN ('REFUNDED','REEMBOLSADO','REEMBOLSADA','CANCELED','CANCELLED','CANCELADO','CANCELADA','RETURNED','DEVOLVIDO','DEVOLVIDA','ESTORNADO','ESTORNADA','NOTFOUND','TO_CONFIRM')").bind(c).bind(period_start).bind(period_end).fetch_all(&s.db).await.map_err(|_|GoalError::Internal)?;
    let inventory = sqlx::query(
        "SELECT material_id::text AS material_id,sku FROM inventory WHERE company_id=$1",
    )
    .bind(c)
    .fetch_all(&s.db)
    .await
    .map_err(|_| GoalError::Internal)?;
    let material_to_sku: std::collections::HashMap<String, String> = inventory
        .into_iter()
        .filter_map(|r| {
            Some((
                r.get::<String, _>("material_id"),
                r.try_get::<Option<String>, _>("sku")
                    .ok()
                    .flatten()?
                    .trim()
                    .to_owned(),
            ))
        })
        .collect();
    let mut agg: std::collections::HashMap<(String, i32), (i64, f64, f64)> =
        std::collections::HashMap::new();
    for r in sales {
        let raw_code: Option<String> = r.try_get("code").map_err(|_| GoalError::Internal)?;
        let Some(raw_code) = raw_code
            .map(|v| v.trim().to_owned())
            .filter(|v| !v.is_empty())
        else {
            continue;
        };
        let code = material_to_sku.get(&raw_code).cloned().unwrap_or(raw_code);
        let p = period_number(r.get("sale_day"));
        let q = r.get::<f64, _>("quantity");
        let e = agg.entry((code, p)).or_default();
        e.0 += q as i64;
        e.1 += r.get::<f64, _>("line_total");
        e.2 += r.get::<f64, _>("line_total") - q * r.get::<f64, _>("cost");
    }
    let products:Vec<Value>=prows.into_iter().map(|r|{let code:String=r.get("product_code");let name:String=r.get("product_name");let target:i32=r.get("target_volume");let cfg:Value=serde_json::from_str(&r.get::<String,_>("weekly_config")).unwrap_or(json!([]));let perfs:Vec<Value>=cfg.as_array().cloned().unwrap_or_default().iter().filter_map(|w|{let p=w.get("period")?.as_i64()?;let plan=w.get("volume").and_then(Value::as_i64).unwrap_or(0);let price=w.get("price").and_then(Value::as_f64).unwrap_or(0.);let (vol,rev,margin)=agg.get(&(code.clone(),p as i32)).copied().unwrap_or_default();let pct=if plan>0{Some(vol as f64/plan as f64*100.)}else{None};Some(json!({"period":p,"plan_vol":plan,"plan_price":price,"real_vol":vol,"real_price":if vol>0{Some(round2(rev/vol as f64))}else{None},"margin_brl":if vol>0{Some(round2(margin/vol as f64))}else{None},"margin_percent":if rev>0.{Some(round1(margin/rev*100.))}else{None},"status":pct.map(|v|if v>=100.{"success"}else if v>=70.{"warning"}else{"danger"})}))}).collect();let _=&periods;json!({"product_code":code,"product_name":name,"target_volume":target,"periods":perfs})}).collect();
    Ok(Json(
        json!({"year":year,"month":month,"goal_status":status,"products":products}),
    ))
}
