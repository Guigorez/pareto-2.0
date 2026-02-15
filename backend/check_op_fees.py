import asyncio
from app.core.database import async_session_factory
from app.modules.purchase.models import ImportOperation, PurchaseOrder
from sqlalchemy import select

async def check_op_fees():
    async with async_session_factory() as db:
        order_stmt = select(PurchaseOrder).where(PurchaseOrder.id == 1)
        order_res = await db.execute(order_stmt)
        order = order_res.scalars().first()
        if not order or not order.operation_id:
            print("Order 1 has no operation.")
            return
        
        op_stmt = select(ImportOperation).where(ImportOperation.id == order.operation_id)
        op_res = await db.execute(op_stmt)
        op = op_res.scalars().first()
        if op:
            print(f"Operation: {op.name} (ID: {op.id})")
            print(f"  Storage: {op.storage_fee}")
            print(f"  Freight Agent: {op.freight_agent_fee}")
            print(f"  Broker: {op.customs_broker_fee}")
            print(f"  Inspection: {op.inspection_fee}")
            print(f"  Advisory: {op.advisory_fee}")

if __name__ == "__main__":
    asyncio.run(check_op_fees())
