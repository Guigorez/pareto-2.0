//! Injectable ERP source for the existing Pareto sales range query.
use async_trait::async_trait;
use chrono::NaiveDate;
use serde::{Deserialize, Serialize};
use sqlx::{PgPool, Row};
use tiberius::{AuthMethod, Client, Config};
use tokio::{
    net::TcpStream,
    time::{timeout, Duration},
};
use tokio_util::compat::TokioAsyncWriteCompatExt;

use super::worker::SalesSourceError;

const ERP_CONNECT_TIMEOUT: Duration = Duration::from_secs(15);
const ERP_QUERY_TIMEOUT: Duration = Duration::from_secs(120);

#[derive(Clone)]
pub(super) struct ErpCredentials {
    server: String,
    database: String,
    user: String,
    password: String,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub(super) struct SaleItem {
    pub code: Option<String>,
    pub sku: Option<String>,
    pub name: Option<String>,
    pub quantity: f64,
    pub price: f64,
    pub cost: f64,
}

#[derive(Clone, Debug)]
pub(super) struct SaleRecord {
    pub erp_order_id: i64,
    pub issue_date: NaiveDate,
    pub order_hour: Option<i32>,
    pub channel: String,
    pub status: String,
    pub total_value: f64,
    pub total_cost: f64,
    pub items_count: i32,
    pub items: Vec<SaleItem>,
    pub uf: Option<String>,
    pub city: Option<String>,
    pub gender: Option<String>,
    pub freight_value: f64,
    pub real_freight: Option<f64>,
    pub difal_amount: f64,
    pub marketplace_order_id: Option<String>,
}

#[async_trait]
pub(super) trait SalesSource: Send + Sync {
    async fn sales(
        &self,
        start: NaiveDate,
        end: NaiveDate,
        include_cancellations: bool,
    ) -> Result<Vec<SaleRecord>, SalesSourceError>;
}

pub(super) struct SqlServerSalesSource {
    credentials: ErpCredentials,
}

impl SqlServerSalesSource {
    fn new(credentials: ErpCredentials) -> Self {
        Self { credentials }
    }

    async fn client(
        &self,
    ) -> Result<Client<tokio_util::compat::Compat<TcpStream>>, SalesSourceError> {
        let (host, port) = split_server(&self.credentials.server)?;
        let mut config = Config::new();
        config.host(&host);
        config.port(port);
        config.database(&self.credentials.database);
        config.authentication(AuthMethod::sql_server(
            &self.credentials.user,
            &self.credentials.password,
        ));
        config.encryption(tiberius::EncryptionLevel::Off);
        config.trust_cert();
        let socket = timeout(ERP_CONNECT_TIMEOUT, TcpStream::connect(config.get_addr()))
            .await
            .map_err(|_| SalesSourceError("ERP connection timed out"))?
            .map_err(|err| {
                tracing::error!(host = %host, port, error = %err, "ERP TCP connection failed");
                SalesSourceError("ERP connection failed")
            })?;
        socket
            .set_nodelay(true)
            .map_err(|_| SalesSourceError("ERP connection setup failed"))?;
        timeout(ERP_CONNECT_TIMEOUT, Client::connect(config, socket.compat_write()))
            .await
            .map_err(|_| SalesSourceError("ERP login timed out"))?
            .map_err(|err| {
                tracing::error!(host = %host, port, database = %self.credentials.database, error = %err, "ERP TDS login failed");
                SalesSourceError("ERP login failed")
            })
    }
}

fn split_server(server: &str) -> Result<(String, u16), SalesSourceError> {
    let value = server.trim();
    if value.is_empty() {
        return Err(SalesSourceError("ERP server is not configured"));
    }
    if let Some((host, raw_port)) = value.rsplit_once(',').or_else(|| value.rsplit_once(':')) {
        if let Ok(port) = raw_port.trim().parse::<u16>() {
            let host = host.trim().trim_matches(['[', ']']);
            if !host.is_empty() {
                return Ok((host.to_string(), port));
            }
        }
    }
    Ok((value.to_string(), 1433))
}

/// Only reads credentials for the selected, active tenant. Nothing is logged.
pub(super) async fn company_credentials(
    pool: &PgPool,
    company_id: i64,
) -> Result<Option<ErpCredentials>, sqlx::Error> {
    let row = sqlx::query("SELECT erp_server,erp_database,erp_user,erp_password FROM companies WHERE id=$1 AND is_active=TRUE")
        .bind(company_id).fetch_optional(pool).await?;
    let Some(row) = row else { return Ok(None) };
    let server: Option<String> = row.try_get("erp_server")?;
    let database: Option<String> = row.try_get("erp_database")?;
    let user: Option<String> = row.try_get("erp_user")?;
    let password: Option<String> = row.try_get("erp_password")?;
    match (server, database, user, password) {
        (Some(server), Some(database), Some(user), Some(password))
            if !server.trim().is_empty() && !database.trim().is_empty() && !user.is_empty() =>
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

pub(super) fn source_for_company(credentials: ErpCredentials) -> Box<dyn SalesSource> {
    Box::new(SqlServerSalesSource::new(credentials))
}

/// Synthetic source available only in the explicitly enabled parity build.
#[cfg(feature = "sales-sync-fixture")]
pub(super) fn fixture_source() -> Box<dyn SalesSource> {
    Box::new(FixtureSalesSource)
}

#[cfg(feature = "sales-sync-fixture")]
struct FixtureSalesSource;

#[cfg(feature = "sales-sync-fixture")]
#[async_trait]
impl SalesSource for FixtureSalesSource {
    async fn sales(
        &self,
        start: NaiveDate,
        _end: NaiveDate,
        _include_cancellations: bool,
    ) -> Result<Vec<SaleRecord>, SalesSourceError> {
        Ok(vec![SaleRecord {
            erp_order_id: 981230,
            issue_date: start,
            order_hour: Some(14),
            channel: "Fixture Marketplace".into(),
            status: "APPROVED".into(),
            total_value: 50.0,
            total_cost: 0.0,
            items_count: 1,
            items: vec![SaleItem {
                code: Some("810".into()),
                sku: Some("FIX-810".into()),
                name: Some("Fixture product".into()),
                quantity: 2.0,
                price: 25.0,
                cost: 7.5,
            }],
            uf: Some("SP".into()),
            city: Some("Campinas".into()),
            gender: None,
            freight_value: 0.0,
            real_freight: None,
            difal_amount: 0.0,
            marketplace_order_id: Some("MARKET-981230".into()),
        }])
    }
}

#[async_trait]
impl SalesSource for SqlServerSalesSource {
    async fn sales(
        &self,
        start: NaiveDate,
        end: NaiveDate,
        include_cancellations: bool,
    ) -> Result<Vec<SaleRecord>, SalesSourceError> {
        let query = sales_query(start, end, include_cancellations);
        let mut client = self.client().await?;
        let rows = timeout(ERP_QUERY_TIMEOUT, async {
            let stream = client
                .simple_query(query)
                .await
                .map_err(|_| SalesSourceError("ERP sales query failed"))?;
            stream
                .into_first_result()
                .await
                .map_err(|_| SalesSourceError("ERP sales result failed"))
        })
        .await
        .map_err(|_| SalesSourceError("ERP sales query timed out"))??;
        rows.into_iter()
            .map(|row| {
                let required_i64 = |key| -> Result<i64, SalesSourceError> {
                    let value: Option<i32> = row
                        .try_get(key)
                        .map_err(|_| SalesSourceError("ERP row invalid"))?;
                    value
                        .map(i64::from)
                        .ok_or(SalesSourceError("ERP order id missing"))
                };
                let required_f64 = |key| -> Result<f64, SalesSourceError> {
                    let value: Option<f64> = row
                        .try_get(key)
                        .map_err(|_| SalesSourceError("ERP row invalid"))?;
                    Ok(value.unwrap_or(0.0))
                };
                let optional_text = |key| -> Result<Option<String>, SalesSourceError> {
                    let value: Option<&str> = row
                        .try_get(key)
                        .map_err(|_| SalesSourceError("ERP row invalid"))?;
                    Ok(value
                        .map(str::trim)
                        .filter(|s| !s.is_empty())
                        .map(str::to_string))
                };
                let raw_date: Option<&str> = row
                    .try_get("issue_date")
                    .map_err(|_| SalesSourceError("ERP row invalid"))?;
                let issue_date = raw_date
                    .ok_or(SalesSourceError("ERP issue date missing"))?
                    .parse()
                    .map_err(|_| SalesSourceError("ERP issue date invalid"))?;
                let raw_items = optional_text("items")?;
                let items = match raw_items {
                    Some(raw) => serde_json::from_str::<Vec<SaleItem>>(&raw)
                        .map_err(|_| SalesSourceError("ERP sale items invalid"))?,
                    None => Vec::new(),
                };
                Ok(SaleRecord {
                    erp_order_id: required_i64("erp_order_id")?,
                    issue_date,
                    order_hour: row
                        .try_get::<i32, _>("order_hour")
                        .map_err(|_| SalesSourceError("ERP row invalid"))?,
                    channel: optional_text("channel")?.unwrap_or_else(|| "Loja Física".into()),
                    status: optional_text("status")?.unwrap_or_else(|| "Indefinido".into()),
                    total_value: required_f64("total_value")?,
                    total_cost: required_f64("total_cost")?,
                    items_count: row
                        .try_get::<i32, _>("items_count")
                        .map_err(|_| SalesSourceError("ERP row invalid"))?
                        .unwrap_or(0),
                    items,
                    uf: optional_text("uf")?,
                    city: optional_text("city")?,
                    gender: optional_text("gender")?,
                    freight_value: required_f64("freight_value")?,
                    real_freight: row
                        .try_get::<f64, _>("real_freight")
                        .map_err(|_| SalesSourceError("ERP row invalid"))?,
                    difal_amount: required_f64("difal_amount")?,
                    marketplace_order_id: optional_text("marketplace_order_id")?,
                })
            })
            .collect()
    }
}

fn sales_query(start: NaiveDate, end: NaiveDate, include_cancellations: bool) -> String {
    let filters = if include_cancellations {
        ""
    } else {
        " AND UPPER(LTRIM(RTRIM(ISNULL(p.POSICAO,'')))) NOT LIKE '%CANCEL%' AND UPPER(LTRIM(RTRIM(ISNULL(p.STATUS,'')))) NOT LIKE '%CANCEL%' AND UPPER(LTRIM(RTRIM(ISNULL(p.STATUS,'')))) NOT LIKE '%REFUND%' AND UPPER(LTRIM(RTRIM(ISNULL(p.STATUS,'')))) NOT LIKE '%REEMBOLS%' AND UPPER(LTRIM(RTRIM(ISNULL(p.STATUS,'')))) NOT LIKE '%RETURN%' AND UPPER(LTRIM(RTRIM(ISNULL(p.STATUS,'')))) NOT LIKE '%DEVOLV%' AND UPPER(LTRIM(RTRIM(ISNULL(p.STATUS,'')))) NOT LIKE '%ESTORN%' AND UPPER(LTRIM(RTRIM(ISNULL(p.STATUS,'')))) NOT IN ('NOTFOUND','TO_CONFIRM') AND UPPER(LTRIM(RTRIM(ISNULL(p.POSICAO_API,'')))) NOT IN ('CANCELLED','REFUNDED') AND p.DTCANCELAMENTO IS NULL AND ISNULL(p.ETAPA,'') <> 'C'"
    };
    // Dates are formatted from NaiveDate, so interpolation cannot carry user SQL.
    format!(
        r#"
WITH CostBase AS (
 SELECT MATERIAL_ID,MAX(VLR_CUSTO) AS VLR_CUSTO FROM dbo.ESTOQUE_MATERIAIS WITH (NOLOCK) GROUP BY MATERIAL_ID
)
SELECT p.PEDIDO AS erp_order_id,
 CONVERT(varchar(10),CAST(COALESCE(p.DTAPROVACAO,p.DATA) AS date),23) AS issue_date,
 DATEPART(hour,COALESCE(p.DTAPROVACAO,p.DATA)) AS order_hour,
 COALESCE(e.ORIGEM_NOME,N'Loja Física') AS channel,
 CASE
  WHEN UPPER(LTRIM(RTRIM(ISNULL(p.STATUS,'')))) LIKE '%REFUND%' OR UPPER(LTRIM(RTRIM(ISNULL(p.STATUS,'')))) LIKE '%REEMBOLS%' OR UPPER(LTRIM(RTRIM(ISNULL(p.STATUS,'')))) LIKE '%ESTORN%' THEN 'REFUNDED'
  WHEN UPPER(LTRIM(RTRIM(ISNULL(p.STATUS,'')))) LIKE '%RETURN%' OR UPPER(LTRIM(RTRIM(ISNULL(p.STATUS,'')))) LIKE '%DEVOLV%' THEN 'RETURNED'
  WHEN UPPER(LTRIM(RTRIM(ISNULL(p.POSICAO,'')))) LIKE '%CANCEL%' OR UPPER(LTRIM(RTRIM(ISNULL(p.STATUS,'')))) LIKE '%CANCEL%' THEN 'CANCELLED'
  WHEN UPPER(LTRIM(RTRIM(ISNULL(p.POSICAO_API,''))))='REFUNDED' THEN 'REFUNDED'
  WHEN UPPER(LTRIM(RTRIM(ISNULL(p.POSICAO_API,''))))='CANCELLED' THEN 'CANCELLED'
  WHEN p.DTCANCELAMENTO IS NOT NULL OR ISNULL(p.ETAPA,'')='C' THEN 'CANCELLED'
  WHEN UPPER(LTRIM(RTRIM(ISNULL(p.STATUS,''))))='NOTFOUND' THEN 'NOTFOUND'
  WHEN UPPER(LTRIM(RTRIM(ISNULL(p.STATUS,''))))='TO_CONFIRM' THEN 'TO_CONFIRM'
  ELSE ISNULL(p.STATUS,'Indefinido') END AS status,
 CASE WHEN UPPER(COALESCE(e.ORIGEM_NOME,'')) LIKE '%TIK%' OR UPPER(COALESCE(e.ORIGEM_NOME,'')) LIKE '%SHOPEE%' OR UPPER(COALESCE(e.ORIGEM_NOME,'')) LIKE '%MERCADO%' OR UPPER(COALESCE(e.ORIGEM_NOME,'')) LIKE 'ML %' OR UPPER(COALESCE(e.ORIGEM_NOME,''))='ML'
  THEN COALESCE(CASE WHEN p.TOTAL_PEDIDO IS NOT NULL THEN CASE WHEN p.TOTAL_PEDIDO-COALESCE(p.VLRFRETE,0)>=0 THEN p.TOTAL_PEDIDO-COALESCE(p.VLRFRETE,0) ELSE p.TOTAL_PEDIDO END ELSE totals.total_value END,0)
  ELSE COALESCE(p.TOTAL_PEDIDO,totals.total_value,0) END AS total_value,
 CAST(totals.items_count AS int) AS items_count,totals.total_cost,c.UF AS uf,c.CIDADE AS city,c.GENERO AS gender,
 CASE WHEN UPPER(COALESCE(e.ORIGEM_NOME,'')) LIKE '%TIK%' OR UPPER(COALESCE(e.ORIGEM_NOME,'')) LIKE '%SHOPEE%' OR UPPER(COALESCE(e.ORIGEM_NOME,'')) LIKE '%MERCADO%' OR UPPER(COALESCE(e.ORIGEM_NOME,'')) LIKE 'ML %' OR UPPER(COALESCE(e.ORIGEM_NOME,''))='ML' THEN 0 ELSE COALESCE(p.VLRFRETE,0) END AS freight_value,
 CASE WHEN (UPPER(COALESCE(e.ORIGEM_NOME,'')) LIKE '%MERCADO%' OR UPPER(COALESCE(e.ORIGEM_NOME,'')) LIKE 'ML %' OR UPPER(COALESCE(e.ORIGEM_NOME,''))='ML') AND COALESCE(p.VLRFRETE_REAL,0)>0
  THEN CAST(CASE WHEN p.VLRFRETE_REAL-COALESCE(p.VLRFRETE,0)>=0 THEN p.VLRFRETE_REAL-COALESCE(p.VLRFRETE,0) ELSE p.VLRFRETE_REAL END AS FLOAT)
  ELSE NULL END AS real_freight,
 COALESCE(nf.NF_VLR_VICMSUFDEST,0)+COALESCE(nf.NF_VLR_VFCPUFDEST,0) AS difal_amount,
 COALESCE(NULLIF(LTRIM(RTRIM(CAST(p.SEUPEDIDO AS nvarchar(100)))),''),NULLIF(LTRIM(RTRIM(CAST(p.INTEGRACAO AS nvarchar(100)))),'')) AS marketplace_order_id,
 (SELECT CAST(i.CODID AS varchar(60)) AS code,LTRIM(RTRIM(m.COD_INTERNO)) AS sku,m.DESCRICAO AS name,i.QUANT AS quantity,i.VLR_UNIT AS price,ISNULL(cb2.VLR_CUSTO,0) AS cost
  FROM dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE i WITH (NOLOCK)
  LEFT JOIN dbo.MATERIAIS m WITH (NOLOCK) ON i.CODID=m.CODID LEFT JOIN CostBase cb2 ON i.CODID=cb2.MATERIAL_ID
  WHERE i.PEDIDO=p.PEDIDO FOR JSON PATH) AS items
FROM dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
LEFT JOIN dbo.ECOM_ORIGEM e WITH (NOLOCK) ON p.ORIGEM=e.ORIGEM_ID
LEFT JOIN dbo.GESTOR_CLIENTE c WITH (NOLOCK) ON p.COD_CLIENTE=c.COD_CLIENTE
OUTER APPLY (SELECT TOP 1 nf_inner.NF_VLR_VICMSUFDEST,nf_inner.NF_VLR_VFCPUFDEST FROM dbo.NOTA_FISCAL nf_inner WITH (NOLOCK) WHERE nf_inner.PEDIDO_ID=p.PEDIDO ORDER BY nf_inner.NF_ID DESC) nf
OUTER APPLY (SELECT SUM(i2.QUANT*i2.VLR_UNIT) AS total_value,SUM(i2.QUANT) AS items_count,SUM(i2.QUANT*ISNULL(c2.VLR_CUSTO,0)) AS total_cost FROM dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE i2 WITH (NOLOCK) LEFT JOIN CostBase c2 ON i2.CODID=c2.MATERIAL_ID WHERE i2.PEDIDO=p.PEDIDO) totals
WHERE CAST(COALESCE(p.DTAPROVACAO,p.DATA) AS date) BETWEEN '{start}' AND '{end}' {filters}
"#,
        start = start,
        end = end,
        filters = filters
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn sales_query_uses_validated_range_and_reconciliation_filter() {
        let start = NaiveDate::from_ymd_opt(2026, 1, 2).unwrap();
        let end = NaiveDate::from_ymd_opt(2026, 1, 9).unwrap();
        let normal = sales_query(start, end, false);
        assert!(normal.contains("BETWEEN '2026-01-02' AND '2026-01-09'"));
        assert!(normal.contains("p.DTCANCELAMENTO IS NULL"));
        let reconciliation = sales_query(start, end, true);
        assert!(!reconciliation.contains("p.DTCANCELAMENTO IS NULL"));
        assert!(reconciliation.contains("'REFUNDED'"));
    }
}
