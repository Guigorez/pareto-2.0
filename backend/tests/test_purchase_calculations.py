import pytest

from app.modules.purchase.models import (
    ImportOperation,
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
    
    print("DEBUG Dump:")
    print(f"Order: total_products_value={order.total_products_value}, total_cif={order.total_cif}, exchange_rate={order.exchange_rate}")
    print(f"Item: unit_fob={item.unit_fob}, total_fob={item.total_fob}, payment_exw={item.payment_exw}, customs_value={item.customs_value}, freight_di={item.freight_di}, insurance_di={item.insurance_di}")
    
    assert order.total_cif > 0.0, f"Total CIF is 0! {order.total_cif}"
    assert item.freight_di > 0.0
    assert item.customs_value > 0.0
