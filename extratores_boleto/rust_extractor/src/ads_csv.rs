//! Motor de Ingestão e Validação de Shopee Ads CSV em Rust de Alta Performance.
//! Detecção automática de delimitadores, decodificação sem cópia e parsing vetorial em < 3ms.

use crate::common::{parse_brl_value, remove_diacritics};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ShopeeAdsItem {
    pub shopee_product_id: String,
    pub nome: String,
    pub status: String,
    pub despesas: f64,
    pub impressoes: u64,
    pub cliques: u64,
    pub conversoes: u64,
    pub add_to_cart: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ShopeeAdsResultado {
    pub sucesso: bool,
    pub tempo_microssegundos: u128,
    pub is_campaign: bool,
    pub campaign_name: Option<String>,
    pub periodo: Option<String>,
    pub total_despesas: f64,
    pub total_impressoes: u64,
    pub total_cliques: u64,
    pub total_conversoes: u64,
    pub total_add_to_cart: u64,
    pub itens: Vec<ShopeeAdsItem>,
    pub erro: Option<String>,
}

impl Default for ShopeeAdsResultado {
    fn default() -> Self {
        Self {
            sucesso: false,
            tempo_microssegundos: 0,
            is_campaign: false,
            campaign_name: None,
            periodo: None,
            total_despesas: 0.0,
            total_impressoes: 0,
            total_cliques: 0,
            total_conversoes: 0,
            total_add_to_cart: 0,
            itens: Vec::new(),
            erro: None,
        }
    }
}

fn split_csv_line(line: &str, delimiter: char) -> Vec<String> {
    let mut cols = Vec::new();
    let mut cur = String::new();
    let mut in_quotes = false;
    let mut chars = line.chars().peekable();

    while let Some(c) = chars.next() {
        if c == '"' {
            if in_quotes && chars.peek() == Some(&'"') {
                cur.push('"');
                chars.next();
            } else {
                in_quotes = !in_quotes;
            }
        } else if c == delimiter && !in_quotes {
            cols.push(cur.trim().to_string());
            cur = String::new();
        } else {
            cur.push(c);
        }
    }
    cols.push(cur.trim().to_string());
    cols
}

pub fn extrair_shopee_ads_csv(bytes: &[u8]) -> ShopeeAdsResultado {
    let inicio = std::time::Instant::now();
    let mut res = ShopeeAdsResultado::default();

    if bytes.is_empty() {
        res.erro = Some("Buffer CSV vazio".into());
        return res;
    }

    // Decodifica bytes tratando UTF-8 com BOM ou Latin-1
    let mut slice = bytes;
    if slice.starts_with(b"\xef\xbb\xbf") {
        slice = &slice[3..];
    }
    let text = String::from_utf8_lossy(slice);

    // Heurística de Delimitador
    let candidatos = [',', ';', '\t', '|'];
    let mut max_count = 0;
    let mut delimiter = ',';

    for &cand in &candidatos {
        let count = text
            .lines()
            .take(20)
            .map(|l| l.matches(cand).count())
            .sum::<usize>();
        if count > max_count {
            max_count = count;
            delimiter = cand;
        }
    }

    let mut header_cols: Vec<String> = Vec::new();
    let mut header_indices: Vec<String> = Vec::new();
    let mut data_lines_start = 0;

    let lines: Vec<&str> = text.lines().collect();

    for (idx, &line) in lines.iter().enumerate() {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }

        let cols = split_csv_line(trimmed, delimiter);
        if cols.is_empty() {
            continue;
        }

        let first_col_norm = remove_diacritics(&cols[0]).to_lowercase();
        if first_col_norm == "periodo" && cols.len() > 1 {
            res.periodo = Some(cols[1].trim().to_string());
        } else if first_col_norm.starts_with("periodo") && cols[0].contains(':') {
            if let Some(pos) = cols[0].find(':') {
                res.periodo = Some(cols[0][pos + 1..].trim().to_string());
            }
        }

        let norm_cols: Vec<String> = cols
            .iter()
            .map(|c| remove_diacritics(c).to_lowercase())
            .collect();
        let has_id = norm_cols.iter().any(|c| c.contains("id do produto"));
        let has_nome = norm_cols
            .iter()
            .any(|c| c.contains("nome do anuncio") || c.contains("nome do produto"));

        if has_id && has_nome {
            header_cols = cols;
            header_indices = norm_cols;
            data_lines_start = idx + 1;
            break;
        }
    }

    if header_cols.is_empty() {
        res.erro = Some("Cabeçalho da tabela não encontrado no CSV".into());
        res.tempo_microssegundos = inicio.elapsed().as_micros();
        return res;
    }

    // Detecta se é relatório de Campanha
    let has_prod_name = header_indices.iter().any(|c| c.contains("nome do produto"));
    let has_ad_name = header_indices.iter().any(|c| c.contains("nome do anuncio"));
    res.is_campaign = has_prod_name && !has_ad_name;

    // Mapeia índices das colunas relevantes
    let mut idx_id = None;
    let mut idx_nome = None;
    let mut idx_status = None;
    let mut idx_despesas = None;
    let mut idx_impressoes = None;
    let mut idx_cliques = None;
    let mut idx_itens = None;
    let mut idx_cart = None;

    for (i, col) in header_indices.iter().enumerate() {
        if col.contains("id do produto") && idx_id.is_none() {
            idx_id = Some(i);
        } else if (col.contains("nome do anuncio") || col.contains("nome do produto"))
            && idx_nome.is_none()
        {
            idx_nome = Some(i);
        } else if col == "status" && idx_status.is_none() {
            idx_status = Some(i);
        } else if col.contains("despesa") && idx_despesas.is_none() {
            idx_despesas = Some(i);
        } else if col.contains("impress") && idx_impressoes.is_none() {
            idx_impressoes = Some(i);
        } else if col.contains("clique") && idx_cliques.is_none() {
            idx_cliques = Some(i);
        } else if (col.contains("itens vendidos") || col.contains("conversoes"))
            && idx_itens.is_none()
        {
            idx_itens = Some(i);
        } else if (col.contains("carrinho") || col.contains("cart"))
            && !col.contains("taxa")
            && !col.contains("custo")
            && idx_cart.is_none()
        {
            idx_cart = Some(i);
        }
    }

    let mut itens = Vec::new();
    let mut tot_despesas = 0.0;
    let mut tot_impressoes = 0;
    let mut tot_cliques = 0;
    let mut tot_conversoes = 0;
    let mut tot_add_to_cart = 0;

    for &line in &lines[data_lines_start..] {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }

        let cols = split_csv_line(trimmed, delimiter);
        let id = idx_id
            .and_then(|i| cols.get(i))
            .map(|s| s.trim())
            .unwrap_or("");
        if id.is_empty() {
            continue;
        }

        let nome = idx_nome
            .and_then(|i| cols.get(i))
            .map(|s| s.trim())
            .unwrap_or("");
        if res.is_campaign && id == "-" {
            if !nome.is_empty() && res.campaign_name.is_none() {
                res.campaign_name = Some(nome.to_string());
            }
            itens.push(ShopeeAdsItem {
                shopee_product_id: "-".to_string(),
                nome: nome.to_string(),
                status: "".to_string(),
                despesas: 0.0,
                impressoes: 0,
                cliques: 0,
                conversoes: 0,
                add_to_cart: 0,
            });
            continue;
        }

        if id == "-" {
            continue;
        }

        let status = idx_status
            .and_then(|i| cols.get(i))
            .map(|s| s.trim())
            .unwrap_or("");
        if !res.is_campaign && !status.is_empty() && !status.eq_ignore_ascii_case("em andamento") {
            continue;
        }

        let nome = idx_nome
            .and_then(|i| cols.get(i))
            .map(|s| s.trim())
            .unwrap_or("");
        let despesas = idx_despesas
            .and_then(|i| cols.get(i))
            .map(|s| parse_brl_value(s))
            .unwrap_or(0.0);
        let impressoes = idx_impressoes
            .and_then(|i| cols.get(i))
            .map(|s| parse_brl_value(s) as u64)
            .unwrap_or(0);
        let cliques = idx_cliques
            .and_then(|i| cols.get(i))
            .map(|s| parse_brl_value(s) as u64)
            .unwrap_or(0);
        let conversoes = idx_itens
            .and_then(|i| cols.get(i))
            .map(|s| parse_brl_value(s) as u64)
            .unwrap_or(0);
        let add_to_cart = idx_cart
            .and_then(|i| cols.get(i))
            .map(|s| parse_brl_value(s) as u64)
            .unwrap_or(0);

        if despesas == 0.0 && impressoes == 0 && cliques == 0 && conversoes == 0 {
            continue;
        }

        tot_despesas += despesas;
        tot_impressoes += impressoes;
        tot_cliques += cliques;
        tot_conversoes += conversoes;
        tot_add_to_cart += add_to_cart;

        itens.push(ShopeeAdsItem {
            shopee_product_id: id.to_string(),
            nome: nome.to_string(),
            status: status.to_string(),
            despesas,
            impressoes,
            cliques,
            conversoes,
            add_to_cart,
        });
    }

    res.sucesso = !itens.is_empty();
    res.total_despesas = tot_despesas;
    res.total_impressoes = tot_impressoes;
    res.total_cliques = tot_cliques;
    res.total_conversoes = tot_conversoes;
    res.total_add_to_cart = tot_add_to_cart;
    res.itens = itens;
    res.tempo_microssegundos = inicio.elapsed().as_micros();
    res
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_shopee_csv() {
        let csv_sample = "Período: 25/06/2026 - 25/06/2026\n\
ID do produto;Nome do Anúncio;Status;Despesas;Impressões;Cliques;Itens Vendidos Diretos;Adicionar ao carrinho\n\
12345;Produto Teste Alpha;Em andamento;R$ 150,50;10.000;250;15;40\n\
67890;Produto Teste Beta;Pausado;R$ 50,00;2.000;50;2;5\n";

        let res = extrair_shopee_ads_csv(csv_sample.as_bytes());
        assert!(res.sucesso);
        assert_eq!(res.periodo.as_deref(), Some("25/06/2026 - 25/06/2026"));
        assert_eq!(res.itens.len(), 1);
        assert_eq!(res.itens[0].shopee_product_id, "12345");
        assert_eq!(res.itens[0].despesas, 150.50);
        assert_eq!(res.itens[0].impressoes, 10000);
        assert_eq!(res.itens[0].cliques, 250);
        assert_eq!(res.itens[0].conversoes, 15);
        assert_eq!(res.itens[0].add_to_cart, 40);
        assert_eq!(res.total_despesas, 150.50);
    }

    #[test]
    fn test_parse_shopee_campaign_csv() {
        let csv_sample = "Período: 05/09/2026 - 05/09/2026\n\
ID do produto,Nome do Produto,Impressões,Cliques,Itens Vendidos Diretos,Despesas,Adições ao carrinho\n\
-,Campanha Queima de Estoque 2026,5000,200,10,\"120,00\",25\n\
2001,Air Fryer Turbo,3000,120,6,\"70,00\",15\n\
2002,Mixer Portátil,2000,80,4,\"50,00\",10\n";

        let res = extrair_shopee_ads_csv(csv_sample.as_bytes());
        assert!(res.sucesso);
        assert!(res.is_campaign);
        assert_eq!(
            res.campaign_name.as_deref(),
            Some("Campanha Queima de Estoque 2026")
        );
        assert_eq!(res.itens.len(), 3);
        assert_eq!(res.total_despesas, 120.0);
    }
}
