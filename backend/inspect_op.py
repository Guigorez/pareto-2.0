import asyncio
from sqlalchemy import select
from app.core.database import async_engine
from app.modules.purchase.models import ImportOperation, PurchaseOrder, PurchaseItem
from app.modules.purchase.service import recalculate_order
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

async def d():
    async with AsyncSession(async_engine) as db:
        res_ops = await db.execute(select(ImportOperation))
        ops = res_ops.scalars().all()
        print(f"TOTAL OPERATIONS FOUND: {len(ops)}")
        for op in ops:
            print(f"\nOPERATION: {op.name} (ID: {op.id})")
            
            res_orders = await db.execute(select(PurchaseOrder).where(PurchaseOrder.operation_id == op.id))
            orders = res_orders.scalars().all()
            print(f"  CONTAINERS: {len(orders)}")
            for o in orders:
                print(f"    Recalculating {o.name}...")
                await recalculate_order(db, o.id)
                await db.refresh(o)
                print(f"    - {o.name} (Handling: {o.total_handling}, CIF: {o.total_cif})")

if __name__ == "__main__":
    asyncio.run(d())
