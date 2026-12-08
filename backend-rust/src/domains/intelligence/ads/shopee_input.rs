//! Pure parsing of already-decoded Shopee Ads table rows.
//!
//! This module intentionally stops before catalog matching, preview tokens,
//! persistence, or HTTP handling. The next ingestion stage can consume the
//! typed records returned by [`parse_rows`].

use std::collections::{BTreeMap, BTreeSet};

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ReportType {
    GmvMax,
    General,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParsedDate {
    pub year: i32,
    pub month: u32,
    pub day: u32,
}

impl ParsedDate {
    fn display_br(&self) -> String {
        format!("{:02}/{:02}/{:04}", self.day, self.month, self.year)
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct ShopeeMetrics {
    pub spent: f64,
    pub revenue: f64,
    pub impressions: i64,
    pub clicks: i64,
    pub items_sold: i64,
    pub orders: i64,
    pub add_to_cart: i64,
    pub acos: Option<f64>,
    pub roas: Option<f64>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct ShopeeItemRow {
    pub product_id: String,
    pub name: String,
    pub status: String,
    pub metrics: ShopeeMetrics,
    pub source_row: BTreeMap<String, String>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct ShopeeAggregateRow {
    pub name: String,
    pub product_id: String,
    pub status: String,
    pub spent: f64,
    pub gmv: f64,
    pub impressions: i64,
    pub clicks: i64,
    pub orders: i64,
    pub source_row: BTreeMap<String, String>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct ShopeeInput {
    pub total_file_rows: usize,
    pub period_text: Option<String>,
    pub start_date: Option<ParsedDate>,
    pub end_date: Option<ParsedDate>,
    pub is_multi_day: bool,
    pub date_error: Option<String>,
    pub report_type: ReportType,
    pub header: Vec<String>,
    pub has_revenue_column: bool,
    pub items: Vec<ShopeeItemRow>,
    pub aggregates: Vec<ShopeeAggregateRow>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ParseError {
    HeaderNotFound,
    ConflictingOrderFamilies,
    ConflictingMetricColumns,
}

impl std::fmt::Display for ParseError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::HeaderNotFound => write!(f, "Cabeçalho da tabela não encontrado no arquivo Shopee."),
            Self::ConflictingOrderFamilies => write!(f, "Relatório com métricas de pedidos realizados, pagos ou confirmados misturadas. Exporte apenas uma dessas bases para importar os resultados sem ambiguidade."),
            Self::ConflictingMetricColumns => write!(f, "Relatório com colunas conflitantes para a mesma métrica de Ads."),
        }
    }
}

/// Parse Shopee rows after the caller has decoded CSV/XLSX cells into strings.
pub fn parse_rows(raw_rows: &[Vec<String>]) -> Result<ShopeeInput, ParseError> {
    let mut period_text = None;
    let mut found_header: Option<(usize, Vec<String>)> = None;

    for (index, row) in raw_rows.iter().enumerate() {
        let Some(first) = row.first() else { continue };
        let first_clean = first.trim().trim_start_matches('\u{feff}');
        let first_norm = normalize(first_clean);
        if first_norm.starts_with("periodo") || first_norm.starts_with("period") {
            let value = row
                .get(1)
                .map(|s| s.trim())
                .filter(|s| !s.is_empty())
                .or_else(|| first_clean.split_once(':').map(|(_, v)| v.trim()))
                .or_else(|| first_clean.split_once(',').map(|(_, v)| v.trim()));
            if let Some(value) = value.filter(|s| !s.is_empty()) {
                period_text = Some(value.to_owned());
            }
        }

        let normalized: Vec<String> = row
            .iter()
            .filter(|s| !s.trim().is_empty())
            .map(|s| normalize(s))
            .collect();
        let has_id = normalized
            .iter()
            .any(|s| s.contains("id do produto") || s.contains("id de produto"));
        let has_name = normalized
            .iter()
            .any(|s| s.contains("nome do anuncio") || s.contains("nome do produto"));
        if has_id && has_name {
            found_header = Some((
                index,
                row.iter()
                    .map(|s| s.trim().trim_start_matches('\u{feff}').to_owned())
                    .collect(),
            ));
            break;
        }
    }

    let (header_index, header) = found_header.ok_or(ParseError::HeaderNotFound)?;
    let (start_date, end_date, is_multi_day, date_error) = parse_period(period_text.as_deref());
    let normalized_header: Vec<String> = header
        .iter()
        .filter(|s| !s.trim().is_empty())
        .map(|s| normalize(s))
        .collect();
    let has_ad_name = normalized_header
        .iter()
        .any(|s| s.contains("nome do anuncio"));
    let has_product_name = normalized_header
        .iter()
        .any(|s| s.contains("nome do produto"));
    let report_type = if has_product_name && !has_ad_name {
        ReportType::GmvMax
    } else {
        ReportType::General
    };
    let has_revenue_column = header.iter().any(|s| is_revenue_column(&normalize(s)));

    let id_col = find_column(&header, |s| {
        s.contains("id do produto") || s.contains("id de produto")
    });
    let ad_name_col = find_column(&header, |s| s.contains("nome do anuncio"));
    let product_name_col = find_column(&header, |s| s.contains("nome do produto"));
    let status_col = find_column(&header, |s| s == "status");
    let mut items = Vec::new();
    let mut aggregates = Vec::new();

    for row in raw_rows.iter().skip(header_index + 1) {
        if row.is_empty() || row.iter().all(|v| v.trim().is_empty()) {
            continue;
        }
        let source_row: BTreeMap<String, String> =
            header.iter().cloned().zip(row.iter().cloned()).collect();
        let product_id = id_col
            .and_then(|i| row.get(i))
            .map(|v| v.trim().to_owned())
            .unwrap_or_default();
        let ad_name = ad_name_col
            .and_then(|i| row.get(i))
            .map(|v| v.trim().to_owned())
            .filter(|v| !v.is_empty())
            .or_else(|| {
                product_name_col
                    .and_then(|i| row.get(i))
                    .map(|v| v.trim().to_owned())
            })
            .unwrap_or_default();
        let status = status_col
            .and_then(|i| row.get(i))
            .map(|v| v.trim().to_owned())
            .unwrap_or_default();
        let metrics = parse_metrics(&source_row)?;
        let aggregate = product_id.is_empty()
            || product_id == "-"
            || ad_name.to_lowercase().contains("gmv max da loja");
        if aggregate {
            aggregates.push(ShopeeAggregateRow {
                name: if ad_name.is_empty() {
                    "Campanha Agregada".into()
                } else {
                    ad_name
                },
                product_id: if product_id.is_empty() {
                    "-".into()
                } else {
                    product_id
                },
                status,
                spent: metrics.spent,
                gmv: metrics.revenue,
                impressions: metrics.impressions,
                clicks: metrics.clicks,
                orders: metrics.orders,
                source_row,
            });
        } else if metrics.spent != 0.0
            || metrics.revenue != 0.0
            || metrics.orders != 0
            || metrics.items_sold != 0
            || metrics.impressions != 0
            || metrics.clicks != 0
            || metrics.add_to_cart != 0
        {
            items.push(ShopeeItemRow {
                name: if ad_name.is_empty() {
                    format!("Shopee ID {product_id}")
                } else {
                    ad_name
                },
                product_id,
                status,
                metrics,
                source_row,
            });
        }
    }

    Ok(ShopeeInput {
        total_file_rows: raw_rows.len(),
        period_text,
        start_date,
        end_date,
        is_multi_day,
        date_error,
        report_type,
        header,
        has_revenue_column,
        items,
        aggregates,
    })
}

fn parse_metrics(row: &BTreeMap<String, String>) -> Result<ShopeeMetrics, ParseError> {
    let columns: Vec<(String, String)> = row
        .iter()
        .map(|(k, v)| (normalize(k), v.trim().to_owned()))
        .collect();
    let pick = |predicate: &dyn Fn(&str) -> bool, default: Option<&str>| {
        select_metric(&columns, predicate, default)
    };
    let spent = safe_float(
        pick(
            &|k| ["despesas", "custo", "investimento"].contains(&k),
            Some("0"),
        )?
        .as_deref()
        .unwrap_or("0"),
    );
    let impressions = safe_int(
        pick(&|k| k == "impressoes", Some("0"))?
            .as_deref()
            .unwrap_or("0"),
    );
    let clicks = safe_int(
        pick(&|k| k == "cliques", Some("0"))?
            .as_deref()
            .unwrap_or("0"),
    );
    let items_sold = safe_int(
        pick(
            &|k| k.contains("itens vendidos") || k.contains("items sold"),
            Some("0"),
        )?
        .as_deref()
        .unwrap_or("0"),
    );
    let orders_value = pick(
        &|k| {
            (k.contains("convers") || k.contains("pedido"))
                && !["taxa", "custo", "rate"].iter().any(|x| k.contains(x))
        },
        None,
    )?;
    let revenue = safe_float(
        pick(&|k| is_revenue_column(k), Some("0"))?
            .as_deref()
            .unwrap_or("0"),
    );
    let add_to_cart = safe_int(
        pick(
            &|k| k.contains("carrinho") && !["taxa", "custo", "rate"].iter().any(|x| k.contains(x)),
            Some("0"),
        )?
        .as_deref()
        .unwrap_or("0"),
    );
    let acos = pick(
        &|k| k.split(|c: char| !c.is_alphanumeric()).any(|t| t == "acos"),
        None,
    )?;
    let roas = pick(
        &|k| k.split(|c: char| !c.is_alphanumeric()).any(|t| t == "roas"),
        None,
    )?;
    Ok(ShopeeMetrics {
        spent,
        revenue,
        impressions,
        clicks,
        items_sold,
        orders: orders_value.map(|v| safe_int(&v)).unwrap_or(items_sold),
        add_to_cart,
        acos: acos.filter(|v| v != "-").map(|v| safe_float(&v)),
        roas: roas.filter(|v| v != "-").map(|v| safe_float(&v)),
    })
}

fn select_metric(
    columns: &[(String, String)],
    predicate: &dyn Fn(&str) -> bool,
    default: Option<&str>,
) -> Result<Option<String>, ParseError> {
    let candidates: Vec<_> = columns
        .iter()
        .filter(|(label, _)| predicate(label))
        .collect();
    if candidates.is_empty() {
        return Ok(default.map(str::to_owned));
    }
    let mut families = BTreeSet::new();
    for (label, _) in &candidates {
        let family = if label.contains("placed") || label.contains("realizad") {
            "placed"
        } else if label.contains("paid") || label.contains("pago") || label.contains("pagos") {
            "paid"
        } else if label.contains("confirmed") || label.contains("confirmad") {
            "confirmed"
        } else {
            "unspecified"
        };
        families.insert(family);
    }
    if families.len() > 1 {
        return Err(ParseError::ConflictingOrderFamilies);
    }
    let direct: Vec<_> = candidates
        .iter()
        .copied()
        .filter(|(label, _)| label.contains("diret") || label.contains("direct"))
        .collect();
    let selected = if direct.is_empty() {
        candidates
    } else {
        direct
    };
    let values: BTreeSet<u64> = selected
        .iter()
        .map(|(_, value)| safe_float(value).to_bits())
        .collect();
    if values.len() > 1 {
        return Err(ParseError::ConflictingMetricColumns);
    }
    Ok(Some(selected[0].1.clone()))
}

fn is_revenue_column(label: &str) -> bool {
    let excluded = ["taxa", "custo", "rate", "cost"];
    (label.contains("receita") || label.contains("gmv") || label.contains("vendas"))
        && !excluded.iter().any(|x| label.contains(x))
}

fn safe_float(raw: &str) -> f64 {
    let mut value = raw
        .trim()
        .replace("R$", "")
        .replace('%', "")
        .trim()
        .to_owned();
    if value.is_empty() || value == "-" {
        return 0.0;
    }
    if value.contains('.') && value.contains(',') {
        if value.rfind(',') > value.rfind('.') {
            value = value.replace('.', "").replace(',', ".");
        } else {
            value = value.replace(',', "");
        }
    } else if value.contains(',') {
        let parts: Vec<_> = value.split(',').collect();
        value = if parts.last().map(|s| s.len()) == Some(3) && parts.len() > 1 {
            value.replace(',', "")
        } else {
            value.replace(',', ".")
        };
    } else if value.contains('.') {
        let parts: Vec<_> = value.split('.').collect();
        if parts.last().map(|s| s.len()) == Some(3) && parts.len() > 1 {
            value = value.replace('.', "");
        }
    }
    value.parse::<f64>().unwrap_or(0.0)
}

fn safe_int(raw: &str) -> i64 {
    safe_float(raw) as i64
}

fn find_column(header: &[String], predicate: impl Fn(&str) -> bool) -> Option<usize> {
    header.iter().position(|name| predicate(&normalize(name)))
}

fn normalize(value: &str) -> String {
    value
        .trim()
        .to_lowercase()
        .chars()
        .map(|c| match c {
            'á' | 'à' | 'â' | 'ã' | 'ä' | 'Á' | 'À' | 'Â' | 'Ã' | 'Ä' => 'a',
            'é' | 'è' | 'ê' | 'ë' | 'É' | 'È' | 'Ê' | 'Ë' => 'e',
            'í' | 'ì' | 'î' | 'ï' | 'Í' | 'Ì' | 'Î' | 'Ï' => 'i',
            'ó' | 'ò' | 'ô' | 'õ' | 'ö' | 'Ó' | 'Ò' | 'Ô' | 'Õ' | 'Ö' => 'o',
            'ú' | 'ù' | 'û' | 'ü' | 'Ú' | 'Ù' | 'Û' | 'Ü' => 'u',
            'ç' | 'Ç' => 'c',
            other => other,
        })
        .collect()
}

fn parse_period(
    period: Option<&str>,
) -> (Option<ParsedDate>, Option<ParsedDate>, bool, Option<String>) {
    let Some(period) = period else {
        return (
            None,
            None,
            false,
            Some(
                "Metadados de período ausentes ou não encontrados no arquivo exportado da Shopee."
                    .into(),
            ),
        );
    };
    let parts: Vec<&str> = period
        .split(|c| c == '-' || c == '|' || c == 'a')
        .map(str::trim)
        .collect();
    let parsed = parts.first().and_then(|s| parse_br_date(s));
    let end = if parts.len() > 1 && !parts[1].is_empty() {
        parts.get(1).and_then(|s| parse_br_date(s))
    } else {
        parsed.clone()
    };
    let (Some(start), Some(end)) = (parsed, end) else {
        return (
            None,
            None,
            false,
            Some(format!(
                "Formato de data inválido no cabeçalho do arquivo: '{period}'."
            )),
        );
    };
    let multi = start != end;
    let error = if multi {
        Some(format!("Período agregado de múltiplos dias ({} a {}) detectado. Distribuição diária artificial não permitida pelo contrato de integridade. Importações agregadas de múltiplos dias estão bloqueadas para gravação diária direta para evitar alocação indevida de custos e distorção de KPIs diários. Exporte relatórios com granularidade de um único dia.", start.display_br(), end.display_br()))
    } else {
        None
    };
    (Some(start), Some(end), multi, error)
}

fn parse_br_date(value: &str) -> Option<ParsedDate> {
    let mut parts = value.split('/');
    let day: u32 = parts.next()?.parse().ok()?;
    let month: u32 = parts.next()?.parse().ok()?;
    let year: i32 = parts.next()?.parse().ok()?;
    if parts.next().is_some() || year < 1 || !(1..=12).contains(&month) {
        return None;
    }
    let leap = year % 4 == 0 && (year % 100 != 0 || year % 400 == 0);
    let month_days = [
        31,
        if leap { 29 } else { 28 },
        31,
        30,
        31,
        30,
        31,
        31,
        30,
        31,
        30,
        31,
    ];
    (day >= 1 && day <= month_days[(month - 1) as usize]).then_some(ParsedDate { year, month, day })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rows(period: &str, header: &[&str], data: &[&str]) -> Vec<Vec<String>> {
        let mut result = vec![
            vec!["Período".into(), period.into()],
            header.iter().map(|s| (*s).into()).collect(),
        ];
        result.extend(
            data.iter()
                .map(|line| line.split('|').map(str::to_owned).collect()),
        );
        result
    }

    #[test]
    fn parses_general_report_metrics_and_brazilian_numbers() {
        let input = parse_rows(&rows(
            "15/10/2026",
            &[
                "ID do produto",
                "Nome do Anúncio",
                "Status",
                "Despesas",
                "GMV",
                "Itens vendidos",
                "Pedidos",
                "Impressões",
                "Cliques",
                "Adicionar ao carrinho",
                "ACOS",
                "ROAS",
            ],
            &["123|Luminária|Ativo|R$ 1.234,56|2.345,67|12|4|1.000|25|3|15,5%|2,8"],
        ))
        .unwrap();
        assert_eq!(input.report_type, ReportType::General);
        assert_eq!(
            input.start_date,
            Some(ParsedDate {
                year: 2026,
                month: 10,
                day: 15
            })
        );
        assert!(input.has_revenue_column);
        assert_eq!(input.items.len(), 1);
        let item = &input.items[0];
        assert_eq!(item.product_id, "123");
        assert_eq!(item.name, "Luminária");
        assert_eq!(item.metrics.spent, 1234.56);
        assert_eq!(item.metrics.revenue, 2345.67);
        assert_eq!(item.metrics.orders, 4);
        assert_eq!(item.metrics.impressions, 1000);
        assert_eq!(item.metrics.acos, Some(15.5));
    }

    #[test]
    fn identifies_gmv_max_aggregate_and_multiday_metadata() {
        let input = parse_rows(&rows(
            "01/10/2026 a 15/10/2026",
            &[
                "ID do produto",
                "Nome do Produto",
                "Despesas",
                "Vendas",
                "Pedidos",
            ],
            &["-|GMV Max da Loja|1,25|50,00|2", "22|Caneca|0|0|0"],
        ))
        .unwrap();
        assert_eq!(input.report_type, ReportType::GmvMax);
        assert!(input.is_multi_day);
        assert!(input
            .date_error
            .as_deref()
            .unwrap()
            .contains("múltiplos dias"));
        assert_eq!(input.aggregates.len(), 1);
        assert_eq!(input.aggregates[0].name, "GMV Max da Loja");
        assert_eq!(input.items.len(), 0);
    }

    #[test]
    fn rejects_mixed_order_families_and_conflicting_values() {
        let mixed = rows(
            "15/10/2026",
            &[
                "ID do produto",
                "Nome do Anúncio",
                "Pedidos realizados",
                "Pedidos pagos",
            ],
            &["1|X|2|2"],
        );
        assert_eq!(
            parse_rows(&mixed),
            Err(ParseError::ConflictingOrderFamilies)
        );
        let conflict = rows(
            "15/10/2026",
            &[
                "ID do produto",
                "Nome do Anúncio",
                "Despesas",
                "Investimento",
            ],
            &["1|X|1|2"],
        );
        assert_eq!(
            parse_rows(&conflict),
            Err(ParseError::ConflictingMetricColumns)
        );
    }

    #[test]
    fn preserves_missing_and_invalid_date_as_errors() {
        let missing = parse_rows(&rows("", &["ID do produto", "Nome do Produto"], &[])).unwrap();
        assert!(missing.start_date.is_none());
        assert!(missing.date_error.as_deref().unwrap().contains("ausentes"));
        let invalid = parse_rows(&rows(
            "31/02/2026",
            &["ID do produto", "Nome do Produto"],
            &[],
        ))
        .unwrap();
        assert!(invalid.start_date.is_none());
        assert!(invalid.date_error.as_deref().unwrap().contains("inválido"));
    }
}
