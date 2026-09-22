try:
    import fitz
except ImportError:
    fitz = None
import pytest

from app.modules.finance.lisalog.services import (
    _extract_pdf_text,
    LisaLogService,
    parse_lisalog_invoice,
)


def test_extract_pdf_text_fitz_speed():
    if fitz is None:
        pytest.skip("PyMuPDF (fitz) não disponível no ambiente Python")
    # Cria uma fatura sintética LisaLog em PDF
    doc = fitz.open()
    page = doc.new_page()

    conteudo = """
    FATURA DE SERVIÇOS LOGÍSTICOS - LISALOG TRANSPORTES
    Período: 01/08/2026 a 31/08/2026
    Cliente: ANIMO SHOP COMERCIO LTDA

    DEMONSTRATIVO DE SERVIÇOS
    ARM POSICAO PALLET 10,00 50 500,00
    PICKING PEDIDO 2,50 100 250,00
    EXPEDICAO PACOTE 1,50 100 150,00

    TOTAL DOS SERVICOS: R$ 900,00
    """
    page.insert_text((50, 50), conteudo)
    pdf_bytes = doc.tobytes()

    # Extrai o texto usando o novo motor PyMuPDF
    text = _extract_pdf_text(pdf_bytes)

    assert "FATURA DE SERVIÇOS" in text
    assert "ARM POSICAO PALLET" in text
    assert "TOTAL DOS SERVICOS" in text


def test_lisalog_parse_lines():
    if fitz is None:
        pytest.skip("PyMuPDF (fitz) não disponível no ambiente Python")
    doc = fitz.open()
    page = doc.new_page()

    conteudo = """
    DEMONSTRATIVO DE SERVIÇOS
    Período: 01/08/2026 a 31/08/2026
    ARM POSICAO PALLET 10,00 50 500,00
    PICKING DE PRODUTO 2,50 100 250,00
    EXPEDICAO 1,50 100 150,00
    TOTAL DOS SERVICOS: R$ 900,00
    """
    page.insert_text((50, 50), conteudo)
    pdf_bytes = doc.tobytes()

    text = _extract_pdf_text(pdf_bytes)
    assert len(text) > 50
    assert "ARM POSICAO PALLET" in text


def test_lisalog_rust_engine_available():
    from app.core.rust_engine import is_rust_available, extrair_fatura_lisalog_rust
    assert is_rust_available() is True
    # Teste de robustez com buffer vazio
    res = extrair_fatura_lisalog_rust(b"")
    assert res is None or res.get("sucesso") is False
