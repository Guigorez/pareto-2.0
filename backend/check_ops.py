import asyncio
from sqlalchemy import select
from app.core.database import async_session_factory as SessionLocal
from app.modules.purchase.models import ImportOperation
from app.core.company import Company

async def main():
    async with SessionLocal() as db:
        res = await db.execute(select(ImportOperation.id, ImportOperation.name, ImportOperation.company_id))
        ops = res.all()
        for op in ops:
            print(f"Op: {op.id} - {op.name} - Company: {op.company_id}")
        
        res = await db.execute(select(Company.id, Company.slug, Company.name))
        comps = res.all()
        for c in comps:
            print(f"Comp: {c.id} - {c.slug} - {c.name}")

asyncio.run(main())
