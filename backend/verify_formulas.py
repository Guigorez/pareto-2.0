import asyncio
import os
import sys
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.database import async_engine
from app.modules.purchase.models import PurchaseItem, PurchaseOrder
from app.modules.purchase.service import update_purchase_item, recalculate_order
from app.modules.purchase.schemas import PurchaseItemUpdate

async def test():
    async with AsyncSession(async_engine) as db:
        # Get item 1
        res = await db.execute(select(PurchaseItem).where(PurchaseItem.id == 1))
        item = res.scalar_one_or_none()
        if not item:
            print("Item 1 not found")
            return
            
        print(f"--- BEFORE ---")
        print(f"Product: {item.product_name}")
        print(f"Unit FOB: {item.unit_fob}")
        print(f"Unit EXW: {item.unit_exw}")
        print(f"Customs Value: {item.customs_value}")
        print(f"Handling (Brazil Man): {item.handling_cost}")
        print(f"Payment EXW: {item.payment_exw}")
        
        # Trigger Recalculation by touching the item
        # We also want to ensure weights are calc'd. Let's set carton weights.
        # quantity=1000, quantity_per_carton=10 -> 100 cartons.
        # carton_net=10kg -> unit_net = 1kg.
        
        data = PurchaseItemUpdate(
            quantity=1000,
            quantity_per_carton=10,
            carton_net_weight=10.0,
            carton_gross_weight=11.0,
            unit_fob=10.0 # $10 FOB
        )
        
        print(f"\nUPDATING Item with Qty=1000, FOB=$10, CTN NW=10kg/10u...")
        await update_purchase_item(db, item.order_id, item.id, data)
        await db.refresh(item)
        
        print(f"\n--- AFTER CALCULATIONS ---")
        print(f"Unit FOB: {item.unit_fob}")
        print(f"Unit EXW (Should be 3.0): {item.unit_exw}")
        print(f"Total FOB (1000*10): {item.total_fob}")
        print(f"Payment EXW (1000*3): {item.payment_exw}")
        
        print(f"\n--- WEIGHTS ---")
        print(f"Unit NW (Should be 1.0): {item.unit_net_weight}")
        print(f"Unit GW (Should be 1.1): {item.unit_gross_weight}")
        print(f"Total NW (1000*1): {item.total_net_weight}")
        
        print(f"\n--- CUSTOMS & TAXES ---")
        print(f"Customs Value: {item.customs_value}")
        print(f"% CSTM VALUE: {item.customs_value_percent}")
        print(f"II Value: {item.ii_value}")
        print(f"IPI Value: {item.ipi_value}")
        
        print(f"\n--- HANDLING (BRAZIL MAN) ---")
        print(f"Handling Cost: {item.handling_cost}")
        
        # Validation checks
        if abs(item.unit_exw - 3.0) < 0.01:
            print("✅ Unit EXW is correct (30% of FOB)")
        else:
            print(f"❌ Unit EXW INCORRECT: {item.unit_exw}")

        if abs(item.unit_net_weight - 1.0) < 0.01:
            print("✅ Unit Net Weight is correct")
        else:
             print(f"❌ Unit Net Weight INCORRECT: {item.unit_net_weight}")
             
        if item.customs_value_percent > 0:
            print(f"✅ % Customs Value populated: {item.customs_value_percent}")
        else:
            print(f"❌ % Customs Value IS ZERO")

if __name__ == "__main__":
    sys.path.append(os.getcwd())
    asyncio.run(test())
