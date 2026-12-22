//! Native Correios CWS implementation (replaces the legacy loopback adapter
//! forwarder that was removed with the Python backend).

use super::danfe::render_danfe_pdf;
use super::*;
use axum::extract::Query;
use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde::Deserialize;
use serde_json::{json, Map, Value};
use axum::http::Method;
use tiberius::ToSql;
use tokio::net::TcpStream;

type ErpClient = Client<tokio_util::compat::Compat<TcpStream>>;

fn fail(status: StatusCode, message: impl Into<String>) -> Response {
    (status, Json(json!({ "detail": message.into() }))).into_response()
}

fn failure(f: CorreiosFailure) -> Response {
    f.into_response()
}

fn bad_gateway(message: impl Into<String>) -> Response {
    fail(StatusCode::BAD_GATEWAY, message)
}

pub(super) async fn resolve_setup(
    s: &AppState,
    company: i64,
) -> Result<HashMap<String, String>, Response> {
    let now = now_secs();
    let mut values = if let Some(values) = cached_setup_row(company, now) {
        values
    } else {
        let credentials = company_credentials(&s.db, company)
            .await?
            .ok_or_else(|| {
                fail(
                    StatusCode::BAD_REQUEST,
                    "Credenciais do ERP não configuradas para esta empresa.",
                )
            })?;
        let values = load_setup_row(&credentials).await?.ok_or_else(|| {
            fail(
                StatusCode::NOT_FOUND,
                "Configuração dos Correios (ECOM_CORREIOSSETUP) não encontrada no ERP.",
            )
        })?;
        store_setup_row(company, &values, now + SETUP_CACHE_TTL_SECS);
        values
    };
    apply_credentials_override(s, company, &mut values).await?;
    Ok(values)
}

async fn erp_connection(s: &AppState, company: i64) -> Result<ErpClient, Response> {
    let credentials = company_credentials(&s.db, company)
        .await?
        .ok_or_else(|| {
            fail(
                StatusCode::BAD_REQUEST,
                "Credenciais do ERP não configuradas para esta empresa.",
            )
        })?;
    credentials.client().await.map_err(|err| {
        tracing::warn!(error = %err, company, "correios ERP connection failed");
        bad_gateway("Falha ao conectar ao ERP.")
    })
}

async fn erp_rows(
    client: &mut ErpClient,
    sql: &str,
    params: &[&dyn ToSql],
) -> Result<Vec<tiberius::Row>, Response> {
    let fut = async {
        let stream = client
            .query(sql, params)
            .await
            .map_err(|err| format!("ERP query failed: {err}"))?;
        stream
            .into_first_result()
            .await
            .map_err(|err| format!("ERP result failed: {err}"))
    };
    match tokio::time::timeout(Duration::from_secs(60), fut).await {
        Ok(Ok(rows)) => Ok(rows),
        Ok(Err(err)) => {
            tracing::error!(error = %err, "correios ERP query failed");
            Err(bad_gateway("Falha ao consultar o ERP."))
        }
        Err(_) => {
            tracing::error!("correios ERP query timed out");
            Err(fail(
                StatusCode::GATEWAY_TIMEOUT,
                "Tempo esgotado ao consultar o ERP.",
            ))
        }
    }
}

fn col_str(row: &tiberius::Row, name: &str) -> String {
    row.try_get::<&str, _>(name)
        .ok()
        .flatten()
        .unwrap_or("")
        .to_owned()
}

fn col_f64(row: &tiberius::Row, name: &str) -> f64 {
    row.try_get::<f64, _>(name)
        .ok()
        .flatten()
        .unwrap_or(0.0)
}

fn col_i32(row: &tiberius::Row, name: &str) -> Option<i32> {
    row.try_get::<i32, _>(name).ok().flatten()
}

fn pct(input: &str) -> String {
    input
        .bytes()
        .map(|byte| {
            if byte.is_ascii_alphanumeric() || b"-_.~".contains(&byte) {
                (byte as char).to_string()
            } else {
                format!("%{byte:02X}")
            }
        })
        .collect()
}

fn build_query(params: &[(String, String)]) -> String {
    params
        .iter()
        .map(|(key, value)| format!("{}={}", pct(key), pct(value)))
        .collect::<Vec<_>>()
        .join("&")
}

struct CwsResp {
    status: u16,
    content_type: String,
    bytes: Vec<u8>,
}

impl CwsResp {
    fn json(&self) -> Result<Value, CorreiosFailure> {
        serde_json::from_slice(&self.bytes).map_err(|_| {
            CorreiosFailure::new(
                StatusCode::BAD_GATEWAY,
                "Resposta inválida dos Correios CWS.",
            )
        })
    }
    #[allow(dead_code)]
    fn text(&self) -> String {
        String::from_utf8_lossy(&self.bytes).into_owned()
    }
    fn error(&self, client_status: StatusCode) -> CorreiosFailure {
        let message = extract_error_message(self.status, &self.bytes);
        let status = if self.status == 408 || self.status >= 500 {
            StatusCode::BAD_GATEWAY
        } else {
            client_status
        };
        CorreiosFailure::new(status, message)
    }
}

async fn cws_once(
    s: &AppState,
    token: &str,
    method: &Method,
    path: &str,
    query: &str,
    body: Option<&Value>,
    timeout_secs: u64,
) -> Result<reqwest::Response, CorreiosFailure> {
    let mut url = format!("{CORREIOS_BASE_URL}{path}");
    if !query.is_empty() {
        url.push('?');
        url.push_str(query);
    }
    let mut request = s
        .client
        .request(method.clone(), url)
        .timeout(Duration::from_secs(timeout_secs))
        .header("Authorization", format!("Bearer {token}"))
        .header("accept", "application/json");
    if let Some(body) = body {
        request = request.header("Content-Type", "application/json").json(body);
    }
    request.send().await.map_err(|err| {
        tracing::warn!(error = %err, "correios CWS request failed");
        CorreiosFailure::new(
            StatusCode::BAD_GATEWAY,
            "Falha ao conectar aos Correios CWS.",
        )
    })
}

async fn cws_request(
    s: &AppState,
    setup: &HashMap<String, String>,
    method: Method,
    path: &str,
    params: &[(String, String)],
    body: Option<&Value>,
    timeout_secs: u64,
) -> Result<CwsResp, CorreiosFailure> {
    let query = build_query(params);
    let (mut token, _) = get_token(s, setup, false).await?;
    let mut response = cws_once(s, &token, &method, path, &query, body, timeout_secs).await?;
    if response.status() == reqwest::StatusCode::UNAUTHORIZED {
        let (fresh, _) = get_token(s, setup, true).await?;
        token = fresh;
        response = cws_once(s, &token, &method, path, &query, body, timeout_secs).await?;
    }
    let status = response.status().as_u16();
    let content_type = response
        .headers()
        .get("content-type")
        .and_then(|value| value.to_str().ok())
        .unwrap_or("")
        .to_lowercase();
    let bytes = response
        .bytes()
        .await
        .map_err(|_| {
            CorreiosFailure::new(
                StatusCode::BAD_GATEWAY,
                "Falha ao ler a resposta dos Correios CWS.",
            )
        })?
        .to_vec();
    Ok(CwsResp {
        status,
        content_type,
        bytes,
    })
}

fn jstr(value: &Value, key: &str) -> String {
    match value.get(key) {
        Some(Value::String(text)) => text.clone(),
        Some(Value::Number(number)) => number.to_string(),
        Some(Value::Bool(flag)) => flag.to_string(),
        _ => String::new(),
    }
}

fn jnum(value: &Value, key: &str) -> Option<f64> {
    match value.get(key) {
        Some(Value::Number(number)) => number.as_f64(),
        Some(Value::String(text)) => {
            let trimmed = text.trim();
            if trimmed.is_empty() {
                None
            } else {
                trimmed
                    .parse::<f64>()
                    .ok()
                    .or_else(|| trimmed.replace(',', ".").parse::<f64>().ok())
            }
        }
        _ => None,
    }
}

fn jbool(value: &Value, key: &str) -> bool {
    value.get(key) == Some(&Value::Bool(true))
}

// ---------------------------------------------------------------------------
// CEP lookup
// ---------------------------------------------------------------------------

pub(crate) async fn lookup_cep(
    s: &AppState,
    company: i64,
    cep_raw: &str,
) -> Result<Value, Response> {
    let cep = digits_only(cep_raw);
    if cep.len() != 8 {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "CEP inválido. Informe 8 dígitos.",
        ));
    }
    if let Ok(setup) = resolve_setup(s, company).await {
        let params: Vec<(String, String)> = Vec::new();
        if let Ok(resp) = cws_request(
            s,
            &setup,
            Method::GET,
            &format!("/cep/v2/enderecos/{cep}"),
            &params,
            None,
            8,
        )
        .await
        {
            if resp.status == 200 {
                if let Ok(data) = resp.json() {
                    return Ok(json!({
                        "cep": cep,
                        "logradouro": jstr(&data, "logradouro"),
                        "complemento": jstr(&data, "complemento"),
                        "bairro": jstr(&data, "bairro"),
                        "cidade": jstr(&data, "localidade"),
                        "uf": jstr(&data, "uf").to_uppercase(),
                    }));
                }
            }
        }
    }
    if let Ok(response) = s
        .client
        .get(format!("https://viacep.com.br/ws/{cep}/json/"))
        .timeout(Duration::from_secs(4))
        .send()
        .await
    {
        if response.status().is_success() {
            if let Ok(data) = response.json::<Value>().await {
                if data.get("erro").is_none() {
                    return Ok(json!({
                        "cep": cep,
                        "logradouro": jstr(&data, "logradouro"),
                        "complemento": jstr(&data, "complemento"),
                        "bairro": jstr(&data, "bairro"),
                        "cidade": jstr(&data, "localidade"),
                        "uf": jstr(&data, "uf").to_uppercase(),
                    }));
                }
            }
        }
    }
    Err(fail(
        StatusCode::NOT_FOUND,
        format!("CEP {cep} não encontrado."),
    ))
}

pub(crate) async fn http_lookup_cep(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(cep): Path<String>,
) -> Result<Response, Response> {
    let (company, _) = require(&headers, &s, "operations.view").await?;
    Ok(Json(lookup_cep(&s, company, &cep).await?).into_response())
}

// ---------------------------------------------------------------------------
// ERP order lookup
// ---------------------------------------------------------------------------

const ORDER_SQL_INT: &str = r#"
SELECT TOP 1
    CAST(p.PEDIDO AS INT) AS PEDIDO,
    LTRIM(RTRIM(ISNULL(CAST(p.SEUPEDIDO AS NVARCHAR(100)), ''))) AS SEUPEDIDO,
    LTRIM(RTRIM(ISNULL(CAST(p.COD_RASTREAMENTO AS NVARCHAR(100)), ''))) AS COD_RASTREAMENTO,
    CAST(COALESCE(p.PESO, 0) AS FLOAT) AS PESO,
    CAST(COALESCE(p.TOTAL_PEDIDO, 0) AS FLOAT) AS TOTAL_PEDIDO,
    LTRIM(RTRIM(ISNULL(c.NOME, ''))) AS CLI_NOME,
    LTRIM(RTRIM(ISNULL(c.CPF_CNPJ, ISNULL(p.CPFCNPJ, '')))) AS CLI_CPFCNPJ,
    LTRIM(RTRIM(ISNULL(c.EMAIL, ''))) AS CLI_EMAIL,
    LTRIM(RTRIM(ISNULL(c.DTEL1, ''))) AS CLI_DDD1,
    LTRIM(RTRIM(ISNULL(c.TEL1, ''))) AS CLI_TEL1,
    LTRIM(RTRIM(ISNULL(c.DTEL2, ''))) AS CLI_DDD2,
    LTRIM(RTRIM(ISNULL(c.TEL2, ''))) AS CLI_TEL2,
    LTRIM(RTRIM(ISNULL(NULLIF(c.ENDERECO_ENT, ''), c.ENDERECO))) AS CLI_ENDERECO,
    LTRIM(RTRIM(ISNULL(NULLIF(c.ENDERECO_ENT_NUM, ''), c.ENDERECO_NUM))) AS CLI_NUMERO,
    LTRIM(RTRIM(ISNULL(NULLIF(c.ENDERECO_ENT_COMPL, ''), c.ENDERECO_COMPL))) AS CLI_COMPL,
    LTRIM(RTRIM(ISNULL(NULLIF(c.BAIRRO_ENT, ''), c.BAIRRO))) AS CLI_BAIRRO,
    LTRIM(RTRIM(ISNULL(NULLIF(c.CIDADE_ENT, ''), c.CIDADE))) AS CLI_CIDADE,
    LTRIM(RTRIM(ISNULL(NULLIF(c.UF_ENT, ''), c.UF))) AS CLI_UF,
    LTRIM(RTRIM(ISNULL(NULLIF(c.CEP_ENT, ''), c.CEP))) AS CLI_CEP,
    CAST(ISNULL(nf.NF_NUMERO, p.NF) AS VARCHAR(20)) AS NF_NUMERO,
    LTRIM(RTRIM(ISNULL(CAST(nf.NFE_IDNOTA AS VARCHAR(60)), ''))) AS CHAVE_NFE
FROM dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
LEFT JOIN dbo.GESTOR_CLIENTE c WITH (NOLOCK) ON p.COD_CLIENTE = c.COD_CLIENTE
LEFT JOIN dbo.NOTA_FISCAL nf WITH (NOLOCK) ON p.NF_ID = nf.NF_ID
WHERE p.PEDIDO = @P1
   OR LTRIM(RTRIM(ISNULL(CAST(p.SEUPEDIDO AS NVARCHAR(100)), ''))) = @P2
   OR LTRIM(RTRIM(ISNULL(CAST(p.INTEGRACAO AS NVARCHAR(100)), ''))) = @P2
   OR LTRIM(RTRIM(ISNULL(CAST(p.COD_RASTREAMENTO AS NVARCHAR(100)), ''))) = @P2
ORDER BY p.PEDIDO DESC
"#;

const ORDER_SQL_TEXT: &str = r#"
SELECT TOP 1
    CAST(p.PEDIDO AS INT) AS PEDIDO,
    LTRIM(RTRIM(ISNULL(CAST(p.SEUPEDIDO AS NVARCHAR(100)), ''))) AS SEUPEDIDO,
    LTRIM(RTRIM(ISNULL(CAST(p.COD_RASTREAMENTO AS NVARCHAR(100)), ''))) AS COD_RASTREAMENTO,
    CAST(COALESCE(p.PESO, 0) AS FLOAT) AS PESO,
    CAST(COALESCE(p.TOTAL_PEDIDO, 0) AS FLOAT) AS TOTAL_PEDIDO,
    LTRIM(RTRIM(ISNULL(c.NOME, ''))) AS CLI_NOME,
    LTRIM(RTRIM(ISNULL(c.CPF_CNPJ, ISNULL(p.CPFCNPJ, '')))) AS CLI_CPFCNPJ,
    LTRIM(RTRIM(ISNULL(c.EMAIL, ''))) AS CLI_EMAIL,
    LTRIM(RTRIM(ISNULL(c.DTEL1, ''))) AS CLI_DDD1,
    LTRIM(RTRIM(ISNULL(c.TEL1, ''))) AS CLI_TEL1,
    LTRIM(RTRIM(ISNULL(c.DTEL2, ''))) AS CLI_DDD2,
    LTRIM(RTRIM(ISNULL(c.TEL2, ''))) AS CLI_TEL2,
    LTRIM(RTRIM(ISNULL(NULLIF(c.ENDERECO_ENT, ''), c.ENDERECO))) AS CLI_ENDERECO,
    LTRIM(RTRIM(ISNULL(NULLIF(c.ENDERECO_ENT_NUM, ''), c.ENDERECO_NUM))) AS CLI_NUMERO,
    LTRIM(RTRIM(ISNULL(NULLIF(c.ENDERECO_ENT_COMPL, ''), c.ENDERECO_COMPL))) AS CLI_COMPL,
    LTRIM(RTRIM(ISNULL(NULLIF(c.BAIRRO_ENT, ''), c.BAIRRO))) AS CLI_BAIRRO,
    LTRIM(RTRIM(ISNULL(NULLIF(c.CIDADE_ENT, ''), c.CIDADE))) AS CLI_CIDADE,
    LTRIM(RTRIM(ISNULL(NULLIF(c.UF_ENT, ''), c.UF))) AS CLI_UF,
    LTRIM(RTRIM(ISNULL(NULLIF(c.CEP_ENT, ''), c.CEP))) AS CLI_CEP,
    CAST(ISNULL(nf.NF_NUMERO, p.NF) AS VARCHAR(20)) AS NF_NUMERO,
    LTRIM(RTRIM(ISNULL(CAST(nf.NFE_IDNOTA AS VARCHAR(60)), ''))) AS CHAVE_NFE
FROM dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
LEFT JOIN dbo.GESTOR_CLIENTE c WITH (NOLOCK) ON p.COD_CLIENTE = c.COD_CLIENTE
LEFT JOIN dbo.NOTA_FISCAL nf WITH (NOLOCK) ON p.NF_ID = nf.NF_ID
WHERE LTRIM(RTRIM(ISNULL(CAST(p.SEUPEDIDO AS NVARCHAR(100)), ''))) = @P1
   OR LTRIM(RTRIM(ISNULL(CAST(p.INTEGRACAO AS NVARCHAR(100)), ''))) = @P1
   OR LTRIM(RTRIM(ISNULL(CAST(p.COD_RASTREAMENTO AS NVARCHAR(100)), ''))) = @P1
ORDER BY p.PEDIDO DESC
"#;

const ITEMS_SQL: &str = r#"
SELECT
    LTRIM(RTRIM(ISNULL(m.COD_INTERNO, ''))) AS SKU,
    LTRIM(RTRIM(ISNULL(m.DESCRICAO, m.COD_INTERNO))) AS DESCRICAO,
    CAST(COALESCE(i.QUANT, 1) AS FLOAT) AS QUANT,
    CAST(COALESCE(i.VLR_UNIT, 0) AS FLOAT) AS VLR_UNIT,
    CAST(COALESCE(m.PESO, 0) AS FLOAT) AS MAT_PESO,
    CAST(COALESCE(m.ALTURA, 0) AS FLOAT) AS MAT_ALTURA,
    CAST(COALESCE(m.LARGURA, 0) AS FLOAT) AS MAT_LARGURA,
    CAST(COALESCE(m.COMPRIMENTO, 0) AS FLOAT) AS MAT_COMPRIMENTO
FROM dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE i WITH (NOLOCK)
LEFT JOIN dbo.MATERIAIS m WITH (NOLOCK) ON i.CODID = m.CODID
WHERE i.PEDIDO = @P1
"#;

pub(crate) async fn lookup_erp_order(
    s: &AppState,
    company: i64,
    query_text: &str,
) -> Result<Value, Response> {
    let term = query_text.trim();
    if term.is_empty() {
        return Err(fail(StatusCode::BAD_REQUEST, "Informe o pedido."));
    }
    let mut client = erp_connection(s, company).await?;
    let rows = if let Ok(order_id) = term.parse::<i32>() {
        let term_string = term.to_owned();
        let params: [&dyn ToSql; 2] = [&order_id, &term_string];
        erp_rows(&mut client, ORDER_SQL_INT, &params).await?
    } else {
        let term_string = term.to_owned();
        let params: [&dyn ToSql; 1] = [&term_string];
        erp_rows(&mut client, ORDER_SQL_TEXT, &params).await?
    };
    let Some(row) = rows.first() else {
        return Err(fail(
            StatusCode::NOT_FOUND,
            format!("Pedido '{term}' não encontrado no ERP."),
        ));
    };

    let order_id = col_i32(row, "PEDIDO").unwrap_or(0);
    let item_rows = {
        let params: [&dyn ToSql; 1] = [&order_id];
        erp_rows(&mut client, ITEMS_SQL, &params).await?
    };

    let mut items_json = Vec::new();
    let mut total_item_weight_g = 0.0_f64;
    let mut all_have_weight = !item_rows.is_empty();
    let mut total_height = 0.0_f64;
    let mut max_width = 0.0_f64;
    let mut max_length = 0.0_f64;
    let mut all_have_height = !item_rows.is_empty();
    let mut all_have_width = !item_rows.is_empty();
    let mut all_have_length = !item_rows.is_empty();

    for item in &item_rows {
        let quantity = col_f64(item, "QUANT").round().max(1.0) as i64;
        let unit_value = col_f64(item, "VLR_UNIT");
        let description = col_str(item, "DESCRICAO");
        items_json.push(json!({
            "conteudo": clean_text(if description.trim().is_empty() { "MERCADORIA" } else { &description }, 60),
            "quantidade": quantity.to_string(),
            "valor": format!("{unit_value:.2}"),
        }));

        let material_weight = col_f64(item, "MAT_PESO");
        if material_weight > 0.0 {
            let unit_g = if material_weight <= 50.0 {
                (material_weight * 1000.0).round()
            } else {
                material_weight.round()
            };
            total_item_weight_g += unit_g * quantity as f64;
        } else {
            all_have_weight = false;
        }
        let height = col_f64(item, "MAT_ALTURA");
        let width = col_f64(item, "MAT_LARGURA");
        let length = col_f64(item, "MAT_COMPRIMENTO");
        if height > 0.0 {
            total_height += height * quantity as f64;
        } else {
            all_have_height = false;
        }
        if width > 0.0 {
            max_width = max_width.max(width);
        } else {
            all_have_width = false;
        }
        if length > 0.0 {
            max_length = max_length.max(length);
        } else {
            all_have_length = false;
        }
    }

    let order_weight = col_f64(row, "PESO");
    let peso_gramas = if all_have_weight && total_item_weight_g > 0.0 {
        Some((total_item_weight_g.round() as i64).clamp(1, 30000))
    } else if order_weight > 0.0 {
        let converted = if order_weight <= 50.0 {
            (order_weight * 1000.0).round() as i64
        } else {
            order_weight.round() as i64
        };
        Some(converted.clamp(1, 30000))
    } else {
        None
    };
    let altura_cm = (all_have_height && total_height > 0.0).then(|| total_height.ceil() as i64);
    let largura_cm = (all_have_width && max_width > 0.0).then(|| max_width.ceil() as i64);
    let comprimento_cm =
        (all_have_length && max_length > 0.0).then(|| max_length.ceil() as i64);

    let (ddd1, tel1) = split_phone(&col_str(row, "CLI_DDD1"), &col_str(row, "CLI_TEL1"));
    let (ddd2, tel2) = split_phone(&col_str(row, "CLI_DDD2"), &col_str(row, "CLI_TEL2"));
    let mut ddd_landline = String::new();
    let mut landline = String::new();
    let mut ddd_mobile = String::new();
    let mut mobile = String::new();
    for (ddd, tel) in [(ddd1, tel1), (ddd2, tel2)] {
        if tel.len() == 9 && mobile.is_empty() {
            ddd_mobile = ddd;
            mobile = tel;
        } else if tel.len() == 8 && landline.is_empty() {
            ddd_landline = ddd;
            landline = tel;
        }
    }

    let mut chave_nfe = digits_only(&col_str(row, "CHAVE_NFE"));
    if chave_nfe.len() != 44 {
        chave_nfe.clear();
    }
    let nf_num = digits_only(&col_str(row, "NF_NUMERO"))
        .chars()
        .take(12)
        .collect::<String>();

    let cep = digits_only(&col_str(row, "CLI_CEP"))
        .chars()
        .take(8)
        .collect::<String>();
    let logradouro = clean_text(&col_str(row, "CLI_ENDERECO"), 50);
    let numero = clean_text(&col_str(row, "CLI_NUMERO"), 6);
    let bairro = clean_text(&col_str(row, "CLI_BAIRRO"), 30);
    let cidade = clean_text(&col_str(row, "CLI_CIDADE"), 30);
    let uf = clean_text(&col_str(row, "CLI_UF"), 2).to_uppercase();
    let nome = clean_text(&col_str(row, "CLI_NOME"), 50);

    Ok(json!({
        "pedido": order_id.to_string(),
        "seupedido": col_str(row, "SEUPEDIDO"),
        "codigo_rastreamento_atual": col_str(row, "COD_RASTREAMENTO"),
        "numero_nota_fiscal": nf_num,
        "chave_nfe": chave_nfe,
        "peso_gramas": peso_gramas,
        "altura_cm": altura_cm,
        "largura_cm": largura_cm,
        "comprimento_cm": comprimento_cm,
        "valor_total": (col_f64(row, "TOTAL_PEDIDO") * 100.0).round() / 100.0,
        "destinatario": {
            "nome": if nome.is_empty() { "DESTINATARIO".to_owned() } else { nome },
            "cpf_cnpj": digits_only(&col_str(row, "CLI_CPFCNPJ")).chars().take(14).collect::<String>(),
            "documento_estrangeiro": "",
            "email": clean_text(&col_str(row, "CLI_EMAIL"), 255),
            "ddd_telefone": ddd_landline,
            "telefone": landline,
            "ddd_celular": ddd_mobile,
            "celular": mobile,
            "obs": "",
            "endereco": {
                "cep": if cep.is_empty() { "00000000".to_owned() } else { cep },
                "logradouro": if logradouro.is_empty() { "NAO INFORMADO".to_owned() } else { logradouro },
                "numero": if numero.is_empty() { "S/N".to_owned() } else { numero },
                "complemento": clean_text(&col_str(row, "CLI_COMPL"), 30),
                "bairro": if bairro.is_empty() { "CENTRO".to_owned() } else { bairro },
                "cidade": if cidade.is_empty() { "SAO PAULO".to_owned() } else { cidade },
                "uf": if uf.is_empty() { "SP".to_owned() } else { uf },
                "pais": "BR",
            },
        },
        "itens_declaracao_conteudo": items_json,
    }))
}

#[derive(Deserialize)]
pub(crate) struct OrderQuery {
    pub(crate) q: String,
}

pub(crate) async fn http_lookup_order(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    query: Result<Query<OrderQuery>, axum::extract::rejection::QueryRejection>,
) -> Result<Response, Response> {
    let (company, _) = require(&headers, &s, "operations.view").await?;
    let Query(query) = query.map_err(|_| {
        fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Informe o parâmetro q para busca.",
        )
    })?;
    if query.q.trim().is_empty() {
        return Err(fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Informe o pedido para busca.",
        ));
    }
    Ok(Json(lookup_erp_order(&s, company, &query.q).await?).into_response())
}

// ---------------------------------------------------------------------------
// Pre-postagens
// ---------------------------------------------------------------------------

#[derive(Deserialize, Default, Clone)]
pub(crate) struct PrepostagemListParams {
    #[serde(default)]
    pub status: Option<String>,
    #[serde(default)]
    pub codigo_objeto: Option<String>,
    #[serde(default)]
    pub eticket: Option<String>,
    #[serde(default)]
    pub logistica_reversa: Option<String>,
    #[serde(default)]
    pub page: Option<i64>,
    #[serde(default)]
    pub size: Option<i64>,
}

fn normalize_prepostagem(raw: &Value) -> Value {
    let rem = raw.get("remetente").cloned().unwrap_or(Value::Null);
    let rem_end = rem.get("endereco").cloned().unwrap_or(Value::Null);
    let dest = raw.get("destinatario").cloned().unwrap_or(Value::Null);
    let dest_end = dest.get("endereco").cloned().unwrap_or(Value::Null);
    let rem_cidade = jstr(&rem_end, "cidade");
    let rem_uf = jstr(&rem_end, "uf");
    let dest_cidade = jstr(&dest_end, "cidade");
    let dest_uf = jstr(&dest_end, "uf");
    let join_city_uf = |city: &str, uf: &str| -> String {
        if city.is_empty() && uf.is_empty() {
            String::new()
        } else if city.is_empty() {
            uf.to_owned()
        } else if uf.is_empty() {
            city.to_owned()
        } else {
            format!("{city}/{uf}")
        }
    };
    let logistica = {
        let value = jstr(raw, "logisticaReversa");
        if value.is_empty() { "N".to_owned() } else { value }
    };
    let status_atual = raw.get("statusAtual").cloned().unwrap_or(Value::Null);
    json!({
        "id": jstr(raw, "id"),
        "codigo_objeto": jstr(raw, "codigoObjeto"),
        "eticket": jstr(raw, "eticket"),
        "codigo_servico": jstr(raw, "codigoServico"),
        "servico": jstr(raw, "servico"),
        "status_atual": status_atual,
        "desc_status_atual": jstr(raw, "descStatusAtual"),
        "data_hora": jstr(raw, "dataHora"),
        "prazo_postagem": jstr(raw, "prazoPostagem"),
        "logistica_reversa": logistica,
        "peso_informado": jstr(raw, "pesoInformado"),
        "altura_informada": jstr(raw, "alturaInformada"),
        "largura_informada": jstr(raw, "larguraInformada"),
        "comprimento_informado": jstr(raw, "comprimentoInformado"),
        "chave_nfe": jstr(raw, "chaveNFe"),
        "numero_nota_fiscal": jstr(raw, "numeroNotaFiscal"),
        "observacao": jstr(raw, "observacao"),
        "remetente_nome": jstr(&rem, "nome"),
        "remetente_cidade_uf": join_city_uf(&rem_cidade, &rem_uf),
        "destinatario_nome": jstr(&dest, "nome"),
        "destinatario_cidade_uf": join_city_uf(&dest_cidade, &dest_uf),
        "itens_declaracao_conteudo": raw.get("itensDeclaracaoConteudo").and_then(Value::as_array).cloned().unwrap_or_default(),
    })
}

pub(crate) async fn list_prepostagens(
    s: &AppState,
    company: i64,
    params: PrepostagemListParams,
) -> Result<Value, Response> {
    let page = params.page.unwrap_or(0);
    let size = params.size.unwrap_or(20);
    if page < 0 || !(1..=50).contains(&size) {
        return Err(fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Parâmetros de paginação inválidos.",
        ));
    }
    let setup = resolve_setup(s, company).await?;
    let codigo_objeto = params.codigo_objeto.unwrap_or_default();
    let eticket = params.eticket.unwrap_or_default();
    let mut query = vec![
        ("page".to_owned(), page.to_string()),
        ("size".to_owned(), size.to_string()),
    ];
    if !codigo_objeto.trim().is_empty() {
        query.push(("codigoObjeto".to_owned(), codigo_objeto.trim().to_uppercase()));
    } else if !eticket.trim().is_empty() {
        query.push(("eTicket".to_owned(), eticket.trim().to_owned()));
    } else {
        let status = params
            .status
            .unwrap_or_else(|| "PREPOSTADO".to_owned())
            .trim()
            .to_uppercase();
        query.push((
            "status".to_owned(),
            if status.is_empty() { "PREPOSTADO".to_owned() } else { status },
        ));
        if let Some(reverse) = params.logistica_reversa.filter(|v| v == "S" || v == "N") {
            query.push(("logisticaReversa".to_owned(), reverse));
        }
    }
    let resp = cws_request(
        s,
        &setup,
        Method::GET,
        "/prepostagem/v2/prepostagens",
        &query,
        None,
        20,
    )
    .await
    .map_err(failure)?;
    if resp.status != 200 {
        return Err(resp.error(StatusCode::BAD_REQUEST).into_response());
    }
    let data = resp.json().map_err(failure)?;
    let itens = data
        .get("itens")
        .and_then(Value::as_array)
        .map(|items| items.iter().map(normalize_prepostagem).collect::<Vec<_>>())
        .unwrap_or_default();
    let has_next = data
        .get("page")
        .and_then(|p| p.get("next"))
        .and_then(Value::as_bool)
        .unwrap_or(false);
    Ok(json!({
        "itens": itens,
        "has_next": has_next,
        "page": page,
        "size": size,
    }))
}

pub(crate) async fn http_list_prepostagens(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    query: Result<Query<PrepostagemListParams>, axum::extract::rejection::QueryRejection>,
) -> Result<Response, Response> {
    let (company, _) = require(&headers, &s, "operations.view").await?;
    let Query(params) = query.map_err(|_| {
        fail(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Parâmetros de consulta inválidos.",
        )
    })?;
    Ok(Json(list_prepostagens(&s, company, params).await?).into_response())
}

fn format_date(raw: &str, field: &str) -> Result<Option<String>, CorreiosFailure> {
    let value = raw.trim();
    if value.is_empty() {
        return Ok(None);
    }
    let bytes = value.as_bytes();
    let is_digits = |slice: &[u8]| slice.iter().all(u8::is_ascii_digit);
    if bytes.len() == 10 && bytes[2] == b'/' && bytes[5] == b'/' && is_digits(&bytes[0..2]) && is_digits(&bytes[3..5]) && is_digits(&bytes[6..10]) {
        return Ok(Some(value.to_owned()));
    }
    if bytes.len() == 10 && bytes[4] == b'-' && bytes[7] == b'-' && is_digits(&bytes[0..4]) && is_digits(&bytes[5..7]) && is_digits(&bytes[8..10]) {
        return Ok(Some(format!("{}/{}/{}", &value[8..10], &value[5..7], &value[0..4])));
    }
    Err(CorreiosFailure::new(
        StatusCode::BAD_REQUEST,
        format!("Data inválida em {field}. Use o formato DD/MM/AAAA ou AAAA-MM-DD."),
    ))
}

fn valor_declarado_code(service: &str) -> &'static str {
    match service.trim() {
        "03298" | "03301" | "03310" | "04000" | "06637" => "064",
        "04227" | "04960" => "065",
        "03220" | "03247" | "03271" | "04090" | "05991" => "019",
        _ => "019",
    }
}

fn party_to_cws_dto(party: &Value) -> Value {
    let address = party.get("endereco").cloned().unwrap_or(Value::Null);
    let mut addr = Map::new();
    addr.insert(
        "cep".into(),
        json!(digits_only(&jstr(&address, "cep")).chars().take(8).collect::<String>()),
    );
    addr.insert("logradouro".into(), json!(clean_text(&jstr(&address, "logradouro"), 50)));
    let numero = clean_text(&jstr(&address, "numero"), 6);
    addr.insert("numero".into(), json!(if numero.is_empty() { "S/N".to_owned() } else { numero }));
    addr.insert("bairro".into(), json!(clean_text(&jstr(&address, "bairro"), 30)));
    addr.insert("cidade".into(), json!(clean_text(&jstr(&address, "cidade"), 30)));
    addr.insert(
        "uf".into(),
        json!(clean_text(&jstr(&address, "uf"), 2).to_uppercase()),
    );
    let complemento = clean_text(&jstr(&address, "complemento"), 30);
    if !complemento.is_empty() {
        addr.insert("complemento".into(), json!(complemento));
    }

    let mut dto = Map::new();
    dto.insert("nome".into(), json!(clean_text(&jstr(party, "nome"), 50)));
    dto.insert("endereco".into(), Value::Object(addr));

    let doc = digits_only(&jstr(party, "cpf_cnpj"));
    if !doc.is_empty() {
        dto.insert("cpfCnpj".into(), json!(doc.chars().take(14).collect::<String>()));
    } else {
        let foreign = clean_text(&jstr(party, "documento_estrangeiro"), 30);
        if !foreign.is_empty() {
            dto.insert("documentoEstrangeiro".into(), json!(foreign));
        }
    }
    let email = clean_text(&jstr(party, "email"), 255);
    if !email.is_empty() {
        dto.insert("email".into(), json!(email));
    }
    let ddd_tel = digits_only(&jstr(party, "ddd_telefone")).chars().take(2).collect::<String>();
    let tel = digits_only(&jstr(party, "telefone")).chars().take(8).collect::<String>();
    if ddd_tel.len() == 2 && tel.len() == 8 {
        dto.insert("dddTelefone".into(), json!(ddd_tel));
        dto.insert("telefone".into(), json!(tel));
    }
    let ddd_cel = digits_only(&jstr(party, "ddd_celular")).chars().take(2).collect::<String>();
    let cel = digits_only(&jstr(party, "celular")).chars().take(9).collect::<String>();
    if ddd_cel.len() == 2 && cel.len() == 9 {
        dto.insert("dddCelular".into(), json!(ddd_cel));
        dto.insert("celular".into(), json!(cel));
    }
    let obs = clean_text(&jstr(party, "obs"), 100);
    if !obs.is_empty() {
        dto.insert("obs".into(), json!(obs));
    }
    Value::Object(dto)
}

fn build_create_payload(payload: &Value) -> Result<Value, CorreiosFailure> {
    let formato = {
        let raw = jstr(payload, "formato_objeto");
        if raw.is_empty() { "2".to_owned() } else { raw }
    };
    let reverse = jbool(payload, "logistica_reversa");
    let remetente = payload.get("remetente").cloned().unwrap_or(Value::Null);
    let destinatario = payload.get("destinatario").cloned().unwrap_or(Value::Null);
    if reverse && jstr(&remetente, "email").trim().is_empty() {
        return Err(CorreiosFailure::new(
            StatusCode::BAD_REQUEST,
            "Na Logística Reversa, o e-mail do remetente é obrigatório pelos Correios.",
        ));
    }
    let altura = jnum(payload, "altura_cm").unwrap_or(0.0);
    let largura = jnum(payload, "largura_cm").unwrap_or(0.0);
    let comprimento = jnum(payload, "comprimento_cm").unwrap_or(0.0);
    let diametro = jnum(payload, "diametro_cm").unwrap_or(0.0);
    if formato == "2" && (altura <= 0.0 || largura <= 0.0 || comprimento <= 0.0) {
        return Err(CorreiosFailure::new(
            StatusCode::BAD_REQUEST,
            "Altura, largura e comprimento são obrigatórios para Caixa/Pacote.",
        ));
    }
    if formato == "3" && (comprimento <= 0.0 || diametro <= 0.0) {
        return Err(CorreiosFailure::new(
            StatusCode::BAD_REQUEST,
            "Comprimento e diâmetro são obrigatórios para Cilindro/Rolo.",
        ));
    }
    if !["1", "2", "3"].contains(&formato.as_str()) {
        return Err(CorreiosFailure::new(
            StatusCode::BAD_REQUEST,
            "Formato de objeto inválido.",
        ));
    }
    let peso = jnum(payload, "peso_gramas").unwrap_or(0.0);
    if peso < 1.0 || peso > 30000.0 {
        return Err(CorreiosFailure::new(
            StatusCode::BAD_REQUEST,
            "Peso informado inválido (1 a 30000 gramas).",
        ));
    }
    if payload.get("ciente_objeto_nao_proibido") != Some(&Value::Bool(true)) {
        return Err(CorreiosFailure::new(
            StatusCode::BAD_REQUEST,
            "É necessário declarar ciência de que o objeto não contém produto proibido.",
        ));
    }

    let chave_nfe = digits_only(&jstr(payload, "chave_nfe"));
    if !chave_nfe.is_empty() && chave_nfe.len() != 44 {
        return Err(CorreiosFailure::new(
            StatusCode::BAD_REQUEST,
            "Chave da NF-e deve conter exatamente 44 dígitos numéricos.",
        ));
    }
    let num_nf = digits_only(&jstr(payload, "numero_nota_fiscal"))
        .chars()
        .take(12)
        .collect::<String>();

    let mut itens = Vec::new();
    if let Some(raw_items) = payload.get("itens_declaracao_conteudo").and_then(Value::as_array) {
        for item in raw_items {
            let conteudo = clean_text(&jstr(item, "conteudo"), 60);
            let quantidade = {
                let digits = digits_only(&jstr(item, "quantidade"));
                digits.parse::<i64>().unwrap_or(1).max(1)
            };
            let valor_raw = jstr(item, "valor");
            let valor = valor_raw
                .trim()
                .replace(',', ".")
                .parse::<f64>()
                .map_err(|_| {
                    CorreiosFailure::new(StatusCode::BAD_REQUEST, "Valor de item inválido na declaração de conteúdo.")
                })?;
            if conteudo.is_empty() || !valor.is_finite() || valor < 0.0 {
                return Err(CorreiosFailure::new(
                    StatusCode::BAD_REQUEST,
                    "Item inválido na declaração de conteúdo.",
                ));
            }
            itens.push(json!({
                "conteudo": conteudo,
                "quantidade": quantidade.to_string(),
                "valor": format!("{valor:.2}"),
            }));
        }
    }
    let valor_declarado = jnum(payload, "valor_declarado").unwrap_or(0.0);
    if itens.is_empty() {
        if !chave_nfe.is_empty() || !num_nf.is_empty() {
            itens.push(json!({
                "conteudo": "MERCADORIA COM NOTA FISCAL",
                "quantidade": "1",
                "valor": format!("{:.2}", valor_declarado.max(1.0)),
            }));
        } else {
            return Err(CorreiosFailure::new(
                StatusCode::BAD_REQUEST,
                "Informe ao menos 1 item na Declaração de Conteúdo ou uma Nota Fiscal.",
            ));
        }
    }

    let codigo_servico = jstr(payload, "codigo_servico").trim().to_owned();
    let mut out = Map::new();
    out.insert("remetente".into(), party_to_cws_dto(&remetente));
    out.insert("destinatario".into(), party_to_cws_dto(&destinatario));
    out.insert("codigoServico".into(), json!(codigo_servico));
    out.insert("pesoInformado".into(), json!(peso.round() as i64));
    out.insert("codigoFormatoObjetoInformado".into(), json!(formato));
    out.insert(
        "cienteObjetoNaoProibido".into(),
        json!(if payload.get("ciente_objeto_nao_proibido") == Some(&Value::Bool(true)) { "1" } else { "0" }),
    );
    out.insert(
        "solicitarColeta".into(),
        json!(if jbool(payload, "solicitar_coleta") { "S" } else { "N" }),
    );
    out.insert("modalidadePagamento".into(), json!("2"));
    out.insert("logisticaReversa".into(), json!(if reverse { "S" } else { "N" }));
    out.insert("itensDeclaracaoConteudo".into(), Value::Array(itens));
    let emite_dce = {
        let raw = jstr(payload, "emite_dce");
        if raw == "S" { "S".to_owned() } else { "N".to_owned() }
    };
    out.insert("emiteDCe".into(), json!(emite_dce));

    if let Some(value) = jnum(payload, "altura_cm").filter(|v| *v > 0.0) {
        out.insert("alturaInformada".into(), json!(value.round() as i64));
    }
    if let Some(value) = jnum(payload, "largura_cm").filter(|v| *v > 0.0) {
        out.insert("larguraInformada".into(), json!(value.round() as i64));
    }
    if let Some(value) = jnum(payload, "comprimento_cm").filter(|v| *v > 0.0) {
        out.insert("comprimentoInformado".into(), json!(value.round() as i64));
    }
    if let Some(value) = jnum(payload, "diametro_cm").filter(|v| *v > 0.0) {
        out.insert("diametroInformado".into(), json!(value.round() as i64));
    }
    if !chave_nfe.is_empty() {
        out.insert("chaveNFe".into(), json!(chave_nfe));
    }
    if !num_nf.is_empty() {
        out.insert("numeroNotaFiscal".into(), json!(num_nf));
    }
    let observacao = clean_text(&jstr(payload, "observacao"), 50);
    if !observacao.is_empty() {
        out.insert("observacao".into(), json!(observacao));
    }
    let rfid = clean_text(&jstr(payload, "rfid_objeto"), 30);
    if !rfid.is_empty() {
        out.insert("rfidObjeto".into(), json!(rfid));
    }
    let codigo_ida = clean_text(&jstr(payload, "codigo_objeto_ida"), 13).to_uppercase();
    if !codigo_ida.is_empty() {
        out.insert("codigoObjetoIda".into(), json!(codigo_ida));
    }
    let pedido_externo = clean_text(&jstr(payload, "pedido_externo_origem"), 50);
    if !pedido_externo.is_empty() {
        out.insert("pedidoExternoOrigem".into(), json!(pedido_externo));
    }
    if let Some(prazo) = format_date(&jstr(payload, "prazo_postagem"), "prazo_postagem")? {
        out.insert("prazoPostagem".into(), json!(prazo));
    }
    if let Some(validade) = format_date(&jstr(payload, "data_validade_log_reversa"), "data_validade_log_reversa")? {
        out.insert("dataValidadeLogReversa".into(), json!(validade));
    }
    if valor_declarado > 0.0 {
        out.insert(
            "listaServicoAdicional".into(),
            json!([{
                "codigoServicoAdicional": valor_declarado_code(&codigo_servico),
                "valorDeclarado": format!("{valor_declarado:.2}"),
            }]),
        );
    }
    Ok(Value::Object(out))
}

pub(crate) async fn create_prepostagem(
    s: &AppState,
    company: i64,
    payload: &Value,
) -> Result<Value, Response> {
    let setup = resolve_setup(s, company).await?;
    let body = build_create_payload(payload).map_err(failure)?;
    let resp = cws_request(
        s,
        &setup,
        Method::POST,
        "/prepostagem/v1/prepostagens",
        &[],
        Some(&body),
        25,
    )
    .await
    .map_err(failure)?;
    if resp.status != 200 && resp.status != 201 {
        return Err(resp.error(StatusCode::BAD_REQUEST).into_response());
    }
    let data = resp.json().map_err(failure)?;
    let codigo_servico = {
        let from_cws = jstr(&data, "codigoServico");
        if from_cws.is_empty() { jstr(payload, "codigo_servico") } else { from_cws }
    };
    Ok(json!({
        "id": jstr(&data, "id"),
        "codigo_objeto": jstr(&data, "codigoObjeto"),
        "eticket": jstr(&data, "eticket"),
        "prazo_postagem": jstr(&data, "prazoPostagem"),
        "codigo_servico": codigo_servico,
        "servico": jstr(&data, "servico"),
        "raw": data,
    }))
}

pub(crate) async fn http_create_prepostagem(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<Value>,
) -> Result<Response, Response> {
    let (company, _) = require(&headers, &s, "operations.manage").await?;
    Ok(Json(create_prepostagem(&s, company, &payload).await?).into_response())
}

pub(crate) async fn cancel_prepostagem(
    s: &AppState,
    company: i64,
    prepostagem_id: &str,
) -> Result<Value, Response> {
    let id = prepostagem_id.trim();
    if id.is_empty() || id.len() > 128 || id.chars().any(|c| !(c.is_ascii_alphanumeric() || "-_.".contains(c))) {
        return Err(fail(StatusCode::BAD_REQUEST, "ID de pré-postagem inválido."));
    }
    let setup = resolve_setup(s, company).await?;
    let path = format!("/prepostagem/v1/prepostagens/{}", pct(id));
    let resp = cws_request(s, &setup, Method::DELETE, &path, &[], None, 15)
        .await
        .map_err(failure)?;
    if resp.status != 200 && resp.status != 202 && resp.status != 204 {
        return Err(resp.error(StatusCode::BAD_REQUEST).into_response());
    }
    if resp.status == 204 || resp.bytes.is_empty() {
        return Ok(json!({"resultadoCancelamento": "OK", "mensagem": "Pré-postagem cancelada."}));
    }
    resp.json().map_err(failure)
}

pub(crate) async fn http_cancel_prepostagem(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> Result<Response, Response> {
    let (company, _) = require(&headers, &s, "operations.manage").await?;
    Ok(Json(cancel_prepostagem(&s, company, &id).await?).into_response())
}

pub(crate) async fn tracking(
    s: &AppState,
    company: i64,
    codigo_objeto: &str,
) -> Result<Value, Response> {
    let code = codigo_objeto.trim().to_uppercase();
    if code.is_empty() {
        return Err(fail(StatusCode::BAD_REQUEST, "Informe o código do objeto."));
    }
    let setup = resolve_setup(s, company).await?;
    let params = vec![("resultado".to_owned(), "T".to_owned())];
    let resp = cws_request(
        s,
        &setup,
        Method::GET,
        &format!("/srorastro/v1/objetos/{}", pct(&code)),
        &params,
        None,
        15,
    )
    .await
    .map_err(failure)?;
    if resp.status != 200 {
        return Err(resp.error(StatusCode::BAD_REQUEST).into_response());
    }
    let data = resp.json().map_err(failure)?;
    let Some(object) = data.get("objetos").and_then(Value::as_array).and_then(|items| items.first()) else {
        return Ok(json!({
            "codigo_objeto": code,
            "categoria": "",
            "dt_prevista": "",
            "peso": null,
            "eventos": [],
        }));
    };
    let message = jstr(object, "mensagem");
    if !message.is_empty() {
        return Err(fail(StatusCode::NOT_FOUND, message));
    }
    let mut events = Vec::new();
    if let Some(raw_events) = object.get("eventos").and_then(Value::as_array) {
        for event in raw_events {
            let unidade = event.get("unidade").cloned().unwrap_or(Value::Null);
            let endereco = unidade.get("endereco").cloned().unwrap_or(Value::Null);
            let mut city = jstr(&endereco, "cidade");
            if city.is_empty() {
                city = jstr(&unidade, "nome");
            }
            events.push(json!({
                "codigo": jstr(event, "codigo"),
                "tipo": jstr(event, "tipo"),
                "descricao": jstr(event, "descricao"),
                "detalhe": jstr(event, "detalhe"),
                "dt_hr_criado": jstr(event, "dtHrCriado"),
                "unidade_local": city,
                "unidade_uf": jstr(&endereco, "uf"),
            }));
        }
    }
    let tipo_postal = object.get("tipoPostal").cloned().unwrap_or(Value::Null);
    let mut categoria = jstr(&tipo_postal, "descricao");
    if categoria.is_empty() {
        categoria = jstr(&tipo_postal, "categoria");
    }
    let object_code = {
        let value = jstr(object, "codObjeto");
        if value.is_empty() { code } else { value }
    };
    Ok(json!({
        "codigo_objeto": object_code,
        "categoria": categoria,
        "dt_prevista": jstr(object, "dtPrevista"),
        "peso": object.get("peso").cloned().unwrap_or(Value::Null),
        "eventos": events,
    }))
}

pub(crate) async fn http_tracking(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(code): Path<String>,
) -> Result<Response, Response> {
    let (company, _) = require(&headers, &s, "operations.view").await?;
    Ok(Json(tracking(&s, company, &code).await?).into_response())
}

// ---------------------------------------------------------------------------
// Declaration HTML
// ---------------------------------------------------------------------------

pub(crate) async fn http_declaracao(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<String>,
    Query(query): Query<HashMap<String, String>>,
) -> Result<Response, Response> {
    let (company, _) = require(&headers, &s, "operations.view").await?;
    let id = id.trim().to_owned();
    if id.is_empty() || id.len() > 128 || id.chars().any(|c| !(c.is_ascii_alphanumeric() || "-_.".contains(c))) {
        return Err(fail(StatusCode::BAD_REQUEST, "ID de pré-postagem inválido."));
    }
    let tam = query
        .get("tam_folha")
        .map(String::as_str)
        .filter(|v| *v == "A4" || *v == "100_150")
        .unwrap_or("A4")
        .to_owned();
    let setup = resolve_setup(&s, company).await?;
    let params = vec![("tamFolhaImpressao".to_owned(), tam)];
    let resp = cws_request(
        &s,
        &setup,
        Method::GET,
        &format!("/prepostagem/v1/prepostagens/declaracaoconteudo/{}", pct(&id)),
        &params,
        None,
        15,
    )
    .await
    .map_err(failure)?;
    if resp.status != 200 {
        return Err(resp.error(StatusCode::BAD_REQUEST).into_response());
    }
    Ok((
        StatusCode::OK,
        [(axum::http::header::CONTENT_TYPE, "text/html; charset=utf-8")],
        resp.bytes,
    )
        .into_response())
}

// ---------------------------------------------------------------------------
// Label PDF
// ---------------------------------------------------------------------------

pub(crate) struct PdfFile {
    pub bytes: Vec<u8>,
    pub filename: String,
}

pub(crate) async fn download_label_pdf(
    s: &AppState,
    company: i64,
    query: &HashMap<String, String>,
) -> Result<PdfFile, Response> {
    let codigo_objeto = query.get("codigo_objeto").map(|v| v.trim().to_uppercase()).unwrap_or_default();
    let id_prepostagem = query.get("id_prepostagem").map(|v| v.trim().to_owned()).unwrap_or_default();
    if codigo_objeto.is_empty() && id_prepostagem.is_empty() {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "Informe o código do objeto ou o ID da pré-postagem.",
        ));
    }
    let tipo_rotulo = query
        .get("tipo_rotulo")
        .map(String::as_str)
        .filter(|v| *v == "P" || *v == "R")
        .unwrap_or("P");
    let formato_rotulo = query
        .get("formato_rotulo")
        .map(String::as_str)
        .filter(|v| *v == "ET" || *v == "EV")
        .unwrap_or("ET");
    let layout = query
        .get("layout_impressao")
        .map(String::as_str)
        .filter(|v| !v.is_empty())
        .unwrap_or("PADRAO");
    let setup = resolve_setup(s, company).await?;

    let mut body = Map::new();
    body.insert("tipoRotulo".into(), json!(tipo_rotulo));
    body.insert("formatoRotulo".into(), json!(formato_rotulo));
    body.insert("imprimeRemetente".into(), json!("S"));
    body.insert("layoutImpressao".into(), json!(layout));
    if !codigo_objeto.is_empty() {
        body.insert("codigosObjeto".into(), json!([codigo_objeto]));
    } else {
        body.insert("idsPrePostagem".into(), json!([id_prepostagem]));
    }
    let body = Value::Object(body);
    let resp = cws_request(
        s,
        &setup,
        Method::POST,
        "/prepostagem/v1/prepostagens/rotulo/assincrono/pdf",
        &[],
        Some(&body),
        20,
    )
    .await
    .map_err(failure)?;
    if ![200, 201, 202].contains(&resp.status) {
        return Err(resp.error(StatusCode::BAD_REQUEST).into_response());
    }
    let receipt = jstr(&resp.json().map_err(failure)?, "idRecibo").trim().to_owned();
    if receipt.is_empty() {
        return Err(bad_gateway("Correios não retornou idRecibo para geração do rótulo."));
    }
    let fallback_id = if !codigo_objeto.is_empty() { codigo_objeto } else { id_prepostagem };
    let mut last_message = "Rótulo ainda em processamento nos Correios.".to_owned();
    for attempt in 0..8 {
        tokio::time::sleep(Duration::from_millis(if attempt == 0 { 800 } else { 1000 })).await;
        let dl = cws_request(
            s,
            &setup,
            Method::GET,
            &format!("/prepostagem/v1/prepostagens/rotulo/download/assincrono/{}", pct(&receipt)),
            &[],
            None,
            20,
        )
        .await
        .map_err(failure)?;
        if dl.status == 200 {
            if dl.content_type.contains("application/pdf") || dl.bytes.starts_with(b"%PDF") {
                return Ok(PdfFile {
                    bytes: dl.bytes,
                    filename: format!("etiqueta_{fallback_id}.pdf"),
                });
            }
            let data = dl.json().map_err(|_| {
                bad_gateway("Resposta inesperada dos Correios ao baixar rótulo.")
            })?;
            if let Some(dados) = data.get("dados").and_then(Value::as_str).filter(|v| !v.is_empty()) {
                let pdf_bytes = STANDARD.decode(dados).map_err(|_| {
                    bad_gateway("Resposta inválida dos Correios ao decodificar o rótulo.")
                })?;
                let mut filename = jstr(&data, "nome");
                if filename.is_empty() {
                    filename = format!("etiqueta_{fallback_id}.pdf");
                }
                if !filename.to_lowercase().ends_with(".pdf") {
                    filename.push_str(".pdf");
                }
                return Ok(PdfFile { bytes: pdf_bytes, filename });
            }
            let mensagem = jstr(&data, "mensagem");
            if !mensagem.is_empty() {
                last_message = mensagem.clone();
                let lower = mensagem.to_lowercase();
                if !lower.contains("process") && !lower.contains("aguard") {
                    return Err(fail(StatusCode::BAD_REQUEST, mensagem));
                }
            }
        } else if dl.status >= 400 && dl.status != 404 {
            return Err(dl.error(StatusCode::BAD_REQUEST).into_response());
        }
    }
    Err(fail(StatusCode::REQUEST_TIMEOUT, last_message))
}

pub(crate) async fn http_label_pdf(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(query): Query<HashMap<String, String>>,
) -> Result<Response, Response> {
    let (company, _) = require(&headers, &s, "operations.view").await?;
    let file = download_label_pdf(&s, company, &query).await?;
    Ok((
        StatusCode::OK,
        [
            (axum::http::header::CONTENT_TYPE, "application/pdf".to_owned()),
            (
                axum::http::header::CONTENT_DISPOSITION,
                format!("attachment; filename=\"{}\"", file.filename.replace('"', "")),
            ),
        ],
        file.bytes,
    )
        .into_response())
}

// ---------------------------------------------------------------------------
// NF-e PDF (DANFE)
// ---------------------------------------------------------------------------

const NFE_BASE_SELECT: &str = r#"
SELECT TOP 1
    CAST(nf.NF_NUMERO AS VARCHAR(20)) AS NF_NUMERO,
    LTRIM(RTRIM(CAST(nf.NFE_IDNOTA AS VARCHAR(60)))) AS CHAVE_NFE,
    CAST(nf.NFE_XML AS VARCHAR(MAX)) AS NFE_XML
"#;

const NFE_XML_FILTER: &str =
    "nf.NFE_XML IS NOT NULL AND LEN(CAST(nf.NFE_XML AS VARCHAR(MAX))) > 50";

async fn lookup_nfe_xml(
    client: &mut ErpClient,
    strategy: &str,
    value: &str,
) -> Result<Option<(String, String, String)>, Response> {
    let sql = match strategy {
        "chave" => format!(
            "{NFE_BASE_SELECT} FROM dbo.NOTA_FISCAL nf WITH (NOLOCK) WHERE LTRIM(RTRIM(CAST(nf.NFE_IDNOTA AS VARCHAR(60)))) = @P1 AND {NFE_XML_FILTER} ORDER BY nf.NF_ID DESC"
        ),
        "objeto" => format!(
            "{NFE_BASE_SELECT} FROM dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK) INNER JOIN dbo.NOTA_FISCAL nf WITH (NOLOCK) ON p.NF_ID = nf.NF_ID WHERE LTRIM(RTRIM(CAST(p.COD_RASTREAMENTO AS VARCHAR(100)))) = @P1 AND {NFE_XML_FILTER} ORDER BY nf.NF_ID DESC"
        ),
        "numero" => format!(
            "{NFE_BASE_SELECT} FROM dbo.NOTA_FISCAL nf WITH (NOLOCK) WHERE TRY_CONVERT(BIGINT, nf.NF_NUMERO) = TRY_CONVERT(BIGINT, @P1) AND {NFE_XML_FILTER} ORDER BY nf.NF_ID DESC"
        ),
        _ => return Ok(None),
    };
    let value_str = value.to_owned();
    let params: [&dyn ToSql; 1] = [&value_str];
    let rows = erp_rows(client, &sql, &params).await?;
    let Some(row) = rows.first() else {
        return Ok(None);
    };
    let xml = col_str(row, "NFE_XML");
    if xml.trim().is_empty() {
        return Ok(None);
    }
    Ok(Some((
        col_str(row, "NF_NUMERO"),
        digits_only(&col_str(row, "CHAVE_NFE")),
        xml,
    )))
}

pub(crate) async fn download_nota_fiscal_pdf(
    s: &AppState,
    company: i64,
    query: &HashMap<String, String>,
) -> Result<PdfFile, Response> {
    let chave = digits_only(query.get("chave_nfe").map(String::as_str).unwrap_or(""));
    let numero = digits_only(query.get("numero_nota_fiscal").map(String::as_str).unwrap_or(""));
    let objeto = query
        .get("codigo_objeto")
        .map(|v| v.trim().to_uppercase())
        .unwrap_or_default();
    if chave.len() != 44 && numero.is_empty() && objeto.is_empty() {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "Informe a chave da NF-e, o número da nota fiscal ou o código do objeto.",
        ));
    }
    let mut client = erp_connection(s, company).await?;
    let mut strategies: Vec<(&str, String)> = Vec::new();
    if chave.len() == 44 {
        strategies.push(("chave", chave.clone()));
    }
    if !objeto.is_empty() {
        strategies.push(("objeto", objeto.clone()));
    }
    if !numero.is_empty() && chave.len() != 44 {
        strategies.push(("numero", numero.clone()));
    }
    let mut found = None;
    for (strategy, value) in &strategies {
        if let Some(result) = lookup_nfe_xml(&mut client, strategy, value).await? {
            found = Some(result);
            break;
        }
    }
    let Some((nf_num, nf_chave, xml)) = found else {
        return Err(fail(
            StatusCode::NOT_FOUND,
            "Nota fiscal (XML/DANFE) não encontrada no ERP para esta pré-postagem.",
        ));
    };
    let pdf = render_danfe_pdf(&xml).map_err(|err| {
        tracing::error!(error = %err, "correios DANFE render failed");
        fail(
            StatusCode::INTERNAL_SERVER_ERROR,
            "Falha ao gerar o PDF da Nota Fiscal (DANFE).",
        )
    })?;
    let cleaned_num = digits_only(&nf_num);
    let ident = if !cleaned_num.is_empty() {
        cleaned_num
    } else if !nf_chave.is_empty() {
        nf_chave
    } else if !objeto.is_empty() {
        objeto
    } else {
        "nota_fiscal".to_owned()
    };
    Ok(PdfFile {
        bytes: pdf,
        filename: format!("nf_{ident}.pdf"),
    })
}

pub(crate) async fn http_nota_fiscal_pdf(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(query): Query<HashMap<String, String>>,
) -> Result<Response, Response> {
    let (company, _) = require(&headers, &s, "operations.view").await?;
    let file = download_nota_fiscal_pdf(&s, company, &query).await?;
    Ok((
        StatusCode::OK,
        [
            (axum::http::header::CONTENT_TYPE, "application/pdf".to_owned()),
            (
                axum::http::header::CONTENT_DISPOSITION,
                format!("attachment; filename=\"{}\"", file.filename.replace('"', "")),
            ),
        ],
        file.bytes,
    )
        .into_response())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_payload() -> Value {
        json!({
            "logistica_reversa": false,
            "codigo_servico": "03220",
            "formato_objeto": "2",
            "peso_gramas": 500,
            "altura_cm": 10,
            "largura_cm": 20,
            "comprimento_cm": 30,
            "solicitar_coleta": false,
            "ciente_objeto_nao_proibido": true,
            "chave_nfe": "",
            "numero_nota_fiscal": "1234",
            "valor_declarado": 150.5,
            "itens_declaracao_conteudo": [
                {"conteudo": "Produto teste", "quantidade": "2", "valor": "75,25"}
            ],
            "remetente": {
                "nome": "Empresa Teste",
                "cpf_cnpj": "12.345.678/0001-99",
                "email": "contato@empresa.com",
                "ddd_telefone": "47",
                "telefone": "12345678",
                "endereco": {
                    "cep": "88316-001",
                    "logradouro": "Rua A",
                    "numero": "123",
                    "bairro": "Centro",
                    "cidade": "Itajai",
                    "uf": "sc"
                }
            },
            "destinatario": {
                "nome": "Cliente Teste",
                "cpf_cnpj": "123.456.789-00",
                "ddd_celular": "11",
                "celular": "999999999",
                "endereco": {
                    "cep": "01001-000",
                    "logradouro": "Praca da Se",
                    "numero": "1",
                    "bairro": "Se",
                    "cidade": "Sao Paulo",
                    "uf": "sp"
                }
            }
        })
    }

    #[test]
    fn builds_cws_create_payload_from_web_payload() {
        let built = build_create_payload(&sample_payload()).expect("payload");
        assert_eq!(built["codigoServico"], "03220");
        assert_eq!(built["pesoInformado"], 500);
        assert_eq!(built["codigoFormatoObjetoInformado"], "2");
        assert_eq!(built["cienteObjetoNaoProibido"], "1");
        assert_eq!(built["solicitarColeta"], "N");
        assert_eq!(built["emiteDCe"], "N");
        assert_eq!(built["itensDeclaracaoConteudo"][0]["valor"], "75.25");
        assert_eq!(built["remetente"]["cpfCnpj"], "12345678000199");
        assert_eq!(built["remetente"]["endereco"]["cep"], "88316001");
        assert_eq!(built["remetente"]["endereco"]["uf"], "SC");
        assert_eq!(built["destinatario"]["dddCelular"], "11");
        assert_eq!(built["listaServicoAdicional"][0]["codigoServicoAdicional"], "019");
        assert_eq!(built["listaServicoAdicional"][0]["valorDeclarado"], "150.50");
    }

    #[test]
    fn rejects_missing_box_dimensions() {
        let mut payload = sample_payload();
        payload["altura_cm"] = json!(0);
        let error = build_create_payload(&payload).err().expect("error");
        assert_eq!(error.status, StatusCode::BAD_REQUEST);
    }

    #[test]
    fn formats_dates_and_digits() {
        assert_eq!(format_date("2026-12-22", "x").unwrap(), Some("22/12/2026".into()));
        assert_eq!(format_date("22/12/2026", "x").unwrap(), Some("22/12/2026".into()));
        assert!(format_date("2026/12/22", "x").is_err());
        assert_eq!(digits_only("88316-001"), "88316001");
    }

    #[tokio::test]
    #[ignore]
    async fn live_erp_order_lookup_smoke() {
        dotenvy::dotenv().ok();
        let raw = std::env::var("DATABASE_URL").expect("DATABASE_URL");
        let db = sqlx::postgres::PgPoolOptions::new()
            .max_connections(2)
            .connect(&raw.replace("postgresql+asyncpg://", "postgres://"))
            .await
            .expect("neon");
        let s = AppState {
            db,
            jwks_url: String::new(),
            issuer: String::new(),
            client: reqwest::Client::new(),
        };
        let mut client = erp_connection(&s, 1).await.expect("erp");
        let no_params: [&dyn ToSql; 0] = [];
        let rows = erp_rows(
            &mut client,
            "SELECT TOP 1 CAST(PEDIDO AS INT) AS PEDIDO FROM dbo.PEDIDO_MATERIAIS_CLIENTE WITH (NOLOCK) ORDER BY PEDIDO DESC",
            &no_params,
        )
        .await
        .expect("order query");
        let pedido = col_i32(&rows[0], "PEDIDO").expect("pedido");
        let found = lookup_erp_order(&s, 1, &pedido.to_string())
            .await
            .expect("lookup");
        println!(
            "pedido {} -> {} itens, destinatario {}",
            pedido,
            found["itens_declaracao_conteudo"].as_array().map(Vec::len).unwrap_or(0),
            found["destinatario"]["nome"]
        );
        assert_eq!(found["pedido"], pedido.to_string());
        let cep = lookup_cep(&s, 1, "88316001").await.expect("cep");
        println!("cep 88316001 -> {}", cep);
        let list = list_prepostagens(
            &s,
            1,
            PrepostagemListParams {
                status: Some("PREPOSTADO".into()),
                page: Some(0),
                size: Some(1),
                ..Default::default()
            },
        )
        .await
        .expect("prepostagens");
        println!(
            "prepostagens page 0 -> {} itens",
            list["itens"].as_array().map(Vec::len).unwrap_or(0)
        );
        let nf_num = found["numero_nota_fiscal"].as_str().unwrap_or("");
        let chave = found["chave_nfe"].as_str().unwrap_or("");
        if !nf_num.is_empty() || chave.len() == 44 {
            let mut query = HashMap::new();
            if chave.len() == 44 {
                query.insert("chave_nfe".to_owned(), chave.to_owned());
            }
            if !nf_num.is_empty() {
                query.insert("numero_nota_fiscal".to_owned(), nf_num.to_owned());
            }
            match download_nota_fiscal_pdf(&s, 1, &query).await {
                Ok(pdf) => println!("danfe {} -> {} bytes", pdf.filename, pdf.bytes.len()),
                Err(_) => println!("danfe não disponível para pedido {pedido}"),
            }
        }
    }
}
