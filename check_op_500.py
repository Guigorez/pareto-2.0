import asyncio
import sys
import os

# Add backend to path
sys.path.append(os.path.join(os.getcwd(), 'backend'))

from sqlalchemy import select
from sqlalchemy.orm import selectinload
from app.core.database import get_async_session
from app.modules.purchase.models import ImportOperation, PurchaseOrder, PurchaseItem, PurchaseItemVariant
from app.modules.purchase.schemas import ImportOperationResponse

async def check():
    async for db in get_async_session():
        # Get the latest operation or a specific one if needed
        stmt = select(ImportOperation).order_by(ImportOperation.id.desc()).limit(1).options(
            selectinload(ImportOperation.containers).selectinload(PurchaseOrder.items).selectinload(PurchaseItem.variants)
        )
        result = await db.execute(stmt)
        op = result.scalars().first()
        
        if not op:
            print("No operation found")
            return

        print(f"Checking Operation ID: {op.id}")
        
        try:
            # Try to validate with Pydantic
            response = ImportOperationResponse.from_orm(op)
            print("Pydantic validation: SUCCESS")
            # print(response.json(indent=2))
        except Exception as e:
            print(f"Pydantic validation: FAILED")
            print(f"Error: {e}")
            
        break

if __name__ == "__main__":
    asyncio.run(check())
