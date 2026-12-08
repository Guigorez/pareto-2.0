use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, patch},
    Json, Router,
};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::{PgPool, Postgres, Row, Transaction};
use std::sync::Arc;

use crate::{authenticate, authorized_company, AppState};

type ApiResult = Result<Response, Response>;
fn fail(status: StatusCode, detail: impl Into<String>) -> Response {
    (status, Json(json!({"detail":detail.into()}))).into_response()
}
fn internal() -> Response {
    fail(StatusCode::INTERNAL_SERVER_ERROR, "internal server error")
}
fn bad(detail: impl Into<String>) -> Response {
    fail(StatusCode::BAD_REQUEST, detail)
}
fn invalid(detail: impl Into<String>) -> Response {
    fail(StatusCode::UNPROCESSABLE_ENTITY, detail)
}
fn missing(detail: &str) -> Response {
    fail(StatusCode::NOT_FOUND, detail)
}
fn db<T>(r: Result<T, sqlx::Error>) -> Result<T, Response> {
    r.map_err(|_| internal())
}
fn response(value: Value) -> Response {
    Json(value).into_response()
}

const GROUP_SNAPSHOT_FIELDS: &[&str] = &[
    "code",
    "name",
    "channel",
    "marketplace",
    "allocation_rule",
    "status",
    "shopee_product_id",
    "tiktok_product_id",
    "ml_product_id",
];
const ITEM_SNAPSHOT_FIELDS: &[&str] =
    &["group_id", "product_sku", "allocation_weight", "is_primary"];
const GROUP_UPDATE_FIELDS: &[&str] = &[
    "name",
    "marketplace",
    "allocation_rule",
    "status",
    "notes",
    "shopee_product_id",
    "tiktok_product_id",
    "ml_product_id",
];
const ITEM_UPDATE_FIELDS: &[&str] = &["allocation_weight", "is_primary"];

struct Audit<'a> {
    company: i64,
    subject: &'a str,
    headers: &'a HeaderMap,
}

impl Audit<'_> {
    async fn record(
        &self,
        tx: &mut Transaction<'_, Postgres>,
        action: &str,
        before: Option<&Value>,
        after: Option<&Value>,
        payload: Option<&Value>,
    ) -> Result<(), Response> {
        let row = after.or(before).ok_or_else(internal)?;
        let (entity, label, snapshot_fields, update_fields) = if row.get("group_id").is_some() {
            (
                "ads_product_group_item",
                row["product_sku"].as_str(),
                ITEM_SNAPSHOT_FIELDS,
                ITEM_UPDATE_FIELDS,
            )
        } else {
            (
                "ads_product_group",
                row["code"].as_str(),
                GROUP_SNAPSHOT_FIELDS,
                GROUP_UPDATE_FIELDS,
            )
        };
        let id = row["id"].as_i64().ok_or_else(internal)?;
        let snapshot = |row: &Value| -> Value {
            Value::Object(
                snapshot_fields
                    .iter()
                    .map(|&key| (key.to_owned(), row[key].clone()))
                    .collect(),
            )
        };
        let mut changes = serde_json::Map::new();
        if let Some(row) = before {
            changes.insert("before".into(), snapshot(row));
        }
        if let Some(row) = after {
            changes.insert("after".into(), snapshot(row));
        }
        if let Some(payload) = payload {
            let mut fields: Vec<_> = update_fields
                .iter()
                .copied()
                .filter(|key| payload.get(*key).is_some())
                .collect();
            fields.sort_unstable();
            changes.insert("fields".into(), json!(fields));
        }
        let actor = db(sqlx::query_scalar::<_, String>(
            r#"SELECT "userId" FROM account WHERE "accountId"=$1 AND "providerId"='clerk'"#,
        )
        .bind(self.subject)
        .fetch_one(&mut **tx)
        .await)?;
        db(sqlx::query(
            r#"INSERT INTO audit_events
               (occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,
                entity_type,entity_id,entity_label_snapshot,outcome,changes_json,source_client,request_id,created_at)
               VALUES (now(),$1,'user',$2,(SELECT name FROM "user" WHERE id=$2),$3,$4,$5,$6,
                       'success',$7,'web',$8,now())"#,
        )
        .bind(self.company).bind(actor).bind(action).bind(entity).bind(id.to_string()).bind(label)
        .bind(Value::Object(changes).to_string())
        .bind(self.headers.get("x-request-id").and_then(|value| value.to_str().ok()))
        .execute(&mut **tx).await)?;
        Ok(())
    }
}

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/ads/groups", get(list_groups).post(create_group))
        .route(
            "/api/v1/ads/groups/:group_id",
            patch(update_group).delete(delete_group),
        )
        .route(
            "/api/v1/ads/groups/:group_id/items",
            get(list_items).post(add_item),
        )
        .route(
            "/api/v1/ads/groups/items/:item_id",
            patch(update_item).delete(delete_item),
        )
}

async fn context(h: &HeaderMap, s: &AppState, manage: bool) -> Result<(i64, String), Response> {
    let company = authorized_company(h, s)
        .await
        .map_err(IntoResponse::into_response)?;
    let subject = authenticate(h, s)
        .await
        .map_err(IntoResponse::into_response)?;
    if manage {
        require_manage(&s.db, company, &subject).await?;
    }
    Ok((company, subject))
}

async fn require_manage(pool: &PgPool, company: i64, subject: &str) -> Result<(), Response> {
    let allowed = db(sqlx::query_scalar::<_, bool>(r#"SELECT
      EXISTS (SELECT 1 FROM account a JOIN "user" u ON u.id=a."userId"
        WHERE a."accountId"=$1 AND a."providerId"='clerk' AND lower(coalesce(u.role,'')) IN ('admin','administrator','administrador'))
      OR EXISTS (SELECT 1 FROM account a JOIN "user" u ON u.id=a."userId"
        JOIN user_access_role_assignments ura ON ura.user_id=u.id
        JOIN access_roles ar ON ar.id=ura.role_id AND ar.company_id=ura.company_id AND ar.is_active
        JOIN access_role_capabilities arc ON arc.role_id=ura.role_id JOIN access_capabilities ac ON ac.id=arc.capability_id
        WHERE a."accountId"=$1 AND a."providerId"='clerk' AND ura.company_id=$2 AND ura.is_active
          AND (ura.starts_at IS NULL OR ura.starts_at<=now()) AND (ura.ends_at IS NULL OR ura.ends_at>now())
          AND ar.default_scope IN ('company','global') AND ac.key='marketing.ads_groups_manage')
      OR EXISTS (SELECT 1 FROM account a JOIN "user" u ON u.id=a."userId"
        JOIN user_responsibility_assignments ura ON ura.user_id=u.id AND ura.company_id=$2 AND ura.is_active
        JOIN operational_responsibilities r ON r.id=ura.responsibility_id AND r.company_id=ura.company_id AND r.is_active AND r.default_scope='team'
        JOIN responsibility_capabilities rc ON rc.responsibility_id=r.id JOIN access_capabilities ac ON ac.id=rc.capability_id
        WHERE a."accountId"=$1 AND a."providerId"='clerk' AND ac.key='marketing.ads_groups_manage'
          AND (ura.starts_at IS NULL OR ura.starts_at<=now()) AND (ura.ends_at IS NULL OR ura.ends_at>now())
          AND (r.team_id IN (SELECT team_id FROM organization_team_memberships WHERE company_id=$2 AND user_id=u.id AND is_active)
            OR r.team_id IN (SELECT tm.team_id FROM team_members tm JOIN team_companies tc ON tc.team_id=tm.team_id WHERE tc.company_id=$2 AND tm.user_id=u.id)))"#)
        .bind(subject).bind(company).fetch_one(pool).await)?;
    if allowed {
        Ok(())
    } else {
        Err(fail(
            StatusCode::FORBIDDEN,
            "permission denied: marketing.ads_groups_manage",
        ))
    }
}

#[derive(Deserialize)]
struct Filters {
    channel: Option<String>,
    status: Option<String>,
}
async fn list_groups(
    State(s): State<Arc<AppState>>,
    h: HeaderMap,
    Query(q): Query<Filters>,
) -> ApiResult {
    let (c, _) = context(&h, &s, false).await?;
    let rows=db(sqlx::query("SELECT to_jsonb(g)-'company_id' v FROM ads_product_groups g WHERE company_id=$1 AND ($2::text IS NULL OR channel=upper($2)) AND ($3::text IS NULL OR status=$3) ORDER BY name")
        .bind(c).bind(q.channel).bind(q.status).fetch_all(&s.db).await)?;
    Ok(response(json!(rows
        .iter()
        .map(|r| r.try_get::<Value, _>("v").unwrap_or(Value::Null))
        .collect::<Vec<_>>())))
}
fn str_field<'a>(p: &'a Value, k: &str) -> Option<&'a str> {
    p.get(k).and_then(Value::as_str)
}
fn opt_str(p: &Value, k: &str) -> Option<String> {
    p.get(k).and_then(Value::as_str).map(str::to_owned)
}
fn validate_group(p: &Value, create: bool) -> Result<(), Response> {
    for key in ["code", "name"] {
        if create && str_field(p, key).is_none() {
            return Err(invalid(format!("{key} required")));
        }
    }
    if let Some(v) = str_field(p, "allocation_rule") {
        if ![
            "equal_split",
            "by_revenue",
            "by_orders",
            "by_units",
            "manual_weight",
        ]
        .contains(&v)
        {
            return Err(invalid("Input should be 'equal_split', 'by_revenue', 'by_orders', 'by_units' or 'manual_weight'"));
        }
    }
    Ok(())
}
async fn create_group(
    State(s): State<Arc<AppState>>,
    h: HeaderMap,
    Json(p): Json<Value>,
) -> ApiResult {
    let (c, subject) = context(&h, &s, true).await?;
    validate_group(&p, true)?;
    let code = str_field(&p, "code").unwrap().trim().to_uppercase();
    let name = str_field(&p, "name").unwrap().trim();
    if code.is_empty() || name.is_empty() {
        return Err(bad("code and name must not be empty"));
    }
    let mut tx = db(s.db.begin().await)?;
    let duplicate=db(sqlx::query_scalar::<_,bool>("SELECT EXISTS(SELECT 1 FROM ads_product_groups WHERE company_id=$1 AND upper(trim(code))=$2 AND channel=upper(coalesce($3,'GLOBAL')))").bind(c).bind(&code).bind(str_field(&p,"channel")).fetch_one(&mut *tx).await)?;
    if duplicate {
        return Err(bad("Ja existe um grupo ADS com esse codigo nesse canal"));
    }
    let row=db(sqlx::query("INSERT INTO ads_product_groups(company_id,code,name,channel,marketplace,allocation_rule,status,notes,shopee_product_id,tiktok_product_id,ml_product_id,created_at,updated_at) VALUES($1,$2,$3,upper(coalesce($4,'GLOBAL')),upper($5),coalesce($6,'equal_split'),coalesce($7,'active'),$8,$9,$10,$11,timezone('UTC',now()),timezone('UTC',now())) RETURNING to_jsonb(ads_product_groups)-'company_id' v")
        .bind(c).bind(code).bind(name).bind(str_field(&p,"channel")).bind(opt_str(&p,"marketplace")).bind(str_field(&p,"allocation_rule")).bind(str_field(&p,"status")).bind(opt_str(&p,"notes")).bind(opt_str(&p,"shopee_product_id").map(|v|v.trim().to_owned())).bind(opt_str(&p,"tiktok_product_id").map(|v|v.trim().to_owned())).bind(opt_str(&p,"ml_product_id").map(|v|v.trim().to_owned())).fetch_one(&mut *tx).await)?;
    let row: Value = db(row.try_get("v"))?;
    Audit {
        company: c,
        subject: &subject,
        headers: &h,
    }
    .record(&mut tx, "sales.ads_group_created", None, Some(&row), None)
    .await?;
    tx.commit().await.map_err(|_| internal())?;
    Ok(response(row))
}
async fn update_group(
    State(s): State<Arc<AppState>>,
    h: HeaderMap,
    Path(id): Path<i32>,
    Json(p): Json<Value>,
) -> ApiResult {
    let (c, subject) = context(&h, &s, true).await?;
    validate_group(&p, false)?;
    let mut tx = db(s.db.begin().await)?;
    let before: Value = db(sqlx::query_scalar(
        "SELECT to_jsonb(g) FROM ads_product_groups g WHERE company_id=$1 AND id=$2 FOR UPDATE",
    )
    .bind(c)
    .bind(id)
    .fetch_optional(&mut *tx)
    .await)?
    .ok_or_else(|| missing("Grupo ADS n?o encontrado"))?;

    let row=db(sqlx::query("UPDATE ads_product_groups SET name=CASE WHEN $3 THEN btrim($4) ELSE name END,marketplace=CASE WHEN $5 THEN upper($6) ELSE marketplace END,allocation_rule=CASE WHEN $7 THEN $8 ELSE allocation_rule END,status=CASE WHEN $9 THEN $10 ELSE status END,notes=CASE WHEN $11 THEN $12 ELSE notes END,shopee_product_id=CASE WHEN $13 THEN nullif(btrim($14),'') ELSE shopee_product_id END,tiktok_product_id=CASE WHEN $15 THEN nullif(btrim($16),'') ELSE tiktok_product_id END,ml_product_id=CASE WHEN $17 THEN nullif(btrim($18),'') ELSE ml_product_id END,updated_at=now() WHERE company_id=$1 AND id=$2 RETURNING to_jsonb(ads_product_groups)-'company_id' v")
        .bind(c).bind(id).bind(p.get("name").is_some_and(|v|!v.is_null())).bind(str_field(&p,"name")).bind(p.get("marketplace").is_some()).bind(str_field(&p,"marketplace")).bind(p.get("allocation_rule").is_some_and(|v|!v.is_null())).bind(str_field(&p,"allocation_rule")).bind(p.get("status").is_some_and(|v|!v.is_null())).bind(str_field(&p,"status")).bind(p.get("notes").is_some()).bind(str_field(&p,"notes")).bind(p.get("shopee_product_id").is_some()).bind(str_field(&p,"shopee_product_id")).bind(p.get("tiktok_product_id").is_some()).bind(str_field(&p,"tiktok_product_id")).bind(p.get("ml_product_id").is_some()).bind(str_field(&p,"ml_product_id")).fetch_optional(&mut *tx).await)?.ok_or_else(||missing("Grupo ADS nao encontrado"))?;
    let row: Value = db(row.try_get("v"))?;
    Audit {
        company: c,
        subject: &subject,
        headers: &h,
    }
    .record(
        &mut tx,
        "sales.ads_group_updated",
        Some(&before),
        Some(&row),
        Some(&p),
    )
    .await?;
    tx.commit().await.map_err(|_| internal())?;
    Ok(response(row))
}
async fn list_items(State(s): State<Arc<AppState>>, h: HeaderMap, Path(g): Path<i32>) -> ApiResult {
    let (c, _) = context(&h, &s, false).await?;
    let rows=db(sqlx::query("SELECT to_jsonb(i)-'company_id' v FROM ads_product_group_items i JOIN ads_product_groups g ON g.id=i.group_id AND g.company_id=i.company_id WHERE i.company_id=$1 AND i.group_id=$2 ORDER BY i.is_primary DESC,i.product_sku").bind(c).bind(g).fetch_all(&s.db).await)?;
    Ok(response(json!(rows
        .iter()
        .map(|r| r.try_get::<Value, _>("v").unwrap_or(Value::Null))
        .collect::<Vec<_>>())))
}
async fn add_item(
    State(s): State<Arc<AppState>>,
    h: HeaderMap,
    Path(g): Path<i32>,
    Json(p): Json<Value>,
) -> ApiResult {
    let (c, subject) = context(&h, &s, true).await?;
    let sku = str_field(&p, "product_sku")
        .ok_or_else(|| bad("product_sku required"))?
        .trim();
    if sku.is_empty() {
        return Err(bad("product_sku must not be empty"));
    }
    let mut tx = db(s.db.begin().await)?;
    let exists = db(sqlx::query_scalar::<_, bool>(
        "SELECT EXISTS(SELECT 1 FROM ads_product_groups WHERE id=$1 AND company_id=$2)",
    )
    .bind(g)
    .bind(c)
    .fetch_one(&mut *tx)
    .await)?;
    if !exists {
        return Err(bad("Grupo ADS nao encontrado"));
    }
    let duplicate=db(sqlx::query_scalar::<_,bool>("SELECT EXISTS(SELECT 1 FROM ads_product_group_items WHERE company_id=$1 AND group_id=$2 AND trim(product_sku)=$3)").bind(c).bind(g).bind(sku).fetch_one(&mut *tx).await)?;
    if duplicate {
        return Err(bad("SKU ja vinculado a esse grupo"));
    }
    if p["is_primary"].as_bool() == Some(true) {
        db(sqlx::query("UPDATE ads_product_group_items SET is_primary=false,updated_at=now() WHERE company_id=$1 AND group_id=$2 AND is_primary").bind(c).bind(g).execute(&mut *tx).await)?;
    }
    let row=db(sqlx::query("INSERT INTO ads_product_group_items(company_id,group_id,product_sku,allocation_weight,is_primary,created_at,updated_at) VALUES($1,$2,$3,$4,coalesce($5,false),timezone('UTC',now()),timezone('UTC',now())) RETURNING to_jsonb(ads_product_group_items)-'company_id' v").bind(c).bind(g).bind(sku).bind(p["allocation_weight"].as_f64()).bind(p["is_primary"].as_bool()).fetch_one(&mut *tx).await)?;
    let row: Value = db(row.try_get("v"))?;
    Audit {
        company: c,
        subject: &subject,
        headers: &h,
    }
    .record(
        &mut tx,
        "sales.ads_group_item_created",
        None,
        Some(&row),
        None,
    )
    .await?;
    tx.commit().await.map_err(|_| internal())?;
    Ok(response(row))
}
async fn update_item(
    State(s): State<Arc<AppState>>,
    h: HeaderMap,
    Path(id): Path<i32>,
    Json(p): Json<Value>,
) -> ApiResult {
    let (c, subject) = context(&h, &s, true).await?;
    let mut tx = db(s.db.begin().await)?;
    let before: Value = db(sqlx::query_scalar(
        "SELECT to_jsonb(i) FROM ads_product_group_items i WHERE company_id=$1 AND id=$2 FOR UPDATE",
    ).bind(c).bind(id).fetch_optional(&mut *tx).await)?
        .ok_or_else(|| missing("Item do grupo ADS n?o encontrado"))?;
    let group = before["group_id"].as_i64().ok_or_else(internal)?;
    if p["is_primary"].as_bool() == Some(true) {
        db(sqlx::query("UPDATE ads_product_group_items SET is_primary=false,updated_at=now() WHERE company_id=$1 AND group_id=$2 AND id<>$3 AND is_primary").bind(c).bind(group).bind(id).execute(&mut *tx).await)?;
    }
    let row=db(sqlx::query("UPDATE ads_product_group_items SET allocation_weight=coalesce($3,allocation_weight),is_primary=coalesce($4,is_primary),updated_at=now() WHERE company_id=$1 AND id=$2 RETURNING to_jsonb(ads_product_group_items)-'company_id' v").bind(c).bind(id).bind(p["allocation_weight"].as_f64()).bind(p["is_primary"].as_bool()).fetch_one(&mut *tx).await)?;
    let row: Value = db(row.try_get("v"))?;
    Audit {
        company: c,
        subject: &subject,
        headers: &h,
    }
    .record(
        &mut tx,
        "sales.ads_group_item_updated",
        Some(&before),
        Some(&row),
        Some(&p),
    )
    .await?;
    tx.commit().await.map_err(|_| internal())?;
    Ok(response(row))
}
async fn delete_item(
    State(s): State<Arc<AppState>>,
    h: HeaderMap,
    Path(id): Path<i32>,
) -> ApiResult {
    let (c, subject) = context(&h, &s, true).await?;
    let mut tx = db(s.db.begin().await)?;
    let before: Value = db(sqlx::query_scalar(
        "SELECT to_jsonb(i) FROM ads_product_group_items i WHERE company_id=$1 AND id=$2 FOR UPDATE",
    ).bind(c).bind(id).fetch_optional(&mut *tx).await)?
        .ok_or_else(|| missing("Item do grupo ADS n?o encontrado"))?;
    db(
        sqlx::query("DELETE FROM ads_product_group_items WHERE company_id=$1 AND id=$2")
            .bind(c)
            .bind(id)
            .execute(&mut *tx)
            .await,
    )?;
    Audit {
        company: c,
        subject: &subject,
        headers: &h,
    }
    .record(
        &mut tx,
        "sales.ads_group_item_deleted",
        Some(&before),
        None,
        None,
    )
    .await?;
    tx.commit().await.map_err(|_| internal())?;
    Ok(response(json!({"ok":true})))
}
async fn delete_group(
    State(s): State<Arc<AppState>>,
    h: HeaderMap,
    Path(id): Path<i32>,
) -> ApiResult {
    let (c, subject) = context(&h, &s, true).await?;
    let mut tx = db(s.db.begin().await)?;
    let before: Value = db(sqlx::query_scalar(
        "SELECT to_jsonb(g) FROM ads_product_groups g WHERE company_id=$1 AND id=$2 FOR UPDATE",
    )
    .bind(c)
    .bind(id)
    .fetch_optional(&mut *tx)
    .await)?
    .ok_or_else(|| missing("Grupo ADS n?o encontrado"))?;
    for q in [
        "DELETE FROM ads_product_group_items WHERE company_id=$1 AND group_id=$2",
        "DELETE FROM ads_plans WHERE company_id=$1 AND ads_group_id=$2",
        "DELETE FROM ad_spend WHERE company_id=$1 AND ads_group_id=$2",
        "UPDATE ads_daily_snapshots SET ads_group_id=NULL WHERE company_id=$1 AND ads_group_id=$2",
        "UPDATE ads_allocation_audit SET ads_group_id=NULL WHERE company_id=$1 AND ads_group_id=$2",
        "UPDATE ads_safety_profile SET ads_group_id=NULL WHERE company_id=$1 AND ads_group_id=$2",
    ] {
        db(sqlx::query(q).bind(c).bind(id).execute(&mut *tx).await)?;
    }
    db(
        sqlx::query("DELETE FROM ads_product_groups WHERE company_id=$1 AND id=$2")
            .bind(c)
            .bind(id)
            .execute(&mut *tx)
            .await,
    )?;
    Audit {
        company: c,
        subject: &subject,
        headers: &h,
    }
    .record(
        &mut tx,
        "sales.ads_group_deleted",
        Some(&before),
        None,
        None,
    )
    .await?;
    tx.commit().await.map_err(|_| internal())?;
    Ok(response(json!({"ok":true})))
}
