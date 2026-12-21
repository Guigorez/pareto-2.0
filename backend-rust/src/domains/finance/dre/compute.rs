use super::DreError;
use chrono::{Datelike, NaiveDate, Utc};
use serde_json::{json, Value};
use sqlx::{postgres::PgConnection, Row};
use std::collections::{HashMap, HashSet};
use std::sync::Arc;
use tokio::task::JoinSet;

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
    uf: String,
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

#[derive(Clone, Default)]
struct ChannelRates {
    commission_rate: f64,
    freight_rate: f64,
    subsidy_rate: f64,
    tax_base_pp: f64,
    marketplace: bool,
}
impl ChannelRates {
    fn from_configs(config: &HashMap<String, String>, channel: &str) -> Self {
        let commission_rate = normalize_rate(
            config
                .get(&format!("marketplace_{channel}_commission"))
                .or_else(|| config.get("commission_percent")),
            0.175,
        );
        let freight_rate = normalize_rate(
            config
                .get(&format!("marketplace_{channel}_freight"))
                .or_else(|| config.get("freight_percent")),
            0.0,
        );
        let subsidy_rate = config
            .get(&format!("marketplace_{channel}_erp_subsidy"))
            .and_then(|v| v.parse::<f64>().ok())
            .unwrap_or(0.0)
            .max(0.0)
            / 100.0;
        let base = config
            .get("tax_percent")
            .and_then(|x| x.parse::<f64>().ok())
            .unwrap_or(8.5);
        let ch_difal: f64 = config
            .get(&format!("marketplace_{channel}_difal"))
            .and_then(|x| x.parse().ok())
            .unwrap_or(match channel {
                "SHOPEE" => 1.0,
                "ML" => 1.5,
                _ => 0.0,
            });
        let marketplace = [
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
        .any(|t| channel.contains(t));
        Self {
            commission_rate,
            freight_rate,
            subsidy_rate,
            tax_base_pp: base + ch_difal,
            marketplace,
        }
    }
}

struct Preloaded {
    configs: HashMap<String, String>,
    cogs_defs: Vec<Definition>,
    fixed_defs: Vec<Definition>,
    financial_defs: Vec<Definition>,
    product_costs: HashMap<String, f64>,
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
    let preloaded = load_preloaded(conn, company_id).await?;
    compute_loaded(
        conn,
        company_id,
        first,
        last,
        year,
        month,
        mode,
        exclude_air_fryer,
        &preloaded,
    )
    .await
}

async fn load_preloaded(
    conn: &mut PgConnection,
    company_id: i64,
) -> Result<Preloaded, DreError> {
    let configs = load_configs(conn, company_id).await?;
    let defs = load_definitions(conn, company_id).await?;
    let mut cogs_defs = Vec::new();
    let mut fixed_defs = Vec::new();
    let mut financial_defs = Vec::new();
    for def in defs {
        match def.block.as_str() {
            "cogs" => cogs_defs.push(def),
            "fixed" => fixed_defs.push(def),
            "financial" => financial_defs.push(def),
            _ => {}
        }
    }
    if financial_defs.iter().any(|d| d.code == "juros") {
        financial_defs.retain(|d| !LEGACY_INTEREST.contains(&d.code.as_str()) || d.code == "juros");
    }
    let product_costs = load_product_costs(conn, company_id).await?;
    Ok(Preloaded {
        configs,
        cogs_defs,
        fixed_defs,
        financial_defs,
        product_costs,
    })
}

async fn load_product_costs(
    conn: &mut PgConnection,
    company_id: i64,
) -> Result<HashMap<String, f64>, DreError> {
    let inv = internal(
        sqlx::query(
            "SELECT material_id::text,sku,cost_price::text FROM inventory WHERE company_id=$1",
        )
        .bind(company_id)
        .fetch_all(&mut *conn)
        .await,
    )?;
    let mut product_costs = HashMap::new();
    for r in inv {
        let material: String = r.try_get("material_id").unwrap_or_default();
        let sku: Option<String> = r.try_get("sku").ok().flatten();
        let cost = number(&r, "cost_price");
        if cost > 0.0 {
            product_costs.insert(material, cost);
            if let Some(sku) = sku {
                let sku = sku.trim().to_owned();
                if !sku.is_empty() {
                    product_costs.insert(sku, cost);
                }
            }
        }
    }
    Ok(product_costs)
}

async fn compute_loaded(
    conn: &mut PgConnection,
    company_id: i64,
    first: NaiveDate,
    last: NaiveDate,
    year: Option<i32>,
    month: Option<i32>,
    mode: &str,
    exclude_air_fryer: bool,
    preloaded: &Preloaded,
) -> Result<DreData, DreError> {
    let Preloaded {
        configs,
        cogs_defs,
        fixed_defs,
        financial_defs,
        product_costs,
    } = preloaded;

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
                channel: normalize_channel(&r.try_get::<String, _>("channel").unwrap_or_default()),
                items_count: r
                    .try_get::<Option<i32>, _>("items_count")
                    .ok()
                    .flatten()
                    .unwrap_or(0) as f64,
                items_json: r.try_get("items").unwrap_or_else(|_| "[]".into()),
                real_freight: optional_number(r, "real_freight"),
                uf: r
                    .try_get::<Option<String>, _>("uf")
                    .ok()
                    .flatten()
                    .unwrap_or_default()
                    .trim()
                    .to_uppercase(),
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
    let mut channel_rates: HashMap<String, ChannelRates> = HashMap::new();
    let mut state_rates: HashMap<String, f64> = HashMap::new();
    for (sale, _, _) in &prepared {
        channel_rates
            .entry(sale.channel.clone())
            .or_insert_with(|| ChannelRates::from_configs(configs, &sale.channel));
        state_rates
            .entry(sale.uf.clone())
            .or_insert_with(|| state_difal_rate(configs, &sale.uf));
    }
    let mut taxes_estimated = 0.0;
    for (sale, _, total) in &prepared {
        let rates = &channel_rates[&sale.channel];
        let st = state_rates[&sale.uf];
        taxes_estimated += *total * ((rates.tax_base_pp + st) / 100.0);
    }

    let cogs_codes = cogs_defs
        .iter()
        .map(|d| d.code.as_str())
        .collect::<Vec<_>>();
    let fixed_codes = fixed_defs
        .iter()
        .map(|d| d.code.as_str())
        .collect::<Vec<_>>();
    let mut financial_codes = financial_defs
        .iter()
        .map(|d| d.code.clone())
        .collect::<HashSet<_>>();
    financial_codes.extend(LEGACY_INTEREST.iter().map(|s| (*s).to_string()));
    let mut posting_codes = Vec::<&str>::new();
    posting_codes.extend(cogs_codes.iter().copied());
    posting_codes.extend(fixed_codes.iter().copied());
    posting_codes.extend(financial_codes.iter().map(String::as_str));
    posting_codes.push("impostos_real");
    posting_codes.push("ads");
    let posting_rows = internal(sqlx::query("SELECT type,dre_subcategory,title,COALESCE(SUM(amount),0)::text AS title_total,COALESCE(SUM(SUM(amount)) OVER (PARTITION BY type,dre_subcategory),0)::text AS subtotal FROM financial_postings WHERE company_id=$1 AND type='payable' AND dre_subcategory=ANY($2) AND COALESCE(competence_date,due_date) BETWEEN $3 AND $4 GROUP BY type,dre_subcategory,title")
        .bind(company_id).bind(posting_codes.as_slice()).bind(first).bind(last).fetch_all(&mut *conn).await)?;
    let mut subcategory_totals: HashMap<String, f64> = HashMap::new();
    let mut financial_title_rows: Vec<(String, String, f64)> = Vec::new();
    for r in posting_rows {
        let Ok(code) = r.try_get::<String, _>("dre_subcategory") else {
            continue;
        };
        let subtotal = number(&r, "subtotal");
        subcategory_totals.entry(code.clone()).or_insert(subtotal);
        if financial_codes.contains(&code) {
            let title: String = r
                .try_get::<Option<String>, _>("title")
                .ok()
                .flatten()
                .unwrap_or_default();
            financial_title_rows.push((code, title, number(&r, "title_total")));
        }
    }
    let taxes_actual = subcategory_totals
        .get("impostos_real")
        .copied()
        .unwrap_or(0.0);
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
            cmv += extract_cost(items, product_costs);
        }
    }

    let cogs = cogs_codes
        .iter()
        .filter_map(|code| {
            subcategory_totals
                .get(*code)
                .map(|value| ((*code).to_string(), *value))
        })
        .collect::<HashMap<_, _>>();
    let lisa: f64 = cogs.values().sum();
    let market_revenue: f64 = prepared
        .iter()
        .filter(|(s, _, _)| channel_rates[&s.channel].marketplace)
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
        let rates = &channel_rates[&sale.channel];
        if items.is_empty() {
            let qty = sale.items_count.max(1.0);
            let unit = total / qty;
            let comm = commission(unit, qty, rates, None) - subsidy(*total, rates, None);
            fee_estimated += comm;
            fee_hybrid += comm;
            freight_estimated += freight(*total, 1.0, rates, None, true);
            freight_hybrid += freight(*total, 1.0, rates, sale.real_freight, false);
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
                fee_estimated += commission(unit, i.quantity, rates, None)
                    - subsidy(allocated, rates, None);
                fee_hybrid += commission(unit, i.quantity, rates, i.real_commission)
                    - subsidy(allocated, rates, i.real_commission);
                freight_estimated += freight(allocated, ratio, rates, None, true);
                freight_hybrid += freight(allocated, ratio, rates, sale.real_freight, false);
            }
        }
    }
    let (marketplace_fees, freight) = match mode {
        "actual" => (market_actual, freight_actual),
        "estimated" => (fee_estimated, freight_estimated),
        _ => (fee_hybrid, freight_hybrid),
    };
    let ads_module = ads_total(conn, company_id, first, last).await?;
    let ads_postings = subcategory_totals.get("ads").copied().unwrap_or(0.0);
    let ads = if ads_module > 0.0 {
        ads_module
    } else {
        ads_postings
    };
    let contribution = gross_profit - marketplace_fees - freight - ads;
    let fixed = fixed_codes
        .iter()
        .filter_map(|code| {
            subcategory_totals
                .get(*code)
                .map(|value| ((*code).to_string(), *value))
        })
        .collect::<HashMap<_, _>>();
    let fixed_total: f64 = fixed.values().sum();
    let ebitda = contribution - fixed_total;
    let mut financial = HashMap::new();
    for code in &financial_codes {
        if let Some(value) = subcategory_totals.get(code) {
            let key = if LEGACY_INTEREST.contains(&code.as_str()) {
                "juros".to_string()
            } else {
                code.clone()
            };
            *financial.entry(key).or_insert(0.0) += *value;
        }
    }
    let mut financial_titles: HashMap<String, Vec<(String, f64)>> = HashMap::new();
    for (code, title, total) in financial_title_rows {
        let key = if LEGACY_INTEREST.contains(&code.as_str()) {
            "juros".to_string()
        } else {
            code
        };
        financial_titles.entry(key).or_default().push((title, total));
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
        cogs_defs: cogs_defs.clone(),
        fixed_defs: fixed_defs.clone(),
        financial_defs: financial_defs.clone(),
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
    let select_sql = "SELECT code,label,block FROM dre_subcategory_definitions WHERE company_id=$1 AND is_active=TRUE ORDER BY block,sort_order,label";
    let mut rows = internal(
        sqlx::query(select_sql)
            .bind(company_id)
            .fetch_all(&mut *conn)
            .await,
    )?;
    if rows.is_empty() {
        let has_any = internal(
            sqlx::query_scalar::<_, bool>(
                "SELECT EXISTS(SELECT 1 FROM dre_subcategory_definitions WHERE company_id=$1)",
            )
            .bind(company_id)
            .fetch_one(&mut *conn)
            .await,
        )?;
        if !has_any {
            internal(
                sqlx::query(
                    r#"
                    INSERT INTO dre_subcategory_definitions(company_id,code,label,block,sort_order,is_active,created_at,updated_at) VALUES
                      ($1,'lisa_variavel','Lisa Variavel','cogs',10,TRUE,now(),now()),
                      ($1,'ads','ADS (Publicidade)','variable',10,TRUE,now(),now()),
                      ($1,'lisa_fixo','Logistica: Lisa Fixo','fixed',10,TRUE,now(),now()),
                      ($1,'salarios','Pessoal: Salarios Animoshop','fixed',20,TRUE,now(),now()),
                      ($1,'pagamento_terceiros','Pagamento de Terceiros','fixed',30,TRUE,now(),now()),
                      ($1,'tecnologia_sistemas','Tecnologia e Sistemas','fixed',40,TRUE,now(),now()),
                      ($1,'outras_despesas_admin','Outras Despesas Admin','fixed',50,TRUE,now(),now()),
                      ($1,'juros','Juros','financial',10,TRUE,now(),now()),
                      ($1,'outras_despesas_financeiras','Outros custos financeiros','financial',20,TRUE,now(),now())
                    ON CONFLICT(company_id,code) DO NOTHING
                    "#,
                )
                .bind(company_id)
                .execute(&mut *conn)
                .await,
            )?;
            rows = internal(
                sqlx::query(select_sql)
                    .bind(company_id)
                    .fetch_all(&mut *conn)
                    .await,
            )?;
        }
    }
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
        .map(|i| costs.get(&i.code).copied().unwrap_or(i.cost) * i.quantity)
        .sum()
}
fn excluded_name(s: &str) -> bool {
    let l = s.to_lowercase();
    l.contains("airfryer") || l.contains("air fryer") || l.contains("fritadeira")
}
fn valid_sale_status(raw: &str) -> bool {
    let s = raw.trim().to_uppercase();
    !matches!(s.as_str(), "NOTFOUND" | "TO_CONFIRM")
        && !["CANCEL", "REFUND", "REEMBOLS", "RETURN", "DEVOLV", "ESTORN"]
            .iter()
            .any(|x| s.contains(x))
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
fn state_difal_rate(config: &HashMap<String, String>, uf: &str) -> f64 {
    let state_key = format!("state_{uf}_difal");
    config
        .get(&state_key)
        .and_then(|x| x.parse().ok())
        .unwrap_or(if state_key == "state_PE_difal" {
            5.0
        } else {
            0.0
        })
}
fn commission(unit: f64, qty: f64, rates: &ChannelRates, real: Option<f64>) -> f64 {
    if let Some(x) = real {
        return x.abs();
    }
    if unit <= 0.0 || qty <= 0.0 {
        return 0.0;
    }
    unit * rates.commission_rate * qty
}
fn subsidy(total: f64, rates: &ChannelRates, real: Option<f64>) -> f64 {
    if real.is_some() || total <= 0.0 {
        return 0.0;
    }
    rates.subsidy_rate * total
}
fn freight(
    total: f64,
    ratio: f64,
    rates: &ChannelRates,
    real: Option<f64>,
    use_raw: bool,
) -> f64 {
    if !use_raw {
        if let Some(v) = real {
            return v.abs() * ratio;
        }
    }
    total * rates.freight_rate
}

#[derive(Clone)]
enum Source {
    GrossRevenue,
    StoreRevenue,
    MarketplaceRevenue,
    Taxes,
    Refunds,
    NetRevenue,
    Cmv,
    GrossProfit,
    GrossMarginPercent,
    MarketplaceFees,
    Freight,
    Ads,
    ContributionMargin,
    ContributionPercent,
    FixedTotal,
    Ebitda,
    FinancialTotal,
    NetIncome,
    NetMarginPercent,
    Cogs(String),
    Fixed(String),
    Financial(String),
    Literal(f64),
}
impl Source {
    fn value(&self, d: &DreData) -> f64 {
        match self {
            Self::GrossRevenue => d.gross_revenue,
            Self::StoreRevenue => d.store_revenue,
            Self::MarketplaceRevenue => d.marketplace_revenue,
            Self::Taxes => d.taxes,
            Self::Refunds => d.refunds,
            Self::NetRevenue => d.net_revenue,
            Self::Cmv => d.cmv,
            Self::GrossProfit => d.gross_profit,
            Self::GrossMarginPercent => d.gross_margin_percent,
            Self::MarketplaceFees => d.marketplace_fees,
            Self::Freight => d.freight,
            Self::Ads => d.ads,
            Self::ContributionMargin => d.contribution_margin,
            Self::ContributionPercent => d.contribution_percent,
            Self::FixedTotal => d.fixed_total,
            Self::Ebitda => d.ebitda,
            Self::FinancialTotal => d.financial_total,
            Self::NetIncome => d.net_income,
            Self::NetMarginPercent => d.net_margin_percent,
            Self::Cogs(code) => d.cogs.get(code).copied().unwrap_or(0.0),
            Self::Fixed(code) => d.fixed.get(code).copied().unwrap_or(0.0),
            Self::Financial(code) => d.financial.get(code).copied().unwrap_or(0.0),
            Self::Literal(value) => *value,
        }
    }
}
struct LayoutItem {
    key: String,
    label: String,
    display: &'static str,
    deduction: bool,
    result: bool,
    sub: bool,
    source: Source,
}
struct LayoutBlock {
    id: &'static str,
    label: &'static str,
    result_label: &'static str,
    result_key: &'static str,
    result_source: Source,
    items: Vec<LayoutItem>,
}
fn build_layout(
    cogs_defs: &[Definition],
    fixed_defs: &[Definition],
    financial_defs: &[Definition],
    financial_titles: Option<&HashMap<String, Vec<(String, f64)>>>,
) -> Vec<LayoutBlock> {
    let mk_item = |key: String,
                   label: String,
                   display: &'static str,
                   deduction: bool,
                   result: bool,
                   sub: bool,
                   source: Source| LayoutItem {
        key,
        label,
        display,
        deduction,
        result,
        sub,
        source,
    };
    let revenue_items = vec![
        mk_item(
            "faturamento_bruto".into(),
            "(+) Faturamento Bruto Total".into(),
            "currency",
            false,
            false,
            false,
            Source::GrossRevenue,
        ),
        mk_item(
            "faturamento_loja_virtual".into(),
            "Faturamento Loja Virtual".into(),
            "currency",
            false,
            false,
            true,
            Source::StoreRevenue,
        ),
        mk_item(
            "faturamento_marketplaces".into(),
            "Faturamento Marketplaces".into(),
            "currency",
            false,
            false,
            true,
            Source::MarketplaceRevenue,
        ),
        mk_item(
            "impostos".into(),
            "(-) Impostos".into(),
            "currency",
            true,
            false,
            false,
            Source::Taxes,
        ),
        mk_item(
            "devolucoes".into(),
            "(-) Devolucoes e Cancelamentos".into(),
            "currency",
            true,
            false,
            false,
            Source::Refunds,
        ),
        mk_item(
            "receita_liquida".into(),
            "(=) RECEITA LIQUIDA".into(),
            "currency",
            false,
            true,
            false,
            Source::NetRevenue,
        ),
    ];
    let mut cogs_items = vec![mk_item(
        "cmv".into(),
        "(-) CMV (Custo Mercadoria Vendida)".into(),
        "currency",
        true,
        false,
        false,
        Source::Cmv,
    )];
    for def in cogs_defs {
        cogs_items.push(mk_item(
            def.code.clone(),
            format!("(-) {}", def.label),
            "currency",
            true,
            false,
            false,
            Source::Cogs(def.code.clone()),
        ));
    }
    cogs_items.push(mk_item(
        "lucro_bruto".into(),
        "(=) LUCRO BRUTO".into(),
        "currency",
        false,
        true,
        false,
        Source::GrossProfit,
    ));
    cogs_items.push(mk_item(
        "margem_bruta_percent".into(),
        "% Margem Bruta".into(),
        "percent",
        false,
        false,
        false,
        Source::GrossMarginPercent,
    ));
    let variable_items = vec![
        mk_item(
            "taxas_marketplace".into(),
            "(-) Taxas Marketplace / Comissoes".into(),
            "currency",
            true,
            false,
            false,
            Source::MarketplaceFees,
        ),
        mk_item(
            "frete".into(),
            "(-) Frete de Envio (Expedicao)".into(),
            "currency",
            true,
            false,
            false,
            Source::Freight,
        ),
        mk_item(
            "ads".into(),
            "(-) ADS".into(),
            "currency",
            true,
            false,
            false,
            Source::Ads,
        ),
        mk_item(
            "margem_contribuicao".into(),
            "(=) MARGEM DE CONTRIBUICAO".into(),
            "currency",
            false,
            true,
            false,
            Source::ContributionMargin,
        ),
        mk_item(
            "margem_contribuicao_percent".into(),
            "% Margem de Contribuicao".into(),
            "percent",
            false,
            false,
            false,
            Source::ContributionPercent,
        ),
    ];
    let mut fixed_items = vec![mk_item(
        "gastos_fixos_totais".into(),
        "(-) GASTOS FIXOS TOTAIS".into(),
        "currency",
        true,
        false,
        false,
        Source::FixedTotal,
    )];
    for def in fixed_defs {
        fixed_items.push(mk_item(
            def.code.clone(),
            def.label.clone(),
            "currency",
            true,
            false,
            true,
            Source::Fixed(def.code.clone()),
        ));
    }
    fixed_items.push(mk_item(
        "ebitda".into(),
        "(=) EBITDA (RESULTADO OPERACIONAL)".into(),
        "currency",
        false,
        true,
        false,
        Source::Ebitda,
    ));
    let mut financial_items = vec![mk_item(
        "despesas_financeiras_totais".into(),
        "(-) DESPESAS FINANCEIRAS TOTAIS".into(),
        "currency",
        true,
        false,
        false,
        Source::FinancialTotal,
    )];
    for def in financial_defs {
        financial_items.push(mk_item(
            def.code.clone(),
            def.label.clone(),
            "currency",
            true,
            false,
            true,
            Source::Financial(def.code.clone()),
        ));
        if let Some(titles) = financial_titles.and_then(|map| map.get(&def.code)) {
            for (title, value) in titles {
                financial_items.push(mk_item(
                    format!("{}:{}", def.code, title),
                    format!("- {title}"),
                    "currency",
                    true,
                    false,
                    true,
                    Source::Literal(*value),
                ));
            }
        }
    }
    financial_items.push(mk_item(
        "lucro_liquido".into(),
        "(=) LUCRO LIQUIDO DO EXERCICIO".into(),
        "currency",
        false,
        true,
        false,
        Source::NetIncome,
    ));
    financial_items.push(mk_item(
        "margem_liquida_real".into(),
        "% Margem Liquida Real".into(),
        "percent",
        false,
        false,
        false,
        Source::NetMarginPercent,
    ));
    vec![
        LayoutBlock {
            id: "revenue",
            label: "1. BLOCO DE RECEITA",
            result_label: "(=) RECEITA LIQUIDA",
            result_key: "receita_liquida",
            result_source: Source::NetRevenue,
            items: revenue_items,
        },
        LayoutBlock {
            id: "cogs",
            label: "2. BLOCO DO PRODUTO (O Custo da Mercadoria)",
            result_label: "(=) LUCRO BRUTO",
            result_key: "lucro_bruto",
            result_source: Source::GrossProfit,
            items: cogs_items,
        },
        LayoutBlock {
            id: "variable",
            label: "3. BLOCO DE VENDAS (Despesas Variaveis)",
            result_label: "(=) MARGEM DE CONTRIBUICAO",
            result_key: "margem_contribuicao",
            result_source: Source::ContributionMargin,
            items: variable_items,
        },
        LayoutBlock {
            id: "fixed",
            label: "4. BLOCO DE ESTRUTURA (Despesas Fixas Operacionais)",
            result_label: "(=) EBITDA (RESULTADO OPERACIONAL)",
            result_key: "ebitda",
            result_source: Source::Ebitda,
            items: fixed_items,
        },
        LayoutBlock {
            id: "financial",
            label: "5. BLOCO FINANCEIRO (Divida e Capital)",
            result_label: "(=) LUCRO LIQUIDO DO EXERCICIO",
            result_key: "lucro_liquido",
            result_source: Source::NetIncome,
            items: financial_items,
        },
    ]
}

fn blocks(d: &DreData, gross: f64) -> Vec<Value> {
    build_layout(
        &d.cogs_defs,
        &d.fixed_defs,
        &d.financial_defs,
        Some(&d.financial_titles),
    )
    .into_iter()
    .map(|block| {
        let items = block
            .items
            .iter()
            .map(|item| {
                let value = item.source.value(d);
                let pct_gross = if item.display == "percent"
                    || matches!(
                        item.key.as_str(),
                        "faturamento_loja_virtual"
                            | "faturamento_marketplaces"
                            | "gastos_fixos_totais"
                            | "despesas_financeiras_totais"
                    )
                {
                    Value::Null
                } else {
                    json!(pct(value, gross))
                };
                json!({
                    "key": &item.key,
                    "label": &item.label,
                    "value": value,
                    "display_mode": item.display,
                    "is_deduction": item.deduction,
                    "is_result": item.result,
                    "is_subitem": item.sub,
                    "pct_gross": pct_gross
                })
            })
            .collect::<Vec<_>>();
        let result = block.result_source.value(d);
        json!({"id": block.id, "label": block.label, "items": items, "result_value": result, "result_label": block.result_label, "result_key": block.result_key, "pct_gross": pct(result, gross)})
    })
    .collect()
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
    let mut conn = internal(state.db.acquire().await)?;
    let preloaded = Arc::new(load_preloaded(&mut conn, company).await?);
    drop(conn);
    let months = (start..=end).collect::<Vec<_>>();
    let mut all: Vec<DreData> = Vec::with_capacity(months.len());
    const MAX_CONCURRENT_MONTHS: usize = 4;
    for chunk in months.chunks(MAX_CONCURRENT_MONTHS) {
        let mut tasks = JoinSet::new();
        for &month in chunk {
            let pool = state.db.clone();
            let preloaded = Arc::clone(&preloaded);
            let mode = mode.to_owned();
            tasks.spawn(async move {
                let mut conn = internal(pool.acquire().await)?;
                let (first, last) = month_bounds(year, month)?;
                let data = compute_loaded(
                    &mut conn,
                    company,
                    first,
                    last,
                    Some(year),
                    Some(month),
                    &mode,
                    exclude,
                    &preloaded,
                )
                .await?;
                Ok::<_, DreError>((month, data))
            });
        }
        let mut chunk_results: Vec<(i32, DreData)> = Vec::with_capacity(chunk.len());
        while let Some(joined) = tasks.join_next().await {
            match joined {
                Ok(Ok(result)) => chunk_results.push(result),
                Ok(Err(error)) => return Err(error),
                Err(error) => {
                    tracing::error!(error = %error, "DRE comparative task failed");
                    return Err(DreError::Internal);
                }
            }
        }
        chunk_results.sort_by_key(|(month, _)| *month);
        all.extend(chunk_results.into_iter().map(|(_, data)| data));
    }
    let labels = months
        .iter()
        .map(|m| format!("{} {}", month_name(*m), year))
        .collect::<Vec<_>>();
    let gross = all.iter().map(|d| d.gross_revenue).collect::<Vec<_>>();
    let month_cols = |values: &[f64]| -> Vec<Value> {
        values
            .iter()
            .enumerate()
            .map(|(i, v)| {
                json!({"year":year,"month":months[i],"period_label":labels[i],"value":v,"pct_gross":pct(*v,gross[i])})
            })
            .collect()
    };
    let empty_defs: Vec<Definition> = Vec::new();
    let (defs_c, defs_f, defs_n) = match all.first() {
        Some(d) => (&d.cogs_defs[..], &d.fixed_defs[..], &d.financial_defs[..]),
        None => (&empty_defs[..], &empty_defs[..], &empty_defs[..]),
    };
    let layout = build_layout(defs_c, defs_f, defs_n, None);
    let cblocks = layout
        .iter()
        .map(|block| {
            let items = block
                .items
                .iter()
                .map(|item| {
                    let values = all
                        .iter()
                        .map(|d| item.source.value(d))
                        .collect::<Vec<_>>();
                    json!({
                        "key": &item.key,
                        "label": &item.label,
                        "display_mode": item.display,
                        "is_deduction": item.deduction,
                        "is_result": item.result,
                        "is_subitem": item.sub,
                        "months": month_cols(&values)
                    })
                })
                .collect::<Vec<_>>();
            let values = all
                .iter()
                .map(|d| block.result_source.value(d))
                .collect::<Vec<_>>();
            json!({"id": block.id, "label": block.label, "result_label": block.result_label, "result_key": block.result_key, "items": items, "result_months": month_cols(&values)})
        })
        .collect::<Vec<_>>();
    Ok(
        json!({"year":year,"month_start":start,"month_end":end,"period_labels":labels,"blocks":cblocks}),
    )
}
