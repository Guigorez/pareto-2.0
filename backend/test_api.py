import asyncio
from httpx import AsyncClient
from app.main import app
from app.modules.purchase.schemas import PurchaseItemCreate

async def main():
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

    async with AsyncClient(app=app, base_url="http://test") as ac:
        # Mocking the dependency to provide a company
        response = await ac.post("/purchase/products/catalog", json=payload, headers={"company_id": "1"})
        print(response.status_code)
        print(response.json())

if __name__ == "__main__":
    asyncio.run(main())
