import json
from app.modules.purchase.schemas import PurchaseItemCreate
from pydantic import ValidationError

payload = {
    "product_name": "Test",
    "ncm_code": "8516.79.90",
    "supplier": "",
    "description": "",
    "quantity": 10,
    "unit_fob": 10.0,
    "quantity_per_carton": 1,
    "carton_length": 1,
    "carton_width": 1,
    "carton_height": 1,
    "carton_net_weight": 1,
    "carton_gross_weight": 1,
    "sale_price": 100,
    "voltage_mode": "single",
    "voltage": "220V"
}

try:
    obj = PurchaseItemCreate(**payload)
    print("Success:")
    print(obj.model_dump())
except ValidationError as e:
    print("Validation Error:")
    print(e.json())
