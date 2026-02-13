
import asyncio
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.database import get_async_session
from app.modules.purchase.models import SiscomexTax
from sqlalchemy.future import select

def calculate_siscomex_fee(n: int) -> float:
    """
    Exact increments from image:
    1: 214.50
    2: +29.50 (244.00)
    3-5: +23.60 each (314.80 at 5)
    6-10: +17.70 each (403.30 at 10)
    11-20: +11.80 each (521.30 at 20)
    21-50: +5.90 each (698.30 at 50)
    51-100: +2.95 each (845.80 at 100)
    """
    if n <= 0: return 0.0
    fee = 214.50
    if n >= 2:
        fee += 29.50
    if n >= 3:
        fee += (min(n, 5) - 2) * 23.60
    if n >= 6:
        fee += (min(n, 10) - 5) * 17.70
    if n >= 11:
        fee += (min(n, 20) - 10) * 11.80
    if n >= 21:
        fee += (min(n, 50) - 20) * 5.90
    if n >= 51:
        fee += (n - 50) * 2.95
        
    return round(fee, 2)

async def seed():
    async for db in get_async_session():
        print("Seeding Siscomex Fee Scale (1 to 100 NCMS)...")
        for i in range(1, 101):
            val = calculate_siscomex_fee(i)
            # Check if exists
            result = await db.execute(select(SiscomexTax).where(SiscomexTax.num_ncms == i))
            existing = result.scalars().first()
            if not existing:
                tax = SiscomexTax(num_ncms=i, value=val)
                db.add(tax)
            else:
                existing.value = val
                db.add(existing)
        
        await db.commit()
        print("Done!")
        break

if __name__ == "__main__":
    asyncio.run(seed())
