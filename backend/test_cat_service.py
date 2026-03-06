import asyncio
from app.core.database import async_session_factory
from app.modules.finance.services import CategoryService
from app.modules.finance.schemas import CategoryCreate
from app.modules.finance.models import FinancialCategory
from sqlmodel import select

async def test():
    async with async_session_factory() as session:
        # Create a test category
        cat_in = CategoryCreate(name="Teste Debug", color="#FF0000")
        cat = await CategoryService.create_category(session, cat_in, company_id=1)
        print(f"Created category with ID: {cat.id}")
        
        # List all
        result = await session.execute(select(FinancialCategory))
        cats = result.scalars().all()
        print(f"Total categories in session: {len(cats)}")
        for c in cats:
            print(f"ID: {c.id}, Name: {c.name}")

if __name__ == "__main__":
    asyncio.run(test())
