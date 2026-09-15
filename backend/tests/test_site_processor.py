import io
import pandas as pd
import pytest
from app.modules.finance.marketplace.processors.site import SiteProcessor
from app.modules.finance.marketplace.services import MarketplaceService

def test_site_processor_basic():
    csv_content = (
        "Pedido;Produto;Valor;Frete;Taxa;Quantidade;Data\n"
        "1001;Air Fryer 12L;530,00;30,00;26,50;1;15/09/2026\n"
        "1002;Mixer Manual;120,00;15,00;6,00;2;15/09/2026\n"
    )
    processor = SiteProcessor()
    df = processor.process_file(csv_content.encode("utf-8"), "vendas_site_2026-09.csv")
    
    assert not df.empty
    assert "faturamento" in df.columns
    assert "frete" in df.columns
    assert "comissoes" in df.columns
    assert "lucro_liquido" in df.columns
    assert "Id do Pedido Unificado" in df.columns
    
    row1 = df.iloc[0]
    assert row1["faturamento"] == 530.0
    assert row1["frete"] == 30.0
    assert row1["comissoes"] == 26.50
    assert row1["lucro_liquido"] == 530.0 - 30.0 - 26.50
    assert row1["Id do Pedido Unificado"] == "1001"

def test_detect_marketplace_site():
    csv_bytes = b"Pedido;Produto;Valor;Frete;Taxa;Quantidade;Data\n1;Item;100;10;5;1;01/01/2026\n"
    detected = MarketplaceService.detect_marketplace(csv_bytes, "relatorio_pedidos_site.csv")
    assert detected == "site"
