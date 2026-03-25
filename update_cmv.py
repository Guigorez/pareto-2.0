import asyncio
import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), 'backend')))

from app.core.database import async_session_factory
from app.modules.inventory.models import Inventory
from sqlalchemy import select

costs_to_update = [
    ("Fritadeira Air Fryer 12L 10 em 1 RC008 NOVOON - 127V", 276.21),
    ("Fritadeira Air Fryer 12L 10 em 1 RC008 NOVOON - 220v", 283.59),
    ("Fritadeira Air Fryer 4.5L 7 em 1 RA430DV NOVOON - 127v", 123.91),
    ("Fritadeira Air Fryer 4.5L 7 em 1 RA430DV NOVOON - 220v", 121.06),
    ("Novoon Mixer FY-801C 400W 127V", 54.10),
    ("Novoon Mixer FY-801C 600W 220V", 54.10),
    ("Novoon Mixer FY-801C 400W 127V com Kit 3 Acessórios", 77.00),
    ("Novoon Mixer FY-801C 600W 220V com Kit 3 Acessórios", 77.00),
    ("Novoon Mixer FY-7019A 250W 127V", 39.64),
    ("Novoon Mixer FY-7019A 400W 220V", 39.64),
    ("Novoon Mixer FY-7019A 250W 127V com Kit 3 Acessórios", 62.37),
    ("Novoon Mixer FY-7019A 400W 220V com Kit 3 Acessórios", 62.37),
    ("Novoon Air Fryer 2.5L RA311M 1000W 127V", 77.10),
    ("Novoon Air Fryer 2.5L RA311M 1000W 220V", 77.10),
    ("Novoon Air Fryer 8L RA861D 1800W 127V", 150.49),
    ("Novoon Air Fryer 8L RA861D 1800W 220V", 150.49),
    ("Novoon Air Fryer 4.5L RA430M 1400W 127V", 100.50),
    ("Novoon Air Fryer 4.5L RA430M 1400W 220V", 100.50),
    ("Novoon Air Fryer 2L RA220M 800W 127V", 71.70),
    ("Novoon Air Fryer 2L RA220M 800W 220V", 71.70),
]

async def update_costs():
    async with async_session_factory() as session:
        updated_count = 0
        for name, cost in costs_to_update:
            # We use ilike to be safe, search for any items that match this name
            stmt = select(Inventory).where(Inventory.product_name.ilike(f"%{name.strip()}%"))
            result = await session.execute(stmt)
            items = result.scalars().all()
            
            if items:
                for item in items:
                    print(f"Updating '{item.product_name}' (ID: {item.material_id}) to R$ {cost}")
                    item.cost_price = cost
                    session.add(item)
                    updated_count += 1
            else:
                print(f"WARNING: No matches found for '{name}'")
        
        await session.commit()
        print(f"\nFinalized: {updated_count} records updated in the inventory table.")

if __name__ == '__main__':
    asyncio.run(update_costs())
