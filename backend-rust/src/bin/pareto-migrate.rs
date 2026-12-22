//! Apply pending SQLx migrations to the Pareto PostgreSQL database.
//!
//! Loads `.env`, connects using `DATABASE_URL_DIRECT` (falling back to
//! `DATABASE_URL`), and runs the embedded `./migrations` directory.

use std::env;
use std::process::ExitCode;

use sqlx::postgres::PgPoolOptions;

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

async fn run() -> Result<(), Box<dyn std::error::Error>> {
    let database_url = load_database_url()?;
    println!("Connecting to database to run SQLx migrations...");
    let pool = PgPoolOptions::new()
        .max_connections(1)
        .connect(&database_url)
        .await?;

    let migrator = sqlx::migrate!("./migrations");
    println!(
        "Running {} embedded migration(s) from ./migrations...",
        migrator.migrations.len()
    );
    migrator.run(&pool).await?;
    println!("Migrations completed successfully.");

    pool.close().await;
    Ok(())
}

#[tokio::main]
async fn main() -> ExitCode {
    dotenvy::dotenv().ok();
    match run().await {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("migration failed: {error}");
            ExitCode::FAILURE
        }
    }
}
