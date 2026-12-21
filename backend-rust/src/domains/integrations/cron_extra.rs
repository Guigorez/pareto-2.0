//! Remaining authenticated cron endpoints for ERP sync visibility, reconciliation,
//! and multi-company forecasting audits.

use axum::{
    extract::{Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use chrono::{DateTime, Datelike, Duration, FixedOffset, Months, NaiveDate, NaiveDateTime, TimeZone, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::{PgPool, Row};
use std::{
    collections::{BTreeMap, HashMap},
    sync::Arc,
};
use tokio::task::JoinSet;

use super::{cron::authorize, sales_sync};
use crate::AppState;

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/cron/sync/runs", get(list_sync_runs))
        .route("/api/v1/cron/sync/status", get(sync_status))
        .route("/api/v1/cron/sync/resync", post(trigger_resync))
        .route(
            "/api/v1/cron/forecast/inventory-health-audit",
            post(trigger_inventory_health_audit),
        )
        .route(
            "/api/v1/cron/forecast/shadow-accuracy-audit",
            post(trigger_shadow_accuracy_audit),
        )
}

#[derive(Deserialize)]
struct RunsQuery {
    limit: Option<String>,
}

#[derive(Deserialize)]
struct ResyncQuery {
    months: Option<String>,
}

#[derive(Deserialize)]
struct ShadowAuditQuery {
    lookback_days: Option<String>,
}

fn validation_error(field: &str, error_type: &str, msg: &str, input: Value) -> Response {
    (
        StatusCode::UNPROCESSABLE_ENTITY,
        Json(json!({
            "detail": [{
                "type": error_type,
                "loc": ["query", field],
                "msg": msg,
                "input": input,
            }]
        })),
    )
        .into_response()
}

fn parse_bounded_int(
    raw: Option<&str>,
    field: &str,
    default: i64,
    min: i64,
    max: i64,
) -> Result<i64, Response> {
    let parsed = match raw {
        None => default,
        Some(value) => match value.trim().parse::<i64>() {
            Ok(v) => v,
            Err(_) => {
                return Err(validation_error(
                    field,
                    "int_parsing",
                    "Input should be a valid integer, unable to parse string as an integer",
                    json!(value),
                ));
            }
        },
    };
    if parsed < min {
        return Err(validation_error(
            field,
            "greater_than_equal",
            &format!("Input should be greater than or equal to {min}"),
            json!(parsed),
        ));
    }
    if parsed > max {
        return Err(validation_error(
            field,
            "less_than_equal",
            &format!("Input should be less than or equal to {max}"),
            json!(parsed),
        ));
    }
    Ok(parsed)
}

fn format_naive_iso(dt: NaiveDateTime) -> String {
    if dt.and_utc().timestamp_subsec_micros() == 0 {
        dt.format("%Y-%m-%dT%H:%M:%S").to_string()
    } else {
        dt.format("%Y-%m-%dT%H:%M:%S%.6f").to_string()
    }
}

fn format_naive_utc_iso_z(dt: NaiveDateTime) -> String {
    format!("{}Z", format_naive_iso(dt))
}

fn next_at(now: DateTime<FixedOffset>) -> DateTime<FixedOffset> {
    let schedule = [0, 2, 8, 10, 12, 14, 16, 18, 20, 22];
    for offset in 0..=1 {
        let day = now.date_naive() + Duration::days(offset);
        for hour in schedule {
            if let Some(candidate) = now
                .timezone()
                .with_ymd_and_hms(day.year(), day.month(), day.day(), hour, 0, 0)
                .single()
            {
                if candidate > now {
                    return candidate;
                }
            }
        }
    }
    now + Duration::days(1)
}

async fn active_companies(pool: &PgPool) -> Result<Vec<(i64, String)>, sqlx::Error> {
    let rows = sqlx::query(
        "SELECT id::bigint AS id, COALESCE(NULLIF(BTRIM(slug), ''), 'company_' || id::text) AS slug \
         FROM companies WHERE is_active = TRUE ORDER BY id",
    )
    .fetch_all(pool)
    .await?;
    rows.into_iter()
        .map(|row| Ok((row.try_get("id")?, row.try_get("slug")?)))
        .collect()
}

async fn list_sync_runs(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(query): Query<RunsQuery>,
) -> Result<Json<Value>, Response> {
    let limit = parse_bounded_int(query.limit.as_deref(), "limit", 20, 1, 100)?;
    authorize(&headers)?;

    let rows = sqlx::query(
        "SELECT id, company_id, sync_type, status, started_at, finished_at, \
         duration_seconds::float8 AS duration_seconds, \
         records_synced, records_updated, records_failed, \
         error_detail, triggered_by, run_metadata \
         FROM sync_runs ORDER BY started_at DESC, id DESC LIMIT $1",
    )
    .bind(limit)
    .fetch_all(&state.db)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"detail": "Internal server error"})),
        )
            .into_response()
    })?;

    let mut payload = Vec::with_capacity(rows.len());
    for row in rows {
        let started_at: NaiveDateTime = row.try_get("started_at").map_err(|_| crate::ApiError::Internal.into_response())?;
        let finished_at: Option<NaiveDateTime> = row.try_get("finished_at").map_err(|_| crate::ApiError::Internal.into_response())?;
        payload.push(json!({
            "id": row.try_get::<i32, _>("id").map_err(|_| crate::ApiError::Internal.into_response())?,
            "company_id": row.try_get::<Option<i32>, _>("company_id").map_err(|_| crate::ApiError::Internal.into_response())?,
            "sync_type": row.try_get::<String, _>("sync_type").map_err(|_| crate::ApiError::Internal.into_response())?,
            "status": row.try_get::<String, _>("status").map_err(|_| crate::ApiError::Internal.into_response())?,
            "started_at": format_naive_iso(started_at),
            "finished_at": finished_at.map(format_naive_iso),
            "duration_seconds": row.try_get::<Option<f64>, _>("duration_seconds").map_err(|_| crate::ApiError::Internal.into_response())?,
            "records_synced": row.try_get::<i32, _>("records_synced").map_err(|_| crate::ApiError::Internal.into_response())?,
            "records_updated": row.try_get::<i32, _>("records_updated").map_err(|_| crate::ApiError::Internal.into_response())?,
            "records_failed": row.try_get::<i32, _>("records_failed").map_err(|_| crate::ApiError::Internal.into_response())?,
            "error_detail": row.try_get::<Option<String>, _>("error_detail").map_err(|_| crate::ApiError::Internal.into_response())?,
            "triggered_by": row.try_get::<String, _>("triggered_by").map_err(|_| crate::ApiError::Internal.into_response())?,
            "run_metadata": row.try_get::<Option<String>, _>("run_metadata").map_err(|_| crate::ApiError::Internal.into_response())?,
        }));
    }

    Ok(Json(Value::Array(payload)))
}

async fn sync_status(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Value>, Response> {
    authorize(&headers)?;

    let tz = FixedOffset::west_opt(3 * 3600).expect("valid UTC-03 offset");
    let next_sync = next_at(Utc::now().with_timezone(&tz)).to_rfc3339();

    let result: Result<(Option<NaiveDateTime>, i64), sqlx::Error> = async {
        let mut last_sync: Option<NaiveDateTime> =
            sqlx::query_scalar("SELECT MAX(synced_at) FROM sales")
                .fetch_one(&state.db)
                .await?;
        if last_sync.is_none() {
            last_sync = sqlx::query_scalar("SELECT MAX(synced_at) FROM daily_summary")
                .fetch_one(&state.db)
                .await?;
        }
        let total_cached: i64 = sqlx::query_scalar("SELECT COUNT(*)::bigint FROM sales")
            .fetch_one(&state.db)
            .await?;
        Ok((last_sync, total_cached))
    }
    .await;

    match result {
        Ok((last_sync, total_cached)) => Ok(Json(json!({
            "last_sync": last_sync.map(format_naive_utc_iso_z),
            "next_sync": next_sync,
            "total_cached_sales": total_cached,
            "status": "healthy",
        }))),
        Err(_) => Ok(Json(json!({
            "last_sync": null,
            "next_sync": next_sync,
            "total_cached_sales": 0,
            "status": "no_data",
        }))),
    }
}

fn compute_resync_start_date(end_date: NaiveDate, months: u32) -> NaiveDate {
    end_date
        .checked_sub_months(Months::new(months))
        .and_then(|d| d.with_day(1))
        .unwrap_or(end_date)
}

async fn trigger_resync(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(query): Query<ResyncQuery>,
) -> Result<Json<Value>, Response> {
    let months = parse_bounded_int(query.months.as_deref(), "months", 2, 1, 12)? as i32;
    authorize(&headers)?;

    let pool = state.db.clone();
    tokio::spawn(async move {
        run_resync_all_companies(&pool, months).await;
    });

    Ok(Json(json!({
        "status": "accepted",
        "message": "Ghost-sale re-sync started in background.",
        "months": months,
    })))
}

async fn acquire_sync_lock(
    pool: &PgPool,
    lock_key: &str,
    ttl_seconds: i64,
) -> Result<Option<String>, sqlx::Error> {
    let mut bytes = [0u8; 4];
    let _ = getrandom::getrandom(&mut bytes);
    let suffix = bytes.iter().map(|b| format!("{b:02x}")).collect::<String>();
    let owner = format!("pid_{}_{}", std::process::id(), suffix);
    let now = Utc::now().naive_utc();
    let expires_at = now + Duration::seconds(ttl_seconds);

    let acquired: Option<String> = sqlx::query_scalar(
        "INSERT INTO sync_locks (lock_key, owner, acquired_at, expires_at) \
         VALUES ($1, $2, $3, $4) \
         ON CONFLICT (lock_key) DO UPDATE \
         SET owner = EXCLUDED.owner, \
             acquired_at = EXCLUDED.acquired_at, \
             expires_at = EXCLUDED.expires_at \
         WHERE sync_locks.expires_at <= $3 \
         RETURNING lock_key",
    )
    .bind(lock_key)
    .bind(&owner)
    .bind(now)
    .bind(expires_at)
    .fetch_optional(pool)
    .await?;

    Ok(acquired.map(|_| owner))
}

async fn release_sync_lock(pool: &PgPool, lock_key: &str, owner: &str) {
    if let Err(error) = sqlx::query("DELETE FROM sync_locks WHERE lock_key = $1 AND owner = $2")
        .bind(lock_key)
        .bind(owner)
        .execute(pool)
        .await
    {
        tracing::warn!(lock_key, %error, "failed to release sync_lock");
    }
}

async fn run_resync_all_companies(pool: &PgPool, months: i32) {
    const LOCK_KEY: &str = "sync_reconcile_recent";
    let owner = match acquire_sync_lock(pool, LOCK_KEY, 900).await {
        Ok(Some(owner)) => owner,
        Ok(None) => {
            tracing::warn!(lock_key = LOCK_KEY, "resync_recent skipped because lock is held");
            return;
        }
        Err(error) => {
            tracing::error!(lock_key = LOCK_KEY, %error, "failed to acquire sync_lock");
            return;
        }
    };

    let started_at = Utc::now().naive_utc();
    let initial_metadata = json!({ "months": months }).to_string();
    let run_id: Option<i32> = match sqlx::query_scalar(
        "INSERT INTO sync_runs \
         (company_id, sync_type, status, started_at, records_synced, records_updated, records_failed, triggered_by, run_metadata) \
         VALUES (NULL, 'reconcile', 'running', $1, 0, 0, 0, 'scheduler', $2) \
         RETURNING id",
    )
    .bind(started_at)
    .bind(&initial_metadata)
    .fetch_one(pool)
    .await
    {
        Ok(id) => Some(id),
        Err(error) => {
            tracing::error!(%error, "failed to insert sync_runs start record");
            None
        }
    };

    let end_date = Utc::now().date_naive();
    let start_date = compute_resync_start_date(end_date, months as u32);
    let mut total_records: i32 = 0;
    let mut company_details = serde_json::Map::new();
    let mut failed_errors = serde_json::Map::new();
    let mut has_failures = false;
    let mut has_successes = false;

    let mut queued = Vec::new();
    let mut unqueued = Vec::new();
    match active_companies(pool).await {
        Ok(companies) => {
            for (company_id, slug) in companies {
                match sales_sync::queue_cron_company(pool, company_id, start_date, end_date).await {
                    Some(handle) => queued.push((company_id, slug, handle)),
                    None => unqueued.push((company_id, slug)),
                }
            }
        }
        Err(error) => {
            has_failures = true;
            tracing::error!(%error, "failed to load active companies for resync");
        }
    }

    for (company_id, slug) in unqueued {
        let has_creds: bool = sqlx::query_scalar(
            "SELECT EXISTS(SELECT 1 FROM companies WHERE id = $1 AND is_active = TRUE \
             AND NULLIF(BTRIM(COALESCE(erp_server, '')), '') IS NOT NULL \
             AND NULLIF(BTRIM(COALESCE(erp_database, '')), '') IS NOT NULL \
             AND COALESCE(erp_user, '') <> '')",
        )
        .bind(company_id)
        .fetch_one(pool)
        .await
        .unwrap_or(false);

        if !has_creds {
            company_details.insert(slug, json!({ "status": "success", "records": 0 }));
            has_successes = true;
        } else {
            company_details.insert(
                slug,
                json!({ "status": "skipped", "reason": "sync_already_active" }),
            );
        }
    }

    let mut pending = JoinSet::new();
    for (company_id, slug, handle) in queued {
        pending.spawn(async move {
            let outcome = handle.await;
            (company_id, slug, outcome)
        });
    }
    while let Some(joined) = pending.join_next().await {
        match joined {
            Ok((company_id, slug, outcome)) => {
                if let Err(error) = outcome {
                    has_failures = true;
                    let err_msg = format!("resync task panicked or cancelled: {error}");
                    company_details.insert(
                        slug.clone(),
                        json!({ "status": "failed", "error": err_msg }),
                    );
                    failed_errors.insert(slug, json!(err_msg));
                    continue;
                }
                match sqlx::query(
                    "SELECT status, result, error_message FROM system_jobs \
                     WHERE company_id = $1 AND job_type = 'sales_sync' \
                     ORDER BY created_at DESC LIMIT 1",
                )
                .bind(company_id)
                .fetch_optional(pool)
                .await
                {
                    Ok(Some(row)) => {
                        let status: String = row.try_get("status").unwrap_or_default();
                        if status == "completed" {
                            let upserted = row
                                .try_get::<Option<String>, _>("result")
                                .ok()
                                .flatten()
                                .and_then(|raw| serde_json::from_str::<Value>(&raw).ok())
                                .and_then(|v| v.get("sales_upserted").and_then(|n| n.as_i64()))
                                .unwrap_or(0) as i32;
                            total_records = total_records.saturating_add(upserted);
                            company_details.insert(
                                slug,
                                json!({ "status": "success", "records": upserted }),
                            );
                            has_successes = true;
                        } else {
                            has_failures = true;
                            let err_msg = row
                                .try_get::<Option<String>, _>("error_message")
                                .ok()
                                .flatten()
                                .unwrap_or_else(|| format!("sales_sync ended with status {status}"));
                            company_details.insert(
                                slug.clone(),
                                json!({ "status": "failed", "error": err_msg }),
                            );
                            failed_errors.insert(slug, json!(err_msg));
                        }
                    }
                    Ok(None) => {
                        company_details.insert(
                            slug,
                            json!({ "status": "success", "records": 0 }),
                        );
                        has_successes = true;
                    }
                    Err(error) => {
                        has_failures = true;
                        let err_msg = error.to_string();
                        company_details.insert(
                            slug.clone(),
                            json!({ "status": "failed", "error": err_msg }),
                        );
                        failed_errors.insert(slug, json!(err_msg));
                    }
                }
            }
            Err(error) => {
                has_failures = true;
                tracing::error!(%error, "resync task join failed");
            }
        }
    }

    let run_status = if has_failures && has_successes {
        "partial"
    } else if has_failures {
        "failed"
    } else {
        "success"
    };

    if let Some(run_id) = run_id {
        let finished_at = Utc::now().naive_utc();
        let duration_seconds =
            ((finished_at - started_at).num_milliseconds() as f64 / 1000.0 * 100.0).round() / 100.0;
        let error_detail = if failed_errors.is_empty() {
            None
        } else {
            Some(Value::Object(failed_errors.clone()).to_string())
        };
        let final_metadata = json!({
            "months": months,
            "companies": Value::Object(company_details),
        })
        .to_string();

        if let Err(error) = sqlx::query(
            "UPDATE sync_runs \
             SET status = $2, finished_at = $3, duration_seconds = $4, \
                 records_synced = $5, records_failed = $6, error_detail = $7, run_metadata = $8 \
             WHERE id = $1",
        )
        .bind(run_id)
        .bind(run_status)
        .bind(finished_at)
        .bind(duration_seconds)
        .bind(total_records)
        .bind(failed_errors.len() as i32)
        .bind(error_detail)
        .bind(final_metadata)
        .execute(pool)
        .await
        {
            tracing::error!(run_id, %error, "failed to update sync_runs finish record");
        }
    }

    release_sync_lock(pool, LOCK_KEY, &owner).await;
}

async fn trigger_inventory_health_audit(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Value>, Response> {
    authorize(&headers)?;

    let pool = state.db.clone();
    tokio::spawn(async move {
        let companies = match active_companies(&pool).await {
            Ok(companies) => companies,
            Err(error) => {
                tracing::error!(%error, "inventory_health_audit_all_companies_error");
                return;
            }
        };

        for (company_id, slug) in companies {
            match audit_inventory_health_company(&pool, company_id, 84).await {
                Ok(alerts_count) => tracing::info!(
                    company_id,
                    company_slug = %slug,
                    alerts_count,
                    "inventory_health_audit_company_completed"
                ),
                Err(error) => tracing::error!(
                    company_id,
                    company_slug = %slug,
                    %error,
                    "inventory_health_audit_company_error"
                ),
            }
        }
    });

    Ok(Json(json!({
        "status": "accepted",
        "message": "Auditoria proativa de saude de estoque iniciada em background para todas as empresas.",
    })))
}

struct StockItem {
    material_id: i32,
    sku: String,
    name: String,
    quantity: f64,
    reserved: f64,
    cost: f64,
    synced_at: Option<NaiveDateTime>,
}

async fn audit_inventory_health_company(
    pool: &PgPool,
    company_id: i64,
    default_lead_time_days: i32,
) -> Result<usize, sqlx::Error> {
    let mut tx = pool.begin().await?;
    let now = Utc::now().naive_utc();
    let today = now.date();
    let start = today - Duration::days(364);

    let items = sqlx::query(
        "SELECT material_id, trim(sku) AS sku, COALESCE(product_name, '') AS product_name, \
         COALESCE(quantity, 0)::float8 AS quantity, COALESCE(reserved, 0)::float8 AS reserved, \
         COALESCE(cost_price, 0)::float8 AS cost_price, synced_at \
         FROM inventory WHERE company_id = $1 AND sku IS NOT NULL ORDER BY material_id",
    )
    .bind(company_id)
    .fetch_all(&mut *tx)
    .await?
    .into_iter()
    .map(|r| {
        Ok(StockItem {
            material_id: r.try_get("material_id")?,
            sku: r.try_get("sku")?,
            name: r.try_get("product_name")?,
            quantity: r.try_get("quantity")?,
            reserved: r.try_get("reserved")?,
            cost: r.try_get("cost_price")?,
            synced_at: r.try_get("synced_at")?,
        })
    })
    .collect::<Result<Vec<_>, sqlx::Error>>()?;

    if items.is_empty() {
        tx.commit().await?;
        return Ok(0);
    }

    let sku_to_material: HashMap<String, i32> =
        items.iter().map(|i| (i.sku.clone(), i.material_id)).collect();
    let material_to_sku: HashMap<i32, String> =
        items.iter().map(|i| (i.material_id, i.sku.clone())).collect();

    let mut inbound: HashMap<String, f64> = HashMap::new();
    for row in sqlx::query(
        "SELECT trim(pi.product_sku) AS sku, sum(pi.quantity)::float8 AS quantity \
         FROM purchase_item pi \
         JOIN purchase_order po ON po.id = pi.order_id AND po.company_id = pi.company_id \
         JOIN purchase_import_operation op ON op.id = po.operation_id AND op.company_id = po.company_id \
         WHERE pi.company_id = $1 AND pi.product_sku IS NOT NULL \
         AND lower(po.status) NOT IN ('entregue','completed','concluida','cancelada','cancelled','archived') \
         AND lower(op.status) NOT IN ('entregue','completed','concluida','cancelada','cancelled','archived') \
         GROUP BY trim(pi.product_sku)",
    )
    .bind(company_id)
    .fetch_all(&mut *tx)
    .await?
    {
        let sku: String = row.try_get("sku")?;
        let qty = row
            .try_get::<Option<f64>, _>("quantity")?
            .unwrap_or(0.0)
            .max(0.0);
        inbound.insert(sku, qty);
    }

    let mut prices: HashMap<String, f64> = HashMap::new();
    for row in sqlx::query(
        "SELECT trim(si.code) AS sku, \
         (sum(si.price * si.quantity) / nullif(sum(si.quantity), 0))::float8 AS price \
         FROM sale_items si \
         JOIN sales s ON s.id = si.sale_id AND s.company_id = si.company_id \
         WHERE si.company_id = $1 AND si.code IS NOT NULL AND s.issue_date >= $2 \
         AND lower(s.status) NOT IN ('cancelado','cancelada','cancelled','canceled','devolvido','refunded') \
         AND si.price > 0 AND si.quantity > 0 \
         GROUP BY trim(si.code)",
    )
    .bind(company_id)
    .bind(today - Duration::days(365))
    .fetch_all(&mut *tx)
    .await?
    {
        let sku: String = row.try_get("sku")?;
        let price = row
            .try_get::<Option<f64>, _>("price")?
            .unwrap_or(0.0)
            .max(0.0);
        prices.insert(sku, price);
    }

    let mut weekly: HashMap<String, BTreeMap<NaiveDate, f64>> = HashMap::new();
    for row in sqlx::query(
        "SELECT trim(si.code) AS sku, s.issue_date, sum(si.quantity)::float8 AS quantity \
         FROM sale_items si \
         JOIN sales s ON s.id = si.sale_id AND s.company_id = si.company_id \
         WHERE si.company_id = $1 AND si.code IS NOT NULL AND s.issue_date BETWEEN $2 AND $3 \
         AND lower(s.status) NOT IN ('cancelado','cancelada','cancelled','canceled','devolvido','refunded') \
         GROUP BY trim(si.code), s.issue_date",
    )
    .bind(company_id)
    .bind(start)
    .bind(today)
    .fetch_all(&mut *tx)
    .await?
    {
        let raw_sku: String = row.try_get("sku")?;
        let sku = if let Ok(id) = raw_sku.parse::<i32>() {
            material_to_sku.get(&id).cloned().unwrap_or(raw_sku)
        } else {
            raw_sku
        };
        let sale_date: NaiveDate = row.try_get("issue_date")?;
        let week = sale_date - Duration::days(sale_date.weekday().num_days_from_monday() as i64);
        let quantity: f64 = row.try_get("quantity")?;
        *weekly.entry(sku).or_default().entry(week).or_default() += quantity;
    }

    let complete_dates: Vec<NaiveDate> = sqlx::query_scalar(
        "SELECT h.snapshot_date FROM inventory_history h \
         WHERE h.company_id = $1 AND h.snapshot_date BETWEEN $2 AND $3 AND h.total_items_count > 0",
    )
    .bind(company_id)
    .bind(start)
    .bind(today)
    .fetch_all(&mut *tx)
    .await?;

    let mut stockout_weeks: HashMap<String, Vec<bool>> = HashMap::new();
    for item in &items {
        stockout_weeks.insert(item.sku.clone(), vec![false; 53]);
    }

    if !complete_dates.is_empty() {
        let snapshots = sqlx::query(
            "SELECT material_id, snapshot_date, quantity::float8 AS quantity, reserved::float8 AS reserved \
             FROM inventory_item_history \
             WHERE company_id = $1 AND snapshot_date BETWEEN $2 AND $3",
        )
        .bind(company_id)
        .bind(start)
        .bind(today)
        .fetch_all(&mut *tx)
        .await?;

        let mut present = HashMap::new();
        let first_week = start - Duration::days(start.weekday().num_days_from_monday() as i64);
        for row in snapshots {
            let id: i32 = row.try_get("material_id")?;
            let date: NaiveDate = row.try_get("snapshot_date")?;
            let q: f64 = row.try_get("quantity")?;
            let reserved: f64 = row.try_get("reserved")?;
            if let Some(sku) = material_to_sku.get(&id) {
                if q - reserved <= 0.0 {
                    let week = date - Duration::days(date.weekday().num_days_from_monday() as i64);
                    if let Some(v) = stockout_weeks.get_mut(sku) {
                        let n = (week - first_week).num_days() / 7;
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
                    let n = (week - first_week).num_days() / 7;
                    if (0..53).contains(&n) {
                        if let Some(v) = stockout_weeks.get_mut(&item.sku) {
                            v[n as usize] = true;
                        }
                    }
                }
            }
        }
    }

    sqlx::query(
        "UPDATE forecast_alerts SET status = 'resolved', updated_at = $2 \
         WHERE company_id = $1 AND status = 'active'",
    )
    .bind(company_id)
    .bind(now)
    .execute(&mut *tx)
    .await?;

    let mut alert_skus = Vec::<String>::new();
    let mut alert_product_names = Vec::<String>::new();
    let mut alert_types = Vec::<String>::new();
    let mut alert_severities = Vec::<String>::new();
    let mut alert_current_stocks = Vec::<f64>::new();
    let mut alert_inbound_stocks = Vec::<f64>::new();
    let mut alert_projected_demands = Vec::<f64>::new();
    let mut alert_coverages = Vec::<f64>::new();
    let mut alert_lead_times = Vec::<i32>::new();
    let mut alert_stockout_dates = Vec::<Option<NaiveDate>>::new();
    let mut alert_financial_impacts = Vec::<f64>::new();
    let mut alert_revenues = Vec::<f64>::new();
    let mut alert_margins = Vec::<Option<f64>>::new();
    let mut alert_capitals = Vec::<f64>::new();
    let mut alert_price_sources = Vec::<String>::new();
    let mut alert_confidences = Vec::<String>::new();
    let mut alert_actions = Vec::<String>::new();
    let first_week = start - Duration::days(start.weekday().num_days_from_monday() as i64);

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
                let idx = (*week - first_week).num_days() / 7;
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
        let weekly_demand = if context < 4 || history.iter().sum::<f64>() <= 0.0 {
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

        let burn = weekly_demand / 7.0;
        let coverage = if burn > 1e-4 { stock / burn } else { 999.0 };
        let stale_snapshot = item
            .synced_at
            .map(|dt| (now - dt).num_seconds() > 48 * 3600)
            .unwrap_or(true);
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

        if stock <= 0.0 && weekly_demand > 0.0 {
            let risk = default_lead_time_days as f64 * burn * sale;
            let margin = (sale > 0.0).then(|| default_lead_time_days as f64 * burn * (sale - cost).max(0.0));
            alert = Some((
                "out_of_stock",
                "critical",
                0.0,
                risk,
                margin,
                0.0,
                Some(today),
                format!(
                    "Ruptura em andamento! Demanda semanal projetada de {:.0} un. Há {:.0} un. em pedidos abertos. Validar ETA e reposição emergencial para cobrir {} dias de lead time.{}{}",
                    weekly_demand, inb, default_lead_time_days, unavailable, suffix
                ),
            ));
        } else if coverage <= default_lead_time_days as f64 && weekly_demand > 0.0 {
            let gap = (default_lead_time_days as f64 - coverage).max(0.0);
            let risk = gap * burn * sale;
            let date = today + Duration::days(coverage as i64);
            let margin = (sale > 0.0).then(|| gap * burn * (sale - cost).max(0.0));
            alert = Some((
                "imminent_stockout",
                "critical",
                coverage,
                risk,
                margin,
                0.0,
                Some(date),
                format!(
                    "Estoque esgotará em ~{} dias (data estimada: {}), antes da chegada do ciclo de importação de {} dias. Validar {:.0} un. em trânsito antes de disparar nova ordem.{}{}",
                    coverage as i64, date, default_lead_time_days, inb, unavailable, suffix
                ),
            ));
        } else if coverage <= default_lead_time_days as f64 + 14.0 && weekly_demand > 0.0 {
            let risk = weekly_demand * sale;
            let date = today + Duration::days(coverage as i64);
            let margin = (sale > 0.0).then(|| weekly_demand * (sale - cost).max(0.0));
            alert = Some((
                "reorder_approaching",
                "warning",
                coverage,
                risk,
                margin,
                0.0,
                Some(date),
                format!(
                    "Ponto de Pedido se aproximando ({} dias de estoque restante). Planejar consolidação no próximo contêiner.{}{}",
                    coverage as i64, unavailable, suffix
                ),
            ));
        } else if coverage > 180.0 && stock > 20.0 && burn > 0.0 {
            let capital = (stock - 90.0 * burn).max(0.0) * cost;
            if capital >= 2000.0 {
                alert = Some((
                    "overstock_excess",
                    "warning",
                    coverage,
                    0.0,
                    None,
                    capital,
                    None,
                    format!(
                        "Excesso de estoque com cobertura de {} dias (> 6 meses). Pausar compras futuras. Avaliar campanhas de aceleração para liberar R$ {:.2} de capital.{}",
                        coverage as i64, capital, suffix
                    ),
                ));
            }
        } else if stock > 0.0 && weekly_demand == 0.0 {
            let capital = stock * cost;
            if capital >= 500.0 {
                alert = Some((
                    "dead_stock",
                    "info",
                    999.0,
                    0.0,
                    None,
                    capital,
                    None,
                    format!(
                        "Estoque inativo com {:.0} unidades sem vendas nos últimos 12 meses. R$ {:.2} parados em armazém. Avaliar liquidação ou devolução.{}",
                        stock, capital, suffix
                    ),
                ));
            }
        }

        if let Some((kind, severity, days, revenue, margin, capital, date, action)) = alert {
            let financial = if kind == "overstock_excess" || kind == "dead_stock" {
                capital
            } else {
                revenue
            };
            let current_stock_val = if kind == "out_of_stock" { 0.0 } else { stock };
            alert_skus.push(sku.to_owned());
            alert_product_names.push(item.name.clone());
            alert_types.push(kind.to_owned());
            alert_severities.push(severity.to_owned());
            alert_current_stocks.push(current_stock_val);
            alert_inbound_stocks.push(inb);
            alert_projected_demands.push(weekly_demand);
            alert_coverages.push(days);
            alert_lead_times.push(default_lead_time_days);
            alert_stockout_dates.push(date);
            alert_financial_impacts.push(financial);
            alert_revenues.push(revenue);
            alert_margins.push(margin);
            alert_capitals.push(capital);
            let price_source = if sale > 0.0 {
                "observed_sale_item_weighted_365d"
            } else {
                "unavailable"
            };
            alert_price_sources.push(price_source.to_owned());
            alert_confidences.push(confidence.to_owned());
            alert_actions.push(action);
        }
    }

    let alerts_inserted = alert_skus.len();
    if alerts_inserted > 0 {
        sqlx::query(
            "INSERT INTO forecast_alerts \
             (company_id, sku, product_name, alert_type, severity, current_stock, inbound_stock, \
              projected_weekly_demand, coverage_days, lead_time_days, stockout_date, financial_impact, \
              revenue_at_risk, margin_at_risk, capital_at_risk, price_source, data_confidence, \
              suggested_action, status, created_at, updated_at) \
             SELECT $1, u.sku, u.product_name, u.alert_type, u.severity, u.current_stock, u.inbound_stock, \
                    u.projected_weekly_demand, u.coverage_days, u.lead_time_days, u.stockout_date, u.financial_impact, \
                    u.revenue_at_risk, u.margin_at_risk, u.capital_at_risk, u.price_source, u.data_confidence, \
                    u.suggested_action, 'active', $2::timestamp, $2::timestamp \
             FROM UNNEST($3::text[],$4::text[],$5::text[],$6::text[],$7::float8[],$8::float8[],$9::float8[], \
                         $10::float8[],$11::int4[],$12::date[],$13::float8[],$14::float8[],$15::float8[], \
                         $16::float8[],$17::text[],$18::text[],$19::text[]) \
             AS u(sku,product_name,alert_type,severity,current_stock,inbound_stock,projected_weekly_demand, \
                  coverage_days,lead_time_days,stockout_date,financial_impact,revenue_at_risk,margin_at_risk, \
                  capital_at_risk,price_source,data_confidence,suggested_action)",
        )
        .bind(company_id)
        .bind(now)
        .bind(&alert_skus)
        .bind(&alert_product_names)
        .bind(&alert_types)
        .bind(&alert_severities)
        .bind(&alert_current_stocks)
        .bind(&alert_inbound_stocks)
        .bind(&alert_projected_demands)
        .bind(&alert_coverages)
        .bind(&alert_lead_times)
        .bind(&alert_stockout_dates)
        .bind(&alert_financial_impacts)
        .bind(&alert_revenues)
        .bind(&alert_margins)
        .bind(&alert_capitals)
        .bind(&alert_price_sources)
        .bind(&alert_confidences)
        .bind(&alert_actions)
        .execute(&mut *tx)
        .await?;
    }

    tx.commit().await?;
    Ok(alerts_inserted)
}

async fn trigger_shadow_accuracy_audit(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(query): Query<ShadowAuditQuery>,
) -> Result<Json<Value>, Response> {
    let lookback_days =
        parse_bounded_int(query.lookback_days.as_deref(), "lookback_days", 90, 7, 365)? as i32;
    authorize(&headers)?;

    let pool = state.db.clone();
    tokio::spawn(async move {
        let companies = match active_companies(&pool).await {
            Ok(companies) => companies,
            Err(error) => {
                tracing::error!(%error, "shadow_accuracy_audit_all_companies_fatal_error");
                return;
            }
        };

        for (company_id, slug) in companies {
            match audit_shadow_accuracy_company(&pool, company_id, lookback_days).await {
                Ok(evaluated) => tracing::info!(
                    company_id,
                    company_slug = %slug,
                    points_evaluated = evaluated,
                    "shadow_accuracy_audit_company_completed"
                ),
                Err(error) => tracing::error!(
                    company_id,
                    company_slug = %slug,
                    %error,
                    "shadow_accuracy_audit_company_error"
                ),
            }
        }
    });

    Ok(Json(json!({
        "status": "accepted",
        "message": "Auditoria de acuracia e drift de forecasting iniciada em background para todas as empresas.",
    })))
}

struct ShadowPoint {
    id: i32,
    sku: String,
    start: NaiveDate,
    forecast: f64,
    p10: Option<f64>,
    p90: Option<f64>,
    actual: Option<f64>,
    duration: i64,
}

fn frequency_days(frequency: Option<&str>) -> i64 {
    let f = frequency.unwrap_or("W").trim().to_ascii_uppercase();
    if f.starts_with('W') {
        7
    } else if f.starts_with('M') {
        30
    } else if f.starts_with('D') {
        1
    } else {
        7
    }
}

async fn audit_shadow_accuracy_company(
    pool: &PgPool,
    company_id: i64,
    lookback_days: i32,
) -> Result<usize, sqlx::Error> {
    let mut tx = pool.begin().await?;
    sqlx::query("SELECT pg_advisory_xact_lock($1)")
        .bind(company_id)
        .execute(&mut *tx)
        .await?;

    let now = Utc::now();
    let today = now.date_naive();
    let earliest = today - Duration::days(i64::from(lookback_days));
    let rows = sqlx::query(
        "SELECT p.id, p.series_id, p.period_date, \
         p.point_forecast::float8 AS point_forecast, p.p10::float8 AS p10, p.p90::float8 AS p90, \
         p.actual_value::float8 AS actual_value, r.frequency \
         FROM forecast_points p \
         JOIN forecast_runs r ON r.id = p.run_id \
         WHERE p.company_id = $1 AND r.company_id = $1 AND p.period_date >= $2 \
         ORDER BY p.period_date ASC",
    )
    .bind(company_id)
    .bind(earliest)
    .fetch_all(&mut *tx)
    .await?;

    let mut completed = Vec::new();
    let mut target_skus = Vec::new();
    let mut min_start: Option<NaiveDate> = None;
    let mut max_end: Option<NaiveDate> = None;

    for row in rows {
        let start: NaiveDate = row.try_get("period_date")?;
        let duration = frequency_days(row.try_get::<Option<String>, _>("frequency")?.as_deref());
        let end = start + Duration::days(duration - 1);
        if end <= today {
            let sku: String = row.try_get("series_id")?;
            let sku = sku.trim().to_owned();
            target_skus.push(sku.clone());
            min_start = Some(min_start.map_or(start, |v| v.min(start)));
            max_end = Some(max_end.map_or(end, |v| v.max(end)));
            completed.push(ShadowPoint {
                id: row.try_get("id")?,
                sku,
                start,
                forecast: row.try_get("point_forecast")?,
                p10: row.try_get("p10")?,
                p90: row.try_get("p90")?,
                actual: row.try_get("actual_value")?,
                duration,
            });
        }
    }

    if completed.is_empty() {
        tx.commit().await?;
        return Ok(0);
    }

    if completed.iter().any(|p| p.actual.is_none()) {
        if let (Some(start), Some(end)) = (min_start, max_end) {
            let sales = sqlx::query(
                "SELECT trim(si.code) AS sku, s.issue_date, COALESCE(sum(si.quantity), 0)::float8 AS quantity \
                 FROM sale_items si \
                 JOIN sales s ON s.id = si.sale_id AND s.company_id = si.company_id \
                 WHERE s.company_id = $1 AND trim(si.code) = ANY($2) \
                 AND s.issue_date >= $3 AND s.issue_date <= $4 \
                 AND lower(s.status) NOT IN ('cancelado','cancelled','devolvido','refunded') \
                 GROUP BY trim(si.code), s.issue_date",
            )
            .bind(company_id)
            .bind(&target_skus)
            .bind(start)
            .bind(end)
            .fetch_all(&mut *tx)
            .await?;

            let mut by_day: HashMap<(String, NaiveDate), f64> = HashMap::new();
            for row in sales {
                by_day.insert(
                    (row.try_get("sku")?, row.try_get("issue_date")?),
                    row.try_get("quantity")?,
                );
            }
            let mut point_updates: Vec<(i32, f64)> = Vec::new();
            for point in completed.iter_mut().filter(|p| p.actual.is_none()) {
                let actual = (0..point.duration)
                    .map(|d| {
                        by_day
                            .get(&(point.sku.clone(), point.start + Duration::days(d)))
                            .copied()
                            .unwrap_or(0.0)
                    })
                    .sum::<f64>();
                point_updates.push((point.id, actual));
                point.actual = Some(actual);
            }
            if !point_updates.is_empty() {
                let point_ids: Vec<i32> = point_updates.iter().map(|(id, _)| *id).collect();
                let actual_values: Vec<f64> =
                    point_updates.iter().map(|(_, actual)| *actual).collect();
                sqlx::query(
                    "UPDATE forecast_points p SET actual_value = u.actual_value \
                     FROM UNNEST($2::int4[], $3::float8[]) AS u(id, actual_value) \
                     WHERE p.id = u.id AND p.company_id = $1 AND p.actual_value IS NULL",
                )
                .bind(company_id)
                .bind(&point_ids)
                .bind(&actual_values)
                .execute(&mut *tx)
                .await?;
            }
        }
    }

    let total_forecast: f64 = completed.iter().map(|p| p.forecast).sum();
    let total_actual: f64 = completed.iter().map(|p| p.actual.unwrap_or(0.0)).sum();
    let absolute_error_sum: f64 = completed
        .iter()
        .map(|p| (p.actual.unwrap_or(0.0) - p.forecast).abs())
        .sum();
    let wape = if total_actual > 0.0 {
        absolute_error_sum / total_actual
    } else {
        0.0
    };
    let bias = if total_actual > 0.0 {
        (total_forecast - total_actual) / total_actual
    } else {
        0.0
    };

    let bounded: Vec<&ShadowPoint> = completed
        .iter()
        .filter(|p| p.p10.is_some() && p.p90.is_some())
        .collect();
    let coverage = if bounded.is_empty() {
        None
    } else {
        Some(
            bounded
                .iter()
                .filter(|p| {
                    p.p10.unwrap() <= p.actual.unwrap_or(0.0)
                        && p.actual.unwrap_or(0.0) <= p.p90.unwrap()
                })
                .count() as f64
                / bounded.len() as f64,
        )
    };

    let mut groups: BTreeMap<String, Vec<&ShadowPoint>> = BTreeMap::new();
    for point in &completed {
        groups.entry(point.sku.clone()).or_default().push(point);
    }
    let mut drift_skus = Vec::new();
    for (sku, points) in groups {
        let actual: f64 = points.iter().map(|p| p.actual.unwrap_or(0.0)).sum();
        let forecast: f64 = points.iter().map(|p| p.forecast).sum();
        let sku_bias = if actual > 0.0 {
            (forecast - actual) / actual
        } else {
            0.0
        };
        if points.len() >= 2 && sku_bias > 0.25 {
            drift_skus.push(format!("{sku} (+{:.0}%)", sku_bias * 100.0));
        } else if points.len() >= 2 && sku_bias < -0.25 {
            drift_skus.push(format!("{sku} ({:.0}%)", sku_bias * 100.0));
        }
    }

    let drift = bias.abs() > 0.20 || !drift_skus.is_empty();
    if drift {
        let severity = if bias.abs() > 0.20 {
            if bias.abs() > 0.35 {
                "critical"
            } else {
                "warning"
            }
        } else {
            "warning"
        };
        let coverage_text = coverage
            .map(|v| format!(" Cobertura P10-P90: {:.1}%.", v * 100.0))
            .unwrap_or_default();
        let summary = if bias.abs() > 0.20 {
            let direction = if bias > 0.0 {
                "superestimação (risco de excesso)"
            } else {
                "subestimação (risco de ruptura)"
            };
            format!(
                "Drift global detectado: viés realizado de {:+.1}% ({direction}). WAPE realizado: {:.1}%.{coverage_text}",
                bias * 100.0,
                wape * 100.0
            )
        } else {
            format!(
                "Drift focalizado em {} SKU(s): {}. Viés global estabilizado em {:+.1}%.{coverage_text}",
                drift_skus.len(),
                drift_skus.iter().take(5).cloned().collect::<Vec<_>>().join(", "),
                bias * 100.0
            )
        };
        let suggested = format!(
            "{summary} Recomendado calibrar os modelos do motor adaptativo e auditar desrepressão causal antes de aprovar novas ordens automáticas."
        );
        let financial_impact = (total_forecast - total_actual).abs();
        let existing = sqlx::query(
            "SELECT id FROM forecast_alerts \
             WHERE company_id = $1 AND alert_type = 'forecast_drift' AND status = 'active' \
             ORDER BY id LIMIT 1 FOR UPDATE",
        )
        .bind(company_id)
        .fetch_optional(&mut *tx)
        .await?;
        if let Some(row) = existing {
            let id: i32 = row.try_get("id")?;
            sqlx::query(
                "UPDATE forecast_alerts \
                 SET severity = $2, financial_impact = $3, revenue_at_risk = $3, \
                     suggested_action = $4, data_confidence = 'high', updated_at = $5 \
                 WHERE id = $1",
            )
            .bind(id)
            .bind(severity)
            .bind(financial_impact)
            .bind(suggested)
            .bind(now.naive_utc())
            .execute(&mut *tx)
            .await?;
        } else {
            sqlx::query(
                "INSERT INTO forecast_alerts \
                 (company_id, sku, product_name, alert_type, severity, current_stock, inbound_stock, \
                  projected_weekly_demand, coverage_days, lead_time_days, financial_impact, \
                  revenue_at_risk, capital_at_risk, data_confidence, suggested_action, status, \
                  created_at, updated_at) \
                 VALUES ($1, 'PORTFOLIO_DRIFT', 'Portfólio Global de Forecasting (Shadow Mode)', \
                         'forecast_drift', $2, 0, 0, $3, 0, 0, $4, $4, 0, 'high', $5, 'active', $6, $6)",
            )
            .bind(company_id)
            .bind(severity)
            .bind(total_forecast)
            .bind(financial_impact)
            .bind(suggested)
            .bind(now.naive_utc())
            .execute(&mut *tx)
            .await?;
        }
    }

    tx.commit().await?;
    Ok(completed.len())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resync_start_date_moves_to_first_of_month() {
        let end = NaiveDate::from_ymd_opt(2026, 12, 7).unwrap();
        assert_eq!(
            compute_resync_start_date(end, 2),
            NaiveDate::from_ymd_opt(2026, 10, 1).unwrap()
        );
        let feb = NaiveDate::from_ymd_opt(2026, 2, 15).unwrap();
        assert_eq!(
            compute_resync_start_date(feb, 2),
            NaiveDate::from_ymd_opt(2025, 12, 1).unwrap()
        );
    }

    #[test]
    fn parse_bounded_int_enforces_defaults_and_bounds() {
        assert_eq!(parse_bounded_int(None, "limit", 20, 1, 100).unwrap(), 20);
        assert_eq!(parse_bounded_int(Some("5"), "limit", 20, 1, 100).unwrap(), 5);
        assert!(parse_bounded_int(Some("0"), "limit", 20, 1, 100).is_err());
        assert!(parse_bounded_int(Some("101"), "limit", 20, 1, 100).is_err());
        assert!(parse_bounded_int(Some("abc"), "limit", 20, 1, 100).is_err());
    }

    #[test]
    fn naive_iso_matches_orjson_microsecond_formatting() {
        let exact = NaiveDate::from_ymd_opt(2026, 12, 7)
            .unwrap()
            .and_hms_opt(15, 0, 0)
            .unwrap();
        assert_eq!(format_naive_iso(exact), "2026-12-07T15:00:00");
        assert_eq!(format_naive_utc_iso_z(exact), "2026-12-07T15:00:00Z");

        let with_micros = NaiveDate::from_ymd_opt(2026, 12, 7)
            .unwrap()
            .and_hms_micro_opt(15, 0, 0, 120_000)
            .unwrap();
        assert_eq!(format_naive_iso(with_micros), "2026-12-07T15:00:00.120000");
        assert_eq!(
            format_naive_utc_iso_z(with_micros),
            "2026-12-07T15:00:00.120000Z"
        );
    }
}
