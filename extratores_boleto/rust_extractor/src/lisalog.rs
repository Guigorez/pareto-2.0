//! Motor de Extração de Faturas LisaLog em Rust de Alta Performance.
//! Extração tabular precisa de serviços logísticos, classificação Fixa vs Variável e conferência em < 2ms.

use crate::common::{parse_brl_value, remove_diacritics};
use regex::Regex;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LisaLogLinhaServico {
    pub servico: String,
    pub categoria: String, // "fixed", "variable", "ignore"
    pub valor_unitario: f64,
    pub quantidade: f64,
    pub valor_total: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LisaLogResultado {
    pub sucesso: bool,
    pub tempo_microssegundos: u128,
    pub periodo_inicio: Option<String>,
    pub periodo_fim: Option<String>,
    pub total_servicos: f64,
    pub total_fixo: f64,
    pub total_variavel: f64,
    pub linhas: Vec<LisaLogLinhaServico>,
    pub erro: Option<String>,
}

impl Default for LisaLogResultado {
    fn default() -> Self {
        Self {
            sucesso: false,
            tempo_microssegundos: 0,
            periodo_inicio: None,
            periodo_fim: None,
            total_servicos: 0.0,
            total_fixo: 0.0,
            total_variavel: 0.0,
            linhas: Vec::new(),
            erro: None,
        }
    }
}

pub fn classificar_servico(nome: &str) -> &'static str {
    let upper = remove_diacritics(nome);
    const VARIABLE_KEYWORDS: &[&str] = &[
        "PICKING",
        "EXPEDICAO",
        "ETIQUETA",
        "REEMBALAGEM",
        "LOGISTICA REVERSA",
        "CANCELAMENTO",
        "IMPRESSAO",
        "PACOTE",
    ];
    const FIXED_KEYWORDS: &[&str] = &[
        "ARM POSICAO",
        "ARMAZEN",
        "PALLET",
        "PALETE",
        "SEGURO",
        "ESTOC",
    ];

    if VARIABLE_KEYWORDS.iter().any(|k| upper.contains(k)) {
        "variable"
    } else if FIXED_KEYWORDS.iter().any(|k| upper.contains(k)) {
        "fixed"
    } else {
        "ignore"
    }
}

pub fn extrair_fatura_lisalog(bytes: &[u8]) -> LisaLogResultado {
    let inicio = std::time::Instant::now();
    let mut res = LisaLogResultado::default();

    if bytes.is_empty() {
        res.erro = Some("Buffer de PDF vazio".into());
        return res;
    }

    let mut texto_pdf = String::new();
    if let Ok(t) = pdf_extract::extract_text_from_mem(bytes) {
        texto_pdf = t;
    } else if let Ok(doc) = lopdf::Document::load_mem(bytes) {
        let pages: Vec<u32> = doc.get_pages().keys().cloned().collect();
        if let Ok(t) = doc.extract_text(&pages) {
            texto_pdf = t;
        }
    }

    if texto_pdf.trim().is_empty() {
        res.erro = Some("Falha ao extrair texto do PDF".into());
        res.tempo_microssegundos = inicio.elapsed().as_micros();
        return res;
    }

    // 1. Extração do Período
    let re_periodo = Regex::new(r"(\d{2})/(\d{2})/(\d{4})\s+a\s+(\d{2})/(\d{2})/(\d{4})").unwrap();
    if let Some(cap) = re_periodo.captures(&texto_pdf) {
        let d1 = format!("{}-{}-{}", &cap[3], &cap[2], &cap[1]);
        let d2 = format!("{}-{}-{}", &cap[6], &cap[5], &cap[4]);
        res.periodo_inicio = Some(d1);
        res.periodo_fim = Some(d2);
    }

    // 2. Extração do Total Geral
    let re_total = Regex::new(r"(?i)TOTAL DOS SERVICOS[^R$]*R\$\s*([\d\.,]+)").unwrap();
    if let Some(cap) = re_total.captures(&texto_pdf) {
        if let Some(m) = cap.get(1) {
            res.total_servicos = parse_brl_value(m.as_str());
        }
    }

    // 3. Extração das Linhas de Serviço
    let re_line = Regex::new(
        r"^(?P<service>.+?)\s+(?P<unit>-?[\d\.,]+)\s+(?P<qty>-?[\d\.,]+)\s+(?P<total>-?[\d\.,]+)$",
    )
    .unwrap();
    let mut in_table = false;
    let mut linhas_parseadas = Vec::new();

    for raw_line in texto_pdf.lines() {
        let line = raw_line.trim();
        let norm = remove_diacritics(line);
        if line.is_empty() {
            continue;
        }
        if norm.contains("SERVICO") && norm.contains("VALOR DO SERVICO") {
            in_table = true;
            continue;
        }
        if !in_table {
            continue;
        }
        if norm.contains("TOTAL DOS SERVICOS") {
            break;
        }

        if let Some(cap) = re_line.captures(line) {
            let service = cap.name("service").map(|m| m.as_str().trim()).unwrap_or("");
            let norm_serv = remove_diacritics(service);
            if norm_serv == "SERVICO" || norm_serv == "VALOR DO SERVICO" {
                continue;
            }

            let unit = parse_brl_value(cap.name("unit").map(|m| m.as_str()).unwrap_or("0"));
            let qty = parse_brl_value(cap.name("qty").map(|m| m.as_str()).unwrap_or("0"));
            let total = parse_brl_value(cap.name("total").map(|m| m.as_str()).unwrap_or("0"));

            let cat = classificar_servico(service);
            linhas_parseadas.push(LisaLogLinhaServico {
                servico: service.to_string(),
                categoria: cat.to_string(),
                valor_unitario: unit,
                quantidade: qty,
                valor_total: total,
            });
        }
    }

    // Fallback: parser por tokens sequenciais (comum quando stream de PDF perde o layout de colunas)
    if linhas_parseadas.is_empty() {
        let tokens: Vec<&str> = texto_pdf
            .lines()
            .map(|l| l.trim())
            .filter(|l| !l.is_empty())
            .collect();
        let norm_tokens: Vec<String> = tokens.iter().map(|t| remove_diacritics(t)).collect();
        let mut start = 0;
        for (i, t) in norm_tokens.iter().enumerate() {
            if t == "SERVICO" {
                start = i + 1;
                break;
            }
        }
        let is_num = |val: &str| -> bool {
            let t = val.trim();
            !t.is_empty()
                && t.chars()
                    .all(|c| c.is_ascii_digit() || c == '.' || c == ',' || c == '-')
        };

        let mut i = start;
        while i < tokens.len() {
            let service = tokens[i];
            let norm_service = &norm_tokens[i];
            if norm_service.contains("TOTAL DOS SERVICOS") {
                break;
            }
            if is_num(service) {
                i += 1;
                continue;
            }

            let mut j = i + 1;
            let mut numeric = Vec::new();
            while j < tokens.len() && numeric.len() < 3 {
                if is_num(tokens[j]) {
                    numeric.push(tokens[j]);
                } else if norm_tokens[j].contains("TOTAL DOS SERVICOS") {
                    break;
                }
                j += 1;
            }

            if numeric.len() == 3 {
                let unit = parse_brl_value(numeric[0]);
                let qty = parse_brl_value(numeric[1]);
                let total = parse_brl_value(numeric[2]);
                let cat = classificar_servico(service);
                linhas_parseadas.push(LisaLogLinhaServico {
                    servico: service.to_string(),
                    categoria: cat.to_string(),
                    valor_unitario: unit,
                    quantidade: qty,
                    valor_total: total,
                });
                i = j;
                continue;
            }
            i += 1;
        }
    }

    let mut tot_fixo = 0.0;
    let mut tot_var = 0.0;
    for l in &linhas_parseadas {
        if l.categoria == "fixed" {
            tot_fixo += l.valor_total;
        } else if l.categoria == "variable" {
            tot_var += l.valor_total;
        }
    }

    res.total_fixo = tot_fixo;
    res.total_variavel = tot_var;
    if res.total_servicos == 0.0 {
        res.total_servicos = tot_fixo + tot_var;
    }
    res.sucesso = !linhas_parseadas.is_empty() || res.total_servicos > 0.0;
    res.linhas = linhas_parseadas;
    res.tempo_microssegundos = inicio.elapsed().as_micros();
    res
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_classificar_servico() {
        assert_eq!(classificar_servico("ARM POSICAO"), "fixed");
        assert_eq!(classificar_servico("Armazenagem Pallet"), "fixed");
        assert_eq!(classificar_servico("Picking de Pedidos"), "variable");
        assert_eq!(classificar_servico("Expedição Express"), "variable");
        assert_eq!(classificar_servico("Serviço Extraordinário"), "ignore");
    }
}
