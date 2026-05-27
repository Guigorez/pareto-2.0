import asyncio
import httpx
import sys

async def test_endpoint():
    url = "http://localhost:8000/api/v1/purchase/products/catalog"
    payload = {
        "product_name": "Test Product API",
        "ncm_code": "8516.79.90",
        "supplier": "",
        "description": "",
        "quantity": 13500,
        "unit_fob": 10.00,
        "quantity_per_carton": 10,
        "carton_length": 50,
        "carton_width": 40,
        "carton_height": 25,
        "carton_net_weight": 12.0,
        "carton_gross_weight": 13.5,
        "sale_price": 150.00,
        "voltage_mode": "single"
    }
    headers = {
        "x-company-slug": "teste",
        "Content-Type": "application/json"
    }
    
    async with httpx.AsyncClient() as client:
        try:
            print(f"POSTing to {url}...")
            response = await client.post(url, json=payload, headers=headers, timeout=10.0)
            print(f"Status Code: {response.status_code}")
            print(f"Headers: {response.headers}")
            print(f"Body: {response.text}")
        except Exception as e:
            print(f"Exception occurred: {e}")

if __name__ == "__main__":
    asyncio.run(test_endpoint())
