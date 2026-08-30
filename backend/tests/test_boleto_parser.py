import pytest
from datetime import date
from decimal import Decimal

from app.modules.finance.boleto_parser import (
    modulo10,
    modulo11_bancario,
    decodificar_boleto_bancario,
    decodificar_concessionaria,
    decodificar_linha_digitavel,
    converter_codigo_barras_44_em_linha_digitavel,
    extrair_linhas_digitaveis_do_texto,
    extrair_beneficiario,
    calcular_data_vencimento_fator,
)


def test_modulo10():
    # Exemplo clássico módulo 10
    # Campo 1 do boleto: 001900000 -> DV = 9
    assert modulo10("001900000") == 9
    # 237933812 -> DV = 8
    assert modulo10("237933812") == 8


def test_decodificar_boleto_bancario_post_2025():
    # Linha digitável fictícia de Banco Inter (077)
    # Fator 1550 (Ciclo 2: 2022-05-29 + 1550 = 2026-08-26)
    # Valor 150.00 (0000015000)
    # 07790.00011 12345.678902 12345.678903 1 15500000015000
    linha = "07790000111234567890212345678903115500000015000"
    res = decodificar_boleto_bancario(linha)
    assert res is not None
    assert res["type"] == "bancario"
    assert res["bank_code"] == "077"
    assert res["bank_name"] == "Banco Inter"
    assert res["amount"] == 150.0
    assert res["fator_vencimento"] == 1550
    assert res["due_date"] == "2026-08-26"


def test_decodificar_boleto_itau():
    # Linha digitável Itaú (341)
    # 34191.09008 61798.117438 60000.000003 1 90000000123456
    # Fator 9000 (Ciclo 2 ou 1 dependendo da data base)
    # Valor 1234.56
    linha = "34191090086179811743860000000003190000000123456"
    res = decodificar_boleto_bancario(linha)
    assert res is not None
    assert res["bank_code"] == "341"
    assert res["bank_name"] == "Itaú"
    assert res["amount"] == 1234.56


def test_decodificar_concessionaria():
    # 84660000001-1 23450000000-2 00000000000-3 00000000000-4
    # Segmento 4: Telecomunicações
    # Valor tipo 6: 00000012345 -> R$ 123.45
    linha = "846600000011234500000002000000000003000000000004"
    res = decodificar_concessionaria(linha)
    assert res is not None
    assert res["type"] == "concessionaria"
    assert res["segment_code"] == "4"
    assert res["segment_name"] == "Telecomunicações"
    assert res["amount"] == 123.45


def test_extrair_linhas_digitaveis_do_texto():
    texto = """
    COMPROVANTE DE PAGAMENTO / BOLETO
    Beneficiário: ACME SERVICOS E PRODUTOS LTDA - CNPJ 12.345.678/0001-90
    Pagador: Pareto Comercio
    
    Linha Digitável:
    07790.00011 12345.678902 12345.678903 1 15500000015000
    
    Vencimento: 26/08/2026
    Valor: R$ 150,00
    """
    boletos = extrair_linhas_digitaveis_do_texto(texto)
    assert len(boletos) >= 1
    assert boletos[0]["bank_code"] == "077"
    assert boletos[0]["amount"] == 150.0

    beneficiario = extrair_beneficiario(texto)
    assert beneficiario == "ACME SERVICOS E PRODUTOS LTDA"
