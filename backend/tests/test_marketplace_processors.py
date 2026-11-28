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


def test_shopee_processor_filters_approved_refunds_and_excludes_buyer_freight():
    dados = {
        "ID do pedido": ["SHP-OK", "SHP-RET"],
        "Status do pedido": ["Concluído", "Concluído"],
        "Status da Devolução / Reembolso": ["", "Solicitação aprovada"],
        "Nome do Produto": ["Air Fryer 12L", "Air Fryer 12L"],
        "Número de referência SKU": ["5001", "5001"],
        "Total global": ["433,70", "400,00"],
        "Valor Total": ["476,59", "400,00"],
        "Taxa de comissão líquida": ["25,38", "20,00"],
        "Taxa de serviço líquida": ["22,25", "15,00"],
        "Taxa de envio pagas pelo comprador": ["36,69", "20,00"],
        "Desconto de Frete Aproximado": ["10,00", "0,00"],
        "Valor estimado do frete": ["46,69", "35,00"],
        "Data de criação do pedido": ["2026-10-01 10:00:00", "2026-10-02 10:00:00"],
    }
    buf = io.BytesIO()
    pd.DataFrame(dados).to_excel(buf, index=False)

    res = ShopeeProcessor().process_file(buf.getvalue(), "2026.10_shopee.xlsx")
    assert len(res) == 1
    assert res.iloc[0]["Id do Pedido Unificado"] == "SHP-OK"
    assert res.iloc[0]["faturamento"] == 397.01
    assert res.iloc[0]["comissoes"] == 47.63
    assert res.iloc[0]["frete"] == 0.0
    assert res.iloc[0]["lucro_liquido"] == 349.38


def test_mercado_livre_processor_filters_returns_and_unbilled_empty_rows():
    from app.modules.finance.marketplace.processors.mercado_livre import MercadoLivreProcessor

    header = [
        "N.º de venda", "Data de venda", "Estado", "Unidades",
        "Receita por produtos (BRL)", "Tarifa de venda e impostos (BRL)",
        "Receita por envio (BRL)", "Tarifas de envio (BRL)",
        "Cancelamentos e reembolsos (BRL)", "Título do anúncio", "Estado",
    ]
    rows = [
        ["ML-OK", "10 de outubro de 2026 10:00 hs.", "Entregue", 1, 200.0, -32.0, 0.0, -30.0, 0.0, "Air Fryer", "SC"],
        ["ML-RET", "11 de outubro de 2026 10:00 hs.", "Devolução finalizada com reembolso para o comprador", 1, 200.0, -32.0, 0.0, -30.0, -138.0, "Air Fryer", "SP"],
        ["ML-CLAIM", "12 de outubro de 2026 10:00 hs.", "Reclamação encerrada. Devolvemos o dinheiro", 1, 200.0, -32.0, 0.0, -30.0, -138.0, "Air Fryer", "RJ"],
        ["ML-UNBILLED", "13 de outubro de 2026 10:00 hs.", "Entregue", 1, None, None, None, None, None, "Air Fryer", "MG"],
    ]
    buf = io.BytesIO()
    pd.DataFrame([header] + rows).to_excel(buf, index=False, header=False)

    res = MercadoLivreProcessor().process_file(buf.getvalue(), "ml.xlsx")
    assert len(res) == 1
    assert res.iloc[0]["Id do Pedido Unificado"] == "ML-OK"
    assert res.iloc[0]["faturamento"] == 200.0
    assert res.iloc[0]["comissoes"] == 32.0
    assert res.iloc[0]["frete"] == 30.0


def test_magalu_processor_new_layout_1234_and_filters_canceled():
    from app.modules.finance.marketplace.processors.magalu import MagaluProcessor

    df = pd.DataFrame([
        {
            "Data do Pedido": "2026-10-15 10:00:00",
            "Número do pedido": "LU-100",
            "Título do produto": "Air Fryer 12L",
            "Quantidade de itens": 1,
            "Valor Total do Item": "R$ 513.90",
            "Valor bruto do pedido": "R$ 561.85",
            "Valor total dos itens do pedido": "R$ 513.90",
            "Último Evento": "Seu produto foi entregue!",
            "Coparticipação de Fretes estimada": "R$ -106.90",
            "Tarifa fixa (Forma de pagamento 1)": "R$ -5.00",
            "Serviços do marketplace (1+2+3+4) (Forma de pagamento 1)": "R$ -62.13",
            "Valor líquido estimado a receber": "R$ 374.82",
        },
        {
            "Data do Pedido": "2026-10-16 11:00:00",
            "Número do pedido": "LU-101",
            "Título do produto": "Air Fryer 12L",
            "Quantidade de itens": 1,
            "Valor Total do Item": "R$ 541.90",
            "Valor bruto do pedido": "R$ 665.93",
            "Valor total dos itens do pedido": "R$ 541.90",
            "Último Evento": "Cancelado",
            "Coparticipação de Fretes estimada": "R$ 0",
            "Tarifa fixa (Forma de pagamento 1)": "R$ -5.00",
            "Serviços do marketplace (1+2+3+4) (Forma de pagamento 1)": "R$ -65.51",
            "Valor líquido estimado a receber": "R$ 0",
        },
    ])
    csv_bytes = df.to_csv(index=False).encode("utf-8")

    res = MagaluProcessor().process_file(csv_bytes, "2026.10_magalu.xlsx")
    assert len(res) == 1
    assert res.iloc[0]["Id do Pedido Unificado"] == "100"
    assert res.iloc[0]["faturamento"] == 513.90
    assert res.iloc[0]["comissoes"] == 67.13
    assert res.iloc[0]["frete"] == 106.90


def test_tiktok_processor_ignores_sku_discounts_as_commission_and_filters_returns():
    from app.modules.finance.marketplace.processors.tiktok import TikTokProcessor

    df = pd.DataFrame([
        {
            "Order ID": "TT-1",
            "Order Status": "Concluído",
            "Cancelation/Return Type": "",
            "Seller SKU": "5012",
            "Product Name": "Air Fryer 2.5L",
            "Quantity": 1,
            "SKU Platform Discount": "BRL 23,84",
            "SKU Seller Discount": "BRL 0,00",
            "Shipping Fee After Discount": "BRL 8,39",
            "Order Amount": "BRL 143,45",
            "Created Time": "10/28/2026 11:21:15 PM",
        },
        {
            "Order ID": "TT-2",
            "Order Status": "Concluído",
            "Cancelation/Return Type": "Return/Refund",
            "Seller SKU": "5012",
            "Product Name": "Air Fryer 2.5L",
            "Quantity": 1,
            "SKU Platform Discount": "BRL 10,00",
            "SKU Seller Discount": "BRL 0,00",
            "Shipping Fee After Discount": "BRL 0,00",
            "Order Amount": "BRL 159,90",
            "Created Time": "10/29/2026 10:00:00 AM",
        },
    ])
    buf = io.BytesIO()
    df.to_excel(buf, index=False)

    res = TikTokProcessor().process_file(buf.getvalue(), "tiktok.xlsx")
    assert len(res) == 1
    assert res.iloc[0]["Id do Pedido Unificado"] == "TT-1"
    assert res.iloc[0]["faturamento"] == 143.45
    assert res.iloc[0]["comissoes"] == 0.0
    assert res.iloc[0]["frete"] == 8.39
    assert res.iloc[0]["lucro_liquido"] == 135.06


def test_tiktok_processor_profit_loss_statement_format_and_detection():
    from app.modules.finance.marketplace.processors.tiktok import TikTokProcessor
    from app.modules.finance.marketplace.services import MarketplaceService

    raw_rows = [
        ["Baixado em", None, "2026-11-27 20:55:20"],
        ["Total de transações", None, 3],
        ["Observação: pedidos não liquidados são estimados", None, None],
        [
            "ID do pedido",
            "ID do SKU",
            "Nome do SKU",
            "Nome do produto",
            "Receita do pedido",
            "Itens vendidos",
            "Data de pagamento do pedido",
            "Status do pedido",
            "Reembolsos de produtos",
            "Tarifa de comissão da plataforma",
            "Comissão paga aos criadores",
            "Taxa de serviço do SFP",
            "Comissão de Anúncios da loja paga aos criadores",
            "Custo de frete coberto pelo TikTok Shop",
            "Taxa de envio do cliente",
            "Taxa de envio do cliente reembolsada",
            "Custo do frete",
            "Taxa por item vendido",
        ],
        [
            "TT-FIN-1",
            "1737787783008192125",
            "220V",
            "Air Fryer 2.5L",
            159.90,
            1,
            "20261031",
            "Completed",
            0,
            -9.59,
            -12.79,
            -9.59,
            0,
            18.00,
            8.39,
            0,
            -26.39,
            -6.00,
        ],
        [
            "TT-FIN-REFUND",
            "1737787783008192125",
            "220V",
            "Air Fryer 2.5L",
            0.0,
            1,
            "20261031",
            "Completed",
            -159.90,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
        ],
        [
            "TT-FIN-CANCEL",
            "1737787783008192125",
            "127V",
            "Air Fryer 2.5L",
            0.0,
            1,
            "20261031",
            "Canceled",
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
        ],
    ]
    buf = io.BytesIO()
    pd.DataFrame(raw_rows).to_excel(buf, index=False, header=False)
    content = buf.getvalue()

    assert MarketplaceService.detect_marketplace(content, "merchant_statement_profit_loss_123.xlsx") == "tiktok"

    res = TikTokProcessor().process_file(content, "merchant_statement_profit_loss_123.xlsx")
    assert len(res) == 1
    assert res.iloc[0]["Id do Pedido Unificado"] == "TT-FIN-1"
    assert res.iloc[0]["Produto"] == "Air Fryer 2.5L"
    assert res.iloc[0]["mes"] == "Outubro"
    assert res.iloc[0]["ano"] == 2026
    assert res.iloc[0]["faturamento"] == 159.90
    # 9.59 + 6.00 + 12.79 = 28.38
    assert res.iloc[0]["comissoes"] == 28.38
    # SFP 9.59 + net_shipping (26.39 - 18.00 - 8.39 = 0.00) = 9.59
    assert res.iloc[0]["frete"] == 9.59
    assert res.iloc[0]["lucro_liquido"] == 121.93




