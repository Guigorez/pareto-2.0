//! Centralized SQL Server (Tiberius) ERP connection helpers.
//!
//! Credentials are loaded only for an already-authorized company and are never
//! logged. Every network step runs under an explicit timeout so an unreachable
//! ERP cannot pin request tasks indefinitely.

#![allow(dead_code)]

use std::time::Duration;

use sqlx::{PgPool, Row};
use tiberius::{AuthMethod, Client, Config};
use tokio::net::TcpStream;
use tokio_util::compat::{Compat, TokioAsyncWriteCompatExt};

pub(crate) const DEFAULT_ERP_CONNECT_TIMEOUT_SECS: u64 = 15;
pub(crate) const DEFAULT_ERP_QUERY_TIMEOUT_SECS: u64 = 60;

#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct ErpCredentials {
    pub server: String,
    pub database: String,
    pub user: String,
    pub password: String,
}

impl AsRef<ErpCredentials> for ErpCredentials {
    fn as_ref(&self) -> &ErpCredentials {
        self
    }
}

pub(crate) type ErpClient = Client<Compat<TcpStream>>;

/// Loads the active company's ERP credentials. Returns `Ok(None)` when the
/// company does not exist, is inactive, or has incomplete configuration.
pub(crate) async fn load_company_erp_creds(
    pool: &PgPool,
    company_id: i64,
) -> Result<Option<ErpCredentials>, sqlx::Error> {
    let row = sqlx::query(
        "SELECT erp_server, erp_database, erp_user, erp_password FROM companies WHERE id=$1 AND is_active=TRUE",
    )
    .bind(company_id)
    .fetch_optional(pool)
    .await?;

    let Some(row) = row else {
        return Ok(None);
    };

    let server: Option<String> = row.try_get("erp_server")?;
    let database: Option<String> = row.try_get("erp_database")?;
    let user: Option<String> = row.try_get("erp_user")?;
    let password: Option<String> = row.try_get("erp_password")?;

    match (server, database, user, password) {
        (Some(server), Some(database), Some(user), Some(password))
            if !server.trim().is_empty()
                && !database.trim().is_empty()
                && !user.trim().is_empty() =>
        {
            Ok(Some(ErpCredentials {
                server,
                database,
                user,
                password,
            }))
        }
        _ => Ok(None),
    }
}

/// Splits `host`, `host:port`, `host,port` and `[ipv6]:port` server strings.
pub(crate) fn split_server(server: &str) -> Result<(String, u16), String> {
    let trimmed = server.trim();
    if trimmed.is_empty() {
        return Err("ERP server is not configured".to_owned());
    }
    if let Some((host, port)) = trimmed
        .rsplit_once(',')
        .or_else(|| trimmed.rsplit_once(':'))
    {
        if let Ok(port) = port.trim().parse::<u16>() {
            let host = host.trim().trim_matches(['[', ']']);
            if !host.is_empty() {
                return Ok((host.to_owned(), port));
            }
        }
    }
    Ok((trimmed.to_owned(), 1433))
}

/// Opens an authenticated Tiberius connection with explicit connect/login
/// timeouts. Errors are sanitized so credentials never leak into logs or API
/// responses.
pub(crate) async fn connect_tiberius<C: AsRef<ErpCredentials>>(
    creds: C,
    connect_timeout_secs: u64,
) -> Result<ErpClient, String> {
    let creds = creds.as_ref();
    let (host, port) = split_server(&creds.server)?;
    let mut config = Config::new();
    config.host(&host);
    config.port(port);
    config.database(&creds.database);
    config.authentication(AuthMethod::sql_server(&creds.user, &creds.password));
    config.encryption(tiberius::EncryptionLevel::Off);
    config.trust_cert();

    let addr = config.get_addr();
    let connect_fut = async {
        let socket = TcpStream::connect(addr)
            .await
            .map_err(|_| "ERP connection failed".to_owned())?;
        socket
            .set_nodelay(true)
            .map_err(|_| "ERP connection setup failed".to_owned())?;
        Client::connect(config, socket.compat_write())
            .await
            .map_err(|_| "ERP login failed".to_owned())
    };

    tokio::time::timeout(Duration::from_secs(connect_timeout_secs), connect_fut)
        .await
        .map_err(|_| "ERP connection timed out".to_owned())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn split_server_parses_host_and_port_variants() {
        assert_eq!(
            split_server(" erp.example.com ").unwrap(),
            ("erp.example.com".to_owned(), 1433)
        );
        assert_eq!(
            split_server("127.0.0.1:51433").unwrap(),
            ("127.0.0.1".to_owned(), 51433)
        );
        assert_eq!(
            split_server("127.0.0.1,59999").unwrap(),
            ("127.0.0.1".to_owned(), 59999)
        );
        assert_eq!(
            split_server("[::1]:1433").unwrap(),
            ("::1".to_owned(), 1433)
        );
        assert!(split_server("   ").is_err());
    }

    #[tokio::test]
    #[ignore = "requires live DATABASE_URL and ERP network access"]
    async fn erp_live_connect_smoke() {
        dotenvy::dotenv().ok();
        let db_url = std::env::var("DATABASE_URL").expect("DATABASE_URL required");
        let normalized = if let Some(rest) = db_url.strip_prefix("postgresql+asyncpg://") {
            format!("postgres://{rest}")
        } else {
            db_url
        };
        let pool = PgPool::connect(&normalized).await.expect("pg connect");
        for cid in [1_i64, 2_i64] {
            let creds = load_company_erp_creds(&pool, cid)
                .await
                .expect("load creds")
                .expect("company creds present");
            let mut client = connect_tiberius(&creds, DEFAULT_ERP_CONNECT_TIMEOUT_SECS)
                .await
                .expect("ERP connect_tiberius failed");
            let row = client
                .simple_query("SELECT 1 AS ok")
                .await
                .expect("SELECT 1")
                .into_row()
                .await
                .expect("row")
                .expect("some row");
            let ok: i32 = row.get::<i32, _>(0).expect("i32");
            assert_eq!(ok, 1);
            println!("Company {cid} ({}) ERP SELECT 1 -> OK", creds.database);
        }
    }
}
