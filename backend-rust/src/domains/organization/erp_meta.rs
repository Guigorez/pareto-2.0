//! Read-only ERP SQL Server schema metadata endpoint (`GET /api/v1/config/erp-meta`).
//!
//! Credentials are loaded only for the already-authorized company and are
//! never logged or exposed in responses. When the ERP is unconfigured or
//! unreachable, the endpoint preserves Python's HTTP 200 payload with empty
//! schema collections and a sanitized `error` message.

use async_trait::async_trait;
use axum::{extract::State, http::HeaderMap, routing::get, Json, Router};
use serde::Serialize;
use serde_json::{json, Value};
use sqlx::{PgPool, Row};
use std::{
    collections::{BTreeMap, HashMap, HashSet},
    sync::{Arc, Mutex, OnceLock},
    time::{Duration, Instant},
};
use tiberius::{AuthMethod, Client, Config};
use tokio::net::TcpStream;
use tokio_util::compat::TokioAsyncWriteCompatExt;

use crate::{authorized_company, ApiError, AppState};

const ERP_LOGIN_TIMEOUT: Duration = Duration::from_secs(15);
const ERP_QUERY_TIMEOUT: Duration = Duration::from_secs(60);
const ERP_META_CACHE_TTL: Duration = Duration::from_secs(5 * 60);
const ERP_META_CACHE_MAX_ENTRIES: usize = 128;

#[derive(Clone)]
struct CachedErpSchema {
    expires_at: Instant,
    value: Value,
}

fn erp_meta_cache() -> &'static Mutex<HashMap<i64, CachedErpSchema>> {
    static CACHE: OnceLock<Mutex<HashMap<i64, CachedErpSchema>>> = OnceLock::new();
    CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn cached_erp_schema(company_id: i64) -> Option<Value> {
    let now = Instant::now();
    let mut cache = erp_meta_cache().lock().ok()?;
    match cache.get(&company_id) {
        Some(entry) if entry.expires_at > now => Some(entry.value.clone()),
        Some(_) => {
            cache.remove(&company_id);
            None
        }
        None => None,
    }
}

fn store_cached_erp_schema(company_id: i64, value: Value) {
    let now = Instant::now();
    let Ok(mut cache) = erp_meta_cache().lock() else {
        return;
    };
    cache.retain(|_, entry| entry.expires_at > now);
    if !cache.contains_key(&company_id) && cache.len() >= ERP_META_CACHE_MAX_ENTRIES {
        if let Some(oldest_key) = cache
            .iter()
            .min_by_key(|(_, entry)| entry.expires_at)
            .map(|(key, _)| *key)
        {
            cache.remove(&oldest_key);
        }
    }
    cache.insert(
        company_id,
        CachedErpSchema {
            expires_at: now + ERP_META_CACHE_TTL,
            value,
        },
    );
}

const QUERY_COLUMNS: &str = r#"
SELECT
    t.TABLE_NAME as table_name,
    c.COLUMN_NAME as column_name,
    c.DATA_TYPE as data_type,
    c.IS_NULLABLE as is_nullable
FROM INFORMATION_SCHEMA.TABLES t
JOIN INFORMATION_SCHEMA.COLUMNS c ON t.TABLE_NAME = c.TABLE_NAME
WHERE t.TABLE_TYPE = 'BASE TABLE'
  AND t.TABLE_NAME NOT LIKE 'dtproperties'
  AND t.TABLE_NAME NOT LIKE 'sys%'
ORDER BY t.TABLE_NAME, c.ORDINAL_POSITION
"#;

const QUERY_PKS: &str = r#"
SELECT
    t.name AS table_name,
    c.name AS column_name
FROM sys.indexes i
JOIN sys.index_columns ic ON i.object_id = ic.object_id AND i.index_id = ic.index_id
JOIN sys.tables t ON i.object_id = t.object_id
JOIN sys.columns c ON ic.object_id = c.object_id AND ic.column_id = c.column_id
WHERE i.is_primary_key = 1
"#;

const QUERY_FKS: &str = r#"
SELECT
    tp.name AS table_name,
    cp.name AS column_name,
    tr.name AS referenced_table,
    cr.name AS referenced_column
FROM sys.foreign_keys fk
JOIN sys.foreign_key_columns fkc ON fk.object_id = fkc.constraint_object_id
JOIN sys.tables tp ON fkc.parent_object_id = tp.object_id
JOIN sys.columns cp ON fkc.parent_object_id = cp.object_id AND fkc.parent_column_id = cp.column_id
JOIN sys.tables tr ON fkc.referenced_object_id = tr.object_id
JOIN sys.columns cr ON fkc.referenced_object_id = cr.object_id AND fkc.referenced_column_id = cr.column_id
"#;

const QUERY_STATS: &str = r#"
SELECT
    t.NAME AS table_name,
    p.rows AS row_count
FROM sys.tables t
INNER JOIN sys.partitions p ON t.object_id = p.OBJECT_ID
WHERE p.index_id < 2
"#;

const QUERY_CONN: &str =
    "SELECT @@SERVERNAME as server, DB_NAME() as database_name, SYSTEM_USER as system_user";

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new().route("/api/v1/config/erp-meta", get(get_erp_metadata))
}

#[derive(Clone)]
struct ErpCredentials {
    server: String,
    database: String,
    user: String,
    password: String,
}

#[derive(Clone, Debug, PartialEq, Eq)]
struct ColumnRow {
    table_name: String,
    column_name: String,
    data_type: String,
    is_nullable: String,
}

#[derive(Clone, Debug, PartialEq, Eq)]
struct PrimaryKeyRow {
    table_name: String,
    column_name: String,
}

#[derive(Clone, Debug, PartialEq, Eq)]
struct ForeignKeyRow {
    table_name: String,
    column_name: String,
    referenced_table: String,
    referenced_column: String,
}

#[derive(Clone, Debug, PartialEq, Eq)]
struct TableStatRow {
    table_name: String,
    row_count: i64,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
struct ConnectionInfo {
    server: String,
    database: String,
    user: String,
}

impl ConnectionInfo {
    fn unknown() -> Self {
        Self {
            server: "Unknown".to_owned(),
            database: "Unknown".to_owned(),
            user: "Unknown".to_owned(),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
struct ColumnMeta {
    name: String,
    #[serde(rename = "type")]
    data_type: String,
    nullable: bool,
    is_primary_key: bool,
    is_foreign_key: bool,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
struct TableMeta {
    name: String,
    columns: Vec<ColumnMeta>,
    row_count: i64,
    modules: Vec<&'static str>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
struct RelationshipMeta {
    from_table: String,
    from_column: String,
    to_table: String,
    to_column: String,
}

#[derive(Clone, Debug)]
struct ErpSchemaSnapshot {
    columns: Vec<ColumnRow>,
    primary_keys: Vec<PrimaryKeyRow>,
    foreign_keys: Vec<ForeignKeyRow>,
    stats: Vec<TableStatRow>,
    connection: ConnectionInfo,
}

#[async_trait]
trait ErpMetaSource: Send + Sync {
    async fn fetch_schema(&self) -> Result<ErpSchemaSnapshot, String>;
}

struct SqlServerMetaSource {
    credentials: ErpCredentials,
}

impl SqlServerMetaSource {
    fn new(credentials: ErpCredentials) -> Self {
        Self { credentials }
    }

    async fn connect(&self) -> Result<Client<tokio_util::compat::Compat<TcpStream>>, String> {
        let (host, port) = split_server(&self.credentials.server)?;
        let mut config = Config::new();
        config.host(&host);
        config.port(port);
        config.database(&self.credentials.database);
        config.authentication(AuthMethod::sql_server(
            &self.credentials.user,
            &self.credentials.password,
        ));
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

        tokio::time::timeout(ERP_LOGIN_TIMEOUT, connect_fut)
            .await
            .map_err(|_| "ERP connection timed out".to_owned())?
    }
}

async fn run_simple_query(
    client: &mut Client<tokio_util::compat::Compat<TcpStream>>,
    sql: &str,
) -> Result<Vec<tiberius::Row>, String> {
    let query_fut = async {
        client
            .simple_query(sql)
            .await
            .map_err(|_| "ERP metadata query failed".to_owned())?
            .into_first_result()
            .await
            .map_err(|_| "ERP metadata result failed".to_owned())
    };
    tokio::time::timeout(ERP_QUERY_TIMEOUT, query_fut)
        .await
        .map_err(|_| "ERP metadata query timed out".to_owned())?
}

fn row_text(row: &tiberius::Row, column: &str) -> Result<String, String> {
    let value: Option<&str> = row
        .try_get(column)
        .map_err(|_| "ERP metadata row invalid".to_owned())?;
    Ok(value.unwrap_or_default().to_owned())
}

#[async_trait]
impl ErpMetaSource for SqlServerMetaSource {
    async fn fetch_schema(&self) -> Result<ErpSchemaSnapshot, String> {
        let mut client = self.connect().await?;

        let raw_cols = run_simple_query(&mut client, QUERY_COLUMNS).await?;
        let mut columns = Vec::with_capacity(raw_cols.len());
        for row in raw_cols {
            columns.push(ColumnRow {
                table_name: row_text(&row, "table_name")?,
                column_name: row_text(&row, "column_name")?,
                data_type: row_text(&row, "data_type")?,
                is_nullable: row_text(&row, "is_nullable")?,
            });
        }

        if columns.is_empty() {
            return Ok(ErpSchemaSnapshot {
                columns,
                primary_keys: Vec::new(),
                foreign_keys: Vec::new(),
                stats: Vec::new(),
                connection: ConnectionInfo::unknown(),
            });
        }

        let primary_keys = match run_simple_query(&mut client, QUERY_PKS).await {
            Ok(rows) => rows
                .into_iter()
                .filter_map(|row| {
                    Some(PrimaryKeyRow {
                        table_name: row_text(&row, "table_name").ok()?,
                        column_name: row_text(&row, "column_name").ok()?,
                    })
                })
                .collect(),
            Err(_) => Vec::new(),
        };

        let foreign_keys = match run_simple_query(&mut client, QUERY_FKS).await {
            Ok(rows) => rows
                .into_iter()
                .filter_map(|row| {
                    Some(ForeignKeyRow {
                        table_name: row_text(&row, "table_name").ok()?,
                        column_name: row_text(&row, "column_name").ok()?,
                        referenced_table: row_text(&row, "referenced_table").ok()?,
                        referenced_column: row_text(&row, "referenced_column").ok()?,
                    })
                })
                .collect(),
            Err(_) => Vec::new(),
        };

        let stats = match run_simple_query(&mut client, QUERY_STATS).await {
            Ok(rows) => rows
                .into_iter()
                .filter_map(|row| {
                    let table_name = row_text(&row, "table_name").ok()?;
                    let row_count = row
                        .try_get::<i64, _>("row_count")
                        .ok()
                        .flatten()
                        .or_else(|| {
                            row.try_get::<i32, _>("row_count")
                                .ok()
                                .flatten()
                                .map(i64::from)
                        })
                        .unwrap_or(0);
                    Some(TableStatRow {
                        table_name,
                        row_count,
                    })
                })
                .collect(),
            Err(_) => Vec::new(),
        };

        let connection = match run_simple_query(&mut client, QUERY_CONN).await {
            Ok(rows) => match rows.first() {
                Some(row) => {
                    let opt = |col| -> String {
                        row.try_get::<&str, _>(col)
                            .ok()
                            .flatten()
                            .filter(|s| !s.is_empty())
                            .unwrap_or("Unknown")
                            .to_owned()
                    };
                    ConnectionInfo {
                        server: opt("server"),
                        database: opt("database_name"),
                        user: opt("system_user"),
                    }
                }
                None => ConnectionInfo::unknown(),
            },
            Err(_) => ConnectionInfo::unknown(),
        };

        Ok(ErpSchemaSnapshot {
            columns,
            primary_keys,
            foreign_keys,
            stats,
            connection,
        })
    }
}

fn table_modules(table_name: &str) -> Vec<&'static str> {
    match table_name {
        "PEDIDO_MATERIAIS_CLIENTE" => vec!["Vendas", "Sync"],
        "PEDIDO_MATERIAIS_ITENS_CLIENTE" => vec!["Vendas", "Sync"],
        "ECOM_ORIGEM" => vec!["Vendas"],
        "ESTOQUE_MATERIAIS" => vec!["Estoque", "Vendas", "Sync"],
        "MATERIAIS" => vec!["Estoque", "Sync"],
        "PEDIDO_MATERIAIS_STATUS" => vec!["Vendas"],
        "REPRESENTANTE" => vec!["Vendas"],
        "CLIENTES" => vec!["Vendas", "CRM"],
        "FORNECEDORES" => vec!["Compras"],
        _ => Vec::new(),
    }
}

fn split_server(server: &str) -> Result<(String, u16), String> {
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

async fn load_company_credentials(
    pool: &PgPool,
    company_id: i64,
) -> Result<Option<ErpCredentials>, ApiError> {
    let row = sqlx::query(
        "SELECT erp_server, erp_database, erp_user, erp_password FROM companies WHERE id=$1 AND is_active=TRUE",
    )
    .bind(company_id)
    .fetch_optional(pool)
    .await
    .map_err(|_| ApiError::Internal)?;

    let Some(row) = row else {
        return Ok(None);
    };

    let server: Option<String> = row.try_get("erp_server").map_err(|_| ApiError::Internal)?;
    let database: Option<String> = row
        .try_get("erp_database")
        .map_err(|_| ApiError::Internal)?;
    let user: Option<String> = row.try_get("erp_user").map_err(|_| ApiError::Internal)?;
    let password: Option<String> = row
        .try_get("erp_password")
        .map_err(|_| ApiError::Internal)?;

    match (server, database, user, password) {
        (Some(server), Some(database), Some(user), Some(password))
            if !server.trim().is_empty() && !database.trim().is_empty() && !user.trim().is_empty() =>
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

fn empty_schema_response() -> Value {
    json!({
        "tables": [],
        "relationships": [],
        "connection": {}
    })
}

fn error_schema_response(error: impl Into<String>) -> Value {
    json!({
        "tables": [],
        "relationships": [],
        "connection": {},
        "error": error.into()
    })
}

fn assemble_schema(snapshot: ErpSchemaSnapshot) -> Value {
    if snapshot.columns.is_empty() {
        return empty_schema_response();
    }

    let mut cols_by_table: BTreeMap<String, Vec<ColumnRow>> = BTreeMap::new();
    for col in snapshot.columns {
        cols_by_table
            .entry(col.table_name.clone())
            .or_default()
            .push(col);
    }

    let mut pks_by_table: HashMap<String, HashSet<String>> = HashMap::new();
    for pk in snapshot.primary_keys {
        pks_by_table
            .entry(pk.table_name)
            .or_default()
            .insert(pk.column_name);
    }

    let mut fks_by_col: HashMap<(String, String), Vec<(String, String)>> = HashMap::new();
    for fk in snapshot.foreign_keys {
        fks_by_col
            .entry((fk.table_name, fk.column_name))
            .or_default()
            .push((fk.referenced_table, fk.referenced_column));
    }

    let mut stats_by_table: HashMap<String, i64> = HashMap::new();
    for stat in snapshot.stats {
        stats_by_table
            .entry(stat.table_name)
            .or_insert(stat.row_count);
    }

    let mut tables = Vec::with_capacity(cols_by_table.len());
    let mut relationships = Vec::new();

    for (table_name, cols) in cols_by_table {
        let pk_set = pks_by_table.get(&table_name);
        let row_count = stats_by_table.get(&table_name).copied().unwrap_or(0);
        let modules = table_modules(&table_name);

        let mut column_metas = Vec::with_capacity(cols.len());
        for col in cols {
            let is_primary_key = pk_set.is_some_and(|set| set.contains(&col.column_name));
            let fk_targets = fks_by_col.get(&(table_name.clone(), col.column_name.clone()));
            let is_foreign_key = fk_targets.is_some_and(|targets| !targets.is_empty());

            column_metas.push(ColumnMeta {
                name: col.column_name.clone(),
                data_type: col.data_type,
                nullable: col.is_nullable == "YES",
                is_primary_key,
                is_foreign_key,
            });

            if let Some(targets) = fk_targets {
                for (to_table, to_column) in targets {
                    relationships.push(RelationshipMeta {
                        from_table: table_name.clone(),
                        from_column: col.column_name.clone(),
                        to_table: to_table.clone(),
                        to_column: to_column.clone(),
                    });
                }
            }
        }

        tables.push(TableMeta {
            name: table_name,
            columns: column_metas,
            row_count,
            modules,
        });
    }

    json!({
        "tables": tables,
        "relationships": relationships,
        "connection": snapshot.connection,
    })
}

async fn build_schema_response(source: &dyn ErpMetaSource) -> Value {
    match source.fetch_schema().await {
        Ok(snapshot) => assemble_schema(snapshot),
        Err(err) => {
            tracing::warn!(error = %err, "config.erp_meta.fetch_schema_failed");
            error_schema_response(err)
        }
    }
}

async fn get_erp_metadata(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Value>, ApiError> {
    let company_id = authorized_company(&headers, &state).await?;
    if let Some(cached) = cached_erp_schema(company_id) {
        return Ok(Json(cached));
    }
    let Some(credentials) = load_company_credentials(&state.db, company_id).await? else {
        return Ok(Json(error_schema_response(
            "ERP credentials are not configured",
        )));
    };
    let source = SqlServerMetaSource::new(credentials);
    let response = build_schema_response(&source).await;
    store_cached_erp_schema(company_id, response.clone());
    Ok(Json(response))
}

#[cfg(test)]
mod tests {
    use super::*;

    struct StubMetaSource {
        result: Result<ErpSchemaSnapshot, String>,
    }

    #[async_trait]
    impl ErpMetaSource for StubMetaSource {
        async fn fetch_schema(&self) -> Result<ErpSchemaSnapshot, String> {
            self.result.clone()
        }
    }

    #[test]
    fn split_server_parses_host_and_port_variants() {
        assert_eq!(
            split_server("192.168.0.10").unwrap(),
            ("192.168.0.10".to_owned(), 1433)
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
    async fn empty_columns_returns_empty_schema_without_error_field() {
        let source = StubMetaSource {
            result: Ok(ErpSchemaSnapshot {
                columns: Vec::new(),
                primary_keys: Vec::new(),
                foreign_keys: Vec::new(),
                stats: Vec::new(),
                connection: ConnectionInfo::unknown(),
            }),
        };
        let body = build_schema_response(&source).await;
        assert_eq!(
            body,
            json!({
                "tables": [],
                "relationships": [],
                "connection": {}
            })
        );
    }

    #[tokio::test]
    async fn schema_error_returns_empty_collections_with_error_message() {
        let source = StubMetaSource {
            result: Err("ERP connection failed".to_owned()),
        };
        let body = build_schema_response(&source).await;
        assert_eq!(
            body,
            json!({
                "tables": [],
                "relationships": [],
                "connection": {},
                "error": "ERP connection failed"
            })
        );
    }

    #[tokio::test]
    async fn assemble_schema_preserves_python_json_contract_and_sorting() {
        let source = StubMetaSource {
            result: Ok(ErpSchemaSnapshot {
                columns: vec![
                    ColumnRow {
                        table_name: "PEDIDO_MATERIAIS_CLIENTE".to_owned(),
                        column_name: "PEDIDO".to_owned(),
                        data_type: "int".to_owned(),
                        is_nullable: "NO".to_owned(),
                    },
                    ColumnRow {
                        table_name: "PEDIDO_MATERIAIS_CLIENTE".to_owned(),
                        column_name: "COD_CLIENTE".to_owned(),
                        data_type: "int".to_owned(),
                        is_nullable: "YES".to_owned(),
                    },
                    ColumnRow {
                        table_name: "CLIENTES".to_owned(),
                        column_name: "COD_CLIENTE".to_owned(),
                        data_type: "int".to_owned(),
                        is_nullable: "NO".to_owned(),
                    },
                    ColumnRow {
                        table_name: "Z_CUSTOM".to_owned(),
                        column_name: "ID".to_owned(),
                        data_type: "bigint".to_owned(),
                        is_nullable: "NO".to_owned(),
                    },
                ],
                primary_keys: vec![
                    PrimaryKeyRow {
                        table_name: "CLIENTES".to_owned(),
                        column_name: "COD_CLIENTE".to_owned(),
                    },
                    PrimaryKeyRow {
                        table_name: "PEDIDO_MATERIAIS_CLIENTE".to_owned(),
                        column_name: "PEDIDO".to_owned(),
                    },
                ],
                foreign_keys: vec![ForeignKeyRow {
                    table_name: "PEDIDO_MATERIAIS_CLIENTE".to_owned(),
                    column_name: "COD_CLIENTE".to_owned(),
                    referenced_table: "CLIENTES".to_owned(),
                    referenced_column: "COD_CLIENTE".to_owned(),
                }],
                stats: vec![
                    TableStatRow {
                        table_name: "CLIENTES".to_owned(),
                        row_count: 42,
                    },
                    TableStatRow {
                        table_name: "PEDIDO_MATERIAIS_CLIENTE".to_owned(),
                        row_count: 1000,
                    },
                ],
                connection: ConnectionInfo {
                    server: "ERP-SQL01".to_owned(),
                    database: "AmbarDb".to_owned(),
                    user: "readonly".to_owned(),
                },
            }),
        };

        let body = build_schema_response(&source).await;
        assert_eq!(
            body,
            json!({
                "tables": [
                    {
                        "name": "CLIENTES",
                        "columns": [
                            {
                                "name": "COD_CLIENTE",
                                "type": "int",
                                "nullable": false,
                                "isPrimaryKey": true,
                                "isForeignKey": false
                            }
                        ],
                        "rowCount": 42,
                        "modules": ["Vendas", "CRM"]
                    },
                    {
                        "name": "PEDIDO_MATERIAIS_CLIENTE",
                        "columns": [
                            {
                                "name": "PEDIDO",
                                "type": "int",
                                "nullable": false,
                                "isPrimaryKey": true,
                                "isForeignKey": false
                            },
                            {
                                "name": "COD_CLIENTE",
                                "type": "int",
                                "nullable": true,
                                "isPrimaryKey": false,
                                "isForeignKey": true
                            }
                        ],
                        "rowCount": 1000,
                        "modules": ["Vendas", "Sync"]
                    },
                    {
                        "name": "Z_CUSTOM",
                        "columns": [
                            {
                                "name": "ID",
                                "type": "bigint",
                                "nullable": false,
                                "isPrimaryKey": false,
                                "isForeignKey": false
                            }
                        ],
                        "rowCount": 0,
                        "modules": []
                    }
                ],
                "relationships": [
                    {
                        "fromTable": "PEDIDO_MATERIAIS_CLIENTE",
                        "fromColumn": "COD_CLIENTE",
                        "toTable": "CLIENTES",
                        "toColumn": "COD_CLIENTE"
                    }
                ],
                "connection": {
                    "server": "ERP-SQL01",
                    "database": "AmbarDb",
                    "user": "readonly"
                }
            })
        );
    }
}
