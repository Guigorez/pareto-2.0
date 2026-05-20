import pytest
from app.modules.purchase.models import (
    ImportOperation,
    OperationDefinitiveCost,
    PurchaseItem,
    PurchaseOrder,
)
from app.modules.purchase.service import recalculate_order

@pytest.mark.asyncio
async def test_cif_waterfall_calculation(test_db):
    op = ImportOperation(
        name="Test Operation",
        container_type="20_dry",
        exchange_rate=5.0,
        freight_value=1000.0,
        insurance_value=40.0,
        inspection_fee=100.0
    )
    test_db.add(op)
    await test_db.flush() # Gerar operation_id
    
    order = PurchaseOrder(
        name="Test Order",
        operation_id=op.id,
        status="DRAFT"
    )
    test_db.add(order)
    await test_db.flush() # Gerar order_id
    
    item = PurchaseItem(
        order_id=order.id,
        product_name="Test Product",
        ncm_code="1234.56.78",
        quantity=100,
        unit_fob=10.0,              # unit_fob = 10 -> Total FOB = 1000 USD
        quantity_per_carton=1,
        carton_length=100.0,
        carton_width=100.0,
        carton_height=100.0,        # 1 CBM total * 100 units
        carton_net_weight=5.0,      # 5kg / un * 100 units = 500 NW
        ii_tax_rate=0.1,      # 10%
        ipi_tax_rate=0.05,    # 5%
        pis_tax_rate=0.02,
        cofins_tax_rate=0.08,
        icms_rate=0.17
    )
    test_db.add(item)
    await test_db.commit()

    # Act
    await recalculate_order(test_db, order.id)
    
    # Assert
    await test_db.refresh(order)
    await test_db.refresh(item)
    
    print(f"DEBUG Dump:")
    print(f"Order: total_products_value={order.total_products_value}, total_cif={order.total_cif}, exchange_rate={order.exchange_rate}")
    print(f"Item: unit_fob={item.unit_fob}, total_fob={item.total_fob}, payment_exw={item.payment_exw}, customs_value={item.customs_value}, freight_di={item.freight_di}, insurance_di={item.insurance_di}")
    
    assert order.total_cif > 0.0, f"Total CIF is 0! {order.total_cif}"
    assert item.freight_di > 0.0
    assert item.customs_value > 0.0


@pytest.mark.asyncio
async def test_spreadsheet_purchase_formula_bases(test_db):
    op = ImportOperation(
        name="Spreadsheet Formula Operation",
        exchange_rate=5.0,
        freight_value=1000.0,
        insurance_value=40.0,
    )
    test_db.add(op)
    await test_db.flush()

    order = PurchaseOrder(name="Formula Container", operation_id=op.id)
    test_db.add(order)
    await test_db.flush()

    item_a = PurchaseItem(
        order_id=order.id,
        product_name="CBM Heavy Item",
        ncm_code="1111",
        quantity=100,
        unit_fob=10.0,
        quantity_per_carton=1,
        carton_length=100.0,
        carton_width=100.0,
        carton_height=100.0,
        carton_net_weight=5.0,
        carton_gross_weight=6.0,
    )
    item_b = PurchaseItem(
        order_id=order.id,
        product_name="NW Heavy Item",
        ncm_code="2222",
        quantity=100,
        unit_fob=20.0,
        quantity_per_carton=1,
        carton_length=50.0,
        carton_width=100.0,
        carton_height=100.0,
        carton_net_weight=15.0,
        carton_gross_weight=16.0,
    )
    test_db.add(item_a)
    test_db.add(item_b)
    await test_db.commit()

    await recalculate_order(test_db, order.id)
    await test_db.refresh(order)
    await test_db.refresh(item_a)
    await test_db.refresh(item_b)

    assert item_a.fob_30_percent == pytest.approx(300.0)
    assert item_a.fob_70_percent == pytest.approx(700.0)
    assert item_a.payment_exw == pytest.approx(1500.0)
    assert item_a.payment_est == pytest.approx(5000.0)
    assert item_a.total_payment == pytest.approx(5000.0)

    assert item_a.cbm_percent == pytest.approx(100 / 150)
    assert item_a.net_weight_percent == pytest.approx(500 / 2000)
    assert item_a.freight_cost == pytest.approx(5000 * (100 / 150))
    assert item_a.freight_di == pytest.approx(5000 * (500 / 2000))
    assert item_a.insurance_cost == pytest.approx(100.0)
    assert item_a.insurance_di == pytest.approx(200 * (500 / 2000))
    assert item_a.customs_value == pytest.approx(1500 + 1250 + 50)

    assert item_b.freight_cost == pytest.approx(5000 * (50 / 150))
    assert item_b.freight_di == pytest.approx(5000 * (1500 / 2000))
    assert item_b.insurance_cost == pytest.approx(100.0)
    assert item_b.customs_value == pytest.approx(3000 + 3750 + 150)

    assert order.total_freight == pytest.approx(5000.0)
    assert order.total_insurance == pytest.approx(200.0)
    assert order.total_cif == pytest.approx(item_a.customs_value + item_b.customs_value)


@pytest.mark.asyncio
async def test_preco_definitivo_final_cost_and_unit_cost_import(test_db):
    op = ImportOperation(
        name="Preco Definitivo Operation",
        calculation_mode="preco_definitivo",
        exchange_rate=5.0,
        freight_value=1000.0,
        insurance_value=40.0,
    )
    test_db.add(op)
    await test_db.flush()

    test_db.add(OperationDefinitiveCost(operation_id=op.id, produtos_pi=9000.0, frete_gnh_value=1000.0))

    order = PurchaseOrder(name="Definitive Container", operation_id=op.id)
    test_db.add(order)
    await test_db.flush()

    item_a = PurchaseItem(
        order_id=order.id,
        product_name="Item A",
        ncm_code="1111",
        quantity=100,
        unit_fob=10.0,
        sale_price=100.0,
        quantity_per_carton=1,
        carton_length=100.0,
        carton_width=100.0,
        carton_height=100.0,
        carton_net_weight=5.0,
        carton_gross_weight=6.0,
    )
    item_b = PurchaseItem(
        order_id=order.id,
        product_name="Item B",
        ncm_code="2222",
        quantity=100,
        unit_fob=10.0,
        sale_price=100.0,
        quantity_per_carton=1,
        carton_length=100.0,
        carton_width=100.0,
        carton_height=100.0,
        carton_net_weight=5.0,
        carton_gross_weight=6.0,
    )
    test_db.add(item_a)
    test_db.add(item_b)
    await test_db.commit()

    await recalculate_order(test_db, order.id)
    await test_db.refresh(order)
    await test_db.refresh(item_a)
    await test_db.refresh(item_b)

    assert order.final_total_cost == pytest.approx(10000.0)
    assert item_a.final_total_cost == pytest.approx(10000.0 * item_a.enter_invoice_percent)
    assert item_a.unit_import_cost == pytest.approx(item_a.real_total_import_cost / item_a.quantity)
    assert item_a.unit_final_cost == pytest.approx(
        item_a.unit_import_cost
        + item_a.difal_venda_cost
        + item_a.icms_venda_cost
        + item_a.pis_cofins_venda_cost
        + item_a.shopee_cost
        + 26.0
        + item_a.shopee_coupon_cost
        + item_a.other_sales_cost
    )


@pytest.mark.asyncio
async def test_brazil_man_uses_only_nacionalizacao_block(test_db):
    op = ImportOperation(
        name="Separated Premissas Blocks",
        exchange_rate=5.0,
        freight_value=100.0,
        insurance_value=4.0,
        freight_agent_fee=100.0,
        merchant_marine_tax=10.0,
        storage_fee=20.0,
        customs_broker_fee=30.0,
        li_licensing_fee=40.0,
        lisa_reception_fee=999.0,
        national_transport_cost=888.0,
    )
    test_db.add(op)
    await test_db.flush()

    order = PurchaseOrder(name="Separated Blocks Container", operation_id=op.id)
    test_db.add(order)
    await test_db.flush()

    item_a = PurchaseItem(
        order_id=order.id,
        product_name="Item A",
        ncm_code="1111",
        quantity=100,
        unit_fob=10.0,
        quantity_per_carton=1,
        carton_length=100.0,
        carton_width=100.0,
        carton_height=100.0,
        carton_net_weight=5.0,
    )
    item_b = PurchaseItem(
        order_id=order.id,
        product_name="Item B",
        ncm_code="2222",
        quantity=100,
        unit_fob=10.0,
        quantity_per_carton=1,
        carton_length=100.0,
        carton_width=100.0,
        carton_height=100.0,
        carton_net_weight=5.0,
    )
    test_db.add(item_a)
    test_db.add(item_b)
    await test_db.commit()

    await recalculate_order(test_db, order.id)
    await test_db.refresh(op)
    await test_db.refresh(order)
    await test_db.refresh(item_a)
    await test_db.refresh(item_b)

    expected_siscomex = 115.67 + 38.56 + 38.56
    expected_merchant_marine = (100.0 * 5.0 + 4.0 * 5.0) * 0.08
    expected_brazil_man_total = 100.0 + expected_merchant_marine + 20.0 + expected_siscomex + 30.0 + 40.0

    assert op.siscomex_value == pytest.approx(expected_siscomex)
    assert op.merchant_marine_tax == pytest.approx(expected_merchant_marine)
    assert item_a.siscomex_value == pytest.approx(0.0)
    assert item_b.siscomex_value == pytest.approx(0.0)
    assert order.total_handling == pytest.approx(expected_brazil_man_total)
    assert item_a.handling_cost == pytest.approx(expected_brazil_man_total / 2)
    assert item_b.handling_cost == pytest.approx(expected_brazil_man_total / 2)
