import asyncio
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker
from sqlalchemy import select

from app.modules.purchase.models import ImportOperation, PurchaseItem
from app.modules.purchase.service import recalculate_operation

DATABASE_URL = "postgresql+asyncpg://postgres:postgres@localhost:5432/pareto"

async def main():
    engine = create_async_engine(DATABASE_URL)
    async_session = sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)

    async with async_session() as session:
        op_res = await session.execute(select(ImportOperation).order_by(ImportOperation.id.desc()).limit(1))
        op = op_res.scalars().first()
        
        if op:
            print(f"Recalculating Operation ID: {op.id}")
            await recalculate_operation(session, op.id)
            await session.commit()
            print("Recalculation successful.")
            
            # Check a few items
            items_res = await session.execute(select(PurchaseItem).where(PurchaseItem.operation_id == op.id))
            items = items_res.scalars().all()
            for i in items[:3]:
                print(f"Item: {i.product_name}")
                print(f"  MC% CBM c/ Difal: {i.mc_cbm_com_difal_percent}")
                print(f"  MC% CBM s/ Difal: {i.mc_cbm_sem_difal_percent}")
                print(f"  Unit Import Cost CBM: {i.unit_import_cost_cbm}")
                print(f"  Recup Impostos CBM: {i.recup_impostos_cbm}")

if __name__ == "__main__":
    asyncio.run(main())
