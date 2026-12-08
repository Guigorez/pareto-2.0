use axum::{
    extract::{Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use serde::Deserialize;
use serde_json::{json, Map, Value};
use sha2::{Digest, Sha256};
use sqlx::{Postgres, Row, Transaction};
use std::sync::Arc;

use crate::AppState;

type ApiResult = Result<Response, Response>;
const MAX_CATALOG_ROWS: i64 = 200;

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/bot-query/inventory/catalog", get(catalog))
        .route(
            "/api/v1/bot-query/inventory/product",
            get(product).patch(update_product),
        )
        .route(
            "/api/v1/bot-query/inventory/movements",
            post(create_movement),
        )
}

fn fail(status: StatusCode, message: impl Into<String>) -> Response {
    (status, Json(json!({"detail": message.into()}))).into_response()
}

fn internal() -> Response {
    fail(StatusCode::INTERNAL_SERVER_ERROR, "internal server error")
}

fn db<T>(result: Result<T, sqlx::Error>) -> Result<T, Response> {
    result.map_err(|error| {
        tracing::error!(%error, "bot-query inventory operation failed");
        internal()
    })
}

async fn read_company(
    headers: &HeaderMap,
    state: &AppState,
    method: &str,
) -> Result<i64, Response> {
    if headers
        .get("x-company-slug")
        .and_then(|value| value.to_str().ok())
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .is_none()
    {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "x-company-slug explícito é obrigatório.",
        ));
    }
    crate::authorized_company_for_bot_query(headers, state, method)
        .await
        .map_err(IntoResponse::into_response)
}

async fn write_context(headers: &HeaderMap, state: &AppState) -> Result<(i64, String), Response> {
    let company = read_company(headers, state, "PATCH").await?;
    let (subject, _) = crate::authenticate_bot_query(headers, state, "PATCH")
        .await
        .map_err(IntoResponse::into_response)?;
    let actor = crate::resolve_user_id(state, &subject)
        .await
        .map_err(IntoResponse::into_response)?;
    crate::domains::supply::require_explicit_capability(
        &state.db,
        company,
        &subject,
        "inventory.update",
    )
    .await?;
    Ok((company, actor))
}

#[derive(Deserialize)]
struct CatalogQuery {
    search: Option<String>,
    limit: Option<i64>,
    include_hidden: Option<bool>,
}

async fn catalog(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(query): Query<CatalogQuery>,
) -> ApiResult {
    let company = read_company(&headers, &state, "GET").await?;
    let limit = query.limit.unwrap_or(50);
    if !(1..=MAX_CATALOG_ROWS).contains(&limit) {
        return Err(fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            "limit must be between 1 and 300",
        ));
    }
    if query
        .search
        .as_ref()
        .is_some_and(|s| s.trim().is_empty() || s.chars().count() > 120)
    {
        return Err(fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            "search must contain 1 to 120 characters",
        ));
    }
    let search = query.search.map(|s| s.trim().to_lowercase());
    let rows = db(sqlx::query(
        r#"SELECT jsonb_build_object(
          'product_sku',trim(i.sku),'erp_name',trim(i.product_name),
          'display_name',p.display_name,'image_url',p.image_url,
          'weight_kg',coalesce(nullif(p.weight_kg,0),ps.weight_kg),
          'height_cm',coalesce(nullif(p.height_cm,0),ps.height_cm),
          'width_cm',coalesce(nullif(p.width_cm,0),ps.width_cm),
          'length_cm',coalesce(nullif(p.length_cm,0),ps.length_cm),
          'storage_cost_m2',p.storage_cost_m2,'units_per_pallet',p.units_per_pallet,
          'supplier_name',p.supplier_name,'supplier_moq',p.supplier_moq,
          'supplier_lead_time',p.supplier_lead_time,'ncm',p.ncm,
          'ean',coalesce(nullif(p.ean,''),i.barcode),'qc_score',p.qc_score,
          'qc_problems',p.qc_problems,'notes',p.notes,'is_hidden',coalesce(p.is_hidden,false),
          'is_virtual_kit',coalesce(p.is_virtual_kit,false),'quantity',i.quantity,
          'reserved',i.reserved,'cost_price',coalesce(p.cost_price,i.cost_price),
          'shopee_product_id',p.shopee_product_id,'tiktok_product_id',p.tiktok_product_id,
          'ml_product_id',p.ml_product_id,'tax_credit',coalesce(p.tax_credit,0),
          'product_group_id',g.id,'product_group_name',g.name,'product_group_code',g.code,
          'tags',coalesce(p.tags,'[]')) AS item
        FROM inventory i
        LEFT JOIN product_profiles p ON p.company_id=i.company_id AND trim(p.product_sku)=trim(i.sku)
        LEFT JOIN LATERAL (
          SELECT CASE WHEN pi.carton_gross_weight>0 THEN round((pi.carton_gross_weight/greatest(coalesce(pi.quantity_per_carton,1),1))::numeric,3)::float8
                      WHEN pi.unit_gross_weight>0 THEN round((CASE WHEN pi.unit_gross_weight>50 THEN pi.unit_gross_weight/1000.0 ELSE pi.unit_gross_weight END)::numeric,3)::float8 END AS weight_kg,
                 CASE WHEN pi.carton_height>0 THEN round((pi.carton_height/greatest(coalesce(pi.quantity_per_carton,1),1))::numeric,2)::float8 END AS height_cm,
                 nullif(pi.carton_width,0)::float8 AS width_cm,nullif(pi.carton_length,0)::float8 AS length_cm
          FROM purchase_item pi WHERE pi.company_id=i.company_id AND trim(pi.product_sku)=trim(i.sku)
          ORDER BY pi.id DESC LIMIT 1
        ) ps ON true
        LEFT JOIN ads_product_group_items gi ON gi.company_id=i.company_id AND trim(gi.product_sku)=trim(i.sku)
        LEFT JOIN ads_product_groups g ON g.company_id=gi.company_id AND g.id=gi.group_id AND g.status='active'
        WHERE i.company_id=$1 AND i.sku IS NOT NULL AND trim(i.sku)<>''
          AND ($2::boolean OR coalesce(p.is_hidden,false)=false)
          AND ($3::text IS NULL OR lower(trim(i.sku)) LIKE '%'||$3||'%' OR lower(i.product_name) LIKE '%'||$3||'%'
            OR lower(coalesce(p.display_name,'')) LIKE '%'||$3||'%' OR lower(coalesce(g.name,'')) LIKE '%'||$3||'%'
            OR i.material_id::text LIKE '%'||$3||'%')
        ORDER BY i.product_name ASC LIMIT $4"#,
    )
    .bind(company)
    .bind(query.include_hidden.unwrap_or(false))
    .bind(search)
    .bind(limit + 1)
    .fetch_all(&state.db)
    .await)?;
    let has_more = rows.len() > limit as usize;
    let items: Vec<Value> = rows
        .iter()
        .take(limit as usize)
        .map(|r| r.try_get::<Value, _>("item").unwrap_or(Value::Null))
        .collect();
    let count = items.len();
    Ok(Json(json!({"items":items,"count":count,"has_more":has_more})).into_response())
}

#[derive(Deserialize)]
struct ProductQuery {
    sku: String,
}

async fn product(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(query): Query<ProductQuery>,
) -> ApiResult {
    let company = read_company(&headers, &state, "GET").await?;
    let sku = query.sku.trim();
    if sku.is_empty() || sku.chars().count() > 120 {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "sku must contain 1 to 120 characters",
        ));
    }
    let item = db(sqlx::query(
        r#"SELECT jsonb_build_object(
          'product_sku',coalesce(nullif(trim(i.sku),''),trim(p.product_sku)),
          'erp_name',coalesce(nullif(trim(i.product_name),''),p.display_name,trim(p.product_sku)),
          'display_name',p.display_name,'image_url',p.image_url,
          'weight_kg',coalesce(nullif(p.weight_kg,0),ps.weight_kg),
          'height_cm',coalesce(nullif(p.height_cm,0),ps.height_cm),
          'width_cm',coalesce(nullif(p.width_cm,0),ps.width_cm),'length_cm',coalesce(nullif(p.length_cm,0),ps.length_cm),
          'storage_cost_m2',p.storage_cost_m2,'units_per_pallet',p.units_per_pallet,
          'supplier_name',p.supplier_name,'supplier_moq',p.supplier_moq,'supplier_lead_time',p.supplier_lead_time,
          'ncm',p.ncm,'ean',coalesce(nullif(p.ean,''),i.barcode),'qc_score',p.qc_score,'qc_problems',p.qc_problems,
          'notes',p.notes,'is_hidden',coalesce(p.is_hidden,false),'is_virtual_kit',coalesce(p.is_virtual_kit,false),
          'quantity',coalesce(i.quantity,0),'reserved',coalesce(i.reserved,0),
          'cost_price',coalesce(p.cost_price,i.cost_price,0),'shopee_product_id',p.shopee_product_id,
          'tiktok_product_id',p.tiktok_product_id,'ml_product_id',p.ml_product_id,'tax_credit',coalesce(p.tax_credit,0),
          'product_group_id',g.id,'product_group_name',g.name,'product_group_code',g.code,'tags',coalesce(p.tags,'[]')) AS item
        FROM product_profiles p
        LEFT JOIN inventory i ON i.company_id=p.company_id AND trim(i.sku)=trim(p.product_sku)
        LEFT JOIN LATERAL (SELECT CASE WHEN pi.carton_gross_weight>0 THEN round((pi.carton_gross_weight/greatest(coalesce(pi.quantity_per_carton,1),1))::numeric,3)::float8
          WHEN pi.unit_gross_weight>0 THEN round((CASE WHEN pi.unit_gross_weight>50 THEN pi.unit_gross_weight/1000.0 ELSE pi.unit_gross_weight END)::numeric,3)::float8 END AS weight_kg,
          CASE WHEN pi.carton_height>0 THEN round((pi.carton_height/greatest(coalesce(pi.quantity_per_carton,1),1))::numeric,2)::float8 END AS height_cm,
          nullif(pi.carton_width,0)::float8 AS width_cm,nullif(pi.carton_length,0)::float8 AS length_cm
          FROM purchase_item pi WHERE pi.company_id=p.company_id AND trim(pi.product_sku)=trim(p.product_sku) ORDER BY pi.id DESC LIMIT 1) ps ON true
        LEFT JOIN ads_product_group_items gi ON gi.company_id=p.company_id AND trim(gi.product_sku)=trim(p.product_sku)
        LEFT JOIN ads_product_groups g ON g.company_id=gi.company_id AND g.id=gi.group_id AND g.status='active'
        WHERE p.company_id=$1 AND (trim(p.product_sku)=$2 OR EXISTS(
          SELECT 1 FROM inventory ix WHERE ix.company_id=p.company_id AND trim(ix.sku)=trim(p.product_sku)
            AND ix.material_id::text=$2 AND NOT EXISTS(SELECT 1 FROM inventory ie WHERE ie.company_id=ix.company_id AND trim(ie.sku)=$2)))
        UNION ALL
        SELECT jsonb_build_object('product_sku',trim(i.sku),'erp_name',trim(i.product_name),'display_name',NULL,'image_url',NULL,
          'weight_kg',ps.weight_kg,'height_cm',ps.height_cm,'width_cm',ps.width_cm,'length_cm',ps.length_cm,
          'storage_cost_m2',NULL,'units_per_pallet',NULL,'supplier_name',NULL,'supplier_moq',NULL,'supplier_lead_time',NULL,
          'ncm',NULL,'ean',i.barcode,'qc_score',NULL,'qc_problems',NULL,'notes',NULL,'is_hidden',false,'is_virtual_kit',false,
          'quantity',i.quantity,'reserved',i.reserved,'cost_price',i.cost_price,'shopee_product_id',NULL,'tiktok_product_id',NULL,
          'ml_product_id',NULL,'tax_credit',0,'product_group_id',g.id,'product_group_name',g.name,'product_group_code',g.code,'tags','[]') AS item
        FROM inventory i
        LEFT JOIN LATERAL (SELECT CASE WHEN pi.carton_gross_weight>0 THEN round((pi.carton_gross_weight/greatest(coalesce(pi.quantity_per_carton,1),1))::numeric,3)::float8
          WHEN pi.unit_gross_weight>0 THEN round((CASE WHEN pi.unit_gross_weight>50 THEN pi.unit_gross_weight/1000.0 ELSE pi.unit_gross_weight END)::numeric,3)::float8 END AS weight_kg,
          CASE WHEN pi.carton_height>0 THEN round((pi.carton_height/greatest(coalesce(pi.quantity_per_carton,1),1))::numeric,2)::float8 END AS height_cm,
          nullif(pi.carton_width,0)::float8 AS width_cm,nullif(pi.carton_length,0)::float8 AS length_cm
          FROM purchase_item pi WHERE pi.company_id=i.company_id AND trim(pi.product_sku)=trim(i.sku) ORDER BY pi.id DESC LIMIT 1) ps ON true
        LEFT JOIN ads_product_group_items gi ON gi.company_id=i.company_id AND trim(gi.product_sku)=trim(i.sku)
        LEFT JOIN ads_product_groups g ON g.company_id=gi.company_id AND g.id=gi.group_id AND g.status='active'
        WHERE i.company_id=$1 AND (trim(i.sku)=$2 OR (i.material_id::text=$2 AND NOT EXISTS(SELECT 1 FROM inventory ie WHERE ie.company_id=i.company_id AND trim(ie.sku)=$2)))
          AND NOT EXISTS(SELECT 1 FROM product_profiles p WHERE p.company_id=i.company_id AND
            (trim(p.product_sku)=$2 OR (i.material_id::text=$2 AND trim(p.product_sku)=trim(i.sku))))
        LIMIT 1"#,
    )
    .bind(company)
    .bind(sku)
    .fetch_optional(&state.db)
    .await)?;
    match item {
        Some(row) => Ok(Json(db(row.try_get::<Value, _>("item"))?).into_response()),
        None => Err(fail(StatusCode::NOT_FOUND, "Produto não encontrado.")),
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct ProductUpdate {
    sku: String,
    changes: Map<String, Value>,
}

const PROFILE_FIELDS: &[&str] = &[
    "display_name",
    "image_url",
    "weight_kg",
    "height_cm",
    "width_cm",
    "length_cm",
    "storage_cost_m2",
    "units_per_pallet",
    "supplier_name",
    "supplier_moq",
    "supplier_lead_time",
    "ncm",
    "ean",
    "qc_score",
    "qc_problems",
    "notes",
    "tax_credit",
    "cost_price",
    "shopee_product_id",
    "tiktok_product_id",
    "ml_product_id",
    "tags",
    "is_hidden",
    "is_virtual_kit",
];

fn validate_profile_changes(changes: &Map<String, Value>) -> Result<(), Response> {
    if changes.is_empty()
        || changes
            .keys()
            .any(|key| !PROFILE_FIELDS.contains(&key.as_str()))
    {
        return Err(fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Informe campos válidos para editar.",
        ));
    }
    for (key, value) in changes {
        if value.is_null() {
            continue;
        }
        if matches!(key.as_str(), "is_hidden" | "is_virtual_kit") && !value.is_boolean() {
            return Err(fail(
                StatusCode::UNPROCESSABLE_ENTITY,
                format!("{key} must be boolean"),
            ));
        }
        if key == "supplier_lead_time"
            && value
                .as_i64()
                .is_none_or(|v| v < i32::MIN as i64 || v > i32::MAX as i64)
        {
            return Err(fail(
                StatusCode::UNPROCESSABLE_ENTITY,
                "supplier_lead_time must be an integer",
            ));
        }
        if matches!(
            key.as_str(),
            "weight_kg"
                | "height_cm"
                | "width_cm"
                | "length_cm"
                | "storage_cost_m2"
                | "units_per_pallet"
                | "supplier_moq"
                | "qc_score"
                | "tax_credit"
                | "cost_price"
        ) {
            if value.as_f64().is_none_or(|n| !n.is_finite()) {
                return Err(fail(
                    StatusCode::UNPROCESSABLE_ENTITY,
                    format!("{key} must be a finite number"),
                ));
            }
        }
        if !value.is_null()
            && value.as_str().is_none()
            && matches!(
                key.as_str(),
                "display_name"
                    | "image_url"
                    | "supplier_name"
                    | "ncm"
                    | "ean"
                    | "qc_problems"
                    | "notes"
                    | "shopee_product_id"
                    | "tiktok_product_id"
                    | "ml_product_id"
                    | "tags"
            )
        {
            return Err(fail(
                StatusCode::UNPROCESSABLE_ENTITY,
                format!("{key} must be a string or null"),
            ));
        }
    }
    Ok(())
}

async fn update_product(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<ProductUpdate>,
) -> ApiResult {
    let (company, actor) = write_context(&headers, &state).await?;
    let sku = body.sku.trim();
    if sku.is_empty() || sku.chars().count() > 120 {
        return Err(fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            "sku must contain 1 to 120 characters",
        ));
    }
    validate_profile_changes(&body.changes)?;
    let mut tx = db(state.db.begin().await)?;
    let inventory = db(sqlx::query("SELECT material_id,trim(sku) AS sku FROM inventory WHERE company_id=$1 AND (trim(sku)=$2 OR (material_id::text=$2 AND NOT EXISTS(SELECT 1 FROM inventory ie WHERE ie.company_id=$1 AND trim(ie.sku)=$2))) ORDER BY (trim(sku)=$2) DESC NULLS LAST,material_id LIMIT 1 FOR UPDATE")
        .bind(company).bind(sku).fetch_optional(&mut *tx).await)?;
    let actual_sku = inventory
        .as_ref()
        .and_then(|r| r.try_get::<Option<String>, _>("sku").ok().flatten())
        .unwrap_or_else(|| sku.to_owned());
    if inventory.is_none() {
        let exists = db(sqlx::query_scalar::<_,bool>("SELECT EXISTS(SELECT 1 FROM product_profiles WHERE company_id=$1 AND trim(product_sku)=$2)").bind(company).bind(sku).fetch_one(&mut *tx).await)?;
        if !exists {
            return Err(fail(StatusCode::NOT_FOUND, "Produto não encontrado."));
        }
    }
    let before = db(sqlx::query("SELECT to_jsonb(p) - 'company_id' AS value FROM product_profiles p WHERE company_id=$1 AND trim(product_sku)=$2 FOR UPDATE")
        .bind(company).bind(&actual_sku).fetch_optional(&mut *tx).await)?
        .and_then(|r|r.try_get::<Value,_>("value").ok()).unwrap_or(json!({}));
    db(sqlx::query("INSERT INTO product_profiles(company_id,product_sku,is_hidden,is_virtual_kit,tax_credit,tags,created_at,updated_at) VALUES($1,$2,false,false,0,'[]',now(),now()) ON CONFLICT(company_id,product_sku) DO NOTHING")
        .bind(company).bind(&actual_sku).execute(&mut *tx).await)?;

    let mut builder =
        sqlx::QueryBuilder::<Postgres>::new("UPDATE product_profiles SET updated_at=now()");
    for (key, value) in &body.changes {
        if value.is_null() && matches!(key.as_str(), "is_hidden" | "is_virtual_kit") {
            continue;
        }
        builder.push(",").push(key).push("=");
        if value.is_null() && key == "tags" {
            builder.push_bind("[]".to_owned());
        } else if value.is_null() && key == "tax_credit" {
            builder.push_bind(0.0_f64);
        } else if value.is_null()
            && matches!(
                key.as_str(),
                "display_name"
                    | "image_url"
                    | "supplier_name"
                    | "ncm"
                    | "ean"
                    | "qc_problems"
                    | "notes"
                    | "shopee_product_id"
                    | "tiktok_product_id"
                    | "ml_product_id"
                    | "tags"
            )
        {
            builder.push_bind(Option::<String>::None);
        } else if value.is_null() && key == "supplier_lead_time" {
            builder.push_bind(Option::<i32>::None);
        } else if value.is_null() {
            builder.push_bind(Option::<f64>::None);
        } else if let Some(s) = value.as_str() {
            let normalized = if [
                "display_name",
                "image_url",
                "supplier_name",
                "ncm",
                "ean",
                "qc_problems",
                "notes",
                "shopee_product_id",
                "tiktok_product_id",
                "ml_product_id",
            ]
            .contains(&key.as_str())
            {
                if s.trim().is_empty() {
                    None
                } else {
                    Some(s.trim().to_owned())
                }
            } else {
                Some(s.to_owned())
            };
            builder.push_bind(normalized);
        } else if let Some(b) = value.as_bool() {
            builder.push_bind(b);
        } else if let Some(i) = value.as_i64() {
            builder.push_bind(i);
        } else if let Some(n) = value.as_f64() {
            builder.push_bind(n);
        } else {
            builder.push_bind(value.clone());
        }
    }
    builder
        .push(" WHERE company_id=")
        .push_bind(company)
        .push(" AND trim(product_sku)=")
        .push_bind(&actual_sku);
    db(builder.build().execute(&mut *tx).await)?;
    if let Some(cost) = body.changes.get("cost_price").and_then(Value::as_f64) {
        db(
            sqlx::query("UPDATE inventory SET cost_price=$3 WHERE company_id=$1 AND trim(sku)=$2")
                .bind(company)
                .bind(&actual_sku)
                .bind(cost)
                .execute(&mut *tx)
                .await,
        )?;
    }
    let profile = db(sqlx::query("SELECT to_jsonb(p) - 'company_id' AS value FROM product_profiles p WHERE company_id=$1 AND trim(product_sku)=$2")
        .bind(company).bind(&actual_sku).fetch_one(&mut *tx).await)?.try_get::<Value,_>("value").map_err(|_|internal())?;
    let id: i64 = profile
        .get("id")
        .and_then(Value::as_i64)
        .unwrap_or_default();
    audit(
        &mut tx,
        company,
        &actor,
        &headers,
        "inventory.product_profile_updated",
        "product_profile",
        Some(id),
        Some(&actual_sku),
        &json!({"fields":body.changes.keys().collect::<Vec<_>>(),"before":before,"after":profile}),
    )
    .await?;
    db(tx.commit().await)?;
    Ok(Json(profile).into_response())
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct MovementBody {
    sku: String,
    quantity: f64,
    unit_cost: f64,
    idempotency_key: String,
}

async fn create_movement(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<MovementBody>,
) -> ApiResult {
    let (company, actor) = write_context(&headers, &state).await?;
    let sku = body.sku.trim();
    if sku.is_empty()
        || sku.chars().count() > 120
        || body.idempotency_key.len() < 16
        || body.idempotency_key.len() > 128
        || !body
            .idempotency_key
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
    {
        return Err(fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Dados do movimento inválidos.",
        ));
    }
    if !body.quantity.is_finite()
        || body.quantity <= 0.0
        || !body.unit_cost.is_finite()
        || !(0.0..10_000_000_000.0).contains(&body.unit_cost)
    {
        return Err(fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            "quantity deve ser positiva e unit_cost deve estar entre 0 e 10.000.000.000.",
        ));
    }
    let fingerprint = format!(
        "{:x}",
        Sha256::digest(
            serde_json::to_vec(
                &json!({"quantity":body.quantity,"unit_cost":body.unit_cost,"sku":sku})
            )
            .map_err(|_| internal())?
        )
    );
    let mut tx = db(state.db.begin().await)?;
    let reserved = db(sqlx::query("INSERT INTO mcp_write_operations(company_id,operation,idempotency_key,payload_hash,created_at) VALUES($1,'inventory.entry',$2,$3,now()) ON CONFLICT(company_id,operation,idempotency_key) DO NOTHING RETURNING idempotency_key")
        .bind(company).bind(&body.idempotency_key).bind(&fingerprint).fetch_optional(&mut *tx).await)?;
    if reserved.is_none() {
        let existing = db(sqlx::query("SELECT payload_hash,response FROM mcp_write_operations WHERE company_id=$1 AND operation='inventory.entry' AND idempotency_key=$2 FOR UPDATE")
            .bind(company).bind(&body.idempotency_key).fetch_optional(&mut *tx).await)?;
        let Some(existing) = existing else {
            return Err(fail(
                StatusCode::CONFLICT,
                "O estado da operação mudou durante esta tentativa.",
            ));
        };
        let old_hash: String = db(existing.try_get("payload_hash"))?;
        if old_hash != fingerprint {
            return Err(fail(
                StatusCode::CONFLICT,
                "Chave de idempotência já usada com outros dados.",
            ));
        }
        let response: Option<Value> = db(existing.try_get("response"))?;
        if let Some(response) = response {
            db(tx.commit().await)?;
            return Ok((StatusCode::CREATED, Json(response)).into_response());
        }
        return Err(fail(
            StatusCode::LOCKED,
            "Confirme o estado da operação antes de reenviar.",
        ));
    }
    let item = db(sqlx::query("SELECT material_id,trim(sku) AS sku,quantity::float8 AS quantity,cost_price::float8 AS cost_price,reserved FROM inventory WHERE company_id=$1 AND (trim(sku)=$2 OR (ltrim(trim(material_id::text),'0')=ltrim($2,'0') AND length(ltrim($2,'0'))<=10)) ORDER BY (trim(sku)=$2) DESC NULLS LAST,material_id LIMIT 1 FOR UPDATE")
        .bind(company).bind(sku).fetch_optional(&mut *tx).await)?;
    let Some(item) = item else {
        return Err(fail(
            StatusCode::NOT_FOUND,
            "Produto não encontrado no inventário",
        ));
    };
    let material_id: i32 = db(item.try_get("material_id"))?;
    let actual_sku: Option<String> = db(item.try_get("sku"))?;
    let old_quantity: f64 = db(item.try_get("quantity"))?;
    let old_cost: f64 = db(item.try_get("cost_price"))?;
    let new_quantity = old_quantity + body.quantity;
    let new_cost = ((old_quantity * old_cost) + (body.quantity * body.unit_cost)) / new_quantity;
    if !new_quantity.is_finite() || !new_cost.is_finite() {
        return Err(fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            "A entrada gerou saldo ou custo inválido.",
        ));
    }
    db(sqlx::query("UPDATE inventory SET quantity=$3,cost_price=$4,synced_at=now() WHERE company_id=$1 AND material_id=$2")
        .bind(company).bind(material_id).bind(new_quantity).bind(new_cost).execute(&mut *tx).await)?;
    let profile_sku = actual_sku.as_deref().unwrap_or(sku);
    db(sqlx::query("UPDATE product_profiles SET cost_price=$3,updated_at=now() WHERE company_id=$1 AND trim(product_sku)=$2")
        .bind(company).bind(profile_sku).bind(new_cost).execute(&mut *tx).await)?;
    db(sqlx::query("INSERT INTO inventory_item_history(company_id,material_id,snapshot_date,quantity,reserved,cost_price,synced_at) VALUES($1,$2,current_date,$3,$4,$5,now()) ON CONFLICT(company_id,material_id,snapshot_date) DO UPDATE SET quantity=EXCLUDED.quantity,reserved=EXCLUDED.reserved,cost_price=EXCLUDED.cost_price,synced_at=now()")
        .bind(company).bind(material_id).bind(new_quantity).bind(item.try_get::<f64,_>("reserved").unwrap_or(0.0)).bind(new_cost).execute(&mut *tx).await)?;
    let result = json!({"product_sku":profile_sku,"quantity_added":body.quantity,"quantity":new_quantity,"cost_price":new_cost});
    audit(&mut tx, company, &actor, &headers, "inventory.stock_movement_created", "inventory_item", Some(material_id as i64), Some(profile_sku), &json!({"quantity":{"before":old_quantity,"after":new_quantity},"cost_price":{"before":old_cost,"after":new_cost},"quantity_added":body.quantity,"unit_cost":body.unit_cost})).await?;
    db(sqlx::query("UPDATE mcp_write_operations SET response=$4 WHERE company_id=$1 AND operation='inventory.entry' AND idempotency_key=$2 AND payload_hash=$3")
        .bind(company).bind(&body.idempotency_key).bind(&fingerprint).bind(&result).execute(&mut *tx).await)?;
    db(tx.commit().await)?;
    Ok((StatusCode::CREATED, Json(result)).into_response())
}

async fn audit(
    tx: &mut Transaction<'_, Postgres>,
    company: i64,
    actor: &str,
    headers: &HeaderMap,
    action: &str,
    entity_type: &str,
    entity_id: Option<i64>,
    label: Option<&str>,
    changes: &Value,
) -> Result<(), Response> {
    db(sqlx::query("INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,source_client,request_id,created_at) VALUES(now(),$1,'agent',$2,(SELECT name FROM \"user\" WHERE id=$2),$3,$4,$5,$6,'success',$7,'mcp',$8,now())")
        .bind(company).bind(actor).bind(action).bind(entity_type).bind(entity_id.map(|id|id.to_string())).bind(label).bind(changes.to_string()).bind(headers.get("x-request-id").and_then(|v|v.to_str().ok())).execute(&mut **tx).await)?;
    Ok(())
}
