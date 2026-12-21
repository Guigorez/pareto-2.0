//! Synchronizes product weights and box dimensions from the company's ERP
//! (`dbo.MATERIAIS`) into `product_profiles`.

use async_trait::async_trait;
use axum::{
    extract::{Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::post,
    Json, Router,
};
use chrono::Utc;
use serde::Deserialize;
use serde_json::json;
#[cfg(feature = "inventory-sync-fixture")]
use serde_json::Value;
use sqlx::Row;
use std::{collections::HashMap, sync::Arc};

use super::inventory_sync::{
    company_credentials, InventorySource, MaterialDimensions, SqlServerInventorySource,
};
use crate::{authenticate, authorized_actor, AppState};

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new().route(
        "/api/v1/inventory/product-profiles/sync-weights-from-erp",
        post(sync_weights_from_erp),
    )
}

#[derive(Debug, Deserialize)]
struct SyncWeightsQuery {
    overwrite: Option<String>,
}

#[derive(Clone, Debug, PartialEq)]
struct NormalizedDimensions {
    sku: String,
    weight_kg: Option<f64>,
    height_cm: Option<f64>,
    width_cm: Option<f64>,
    length_cm: Option<f64>,
}

#[derive(Clone, Debug)]
struct ExistingProfile {
    stored_sku: String,
    weight_kg: Option<f64>,
    height_cm: Option<f64>,
    width_cm: Option<f64>,
    length_cm: Option<f64>,
}

#[async_trait]
trait WeightsSource: Send + Sync {
    async fn dimensions(&self) -> Result<Vec<MaterialDimensions>, String>;
}

#[async_trait]
impl WeightsSource for SqlServerInventorySource {
    async fn dimensions(&self) -> Result<Vec<MaterialDimensions>, String> {
        InventorySource::dimensions(self).await
    }
}

#[cfg(feature = "inventory-sync-fixture")]
struct FixtureWeightsSource {
    company_id: i64,
    json_payload: Option<String>,
    fail: bool,
}

#[cfg(feature = "inventory-sync-fixture")]
#[async_trait]
impl WeightsSource for FixtureWeightsSource {
    async fn dimensions(&self) -> Result<Vec<MaterialDimensions>, String> {
        if self.fail {
            return Err("synthetic ERP unavailable".to_owned());
        }
        let Some(raw) = self.json_payload.as_deref() else {
            return Ok(Vec::new());
        };
        parse_fixture_dimensions(raw, self.company_id)
    }
}

#[cfg(feature = "inventory-sync-fixture")]
fn parse_fixture_dimensions(
    raw: &str,
    company_id: i64,
) -> Result<Vec<MaterialDimensions>, String> {
    let value: Value =
        serde_json::from_str(raw).map_err(|_| "invalid fixture ERP JSON".to_owned())?;
    let rows_value = match value {
        Value::Array(_) => value,
        Value::Object(mut map) => map
            .remove(&company_id.to_string())
            .unwrap_or_else(|| Value::Array(Vec::new())),
        _ => return Err("invalid fixture ERP JSON structure".to_owned()),
    };
    serde_json::from_value(rows_value).map_err(|_| "invalid fixture ERP rows".to_owned())
}

fn source_for_company(
    company_id: i64,
    credentials: super::inventory_sync::ErpCredentials,
) -> Box<dyn WeightsSource> {
    #[cfg(feature = "inventory-sync-fixture")]
    if std::env::var("ENV").as_deref() == Ok("test") {
        let fail = matches!(
            std::env::var("PARETO_SYNC_WEIGHTS_FIXTURE_ERROR")
                .ok()
                .as_deref(),
            Some("1" | "true" | "TRUE")
        );
        let json_payload = std::env::var("PARETO_SYNC_WEIGHTS_FIXTURE_JSON").ok();
        if fail || json_payload.is_some() {
            return Box::new(FixtureWeightsSource {
                company_id,
                json_payload,
                fail,
            });
        }
    }
    let _ = company_id;
    Box::new(SqlServerInventorySource::new(credentials))
}

fn parse_overwrite(raw: Option<&str>) -> Result<bool, Response> {
    let Some(value) = raw else {
        return Ok(false);
    };
    match value.trim().to_ascii_lowercase().as_str() {
        "1" | "true" | "yes" | "on" | "t" | "y" => Ok(true),
        "0" | "false" | "no" | "off" | "f" | "n" => Ok(false),
        _ => Err((
            StatusCode::UNPROCESSABLE_ENTITY,
            Json(json!({
                "detail": [{
                    "type": "bool_parsing",
                    "loc": ["query", "overwrite"],
                    "msg": "Input should be a valid boolean, unable to interpret input",
                    "input": value,
                }]
            })),
        )
            .into_response()),
    }
}

fn positive_finite(value: Option<f64>) -> Option<f64> {
    value.filter(|v| v.is_finite() && *v > 0.0)
}

fn normalize_dimensions(rows: Vec<MaterialDimensions>) -> Vec<NormalizedDimensions> {
    let mut ordered = Vec::<NormalizedDimensions>::new();
    let mut index_by_sku = HashMap::<String, usize>::new();

    for row in rows {
        let sku = row.sku.trim();
        if sku.is_empty() {
            continue;
        }
        let weight_kg = positive_finite(row.weight_kg);
        let height_cm = positive_finite(row.height_cm);
        let width_cm = positive_finite(row.width_cm);
        let length_cm = positive_finite(row.length_cm);
        if weight_kg.is_none()
            && height_cm.is_none()
            && width_cm.is_none()
            && length_cm.is_none()
        {
            continue;
        }

        if let Some(&idx) = index_by_sku.get(sku) {
            let entry = &mut ordered[idx];
            if entry.weight_kg.is_none() {
                entry.weight_kg = weight_kg;
            }
            if entry.height_cm.is_none() {
                entry.height_cm = height_cm;
            }
            if entry.width_cm.is_none() {
                entry.width_cm = width_cm;
            }
            if entry.length_cm.is_none() {
                entry.length_cm = length_cm;
            }
        } else {
            index_by_sku.insert(sku.to_owned(), ordered.len());
            ordered.push(NormalizedDimensions {
                sku: sku.to_owned(),
                weight_kg,
                height_cm,
                width_cm,
                length_cm,
            });
        }
    }

    ordered
}

fn merge_dimension(
    current: Option<f64>,
    incoming: Option<f64>,
    overwrite: bool,
) -> (Option<f64>, bool) {
    match incoming {
        Some(new_val)
            if overwrite || current.map_or(true, |cur| !cur.is_finite() || cur <= 0.0) =>
        {
            if current != Some(new_val) {
                (Some(new_val), true)
            } else {
                (current, false)
            }
        }
        _ => (current, false),
    }
}

fn internal() -> Response {
    (
        StatusCode::INTERNAL_SERVER_ERROR,
        Json(json!({"detail": "internal server error"})),
    )
        .into_response()
}

async fn audit_access_denied(
    state: &AppState,
    headers: &HeaderMap,
    company_id: i64,
    user_id: &str,
) {
    let route = "/api/v1/inventory/product-profiles/sync-weights-from-erp";
    let request_id = headers
        .get("x-request-id")
        .and_then(|value| value.to_str().ok())
        .filter(|value| {
            !value.is_empty()
                && value.len() <= 128
                && value.bytes().all(|byte| {
                    byte.is_ascii_alphanumeric() || matches!(byte, b'.' | b'_' | b':' | b'-')
                })
        });
    let metadata = json!({"method": "POST", "status_code": 403}).to_string();
    if sqlx::query(
        r#"INSERT INTO audit_events
           (occurred_at, company_id, actor_type, actor_id, actor_name_snapshot, action,
            entity_type, entity_id, entity_label_snapshot, outcome, reason, metadata_json,
            source_client, request_id, created_at)
           VALUES (now(), $1, 'user', $2,
                   (SELECT name FROM "user" WHERE id = $2), 'security.access_denied',
                   'route', $3, $3, 'denied', 'HTTP 403', $4, 'web', $5, now())"#,
    )
    .bind(company_id)
    .bind(user_id)
    .bind(route)
    .bind(metadata)
    .bind(request_id)
    .execute(&state.db)
    .await
    .is_err()
    {
        tracing::error!(company_id, user_id, route, "failed to persist access-denied audit event");
    }
}

async fn sync_weights_from_erp(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(query): Query<SyncWeightsQuery>,
) -> Response {
    let subject = match authenticate(&headers, &state).await {
        Ok(subject) => subject,
        Err(error) => return error.into_response(),
    };
    let actor = match authorized_actor(&headers, &state).await {
        Ok(actor) => actor,
        Err(error) => return error.into_response(),
    };
    if !actor.is_superuser {
        match super::require_capability(&state.db, actor.company_id, &subject, "inventory.update")
            .await
        {
            Ok(()) => {}
            Err(error) if error.status() == StatusCode::FORBIDDEN => {
                audit_access_denied(&state, &headers, actor.company_id, &actor.user_id).await;
                return (
                    StatusCode::FORBIDDEN,
                    Json(json!({"detail": "Permissão necessária: inventory.update."})),
                )
                    .into_response();
            }
            Err(error) => return error,
        }
    }

    let overwrite = match parse_overwrite(query.overwrite.as_deref()) {
        Ok(value) => value,
        Err(response) => return response,
    };

    let credentials = match company_credentials(&state.db, actor.company_id).await {
        Ok(Some(credentials)) => credentials,
        Ok(None) => {
            return (
                StatusCode::BAD_REQUEST,
                Json(json!({"detail": "Credenciais ERP não configuradas para esta empresa."})),
            )
                .into_response();
        }
        Err(error) => return error,
    };

    let source = source_for_company(actor.company_id, credentials);
    let erp_rows = match source.dimensions().await {
        Ok(rows) => rows,
        Err(error) => {
            tracing::error!(
                company_id = actor.company_id,
                error = %error,
                "ERP product weights sync failed"
            );
            return internal();
        }
    };

    let merged = normalize_dimensions(erp_rows);
    let scanned = merged.len() as i64;
    let mut created: i64 = 0;
    let mut updated: i64 = 0;

    let mut tx = match state.db.begin().await {
        Ok(tx) => tx,
        Err(_) => return internal(),
    };

    if !merged.is_empty() {
        let skus: Vec<String> = merged.iter().map(|item| item.sku.clone()).collect();
        let existing_rows = match sqlx::query(
            r#"SELECT product_sku AS stored_sku,
                      trim(product_sku) AS sku,
                      weight_kg::float8 AS weight_kg,
                      height_cm::float8 AS height_cm,
                      width_cm::float8 AS width_cm,
                      length_cm::float8 AS length_cm
               FROM product_profiles
               WHERE company_id = $1
                 AND product_sku IS NOT NULL
                 AND trim(product_sku) = ANY($2)
               FOR UPDATE"#,
        )
        .bind(actor.company_id)
        .bind(&skus)
        .fetch_all(&mut *tx)
        .await
        {
            Ok(rows) => rows,
            Err(_) => return internal(),
        };

        let mut profiles_by_sku = HashMap::<String, ExistingProfile>::new();
        for row in existing_rows {
            let Ok(sku) = row.try_get::<String, _>("sku") else {
                return internal();
            };
            let Ok(stored_sku) = row.try_get::<String, _>("stored_sku") else {
                return internal();
            };
            profiles_by_sku.insert(
                sku,
                ExistingProfile {
                    stored_sku,
                    weight_kg: row.try_get("weight_kg").ok().flatten(),
                    height_cm: row.try_get("height_cm").ok().flatten(),
                    width_cm: row.try_get("width_cm").ok().flatten(),
                    length_cm: row.try_get("length_cm").ok().flatten(),
                },
            );
        }

        let now = Utc::now().naive_utc();
        let mut upsert_skus = Vec::new();
        let mut upsert_weights = Vec::new();
        let mut upsert_heights = Vec::new();
        let mut upsert_widths = Vec::new();
        let mut upsert_lengths = Vec::new();
        for item in &merged {
            let Some(existing) = profiles_by_sku.get(&item.sku) else {
                upsert_skus.push(item.sku.as_str());
                upsert_weights.push(item.weight_kg);
                upsert_heights.push(item.height_cm);
                upsert_widths.push(item.width_cm);
                upsert_lengths.push(item.length_cm);
                created += 1;
                continue;
            };

            let (weight_kg, w_changed) =
                merge_dimension(existing.weight_kg, item.weight_kg, overwrite);
            let (height_cm, h_changed) =
                merge_dimension(existing.height_cm, item.height_cm, overwrite);
            let (width_cm, wi_changed) =
                merge_dimension(existing.width_cm, item.width_cm, overwrite);
            let (length_cm, l_changed) =
                merge_dimension(existing.length_cm, item.length_cm, overwrite);

            if w_changed || h_changed || wi_changed || l_changed {
                upsert_skus.push(existing.stored_sku.as_str());
                upsert_weights.push(weight_kg);
                upsert_heights.push(height_cm);
                upsert_widths.push(width_cm);
                upsert_lengths.push(length_cm);
                updated += 1;
            }
        }

        if !upsert_skus.is_empty() {
            if sqlx::query(
                r#"INSERT INTO product_profiles
                   (company_id, product_sku, weight_kg, height_cm, width_cm, length_cm,
                    is_hidden, is_virtual_kit, tax_credit, tags, created_at, updated_at)
                   SELECT $1, t.product_sku, t.weight_kg, t.height_cm, t.width_cm, t.length_cm,
                          false, false, 0, '[]', $7, $7
                   FROM unnest($2::text[], $3::float8[], $4::float8[], $5::float8[], $6::float8[])
                        AS t(product_sku, weight_kg, height_cm, width_cm, length_cm)
                   ON CONFLICT (company_id, product_sku) DO UPDATE SET
                     weight_kg = EXCLUDED.weight_kg,
                     height_cm = EXCLUDED.height_cm,
                     width_cm = EXCLUDED.width_cm,
                     length_cm = EXCLUDED.length_cm,
                     updated_at = EXCLUDED.updated_at"#,
            )
            .bind(actor.company_id)
            .bind(&upsert_skus)
            .bind(&upsert_weights)
            .bind(&upsert_heights)
            .bind(&upsert_widths)
            .bind(&upsert_lengths)
            .bind(now)
            .execute(&mut *tx)
            .await
            .is_err()
            {
                return internal();
            }
        }
    }

    let actor_name: Option<String> =
        sqlx::query_scalar(r#"SELECT name FROM "user" WHERE id = $1"#)
            .bind(&actor.user_id)
            .fetch_optional(&mut *tx)
            .await
            .ok()
            .flatten();

    let changes_json = json!({
        "overwrite": overwrite,
        "scanned": scanned,
        "created": created,
        "updated": updated,
    })
    .to_string();

    let request_id = headers
        .get("x-request-id")
        .and_then(|value| value.to_str().ok())
        .map(|value| value.chars().take(128).collect::<String>());

    if sqlx::query(
        r#"INSERT INTO audit_events
           (occurred_at, company_id, actor_type, actor_id, actor_name_snapshot, action,
            entity_type, outcome, changes_json, source_client, request_id, created_at)
           VALUES (now(), $1, 'user', $2, $3, 'inventory.product_weights_erp_synced',
                   'product_profile', 'success', $4, 'web', $5, now())"#,
    )
    .bind(actor.company_id)
    .bind(&actor.user_id)
    .bind(actor_name)
    .bind(changes_json)
    .bind(request_id)
    .execute(&mut *tx)
    .await
    .is_err()
    {
        return internal();
    }

    if tx.commit().await.is_err() {
        return internal();
    }

    Json(json!({
        "ok": true,
        "scanned": scanned,
        "created": created,
        "updated": updated,
    }))
    .into_response()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_overwrite_booleans_and_rejects_invalid_values() {
        assert!(!parse_overwrite(None).unwrap());
        assert!(parse_overwrite(Some("true")).unwrap());
        assert!(parse_overwrite(Some("1")).unwrap());
        assert!(parse_overwrite(Some("True")).unwrap());
        assert!(!parse_overwrite(Some("false")).unwrap());
        assert!(!parse_overwrite(Some("0")).unwrap());
        assert_eq!(
            parse_overwrite(Some("invalid")).unwrap_err().status(),
            StatusCode::UNPROCESSABLE_ENTITY
        );
    }

    #[test]
    fn normalizes_and_merges_duplicate_sku_rows_without_dropping_order() {
        let rows = vec![
            MaterialDimensions {
                sku: "  ".into(),
                weight_kg: Some(1.0),
                height_cm: None,
                width_cm: None,
                length_cm: None,
            },
            MaterialDimensions {
                sku: "SKU-ZERO".into(),
                weight_kg: Some(0.0),
                height_cm: Some(-5.0),
                width_cm: Some(f64::NAN),
                length_cm: None,
            },
            MaterialDimensions {
                sku: " SKU-A ".into(),
                weight_kg: Some(2.5),
                height_cm: None,
                width_cm: Some(10.0),
                length_cm: None,
            },
            MaterialDimensions {
                sku: "SKU-A".into(),
                weight_kg: Some(9.9),
                height_cm: Some(12.0),
                width_cm: Some(0.0),
                length_cm: Some(20.0),
            },
            MaterialDimensions {
                sku: "SKU-B".into(),
                weight_kg: None,
                height_cm: Some(4.0),
                width_cm: None,
                length_cm: None,
            },
        ];

        let normalized = normalize_dimensions(rows);
        assert_eq!(
            normalized,
            vec![
                NormalizedDimensions {
                    sku: "SKU-A".into(),
                    weight_kg: Some(2.5),
                    height_cm: Some(12.0),
                    width_cm: Some(10.0),
                    length_cm: Some(20.0),
                },
                NormalizedDimensions {
                    sku: "SKU-B".into(),
                    weight_kg: None,
                    height_cm: Some(4.0),
                    width_cm: None,
                    length_cm: None,
                },
            ]
        );
    }

    #[test]
    fn merge_dimension_respects_overwrite_and_idempotency() {
        assert_eq!(merge_dimension(Some(99.0), Some(1.5), false), (Some(99.0), false));
        assert_eq!(merge_dimension(None, Some(1.5), false), (Some(1.5), true));
        assert_eq!(merge_dimension(Some(0.0), Some(1.5), false), (Some(1.5), true));
        assert_eq!(merge_dimension(Some(99.0), Some(1.5), true), (Some(1.5), true));
        assert_eq!(merge_dimension(Some(1.5), Some(1.5), true), (Some(1.5), false));
        assert_eq!(merge_dimension(Some(1.5), None, true), (Some(1.5), false));
    }

    #[cfg(feature = "inventory-sync-fixture")]
    #[test]
    fn parses_fixture_array_or_company_map() {
        let arr = r#"[{"sku":"SKU-1","weight_kg":1.2,"height_cm":null,"width_cm":3.0,"length_cm":4.0}]"#;
        assert_eq!(parse_fixture_dimensions(arr, 1).unwrap().len(), 1);

        let map = r#"{"2":[{"sku":"SKU-2","weight_kg":2.0}]}"#;
        assert!(parse_fixture_dimensions(map, 1).unwrap().is_empty());
        assert_eq!(parse_fixture_dimensions(map, 2).unwrap()[0].sku, "SKU-2");
    }
}
