use super::support::{bad_request, internal, require};
use crate::AppState;
use axum::{
    body::{to_bytes, Body},
    extract::{Path, Request, State},
    http::{HeaderMap, Method, StatusCode},
    response::{IntoResponse, Response},
    routing::{delete, get},
    Json, Router,
};
use chrono::DateTime;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sqlx::{PgPool, Row};
use std::{
    collections::HashMap,
    env,
    fmt,
    sync::{Arc, Mutex, OnceLock, RwLock},
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tiberius::{AuthMethod, Client, Config};
use tokio::net::TcpStream;
use tokio_util::compat::TokioAsyncWriteCompatExt;
const PRESETS_KEY: &str = "correios_embalagens_presets";
const CORREIOS_BASE_URL: &str = "https://api.correios.com.br";
const CREDENTIALS_CONFIG_KEY: &str = "correios_cws_credentials";
pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/v1/correios/setup", get(setup))
        .route("/api/v1/correios/cep/:cep", get(forward))
        .route("/api/v1/correios/pedidos/buscar", get(forward))
        .route("/api/v1/correios/prepostagens", get(forward).post(forward))
        .route("/api/v1/correios/prepostagens/rotulo/pdf", get(forward))
        .route(
            "/api/v1/correios/prepostagens/nota-fiscal/pdf",
            get(forward),
        )
        .route("/api/v1/correios/prepostagens/:id/declaracao", get(forward))
        .route("/api/v1/correios/prepostagens/:id", delete(forward))
        .route("/api/v1/correios/rastreio/:code", get(forward))
        .route("/api/v1/correios/embalagens", get(presets).post(add_preset))
        .route(
            "/api/v1/correios/embalagens/:preset_id",
            delete(remove_preset),
        )
}
struct CorreiosFailure {
    status: StatusCode,
    message: String,
}
impl CorreiosFailure {
    fn new(status: StatusCode, message: impl Into<String>) -> Self {
        Self {
            status,
            message: message.into(),
        }
    }
    fn into_response(self) -> Response {
        (self.status, Json(json!({ "detail": self.message }))).into_response()
    }
}
impl fmt::Display for CorreiosFailure {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.message)
    }
}

#[derive(Clone)]
struct ErpCredentials {
    server: String,
    database: String,
    user: String,
    password: String,
}
impl ErpCredentials {
    fn config(&self) -> Result<Config, String> {
        let (host, port) = split_server(&self.server)?;
        let mut config = Config::new();
        config.host(&host);
        config.port(port);
        config.database(&self.database);
        config.authentication(AuthMethod::sql_server(&self.user, &self.password));
        // Match the Python ERP gateway (`pymssql`/FreeTDS): encrypt the login
        // packet, then keep the connection unencrypted when the server does not
        // require full-session TLS. The legacy ERP server presents a self-signed
        // fallback certificate (`SSL_Self_Signed_Fallback`) without a trusted
        // chain, so validating it against the system roots breaks every login.
        config.encryption(tiberius::EncryptionLevel::Off);
        config.trust_cert();
        Ok(config)
    }

    async fn client(&self) -> Result<Client<tokio_util::compat::Compat<TcpStream>>, String> {
        let config = self.config()?;
        let addr = config.get_addr();
        let connect_fut = async {
            let socket = TcpStream::connect(addr)
                .await
                .map_err(|err| format!("ERP connection failed: {err}"))?;
            socket
                .set_nodelay(true)
                .map_err(|err| format!("ERP connection setup failed: {err}"))?;
            Client::connect(config, socket.compat_write())
                .await
                .map_err(|err| format!("ERP login failed: {err}"))
        };
        tokio::time::timeout(Duration::from_secs(15), connect_fut)
            .await
            .map_err(|_| "ERP connection timed out".to_owned())?
    }
}

fn split_server(server: &str) -> Result<(String, u16), String> {
    let trimmed = server.trim();
    if trimmed.is_empty() {
        return Err("ERP server is not configured".into());
    }
    if let Some((host, port)) = trimmed
        .rsplit_once(',')
        .or_else(|| trimmed.rsplit_once(':'))
    {
        if let Ok(port) = port.trim().parse::<u16>() {
            let host = host.trim().trim_matches(['[', ']']);
            if !host.is_empty() {
                return Ok((host.to_string(), port));
            }
        }
    }
    Ok((trimmed.to_string(), 1433))
}

async fn company_credentials(
    pool: &PgPool,
    company_id: i64,
) -> Result<Option<ErpCredentials>, Response> {
    let row = sqlx::query("SELECT erp_server, erp_database, erp_user, erp_password FROM companies WHERE id=$1 AND is_active=TRUE")
        .bind(company_id)
        .fetch_optional(pool)
        .await
        .map_err(|err| {
            tracing::error!(error = %err, company_id, "correios setup company credentials query failed");
            internal()
        })?;
    let Some(row) = row else { return Ok(None) };
    let server: Option<String> = row.try_get("erp_server").map_err(|err| {
        tracing::error!(error = %err, company_id, "correios setup erp_server decode failed");
        internal()
    })?;
    let database: Option<String> = row.try_get("erp_database").map_err(|err| {
        tracing::error!(error = %err, company_id, "correios setup erp_database decode failed");
        internal()
    })?;
    let user: Option<String> = row.try_get("erp_user").map_err(|err| {
        tracing::error!(error = %err, company_id, "correios setup erp_user decode failed");
        internal()
    })?;
    let password: Option<String> = row.try_get("erp_password").map_err(|err| {
        tracing::error!(error = %err, company_id, "correios setup erp_password decode failed");
        internal()
    })?;
    match (server, database, user, password) {
        (Some(server), Some(database), Some(user), Some(password))
            if !server.trim().is_empty()
                && !database.trim().is_empty()
                && !user.is_empty()
                && !password.is_empty() =>
        {
            Ok(Some(ErpCredentials {
                server,
                database,
                user,
                password,
            }))
        }
        _ => Ok(None),
    }
}

const SETUP_COLUMNS: &[&str] = &[
    "ID",
    "CNPJ",
    "ID_CONTRATO",
    "CARTAO_POSTAGEM",
    "CODIGO_ADM",
    "CEP_ORIGEM",
    "PESO",
    "COMPRIMENTO",
    "ALTURA",
    "LARGURA",
    "DIAMETRO",
    "NOME_REVERSA",
    "ENDERECO_REVERSA",
    "ENDERECO_NUM_REVERSA",
    "ENDERECO_COMPL_REVERSA",
    "BAIRRO_REVERSA",
    "CIDADE_REVERSA",
    "UF_REVERSA",
    "CEP_REVERSA",
    "DDD_REVERSA",
    "TELEFONE_REVERSA",
    "EMAIL_REVERSA",
    "REMETENTE_NOME",
    "REMETENTE_ENDERECO",
    "REMETENTE_ENDERECO_NUM",
    "REMETENTE_ENDERECO_COMPL",
    "REMETENTE_ENDERECO_BAIRRO",
    "REMETENTE_ENDERECO_CIDADE",
    "REMETENTE_ENDERECO_UF",
    "REMETENTE_ENDERECO_CEP",
    "REMETENTE_DDD",
    "REMETENTE_EMAIL",
    "REMETENTE_TEL",
    "USUARIO_API",
    "TOKEN_API",
];

const SETUP_QUERY: &str = r#"
SELECT TOP 1
    CAST(ID AS NVARCHAR(50)) AS ID,
    CAST(CNPJ AS NVARCHAR(30)) AS CNPJ,
    CAST(ID_CONTRATO AS NVARCHAR(50)) AS ID_CONTRATO,
    CAST(CARTAO_POSTAGEM AS NVARCHAR(50)) AS CARTAO_POSTAGEM,
    CAST(CODIGO_ADM AS NVARCHAR(50)) AS CODIGO_ADM,
    CAST(CEP_ORIGEM AS NVARCHAR(20)) AS CEP_ORIGEM,
    CAST(PESO AS NVARCHAR(50)) AS PESO,
    CAST(COMPRIMENTO AS NVARCHAR(50)) AS COMPRIMENTO,
    CAST(ALTURA AS NVARCHAR(50)) AS ALTURA,
    CAST(LARGURA AS NVARCHAR(50)) AS LARGURA,
    CAST(DIAMETRO AS NVARCHAR(50)) AS DIAMETRO,
    CAST(NOME_REVERSA AS NVARCHAR(200)) AS NOME_REVERSA,
    CAST(ENDERECO_REVERSA AS NVARCHAR(200)) AS ENDERECO_REVERSA,
    CAST(ENDERECO_NUM_REVERSA AS NVARCHAR(30)) AS ENDERECO_NUM_REVERSA,
    CAST(ENDERECO_COMPL_REVERSA AS NVARCHAR(100)) AS ENDERECO_COMPL_REVERSA,
    CAST(BAIRRO_REVERSA AS NVARCHAR(100)) AS BAIRRO_REVERSA,
    CAST(CIDADE_REVERSA AS NVARCHAR(100)) AS CIDADE_REVERSA,
    CAST(UF_REVERSA AS NVARCHAR(10)) AS UF_REVERSA,
    CAST(CEP_REVERSA AS NVARCHAR(20)) AS CEP_REVERSA,
    CAST(DDD_REVERSA AS NVARCHAR(10)) AS DDD_REVERSA,
    CAST(TELEFONE_REVERSA AS NVARCHAR(30)) AS TELEFONE_REVERSA,
    CAST(EMAIL_REVERSA AS NVARCHAR(400)) AS EMAIL_REVERSA,
    CAST(REMETENTE_NOME AS NVARCHAR(200)) AS REMETENTE_NOME,
    CAST(REMETENTE_ENDERECO AS NVARCHAR(200)) AS REMETENTE_ENDERECO,
    CAST(REMETENTE_ENDERECO_NUM AS NVARCHAR(30)) AS REMETENTE_ENDERECO_NUM,
    CAST(REMETENTE_ENDERECO_COMPL AS NVARCHAR(100)) AS REMETENTE_ENDERECO_COMPL,
    CAST(REMETENTE_ENDERECO_BAIRRO AS NVARCHAR(100)) AS REMETENTE_ENDERECO_BAIRRO,
    CAST(REMETENTE_ENDERECO_CIDADE AS NVARCHAR(100)) AS REMETENTE_ENDERECO_CIDADE,
    CAST(REMETENTE_ENDERECO_UF AS NVARCHAR(10)) AS REMETENTE_ENDERECO_UF,
    CAST(REMETENTE_ENDERECO_CEP AS NVARCHAR(20)) AS REMETENTE_ENDERECO_CEP,
    CAST(REMETENTE_DDD AS NVARCHAR(10)) AS REMETENTE_DDD,
    CAST(REMETENTE_EMAIL AS NVARCHAR(400)) AS REMETENTE_EMAIL,
    CAST(REMETENTE_TEL AS NVARCHAR(30)) AS REMETENTE_TEL,
    CAST(USUARIO_API AS NVARCHAR(4000)) AS USUARIO_API,
    CAST(TOKEN_API AS NVARCHAR(4000)) AS TOKEN_API
FROM dbo.ECOM_CORREIOSSETUP WITH (NOLOCK)
ORDER BY ID ASC
"#;

async fn load_setup_row(
    credentials: &ErpCredentials,
) -> Result<Option<HashMap<String, String>>, Response> {
    let mut client = credentials.client().await.map_err(|err| {
        tracing::error!(error = %err, "correios setup ERP connection failed");
        internal()
    })?;
    let rows = tokio::time::timeout(Duration::from_secs(60), async {
        client
            .simple_query(SETUP_QUERY)
            .await
            .map_err(|err| format!("ERP setup query failed: {err}"))?
            .into_first_result()
            .await
            .map_err(|err| format!("ERP setup result failed: {err}"))
    })
    .await
    .map_err(|_| {
        tracing::error!("correios setup ERP query timed out");
        internal()
    })?
    .map_err(|err| {
        tracing::error!(error = %err, "correios setup ERP query failed");
        internal()
    })?;
    Ok(rows.into_iter().next().map(|row| {
        let mut values = HashMap::new();
        for column in SETUP_COLUMNS {
            if let Ok(Some(value)) = row.try_get::<&str, _>(*column) {
                values.insert((*column).to_owned(), value.to_owned());
            }
        }
        values
    }))
}

async fn apply_credentials_override(
    s: &AppState,
    company: i64,
    values: &mut HashMap<String, String>,
) -> Result<(), Response> {
    let raw: Option<String> =
        sqlx::query_scalar("SELECT value FROM app_config WHERE company_id=$1 AND key=$2")
            .bind(company)
            .bind(CREDENTIALS_CONFIG_KEY)
            .fetch_optional(&s.db)
            .await
            .map_err(|err| {
                tracing::error!(error = %err, company, "correios setup credentials override query failed");
                internal()
            })?;
    let Some(raw) = raw else { return Ok(()) };
    let Ok(Value::Object(entries)) = serde_json::from_str::<Value>(&raw) else {
        return Ok(());
    };
    for (key, value) in entries {
        if value.is_null() {
            continue;
        }
        let text = match value {
            Value::String(value) => value,
            Value::Number(value) => value.to_string(),
            Value::Bool(value) => value.to_string(),
            _ => continue,
        };
        values.insert(key, text);
    }
    Ok(())
}

#[derive(Clone, Debug, PartialEq, Serialize)]
struct CorreiosServiceItem {
    codigo: String,
    descricao: String,
    segmento: String,
    is_reversa: bool,
}

#[derive(Debug, PartialEq, Serialize)]
struct CorreiosAddress {
    cep: String,
    logradouro: String,
    numero: String,
    complemento: String,
    bairro: String,
    cidade: String,
    uf: String,
    pais: String,
}

#[derive(Debug, PartialEq, Serialize)]
struct CorreiosParty {
    nome: String,
    cpf_cnpj: String,
    documento_estrangeiro: String,
    email: String,
    ddd_telefone: String,
    telefone: String,
    ddd_celular: String,
    celular: String,
    obs: String,
    endereco: CorreiosAddress,
}

#[derive(Debug, PartialEq, Serialize)]
struct CorreiosDefaultDimensions {
    peso_gramas: i64,
    comprimento_cm: i64,
    largura_cm: i64,
    altura_cm: i64,
    diametro_cm: i64,
}

#[derive(Debug, PartialEq, Serialize)]
struct CorreiosSetupResponse {
    ambiente: String,
    cnpj: String,
    id_contrato: String,
    cartao_postagem: String,
    cep_origem: String,
    remetente_padrao: CorreiosParty,
    reversa_destinatario_padrao: CorreiosParty,
    dimensoes_padrao: CorreiosDefaultDimensions,
    servicos: Vec<CorreiosServiceItem>,
}

#[derive(Clone)]
struct CachedToken {
    token: String,
    expires_at: f64,
    ambiente: String,
}
static TOKEN_CACHE: OnceLock<Mutex<HashMap<String, CachedToken>>> = OnceLock::new();
static SERVICES_CACHE: OnceLock<Mutex<HashMap<String, (Vec<CorreiosServiceItem>, f64)>>> =
    OnceLock::new();
const SETUP_CACHE_TTL_SECS: f64 = 300.0;
static SETUP_CACHE: OnceLock<RwLock<HashMap<i64, (HashMap<String, String>, f64)>>> =
    OnceLock::new();

fn now_secs() -> f64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_secs_f64())
        .unwrap_or(0.0)
}

fn cached_setup_row(company: i64, now: f64) -> Option<HashMap<String, String>> {
    let cache = SETUP_CACHE.get_or_init(|| RwLock::new(HashMap::new()));
    let guard = cache.read().ok()?;
    let (values, expires_at) = guard.get(&company)?;
    (now < *expires_at).then(|| values.clone())
}

fn store_setup_row(company: i64, values: &HashMap<String, String>, expires_at: f64) {
    let cache = SETUP_CACHE.get_or_init(|| RwLock::new(HashMap::new()));
    if let Ok(mut guard) = cache.write() {
        guard.insert(company, (values.clone(), expires_at));
    }
}

fn field<'a>(values: &'a HashMap<String, String>, key: &str) -> &'a str {
    values.get(key).map(String::as_str).unwrap_or("")
}

fn digits_only(value: &str) -> String {
    value.chars().filter(char::is_ascii_digit).collect()
}

fn clean_text(value: &str, max_len: usize) -> String {
    value
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
        .take(max_len)
        .collect()
}

fn split_phone(raw_ddd: &str, raw_phone: &str) -> (String, String) {
    let mut ddd = digits_only(raw_ddd).chars().take(2).collect::<String>();
    let mut phone = digits_only(raw_phone);
    if ddd.is_empty() && phone.len() >= 10 {
        ddd = phone[..2].to_owned();
        phone = phone[2..].to_owned();
    }
    (ddd, phone.chars().take(9).collect())
}

fn f64_field(values: &HashMap<String, String>, key: &str) -> Option<f64> {
    let raw = field(values, key).trim();
    if raw.is_empty() {
        return None;
    }
    raw.parse::<f64>()
        .ok()
        .or_else(|| raw.replace(',', ".").parse::<f64>().ok())
}

fn default_services() -> Vec<CorreiosServiceItem> {
    let entries = [
        ("03298", "PAC CONTRATO AG", "ENCOMENDA", false),
        ("03220", "SEDEX CONTRATO AG", "ENCOMENDA", false),
        (
            "04227",
            "CORREIOS MINI ENVIOS CTR AG",
            "ENCOMENDA",
            false,
        ),
        ("03140", "SEDEX 12 CONTRATO AG", "ENCOMENDA", false),
        ("03158", "SEDEX 10 CONTRATO AG", "ENCOMENDA", false),
        ("03301", "PAC REVERSO", "ENCOMENDA", true),
        ("03247", "SEDEX REVERSO", "ENCOMENDA", true),
        ("03174", "SEDEX 12 REVERSO", "ENCOMENDA", true),
        ("03182", "SEDEX 10 REVERSO", "ENCOMENDA", true),
        (
            "06637",
            "LOGISTICA REVERSA PAC PC",
            "ENCOMENDA",
            true,
        ),
        (
            "05991",
            "LOGISTICA REVERSA SEDEX PC",
            "ENCOMENDA",
            true,
        ),
    ];
    entries
        .into_iter()
        .map(|(codigo, descricao, segmento, is_reversa)| CorreiosServiceItem {
            codigo: codigo.to_owned(),
            descricao: descricao.to_owned(),
            segmento: segmento.to_owned(),
            is_reversa,
        })
        .collect()
}

fn build_party(values: &HashMap<String, String>, reverse: bool) -> CorreiosParty {
    let use_reverse = reverse && !field(values, "NOME_REVERSA").is_empty();
    let (
        nome,
        logradouro,
        numero,
        complemento,
        bairro,
        cidade,
        uf,
        cep,
        ddd_raw,
        tel_raw,
        email,
    ) = if use_reverse {
        let cep_source = if field(values, "CEP_REVERSA").is_empty() {
            field(values, "CEP_ORIGEM")
        } else {
            field(values, "CEP_REVERSA")
        };
        let email_source = if field(values, "EMAIL_REVERSA").is_empty() {
            field(values, "REMETENTE_EMAIL")
        } else {
            field(values, "EMAIL_REVERSA")
        };
        let numero_source = if field(values, "ENDERECO_NUM_REVERSA").is_empty() {
            "S/N"
        } else {
            field(values, "ENDERECO_NUM_REVERSA")
        };
        (
            clean_text(field(values, "NOME_REVERSA"), 50),
            clean_text(field(values, "ENDERECO_REVERSA"), 50),
            clean_text(numero_source, 6),
            clean_text(field(values, "ENDERECO_COMPL_REVERSA"), 30),
            clean_text(field(values, "BAIRRO_REVERSA"), 30),
            clean_text(field(values, "CIDADE_REVERSA"), 30),
            clean_text(field(values, "UF_REVERSA"), 2).to_uppercase(),
            digits_only(cep_source).chars().take(8).collect::<String>(),
            field(values, "DDD_REVERSA"),
            field(values, "TELEFONE_REVERSA"),
            clean_text(email_source, 255),
        )
    } else {
        let cep_source = if field(values, "REMETENTE_ENDERECO_CEP").is_empty() {
            field(values, "CEP_ORIGEM")
        } else {
            field(values, "REMETENTE_ENDERECO_CEP")
        };
        let numero_source = if field(values, "REMETENTE_ENDERECO_NUM").is_empty() {
            "S/N"
        } else {
            field(values, "REMETENTE_ENDERECO_NUM")
        };
        (
            clean_text(field(values, "REMETENTE_NOME"), 50),
            clean_text(field(values, "REMETENTE_ENDERECO"), 50),
            clean_text(numero_source, 6),
            clean_text(field(values, "REMETENTE_ENDERECO_COMPL"), 30),
            clean_text(field(values, "REMETENTE_ENDERECO_BAIRRO"), 30),
            clean_text(field(values, "REMETENTE_ENDERECO_CIDADE"), 30),
            clean_text(field(values, "REMETENTE_ENDERECO_UF"), 2).to_uppercase(),
            digits_only(cep_source).chars().take(8).collect::<String>(),
            field(values, "REMETENTE_DDD"),
            field(values, "REMETENTE_TEL"),
            clean_text(field(values, "REMETENTE_EMAIL"), 255),
        )
    };
    let (ddd, phone) = split_phone(ddd_raw, tel_raw);
    let is_landline = phone.len() == 8;
    let is_mobile = phone.len() == 9;
    CorreiosParty {
        nome: if nome.is_empty() {
            "REMETENTE".to_owned()
        } else {
            nome
        },
        cpf_cnpj: digits_only(field(values, "CNPJ"))
            .chars()
            .take(14)
            .collect(),
        documento_estrangeiro: String::new(),
        email,
        ddd_telefone: if is_landline { ddd.clone() } else { String::new() },
        telefone: if is_landline { phone.clone() } else { String::new() },
        ddd_celular: if is_mobile { ddd } else { String::new() },
        celular: if is_mobile { phone } else { String::new() },
        obs: String::new(),
        endereco: CorreiosAddress {
            cep: if cep.is_empty() {
                "88316001".to_owned()
            } else {
                cep
            },
            logradouro: if logradouro.is_empty() {
                "RODOVIA DEPUTADO ANTONIO HEIL".to_owned()
            } else {
                logradouro
            },
            numero: if numero.is_empty() {
                "1001".to_owned()
            } else {
                numero
            },
            complemento,
            bairro: if bairro.is_empty() {
                "ITAIPAVA".to_owned()
            } else {
                bairro
            },
            cidade: if cidade.is_empty() {
                "ITAJAÍ".to_owned()
            } else {
                cidade
            },
            uf: if uf.is_empty() {
                "SC".to_owned()
            } else {
                uf
            },
            pais: "Brasil".to_owned(),
        },
    }
}

fn build_dimensions(values: &HashMap<String, String>) -> CorreiosDefaultDimensions {
    let peso = f64_field(values, "PESO");
    let peso_gramas = if peso.unwrap_or(0.0) <= 50.0 {
        ((peso.unwrap_or(1.0) * 1000.0) as i64).max(1)
    } else {
        peso.unwrap_or(1000.0) as i64
    };
    let comprimento_cm = (f64_field(values, "COMPRIMENTO").unwrap_or(16.0) as i64).max(16);
    let largura_cm = (f64_field(values, "LARGURA").unwrap_or(11.0) as i64).max(11);
    let altura_cm = (f64_field(values, "ALTURA").unwrap_or(10.0) as i64).max(2);
    let diametro_cm = f64_field(values, "DIAMETRO").unwrap_or(0.0) as i64;
    CorreiosDefaultDimensions {
        peso_gramas,
        comprimento_cm,
        largura_cm,
        altura_cm,
        diametro_cm,
    }
}

fn build_setup_response(
    ambiente: &str,
    values: &HashMap<String, String>,
    servicos: Vec<CorreiosServiceItem>,
) -> CorreiosSetupResponse {
    let cep_origem = if field(values, "CEP_ORIGEM").is_empty() {
        field(values, "REMETENTE_ENDERECO_CEP")
    } else {
        field(values, "CEP_ORIGEM")
    };
    CorreiosSetupResponse {
        ambiente: ambiente.to_owned(),
        cnpj: digits_only(field(values, "CNPJ")),
        id_contrato: field(values, "ID_CONTRATO").trim().to_owned(),
        cartao_postagem: field(values, "CARTAO_POSTAGEM").trim().to_owned(),
        cep_origem: digits_only(cep_origem).chars().take(8).collect(),
        remetente_padrao: build_party(values, false),
        reversa_destinatario_padrao: build_party(values, true),
        dimensoes_padrao: build_dimensions(values),
        servicos,
    }
}

fn json_text(value: Option<&Value>) -> String {
    match value {
        Some(Value::String(value)) => value.clone(),
        Some(Value::Number(value)) => value.to_string(),
        Some(Value::Bool(value)) => value.to_string(),
        _ => String::new(),
    }
}

fn parse_contract_services(data: &Value) -> Vec<CorreiosServiceItem> {
    let mut services = Vec::new();
    let Some(items) = data.get("itens").and_then(Value::as_array) else {
        return services;
    };
    for item in items {
        let segmento = json_text(item.get("descSegmento"))
            .trim()
            .to_uppercase();
        let codigo = json_text(item.get("codigo")).trim().to_owned();
        let descricao = json_text(item.get("descricao")).trim().to_owned();
        if codigo.is_empty() || (segmento != "ENCOMENDA" && segmento != "LOGISTICA") {
            continue;
        }
        let upper = descricao.to_uppercase();
        let is_reversa = upper.contains("REVERS") || upper.starts_with("LR ");
        services.push(CorreiosServiceItem {
            codigo,
            descricao,
            segmento,
            is_reversa,
        });
    }
    services.sort_by(|a, b| {
        (a.is_reversa, &a.codigo).cmp(&(b.is_reversa, &b.codigo))
    });
    services
}

fn value_error_text(value: &Value) -> Option<String> {
    match value {
        Value::Null | Value::Bool(false) => None,
        Value::String(value) if value.is_empty() => None,
        Value::String(value) => Some(value.clone()),
        Value::Number(value) => Some(value.to_string()),
        Value::Bool(true) => Some("true".to_owned()),
        Value::Array(values) if values.is_empty() => None,
        Value::Object(values) if values.is_empty() => None,
        other => Some(other.to_string()),
    }
}

fn extract_error_message(status: u16, body: &[u8]) -> String {
    if let Ok(Value::Object(data)) = serde_json::from_slice::<Value>(body) {
        if let Some(Value::Array(msgs)) = data.get("msgs") {
            if !msgs.is_empty() {
                return msgs
                    .iter()
                    .map(|message| match message {
                        Value::String(message) => message.clone(),
                        other => other.to_string(),
                    })
                    .collect::<Vec<_>>()
                    .join("; ");
            }
        }
        for key in ["mensagem", "detail", "title", "message", "causa"] {
            if let Some(message) = data.get(key).and_then(value_error_text) {
                return message;
            }
        }
    }
    let text = String::from_utf8_lossy(body);
    let trimmed = text.trim();
    if trimmed.is_empty() {
        format!("Erro HTTP {status} nos Correios.")
    } else {
        trimmed.chars().take(300).collect()
    }
}

fn cached_token(key: &str, now: f64) -> Option<CachedToken> {
    let cache = TOKEN_CACHE.get_or_init(|| Mutex::new(HashMap::new()));
    let guard = cache.lock().ok()?;
    guard
        .get(key)
        .filter(|entry| now < entry.expires_at - 300.0)
        .cloned()
}

fn store_token(key: String, entry: CachedToken) {
    let cache = TOKEN_CACHE.get_or_init(|| Mutex::new(HashMap::new()));
    if let Ok(mut guard) = cache.lock() {
        guard.insert(key, entry);
    }
}

async fn get_token(
    s: &AppState,
    values: &HashMap<String, String>,
    force_refresh: bool,
) -> Result<(String, String), CorreiosFailure> {
    let user_api = field(values, "USUARIO_API").trim();
    let token_api = field(values, "TOKEN_API").trim();
    let cartao = field(values, "CARTAO_POSTAGEM").trim();
    if user_api.is_empty() || token_api.is_empty() || cartao.is_empty() {
        return Err(CorreiosFailure::new(
            StatusCode::BAD_REQUEST,
            "Credenciais CWS dos Correios incompletas no ERP (USUARIO_API, TOKEN_API ou CARTAO_POSTAGEM).",
        ));
    }
    let key = format!("{user_api}|{cartao}");
    let now = now_secs();
    if !force_refresh {
        if let Some(cached) = cached_token(&key, now) {
            return Ok((cached.token, cached.ambiente));
        }
    }
    let response = s
        .client
        .post(format!(
            "{CORREIOS_BASE_URL}/token/v1/autentica/cartaopostagem"
        ))
        .timeout(Duration::from_secs(15))
        .basic_auth(user_api, Some(token_api))
        .header("Content-Type", "application/json")
        .header("accept", "application/json")
        .json(&json!({ "numero": cartao }))
        .send()
        .await
        .map_err(|err| {
            tracing::warn!(error = %err, "correios token request failed");
            CorreiosFailure::new(
                StatusCode::BAD_GATEWAY,
                "Falha ao conectar aos Correios CWS.",
            )
        })?;
    let status = response.status().as_u16();
    let body = response.bytes().await.map_err(|_| {
        CorreiosFailure::new(
            StatusCode::BAD_GATEWAY,
            "Falha ao ler a resposta dos Correios CWS.",
        )
    })?;
    if status != 200 && status != 201 {
        let message = extract_error_message(status, &body);
        return Err(CorreiosFailure::new(
            StatusCode::BAD_GATEWAY,
            format!("Falha ao autenticar nos Correios CWS: {message}"),
        ));
    }
    let data: Value = serde_json::from_slice(&body).map_err(|_| {
        CorreiosFailure::new(
            StatusCode::BAD_GATEWAY,
            "Resposta inválida dos Correios CWS.",
        )
    })?;
    let token = data
        .get("token")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_owned();
    if token.is_empty() {
        return Err(CorreiosFailure::new(
            StatusCode::BAD_GATEWAY,
            "Correios CWS não retornou token JWT.",
        ));
    }
    let ambiente = data
        .get("ambiente")
        .and_then(Value::as_str)
        .filter(|value| !value.is_empty())
        .unwrap_or("PRODUCAO")
        .to_owned();
    let expires_at = data
        .get("expiraEm")
        .and_then(Value::as_str)
        .and_then(|raw| {
            DateTime::parse_from_rfc3339(raw)
                .ok()
                .or_else(|| DateTime::parse_from_rfc3339(&raw.replace('Z', "+00:00")).ok())
        })
        .map(|parsed| parsed.timestamp() as f64)
        .unwrap_or(now + 3600.0 * 12.0);
    store_token(
        key,
        CachedToken {
            token: token.clone(),
            expires_at,
            ambiente: ambiente.clone(),
        },
    );
    Ok((token, ambiente))
}

async fn send_cws_get(
    s: &AppState,
    url: &str,
    token: &str,
) -> Result<reqwest::Response, CorreiosFailure> {
    s.client
        .get(url)
        .timeout(Duration::from_secs(15))
        .header("Authorization", format!("Bearer {token}"))
        .header("accept", "application/json")
        .send()
        .await
        .map_err(|err| {
            tracing::warn!(error = %err, "correios services request failed");
            CorreiosFailure::new(
                StatusCode::BAD_GATEWAY,
                "Falha ao conectar aos Correios CWS.",
            )
        })
}

async fn fetch_contract_services(
    s: &AppState,
    values: &HashMap<String, String>,
    cnpj: &str,
    contrato: &str,
    cartao: &str,
) -> Result<Vec<CorreiosServiceItem>, CorreiosFailure> {
    let url = format!(
        "{CORREIOS_BASE_URL}/meucontrato/v1/empresas/{cnpj}/contratos/{contrato}/cartoes/{cartao}/servicos?size=100"
    );
    let (token, _) = get_token(s, values, false).await?;
    let mut response = send_cws_get(s, &url, &token).await?;
    if response.status() == reqwest::StatusCode::UNAUTHORIZED {
        let (token, _) = get_token(s, values, true).await?;
        response = send_cws_get(s, &url, &token).await?;
    }
    if response.status().as_u16() != 200 {
        return Ok(Vec::new());
    }
    let data: Value = response.json().await.map_err(|_| {
        CorreiosFailure::new(
            StatusCode::BAD_GATEWAY,
            "Resposta inválida dos Correios CWS.",
        )
    })?;
    Ok(parse_contract_services(&data))
}

async fn get_contract_services(
    s: &AppState,
    values: &HashMap<String, String>,
) -> Vec<CorreiosServiceItem> {
    let cnpj = digits_only(field(values, "CNPJ"));
    let contrato = field(values, "ID_CONTRATO").trim().to_owned();
    let cartao = field(values, "CARTAO_POSTAGEM").trim().to_owned();
    if cnpj.is_empty() || contrato.is_empty() || cartao.is_empty() {
        return default_services();
    }
    let key = format!("{cnpj}|{contrato}|{cartao}");
    let now = now_secs();
    {
        let cache = SERVICES_CACHE.get_or_init(|| Mutex::new(HashMap::new()));
        if let Ok(guard) = cache.lock() {
            if let Some((services, expires_at)) = guard.get(&key) {
                if now < *expires_at {
                    return services.clone();
                }
            }
        }
    }
    match fetch_contract_services(s, values, &cnpj, &contrato, &cartao).await {
        Ok(services) if !services.is_empty() => {
            let cache = SERVICES_CACHE.get_or_init(|| Mutex::new(HashMap::new()));
            if let Ok(mut guard) = cache.lock() {
                guard.insert(key, (services.clone(), now + 600.0));
            }
            services
        }
        Ok(_) => default_services(),
        Err(err) => {
            tracing::warn!(error = %err, "correios services fallback");
            default_services()
        }
    }
}

async fn setup(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<CorreiosSetupResponse>, Response> {
    let (company, _) = require(&headers, &s, "operations.view").await?;
    let now = now_secs();
    let mut values = if let Some(values) = cached_setup_row(company, now) {
        values
    } else {
        let Some(credentials) = company_credentials(&s.db, company).await? else {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(json!({"detail": "Credenciais do ERP não configuradas para esta empresa."})),
            )
                .into_response());
        };
        let values = match load_setup_row(&credentials).await? {
            Some(values) => values,
            None => {
                return Err((
                    StatusCode::NOT_FOUND,
                    Json(json!({"detail": "Configuração dos Correios (ECOM_CORREIOSSETUP) não encontrada no ERP."})),
                )
                    .into_response())
            }
        };
        store_setup_row(company, &values, now + SETUP_CACHE_TTL_SECS);
        values
    };
    apply_credentials_override(&s, company, &mut values).await?;
    let (_, ambiente) = get_token(&s, &values, false)
        .await
        .map_err(CorreiosFailure::into_response)?;
    let servicos = get_contract_services(&s, &values).await;
    Ok(Json(build_setup_response(&ambiente, &values, servicos)))
}

async fn forward(State(s): State<Arc<AppState>>, req: Request) -> Result<Response, Response> {
    let headers = req.headers().clone();
    let path = req.uri().path().to_string();
    let method = req.method().clone();
    let query = req.uri().query().map(str::to_owned);
    let write = method != Method::GET;
    let capability = if write {
        "operations.manage"
    } else {
        "operations.view"
    };
    let (company, _) = require(&headers, &s, capability).await?;
    if write
        && headers
            .get("idempotency-key")
            .and_then(|x| x.to_str().ok())
            .is_none_or(|x| x.trim().is_empty())
    {
        return Err(bad_request(
            "Idempotency-Key is required for Correios mutations",
        ));
    }
    let mut adapter_path = path
        .strip_prefix("/api/v1/correios")
        .unwrap_or("")
        .to_owned();
    if let Some(q) = query {
        adapter_path.push('?');
        adapter_path.push_str(&q);
    }
    let body = to_bytes(req.into_body(), 4 * 1024 * 1024)
        .await
        .map_err(|_| bad_request("request body too large"))?;
    adapter_request(&s, company, method, &adapter_path, &headers, body).await
}

/// Forward a tenant-authorized Bot Correios operation through the same local
/// adapter boundary as the first-party Correios routes.
pub(crate) async fn adapter_request(
    s: &AppState,
    company: i64,
    method: Method,
    path_and_query: &str,
    headers: &HeaderMap,
    body: axum::body::Bytes,
) -> Result<Response, Response> {
    let base = env::var("CORREIOS_ADAPTER_URL").map_err(|_| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({"detail":"Correios adapter is not configured"})),
        )
            .into_response()
    })?;
    if !(base.starts_with("http://127.0.0.1:")
        || base.starts_with("http://localhost:")
        || base.starts_with("http://[::1]:"))
    {
        return Err((
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({"detail":"Correios adapter must be a loopback service"})),
        )
            .into_response());
    }
    let url = format!("{}{}", base.trim_end_matches('/'), path_and_query);
    let mut call = s
        .client
        .request(method, &url)
        .header("x-company-id", company.to_string());
    for key in ["content-type", "accept", "idempotency-key"] {
        if let Some(v) = headers.get(key) {
            call = call.header(key, v);
        }
    }
    let upstream = call.body(body).send().await.map_err(|_| {
        (
            StatusCode::BAD_GATEWAY,
            Json(json!({"detail":"Correios adapter unavailable"})),
        )
            .into_response()
    })?;
    let status =
        StatusCode::from_u16(upstream.status().as_u16()).unwrap_or(StatusCode::BAD_GATEWAY);
    let mut b = Response::builder().status(status);
    for key in ["content-type", "content-disposition", "cache-control"] {
        if let Some(v) = upstream.headers().get(key) {
            b = b.header(key, v);
        }
    }
    let bytes = upstream.bytes().await.map_err(|_| internal())?;
    b.body(Body::from(bytes)).map_err(|_| internal())
}
#[derive(Serialize, Deserialize, Clone)]
pub(crate) struct Preset {
    id: String,
    nome: String,
    formato_objeto: String,
    altura_cm: i32,
    largura_cm: i32,
    comprimento_cm: i32,
    diametro_cm: i32,
    peso_gramas: i32,
    valor_padrao: Option<f64>,
}
#[derive(Deserialize)]
struct NewPreset {
    nome: String,
    #[serde(default = "fmt")]
    formato_objeto: String,
    #[serde(default)]
    altura_cm: i32,
    #[serde(default)]
    largura_cm: i32,
    #[serde(default)]
    comprimento_cm: i32,
    #[serde(default)]
    diametro_cm: i32,
    peso_gramas: i32,
    valor_padrao: Option<f64>,
}
fn fmt() -> String {
    "2".into()
}
const DEFAULTS: &str = r#"[{"id":"preset-12l","nome":"12L","formato_objeto":"2","altura_cm":45,"largura_cm":40,"comprimento_cm":50,"diametro_cm":0,"peso_gramas":8000,"valor_padrao":449.9},{"id":"preset-2l","nome":"2L","formato_objeto":"2","altura_cm":28,"largura_cm":25,"comprimento_cm":25,"diametro_cm":0,"peso_gramas":2500,"valor_padrao":169.9},{"id":"preset-2-5l","nome":"2,5L","formato_objeto":"2","altura_cm":29,"largura_cm":25,"comprimento_cm":32,"diametro_cm":0,"peso_gramas":3000,"valor_padrao":199.9},{"id":"preset-4-5l","nome":"4,5L","formato_objeto":"2","altura_cm":35,"largura_cm":35,"comprimento_cm":32,"diametro_cm":0,"peso_gramas":4300,"valor_padrao":249.9},{"id":"preset-8l","nome":"8L","formato_objeto":"2","altura_cm":35,"largura_cm":36,"comprimento_cm":43,"diametro_cm":0,"peso_gramas":6200,"valor_padrao":329.9}]"#;
pub(crate) async fn get_presets(s: &AppState, c: i64) -> Result<Vec<Preset>, Response> {
    let row = sqlx::query("SELECT value FROM app_config WHERE company_id=$1 AND key=$2")
        .bind(c)
        .bind(PRESETS_KEY)
        .fetch_optional(&s.db)
        .await
        .map_err(|_| internal())?;
    if let Some(r) = row {
        let raw = r.try_get::<String, _>("value").map_err(|_| internal())?;
        if let Ok(p) = serde_json::from_str(&raw) {
            return Ok(p);
        }
    }
    let defaults: Vec<Preset> = serde_json::from_str(DEFAULTS).map_err(|_| internal())?;
    save(s, c, &defaults).await?;
    Ok(defaults)
}
async fn presets(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Vec<Preset>>, Response> {
    let (c, _) = require(&headers, &s, "operations.view").await?;
    Ok(Json(get_presets(&s, c).await?))
}
async fn save(s: &AppState, c: i64, p: &[Preset]) -> Result<(), Response> {
    let raw = serde_json::to_string(p).map_err(|_| internal())?;
    sqlx::query("INSERT INTO app_config(company_id,key,value,description) VALUES($1,$2,$3,'Correios packaging presets') ON CONFLICT(company_id,key) DO UPDATE SET value=EXCLUDED.value").bind(c).bind(PRESETS_KEY).bind(raw).execute(&s.db).await.map_err(|_|internal())?;
    Ok(())
}
async fn add_preset(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(n): Json<NewPreset>,
) -> Result<Json<Vec<Preset>>, Response> {
    let (c, _) = require(&headers, &s, "operations.manage").await?;
    if n.nome.trim().is_empty()
        || n.peso_gramas < 1
        || n.peso_gramas > 30000
        || !["1", "2", "3"].contains(&n.formato_objeto.as_str())
        || [n.altura_cm, n.largura_cm, n.comprimento_cm, n.diametro_cm]
            .iter()
            .any(|v| *v < 0 || *v > 200)
        || n.valor_padrao.is_some_and(|v| !v.is_finite() || v < 0.)
    {
        return Err(bad_request("invalid packaging preset"));
    }
    let mut tx = s.db.begin().await.map_err(|_| internal())?;
    sqlx::query("SELECT pg_advisory_xact_lock($1)")
        .bind(c as i64)
        .execute(&mut *tx)
        .await
        .map_err(|_| internal())?;
    let mut all = get_presets(&s, c).await?;
    let suffix = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_err(|_| internal())?
        .as_nanos();
    all.push(Preset {
        id: format!("preset-{suffix}"),
        nome: n.nome.trim().to_owned(),
        formato_objeto: n.formato_objeto,
        altura_cm: n.altura_cm,
        largura_cm: n.largura_cm,
        comprimento_cm: n.comprimento_cm,
        diametro_cm: n.diametro_cm,
        peso_gramas: n.peso_gramas,
        valor_padrao: n.valor_padrao,
    });
    save(&s, c, &all).await?;
    tx.commit().await.map_err(|_| internal())?;
    Ok(Json(all))
}
async fn remove_preset(
    State(s): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> Result<Json<Vec<Preset>>, Response> {
    let (c, _) = require(&headers, &s, "operations.manage").await?;
    let mut tx = s.db.begin().await.map_err(|_| internal())?;
    sqlx::query("SELECT pg_advisory_xact_lock($1)")
        .bind(c as i64)
        .execute(&mut *tx)
        .await
        .map_err(|_| internal())?;
    let mut all = get_presets(&s, c).await?;
    let n = all.len();
    all.retain(|x| x.id != id);
    if all.len() == n {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({"detail":"Embalagem não encontrada"})),
        )
            .into_response());
    }
    save(&s, c, &all).await?;
    tx.commit().await.map_err(|_| internal())?;
    Ok(Json(all))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn setup_map(pairs: &[(&str, &str)]) -> HashMap<String, String> {
        pairs
            .iter()
            .map(|(key, value)| ((*key).to_owned(), (*value).to_owned()))
            .collect()
    }

    #[test]
    fn builds_sender_and_reverse_parties_from_setup_row() {
        let values = setup_map(&[
            ("CNPJ", "12.345.678/0001-99"),
            ("CEP_ORIGEM", "88316-001"),
            ("REMETENTE_NOME", "  Empresa   Teste "),
            ("REMETENTE_ENDERECO", "Rua A"),
            ("REMETENTE_ENDERECO_NUM", "123"),
            ("REMETENTE_ENDERECO_COMPL", "Sala 1"),
            ("REMETENTE_ENDERECO_BAIRRO", "Centro"),
            ("REMETENTE_ENDERECO_CIDADE", "Itajai"),
            ("REMETENTE_ENDERECO_UF", "sc"),
            ("REMETENTE_ENDERECO_CEP", "88316001"),
            ("REMETENTE_DDD", "47"),
            ("REMETENTE_TEL", "12345678"),
            ("REMETENTE_EMAIL", "contato@empresa.com"),
            ("NOME_REVERSA", "Reversa"),
            ("ENDERECO_REVERSA", "Rua B"),
            ("ENDERECO_NUM_REVERSA", "456"),
            ("BAIRRO_REVERSA", "Bairro"),
            ("CIDADE_REVERSA", "Joinville"),
            ("UF_REVERSA", "sc"),
            ("CEP_REVERSA", "89201-000"),
            ("DDD_REVERSA", "47"),
            ("TELEFONE_REVERSA", "999999999"),
            ("EMAIL_REVERSA", "reversa@empresa.com"),
        ]);

        let sender = build_party(&values, false);
        assert_eq!(sender.nome, "Empresa Teste");
        assert_eq!(sender.cpf_cnpj, "12345678000199");
        assert_eq!(sender.telefone, "12345678");
        assert_eq!(sender.ddd_telefone, "47");
        assert_eq!(sender.celular, "");
        assert_eq!(sender.endereco.cep, "88316001");
        assert_eq!(sender.endereco.uf, "SC");

        let reverse = build_party(&values, true);
        assert_eq!(reverse.nome, "Reversa");
        assert_eq!(reverse.email, "reversa@empresa.com");
        assert_eq!(reverse.celular, "999999999");
        assert_eq!(reverse.ddd_celular, "47");
        assert_eq!(reverse.telefone, "");
        assert_eq!(reverse.endereco.cidade, "Joinville");
    }

    #[test]
    fn falls_back_to_contract_defaults_when_party_fields_are_missing() {
        let values = setup_map(&[("CEP_ORIGEM", "88316001")]);
        let sender = build_party(&values, false);
        assert_eq!(sender.nome, "REMETENTE");
        assert_eq!(sender.endereco.cep, "88316001");
        assert_eq!(sender.endereco.logradouro, "RODOVIA DEPUTADO ANTONIO HEIL");
        assert_eq!(sender.endereco.numero, "S/N");
        assert_eq!(sender.endereco.bairro, "ITAIPAVA");
        assert_eq!(sender.endereco.cidade, "ITAJAÍ");
        assert_eq!(sender.endereco.uf, "SC");
    }

    #[test]
    fn dimensions_follow_python_conversion_rules() {
        let defaults = build_dimensions(&HashMap::new());
        assert_eq!(
            defaults,
            CorreiosDefaultDimensions {
                peso_gramas: 1000,
                comprimento_cm: 16,
                largura_cm: 11,
                altura_cm: 10,
                diametro_cm: 0,
            }
        );

        let values = setup_map(&[
            ("PESO", "1.5"),
            ("COMPRIMENTO", "20"),
            ("LARGURA", "15"),
            ("ALTURA", "8"),
            ("DIAMETRO", "5"),
        ]);
        let dimensions = build_dimensions(&values);
        assert_eq!(dimensions.peso_gramas, 1500);
        assert_eq!(dimensions.comprimento_cm, 20);
        assert_eq!(dimensions.largura_cm, 15);
        assert_eq!(dimensions.altura_cm, 8);
        assert_eq!(dimensions.diametro_cm, 5);

        let heavy = setup_map(&[("PESO", "5000")]);
        assert_eq!(build_dimensions(&heavy).peso_gramas, 5000);
    }

    #[test]
    fn filters_and_sorts_contract_services_like_python() {
        let data = json!({
            "itens": [
                {"codigo": "03301", "descricao": "PAC REVERSO", "descSegmento": "ENCOMENDA"},
                {"codigo": "03298", "descricao": "PAC CONTRATO AG", "descSegmento": "Encomenda"},
                {"codigo": "09999", "descricao": "SERVICO OUTRO", "descSegmento": "CARTA"},
                {"codigo": "05991", "descricao": "LR SEDEX PC", "descSegmento": "LOGISTICA"}
            ]
        });
        let services = parse_contract_services(&data);
        let codes = services.iter().map(|item| item.codigo.as_str()).collect::<Vec<_>>();
        assert_eq!(codes, vec!["03298", "03301", "05991"]);
        assert!(!services[0].is_reversa);
        assert!(services[1].is_reversa);
        assert!(services[2].is_reversa);
    }

    #[test]
    fn extracts_error_messages_from_cws_payloads() {
        assert_eq!(
            extract_error_message(401, br#"{"msgs":["erro 1","erro 2"]}"#),
            "erro 1; erro 2"
        );
        assert_eq!(
            extract_error_message(400, br#"{"mensagem":"token invalido"}"#),
            "token invalido"
        );
        assert_eq!(extract_error_message(500, b"falha"), "falha");
        assert_eq!(
            extract_error_message(503, b"  "),
            "Erro HTTP 503 nos Correios."
        );
    }

    #[test]
    fn erp_client_trusts_self_signed_login_certificate() {
        let credentials = ErpCredentials {
            server: "erp.example.com,1500".into(),
            database: "ERP".into(),
            user: "user".into(),
            password: "secret".into(),
        };
        let config = credentials.config().unwrap();
        assert_eq!(config.get_addr(), "erp.example.com:1500");
        let debug = format!("{config:?}");
        assert!(
            debug.contains("TrustAll"),
            "unexpected trust config: {debug}"
        );
        assert!(debug.contains("Off"), "unexpected encryption config: {debug}");
        assert_eq!(
            split_server(" erp.example.com ").unwrap(),
            ("erp.example.com".into(), 1433)
        );
        assert_eq!(split_server("[::1]:1433").unwrap(), ("::1".into(), 1433));
    }

    #[test]
    fn setup_response_uses_override_fields_and_default_services() {
        let values = setup_map(&[
            ("CNPJ", "12345678000199"),
            ("ID_CONTRATO", "9912460466"),
            ("CARTAO_POSTAGEM", "123456"),
            ("CEP_ORIGEM", "88316-001"),
            ("REMETENTE_NOME", "Empresa"),
            ("REMETENTE_ENDERECO_CEP", "88316001"),
        ]);
        let response = build_setup_response("HOMOLOGACAO", &values, default_services());
        assert_eq!(response.ambiente, "HOMOLOGACAO");
        assert_eq!(response.cnpj, "12345678000199");
        assert_eq!(response.id_contrato, "9912460466");
        assert_eq!(response.cartao_postagem, "123456");
        assert_eq!(response.cep_origem, "88316001");
        assert_eq!(response.remetente_padrao.nome, "Empresa");
        assert_eq!(response.servicos.len(), 11);
    }
}
