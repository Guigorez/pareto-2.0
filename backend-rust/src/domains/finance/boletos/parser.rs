use boleto_extractor_rust::extrair_de_pdf_bytes;

use super::BoletoData;

pub(super) fn parse_pdf(bytes: &[u8]) -> Option<BoletoData> {
    let result = extrair_de_pdf_bytes(bytes);
    if !result.sucesso {
        return None;
    }

    let barcode = result.linha_digitavel.as_deref()?;
    let digits: String = barcode.chars().filter(char::is_ascii_digit).collect();
    let formatted = format_line(&digits, result.tipo.as_deref()?);
    Some(BoletoData {
        kind: match result.tipo.as_deref()? {
            "titulo_bancario" => "bancario".to_owned(),
            "concessionaria" => "concessionaria".to_owned(),
            _ => return None,
        },
        barcode: digits,
        barcode_formatted: formatted,
        barcode_44: result.codigo_barras,
        bank_code: result.banco,
        bank_name: result.banco_nome,
        due_date: result.vencimento,
        amount: result.valor.unwrap_or(0.0),
        beneficiary: result.beneficiario.clone(),
        cnpj: result.beneficiario_cnpj,
        payer_name: result.pagador,
        payer_cnpj: result.pagador_cnpj,
        is_valid: true,
    })
}

fn format_line(digits: &str, kind: &str) -> String {
    if kind == "titulo_bancario" && digits.len() == 47 {
        return format!(
            "{}.{} {}.{} {}.{} {} {}",
            &digits[0..5],
            &digits[5..10],
            &digits[10..15],
            &digits[15..21],
            &digits[21..26],
            &digits[26..32],
            &digits[32..33],
            &digits[33..47]
        );
    }
    if kind == "concessionaria" && digits.len() == 48 {
        return format!(
            "{}-{} {}-{} {}-{} {}-{}",
            &digits[0..11],
            &digits[11..12],
            &digits[12..23],
            &digits[23..24],
            &digits[24..35],
            &digits[35..36],
            &digits[36..47],
            &digits[47..48]
        );
    }
    digits.to_owned()
}

#[cfg(test)]
mod tests {
    use super::format_line;

    #[test]
    fn formats_bank_line_without_changing_digits() {
        let digits = "00190500954014481606906809350314337370000000100";
        let formatted = format_line(digits, "titulo_bancario");
        assert_eq!(formatted.replace(['.', ' '], ""), digits);
    }
}
