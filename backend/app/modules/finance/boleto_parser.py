from __future__ import annotations

import io
import re
import unicodedata
from datetime import date, datetime, timedelta
from decimal import Decimal
from typing import Any, Dict, List, Optional


BRAZILIAN_BANKS: Dict[str, str] = {
    "001": "Banco do Brasil",
    "033": "Santander",
    "104": "Caixa Econômica Federal",
    "237": "Bradesco",
    "341": "Itaú",
    "077": "Banco Inter",
    "260": "Nubank",
    "212": "Banco Original",
    "422": "Banco Safra",
    "756": "Sicoob",
    "748": "Sicredi",
    "336": "C6 Bank",
    "208": "BTG Pactual",
    "380": "PicPay",
    "290": "PagBank / PagSeguro",
    "323": "Mercado Pago",
    "403": "Banco Cora",
    "655": "Banco Votorantim / BV",
    "707": "Banco Daycoval",
    "041": "Banrisul",
    "004": "Banco do Nordeste",
    "070": "BRB",
    "246": "Banco ABC Brasil",
    "021": "Banestes",
    "633": "Banco Rendimento",
    "136": "Unicred",
    "085": "Ailos",
}

CONCESSIONARIA_SEGMENTS: Dict[str, str] = {
    "1": "Prefeitura / Tributos Municipais",
    "2": "Saneamento / Água e Esgoto",
    "3": "Energia Elétrica e Gás",
    "4": "Telecomunicações",
    "5": "Órgãos Governamentais / Tributos",
    "6": "Carnês e Outros",
    "7": "Multas de Trânsito",
    "9": "Outros",
}


def modulo10(bloco: str) -> int:
    """Calcula o dígito verificador Módulo 10 para um bloco de números."""
    soma = 0
    multiplicador = 2
    for char in reversed(bloco):
        mult = int(char) * multiplicador
        if mult > 9:
            mult = (mult // 10) + (mult % 10)
        soma += mult
        multiplicador = 1 if multiplicador == 2 else 2

    resto = soma % 10
    return 0 if resto == 0 else 10 - resto


def modulo11_bancario(codigo: str) -> int:
    """Calcula o dígito verificador geral do código de barras bancário (Módulo 11)."""
    soma = 0
    multiplicador = 2
    for char in reversed(codigo):
        soma += int(char) * multiplicador
        multiplicador += 1
        if multiplicador > 9:
            multiplicador = 2

    resto = soma % 11
    dv = 11 - resto
    if dv in (0, 10, 11):
        return 1
    return dv


def modulo11_concessionaria(bloco: str) -> int:
    """Calcula o dígito verificador Módulo 11 para bloco de arrecadação/concessionária."""
    soma = 0
    multiplicador = 2
    for char in reversed(bloco):
        soma += int(char) * multiplicador
        multiplicador += 1
        if multiplicador > 9:
            multiplicador = 2

    resto = soma % 11
    if resto in (0, 1):
        return 0
    if resto == 10:
        return 1
    return 11 - resto


def calcular_data_vencimento_fator(fator: int, ano_referencia: Optional[int] = None) -> Optional[date]:
    """
    Calcula a data de vencimento a partir do Fator de Vencimento FEBRABAN.
    
    Regra FEBRABAN:
    - Fator 0000: sem vencimento.
    - Ciclo 1 (07/10/1997 a 21/02/2025): Fator 1000 = 03/07/2000 até Fator 9999 = 21/02/2025.
    - Ciclo 2 (a partir de 22/02/2025): O fator reiniciou em 1000 em 22/02/2025.
      Data base de cálculo para o ciclo 2: 2025-02-22 - 1000 dias = 2022-05-29.
    """
    if fator <= 0:
        return None

    if ano_referencia is None:
        ano_referencia = datetime.now().year

    # Para anos >= 2025:
    # Ciclo 2 (novo padrão FEBRABAN em vigor desde 22/02/2025)
    base_ciclo2 = date(2022, 5, 29)
    data_ciclo2 = base_ciclo2 + timedelta(days=fator)

    # Ciclo 1 legado (base 07/10/1997)
    base_ciclo1 = date(1997, 10, 7)
    data_ciclo1 = base_ciclo1 + timedelta(days=fator)

    if ano_referencia >= 2025:
        if 2025 <= data_ciclo2.year <= 2050:
            return data_ciclo2
        return data_ciclo1
    else:
        return data_ciclo1


def formatar_linha_digitavel_bancaria(digits: str) -> str:
    """Formata 47 dígitos como: 00000.00000 00000.000000 00000.000000 0 00000000000000"""
    if len(digits) != 47:
        return digits
    return f"{digits[0:5]}.{digits[5:10]} {digits[10:15]}.{digits[15:21]} {digits[21:26]}.{digits[26:32]} {digits[32]} {digits[33:47]}"


def formatar_linha_digitavel_concessionaria(digits: str) -> str:
    """Formata 48 dígitos como: 00000000000-0 00000000000-0 00000000000-0 00000000000-0"""
    if len(digits) != 48:
        return digits
    return f"{digits[0:11]}-{digits[11]} {digits[12:23]}-{digits[23]} {digits[24:35]}-{digits[35]} {digits[36:47]}-{digits[47]}"


def decodificar_boleto_bancario(digits: str) -> Optional[Dict[str, Any]]:
    """
    Decodifica uma linha digitável de boleto bancário de 47 dígitos.
    Formato: AAABC.CCCCX DDDDD.DDDDDY EEEEE.EEEEEZ K UUUUVVVVVVVVVV
    """
    digits = re.sub(r"\D", "", digits)
    if len(digits) != 47:
        return None

    campo1 = digits[0:9]
    dv1 = int(digits[9])
    campo2 = digits[10:20]
    dv2 = int(digits[20])
    campo3 = digits[21:31]
    dv3 = int(digits[31])
    dv_geral = int(digits[32])
    fator_venc = int(digits[33:37])
    valor_cents = int(digits[37:47])

    banco_codigo = digits[0:3]
    moeda = digits[3]
    campo_livre = digits[4:9] + digits[10:20] + digits[21:31]
    fator_str = digits[33:37]
    valor_str = digits[37:47]

    codigo_barras_sem_dv = banco_codigo + moeda + fator_str + valor_str + campo_livre
    codigo_barras = banco_codigo + moeda + str(dv_geral) + fator_str + valor_str + campo_livre

    is_dv_valid = (modulo11_bancario(codigo_barras_sem_dv) == dv_geral)

    # Cálculo da data de vencimento
    data_vencimento = calcular_data_vencimento_fator(fator_venc)

    # Cálculo do valor
    valor = Decimal(valor_cents) / Decimal("100") if valor_cents > 0 else Decimal("0.00")

    banco_nome = BRAZILIAN_BANKS.get(banco_codigo, f"Banco {banco_codigo}")

    return {
        "type": "bancario",
        "barcode": digits,
        "barcode_formatted": formatar_linha_digitavel_bancaria(digits),
        "barcode_44": codigo_barras,
        "bank_code": banco_codigo,
        "bank_name": banco_nome,
        "due_date": data_vencimento.isoformat() if data_vencimento else None,
        "amount": float(valor),
        "fator_vencimento": fator_venc,
        "is_valid": is_dv_valid,
    }


def decodificar_concessionaria(digits: str) -> Optional[Dict[str, Any]]:
    """
    Decodifica uma linha digitável de concessionária/arrecadação de 48 dígitos.
    Formato: 8XXXXXXXXXX-D 8XXXXXXXXXX-D 8XXXXXXXXXX-D 8XXXXXXXXXX-D
    """
    digits = re.sub(r"\D", "", digits)
    if len(digits) != 48 or not digits.startswith("8"):
        return None

    segmento_cod = digits[1]
    segmento_nome = CONCESSIONARIA_SEGMENTS.get(segmento_cod, "Concessionária / Tributo")
    tipo_valor = digits[2]

    # Blocos
    b1, dv1 = digits[0:11], int(digits[11])
    b2, dv2 = digits[12:23], int(digits[23])
    b3, dv3 = digits[24:35], int(digits[35])
    b4, dv4 = digits[36:47], int(digits[47])

    codigo_barras_44 = b1 + b2 + b3 + b4

    valor = Decimal("0.00")
    if tipo_valor in ("6", "8"):
        valor_raw = codigo_barras_44[4:15]
        if valor_raw.isdigit():
            valor = Decimal(int(valor_raw)) / Decimal("100")

    return {
        "type": "concessionaria",
        "barcode": digits,
        "barcode_formatted": formatar_linha_digitavel_concessionaria(digits),
        "barcode_44": codigo_barras_44,
        "segment_code": segmento_cod,
        "segment_name": segmento_nome,
        "bank_code": None,
        "bank_name": segmento_nome,
        "due_date": None,
        "amount": float(valor),
        "is_valid": True,
    }


def converter_codigo_barras_44_em_linha_digitavel(barcode_44: str) -> Optional[str]:
    """Converte um código de barras de 44 posições em linha digitável de 47 dígitos."""
    barcode_44 = re.sub(r"\D", "", barcode_44)
    if len(barcode_44) != 44:
        return None

    if barcode_44.startswith("8"):
        b1 = barcode_44[0:11]
        b2 = barcode_44[11:22]
        b3 = barcode_44[22:33]
        b4 = barcode_44[33:44]
        tipo_valor = barcode_44[2]
        calc_dv = modulo10 if tipo_valor in ("6", "7") else modulo11_concessionaria
        return f"{b1}{calc_dv(b1)}{b2}{calc_dv(b2)}{b3}{calc_dv(b3)}{b4}{calc_dv(b4)}"

    banco = barcode_44[0:3]
    moeda = barcode_44[3]
    dv_geral = barcode_44[4]
    fator_valor = barcode_44[5:19]
    campo_livre = barcode_44[19:44]

    campo1 = banco + moeda + campo_livre[0:5]
    dv1 = modulo10(campo1)

    campo2 = campo_livre[5:15]
    dv2 = modulo10(campo2)

    campo3 = campo_livre[15:25]
    dv3 = modulo10(campo3)

    return f"{campo1}{dv1}{campo2}{dv2}{campo3}{dv3}{dv_geral}{fator_valor}"


def decodificar_linha_digitavel(codigo: str) -> Optional[Dict[str, Any]]:
    """Decodifica qualquer formato de boleto bancário (47 dig) ou concessionária (48 dig) ou código de barras (44 dig)."""
    digits = re.sub(r"\D", "", codigo or "")
    if len(digits) == 44:
        linha = converter_codigo_barras_44_em_linha_digitavel(digits)
        if linha:
            digits = linha

    if len(digits) == 47:
        return decodificar_boleto_bancario(digits)
    elif len(digits) == 48:
        return decodificar_concessionaria(digits)

    return None


def extrair_linhas_digitaveis_do_texto(text: str) -> List[Dict[str, Any]]:
    """Procura por linhas digitáveis em texto de PDF ou OCR."""
    resultados: List[Dict[str, Any]] = []
    seen_barcodes = set()

    # 1. Padrão formatado de boleto bancário (com pontos e espaços)
    padrao_bancario_formatado = re.compile(
        r"\b(\d{5}[.\s]?\d{5}\s+\d{5}[.\s]?\d{6}\s+\d{5}[.\s]?\d{6}\s+\d\s+\d{14})\b"
    )
    for match in padrao_bancario_formatado.finditer(text):
        raw = match.group(1)
        digits = re.sub(r"\D", "", raw)
        if len(digits) == 47 and digits not in seen_barcodes:
            parsed = decodificar_boleto_bancario(digits)
            if parsed:
                seen_barcodes.add(digits)
                resultados.append(parsed)

    # 2. Padrão formatado de concessionária (4 blocos de 11 ou 12 dígitos)
    padrao_concess_formatado = re.compile(
        r"\b(8\d{10,11}[-\s.]?\d{11,12}[-\s.]?\d{11,12}[-\s.]?\d{11,12})\b"
    )
    for match in padrao_concess_formatado.finditer(text):
        raw = match.group(1)
        digits = re.sub(r"\D", "", raw)
        if len(digits) == 48 and digits not in seen_barcodes:
            parsed = decodificar_concessionaria(digits)
            if parsed:
                seen_barcodes.add(digits)
                resultados.append(parsed)

    # 3. Padrão contínuo de números (47 ou 48 dígitos sem separadores)
    padrao_continuo = re.compile(r"\b(\d{44}|\d{47}|8\d{47})\b")
    for match in padrao_continuo.finditer(text):
        raw = match.group(1)
        digits = re.sub(r"\D", "", raw)
        if digits not in seen_barcodes:
            parsed = decodificar_linha_digitavel(digits)
            if parsed:
                seen_barcodes.add(digits)
                resultados.append(parsed)

    return resultados


def extrair_cnpj_cpf(text: str) -> List[str]:
    """Extrai CNPJs ou CPFs encontrados no texto."""
    cnpjs = re.findall(r"\b\d{2}\.\d{3}\.\d{3}/\d{4}-\d{2}\b", text)
    cpfs = re.findall(r"\b\d{3}\.\d{3}\.\d{3}-\d{2}\b", text)
    return cnpjs + cpfs


def extrair_beneficiario(text: str) -> Optional[str]:
    """Tenta extrair o nome da Razão Social / Beneficiário por heurística textual."""
    linhas = [line.strip() for line in text.splitlines() if line.strip()]
    
    keywords = [
        "BENEFICIARIO",
        "CEDENTE",
        "RAZAO SOCIAL",
        "NOME DO BENEFICIARIO",
        "FAVORECIDO",
    ]

    def _clean_str(s: str) -> str:
        norm = unicodedata.normalize("NFKD", s)
        return "".join(ch for ch in norm if not unicodedata.combining(ch)).upper()

    for i, line in enumerate(linhas):
        line_norm = _clean_str(line)
        for kw in keywords:
            if kw in line_norm:
                if ":" in line:
                    part = line.split(":", 1)[1].strip()
                    # Remove CNPJs, CPFs ou textos como " - CNPJ..."
                    part_clean = re.split(r"\s*-\s*CNPJ|\s*-\s*CPF|\s*CNPJ:|\s*CPF:", part, flags=re.IGNORECASE)[0].strip()
                    part_clean = re.sub(r"\d{2}\.\d{3}\.\d{3}/\d{4}-\d{2}.*", "", part_clean).strip()
                    if len(part_clean) > 3 and not part_clean.upper().startswith("CPF/CNPJ"):
                        return part_clean
                
                if i + 1 < len(linhas):
                    next_line = linhas[i + 1].strip()
                    next_clean = re.split(r"\s*-\s*CNPJ|\s*-\s*CPF|\s*CNPJ:|\s*CPF:", next_line, flags=re.IGNORECASE)[0].strip()
                    next_clean = re.sub(r"\d{2}\.\d{3}\.\d{3}/\d{4}-\d{2}.*", "", next_clean).strip()
                    if len(next_clean) > 3 and not any(k in _clean_str(next_clean) for k in keywords):
                        return next_clean

    return None


def extrair_dados_boleto_de_pdf(pdf_bytes: bytes) -> Optional[Dict[str, Any]]:
    """
    Lê o PDF com pypdf, extrai texto e localiza a linha digitável e metadados de pagamento.
    """
    try:
        from pypdf import PdfReader

        reader = PdfReader(io.BytesIO(pdf_bytes))
        full_text = ""
        for page in reader.pages:
            t = page.extract_text() or ""
            full_text += t + "\n"

        if not full_text.strip():
            return None

        # 1. Encontra a melhor linha digitável
        boletos = extrair_linhas_digitaveis_do_texto(full_text)
        if not boletos:
            return None

        boleto_principal = boletos[0]
        for b in boletos:
            if b.get("is_valid", False):
                boleto_principal = b
                break

        # 2. Tenta achar o beneficiário e CNPJ
        beneficiario = extrair_beneficiario(full_text)
        documentos = extrair_cnpj_cpf(full_text)

        cnpj = documentos[0] if documentos else None

        boleto_principal["beneficiary"] = beneficiario
        boleto_principal["cnpj"] = cnpj

        return boleto_principal
    except Exception:
        return None
