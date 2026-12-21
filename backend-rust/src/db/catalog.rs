//! Centralized catalog snapshot (`inventory`, `product_profiles`, `app_config`)
//! used by sales/dashboard calculations.
//!
//! Loading the three tables together once per company avoids repeated queries
//! from every period/date-range recalculation inside a dashboard request. A
//! short bounded TTL cache is available for callers that want to reuse the
//! snapshot across requests; it is bypassed under `cfg(test)` and when
//! `PARETO_DISABLE_CATALOG_CACHE=1`.

use std::{
    collections::HashMap,
    env,
    sync::{Arc, OnceLock},
    time::{Duration, Instant},
};

use sqlx::{PgPool, Row};
use tokio::sync::RwLock;

pub(crate) const CATALOG_CACHE_TTL: Duration = Duration::from_secs(30);
const CATALOG_CACHE_MAX_ENTRIES: usize = 512;

#[derive(Clone, Debug, Default)]
pub(crate) struct InventoryRecord {
    pub material_id: Option<String>,
    pub sku: Option<String>,
    pub cost_price: f64,
}

#[derive(Clone, Debug, Default)]
pub(crate) struct ProductProfileRecord {
    pub product_sku: String,
    pub tax_credit: Option<f64>,
    pub weight_kg: Option<f64>,
    pub length_cm: Option<f64>,
    pub width_cm: Option<f64>,
    pub height_cm: Option<f64>,
}

#[derive(Clone, Debug, Default)]
pub(crate) struct CatalogSnapshot {
    pub configs: HashMap<String, String>,
    pub inventory: Vec<InventoryRecord>,
    pub product_profiles: Vec<ProductProfileRecord>,
}

impl CatalogSnapshot {
    pub(crate) fn config_value(&self, key: &str) -> Option<&str> {
        self.configs.get(key).map(String::as_str)
    }

    /// Material id and trimmed SKU lookup to inventory cost, matching the
    /// historic `sales_for` fallback semantics.
    pub(crate) fn inventory_costs(&self) -> HashMap<String, f64> {
        let mut costs = HashMap::<String, f64>::new();
        for item in &self.inventory {
            if let Some(id) = item.material_id.as_ref() {
                costs.insert(id.clone(), item.cost_price);
            }
            if let Some(sku) = item.sku.as_ref() {
                costs.insert(sku.trim().to_owned(), item.cost_price);
            }
        }
        costs
    }

    pub(crate) fn inventory_material_by_sku(&self) -> HashMap<String, String> {
        let mut lookup = HashMap::<String, String>::new();
        for item in &self.inventory {
            let (Some(sku), Some(material_id)) = (item.sku.as_ref(), item.material_id.as_ref())
            else {
                continue;
            };
            lookup.insert(sku.trim().to_owned(), material_id.clone());
        }
        lookup
    }

    pub(crate) fn tax_credits(&self, inventory_material_by_sku: &HashMap<String, String>) -> HashMap<String, f64> {
        let mut tax_credits = HashMap::<String, f64>::new();
        for profile in &self.product_profiles {
            if let Some(credit) = profile.tax_credit {
                tax_credits.insert(profile.product_sku.clone(), credit);
            }
        }
        for (sku, material_id) in inventory_material_by_sku {
            if let Some(credit) = tax_credits.get(sku).copied() {
                tax_credits.insert(material_id.clone(), credit);
            }
        }
        tax_credits
    }

    /// Billed freight weight per trimmed SKU and material id, including the
    /// cubic-weight rule used by the dashboard.
    pub(crate) fn product_weights(
        &self,
        inventory_material_by_sku: &HashMap<String, String>,
    ) -> HashMap<String, f64> {
        let mut product_weights = HashMap::<String, f64>::new();
        for profile in &self.product_profiles {
            let physical = profile.weight_kg.unwrap_or(0.0);
            let (length, width, height) = (
                profile.length_cm.unwrap_or(0.0),
                profile.width_cm.unwrap_or(0.0),
                profile.height_cm.unwrap_or(0.0),
            );
            let cubic = if length > 0.0 && width > 0.0 && height > 0.0 {
                length * width * height / 6000.0
            } else {
                0.0
            };
            let billed = if cubic >= 5.0 {
                physical.max(cubic)
            } else {
                physical
            };
            if billed > 0.0 {
                let clean_sku = profile.product_sku.trim().to_owned();
                product_weights.insert(clean_sku.clone(), billed);
                if let Some(material_id) = inventory_material_by_sku.get(&clean_sku) {
                    product_weights.insert(material_id.clone(), billed);
                }
            }
        }
        product_weights
    }
}

/// Loads `app_config`, `inventory` and `product_profiles` for one company.
/// Individual query failures degrade to empty collections, matching the
/// previous dashboard behavior.
pub(crate) async fn load_catalog_snapshot(pool: &PgPool, company_id: i64) -> CatalogSnapshot {
    let configs = sqlx::query("SELECT key,value FROM app_config WHERE company_id=$1")
        .bind(company_id)
        .fetch_all(pool)
        .await
        .unwrap_or_default()
        .into_iter()
        .filter_map(|row| {
            Some((
                row.try_get::<String, _>("key").ok()?,
                row.try_get::<Option<String>, _>("value").ok().flatten()?,
            ))
        })
        .collect();

    let inventory = sqlx::query(
        "SELECT material_id::text AS material_id, sku, cost_price::float8 AS cost_price FROM inventory WHERE company_id=$1",
    )
    .bind(company_id)
    .fetch_all(pool)
    .await
    .unwrap_or_default()
    .into_iter()
    .map(|row| InventoryRecord {
        material_id: row
            .try_get::<Option<String>, _>("material_id")
            .ok()
            .flatten(),
        sku: row.try_get::<Option<String>, _>("sku").ok().flatten(),
        cost_price: row
            .try_get::<Option<f64>, _>("cost_price")
            .ok()
            .flatten()
            .unwrap_or(0.0),
    })
    .collect();

    let product_profiles = sqlx::query(
        "SELECT product_sku,tax_credit::float8 AS tax_credit,weight_kg,length_cm,width_cm,height_cm FROM product_profiles WHERE company_id=$1",
    )
    .bind(company_id)
    .fetch_all(pool)
    .await
    .unwrap_or_default()
    .into_iter()
    .filter_map(|row| {
        Some(ProductProfileRecord {
            product_sku: row.try_get::<String, _>("product_sku").ok()?,
            tax_credit: row.try_get::<Option<f64>, _>("tax_credit").ok().flatten(),
            weight_kg: row.try_get::<Option<f64>, _>("weight_kg").ok().flatten(),
            length_cm: row.try_get::<Option<f64>, _>("length_cm").ok().flatten(),
            width_cm: row.try_get::<Option<f64>, _>("width_cm").ok().flatten(),
            height_cm: row.try_get::<Option<f64>, _>("height_cm").ok().flatten(),
        })
    })
    .collect();

    CatalogSnapshot {
        configs,
        inventory,
        product_profiles,
    }
}

struct CachedCatalog {
    snapshot: Arc<CatalogSnapshot>,
    expires_at: Instant,
}

static CATALOG_CACHE: OnceLock<RwLock<HashMap<i64, CachedCatalog>>> = OnceLock::new();

fn catalog_cache() -> &'static RwLock<HashMap<i64, CachedCatalog>> {
    CATALOG_CACHE.get_or_init(|| RwLock::new(HashMap::new()))
}

fn cache_enabled() -> bool {
    if cfg!(test) {
        return false;
    }
    !matches!(
        env::var("PARETO_DISABLE_CATALOG_CACHE")
            .ok()
            .map(|value| value.trim().to_ascii_lowercase())
            .as_deref(),
        Some("1" | "true" | "yes")
    )
}

/// Returns a cached snapshot when fresh, otherwise loads and caches one.
pub(crate) async fn load_cached_catalog_snapshot(
    pool: &PgPool,
    company_id: i64,
) -> Arc<CatalogSnapshot> {
    if !cache_enabled() {
        return Arc::new(load_catalog_snapshot(pool, company_id).await);
    }
    {
        let cache = catalog_cache().read().await;
        if let Some(entry) = cache.get(&company_id) {
            if entry.expires_at > Instant::now() {
                return entry.snapshot.clone();
            }
        }
    }
    let snapshot = Arc::new(load_catalog_snapshot(pool, company_id).await);
    let now = Instant::now();
    let mut cache = catalog_cache().write().await;
    cache.retain(|_, entry| entry.expires_at > now);
    while cache.len() >= CATALOG_CACHE_MAX_ENTRIES {
        let oldest = cache
            .iter()
            .min_by_key(|(_, entry)| entry.expires_at)
            .map(|(key, _)| *key);
        match oldest {
            Some(key) => {
                cache.remove(&key);
            }
            None => break,
        }
    }
    cache.insert(
        company_id,
        CachedCatalog {
            snapshot: snapshot.clone(),
            expires_at: now + CATALOG_CACHE_TTL,
        },
    );
    snapshot
}

/// Drops the cached catalog snapshot for `company_id`.
#[allow(dead_code)]
pub(crate) async fn invalidate_catalog(company_id: i64) {
    catalog_cache().write().await.remove(&company_id);
}
