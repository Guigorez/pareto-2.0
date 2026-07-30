import asyncio
import json
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker
from sqlalchemy import select

from app.modules.purchase.models import ImportOperation, OperationDefinitiveCost, PurchaseOrder, PurchaseItem

DATABASE_URL = "postgresql+asyncpg://postgres:postgres@localhost:5432/pareto"

async def main():
    engine = create_async_engine(DATABASE_URL)
    async_session = sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)

    async with async_session() as session:
        # Find operation 24 (or the last one)
        op_res = await session.execute(select(ImportOperation).order_by(ImportOperation.id.desc()).limit(1))
        op = op_res.scalars().first()
        
        if op:
            print(f"Operation ID: {op.id}, Name: {op.name}, Mode: {op.calculation_mode}")
            
            def_res = await session.execute(select(OperationDefinitiveCost).where(OperationDefinitiveCost.operation_id == op.id))
            def_cost = def_res.scalars().first()
            if def_cost:
                print(f"Definitive Cost Exists: ID {def_cost.id}")
                from app.modules.purchase.service import calculate_definitive_total
                total = calculate_definitive_total(def_cost)
                print(f"Definitive Total: {total}")
            else:
                print("No Definitive Cost found for this operation.")
                
            # check items
            items_res = await session.execute(select(PurchaseItem).where(PurchaseItem.operation_id == op.id))
            items = items_res.scalars().all()
            for i in items[:2]:
                print(f"Item: {i.product_name}, Unit Import Cost: {i.unit_import_cost}, MC%: {i.margin_no_difal_percent}")

if __name__ == "__main__":
    asyncio.run(main())
