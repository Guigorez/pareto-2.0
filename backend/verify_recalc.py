import asyncio
from app.core.database import async_session_factory
from app.modules.purchase.service import recalculate_order
from app.modules.purchase.models import PurchaseOrder, ImportOperation
from sqlalchemy import select

async def verify_recalc():
    async with async_session_factory() as db:
        # Get Order 1
        stmt = select(PurchaseOrder).where(PurchaseOrder.id == 1)
        res = await db.execute(stmt)
        order = res.scalars().first()
        
        if not order:
            print("Order 1 not found")
            return

        print(f"Order: {order.name}, Operation ID: {order.operation_id}")
        
        if not order.operation_id or order.operation_id == 0:
            print("Order has no valid Operation. Linking to Operation ID 1...")
            order.operation_id = 1
            db.add(order)
            await db.commit()
            await db.refresh(order)
        
        if order.operation_id:
            op_stmt = select(ImportOperation).where(ImportOperation.id == order.operation_id)
            op_res = await db.execute(op_stmt)
            op = op_res.scalars().first()
            if op:
                print(f"Updating Operation {op.name}: Inspection Fee -> 5000 USD, Rate -> 1.0")
                op.inspection_fee = 5000.0
                op.exchange_rate = 1.0 # Force rate to 1.0 for easy math
                # clear legacy extra cost if it exists in DB schema (it might still exist physically)
                # op.extra_operational_cost = 0.0 
                db.add(op)
                await db.commit()
                await db.refresh(op)
        
        print(f"Recalculating Order: {order.name} (ID: {order.id})")
        updated_order = await recalculate_order(db, order.id)
        
        if updated_order:
            total_percent = 0.0
            total_extra = 0.0
            print("-" * 100)
            print(f"{'Item':<20} | {'Ent.Inv':<12} | {'%':<6} | {'Extra':<10} | {'FCA':<8} | {'TTL Extra':<10}")
            print("-" * 100)
            for i in updated_order.items:
                total_percent += i.enter_invoice_percent
                total_extra += i.extra_cost
                print(f"{i.product_name[:20]:<20} | {i.enter_invoice:<12.2f} | {i.enter_invoice_percent:<6.2%} | {i.extra_cost:<10.2f} | {i.fca_cost:<8.2f} | {i.total_extra_cost:<10.2f}")
            print("-" * 100)
            print(f"Total Percent: {total_percent:.2%}")
            print(f"Total Extra Allocated: {total_extra:.2f} (Should be close to 5000)")

if __name__ == "__main__":
    asyncio.run(verify_recalc())
