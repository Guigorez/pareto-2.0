import asyncio
from app.core.database import async_session_factory
from app.modules.purchase.models import NcmTax
from sqlalchemy import select, func

async def check_ncms():
    async with async_session_factory() as db:
        result = await db.execute(select(func.count(NcmTax.id)))
        count = result.scalar()
        print(f"Total NCMs in DB: {count}")
        
        if count > 0:
            stmt = select(NcmTax).limit(5)
            res = await db.execute(stmt)
            ncms = res.scalars().all()
            for n in ncms:
                print(f"- {n.ncm_code}: {n.description}")

if __name__ == "__main__":
    asyncio.run(check_ncms())
