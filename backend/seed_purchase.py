
import asyncio
import sys
import os

# Ensure backend is in path
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from app.core.database import async_session_factory
from app.modules.purchase.models import PurchaseOrder, PurchaseItem, NcmTax, ImportCost
from app.modules.purchase import service

async def seed_data():
    async with async_session_factory() as db:
        print("Seeding NCMs...")
        # Create NCMs from Spreadsheet
        ncms = [
            {"ncm_code": "3926.90.90", "ii_rate": 0.10, "ipi_rate": 0.10, "pis_rate": 0.0365, "cofins_rate": 0.1712, "description": "Plastic Articles"}, # Example rates
            {"ncm_code": "8215.20.00", "ii_rate": 0.14, "ipi_rate": 0.10, "pis_rate": 0.0365, "cofins_rate": 0.1712, "description": "Tableware"},
            {"ncm_code": "6911.10.10", "ii_rate": 0.12, "ipi_rate": 0.10, "pis_rate": 0.0365, "cofins_rate": 0.1712, "description": "Ceramic Tableware"},
            {"ncm_code": "8211.91.00", "ii_rate": 0.14, "ipi_rate": 0.10, "pis_rate": 0.0365, "cofins_rate": 0.1712, "description": "Knives"},
        ]
        
        for ncm_data in ncms:
            existing = await service.get_ncm_tax_by_code(db, ncm_data["ncm_code"])
            if not existing:
                await service.create_ncm_tax(db, service.NcmTaxCreate(**ncm_data))
                print(f"Created NCM {ncm_data['ncm_code']}")
        
        print("Seeding Import Costs...")
        costs = [
            {"name": "Armazenagem", "value": 850.00, "is_percentage": False, "currency": "BRL"},
            {"name": "Despachante", "value": 1200.00, "is_percentage": False, "currency": "BRL"},
            {"name": "Frete Interno", "value": 2500.00, "is_percentage": False, "currency": "BRL"},
            {"name": "Terminal Handling", "value": 900.00, "is_percentage": False, "currency": "BRL"},
        ]
        
        for cost_data in costs:
            # Check if exists (naive check by name for seed)
            # In real app verify ID. For now just create.
            pass 
            # Actually service.create_import_cost might define duplicates if we run twice?
            # Let's clean up or just ignore for now.
            try:
                await service.create_import_cost(db, service.ImportCostCreate(**cost_data))
                print(f"Created Cost {cost_data['name']}")
            except Exception:
                pass


        print("Creating Purchase Order...")
        order_in = service.PurchaseOrderCreate(
            name="IMP-2024-X89",
            description="Runchen Homeware Collection - Container Mix",
            status="Draft",
            supplier="Runchen HC",
            exchange_rate=5.15 # Example USD rate
        )
        
        order = await service.create_order(db, order_in)
        print(f"Created Order {order.id} - {order.name}")
        
        print("Adding Items...")
        items_data = [
            {
                "product_name": "Garrafa Termica 500ml",
                "ncm_code": "3926.90.90",
                "quantity": 1200,
                "unit_exw": 2.50,
                "unit_fob": 2.65,
                "quantity_per_carton": 24,
                "carton_length": 0.50,
                "carton_width": 0.40,
                "carton_height": 0.30,
                "carton_gross_weight": 12.5,
                "sale_price": 45.90
            },
            {
                "product_name": "Jogo de Facas Chef",
                "ncm_code": "8211.91.00",
                "quantity": 500,
                "unit_exw": 8.00,
                "unit_fob": 8.20,
                "quantity_per_carton": 12,
                "carton_length": 0.40,
                "carton_width": 0.30,
                "carton_height": 0.25,
                "carton_gross_weight": 8.0,
                "sale_price": 129.90
            },
            {
                "product_name": "Prato Cerâmica 27cm",
                "ncm_code": "6911.10.10",
                "quantity": 2000,
                "unit_exw": 1.80,
                "unit_fob": 1.95,
                "quantity_per_carton": 10,
                "carton_length": 0.30,
                "carton_width": 0.30,
                "carton_height": 0.20,
                "carton_gross_weight": 15.0,
                "sale_price": 39.90
            }
        ]
        
        for item_data in items_data:
            await service.create_purchase_item(db, service.PurchaseItemCreate(order_id=order.id, **item_data))
            print(f"Added item {item_data['product_name']}")
            
        print("Recalculating Order...")
        await service.recalculate_order(db, order.id)
        print("Done!")

if __name__ == "__main__":
    if sys.platform == "win32":
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(seed_data())
