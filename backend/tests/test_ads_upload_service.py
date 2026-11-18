import io
import datetime
from unittest.mock import MagicMock, patch
import pytest

from app.modules.sales.ads_upload_service import AdsUploadService


class _CatalogQuery:
    def __init__(self, results, model, calls):
        self.results = results
        self.model = model
        self.calls = calls
        self.criteria = []

    def filter(self, *criteria):
        self.criteria.extend(criteria)
        return self

    def all(self):
        self.calls.append((self.model, tuple(self.criteria)))
        return self.results(self.model, tuple(self.criteria))

    def first(self):
        rows = self.all()
        return rows[0] if rows else None


class _CatalogSession:
    def __init__(self, results):
        self.results = results
        self.calls = []

    def query(self, model):
        return _CatalogQuery(self.results, model, self.calls)


def _preview_catalog(csv_content, profiles=(), groups=(), items=()):
    from app.modules.inventory.models import ProductProfile
    from app.modules.sales.models import AdSpend, AdsProductGroup, AdsProductGroupItem

    def results(model, criteria):
        if model is ProductProfile:
            return list(profiles)
        if model is AdsProductGroup:
            company_values = [
                getattr(clause.right, "value", None)
                for clause in criteria
                if getattr(clause.left, "key", "") == "company_id"
            ]
            channel_values = [
                getattr(clause.right, "value", None)
                for clause in criteria
                if getattr(clause.left, "key", "") == "channel"
            ]
            return [
                group for group in groups
                if (not company_values or group.company_id in company_values)
                and (
                    not channel_values
                    or any(
                        group.channel in (value if isinstance(value, (tuple, list, set)) else (value,))
                        for value in channel_values
                    )
                )
            ]
        if model is AdsProductGroupItem:
            # The fake DB applies the same query partition expected from the ORM.
            columns = {getattr(clause.left, "key", "") for clause in criteria}
            if "product_sku" in columns:
                return [item for item in items if item.product_sku == "PROFILE-SKU"]
            company_values = [
                getattr(clause.right, "value", None)
                for clause in criteria
                if getattr(clause.left, "key", "") == "company_id"
            ]
            group_ids = next((
                getattr(clause.right, "value", None)
                for clause in criteria
                if getattr(clause.left, "key", "") == "group_id"
            ), None)
            return [
                item for item in items
                if (not company_values or item.company_id in company_values)
                and (group_ids is None or item.group_id in group_ids)
            ]
        if model is AdSpend:
            return []
        raise AssertionError(f"Unexpected catalog model: {model}")

    session = _CatalogSession(results)
    preview = AdsUploadService.preview_shopee_file(
        session,
        company_id=17,
        content=csv_content.encode("utf-8"),
        filename="synthetic.csv",
    )
    return preview, session


def _legacy_group(group_id, shopee_id, company_id=17, channel="SHOPEE"):
    from app.modules.sales.models import AdsProductGroup

    return AdsProductGroup(
        id=group_id,
        company_id=company_id,
        code=f"LEGACY-{group_id}",
        name="Synthetic legacy group",
        channel=channel,
        shopee_product_id=shopee_id,
    )


def _legacy_item(group_id, sku, company_id=17):
    from app.modules.sales.models import AdsProductGroupItem

    return AdsProductGroupItem(
        company_id=company_id,
        group_id=group_id,
        product_sku=sku,
        is_primary=True,
    )


def _filter_columns(criteria):
    return {getattr(clause.left, "key", "") for clause in criteria}


_SINGLE_ITEM_CSV = """Período: 01/09/2026 - 01/09/2026
ID do produto,Nome do Anúncio,Status,Impressões,Cliques,Itens Vendidos Diretos,Despesas,GMV,Adições ao carrinho
12345,Synthetic item,em andamento,10,2,1,1.00,10.00,1
"""


def test_preview_prefers_product_profile_over_conflicting_legacy_catalog():
    from app.modules.inventory.models import ProductProfile

    profile = ProductProfile(company_id=17, product_sku="PROFILE-SKU", shopee_product_id="12345")
    groups = [_legacy_group(31, "12345")]
    items = [_legacy_item(31, "CONFLICT-SKU"), _legacy_item(44, "PROFILE-SKU")]

    preview, _ = _preview_catalog(_SINGLE_ITEM_CSV, [profile], groups, items)

    assert [match["product_sku"] for match in preview["matches"]] == ["PROFILE-SKU"]
    assert not preview["unmapped_products"]


def test_preview_maps_unique_legacy_group_and_sku():
    group = _legacy_group(31, "12345")
    item = _legacy_item(31, "LEGACY-SKU")

    preview, session = _preview_catalog(_SINGLE_ITEM_CSV, groups=[group], items=[item])

    assert [match["product_sku"] for match in preview["matches"]] == ["LEGACY-SKU"]
    assert preview["matches"][0]["group_id"] == 31
    assert not preview["unmapped_products"]
    from app.modules.sales.models import AdsProductGroup, AdsProductGroupItem
    legacy_group_filters = [criteria for model, criteria in session.calls if model is AdsProductGroup]
    legacy_item_filters = [criteria for model, criteria in session.calls if model is AdsProductGroupItem]
    assert any({"company_id", "channel"} <= _filter_columns(criteria) for criteria in legacy_group_filters)
    assert any({"company_id", "group_id"} <= _filter_columns(criteria) for criteria in legacy_item_filters)


def test_preview_legacy_catalog_is_scoped_to_company_and_supported_channels():
    preview, session = _preview_catalog(
        _SINGLE_ITEM_CSV,
        groups=[
            _legacy_group(31, "12345"),
            _legacy_group(32, "12345", company_id=18),
            _legacy_group(33, "12345", channel="OTHER"),
        ],
        items=[
            _legacy_item(31, "LEGACY-SKU"),
            _legacy_item(32, "FOREIGN-COMPANY-SKU", company_id=18),
            _legacy_item(33, "OTHER-CHANNEL-SKU"),
        ],
    )

    assert [match["product_sku"] for match in preview["matches"]] == ["LEGACY-SKU"]
    from app.modules.sales.models import AdsProductGroup, AdsProductGroupItem
    group_filters = [criteria for model, criteria in session.calls if model is AdsProductGroup]
    item_filters = [criteria for model, criteria in session.calls if model is AdsProductGroupItem]
    assert all("company_id" in _filter_columns(criteria) for criteria in group_filters + item_filters)
    assert any("channel" in _filter_columns(criteria) for criteria in group_filters)


def test_preview_maps_global_catalog_group_in_sqlite_memory():
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    from sqlmodel import SQLModel
    from app.modules.inventory.models import ProductProfile, Inventory
    from app.modules.sales.models import AdSpend, AdsProductGroup, AdsProductGroupItem

    engine = create_engine("sqlite:///:memory:")
    SQLModel.metadata.create_all(engine, tables=[
        ProductProfile.__table__,
        Inventory.__table__,
        AdsProductGroup.__table__,
        AdsProductGroupItem.__table__,
        AdSpend.__table__,
    ])
    with sessionmaker(bind=engine)() as session:
        global_group = AdsProductGroup(
            company_id=17,
            code="SYNTHETIC-GLOBAL",
            name="Synthetic global catalog group",
            channel="GLOBAL",
            shopee_product_id="12345",
        )
        session.add(global_group)
        session.flush()
        session.add(AdsProductGroupItem(
            company_id=17,
            group_id=global_group.id,
            product_sku="GLOBAL-SKU",
            is_primary=True,
        ))
        session.commit()

        preview = AdsUploadService.preview_shopee_file(
            session,
            company_id=17,
            content=_SINGLE_ITEM_CSV.encode("utf-8"),
            filename="synthetic.csv",
        )

    assert [match["product_sku"] for match in preview["matches"]] == ["GLOBAL-SKU"]
    assert preview["matches"][0]["group_id"] == global_group.id
    assert not preview["unmapped_products"]


@pytest.mark.parametrize(
    "groups,items",
    [
        ([_legacy_group(31, "12345"), _legacy_group(32, "12345")],
         [_legacy_item(31, "SKU-A"), _legacy_item(32, "SKU-B")]),
        ([_legacy_group(31, "12345")],
         [_legacy_item(31, "SKU-A"), _legacy_item(31, "SKU-B")]),
    ],
)
def test_preview_keeps_ambiguous_legacy_group_or_sku_unmapped(groups, items):
    preview, _ = _preview_catalog(_SINGLE_ITEM_CSV, groups=groups, items=items)

    assert not preview["matches"]
    assert len(preview["unmapped_products"]) == 1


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
ID do produto,Nome do Anúncio,Status,Impressões,Cliques,Itens Vendidos Diretos,Despesas,GMV,Adições ao carrinho
1001,Air Fryer Mondial 4L,em andamento,1500,75,5,"45,00","450,00",12
1002,Mixer Gourmet Inox,em andamento,800,30,2,"20,50","205,00",4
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
    # Quarta query busca AdSpends na data (checagem de colisão manual)
    mock_query.all.side_effect = [
        [p1, p2],  # profiles
        [],        # existing items
        [],        # existing groups
        [],        # existing spends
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
ID do produto,Nome do Produto,Impressões,Cliques,Itens Vendidos Diretos,Despesas,GMV,Adições ao carrinho
-,Campanha Queima de Estoque 2026,5000,200,10,"120,00","1200,00",25
2001,Air Fryer Turbo,3000,120,6,"70,00","700,00",15
2002,Mixer Portátil,2000,80,4,"50,00","500,00",10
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
        [],        # existing spends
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
ID do produto,Nome do Anúncio,Status,Impressões,Cliques,Itens Vendidos Diretos,Despesas,GMV,Adições ao carrinho
1001,Air Fryer Mondial 4L,em andamento,1500,75,5,"45,00","450,00",12
1002,Mixer Gourmet Inox,em andamento,800,30,2,"20,50","205,00",4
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


def test_shopee_missing_revenue_column_fails_when_spent_positive():
    from fastapi import HTTPException
    from app.modules.inventory.models import ProductProfile

    mock_session = MagicMock()
    mock_query = MagicMock()
    mock_session.query.return_value = mock_query
    mock_query.filter.return_value = mock_query

    p1 = MagicMock(spec=ProductProfile)
    p1.shopee_product_id = "1001"
    p1.product_sku = "AF-01"
    mock_query.all.side_effect = [[p1], [], [], []]

    csv_no_gmv = """Período: 01/09/2026 - 01/09/2026
ID do produto,Nome do Anúncio,Status,Impressões,Cliques,Despesas,Coluna Desconhecida
1001,Air Fryer Mondial 4L,em andamento,1500,75,"45,00","450,00"
"""
    with pytest.raises(HTTPException) as exc:
        AdsUploadService.preview_shopee_file(mock_session, 1, csv_no_gmv.encode("utf-8"), "no_gmv.csv")
    assert exc.value.status_code == 400
    assert "receita/GMV" in exc.value.detail


def test_shopee_alerts_when_sku_has_spend_and_zero_revenue_alongside_siblings():
    from app.modules.inventory.models import ProductProfile

    mock_session = MagicMock()
    mock_query = MagicMock()
    mock_session.query.return_value = mock_query
    mock_query.filter.return_value = mock_query

    p1 = MagicMock(spec=ProductProfile)
    p1.shopee_product_id = "1001"
    p1.product_sku = "AF-01"
    p2 = MagicMock(spec=ProductProfile)
    p2.shopee_product_id = "1002"
    p2.product_sku = "MX-02"
    mock_query.all.side_effect = [[p1, p2], [], [], []]

    csv_partial_zero = """Período: 01/09/2026 - 01/09/2026
ID do produto,Nome do Anúncio,Status,Impressões,Cliques,Conversões,Despesas,GMV
1001,Air Fryer Mondial 4L,em andamento,1500,75,3,"45,00","450,00"
1002,Mixer Gourmet Inox,em andamento,800,30,0,"20,50","0,00"
"""
    preview = AdsUploadService.preview_shopee_file(mock_session, 1, csv_partial_zero.encode("utf-8"), "partial.csv")
    assert preview["summary"]["can_import"] is True
    assert preview["summary"]["zero_revenue_with_spend_skus"] == ["MX-02"]
    assert any("MX-02" in note and "receita" in note.lower() for note in preview["summary"]["overlap_notes"])

