use super::DreError;
use chrono::{Datelike, NaiveDate, Utc};
use serde_json::{json, Value};
use sqlx::{postgres::PgConnection, Row};
use std::collections::{HashMap, HashSet};

const MONTHS: [&str; 12] = [
    "Janeiro",
    "Fevereiro",
    "Marco",
    "Abril",
    "Maio",
    "Junho",
    "Julho",
    "Agosto",
    "Setembro",
    "Outubro",
    "Novembro",
    "Dezembro",
];
const LEGACY_INTEREST: [&str; 6] = [
    "juros",
    "juros_pronampe_caixa",
    "juros_pronampe_santander",
    "juros_bndes_santander",
    "juros_emprestimo_caixa_fgi",
    "juros_pronampe",
];
const DEFAULT_SUBCATEGORIES: [(&str, &str, &str, i32); 9] = [
    ("lisa_variavel", "Lisa Variavel", "cogs", 10),
    ("ads", "ADS (Publicidade)", "variable", 10),
    ("lisa_fixo", "Logistica: Lisa Fixo", "fixed", 10),
    ("salarios", "Pessoal: Salarios Animoshop", "fixed", 20),
    ("pagamento_terceiros", "Pagamento de Terceiros", "fixed", 30),
    ("tecnologia_sistemas", "Tecnologia e Sistemas", "fixed", 40),
    (
        "outras_despesas_admin",
        "Outras Despesas Admin",
        "fixed",
        50,
    ),
    ("juros", "Juros", "financial", 10),
    (
        "outras_despesas_financeiras",
        "Outros custos financeiros",
        "financial",
        20,
    ),
];

#[derive(Clone, Debug)]
struct Definition {
    code: String,
    label: String,
    block: String,
}
#[derive(Clone, Default)]
struct Item {
    code: String,
    name: String,
    quantity: f64,
    price: f64,
    total: Option<f64>,
    cost: f64,
    real_commission: Option<f64>,
}
#[derive(Clone)]
struct Sale {
    id: i64,
    total: f64,
    total_cost: f64,
    channel: String,
    items_count: f64,
    items_json: String,
    real_freight: Option<f64>,
    uf: Option<String>,
}
#[derive(Clone, Default)]
pub(super) struct DreData {
    pub gross_revenue: f64,
    store_revenue: f64,
    marketplace_revenue: f64,
    pub taxes: f64,
    pub refunds: f64,
    pub net_revenue: f64,
    cmv: f64,
    cogs: HashMap<String, f64>,
    gross_profit: f64,
    marketplace_fees: f64,
    freight: f64,
    ads: f64,
    contribution_margin: f64,
    contribution_percent: f64,
    fixed: HashMap<String, f64>,
    fixed_total: f64,
    ebitda: f64,
    financial: HashMap<String, f64>,
    financial_titles: HashMap<String, Vec<(String, f64)>>,
    financial_total: f64,
    pub net_income: f64,
    gross_margin_percent: f64,
    pub net_margin_percent: f64,
    pub taxes_mode: String,
    cogs_defs: Vec<Definition>,
    fixed_defs: Vec<Definition>,
    financial_defs: Vec<Definition>,
}

fn internal<T>(r: Result<T, sqlx::Error>) -> Result<T, DreError> {
    r.map_err(|error| {
        tracing::error!(error = %error, "DRE database query failed");
        DreError::Internal
    })
}
fn number(row: &sqlx::postgres::PgRow, column: &str) -> f64 {
    row.try_get::<Option<String>, _>(column)
        .ok()
        .flatten()
        .and_then(|v| v.parse().ok())
        .unwrap_or(0.0)
}
fn optional_number(row: &sqlx::postgres::PgRow, column: &str) -> Option<f64> {
    row.try_get::<Option<String>, _>(column)
        .ok()
        .flatten()
        .and_then(|v| v.parse().ok())
}
fn round2(v: f64) -> f64 {
    let scaled = v * 100.0;
    let lower = scaled.floor();
    let fraction = scaled - lower;
    let rounded = if fraction == 0.5 {
        if lower as i64 % 2 == 0 {
            lower
        } else {
            lower + 1.0
        }
    } else {
        scaled.round()
    };
    rounded / 100.0
}
fn pct(v: f64, gross: f64) -> Option<f64> {
    if gross == 0.0 {
        None
    } else {
        Some(round2(v.abs() / gross * 100.0))
    }
}
fn safe_pct(v: f64, base: f64) -> f64 {
    if base == 0.0 {
        0.0
    } else {
        round2(v / base * 100.0)
    }
}
fn month_bounds(year: i32, month: i32) -> Result<(NaiveDate, NaiveDate), DreError> {
    let first = NaiveDate::from_ymd_opt(year, month as u32, 1)
        .ok_or_else(|| DreError::BadRequest("Invalid date".into()))?;
    let next = if month == 12 {
        NaiveDate::from_ymd_opt(year + 1, 1, 1)
    } else {
        NaiveDate::from_ymd_opt(year, month as u32 + 1, 1)
    }
    .ok_or_else(|| DreError::BadRequest("Invalid date".into()))?;
    Ok((
        first,
        next.pred_opt()
            .ok_or_else(|| DreError::BadRequest("Invalid date".into()))?,
    ))
}
fn current_month_bounds() -> Result<(NaiveDate, NaiveDate), DreError> {
    let local = (Utc::now() - chrono::Duration::hours(3)).date_naive();
    month_bounds(local.year(), local.month() as i32)
}
fn month_name(month: i32) -> &'static str {
    MONTHS.get((month - 1) as usize).copied().unwrap_or("")
}

pub(super) async fn compute_single(
    state: &crate::AppState,
    company_id: i64,
    year: Option<i32>,
    month: Option<i32>,
    start: Option<NaiveDate>,
    end: Option<NaiveDate>,
    mode: &str,
    exclude_air_fryer: bool,
) -> Result<DreData, DreError> {
    let mut conn = internal(state.db.acquire().await)?;
    compute_single_conn(
        &mut conn,
        company_id,
        year,
        month,
        start,
        end,
        mode,
        exclude_air_fryer,
    )
    .await
}

pub(super) async fn compute_single_tx(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    company_id: i64,
    year: Option<i32>,
    month: Option<i32>,
    start: Option<NaiveDate>,
    end: Option<NaiveDate>,
    mode: &str,
    exclude_air_fryer: bool,
) -> Result<DreData, DreError> {
    compute_single_conn(
        &mut **tx,
        company_id,
        year,
        month,
        start,
        end,
        mode,
        exclude_air_fryer,
    )
    .await
}

async fn compute_single_conn(
    conn: &mut PgConnection,
    company_id: i64,
    year: Option<i32>,
    month: Option<i32>,
    start: Option<NaiveDate>,
    end: Option<NaiveDate>,
    mode: &str,
    exclude_air_fryer: bool,
) -> Result<DreData, DreError> {
    let (first, last) = if let (Some(a), Some(b)) = (start, end) {
        (a, b)
    } else if let (Some(y), Some(m)) = (year, month) {
        month_bounds(y, m)?
    } else {
        current_month_bounds()?
    };
    let configs = load_configs(conn, company_id).await?;
    let defs = load_definitions(conn, company_id).await?;
    let cogs_defs = defs
        .iter()
        .filter(|d| d.block == "cogs")
        .cloned()
        .collect::<Vec<_>>();
    let fixed_defs = defs
        .iter()
        .filter(|d| d.block == "fixed")
        .cloned()
        .collect::<Vec<_>>();
    let mut financial_defs = defs
        .iter()
        .filter(|d| d.block == "financial")
        .cloned()
        .collect::<Vec<_>>();
    if financial_defs.iter().any(|d| d.code == "juros") {
        financial_defs.retain(|d| !LEGACY_INTEREST.contains(&d.code.as_str()) || d.code == "juros");
    }

    let sale_rows = internal(sqlx::query("SELECT id,issue_date,total_value::text,total_cost::text,channel,status,items_count,items,real_freight::text,uf FROM sales WHERE company_id=$1 AND issue_date >= $2 AND issue_date <= $3 ORDER BY id")
        .bind(company_id).bind(first).bind(last).fetch_all(&mut *conn).await)?;
    let sales: Vec<Sale> = sale_rows
        .iter()
        .filter_map(|r| {
            let status: String = r.try_get("status").ok()?;
            if !valid_sale_status(&status) {
                return None;
            }
            let _: NaiveDate = r.try_get("issue_date").ok()?;
            Some(Sale {
                id: i64::from(r.try_get::<i32, _>("id").ok()?),
                total: number(r, "total_value"),
                total_cost: number(r, "total_cost"),
                channel: r.try_get("channel").unwrap_or_default(),
                items_count: r
                    .try_get::<Option<i32>, _>("items_count")
                    .ok()
                    .flatten()
                    .unwrap_or(0) as f64,
                items_json: r.try_get("items").unwrap_or_else(|_| "[]".into()),
                real_freight: optional_number(r, "real_freight"),
                uf: r.try_get("uf").ok().flatten(),
            })
        })
        .collect();

    let mut items_map: HashMap<i64, Vec<Item>> = HashMap::new();
    if !sales.is_empty() {
        let ids = sales.iter().map(|s| s.id).collect::<Vec<_>>();
        let rows = internal(sqlx::query("SELECT sale_id,code,name,quantity::text,price::text,cost::text,real_commission::text FROM sale_items WHERE company_id=$1 AND sale_id=ANY($2)")
            .bind(company_id).bind(&ids).fetch_all(&mut *conn).await)?;
        for r in rows {
            let sale_id: i64 = i64::from(r.try_get::<i32, _>("sale_id").map_err(|error| {
                tracing::error!(error = %error, "DRE sale item decode failed");
                DreError::Internal
            })?);
            items_map.entry(sale_id).or_default().push(Item {
                code: r
                    .try_get::<Option<String>, _>("code")
                    .ok()
                    .flatten()
                    .unwrap_or_default()
                    .trim()
                    .into(),
                name: r
                    .try_get::<Option<String>, _>("name")
                    .ok()
                    .flatten()
                    .unwrap_or_default(),
                quantity: number(&r, "quantity"),
                price: number(&r, "price"),
                total: None,
                cost: number(&r, "cost"),
                real_commission: optional_number(&r, "real_commission"),
            });
        }
    }
    for sale in &sales {
        if items_map.get(&sale.id).is_none_or(Vec::is_empty) {
            items_map.insert(sale.id, parse_items(&sale.items_json));
        }
    }

    let mut product_costs = HashMap::<String, f64>::new();
    let inv = internal(
        sqlx::query(
            "SELECT material_id::text,sku,cost_price::text FROM inventory WHERE company_id=$1",
        )
        .bind(company_id)
        .fetch_all(&mut *conn)
        .await,
    )?;
    let mut sku_material: HashMap<String, Vec<String>> = HashMap::new();
    for r in inv {
        let material: String = r.try_get("material_id").unwrap_or_default();
        let sku: Option<String> = r.try_get("sku").ok().flatten();
        let cost = number(&r, "cost_price");
        if cost > 0.0 {
            product_costs.insert(material.clone(), cost);
            if let Some(sku) = sku {
                let sku = sku.trim().to_owned();
                if !sku.is_empty() {
                    product_costs.insert(sku.clone(), cost);
                    sku_material.entry(sku).or_default().push(material);
                }
            }
        }
    }
    let mut weights = HashMap::<String, f64>::new();
    if table_exists(conn, "product_profiles").await? {
        if let Ok(rows)=sqlx::query("SELECT product_sku,weight_kg::text,length_cm::text,width_cm::text,height_cm::text FROM product_profiles WHERE company_id=$1 AND weight_kg IS NOT NULL").bind(company_id).fetch_all(&mut *conn).await {
            for r in rows { let sku:String=r.try_get("product_sku").unwrap_or_default(); let weight=number(&r,"weight_kg"); if sku.trim().is_empty() || weight<=0.0 {continue;} let (l,w,h)=(number(&r,"length_cm"),number(&r,"width_cm"),number(&r,"height_cm")); let cubic=l*w*h/6000.0; let billed=if l>0.0&&w>0.0&&h>0.0&&cubic>=5.0 {weight.max(cubic)} else {weight}; weights.insert(sku.trim().into(),billed); if let Some(ids)=sku_material.get(sku.trim()) {for id in ids {weights.insert(id.clone(),billed);}} }
        }
    }

    let mut prepared: Vec<(Sale, Vec<Item>, f64)> = Vec::new();
    for sale in sales {
        let mut items = items_map.remove(&sale.id).unwrap_or_default();
        let mut total = sale.total;
        if exclude_air_fryer {
            items.retain(|i| !excluded_name(&i.name));
            if items.is_empty() {
                continue;
            }
            total = items
                .iter()
                .map(|i| i.total.unwrap_or(i.price * i.quantity))
                .sum();
        }
        prepared.push((sale, items, total));
    }
    let gross: f64 = prepared.iter().map(|x| x.2).sum();
    let mut taxes_estimated = 0.0;
    for (s, _, total) in &prepared {
        taxes_estimated += taxes(*total, &configs, &s.channel, s.uf.as_deref());
    }
    let taxes_actual =
        posting_total(conn, company_id, first, last, &["impostos_real"], "payable").await?;
    let (taxes, taxes_used) = match mode {
        "estimated" => (taxes_estimated, "estimated"),
        "actual" => (taxes_actual, "actual"),
        _ if taxes_actual > 0.0 => (taxes_actual, "actual"),
        _ => (taxes_estimated, "estimated"),
    };
    let refunds = if table_exists(conn, "refunds").await? {
        let row=internal(sqlx::query("SELECT COALESCE(SUM(amount),0)::text AS total FROM refunds WHERE company_id=$1 AND status='APPROVED' AND request_date::date >= $2 AND request_date::date <= $3").bind(company_id).bind(first).bind(last).fetch_one(&mut *conn).await)?;
        number(&row, "total")
    } else {
        0.0
    };
    let mut cmv = 0.0;
    for (sale, items, _) in &prepared {
        if sale.total_cost > 0.0 && !exclude_air_fryer {
            cmv += sale.total_cost;
        } else {
            cmv += extract_cost(items, &product_costs);
        }
    }

    let cogs_codes = cogs_defs
        .iter()
        .map(|d| d.code.as_str())
        .collect::<Vec<_>>();
    let cogs = posting_group(conn, company_id, first, last, &cogs_codes, "payable").await?;
    let lisa: f64 = cogs.values().sum();
    let market_revenue: f64 = prepared
        .iter()
        .filter(|(s, _, _)| marketplace_channel(&s.channel))
        .map(|x| x.2)
        .sum();
    let store_revenue = gross - market_revenue;
    let net_revenue = gross - taxes - refunds;
    let gross_profit = net_revenue - cmv - lisa;

    let (market_actual, freight_actual) = if let (Some(y), Some(m)) = (year, month) {
        actual_marketplace(conn, company_id, y, m, exclude_air_fryer).await?
    } else {
        (0.0, 0.0)
    };
    let mut fee_estimated = 0.0;
    let mut fee_hybrid = 0.0;
    let mut freight_estimated = 0.0;
    let mut freight_hybrid = 0.0;
    for (sale, items, total) in &prepared {
        if items.is_empty() {
            let qty = sale.items_count.max(1.0);
            let unit = total / qty;
            let comm = commission(unit, qty, &sale.channel, &configs, None)
                - subsidy(*total, &sale.channel, &configs, None);
            fee_estimated += comm;
            fee_hybrid += comm;
            freight_estimated += freight(
                *total,
                1.0,
                &sale.channel,
                &configs,
                None,
                true,
                unit,
                qty,
                None,
            );
            freight_hybrid += freight(
                *total,
                1.0,
                &sale.channel,
                &configs,
                sale.real_freight,
                false,
                unit,
                qty,
                None,
            );
        } else {
            let raw = items
                .iter()
                .map(|i| {
                    i.total
                        .filter(|t| *t != 0.0)
                        .unwrap_or(i.quantity * i.price)
                })
                .collect::<Vec<_>>();
            let sum: f64 = raw.iter().sum();
            for (i, raw_total) in items.iter().zip(raw.iter()) {
                let ratio = if sum > 0.0 {
                    *raw_total / sum
                } else {
                    1.0 / items.len() as f64
                };
                let allocated = if *total > 0.0 && sum > 0.0 {
                    *total * ratio
                } else {
                    *raw_total
                };
                let unit = if i.quantity > 0.0 {
                    allocated / i.quantity
                } else {
                    0.0
                };
                let weight = weights.get(&i.code).copied();
                fee_estimated += commission(unit, i.quantity, &sale.channel, &configs, None)
                    - subsidy(allocated, &sale.channel, &configs, None);
                fee_hybrid +=
                    commission(unit, i.quantity, &sale.channel, &configs, i.real_commission)
                        - subsidy(allocated, &sale.channel, &configs, i.real_commission);
                freight_estimated += freight(
                    allocated,
                    ratio,
                    &sale.channel,
                    &configs,
                    None,
                    true,
                    unit,
                    i.quantity,
                    weight,
                );
                freight_hybrid += freight(
                    allocated,
                    ratio,
                    &sale.channel,
                    &configs,
                    sale.real_freight,
                    false,
                    unit,
                    i.quantity,
                    weight,
                );
            }
        }
    }
    let (marketplace_fees, freight) = match mode {
        "actual" => (market_actual, freight_actual),
        "estimated" => (fee_estimated, freight_estimated),
        _ => (fee_hybrid, freight_hybrid),
    };
    let ads_module = ads_total(conn, company_id, first, last).await?;
    let ads_postings = posting_total(conn, company_id, first, last, &["ads"], "payable").await?;
    let ads = if ads_module > 0.0 {
        ads_module
    } else {
        ads_postings
    };
    let contribution = gross_profit - marketplace_fees - freight - ads;
    let fixed_codes = fixed_defs
        .iter()
        .map(|d| d.code.as_str())
        .collect::<Vec<_>>();
    let fixed = posting_group(conn, company_id, first, last, &fixed_codes, "payable").await?;
    let fixed_total: f64 = fixed.values().sum();
    let ebitda = contribution - fixed_total;
    let mut financial_codes = financial_defs
        .iter()
        .map(|d| d.code.clone())
        .collect::<HashSet<_>>();
    financial_codes.extend(LEGACY_INTEREST.iter().map(|s| s.to_string()));
    let financial_codes_v = financial_codes
        .iter()
        .map(String::as_str)
        .collect::<Vec<_>>();
    let raw_financial =
        posting_group(conn, company_id, first, last, &financial_codes_v, "payable").await?;
    let mut financial = HashMap::new();
    for (code, value) in raw_financial {
        let key = if LEGACY_INTEREST.contains(&code.as_str()) {
            "juros".into()
        } else {
            code
        };
        *financial.entry(key).or_insert(0.0) += value;
    }
    let title_rows=internal(sqlx::query("SELECT dre_subcategory,title,COALESCE(SUM(amount),0)::text AS total FROM financial_postings WHERE company_id=$1 AND type='payable' AND dre_subcategory=ANY($2) AND COALESCE(competence_date,due_date) BETWEEN $3 AND $4 GROUP BY dre_subcategory,title")
        .bind(company_id).bind(&financial_codes_v).bind(first).bind(last).fetch_all(&mut *conn).await)?;
    let mut financial_titles: HashMap<String, Vec<(String, f64)>> = HashMap::new();
    for r in title_rows {
        let code: String = r.try_get("dre_subcategory").unwrap_or_default();
        let key = if LEGACY_INTEREST.contains(&code.as_str()) {
            "juros".into()
        } else {
            code
        };
        let title: String = r.try_get("title").unwrap_or_default();
        financial_titles
            .entry(key)
            .or_default()
            .push((title, number(&r, "total")));
    }
    for titles in financial_titles.values_mut() {
        titles.sort_by(|a, b| a.0.to_lowercase().cmp(&b.0.to_lowercase()));
    }
    let financial_total: f64 = financial.values().sum();
    let net_income = ebitda - financial_total;
    Ok(DreData {
        gross_revenue: gross,
        store_revenue,
        marketplace_revenue: market_revenue,
        taxes,
        refunds,
        net_revenue,
        cmv,
        cogs,
        gross_profit,
        marketplace_fees,
        freight,
        ads,
        contribution_margin: contribution,
        contribution_percent: safe_pct(contribution, gross),
        fixed,
        fixed_total,
        ebitda,
        financial,
        financial_titles,
        financial_total,
        net_income,
        gross_margin_percent: safe_pct(gross_profit, net_revenue),
        net_margin_percent: safe_pct(net_income, gross),
        taxes_mode: taxes_used.into(),
        cogs_defs,
        fixed_defs,
        financial_defs,
    })
}

async fn load_configs(
    conn: &mut PgConnection,
    company_id: i64,
) -> Result<HashMap<String, String>, DreError> {
    let rows = internal(
        sqlx::query("SELECT key,value FROM app_config WHERE company_id=$1")
            .bind(company_id)
            .fetch_all(&mut *conn)
            .await,
    )?;
    Ok(rows
        .into_iter()
        .filter_map(|r| Some((r.try_get("key").ok()?, r.try_get("value").ok()?)))
        .collect())
}
async fn load_definitions(
    conn: &mut PgConnection,
    company_id: i64,
) -> Result<Vec<Definition>, DreError> {
    for (code, label, block, sort) in DEFAULT_SUBCATEGORIES {
        internal(sqlx::query("INSERT INTO dre_subcategory_definitions(company_id,code,label,block,sort_order,is_active,created_at,updated_at) VALUES($1,$2,$3,$4,$5,TRUE,now(),now()) ON CONFLICT(company_id,code) DO NOTHING").bind(company_id).bind(code).bind(label).bind(block).bind(sort).execute(&mut *conn).await)?;
    }
    let rows=internal(sqlx::query("SELECT code,label,block FROM dre_subcategory_definitions WHERE company_id=$1 AND is_active=TRUE ORDER BY block,sort_order,label").bind(company_id).fetch_all(&mut *conn).await)?;
    Ok(rows
        .into_iter()
        .filter_map(|r| {
            Some(Definition {
                code: r.try_get("code").ok()?,
                label: r.try_get("label").ok()?,
                block: r.try_get("block").ok()?,
            })
        })
        .filter(|d| ["cogs", "variable", "fixed", "financial"].contains(&d.block.as_str()))
        .collect())
}
async fn table_exists(conn: &mut PgConnection, table: &str) -> Result<bool, DreError> {
    let row = internal(
        sqlx::query("SELECT to_regclass($1) IS NOT NULL AS present")
            .bind(table)
            .fetch_one(&mut *conn)
            .await,
    )?;
    Ok(row.try_get("present").unwrap_or(false))
}
async fn posting_group(
    conn: &mut PgConnection,
    company: i64,
    first: NaiveDate,
    last: NaiveDate,
    codes: &[&str],
    kind: &str,
) -> Result<HashMap<String, f64>, DreError> {
    if codes.is_empty() {
        return Ok(HashMap::new());
    }
    let rows=internal(sqlx::query("SELECT dre_subcategory,COALESCE(SUM(amount),0)::text AS total FROM financial_postings WHERE company_id=$1 AND type=$2 AND dre_subcategory=ANY($3) AND COALESCE(competence_date,due_date) BETWEEN $4 AND $5 GROUP BY dre_subcategory").bind(company).bind(kind).bind(codes).bind(first).bind(last).fetch_all(&mut *conn).await)?;
    Ok(rows
        .into_iter()
        .filter_map(|r| Some((r.try_get("dre_subcategory").ok()?, number(&r, "total"))))
        .collect())
}
async fn posting_total(
    conn: &mut PgConnection,
    company: i64,
    first: NaiveDate,
    last: NaiveDate,
    codes: &[&str],
    kind: &str,
) -> Result<f64, DreError> {
    Ok(posting_group(conn, company, first, last, codes, kind)
        .await?
        .values()
        .sum())
}
async fn ads_total(
    conn: &mut PgConnection,
    company: i64,
    first: NaiveDate,
    last: NaiveDate,
) -> Result<f64, DreError> {
    let row=internal(sqlx::query("SELECT COALESCE(SUM(spent),0)::text AS total FROM ad_spend WHERE company_id=$1 AND spend_date BETWEEN $2 AND $3").bind(company).bind(first).bind(last).fetch_one(&mut *conn).await)?;
    Ok(number(&row, "total"))
}
async fn actual_marketplace(
    conn: &mut PgConnection,
    company: i64,
    year: i32,
    month: i32,
    exclude: bool,
) -> Result<(f64, f64), DreError> {
    let sql = if exclude {
        "SELECT COALESCE(SUM(ABS(COALESCE(comissoes,0))),0)::text AS fees,COALESCE(SUM(ABS(COALESCE(frete,0))),0)::text AS freight,product_name FROM marketplace_sales_records WHERE company_id=$1 AND ano=$2 AND mes=$3 GROUP BY product_name"
    } else {
        "SELECT COALESCE(SUM(ABS(COALESCE(comissoes,0))),0)::text AS fees,COALESCE(SUM(ABS(COALESCE(frete,0))),0)::text AS freight,NULL::text AS product_name FROM marketplace_sales_records WHERE company_id=$1 AND ano=$2 AND mes=$3"
    };
    let rows = internal(
        sqlx::query(sql)
            .bind(company)
            .bind(year)
            .bind(month_name(month))
            .fetch_all(&mut *conn)
            .await,
    )?;
    let mut fees = 0.0;
    let mut freight = 0.0;
    for r in rows {
        let name: Option<String> = r.try_get("product_name").ok().flatten();
        if exclude && name.as_deref().is_some_and(excluded_name) {
            continue;
        }
        fees += number(&r, "fees");
        freight += number(&r, "freight");
    }
    Ok((fees, freight))
}

fn parse_items(raw: &str) -> Vec<Item> {
    serde_json::from_str::<Value>(raw)
        .ok()
        .and_then(|v| v.as_array().cloned())
        .unwrap_or_default()
        .into_iter()
        .filter_map(|v| {
            let m = v.as_object()?;
            Some(Item {
                code: as_string(m.get("code")),
                name: as_string(m.get("name")),
                quantity: as_float(m.get("quantity")),
                price: as_float(m.get("price")),
                total: m.get("total").map(|v| as_float(Some(v))),
                cost: as_float(m.get("cost").or_else(|| m.get("cost_price"))),
                real_commission: m
                    .get("real_commission")
                    .filter(|v| !v.is_null())
                    .map(|v| as_float(Some(v))),
            })
        })
        .collect()
}
fn as_string(v: Option<&Value>) -> String {
    match v {
        Some(Value::String(s)) => s.trim().into(),
        Some(v) if !v.is_null() => v.to_string(),
        _ => String::new(),
    }
}
fn as_float(v: Option<&Value>) -> f64 {
    v.and_then(|x| x.as_f64().or_else(|| x.as_str()?.parse().ok()))
        .unwrap_or(0.0)
}
fn extract_cost(items: &[Item], costs: &HashMap<String, f64>) -> f64 {
    items
        .iter()
        .filter(|i| i.quantity > 0.0)
        .map(|i| {
            costs
                .get(&i.code)
                .or_else(|| costs.get(&i.code))
                .copied()
                .unwrap_or(i.cost)
                * i.quantity
        })
        .sum()
}
fn excluded_name(s: &str) -> bool {
    let l = s.to_lowercase();
    l.contains("airfryer") || l.contains("air fryer") || l.contains("fritadeira")
}
fn valid_sale_status(raw: &str) -> bool {
    let s = raw.trim().to_uppercase();
    ![
        "REFUNDED",
        "REEMBOLSADO",
        "REEMBOLSADA",
        "CANCELED",
        "CANCELLED",
        "CANCELADO",
        "CANCELADA",
        "RETURNED",
        "DEVOLVIDO",
        "DEVOLVIDA",
        "ESTORNADO",
        "ESTORNADA",
        "NOTFOUND",
        "TO_CONFIRM",
    ]
    .contains(&s.as_str())
        && !(["CANCEL", "REFUND", "REEMBOLS", "RETURN", "DEVOLV", "ESTORN"]
            .iter()
            .any(|x| s.contains(x)))
}
fn normalize_channel(raw: &str) -> String {
    let clean = raw
        .trim()
        .to_uppercase()
        .replace(" ANIMO SHOP", "")
        .replace(" ANIMO FILIAL", "")
        .trim()
        .to_owned();
    match clean.as_str() {
        "MERCADO LIVRE" | "MERCADO_LIVRE" | "MERCADO" | "MERCADOLIVRE" | "ML ADS"
        | "MERCADO LIVRE ADS" => "ML".into(),
        "SITE NOVO ON" | "SITE NOVOON" | "TRAY" => "SITE".into(),
        "TIK TOK" | "TIKTOK SHOP" | "TIK TOK SHOP" | "TIKTOK ANIMO SHOP" | "TIKTOK NOVOON" => {
            "TIKTOK".into()
        }
        _ if clean.starts_with("TIKTOK") || clean.starts_with("TIK TOK") => "TIKTOK".into(),
        _ if clean.starts_with("MERCADO LIVRE")
            || clean.starts_with("MERCADOLIVRE")
            || clean.starts_with("MERCADO_LIVRE") =>
        {
            "ML".into()
        }
        _ if clean.starts_with("SHOPEE") => "SHOPEE".into(),
        _ if clean.starts_with("MAGALU") || clean.starts_with("MAGAZINE") => "MAGALU".into(),
        _ if clean.starts_with("AMAZON") => "AMAZON".into(),
        _ => clean,
    }
}
fn marketplace_channel(raw: &str) -> bool {
    let n = normalize_channel(raw);
    [
        "SHOPEE",
        "ML",
        "MERCADO LIVRE",
        "AMAZON",
        "OLIST",
        "MAGALU",
        "MADEIRA MADEIRA",
        "VIA VAREJO",
        "SITE",
        "TRAY",
        "TIKTOK",
    ]
    .iter()
    .any(|t| n.contains(t))
}
fn normalize_rate(v: Option<&String>, fallback: f64) -> f64 {
    let Some(v) = v else { return fallback };
    let Ok(mut n) = v.parse::<f64>() else {
        return fallback;
    };
    if n > 1.0 {
        n /= 100.0;
    }
    n
}
fn tax_rate(config: &HashMap<String, String>, channel: &str, uf: Option<&str>) -> f64 {
    let base = config
        .get("tax_percent")
        .and_then(|x| x.parse::<f64>().ok())
        .unwrap_or(8.5);
    let ch = normalize_channel(channel);
    let ch_key = format!("marketplace_{ch}_difal");
    let ch_difal = config
        .get(&ch_key)
        .and_then(|x| x.parse().ok())
        .unwrap_or(match ch.as_str() {
            "SHOPEE" => 1.0,
            "ML" => 1.5,
            _ => 0.0,
        });
    let state_key = format!("state_{}_difal", uf.unwrap_or("").trim().to_uppercase());
    let st = config
        .get(&state_key)
        .and_then(|x| x.parse().ok())
        .unwrap_or(if state_key == "state_PE_difal" {
            5.0
        } else {
            0.0
        });
    (base + ch_difal + st) / 100.0
}
fn taxes(value: f64, config: &HashMap<String, String>, channel: &str, uf: Option<&str>) -> f64 {
    value * tax_rate(config, channel, uf)
}
fn commission(
    unit: f64,
    qty: f64,
    channel: &str,
    config: &HashMap<String, String>,
    real: Option<f64>,
) -> f64 {
    if let Some(x) = real {
        return x.abs();
    }
    if unit <= 0.0 || qty <= 0.0 {
        return 0.0;
    }
    let ch = normalize_channel(channel);
    let key = format!("marketplace_{ch}_commission");
    unit * normalize_rate(
        config
            .get(&key)
            .or_else(|| config.get("commission_percent")),
        0.175,
    ) * qty
}
fn subsidy(total: f64, channel: &str, config: &HashMap<String, String>, real: Option<f64>) -> f64 {
    if real.is_some() || total <= 0.0 {
        return 0.0;
    }
    let key = format!("marketplace_{}_erp_subsidy", normalize_channel(channel));
    config
        .get(&key)
        .and_then(|v| v.parse::<f64>().ok())
        .unwrap_or(0.0)
        .max(0.0)
        / 100.0
        * total
}
fn freight(
    total: f64,
    ratio: f64,
    channel: &str,
    config: &HashMap<String, String>,
    real: Option<f64>,
    use_raw: bool,
    _unit: f64,
    _qty: f64,
    _weight: Option<f64>,
) -> f64 {
    if !use_raw {
        if let Some(v) = real {
            return v.abs() * ratio;
        }
    }
    let ch = normalize_channel(channel);
    let key = format!("marketplace_{ch}_freight");
    let rate = normalize_rate(
        config.get(&key).or_else(|| config.get("freight_percent")),
        0.0,
    );
    total * rate
}

fn blocks(d: &DreData, gross: f64) -> Vec<Value> {
    let item = |key: &str,
                label: &str,
                value: f64,
                display: &str,
                deduction: bool,
                result: bool,
                sub: bool| json!({"key":key,"label":label,"value":value,"display_mode":display,"is_deduction":deduction,"is_result":result,"is_subitem":sub,"pct_gross":if display=="percent"||matches!(key,"faturamento_loja_virtual"|"faturamento_marketplaces"|"gastos_fixos_totais"|"despesas_financeiras_totais"){Value::Null}else{pct(value,gross).map(|v|json!(v)).unwrap_or(Value::Null)}});
    let revenue = vec![
        item(
            "faturamento_bruto",
            "(+) Faturamento Bruto Total",
            d.gross_revenue,
            "currency",
            false,
            false,
            false,
        ),
        item(
            "faturamento_loja_virtual",
            "Faturamento Loja Virtual",
            d.store_revenue,
            "currency",
            false,
            false,
            true,
        ),
        item(
            "faturamento_marketplaces",
            "Faturamento Marketplaces",
            d.marketplace_revenue,
            "currency",
            false,
            false,
            true,
        ),
        item(
            "impostos",
            "(-) Impostos",
            d.taxes,
            "currency",
            true,
            false,
            false,
        ),
        item(
            "devolucoes",
            "(-) Devolucoes e Cancelamentos",
            d.refunds,
            "currency",
            true,
            false,
            false,
        ),
        item(
            "receita_liquida",
            "(=) RECEITA LIQUIDA",
            d.net_revenue,
            "currency",
            false,
            true,
            false,
        ),
    ];
    let mut cogs = vec![item(
        "cmv",
        "(-) CMV (Custo Mercadoria Vendida)",
        d.cmv,
        "currency",
        true,
        false,
        false,
    )];
    for def in &d.cogs_defs {
        cogs.push(item(
            &def.code,
            &format!("(-) {}", def.label),
            *d.cogs.get(&def.code).unwrap_or(&0.0),
            "currency",
            true,
            false,
            false,
        ));
    }
    cogs.push(item(
        "lucro_bruto",
        "(=) LUCRO BRUTO",
        d.gross_profit,
        "currency",
        false,
        true,
        false,
    ));
    cogs.push(item(
        "margem_bruta_percent",
        "% Margem Bruta",
        d.gross_margin_percent,
        "percent",
        false,
        false,
        false,
    ));
    let variable = vec![
        item(
            "taxas_marketplace",
            "(-) Taxas Marketplace / Comissoes",
            d.marketplace_fees,
            "currency",
            true,
            false,
            false,
        ),
        item(
            "frete",
            "(-) Frete de Envio (Expedicao)",
            d.freight,
            "currency",
            true,
            false,
            false,
        ),
        item("ads", "(-) ADS", d.ads, "currency", true, false, false),
        item(
            "margem_contribuicao",
            "(=) MARGEM DE CONTRIBUICAO",
            d.contribution_margin,
            "currency",
            false,
            true,
            false,
        ),
        item(
            "margem_contribuicao_percent",
            "% Margem de Contribuicao",
            d.contribution_percent,
            "percent",
            false,
            false,
            false,
        ),
    ];
    let mut fixed = vec![item(
        "gastos_fixos_totais",
        "(-) GASTOS FIXOS TOTAIS",
        d.fixed_total,
        "currency",
        true,
        false,
        false,
    )];
    for def in &d.fixed_defs {
        fixed.push(item(
            &def.code,
            &def.label,
            *d.fixed.get(&def.code).unwrap_or(&0.0),
            "currency",
            true,
            false,
            true,
        ));
    }
    fixed.push(item(
        "ebitda",
        "(=) EBITDA (RESULTADO OPERACIONAL)",
        d.ebitda,
        "currency",
        false,
        true,
        false,
    ));
    let mut financial = vec![item(
        "despesas_financeiras_totais",
        "(-) DESPESAS FINANCEIRAS TOTAIS",
        d.financial_total,
        "currency",
        true,
        false,
        false,
    )];
    for def in &d.financial_defs {
        financial.push(item(
            &def.code,
            &def.label,
            *d.financial.get(&def.code).unwrap_or(&0.0),
            "currency",
            true,
            false,
            true,
        ));
        if let Some(titles) = d.financial_titles.get(&def.code) {
            for (title, value) in titles {
                financial.push(item(
                    &format!("{}:{}", def.code, title),
                    &format!("- {title}"),
                    *value,
                    "currency",
                    true,
                    false,
                    true,
                ));
            }
        }
    }
    financial.push(item(
        "lucro_liquido",
        "(=) LUCRO LIQUIDO DO EXERCICIO",
        d.net_income,
        "currency",
        false,
        true,
        false,
    ));
    financial.push(item(
        "margem_liquida_real",
        "% Margem Liquida Real",
        d.net_margin_percent,
        "percent",
        false,
        false,
        false,
    ));
    vec![
        block(
            "revenue",
            "1. BLOCO DE RECEITA",
            revenue,
            d.net_revenue,
            "(=) RECEITA LIQUIDA",
            "receita_liquida",
            gross,
        ),
        block(
            "cogs",
            "2. BLOCO DO PRODUTO (O Custo da Mercadoria)",
            cogs,
            d.gross_profit,
            "(=) LUCRO BRUTO",
            "lucro_bruto",
            gross,
        ),
        block(
            "variable",
            "3. BLOCO DE VENDAS (Despesas Variaveis)",
            variable,
            d.contribution_margin,
            "(=) MARGEM DE CONTRIBUICAO",
            "margem_contribuicao",
            gross,
        ),
        block(
            "fixed",
            "4. BLOCO DE ESTRUTURA (Despesas Fixas Operacionais)",
            fixed,
            d.ebitda,
            "(=) EBITDA (RESULTADO OPERACIONAL)",
            "ebitda",
            gross,
        ),
        block(
            "financial",
            "5. BLOCO FINANCEIRO (Divida e Capital)",
            financial,
            d.net_income,
            "(=) LUCRO LIQUIDO DO EXERCICIO",
            "lucro_liquido",
            gross,
        ),
    ]
}
fn block(
    id: &str,
    label: &str,
    items: Vec<Value>,
    result: f64,
    result_label: &str,
    result_key: &str,
    gross: f64,
) -> Value {
    json!({"id":id,"label":label,"items":items,"result_value":result,"result_label":result_label,"result_key":result_key,"pct_gross":pct(result,gross)})
}

pub(super) fn single_response(
    d: DreData,
    year: Option<i32>,
    month: Option<i32>,
    start: Option<NaiveDate>,
    end: Option<NaiveDate>,
) -> Value {
    let (y, m, label) = if let (Some(a), Some(b)) = (start, end) {
        (
            a.year(),
            a.month() as i32,
            format!("{} - {}", a.format("%d/%m/%Y"), b.format("%d/%m/%Y")),
        )
    } else if let (Some(y), Some(m)) = (year, month) {
        (y, m, format!("{} {}", month_name(m), y))
    } else {
        let (a, _) = current_month_bounds().unwrap_or((
            NaiveDate::from_ymd_opt(2026, 1, 1).unwrap(),
            NaiveDate::from_ymd_opt(2026, 1, 31).unwrap(),
        ));
        (
            a.year(),
            a.month() as i32,
            format!("{} {}", month_name(a.month() as i32), a.year()),
        )
    };
    json!({"year":y,"month":m,"period_label":label,"gross_revenue":d.gross_revenue,"net_revenue":d.net_revenue,"gross_profit":d.gross_profit,"contribution_margin":d.contribution_margin,"ebitda":d.ebitda,"net_income":d.net_income,"taxes_mode":d.taxes_mode,"blocks":blocks(&d,d.gross_revenue)})
}

pub(super) async fn comparative_response(
    state: &crate::AppState,
    company: i64,
    year: i32,
    start: i32,
    end: i32,
    mode: &str,
    exclude: bool,
) -> Result<Value, DreError> {
    let mut all = Vec::new();
    for month in start..=end {
        all.push(
            compute_single(
                state,
                company,
                Some(year),
                Some(month),
                None,
                None,
                mode,
                exclude,
            )
            .await?,
        );
    }
    let months = (start..=end).collect::<Vec<_>>();
    let labels = months
        .iter()
        .map(|m| format!("{} {}", month_name(*m), year))
        .collect::<Vec<_>>();
    let cols = |values: Vec<f64>| -> Vec<Value> {
        values.iter().enumerate().map(|(i,v)|json!({"year":year,"month":months[i],"period_label":labels[i],"value":v,"pct_gross":pct(*v,all[i].gross_revenue)})).collect()
    };
    let item_line = |key: &str,
                     label: &str,
                     display: &str,
                     deduction: bool,
                     result: bool,
                     sub: bool,
                     values: Vec<f64>| json!({"key":key,"label":label,"display_mode":display,"is_deduction":deduction,"is_result":result,"is_subitem":sub,"months":cols(values)});
    let vals = |f: fn(&DreData) -> f64| all.iter().map(f).collect::<Vec<_>>();
    let by_code = |f: fn(&DreData) -> &HashMap<String, f64>, code: &str| {
        all.iter()
            .map(|d| *f(d).get(code).unwrap_or(&0.0))
            .collect::<Vec<_>>()
    };
    let defs_c = &all.first().map(|d| d.cogs_defs.clone()).unwrap_or_default();
    let defs_f = &all
        .first()
        .map(|d| d.fixed_defs.clone())
        .unwrap_or_default();
    let defs_n = &all
        .first()
        .map(|d| d.financial_defs.clone())
        .unwrap_or_default();
    let revenue = vec![
        item_line(
            "faturamento_bruto",
            "(+) Faturamento Bruto Total",
            "currency",
            false,
            false,
            false,
            vals(|d| d.gross_revenue),
        ),
        item_line(
            "faturamento_loja_virtual",
            "Faturamento Loja Virtual",
            "currency",
            false,
            false,
            true,
            vals(|d| d.store_revenue),
        ),
        item_line(
            "faturamento_marketplaces",
            "Faturamento Marketplaces",
            "currency",
            false,
            false,
            true,
            vals(|d| d.marketplace_revenue),
        ),
        item_line(
            "impostos",
            "(-) Impostos",
            "currency",
            true,
            false,
            false,
            vals(|d| d.taxes),
        ),
        item_line(
            "devolucoes",
            "(-) Devolucoes e Cancelamentos",
            "currency",
            true,
            false,
            false,
            vals(|d| d.refunds),
        ),
        item_line(
            "receita_liquida",
            "(=) RECEITA LIQUIDA",
            "currency",
            false,
            true,
            false,
            vals(|d| d.net_revenue),
        ),
    ];
    let mut cogs = vec![item_line(
        "cmv",
        "(-) CMV (Custo Mercadoria Vendida)",
        "currency",
        true,
        false,
        false,
        vals(|d| d.cmv),
    )];
    for def in defs_c {
        cogs.push(item_line(
            &def.code,
            &format!("(-) {}", def.label),
            "currency",
            true,
            false,
            false,
            by_code(|d| &d.cogs, &def.code),
        ));
    }
    cogs.push(item_line(
        "lucro_bruto",
        "(=) LUCRO BRUTO",
        "currency",
        false,
        true,
        false,
        vals(|d| d.gross_profit),
    ));
    cogs.push(item_line(
        "margem_bruta_percent",
        "% Margem Bruta",
        "percent",
        false,
        false,
        false,
        vals(|d| d.gross_margin_percent),
    ));
    let variable = vec![
        item_line(
            "taxas_marketplace",
            "(-) Taxas Marketplace / Comissoes",
            "currency",
            true,
            false,
            false,
            vals(|d| d.marketplace_fees),
        ),
        item_line(
            "frete",
            "(-) Frete de Envio (Expedicao)",
            "currency",
            true,
            false,
            false,
            vals(|d| d.freight),
        ),
        item_line(
            "ads",
            "(-) ADS",
            "currency",
            true,
            false,
            false,
            vals(|d| d.ads),
        ),
        item_line(
            "margem_contribuicao",
            "(=) MARGEM DE CONTRIBUICAO",
            "currency",
            false,
            true,
            false,
            vals(|d| d.contribution_margin),
        ),
        item_line(
            "margem_contribuicao_percent",
            "% Margem de Contribuicao",
            "percent",
            false,
            false,
            false,
            vals(|d| d.contribution_percent),
        ),
    ];
    let mut fixed = vec![item_line(
        "gastos_fixos_totais",
        "(-) GASTOS FIXOS TOTAIS",
        "currency",
        true,
        false,
        false,
        vals(|d| d.fixed_total),
    )];
    for def in defs_f {
        fixed.push(item_line(
            &def.code,
            &def.label,
            "currency",
            true,
            false,
            true,
            by_code(|d| &d.fixed, &def.code),
        ));
    }
    fixed.push(item_line(
        "ebitda",
        "(=) EBITDA (RESULTADO OPERACIONAL)",
        "currency",
        false,
        true,
        false,
        vals(|d| d.ebitda),
    ));
    let mut fin = vec![item_line(
        "despesas_financeiras_totais",
        "(-) DESPESAS FINANCEIRAS TOTAIS",
        "currency",
        true,
        false,
        false,
        vals(|d| d.financial_total),
    )];
    for def in defs_n {
        fin.push(item_line(
            &def.code,
            &def.label,
            "currency",
            true,
            false,
            true,
            by_code(|d| &d.financial, &def.code),
        ));
    }
    fin.push(item_line(
        "lucro_liquido",
        "(=) LUCRO LIQUIDO DO EXERCICIO",
        "currency",
        false,
        true,
        false,
        vals(|d| d.net_income),
    ));
    fin.push(item_line(
        "margem_liquida_real",
        "% Margem Liquida Real",
        "percent",
        false,
        false,
        false,
        vals(|d| d.net_margin_percent),
    ));
    let gross = vals(|d| d.gross_revenue);
    let cblocks = vec![
        comp_block(
            "revenue",
            "1. BLOCO DE RECEITA",
            "(=) RECEITA LIQUIDA",
            "receita_liquida",
            revenue,
            vals(|d| d.net_revenue),
            &months,
            year,
            &labels,
            &gross,
        ),
        comp_block(
            "cogs",
            "2. BLOCO DO PRODUTO (O Custo da Mercadoria)",
            "(=) LUCRO BRUTO",
            "lucro_bruto",
            cogs,
            vals(|d| d.gross_profit),
            &months,
            year,
            &labels,
            &gross,
        ),
        comp_block(
            "variable",
            "3. BLOCO DE VENDAS (Despesas Variaveis)",
            "(=) MARGEM DE CONTRIBUICAO",
            "margem_contribuicao",
            variable,
            vals(|d| d.contribution_margin),
            &months,
            year,
            &labels,
            &gross,
        ),
        comp_block(
            "fixed",
            "4. BLOCO DE ESTRUTURA (Despesas Fixas Operacionais)",
            "(=) EBITDA (RESULTADO OPERACIONAL)",
            "ebitda",
            fixed,
            vals(|d| d.ebitda),
            &months,
            year,
            &labels,
            &gross,
        ),
        comp_block(
            "financial",
            "5. BLOCO FINANCEIRO (Divida e Capital)",
            "(=) LUCRO LIQUIDO DO EXERCICIO",
            "lucro_liquido",
            fin,
            vals(|d| d.net_income),
            &months,
            year,
            &labels,
            &gross,
        ),
    ];
    Ok(
        json!({"year":year,"month_start":start,"month_end":end,"period_labels":labels,"blocks":cblocks}),
    )
}
fn comp_block(
    id: &str,
    label: &str,
    result_label: &str,
    result_key: &str,
    items: Vec<Value>,
    values: Vec<f64>,
    months: &[i32],
    year: i32,
    labels: &[String],
    gross: &[f64],
) -> Value {
    json!({"id":id,"label":label,"result_label":result_label,"result_key":result_key,"items":items,"result_months":values.iter().enumerate().map(|(i,v)|json!({"year":year,"month":months[i],"period_label":labels[i],"value":v,"pct_gross":pct(*v,gross[i])})).collect::<Vec<_>>()})
}
