//! Read-only S&OP matrix endpoints, kept separate from the sheet CRUD domain.
use crate::{authorized_company, ApiError, AppState};
use axum::{
    extract::{Query, State},
    http::{HeaderMap, StatusCode},
    response::IntoResponse,
    routing::get,
    Json, Router,
};
use chrono::{Datelike, NaiveDate};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use std::{
    collections::{HashMap, HashSet},
    sync::Arc,
};

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/sales/sop/matrix", get(matrix))
        .route(
            "/api/v1/sales/sop/consolidated-monthly-totals",
            get(consolidated_monthly_totals),
        )
}

#[derive(Deserialize)]
struct Period {
    start_year: i32,
    start_month: u32,
    end_year: i32,
    end_month: u32,
}
#[derive(Deserialize)]
struct MatrixParams {
    sheet_id: i64,
    start_year: i32,
    start_month: u32,
    end_year: i32,
    end_month: u32,
}

fn months(p: &Period) -> Result<Vec<(i32, u32)>, ApiError> {
    if !(1..=12).contains(&p.start_month) || !(1..=12).contains(&p.end_month) {
        return Err(ApiError::BadRequest(
            "month must be between 1 and 12".into(),
        ));
    }
    if (p.start_year, p.start_month) > (p.end_year, p.end_month) {
        return Ok(Vec::new());
    }
    let count = (p.end_year - p.start_year) * 12 + p.end_month as i32 - p.start_month as i32;
    let mut out = Vec::with_capacity((count + 1) as usize);
    let (mut y, mut m) = (p.start_year, p.start_month);
    loop {
        out.push((y, m));
        if (y, m) == (p.end_year, p.end_month) {
            break;
        }
        if m == 12 {
            y += 1;
            m = 1;
        } else {
            m += 1;
        }
    }
    Ok(out)
}
fn round2(v: f64) -> f64 {
    format!("{v:.2}").parse().unwrap_or(v)
}
fn num(v: Option<f64>) -> f64 {
    v.unwrap_or(0.0)
}
fn cfg(config: &HashMap<String, String>, key: &str, default: f64) -> f64 {
    config
        .get(key)
        .and_then(|v| v.parse().ok())
        .unwrap_or(default)
}
fn status_is_valid(status: &str) -> bool {
    let s = status.trim().to_uppercase();
    !["CANCEL", "REFUND", "REEMBOLS", "RETURN", "DEVOLV", "ESTORN"]
        .iter()
        .any(|x| s.contains(x))
        && !["NOTFOUND", "TO_CONFIRM"].contains(&s.as_str())
}
fn unit_cbm(sku: &str, name: &str) -> f64 {
    const CATALOG: [(&str, f64); 20] = [
        ("5000", 0.06068106),
        ("5001", 0.06068106),
        ("5014", 0.05229683),
        ("5015", 0.05229683),
        ("5002", 0.03323963),
        ("5003", 0.03323963),
        ("5016", 0.03323963),
        ("5017", 0.03323963),
        ("5012", 0.02132688),
        ("5013", 0.02132688),
        ("5018", 0.01661078),
        ("5019", 0.01661078),
        ("5006", 0.0089125),
        ("5007", 0.0089125),
        ("5010", 0.0089125),
        ("5011", 0.0089125),
        ("5004", 0.002624),
        ("5005", 0.002624),
        ("5008", 0.002496),
        ("5009", 0.002496),
    ];
    if let Some((_, v)) = CATALOG.iter().find(|(s, _)| *s == sku) {
        return *v;
    }
    let n = name.to_lowercase();
    if n.contains("12l") || n.contains("12 litros") || n.contains("rc008") {
        0.060375
    } else if n.contains("8l") || n.contains("8 litros") || n.contains("ra861d") {
        0.052297
    } else if n.contains("4.5l")
        || n.contains("4,5l")
        || n.contains("ra430dv")
        || n.contains("ra430m")
    {
        0.033240
    } else if n.contains("2.5l")
        || n.contains("2,5l")
        || n.contains("2.5 litros")
        || n.contains("ra311m")
    {
        0.021327
    } else if n.contains("2l")
        || n.contains("2 litros")
        || n.contains("ra220m")
        || n.contains("mini")
    {
        0.016372
    } else if n.contains("kit mix") && (n.contains("inox") || n.contains("801c")) {
        0.0089125
    } else if n.contains("kit mix") {
        0.0089125
    } else if n.contains("mix") && (n.contains("inox") || n.contains("801c")) {
        0.002624
    } else if n.contains("mix") {
        0.002496
    } else {
        0.035
    }
}

async fn consolidated_monthly_totals(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(p): Query<Period>,
) -> Result<Json<Vec<Value>>, ApiError> {
    let company = authorized_company(&headers, &s).await?;
    let months = months(&p)?;
    let rows = sqlx::query("SELECT t.year,t.month,t.material_id,t.planned_purchase_qty,i.sku,i.product_name FROM sop_targets t LEFT JOIN inventory i ON i.company_id=t.company_id AND i.material_id=t.material_id WHERE t.company_id=$1 AND t.planned_purchase_qty>0 AND (t.year>$2 OR (t.year=$2 AND t.month>=$3)) AND (t.year<$4 OR (t.year=$4 AND t.month<=$5))")
        .bind(company).bind(p.start_year).bind(p.start_month as i32).bind(p.end_year).bind(p.end_month as i32)
        .fetch_all(&s.db).await.map_err(|_| ApiError::Internal)?;
    let mut totals: HashMap<(i32, u32), (i64, f64)> =
        months.iter().map(|m| (*m, (0, 0.0))).collect();
    for r in rows {
        let key = (
            r.try_get::<i32, _>("year")
                .map_err(|_| ApiError::Internal)?,
            r.try_get::<i32, _>("month")
                .map_err(|_| ApiError::Internal)? as u32,
        );
        if let Some(t) = totals.get_mut(&key) {
            let qty = r
                .try_get::<i32, _>("planned_purchase_qty")
                .map_err(|_| ApiError::Internal)?;
            let sku = r
                .try_get::<Option<String>, _>("sku")
                .map_err(|_| ApiError::Internal)?
                .unwrap_or_default();
            let name = r
                .try_get::<Option<String>, _>("product_name")
                .map_err(|_| ApiError::Internal)?
                .unwrap_or_default();
            t.0 += qty as i64;
            t.1 += qty as f64 * unit_cbm(sku.trim(), &name);
        }
    }
    Ok(Json(months.into_iter().map(|(year,month)| { let (qty,cbm)=totals[&(year,month)]; json!({"year":year,"month":month,"total_purchase_qty":qty,"total_cbm":round2(cbm),"container_40hc_count":round2(cbm/65.0)}) }).collect()))
}

#[derive(Default)]
struct Product {
    material: i64,
    sku: String,
    name: String,
    initial: f64,
    cost: f64,
    cbm: f64,
    target: HashMap<(i32, u32), Target>,
    catalog: Option<Catalog>,
    tax_credit: f64,
    projected: HashMap<(i32, u32), (f64, i64, i64, i64, f64)>,
}
#[derive(Default, Clone, Copy)]
struct Target {
    qty: i64,
    price: f64,
    purchase: i64,
}
#[derive(Default, Clone)]
struct Catalog {
    name: String,
    price: f64,
    unit_fob: f64,
    carton_cbm: f64,
    qpc: f64,
    l: f64,
    w: f64,
    h: f64,
    nw: f64,
    unit_nw: f64,
    ii: f64,
    ipi: f64,
    pis: f64,
    cofins: f64,
    icms: f64,
}

async fn matrix(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(p): Query<MatrixParams>,
) -> Result<axum::response::Response, ApiError> {
    let company = authorized_company(&headers, &s).await?;
    let period = Period {
        start_year: p.start_year,
        start_month: p.start_month,
        end_year: p.end_year,
        end_month: p.end_month,
    };
    let month_range = months(&period)?;
    let sheet = sqlx::query("SELECT id FROM sop_sheets WHERE id=$1 AND company_id=$2")
        .bind(p.sheet_id)
        .bind(company)
        .fetch_optional(&s.db)
        .await
        .map_err(|_| ApiError::Internal)?;
    if sheet.is_none() {
        return Ok((
            StatusCode::NOT_FOUND,
            Json(json!({"detail":"Sheet not found"})),
        )
            .into_response());
    }
    let products=sqlx::query("SELECT sp.material_id,sp.initial_stock,i.sku,i.product_name,i.quantity,i.cost_price::float8 AS cost_price FROM sop_sheet_products sp JOIN inventory i ON i.material_id=sp.material_id AND i.company_id=$2 WHERE sp.sheet_id=$1 ORDER BY sp.display_order")
        .bind(p.sheet_id).bind(company).fetch_all(&s.db).await.map_err(|_|ApiError::Internal)?;
    if products.is_empty() {
        return Ok(Json(
            json!({"rows":[],"financials":{"summary":summary_zero(),"monthly":[],"premises":premises_default()}}),
        ).into_response());
    }
    let ids: Vec<i64> = products
        .iter()
        .map(|r| r.try_get::<i32, _>("material_id").unwrap_or_default() as i64)
        .collect();
    let mut by_id = HashMap::new();
    let mut skus = HashSet::new();
    let mut names = HashSet::new();
    for r in products {
        let id = r
            .try_get::<i32, _>("material_id")
            .map_err(|_| ApiError::Internal)? as i64;
        let sku = r
            .try_get::<Option<String>, _>("sku")
            .map_err(|_| ApiError::Internal)?
            .unwrap_or_default()
            .trim()
            .to_owned();
        let name = r
            .try_get::<String, _>("product_name")
            .map_err(|_| ApiError::Internal)?;
        let init = num(r.try_get::<Option<f64>, _>("initial_stock").ok().flatten());
        let stock = num(r.try_get::<Option<f64>, _>("quantity").ok().flatten());
        let product = Product {
            material: id,
            sku: sku.clone(),
            name: name.clone(),
            initial: if init > 0.0 { init } else { stock },
            cost: num(r.try_get::<Option<f64>, _>("cost_price").ok().flatten()),
            cbm: 0.035,
            ..Default::default()
        };
        if !sku.is_empty() {
            skus.insert(sku);
        }
        skus.insert(id.to_string());
        if !name.trim().is_empty() {
            names.insert(name.trim().to_lowercase());
        }
        by_id.insert(id, product);
    }
    let id_bind: Vec<i32> = ids.iter().map(|x| *x as i32).collect();
    let targets=sqlx::query("SELECT material_id,year,month,target_qty,target_price::float8 AS target_price,planned_purchase_qty FROM sop_targets WHERE company_id=$1 AND material_id=ANY($2) AND (year>$3 OR (year=$3 AND month>=$4)) AND (year<$5 OR (year=$5 AND month<=$6))")
        .bind(company).bind(&id_bind).bind(p.start_year).bind(p.start_month as i32).bind(p.end_year).bind(p.end_month as i32).fetch_all(&s.db).await.map_err(|_|ApiError::Internal)?;
    for r in targets {
        let id = r
            .try_get::<i32, _>("material_id")
            .map_err(|_| ApiError::Internal)? as i64;
        if let Some(x) = by_id.get_mut(&id) {
            let y = r.try_get("year").map_err(|_| ApiError::Internal)?;
            let m = r
                .try_get::<i32, _>("month")
                .map_err(|_| ApiError::Internal)? as u32;
            x.target.insert(
                (y, m),
                Target {
                    qty: r.try_get::<i32, _>("target_qty").unwrap_or(0) as i64,
                    price: num(r.try_get::<Option<f64>, _>("target_price").ok().flatten()),
                    purchase: r.try_get::<i32, _>("planned_purchase_qty").unwrap_or(0) as i64,
                },
            );
        }
    }
    let configs_rows = sqlx::query("SELECT key,value FROM app_config WHERE company_id=$1")
        .bind(company)
        .fetch_all(&s.db)
        .await
        .map_err(|_| ApiError::Internal)?;
    let mut configs = HashMap::new();
    for r in configs_rows {
        configs.insert(
            r.try_get("key").map_err(|_| ApiError::Internal)?,
            r.try_get("value").map_err(|_| ApiError::Internal)?,
        );
    }
    let catalogs=sqlx::query("SELECT product_sku,product_name,sale_price::float8 sale_price,unit_fob::float8 unit_fob,carton_cbm::float8 carton_cbm,quantity_per_carton,carton_length::float8 carton_length,carton_width::float8 carton_width,carton_height::float8 carton_height,carton_net_weight::float8 carton_net_weight,unit_net_weight::float8 unit_net_weight,ii_tax_rate::float8 ii_tax_rate,ipi_tax_rate::float8 ipi_tax_rate,pis_tax_rate::float8 pis_tax_rate,cofins_tax_rate::float8 cofins_tax_rate,icms_rate::float8 icms_rate FROM purchase_item WHERE company_id=$1 AND (trim(product_sku)=ANY($2) OR lower(trim(product_name))=ANY($3)) ORDER BY id DESC")
        .bind(company).bind(skus.iter().cloned().collect::<Vec<_>>()).bind(names.iter().cloned().collect::<Vec<_>>()).fetch_all(&s.db).await.map_err(|_|ApiError::Internal)?;
    let mut catalog_by_sku = HashMap::new();
    let mut catalog_by_name = HashMap::new();
    for r in catalogs {
        let sku = r
            .try_get::<Option<String>, _>("product_sku")
            .unwrap_or(None)
            .unwrap_or_default()
            .trim()
            .to_owned();
        let name = r
            .try_get::<Option<String>, _>("product_name")
            .unwrap_or(None)
            .unwrap_or_default()
            .trim()
            .to_lowercase();
        let c = Catalog {
            name: name.clone(),
            price: num(r.try_get("sale_price").unwrap_or(None)),
            unit_fob: num(r.try_get("unit_fob").unwrap_or(None)),
            carton_cbm: num(r.try_get("carton_cbm").unwrap_or(None)),
            qpc: r
                .try_get::<Option<i32>, _>("quantity_per_carton")
                .unwrap_or(None)
                .unwrap_or(0) as f64,
            l: num(r.try_get("carton_length").unwrap_or(None)),
            w: num(r.try_get("carton_width").unwrap_or(None)),
            h: num(r.try_get("carton_height").unwrap_or(None)),
            nw: num(r.try_get("carton_net_weight").unwrap_or(None)),
            unit_nw: num(r.try_get("unit_net_weight").unwrap_or(None)),
            ii: num(r.try_get("ii_tax_rate").unwrap_or(None)),
            ipi: num(r.try_get("ipi_tax_rate").unwrap_or(None)),
            pis: num(r.try_get("pis_tax_rate").unwrap_or(None)),
            cofins: num(r.try_get("cofins_tax_rate").unwrap_or(None)),
            icms: num(r.try_get("icms_rate").unwrap_or(None)),
        };
        if !sku.is_empty() {
            catalog_by_sku.entry(sku).or_insert_with(|| c.clone());
        }
        if !name.is_empty() {
            catalog_by_name.entry(name).or_insert(c);
        }
    }
    for id in &ids {
        if let Some(x) = by_id.get_mut(id) {
            x.catalog = catalog_by_sku
                .get(&x.sku)
                .or_else(|| catalog_by_name.get(&x.name.trim().to_lowercase()))
                .cloned();
            if let Some(c) = &x.catalog {
                if c.carton_cbm > 0.0 && c.qpc > 0.0 {
                    x.cbm = c.carton_cbm / c.qpc;
                }
            }
        }
    }
    let profiles=sqlx::query("SELECT product_sku,tax_credit::float8 tax_credit FROM product_profiles WHERE company_id=$1 AND trim(product_sku)=ANY($2)").bind(company).bind(skus.iter().cloned().collect::<Vec<_>>()).fetch_all(&s.db).await.map_err(|_|ApiError::Internal)?;
    for r in profiles {
        let sku = r
            .try_get::<String, _>("product_sku")
            .unwrap_or_default()
            .trim()
            .to_owned();
        let tc = num(r.try_get("tax_credit").unwrap_or(None));
        if let Some(x) = by_id.values_mut().find(|x| x.sku == sku) {
            x.tax_credit = tc;
        }
    }
    let start = NaiveDate::from_ymd_opt(p.start_year, p.start_month, 1)
        .ok_or_else(|| ApiError::BadRequest("invalid start date".into()))?;
    let end = NaiveDate::from_ymd_opt(p.end_year, p.end_month, 1)
        .and_then(|d| d.checked_add_months(chrono::Months::new(1)))
        .and_then(|d| d.pred_opt())
        .ok_or_else(|| ApiError::BadRequest("invalid end date".into()))?;
    let sales=sqlx::query("SELECT si.code,si.quantity::float8 quantity,s.issue_date,s.status FROM sales s JOIN sale_items si ON si.sale_id=s.id AND si.company_id=s.company_id WHERE s.company_id=$1 AND s.issue_date BETWEEN $2 AND $3")
        .bind(company).bind(start).bind(end).fetch_all(&s.db).await.map_err(|_|ApiError::Internal)?;
    let valid_ids: HashSet<i64> = by_id.keys().copied().collect();
    let mut sold = HashMap::<(i64, i32, u32), f64>::new();
    for r in sales {
        let status = r.try_get::<String, _>("status").unwrap_or_default();
        if !status_is_valid(&status) {
            continue;
        }
        let code = r
            .try_get::<Option<String>, _>("code")
            .unwrap_or(None)
            .unwrap_or_default();
        let Ok(id) = code.trim().parse::<i64>() else {
            continue;
        };
        if !valid_ids.contains(&id) {
            continue;
        }
        let day: NaiveDate = r.try_get("issue_date").map_err(|_| ApiError::Internal)?;
        let q = num(r.try_get("quantity").unwrap_or(None));
        *sold.entry((id, day.year(), day.month())).or_default() += q;
    }
    let today = chrono::Utc::now()
        .with_timezone(&chrono::FixedOffset::west_opt(3 * 3600).expect("offset"))
        .date_naive();
    let postings=sqlx::query("SELECT amount::float8 amount,fines::float8 fines,interest::float8 interest,dre_subcategory,recurrence_period,competence_date,due_date FROM financial_postings WHERE company_id=$1 AND type='payable' AND status <> 'cancelled'").bind(company).fetch_all(&s.db).await.map_err(|_|ApiError::Internal)?;
    let fixed_set: [&str; 10] = [
        "salarios",
        "pagamento_terceiros",
        "tecnologia_sistemas",
        "lisa_fixo",
        "outras_despesas_admin",
        "fixed",
        "aluguel",
        "software",
        "motoboy",
        "contabilidade",
    ];
    let mut fixed = HashMap::<(i32, u32), f64>::new();
    let mut recurring = 0.0;
    for r in postings {
        let sub = r
            .try_get::<Option<String>, _>("dre_subcategory")
            .unwrap_or(None)
            .unwrap_or_default()
            .to_lowercase();
        let recur = r
            .try_get::<Option<String>, _>("recurrence_period")
            .unwrap_or(None)
            .unwrap_or_default();
        let is_fixed = fixed_set.contains(&sub.as_str())
            || recur == "monthly"
            || r.try_get::<Option<String>, _>("dre_subcategory")
                .unwrap_or(None)
                .is_none();
        if !is_fixed {
            continue;
        }
        let amt = num(r.try_get("amount").unwrap_or(None))
            + num(r.try_get("fines").unwrap_or(None))
            + num(r.try_get("interest").unwrap_or(None));
        if recur == "monthly" {
            recurring += amt;
        }
        let date = r
            .try_get::<Option<NaiveDate>, _>("competence_date")
            .unwrap_or(None)
            .or(r
                .try_get::<Option<NaiveDate>, _>("due_date")
                .unwrap_or(None));
        if let Some(d) = date {
            *fixed.entry((d.year(), d.month())).or_default() += amt;
        }
    }
    if recurring > 0.0 {
        fixed.insert((-1, 0), recurring);
    }
    let mut rows = Vec::new();
    let mut month_finances = Vec::new();
    let mut cumulative = 0.0;
    let mut total_unmatched = 0;
    for material_id in &ids {
        let Some(product) = by_id.get_mut(material_id) else {
            continue;
        };
        let mut months_json = Vec::new();
        let mut prior_stock = product.initial;
        let mut prior_sales = 0.0f64;
        for (idx, (year, month)) in month_range.iter().copied().enumerate() {
            let t = product
                .target
                .get(&(year, month))
                .copied()
                .unwrap_or_default();
            let actual = *sold.get(&(product.material, year, month)).unwrap_or(&0.0);
            let c = actual as i64;
            let past = (year, month) < (today.year(), today.month());
            let current = (year, month) == (today.year(), today.month());
            let forecast = if past {
                actual as i64
            } else if current {
                ((actual / today.day() as f64)
                    * (NaiveDate::from_ymd_opt(year, month, 1)
                        .unwrap()
                        .checked_add_months(chrono::Months::new(1))
                        .unwrap()
                        .pred_opt()
                        .unwrap()
                        .day() as f64))
                    .round_ties_even() as i64
            } else {
                t.qty
            };
            let target_raw = if past { actual } else { t.qty as f64 };
            let target = target_raw as i64;
            let price = if t.price > 0.0 {
                t.price
            } else {
                product.catalog.as_ref().map(|x| x.price).unwrap_or(0.0)
            };
            let source = if t.price > 0.0 {
                "manual"
            } else if price > 0.0 {
                "purchase_catalog"
            } else {
                "missing"
            };
            let available = if idx == 0 {
                product.initial + t.purchase as f64
            } else {
                (prior_stock - prior_sales).max(0.0) + t.purchase as f64
            };
            prior_stock = available;
            prior_sales = target_raw;
            product
                .projected
                .insert((year, month), (available, forecast, target, c, actual));
            let revenue = (if past {
                actual
            } else if current {
                actual.max(forecast as f64)
            } else {
                t.qty as f64
            }) * price;
            months_json.push(json!({"year":year,"month":month,"consolidated_qty":c,"forecast_qty":forecast,"target_qty":target,"target_price":price,"physical_stock":available as i64,"planned_purchase_qty":t.purchase,"projected_stock":available as i64,"revenue":revenue,"price_source":source}));
        }
        let catalog_cbm = product
            .catalog
            .as_ref()
            .filter(|c| c.carton_cbm > 0.0 && c.qpc > 0.0)
            .map(|c| c.carton_cbm / c.qpc);
        let lookup = match product.sku.as_str() {
            "5008" | "5009" => Some((0.002496, 732)),
            "5004" | "5005" => Some((0.002624, 696)),
            "5010" | "5011" => Some((0.0089125, 256)),
            "5006" | "5007" => Some((0.0089125, 200)),
            "5018" | "5019" => Some((0.0163724, 109)),
            "5012" | "5013" => Some((0.02132688, 84)),
            "5002" | "5003" | "5016" | "5017" => Some((0.03324038, 54)),
            "5014" | "5015" => Some((0.05229683, 34)),
            "5000" | "5001" => Some((0.06037535, 29)),
            _ => None,
        };
        let mut unit_cbm = product.cbm;
        let mut pallet = 50;
        if let Some((cbm, units)) = lookup {
            unit_cbm = cbm;
            pallet = units;
        } else if let Some(cbm) = catalog_cbm {
            unit_cbm = cbm;
        }
        let fam = product.name.to_lowercase();
        if lookup.is_none() && catalog_cbm.is_none() {
            if fam.contains("2.5l") || fam.contains("2,5l") {
                unit_cbm = 0.02132688;
                pallet = 84;
            } else if fam.contains("2l") {
                unit_cbm = 0.0163724;
                pallet = 109;
            } else if fam.contains("4.5l") || fam.contains("4,5l") {
                unit_cbm = 0.03324038;
                pallet = 54;
            } else if fam.contains("8l") {
                unit_cbm = 0.05229683;
                pallet = 34;
            } else if fam.contains("12l") {
                unit_cbm = 0.06037535;
                pallet = 29;
            }
        }
        rows.push(json!({"material_id":product.material,"product_sku":if product.sku.is_empty(){product.material.to_string()}else{product.sku.clone()},"product_name":product.name,"initial_stock":product.initial as i64,"unit_cost":product.cost,"unit_cbm":unit_cbm,"units_per_pallet":pallet,"months":months_json}));
    }
    calculate_financials(
        &by_id,
        &ids,
        &month_range,
        &configs,
        &fixed,
        &mut month_finances,
        &mut cumulative,
        &mut total_unmatched,
    );
    let summary = summary_from_months(&month_finances, total_unmatched);
    Ok(Json(
        json!({"rows":rows,"financials":{"summary":summary,"monthly":month_finances,"premises":premises(&configs)}}),
    ).into_response())
}

fn premises_default() -> Value {
    json!({"exchange_rate":0.0,"freight_value":0.0,"insurance_value":0.0,"thc_value":0.0,"siscomex_value":0.0,"extra_cost":0.0,"freight_agent_fee":0.0,"merchant_marine_tax":0.0,"storage_fee":0.0,"li_licensing_fee":0.0,"li_emission_fee":0.0,"pro_employment_fund":0.0,"customs_broker_fee":0.0,"national_transport_cost":0.0,"lisa_reception_fee":0.0,"icms_fixed_cost":0.0,"inspection_fee":0.0,"advisory_fee":0.0,"container_capacity_cbm":0.0,"source":"quick_purchase_premissas","payment_split":{"first_payment_pct":30.0,"mold_pct":70.0}})
}
fn premises(c: &HashMap<String, String>) -> Value {
    let mut p = match serde_json::from_str::<Value>(
        c.get("quick_purchase_premissas")
            .map(String::as_str)
            .unwrap_or("{}"),
    ) {
        Ok(v) => v,
        Err(_) => json!({}),
    };
    let defaults = purchase_premises_default();
    let d = defaults.as_object().unwrap();
    if !p.is_object() {
        p = json!({});
    }
    let o = p.as_object_mut().expect("premises object");
    for (k, v) in d {
        if k == "container_capacity_cbm" || k == "source" || k == "payment_split" {
            continue;
        }
        if !o.contains_key(k) {
            o.insert(k.clone(), v.clone());
        }
    }
    let cap = cfg(c, "cbm_40hc", 68.0);
    json!({"exchange_rate":p["exchange_rate"],"freight_value":p["freight_value"],"insurance_value":p["insurance_value"],"thc_value":p["thc_value"],"siscomex_value":p["siscomex_value"],"extra_cost":p["extra_cost"],"freight_agent_fee":p["freight_agent_fee"],"merchant_marine_tax":p["merchant_marine_tax"],"storage_fee":p["storage_fee"],"li_licensing_fee":p["li_licensing_fee"],"li_emission_fee":p["li_emission_fee"],"pro_employment_fund":p["pro_employment_fund"],"customs_broker_fee":p["customs_broker_fee"],"national_transport_cost":p["national_transport_cost"],"lisa_reception_fee":p["lisa_reception_fee"],"icms_fixed_cost":p["icms_fixed_cost"],"inspection_fee":p["inspection_fee"],"advisory_fee":p["advisory_fee"],"container_capacity_cbm":cap,"source":"quick_purchase_premissas","payment_split":{"first_payment_pct":30.0,"mold_pct":70.0}})
}
fn summary_zero() -> Value {
    json!({"sales_qty":0,"planned_purchase_qty":0,"gross_revenue":0.0,"net_revenue":0.0,"cmv":0.0,"sales_costs":0.0,"tax_credit":0.0,"operating_profit":0.0,"operating_margin_pct":0.0,"first_payment":0.0,"mold":0.0,"nationalization":0.0,"total_import_cash":0.0,"cash_after_purchases":0.0,"ending_stock_units":0.0,"total_ruptures":0,"unmatched_products":0})
}
fn purchase_premises_default() -> Value {
    json!({"exchange_rate":5.5,"freight_value":3000.0,"insurance_value":0.0,"thc_value":0.0,"siscomex_value":0.0,"extra_cost":0.0,"freight_agent_fee":0.0,"merchant_marine_tax":0.0,"storage_fee":0.0,"li_licensing_fee":0.0,"li_emission_fee":0.0,"pro_employment_fund":0.0,"customs_broker_fee":0.0,"national_transport_cost":0.0,"lisa_reception_fee":0.0,"icms_fixed_cost":12.0,"inspection_fee":0.0,"advisory_fee":0.0})
}

fn json_num(value: &Value, key: &str, default: f64) -> f64 {
    value.get(key).and_then(Value::as_f64).unwrap_or(default)
}

fn round_excel(value: f64) -> f64 {
    (value * 100.0 + 0.5).floor() / 100.0
}

fn import_costs(
    products: &HashMap<i64, Product>,
    order: &[i64],
    month: (i32, u32),
    premises: &Value,
) -> (i64, i64, f64, f64, f64) {
    #[derive(Clone)]
    struct Item {
        name: String,
        quantity: i64,
        catalog: Catalog,
        cbm: f64,
        net_weight: f64,
        fob: f64,
        fob_30: f64,
        payment_exw: f64,
    }

    let exchange = json_num(premises, "exchange_rate", 5.5);
    let freight = json_num(premises, "freight_value", 3000.0) * exchange;
    let insurance = json_num(premises, "insurance_value", 0.0) * exchange;
    let thc = json_num(premises, "thc_value", 0.0);
    let mut items = Vec::new();
    let mut purchase_qty = 0;
    let mut unmatched = 0;
    for id in order {
        let Some(product) = products.get(id) else {
            continue;
        };
        let quantity = product
            .target
            .get(&month)
            .copied()
            .unwrap_or_default()
            .purchase;
        if quantity <= 0 {
            continue;
        }
        purchase_qty += quantity;
        let Some(catalog) = product.catalog.clone() else {
            unmatched += 1;
            continue;
        };
        let qpc = (catalog.qpc as i64).max(1) as f64;
        let cartons = quantity as f64 / qpc;
        let carton_cbm = if catalog.l > 0.0 && catalog.w > 0.0 && catalog.h > 0.0 {
            catalog.l * catalog.w * catalog.h / 1_000_000.0
        } else {
            0.0
        };
        let cbm = carton_cbm * cartons;
        let net_weight = if catalog.nw > 0.0 {
            catalog.nw * cartons
        } else {
            (catalog.unit_nw / 1000.0) * quantity as f64
        };
        let fob = round_excel(catalog.unit_fob * quantity as f64);
        let fob_30 = round_excel(fob * 0.30);
        let unit_exw = round_excel(catalog.unit_fob * 0.30);
        items.push(Item {
            name: catalog.name.trim().to_lowercase(),
            quantity,
            catalog,
            cbm,
            net_weight,
            fob,
            fob_30,
            payment_exw: unit_exw * quantity as f64 * exchange,
        });
    }

    let unique_count = items
        .iter()
        .map(|i| i.name.as_str())
        .collect::<HashSet<_>>()
        .len()
        .max(1);
    let mut named_qty = HashMap::<String, i64>::new();
    for item in &items {
        *named_qty.entry(item.name.clone()).or_default() += item.quantity;
    }
    let total_cbm: f64 = items.iter().map(|i| i.cbm).sum();
    let total_nw: f64 = items.iter().map(|i| i.net_weight).sum();
    let siscomex = {
        let configured = json_num(premises, "siscomex_value", 0.0);
        if configured != 0.0 {
            configured
        } else if unique_count <= 1 {
            214.50
        } else {
            246.0 + (unique_count as f64 - 2.0) * 31.50
        }
    };
    let marine_config = json_num(premises, "merchant_marine_tax", 0.0);
    let marine = if marine_config == 0.0 {
        (freight + insurance) * 0.08
    } else {
        marine_config
    };
    let handling = json_num(premises, "freight_agent_fee", 0.0)
        + marine
        + json_num(premises, "storage_fee", 0.0)
        + siscomex
        + json_num(premises, "customs_broker_fee", 0.0)
        + json_num(premises, "li_licensing_fee", 0.0)
        + json_num(premises, "national_transport_cost", 0.0);

    let mut calculated = Vec::new();
    let mut global_enter = 0.0;
    let mut first = 0.0;
    let mut mold = 0.0;
    for item in &items {
        let cbm_ratio = if total_cbm > 0.0 {
            item.cbm / total_cbm
        } else {
            0.0
        };
        let nw_ratio = if total_nw > 0.0 {
            item.net_weight / total_nw
        } else {
            0.0
        };
        let freight_di = freight * nw_ratio;
        let insurance_di = insurance * nw_ratio;
        let customs = item.payment_exw + freight_di + insurance_di;
        let ii = customs * item.catalog.ii;
        let ipi = (customs + ii) * item.catalog.ipi;
        let pis = customs * item.catalog.pis;
        let cofins = customs * item.catalog.cofins;
        // calculate_operation_math() receives an operation object, so its
        // total_siscomex_brl is zero; SISCOMEX is allocated in handling_cost.
        let taxes = ii + ipi + pis + cofins;
        let handling_cost = handling * nw_ratio;
        let enter = taxes + handling_cost + customs;
        global_enter += enter;
        let icms_config = json_num(premises, "icms_fixed_cost", 12.0) / 100.0;
        let icms_rate = if icms_config > 0.0 {
            icms_config
        } else {
            item.catalog.icms
        };
        let icms = if icms_rate > 0.0 && icms_rate < 1.0 {
            enter / (1.0 - icms_rate) * icms_rate
        } else {
            0.0
        };
        first += item.fob_30 * exchange;
        mold += (item.fob - item.fob_30) * exchange;
        calculated.push((
            item,
            nw_ratio,
            cbm_ratio,
            freight_di,
            insurance_di,
            taxes,
            handling_cost,
            icms,
            enter,
        ));
    }
    let extra =
        json_num(premises, "extra_cost", 0.0) + json_num(premises, "lisa_reception_fee", 0.0);
    let mut import_total = 0.0;
    for (
        item,
        nw_ratio,
        cbm_ratio,
        _freight_di,
        _insurance_di,
        taxes,
        handling_cost,
        icms,
        enter,
    ) in calculated
    {
        let enter_share = if global_enter > 0.0 {
            enter / global_enter
        } else {
            0.0
        };
        let product_qty = named_qty
            .get(&item.name)
            .copied()
            .unwrap_or(item.quantity)
            .max(1);
        let product_share = item.quantity as f64 / product_qty as f64;
        let insurance_share = (insurance / unique_count as f64) * product_share;
        let advisory =
            (json_num(premises, "advisory_fee", 0.0) / unique_count as f64) * product_share;
        import_total += item.fob * exchange
            + taxes
            + handling_cost
            + icms
            + freight * cbm_ratio
            + thc * nw_ratio
            + insurance_share
            + advisory
            + extra * enter_share;
    }
    (purchase_qty, unmatched, first, mold, import_total)
}

fn calculate_financials(
    products: &HashMap<i64, Product>,
    product_order: &[i64],
    months: &[(i32, u32)],
    cfgs: &HashMap<String, String>,
    fixed: &HashMap<(i32, u32), f64>,
    out: &mut Vec<Value>,
    cumulative: &mut f64,
    total_unmatched: &mut i64,
) {
    let prem = serde_json::from_str::<Value>(
        cfgs.get("quick_purchase_premissas")
            .map(String::as_str)
            .unwrap_or("{}"),
    )
    .unwrap_or_else(|_| json!({}));
    for &(y, m) in months {
        let mut sales_qty = 0i64;
        let mut purchase_qty = 0i64;
        let mut gross = 0.0;
        let mut cmv = 0.0;
        let mut tax_credit = 0.0;
        let (mut first, mut mold, mut import_cash) = (0.0, 0.0, 0.0);
        let mut stock = 0.0;
        let mut ruptures = 0;
        let mut unmatched = 0;
        for id in product_order {
            let Some(p) = products.get(id) else { continue };
            let t = p.target.get(&(y, m)).copied().unwrap_or_default();
            let c = p.catalog.as_ref();
            let price = if t.price > 0.0 {
                t.price
            } else {
                c.map(|x| x.price).unwrap_or(0.0)
            };
            let (projected_stock, forecast, target, consolidated, _actual) = p
                .projected
                .get(&(y, m))
                .copied()
                .unwrap_or((0.0, 0, 0, 0, 0.0));
            let qty = if forecast != 0 && target == 0 {
                consolidated.max(forecast)
            } else {
                target
            };
            sales_qty += qty;
            gross += qty as f64 * price;
            cmv += qty as f64 * p.cost;
            tax_credit += qty as f64 * p.tax_credit;
            stock += projected_stock;
            if projected_stock < target as f64 {
                ruptures += 1;
            }
        }
        let (purchase, missing, first_payment, mold_payment, import_total) =
            import_costs(products, product_order, (y, m), &prem);
        purchase_qty += purchase;
        unmatched += missing;
        first += first_payment;
        mold += mold_payment;
        import_cash += import_total;
        *total_unmatched += unmatched;
        let commission = gross * (cfg(cfgs, "commission_percent", 0.0) / 100.0);
        let freight_cost = gross * (cfg(cfgs, "freight_percent", 0.0) / 100.0);
        let tax = gross * (cfg(cfgs, "tax_percent", 11.0) / 100.0);
        let ads = gross * (cfg(cfgs, "ads_percent", 0.0) / 100.0);
        let logistics = sales_qty as f64
            * (cfg(cfgs, "logistics_fixed_per_order", 0.0)
                + cfg(cfgs, "logistics_fixed_per_item", 0.0));
        let fixed_cost = fixed
            .get(&(y, m))
            .copied()
            .or_else(|| fixed.get(&(-1, 0)).copied())
            .unwrap_or(sales_qty as f64 * cfg(cfgs, "fixed_cost_unit", 0.0));
        let deductions = commission + freight_cost + tax + ads + logistics;
        let net = gross - commission - freight_cost - tax;
        let profit = gross - cmv - deductions - fixed_cost + tax_credit;
        let cash = profit - import_cash;
        *cumulative += cash;
        out.push(json!({"year":y,"month":m,"sales_qty":sales_qty,"planned_purchase_qty":purchase_qty,"gross_revenue":round2(gross),"net_revenue":round2(net),"cmv":round2(cmv),"commission_cost":round2(commission),"freight_cost":round2(freight_cost),"tax_cost":round2(tax),"ads_cost":round2(ads),"logistics_cost":round2(logistics),"fixed_cost":round2(fixed_cost),"tax_credit":round2(tax_credit),"operating_profit":round2(profit),"operating_margin_pct":if gross!=0.0{round2(profit/gross*100.0)}else{0.0},"first_payment":round2(first),"mold":round2(mold),"nationalization":round2(import_cash-first-mold),"total_import_cash":round2(import_cash),"cash_after_purchases":round2(cash),"cumulative_cash_flow":round2(*cumulative),"stock_units":round2(stock),"rupture_count":ruptures,"unmatched_products":unmatched}));
    }
}
fn summary_from_months(ms: &[Value], unmatched: i64) -> Value {
    let sum = |k: &str| ms.iter().map(|v| v[k].as_f64().unwrap_or(0.0)).sum::<f64>();
    let qty = |k: &str| ms.iter().map(|v| v[k].as_i64().unwrap_or(0)).sum::<i64>();
    let gross = sum("gross_revenue");
    let profit = sum("operating_profit");
    json!({"sales_qty":qty("sales_qty"),"planned_purchase_qty":qty("planned_purchase_qty"),"gross_revenue":round2(gross),"net_revenue":round2(sum("net_revenue")),"cmv":round2(sum("cmv")),"sales_costs":round2(sum("commission_cost")+sum("freight_cost")+sum("tax_cost")+sum("ads_cost")+sum("logistics_cost")+sum("fixed_cost")),"tax_credit":round2(sum("tax_credit")),"operating_profit":round2(profit),"operating_margin_pct":if gross>0.0{round2(profit/gross*100.0)}else{0.0},"first_payment":round2(sum("first_payment")),"mold":round2(sum("mold")),"nationalization":round2(sum("nationalization")),"total_import_cash":round2(sum("total_import_cash")),"cash_after_purchases":round2(sum("cash_after_purchases")),"ending_stock_units":ms.last().map(|v|v["stock_units"].as_f64().unwrap_or(0.0)).unwrap_or(0.0),"total_ruptures":qty("rupture_count"),"unmatched_products":unmatched})
}
