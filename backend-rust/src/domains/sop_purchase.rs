//! S&OP planned-purchase export, matching `sales/sop_service.py`.
use crate::{authenticate, authorized_company, AppState};
use axum::{
    extract::State,
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::post,
    Json, Router,
};
use chrono::NaiveDate;
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::{Postgres, Row, Transaction};
use std::{
    collections::{BTreeMap, BTreeSet},
    sync::Arc,
};

#[derive(Debug)]
enum Error {
    Unauthorized,
    Forbidden,
    Internal,
}
impl IntoResponse for Error {
    fn into_response(self) -> Response {
        let (status, detail) = match self {
            Self::Unauthorized => (
                StatusCode::UNAUTHORIZED,
                "Nao autorizado. Token de autenticacao ausente.",
            ),
            Self::Forbidden => (
                StatusCode::FORBIDDEN,
                "Permissao necessaria: sales.sop_export.",
            ),
            Self::Internal => (StatusCode::INTERNAL_SERVER_ERROR, "internal server error"),
        };
        (status, Json(json!({"detail": detail}))).into_response()
    }
}
type Result<T> = std::result::Result<T, Error>;

fn internal_db(error: impl std::fmt::Display) -> Error {
    tracing::error!(error = %error, "S&OP planned-purchase export database operation failed");
    Error::Internal
}

pub(crate) fn router() -> Router<Arc<AppState>> {
    Router::new().route("/api/v1/sales/sop/export-purchase", post(export))
}

#[derive(Deserialize)]
struct Input {
    year: i32,
}
#[derive(Clone)]
struct Target {
    material: i32,
    month: i32,
    qty: i32,
}
#[derive(Clone)]
struct Item {
    name: String,
    sku: String,
    family: String,
    qty: i32,
    cbm: f64,
}

async fn authorize(headers: &HeaderMap, state: &AppState, company: i64) -> Result<String> {
    let subject = authenticate(headers, state)
        .await
        .map_err(|_| Error::Unauthorized)?;
    super::supply::require_capability(&state.db, company, &subject, "sales.sop_export")
        .await
        .map_err(|response| {
            if response.status() == StatusCode::FORBIDDEN {
                Error::Forbidden
            } else {
                Error::Internal
            }
        })?;
    sqlx::query_scalar(r#"SELECT u.id FROM account a JOIN "user" u ON u.id=a."userId" WHERE a."accountId"=$1 AND a."providerId"='clerk' LIMIT 1"#)
        .bind(subject).fetch_one(&state.db).await.map_err(internal_db)
}

async fn export(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(input): Json<Input>,
) -> Result<Json<Value>> {
    let company = authorized_company(&headers, &state).await.map_err(|e| {
        if e.into_response().status() == StatusCode::UNAUTHORIZED {
            Error::Unauthorized
        } else {
            Error::Forbidden
        }
    })?;
    let actor = authorize(&headers, &state, company).await?;
    let mut tx = state.db.begin().await.map_err(internal_db)?;
    // Python creates fresh purchase records for every successful export.
    sqlx::query("SELECT pg_advisory_xact_lock($1, $2)")
        .bind(company as i32)
        .bind(input.year)
        .execute(&mut *tx)
        .await
        .map_err(internal_db)?;

    let rows = sqlx::query("SELECT material_id,month,planned_purchase_qty FROM sop_targets WHERE company_id=$1 AND year=$2 AND planned_purchase_qty>0 ORDER BY month,id")
        .bind(company).bind(input.year).fetch_all(&mut *tx).await.map_err(internal_db)?;
    if rows.is_empty() {
        tx.rollback().await.map_err(internal_db)?;
        return Ok(Json(
            json!({"status":"error","message":"Nenhuma compra planejada encontrada para o ano selecionado."}),
        ));
    }
    let targets: Vec<Target> = rows
        .iter()
        .map(|r| Target {
            material: r.get("material_id"),
            month: r.get("month"),
            qty: r.get("planned_purchase_qty"),
        })
        .collect();
    let ids: Vec<i32> = targets
        .iter()
        .map(|t| t.material)
        .collect::<BTreeSet<_>>()
        .into_iter()
        .collect();
    let inventory = sqlx::query("SELECT material_id,product_name,sku FROM inventory WHERE company_id=$1 AND material_id=ANY($2)")
        .bind(company).bind(&ids).fetch_all(&mut *tx).await.map_err(internal_db)?;
    let inventory: std::collections::HashMap<i32, (String, String)> = inventory
        .into_iter()
        .map(|r| {
            (
                r.get("material_id"),
                (
                    r.get("product_name"),
                    r.get::<Option<String>, _>("sku")
                        .unwrap_or_default()
                        .trim()
                        .to_owned(),
                ),
            )
        })
        .collect();
    let mut months: BTreeMap<i32, Vec<Target>> = BTreeMap::new();
    for target in targets {
        months.entry(target.month).or_default().push(target);
    }
    let mut operation_count = 0;
    let mut order_count = 0;
    let mut item_count = 0;
    for (month, targets) in months {
        // Find the actual month end, including leap years.
        let next_month = if month == 12 {
            NaiveDate::from_ymd_opt(input.year.checked_add(1).ok_or(Error::Internal)?, 1, 1)
        } else {
            NaiveDate::from_ymd_opt(input.year, month as u32 + 1, 1)
        };
        let end = next_month
            .and_then(|date| date.pred_opt())
            .ok_or(Error::Internal)?;
        let month_name = [
            "",
            "Janeiro",
            "Fevereiro",
            "Março",
            "Abril",
            "Maio",
            "Junho",
            "Julho",
            "Agosto",
            "Setembro",
            "Outubro",
            "Novembro",
            "Dezembro",
        ]
        .get(month as usize)
        .copied()
        .unwrap_or("Mês");
        let op_id: i32 = sqlx::query_scalar("INSERT INTO purchase_import_operation(company_id,name,status,date_entregue,incoterms,container_type,calculation_mode,extra_cost,created_at,updated_at,exchange_rate,freight_value,insurance_value,thc_value,siscomex_value,freight_agent_fee,merchant_marine_tax,storage_fee,li_licensing_fee,li_emission_fee,pro_employment_fund,customs_broker_fee,other_customs_expenses,national_transport_cost,lisa_reception_fee,icms_fixed_cost,inspection_fee,advisory_fee,prejuizo_estimado,cbm_base,financeiro_pct_primeiro,financeiro_pct_segundo,approval_status) VALUES($1,$2,'negociacao',$3,'FOB','40_hc','premissas',0,now(),now(),1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,100,0,'draft') RETURNING id")
            .bind(company).bind(format!("Importação S&OP - {month_name}/{}",input.year)).bind(end.and_hms_opt(0,0,0).ok_or(Error::Internal)?).fetch_one(&mut *tx).await.map_err(internal_db)?;
        operation_count += 1;
        let prepared: Vec<Item> = targets
            .into_iter()
            .map(|t| {
                let (name, sku) = inventory
                    .get(&t.material)
                    .cloned()
                    .unwrap_or((format!("Material {}", t.material), String::new()));
                let family = family(&name, &sku);
                let cbm = unit_cbm(&sku, &family) * f64::from(t.qty);
                Item {
                    name,
                    sku,
                    family,
                    qty: t.qty,
                    cbm,
                }
            })
            .collect();
        let mut families: BTreeMap<String, Vec<Item>> = BTreeMap::new();
        for item in prepared {
            families.entry(item.family.clone()).or_default().push(item);
        }
        let mut shared = Vec::new();
        for (family, items) in families {
            if items.iter().map(|i| i.cbm).sum::<f64>() >= 45.0 {
                create_order(&mut tx, company, op_id, &family, &items).await?;
                order_count += 1;
                item_count += items.len();
            } else {
                shared.extend(items);
            }
        }
        if !shared.is_empty() {
            let name = shared
                .iter()
                .map(|i| i.family.as_str())
                .collect::<BTreeSet<_>>()
                .into_iter()
                .collect::<Vec<_>>()
                .join(" + ");
            create_order(&mut tx, company, op_id, &name, &shared).await?;
            order_count += 1;
            item_count += shared.len();
        }
    }
    let request_id = headers.get("x-request-id").and_then(|v| v.to_str().ok());
    sqlx::query("INSERT INTO audit_events(occurred_at,company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,outcome,changes_json,source_client,request_id,created_at) VALUES(now(),$1,'user',$2,(SELECT name FROM \"user\" WHERE id=$2),'sales.sop_purchase_exported','purchase_operation','success',$3,'web',$4,now())")
        .bind(company).bind(actor).bind(json!({"year":input.year,"operations_created":operation_count,"orders_created":order_count,"items_created":item_count,"source":"sop"}).to_string()).bind(request_id).execute(&mut *tx).await.map_err(internal_db)?;
    tx.commit().await.map_err(internal_db)?;
    Ok(Json(
        json!({"status":"ok","message":format!("Sucesso! {operation_count} operações, {order_count} contêineres e {item_count} itens gerados no módulo de Compras.")}),
    ))
}

async fn create_order(
    tx: &mut Transaction<'_, Postgres>,
    company: i64,
    operation: i32,
    name: &str,
    items: &[Item],
) -> Result<()> {
    let order: i32 = sqlx::query_scalar("INSERT INTO purchase_order(company_id,operation_id,name,status,created_at,updated_at,exchange_rate,total_products_value,total_freight,total_insurance,total_cif,total_ii,total_ipi,total_pis,total_cofins,total_siscomex,total_di_taxes,total_handling,total_import_cost,final_total_cost) VALUES($1,$2,$3,'Em elaboração',now(),now(),1,0,0,0,0,0,0,0,0,0,0,0,0,0) RETURNING id")
        .bind(company).bind(operation).bind(name).fetch_one(&mut **tx).await.map_err(internal_db)?;
    for item in items {
        let sql = "INSERT INTO purchase_item(company_id,order_id,operation_id,product_name,product_sku,ncm_code,quantity,quantity_per_carton,unit_exw,unit_fob,products_value_brl,is_spare_part,carton_quantity,carton_length,carton_width,carton_height,carton_cbm,carton_net_weight,carton_gross_weight,total_exw,total_fob,fob_30_percent,fob_70_percent,payment_exw,payment_est,payment_100_usd,total_payment,payment_percent,total_cbm,cbm_percent,unit_net_weight,unit_gross_weight,total_net_weight,total_gross_weight,net_weight_percent,freight_cost,freight_di,thc_cost,insurance_cost,insurance_di,customs_value,customs_value_percent,ii_tax_rate,ii_value,ipi_tax_rate,ipi_value,pis_tax_rate,pis_value,cofins_tax_rate,cofins_value,siscomex_value,di_taxes_value,icms_value,icms_rate,handling_cost,enter_invoice,enter_invoice_percent,coaching_cost,total_import_cost,inland_cost,fca_cost,extra_cost,total_extra_cost,real_total_import_cost,final_total_cost,unit_import_cost,unit_final_cost,sale_price,market_price_comp,our_price,difal_venda_cost,icms_venda_cost,pis_cofins_venda_cost,shopee_cost,shopee_fixed_cost,shopee_coupon_cost,other_sales_cost,markup,margin_contribution,margin_contribution_percent,icms_acre_cost,pis_cofins_acre_cost,pis_cofins_shopee_cost,inland_freight_cost,ipi_acre_cost,margin_net,margin_net_percent,difal_cost,margin_no_difal,margin_no_difal_percent,enter_invoice_cbm_percent,unit_import_cost_cbm,recup_impostos_cbm,mc_cbm_com_difal_percent,mc_cbm_sem_difal_percent,mc_sem_prejuizo_percent,voltage_mode,is_catalog_deleted) VALUES($1,$2,$3,$4,$5,'N/A',$6,1,0,0,0.0,false,0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,'single',false)";
        sqlx::query(sql)
            .bind(company)
            .bind(order)
            .bind(operation)
            .bind(&item.name)
            .bind(&item.sku)
            .bind(item.qty)
            .execute(&mut **tx)
            .await
            .map_err(internal_db)?;
    }
    Ok(())
}

fn family(name: &str, sku: &str) -> String {
    let sku = sku.trim();
    let lower = name.to_lowercase();
    let known = match sku {
        "5000" | "5001" => Some("Air Fryer 12 Litros"),
        "5014" | "5015" => Some("Air Fryer 8 Litros"),
        "5002" | "5003" => Some("Air Fryer 4.5L Digital"),
        "5016" | "5017" => Some("Air Fryer 4.5L Analógica"),
        "5012" | "5013" => Some("Air Fryer 2.5 Litros"),
        "5018" | "5019" => Some("Mini Air Fryer 2 Litros"),
        "5006" | "5007" => Some("Kit Mixer Inox"),
        "5010" | "5011" => Some("Kit Mixer"),
        "5004" | "5005" => Some("Mixer Inox"),
        "5008" | "5009" => Some("Mixer"),
        _ => None,
    };
    if let Some(value) = known {
        return value.to_owned();
    }
    let patterns = [
        (&["12l", "12 litros", "rc008"][..], "Air Fryer 12 Litros"),
        (&["8l", "8 litros", "ra861d"][..], "Air Fryer 8 Litros"),
        (
            &["4.5l digital", "4,5l digital", "ra430dv"][..],
            "Air Fryer 4.5L Digital",
        ),
        (
            &["4.5l anal", "4,5l anal", "ra430m"][..],
            "Air Fryer 4.5L Analógica",
        ),
        (
            &["2.5l", "2,5l", "2.5 litros", "ra311m"][..],
            "Air Fryer 2.5 Litros",
        ),
        (
            &["2l", "2 litros", "ra220m", "mini"][..],
            "Mini Air Fryer 2 Litros",
        ),
    ];
    for (needles, value) in patterns {
        if needles.iter().any(|needle| lower.contains(needle)) {
            return value.to_owned();
        }
    }
    if lower.contains("kit mix") && (lower.contains("inox") || lower.contains("801c")) {
        return "Kit Mixer Inox".into();
    }
    if lower.contains("kit mix") {
        return "Kit Mixer".into();
    }
    if lower.contains("mix") && (lower.contains("inox") || lower.contains("801c")) {
        return "Mixer Inox".into();
    }
    if lower.contains("mix") {
        return "Mixer".into();
    }
    if lower.contains("press") && (lower.contains("5l") || lower.contains("5 litros")) {
        return "Panela Pressão 5 Litros".into();
    }
    if lower.contains("arroz") {
        return "Panela Arroz 1.5 Litros".into();
    }

    // Match Python's voltage and wattage cleanup while normalizing whitespace and hyphens.
    let cleaned_name = name.replace('-', " ");
    let tokens = cleaned_name.split_whitespace().collect::<Vec<_>>();
    let mut words = Vec::new();
    let mut index = 0;
    while index < tokens.len() {
        let word = tokens[index];
        let normalized: String = word
            .chars()
            .filter(|ch| ch.is_ascii_alphanumeric())
            .collect();
        let lower_word = normalized.to_ascii_lowercase();
        if ["127v", "220v", "bivolt"].contains(&lower_word.as_str()) {
            index += 1;
            continue;
        }
        if lower_word.ends_with('w') && lower_word[..lower_word.len() - 1].parse::<u32>().is_ok() {
            index += 1;
            continue;
        }
        if ["127", "220"].contains(&lower_word.as_str())
            && tokens
                .get(index + 1)
                .map(|next| {
                    next.trim_matches(|ch: char| !ch.is_ascii_alphanumeric())
                        .eq_ignore_ascii_case("v")
                })
                .unwrap_or(false)
        {
            index += 2;
            continue;
        }
        if lower_word.parse::<u32>().is_ok()
            && tokens
                .get(index + 1)
                .map(|next| {
                    next.trim_matches(|ch: char| !ch.is_ascii_alphanumeric())
                        .eq_ignore_ascii_case("w")
                })
                .unwrap_or(false)
        {
            index += 2;
            continue;
        }
        words.push(word);
        index += 1;
    }
    let result = words.join(" ").trim().to_owned();
    if result.is_empty() {
        "Produto".into()
    } else {
        result
    }
}

fn unit_cbm(sku: &str, family: &str) -> f64 {
    // The export uses the consolidated CBM catalog, not the matrix's pallet table.
    match sku.trim() {
        "5000" | "5001" => 0.06068106,
        "5014" | "5015" => 0.05229683,
        "5002" | "5003" | "5016" | "5017" => 0.03323963,
        "5012" | "5013" => 0.02132688,
        "5018" | "5019" => 0.01661078,
        "5006" | "5007" | "5010" | "5011" => 0.0089125,
        "5004" | "5005" => 0.002624,
        "5008" | "5009" => 0.002496,
        _ if family.contains("12") => 0.060375,
        _ if family.contains('8') => 0.052297,
        _ if family.contains("4.5") => 0.033240,
        _ if family.contains("2.5") => 0.021327,
        _ if family.contains('2') => 0.016372,
        _ if family.contains("Kit Mixer") => 0.0089125,
        _ if family.contains("Mixer Inox") => 0.002624,
        _ if family.contains("Mixer") => 0.002496,
        _ => 0.035,
    }
}
