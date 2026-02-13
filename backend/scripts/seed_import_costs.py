
import asyncio
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.database import get_async_session
from app.modules.purchase.models import ImportCost
from sqlalchemy.future import select

# Default costs from typical spreadsheet patterns
initial_costs = [
    {
        "name": "Frete Marítimo",
        "value": 56000.0,
        "is_percentage": False,
        "currency": "BRL",
        "description": "Valor total estimado do frete do contêiner"
    },
    {
        "name": "Seguro Internacional",
        "value": 0.001,
        "is_percentage": True,
        "currency": "BRL",
        "description": "Taxa de seguro aplicada sobre o valor FOB (0.1%)"
    },
    {
        "name": "Taxa Siscomex Base",
        "value": 214.50,
        "is_percentage": False,
        "currency": "BRL",
        "description": "Tarifa básica da DI / Siscomex"
    },
    {
        "name": "Capatazia / THC",
        "value": 1200.0,
        "is_percentage": False,
        "currency": "BRL",
        "description": "Taxas de movimentação no porto"
    },
    {
        "name": "Taxa de Manuseio",
        "value": 500.0,
        "is_percentage": False,
        "currency": "BRL",
        "description": "Handling and documentation fees"
    }
]

async def seed():
    async for db in get_async_session():
        print("Seeding Global Import Costs...")
        for data in initial_costs:
            # Check if exists by name
            result = await db.execute(select(ImportCost).where(ImportCost.name == data["name"]))
            existing = result.scalars().first()
            if not existing:
                cost = ImportCost(**data)
                db.add(cost)
            else:
                for key, value in data.items():
                    setattr(existing, key, value)
                db.add(existing)
        
        await db.commit()
        print("Done!")
        break

if __name__ == "__main__":
    asyncio.run(seed())
