import io
import pandas as pd

from app.modules.finance.marketplace.processors.base import MarketplaceProcessor
from app.modules.finance.marketplace.processors.shopee import ShopeeProcessor
from app.modules.finance.marketplace.services import MarketplaceService


def test_read_excel_bytes_polars_calamine():
    # Cria uma planilha em memória
    df_orig = pd.DataFrame({
        "order_id": ["SHP-001", "SHP-002"],
        "valor": [150.50, 200.00],
    })
    buf = io.BytesIO()
    df_orig.to_excel(buf, index=False)
    excel_bytes = buf.getvalue()

    df_read = MarketplaceProcessor._read_excel_bytes(excel_bytes, header=0)
    assert df_read is not None
    assert len(df_read) == 2
    assert "order_id" in df_read.columns
    assert df_read.iloc[0]["order_id"] == "SHP-001"


def test_read_excel_bytes_custom_header_row():
    # Simula padrão Mercado Livre (cabeçalho na linha 5)
    dados = [["meta", "meta"]] * 5 + [["Número da venda", "Preço unitário de venda do anúncio (BRL)"]] + [["123456789", 99.90]]
    df_ml = pd.DataFrame(dados)
    buf = io.BytesIO()
    df_ml.to_excel(buf, index=False, header=False)
    excel_bytes = buf.getvalue()

    df_read = MarketplaceProcessor._read_excel_bytes(excel_bytes, header=5)
    assert df_read is not None
    assert len(df_read) == 1
    assert "Número da venda" in df_read.columns
    assert str(df_read.iloc[0]["Número da venda"]) == "123456789"


def test_read_csv_bytes_polars():
    csv_content = "Id do Pedido;Produto;Valor\nORDER-100;Air Fryer;350.00\nORDER-200;Mixer;120.00"
    csv_bytes = csv_content.encode("utf-8")

    df_read = MarketplaceProcessor._read_csv_bytes(csv_bytes, sep=";")
    assert df_read is not None
    assert len(df_read) == 2
    assert "Id do Pedido" in df_read.columns
    assert df_read.iloc[0]["Produto"] == "Air Fryer"


def test_detect_marketplace_fast_sniffing():
    # 1. Shopee
    df_shopee = pd.DataFrame({
        "id do pedido": ["230918ABCD1"],
        "opção de envio": ["Correios"],
        "status do pedido": ["Concluído"],
    })
    buf = io.BytesIO()
    df_shopee.to_excel(buf, index=False)
    assert MarketplaceService.detect_marketplace(buf.getvalue(), "relatorio_vendas.xlsx") == "shopee"

    # 2. Mercado Livre
    df_ml = pd.DataFrame({
        "número da venda": ["2000001234"],
        "tarifa de venda e impostos": ["15.00"],
    })
    buf = io.BytesIO()
    df_ml.to_excel(buf, index=False)
    assert MarketplaceService.detect_marketplace(buf.getvalue(), "vendas_ml.xlsx") == "mercado_livre"


def test_shopee_processor_full_pipeline():
    dados = {
        "Id do pedido": ["240901-001"],
        "Nome do Produto": ["Air Fryer Mondial 4L"],
        "SKU": ["AF-01"],
        "Total global": ["299,90"],
        "Taxa de comissão líquida": ["35,90"],
        "Taxa de serviço líquida": ["10,00"],
        "Data de criação do pedido": ["2026-09-01 10:00:00"],
        "Status do pedido": ["Concluído"],
    }
    df = pd.DataFrame(dados)
    buf = io.BytesIO()
    df.to_excel(buf, index=False)
    proc = ShopeeProcessor()
    res = proc.process_file(buf.getvalue(), "2026-09_shopee.xlsx")
    assert not res.empty
    assert res.iloc[0]["MarketPlace"] == "Shopee"
    assert "faturamento" in res.columns
    assert "lucro_liquido" in res.columns
    assert res.iloc[0]["faturamento"] == 299.90


def test_amazon_processor_polars_read():
    from app.modules.finance.marketplace.processors.amazon import AmazonProcessor

    # Simula arquivo Excel da Amazon com metadados nas primeiras linhas e cabeçalho na linha 3
    metadados = [["Relatório de Liquidação Amazon", ""]] * 3
    header = [
        "Data/Hora", "Id do pedido", "Tipo", "Vendas do produto", "Tarifas de venda",
        "Outros", "Total", "SKU", "Descrição", "Quantidade"
    ]
    linha = [
        "01/09/2026 12:00:00", "ORDER-AMZ-1", "Pedido", 199.90, -30.00,
        0.00, 169.90, "SKU-AMZ-01", "Air Fryer", 1
    ]

    dados = metadados + [header] + [linha]
    df_amz = pd.DataFrame(dados)
    buf = io.BytesIO()
    df_amz.to_excel(buf, index=False, header=False)

    proc = AmazonProcessor()
    res = proc.process_file(buf.getvalue(), "amazon_payments.xlsx")
    assert not res.empty
    assert res.iloc[0]["MarketPlace"] == "Amazon"
    assert "faturamento" in res.columns
    assert res.iloc[0]["faturamento"] == 199.90


def test_magalu_processor_polars_csv():
    from app.modules.finance.marketplace.processors.magalu import MagaluProcessor

    csv_data = "Pedido,Loja,Pago pelo Magalu,Total Cliente,Taxa de Comissão,Valor Frete\n12345,Magalu,150.00,150.00,20.00,0.00"
    proc = MagaluProcessor()
    df_read = proc._read_bytes(csv_data.encode("utf-8"), "magalu.csv")
    assert df_read is not None
    assert len(df_read) == 1
    assert "Pedido" in df_read.columns


def test_read_excel_bytes_deduplicates_duplicate_columns():
    dados = [
        ["N.º de venda", "Estado", "Unidades", "Estado", "Unidades", "Unidades"],
        ["200001", "Entregue", 2, "São Paulo", 0, 0],
    ]
    buf = io.BytesIO()
    pd.DataFrame(dados).to_excel(buf, index=False, header=False)

    df_read = MarketplaceProcessor._read_excel_bytes(buf.getvalue(), header=0)
    assert df_read is not None
    assert list(df_read.columns) == [
        "N.º de venda", "Estado", "Unidades", "Estado.1", "Unidades.1", "Unidades.2"
    ]
    assert df_read.iloc[0]["Estado"] == "Entregue"
    assert df_read.iloc[0]["Estado.1"] == "São Paulo"
    assert df_read.iloc[0]["Unidades"] == 2


def test_mercado_livre_processor_new_layout_with_duplicate_columns():
    from app.modules.finance.marketplace.processors.mercado_livre import MercadoLivreProcessor

    meta = [[""] * 14] * 5
    header = [
        "N.º de venda",
        "Data de venda",
        "Depósito",
        "Estado",
        "Unidades",
        "Receita por produtos (BRL)",
        "Tarifa de venda e impostos (BRL)",
        "Receita por envio (BRL)",
        "Tarifas de envio (BRL)",
        "Cancelamentos e reembolsos (BRL)",
        "SKU",
        "Título do anúncio",
        "Estado",      # UF do comprador (duplicada com status do pedido)
        "Transportador",
        "Unidades",    # Unidades devolucao
    ]
    rows = [
        [
            "2000019270695898",
            "31 de outubro de 2026 19:56 hs.",
            "Itajaí",
            "Entregue",
            1.0,
            129.9,
            -22.73,
            "",
            -64.05,
            "",
            "101017",
            "Cama Pet Túnel Rosquinha",
            "São Paulo",
            "Mercado Envios",
            "",
        ],
        [
            "2000019257762430",
            "30 de outubro de 2026 21:22 hs.",
            "Itajaí",
            "Cancelada pelo comprador",
            1.0,
            1474.9,
            -250.73,
            "",
            -107.95,
            -1116.22,
            "1070044",
            "Cortador De Grama",
            "Rio Grande do Sul",
            "Mercado Envios",
            "",
        ],
        [
            "2000015767766213",
            "29 de outubro de 2026 16:25 hs.",
            "",
            "Entregue",
            2.0,
            63.9,
            -7.99,
            43.99,
            -54.34,
            "",
            "101016",
            "Cama Pet Cinza",
            "São Paulo",
            "Mercado Envios",
            "",
        ],
    ]
    buf = io.BytesIO()
    pd.DataFrame(meta + [header] + rows).to_excel(buf, index=False, header=False)
    excel_bytes = buf.getvalue()

    assert MarketplaceService.detect_marketplace(excel_bytes, "2026.10 - Relatório de Vendas - Mercado Livre.xlsx") == "mercado_livre"

    proc = MercadoLivreProcessor()
    res = proc.process_file(excel_bytes, "2026.10 - Relatório de Vendas - Mercado Livre.xlsx")

    assert len(res) == 2
    assert res.iloc[0]["MarketPlace"] == "Mercado Livre"
    assert res.iloc[0]["Id do Pedido Unificado"] == "2000019270695898"
    assert res.iloc[0]["Produto"] == "Cama Pet Túnel Rosquinha"
    assert res.iloc[0]["dia"] == 31
    assert res.iloc[0]["mes"] == "Outubro"
    assert res.iloc[0]["ano"] == 2026
    assert res.iloc[0]["faturamento"] == 129.90
    assert res.iloc[0]["comissoes"] == 22.73
    assert res.iloc[0]["frete"] == 64.05
    assert res.iloc[0]["lucro_liquido"] == 43.12
    assert res.iloc[0]["contagem_pedidos"] == 1

    # Segundo pedido com receita de envio + tarifa de envio
    assert res.iloc[1]["frete"] == 10.35
    assert res.iloc[1]["lucro_liquido"] == 45.56
    assert res.iloc[1]["contagem_pedidos"] == 2


def test_mercado_livre_processor_legacy_columns_and_shifted_header():
    from app.modules.finance.marketplace.processors.mercado_livre import MercadoLivreProcessor

    # Header na linha 2 em vez da linha 5, com nomes legados ("Número da venda", "Data da venda")
    meta = [["Relatorio ML"]] * 2
    header = [
        "Número da venda",
        "Data da venda",
        "Estado",
        "Unidades",
        "Receita por produtos (BRL)",
        "Tarifa de venda e impostos (BRL)",
        "Receita por envio (BRL)",
        "Tarifas de envio (BRL)",
        "Cancelamentos e reembolsos (BRL)",
        "Título do anúncio",
        "Estado",
    ]
    row = ["20000111222333", "05/09/2026", "Entregue", 1, "199,90", "-30,00", "0,00", "-20,00", "0,00", "Air Fryer", "MG"]
    buf = io.BytesIO()
    pd.DataFrame(meta + [header] + [row]).to_excel(buf, index=False, header=False)

    proc = MercadoLivreProcessor()
    res = proc.process_file(buf.getvalue(), "vendas_ml.xlsx")
    assert len(res) == 1
    assert res.iloc[0]["Id do Pedido Unificado"] == "20000111222333"
    assert res.iloc[0]["dia"] == 5
    assert res.iloc[0]["mes"] == "Setembro"
    assert res.iloc[0]["ano"] == 2026
    assert res.iloc[0]["faturamento"] == 199.90
    assert res.iloc[0]["comissoes"] == 30.00
    assert res.iloc[0]["frete"] == 20.00
    assert res.iloc[0]["lucro_liquido"] == 149.90


def test_mercado_livre_processor_all_canceled_does_not_crash():
    from app.modules.finance.marketplace.processors.mercado_livre import MercadoLivreProcessor

    header = [
        "N.º de venda", "Data de venda", "Estado", "Unidades",
        "Receita por produtos (BRL)", "Tarifa de venda e impostos (BRL)",
        "Receita por envio (BRL)", "Tarifas de envio (BRL)",
        "Cancelamentos e reembolsos (BRL)", "Título do anúncio", "Estado",
    ]
    row = ["20000999", "10 de outubro de 2026 10:00 hs.", "Cancelada pelo comprador", 1, 100.0, -15.0, 0.0, -10.0, -75.0, "Produto", "SP"]
    buf = io.BytesIO()
    pd.DataFrame([header, row]).to_excel(buf, index=False, header=False)

    proc = MercadoLivreProcessor()
    res = proc.process_file(buf.getvalue(), "ml_cancelados.xlsx")
    assert res.empty


