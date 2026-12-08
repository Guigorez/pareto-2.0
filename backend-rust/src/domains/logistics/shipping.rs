use super::support::{bad_request, context};
use crate::AppState;
use axum::{extract::State, http::HeaderMap, response::Response, routing::post, Json, Router};
use serde::Deserialize;
use serde_json::{json, Value};
use std::sync::Arc;
#[derive(Deserialize)]
struct Quote {
    dest_cep: String,
    weight_kg: Option<f64>,
    height_cm: Option<f64>,
    width_cm: Option<f64>,
    length_cm: Option<f64>,
    #[serde(default = "one")]
    quantity: i32,
    #[serde(default)]
    declared_value: Option<f64>,
}
fn one() -> i32 {
    1
}
pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new().route("/api/v1/shipping/calculate", post(calculate))
}
async fn calculate(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(q): Json<Quote>,
) -> Result<Json<Value>, Response> {
    let _ = context(&headers, &s).await?;
    let cep: String = q.dest_cep.chars().filter(|c| c.is_ascii_digit()).collect();
    if cep.len() != 8 || q.quantity < 1 {
        return Err(bad_request(
            "CEP must contain 8 digits and quantity must be positive",
        ));
    }
    let (uf, city) = lookup(&cep)
        .ok_or_else(|| bad_request("destination CEP is outside the supported Brazilian ranges"))?;
    let zone = match uf {
        "SC" => "ESTADUAL",
        "PR" | "RS" => "SUL",
        "SP" | "RJ" | "MG" | "ES" => "SUDESTE",
        "MS" | "GO" | "DF" | "MT" => "CENTRO_OESTE",
        "BA" | "PE" | "CE" | "RN" | "PB" | "AL" | "SE" | "PI" | "MA" => "NORDESTE",
        _ => "NORTE",
    };
    let (pac_base, pac_extra, pac_days, sedex_base, sedex_extra, sedex_days, zone_name) = match zone
    {
        "ESTADUAL" => (21.90, 2.40, 4, 27.80, 3.20, 2, "Santa Catarina (Estadual)"),
        "SUL" => (27.80, 3.10, 5, 41.50, 5.20, 3, "Região Sul (PR, RS)"),
        "SUDESTE" => (
            32.50,
            3.80,
            6,
            51.90,
            7.50,
            3,
            "Região Sudeste (SP, RJ, MG, ES)",
        ),
        "CENTRO_OESTE" => (
            39.80,
            4.90,
            8,
            66.50,
            9.40,
            4,
            "Região Centro-Oeste (MS, GO, DF, MT)",
        ),
        "NORDESTE" => (48.50, 6.70, 10, 86.00, 12.20, 5, "Região Nordeste"),
        _ => (59.80, 8.80, 12, 108.00, 15.50, 6, "Região Norte"),
    };
    let l = q
        .length_cm
        .filter(|x| x.is_finite() && *x > 0.)
        .unwrap_or(20.)
        .max(15.);
    let w = q
        .width_cm
        .filter(|x| x.is_finite() && *x > 0.)
        .unwrap_or(15.)
        .max(10.);
    let h = q
        .height_cm
        .filter(|x| x.is_finite() && *x > 0.)
        .unwrap_or(10.)
        .max(2.)
        * q.quantity as f64;
    let physical = (q
        .weight_kg
        .filter(|x| x.is_finite() && *x > 0.)
        .unwrap_or(1.)
        * q.quantity as f64)
        .max(0.300);
    let cubic = l * w * h / 6000.;
    let billed = if cubic <= 5. {
        physical
    } else {
        physical.max(cubic)
    };
    let bracket = billed.ceil().max(1.);
    let extra = bracket - 1.;
    let ins = q
        .declared_value
        .filter(|x| x.is_finite() && *x > 24.5)
        .map(|v| (v - 24.5) * 0.01)
        .unwrap_or(0.);
    let pac = ((pac_base + extra * pac_extra + ins) * 100.).round() / 100.;
    let sedex = ((sedex_base + extra * sedex_extra + ins) * 100.).round() / 100.;
    Ok(Json(
        json!({"origin_cep":"88316-000","origin_city":"Itajaí","origin_uf":"SC","destination_cep":format!("{}-{}",&cep[..5],&cep[5..]),"destination_city":city,"destination_uf":uf,"destination_zone":zone_name,"physical_weight_kg":(physical*1000.).round()/1000.,"cubic_weight_kg":(cubic*1000.).round()/1000.,"billed_weight_kg":bracket,"dimensions_cm":{"length":l,"width":w,"height":h},"quantity":q.quantity,"options":[{"service_code":"PAC","service_name":"Correios PAC","price":pac,"delivery_days":pac_days,"is_best_price":true,"is_fastest":false,"description":format!("Envio econômico para {uf}")},{"service_code":"SEDEX","service_name":"Correios SEDEX","price":sedex,"delivery_days":sedex_days,"is_best_price":false,"is_fastest":true,"description":format!("Envio expresso para {uf}")}],"source":"tabela_oficial"}),
    ))
}
fn lookup(cep: &str) -> Option<(&'static str, &'static str)> {
    let p = cep[..5].parse::<u32>().ok()?;
    Some(match p {
        1000..=19999 => ("SP", "São Paulo (Região)"),
        20000..=28999 => ("RJ", "Rio de Janeiro (Região)"),
        29000..=29999 => ("ES", "Espírito Santo (Região)"),
        30000..=39999 => ("MG", "Minas Gerais (Região)"),
        40000..=48999 => ("BA", "Bahia (Região)"),
        49000..=49999 => ("SE", "Sergipe (Região)"),
        50000..=56999 => ("PE", "Pernambuco (Região)"),
        57000..=57999 => ("AL", "Alagoas (Região)"),
        58000..=58999 => ("PB", "Paraíba (Região)"),
        59000..=59999 => ("RN", "Rio Grande do Norte (Região)"),
        60000..=63999 => ("CE", "Ceará (Região)"),
        64000..=64999 => ("PI", "Piauí (Região)"),
        65000..=65999 => ("MA", "Maranhão (Região)"),
        66000..=68899 => ("PA", "Pará (Região)"),
        68900..=68999 => ("AP", "Amapá (Região)"),
        69000..=69299 | 69400..=69899 => ("AM", "Amazonas (Região)"),
        69300..=69389 => ("RR", "Roraima (Região)"),
        69900..=69999 => ("AC", "Acre (Região)"),
        70000..=72799 | 73000..=73699 => ("DF", "Brasília / Distrito Federal"),
        72800..=72999 | 73700..=76799 => ("GO", "Goiás (Região)"),
        76800..=76999 | 78900..=78999 => ("RO", "Rondônia (Região)"),
        77000..=77999 => ("TO", "Tocantins (Região)"),
        78000..=78899 => ("MT", "Mato Grosso (Região)"),
        79000..=79999 => ("MS", "Mato Grosso do Sul (Região)"),
        80000..=87999 => ("PR", "Paraná (Região)"),
        88000..=89999 => ("SC", "Santa Catarina (Região)"),
        90000..=99999 => ("RS", "Rio Grande do Sul (Região)"),
        _ => return None,
    })
}
