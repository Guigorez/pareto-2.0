from app.modules.purchase.schemas import PurchaseItemCreate
import json
from pydantic import ValidationError

payload = {
    "product_name": "Test",
    "product_sku": "",
    "photo_url": "",
    "ncm_code": "1234",
    "description": "",
    "supplier": "",
    "quantity": 10,
    "unit_fob": 10.5,
    "unit_exw": 10.5,
    "quantity_per_carton": 1,
    "carton_length": 1,
    "carton_width": 1,
    "carton_height": 1,
    "carton_net_weight": 1,
    "carton_gross_weight": 1,
    "sale_price": 100.0,
    "voltage_mode": "single",
    "voltage": "127V",
    "sku_127v": "",
    "sku_220v": "",
    "sku_bivolt": "",
    "order_id": 1,
    "variants": None
}

try:
    item = PurchaseItemCreate(**payload)
    print("Success")
except ValidationError as e:
    print(e.json())
