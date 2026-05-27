import requests
import json

payload = {
    "operation_params": {
        "name": "Simulação Rápida",
        "exchange_rate": 5.50,
        "freight_value": 3000,
        "insurance_value": 0,
        "thc_value": 0,
        "siscomex_value": 0,
        "extra_cost": 0,
        "freight_agent_fee": 0,
        "merchant_marine_tax": 0,
        "storage_fee": 0,
        "li_licensing_fee": 0,
        "li_emission_fee": 0,
        "pro_employment_fund": 0,
        "customs_broker_fee": 0,
        "national_transport_cost": 0,
        "lisa_reception_fee": 0,
        "icms_fixed_cost": 12,
        "inspection_fee": 0,
        "advisory_fee": 0
    },
    "items": [
        {
            "product_name": "Novo Produto Teste",
            "ncm_code": "8516.79.90",
            "quantity": 1000,
            "unit_fob": 10.00,
            "carton_cbm": None,
            "carton_length": None,
            "carton_width": None,
            "carton_height": None,
            "carton_net_weight": None,
            "carton_gross_weight": None,
            "quantity_per_carton": 10,
            "sale_price": 150.00,
            "voltage_mode": "single"
        }
    ]
}

headers = {
    "Content-Type": "application/json",
    "X-Company-Slug": "guigorez-pareto-2-0" # Or whatever slug is in active use
}

try:
    print("Sending POST request to simulate...")
    # First let's try with /api/v1/purchase/simulate
    r = requests.post("http://localhost:8000/api/v1/purchase/simulate", json=payload, headers=headers)
    print("Status:", r.status_code)
    try:
        print("Response:", json.dumps(r.json(), indent=2))
    except Exception:
        print("Raw response:", r.text)
except Exception as e:
    print("Request failed:", e)
