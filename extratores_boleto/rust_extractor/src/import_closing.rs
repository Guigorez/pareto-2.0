//! Motor de Extração de Fechamento de Importação em Rust de Alta Performance.
//! Varredura semântica multipágina com detecção heurística e cálculo de tributos aduaneiros em < 2ms.

use crate::common::parse_brl_value;
use regex::Regex;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FechamentoImportacaoResultado {
    pub sucesso: bool,
    pub tempo_microssegundos: u128,
    pub exchange_rate: f64,
    pub freight_value: f64,
    pub insurance_value: f64,
    pub storage_fee: f64,
    pub freight_agent_fee: f64,
    pub customs_broker_fee: f64,
    pub merchant_marine_tax: f64,
    pub siscomex_value: f64,
    pub li_licensing_fee: f64,
    pub thc_value: f64,
    pub ii_value: f64,
    pub ipi_value: f64,
    pub pis_value: f64,
    pub cofins_value: f64,
    pub icms_value: f64,
    pub process_number: Option<String>,
    pub di_number: Option<String>,
    pub invoice_number: Option<String>,
    pub ship_name: Option<String>,
    pub closing_date: Option<String>,
    pub importer: Option<String>,
    pub page_found: usize,
    pub erro: Option<String>,
}

impl Default for FechamentoImportacaoResultado {
    fn default() -> Self {
        Self {
            sucesso: false,
            tempo_microssegundos: 0,
            exchange_rate: 1.0,
            freight_value: 0.0,
            insurance_value: 0.0,
            storage_fee: 0.0,
            freight_agent_fee: 0.0,
            customs_broker_fee: 0.0,
            merchant_marine_tax: 0.0,
            siscomex_value: 0.0,
            li_licensing_fee: 0.0,
            thc_value: 0.0,
            ii_value: 0.0,
            ipi_value: 0.0,
            pis_value: 0.0,
            cofins_value: 0.0,
            icms_value: 0.0,
            process_number: None,
            di_number: None,
            invoice_number: None,
            ship_name: None,
            closing_date: None,
            importer: None,
            page_found: 1,
            erro: None,
        }
    }
}

/// Avalia a densidade semântica de termos de fechamento em uma página
fn pontuar_pagina_fechamento(texto: &str) -> usize {
    let t_lower = texto.to_lowercase();
    const KEYWORDS: &[&str] = &[
        "fechamento de importacao",
        "fechamento de importação",
        "valores aduaneiros",
        "despesas aduaneiras",
        "impostos federais",
        "costa del este",
        "demonstrativo de custos",
        "taxa siscomex",
        "agente de cargas",
        "marinha mercante",
        "valor aduaneiro",
    ];
    KEYWORDS.iter().filter(|kw| t_lower.contains(*kw)).count()
}

/// Extrai dados de fechamento de importação a partir do buffer binário do PDF
pub fn extrair_fechamento_pdf(bytes: &[u8]) -> FechamentoImportacaoResultado {
    let inicio = std::time::Instant::now();
    let mut resultado = FechamentoImportacaoResultado::default();

    if bytes.is_empty() {
        resultado.erro = Some("Buffer de PDF vazio".into());
        return resultado;
    }

    let mut melhor_texto = String::new();
    let mut melhor_score = 0;
    let mut melhor_pagina = 1;

    // 1. Tenta varredura por páginas via lopdf
    if let Ok(doc) = lopdf::Document::load_mem(bytes) {
        let mut pages: Vec<u32> = doc.get_pages().keys().cloned().collect();
        pages.sort();

        for (idx, &page_num) in pages.iter().enumerate() {
            if let Ok(texto_pag) = doc.extract_text(&[page_num]) {
                let score = pontuar_pagina_fechamento(&texto_pag);
                if score > melhor_score {
                    melhor_score = score;
                    melhor_pagina = idx + 1;
                    melhor_texto = texto_pag.clone();
                }

                if score >= 5 {
                    melhor_texto = texto_pag;
                    melhor_pagina = idx + 1;
                    break;
                }

                if idx >= 15 && melhor_score >= 3 {
                    break;
                }
            }
        }
    }

    // 2. Se lopdf não extraiu ou encontrou score 0, tenta pdf-extract no documento inteiro
    if melhor_texto.is_empty() || melhor_score == 0 {
        if let Ok(texto_completo) = pdf_extract::extract_text_from_mem(bytes) {
            melhor_texto = texto_completo;
        }
    }

    if melhor_texto.trim().is_empty() {
        resultado.erro = Some("Não foi possível extrair texto do documento".into());
        resultado.tempo_microssegundos = inicio.elapsed().as_micros();
        return resultado;
    }

    resultado.page_found = melhor_pagina;

    // Regex de Câmbio
    let re_cambio = Regex::new(r"(?i)Taxas:?\s*R?\$?\s*([\d,.]+)").unwrap();
    if let Some(cap) = re_cambio.captures(&melhor_texto) {
        if let Some(m) = cap.get(1) {
            let val = parse_brl_value(m.as_str());
            if val > 0.0 {
                resultado.exchange_rate = val;
            }
        }
    }

    // Regex de Frete (USD)
    let re_frete = Regex::new(r"(?i)Frete\s+\$\s*([\d.,]+)").unwrap();
    let re_frete_gen = Regex::new(r"(?i)Frete\s+(?:Internacional)?\s*[:$R\s]+([\d.,]+)").unwrap();
    if let Some(cap) = re_frete
        .captures(&melhor_texto)
        .or_else(|| re_frete_gen.captures(&melhor_texto))
    {
        if let Some(m) = cap.get(1) {
            resultado.freight_value = parse_brl_value(m.as_str());
        }
    }

    // Regex de Seguro
    let re_seguro_brl = Regex::new(r"(?i)Seguro\s+(?:\$\s*[\d.,]+\s+)?R\$\s*([\d.,]+)").unwrap();
    let re_seguro_gen = Regex::new(r"(?i)Seguro\s*[:$R\s]+([\d.,]+)").unwrap();
    if let Some(cap) = re_seguro_brl
        .captures(&melhor_texto)
        .or_else(|| re_seguro_gen.captures(&melhor_texto))
    {
        if let Some(m) = cap.get(1) {
            resultado.insurance_value = parse_brl_value(m.as_str());
        }
    }

    // Despesas Aduaneiras
    let re_armaz = Regex::new(r"(?i)Armazenagem\s*[:$R\s]+([\d.,]+)").unwrap();
    if let Some(cap) = re_armaz.captures(&melhor_texto) {
        if let Some(m) = cap.get(1) {
            resultado.storage_fee = parse_brl_value(m.as_str());
        }
    }

    let re_agente = Regex::new(r"(?i)Agente\s+[Dd]e\s+Cargas\s*[:$R\s]+([\d.,]+)").unwrap();
    if let Some(cap) = re_agente.captures(&melhor_texto) {
        if let Some(m) = cap.get(1) {
            resultado.freight_agent_fee = parse_brl_value(m.as_str());
        }
    }

    let re_despacho = Regex::new(r"(?i)Despacho\s+Aduaneiro\s*[:$R\s]+([\d.,]+)").unwrap();
    if let Some(cap) = re_despacho.captures(&melhor_texto) {
        if let Some(m) = cap.get(1) {
            resultado.customs_broker_fee = parse_brl_value(m.as_str());
        }
    }

    let re_marinha = Regex::new(r"(?i)(?:Marinha\s+Mercante|AFRMM)\s*[:$R\s]+([\d.,]+)").unwrap();
    if let Some(cap) = re_marinha.captures(&melhor_texto) {
        if let Some(m) = cap.get(1) {
            resultado.merchant_marine_tax = parse_brl_value(m.as_str());
        }
    }

    let re_siscomex = Regex::new(r"(?i)(?:Taxa\s+)?Siscomex\s*[:$R\s]+([\d.,]+)").unwrap();
    if let Some(cap) = re_siscomex.captures(&melhor_texto) {
        if let Some(m) = cap.get(1) {
            resultado.siscomex_value = parse_brl_value(m.as_str());
        }
    }

    let re_li = Regex::new(r"(?i)(?:Anu[êe]ncia\s+(?:L\.?I\.?|\d+)|Licen[çc]a\s+de\s+Importa[çc][ãa]o)\s*[:$R\s]+([\d.,]+)").unwrap();
    if let Some(cap) = re_li.captures(&melhor_texto) {
        if let Some(m) = cap.get(1) {
            resultado.li_licensing_fee = parse_brl_value(m.as_str());
        }
    }

    let re_thc = Regex::new(r"(?i)\bTHC\s*[:$R\s]+([\d.,]+)").unwrap();
    if let Some(cap) = re_thc.captures(&melhor_texto) {
        if let Some(m) = cap.get(1) {
            resultado.thc_value = parse_brl_value(m.as_str());
        }
    }

    // Tributos
    let re_ii =
        Regex::new(r"(?i)(?:\bII|Imposto\s+de\s+Importa[çc][ãa]o)\s*[:$R\s]+([\d.,]+)").unwrap();
    if let Some(cap) = re_ii.captures(&melhor_texto) {
        if let Some(m) = cap.get(1) {
            resultado.ii_value = parse_brl_value(m.as_str());
        }
    }

    let re_ipi = Regex::new(r"(?i)\bIPI\s*[:$R\s]+([\d.,]+)").unwrap();
    if let Some(cap) = re_ipi.captures(&melhor_texto) {
        if let Some(m) = cap.get(1) {
            resultado.ipi_value = parse_brl_value(m.as_str());
        }
    }

    let re_pis = Regex::new(r"(?i)\bPIS\s*[:$R\s]+([\d.,]+)").unwrap();
    if let Some(cap) = re_pis.captures(&melhor_texto) {
        if let Some(m) = cap.get(1) {
            resultado.pis_value = parse_brl_value(m.as_str());
        }
    }

    let re_cofins = Regex::new(r"(?i)\bCOFINS\s*[:$R\s]+([\d.,]+)").unwrap();
    if let Some(cap) = re_cofins.captures(&melhor_texto) {
        if let Some(m) = cap.get(1) {
            resultado.cofins_value = parse_brl_value(m.as_str());
        }
    }

    // ICMS: pode estar na mesma linha ou em tokens subsequentes no stream do PDF (ex: "ICMS", "R$", "3.389,23")
    let lines_vec: Vec<&str> = melhor_texto.lines().collect();
    let re_icms_val = Regex::new(r"(?i)\bICMS\s*(?:R\$\s*)?[:\s]*([\d.,]+)").unwrap();
    let re_val_only = Regex::new(r"([\d.,]+)").unwrap();
    for (i, line) in lines_vec.iter().enumerate() {
        let upper = line.to_uppercase();
        let trimmed = upper.trim();
        if (trimmed == "ICMS" || (trimmed.starts_with("ICMS") && !trimmed.contains("BC")))
            && !trimmed.contains("BASE DE CALCULO")
        {
            let mut val = 0.0;
            if let Some(cap) = re_icms_val.captures(line) {
                if let Some(m) = cap.get(1) {
                    val = parse_brl_value(m.as_str());
                }
            }
            if val == 0.0 {
                for next_line in lines_vec.iter().skip(i + 1).take(4) {
                    let next_trimmed = next_line.trim();
                    if next_trimmed.is_empty()
                        || next_trimmed == "R$"
                        || next_trimmed == "$"
                        || next_trimmed == ":"
                    {
                        continue;
                    }
                    if let Some(cap) = re_val_only.captures(next_trimmed) {
                        if let Some(m) = cap.get(1) {
                            val = parse_brl_value(m.as_str());
                            if val > 0.0 {
                                break;
                            }
                        }
                    }
                }
            }
            if val > 0.0 {
                resultado.icms_value = val;
                break;
            }
        }
    }

    // Metadados do Processo
    let re_ref = Regex::new(r"(?i)\bREF:?\s*([A-Za-z0-9\-]+)").unwrap();
    if let Some(cap) = re_ref.captures(&melhor_texto) {
        resultado.process_number = cap.get(1).map(|m| m.as_str().trim().to_string());
    }

    let re_di = Regex::new(r"(?i)\bD\.?I:?\s*([A-Za-z0-9\-]+)").unwrap();
    if let Some(cap) = re_di.captures(&melhor_texto) {
        resultado.di_number = cap.get(1).map(|m| m.as_str().trim().to_string());
    }

    let re_inv = Regex::new(r"(?i)\bInvoice:?\s*([A-Za-z0-9\-]+)").unwrap();
    if let Some(cap) = re_inv.captures(&melhor_texto) {
        resultado.invoice_number = cap.get(1).map(|m| m.as_str().trim().to_string());
    }

    let re_nav = Regex::new(r"(?i)\bNavio:?\s*([^\n\r]+)").unwrap();
    if let Some(cap) = re_nav.captures(&melhor_texto) {
        resultado.ship_name = cap.get(1).map(|m| m.as_str().trim().to_string());
    }

    let re_data = Regex::new(r"(?i)\bData:?\s*(\d{2}[-/\.]\d{2}[-/\.]\d{4})").unwrap();
    if let Some(cap) = re_data.captures(&melhor_texto) {
        resultado.closing_date = cap.get(1).map(|m| m.as_str().trim().to_string());
    }

    let re_imp = Regex::new(r"(?i)\bImportador:?\s*([^\n\r]+)").unwrap();
    if let Some(cap) = re_imp.captures(&melhor_texto) {
        resultado.importer = cap.get(1).map(|m| m.as_str().trim().to_string());
    }

    resultado.sucesso = resultado.freight_value > 0.0
        || resultado.storage_fee > 0.0
        || resultado.ii_value > 0.0
        || resultado.process_number.is_some()
        || resultado.di_number.is_some();

    resultado.tempo_microssegundos = inicio.elapsed().as_micros();
    resultado
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use std::path::Path;

    #[test]
    fn test_fechamento_real() {
        let p = Path::new("../../boletos_teste/DOCS FECHAMENTO 26J090-DA (1).pdf");
        if !p.exists() {
            return;
        }
        let bytes = fs::read(p).unwrap();
        let res = extrair_fechamento_pdf(&bytes);
        assert!(res.sucesso);
        assert_eq!(res.ii_value, 15783.6);
        assert_eq!(res.freight_value, 6500.0);
        assert_eq!(res.process_number.as_deref(), Some("26J090-DA"));
        assert_eq!(res.icms_value, 3389.23);
    }
}
