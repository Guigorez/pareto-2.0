//! Tenant-scoped, transactional sales and item persistence.
use super::source::{SaleItem, SaleRecord, SalesSource};
use chrono::{NaiveDate, Utc};
use serde_json::json;
use sqlx::{PgPool, Row};
use std::{
    collections::{BTreeMap, HashMap, HashSet},
    sync::{Mutex, OnceLock},
};

#[derive(Clone, Copy, Debug)]
pub(super) struct SalesSourceError(pub(super) &'static str);

pub(super) async fn enqueue(
    pool: &PgPool,
    company_id: i64,
    start: NaiveDate,
    end: NaiveDate,
    include_cancellations: bool,
) -> Result<(String, bool), sqlx::Error> {
    enqueue_job(pool, company_id, start, end, include_cancellations, "sales_sync", None).await
}

pub(super) async fn enqueue_reconciliation(
    pool: &PgPool,
    company_id: i64,
    start: NaiveDate,
    end: NaiveDate,
    lookback_days: i64,
) -> Result<(String, bool), sqlx::Error> {
    enqueue_job(pool, company_id, start, end, true, "sales_reconciliation", Some(lookback_days)).await
}

async fn enqueue_job(
    pool: &PgPool,
    company_id: i64,
    start: NaiveDate,
    end: NaiveDate,
    include_cancellations: bool,
    job_type: &str,
    lookback_days: Option<i64>,
) -> Result<(String, bool), sqlx::Error> {
    let mut bytes = [0u8; 16];
    getrandom::getrandom(&mut bytes)
        .map_err(|_| sqlx::Error::Protocol("job id generation failed".into()))?;
    let job_id = bytes
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect::<String>();
    let params = match lookback_days {
        Some(days) => json!({
            "start_date":start.to_string(),
            "end_date":end.to_string(),
            "lookback_days":days,
            "include_cancellations":include_cancellations,
        }),
        None => json!({
            "start_date":start.to_string(),
            "end_date":end.to_string(),
            "include_cancellations":include_cancellations,
        }),
    }
    .to_string();
    let mut tx = pool.begin().await?;
    // Serialize queue decisions across API processes for this tenant.
    sqlx::query("SELECT pg_advisory_xact_lock($1)")
        .bind(company_id)
        .execute(&mut *tx)
        .await?;
    if let Some(existing) = sqlx::query_scalar::<_, String>("SELECT id FROM system_jobs WHERE company_id=$1 AND job_type=$2 AND status IN ('queued','running') ORDER BY created_at DESC LIMIT 1")
        .bind(company_id).bind(job_type).fetch_optional(&mut *tx).await? {
        tx.commit().await?;
        return Ok((existing, false));
    }
    sqlx::query("INSERT INTO system_jobs(id,company_id,job_type,status,progress,params,created_at) VALUES($1,$2,$3,'queued',0,$4,CURRENT_TIMESTAMP)")
        .bind(&job_id).bind(company_id).bind(job_type).bind(params).execute(&mut *tx).await?;
    tx.commit().await?;
    Ok((job_id, true))
}

pub(super) async fn run_worker(
    pool: &PgPool,
    company_id: i64,
    job_id: &str,
    start: NaiveDate,
    end: NaiveDate,
    include_cancellations: bool,
    source: &dyn SalesSource,
) {
    run_worker_for_type(pool, company_id, job_id, start, end, include_cancellations, source, "sales_sync").await;
}

pub(super) async fn run_reconciliation_worker(
    pool: &PgPool,
    company_id: i64,
    job_id: &str,
    start: NaiveDate,
    end: NaiveDate,
    source: &dyn SalesSource,
) {
    run_worker_for_type(pool, company_id, job_id, start, end, true, source, "sales_reconciliation").await;
}

async fn run_worker_for_type(
    pool: &PgPool,
    company_id: i64,
    job_id: &str,
    start: NaiveDate,
    end: NaiveDate,
    include_cancellations: bool,
    source: &dyn SalesSource,
    job_type: &str,
) {
    if let Err(error) = mark_running(pool, company_id, job_id, job_type).await {
        tracing::error!(company_id, job_id, error = %error, "sales sync job could not start");
        return;
    }
    let result = match source.sales(start, end, include_cancellations).await {
        Ok(rows) => persist_sales(pool, company_id, job_id, rows, start, end).await,
        Err(error) => Err(error.0),
    };
    if let Err(message) = result {
        let _ = mark_failed_for_type(pool, company_id, job_id, message, job_type).await;
        tracing::error!(company_id, job_id, error = message, "sales sync job failed");
    }
}

async fn mark_running(pool: &PgPool, company_id: i64, job_id: &str, job_type: &str) -> Result<(), sqlx::Error> {
    let result = sqlx::query("UPDATE system_jobs SET status='running',progress=1,started_at=CURRENT_TIMESTAMP WHERE id=$1 AND company_id=$2 AND job_type=$3 AND status='queued'")
        .bind(job_id).bind(company_id).bind(job_type).execute(pool).await?;
    if result.rows_affected() != 1 {
        return Err(sqlx::Error::Protocol(
            "queued sales job was not found".into(),
        ));
    }
    Ok(())
}

pub(super) async fn mark_failed(
    pool: &PgPool,
    company_id: i64,
    job_id: &str,
    message: &str,
) -> Result<(), sqlx::Error> {
    mark_failed_for_type(pool, company_id, job_id, message, "sales_sync").await
}

pub(super) async fn mark_reconciliation_failed(
    pool: &PgPool,
    company_id: i64,
    job_id: &str,
    message: &str,
) -> Result<(), sqlx::Error> {
    mark_failed_for_type(pool, company_id, job_id, message, "sales_reconciliation").await
}

async fn mark_failed_for_type(
    pool: &PgPool,
    company_id: i64,
    job_id: &str,
    message: &str,
    job_type: &str,
) -> Result<(), sqlx::Error> {
    sqlx::query("UPDATE system_jobs SET status='failed',error_message=$4,completed_at=CURRENT_TIMESTAMP WHERE id=$1 AND company_id=$2 AND job_type=$3 AND status IN ('queued','running')")
        .bind(job_id).bind(company_id).bind(job_type).bind(message).execute(pool).await?;
    Ok(())
}

async fn persist_sales(
    pool: &PgPool,
    company_id: i64,
    job_id: &str,
    rows: Vec<SaleRecord>,
    start: NaiveDate,
    end: NaiveDate,
) -> Result<(), &'static str> {
    // Python's frame keeps the last row when an ERP order is repeated in one result.
    let rows: Vec<SaleRecord> = {
        let mut unique = BTreeMap::new();
        for row in rows {
            unique.insert(row.erp_order_id, row);
        }
        unique.into_values().collect()
    };
    for sale in &rows {
        validate_sale(sale)?;
    }

    let had_sales = !rows.is_empty();

    let mut tx = pool.begin().await.map_err(|_| "local transaction failed")?;
    let mut user_costs = HashMap::<String, f64>::new();
    let profiles = sqlx::query("SELECT product_sku,cost_price::float8 AS cost_price FROM product_profiles WHERE company_id=$1 AND cost_price IS NOT NULL")
        .bind(company_id).fetch_all(&mut *tx).await.map_err(|_| "profile read failed")?;
    for row in profiles {
        if let (Some(sku), Some(cost)) = (
            row.try_get::<Option<String>, _>("product_sku")
                .map_err(|_| "profile row invalid")?,
            row.try_get::<Option<f64>, _>("cost_price")
                .map_err(|_| "profile row invalid")?,
        ) {
            user_costs.insert(sku.trim().to_string(), cost);
        }
    }
    let inventory = sqlx::query("SELECT material_id::text AS material_id,sku,cost_price::float8 AS cost_price FROM inventory WHERE company_id=$1")
        .bind(company_id).fetch_all(&mut *tx).await.map_err(|_| "inventory cost read failed")?;
    let mut item_skus = HashMap::<String, String>::new();
    let mut inventory_costs = HashMap::<String, f64>::new();
    for row in inventory {
        let material_id = row
            .try_get::<Option<String>, _>("material_id")
            .map_err(|_| "inventory row invalid")?
            .unwrap_or_default()
            .trim()
            .to_string();
        let sku = row
            .try_get::<Option<String>, _>("sku")
            .map_err(|_| "inventory row invalid")?
            .unwrap_or_default()
            .trim()
            .to_string();
        let cost = row
            .try_get::<Option<f64>, _>("cost_price")
            .map_err(|_| "inventory row invalid")?
            .unwrap_or(0.0);
        if !material_id.is_empty() && !sku.is_empty() {
            item_skus.insert(material_id.clone(), sku.clone());
        }
        if cost > 0.0 {
            if !material_id.is_empty() {
                inventory_costs.insert(material_id, cost);
            }
            if !sku.is_empty() {
                inventory_costs.insert(sku, cost);
            }
        }
    }

    let now = Utc::now().naive_utc();
    let mut processed_sales = Vec::with_capacity(rows.len());
    let mut item_count = 0_i64;
    for sale in &rows {
        let processed = process_items(&sale.items, &user_costs, &item_skus, &inventory_costs)?;
        let cost = if processed.is_empty() {
            sale.total_cost
        } else {
            processed.iter().map(|item| item.cost * item.quantity).sum()
        };
        item_count += processed.len() as i64;
        processed_sales.push((sale, cost, processed));
    }
    if !rows.is_empty() {
        let mut erp_order_ids = Vec::with_capacity(rows.len());
        let mut issue_dates = Vec::with_capacity(rows.len());
        let mut order_hours = Vec::with_capacity(rows.len());
        let mut channels = Vec::with_capacity(rows.len());
        let mut statuses = Vec::with_capacity(rows.len());
        let mut total_values = Vec::with_capacity(rows.len());
        let mut total_costs = Vec::with_capacity(rows.len());
        let mut items_counts = Vec::with_capacity(rows.len());
        let mut ufs = Vec::with_capacity(rows.len());
        let mut cities = Vec::with_capacity(rows.len());
        let mut genders = Vec::with_capacity(rows.len());
        let mut freight_values = Vec::with_capacity(rows.len());
        let mut real_freights = Vec::with_capacity(rows.len());
        let mut difal_amounts = Vec::with_capacity(rows.len());
        let mut marketplace_order_ids = Vec::with_capacity(rows.len());
        for (sale, cost, _) in &processed_sales {
            erp_order_ids.push(sale.erp_order_id);
            issue_dates.push(sale.issue_date);
            order_hours.push(sale.order_hour);
            channels.push(sale.channel.clone());
            statuses.push(sale.status.clone());
            total_values.push(sale.total_value);
            total_costs.push(*cost);
            items_counts.push(sale.items_count);
            ufs.push(sale.uf.clone());
            cities.push(sale.city.clone());
            genders.push(sale.gender.clone());
            freight_values.push(sale.freight_value);
            real_freights.push(sale.real_freight);
            difal_amounts.push(sale.difal_amount);
            marketplace_order_ids.push(sale.marketplace_order_id.clone());
        }
        let stored = sqlx::query(
            "WITH upserted AS ( \
             INSERT INTO sales(company_id,erp_order_id,issue_date,order_hour,channel,status,total_value,total_cost,items_count,items,uf,city,gender,freight_value,real_freight,difal_amount,marketplace_order_id,synced_at) \
             SELECT $1,u.erp_order_id,u.issue_date,u.order_hour,u.channel,u.status,u.total_value,u.total_cost,u.items_count,'[]',u.uf,u.city,u.gender,u.freight_value,u.real_freight,u.difal_amount,u.marketplace_order_id,$17::timestamp \
             FROM UNNEST($2::bigint[],$3::date[],$4::int4[],$5::text[],$6::text[],$7::float8[],$8::float8[],$9::int4[],$10::text[],$11::text[],$12::text[],$13::float8[],$14::float8[],$15::float8[],$16::text[]) \
             AS u(erp_order_id,issue_date,order_hour,channel,status,total_value,total_cost,items_count,uf,city,gender,freight_value,real_freight,difal_amount,marketplace_order_id) \
             ON CONFLICT(company_id,erp_order_id) DO UPDATE SET issue_date=EXCLUDED.issue_date,order_hour=EXCLUDED.order_hour,total_value=EXCLUDED.total_value,total_cost=EXCLUDED.total_cost,status=EXCLUDED.status,channel=EXCLUDED.channel,items_count=EXCLUDED.items_count,items=EXCLUDED.items,uf=EXCLUDED.uf,city=EXCLUDED.city,gender=EXCLUDED.gender,freight_value=EXCLUDED.freight_value,real_freight=CASE WHEN sales.consolidated_at IS NOT NULL THEN sales.real_freight ELSE COALESCE(EXCLUDED.real_freight,sales.real_freight) END,difal_amount=EXCLUDED.difal_amount,marketplace_order_id=COALESCE(EXCLUDED.marketplace_order_id,sales.marketplace_order_id),synced_at=EXCLUDED.synced_at \
             WHERE sales.issue_date IS DISTINCT FROM EXCLUDED.issue_date \
                OR sales.order_hour IS DISTINCT FROM EXCLUDED.order_hour \
                OR sales.total_value IS DISTINCT FROM EXCLUDED.total_value \
                OR sales.total_cost IS DISTINCT FROM EXCLUDED.total_cost \
                OR sales.status IS DISTINCT FROM EXCLUDED.status \
                OR sales.channel IS DISTINCT FROM EXCLUDED.channel \
                OR sales.items_count IS DISTINCT FROM EXCLUDED.items_count \
                OR sales.items IS DISTINCT FROM EXCLUDED.items \
                OR sales.uf IS DISTINCT FROM EXCLUDED.uf \
                OR sales.city IS DISTINCT FROM EXCLUDED.city \
                OR sales.gender IS DISTINCT FROM EXCLUDED.gender \
                OR sales.freight_value IS DISTINCT FROM EXCLUDED.freight_value \
                OR sales.real_freight IS DISTINCT FROM (CASE WHEN sales.consolidated_at IS NOT NULL THEN sales.real_freight ELSE COALESCE(EXCLUDED.real_freight,sales.real_freight) END) \
                OR sales.difal_amount IS DISTINCT FROM EXCLUDED.difal_amount \
                OR sales.marketplace_order_id IS DISTINCT FROM COALESCE(EXCLUDED.marketplace_order_id,sales.marketplace_order_id) \
             RETURNING id,erp_order_id::bigint AS erp_order_id \
             ) \
             SELECT id,erp_order_id FROM upserted \
             UNION \
             SELECT id,erp_order_id::bigint AS erp_order_id FROM sales WHERE company_id=$1 AND erp_order_id=ANY($2::bigint[])",
        )
        .bind(company_id)
        .bind(&erp_order_ids)
        .bind(&issue_dates)
        .bind(&order_hours)
        .bind(&channels)
        .bind(&statuses)
        .bind(&total_values)
        .bind(&total_costs)
        .bind(&items_counts)
        .bind(&ufs)
        .bind(&cities)
        .bind(&genders)
        .bind(&freight_values)
        .bind(&real_freights)
        .bind(&difal_amounts)
        .bind(&marketplace_order_ids)
        .bind(now)
        .fetch_all(&mut *tx)
        .await
        .map_err(|err| {
            tracing::error!(company_id, job_id, error = %err, "sale upsert SQL failed");
            "sale upsert failed"
        })?;
        let mut sale_ids = HashMap::<i64, i32>::with_capacity(stored.len());
        for row in stored {
            let sale_id: i32 = row.try_get("id").map_err(|err| {
                tracing::error!(company_id, job_id, error = %err, "sale id decode failed");
                "sale upsert failed"
            })?;
            let erp_order_id: i64 = row
                .try_get("erp_order_id")
                .map_err(|err| {
                    tracing::error!(company_id, job_id, error = %err, "sale erp_order_id decode failed");
                    "sale upsert failed"
                })?;
            sale_ids.insert(erp_order_id, sale_id);
        }
        let mut target_sale_ids = Vec::new();
        let mut item_sale_ids = Vec::with_capacity(item_count as usize);
        let mut item_codes = Vec::with_capacity(item_count as usize);
        let mut item_names = Vec::with_capacity(item_count as usize);
        let mut item_quantities = Vec::with_capacity(item_count as usize);
        let mut item_prices = Vec::with_capacity(item_count as usize);
        let mut item_costs = Vec::with_capacity(item_count as usize);
        for (sale, _, processed) in &processed_sales {
            if processed.is_empty() {
                continue;
            }
            let sale_id = *sale_ids
                .get(&sale.erp_order_id)
                .ok_or("sale upsert failed")?;
            target_sale_ids.push(sale_id);
            for item in processed {
                item_sale_ids.push(sale_id);
                item_codes.push(item.code.clone());
                item_names.push(item.name.clone());
                item_quantities.push(item.quantity);
                item_prices.push(item.price);
                item_costs.push(item.cost);
            }
        }
        if !item_sale_ids.is_empty() {
            upsert_items(
                &mut tx,
                company_id,
                &target_sale_ids,
                &item_sale_ids,
                &item_codes,
                &item_names,
                &item_quantities,
                &item_prices,
                &item_costs,
            )
            .await?;
        }
    }
    if had_sales {
        rebuild_daily_summary(&mut tx, company_id, start, end).await?;
    }
    let result =
        json!({"status":"completed","sales_upserted":rows.len(),"items_upserted":item_count})
            .to_string();
    sqlx::query("UPDATE system_jobs SET status='completed',progress=100,result=$3,completed_at=CURRENT_TIMESTAMP WHERE id=$1 AND company_id=$2 AND status='running'")
        .bind(job_id).bind(company_id).bind(result).execute(&mut *tx).await.map_err(|_| "job completion update failed")?;
    tx.commit()
        .await
        .map_err(|_| "local transaction commit failed")?;
    Ok(())
}

async fn rebuild_daily_summary(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    company_id: i64,
    start: NaiveDate,
    end: NaiveDate,
) -> Result<(), &'static str> {
    let table_exists: bool = sqlx::query_scalar("SELECT to_regclass('daily_summary') IS NOT NULL")
        .fetch_one(&mut **tx)
        .await
        .map_err(|_| "daily summary availability check failed")?;
    if !table_exists {
        return Ok(());
    }
    sqlx::query("DELETE FROM daily_summary WHERE company_id=$1 AND summary_date BETWEEN $2 AND $3")
        .bind(company_id)
        .bind(start)
        .bind(end)
        .execute(&mut **tx)
        .await
        .map_err(|_| "daily summary cleanup failed")?;
    sqlx::query(r#"
        INSERT INTO daily_summary
            (company_id,summary_date,total_revenue,total_orders,total_items,total_cmv,total_difal,
             avg_ticket,channel_breakdown,synced_at)
        SELECT $1, issue_date, SUM(total_value), COUNT(*)::int,
               SUM(COALESCE(items_count,0))::int, SUM(COALESCE(total_cost,0)),
               SUM(COALESCE(difal_amount,0)),
               CASE WHEN COUNT(*) > 0 THEN SUM(total_value) / COUNT(*) ELSE 0 END,
               COALESCE(jsonb_object_agg(channel, jsonb_build_object('revenue',channel_revenue,'volume',channel_volume))::text,'{}'),
               now()
        FROM (
            SELECT issue_date,
                   BTRIM(COALESCE(channel,'Outros')) AS channel,
                   total_value,items_count,total_cost,difal_amount,
                   SUM(total_value) OVER (PARTITION BY issue_date,BTRIM(COALESCE(channel,'Outros'))) AS channel_revenue,
                   COUNT(*) OVER (PARTITION BY issue_date,BTRIM(COALESCE(channel,'Outros'))) AS channel_volume
            FROM sales
            WHERE company_id=$1 AND issue_date BETWEEN $2 AND $3
              AND UPPER(TRIM(COALESCE(status,''))) NOT IN ('NOTFOUND','TO_CONFIRM')
              AND UPPER(TRIM(COALESCE(status,''))) NOT LIKE '%CANCEL%'
              AND UPPER(TRIM(COALESCE(status,''))) NOT LIKE '%REFUND%'
              AND UPPER(TRIM(COALESCE(status,''))) NOT LIKE '%REEMBOLS%'
              AND UPPER(TRIM(COALESCE(status,''))) NOT LIKE '%RETURN%'
              AND UPPER(TRIM(COALESCE(status,''))) NOT LIKE '%DEVOLV%'
              AND UPPER(TRIM(COALESCE(status,''))) NOT LIKE '%ESTORN%'
        ) eligible
        GROUP BY issue_date
        ON CONFLICT(company_id,summary_date) DO UPDATE SET
            total_revenue=EXCLUDED.total_revenue,total_orders=EXCLUDED.total_orders,
            total_items=EXCLUDED.total_items,total_cmv=EXCLUDED.total_cmv,
            total_difal=EXCLUDED.total_difal,avg_ticket=EXCLUDED.avg_ticket,
            channel_breakdown=EXCLUDED.channel_breakdown,synced_at=EXCLUDED.synced_at
    "#)
        .bind(company_id)
        .bind(start)
        .bind(end)
        .execute(&mut **tx)
        .await
        .map_err(|err| {
            tracing::error!(company_id, error = %err, "daily summary rebuild SQL failed");
            "daily summary rebuild failed"
        })?;
    Ok(())
}

fn validate_sale(sale: &SaleRecord) -> Result<(), &'static str> {
    if sale.erp_order_id <= 0 || sale.channel.trim().is_empty() || sale.status.trim().is_empty() {
        return Err("ERP sale identity invalid");
    }
    for value in [
        sale.total_value,
        sale.total_cost,
        sale.freight_value,
        sale.difal_amount,
    ] {
        if !value.is_finite() {
            return Err("ERP sale has invalid numeric values");
        }
    }
    if sale.real_freight.is_some_and(|v| !v.is_finite()) {
        return Err("ERP sale has invalid freight");
    }
    for item in &sale.items {
        if !item.quantity.is_finite() || !item.price.is_finite() || !item.cost.is_finite() {
            return Err("ERP sale item has invalid numeric values");
        }
    }
    Ok(())
}

fn process_items(
    items: &[SaleItem],
    user_costs: &HashMap<String, f64>,
    sku_by_code: &HashMap<String, String>,
    inventory_costs: &HashMap<String, f64>,
) -> Result<Vec<SaleItem>, &'static str> {
    let mut aggregates =
        BTreeMap::<Option<String>, (Option<String>, Option<String>, f64, f64, f64, f64, f64)>::new(
        );
    for source in items {
        let code = source
            .code
            .as_deref()
            .map(str::trim)
            .filter(|v| !v.is_empty())
            .map(str::to_string);
        let sku = source
            .sku
            .as_deref()
            .map(str::trim)
            .filter(|v| !v.is_empty())
            .map(str::to_string)
            .or_else(|| {
                code.as_ref()
                    .and_then(|code| sku_by_code.get(code).cloned())
            });
        let cost = sku
            .as_ref()
            .and_then(|key| user_costs.get(key))
            .copied()
            .or_else(|| code.as_ref().and_then(|key| user_costs.get(key)).copied())
            .or_else(|| {
                sku.as_ref()
                    .and_then(|key| inventory_costs.get(key))
                    .copied()
            })
            .or_else(|| {
                code.as_ref()
                    .and_then(|key| inventory_costs.get(key))
                    .copied()
            })
            .unwrap_or(source.cost);
        let entry = aggregates.entry(code).or_insert((
            sku,
            source.name.clone(),
            0.0,
            0.0,
            0.0,
            source.price,
            cost,
        ));
        entry.2 += source.quantity;
        entry.3 += source.price * source.quantity;
        entry.4 += cost * source.quantity;
        if entry.1.is_none() {
            entry.1 = source.name.clone();
        }
    }
    Ok(aggregates
        .into_iter()
        .map(
            |(code, (sku, name, quantity, price_sum, cost_sum, fallback_price, fallback_cost))| {
                SaleItem {
                    code,
                    sku,
                    name,
                    quantity,
                    price: if quantity > 0.0 {
                        ((price_sum / quantity) * 100.0).round() / 100.0
                    } else {
                        fallback_price
                    },
                    cost: if quantity > 0.0 {
                        ((cost_sum / quantity) * 10000.0).round() / 10000.0
                    } else {
                        fallback_cost
                    },
                }
            },
        )
        .collect())
}

async fn upsert_items(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    company_id: i64,
    target_sale_ids: &[i32],
    sale_ids: &[i32],
    codes: &[Option<String>],
    names: &[Option<String>],
    quantities: &[f64],
    prices: &[f64],
    costs: &[f64],
) -> Result<(), &'static str> {
    sqlx::query(
        "INSERT INTO sale_items(sale_id,company_id,code,name,quantity,price,cost,real_commission,consolidated_at,consolidation_upload_id) \
         SELECT u.sale_id,$1,u.code,u.name,u.quantity,u.price,u.cost,NULL,NULL,NULL \
         FROM UNNEST($2::int4[],$3::text[],$4::text[],$5::float8[],$6::float8[],$7::float8[]) \
         AS u(sale_id,code,name,quantity,price,cost) \
         ON CONFLICT(sale_id,code) DO UPDATE SET name=EXCLUDED.name,quantity=EXCLUDED.quantity,price=EXCLUDED.price,cost=EXCLUDED.cost \
         WHERE sale_items.name IS DISTINCT FROM EXCLUDED.name OR sale_items.quantity IS DISTINCT FROM EXCLUDED.quantity OR sale_items.price IS DISTINCT FROM EXCLUDED.price OR sale_items.cost IS DISTINCT FROM EXCLUDED.cost",
    )
    .bind(company_id)
    .bind(sale_ids)
    .bind(codes)
    .bind(names)
    .bind(quantities)
    .bind(prices)
    .bind(costs)
    .execute(&mut **tx)
    .await
    .map_err(|err| {
        tracing::error!(company_id, error = %err, "sale item upsert SQL failed");
        "sale item upsert failed"
    })?;
    // Match the Python sync: remove obsolete, non-consolidated item rows only for
    // orders where the ERP returned at least one item. Consolidated fields survive.
    let mut active_sale_ids = Vec::new();
    let mut active_codes = Vec::new();
    for (sale_id, code) in sale_ids.iter().zip(codes.iter()) {
        if let Some(code) = code {
            active_sale_ids.push(*sale_id);
            active_codes.push(code.clone());
        }
    }
    sqlx::query(
        "DELETE FROM sale_items si \
         WHERE si.company_id=$1 AND si.real_commission IS NULL \
           AND si.sale_id=ANY($2::int4[]) AND si.code IS NOT NULL \
           AND NOT EXISTS (SELECT 1 FROM UNNEST($3::int4[],$4::text[]) AS active(sale_id,code) \
                           WHERE active.sale_id=si.sale_id AND active.code=si.code)",
    )
    .bind(company_id)
    .bind(target_sale_ids)
    .bind(&active_sale_ids)
    .bind(&active_codes)
    .execute(&mut **tx)
    .await
    .map_err(|_| "stale sale item cleanup failed")?;
    Ok(())
}

static ACTIVE_COMPANIES: OnceLock<Mutex<HashSet<i64>>> = OnceLock::new();
pub(super) struct CompanySyncClaim(i64);
impl CompanySyncClaim {
    pub(super) fn acquire(company_id: i64) -> Option<Self> {
        let mut active = ACTIVE_COMPANIES.get_or_init(Default::default).lock().ok()?;
        if active.insert(company_id) {
            Some(Self(company_id))
        } else {
            None
        }
    }
}
impl Drop for CompanySyncClaim {
    fn drop(&mut self) {
        if let Ok(mut active) = ACTIVE_COMPANIES.get_or_init(Default::default).lock() {
            active.remove(&self.0);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use async_trait::async_trait;
    use sqlx::postgres::PgPoolOptions;

    struct FixtureSource {
        fail: bool,
    }
    #[async_trait]
    impl SalesSource for FixtureSource {
        async fn sales(
            &self,
            _start: NaiveDate,
            _end: NaiveDate,
            _include_cancellations: bool,
        ) -> Result<Vec<SaleRecord>, SalesSourceError> {
            if self.fail {
                return Err(SalesSourceError("synthetic ERP unavailable"));
            }
            Ok(vec![SaleRecord {
                erp_order_id: 981230,
                issue_date: NaiveDate::from_ymd_opt(2026, 11, 30).unwrap(),
                order_hour: Some(14),
                channel: "Fixture Marketplace".into(),
                status: "APPROVED".into(),
                total_value: 50.0,
                total_cost: 0.0,
                items_count: 2,
                items: vec![SaleItem {
                    code: Some("810".into()),
                    sku: Some("FIX-810".into()),
                    name: Some("Fixture product".into()),
                    quantity: 2.0,
                    price: 25.0,
                    cost: 7.5,
                }],
                uf: Some("SP".into()),
                city: Some("Campinas".into()),
                gender: None,
                freight_value: 0.0,
                real_freight: None,
                difal_amount: 0.0,
                marketplace_order_id: Some("MARKET-981230".into()),
            }])
        }
    }

    #[test]
    fn cost_resolution_and_duplicate_codes_match_the_existing_sync() {
        let items = vec![
            SaleItem {
                code: Some("10".into()),
                sku: Some("SKU-A".into()),
                name: Some("A".into()),
                quantity: 1.0,
                price: 12.0,
                cost: 3.0,
            },
            SaleItem {
                code: Some("10".into()),
                sku: Some("SKU-A".into()),
                name: Some("A".into()),
                quantity: 3.0,
                price: 16.0,
                cost: 4.0,
            },
        ];
        let mut profile = HashMap::new();
        profile.insert("SKU-A".into(), 9.0);
        let result = process_items(&items, &profile, &HashMap::new(), &HashMap::new()).unwrap();
        assert_eq!(result.len(), 1);
        assert_eq!(result[0].quantity, 4.0);
        assert_eq!(result[0].price, 15.0);
        assert_eq!(result[0].cost, 9.0);
    }

    #[test]
    fn company_claim_prevents_duplicate_workers_and_releases_on_drop() {
        let company = 810_419_i64;
        let claim = CompanySyncClaim::acquire(company).unwrap();
        assert!(CompanySyncClaim::acquire(company).is_none());
        drop(claim);
        assert!(CompanySyncClaim::acquire(company).is_some());
    }

    /// Run through `paridade/run_sales_sync_fixture.ps1` against a dedicated
    /// local Postgres URL. The test creates and drops only a random schema.
    #[tokio::test]
    #[ignore = "requires PARETO_SALES_SYNC_TEST_DATABASE_URL; run the isolated fixture runner"]
    async fn fixture_worker_persists_retries_and_records_source_failure() {
        let database_url = std::env::var("PARETO_SALES_SYNC_TEST_DATABASE_URL")
            .expect("dedicated local test database URL");
        let root = PgPoolOptions::new()
            .max_connections(1)
            .connect(&database_url)
            .await
            .unwrap();
        let schema = format!("sales_sync_fixture_{}", std::process::id());
        sqlx::query(&format!("CREATE SCHEMA {schema}"))
            .execute(&root)
            .await
            .unwrap();
        let schema_for_pool = schema.clone();
        let pool = PgPoolOptions::new()
            .max_connections(1)
            .after_connect(move |conn, _| {
                let sql = format!("SET search_path TO {schema_for_pool}");
                Box::pin(async move {
                    sqlx::query(&sql).execute(conn).await?;
                    Ok(())
                })
            })
            .connect(&database_url)
            .await
            .unwrap();
        sqlx::raw_sql(r#"
            CREATE TABLE system_jobs(id text PRIMARY KEY,company_id integer NOT NULL,job_type text NOT NULL,status text NOT NULL,progress integer NOT NULL,params text,result text,error_message text,created_at timestamp NOT NULL,started_at timestamp,completed_at timestamp,expires_at timestamp);
            CREATE TABLE product_profiles(company_id integer,product_sku text,cost_price numeric);
            CREATE TABLE inventory(company_id integer,material_id integer,sku text,cost_price numeric);
            CREATE TABLE sales(id serial PRIMARY KEY,company_id integer NOT NULL,erp_order_id bigint NOT NULL,issue_date date NOT NULL,order_hour integer,total_value numeric(14,2),total_cost numeric(14,2),channel text,status text,items_count integer,items text,uf text,city text,gender text,freight_value numeric(14,2),real_freight numeric(14,2),difal_amount numeric(14,2),marketplace_order_id text,consolidated_at timestamp,real_ads_cost numeric(14,2),ads_consolidated_at timestamp,synced_at timestamp,UNIQUE(company_id,erp_order_id));
            CREATE TABLE sale_items(id serial PRIMARY KEY,sale_id integer NOT NULL,company_id integer NOT NULL,code text,name text,quantity double precision,price numeric(14,2),cost numeric(14,4),real_commission numeric(14,2),consolidated_at timestamp,consolidation_upload_id integer,UNIQUE(sale_id,code));
        "#).execute(&pool).await.unwrap();

        let company = 71_i64;
        let start = NaiveDate::from_ymd_opt(2026, 11, 1).unwrap();
        let end = NaiveDate::from_ymd_opt(2026, 11, 30).unwrap();
        let (job_id, created) = enqueue(&pool, company, start, end, true).await.unwrap();
        assert!(created);
        let (repeated_job, repeated_created) =
            enqueue(&pool, company, start, end, true).await.unwrap();
        assert_eq!(repeated_job, job_id);
        assert!(!repeated_created);
        run_worker(
            &pool,
            company,
            &job_id,
            start,
            end,
            true,
            &FixtureSource { fail: false },
        )
        .await;
        let (status,): (String,) = sqlx::query_as("SELECT status FROM system_jobs WHERE id=$1")
            .bind(&job_id)
            .fetch_one(&pool)
            .await
            .unwrap();
        assert_eq!(status, "completed");
        let (sales,): (i64,) = sqlx::query_as("SELECT COUNT(*) FROM sales WHERE company_id=$1")
            .bind(company)
            .fetch_one(&pool)
            .await
            .unwrap();
        let (items,): (i64,) =
            sqlx::query_as("SELECT COUNT(*) FROM sale_items WHERE company_id=$1")
                .bind(company)
                .fetch_one(&pool)
                .await
                .unwrap();
        assert_eq!((sales, items), (1, 1));

        let other_company = 72_i64;
        let (other_job, created) = enqueue(&pool, other_company, start, end, true)
            .await
            .unwrap();
        assert!(created);
        run_worker(
            &pool,
            other_company,
            &other_job,
            start,
            end,
            true,
            &FixtureSource { fail: false },
        )
        .await;
        let (tenant_sales,): (i64,) =
            sqlx::query_as("SELECT COUNT(*) FROM sales WHERE erp_order_id=981230")
                .fetch_one(&pool)
                .await
                .unwrap();
        assert_eq!(tenant_sales, 2);

        let (retry, created) = enqueue(&pool, company, start, end, true).await.unwrap();
        assert!(created);
        run_worker(
            &pool,
            company,
            &retry,
            start,
            end,
            true,
            &FixtureSource { fail: false },
        )
        .await;
        let (sales_after_retry,): (i64,) =
            sqlx::query_as("SELECT COUNT(*) FROM sales WHERE company_id=$1")
                .bind(company)
                .fetch_one(&pool)
                .await
                .unwrap();
        assert_eq!(sales_after_retry, 1);

        // Fail after the sale upsert; its mutation must roll back with the item write.
        sqlx::query("DELETE FROM sale_items WHERE company_id=$1")
            .bind(company)
            .execute(&pool)
            .await
            .unwrap();
        sqlx::query(
            "ALTER TABLE sale_items ADD CONSTRAINT reject_fixture_code CHECK(company_id <> 71 OR code <> '810')",
        )
        .execute(&pool)
        .await
        .unwrap();
        sqlx::query("UPDATE sales SET total_value=70 WHERE company_id=$1 AND erp_order_id=981230")
            .bind(company)
            .execute(&pool)
            .await
            .unwrap();
        let (rollback, created) = enqueue(&pool, company, start, end, true).await.unwrap();
        assert!(created);
        run_worker(
            &pool,
            company,
            &rollback,
            start,
            end,
            true,
            &FixtureSource { fail: false },
        )
        .await;
        let (rollback_status,rollback_value): (String,f64) = sqlx::query_as("SELECT j.status,s.total_value::float8 FROM system_jobs j CROSS JOIN sales s WHERE j.id=$1 AND s.company_id=$2 AND s.erp_order_id=981230")
            .bind(&rollback).bind(company).fetch_one(&pool).await.unwrap();
        assert_eq!(rollback_status, "failed");
        assert_eq!(rollback_value, 70.0);

        let (failed, created) = enqueue(&pool, company, start, end, true).await.unwrap();
        assert!(created);
        run_worker(
            &pool,
            company,
            &failed,
            start,
            end,
            true,
            &FixtureSource { fail: true },
        )
        .await;
        let (failed_status, failed_error): (String, Option<String>) =
            sqlx::query_as("SELECT status,error_message FROM system_jobs WHERE id=$1")
                .bind(&failed)
                .fetch_one(&pool)
                .await
                .unwrap();
        assert_eq!(failed_status, "failed");
        assert_eq!(failed_error.as_deref(), Some("synthetic ERP unavailable"));
        pool.close().await;
        sqlx::query(&format!("DROP SCHEMA {schema} CASCADE"))
            .execute(&root)
            .await
            .unwrap();
        root.close().await;
    }
}
