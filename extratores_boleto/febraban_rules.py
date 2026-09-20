"""
Regras e Validações FEBRABAN para Boletos Bancários e de Concessionárias.
Implementa Módulo 10, Módulo 11, decodificação de fator de vencimento,
cálculo de valor e conversão bidirecional entre Código de Barras e Linha Digitável.
"""

import re
from datetime import date, datetime, timedelta
from typing import Optional, Dict, Any, Tuple


def modulo10(num: str) -> int:
    """Calcula o dígito verificador Módulo 10 segundo a especificação FEBRABAN."""
    soma = 0
    multiplicador = 2
    for d in reversed(num):
        prod = int(d) * multiplicador
        if prod > 9:
            soma += (prod // 10) + (prod % 10)
        else:
            soma += prod
        multiplicador = 1 if multiplicador == 2 else 2
    resto = soma % 10
    return 0 if resto == 0 else (10 - resto)


def modulo11_banco(num: str) -> int:
    """
    Calcula o DV geral do código de barras de boleto bancário (pesos 2 a 9).
    Restos 0, 1 ou 10 resultam em DV 1 (conforme regra FEBRABAN).
    """
    soma = 0
    peso = 2
    for d in reversed(num):
        soma += int(d) * peso
        peso = 2 if peso == 9 else peso + 1
    resto = soma % 11
    dac = 11 - resto
    if dac in (0, 10, 11):
        return 1
    return dac


def modulo11_arrecadacao(num: str) -> int:
    """Calcula Módulo 11 para concessionárias/arrecadação."""
    soma = 0
    peso = 2
    for d in reversed(num):
        soma += int(d) * peso
        peso = 2 if peso == 9 else peso + 1
    resto = soma % 11
    if resto in (0, 1):
        return 0
    if resto == 10:
        return 1
    return 11 - resto


def calcular_fator_vencimento(fator_str: str) -> Optional[str]:
    """
    Calcula a data a partir do fator de vencimento FEBRABAN de 4 dígitos.
    Trata inclusive o rollover após 21/02/2025.
    """
    try:
        fator = int(fator_str)
    except (ValueError, TypeError):
        return None

    if fator <= 0:
        return None  # Boleto sem vencimento especificado ou contra-apresentação

    # Base original 07/10/1997
    # 21/02/2025 atingiu fator 9999 (9999 - 1000 = 8999 dias após 03/07/2000)
    # Novo ciclo FEBRABAN iniciou em 22/02/2025 com fator 1000
    base_1997 = date(1997, 10, 7)
    base_2025 = date(2025, 2, 22)

    hoje = date.today()
    # Se estamos após fev/2025 e o fator está entre 1000 e 9999,
    # verificamos a data mais plausível
    data_ciclo1 = base_1997 + timedelta(days=fator)
    data_ciclo2 = base_2025 + timedelta(days=(fator - 1000))

    # Se ciclo 2 estiver próximo à data atual ou ciclo 1 for muito no passado
    if abs((data_ciclo2 - hoje).days) < abs((data_ciclo1 - hoje).days):
        return data_ciclo2.strftime("%d/%m/%Y")
    return data_ciclo1.strftime("%d/%m/%Y")


def extrair_valor_centavos(valor_str: str) -> Optional[float]:
    """Converte string de 10 dígitos numéricos para valor em reais (float)."""
    try:
        val = int(valor_str)
        return val / 100.0
    except (ValueError, TypeError):
        return None


def linha_digitavel_para_barcode(linha: str) -> Optional[str]:
    """
    Converte Linha Digitável de 47 dígitos (título bancário)
    ou 48 dígitos (concessionária) no Código de Barras de 44 dígitos.
    """
    limpa = re.sub(r"\D", "", linha)
    if len(limpa) == 47:
        # Boleto Bancário:
        # Campo 1: 1-9 + DV (10) -> limpa[0:9]
        # Campo 2: 11-20 + DV (21) -> limpa[10:20]
        # Campo 3: 22-31 + DV (32) -> limpa[21:31]
        # Campo 4: limpa[32] (DV geral)
        # Campo 5: limpa[33:37] (Fator) + limpa[37:47] (Valor)
        banco_moeda = limpa[0:4]       # pos 1 a 4
        dv_geral = limpa[32]           # pos 5
        fator_valor = limpa[33:47]     # pos 6 a 19
        campo_livre_1 = limpa[4:9]     # pos 20 a 24
        campo_livre_2 = limpa[10:20]   # pos 25 a 34
        campo_livre_3 = limpa[21:31]   # pos 35 a 44

        barcode = banco_moeda + dv_geral + fator_valor + campo_livre_1 + campo_livre_2 + campo_livre_3
        return barcode
    elif len(limpa) == 48:
        # Concessionária / Arrecadação (4 blocos de 12 dígitos, retirando o DV de cada um)
        bloco1 = limpa[0:11]
        bloco2 = limpa[12:23]
        bloco3 = limpa[24:35]
        bloco4 = limpa[36:47]
        return bloco1 + bloco2 + bloco3 + bloco4
    return None


def barcode_para_linha_digitavel(barcode: str) -> Optional[str]:
    """
    Converte Código de Barras de 44 dígitos na Linha Digitável formatada
    (47 dígitos para títulos ou 48 para concessionárias).
    """
    limpo = re.sub(r"\D", "", barcode)
    if len(limpo) != 44:
        return None

    if limpo.startswith("8"):
        # Concessionária (48 dígitos)
        # Blocos de 11 dígitos com DV
        bloco1 = limpo[0:11]
        bloco2 = limpo[11:22]
        bloco3 = limpo[22:33]
        bloco4 = limpo[33:44]

        # Verifica tipo de DV pelo 3º dígito
        tipo_dv = limpo[2]
        calc_dv = modulo10 if tipo_dv in ("6", "8") else modulo11_arrecadacao

        dv1 = calc_dv(bloco1)
        dv2 = calc_dv(bloco2)
        dv3 = calc_dv(bloco3)
        dv4 = calc_dv(bloco4)

        return f"{bloco1}-{dv1} {bloco2}-{dv2} {bloco3}-{dv3} {bloco4}-{dv4}"
    else:
        # Boleto Bancário Título (47 dígitos)
        # Campo 1: Banco (3) + Moeda (1) + pos 20-24 do barcode (5) + DV10
        c1_corpo = limpo[0:4] + limpo[19:24]
        c1_dv = modulo10(c1_corpo)
        campo1 = f"{c1_corpo[:5]}.{c1_corpo[5:]}{c1_dv}"

        # Campo 2: pos 25-34 do barcode (10) + DV10
        c2_corpo = limpo[24:34]
        c2_dv = modulo10(c2_corpo)
        campo2 = f"{c2_corpo[:5]}.{c2_corpo[5:]}{c2_dv}"

        # Campo 3: pos 35-44 do barcode (10) + DV10
        c3_corpo = limpo[34:44]
        c3_dv = modulo10(c3_corpo)
        campo3 = f"{c3_corpo[:5]}.{c3_corpo[5:]}{c3_dv}"

        # Campo 4: DV Geral (pos 5 do barcode)
        campo4 = limpo[4]

        # Campo 5: Fator (4) + Valor (10) (pos 6-19 do barcode)
        campo5 = limpo[5:19]

        return f"{campo1} {campo2} {campo3} {campo4} {campo5}"


def validar_linha_digitavel(linha: str) -> Dict[str, Any]:
    """
    Valida os dígitos verificadores e integridade de uma linha digitável.
    Retorna dicionário detalhado com os dados decodificados.
    """
    limpa = re.sub(r"\D", "", linha)
    res = {
        "valida": False,
        "tipo": None,
        "linha_digitavel": linha,
        "linha_digitavel_limpa": limpa,
        "codigo_barras": None,
        "banco": None,
        "moeda": None,
        "vencimento": None,
        "valor": None,
        "erro": None
    }

    if len(limpa) == 47:
        res["tipo"] = "titulo_bancario"
        res["banco"] = limpa[0:3]
        res["moeda"] = limpa[3]

        # Validar DVs dos 3 campos
        c1 = limpa[0:9]
        dv1 = int(limpa[9])
        if modulo10(c1) != dv1:
            res["erro"] = f"DV do Campo 1 inválido (esperado {modulo10(c1)}, obtido {dv1})"
            return res

        c2 = limpa[10:20]
        dv2 = int(limpa[20])
        if modulo10(c2) != dv2:
            res["erro"] = f"DV do Campo 2 inválido (esperado {modulo10(c2)}, obtido {dv2})"
            return res

        c3 = limpa[21:31]
        dv3 = int(limpa[31])
        if modulo10(c3) != dv3:
            res["erro"] = f"DV do Campo 3 inválido (esperado {modulo10(c3)}, obtido {dv3})"
            return res

        barcode = linha_digitavel_para_barcode(limpa)
        res["codigo_barras"] = barcode

        # Validar DV Geral do código de barras
        dv_geral = int(barcode[4])
        barcode_sem_dv = barcode[:4] + barcode[5:]
        calc_dv_geral = modulo11_banco(barcode_sem_dv)
        if calc_dv_geral != dv_geral:
            res["erro"] = f"DV geral do código de barras inválido (esperado {calc_dv_geral}, obtido {dv_geral})"
            # Ainda assim podemos continuar com res["valida"] = False
            return res

        fator = barcode[5:9]
        valor_str = barcode[9:19]
        res["vencimento"] = calcular_fator_vencimento(fator)
        res["valor"] = extrair_valor_centavos(valor_str)
        res["valida"] = True

    elif len(limpa) == 48:
        res["tipo"] = "concessionaria"
        barcode = linha_digitavel_para_barcode(limpa)
        res["codigo_barras"] = barcode
        valor_str = barcode[4:15]
        res["valor"] = extrair_valor_centavos(valor_str)
        res["valida"] = True

    else:
        res["erro"] = f"Tamanho inválido ({len(limpa)} dígitos; esperado 47 ou 48)"

    return res


# Mapeamento dos principais bancos brasileiros pelo código de 3 dígitos
BANCOS_BRASIL = {
    "001": "Banco do Brasil",
    "033": "Santander",
    "104": "Caixa Econômica Federal",
    "237": "Bradesco",
    "341": "Itaú Unibanco",
    "077": "Banco Inter",
    "260": "Nubank",
    "748": "Sicredi",
    "756": "Sicoob",
    "422": "Banco Safra",
    "655": "Banco Votorantim / BV",
    "212": "Banco Original",
    "041": "Banrisul",
    "389": "Banco Mercantil do Brasil",
    "633": "Banco Rendimento",
    "745": "Citibank",
    "399": "HSBC",
    "707": "Banco Daycoval",
    "029": "Banco Itaú Consignado",
}
