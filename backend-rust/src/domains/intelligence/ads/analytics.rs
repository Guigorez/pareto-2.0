use axum::{
    extract::{Query, State},
    http::HeaderMap,
    routing::get,
    Json, Router,
};
use chrono::{Datelike, FixedOffset, NaiveDate, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::{PgPool, Row};
use std::{
    collections::{HashMap, HashSet},
    sync::Arc,
};

use crate::{authorized_company, AppState};

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/ads/dashboard", get(dashboard))
        .route("/api/v1/ads/by-product", get(by_product))
}

#[derive(Deserialize)]
struct DateParams {
    start_date: Option<NaiveDate>,
    end_date: Option<NaiveDate>,
}

fn dates(params: &DateParams) -> (NaiveDate, NaiveDate) {
    let today = Utc::now()
        .with_timezone(&FixedOffset::west_opt(3 * 3600).expect("valid offset"))
        .date_naive();
    (
        params
            .start_date
            .unwrap_or_else(|| today.with_day(1).expect("first day")),
        params.end_date.unwrap_or(today),
    )
}

#[derive(Clone, Default)]
struct Item {
    code: String,
    name: String,
    quantity: f64,
    price: f64,
    cost: f64,
    real_commission: Option<f64>,
}
#[derive(Clone)]
struct Sale {
    id: i64,
    day: NaiveDate,
    channel: String,
    status: String,
    total: f64,
    real_freight: Option<f64>,
    difal: Option<f64>,
    uf: Option<String>,
    items: Vec<Item>,
}
#[derive(Clone)]
struct Spend {
    sku: String,
    channel: String,
    day: NaiveDate,
    budget: f64,
    spent: f64,
    orders_with_ads: i64,
    ads_group_id: Option<i64>,
    category: String,
    marketplace: Option<String>,
    revenue: f64,
    items_sold: i64,
}

#[derive(Clone, Default)]
struct SpendDay {
    orders_with_ads: i64,
    revenue: f64,
    items_sold: i64,
}

fn estimate_ads_revenue(
    revenue: f64,
    orders: i64,
    ads_orders: i64,
    items: i64,
    ads_items: i64,
) -> f64 {
    if revenue <= 0.0 {
        return 0.0;
    }
    if ads_items > 0 && items > 0 {
        round2(revenue * ads_items.min(items) as f64 / items as f64)
    } else if ads_orders > 0 && orders > 0 {
        round2(revenue * ads_orders.min(orders) as f64 / orders as f64)
    } else {
        0.0
    }
}

async fn dashboard(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(params): Query<DateParams>,
) -> Result<Json<Value>, crate::ApiError> {
    let company = authorized_company(&headers, &state).await?;
    let (start, end) = dates(&params);
    let value = dashboard_data(&state.db, company, start, end).await?;
    Ok(Json(value))
}

async fn by_product(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(params): Query<DateParams>,
) -> Result<Json<Value>, crate::ApiError> {
    let company = authorized_company(&headers, &state).await?;
    let (start, end) = dates(&params);
    let (spends, (inventory_costs, sku_to_material, _), configs, sales) = tokio::try_join!(
        load_spends(&state.db, company, start, end),
        load_inventory(&state.db, company),
        load_configs(&state.db, company),
        load_sales(&state.db, company, start, end),
    )?;
    let (weights, credits) = load_profile_metrics(&state.db, company, &sku_to_material).await?;
    let mut data: HashMap<(String, String), ProductSales> = HashMap::new();
    for sale in &sales {
        if !valid_status(&sale.status) {
            continue;
        }
        let channel = sale
            .channel
            .replace(" ANIMO SHOP", "")
            .trim()
            .to_uppercase();
        let channel = if channel.is_empty() {
            "OUTROS".into()
        } else {
            channel
        };
        let raw_sum: f64 = sale.items.iter().map(|i| i.price * i.quantity).sum();
        for item in &sale.items {
            let raw = item.price * item.quantity;
            let revenue = allocated_revenue(sale.total, raw, raw_sum);
            let cost = item_cost(
                sale,
                item,
                revenue,
                raw,
                raw_sum,
                &channel,
                &configs,
                &inventory_costs,
                &weights,
                &credits,
            );
            let row = data
                .entry((item.code.trim().to_owned(), channel.clone()))
                .or_default();
            if row.name.is_empty() {
                row.name = item.name.trim().to_owned();
            }
            row.revenue += revenue;
            row.cost += cost;
            row.orders.insert(sale.id);
        }
    }
    let mut totals: HashMap<String, ProductSales> = HashMap::new();
    for ((sku, _), row) in data {
        let total = totals.entry(sku).or_default();
        if total.name.is_empty() {
            total.name = row.name;
        }
        total.revenue += row.revenue;
        total.cost += row.cost;
        total.orders.extend(row.orders);
    }
    let mut results = Vec::new();
    let mut spend_agg: Vec<(String, f64, f64)> = Vec::new();
    let mut spend_indexes: HashMap<String, usize> = HashMap::new();
    for row in spends {
        let sku = row.sku.trim().to_owned();
        let index = *spend_indexes.entry(sku.clone()).or_insert_with(|| {
            spend_agg.push((sku, 0.0, 0.0));
            spend_agg.len() - 1
        });
        spend_agg[index].1 += row.budget;
        spend_agg[index].2 += row.spent;
    }
    for (sku, budget, spent) in spend_agg {
        let product = totals.get(&sku).cloned().unwrap_or_default();
        let mut matching = product.clone();
        if let Some(material) = sku_to_material.get(&sku) {
            if material != &sku {
                if let Some(other) = totals.get(material) {
                    matching.revenue += other.revenue;
                    matching.cost += other.cost;
                    matching.orders.extend(other.orders.iter().copied());
                    if matching.name.is_empty() {
                        matching.name = other.name.clone();
                    }
                }
            }
        }
        let revenue = matching.revenue;
        results.push(json!({"product_sku":sku,"product_name":if matching.name.is_empty(){sku.clone()}else{matching.name},"channel":"GLOBAL","total_budget":round2(budget),"total_spent":round2(spent),"revenue":round2(revenue),"orders_count":matching.orders.len(),"roas":round2(if spent>0.0{revenue/spent}else{0.0}),"acos":round1(if revenue>0.0{spent/revenue*100.0}else{0.0}),"margin_percent":round1(if revenue>0.0{(revenue-matching.cost-spent)/revenue*100.0}else{0.0}),"shopee_reported_revenue":0.0,"spend_share_percent":null,"revenue_share_percent":null,"source_category":null}));
    }
    results.sort_by(|a, b| {
        b["total_spent"]
            .as_f64()
            .unwrap_or(0.0)
            .total_cmp(&a["total_spent"].as_f64().unwrap_or(0.0))
    });
    Ok(Json(Value::Array(results)))
}

#[derive(Default, Clone)]
struct ProductSales {
    name: String,
    revenue: f64,
    cost: f64,
    orders: HashSet<i64>,
}

pub(crate) async fn dashboard_data(
    db: &PgPool,
    company: i64,
    start: NaiveDate,
    end: NaiveDate,
) -> Result<Value, crate::ApiError> {
    let (spends, (inventory_costs, sku_to_material, material_to_sku), configs, sales, planned) =
        tokio::try_join!(
            load_spends(db, company, start, end),
            load_inventory(db, company),
            load_configs(db, company),
            load_sales(db, company, start, end),
            load_planned_budget(db, company, start, end),
        )?;
    let (weights, credits) = load_profile_metrics(db, company, &sku_to_material).await?;
    let mut group_members = HashMap::<i64, Vec<String>>::new();
    let mut group_info = HashMap::<i64, (String, bool)>::new();
    let mut product_group_by_sku = HashMap::<String, (i64, bool)>::new();
    if !spends.is_empty() {
        let groups =
            sqlx::query("SELECT id::bigint AS id,code FROM ads_product_groups WHERE company_id=$1")
                .bind(company)
                .fetch_all(db)
                .await
                .map_err(|_| crate::ApiError::Internal)?;
        for row in groups {
            let id: i64 = row.try_get("id").map_err(|_| crate::ApiError::Internal)?;
            let code: String = row.try_get("code").map_err(|_| crate::ApiError::Internal)?;
            group_info.insert(id, (code, false));
        }
        let items=sqlx::query("SELECT group_id::bigint AS group_id,trim(product_sku) AS sku,is_primary FROM ads_product_group_items WHERE company_id=$1 ORDER BY group_id,id").bind(company).fetch_all(db).await.map_err(|_|crate::ApiError::Internal)?;
        for row in items {
            let id: i64 = row
                .try_get("group_id")
                .map_err(|_| crate::ApiError::Internal)?;
            let sku: String = row.try_get("sku").map_err(|_| crate::ApiError::Internal)?;
            let primary: bool = row
                .try_get("is_primary")
                .map_err(|_| crate::ApiError::Internal)?;
            group_members.entry(id).or_default().push(sku.clone());
            if primary {
                if let Some(g) = group_info.get_mut(&id) {
                    g.1 = true;
                }
            }
            if group_info.contains_key(&id) {
                let previous = product_group_by_sku.get(&sku);
                if previous.is_none_or(|(_, explicit)| primary && !explicit) {
                    product_group_by_sku.insert(sku, (id, primary));
                }
            }
        }
    }
    let mut valid_orders = HashSet::new();
    let mut total_revenue = 0.0;
    let mut total_cost = 0.0;
    let mut sku_daily: HashMap<(String, String, NaiveDate), (HashSet<i64>, f64, i64)> =
        HashMap::new();
    for sale in &sales {
        if !valid_status(&sale.status) {
            continue;
        }
        valid_orders.insert(sale.id);
        let raw_sum: f64 = sale.items.iter().map(|i| i.price * i.quantity).sum();
        if sale.items.is_empty() {
            total_revenue += sale.total;
            continue;
        }
        let channel = sale
            .channel
            .replace(" ANIMO SHOP", "")
            .trim()
            .to_uppercase();
        let channel = if channel.is_empty() {
            "OUTROS".into()
        } else {
            channel
        };
        for item in &sale.items {
            let raw = item.price * item.quantity;
            let revenue = allocated_revenue(sale.total, raw, raw_sum);
            total_revenue += revenue;
            total_cost += item_cost(
                sale,
                item,
                revenue,
                raw,
                raw_sum,
                &channel,
                &configs,
                &inventory_costs,
                &weights,
                &credits,
            );
            let code = item.code.trim();
            let sku = material_to_sku.get(code).map(String::as_str).unwrap_or(code);
            let k = (sku.to_owned(), normalize_channel(&channel), sale.day);
            let v = sku_daily.entry(k).or_default();
            v.0.insert(sale.id);
            v.1 += revenue;
            v.2 += item.quantity as i64;
        }
    }
    let total_budget: f64 = spends.iter().map(|s| s.budget).sum();
    let total_spent: f64 = spends.iter().map(|s| s.spent).sum();
    let mut spend_groups: HashMap<(Vec<String>, String), HashMap<NaiveDate, SpendDay>> =
        HashMap::new();
    for row in &spends {
        if row.orders_with_ads <= 0 && row.revenue <= 0.0 {
            continue;
        }
        let channel = normalize_channel(
            row.marketplace
                .as_deref()
                .filter(|v| !v.trim().is_empty())
                .unwrap_or(&row.channel),
        );
        let direct = row
            .ads_group_id
            .map(|id| {
                (
                    id,
                    group_info.get(&id).is_some_and(|(_, explicit)| *explicit),
                )
            })
            .or_else(|| product_group_by_sku.get(row.sku.trim()).copied());
        let members = if row.category != "CAMPANHA" {
            direct
                .and_then(|(id, _)| {
                    group_info
                        .get(&id)
                        .filter(|(code, _)| !code.starts_with("CAMP-"))
                        .and_then(|_| group_members.get(&id).cloned())
                })
                .unwrap_or_else(|| vec![row.sku.trim().to_owned()])
        } else {
            vec![row.sku.trim().to_owned()]
        };
        let key = (members, channel);
        let entry = spend_groups
            .entry(key)
            .or_default()
            .entry(row.day)
            .or_default();
        entry.orders_with_ads += row.orders_with_ads;
        entry.revenue += row.revenue;
        entry.items_sold += row.items_sold;
    }
    let mut attributed = 0.0;
    for ((members, channel), spend_by_day) in spend_groups {
        let mut dates: HashSet<NaiveDate> = spend_by_day.keys().copied().collect();
        for ((sku, ch, day), _) in &sku_daily {
            if members.contains(sku) && ch == &channel {
                dates.insert(*day);
            }
        }
        let mut fallback_ads = 0.0;
        let mut fallback_revenue = 0.0;
        let mut fallback_orders = 0_i64;
        let mut fallback_ads_orders = 0_i64;
        let mut fallback_matched = 0_i64;
        let mut daily_ads = 0.0;
        for day in dates {
            let mut order_ids: HashSet<i64> = HashSet::new();
            let mut rev = 0.0;
            let mut items = 0_i64;
            for member in &members {
                if let Some((orders, r, it)) =
                    sku_daily.get(&(member.clone(), channel.clone(), day))
                {
                    order_ids.extend(orders.iter().copied());
                    rev += r;
                    items += it;
                }
            }
            let sales_orders = order_ids.len() as i64;
            let spend = spend_by_day.get(&day).cloned().unwrap_or_default();
            let ads = spend.orders_with_ads;
            let used_fallback = spend.revenue <= 0.0;
            let day_ads = if used_fallback {
                estimate_ads_revenue(rev, sales_orders, ads, items, spend.items_sold)
            } else {
                round2(spend.revenue)
            };
            daily_ads += day_ads;
            if used_fallback {
                fallback_ads += day_ads;
                fallback_revenue += rev;
                fallback_orders += sales_orders;
                fallback_ads_orders += ads;
                if rev > 0.0 && sales_orders > 0 && ads > 0 {
                    fallback_matched += ads.min(sales_orders);
                }
            }
        }
        let effective = fallback_ads_orders.min(fallback_orders);
        if effective > fallback_matched
            && fallback_orders > fallback_matched
            && fallback_revenue > fallback_ads
        {
            let spill = effective - fallback_matched;
            let remaining = fallback_orders - fallback_matched;
            daily_ads = (daily_ads
                + (fallback_revenue - fallback_ads) * (spill as f64 / remaining as f64) * 100.0)
                .round()
                / 100.0;
        }
        attributed += daily_ads;
    }
    let acos = (attributed > 0.0).then(|| round1(total_spent / attributed * 100.0));
    let tacos = (total_revenue > 0.0).then(|| round1(total_spent / total_revenue * 100.0));
    let roas = (total_spent > 0.0 && attributed > 0.0).then(|| round2(attributed / total_spent));
    let cpa = (!valid_orders.is_empty()).then(|| round2(total_spent / valid_orders.len() as f64));
    let without =
        (total_revenue > 0.0).then(|| round1((total_revenue - total_cost) / total_revenue * 100.0));
    let with = (total_revenue > 0.0)
        .then(|| round1((total_revenue - total_cost - total_spent) / total_revenue * 100.0));
    let metadata = json!({"acos_base":if attributed>0.0{"Receita atribuída pelos pedidos Ads no faturamento válido do ERP"}else{"Indisponível (sem receita de Ads atribuída no ERP para o período)"},"tacos_base":if total_revenue>0.0{"Receita total de vendas do período (ERP)"}else{"Indisponível (sem faturamento no período)"},"shopee_reported_revenue":round2(attributed),"total_sales_revenue":round2(total_revenue),"planned_budget":planned,"budget_variance":planned.map(|p|round2(total_spent-p)),"planned_vs_realized_percent":planned.filter(|p|*p>0.0).map(|p|round1(total_spent/p*100.0))});
    Ok(
        json!({"total_budget":round2(total_budget),"total_spent":round2(total_spent),"budget_utilization":round1(if total_budget>0.0{total_spent/total_budget*100.0}else{0.0}),"roas":roas,"tacos":tacos,"acos":acos,"cpa":cpa,"margin_with_ads":with,"margin_without_ads":without,"shopee_reported_revenue":round2(attributed),"total_sales_revenue":round2(total_revenue),"planned_budget":planned,"budget_variance":planned.map(|p|round2(total_spent-p)),"planned_vs_realized_percent":planned.filter(|p|*p>0.0).map(|p|round1(total_spent/p*100.0)),"kpi_metadata":metadata}),
    )
}

async fn load_spends(
    db: &PgPool,
    company: i64,
    start: NaiveDate,
    end: NaiveDate,
) -> Result<Vec<Spend>, crate::ApiError> {
    let rows=sqlx::query("SELECT trim(product_sku) AS sku,channel,spend_date,coalesce(budget,0)::float8 AS budget,coalesce(spent,0)::float8 AS spent,coalesce(orders_with_ads,0)::bigint AS orders_with_ads,ads_group_id::bigint AS ads_group_id,coalesce(ads_category,'DIARIO') AS ads_category,marketplace,coalesce(revenue,0)::float8 AS revenue,coalesce(items_sold,0)::bigint AS items_sold FROM ad_spend WHERE company_id=$1 AND spend_date >= $2 AND spend_date <= $3").bind(company).bind(start).bind(end).fetch_all(db).await.map_err(|_|crate::ApiError::Internal)?;
    rows.into_iter()
        .map(|r| {
            Ok(Spend {
                sku: r.try_get("sku").map_err(|_| crate::ApiError::Internal)?,
                channel: r
                    .try_get("channel")
                    .map_err(|_| crate::ApiError::Internal)?,
                day: r
                    .try_get("spend_date")
                    .map_err(|_| crate::ApiError::Internal)?,
                budget: r.try_get("budget").map_err(|_| crate::ApiError::Internal)?,
                spent: r.try_get("spent").map_err(|_| crate::ApiError::Internal)?,
                orders_with_ads: r
                    .try_get("orders_with_ads")
                    .map_err(|_| crate::ApiError::Internal)?,
                ads_group_id: r
                    .try_get("ads_group_id")
                    .map_err(|_| crate::ApiError::Internal)?,
                category: r
                    .try_get("ads_category")
                    .map_err(|_| crate::ApiError::Internal)?,
                marketplace: r
                    .try_get("marketplace")
                    .map_err(|_| crate::ApiError::Internal)?,
                revenue: r
                    .try_get("revenue")
                    .map_err(|_| crate::ApiError::Internal)?,
                items_sold: r
                    .try_get("items_sold")
                    .map_err(|_| crate::ApiError::Internal)?,
            })
        })
        .collect()
}

async fn load_sales(
    db: &PgPool,
    company: i64,
    start: NaiveDate,
    end: NaiveDate,
) -> Result<Vec<Sale>, crate::ApiError> {
    let rows=sqlx::query("SELECT id::bigint AS id,issue_date,total_value::float8 AS total_value,channel,status,real_freight::float8 AS real_freight,difal_amount::float8 AS difal,uf,items::text AS items FROM sales WHERE company_id=$1 AND issue_date >= $2 AND issue_date <= $3 ORDER BY id").bind(company).bind(start).bind(end).fetch_all(db).await.map_err(|_|crate::ApiError::Internal)?;
    let ids: Vec<i64> = rows
        .iter()
        .map(|r| r.try_get("id").map_err(|_| crate::ApiError::Internal))
        .collect::<Result<_, _>>()?;
    let normalized = if ids.is_empty() {
        Vec::new()
    } else {
        sqlx::query("SELECT sale_id::bigint AS sale_id,code,name,quantity::float8 AS quantity,price::float8 AS price,cost::float8 AS cost,real_commission::float8 AS real_commission FROM sale_items WHERE company_id=$1 AND sale_id=ANY($2) ORDER BY id").bind(company).bind(&ids).fetch_all(db).await.map_err(|_|crate::ApiError::Internal)?
    };
    let mut by_sale: HashMap<i64, Vec<Item>> = HashMap::new();
    for r in normalized {
        let id: i64 = r
            .try_get("sale_id")
            .map_err(|_| crate::ApiError::Internal)?;
        by_sale.entry(id).or_default().push(Item {
            code: r
                .try_get::<Option<String>, _>("code")
                .map_err(|_| crate::ApiError::Internal)?
                .unwrap_or_default()
                .trim()
                .to_owned(),
            name: r
                .try_get::<Option<String>, _>("name")
                .map_err(|_| crate::ApiError::Internal)?
                .unwrap_or_default(),
            quantity: r
                .try_get::<Option<f64>, _>("quantity")
                .map_err(|_| crate::ApiError::Internal)?
                .unwrap_or(0.0),
            price: r
                .try_get::<Option<f64>, _>("price")
                .map_err(|_| crate::ApiError::Internal)?
                .unwrap_or(0.0),
            cost: r
                .try_get::<Option<f64>, _>("cost")
                .map_err(|_| crate::ApiError::Internal)?
                .unwrap_or(0.0),
            real_commission: r
                .try_get("real_commission")
                .map_err(|_| crate::ApiError::Internal)?,
        });
    }
    rows.into_iter()
        .map(|r| {
            let id: i64 = r.try_get("id").map_err(|_| crate::ApiError::Internal)?;
            let mut items = by_sale.remove(&id).unwrap_or_default();
            if items.is_empty() {
                let raw: String = r.try_get("items").map_err(|_| crate::ApiError::Internal)?;
                items = serde_json::from_str::<Value>(&raw)
                    .ok()
                    .and_then(|v| v.as_array().cloned())
                    .unwrap_or_default()
                    .into_iter()
                    .map(|v| Item {
                        code: v
                            .get("code")
                            .or_else(|| v.get("sku"))
                            .and_then(Value::as_str)
                            .unwrap_or_default()
                            .trim()
                            .to_owned(),
                        name: v
                            .get("name")
                            .or_else(|| v.get("product_name"))
                            .and_then(Value::as_str)
                            .unwrap_or_default()
                            .to_owned(),
                        quantity: num(&v["quantity"]),
                        price: num(&v["price"]),
                        cost: num(v.get("cost_price").unwrap_or(&v["cost"])),
                        real_commission: v.get("real_commission").and_then(Value::as_f64),
                    })
                    .collect();
            }
            Ok(Sale {
                id,
                day: r
                    .try_get("issue_date")
                    .map_err(|_| crate::ApiError::Internal)?,
                channel: r
                    .try_get::<Option<String>, _>("channel")
                    .map_err(|_| crate::ApiError::Internal)?
                    .unwrap_or_default(),
                status: r
                    .try_get::<Option<String>, _>("status")
                    .map_err(|_| crate::ApiError::Internal)?
                    .unwrap_or_default(),
                total: r
                    .try_get::<Option<f64>, _>("total_value")
                    .map_err(|_| crate::ApiError::Internal)?
                    .unwrap_or(0.0),
                real_freight: r
                    .try_get("real_freight")
                    .map_err(|_| crate::ApiError::Internal)?,
                difal: r.try_get("difal").map_err(|_| crate::ApiError::Internal)?,
                uf: r.try_get("uf").map_err(|_| crate::ApiError::Internal)?,
                items,
            })
        })
        .collect()
}

async fn load_planned_budget(
    db: &PgPool,
    company: i64,
    start: NaiveDate,
    end: NaiveDate,
) -> Result<Option<f64>, crate::ApiError> {
    sqlx::query_scalar::<_, Option<f64>>(
        "SELECT CASE WHEN COUNT(*)=0 THEN NULL ELSE COALESCE(SUM(budget_amount),0)::float8 END AS budget FROM ads_plans WHERE company_id=$1 AND period_start<=$3 AND period_end>=$2 AND status='active'",
    )
    .bind(company)
    .bind(start)
    .bind(end)
    .fetch_one(db)
    .await
    .map_err(|_| crate::ApiError::Internal)
}

async fn load_inventory(
    db: &PgPool,
    company: i64,
) -> Result<
    (
        HashMap<String, f64>,
        HashMap<String, String>,
        HashMap<String, String>,
    ),
    crate::ApiError,
> {
    let rows=sqlx::query("SELECT material_id::text AS material,trim(sku) AS sku,coalesce(cost_price,0)::float8 AS cost FROM inventory WHERE company_id=$1").bind(company).fetch_all(db).await.map_err(|_|crate::ApiError::Internal)?;
    let (mut costs, mut map, mut material_to_sku) =
        (HashMap::new(), HashMap::new(), HashMap::new());
    for r in rows {
        let mat: String = r
            .try_get("material")
            .map_err(|_| crate::ApiError::Internal)?;
        let cost: f64 = r.try_get("cost").map_err(|_| crate::ApiError::Internal)?;
        costs.insert(mat.clone(), cost);
        if let Some(sku) = r
            .try_get::<Option<String>, _>("sku")
            .map_err(|_| crate::ApiError::Internal)?
        {
            let sku = sku.trim().to_owned();
            costs.insert(sku.clone(), cost);
            map.insert(sku.clone(), mat.clone());
            material_to_sku.insert(mat, sku);
        }
    }
    Ok((costs, map, material_to_sku))
}
async fn load_configs(
    db: &PgPool,
    company: i64,
) -> Result<HashMap<String, String>, crate::ApiError> {
    let rows = sqlx::query("SELECT key,value FROM app_config WHERE company_id=$1")
        .bind(company)
        .fetch_all(db)
        .await
        .map_err(|_| crate::ApiError::Internal)?;
    let mut map = HashMap::new();
    for r in rows {
        let key: String = r.try_get("key").map_err(|_| crate::ApiError::Internal)?;
        let value: Option<String> = r.try_get("value").map_err(|_| crate::ApiError::Internal)?;
        if let Some(value) = value {
            map.insert(key, value);
        }
    }
    Ok(map)
}
async fn load_profile_metrics(
    db: &PgPool,
    company: i64,
    sku_to_material: &HashMap<String, String>,
) -> Result<(HashMap<String, f64>, HashMap<String, f64>), crate::ApiError> {
    let rows=sqlx::query("SELECT trim(product_sku) AS sku,weight_kg::float8 AS weight,length_cm::float8 AS length,width_cm::float8 AS width,height_cm::float8 AS height,tax_credit::float8 AS credit FROM product_profiles WHERE company_id=$1").bind(company).fetch_all(db).await.map_err(|_|crate::ApiError::Internal)?;
    let (mut weights, mut credits) = (HashMap::new(), HashMap::new());
    for r in rows {
        let sku: Option<String> = r.try_get("sku").map_err(|_| crate::ApiError::Internal)?;
        let Some(sku) = sku else { continue };
        if let Some(c) = r
            .try_get::<Option<f64>, _>("credit")
            .map_err(|_| crate::ApiError::Internal)?
        {
            credits.insert(sku.clone(), c);
            if let Some(mat) = sku_to_material.get(&sku) {
                credits.insert(mat.clone(), c);
            }
        }
        let w = r
            .try_get::<Option<f64>, _>("weight")
            .map_err(|_| crate::ApiError::Internal)?
            .unwrap_or(0.0);
        let l = r
            .try_get::<Option<f64>, _>("length")
            .map_err(|_| crate::ApiError::Internal)?
            .unwrap_or(0.0);
        let wi = r
            .try_get::<Option<f64>, _>("width")
            .map_err(|_| crate::ApiError::Internal)?
            .unwrap_or(0.0);
        let h = r
            .try_get::<Option<f64>, _>("height")
            .map_err(|_| crate::ApiError::Internal)?
            .unwrap_or(0.0);
        let billed = if l > 0.0 && wi > 0.0 && h > 0.0 && (l * wi * h / 6000.0) >= 5.0 {
            w.max(l * wi * h / 6000.0)
        } else {
            w
        };
        if billed > 0.0 {
            weights.insert(sku.clone(), billed);
            if let Some(mat) = sku_to_material.get(&sku) {
                weights.insert(mat.clone(), billed);
            }
        }
    }
    Ok((weights, credits))
}

fn item_cost(
    sale: &Sale,
    item: &Item,
    revenue: f64,
    raw: f64,
    raw_sum: f64,
    channel: &str,
    configs: &HashMap<String, String>,
    costs: &HashMap<String, f64>,
    weights: &HashMap<String, f64>,
    credits: &HashMap<String, f64>,
) -> f64 {
    let qty = item.quantity;
    let code = item.code.trim();
    let cost = costs.get(code).copied().unwrap_or(item.cost) * qty;
    let ratio = if raw_sum > 0.0 { raw / raw_sum } else { 0.0 };
    let unit = if qty > 0.0 { revenue / qty } else { 0.0 };
    let ch = crate::sales_config_channel(channel);
    let (rate, fixed, pix, subsidy_rate) = crate::commission_terms(unit, &ch, configs);
    let commission = item.real_commission.map(f64::abs).unwrap_or_else(|| {
        if unit > 0.0 && qty > 0.0 {
            (unit * (rate + pix) / 100.0 + fixed) * qty
        } else {
            0.0
        }
    });
    let subsidy = if item.real_commission.is_none() && unit > 0.0 {
        revenue * subsidy_rate.max(0.0) / 100.0
    } else {
        0.0
    };
    let weight = weights.get(code).copied();
    let fixed_freight = crate::freight_rule_amount(unit, weight, &ch, configs);
    let freight = if let Some(real) = sale.real_freight {
        real.abs() * ratio
    } else if let Some(fixed) = fixed_freight {
        fixed * if qty > 0.0 { qty } else { 1.0 }
    } else {
        revenue
            * number(
                configs,
                &format!("marketplace_{ch}_freight"),
                number(configs, "freight_percent", 0.0),
            )
            / 100.0
    };
    let tax = revenue
        * (number(configs, "tax_percent", 8.5)
            + number(
                configs,
                &format!("marketplace_{ch}_difal"),
                if ch == "SHOPEE" {
                    1.0
                } else if ch == "ML" {
                    1.5
                } else {
                    0.0
                },
            )
            + if sale.uf.as_deref().unwrap_or("").eq_ignore_ascii_case("PE") {
                number(configs, "state_PE_difal", 5.0)
            } else {
                0.0
            })
        / 100.0;
    let logistics = number(configs, "logistics_fixed_per_order", 0.0) * ratio
        + number(configs, "logistics_fixed_per_item", 0.0) * qty;
    let credit = credits.get(code).copied().unwrap_or(0.0) * qty;
    let _ = sale.difal;
    cost + commission - subsidy + freight + tax + logistics - credit
}
fn allocated_revenue(order_total: f64, raw: f64, raw_sum: f64) -> f64 {
    if raw_sum > 0.0 && order_total > 0.0 {
        order_total * raw / raw_sum
    } else {
        raw
    }
}
fn valid_status(status: &str) -> bool {
    let s = status.trim().to_uppercase();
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
        && ![
            "CANCEL",
            "REFUND",
            "REEMBOLS",
            "RETURN",
            "DEVOLV",
            "ESTORN",
            "TO_CONFIRM",
        ]
        .iter()
        .any(|t| s.contains(t))
}
fn normalize_channel(raw: &str) -> String {
    crate::sales_config_channel(raw)
}
fn number(configs: &HashMap<String, String>, key: &str, default: f64) -> f64 {
    configs
        .get(key)
        .and_then(|v| v.trim().parse().ok())
        .unwrap_or(default)
}
fn num(v: &Value) -> f64 {
    v.as_f64()
        .or_else(|| v.as_str().and_then(|s| s.parse().ok()))
        .unwrap_or(0.0)
}
fn round2(v: f64) -> f64 {
    (v * 100.0).round_ties_even() / 100.0
}
fn round1(v: f64) -> f64 {
    (v * 10.0).round_ties_even() / 10.0
}
