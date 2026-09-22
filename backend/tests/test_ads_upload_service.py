import io
import datetime
from unittest.mock import MagicMock, patch
import pytest

from app.modules.sales.ads_upload_service import AdsUploadService


def test_safe_float_and_int():
    assert AdsUploadService.safe_float("1.234,56") == 1234.56
    assert AdsUploadService.safe_float("R$ 99,90") == 99.90
    assert AdsUploadService.safe_float("15%") == 15.0
    assert AdsUploadService.safe_float("-") == 0.0
    assert AdsUploadService.safe_float("") == 0.0
    assert AdsUploadService.safe_float(None) == 0.0
    assert AdsUploadService.safe_float("100") == 100.0
    assert AdsUploadService.safe_float("1,234.56") == 1234.56

    assert AdsUploadService.safe_int("123,45") == 123
    assert AdsUploadService.safe_int("450") == 450
    assert AdsUploadService.safe_int("-") == 0


def test_decode_csv():
    # UTF-8
    b_utf8 = "Período: 01/09/2026".encode("utf-8")
    assert "Período" in AdsUploadService._decode_csv(b_utf8)

    # Latin-1
    b_latin = "Período: 01/09/2026".encode("latin1")
    assert "Período" in AdsUploadService._decode_csv(b_latin)


def test_build_reader_shopee_broken_quotes():
    # Shopee às vezes envolve a linha inteira em aspas e dobra as aspas internas
    raw_csv = '"""ID do produto"",""Nome do Anúncio"",""Despesas"""\n"""12345"",""Air Fryer 4L"",""50,00"""'
    reader = AdsUploadService._build_reader(raw_csv)
    rows = list(reader)
    assert len(rows) == 2
    assert "ID do produto" in rows[0]
    assert "12345" in rows[1]


@pytest.mark.anyio
async def test_process_shopee_csv_individual_flow():
    from fastapi import UploadFile
    from app.modules.sales.ads_service import AdsService
    from app.modules.inventory.models import ProductProfile

    csv_content = """Período: 01/09/2026 - 01/09/2026
ID do produto,Nome do Anúncio,Status,Impressões,Cliques,Itens Vendidos Diretos,Despesas,Adições ao carrinho
1001,Air Fryer Mondial 4L,em andamento,1500,75,5,"45,00",12
1002,Mixer Gourmet Inox,em andamento,800,30,2,"20,50",4
"""
    file_bytes = csv_content.encode("utf-8")
    upload_file = UploadFile(filename="shopee_ads.csv", file=io.BytesIO(file_bytes))

    # Mock da sessão do banco
    mock_session = MagicMock()
    mock_query = MagicMock()
    mock_session.query.return_value = mock_query
    mock_query.filter.return_value = mock_query

    # Mock dos perfis existentes mapeando shopee_id -> product_sku
    p1 = MagicMock(spec=ProductProfile)
    p1.shopee_product_id = "1001"
    p1.product_sku = "AF-01"

    p2 = MagicMock(spec=ProductProfile)
    p2.shopee_product_id = "1002"
    p2.product_sku = "MX-02"

    # Primeira query busca ProductProfile
    # Segunda query busca AdsProductGroupItem
    # Terceira query busca AdsProductGroup legado
    mock_query.all.side_effect = [
        [p1, p2],  # profiles
        [],        # existing items
        [],        # existing groups
    ]

    captured_upserts = []
    def fake_upsert_batch(session, company_id, spends):
        captured_upserts.extend(spends)
        return len(spends)

    with patch.object(AdsService, "upsert_batch", side_effect=fake_upsert_batch):
        res = await AdsUploadService.process_shopee_csv(
            session=mock_session,
            company_id=1,
            file=upload_file
        )

    assert res["success"] is True
    assert res["inserted_count"] == 2
    assert len(captured_upserts) == 2

    # Verifica os dados do primeiro AdSpend
    spend1 = captured_upserts[0]
    assert spend1.product_sku == "AF-01"
    assert spend1.channel == "SHOPEE"
    assert spend1.spent == 45.0
    assert spend1.impressions == 1500
    assert spend1.clicks == 75
    assert spend1.items_sold == 5
    assert spend1.add_to_cart == 12
    assert spend1.spend_date == datetime.date(2026, 9, 1)


@pytest.mark.anyio
async def test_process_shopee_csv_campaign_flow():
    from fastapi import UploadFile
    from app.modules.sales.ads_service import AdsService
    from app.modules.inventory.models import ProductProfile
    from app.modules.sales.models import AdsProductGroup

    # CSV de Campanha (tem Nome do Produto, mas NÃO Nome do Anúncio, e tem linha de total com "-")
    csv_content = """Período: 05/09/2026 - 05/09/2026
ID do produto,Nome do Produto,Impressões,Cliques,Itens Vendidos Diretos,Despesas,Adições ao carrinho
-,Campanha Queima de Estoque 2026,5000,200,10,"120,00",25
2001,Air Fryer Turbo,3000,120,6,"70,00",15
2002,Mixer Portátil,2000,80,4,"50,00",10
"""
    file_bytes = csv_content.encode("utf-8")
    upload_file = UploadFile(filename="shopee_campaign.csv", file=io.BytesIO(file_bytes))

    mock_session = MagicMock()
    mock_query = MagicMock()
    mock_session.query.return_value = mock_query
    mock_query.filter.return_value = mock_query

    p1 = MagicMock(spec=ProductProfile)
    p1.shopee_product_id = "2001"
    p1.product_sku = "AF-TURBO"

    p2 = MagicMock(spec=ProductProfile)
    p2.shopee_product_id = "2002"
    p2.product_sku = "MX-PORT"

    mock_query.all.side_effect = [
        [p1, p2],  # profiles
        [],        # existing items
        [],        # existing groups
    ]

    # existing group for campaign
    mock_query.first.return_value = None

    captured_upserts = []
    def fake_upsert_batch(session, company_id, spends):
        captured_upserts.extend(spends)
        return len(spends)

    with patch.object(AdsService, "upsert_batch", side_effect=fake_upsert_batch):
        res = await AdsUploadService.process_shopee_csv(
            session=mock_session,
            company_id=1,
            file=upload_file
        )

    assert res["success"] is True
    assert res["inserted_count"] == 2
    assert len(captured_upserts) == 2

    # Verifica categoria de campanha
    for s in captured_upserts:
        assert s.ads_category == "CAMPANHA"
        assert s.spend_date == datetime.date(2026, 9, 5)


def test_rust_shopee_ads_extractor():
    from app.core.rust_engine import is_rust_available, extrair_shopee_ads_csv_rust

    assert is_rust_available() is True
    csv_content = """Período: 01/09/2026 - 01/09/2026
ID do produto,Nome do Anúncio,Status,Impressões,Cliques,Itens Vendidos Diretos,Despesas,Adições ao carrinho
1001,Air Fryer Mondial 4L,em andamento,1500,75,5,"45,00",12
1002,Mixer Gourmet Inox,em andamento,800,30,2,"20,50",4
"""
    res = extrair_shopee_ads_csv_rust(csv_content.encode("utf-8"))
    assert res is not None
    assert res["sucesso"] is True
    assert res["is_campaign"] is False
    assert res["periodo"] == "01/09/2026 - 01/09/2026"
    assert res["total_despesas"] == 65.50
    assert len(res["itens"]) == 2
    assert res["itens"][0]["shopee_product_id"] == "1001"
    assert res["itens"][0]["despesas"] == 45.0

