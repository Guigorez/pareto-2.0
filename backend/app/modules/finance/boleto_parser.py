from __future__ import annotations

import ctypes
import io
import json
import os
import re
import unicodedata
from datetime import date, datetime, timedelta
from decimal import Decimal
from typing import Any, Dict, List, Optional, Tuple

from PIL import Image

_RUST_LIB = None
_RUST_LIB_TRIED = False


def _obter_motor_rust():
    """Carrega o motor nativo em Rust compilado via C-ABI (.dll)."""
    global _RUST_LIB, _RUST_LIB_TRIED
    if _RUST_LIB_TRIED:
        return _RUST_LIB
    _RUST_LIB_TRIED = True
    try:
        base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../../../"))
        caminhos_possiveis = [
            os.path.join(base_dir, "extratores_boleto/rust_extractor/target/release/boleto_extractor_rust.dll"),
            os.path.abspath("extratores_boleto/rust_extractor/target/release/boleto_extractor_rust.dll"),
        ]
        for p in caminhos_possiveis:
            if os.path.exists(p):
                lib = ctypes.CDLL(p)
                lib.rust_extrair_de_pdf_bytes.argtypes = [ctypes.c_char_p, ctypes.c_size_t]
                lib.rust_extrair_de_pdf_bytes.restype = ctypes.c_char_p
                lib.rust_validar_linha.argtypes = [ctypes.c_char_p]
                lib.rust_validar_linha.restype = ctypes.c_char_p
                _RUST_LIB = lib
                break
    except Exception:
        _RUST_LIB = None
    return _RUST_LIB


def extrair_com_motor_rust(pdf_bytes: bytes) -> Optional[Dict[str, Any]]:
    """Extração de altíssima performance (sub-milissegundo, Zero GC) utilizando o motor nativo em Rust."""
    lib = _obter_motor_rust()
    if not lib or not pdf_bytes:
        return None
    try:
        ptr = lib.rust_extrair_de_pdf_bytes(pdf_bytes, len(pdf_bytes))
        if ptr:
            data = json.loads(ptr.decode("utf-8"))
            if data.get("sucesso"):
                linha_dig = data.get("linha_digitavel") or ""
                tipo = data.get("tipo", "bancario")
                fmt = (
                    formatar_linha_digitavel_bancaria(linha_dig)
                    if tipo == "titulo_bancario"
                    else (
                        formatar_linha_digitavel_concessionaria(linha_dig)
                        if tipo == "concessionaria"
                        else linha_dig
                    )
                )
                return {
                    "type": "bancario" if tipo == "titulo_bancario" else tipo,
                    "barcode": linha_dig,
                    "barcode_formatted": fmt,
                    "barcode_44": data.get("codigo_barras"),
                    "bank_code": data.get("banco"),
                    "bank_name": data.get("banco_nome"),
                    "due_date": data.get("vencimento"),
                    "amount": data.get("valor") or 0.0,
                    "is_valid": True,
                    "beneficiary": data.get("beneficiario"),
                    "beneficiary_cnpj": data.get("beneficiario_cnpj"),
                    "cnpj": data.get("beneficiario_cnpj"),
                    "payer_name": data.get("pagador"),
                    "payer_cnpj": data.get("pagador_cnpj"),
                    "rust_accelerated": True,
                    "execution_time_us": data.get("tempo_microssegundos"),
                }
    except Exception:
        pass
    return None


try:
    import pymupdf as fitz  # PyMuPDF
    HAS_FITZ = True
except ImportError:
    try:
        import fitz
        HAS_FITZ = True
    except ImportError:
        HAS_FITZ = False

try:
    import zxingcpp
    HAS_ZXING = True
except ImportError:
    HAS_ZXING = False

try:
    import numpy as np
    from numba import njit

    @njit(fastmath=True)
    def _modulo10_jit(digits: np.ndarray) -> int:
        soma = 0
        mult = 2
        n = len(digits)
        for i in range(n - 1, -1, -1):
            prod = digits[i] * mult
            soma += (prod // 10 + prod % 10) if prod > 9 else prod
            mult = 1 if mult == 2 else 2
        resto = soma % 10
        return 0 if resto == 0 else 10 - resto

    # Warmup na carga do módulo
    _modulo10_jit(np.array([0, 1, 2, 3, 4], dtype=np.int32))
    HAS_NUMBA = True
except Exception:
    HAS_NUMBA = False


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

GLYPH_FIXES = {
    'O': '0', 'o': '0', 'D': '0',
    'I': '1', 'l': '1', '|': '1',
    'Z': '2', 'z': '2',
    'S': '5', 's': '5',
    'B': '8', 'b': '6',
    'g': '9', 'q': '9'
}


def modulo10(bloco: str) -> int:
    """Calcula o dígito verificador Módulo 10 para um bloco de números (acelerado por LLVM se numba estiver disponível)."""
    if not bloco:
        return 0
    if HAS_NUMBA:
        try:
            arr = np.fromiter((int(c) for c in bloco), dtype=np.int32, count=len(bloco))
            return int(_modulo10_jit(arr))
        except Exception:
            pass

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

    # Verificação de integridade dos 3 blocos
    is_blocos_valid = (
        modulo10(campo1) == dv1
        and modulo10(campo2) == dv2
        and modulo10(campo3) == dv3
    )

    data_vencimento = calcular_data_vencimento_fator(fator_venc)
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
        "is_valid": bool(is_dv_valid and is_blocos_valid),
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

    b1, dv1 = digits[0:11], int(digits[11])
    b2, dv2 = digits[12:23], int(digits[23])
    b3, dv3 = digits[24:35], int(digits[35])
    b4, dv4 = digits[36:47], int(digits[47])

    codigo_barras_44 = b1 + b2 + b3 + b4

    calc_dv = modulo10 if tipo_valor in ("6", "7") else modulo11_concessionaria
    is_valid = (
        calc_dv(b1) == dv1
        and calc_dv(b2) == dv2
        and calc_dv(b3) == dv3
        and calc_dv(b4) == dv4
    )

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
        "is_valid": is_valid,
    }


def converter_codigo_barras_44_em_linha_digitavel(barcode_44: str) -> Optional[str]:
    """Converte um código de barras de 44 posições em linha digitável de 47 ou 48 dígitos."""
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


def _autocorrigir_glifos(texto: str) -> Optional[str]:
    """Tenta corrigir ruídos de OCR (O->0, I/l->1, Z->2, S->5, B->8) e valida com Módulo 10."""
    chars = [GLYPH_FIXES.get(c, c) for c in texto if c.isalnum()]
    limpa = "".join([c for c in chars if c.isdigit()])
    if len(limpa) == 47:
        dec = decodificar_boleto_bancario(limpa)
        if dec and dec.get("is_valid"):
            return limpa
    elif len(limpa) == 48:
        dec = decodificar_concessionaria(limpa)
        if dec and dec.get("is_valid"):
            return limpa
    return None


def extrair_linhas_digitaveis_do_texto(text: str) -> List[Dict[str, Any]]:
    """Procura por linhas digitáveis em texto de PDF ou OCR com fast-path regex e autocorreção."""
    resultados: List[Dict[str, Any]] = []
    seen_barcodes = set()

    # 1. Padrão formatado de boleto bancário (não exige boundary estrito após os 14 dígitos para evitar falhas com código do banco colado)
    padrao_bancario_formatado = re.compile(
        r"\b(\d{5}[.\s]?\d{5}\s+\d{5}[.\s]?\d{6}\s+\d{5}[.\s]?\d{6}\s+\d\s+\d{14})"
    )
    for match in padrao_bancario_formatado.finditer(text):
        raw = match.group(1)
        digits = re.sub(r"\D", "", raw)
        if len(digits) == 47 and digits not in seen_barcodes:
            parsed = decodificar_boleto_bancario(digits)
            if parsed:
                seen_barcodes.add(digits)
                resultados.append(parsed)

    # 2. Padrão formatado de concessionária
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

    # 3. Padrão contínuo de números (44, 47 ou 48 dígitos)
    padrao_continuo = re.compile(r"\b(\d{44}|\d{47}|8\d{47})\b")
    for match in padrao_continuo.finditer(text):
        raw = match.group(1)
        digits = re.sub(r"\D", "", raw)
        if digits not in seen_barcodes:
            parsed = decodificar_linha_digitavel(digits)
            if parsed:
                seen_barcodes.add(digits)
                resultados.append(parsed)

    # 4. Fallback de autocorreção em linhas candidatas que contêm separadores e caracteres alfanuméricos
    if not resultados:
        linhas_candidatas = re.findall(
            r"([0-9a-zA-Z\.\s\-]{45,65})",
            text
        )
        for cand in linhas_candidatas:
            corrigido = _autocorrigir_glifos(cand)
            if corrigido and corrigido not in seen_barcodes:
                parsed = decodificar_linha_digitavel(corrigido)
                if parsed:
                    seen_barcodes.add(corrigido)
                    resultados.append(parsed)

    return resultados


def extrair_cnpj_cpf(text: str) -> List[str]:
    """Extrai CNPJs ou CPFs encontrados no texto."""
    cnpjs = re.findall(r"\b\d{2}\.\d{3}\.\d{3}/\d{4}-\d{2}\b", text)
    cpfs = re.findall(r"\b\d{3}\.\d{3}\.\d{3}-\d{2}\b", text)
    return cnpjs + cpfs


def is_address(s: str) -> bool:
    """Verifica se a string é um endereço brasileiro para nunca confundir com Razão Social."""
    if not s or len(s.strip()) < 4:
        return False

    norm = unicodedata.normalize("NFKD", s)
    norm_s = "".join(ch for ch in norm if not unicodedata.combining(ch)).upper().strip()

    # 1. Presença explícita de CEP
    if re.search(r"\b\d{2}\.?\d{3}[-\s]?\d{3}\b|\b\d{5}[-\s]\d{3}\b", s):
        return True

    # 2. Inicia diretamente com logradouro
    if re.match(
        r"^\s*(RUA|R\.|AVENIDA|AV\.?|ALAMEDA|AL\.|RODOVIA|ROD\.?|TRAVESSA|TV\.?|PRACA|PCA\.|ESTRADA|EST\.|LARGO|QUADRA|QD\.|LOTE|LT\.|CONJUNTO|CJ\.|SETOR|ST\.)\b",
        norm_s,
    ):
        return True

    # 3. Termos de endereço combinados com número, UF ou complementos
    has_street = bool(
        re.search(
            r"\b(RUA|AVENIDA|AV|RODOVIA|ROD|TRAVESSA|ESTRADA|ALAMEDA|PRACA|LARGO)\b",
            norm_s,
        )
    )
    has_uf = bool(
        re.search(
            r"[-/,]\s*(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)\b",
            norm_s,
        )
    )
    has_number = bool(re.search(r",\s*\d+|\bN[ºO°]?\s*\d+", norm_s))
    address_words = len(
        re.findall(
            r"\b(ANDAR|SALA|CJ|CONJUNTO|BLOCO|LOTE|QUADRA|BAIRRO|CENTRO|CEP|KM|DISTRITO|ZONA)\b",
            norm_s,
        )
    )

    if has_street and (has_number or has_uf or address_words > 0):
        return True
    if address_words >= 2 and (has_number or has_uf):
        return True
    if has_uf and (has_number or address_words >= 1):
        return True

    return False


LABELS_IGNORE = [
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
]


def is_label(s: str) -> bool:
    """Verifica se a string é apenas um rótulo de formulário de boleto."""
    if not s:
        return True
    norm = unicodedata.normalize("NFKD", s)
    norm_s = "".join(ch for ch in norm if not unicodedata.combining(ch)).upper().strip()
    norm_s_spaces = norm_s.replace("-", " ").replace("/", " ")
    return any(
        norm_s.startswith(lbl) or norm_s == lbl or norm_s_spaces.startswith(lbl) or norm_s_spaces == lbl
        for lbl in LABELS_IGNORE
    )


def extract_cnpj_cpf_from_str(s: str) -> Optional[str]:
    """Extrai o primeiro CNPJ ou CPF formatado de uma string."""
    m = re.search(r"\b(\d{2}\.\d{3}\.\d{3}/\d{4}-\d{2})\b", s)
    if m:
        return m.group(1)
    m = re.search(r"\b(\d{3}\.\d{3}\.\d{3}-\d{2})\b", s)
    if m:
        return m.group(1)
    return None


def clean_company_name(name: str) -> Optional[str]:
    """Limpa e valida o nome da empresa, descartando endereços, datas e rótulos."""
    if not name:
        return None
    # Data não é empresa
    if re.search(r"^\d{1,2}[/\-.]\d{1,2}[/\-.]\d{2,4}$", name.strip()):
        return None
    # Apenas dígitos e caracteres especiais não é empresa
    if re.match(r"^[\d\s.,\-/()]+$", name.strip()):
        return None

    # Remove trecho de CNPJ/CPF
    name = re.split(
        r"\s*-\s*CNPJ|\s*-\s*CPF|\s*CNPJ/CPF:?|\s*CNPJ:?|\s*CPF:?",
        name,
        flags=re.IGNORECASE,
    )[0].strip()
    name = re.sub(r"\b\d{2}\.\d{3}\.\d{3}/\d{4}-\d{2}.*", "", name).strip()
    name = re.sub(r"\b\d{3}\.\d{3}\.\d{3}-\d{2}.*", "", name).strip()
    name = re.sub(r"^[\s:\-/|.,;]+|[\s:\-/|.,;]+$", "", name).strip()
    name = re.sub(r"\s+", " ", name).strip()

    if len(name) < 3:
        return None
    if is_address(name) or is_label(name):
        return None
    return name


KEYWORD_PATTERNS_BENEFICIARIO = [
    r"^BENEFICI[AÁ]RIO(\s+FINAL)?\b",
    r"^CEDENTE\b",
    r"^RAZ[AÃ]O\s+SOCIAL\b",
    r"^FAVORECIDO\b",
    r"^NOME\s+DO\s+BENEFICI[AÁ]RIO\b",
    r"^NOME\s+DO\s+CEDENTE\b",
]

KEYWORD_PATTERNS_PAGADOR = [
    r"^PAGADOR\b",
    r"^SACADO\b",
    r"^NOME\s+DO\s+PAGADOR\b",
    r"^NOME\s+DO\s+SACADO\b",
    r"^CLIENTE\b",
]


def extrair_entidades_boleto(text: str) -> Dict[str, Any]:
    """
    Motor inteligente de extração de entidades (Beneficiário, Pagador e respectivos CNPJs).
    Resolve conflitos espaciais de formulários, rejeita endereços e isola o CNPJ do credor.
    """
    linhas = [l.strip() for l in text.splitlines() if l.strip()]

    beneficiary_name: Optional[str] = None
    beneficiary_cnpj: Optional[str] = None
    payer_name: Optional[str] = None
    payer_cnpj: Optional[str] = None

    # 1. Varredura do Pagador para isolar seus dados e evitar falso-positivo no Beneficiário
    for i, line in enumerate(linhas):
        cols = [c.strip() for c in re.split(r"\s{2,}", line) if c.strip()]
        for col_idx, col_strip in enumerate(cols):
            matched_len = 0
            for pat in KEYWORD_PATTERNS_PAGADOR:
                m = re.match(pat, col_strip, re.IGNORECASE)
                if m:
                    matched_len = m.end()
                    break

            if matched_len > 0:
                after_kw = col_strip[matched_len:].strip()
                after_kw = re.sub(r"^[:\s\-/]+", "", after_kw).strip()
                if after_kw:
                    cand_name = clean_company_name(after_kw)
                    cnpj_in_line = extract_cnpj_cpf_from_str(after_kw)
                    if cand_name:
                        payer_name = cand_name
                        payer_cnpj = cnpj_in_line
                        break

                if col_idx + 1 < len(cols):
                    next_col = cols[col_idx + 1]
                    if not is_label(next_col) and not is_address(next_col):
                        cand_name = clean_company_name(next_col)
                        cnpj_in_line = extract_cnpj_cpf_from_str(next_col)
                        if cand_name:
                            payer_name = cand_name
                            payer_cnpj = cnpj_in_line
                            break

                for next_idx in range(i + 1, min(i + 4, len(linhas))):
                    next_l = linhas[next_idx]
                    cand_cols = [c.strip() for c in re.split(r"\s{2,}", next_l) if c.strip()]
                    cand_col = cand_cols[0] if cand_cols else ""
                    if is_address(cand_col) or is_label(cand_col):
                        continue
                    cand_name = clean_company_name(cand_col)
                    cnpj_in_line = extract_cnpj_cpf_from_str(cand_col)
                    if cand_name:
                        payer_name = cand_name
                        payer_cnpj = cnpj_in_line
                        break
                if payer_name:
                    break
        if payer_name:
            break

    # Se achou nome do pagador mas não CNPJ, busca nas linhas logo abaixo dele
    if payer_name and not payer_cnpj:
        norm_p = unicodedata.normalize("NFKD", payer_name[:10]).upper()
        for idx, line in enumerate(linhas):
            norm_l = unicodedata.normalize("NFKD", line).upper()
            if norm_p in norm_l:
                for search_l in linhas[idx : min(idx + 3, len(linhas))]:
                    cnpj = extract_cnpj_cpf_from_str(search_l)
                    if cnpj:
                        payer_cnpj = cnpj
                        break
            if payer_cnpj:
                break

    # 2. Varredura do Beneficiário (Creditor)
    for i, line in enumerate(linhas):
        cols = [c.strip() for c in re.split(r"\s{2,}", line) if c.strip()]
        for col_idx, col_strip in enumerate(cols):
            matched_len = 0
            for pat in KEYWORD_PATTERNS_BENEFICIARIO:
                m = re.match(pat, col_strip, re.IGNORECASE)
                if m:
                    matched_len = m.end()
                    break

            if matched_len > 0:
                # 2.1 Texto na mesma coluna após o rótulo
                after_kw = col_strip[matched_len:].strip()
                after_kw = re.sub(r"^[:\s\-/]+", "", after_kw).strip()
                if after_kw:
                    cnpj_in_line = extract_cnpj_cpf_from_str(after_kw)
                    cand_name = clean_company_name(after_kw)
                    if cand_name and not is_address(cand_name) and not is_label(cand_name):
                        beneficiary_name = cand_name
                        beneficiary_cnpj = cnpj_in_line
                        break

                # 2.2 Próxima coluna na mesma linha (ex: "Beneficiário" | "EMPRESA S/A")
                if col_idx + 1 < len(cols):
                    next_col = cols[col_idx + 1]
                    if not is_label(next_col) and not is_address(next_col):
                        cnpj_in_line = extract_cnpj_cpf_from_str(next_col)
                        cand_name = clean_company_name(next_col)
                        if cand_name:
                            beneficiary_name = cand_name
                            beneficiary_cnpj = cnpj_in_line
                            break

                # 2.3 Linhas seguintes (ex: rótulo acima, nome abaixo)
                for next_idx in range(i + 1, min(i + 4, len(linhas))):
                    next_l = linhas[next_idx]
                    cand_cols = [c.strip() for c in re.split(r"\s{2,}", next_l) if c.strip()]
                    cand_col = cand_cols[0] if cand_cols else ""
                    if is_address(cand_col) or is_label(cand_col):
                        continue
                    cnpj_in_line = extract_cnpj_cpf_from_str(cand_col)
                    cand_name = clean_company_name(cand_col)
                    if cand_name:
                        beneficiary_name = cand_name
                        beneficiary_cnpj = cnpj_in_line
                        break
                if beneficiary_name:
                    break
        if beneficiary_name:
            break

    # 3. Fallback de Cabeçalho / Recibo do Pagador (Itaú / Bradesco)
    if not beneficiary_name:
        for idx, line in enumerate(linhas):
            norm_l = unicodedata.normalize("NFKD", line).upper().strip()
            if "RECIBO DO PAGADOR" in norm_l or "RECIDO DO PAGADOR" in norm_l:
                for sl in linhas[idx + 1 : min(idx + 4, len(linhas))]:
                    cand = clean_company_name(sl)
                    if cand and cand != payer_name:
                        beneficiary_name = cand
                        beneficiary_cnpj = extract_cnpj_cpf_from_str(sl)
                        break
            if beneficiary_name:
                break

    # 4. Resolução do CNPJ do Beneficiário
    if beneficiary_name and not beneficiary_cnpj:
        norm_b = unicodedata.normalize("NFKD", beneficiary_name[:10]).upper()
        for idx, line in enumerate(linhas):
            norm_l = unicodedata.normalize("NFKD", line).upper()
            if norm_b in norm_l:
                for search_l in linhas[idx : min(idx + 3, len(linhas))]:
                    cnpj = extract_cnpj_cpf_from_str(search_l)
                    if cnpj and cnpj != payer_cnpj:
                        beneficiary_cnpj = cnpj
                        break
            if beneficiary_cnpj:
                break

    # Fallback para CNPJ caso ainda não tenha: qualquer CNPJ que não seja o do pagador
    if not beneficiary_cnpj:
        all_cnpjs = re.findall(r"\b\d{2}\.\d{3}\.\d{3}/\d{4}-\d{2}\b", text)
        for c in all_cnpjs:
            if c != payer_cnpj:
                beneficiary_cnpj = c
                break

    return {
        "beneficiary": beneficiary_name,
        "beneficiary_cnpj": beneficiary_cnpj,
        "cnpj": beneficiary_cnpj,
        "payer_name": payer_name,
        "payer_cnpj": payer_cnpj,
    }


def extrair_beneficiario(text: str) -> Optional[str]:
    """Tenta extrair o nome da Razão Social / Beneficiário por heurística textual refinada."""
    entidades = extrair_entidades_boleto(text)
    return entidades.get("beneficiary")


def _ler_codigo_barras_imagem(img: Image.Image) -> Optional[str]:
    """
    Decodifica código de barras bancário (ITF / Code128) diretamente de um objeto PIL.Image
    utilizando a biblioteca nativa ZXing-C++.
    """
    if not HAS_ZXING:
        return None

    formatos = [zxingcpp.BarcodeFormat.ITF, zxingcpp.BarcodeFormat.Code128]

    # 1. Tenta corte ROI no terço inferior (onde o código de barras de boletos costuma estar)
    w, h = img.size
    corte_inferior = img.crop((0, int(h * 0.45), w, h))
    res = zxingcpp.read_barcodes(corte_inferior, formats=formatos)
    for r in res:
        t = r.text.strip()
        if len(t) in (44, 48) and t.isdigit():
            return t

    # 2. Tenta imagem inteira
    res_full = zxingcpp.read_barcodes(img, formats=formatos)
    for r in res_full:
        t = r.text.strip()
        if len(t) in (44, 48) and t.isdigit():
            return t

    return None


def _ler_codigo_barras_pdf(doc: Any) -> Optional[str]:
    """Varre páginas de um documento PyMuPDF renderizando pixmaps e imagens embutidas."""
    if not HAS_ZXING or not HAS_FITZ:
        return None

    formatos = [zxingcpp.BarcodeFormat.ITF, zxingcpp.BarcodeFormat.Code128]

    for pag in doc:
        # Multi-zoom adaptativo: 2.0x -> 3.0x
        for zoom in [2.0, 3.0]:
            mat = fitz.Matrix(zoom, zoom)
            pix = pag.get_pixmap(matrix=mat)
            img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)

            code = _ler_codigo_barras_imagem(img)
            if code:
                return code

        # Imagens embutidas diretamente no PDF
        for img_info in pag.get_images(full=True):
            try:
                xref = img_info[0]
                base_img = doc.extract_image(xref)
                img_pil = Image.open(io.BytesIO(base_img["image"]))
                res = zxingcpp.read_barcodes(img_pil, formats=formatos)
                for r in res:
                    t = r.text.strip()
                    if len(t) in (44, 48) and t.isdigit():
                        return t
            except Exception:
                pass

    return None


def extrair_dados_boleto_de_imagem(image_bytes: bytes) -> Optional[Dict[str, Any]]:
    """
    Decodifica boleto diretamente de arquivo de imagem (.png, .jpg, .jpeg)
    utilizando visão computacional (ZXing-C++).
    """
    if not image_bytes:
        return None
    try:
        img = Image.open(io.BytesIO(image_bytes))
        barcode_44 = _ler_codigo_barras_imagem(img)
        if barcode_44:
            linha = converter_codigo_barras_44_em_linha_digitavel(barcode_44)
            if linha:
                dados = decodificar_linha_digitavel(linha)
                if dados:
                    dados["optical_verified"] = True
                    dados["barcode_44"] = barcode_44
                    dados["beneficiary"] = None
                    dados["cnpj"] = None
                    return dados
    except Exception:
        pass
    return None


def extrair_dados_boleto_de_pdf(pdf_bytes: bytes) -> Optional[Dict[str, Any]]:
    """
    Motor híbrido supremo de extração de boletos em PDF.
    1. Fast-Path digital com PyMuPDF em memória (~5-10ms)
    2. Autocorreção matemática de glifos OCR
    3. Canal óptico nativo multi-escala (ZXing-C++) para boletos escaneados ou sem texto
    4. Heurística espacial para Beneficiário e CNPJ
    """
    if not pdf_bytes:
        return None

    # 0. Fast-Path 100% Nativo em Rust (C-ABI, sub-milissegundo, Zero-GC)
    rust_resultado = extrair_com_motor_rust(pdf_bytes)
    if rust_resultado and rust_resultado.get("is_valid") and rust_resultado.get("beneficiary"):
        return rust_resultado

    # Tenta usar PyMuPDF
    if HAS_FITZ:
        try:
            doc = fitz.open(stream=pdf_bytes, filetype="pdf")
            full_text = ""
            for page in doc:
                full_text += (page.get_text(sort=True) or "") + "\n"

            # 1. Tenta extrair da camada digital de texto
            boletos = extrair_linhas_digitaveis_do_texto(full_text)
            boleto_principal = None
            if boletos:
                for b in boletos:
                    if b.get("is_valid", False):
                        boleto_principal = b
                        break
                if not boleto_principal:
                    boleto_principal = boletos[0]

            # 2. Se não encontrou linha válida no texto (PDF escaneado), aciona o scanner óptico
            if not boleto_principal or not boleto_principal.get("is_valid", False):
                barcode_optico = _ler_codigo_barras_pdf(doc)
                if barcode_optico:
                    linha_optica = converter_codigo_barras_44_em_linha_digitavel(barcode_optico)
                    if linha_optica:
                        parsed_optico = decodificar_linha_digitavel(linha_optica)
                        if parsed_optico:
                            parsed_optico["optical_verified"] = True
                            parsed_optico["barcode_44"] = barcode_optico
                            boleto_principal = parsed_optico

            if boleto_principal:
                entidades = extrair_entidades_boleto(full_text)
                boleto_principal["beneficiary"] = entidades.get("beneficiary")
                boleto_principal["cnpj"] = entidades.get("cnpj")
                boleto_principal["payer_name"] = entidades.get("payer_name")
                boleto_principal["payer_cnpj"] = entidades.get("payer_cnpj")
                return boleto_principal

        except Exception:
            pass

    # Fallback legado usando pypdf caso PyMuPDF falhe
    try:
        from pypdf import PdfReader

        reader = PdfReader(io.BytesIO(pdf_bytes))
        full_text = ""
        for page in reader.pages:
            t = page.extract_text() or ""
            full_text += t + "\n"

        if not full_text.strip():
            return None

        boletos = extrair_linhas_digitaveis_do_texto(full_text)
        if not boletos:
            return None

        boleto_principal = boletos[0]
        for b in boletos:
            if b.get("is_valid", False):
                boleto_principal = b
                break

        entidades = extrair_entidades_boleto(full_text)
        boleto_principal["beneficiary"] = entidades.get("beneficiary")
        boleto_principal["cnpj"] = entidades.get("cnpj")
        boleto_principal["payer_name"] = entidades.get("payer_name")
        boleto_principal["payer_cnpj"] = entidades.get("payer_cnpj")
        return boleto_principal
    except Exception:
        return None


def extrair_todos_boletos_de_pdf(pdf_bytes: bytes) -> List[Dict[str, Any]]:
    """
    Varre páginas de um dossiê PDF e extrai todos os boletos distintos encontrados.
    """
    if not pdf_bytes or not HAS_FITZ:
        return []

    resultados: List[Dict[str, Any]] = []
    seen = set()

    try:
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        for num_pag, pag in enumerate(doc, 1):
            texto = pag.get_text(sort=True) or ""
            boletos_pag = extrair_linhas_digitaveis_do_texto(texto)
            entidades_pag = extrair_entidades_boleto(texto)

            for b in boletos_pag:
                code = b.get("barcode")
                if code and code not in seen:
                    seen.add(code)
                    b["pagina"] = num_pag
                    b["beneficiary"] = entidades_pag.get("beneficiary")
                    b["cnpj"] = entidades_pag.get("cnpj")
                    b["payer_name"] = entidades_pag.get("payer_name")
                    b["payer_cnpj"] = entidades_pag.get("payer_cnpj")
                    resultados.append(b)

            # Se não achou na página por texto, tenta ótico se houver imagens
            if not boletos_pag and (len(pag.get_images()) > 0 or len(texto.strip()) < 50):
                for zoom in [2.0, 3.0]:
                    pix = pag.get_pixmap(matrix=fitz.Matrix(zoom, zoom))
                    img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
                    code_opt = _ler_codigo_barras_imagem(img)
                    if code_opt:
                        linha = converter_codigo_barras_44_em_linha_digitavel(code_opt)
                        if linha and linha not in seen:
                            seen.add(linha)
                            parsed = decodificar_linha_digitavel(linha)
                            if parsed:
                                parsed["pagina"] = num_pag
                                parsed["optical_verified"] = True
                                parsed["beneficiary"] = entidades_pag.get("beneficiary")
                                parsed["cnpj"] = entidades_pag.get("cnpj")
                                parsed["payer_name"] = entidades_pag.get("payer_name")
                                parsed["payer_cnpj"] = entidades_pag.get("payer_cnpj")
                                resultados.append(parsed)
                        break
    except Exception:
        pass

    return resultados
