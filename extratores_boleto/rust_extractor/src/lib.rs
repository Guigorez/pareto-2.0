//! Motor de Extração e Validação FEBRABAN em Rust de Alta Performance.
//! Execução em nível de CPU sem garbage collection, com throughput de sub-milissegundo por documento.

use chrono::{Datelike, Duration, NaiveDate};
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::ffi::{CStr, CString};
use std::os::raw::c_char;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BoletoResultado {
    pub sucesso: bool,
    pub tempo_microssegundos: u128,
    pub linha_digitavel: Option<String>,
    pub codigo_barras: Option<String>,
    pub banco: Option<String>,
    pub banco_nome: Option<String>,
    pub valor: Option<f64>,
    pub vencimento: Option<String>,
    pub tipo: Option<String>,
    pub beneficiario: Option<String>,
    pub beneficiario_cnpj: Option<String>,
    pub pagador: Option<String>,
    pub pagador_cnpj: Option<String>,
    pub erro: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct EntidadesBoleto {
    pub beneficiario: Option<String>,
    pub beneficiario_cnpj: Option<String>,
    pub pagador: Option<String>,
    pub pagador_cnpj: Option<String>,
}

pub fn obter_nome_banco(cod: &str) -> String {
    match cod {
        "001" => "Banco do Brasil".into(),
        "033" => "Santander".into(),
        "104" => "Caixa Econômica Federal".into(),
        "237" => "Bradesco".into(),
        "341" => "Itaú".into(),
        "077" => "Banco Inter".into(),
        "260" => "Nubank".into(),
        "212" => "Banco Original".into(),
        "422" => "Banco Safra".into(),
        "756" => "Sicoob".into(),
        "748" => "Sicredi".into(),
        "336" => "C6 Bank".into(),
        "208" => "BTG Pactual".into(),
        "380" => "PicPay".into(),
        "290" => "PagBank / PagSeguro".into(),
        "323" => "Mercado Pago".into(),
        "403" => "Banco Cora".into(),
        "655" => "Banco Votorantim / BV".into(),
        "707" => "Banco Daycoval".into(),
        "041" => "Banrisul".into(),
        "004" => "Banco do Nordeste".into(),
        "070" => "BRB".into(),
        _ => format!("Banco {}", cod),
    }
}

pub fn obter_segmento_concessionaria(cod: &str) -> String {
    match cod {
        "1" => "Prefeitura / Tributos Municipais".into(),
        "2" => "Saneamento / Água e Esgoto".into(),
        "3" => "Energia Elétrica e Gás".into(),
        "4" => "Telecomunicações".into(),
        "5" => "Órgãos Governamentais / Tributos".into(),
        "6" => "Carnês e Outros".into(),
        "7" => "Multas de Trânsito".into(),
        _ => "Concessionária / Outros".into(),
    }
}

/// Módulo 10 FEBRABAN com pesos alternados 2 e 1 (da direita para a esquerda)
pub fn modulo10(num: &str) -> u32 {
    let mut soma = 0;
    let mut mult = 2;
    for c in num.chars().rev() {
        if let Some(d) = c.to_digit(10) {
            let prod = d * mult;
            soma += if prod > 9 { (prod / 10) + (prod % 10) } else { prod };
            mult = if mult == 2 { 1 } else { 2 };
        }
    }
    let resto = soma % 10;
    if resto == 0 { 0 } else { 10 - resto }
}

/// Módulo 11 FEBRABAN para código de barras de título bancário (pesos 2 a 9)
pub fn modulo11_banco(num: &str) -> u32 {
    let mut soma = 0;
    let mut peso = 2;
    for c in num.chars().rev() {
        if let Some(d) = c.to_digit(10) {
            soma += d * peso;
            peso = if peso == 9 { 2 } else { peso + 1 };
        }
    }
    let resto = soma % 11;
    let dac = 11 - resto;
    if dac == 0 || dac == 10 || dac == 11 {
        1
    } else {
        dac
    }
}

/// Módulo 11 para concessionária / arrecadação
pub fn modulo11_concessionaria(num: &str) -> u32 {
    let mut soma = 0;
    let mut mult = 2;
    for c in num.chars().rev() {
        if let Some(d) = c.to_digit(10) {
            soma += d * mult;
            mult = if mult == 9 { 2 } else { mult + 1 };
        }
    }
    let resto = soma % 11;
    if resto == 0 || resto == 1 {
        0
    } else if resto == 10 {
        1
    } else {
        11 - resto
    }
}

/// Calcula a data a partir do fator de vencimento de 4 dígitos com tratamento pós-2025
pub fn calcular_vencimento(fator_str: &str) -> Option<String> {
    let fator: i64 = fator_str.parse().ok()?;
    if fator <= 0 {
        return None;
    }

    let base_1997 = NaiveDate::from_ymd_opt(1997, 10, 7)?;
    let base_2025 = NaiveDate::from_ymd_opt(2025, 2, 22)?;

    // Novo ciclo pós 21/02/2025 (fator 1000)
    let d1 = base_1997 + Duration::days(fator);
    let d2 = base_2025 + Duration::days(fator - 1000);

    if d2.year() >= 2025 && d2.year() <= 2045 {
        Some(d2.format("%Y-%m-%d").to_string())
    } else {
        Some(d1.format("%Y-%m-%d").to_string())
    }
}

/// Converte Linha Digitável no Código de Barras de 44 dígitos
pub fn linha_para_barcode(linha_limpa: &str) -> Option<String> {
    if linha_limpa.len() == 47 {
        let banco_moeda = &linha_limpa[0..4];
        let dv_geral = &linha_limpa[32..33];
        let fator_valor = &linha_limpa[33..47];
        let c_livre1 = &linha_limpa[4..9];
        let c_livre2 = &linha_limpa[10..20];
        let c_livre3 = &linha_limpa[21..31];

        let barcode = format!("{}{}{}{}{}{}", banco_moeda, dv_geral, fator_valor, c_livre1, c_livre2, c_livre3);
        Some(barcode)
    } else if linha_limpa.len() == 48 {
        let b1 = &linha_limpa[0..11];
        let b2 = &linha_limpa[12..23];
        let b3 = &linha_limpa[24..35];
        let b4 = &linha_limpa[36..47];
        Some(format!("{}{}{}{}", b1, b2, b3, b4))
    } else {
        None
    }
}

/// Converte código de barras de 44 posições em linha digitável formatada
pub fn barcode_para_linha(barcode: &str) -> Option<String> {
    let limpa: String = barcode.chars().filter(|c| c.is_ascii_digit()).collect();
    if limpa.len() != 44 {
        return None;
    }

    if limpa.starts_with('8') {
        let b1 = &limpa[0..11];
        let b2 = &limpa[11..22];
        let b3 = &limpa[22..33];
        let b4 = &limpa[33..44];
        let tipo_valor = limpa.chars().nth(2)?;
        let calc_dv = if tipo_valor == '6' || tipo_valor == '7' { modulo10 } else { modulo11_concessionaria };
        Some(format!("{}{}{}{}{}{}{}{}", b1, calc_dv(b1), b2, calc_dv(b2), b3, calc_dv(b3), b4, calc_dv(b4)))
    } else {
        let banco = &limpa[0..3];
        let moeda = &limpa[3..4];
        let dv_geral = &limpa[4..5];
        let fator_valor = &limpa[5..19];
        let c_livre = &limpa[19..44];

        let campo1 = format!("{}{}{}", banco, moeda, &c_livre[0..5]);
        let dv1 = modulo10(&campo1);

        let campo2 = &c_livre[5..15];
        let dv2 = modulo10(campo2);

        let campo3 = &c_livre[15..25];
        let dv3 = modulo10(campo3);

        Some(format!("{}{}{}{}{}{}{}{}", campo1, dv1, campo2, dv2, campo3, dv3, dv_geral, fator_valor))
    }
}

pub fn is_address(s: &str) -> bool {
    if s.len() < 4 {
        return false;
    }
    let upper = s.to_uppercase();

    // 1. Presença explícita de CEP
    let re_cep = Regex::new(r"\b\d{2}\.?\d{3}[-\s]?\d{3}\b|\b\d{5}[-\s]\d{3}\b").unwrap();
    if re_cep.is_match(s) {
        return true;
    }

    // 2. Inicia com logradouro
    let re_logr = Regex::new(r"^\s*(RUA|R\.|AVENIDA|AV\.?|ALAMEDA|AL\.|RODOVIA|ROD\.?|TRAVESSA|TV\.?|PRACA|PCA\.|ESTRADA|EST\.|LARGO|QUADRA|QD\.|LOTE|LT\.|CONJUNTO|CJ\.|SETOR|ST\.)\b").unwrap();
    if re_logr.is_match(&upper) {
        return true;
    }

    // 3. Termos combinados
    let re_street = Regex::new(r"\b(RUA|AVENIDA|AV|RODOVIA|ROD|TRAVESSA|ESTRADA|ALAMEDA|PRACA|LARGO)\b").unwrap();
    let re_uf = Regex::new(r"[-/,]\s*(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)\b").unwrap();
    let re_num = Regex::new(r",\s*\d+|\bN[ºO°]?\s*\d+").unwrap();
    let re_words = Regex::new(r"\b(ANDAR|SALA|CJ|CONJUNTO|BLOCO|LOTE|QUADRA|BAIRRO|CENTRO|CEP|KM|DISTRITO|ZONA)\b").unwrap();

    let has_street = re_street.is_match(&upper);
    let has_uf = re_uf.is_match(&upper);
    let has_num = re_num.is_match(&upper);
    let word_count = re_words.find_iter(&upper).count();

    if has_street && (has_num || has_uf || word_count > 0) {
        return true;
    }
    if word_count >= 2 && (has_num || has_uf) {
        return true;
    }
    if has_uf && (has_num || word_count >= 1) {
        return true;
    }

    false
}

pub fn remove_diacritics(s: &str) -> String {
    s.chars().map(|c| match c {
        'á' | 'à' | 'ã' | 'â' | 'ä' | 'Á' | 'À' | 'Ã' | 'Â' | 'Ä' => 'A',
        'é' | 'è' | 'ê' | 'ë' | 'É' | 'È' | 'Ê' | 'Ë' => 'E',
        'í' | 'ì' | 'î' | 'ï' | 'Í' | 'Ì' | 'Î' | 'Ï' => 'I',
        'ó' | 'ò' | 'õ' | 'ô' | 'ö' | 'Ó' | 'Ò' | 'Õ' | 'Ô' | 'Ö' => 'O',
        'ú' | 'ù' | 'û' | 'ü' | 'Ú' | 'Ù' | 'Û' | 'Ü' => 'U',
        'ç' | 'Ç' => 'C',
        _ => c.to_ascii_uppercase(),
    }).collect()
}

pub fn is_label(s: &str) -> bool {
    let norm = remove_diacritics(s);
    let trimmed = norm.trim();
    if trimmed.is_empty() {
        return true;
    }
    let norm_spaces = trimmed.replace(['-', '/'], " ");
    const LABELS: &[&str] = &[
        "AGENCIA", "CODIGO DO BENEFICIARIO", "NOSSO NUMERO", "NUMERO DO DOCUMENTO",
        "DATA DO DOCUMENTO", "ESPECIE DOC", "ACEITE", "DATA DO PROCESSAMENTO",
        "DATA PROCESSAMENTO", "USO DO BANCO", "CARTEIRA", "ESPECIE", "QUANTIDADE",
        "VALOR DO DOCUMENTO", "LOCAL DE PAGAMENTO", "VENCIMENTO", "VALOR COBRADO",
        "DESCONTO", "MORA", "MULTA", "OUTROS ACRESCIMOS", "OUTRAS DEDUCOES",
        "INSTRUCOES", "PAGADOR", "SACADO", "SACADOR", "AUTENTICACAO",
        "FICHA DE COMPENSACAO", "RECIBO DO PAGADOR", "RECIDO DO PAGADOR",
        "DEMONSTRATIVO DE FATURA", "FATURADOS NA REFERENCIA", "SUBTOTAL", "TOTAL",
        "COBRANCA BANCARIA", "COMPROVANTE", "PAGAVEL", "ENDERECO", "TELEFONE",
        "CNPJ/CPF", "CPF/CNPJ", "BENEFICIARIO FINAL", "NOME DO BENEFICIARIO",
        "NOME DO CEDENTE", "NOME DO PAGADOR", "NOME DO SACADO"
    ];
    LABELS.iter().any(|lbl| {
        trimmed.starts_with(lbl) || trimmed == *lbl || norm_spaces.starts_with(lbl) || norm_spaces == *lbl
    })
}

pub fn extract_cnpj_cpf_from_str(s: &str) -> Option<String> {
    let re_cnpj = Regex::new(r"\b(\d{2}\.\d{3}\.\d{3}/\d{4}-\d{2})\b").unwrap();
    if let Some(m) = re_cnpj.find(s) {
        return Some(m.as_str().to_string());
    }
    let re_cpf = Regex::new(r"\b(\d{3}\.\d{3}\.\d{3}-\d{2})\b").unwrap();
    if let Some(m) = re_cpf.find(s) {
        return Some(m.as_str().to_string());
    }
    None
}

pub fn clean_company_name(name: &str) -> Option<String> {
    let trimmed = name.trim();
    if trimmed.len() < 3 {
        return None;
    }
    let re_date = Regex::new(r"^\d{1,2}[/\-.]\d{1,2}[/\-.]\d{2,4}$").unwrap();
    if re_date.is_match(trimmed) {
        return None;
    }
    let re_only_digits = Regex::new(r"^[\d\s.,\-/()]+$").unwrap();
    if re_only_digits.is_match(trimmed) {
        return None;
    }

    let re_strip = Regex::new(r"(?i)\s*-\s*CNPJ.*|\s*-\s*CPF.*|\s*CNPJ/CPF:?.*|\s*CNPJ:?.*|\s*CPF:?.*|\b\d{2}\.\d{3}\.\d{3}/\d{4}-\d{2}.*|\b\d{3}\.\d{3}\.\d{3}-\d{2}.*").unwrap();
    let cleaned = re_strip.replace(trimmed, "").trim().to_string();
    let trimmed_punct = cleaned.trim_matches(|c: char| c.is_ascii_punctuation() || c.is_whitespace()).to_string();

    if trimmed_punct.len() < 3 || is_address(&trimmed_punct) || is_label(&trimmed_punct) {
        return None;
    }
    Some(trimmed_punct)
}

/// Extrai entidades (Beneficiário, Pagador e CNPJs) a partir do texto do boleto
pub fn extrair_entidades(text: &str) -> EntidadesBoleto {
    let linhas: Vec<&str> = text.lines().map(|l| l.trim()).filter(|l| !l.is_empty()).collect();
    let mut entidades = EntidadesBoleto::default();

    let re_beneficiario_kw = Regex::new(r"(?i)^(BENEFICI[AÁ]RIO(\s+FINAL)?|CEDENTE|RAZ[AÃ]O\s+SOCIAL|FAVORECIDO|NOME\s+DO\s+BENEFICI[AÁ]RIO|NOME\s+DO\s+CEDENTE)\b").unwrap();
    let re_pagador_kw = Regex::new(r"(?i)^(PAGADOR|SACADO|NOME\s+DO\s+PAGADOR|NOME\s+DO\s+SACADO|CLIENTE)\b").unwrap();
    let re_split_cols = Regex::new(r"\s{2,}").unwrap();

    // 1. Pagador
    for (i, line) in linhas.iter().enumerate() {
        let cols: Vec<&str> = re_split_cols.split(line).map(|c| c.trim()).filter(|c| !c.is_empty()).collect();
        for (col_idx, col) in cols.iter().enumerate() {
            if let Some(m) = re_pagador_kw.find(col) {
                let after_kw = col[m.end()..].trim().trim_matches(|c: char| c == ':' || c == '-' || c == '/').trim();
                if !after_kw.is_empty() {
                    if let Some(name) = clean_company_name(after_kw) {
                        entidades.pagador = Some(name);
                        entidades.pagador_cnpj = extract_cnpj_cpf_from_str(after_kw);
                        break;
                    }
                }
                if col_idx + 1 < cols.len() {
                    let next_col = cols[col_idx + 1];
                    if let Some(name) = clean_company_name(next_col) {
                        entidades.pagador = Some(name);
                        entidades.pagador_cnpj = extract_cnpj_cpf_from_str(next_col);
                        break;
                    }
                }
                for next_idx in (i + 1)..std::cmp::min(i + 4, linhas.len()) {
                    let next_l = linhas[next_idx];
                    let cand_cols: Vec<&str> = re_split_cols.split(next_l).collect();
                    let cand = cand_cols.first().unwrap_or(&"").trim();
                    if let Some(name) = clean_company_name(cand) {
                        entidades.pagador = Some(name);
                        entidades.pagador_cnpj = extract_cnpj_cpf_from_str(cand);
                        break;
                    }
                }
                if entidades.pagador.is_some() {
                    break;
                }
            }
        }
        if entidades.pagador.is_some() {
            break;
        }
    }

    // 2. Beneficiário
    for (i, line) in linhas.iter().enumerate() {
        let cols: Vec<&str> = re_split_cols.split(line).map(|c| c.trim()).filter(|c| !c.is_empty()).collect();
        for (col_idx, col) in cols.iter().enumerate() {
            if let Some(m) = re_beneficiario_kw.find(col) {
                let after_kw = col[m.end()..].trim().trim_matches(|c: char| c == ':' || c == '-' || c == '/').trim();
                if !after_kw.is_empty() {
                    if let Some(name) = clean_company_name(after_kw) {
                        entidades.beneficiario = Some(name);
                        entidades.beneficiario_cnpj = extract_cnpj_cpf_from_str(after_kw);
                        break;
                    }
                }
                if col_idx + 1 < cols.len() {
                    let next_col = cols[col_idx + 1];
                    if let Some(name) = clean_company_name(next_col) {
                        entidades.beneficiario = Some(name);
                        entidades.beneficiario_cnpj = extract_cnpj_cpf_from_str(next_col);
                        break;
                    }
                }
                for next_idx in (i + 1)..std::cmp::min(i + 4, linhas.len()) {
                    let next_l = linhas[next_idx];
                    let cand_cols: Vec<&str> = re_split_cols.split(next_l).collect();
                    let cand = cand_cols.first().unwrap_or(&"").trim();
                    if let Some(name) = clean_company_name(cand) {
                        entidades.beneficiario = Some(name);
                        entidades.beneficiario_cnpj = extract_cnpj_cpf_from_str(cand);
                        break;
                    }
                }
                if entidades.beneficiario.is_some() {
                    break;
                }
            }
        }
        if entidades.beneficiario.is_some() {
            break;
        }
    }

    // 3. Fallback Recibo do Pagador
    if entidades.beneficiario.is_none() {
        for (i, line) in linhas.iter().enumerate() {
            let upper = line.to_uppercase();
            if upper.contains("RECIBO DO PAGADOR") || upper.contains("RECIDO DO PAGADOR") {
                for next_idx in (i + 1)..std::cmp::min(i + 4, linhas.len()) {
                    let cand = linhas[next_idx];
                    if let Some(name) = clean_company_name(cand) {
                        if Some(&name) != entidades.pagador.as_ref() {
                            entidades.beneficiario = Some(name);
                            entidades.beneficiario_cnpj = extract_cnpj_cpf_from_str(cand);
                            break;
                        }
                    }
                }
            }
            if entidades.beneficiario.is_some() {
                break;
            }
        }
    }

    // Fallback CNPJs
    if entidades.beneficiario.is_some() && entidades.beneficiario_cnpj.is_none() {
        let re_all_cnpj = Regex::new(r"\b\d{2}\.\d{3}\.\d{3}/\d{4}-\d{2}\b").unwrap();
        for m in re_all_cnpj.find_iter(text) {
            let s = m.as_str().to_string();
            if Some(&s) != entidades.pagador_cnpj.as_ref() {
                entidades.beneficiario_cnpj = Some(s);
                break;
            }
        }
    }

    entidades
}

/// Validação completa e decomposição da linha digitável
pub fn validar_linha(linha_str: &str) -> BoletoResultado {
    let mut limpa: String = linha_str.chars().filter(|c| c.is_ascii_digit()).collect();

    // Tratamento para linha com código de banco colado no final (ex: Santander com 48/49 dígitos)
    if limpa.len() > 47 && !limpa.starts_with('8') {
        let c1 = &limpa[0..9];
        let dv1: u32 = limpa[9..10].parse().unwrap_or(99);
        if modulo10(c1) == dv1 {
            limpa = limpa[0..47].to_string();
        }
    }

    let mut res = BoletoResultado {
        sucesso: false,
        tempo_microssegundos: 0,
        linha_digitavel: Some(linha_str.to_string()),
        codigo_barras: None,
        banco: None,
        banco_nome: None,
        valor: None,
        vencimento: None,
        tipo: None,
        beneficiario: None,
        beneficiario_cnpj: None,
        pagador: None,
        pagador_cnpj: None,
        erro: None,
    };

    if limpa.len() == 47 {
        res.tipo = Some("titulo_bancario".to_string());
        let banco_cod = &limpa[0..3];
        res.banco = Some(banco_cod.to_string());
        res.banco_nome = Some(obter_nome_banco(banco_cod));

        // Valida DVs dos 3 blocos
        let c1 = &limpa[0..9];
        let dv1: u32 = limpa[9..10].parse().unwrap_or(99);
        if modulo10(c1) != dv1 {
            res.erro = Some("DV Bloco 1 inválido".into());
            return res;
        }

        let c2 = &limpa[10..20];
        let dv2: u32 = limpa[20..21].parse().unwrap_or(99);
        if modulo10(c2) != dv2 {
            res.erro = Some("DV Bloco 2 inválido".into());
            return res;
        }

        let c3 = &limpa[21..31];
        let dv3: u32 = limpa[31..32].parse().unwrap_or(99);
        if modulo10(c3) != dv3 {
            res.erro = Some("DV Bloco 3 inválido".into());
            return res;
        }

        if let Some(barcode) = linha_para_barcode(&limpa) {
            let fator = &barcode[5..9];
            let valor_str = &barcode[9..19];
            res.vencimento = calcular_vencimento(fator);
            if let Ok(centavos) = valor_str.parse::<f64>() {
                res.valor = Some(centavos / 100.0);
            }
            res.codigo_barras = Some(barcode);
            res.sucesso = true;
        }
    } else if limpa.len() == 48 && limpa.starts_with('8') {
        res.tipo = Some("concessionaria".to_string());
        let seg_cod = &limpa[1..2];
        let seg_nome = obter_segmento_concessionaria(seg_cod);
        res.banco_nome = Some(seg_nome);

        let tipo_valor = limpa.chars().nth(2).unwrap_or('6');
        let calc_dv = if tipo_valor == '6' || tipo_valor == '7' { modulo10 } else { modulo11_concessionaria };

        let b1 = &limpa[0..11];
        let dv1: u32 = limpa[11..12].parse().unwrap_or(99);
        let b2 = &limpa[12..23];
        let dv2: u32 = limpa[23..24].parse().unwrap_or(99);
        let b3 = &limpa[24..35];
        let dv3: u32 = limpa[35..36].parse().unwrap_or(99);
        let b4 = &limpa[36..47];
        let dv4: u32 = limpa[47..48].parse().unwrap_or(99);

        if calc_dv(b1) != dv1 || calc_dv(b2) != dv2 || calc_dv(b3) != dv3 || calc_dv(b4) != dv4 {
            res.erro = Some("DVs de Concessionária inválidos".into());
            return res;
        }

        if let Some(barcode) = linha_para_barcode(&limpa) {
            if tipo_valor == '6' || tipo_valor == '8' {
                let valor_raw = &barcode[4..15];
                if let Ok(centavos) = valor_raw.parse::<f64>() {
                    res.valor = Some(centavos / 100.0);
                }
            }
            res.codigo_barras = Some(barcode);
            res.sucesso = true;
        }
    } else {
        res.erro = Some(format!("Comprimento inválido: {} dígitos", limpa.len()));
    }

    res
}

/// Extração ultrarrápida de boletos a partir do buffer binário do PDF
pub fn extrair_de_pdf_bytes(bytes: &[u8]) -> BoletoResultado {
    let inicio = std::time::Instant::now();

    // Regex para linha bancária formatada ou flexível
    let re_bancario = Regex::new(
        r"(\d{5}[\.\s]?\d{5}\s*[\.\s]?\s*\d{5}[\.\s]?\d{6}\s*[\.\s]?\s*\d{5}[\.\s]?\d{6}\s*[\.\s]?\s*\d\s*[\.\s]?\s*\d{14})"
    ).unwrap();

    let re_concess = Regex::new(
        r"(8\d{10,11}[-\s\.]?\d{11,12}[-\s\.]?\d{11,12}[-\s\.]?\d{11,12})"
    ).unwrap();

    let re_continuo = Regex::new(
        r"\b(\d{44}|\d{47}|8\d{47})\b"
    ).unwrap();

    // 1. Extração estruturada via pdf-extract (suporte a Identity-H / ToUnicode CMaps)
    if let Ok(texto_pdf) = pdf_extract::extract_text_from_mem(bytes) {
        let entidades = extrair_entidades(&texto_pdf);

        for re in [&re_bancario, &re_concess, &re_continuo] {
            for cap in re.captures_iter(&texto_pdf) {
                if let Some(m) = cap.get(1) {
                    let mut res = validar_linha(m.as_str());
                    if !res.sucesso && m.as_str().len() == 44 {
                        if let Some(linha) = barcode_para_linha(m.as_str()) {
                            res = validar_linha(&linha);
                        }
                    }
                    if res.sucesso {
                        res.beneficiario = entidades.beneficiario.clone();
                        res.beneficiario_cnpj = entidades.beneficiario_cnpj.clone();
                        res.pagador = entidades.pagador.clone();
                        res.pagador_cnpj = entidades.pagador_cnpj.clone();
                        res.tempo_microssegundos = inicio.elapsed().as_micros();
                        return res;
                    }
                }
            }
        }
    }

    // 2. Extração via lopdf
    if let Ok(doc) = lopdf::Document::load_mem(bytes) {
        let pages: Vec<u32> = doc.get_pages().keys().cloned().collect();
        if let Ok(texto_pdf) = doc.extract_text(&pages) {
            let entidades = extrair_entidades(&texto_pdf);
            for re in [&re_bancario, &re_concess, &re_continuo] {
                for cap in re.captures_iter(&texto_pdf) {
                    if let Some(m) = cap.get(1) {
                        let mut res = validar_linha(m.as_str());
                        if res.sucesso {
                            res.beneficiario = entidades.beneficiario.clone();
                            res.beneficiario_cnpj = entidades.beneficiario_cnpj.clone();
                            res.pagador = entidades.pagador.clone();
                            res.pagador_cnpj = entidades.pagador_cnpj.clone();
                            res.tempo_microssegundos = inicio.elapsed().as_micros();
                            return res;
                        }
                    }
                }
            }
        }
    }

    // 3. Fallback em texto bruto/lossy
    let texto_lossy = String::from_utf8_lossy(bytes);
    for re in [&re_bancario, &re_concess, &re_continuo] {
        for cap in re.captures_iter(&texto_lossy) {
            if let Some(m) = cap.get(1) {
                let mut res = validar_linha(m.as_str());
                if res.sucesso {
                    res.tempo_microssegundos = inicio.elapsed().as_micros();
                    return res;
                }
            }
        }
    }

    let mut res = BoletoResultado {
        sucesso: false,
        tempo_microssegundos: inicio.elapsed().as_micros(),
        linha_digitavel: None,
        codigo_barras: None,
        banco: None,
        banco_nome: None,
        valor: None,
        vencimento: None,
        tipo: None,
        beneficiario: None,
        beneficiario_cnpj: None,
        pagador: None,
        pagador_cnpj: None,
        erro: Some("Nenhuma linha digitável encontrada no stream vetorial".into()),
    };
    res.tempo_microssegundos = inicio.elapsed().as_micros();
    res
}

// ============================================================================
// C-ABI EXPORTS PARA PYTHON CTYPES (SUB-MILISSEGUNDO, ZERO GC)
// ============================================================================

#[no_mangle]
pub extern "C" fn rust_extrair_de_pdf_bytes(data: *const u8, len: usize) -> *mut c_char {
    if data.is_null() || len == 0 {
        return std::ptr::null_mut();
    }
    let slice = unsafe { std::slice::from_raw_parts(data, len) };
    let res = extrair_de_pdf_bytes(slice);
    let json_str = serde_json::to_string(&res).unwrap_or_else(|_| "{}".to_string());
    CString::new(json_str).map(|c| c.into_raw()).unwrap_or(std::ptr::null_mut())
}

#[no_mangle]
pub extern "C" fn rust_validar_linha(linha_ptr: *const c_char) -> *mut c_char {
    if linha_ptr.is_null() {
        return std::ptr::null_mut();
    }
    let c_str = unsafe { CStr::from_ptr(linha_ptr) };
    let s = c_str.to_string_lossy();
    let res = validar_linha(&s);
    let json_str = serde_json::to_string(&res).unwrap_or_else(|_| "{}".to_string());
    CString::new(json_str).map(|c| c.into_raw()).unwrap_or(std::ptr::null_mut())
}

#[no_mangle]
pub extern "C" fn rust_extrair_entidades(texto_ptr: *const c_char) -> *mut c_char {
    if texto_ptr.is_null() {
        return std::ptr::null_mut();
    }
    let c_str = unsafe { CStr::from_ptr(texto_ptr) };
    let s = c_str.to_string_lossy();
    let res = extrair_entidades(&s);
    let json_str = serde_json::to_string(&res).unwrap_or_else(|_| "{}".to_string());
    CString::new(json_str).map(|c| c.into_raw()).unwrap_or(std::ptr::null_mut())
}

#[no_mangle]
pub extern "C" fn rust_free_string(s: *mut c_char) {
    if !s.is_null() {
        unsafe {
            let _ = CString::from_raw(s);
        }
    }
}
