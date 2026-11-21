import pytest
from unittest.mock import AsyncMock, patch

from app.modules.shipping.schemas import ShippingQuoteRequest
from app.modules.shipping.shipping_service import (
    ShippingService,
    clean_cep,
    resolve_uf_by_cep_prefix,
)


def test_clean_cep():
    assert clean_cep("88316-000") == "88316000"
    assert clean_cep("88.316-000") == "88316000"
    assert clean_cep("01310100") == "01310100"

    with pytest.raises(ValueError):
        clean_cep("123")

    with pytest.raises(ValueError):
        clean_cep("abc")


def test_resolve_uf_by_cep_prefix():
    # Santa Catarina
    uf, city = resolve_uf_by_cep_prefix("88316000")
    assert uf == "SC"

    # São Paulo
    uf, city = resolve_uf_by_cep_prefix("01310100")
    assert uf == "SP"

    # Paraná
    uf, city = resolve_uf_by_cep_prefix("80010000")
    assert uf == "PR"

    # Bahia
    uf, city = resolve_uf_by_cep_prefix("40020000")
    assert uf == "BA"

    # Brasília / DF
    uf, city = resolve_uf_by_cep_prefix("70040010")
    assert uf == "DF"


def test_calculate_volumetric_under_5kg():
    # 20cm x 15cm x 10cm = 3000 / 6000 = 0.5kg cubic
    # Physical = 1.2kg
    # Cubic <= 5.0kg, so billed_weight must equal physical_weight (1.2kg)
    phys, cub, billed = ShippingService.calculate_volumetric(
        length_cm=20.0,
        width_cm=15.0,
        height_cm=10.0,
        weight_kg=1.2,
        quantity=1,
    )
    assert phys == 1.2
    assert cub == 0.5
    assert billed == 1.2


def test_calculate_volumetric_over_5kg():
    # 60cm x 50cm x 40cm = 120,000 / 6000 = 20.0kg cubic
    # Physical = 3.0kg
    # Cubic > 5.0kg, so billed_weight must be max(3.0, 20.0) = 20.0kg
    phys, cub, billed = ShippingService.calculate_volumetric(
        length_cm=60.0,
        width_cm=50.0,
        height_cm=40.0,
        weight_kg=3.0,
        quantity=1,
    )
    assert phys == 3.0
    assert cub == 20.0
    assert billed == 20.0


@pytest.mark.asyncio
async def test_get_quote_estadual_sc():
    req = ShippingQuoteRequest(
        dest_cep="88010-000",  # Florianópolis / SC
        weight_kg=1.0,
        height_cm=10.0,
        width_cm=15.0,
        length_cm=20.0,
        declared_value=0.0,
    )

    mock_session = AsyncMock()
    with patch(
        "app.modules.shipping.shipping_service.lookup_cep_online",
        new=AsyncMock(return_value=("SC", "Florianópolis")),
    ):
        quote = await ShippingService.get_quote(
            session=mock_session,
            company_id=1,
            request=req,
        )

        assert quote.destination_uf == "SC"
        assert quote.destination_zone == "Santa Catarina (Estadual)"
        assert len(quote.options) == 2

        pac = next(o for o in quote.options if o.service_code == "PAC")
        sedex = next(o for o in quote.options if o.service_code == "SEDEX")

        assert pac.price == 21.90
        assert pac.delivery_days == 4
        assert sedex.price == 27.80
        assert sedex.delivery_days == 2


@pytest.mark.asyncio
async def test_get_quote_sudeste_sp_with_insurance():
    req = ShippingQuoteRequest(
        dest_cep="01310-100",  # Av Paulista, SP
        weight_kg=2.0,  # 1kg extra (billed = 2.0kg)
        height_cm=10.0,
        width_cm=15.0,
        length_cm=20.0,
        declared_value=124.50,  # 100 reais acima de 24.50 -> seguro = R$ 1.00
    )

    mock_session = AsyncMock()
    with patch(
        "app.modules.shipping.shipping_service.lookup_cep_online",
        new=AsyncMock(return_value=("SP", "São Paulo")),
    ):
        quote = await ShippingService.get_quote(
            session=mock_session,
            company_id=1,
            request=req,
        )

        assert quote.destination_uf == "SP"
        pac = next(o for o in quote.options if o.service_code == "PAC")
        sedex = next(o for o in quote.options if o.service_code == "SEDEX")

        # SP: pac_base=32.50, pac_adicional=3.80. 1kg extra = 3.80. Seguro = 1.00. Total = 32.50 + 3.80 + 1.00 = 37.30
        assert pac.price == 37.30
        # SP: sedex_base=51.90, sedex_adicional=7.50. 1kg extra = 7.50. Seguro = 1.00. Total = 51.90 + 7.50 + 1.00 = 60.40
        assert sedex.price == 60.40


@pytest.mark.asyncio
async def test_get_quote_fallback_to_purchase_item():
    from unittest.mock import MagicMock
    from app.modules.purchase.models import PurchaseItem

    req = ShippingQuoteRequest(
        product_sku="5012",
        dest_cep="01310-100",
    )

    mock_purchase_item = MagicMock(spec=PurchaseItem)
    mock_purchase_item.carton_length = 31.4
    mock_purchase_item.carton_width = 24.0
    mock_purchase_item.carton_height = 28.3
    mock_purchase_item.carton_gross_weight = 2.95
    mock_purchase_item.unit_gross_weight = 2950.0
    mock_purchase_item.quantity_per_carton = 1

    mock_session = MagicMock()
    # First query is ProductProfile (returns None), second is PurchaseItem (returns mock_purchase_item)
    profile_result = MagicMock()
    profile_result.scalars.return_value.first.return_value = None

    purchase_result = MagicMock()
    purchase_result.scalars.return_value.first.return_value = mock_purchase_item

    mock_session.execute = AsyncMock(side_effect=[profile_result, purchase_result])

    with patch(
        "app.modules.shipping.shipping_service.lookup_cep_online",
        new=AsyncMock(return_value=("SP", "São Paulo")),
    ):
        quote = await ShippingService.get_quote(
            session=mock_session,
            company_id=1,
            request=req,
        )

        assert quote.physical_weight_kg == 2.95
        assert quote.dimensions_cm["length"] == 31.4
        assert quote.dimensions_cm["width"] == 24.0
        assert quote.dimensions_cm["height"] == 28.3
