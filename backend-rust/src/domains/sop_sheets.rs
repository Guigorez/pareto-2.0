//! S&OP sheet and sheet-product CRUD, ported from Python's `sales/sop_router.py`.
//! Matrix and target calculations remain owned by their separate domain slice.
use crate::{authenticate, authorized_company, AppState};
use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Json, Router,
};
use chrono::NaiveDateTime;
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::{Postgres, Row, Transaction};
use std::sync::Arc;

#[derive(Debug)]
enum SopError {
    Unauthorized,
    Forbidden,
    CapabilityRequired,
    NotFound(&'static str),
    Internal,
}
impl IntoResponse for SopError {
    fn into_response(self) -> Response {
        let (s, d) = match self {
            Self::Unauthorized => (
                StatusCode::UNAUTHORIZED,
                "Nao autorizado. Token de autenticacao ausente.".to_owned(),
            ),
            Self::Forbidden => (
                StatusCode::FORBIDDEN,
                "Empresa nao encontrada ou nao autorizada.".to_owned(),
            ),
            Self::CapabilityRequired => (
                StatusCode::FORBIDDEN,
                "Permissão necessária: sales.sop_manage.".to_owned(),
            ),
            Self::NotFound(m) => (StatusCode::NOT_FOUND, m.to_owned()),
            Self::Internal => (
                StatusCode::INTERNAL_SERVER_ERROR,
                "internal server error".to_owned(),
            ),
        };
        (s, Json(json!({"detail":d}))).into_response()
    }
}
type Result<T> = std::result::Result<T, SopError>;

pub(crate) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(
            "/api/v1/sales/sop/sheets",
            get(list_sheets).post(create_sheet),
        )
        .route(
            "/api/v1/sales/sop/sheets/:sheet_id",
            axum::routing::put(update_sheet).delete(delete_sheet),
        )
        .route(
            "/api/v1/sales/sop/sheets/:sheet_id/products",
            get(list_products).post(add_product),
        )
        .route(
            "/api/v1/sales/sop/sheets/:sheet_id/products/reorder",
            axum::routing::put(reorder_products),
        )
        .route(
            "/api/v1/sales/sop/sheets/:sheet_id/products/:material_id",
            axum::routing::delete(remove_product),
        )
        .route(
            "/api/v1/sales/sop/sheets/:sheet_id/products/:material_id/move",
            axum::routing::put(move_product),
        )
        .route(
            "/api/v1/sales/sop/available-products",
            get(available_products),
        )
}

async fn company(h: &HeaderMap, s: &AppState) -> Result<i64> {
    authorized_company(h, s)
        .await
        .map_err(|e| match e.into_response().status() {
            StatusCode::UNAUTHORIZED => SopError::Unauthorized,
            _ => SopError::Forbidden,
        })
}
async fn manage(h: &HeaderMap, s: &AppState, c: i64) -> Result<String> {
    let sub = authenticate(h, s)
        .await
        .map_err(|_| SopError::Unauthorized)?;
    super::supply::require_capability(&s.db, c, &sub, "sales.sop_manage")
        .await
        .map_err(|response| match response.status() {
            StatusCode::FORBIDDEN => SopError::CapabilityRequired,
            _ => SopError::Internal,
        })?;
    sqlx::query_scalar::<_, String>(r#"SELECT u.id FROM account a JOIN "user" u ON u.id=a."userId" WHERE a."accountId"=$1 AND a."providerId"='clerk' LIMIT 1"#)
        .bind(sub).fetch_one(&s.db).await.map_err(|_| SopError::Internal)
}
async fn owned_sheet(s: &AppState, c: i64, id: i32) -> Result<()> {
    let exists = sqlx::query_scalar::<_, bool>(
        "SELECT EXISTS(SELECT 1 FROM sop_sheets WHERE id=$1 AND company_id=$2)",
    )
    .bind(id)
    .bind(c)
    .fetch_one(&s.db)
    .await
    .map_err(|_| SopError::Internal)?;
    if !exists {
        return Err(SopError::NotFound("Sheet not found"));
    }
    Ok(())
}
fn sheet_json(r: &sqlx::postgres::PgRow) -> Value {
    json!({"id":r.get::<i32,_>("id"),"name":r.get::<String,_>("name"),"start_year":r.get::<i32,_>("start_year"),"start_month":r.get::<i32,_>("start_month"),"end_year":r.get::<i32,_>("end_year"),"end_month":r.get::<i32,_>("end_month"),"display_order":r.get::<i32,_>("display_order"),"created_at":r.get::<NaiveDateTime,_>("created_at"),"updated_at":r.get::<NaiveDateTime,_>("updated_at")})
}
fn product_json(r: &sqlx::postgres::PgRow) -> Value {
    json!({"id":r.get::<i32,_>("id"),"sheet_id":r.get::<i32,_>("sheet_id"),"material_id":r.get::<i32,_>("material_id"),"display_order":r.get::<i32,_>("display_order"),"created_at":r.get::<NaiveDateTime,_>("created_at")})
}
async fn audit(
    tx: &mut Transaction<'_, Postgres>,
    c: i64,
    actor: &str,
    action: &str,
    entity: &str,
    id: Option<i32>,
    label: Option<&str>,
    changes: Value,
    request_id: Option<&str>,
) -> Result<()> {
    sqlx::query("INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json,source_client,request_id,created_at) VALUES(now(),$1,'user',$2,(SELECT name FROM \"user\" WHERE id=$2),$3,$4,$5,$6,'success',$7,'web',$8,now())")
        .bind(c).bind(actor).bind(action).bind(entity).bind(id.map(|v|v.to_string())).bind(label).bind(changes.to_string()).bind(request_id).execute(&mut **tx).await.map_err(|_|SopError::Internal)?;
    Ok(())
}
fn rid(h: &HeaderMap) -> Option<&str> {
    h.get("x-request-id").and_then(|v| v.to_str().ok())
}

async fn list_sheets(State(s): State<Arc<AppState>>, h: HeaderMap) -> Result<Json<Vec<Value>>> {
    let c = company(&h, &s).await?;
    let rows = sqlx::query("SELECT * FROM sop_sheets WHERE company_id=$1 ORDER BY display_order")
        .bind(c)
        .fetch_all(&s.db)
        .await
        .map_err(|_| SopError::Internal)?;
    Ok(Json(rows.iter().map(sheet_json).collect()))
}
#[derive(Deserialize)]
struct SheetInput {
    name: String,
    start_year: i32,
    start_month: i32,
    end_year: i32,
    end_month: i32,
}
async fn create_sheet(
    State(s): State<Arc<AppState>>,
    h: HeaderMap,
    Json(i): Json<SheetInput>,
) -> Result<(StatusCode, Json<Value>)> {
    let c = company(&h, &s).await?;
    let actor = manage(&h, &s, c).await?;
    let mut tx = s.db.begin().await.map_err(|_| SopError::Internal)?;
    let r=sqlx::query("INSERT INTO sop_sheets(company_id,name,start_year,start_month,end_year,end_month,display_order,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$6,COALESCE((SELECT max(display_order) FROM sop_sheets WHERE company_id=$1),0)+1,now(),now()) RETURNING *").bind(c).bind(i.name).bind(i.start_year).bind(i.start_month).bind(i.end_year).bind(i.end_month).fetch_one(&mut *tx).await.map_err(|_|SopError::Internal)?;
    let v = sheet_json(&r);
    audit(
        &mut tx,
        c,
        &actor,
        "sales.sop_sheet_created",
        "sop_sheet",
        Some(r.get("id")),
        r.try_get::<String, _>("name").ok().as_deref(),
        json!({"after":sheet_snapshot(&v)}),
        rid(&h),
    )
    .await?;
    tx.commit().await.map_err(|_| SopError::Internal)?;
    Ok((StatusCode::OK, Json(v)))
}
fn sheet_snapshot(v: &Value) -> Value {
    json!({"name":v["name"],"start_year":v["start_year"],"start_month":v["start_month"],"end_year":v["end_year"],"end_month":v["end_month"],"display_order":v["display_order"]})
}
#[derive(Deserialize, Default)]
struct SheetUpdate {
    name: Option<String>,
    start_year: Option<i32>,
    start_month: Option<i32>,
    end_year: Option<i32>,
    end_month: Option<i32>,
    display_order: Option<i32>,
}
async fn update_sheet(
    State(s): State<Arc<AppState>>,
    h: HeaderMap,
    Path(id): Path<i32>,
    Json(i): Json<SheetUpdate>,
) -> Result<Json<Value>> {
    let c = company(&h, &s).await?;
    let actor = manage(&h, &s, c).await?;
    let mut tx = s.db.begin().await.map_err(|_| SopError::Internal)?;
    let r = sqlx::query("SELECT * FROM sop_sheets WHERE id=$1 AND company_id=$2 FOR UPDATE")
        .bind(id)
        .bind(c)
        .fetch_optional(&mut *tx)
        .await
        .map_err(|_| SopError::Internal)?
        .ok_or(SopError::NotFound("Sheet not found"))?;
    let before = sheet_json(&r);
    let after=sqlx::query("UPDATE sop_sheets SET name=COALESCE($3,name),start_year=COALESCE($4,start_year),start_month=COALESCE($5,start_month),end_year=COALESCE($6,end_year),end_month=COALESCE($7,end_month),display_order=COALESCE($8,display_order),updated_at=now() WHERE id=$1 AND company_id=$2 RETURNING *").bind(id).bind(c).bind(i.name.clone()).bind(i.start_year).bind(i.start_month).bind(i.end_year).bind(i.end_month).bind(i.display_order).fetch_one(&mut *tx).await.map_err(|_|SopError::Internal)?;
    let v = sheet_json(&after);
    let mut fields = Vec::new();
    if i.name.is_some() {
        fields.push("name")
    }
    if i.start_year.is_some() {
        fields.push("start_year")
    }
    if i.start_month.is_some() {
        fields.push("start_month")
    }
    if i.end_year.is_some() {
        fields.push("end_year")
    }
    if i.end_month.is_some() {
        fields.push("end_month")
    }
    if i.display_order.is_some() {
        fields.push("display_order")
    }
    fields.sort_unstable();
    audit(
        &mut tx,
        c,
        &actor,
        "sales.sop_sheet_updated",
        "sop_sheet",
        Some(id),
        v["name"].as_str(),
        json!({"fields":fields,"before":sheet_snapshot(&before),"after":sheet_snapshot(&v)}),
        rid(&h),
    )
    .await?;
    tx.commit().await.map_err(|_| SopError::Internal)?;
    Ok(Json(v))
}
async fn delete_sheet(
    State(s): State<Arc<AppState>>,
    h: HeaderMap,
    Path(id): Path<i32>,
) -> Result<Json<Value>> {
    let c = company(&h, &s).await?;
    let actor = manage(&h, &s, c).await?;
    let mut tx = s.db.begin().await.map_err(|_| SopError::Internal)?;
    let r = sqlx::query("SELECT * FROM sop_sheets WHERE id=$1 AND company_id=$2 FOR UPDATE")
        .bind(id)
        .bind(c)
        .fetch_optional(&mut *tx)
        .await
        .map_err(|_| SopError::Internal)?
        .ok_or(SopError::NotFound("Sheet not found"))?;
    let before = sheet_snapshot(&sheet_json(&r));
    let name: String = r.get("name");
    sqlx::query("DELETE FROM sop_sheet_products WHERE sheet_id=$1")
        .bind(id)
        .execute(&mut *tx)
        .await
        .map_err(|_| SopError::Internal)?;
    sqlx::query("DELETE FROM sop_sheets WHERE id=$1 AND company_id=$2")
        .bind(id)
        .bind(c)
        .execute(&mut *tx)
        .await
        .map_err(|_| SopError::Internal)?;
    audit(
        &mut tx,
        c,
        &actor,
        "sales.sop_sheet_deleted",
        "sop_sheet",
        Some(id),
        Some(&name),
        json!({"before":before}),
        rid(&h),
    )
    .await?;
    tx.commit().await.map_err(|_| SopError::Internal)?;
    Ok(Json(json!({"status":"ok"})))
}

async fn list_products(
    State(s): State<Arc<AppState>>,
    h: HeaderMap,
    Path(id): Path<i32>,
) -> Result<Json<Vec<Value>>> {
    let c = company(&h, &s).await?;
    owned_sheet(&s, c, id).await?;
    let rows =
        sqlx::query("SELECT * FROM sop_sheet_products WHERE sheet_id=$1 ORDER BY display_order")
            .bind(id)
            .fetch_all(&s.db)
            .await
            .map_err(|_| SopError::Internal)?;
    Ok(Json(rows.iter().map(product_json).collect()))
}
#[derive(Deserialize)]
struct ProductInput {
    material_id: i32,
}
async fn add_product(
    State(s): State<Arc<AppState>>,
    h: HeaderMap,
    Path(id): Path<i32>,
    Json(i): Json<ProductInput>,
) -> Result<(StatusCode, Json<Value>)> {
    let c = company(&h, &s).await?;
    let actor = manage(&h, &s, c).await?;
    let mut tx = s.db.begin().await.map_err(|_| SopError::Internal)?;
    let sheet = sqlx::query_scalar::<_, i32>(
        "SELECT id FROM sop_sheets WHERE id=$1 AND company_id=$2 FOR UPDATE",
    )
    .bind(id)
    .bind(c)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| SopError::Internal)?
    .ok_or(SopError::NotFound("Sheet not found"))?;
    if let Some(existing) =
        sqlx::query("SELECT * FROM sop_sheet_products WHERE sheet_id=$1 AND material_id=$2")
            .bind(sheet)
            .bind(i.material_id)
            .fetch_optional(&mut *tx)
            .await
            .map_err(|_| SopError::Internal)?
    {
        let value = product_json(&existing);
        tx.commit().await.map_err(|_| SopError::Internal)?;
        return Ok((StatusCode::OK, Json(value)));
    }
    let inserted=sqlx::query("INSERT INTO sop_sheet_products(sheet_id,material_id,display_order,created_at) VALUES($1,$2,COALESCE((SELECT max(display_order) FROM sop_sheet_products WHERE sheet_id=$1),0)+1,now()) ON CONFLICT(sheet_id,material_id) DO NOTHING RETURNING *").bind(sheet).bind(i.material_id).fetch_optional(&mut *tx).await.map_err(|_|SopError::Internal)?;
    let (r, created) = if let Some(r) = inserted {
        (r, true)
    } else {
        (
            sqlx::query("SELECT * FROM sop_sheet_products WHERE sheet_id=$1 AND material_id=$2")
                .bind(id)
                .bind(i.material_id)
                .fetch_one(&mut *tx)
                .await
                .map_err(|_| SopError::Internal)?,
            false,
        )
    };
    let v = product_json(&r);
    if created {
        audit(
            &mut tx,
            c,
            &actor,
            "sales.sop_sheet_product_added",
            "sop_sheet_product",
            Some(r.get("id")),
            Some(&i.material_id.to_string()),
            json!({"after":product_snapshot(&v)}),
            rid(&h),
        )
        .await?;
    }
    tx.commit().await.map_err(|_| SopError::Internal)?;
    Ok((StatusCode::OK, Json(v)))
}
fn product_snapshot(v: &Value) -> Value {
    json!({"sheet_id":v["sheet_id"],"material_id":v["material_id"],"display_order":v["display_order"]})
}
async fn remove_product(
    State(s): State<Arc<AppState>>,
    h: HeaderMap,
    Path((id, mat)): Path<(i32, i32)>,
) -> Result<Json<Value>> {
    let c = company(&h, &s).await?;
    let actor = manage(&h, &s, c).await?;
    owned_sheet(&s, c, id).await?;
    let mut tx = s.db.begin().await.map_err(|_| SopError::Internal)?;
    if let Some(r) = sqlx::query(
        "DELETE FROM sop_sheet_products WHERE sheet_id=$1 AND material_id=$2 RETURNING *",
    )
    .bind(id)
    .bind(mat)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| SopError::Internal)?
    {
        audit(
            &mut tx,
            c,
            &actor,
            "sales.sop_sheet_product_removed",
            "sop_sheet_product",
            Some(r.get("id")),
            Some(&mat.to_string()),
            json!({"before":product_snapshot(&product_json(&r))}),
            rid(&h),
        )
        .await?;
        tx.commit().await.map_err(|_| SopError::Internal)?;
    }
    Ok(Json(json!({"status":"ok"})))
}
#[derive(Deserialize)]
struct Reorder {
    material_ids: Vec<i32>,
}
async fn reorder_products(
    State(s): State<Arc<AppState>>,
    h: HeaderMap,
    Path(id): Path<i32>,
    Json(i): Json<Reorder>,
) -> Result<Json<Value>> {
    let c = company(&h, &s).await?;
    let actor = manage(&h, &s, c).await?;
    owned_sheet(&s, c, id).await?;
    let mut tx = s.db.begin().await.map_err(|_| SopError::Internal)?;
    let mut changed = 0;
    for (idx, mat) in i.material_ids.iter().enumerate() {
        changed += sqlx::query(
            "UPDATE sop_sheet_products SET display_order=$3 WHERE sheet_id=$1 AND material_id=$2",
        )
        .bind(id)
        .bind(mat)
        .bind(idx as i32)
        .execute(&mut *tx)
        .await
        .map_err(|_| SopError::Internal)?
        .rows_affected() as usize;
    }
    audit(
        &mut tx,
        c,
        &actor,
        "sales.sop_sheet_products_reordered",
        "sop_sheet",
        Some(id),
        None,
        json!({"material_count":i.material_ids.len(),"updated_count":changed}),
        rid(&h),
    )
    .await?;
    tx.commit().await.map_err(|_| SopError::Internal)?;
    Ok(Json(json!({"status":"ok"})))
}
#[derive(Deserialize)]
struct Move {
    target_sheet_id: i32,
}
async fn move_product(
    State(s): State<Arc<AppState>>,
    h: HeaderMap,
    Path((id, mat)): Path<(i32, i32)>,
    Json(i): Json<Move>,
) -> Result<Json<Value>> {
    let c = company(&h, &s).await?;
    let actor = manage(&h, &s, c).await?;
    owned_sheet(&s, c, id).await?;
    owned_sheet(&s, c, i.target_sheet_id).await?;
    let mut tx = s.db.begin().await.map_err(|_| SopError::Internal)?;
    let r = sqlx::query(
        "SELECT * FROM sop_sheet_products WHERE sheet_id=$1 AND material_id=$2 FOR UPDATE",
    )
    .bind(id)
    .bind(mat)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| SopError::Internal)?
    .ok_or(SopError::NotFound("Product not found in current sheet"))?;
    let before = product_snapshot(&product_json(&r));
    let duplicate = sqlx::query_scalar::<_, bool>(
        "SELECT EXISTS(SELECT 1 FROM sop_sheet_products WHERE sheet_id=$1 AND material_id=$2)",
    )
    .bind(i.target_sheet_id)
    .bind(mat)
    .fetch_one(&mut *tx)
    .await
    .map_err(|_| SopError::Internal)?;
    if duplicate {
        sqlx::query("DELETE FROM sop_sheet_products WHERE id=$1")
            .bind(r.get::<i32, _>("id"))
            .execute(&mut *tx)
            .await
            .map_err(|_| SopError::Internal)?;
    } else {
        sqlx::query("UPDATE sop_sheet_products SET sheet_id=$2,display_order=COALESCE((SELECT max(display_order) FROM sop_sheet_products WHERE sheet_id=$2),0)+1 WHERE id=$1").bind(r.get::<i32,_>("id")).bind(i.target_sheet_id).execute(&mut *tx).await.map_err(|_|SopError::Internal)?;
    }
    audit(&mut tx,c,&actor,"sales.sop_sheet_product_moved","sop_sheet_product",Some(r.get("id")),Some(&mat.to_string()),json!({"before":before,"source_sheet_id":id,"target_sheet_id":i.target_sheet_id,"removed_as_duplicate":duplicate}),rid(&h)).await?;
    tx.commit().await.map_err(|_| SopError::Internal)?;
    Ok(Json(json!({"status":"ok"})))
}
#[derive(Deserialize)]
struct AvailableQuery {
    sheet_id: i32,
}
async fn available_products(
    State(s): State<Arc<AppState>>,
    h: HeaderMap,
    Query(q): Query<AvailableQuery>,
) -> Result<Json<Vec<Value>>> {
    let c = company(&h, &s).await?;
    owned_sheet(&s, c, q.sheet_id).await?;
    let rows=sqlx::query("SELECT i.material_id,i.product_name,i.sku,i.barcode FROM inventory i WHERE i.company_id=$1 AND NOT EXISTS(SELECT 1 FROM sop_sheet_products sp WHERE sp.sheet_id=$2 AND sp.material_id=i.material_id) AND NOT EXISTS(SELECT 1 FROM product_profiles pp WHERE pp.company_id=$1 AND pp.is_hidden=TRUE AND pp.product_sku=trim(COALESCE(i.sku,''))) ORDER BY i.product_name").bind(c).bind(q.sheet_id).fetch_all(&s.db).await.map_err(|_|SopError::Internal)?;
    Ok(Json(rows.iter().map(|r|json!({"material_id":r.get::<i32,_>("material_id"),"product_name":r.get::<String,_>("product_name"),"sku":r.get::<Option<String>,_>("sku"),"barcode":r.get::<Option<String>,_>("barcode")})).collect()))
}
