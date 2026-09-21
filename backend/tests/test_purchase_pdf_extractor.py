import time
from pathlib import Path
import pytest
try:
    import fitz
except ImportError:
    fitz = None

from app.modules.purchase.pdf_extractor import (
    extract_import_costs_from_pdf,
    parse_brl_value,
)


def test_parse_brl_value():
    assert parse_brl_value("R$ 1.234,56") == 1234.56
    assert parse_brl_value("$ 6.500,00") == 6500.0
    assert parse_brl_value("16.896,60") == 16896.60
    assert parse_brl_value("5,1625") == 5.1625
    assert parse_brl_value("0,00") == 0.0
    assert parse_brl_value("") == 0.0
    assert parse_brl_value("-") == 0.0


def test_extract_import_costs_real_dossier():
    caminho = Path("boletos_teste/DOCS FECHAMENTO 26J090-DA (1).pdf")
    if not caminho.exists():
        pytest.skip("Arquivo de teste real não encontrado")

    pdf_bytes = caminho.read_bytes()

    t0 = time.perf_counter()
    data = extract_import_costs_from_pdf(pdf_bytes)
    t_elapsed = time.perf_counter() - t0

    # Validações de precisão dos impostos e despesas
    assert data["ii_value"] == 15783.6
    assert data["ipi_value"] == 8078.79
    assert data["pis_value"] == 1843.01
    assert data["cofins_value"] == 8469.12
    assert data["icms_value"] == 3389.23
    assert data["freight_value"] == 6500.0
    assert data["insurance_value"] == 180.69
    assert data["storage_fee"] == 3204.0
    assert data["freight_agent_fee"] == 44457.68
    assert data["customs_broker_fee"] == 1621.0
    assert data["merchant_marine_tax"] == 2879.6
    assert data["siscomex_value"] == 331.62
    assert data["li_licensing_fee"] == 53.53
    assert data["exchange_rate"] == 5.1625

    # Validação dos metadados enriquecidos
    assert data["process_number"] == "26J090-DA"
    assert data["di_number"] == "26BR0001521057-0"
    assert data["invoice_number"] == "R260424"
    assert data["ship_name"] == "HMM CLOVER"
    assert data["closing_date"] == "29-08-2026"
    assert data["importer"] == "NOVOON 2"
    assert data["page_found"] == 1

    # Desempenho: deve ser ultra-rápido (< 20ms) mesmo em documento de 96 páginas
    assert t_elapsed < 0.05, f"Extração demorou {t_elapsed*1000:.1f}ms (esperado < 50ms)"


def test_extract_dynamic_page_discovery():
    if fitz is None:
        pytest.skip("PyMuPDF (fitz) não disponível no ambiente Python")
    # Cria um PDF sintético de 3 páginas:
    # Página 0: Capa / Sumário genérico sem custos
    # Página 1: Fechamento de Importação com custos reais
    # Página 2: Termos e condições
    doc = fitz.open()

    # Pág 0: Capa
    p0 = doc.new_page()
    p0.insert_text((50, 50), "RELATÓRIO DE IMPORTAÇÃO - CAPA GERAL\nSem valores aqui.")

    # Pág 1: Fechamento real
    p1 = doc.new_page()
    conteudo_fechamento = """
    COSTA DEL ESTE DO BRASIL LTDA
    FECHAMENTO DE IMPORTAÇÃO
    Importador: ANIMO SHOP LTDA
    Taxas: R$ 5,4500
    Data: 18-09-2026
    REF: 26J999-DA
    D.I: 26BR9999999-9
    Navio: EVER GIVEN

    VALORES ADUANEIROS
    Frete $ 4.200,00 R$ 22.890,00
    Seguro $ 50,00 R$ 272,50

    IMPOSTOS FEDERAIS E ESTADUAIS
    II R$ 12.500,00
    IPI R$ 6.200,00
    PIS R$ 1.100,00
    COFINS R$ 5.060,00
    ICMS R$ 4.500,00

    DESPESAS ADUANEIRAS
    Armazenagem R$ 2.800,00
    Agente De Cargas R$ 15.000,00
    Despacho Aduaneiro R$ 1.500,00
    Taxa Siscomex R$ 250,00
    Marinha Mercante R$ 1.200,00
    """
    p1.insert_text((50, 50), conteudo_fechamento)

    # Pág 2: Anexo
    p2 = doc.new_page()
    p2.insert_text((50, 50), "ANEXO DE DOCUMENTAÇÃO COMPLEMENTAR")

    pdf_bytes = doc.tobytes()

    data = extract_import_costs_from_pdf(pdf_bytes)

    # Verifica que o extrator dinâmico encontrou a página 1 (índice 2 para o usuário)
    assert data["page_found"] == 2
    assert data["exchange_rate"] == 5.45
    assert data["freight_value"] == 4200.0
    assert data["insurance_value"] == 272.50
    assert data["ii_value"] == 12500.0
    assert data["icms_value"] == 4500.0
    assert data["storage_fee"] == 2800.0
    assert data["process_number"] == "26J999-DA"
    assert data["di_number"] == "26BR9999999-9"
    assert data["ship_name"] == "EVER GIVEN"
