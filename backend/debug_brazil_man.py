import asyncio
import sys
import os

sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from app.db.session import SessionLocal
from app.modules.purchase.service import recalculate_order
from sqlalchemy import select, text
from app.modules.purchase.models import PurchaseImportOperation

async def run():
    async with SessionLocal() as db:
        await recalculate_order(db, 20)
        
        res = await db.execute(select(PurchaseImportOperation).where(PurchaseImportOperation.id==13))
        op = res.scalars().first()
        print(f"Storage: {op.storage_fee}")
        print(f"Freight Agent: {op.freight_agent_fee}")
        print(f"LI Lic: {op.li_licensing_fee}")
        print(f"LI Emis: {op.li_emission_fee}")
        print(f"Pro Emp: {op.pro_employment_fund}")
        print(f"LISA: {op.lisa_reception_fee}")
        print(f"Insp: {op.inspection_fee}")
        print(f"Broker: {op.customs_broker_fee}")
        print(f"Advisory: {op.advisory_fee}")
        print(f"Merchant Marine: {op.merchant_marine_tax}")
        print(f"National Transport: {op.national_transport_cost}")
        
        r = await db.execute(text("SELECT SUM(handling_cost) FROM purchase_item WHERE order_id=20"))
        print(f"Total Brazil Man for Order 20: {r.scalar()}")

asyncio.run(run())
