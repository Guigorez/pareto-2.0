//! Inventory and purchasing HTTP surface.
//!
//! Paths are intentionally absolute: the integration binary mounts this router
//! without adding a prefix. The SQL predicates in every handler are company
//! scoped; mutating handlers execute a single SQL transaction.

use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{delete, get, patch, post},
    Json, Router,
};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::{PgPool, Row};
use std::sync::Arc;

use crate::{authenticate, authorized_company, AppState};

mod catalogs;
mod extra_routes;
mod product_photos;
mod import_costs;
mod import_taxes;
mod inventory_sync;
mod labels_export;
mod operation_documents;
mod operation_review;
mod purchase_pdf;
mod purchase_simulation;
mod product_catalog;
#[path = "supply/purchase_item_defaults.rs"]
mod purchase_item_defaults;
mod sop_sync;
mod sync_weights;

pub(crate) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .merge(sync_weights::router())
        .merge(extra_routes::router())
        .route("/api/v1/inventory/", get(inventory_list))
        .route("/api/v1/inventory/analytics", get(inventory_analytics))
        .route("/api/v1/inventory/sync/status", get(inventory_sync_status))
        .route(
            "/api/v1/inventory/sync/trigger",
            post(inventory_sync_trigger),
        )
        .route("/api/v1/inventory/product-profiles/catalog", get(catalog))
        .route(
            "/api/v1/inventory/product-profiles/:sku/detail",
            get(sku_detail),
        )
        .route(
            "/api/v1/inventory/product-profiles/:sku",
            get(profile).put(profile_upsert),
        )
        .route(
            "/api/v1/inventory/product-profiles/:sku/history",
            get(history),
        )
        .route(
            "/api/v1/inventory/product-profiles/:sku/movements",
            post(stock_movement),
        )
        .route(
            "/api/v1/inventory/product-profiles/bulk-visibility",
            post(bulk_visibility),
        )
        .route(
            "/api/v1/inventory/product-profiles/weights-batch",
            post(weights_batch),
        )
        .route(
            "/api/v1/inventory/product-groups",
            get(groups).post(group_create),
        )
        .route(
            "/api/v1/inventory/product-groups/:group_id/items",
            get(group_items).post(group_item_create),
        )
        .route(
            "/api/v1/inventory/product-groups/items/:item_id",
            patch(group_item_update).delete(group_item_delete),
        )
        .route(
            "/api/v1/inventory/product-groups/:group_id",
            delete(group_delete),
        )
        .route("/api/v1/purchase/orders", get(orders).post(order_create))
        .route(
            "/api/v1/purchase/orders/:order_id",
            get(order_detail).put(order_update).delete(order_delete),
        )
        .route(
            "/api/v1/purchase/orders/:order_id/recalculate",
            post(order_recalculate),
        )
        .route(
            "/api/v1/purchase/orders/:order_id/items",
            post(order_item_create),
        )
        .route(
            "/api/v1/purchase/orders/:order_id/items/:item_id",
            patch(order_item_update).delete(order_item_delete),
        )
        .route(
            "/api/v1/purchase/operations",
            get(operations).post(operation_create),
        )
        .route(
            "/api/v1/purchase/operations/:operation_id",
            get(operation_detail)
                .patch(operation_update)
                .delete(operation_delete),
        )
        .merge(operation_review::router())
        .merge(purchase_pdf::router())
        .merge(purchase_simulation::router())
        .merge(import_costs::router())
        .merge(import_taxes::router())
        .merge(operation_documents::router())
        .merge(labels_export::router())
        .merge(catalogs::router())
        .merge(product_photos::router())
        .merge(product_catalog::router())
        .merge(sop_sync::router())
}

/// Inventory sync status follows the Python router: the history timestamp and
/// physical stock totals are always scoped to the authenticated company.
async fn inventory_sync_status(State(s): State<Arc<AppState>>, headers: HeaderMap) -> Response {
    let company = match crate::authorized_company(&headers, &s).await {
        Ok(company) => company,
        Err(error) => return error.into_response(),
    };
    let last_sync = sqlx::query_scalar::<_, Option<chrono::NaiveDateTime>>(
        "SELECT MAX(synced_at) FROM inventory_history WHERE company_id=$1",
    )
    .bind(company)
    .fetch_one(&s.db)
    .await;
    let last_sync = match last_sync {
        Ok(value) => value.map(|v| v.format("%Y-%m-%dT%H:%M:%S%.f").to_string()),
        Err(error) => {
            return Json(json!({
                "last_sync": null,
                "total_items": 0,
                "total_value": 0.0,
                "status": format!("error: {error}"),
            }))
            .into_response();
        }
    };
    let totals = sqlx::query(
        r#"SELECT COUNT(*)::bigint AS total_items,
                  COALESCE(SUM(i.quantity * i.cost_price), 0)::float8 AS total_value
           FROM inventory i
           LEFT JOIN product_profiles p
             ON p.company_id=i.company_id AND trim(p.product_sku)=trim(i.sku)
           WHERE i.company_id=$1
             AND COALESCE(p.is_hidden,FALSE)=FALSE
             AND COALESCE(p.is_virtual_kit,FALSE)=FALSE"#,
    )
    .bind(company)
    .fetch_one(&s.db)
    .await;
    match totals {
        Ok(row) => Json(json!({
            "last_sync": last_sync,
            "total_items": row.try_get::<i64, _>("total_items").unwrap_or(0),
            "total_value": row.try_get::<f64, _>("total_value").unwrap_or(0.0),
            "status": "healthy",
        }))
        .into_response(),
        Err(error) => Json(json!({
            "last_sync": null,
            "total_items": 0,
            "total_value": 0.0,
            "status": format!("error: {error}"),
        }))
        .into_response(),
    }
}

async fn inventory_sync_trigger(State(s): State<Arc<AppState>>, headers: HeaderMap) -> Response {
    // Capability grants are resolved against Clerk's subject in `account`.
    // `authorized_actor.user_id` is the internal user id and must not be used
    // as a substitute for that subject.
    let clerk_sub = match authenticate(&headers, &s).await {
        Ok(subject) => subject,
        Err(error) => return error.into_response(),
    };
    let actor = match crate::authorized_actor(&headers, &s).await {
        Ok(actor) => actor,
        Err(error) => return error.into_response(),
    };
    if let Err(error) =
        require_capability(&s.db, actor.company_id, &clerk_sub, "inventory.sync").await
    {
        if error.status() == StatusCode::FORBIDDEN {
            return (
                StatusCode::FORBIDDEN,
                Json(json!({"detail": "Permissão necessária: inventory.sync."})),
            )
                .into_response();
        }
        return error;
    }
    if let Err(error) = queue_inventory_sync(&s.db, actor.company_id).await {
        return error;
    }
    (
        StatusCode::ACCEPTED,
        Json(json!({
            "message": "Inventory sync queued", "status": "queued", "triggered_by": "manual_trigger"
        })),
    )
        .into_response()
}

pub(super) async fn queue_inventory_sync(
    db: &sqlx::PgPool,
    company_id: i64,
) -> Result<tokio::task::JoinHandle<()>, Response> {
    let credentials = match inventory_sync::company_credentials(db, company_id).await? {
        Some(credentials) => credentials,
        None => return Err((
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({
                "detail": "ERP não configurado para a empresa selecionada.", "status": "unavailable"
            })),
        )
            .into_response()),
    };
    let Some(claim) = inventory_sync::CompanySyncClaim::acquire(company_id) else {
        return Err((StatusCode::CONFLICT, Json(json!({
            "detail": "Sincronização de inventário já está ativa para esta empresa.", "status": "already_running"
        }))).into_response());
    };
    let pool = db.clone();
    let source = inventory_sync::source_for_company(company_id, credentials);
    Ok(tokio::spawn(async move {
        let _claim = claim;
        if let Err(error) = inventory_sync::run_worker(&pool, company_id, source.as_ref()).await {
            tracing::error!(company_id, error = %error, "inventory ERP sync failed");
        }
    }))
}

#[derive(Debug, Deserialize)]
struct ListQuery {
    search: Option<String>,
    // Keep the raw query text so validation can reproduce FastAPI/Pydantic's
    // structured 422 response, including invalid integer input.
    limit: Option<String>,
    include_hidden: Option<bool>,
}

fn validated_limit(limit: Option<&str>, default: i64) -> Result<i64, Response> {
    let Some(raw) = limit else { return Ok(default) };
    let parsed = raw.parse::<i64>();
    let error = match parsed {
        Ok(value) if value < 1 => Some(json!({
            "type":"greater_than_equal", "loc":["query","limit"],
            "msg":"Input should be greater than or equal to 1"
        })),
        Ok(value) if value > 2000 => Some(json!({
            "type":"less_than_equal", "loc":["query","limit"],
            "msg":"Input should be less than or equal to 2000"
        })),
        Err(_) => Some(json!({
            "type":"int_parsing", "loc":["query","limit"],
            "msg":"Input should be a valid integer, unable to parse string as an integer"
        })),
        _ => None,
    };
    if let Some(error) = error {
        return Err((
            StatusCode::UNPROCESSABLE_ENTITY,
            Json(
                json!({"message":"Erro de validação","detail":[error],"path":"/api/v1/inventory/"}),
            ),
        )
            .into_response());
    }
    parsed.map_err(|_| internal())
}

async fn ctx(headers: &HeaderMap, state: &AppState) -> Result<i64, Response> {
    // Keep the same JWT validation boundary as the sales router. The company
    // resolver repeats authentication today; the integration layer can replace
    // this with a combined identity resolver without changing route contracts.
    authenticate(headers, state)
        .await
        .map_err(IntoResponse::into_response)?;
    authorized_company(headers, state)
        .await
        .map_err(IntoResponse::into_response)
}

fn bad_request(message: &str) -> Response {
    (StatusCode::BAD_REQUEST, Json(json!({"detail": message}))).into_response()
}
fn forbidden() -> Response {
    (
        StatusCode::FORBIDDEN,
        Json(json!({"detail": "permission denied"})),
    )
        .into_response()
}
fn not_found(message: &str) -> Response {
    (StatusCode::NOT_FOUND, Json(json!({"detail": message}))).into_response()
}
fn internal() -> Response {
    (
        StatusCode::INTERNAL_SERVER_ERROR,
        Json(json!({"detail": "internal server error"})),
    )
        .into_response()
}
fn json_response(value: Value) -> Response {
    Json(value).into_response()
}

pub(super) async fn require_capability(
    pool: &PgPool,
    company_id: i64,
    clerk_sub: &str,
    key: &str,
) -> Result<(), Response> {
    check_capability(pool, company_id, clerk_sub, key, true).await
}

pub(crate) async fn require_explicit_capability(
    pool: &PgPool,
    company_id: i64,
    clerk_sub: &str,
    key: &str,
) -> Result<(), Response> {
    check_capability(pool, company_id, clerk_sub, key, false).await
}

/// Capability authorization against the current Better Auth schema: the
/// `"user"` table has no `role` column, so authority comes from explicit
/// superuser identity plus active grants (and legacy company admins when
/// allowed). Team scoping stays resolved through `active_teams`.
const CAPABILITY_QUERY: &str = r#"
    WITH active_teams AS (
      SELECT otm.team_id
      FROM organization_team_memberships otm
      WHERE otm.company_id=$2 AND otm.user_id=$1 AND otm.is_active
        AND (otm.starts_at IS NULL OR otm.starts_at<=now())
        AND (otm.ends_at IS NULL OR otm.ends_at>now())
      UNION
      SELECT tm.team_id FROM team_members tm
      JOIN team_companies tc ON tc.team_id=tm.team_id
      WHERE tc.company_id=$2 AND tm.user_id=$1
    )
    SELECT (
      EXISTS (
        SELECT 1 FROM user_access_role_assignments ura
        JOIN access_roles ar ON ar.id=ura.role_id AND ar.company_id=ura.company_id AND ar.is_active
        JOIN access_role_capabilities arc ON arc.role_id=ar.id
        JOIN access_capabilities ac ON ac.id=arc.capability_id AND ac.key=$3
        WHERE ura.company_id=$2 AND ura.user_id=$1 AND ura.is_active
          AND (ura.starts_at IS NULL OR ura.starts_at<=now())
          AND (ura.ends_at IS NULL OR ura.ends_at>now())
          AND (ar.default_scope IN ('company','global')
            OR (NOT $4 AND ar.default_scope='team' AND EXISTS (SELECT 1 FROM active_teams)))
      )
      OR EXISTS (
        SELECT 1 FROM user_responsibility_assignments ura
        JOIN operational_responsibilities r ON r.id=ura.responsibility_id
          AND r.company_id=ura.company_id AND r.is_active
        JOIN responsibility_capabilities rc ON rc.responsibility_id=r.id
        JOIN access_capabilities ac ON ac.id=rc.capability_id AND ac.key=$3
        WHERE ura.company_id=$2 AND ura.user_id=$1 AND ura.is_active
          AND ((r.default_scope='team' AND r.team_id IN (SELECT team_id FROM active_teams))
            OR (NOT $4 AND r.default_scope IN ('company','global')))
          AND (ura.starts_at IS NULL OR ura.starts_at<=now())
          AND (ura.ends_at IS NULL OR ura.ends_at>now())
          AND NOT EXISTS (
            SELECT 1 FROM coverage_plans cp JOIN coverage_assignments ca
              ON ca.coverage_plan_id=cp.id
            WHERE cp.company_id=$2 AND cp.absent_user_id=$1 AND cp.status='active'
              AND ca.mode='replace' AND ca.responsibility_id=r.id
              AND cp.starts_at<=now() AND cp.ends_at>now()
          )
      )
      OR EXISTS (
        SELECT 1 FROM coverage_plans cp
        JOIN coverage_assignments ca ON ca.coverage_plan_id=cp.id
        JOIN operational_responsibilities r ON r.id=ca.responsibility_id
          AND r.company_id=cp.company_id AND r.is_active
        JOIN responsibility_capabilities rc ON rc.responsibility_id=r.id
        JOIN access_capabilities ac ON ac.id=rc.capability_id AND ac.key=$3
        WHERE cp.company_id=$2 AND ca.target_user_id=$1 AND cp.status='active'
          AND ca.mode<>'read_only'
          AND ((r.default_scope='team' AND r.team_id IN (SELECT team_id FROM active_teams))
            OR (NOT $4 AND r.default_scope IN ('company','global')))
          AND cp.starts_at<=now() AND cp.ends_at>now()
      )
      OR ($4 AND EXISTS (
        SELECT 1 FROM user_companies uc WHERE uc.company_id=$2 AND uc.user_id=$1
          AND lower(coalesce(uc.role,'')) IN ('admin','administrator','administrador')
      ))
    ) AS allowed
"#;

async fn check_capability(
    pool: &PgPool,
    company_id: i64,
    clerk_sub: &str,
    key: &str,
    allow_legacy_admin: bool,
) -> Result<(), Response> {
    // Resolve Clerk's subject through account -> user before evaluating grants.
    let user = sqlx::query(
        r#"SELECT u.id::text AS user_id, u.email AS email
           FROM "account" a JOIN "user" u ON u.id=a."userId"
           WHERE a."providerId"='clerk' AND a."accountId"=$1
           LIMIT 1"#,
    )
    .bind(clerk_sub)
    .fetch_optional(pool)
    .await
    .map_err(|_| internal())?;
    let Some(user) = user else {
        return Err(forbidden());
    };
    let email: Option<String> = user.try_get("email").map_err(|_| internal())?;
    if crate::is_explicit_superuser_email(email.as_deref()) {
        return Ok(());
    }
    let user_id: String = user.try_get("user_id").map_err(|_| internal())?;
    let result = sqlx::query(CAPABILITY_QUERY)
        .bind(&user_id)
        .bind(company_id)
        .bind(key)
        .bind(allow_legacy_admin)
        .fetch_one(pool)
        .await
        .map_err(|_| internal())?;
    if result.try_get::<bool, _>("allowed").unwrap_or(false) {
        Ok(())
    } else {
        Err(forbidden())
    }
}

async fn inventory_list(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<ListQuery>,
) -> Result<Response, Response> {
    let company = ctx(&headers, &s).await?;
    let limit = validated_limit(q.limit.as_deref(), 100)?;
    let today = chrono::Local::now().date_naive();
    let start = today - chrono::Duration::days(30);
    let rows=sqlx::query(r#"SELECT i.material_id::bigint AS material_id,i.product_name,trim(i.sku) AS sku,i.barcode,i.quantity::float8 AS quantity,i.reserved::float8 AS reserved,coalesce(p.cost_price,i.cost_price)::float8 AS cost_price FROM inventory i LEFT JOIN product_profiles p ON p.company_id=i.company_id AND trim(p.product_sku)=trim(i.sku) WHERE i.company_id=$1 AND NOT EXISTS (SELECT 1 FROM product_profiles h WHERE h.company_id=i.company_id AND trim(h.product_sku)=trim(i.sku) AND h.is_hidden) ORDER BY i.quantity DESC LIMIT $2"#).bind(company).bind(limit).fetch_all(&s.db).await.map_err(|_| internal())?;
    let sales = sqlx::query(r#"SELECT s.issue_date,si.code,si.name,si.quantity::float8 AS quantity,si.price::float8 AS price,s.items,si.sale_id IS NOT NULL AS has_normalized FROM sales s LEFT JOIN sale_items si ON si.sale_id=s.id AND si.company_id=s.company_id WHERE s.company_id=$1 AND s.issue_date BETWEEN $2 AND $3 AND UPPER(TRIM(COALESCE(s.status,''))) NOT LIKE '%CANCEL%' AND UPPER(TRIM(COALESCE(s.status,''))) NOT LIKE '%REFUND%' AND UPPER(TRIM(COALESCE(s.status,''))) NOT LIKE '%REEMBOLS%' AND UPPER(TRIM(COALESCE(s.status,''))) NOT LIKE '%RETURN%' AND UPPER(TRIM(COALESCE(s.status,''))) NOT LIKE '%DEVOLV%' AND UPPER(TRIM(COALESCE(s.status,''))) NOT LIKE '%ESTORN%' AND UPPER(TRIM(COALESCE(s.status,''))) NOT IN ('NOTFOUND','TO_CONFIRM') ORDER BY s.issue_date"#)
        .bind(company).bind(start).bind(today).fetch_all(&s.db).await.map_err(|_| internal())?;
    let transit = sqlx::query(r#"SELECT trim(i.product_sku) AS sku, SUM(i.quantity)::float8 AS quantity FROM purchase_item i JOIN purchase_order po ON po.id=i.order_id AND po.company_id=i.company_id JOIN purchase_import_operation o ON o.id=po.operation_id AND o.company_id=po.company_id WHERE i.company_id=$1 AND i.product_sku IS NOT NULL AND po.status<>'entregue' AND o.status<>'archived' GROUP BY trim(i.product_sku)"#)
        .bind(company).fetch_all(&s.db).await.map_err(|_| internal())?;
    let transit_by_sku: std::collections::HashMap<String, f64> = transit
        .into_iter()
        .filter_map(|r| {
            Some((
                r.try_get::<String, _>("sku").ok()?,
                r.try_get("quantity").ok()?,
            ))
        })
        .collect();
    let mut sales_by_id = std::collections::HashMap::<
        i64,
        (f64, f64, std::collections::HashMap<chrono::NaiveDate, f64>),
    >::new();
    let mut sales_by_sku = std::collections::HashMap::<
        String,
        (f64, f64, std::collections::HashMap<chrono::NaiveDate, f64>),
    >::new();
    let mut sales_by_name = std::collections::HashMap::<
        String,
        (f64, f64, std::collections::HashMap<chrono::NaiveDate, f64>),
    >::new();
    for sale in sales {
        let date: chrono::NaiveDate = sale.try_get("issue_date").unwrap_or(today);
        let normalized_code: Option<String> = sale.try_get("code").ok();
        let normalized_name: Option<String> = sale.try_get("name").ok();
        let normalized_qty: Option<f64> = sale.try_get("quantity").ok();
        let normalized_price: Option<f64> = sale.try_get("price").ok();
        let has_normalized: bool = sale.try_get("has_normalized").unwrap_or(false);
        let mut items = Vec::<Value>::new();
        if has_normalized {
            let qty = normalized_qty.unwrap_or(0.0);
            items.push(json!({"code":normalized_code,"name":normalized_name,"quantity":qty,"price":normalized_price.unwrap_or(0.)}));
        } else if let Ok(raw) = sale.try_get::<String, _>("items") {
            items = serde_json::from_str::<Value>(&raw)
                .ok()
                .and_then(|v| v.as_array().cloned())
                .unwrap_or_default();
        }
        for item in items {
            let qty = item.get("quantity").and_then(Value::as_f64).unwrap_or(0.);
            let revenue = item
                .get("total")
                .and_then(Value::as_f64)
                .filter(|v| *v != 0.)
                .unwrap_or_else(|| item.get("price").and_then(Value::as_f64).unwrap_or(0.) * qty);
            if let Some(code) = item.get("code").and_then(Value::as_str) {
                if let Ok(id) = code.parse::<i64>() {
                    let a = sales_by_id
                        .entry(id)
                        .or_insert_with(|| (0., 0., Default::default()));
                    a.0 += qty;
                    a.1 += revenue;
                    *a.2.entry(date).or_default() += qty;
                }
                let a = sales_by_sku
                    .entry(code.trim().to_owned())
                    .or_insert_with(|| (0., 0., Default::default()));
                a.0 += qty;
                a.1 += revenue;
                *a.2.entry(date).or_default() += qty;
            }
            if let Some(name) = item
                .get("name")
                .and_then(Value::as_str)
                .map(|v| v.trim().to_uppercase())
                .filter(|v| !v.is_empty())
            {
                let a = sales_by_name
                    .entry(name)
                    .or_insert_with(|| (0., 0., Default::default()));
                a.0 += qty;
                a.1 += revenue;
                *a.2.entry(date).or_default() += qty;
            }
        }
    }
    let values: Vec<Value> = rows.into_iter().map(|r| {
        let material_id: i64 = r.try_get("material_id").unwrap_or_default();
        let sku: Option<String> = r.try_get("sku").ok();
        let name: String = r.try_get("product_name").unwrap_or_default();
        let selected = sales_by_id.get(&material_id).or_else(|| sku.as_deref().and_then(|s|sales_by_sku.get(s))).or_else(||sales_by_name.get(&name.trim().to_uppercase()));
        let (sales_period,sales_revenue) = selected.map(|v|(v.0,v.1)).unwrap_or((0.,0.));
        let trend: Vec<f64> = (0..=30).map(|offset| selected.and_then(|v|v.2.get(&(start+chrono::Duration::days(offset))).copied()).unwrap_or(0.)).collect();
        let transit_qty = sku.as_deref().and_then(|s|transit_by_sku.get(s)).copied().unwrap_or(0.);
        json!({"material_id":material_id,"product_name":name,"sku":sku,"barcode":r.try_get::<Option<String>,_>("barcode").ok().flatten(),"quantity":r.try_get::<f64,_>("quantity").ok(),"reserved":r.try_get::<f64,_>("reserved").ok(),"cost_price":r.try_get::<Option<f64>,_>("cost_price").ok().flatten(),"sales_period":sales_period,"sales_revenue":sales_revenue,"transit_qty":transit_qty,"trend":trend})
    }).collect();
    Ok(json_response(json!(values)))
}

/// Mirrors the mounted Python `/inventory/analytics` contract. The window is
/// the local service's `date.today()` minus 30 days through today; GMROI's
/// aggregate intentionally has only a lower bound, as in the Python query.
async fn inventory_analytics(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Response, Response> {
    let company = ctx(&headers, &s).await?;
    let today = chrono::Local::now().date_naive();
    let start = today - chrono::Duration::days(30);

    let totals = sqlx::query(
        "SELECT coalesce(sum(total_value),0)::float8 AS revenue, coalesce(sum(total_cost),0)::float8 AS cogs FROM sales WHERE company_id=$1 AND issue_date >= $2",
    )
    .bind(company).bind(start).fetch_one(&s.db).await.map_err(|_| internal())?;
    let revenue: f64 = totals.try_get("revenue").unwrap_or(0.0);
    let cogs: f64 = totals.try_get("cogs").unwrap_or(0.0);

    let excluded = sqlx::query(
        "SELECT trim(product_sku) AS sku FROM product_profiles WHERE company_id=$1 AND (is_hidden OR is_virtual_kit) AND product_sku IS NOT NULL",
    ).bind(company).fetch_all(&s.db).await.map_err(|_| internal())?;
    let excluded_skus: Vec<String> = excluded
        .into_iter()
        .filter_map(|r| r.try_get("sku").ok())
        .collect();
    let stock = sqlx::query(
        "SELECT coalesce(sum(quantity),0)::float8 AS units, coalesce(sum(quantity * cost_price),0)::float8 AS cost FROM inventory WHERE company_id=$1 AND (sku IS NULL OR trim(sku) <> ALL($2))",
    ).bind(company).bind(&excluded_skus).fetch_one(&s.db).await.map_err(|_| internal())?;
    let stock_units: f64 = stock.try_get("units").unwrap_or(0.0);
    let stock_cost: f64 = stock.try_get("cost").unwrap_or(0.0);

    let sales = sqlx::query(
        r#"SELECT s.id,s.issue_date,s.items,si.code,si.name,
             si.quantity::float8 AS normalized_quantity,si.price::float8 AS normalized_price,
             si.sale_id IS NOT NULL AS has_normalized
           FROM sales s LEFT JOIN sale_items si ON si.company_id=s.company_id AND si.sale_id=s.id
           WHERE s.company_id=$1 AND s.issue_date >= $2 AND s.issue_date <= $3
             AND UPPER(TRIM(COALESCE(s.status,''))) NOT LIKE '%CANCEL%'
             AND UPPER(TRIM(COALESCE(s.status,''))) NOT LIKE '%REFUND%'
             AND UPPER(TRIM(COALESCE(s.status,''))) NOT LIKE '%REEMBOLS%'
             AND UPPER(TRIM(COALESCE(s.status,''))) NOT LIKE '%RETURN%'
             AND UPPER(TRIM(COALESCE(s.status,''))) NOT LIKE '%DEVOLV%'
             AND UPPER(TRIM(COALESCE(s.status,''))) NOT LIKE '%ESTORN%'
             AND UPPER(TRIM(COALESCE(s.status,''))) NOT IN ('NOTFOUND','TO_CONFIRM')"#,
    )
    .bind(company)
    .bind(start)
    .bind(today)
    .fetch_all(&s.db)
    .await
    .map_err(|_| internal())?;

    let mut qty_by_id = std::collections::HashMap::<i64, f64>::new();
    let mut revenue_by_id = std::collections::HashMap::<i64, f64>::new();
    let mut total_sold = 0.0;
    for sale in sales {
        let has_normalized: bool = sale.try_get("has_normalized").unwrap_or(false);
        let items: Value = if has_normalized {
            json!([{
                "code": sale.try_get::<Option<String>, _>("code").ok().flatten(),
                "name": sale.try_get::<Option<String>, _>("name").ok().flatten(),
                "quantity": sale.try_get::<Option<f64>, _>("normalized_quantity").ok().flatten().unwrap_or(0.0),
                "price": sale.try_get::<Option<f64>, _>("normalized_price").ok().flatten().unwrap_or(0.0)
            }])
        } else {
            let raw: String = sale.try_get("items").unwrap_or_default();
            serde_json::from_str(&raw).unwrap_or(json!([]))
        };
        let items = match items {
            Value::Array(items) => items,
            Value::Object(item) => vec![Value::Object(item)],
            _ => Vec::new(),
        };
        for item in items {
            let qty = json_number(item.get("quantity"));
            let price = json_number(item.get("price"));
            total_sold += qty;
            if let Some(code) = item.get("code") {
                let code_text = code
                    .as_str()
                    .map(str::to_owned)
                    .or_else(|| code.as_i64().map(|v| v.to_string()));
                if let Some(id) = code_text.and_then(|v| v.parse::<i64>().ok()) {
                    *qty_by_id.entry(id).or_default() += qty;
                    *revenue_by_id.entry(id).or_default() += qty * price;
                }
            }
        }
    }

    let inventory = sqlx::query(
        "SELECT material_id::bigint AS material_id,trim(sku) AS sku,quantity::float8 AS quantity,cost_price::float8 AS cost_price FROM inventory WHERE company_id=$1",
    ).bind(company).fetch_all(&s.db).await.map_err(|_| internal())?;
    let mut aging = [0.0_f64; 4];
    let mut opportunity = 0.0_f64;
    for item in inventory {
        let sku: Option<String> = item.try_get("sku").ok();
        if sku.as_ref().is_some_and(|sku| excluded_skus.contains(sku)) {
            continue;
        }
        let id: i64 = item.try_get("material_id").unwrap_or_default();
        let quantity: f64 = item.try_get("quantity").unwrap_or(0.0);
        let cost: f64 = item.try_get("cost_price").unwrap_or(0.0);
        let monthly_sales = qty_by_id.get(&id).copied().unwrap_or(0.0);
        let daily_sales = monthly_sales / 30.0;
        let stock_value = quantity * cost;
        let doi = if daily_sales > 0.0 {
            quantity / daily_sales
        } else {
            999.0
        };
        let bucket = if doi <= 30.0 {
            0
        } else if doi <= 90.0 {
            1
        } else if doi <= 180.0 {
            2
        } else {
            3
        };
        aging[bucket] += stock_value;
        if quantity <= 0.0 && monthly_sales > 0.0 {
            let avg_price = revenue_by_id.get(&id).copied().unwrap_or(0.0) / monthly_sales;
            let avg_price = if avg_price == 0.0 {
                cost * 1.5
            } else {
                avg_price
            };
            opportunity += daily_sales * avg_price * 7.0;
        }
    }

    let gross_margin_30d = revenue - cogs;
    let gmroi = if stock_cost > 0.0 {
        gross_margin_30d * 12.0 / stock_cost
    } else {
        0.0
    };
    let gmroi_status = if gmroi > 2.5 {
        "good"
    } else if gmroi < 1.0 {
        "bad"
    } else {
        "neutral"
    };
    let denominator = total_sold + stock_units;
    let sell_through = if denominator > 0.0 {
        total_sold / denominator * 100.0
    } else {
        0.0
    };
    let sell_status = if sell_through > 70.0 {
        "good"
    } else if sell_through < 30.0 {
        "bad"
    } else {
        "neutral"
    };
    let coverage = if total_sold > 0.0 {
        stock_units / (total_sold / 30.0)
    } else {
        0.0
    };
    Ok(json_response(json!({
        "gmroi":{"value":round_to(gmroi,2),"unit":"x","trend":0.0,"status":gmroi_status},
        "sell_through_rate":{"value":round_to(sell_through,1),"unit":"%","trend":0.0,"status":sell_status},
        "opportunity_cost":round_to(opportunity,2),
        "aging_breakdown":{"0-30d":round_to(aging[0],2),"31-90d":round_to(aging[1],2),"91-180d":round_to(aging[2],2),"180d+":round_to(aging[3],2)},
        "total_invested":round_to(stock_cost,2),"stock_coverage":round_to(coverage,2)
    })))
}

fn json_number(value: Option<&Value>) -> f64 {
    value
        .and_then(|v| {
            v.as_f64()
                .or_else(|| v.as_str().and_then(|s| s.parse().ok()))
        })
        .unwrap_or(0.0)
}

fn round_to(value: f64, digits: i32) -> f64 {
    let factor = 10_f64.powi(digits);
    (value * factor).round_ties_even() / factor
}

const CATALOG_SQL: &str = r#"SELECT jsonb_build_object('product_sku',coalesce(p.product_sku,trim(i.sku)),'erp_name',coalesce(i.product_name,''),'display_name',p.display_name,'image_url',p.image_url,'weight_kg',p.weight_kg,'height_cm',p.height_cm,'width_cm',p.width_cm,'length_cm',p.length_cm,'storage_cost_m2',p.storage_cost_m2,'units_per_pallet',p.units_per_pallet,'supplier_name',p.supplier_name,'supplier_moq',p.supplier_moq,'supplier_lead_time',p.supplier_lead_time,'ncm',p.ncm,'ean',p.ean,'qc_score',p.qc_score,'qc_problems',p.qc_problems,'notes',p.notes,'is_hidden',coalesce(p.is_hidden,false),'is_virtual_kit',coalesce(p.is_virtual_kit,false),'quantity',coalesce(i.quantity,0),'reserved',coalesce(i.reserved,0),'cost_price',coalesce(p.cost_price,i.cost_price,0),'shopee_product_id',p.shopee_product_id,'tiktok_product_id',p.tiktok_product_id,'ml_product_id',p.ml_product_id,'tax_credit',coalesce(p.tax_credit,0),'product_group_id',g.id,'product_group_name',g.name,'product_group_code',g.code,'tags',coalesce(p.tags,'[]')) AS item FROM inventory i LEFT JOIN product_profiles p ON p.company_id=i.company_id AND trim(p.product_sku)=trim(i.sku) LEFT JOIN LATERAL (SELECT g.id,g.name,g.code FROM ads_product_group_items gi JOIN ads_product_groups g ON g.id=gi.group_id AND g.company_id=gi.company_id WHERE gi.company_id=coalesce(p.company_id,i.company_id) AND trim(gi.product_sku)=trim(coalesce(p.product_sku,i.sku)) ORDER BY gi.is_primary DESC,g.id LIMIT 1) g ON true WHERE coalesce(p.company_id,i.company_id)=$1 AND ($2 OR NOT coalesce(p.is_hidden,false)) AND ($3='' OR coalesce(p.product_sku,i.sku,'') ILIKE '%'||$3||'%' OR coalesce(p.display_name,i.product_name,'') ILIKE '%'||$3||'%') ORDER BY coalesce(p.display_name,i.product_name,coalesce(p.product_sku,i.sku)) LIMIT $4"#;

async fn catalog(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<ListQuery>,
) -> Result<Response, Response> {
    let company = ctx(&headers, &s).await?;
    let limit = validated_limit(q.limit.as_deref(), 300)?;
    let search = q.search.unwrap_or_default();
    let hidden = q.include_hidden.unwrap_or(false);
    let rows=sqlx::query(CATALOG_SQL).bind(company).bind(hidden).bind(search).bind(limit).fetch_all(&s.db).await.map_err(|_|internal())?;
    Ok(json_response(json!(rows
        .into_iter()
        .filter_map(|r| r.try_get::<Value, _>("item").ok())
        .collect::<Vec<_>>())))
}

async fn sku_detail(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(sku): Path<String>,
) -> Result<Response, Response> {
    let company = ctx(&headers, &s).await?;
    let row=sqlx::query(r#"SELECT jsonb_build_object('product_sku',coalesce(p.product_sku,trim(i.sku)),'erp_name',coalesce(i.product_name,''),'display_name',p.display_name,'image_url',p.image_url,'weight_kg',p.weight_kg,'height_cm',p.height_cm,'width_cm',p.width_cm,'length_cm',p.length_cm,'storage_cost_m2',p.storage_cost_m2,'units_per_pallet',p.units_per_pallet,'supplier_name',p.supplier_name,'supplier_moq',p.supplier_moq,'supplier_lead_time',p.supplier_lead_time,'ncm',p.ncm,'ean',p.ean,'qc_score',p.qc_score,'qc_problems',p.qc_problems,'notes',p.notes,'is_hidden',coalesce(p.is_hidden,false),'is_virtual_kit',coalesce(p.is_virtual_kit,false),'quantity',coalesce(i.quantity,0),'reserved',coalesce(i.reserved,0),'cost_price',coalesce(p.cost_price,i.cost_price,0),'shopee_product_id',p.shopee_product_id,'tiktok_product_id',p.tiktok_product_id,'ml_product_id',p.ml_product_id,'tax_credit',coalesce(p.tax_credit,0),'product_group_id',g.id,'product_group_name',g.name,'product_group_code',g.code,'tags',coalesce(p.tags,'[]')) AS item FROM inventory i FULL JOIN product_profiles p ON p.company_id=i.company_id AND trim(p.product_sku)=trim(i.sku) LEFT JOIN LATERAL (SELECT g.id,g.name,g.code FROM ads_product_group_items gi JOIN ads_product_groups g ON g.id=gi.group_id AND g.company_id=gi.company_id WHERE gi.company_id=$1 AND trim(gi.product_sku)=trim(coalesce(p.product_sku,i.sku)) ORDER BY gi.is_primary DESC,g.id LIMIT 1) g ON true WHERE coalesce(i.company_id,p.company_id)=$1 AND (trim(coalesce(p.product_sku,i.sku))=$2 OR ($2 ~ '^[0-9]+$' AND i.material_id=$2::bigint)) LIMIT 1"#).bind(company).bind(sku.trim()).fetch_optional(&s.db).await.map_err(|_|internal())?;
    Ok(json_response(
        row.and_then(|r| r.try_get("item").ok())
            .unwrap_or(Value::Null),
    ))
}

async fn profile(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(sku): Path<String>,
) -> Result<Response, Response> {
    let c = ctx(&headers, &s).await?;
    let row=sqlx::query("SELECT to_jsonb(p) AS v FROM product_profiles p WHERE p.company_id=$1 AND trim(p.product_sku)=$2").bind(c).bind(sku.trim()).fetch_optional(&s.db).await.map_err(|_|internal())?;
    Ok(json_response(
        row.and_then(|r| r.try_get("v").ok()).unwrap_or(Value::Null),
    ))
}

async fn history(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(sku): Path<String>,
) -> Result<Response, Response> {
    let c = ctx(&headers, &s).await?;
    let rows=sqlx::query("SELECT to_jsonb(h) AS v FROM inventory_item_history h JOIN inventory i ON i.company_id=h.company_id AND i.material_id=h.material_id WHERE h.company_id=$1 AND (trim(i.sku)=$2 OR ($2 ~ '^[0-9]+$' AND i.material_id=$2::bigint)) ORDER BY h.snapshot_date DESC").bind(c).bind(sku.trim()).fetch_all(&s.db).await.map_err(|_|internal())?;
    Ok(json_response(json!(rows
        .into_iter()
        .filter_map(|r| r.try_get::<Value, _>("v").ok())
        .collect::<Vec<_>>())))
}

async fn profile_upsert(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(sku): Path<String>,
    Json(p): Json<Value>,
) -> Result<Response, Response> {
    let c = ctx(&headers, &s).await?;
    let sub = authenticate(&headers, &s)
        .await
        .map_err(IntoResponse::into_response)?;
    require_capability(&s.db, c, &sub, "inventory.update").await?;
    let fields: [(&str, &str); 24] = [
        ("display_name", "text"),
        ("image_url", "text"),
        ("weight_kg", "float8"),
        ("height_cm", "float8"),
        ("width_cm", "float8"),
        ("length_cm", "float8"),
        ("storage_cost_m2", "float8"),
        ("units_per_pallet", "float8"),
        ("supplier_name", "text"),
        ("supplier_moq", "float8"),
        ("supplier_lead_time", "integer"),
        ("ncm", "text"),
        ("ean", "text"),
        ("qc_score", "float8"),
        ("qc_problems", "text"),
        ("notes", "text"),
        ("tax_credit", "float8"),
        ("cost_price", "float8"),
        ("shopee_product_id", "text"),
        ("tiktok_product_id", "text"),
        ("ml_product_id", "text"),
        ("tags", "text"),
        ("is_hidden", "boolean"),
        ("is_virtual_kit", "boolean"),
    ];
    let mut tx = s.db.begin().await.map_err(|_| internal())?;
    sqlx::query("INSERT INTO product_profiles(company_id,product_sku) VALUES($1,$2) ON CONFLICT(company_id,product_sku) DO NOTHING").bind(c).bind(sku.trim()).execute(&mut *tx).await.map_err(|_|internal())?;
    let mut sets = Vec::new();
    for (field, ty) in fields {
        if p.get(field).is_some() {
            sets.push(format!(
                "{field}=CASE WHEN $3 ? '{field}' THEN (($3->>'{field}')::{ty}) ELSE {field} END"
            ));
        }
    }
    if !sets.is_empty() {
        let sql=format!("UPDATE product_profiles SET {},updated_at=now() WHERE company_id=$1 AND product_sku=$2",sets.join(","));
        sqlx::query(&sql)
            .bind(c)
            .bind(sku.trim())
            .bind(&p)
            .execute(&mut *tx)
            .await
            .map_err(|_| internal())?;
    }
    let row=sqlx::query("SELECT to_jsonb(p) AS v FROM product_profiles p WHERE p.company_id=$1 AND p.product_sku=$2").bind(c).bind(sku.trim()).fetch_one(&mut *tx).await.map_err(|_|internal())?;
    tx.commit().await.map_err(|_| internal())?;
    Ok(json_response(row.try_get("v").unwrap_or(Value::Null)))
}

#[derive(Deserialize)]
struct Movement {
    quantity: f64,
    unit_cost: f64,
}
async fn stock_movement(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(sku): Path<String>,
    Json(p): Json<Movement>,
) -> Result<Response, Response> {
    let c = ctx(&headers, &s).await?;
    let sub = authenticate(&headers, &s)
        .await
        .map_err(IntoResponse::into_response)?;
    require_capability(&s.db, c, &sub, "inventory.update").await?;
    if !p.quantity.is_finite() || p.quantity <= 0. || !p.unit_cost.is_finite() || p.unit_cost < 0. {
        return Err(bad_request("quantity must be > 0 and unit_cost >= 0"));
    }
    let mut tx = s.db.begin().await.map_err(|_| internal())?;
    let row=sqlx::query("SELECT material_id,coalesce(sku,$2) AS sku,quantity,cost_price,reserved FROM inventory WHERE company_id=$1 AND (trim(sku)=$2 OR ($2 ~ '^[0-9]+$' AND material_id=$2::bigint)) ORDER BY (trim(sku)=$2) DESC LIMIT 1 FOR UPDATE").bind(c).bind(sku.trim()).fetch_optional(&mut *tx).await.map_err(|_|internal())?.ok_or_else(||not_found("Produto não encontrado no inventário"))?;
    let mid: i64 = row.try_get("material_id").map_err(|_| internal())?;
    let name: String = row.try_get("sku").map_err(|_| internal())?;
    let old: f64 = row.try_get("quantity").unwrap_or(0.);
    let cost: f64 = row.try_get("cost_price").unwrap_or(0.);
    let qty = old + p.quantity;
    let new_cost = if qty > 0. {
        (old * cost + p.quantity * p.unit_cost) / qty
    } else {
        p.unit_cost
    };
    sqlx::query("UPDATE inventory SET quantity=$3,cost_price=$4,synced_at=now() WHERE company_id=$1 AND material_id=$2").bind(c).bind(mid).bind(qty).bind(new_cost).execute(&mut *tx).await.map_err(|_|internal())?;
    sqlx::query("UPDATE product_profiles SET cost_price=$3,updated_at=now() WHERE company_id=$1 AND trim(product_sku)=trim($2)").bind(c).bind(&name).bind(new_cost).execute(&mut *tx).await.map_err(|_|internal())?;
    sqlx::query("INSERT INTO inventory_item_history(company_id,material_id,snapshot_date,quantity,reserved,cost_price,synced_at) VALUES($1,$2,current_date,$3,$4,$5,now()) ON CONFLICT(company_id,material_id,snapshot_date) DO UPDATE SET quantity=EXCLUDED.quantity,reserved=EXCLUDED.reserved,cost_price=EXCLUDED.cost_price,synced_at=now()").bind(c).bind(mid).bind(qty).bind(row.try_get::<f64,_>("reserved").unwrap_or(0.)).bind(new_cost).execute(&mut *tx).await.map_err(|_|internal())?;
    tx.commit().await.map_err(|_| internal())?;
    Ok(json_response(
        json!({"product_sku":name,"quantity_added":p.quantity,"quantity":qty,"cost_price":new_cost}),
    ))
}

async fn bulk_visibility(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(p): Json<Value>,
) -> Result<Response, Response> {
    let c = ctx(&headers, &s).await?;
    let sub = authenticate(&headers, &s)
        .await
        .map_err(IntoResponse::into_response)?;
    require_capability(&s.db, c, &sub, "inventory.manage_visibility").await?;
    let skus: Vec<String> = serde_json::from_value(p.get("skus").cloned().unwrap_or(Value::Null))
        .map_err(|_| bad_request("skus is required"))?;
    let hidden = p
        .get("is_hidden")
        .and_then(Value::as_bool)
        .ok_or_else(|| bad_request("is_hidden is required"))?;
    let r=sqlx::query("UPDATE product_profiles SET is_hidden=$3,updated_at=now() WHERE company_id=$1 AND trim(product_sku)=ANY($2)").bind(c).bind(skus.iter().map(|s|s.trim().to_string()).collect::<Vec<_>>()).bind(hidden).execute(&s.db).await.map_err(|_|internal())?;
    Ok(json_response(
        json!({"ok":true,"updated":r.rows_affected()}),
    ))
}

async fn weights_batch(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(p): Json<Value>,
) -> Result<Response, Response> {
    let c = ctx(&headers, &s).await?;
    let sub = authenticate(&headers, &s)
        .await
        .map_err(IntoResponse::into_response)?;
    require_capability(&s.db, c, &sub, "inventory.update").await?;
    let items = p
        .get("items")
        .and_then(Value::as_array)
        .ok_or_else(|| bad_request("items is required"))?;
    let mut tx = s.db.begin().await.map_err(|_| internal())?;
    let mut count = 0;
    for it in items {
        let sku = it
            .get("product_sku")
            .and_then(Value::as_str)
            .ok_or_else(|| bad_request("product_sku required"))?;
        for field in ["weight_kg", "height_cm", "width_cm", "length_cm"] {
            if let Some(v) = it.get(field).filter(|v| !v.is_null()) {
                let n = v
                    .as_f64()
                    .filter(|x| x.is_finite() && *x >= 0.)
                    .ok_or_else(|| bad_request("dimensions must be non-negative numbers"))?;
                let sql=format!("UPDATE product_profiles SET {field}=$3,updated_at=now() WHERE company_id=$1 AND trim(product_sku)=trim($2)");
                count += sqlx::query(&sql)
                    .bind(c)
                    .bind(sku.trim())
                    .bind(n)
                    .execute(&mut *tx)
                    .await
                    .map_err(|_| internal())?
                    .rows_affected();
            }
        }
    }
    tx.commit().await.map_err(|_| internal())?;
    Ok(json_response(json!({"ok":true,"updated":count})))
}

#[derive(Deserialize)]
struct GroupQuery {
    channel: Option<String>,
    status: Option<String>,
}
async fn groups(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<GroupQuery>,
) -> Result<Response, Response> {
    let c = ctx(&headers, &s).await?;
    let rows=sqlx::query("SELECT to_jsonb(g) AS v FROM ads_product_groups g WHERE company_id=$1 AND ($2::text IS NULL OR channel=$2) AND ($3::text IS NULL OR status=$3) ORDER BY name").bind(c).bind(q.channel.unwrap_or("GLOBAL".into())).bind(q.status.unwrap_or("active".into())).fetch_all(&s.db).await.map_err(|_|internal())?;
    Ok(json_response(json!(rows
        .into_iter()
        .filter_map(|r| r.try_get::<Value, _>("v").ok())
        .collect::<Vec<_>>())))
}

async fn group_items(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(g): Path<i64>,
) -> Result<Response, Response> {
    let c = ctx(&headers, &s).await?;
    let rows=sqlx::query("SELECT to_jsonb(i) AS v FROM ads_product_group_items i JOIN ads_product_groups g ON g.id=i.group_id AND g.company_id=i.company_id WHERE i.company_id=$1 AND i.group_id=$2 ORDER BY i.id").bind(c).bind(g).fetch_all(&s.db).await.map_err(|_|internal())?;
    Ok(json_response(json!(rows
        .into_iter()
        .filter_map(|r| r.try_get::<Value, _>("v").ok())
        .collect::<Vec<_>>())))
}
async fn group_create(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(p): Json<Value>,
) -> Result<Response, Response> {
    let c = ctx(&headers, &s).await?;
    let sub = authenticate(&headers, &s)
        .await
        .map_err(IntoResponse::into_response)?;
    require_capability(&s.db, c, &sub, "inventory.groups_manage").await?;
    let code = p["code"]
        .as_str()
        .ok_or_else(|| bad_request("code required"))?;
    let name = p["name"]
        .as_str()
        .ok_or_else(|| bad_request("name required"))?;
    let row=sqlx::query("INSERT INTO ads_product_groups(company_id,code,name,channel,marketplace,allocation_rule,status,notes,shopee_product_id,tiktok_product_id,ml_product_id) VALUES($1,$2,$3,coalesce($4,'GLOBAL'),$5,coalesce($6,'equal_split'),coalesce($7,'active'),$8,$9,$10,$11) RETURNING to_jsonb(ads_product_groups) AS v").bind(c).bind(code).bind(name).bind(p["channel"].as_str()).bind(p["marketplace"].as_str()).bind(p["allocation_rule"].as_str()).bind(p["status"].as_str()).bind(p["notes"].as_str()).bind(p["shopee_product_id"].as_str()).bind(p["tiktok_product_id"].as_str()).bind(p["ml_product_id"].as_str()).fetch_one(&s.db).await.map_err(|_|internal())?;
    Ok(json_response(row.try_get("v").unwrap_or(Value::Null)))
}

async fn group_item_create(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(g): Path<i64>,
    Json(p): Json<Value>,
) -> Result<Response, Response> {
    let c = ctx(&headers, &s).await?;
    let sub = authenticate(&headers, &s)
        .await
        .map_err(IntoResponse::into_response)?;
    require_capability(&s.db, c, &sub, "inventory.groups_manage").await?;
    let sku = p["product_sku"]
        .as_str()
        .ok_or_else(|| bad_request("product_sku required"))?;
    let mut tx = s.db.begin().await.map_err(|_| internal())?;
    let exists = sqlx::query("SELECT 1 FROM ads_product_groups WHERE id=$1 AND company_id=$2")
        .bind(g)
        .bind(c)
        .fetch_optional(&mut *tx)
        .await
        .map_err(|_| internal())?;
    if exists.is_none() {
        return Err(not_found("Grupo (campanha) nao encontrado"));
    }
    let row=sqlx::query("INSERT INTO ads_product_group_items(company_id,group_id,product_sku,allocation_weight,is_primary) VALUES($1,$2,$3,$4,coalesce($5,false)) RETURNING to_jsonb(ads_product_group_items) AS v").bind(c).bind(g).bind(sku.trim()).bind(p["allocation_weight"].as_f64()).bind(p["is_primary"].as_bool()).fetch_one(&mut *tx).await.map_err(|_|internal())?;
    tx.commit().await.map_err(|_| internal())?;
    Ok(json_response(row.try_get("v").unwrap_or(Value::Null)))
}

async fn group_item_update(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
    Json(p): Json<Value>,
) -> Result<Response, Response> {
    let c = ctx(&headers, &s).await?;
    let sub = authenticate(&headers, &s)
        .await
        .map_err(IntoResponse::into_response)?;
    require_capability(&s.db, c, &sub, "inventory.groups_manage").await?;
    let w = p["allocation_weight"].as_f64();
    let primary = p["is_primary"].as_bool();
    let row=sqlx::query("UPDATE ads_product_group_items SET allocation_weight=coalesce($3,allocation_weight),is_primary=coalesce($4,is_primary),updated_at=now() WHERE company_id=$1 AND id=$2 AND EXISTS(SELECT 1 FROM ads_product_groups g WHERE g.id=group_id AND g.company_id=$1) RETURNING to_jsonb(ads_product_group_items) AS v").bind(c).bind(id).bind(w).bind(primary).fetch_optional(&s.db).await.map_err(|_|internal())?.ok_or_else(||not_found("Item do grupo nao encontrado"))?;
    Ok(json_response(row.try_get("v").unwrap_or(Value::Null)))
}
async fn group_item_delete(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
) -> Result<Response, Response> {
    let c = ctx(&headers, &s).await?;
    let sub = authenticate(&headers, &s)
        .await
        .map_err(IntoResponse::into_response)?;
    require_capability(&s.db, c, &sub, "inventory.groups_manage").await?;
    let r=sqlx::query("DELETE FROM ads_product_group_items i WHERE i.id=$1 AND i.company_id=$2 AND EXISTS(SELECT 1 FROM ads_product_groups g WHERE g.id=i.group_id AND g.company_id=$2)").bind(id).bind(c).execute(&s.db).await.map_err(|_|internal())?;
    if r.rows_affected() == 0 {
        return Err(not_found("Item do grupo nao encontrado"));
    }
    Ok(json_response(json!({"ok":true})))
}
async fn group_delete(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
) -> Result<Response, Response> {
    let c = ctx(&headers, &s).await?;
    let sub = authenticate(&headers, &s)
        .await
        .map_err(IntoResponse::into_response)?;
    require_capability(&s.db, c, &sub, "inventory.groups_manage").await?;
    let mut tx = s.db.begin().await.map_err(|_| internal())?;
    sqlx::query("DELETE FROM ads_product_group_items WHERE company_id=$1 AND group_id=$2")
        .bind(c)
        .bind(id)
        .execute(&mut *tx)
        .await
        .map_err(|_| internal())?;
    let r = sqlx::query("DELETE FROM ads_product_groups WHERE company_id=$1 AND id=$2")
        .bind(c)
        .bind(id)
        .execute(&mut *tx)
        .await
        .map_err(|_| internal())?;
    if r.rows_affected() == 0 {
        return Err(not_found("Grupo (campanha) nao encontrado"));
    }
    tx.commit().await.map_err(|_| internal())?;
    Ok(json_response(json!({"ok":true})))
}

// Purchasing CRUD uses the operation's company as the aggregate boundary.
// The complete Python calculator/import workflow has substantial side effects
// and is intentionally left to the follow-up migration slice.
async fn operations(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Response, Response> {
    let c = ctx(&headers, &s).await?;
    let rows=sqlx::query("SELECT to_jsonb(o) || jsonb_build_object('containers',coalesce((SELECT jsonb_agg(to_jsonb(po) || jsonb_build_object('items',coalesce((SELECT jsonb_agg(to_jsonb(i)) FROM purchase_item i WHERE i.company_id=$1 AND i.order_id=po.id),'[]'::jsonb))) FROM purchase_order po WHERE po.company_id=$1 AND po.operation_id=o.id),'[]'::jsonb),'items',coalesce((SELECT jsonb_agg(to_jsonb(i)) FROM purchase_item i WHERE i.company_id=$1 AND i.operation_id=o.id),'[]'::jsonb)) AS v FROM purchase_import_operation o WHERE o.company_id=$1 ORDER BY o.created_at DESC").bind(c).fetch_all(&s.db).await.map_err(|_|internal())?;
    Ok(json_response(json!(rows
        .into_iter()
        .filter_map(|r| r.try_get::<Value, _>("v").ok())
        .collect::<Vec<_>>())))
}
async fn operation_detail(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
) -> Result<Response, Response> {
    let c = ctx(&headers, &s).await?;
    let row=sqlx::query("SELECT to_jsonb(o) || jsonb_build_object('containers',coalesce((SELECT jsonb_agg(to_jsonb(po) || jsonb_build_object('items',coalesce((SELECT jsonb_agg(to_jsonb(i)) FROM purchase_item i WHERE i.company_id=$1 AND i.order_id=po.id),'[]'::jsonb))) FROM purchase_order po WHERE po.company_id=$1 AND po.operation_id=o.id),'[]'::jsonb),'items',coalesce((SELECT jsonb_agg(to_jsonb(i)) FROM purchase_item i WHERE i.company_id=$1 AND i.operation_id=o.id),'[]'::jsonb)) AS v FROM purchase_import_operation o WHERE o.company_id=$1 AND o.id=$2").bind(c).bind(id).fetch_optional(&s.db).await.map_err(|_|internal())?.ok_or_else(||not_found("Operation not found"))?;
    Ok(json_response(row.try_get("v").unwrap_or(Value::Null)))
}
async fn orders(State(s): State<Arc<AppState>>, headers: HeaderMap) -> Result<Response, Response> {
    let c = ctx(&headers, &s).await?;
    let rows=sqlx::query("SELECT to_jsonb(po)||jsonb_build_object('items',coalesce((SELECT jsonb_agg(to_jsonb(i)) FROM purchase_item i WHERE i.company_id=$1 AND i.order_id=po.id),'[]'::jsonb)) AS v FROM purchase_order po JOIN purchase_import_operation o ON o.id=po.operation_id AND o.company_id=$1 WHERE po.company_id=$1 ORDER BY po.id").bind(c).fetch_all(&s.db).await.map_err(|_|internal())?;
    Ok(json_response(json!(rows
        .into_iter()
        .filter_map(|r| r.try_get::<Value, _>("v").ok())
        .collect::<Vec<_>>())))
}
async fn order_detail(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
) -> Result<Response, Response> {
    let c = ctx(&headers, &s).await?;
    let row=sqlx::query("SELECT to_jsonb(po)||jsonb_build_object('items',coalesce((SELECT jsonb_agg(to_jsonb(i)) FROM purchase_item i WHERE i.company_id=$1 AND i.order_id=po.id),'[]'::jsonb)) AS v FROM purchase_order po JOIN purchase_import_operation o ON o.id=po.operation_id AND o.company_id=$1 WHERE po.company_id=$1 AND po.id=$2").bind(c).bind(id).fetch_optional(&s.db).await.map_err(|_|internal())?.ok_or_else(||not_found("Order not found or access denied"))?;
    Ok(json_response(row.try_get("v").unwrap_or(Value::Null)))
}

async fn order_create(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(p): Json<Value>,
) -> Result<Response, Response> {
    let c = ctx(&headers, &s).await?;
    let sub = authenticate(&headers, &s)
        .await
        .map_err(IntoResponse::into_response)?;
    require_capability(&s.db, c, &sub, "procurement.orders_manage").await?;
    let op = p["operation_id"]
        .as_i64()
        .ok_or_else(|| bad_request("operation_id required"))?;
    let mut tx = s.db.begin().await.map_err(|_| internal())?;
    if sqlx::query("SELECT 1 FROM purchase_import_operation WHERE id=$1 AND company_id=$2")
        .bind(op)
        .bind(c)
        .fetch_optional(&mut *tx)
        .await
        .map_err(|_| internal())?
        .is_none()
    {
        return Err(not_found("Operation not found or access denied"));
    }
    let row=sqlx::query("INSERT INTO purchase_order(company_id,operation_id,name,description,status,supplier,container_type,exchange_rate) VALUES($1,$2,$3,$4,coalesce($5,'negociacao'),$6,coalesce($7,'40_hc'),coalesce($8,1)) RETURNING to_jsonb(purchase_order) AS v").bind(c).bind(op).bind(p["name"].as_str().ok_or_else(||bad_request("name required"))?).bind(p["description"].as_str()).bind(p["status"].as_str()).bind(p["supplier"].as_str()).bind(p["container_type"].as_str()).bind(p["exchange_rate"].as_f64()).fetch_one(&mut *tx).await.map_err(|_|internal())?;
    tx.commit().await.map_err(|_| internal())?;
    Ok(json_response(row.try_get("v").unwrap_or(Value::Null)))
}
async fn order_update(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
    Json(p): Json<Value>,
) -> Result<Response, Response> {
    let c = ctx(&headers, &s).await?;
    let sub = authenticate(&headers, &s)
        .await
        .map_err(IntoResponse::into_response)?;
    require_capability(&s.db, c, &sub, "procurement.orders_manage").await?;
    let name = p["name"]
        .as_str()
        .ok_or_else(|| bad_request("name required"))?;
    let row=sqlx::query("UPDATE purchase_order SET name=$3,description=$4,status=$5,supplier=$6,container_type=$7,exchange_rate=$8,updated_at=now() WHERE company_id=$1 AND id=$2 AND EXISTS(SELECT 1 FROM purchase_import_operation o WHERE o.id=operation_id AND o.company_id=$1) RETURNING to_jsonb(purchase_order) AS v").bind(c).bind(id).bind(name).bind(p["description"].as_str()).bind(p["status"].as_str().unwrap_or("negociacao")).bind(p["supplier"].as_str()).bind(p["container_type"].as_str().unwrap_or("40_hc")).bind(p["exchange_rate"].as_f64().unwrap_or(1.)).fetch_optional(&s.db).await.map_err(|_|internal())?.ok_or_else(||not_found("Order not found or access denied"))?;
    Ok(json_response(row.try_get("v").unwrap_or(Value::Null)))
}
async fn order_delete(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
) -> Result<Response, Response> {
    let c = ctx(&headers, &s).await?;
    let sub = authenticate(&headers, &s)
        .await
        .map_err(IntoResponse::into_response)?;
    require_capability(&s.db, c, &sub, "procurement.orders_manage").await?;
    let mut tx = s.db.begin().await.map_err(|_| internal())?;
    if sqlx::query("SELECT 1 FROM purchase_order po JOIN purchase_import_operation o ON o.id=po.operation_id AND o.company_id=$1 WHERE po.company_id=$1 AND po.id=$2 FOR UPDATE").bind(c).bind(id).fetch_optional(&mut *tx).await.map_err(|_|internal())?.is_none(){return Err(not_found("Order not found or access denied"))}
    sqlx::query("DELETE FROM purchase_item WHERE company_id=$1 AND order_id=$2")
        .bind(c)
        .bind(id)
        .execute(&mut *tx)
        .await
        .map_err(|_| internal())?;
    sqlx::query("DELETE FROM purchase_order WHERE company_id=$1 AND id=$2")
        .bind(c)
        .bind(id)
        .execute(&mut *tx)
        .await
        .map_err(|_| internal())?;
    tx.commit().await.map_err(|_| internal())?;
    Ok((StatusCode::NO_CONTENT, ()).into_response())
}

async fn order_item_create(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
    Json(p): Json<Value>,
) -> Result<Response, Response> {
    let c = ctx(&headers, &s).await?;
    let sub = authenticate(&headers, &s)
        .await
        .map_err(IntoResponse::into_response)?;
    require_capability(&s.db, c, &sub, "procurement.orders_manage").await?;
    let mut tx = s.db.begin().await.map_err(|_| internal())?;
    if sqlx::query("SELECT 1 FROM purchase_order po JOIN purchase_import_operation o ON o.id=po.operation_id AND o.company_id=$1 WHERE po.company_id=$1 AND po.id=$2 FOR UPDATE").bind(c).bind(id).fetch_optional(&mut *tx).await.map_err(|_|internal())?.is_none(){return Err(not_found("Order not found or access denied"))}
    let row=sqlx::query("INSERT INTO purchase_item(company_id,operation_id,order_id,product_name,product_code,product_sku,ncm_code,description,supplier,quantity,unit_exw,unit_fob,quantity_per_carton,carton_quantity) SELECT $1,po.operation_id,$2,$3,$4,$5,coalesce($6,''),$7,$8,$9,coalesce($10,0),coalesce($11,0),coalesce($12,1),coalesce($13,0) FROM purchase_order po WHERE po.company_id=$1 AND po.id=$2 RETURNING to_jsonb(purchase_item) AS v").bind(c).bind(id).bind(p["product_name"].as_str().ok_or_else(||bad_request("product_name required"))?).bind(p["product_code"].as_str()).bind(p["product_sku"].as_str()).bind(p["ncm_code"].as_str()).bind(p["description"].as_str()).bind(p["supplier"].as_str()).bind(p["quantity"].as_i64().ok_or_else(||bad_request("quantity required"))?).bind(p["unit_exw"].as_f64()).bind(p["unit_fob"].as_f64()).bind(p["quantity_per_carton"].as_i64()).bind(p["carton_quantity"].as_i64()).fetch_one(&mut *tx).await.map_err(|_|internal())?;
    recalculate_order_tx(&mut tx, c, id).await?;
    tx.commit().await.map_err(|_| internal())?;
    Ok(json_response(row.try_get("v").unwrap_or(Value::Null)))
}
async fn order_item_update(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((order, item)): Path<(i64, i64)>,
    Json(p): Json<Value>,
) -> Result<Response, Response> {
    let c = ctx(&headers, &s).await?;
    let sub = authenticate(&headers, &s)
        .await
        .map_err(IntoResponse::into_response)?;
    require_capability(&s.db, c, &sub, "procurement.orders_manage").await?;
    let mut tx = s.db.begin().await.map_err(|_| internal())?;
    let changed=sqlx::query("UPDATE purchase_item i SET product_name=coalesce($4,i.product_name),product_sku=coalesce($5,i.product_sku),quantity=coalesce($6,i.quantity),unit_fob=coalesce($7,i.unit_fob) WHERE i.company_id=$1 AND i.order_id=$2 AND i.id=$3 AND EXISTS(SELECT 1 FROM purchase_order po JOIN purchase_import_operation o ON o.id=po.operation_id WHERE po.id=i.order_id AND po.company_id=$1 AND o.company_id=$1)").bind(c).bind(order).bind(item).bind(p["product_name"].as_str()).bind(p["product_sku"].as_str()).bind(p["quantity"].as_i64()).bind(p["unit_fob"].as_f64()).execute(&mut *tx).await.map_err(|_|internal())?;
    if changed.rows_affected() == 0 {
        return Err(not_found("Item not found"));
    }
    recalculate_order_tx(&mut tx, c, order).await?;
    let row=sqlx::query("SELECT to_jsonb(i) AS v FROM purchase_item i WHERE i.company_id=$1 AND i.order_id=$2 AND i.id=$3").bind(c).bind(order).bind(item).fetch_one(&mut *tx).await.map_err(|_|internal())?;
    tx.commit().await.map_err(|_| internal())?;
    Ok(json_response(row.try_get("v").unwrap_or(Value::Null)))
}

async fn order_recalculate(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
) -> Result<Response, Response> {
    let c = ctx(&headers, &s).await?;
    let sub = authenticate(&headers, &s)
        .await
        .map_err(IntoResponse::into_response)?;
    require_capability(&s.db, c, &sub, "procurement.orders_manage").await?;
    let mut tx = s.db.begin().await.map_err(|_| internal())?;
    recalculate_order_tx(&mut tx, c, id).await?;
    let row=sqlx::query("SELECT to_jsonb(po)||jsonb_build_object('items',coalesce((SELECT jsonb_agg(to_jsonb(i)) FROM purchase_item i WHERE i.company_id=$1 AND i.order_id=po.id),'[]'::jsonb)) AS v FROM purchase_order po JOIN purchase_import_operation o ON o.id=po.operation_id AND o.company_id=$1 WHERE po.company_id=$1 AND po.id=$2").bind(c).bind(id).fetch_optional(&mut *tx).await.map_err(|_|internal())?.ok_or_else(||not_found("Order not found or access denied"))?;
    tx.commit().await.map_err(|_| internal())?;
    Ok(json_response(row.try_get("v").unwrap_or(Value::Null)))
}

/// Recalculates the deterministic row subtotal and persisted order aggregates.
/// Import tax allocation remains owned by the Python calculator until its full
/// configuration, variants, and definitive-cost inputs are migrated.
async fn recalculate_order_tx(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    company: i64,
    order: i64,
) -> Result<(), Response> {
    let exists=sqlx::query("SELECT 1 FROM purchase_order po JOIN purchase_import_operation o ON o.id=po.operation_id AND o.company_id=po.company_id WHERE po.company_id=$1 AND po.id=$2")
        .bind(company).bind(order).fetch_optional(&mut **tx).await.map_err(|_|internal())?;
    if exists.is_none() {
        return Err(not_found("Order not found or access denied"));
    }
    sqlx::query("UPDATE purchase_item SET total_fob=round(coalesce(unit_fob,0)*quantity,2),total_exw=round(coalesce(unit_exw,0)*quantity,2),carton_quantity=CASE WHEN coalesce(quantity_per_carton,0)>0 THEN quantity/quantity_per_carton ELSE 0 END,fob_30_percent=round(round(coalesce(unit_fob,0)*quantity,2)*0.30,2),fob_70_percent=round(coalesce(unit_fob,0)*quantity,2)-round(round(coalesce(unit_fob,0)*quantity,2)*0.30,2) WHERE company_id=$1 AND order_id=$2")
        .bind(company).bind(order).execute(&mut **tx).await.map_err(|_|internal())?;
    sqlx::query("UPDATE purchase_order po SET total_products_value=x.total_fob,total_exw=x.total_exw,total_import_cost=x.total_import_cost,final_total_cost=x.final_total_cost,updated_at=now() FROM (SELECT coalesce(sum(total_fob),0) AS total_fob,coalesce(sum(total_exw),0) AS total_exw,coalesce(sum(total_import_cost),0) AS total_import_cost,coalesce(sum(final_total_cost),0) AS final_total_cost FROM purchase_item WHERE company_id=$1 AND order_id=$2) x WHERE po.company_id=$1 AND po.id=$2")
        .bind(company).bind(order).execute(&mut **tx).await.map_err(|_|internal())?;
    Ok(())
}
async fn order_item_delete(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((order, item)): Path<(i64, i64)>,
) -> Result<Response, Response> {
    let c = ctx(&headers, &s).await?;
    let sub = authenticate(&headers, &s)
        .await
        .map_err(IntoResponse::into_response)?;
    require_capability(&s.db, c, &sub, "procurement.orders_manage").await?;
    let r=sqlx::query("DELETE FROM purchase_item i WHERE i.company_id=$1 AND i.order_id=$2 AND i.id=$3 AND EXISTS(SELECT 1 FROM purchase_order po JOIN purchase_import_operation o ON o.id=po.operation_id WHERE po.id=i.order_id AND po.company_id=$1 AND o.company_id=$1)").bind(c).bind(order).bind(item).execute(&s.db).await.map_err(|_|internal())?;
    if r.rows_affected() == 0 {
        return Err(not_found("Item not found"));
    }
    Ok((StatusCode::NO_CONTENT, ()).into_response())
}

async fn operation_create(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(p): Json<Value>,
) -> Result<Response, Response> {
    let c = ctx(&headers, &s).await?;
    let sub = authenticate(&headers, &s)
        .await
        .map_err(IntoResponse::into_response)?;
    require_capability(&s.db, c, &sub, "procurement.operations_manage").await?;
    let row=sqlx::query("INSERT INTO purchase_import_operation(company_id,name,description,invoice_number,incoterms,container_type,status,calculation_mode,exchange_rate,extra_cost) VALUES($1,$2,$3,$4,coalesce($5,'FOB'),coalesce($6,'40_hc'),coalesce($7,'planning'),coalesce($8,'premissas'),coalesce($9,1),coalesce($10,0)) RETURNING to_jsonb(purchase_import_operation) AS v").bind(c).bind(p["name"].as_str().ok_or_else(||bad_request("name required"))?).bind(p["description"].as_str()).bind(p["invoice_number"].as_str()).bind(p["incoterms"].as_str()).bind(p["container_type"].as_str()).bind(p["status"].as_str()).bind(p["calculation_mode"].as_str()).bind(p["exchange_rate"].as_f64()).bind(p["extra_cost"].as_f64()).fetch_one(&s.db).await.map_err(|_|internal())?;
    Ok(json_response(row.try_get("v").unwrap_or(Value::Null)))
}
async fn operation_update(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
    Json(p): Json<Value>,
) -> Result<Response, Response> {
    let c = ctx(&headers, &s).await?;
    let sub = authenticate(&headers, &s)
        .await
        .map_err(IntoResponse::into_response)?;
    require_capability(&s.db, c, &sub, "procurement.operations_manage").await?;
    let row=sqlx::query("UPDATE purchase_import_operation SET name=coalesce($3,name),description=coalesce($4,description),status=coalesce($5,status),exchange_rate=coalesce($6,exchange_rate),updated_at=now() WHERE company_id=$1 AND id=$2 RETURNING to_jsonb(purchase_import_operation) AS v").bind(c).bind(id).bind(p["name"].as_str()).bind(p["description"].as_str()).bind(p["status"].as_str()).bind(p["exchange_rate"].as_f64()).fetch_optional(&s.db).await.map_err(|_|internal())?.ok_or_else(||not_found("Operation not found"))?;
    Ok(json_response(row.try_get("v").unwrap_or(Value::Null)))
}
async fn operation_delete(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
) -> Result<Response, Response> {
    let c = ctx(&headers, &s).await?;
    let sub = authenticate(&headers, &s)
        .await
        .map_err(IntoResponse::into_response)?;
    require_capability(&s.db, c, &sub, "procurement.operations_manage").await?;
    let mut tx = s.db.begin().await.map_err(|_| internal())?;
    if sqlx::query(
        "SELECT 1 FROM purchase_import_operation WHERE id=$1 AND company_id=$2 FOR UPDATE",
    )
    .bind(id)
    .bind(c)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| internal())?
    .is_none()
    {
        return Err(not_found("Operation not found"));
    }
    sqlx::query("DELETE FROM purchase_item WHERE company_id=$1 AND operation_id=$2")
        .bind(c)
        .bind(id)
        .execute(&mut *tx)
        .await
        .map_err(|_| internal())?;
    sqlx::query("DELETE FROM purchase_item i USING purchase_order po WHERE po.id=i.order_id AND po.company_id=$1 AND po.operation_id=$2 AND i.company_id=$1").bind(c).bind(id).execute(&mut *tx).await.map_err(|_|internal())?;
    sqlx::query("DELETE FROM purchase_order WHERE company_id=$1 AND operation_id=$2")
        .bind(c)
        .bind(id)
        .execute(&mut *tx)
        .await
        .map_err(|_| internal())?;
    sqlx::query("DELETE FROM purchase_import_operation WHERE company_id=$1 AND id=$2")
        .bind(c)
        .bind(id)
        .execute(&mut *tx)
        .await
        .map_err(|_| internal())?;
    tx.commit().await.map_err(|_| internal())?;
    Ok(json_response(json!({"ok":true})))
}

#[cfg(test)]
mod tests {
    use axum::http::StatusCode;

    use super::{CAPABILITY_QUERY, CATALOG_SQL, validated_limit};

    #[test]
    fn capability_query_uses_existing_better_auth_schema() {
        // Production `"user"` has no `role` column; referencing it made every
        // capability-guarded supply request fail with 500.
        assert!(!CAPABILITY_QUERY.contains("u.role"));
        assert!(!CAPABILITY_QUERY.contains("\"user\".role"));
        assert!(CAPABILITY_QUERY.contains("user_access_role_assignments"));
        assert!(CAPABILITY_QUERY.contains("user_responsibility_assignments"));
        assert!(CAPABILITY_QUERY.contains("coverage_assignments"));
        assert!(CAPABILITY_QUERY.contains("access_capabilities"));
        assert!(CAPABILITY_QUERY.contains("active_teams"));
        assert!(CAPABILITY_QUERY.contains("ac.key=$3"));
    }

    #[test]
    fn catalog_query_starts_from_inventory() {
        assert!(CATALOG_SQL.contains(
            "FROM inventory i LEFT JOIN product_profiles p ON p.company_id=i.company_id AND trim(p.product_sku)=trim(i.sku)"
        ));
        assert!(!CATALOG_SQL.contains("FULL JOIN"));
    }

    #[test]
    fn inventory_limits_match_python_bounds() {
        assert_eq!(validated_limit(None, 100).unwrap(), 100);
        assert_eq!(validated_limit(Some("1"), 100).unwrap(), 1);
        assert_eq!(validated_limit(Some("2000"), 100).unwrap(), 2000);
        assert_eq!(
            validated_limit(Some("0"), 100).unwrap_err().status(),
            StatusCode::UNPROCESSABLE_ENTITY
        );
        assert!(validated_limit(Some("-1"), 100).is_err());
        assert!(validated_limit(Some("2001"), 100).is_err());
        assert!(validated_limit(Some("abc"), 100).is_err());
    }
}
