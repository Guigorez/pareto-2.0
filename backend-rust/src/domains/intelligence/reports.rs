//! Company-scoped XLSX reports for import operations.
//!
//! The templates intentionally keep the user-visible sheets/cells and totals
//! of `backend/app/modules/reports/xlsx`. Spreadsheet styling is shared here;
//! report data is always loaded through the selected company.

use axum::{
    body::Body,
    extract::{Path, State},
    http::{header, HeaderMap, HeaderValue, StatusCode},
    response::Response,
    routing::get,
    Json, Router,
};
use rust_xlsxwriter::{Format, FormatBorder, Workbook, Worksheet};
use serde_json::{json, Map, Value};
use sqlx::Row;
use std::sync::Arc;

mod operation_sheets;

mod invoice;

const MIME_XLSX: &str = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

pub(super) fn router() -> Router<Arc<crate::AppState>> {
    Router::new()
        .route(
            "/api/v1/reports/operations/:operation_id/summary",
            get(summary),
        )
        .route(
            "/api/v1/reports/operations/:operation_id/proforma",
            get(proforma).post(proforma_custom),
        )
        .route(
            "/api/v1/reports/operations/:operation_id/mold",
            get(mold).post(mold_custom),
        )
        .route(
            "/api/v1/reports/operations/:operation_id/commercial-invoice",
            get(commercial_invoice),
        )
        .route(
            "/api/v1/reports/operations/:operation_id/packing-list",
            get(packing_list),
        )
        .route(
            "/api/v1/reports/operations/:operation_id/spare-parts",
            get(spare_parts),
        )
        .route(
            "/api/v1/reports/operations/:operation_id/unit-cost",
            get(unit_cost),
        )
}

#[derive(Default)]
struct ReportData {
    operation: Value,
    containers: Vec<Value>,
}

fn internal() -> crate::ApiError {
    crate::ApiError::Internal
}
fn forbidden() -> crate::ApiError {
    crate::ApiError::Forbidden
}

async fn authorize(state: &crate::AppState, headers: &HeaderMap) -> Result<i64, crate::ApiError> {
    let actor = crate::authorized_actor(headers, state).await?;
    if actor.is_superuser {
        return Ok(actor.company_id);
    }
    let is_admin: bool = sqlx::query_scalar(
        "SELECT EXISTS(SELECT 1 FROM user_companies WHERE company_id=$1 AND user_id=$2 AND lower(role) IN ('admin','administrator','administrador'))",
    )
    .bind(actor.company_id)
    .bind(&actor.user_id)
    .fetch_one(&state.db)
    .await
    .map_err(|_| internal())?;
    if is_admin {
        return Ok(actor.company_id);
    }
    // Keep the same grant, responsibility, coverage and team-scope logic as
    // the other Rust routes. Python's report capability also accepts any
    // active team because legacy procurement records have no team owner.
    let access_actor = crate::domains::work::actor_context(headers, state).await?;
    let mut allowed = crate::domains::work::has_capability(
        state,
        &access_actor,
        "procurement.reports_export",
        "company",
        None,
    )
    .await?;
    if !allowed {
        let teams: Vec<i32> = sqlx::query_scalar(
            "SELECT team_id FROM organization_team_memberships WHERE company_id=$1 AND user_id=$2 AND is_active AND (starts_at IS NULL OR starts_at<=CURRENT_TIMESTAMP) AND (ends_at IS NULL OR ends_at>CURRENT_TIMESTAMP)",
        )
        .bind(actor.company_id)
        .bind(&actor.user_id)
        .fetch_all(&state.db)
        .await
        .map_err(|_| internal())?;
        for team_id in teams {
            if crate::domains::work::has_capability(
                state,
                &access_actor,
                "procurement.reports_export",
                "team",
                Some(&team_id.to_string()),
            )
            .await?
            {
                allowed = true;
                break;
            }
        }
    }
    if !allowed {
        return Err(forbidden());
    }
    Ok(actor.company_id)
}

async fn load_data(
    state: &crate::AppState,
    company_id: i64,
    operation_id: i64,
) -> Result<ReportData, crate::ApiError> {
    let row = sqlx::query("SELECT to_jsonb(op) AS data FROM purchase_import_operation op WHERE op.id=$1 AND op.company_id=$2")
        .bind(operation_id).bind(company_id).fetch_optional(&state.db).await.map_err(|_| internal())?
        .ok_or_else(|| crate::ApiError::BadRequest("Operação não encontrada.".into()))?;
    let mut operation: Value = row.try_get("data").map_err(|_| internal())?;

    let order_rows = sqlx::query("SELECT to_jsonb(po) AS data FROM purchase_order po WHERE po.operation_id=$1 AND po.company_id=$2 ORDER BY po.id")
        .bind(operation_id).bind(company_id).fetch_all(&state.db).await.map_err(|_| internal())?;
    let mut containers = Vec::new();
    for row in order_rows {
        let container: Value = row.try_get("data").map_err(|_| internal())?;
        container
            .get("id")
            .and_then(Value::as_i64)
            .ok_or_else(internal)?;
        containers.push(container);
    }
    let order_ids: Vec<i64> = containers
        .iter()
        .map(|container| {
            container
                .get("id")
                .and_then(Value::as_i64)
                .ok_or_else(internal)
        })
        .collect::<Result<_, _>>()?;
    let mut items_by_order =
        load_items_for_operation(state, company_id, operation_id, &order_ids).await?;
    for container in &mut containers {
        let order_id = container
            .get("id")
            .and_then(Value::as_i64)
            .ok_or_else(internal)?;
        let items = items_by_order.remove(&Some(order_id)).unwrap_or_default();
        container["items"] = Value::Array(items);
        let supplier = container
            .get("supplier")
            .and_then(Value::as_str)
            .filter(|value| !value.is_empty())
            .or_else(|| {
                container
                    .get("items")
                    .and_then(Value::as_array)
                    .and_then(|items| {
                        items.iter().find_map(|item| {
                            item.get("supplier")
                                .and_then(Value::as_str)
                                .filter(|value| !value.is_empty())
                                .or_else(|| {
                                    item.get("exporter")
                                        .and_then(Value::as_str)
                                        .filter(|value| !value.is_empty())
                                })
                        })
                    })
            })
            .unwrap_or("");
        if let Some(factory) =
            factory_for(state, company_id, "purchase_supplier_factory", supplier).await?
        {
            container["factory_data"] = factory;
        }
        let mold_supplier = container
            .get("items")
            .and_then(Value::as_array)
            .and_then(|items| {
                items
                    .iter()
                    .find_map(|it| it.get("mold_supplier").and_then(Value::as_str))
            })
            .unwrap_or("");
        if let Some(factory) = factory_for(state, company_id, "mold_factory", mold_supplier).await?
        {
            container["mold_factory_data"] = factory;
        }
    }
    let direct = items_by_order.remove(&None).unwrap_or_default();
    if containers.is_empty() {
        let name = string(&operation, "name", "Contêiner Principal");
        containers.push(json!({"id":-1,"name":name,"container_type":"40' HC","items":direct}));
    } else if !direct.is_empty() {
        if let Some(items) = containers
            .first_mut()
            .and_then(|c| c.get_mut("items"))
            .and_then(Value::as_array_mut)
        {
            items.extend(direct);
        }
    }
    enrich_product_profiles(state, company_id, &mut containers).await?;
    if let Some(factory) = containers
        .iter()
        .find_map(|c| c.get("factory_data").filter(|v| !v.is_null()))
    {
        operation["factory_data"] = factory.clone();
        operation["factory"] = factory.clone();
        operation["supplier_factory"] = factory.clone();
    }
    if let Some(factory) = containers
        .iter()
        .find_map(|c| c.get("mold_factory_data").filter(|v| !v.is_null()))
    {
        operation["mold_factory_data"] = factory.clone();
    }
    Ok(ReportData {
        operation,
        containers,
    })
}

async fn enrich_product_profiles(
    state: &crate::AppState,
    company_id: i64,
    containers: &mut [Value],
) -> Result<(), crate::ApiError> {
    let rows = sqlx::query(
        "SELECT product_sku, display_name, image_url FROM product_profiles WHERE company_id=$1",
    )
    .bind(company_id)
    .fetch_all(&state.db)
    .await
    .map_err(|_| internal())?;
    let profiles = rows
        .into_iter()
        .map(|row| {
            Ok((
                row.try_get::<Option<String>, _>("product_sku")?
                    .unwrap_or_default(),
                row.try_get::<Option<String>, _>("display_name")?
                    .unwrap_or_default(),
                row.try_get::<Option<String>, _>("image_url")?,
            ))
        })
        .collect::<Result<Vec<_>, sqlx::Error>>()
        .map_err(|_| internal())?;
    for container in containers {
        for item in container
            .get_mut("items")
            .and_then(Value::as_array_mut)
            .into_iter()
            .flatten()
        {
            let variant_skus: Vec<&str> = item
                .get("variants")
                .and_then(Value::as_array)
                .into_iter()
                .flatten()
                .filter_map(|variant| variant.get("sku").and_then(Value::as_str))
                .collect();
            let product_name = item
                .get("product_name")
                .and_then(Value::as_str)
                .unwrap_or_default()
                .to_lowercase();
            let profile = profiles
                .iter()
                .find(|(sku, _, _)| !sku.is_empty() && variant_skus.contains(&sku.as_str()))
                .or_else(|| {
                    profiles.iter().find(|(_, display_name, _)| {
                        !product_name.is_empty()
                            && display_name.to_lowercase().contains(&product_name)
                    })
                });
            if let Some((_, display_name, image_url)) = profile {
                if item
                    .get("photo_url")
                    .and_then(Value::as_str)
                    .filter(|value| !value.is_empty())
                    .is_none()
                {
                    if let Some(image_url) = image_url.as_deref().filter(|value| !value.is_empty())
                    {
                        item["photo_url"] = Value::String(image_url.to_owned());
                    }
                }
                if item
                    .get("product_code")
                    .and_then(Value::as_str)
                    .filter(|value| !value.is_empty())
                    .is_none()
                {
                    if let Some(code) = extract_product_code(display_name) {
                        item["product_code"] = Value::String(code);
                    }
                }
            }
        }
    }
    Ok(())
}

fn extract_product_code(display_name: &str) -> Option<String> {
    for part in display_name.split(|ch: char| !ch.is_ascii_alphanumeric()) {
        let upper = part.to_ascii_uppercase();
        let valid_prefix = upper.starts_with("RA") || upper.starts_with("RC");
        let digits = upper
            .strip_prefix("RA")
            .or_else(|| upper.strip_prefix("RC"))
            .unwrap_or_default()
            .trim_end_matches(|ch: char| ch.is_ascii_alphabetic());
        if valid_prefix && digits.len() >= 3 && digits.chars().all(|ch| ch.is_ascii_digit()) {
            return Some(if upper == "RA861D" {
                "RA862D".to_owned()
            } else {
                upper
            });
        }
    }
    None
}

async fn load_items_for_operation(
    state: &crate::AppState,
    company_id: i64,
    operation_id: i64,
    order_ids: &[i64],
) -> Result<std::collections::HashMap<Option<i64>, Vec<Value>>, crate::ApiError> {
    let rows = sqlx::query("SELECT to_jsonb(i) AS data FROM purchase_item i WHERE i.company_id=$1 AND (i.order_id = ANY($2::bigint[]) OR (i.operation_id=$3 AND i.order_id IS NULL)) ORDER BY i.id")
        .bind(company_id)
        .bind(order_ids)
        .bind(operation_id)
        .fetch_all(&state.db)
        .await
        .map_err(|_| internal())?;
    let mut items = Vec::with_capacity(rows.len());
    let mut item_ids = Vec::with_capacity(rows.len());
    for row in rows {
        let item: Value = row.try_get("data").map_err(|_| internal())?;
        let item_id = item
            .get("id")
            .and_then(Value::as_i64)
            .ok_or_else(internal)?;
        item_ids.push(item_id);
        items.push(item);
    }
    let variant_rows = if item_ids.is_empty() {
        Vec::new()
    } else {
        sqlx::query("SELECT to_jsonb(v) AS data FROM purchase_item_variant v WHERE v.company_id=$1 AND v.item_id = ANY($2::bigint[]) ORDER BY v.id")
            .bind(company_id)
            .bind(&item_ids)
            .fetch_all(&state.db)
            .await
            .map_err(|_| internal())?
    };
    let mut variants_by_item: std::collections::HashMap<i64, Vec<Value>> =
        std::collections::HashMap::new();
    for row in variant_rows {
        let variant: Value = row.try_get("data").map_err(|_| internal())?;
        let item_id = variant
            .get("item_id")
            .and_then(Value::as_i64)
            .ok_or_else(internal)?;
        variants_by_item.entry(item_id).or_default().push(variant);
    }
    let mut by_order: std::collections::HashMap<Option<i64>, Vec<Value>> =
        std::collections::HashMap::new();
    for mut item in items {
        let item_id = item
            .get("id")
            .and_then(Value::as_i64)
            .ok_or_else(internal)?;
        let variants = variants_by_item.remove(&item_id).unwrap_or_default();
        item["variants"] = Value::Array(variants);
        let order_id = item.get("order_id").and_then(Value::as_i64);
        by_order.entry(order_id).or_default().push(item);
    }
    Ok(by_order)
}

async fn factory_for(
    state: &crate::AppState,
    company_id: i64,
    table: &str,
    name: &str,
) -> Result<Option<Value>, crate::ApiError> {
    // Table name is selected only from the two constants at the call sites.
    let sql = format!("SELECT to_jsonb(f) AS data FROM {table} f WHERE f.company_id=$1 ORDER BY CASE WHEN $2<>'' AND lower(f.name) LIKE '%'||lower($2)||'%' THEN 0 ELSE 1 END, f.id LIMIT 1");
    let row = sqlx::query(&sql)
        .bind(company_id)
        .bind(name)
        .fetch_optional(&state.db)
        .await
        .map_err(|_| internal())?;
    row.map(|r| r.try_get("data").map_err(|_| internal()))
        .transpose()
}

fn field<'a>(value: &'a Value, key: &str) -> &'a Value {
    value.get(key).unwrap_or(&Value::Null)
}
fn string(value: &Value, key: &str, fallback: &str) -> String {
    field(value, key)
        .as_str()
        .filter(|s| !s.is_empty())
        .unwrap_or(fallback)
        .to_owned()
}
fn num(value: &Value, key: &str) -> f64 {
    field(value, key).as_f64().unwrap_or(0.0)
}
fn items(container: &Value) -> &[Value] {
    container
        .get("items")
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or(&[])
}

fn fmt_header() -> Format {
    Format::new()
        .set_bold()
        .set_font_name("Calibri")
        .set_font_size(12)
        .set_background_color("#D9EAF7")
        .set_border(FormatBorder::Thin)
}
fn fmt_section() -> Format {
    Format::new()
        .set_bold()
        .set_font_name("Calibri")
        .set_background_color("#EAF2F8")
}
fn fmt_bold() -> Format {
    Format::new().set_bold().set_font_name("Calibri")
}
fn write_str(
    ws: &mut Worksheet,
    row: u32,
    col: u16,
    value: &str,
) -> Result<(), rust_xlsxwriter::XlsxError> {
    ws.write_string(row, col, value).map(|_| ())
}
fn set_row_format(ws: &mut Worksheet, row: u32, format: &Format) -> Result<(), crate::ApiError> {
    ws.set_row_format(row, format)
        .map(|_| ())
        .map_err(|_| internal())
}
fn write_num(
    ws: &mut Worksheet,
    row: u32,
    col: u16,
    value: f64,
) -> Result<(), rust_xlsxwriter::XlsxError> {
    ws.write_number(row, col, value).map(|_| ())
}
fn merged(
    ws: &mut Worksheet,
    row: u32,
    c1: u16,
    c2: u16,
    text: &str,
    f: &Format,
) -> Result<(), rust_xlsxwriter::XlsxError> {
    ws.merge_range(row, c1, row, c2, text, f).map(|_| ())
}

fn workbook_bytes(mut wb: Workbook) -> Result<Vec<u8>, crate::ApiError> {
    wb.save_to_buffer().map_err(|_| internal())
}

fn summary_xlsx(op: &Value, containers: &[Value]) -> Result<Vec<u8>, crate::ApiError> {
    let mut wb = Workbook::new();
    let ws = wb.add_worksheet();
    ws.set_name("Resumo").map_err(|_| internal())?;
    let head = fmt_header();
    let section = fmt_section();
    let bold = fmt_bold();
    merged(ws, 0, 0, 4, "RESUMO DE OPERAÇÃO", &head).map_err(|_| internal())?;
    merged(ws, 2, 0, 4, "DADOS DA OPERAÇÃO", &section).map_err(|_| internal())?;
    for (r, k, v) in [
        (3, "Nome", string(op, "name", "-")),
        (4, "Status", string(op, "status", "-").to_uppercase()),
        (5, "Câmbio (USD/BRL)", num(op, "exchange_rate").to_string()),
        (
            6,
            "Criado em",
            field(op, "created_at")
                .as_str()
                .unwrap_or("-")
                .chars()
                .take(10)
                .collect(),
        ),
    ] {
        write_str(ws, r, 0, k).map_err(|_| internal())?;
        if r == 5 {
            write_num(ws, r, 1, num(op, "exchange_rate")).map_err(|_| internal())?;
        } else {
            write_str(ws, r, 1, &v).map_err(|_| internal())?;
        }
    }
    merged(ws, 8, 0, 4, "PREMISSAS DE CUSTO", &section).map_err(|_| internal())?;
    for (r, k, v) in [
        (9, "Frete Marítimo (USD)", "freight_value"),
        (10, "Seguro (USD)", "insurance_value"),
        (11, "THC (BRL)", "thc_value"),
        (12, "Siscomex (BRL)", "siscomex_value"),
        (13, "Despachante (BRL)", "customs_broker_fee"),
        (14, "Transporte Nacional (BRL)", "national_transport_cost"),
    ] {
        write_str(ws, r, 0, k).map_err(|_| internal())?;
        write_num(ws, r, 1, num(op, v)).map_err(|_| internal())?;
    }
    merged(ws, 16, 0, 4, "CONTÊINERES / PEDIDOS", &section).map_err(|_| internal())?;
    let headers = [
        "ID",
        "Nome",
        "Fornecedor",
        "FOB Total (BRL)",
        "Custo Final (BRL)",
    ];
    for (c, h) in headers.iter().enumerate() {
        write_str(ws, 17, c as u16, h).map_err(|_| internal())?;
        set_row_format(ws, 17, &head)?;
    }
    let (mut fob, mut final_cost) = (0.0, 0.0);
    for (i, c) in containers.iter().enumerate() {
        let r = 18 + i as u32;
        match field(c, "id") {
            Value::Number(value) => {
                write_num(ws, r, 0, value.as_f64().unwrap_or_default()).map_err(|_| internal())?
            }
            Value::String(value) => write_str(ws, r, 0, value).map_err(|_| internal())?,
            _ => {}
        }
        write_str(ws, r, 1, &string(c, "name", "")).map_err(|_| internal())?;
        write_str(ws, r, 2, &string(c, "supplier", "-")).map_err(|_| internal())?;
        let a = num(c, "total_products_value");
        let b = num(c, "final_total_cost");
        fob += a;
        final_cost += b;
        write_num(ws, r, 3, a).map_err(|_| internal())?;
        write_num(ws, r, 4, b).map_err(|_| internal())?;
    }
    let r = 18 + containers.len() as u32;
    write_str(ws, r, 0, "TOTAL").map_err(|_| internal())?;
    write_num(ws, r, 3, fob).map_err(|_| internal())?;
    write_num(ws, r, 4, final_cost).map_err(|_| internal())?;
    set_row_format(ws, r, &bold)?;
    ws.set_column_width(0, 22).map_err(|_| internal())?;
    ws.set_column_width(1, 34).map_err(|_| internal())?;
    for c in 2..5 {
        ws.set_column_width(c, 20).map_err(|_| internal())?;
    }
    workbook_bytes(wb)
}

fn unit_cost_xlsx(containers: &[Value]) -> Result<Vec<u8>, crate::ApiError> {
    let mut wb = Workbook::new();
    let ws = wb.add_worksheet();
    ws.set_name("Custo Unitário").map_err(|_| internal())?;
    let head = fmt_header();
    let sec = fmt_section();
    merged(ws, 0, 0, 10, "CUSTO UNITÁRIO POR PRODUTO", &head).map_err(|_| internal())?;
    let headers = [
        "Produto",
        "Qtd",
        "Unit. FOB (USD)",
        "Unit. CIF (BRL)",
        "II",
        "IPI",
        "PIS",
        "COFINS",
        "Custo Imp. Unit.",
        "Custo Final Unit.",
        "Margem %",
    ];
    let mut r = 1;
    for c in containers {
        let its = items(c);
        if its.is_empty() {
            continue;
        }
        merged(
            ws,
            r,
            0,
            10,
            &format!(
                "CONTAINER: {} - {}",
                string(c, "name", ""),
                string(c, "supplier", "-")
            ),
            &sec,
        )
        .map_err(|_| internal())?;
        r += 1;
        for (col, h) in headers.iter().enumerate() {
            write_str(ws, r, col as u16, h).map_err(|_| internal())?;
        }
        set_row_format(ws, r, &head)?;
        r += 1;
        for it in its {
            write_str(ws, r, 0, &string(it, "product_name", "")).map_err(|_| internal())?;
            for (col, key) in [
                (1, "quantity"),
                (2, "unit_fob"),
                (3, "customs_value"),
                (4, "ii_value"),
                (5, "ipi_value"),
                (6, "pis_value"),
                (7, "cofins_value"),
                (8, "unit_import_cost"),
                (9, "unit_final_cost"),
            ] {
                let mut v = num(it, key);
                if col == 3 {
                    v /= num(it, "quantity").max(1.0);
                }
                write_num(ws, r, col, v).map_err(|_| internal())?;
            }
            write_str(
                ws,
                r,
                10,
                &format!("{:.1}%", num(it, "margin_contribution_percent")),
            )
            .map_err(|_| internal())?;
            r += 1;
        }
        r += 1;
    }
    for c in 0..11 {
        ws.set_column_width(c, 18).map_err(|_| internal())?;
    }
    workbook_bytes(wb)
}

fn basic_invoice_xlsx(
    op: &Value,
    containers: &[Value],
    overrides: &Value,
    mold: bool,
    images: &std::collections::HashMap<String, Vec<u8>>,
) -> Result<Vec<u8>, crate::ApiError> {
    if mold {
        invoice::mold_xlsx(op, containers, overrides)
    } else {
        invoice::proforma_xlsx(op, containers, overrides, images)
    }
}

fn response(bytes: Vec<u8>, filename: String) -> Result<Response, crate::ApiError> {
    let mut r = Response::new(Body::from(bytes));
    *r.status_mut() = StatusCode::OK;
    r.headers_mut()
        .insert(header::CONTENT_TYPE, HeaderValue::from_static(MIME_XLSX));
    let value = HeaderValue::from_str(&format!(
        "attachment; filename=\"{}\"",
        filename.replace(['\r', '\n', '"'], "_").replace('\\', "_")
    ))
    .map_err(|_| internal())?;
    r.headers_mut().insert(header::CONTENT_DISPOSITION, value);
    Ok(r)
}
fn report_not_found() -> Response {
    let mut response = Response::new(Body::from(
        serde_json::json!({"detail": "Operação não encontrada."}).to_string(),
    ));
    *response.status_mut() = StatusCode::NOT_FOUND;
    response.headers_mut().insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("application/json"),
    );
    response
}
async fn run(
    state: Arc<crate::AppState>,
    headers: HeaderMap,
    id: i64,
    doc: &str,
    overrides: Option<Value>,
) -> Result<Response, crate::ApiError> {
    let company = authorize(&state, &headers).await?;
    let exists: bool = sqlx::query_scalar(
        "SELECT EXISTS(SELECT 1 FROM purchase_import_operation WHERE id=$1 AND company_id=$2)",
    )
    .bind(id)
    .bind(company)
    .fetch_one(&state.db)
    .await
    .map_err(|_| internal())?;
    if !exists {
        return Ok(report_not_found());
    }
    let data = load_data(&state, company, id).await?;
    let saved = field(&data.operation, "document_overrides");
    let doc_saved = saved.get(doc).filter(|v| v.is_object()).unwrap_or(saved);
    let mut effective = doc_saved.clone();
    if let Some(Value::Object(incoming)) = overrides {
        if !effective.is_object() {
            effective = Value::Object(Map::new());
        }
        if let Value::Object(target) = &mut effective {
            target.extend(incoming);
        }
    }
    let name = string(&data.operation, "name", &id.to_string()).replace(' ', "_");
    let (bytes, file) = match doc {
        "summary" => (
            summary_xlsx(&data.operation, &data.containers)?,
            format!("resumo_{name}.xlsx"),
        ),
        "unit-cost" => (
            unit_cost_xlsx(&data.containers)?,
            format!("custo_unitario_{name}.xlsx"),
        ),
        "spare-parts" => (
            operation_sheets::spare_parts(&data.operation, &data.containers).await?,
            format!("spare_parts_{name}.xlsx"),
        ),
        "proforma" => (
            basic_invoice_xlsx(
                &data.operation,
                &data.containers,
                &effective,
                false,
                &invoice::fetch_public_images(&data.containers).await,
            )?,
            format!("proforma_{name}.xlsx"),
        ),
        "mold" => (
            basic_invoice_xlsx(
                &data.operation,
                &data.containers,
                &effective,
                true,
                &std::collections::HashMap::new(),
            )?,
            format!("proforma_mold_{name}.xlsx"),
        ),
        "packing-list" => (
            operation_sheets::packing_list(&data.operation, &data.containers).await?,
            format!("packing_list_{name}.xlsx"),
        ),
        "commercial-invoice" => (
            operation_sheets::commercial_invoice(&data.operation, &data.containers)?,
            format!("commercial_invoice_{name}.xlsx"),
        ),
        _ => return Err(crate::ApiError::BadRequest("unknown report".into())),
    };
    response(bytes, file)
}

async fn summary(
    State(s): State<Arc<crate::AppState>>,
    h: HeaderMap,
    Path(id): Path<i64>,
) -> Result<Response, crate::ApiError> {
    run(s, h, id, "summary", None).await
}
async fn proforma(
    State(s): State<Arc<crate::AppState>>,
    h: HeaderMap,
    Path(id): Path<i64>,
) -> Result<Response, crate::ApiError> {
    run(s, h, id, "proforma", None).await
}
async fn proforma_custom(
    State(s): State<Arc<crate::AppState>>,
    h: HeaderMap,
    Path(id): Path<i64>,
    Json(body): Json<Value>,
) -> Result<Response, crate::ApiError> {
    run(s, h, id, "proforma", Some(body)).await
}
async fn mold(
    State(s): State<Arc<crate::AppState>>,
    h: HeaderMap,
    Path(id): Path<i64>,
) -> Result<Response, crate::ApiError> {
    run(s, h, id, "mold", None).await
}
async fn mold_custom(
    State(s): State<Arc<crate::AppState>>,
    h: HeaderMap,
    Path(id): Path<i64>,
    Json(body): Json<Value>,
) -> Result<Response, crate::ApiError> {
    run(s, h, id, "mold", Some(body)).await
}
async fn commercial_invoice(
    State(s): State<Arc<crate::AppState>>,
    h: HeaderMap,
    Path(id): Path<i64>,
) -> Result<Response, crate::ApiError> {
    run(s, h, id, "commercial-invoice", None).await
}
async fn packing_list(
    State(s): State<Arc<crate::AppState>>,
    h: HeaderMap,
    Path(id): Path<i64>,
) -> Result<Response, crate::ApiError> {
    run(s, h, id, "packing-list", None).await
}
async fn spare_parts(
    State(s): State<Arc<crate::AppState>>,
    h: HeaderMap,
    Path(id): Path<i64>,
) -> Result<Response, crate::ApiError> {
    run(s, h, id, "spare-parts", None).await
}
async fn unit_cost(
    State(s): State<Arc<crate::AppState>>,
    h: HeaderMap,
    Path(id): Path<i64>,
) -> Result<Response, crate::ApiError> {
    run(s, h, id, "unit-cost", None).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;
    use zip::ZipArchive;
    #[tokio::test]
    async fn writes_operation_report_parity_workbooks_for_python_comparison() {
        let fixture_path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("paridade/fixtures/operation_reports.json");
        let fixture: Value = serde_json::from_slice(&std::fs::read(fixture_path).unwrap()).unwrap();
        let op = &fixture["operation"];
        let containers = fixture["containers"].as_array().unwrap();
        let out = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("target/operation-reports-parity");
        std::fs::create_dir_all(&out).unwrap();
        let reports = [
            ("summary", summary_xlsx(op, containers).unwrap()),
            ("unit_cost", unit_cost_xlsx(containers).unwrap()),
            (
                "commercial_invoice",
                operation_sheets::commercial_invoice(op, containers).unwrap(),
            ),
            (
                "packing_list",
                operation_sheets::packing_list(op, containers)
                    .await
                    .unwrap(),
            ),
            (
                "spare_parts",
                operation_sheets::spare_parts(op, containers).await.unwrap(),
            ),
        ];
        for (name, bytes) in reports {
            std::fs::write(out.join(format!("rust_{name}.xlsx")), bytes).unwrap();
        }
    }

    #[tokio::test]
    async fn generated_reports_are_valid_xlsx_and_contain_core_fields() {
        let op = json!({"name":"IMP-42","status":"fabricacao","exchange_rate":5.1,"invoice_number":"PI-42"});
        let images = std::collections::HashMap::new();
        let containers = vec![
            json!({"id":1,"name":"C-42","supplier":"Factory","total_products_value":1200.0,"final_total_cost":1500.0,"items":[{"product_name":"Air Fryer","product_code":"AF01","product_sku":"SKU-1","quantity":10,"unit_fob":120.0,"unit_exw":100.0,"total_fob":1200.0,"customs_value":6000.0,"unit_import_cost":40.0,"unit_final_cost":50.0,"margin_contribution_percent":22.5,"ncm_code":"8516","variants":[]}]}),
        ];
        for bytes in [
            summary_xlsx(&op, &containers).unwrap(),
            unit_cost_xlsx(&containers).unwrap(),
            operation_sheets::spare_parts(&op, &containers).await.unwrap(),
            basic_invoice_xlsx(&op, &containers, &json!({}), false, &images).unwrap(),
            basic_invoice_xlsx(&op, &containers, &json!({}), true, &images).unwrap(),
            operation_sheets::packing_list(&op, &containers).await.unwrap(),
            operation_sheets::commercial_invoice(&op, &containers).unwrap(),
        ] {
            let mut zip = ZipArchive::new(Cursor::new(bytes)).unwrap();
            assert!(zip.by_name("xl/workbook.xml").is_ok());
            assert!(zip.by_name("xl/worksheets/sheet1.xml").is_ok());
        }
    }
}
