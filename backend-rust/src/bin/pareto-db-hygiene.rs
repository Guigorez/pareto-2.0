//! Database hygiene CLI for Pareto ERP.
//!
//! Dry-run by default. Use `--apply` to delete old operational history rows and
//! vacuum/analyze high-churn tables on PostgreSQL.
//!
//! Retention rules (all idempotent):
//! - sync_runs older than 30 days
//! - terminal system_jobs (completed/failed/cancelled) older than 14 days
//! - purchase_generated_labels older than 20 days
//! - empty daily_plans older than 30 days

use std::collections::BTreeMap;
use std::env;
use std::process::ExitCode;

use chrono::{DateTime, Duration, NaiveDate, Utc};
use serde_json::json;
use sqlx::postgres::PgPoolOptions;
use sqlx::{PgConnection, PgPool};

const HIGH_CHURN_TABLES: [&str; 8] = [
    "sales",
    "sale_items",
    "inventory",
    "inventory_item_history",
    "sync_runs",
    "system_jobs",
    "purchase_generated_labels",
    "daily_plans",
];

#[derive(Clone, Copy)]
enum Cutoff {
    Timestamp(DateTime<Utc>),
    Date(NaiveDate),
}

fn load_database_url() -> Result<String, String> {
    for name in ["DATABASE_URL_DIRECT", "DATABASE_URL"] {
        if let Ok(raw) = env::var(name) {
            let trimmed = raw.trim();
            if !trimmed.is_empty() {
                return Ok(trimmed.to_owned());
            }
        }
    }
    Err("DATABASE_URL_DIRECT or DATABASE_URL must be set".to_owned())
}

async fn table_exists(conn: &mut PgConnection, table_name: &str) -> Result<bool, sqlx::Error> {
    sqlx::query_scalar::<_, bool>("SELECT to_regclass($1) IS NOT NULL")
        .bind(table_name)
        .fetch_one(&mut *conn)
        .await
}

async fn count_and_prune(
    conn: &mut PgConnection,
    table: &str,
    where_sql: &str,
    cutoff: Cutoff,
    apply: bool,
) -> Result<i64, sqlx::Error> {
    if !table_exists(conn, table).await? {
        return Ok(0);
    }

    let count_sql = format!("SELECT COUNT(*) FROM {table} WHERE {where_sql}");
    let count: i64 = match cutoff {
        Cutoff::Timestamp(moment) => {
            sqlx::query_scalar(&count_sql)
                .bind(moment)
                .fetch_one(&mut *conn)
                .await?
        }
        Cutoff::Date(date) => {
            sqlx::query_scalar(&count_sql)
                .bind(date)
                .fetch_one(&mut *conn)
                .await?
        }
    };

    if apply && count > 0 {
        let delete_sql = format!("DELETE FROM {table} WHERE {where_sql}");
        match cutoff {
            Cutoff::Timestamp(moment) => {
                sqlx::query(&delete_sql)
                    .bind(moment)
                    .execute(&mut *conn)
                    .await?;
            }
            Cutoff::Date(date) => {
                sqlx::query(&delete_sql)
                    .bind(date)
                    .execute(&mut *conn)
                    .await?;
            }
        }
    }

    Ok(count)
}

async fn prune_old_records(
    pool: &PgPool,
    apply: bool,
    now: DateTime<Utc>,
) -> Result<BTreeMap<String, i64>, sqlx::Error> {
    let cutoff_30d = now - Duration::days(30);
    let cutoff_14d = now - Duration::days(14);
    let cutoff_20d = now - Duration::days(20);
    let cutoff_30d_date = cutoff_30d.date_naive();

    let mut tx = pool.begin().await?;
    let mut results = BTreeMap::new();

    results.insert(
        "sync_runs".to_owned(),
        count_and_prune(
            &mut tx,
            "sync_runs",
            "started_at < $1",
            Cutoff::Timestamp(cutoff_30d),
            apply,
        )
        .await?,
    );
    results.insert(
        "system_jobs".to_owned(),
        count_and_prune(
            &mut tx,
            "system_jobs",
            "status IN ('completed', 'failed', 'cancelled') \
             AND COALESCE(completed_at, created_at) < $1",
            Cutoff::Timestamp(cutoff_14d),
            apply,
        )
        .await?,
    );
    results.insert(
        "purchase_generated_labels".to_owned(),
        count_and_prune(
            &mut tx,
            "purchase_generated_labels",
            "generated_date < $1",
            Cutoff::Timestamp(cutoff_20d),
            apply,
        )
        .await?,
    );

    let daily_plans = if table_exists(&mut tx, "daily_plans").await? {
        let child_exists = table_exists(&mut tx, "daily_plan_items").await?;
        let empty_condition = if child_exists {
            "NOT EXISTS (SELECT 1 FROM daily_plan_items dpi \
             WHERE dpi.daily_plan_id = daily_plans.id)"
        } else {
            "1 = 1"
        };
        let where_sql = format!("local_date < $1 AND {empty_condition}");
        count_and_prune(
            &mut tx,
            "daily_plans",
            &where_sql,
            Cutoff::Date(cutoff_30d_date),
            apply,
        )
        .await?
    } else {
        0
    };
    results.insert("daily_plans".to_owned(), daily_plans);

    if apply {
        tx.commit().await?;
    } else {
        tx.rollback().await?;
    }

    Ok(results)
}

async fn vacuum_analyze_high_churn_tables(pool: &PgPool) -> BTreeMap<String, String> {
    let mut status = BTreeMap::new();
    let mut conn = match pool.acquire().await {
        Ok(conn) => conn,
        Err(error) => {
            eprintln!("vacuum_connection_failed error={error}");
            status.insert("_error".to_owned(), error.to_string());
            return status;
        }
    };

    for table in HIGH_CHURN_TABLES {
        match table_exists(&mut conn, table).await {
            Ok(false) => {
                status.insert(table.to_owned(), "missing".to_owned());
            }
            Err(error) => {
                eprintln!("vacuum_check_failed table={table} error={error}");
                status.insert(table.to_owned(), format!("error: {error}"));
            }
            Ok(true) => {
                let sql = format!("VACUUM (ANALYZE) {table}");
                match sqlx::query(&sql).execute(&mut *conn).await {
                    Ok(_) => {
                        status.insert(table.to_owned(), "ok".to_owned());
                    }
                    Err(error) => {
                        eprintln!("vacuum_failed table={table} error={error}");
                        status.insert(table.to_owned(), format!("error: {error}"));
                    }
                }
            }
        }
    }

    status
}

struct Args {
    apply: bool,
    skip_vacuum: bool,
}

fn parse_args() -> Result<Args, String> {
    let mut args = Args {
        apply: false,
        skip_vacuum: false,
    };
    for arg in env::args().skip(1) {
        match arg.as_str() {
            "--apply" => args.apply = true,
            "--skip-vacuum" => args.skip_vacuum = true,
            "-h" | "--help" => {
                println!(
                    "Usage: pareto-db-hygiene [--apply] [--skip-vacuum]\n\n\
                     Dry-run by default. Use --apply to delete old operational history rows\n\
                     and VACUUM (ANALYZE) high-churn tables on PostgreSQL.\n\
                     Use --skip-vacuum to skip VACUUM (ANALYZE) even with --apply."
                );
                std::process::exit(0);
            }
            other => return Err(format!("unrecognized argument: {other}")),
        }
    }
    Ok(args)
}

async fn run(args: Args) -> Result<(), Box<dyn std::error::Error>> {
    let database_url = load_database_url()?;
    let pool = PgPoolOptions::new()
        .max_connections(2)
        .connect(&database_url)
        .await?;

    let now = Utc::now();
    let pruned = prune_old_records(&pool, args.apply, now).await?;

    let vacuum = if args.apply && !args.skip_vacuum {
        vacuum_analyze_high_churn_tables(&pool).await
    } else {
        BTreeMap::new()
    };

    pool.close().await;

    let summary = json!({
        "mode": if args.apply { "apply" } else { "dry_run" },
        "pruned": pruned,
        "vacuum": vacuum,
    });
    println!("{}", serde_json::to_string_pretty(&summary)?);

    Ok(())
}

#[tokio::main]
async fn main() -> ExitCode {
    dotenvy::dotenv().ok();
    let args = match parse_args() {
        Ok(args) => args,
        Err(error) => {
            eprintln!("error: {error}");
            return ExitCode::from(2);
        }
    };
    match run(args).await {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("error: {error}");
            ExitCode::FAILURE
        }
    }
}
