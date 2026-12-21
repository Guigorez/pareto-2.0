//! SQL Server inventory reader and transactional PostgreSQL cache worker.
//!
//! The source is injectable so the worker can be exercised without an ERP
//! connection. Production credentials are loaded for the already-authorized
//! company id only and are never included in logs or API responses.

use async_trait::async_trait;
use chrono::NaiveDate;
use serde::{Deserialize, Serialize};
use sqlx::{PgPool, Row};
use std::{
    collections::{HashMap, HashSet},
    sync::{Mutex, OnceLock},
};
use tiberius::{AuthMethod, Client, Config};
use tokio::net::TcpStream;
use tokio_util::compat::TokioAsyncWriteCompatExt;

use super::{internal, Response};

#[derive(Clone)]
pub(super) struct ErpCredentials {
    server: String,
    database: String,
    user: String,
    password: String,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub(super) struct InventoryRow {
    pub material_id: i64,
    pub product_name: Option<String>,
    pub sku: Option<String>,
    pub barcode: Option<String>,
    pub quantity: f64,
    pub reserved: f64,
    pub cost_price: f64,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub(super) struct MaterialDimensions {
    pub sku: String,
    pub weight_kg: Option<f64>,
    pub height_cm: Option<f64>,
    pub width_cm: Option<f64>,
    pub length_cm: Option<f64>,
}

#[async_trait]
pub(super) trait InventorySource: Send + Sync {
    async fn inventory(&self) -> Result<Vec<InventoryRow>, String>;
    async fn dimensions(&self) -> Result<Vec<MaterialDimensions>, String>;

    async fn fetch(&self) -> Result<(Vec<InventoryRow>, Vec<MaterialDimensions>), String> {
        let inventory = self.inventory().await?;
        if inventory.is_empty() {
            return Ok((inventory, Vec::new()));
        }
        let dimensions = self.dimensions().await?;
        Ok((inventory, dimensions))
    }
}

pub(super) struct SqlServerInventorySource {
    credentials: ErpCredentials,
}

impl SqlServerInventorySource {
    pub(super) fn new(credentials: ErpCredentials) -> Self {
        Self { credentials }
    }

    async fn client(&self) -> Result<Client<tokio_util::compat::Compat<TcpStream>>, String> {
        self.credentials.client().await
    }
}

impl ErpCredentials {
    /// Reuse the inventory TDS connection setup without exposing credential
    /// fields or adding another credential-loading path.
    pub(super) async fn client(
        &self,
    ) -> Result<Client<tokio_util::compat::Compat<TcpStream>>, String> {
        let mut config = Config::new();
        let (host, port) = split_server(&self.server)?;
        config.host(&host);
        config.port(port);
        config.database(&self.database);
        config.authentication(AuthMethod::sql_server(&self.user, &self.password));
        // Match the current Python ERP gateway (pymssql): encrypt the login,
        // then let SQL Server's encryption policy negotiate packet TLS. When
        // the server requires TLS, Tiberius still negotiates it; certificates
        // remain validated against the system trust store.
        config.encryption(tiberius::EncryptionLevel::Off);
        let addr = config.get_addr();
        let connect_fut = async {
            let socket = TcpStream::connect(addr)
                .await
                .map_err(|err| format!("ERP connection failed: {err}"))?;
            socket
                .set_nodelay(true)
                .map_err(|err| format!("ERP connection setup failed: {err}"))?;
            Client::connect(config, socket.compat_write())
                .await
                .map_err(|err| format!("ERP login failed: {err}"))
        };
        tokio::time::timeout(std::time::Duration::from_secs(15), connect_fut)
            .await
            .map_err(|_| "ERP connection timed out".to_string())?
    }
}

fn split_server(server: &str) -> Result<(String, u16), String> {
    let trimmed = server.trim();
    if trimmed.is_empty() {
        return Err("ERP server is not configured".into());
    }
    if let Some((host, port)) = trimmed
        .rsplit_once(',')
        .or_else(|| trimmed.rsplit_once(':'))
    {
        if let Ok(port) = port.trim().parse::<u16>() {
            let host = host.trim().trim_matches(['[', ']']);
            if !host.is_empty() {
                return Ok((host.to_string(), port));
            }
        }
    }
    Ok((trimmed.to_string(), 1433))
}

impl SqlServerInventorySource {
    async fn read_inventory(
        client: &mut Client<tokio_util::compat::Compat<TcpStream>>,
    ) -> Result<Vec<InventoryRow>, String> {
        let query = r#"
            SELECT e.MATERIAL_ID AS material_id,
                   MAX(m.DESCRICAO) AS product_name,
                   MAX(m.COD_INTERNO) AS sku,
                   MAX(m.COD_BARRAS) AS barcode,
                   SUM(e.ESTOQUE) AS quantity,
                   SUM(e.RESERVA) AS reserved,
                   MAX(e.VLR_CUSTO) AS cost_price
            FROM dbo.ESTOQUE_MATERIAIS e WITH (NOLOCK)
            LEFT JOIN dbo.MATERIAIS m WITH (NOLOCK) ON e.MATERIAL_ID = m.CODID
            WHERE e.ESTOQUE > 0
            GROUP BY e.MATERIAL_ID
        "#;
        let rows = client
            .simple_query(query)
            .await
            .map_err(|_| "ERP inventory query failed".to_string())?
            .into_first_result()
            .await
            .map_err(|_| "ERP inventory result failed".to_string())?;
        rows.into_iter()
            .map(|row| {
                let material_id: Option<i32> =
                    row.try_get("material_id").map_err(|_| "ERP row invalid")?;
                let quantity: Option<f64> =
                    row.try_get("quantity").map_err(|_| "ERP row invalid")?;
                let reserved: Option<f64> =
                    row.try_get("reserved").map_err(|_| "ERP row invalid")?;
                let cost_price: Option<f64> =
                    row.try_get("cost_price").map_err(|_| "ERP row invalid")?;
                let product_name: Option<&str> =
                    row.try_get("product_name").map_err(|_| "ERP row invalid")?;
                let sku: Option<&str> = row.try_get("sku").map_err(|_| "ERP row invalid")?;
                let barcode: Option<&str> =
                    row.try_get("barcode").map_err(|_| "ERP row invalid")?;
                Ok(InventoryRow {
                    material_id: material_id.ok_or("ERP material id missing")? as i64,
                    product_name: product_name.map(str::to_string),
                    sku: sku.map(str::to_string),
                    barcode: barcode.map(str::to_string),
                    quantity: quantity.unwrap_or(0.0),
                    reserved: reserved.unwrap_or(0.0),
                    cost_price: cost_price.unwrap_or(0.0),
                })
            })
            .collect()
    }

    async fn read_dimensions(
        client: &mut Client<tokio_util::compat::Compat<TcpStream>>,
    ) -> Result<Vec<MaterialDimensions>, String> {
        let query = r#"
            SELECT LTRIM(RTRIM(COD_INTERNO)) AS sku,
                   CAST(PESO AS FLOAT) AS weight_kg,
                   CAST(ALTURA AS FLOAT) AS height_cm,
                   CAST(LARGURA AS FLOAT) AS width_cm,
                   CAST(COMPRIMENTO AS FLOAT) AS length_cm
            FROM dbo.MATERIAIS WITH (NOLOCK)
            WHERE COD_INTERNO IS NOT NULL AND LTRIM(RTRIM(COD_INTERNO)) <> ''
              AND (COALESCE(PESO, 0) > 0 OR COALESCE(COMPRIMENTO, 0) > 0
                   OR COALESCE(ALTURA, 0) > 0 OR COALESCE(LARGURA, 0) > 0)
            ORDER BY CODID
        "#;
        let rows = client
            .simple_query(query)
            .await
            .map_err(|_| "ERP dimensions query failed".to_string())?
            .into_first_result()
            .await
            .map_err(|_| "ERP dimensions result failed".to_string())?;
        rows.into_iter()
            .map(|row| {
                let sku: Option<&str> = row.try_get("sku").map_err(|_| "ERP row invalid")?;
                let numeric = |name| -> Result<Option<f64>, String> {
                    let value: Option<f64> = row.try_get(name).map_err(|_| "ERP row invalid")?;
                    Ok(value.filter(|v| *v > 0.0))
                };
                let sku = sku.unwrap_or_default().trim().to_string();
                if sku.is_empty() {
                    return Err("ERP material SKU missing".into());
                }
                Ok(MaterialDimensions {
                    sku,
                    weight_kg: numeric("weight_kg")?,
                    height_cm: numeric("height_cm")?,
                    width_cm: numeric("width_cm")?,
                    length_cm: numeric("length_cm")?,
                })
            })
            .collect()
    }
}

#[async_trait]
impl InventorySource for SqlServerInventorySource {
    async fn inventory(&self) -> Result<Vec<InventoryRow>, String> {
        let mut client = self.client().await?;
        Self::read_inventory(&mut client).await
    }

    async fn dimensions(&self) -> Result<Vec<MaterialDimensions>, String> {
        let mut client = self.client().await?;
        Self::read_dimensions(&mut client).await
    }

    async fn fetch(&self) -> Result<(Vec<InventoryRow>, Vec<MaterialDimensions>), String> {
        let mut client = self.client().await?;
        let inventory = Self::read_inventory(&mut client).await?;
        if inventory.is_empty() {
            return Ok((inventory, Vec::new()));
        }
        let dimensions = Self::read_dimensions(&mut client).await?;
        Ok((inventory, dimensions))
    }
}

/// Load only the selected company's active ERP configuration. No context or
/// default-company fallback is allowed on this API path.
pub(super) async fn company_credentials(
    pool: &PgPool,
    company_id: i64,
) -> Result<Option<ErpCredentials>, Response> {
    let row = sqlx::query("SELECT erp_server, erp_database, erp_user, erp_password FROM companies WHERE id=$1 AND is_active=TRUE")
        .bind(company_id).fetch_optional(pool).await.map_err(|_| internal())?;
    let Some(row) = row else { return Ok(None) };
    let server: Option<String> = row.try_get("erp_server").map_err(|_| internal())?;
    let database: Option<String> = row.try_get("erp_database").map_err(|_| internal())?;
    let user: Option<String> = row.try_get("erp_user").map_err(|_| internal())?;
    let password: Option<String> = row.try_get("erp_password").map_err(|_| internal())?;
    match (server, database, user, password) {
        (Some(server), Some(database), Some(user), Some(password))
            if !server.trim().is_empty() && !database.trim().is_empty() && !user.is_empty() =>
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

pub(super) async fn run_worker(
    pool: &PgPool,
    company_id: i64,
    source: &dyn InventorySource,
) -> Result<(), String> {
    let (inventory, dimensions) = source.fetch().await?;
    // Match the Python worker: an empty ERP result is not proof that all local
    // stock should be zeroed, so it does not alter local data or snapshots.
    if inventory.is_empty() {
        return Ok(());
    }
    apply_inventory_snapshot(pool, company_id, inventory, dimensions).await
}

async fn apply_inventory_snapshot(
    pool: &PgPool,
    company_id: i64,
    rows: Vec<InventoryRow>,
    dimensions: Vec<MaterialDimensions>,
) -> Result<(), String> {
    use sqlx::types::chrono::Utc;
    let mut tx = pool.begin().await.map_err(|_| "local transaction failed")?;
    let profiles = sqlx::query("SELECT product_sku,cost_price::float8 AS cost_price,COALESCE(is_hidden,FALSE) AS is_hidden,COALESCE(is_virtual_kit,FALSE) AS is_virtual_kit FROM product_profiles WHERE company_id=$1")
        .bind(company_id).fetch_all(&mut *tx).await.map_err(|_| "profile read failed")?;
    let mut costs = HashMap::<String, f64>::new();
    let mut excluded = HashSet::<String>::new();
    for profile in profiles {
        let sku: Option<String> = profile
            .try_get("product_sku")
            .map_err(|_| "profile row invalid")?;
        if let Some(sku) = sku {
            let sku = sku.trim().to_string();
            let cost: Option<f64> = profile
                .try_get("cost_price")
                .map_err(|_| "profile row invalid")?;
            if let Some(cost) = cost {
                costs.insert(sku.clone(), cost);
            }
            if profile.try_get::<bool, _>("is_hidden").unwrap_or(false)
                || profile
                    .try_get::<bool, _>("is_virtual_kit")
                    .unwrap_or(false)
            {
                excluded.insert(sku);
            }
        }
    }
    let now = Utc::now().naive_utc();
    let mut active_ids = HashSet::new();
    let mut total_quantity = 0.0_f64;
    let mut total_value = 0.0_f64;
    let mut total_items = 0_i64;
    let mut material_ids = Vec::with_capacity(rows.len());
    let mut product_names = Vec::with_capacity(rows.len());
    let mut skus = Vec::with_capacity(rows.len());
    let mut barcodes = Vec::with_capacity(rows.len());
    let mut quantities = Vec::with_capacity(rows.len());
    let mut reserveds = Vec::with_capacity(rows.len());
    let mut cost_prices = Vec::with_capacity(rows.len());
    for item in &rows {
        if !item.quantity.is_finite() || !item.reserved.is_finite() || !item.cost_price.is_finite()
        {
            return Err("ERP returned invalid numeric inventory values".into());
        }
        active_ids.insert(item.material_id);
        let sku = item.sku.as_deref().unwrap_or("").trim();
        let cost = costs.get(sku).copied().unwrap_or(item.cost_price);
        material_ids.push(item.material_id);
        product_names.push(item.product_name.as_deref().unwrap_or("Sem Descrição"));
        skus.push(item.sku.as_deref());
        barcodes.push(item.barcode.as_deref());
        quantities.push(item.quantity);
        reserveds.push(item.reserved);
        cost_prices.push(cost);
        if !sku.is_empty() && excluded.contains(sku) {
            continue;
        }
        total_quantity += item.quantity;
        total_value += item.quantity * cost;
        total_items += 1;
    }
    if !material_ids.is_empty() {
        sqlx::query("INSERT INTO inventory(company_id,material_id,product_name,sku,barcode,quantity,reserved,cost_price,synced_at) SELECT $1,t.material_id,t.product_name,t.sku,t.barcode,t.quantity,t.reserved,t.cost_price,$9 FROM unnest($2::bigint[],$3::text[],$4::text[],$5::text[],$6::float8[],$7::float8[],$8::float8[]) AS t(material_id,product_name,sku,barcode,quantity,reserved,cost_price) ON CONFLICT(company_id,material_id) DO UPDATE SET product_name=EXCLUDED.product_name,sku=EXCLUDED.sku,barcode=EXCLUDED.barcode,quantity=EXCLUDED.quantity,reserved=EXCLUDED.reserved,cost_price=EXCLUDED.cost_price,synced_at=EXCLUDED.synced_at WHERE inventory.product_name IS DISTINCT FROM EXCLUDED.product_name OR inventory.sku IS DISTINCT FROM EXCLUDED.sku OR inventory.barcode IS DISTINCT FROM EXCLUDED.barcode OR inventory.quantity IS DISTINCT FROM EXCLUDED.quantity OR inventory.reserved IS DISTINCT FROM EXCLUDED.reserved OR inventory.cost_price IS DISTINCT FROM EXCLUDED.cost_price")
            .bind(company_id)
            .bind(&material_ids)
            .bind(&product_names)
            .bind(&skus)
            .bind(&barcodes)
            .bind(&quantities)
            .bind(&reserveds)
            .bind(&cost_prices)
            .bind(now)
            .execute(&mut *tx)
            .await
            .map_err(|_| "inventory upsert failed")?;
    }
    let existing = sqlx::query("SELECT material_id::bigint AS material_id,cost_price::float8 AS cost_price FROM inventory WHERE company_id=$1 AND (quantity>0 OR reserved>0) FOR UPDATE")
        .bind(company_id).fetch_all(&mut *tx).await.map_err(|_| "inventory read failed")?;
    let mut zeroed = Vec::new();
    for row in existing {
        let id: i64 = row
            .try_get("material_id")
            .map_err(|_| "inventory row invalid")?;
        if !active_ids.contains(&id) {
            let cost: f64 = row
                .try_get::<Option<f64>, _>("cost_price")
                .ok()
                .flatten()
                .unwrap_or(0.0);
            sqlx::query("UPDATE inventory SET quantity=0,reserved=0,synced_at=$3 WHERE company_id=$1 AND material_id=$2")
                .bind(company_id).bind(id).bind(now).execute(&mut *tx).await.map_err(|_| "inventory zeroing failed")?;
            zeroed.push((id, cost));
        }
    }
    let today: NaiveDate = Utc::now().date_naive();
    sqlx::query("INSERT INTO inventory_history(company_id,snapshot_date,total_quantity,total_value_cost,total_items_count,synced_at) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(company_id,snapshot_date) DO UPDATE SET total_quantity=EXCLUDED.total_quantity,total_value_cost=EXCLUDED.total_value_cost,total_items_count=EXCLUDED.total_items_count,synced_at=EXCLUDED.synced_at WHERE inventory_history.total_quantity IS DISTINCT FROM EXCLUDED.total_quantity OR inventory_history.total_value_cost IS DISTINCT FROM EXCLUDED.total_value_cost OR inventory_history.total_items_count IS DISTINCT FROM EXCLUDED.total_items_count")
        .bind(company_id).bind(today).bind(total_quantity).bind(total_value).bind(total_items).bind(now).execute(&mut *tx).await.map_err(|_| "inventory snapshot failed")?;
    for item in &rows {
        let sku = item.sku.as_deref().unwrap_or("").trim();
        let cost = costs.get(sku).copied().unwrap_or(item.cost_price);
        sqlx::query("INSERT INTO inventory_item_history(company_id,material_id,snapshot_date,quantity,reserved,cost_price,synced_at) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(company_id,material_id,snapshot_date) DO UPDATE SET quantity=EXCLUDED.quantity,reserved=EXCLUDED.reserved,cost_price=EXCLUDED.cost_price,synced_at=EXCLUDED.synced_at WHERE inventory_item_history.quantity IS DISTINCT FROM EXCLUDED.quantity OR inventory_item_history.reserved IS DISTINCT FROM EXCLUDED.reserved OR inventory_item_history.cost_price IS DISTINCT FROM EXCLUDED.cost_price")
            .bind(company_id).bind(item.material_id).bind(today).bind(item.quantity).bind(item.reserved).bind(cost).bind(now).execute(&mut *tx).await.map_err(|_| "item snapshot failed")?;
    }
    for (id, cost) in zeroed {
        sqlx::query("INSERT INTO inventory_item_history(company_id,material_id,snapshot_date,quantity,reserved,cost_price,synced_at) VALUES($1,$2,$3,0,0,$4,$5) ON CONFLICT(company_id,material_id,snapshot_date) DO UPDATE SET quantity=0,reserved=0,cost_price=EXCLUDED.cost_price,synced_at=EXCLUDED.synced_at WHERE inventory_item_history.quantity IS DISTINCT FROM 0 OR inventory_item_history.reserved IS DISTINCT FROM 0 OR inventory_item_history.cost_price IS DISTINCT FROM EXCLUDED.cost_price")
            .bind(company_id).bind(id).bind(today).bind(cost).bind(now).execute(&mut *tx).await.map_err(|_| "zeroed item snapshot failed")?;
    }
    // Backfill dimensions without overwriting manually populated values.
    let mut seen = HashSet::new();
    for dimension in dimensions {
        let sku = dimension.sku.trim();
        if sku.is_empty() || !seen.insert(sku.to_string()) {
            continue;
        }
        sqlx::query("INSERT INTO product_profiles(company_id,product_sku,weight_kg,height_cm,width_cm,length_cm,is_hidden,is_virtual_kit,tax_credit,tags,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$6,false,false,0,'[]',$7,$7) ON CONFLICT(company_id,product_sku) DO UPDATE SET weight_kg=CASE WHEN product_profiles.weight_kg IS NULL OR product_profiles.weight_kg<=0 THEN EXCLUDED.weight_kg ELSE product_profiles.weight_kg END,height_cm=CASE WHEN product_profiles.height_cm IS NULL OR product_profiles.height_cm<=0 THEN EXCLUDED.height_cm ELSE product_profiles.height_cm END,width_cm=CASE WHEN product_profiles.width_cm IS NULL OR product_profiles.width_cm<=0 THEN EXCLUDED.width_cm ELSE product_profiles.width_cm END,length_cm=CASE WHEN product_profiles.length_cm IS NULL OR product_profiles.length_cm<=0 THEN EXCLUDED.length_cm ELSE product_profiles.length_cm END,updated_at=CASE WHEN product_profiles.weight_kg IS NULL OR product_profiles.weight_kg<=0 OR product_profiles.height_cm IS NULL OR product_profiles.height_cm<=0 OR product_profiles.width_cm IS NULL OR product_profiles.width_cm<=0 OR product_profiles.length_cm IS NULL OR product_profiles.length_cm<=0 THEN EXCLUDED.updated_at ELSE product_profiles.updated_at END")
            .bind(company_id).bind(sku).bind(dimension.weight_kg).bind(dimension.height_cm).bind(dimension.width_cm).bind(dimension.length_cm).bind(now)
            .execute(&mut *tx).await.map_err(|_| "dimensions backfill failed")?;
    }
    tx.commit()
        .await
        .map_err(|_| "local transaction commit failed")?;
    Ok(())
}

static ACTIVE_COMPANIES: OnceLock<Mutex<HashSet<i64>>> = OnceLock::new();

/// Releases the in-process company lock on every task exit path, including
/// errors, cancellation, and unwinding panics.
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

pub(super) fn source_from_credentials(credentials: ErpCredentials) -> SqlServerInventorySource {
    SqlServerInventorySource::new(credentials)
}

pub(super) fn source_for_company(
    _company_id: i64,
    credentials: ErpCredentials,
) -> Box<dyn InventorySource> {
    #[cfg(feature = "inventory-sync-fixture")]
    if let Ok(mode) = std::env::var("PARETO_INVENTORY_SYNC_FIXTURE") {
        return Box::new(FixtureInventorySource {
            company_id: _company_id,
            mode,
        });
    }
    Box::new(source_from_credentials(credentials))
}

#[cfg(feature = "inventory-sync-fixture")]
struct FixtureInventorySource {
    company_id: i64,
    mode: String,
}

#[cfg(feature = "inventory-sync-fixture")]
#[async_trait]
impl InventorySource for FixtureInventorySource {
    async fn inventory(&self) -> Result<Vec<InventoryRow>, String> {
        tokio::time::sleep(std::time::Duration::from_millis(800)).await;
        let rows = if self.company_id == 1 {
            vec![
                InventoryRow {
                    material_id: 809,
                    product_name: Some("Fixture updated".into()),
                    sku: Some("SKU-809".into()),
                    barcode: Some("BC-809".into()),
                    quantity: 7.0,
                    reserved: 2.0,
                    cost_price: 11.0,
                },
                InventoryRow {
                    material_id: 812,
                    product_name: Some("Fixture new".into()),
                    sku: Some("SKU-812".into()),
                    barcode: None,
                    quantity: 3.0,
                    reserved: 0.0,
                    cost_price: 5.0,
                },
            ]
        } else {
            vec![InventoryRow {
                material_id: 902,
                product_name: Some("Company two fixture".into()),
                sku: Some("SKU-902".into()),
                barcode: None,
                quantity: 4.0,
                reserved: 1.0,
                cost_price: 8.0,
            }]
        };
        if self.mode == "rollback-once" && self.company_id == 1 {
            static FAILED_ONCE: OnceLock<Mutex<bool>> = OnceLock::new();
            let mut failed = FAILED_ONCE
                .get_or_init(|| Mutex::new(false))
                .lock()
                .map_err(|_| "fixture state unavailable")?;
            if !*failed {
                *failed = true;
                let mut partial = rows;
                partial.push(InventoryRow {
                    material_id: 813,
                    product_name: Some("Invalid fixture".into()),
                    sku: Some("SKU-813".into()),
                    barcode: None,
                    quantity: f64::NAN,
                    reserved: 0.0,
                    cost_price: 1.0,
                });
                return Ok(partial);
            }
        }
        Ok(rows)
    }

    async fn dimensions(&self) -> Result<Vec<MaterialDimensions>, String> {
        Ok(if self.company_id == 1 {
            vec![
                MaterialDimensions {
                    sku: "SKU-809".into(),
                    weight_kg: Some(9.0),
                    height_cm: Some(10.0),
                    width_cm: Some(11.0),
                    length_cm: Some(12.0),
                },
                MaterialDimensions {
                    sku: "SKU-812".into(),
                    weight_kg: Some(2.5),
                    height_cm: Some(20.0),
                    width_cm: Some(8.0),
                    length_cm: Some(15.0),
                },
            ]
        } else {
            vec![MaterialDimensions {
                sku: "SKU-902".into(),
                weight_kg: Some(1.0),
                height_cm: Some(2.0),
                width_cm: Some(3.0),
                length_cm: Some(4.0),
            }]
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn cancelling_before_first_poll_releases_the_company() {
        let claim = CompanySyncClaim::acquire(42).unwrap();
        let task = async move {
            let _claim = claim;
        };
        assert!(CompanySyncClaim::acquire(42).is_none());
        drop(task);
        assert!(CompanySyncClaim::acquire(42).is_some());
    }

    #[test]
    fn parses_default_and_explicit_sql_server_ports_without_credentials() {
        assert_eq!(
            split_server("erp.example").unwrap(),
            ("erp.example".into(), 1433)
        );
        assert_eq!(
            split_server("erp.example,1444").unwrap(),
            ("erp.example".into(), 1444)
        );
        assert_eq!(split_server("[::1]:1435").unwrap(), ("::1".into(), 1435));
        assert!(split_server("  ").is_err());
    }
}
