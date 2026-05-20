import asyncio
import os
import sys
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker
from sqlalchemy import select
from sqlalchemy.orm import selectinload

# Add the backend directory to sys.path
sys.path.append(os.path.abspath(r'C:\Users\MatheusSampaio\Documents\Pareto 2.0\backend'))

from app.core.config import settings
from app.modules.purchase.models import ImportOperation, PurchaseOrder, PurchaseItem

async def test_get_operation(op_id: int, company_id: int):
    print(f"Testing get_operation logic for ID: {op_id}, Company: {company_id}")
    
    db_url = settings.DATABASE_URL
    if "?" in db_url: db_url = db_url.split("?")[0]
    if db_url.startswith("postgresql://"):
        db_url = db_url.replace("postgresql://", "postgresql+asyncpg://")
    
    engine = create_async_engine(db_url)
    async_session = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    
    async with async_session() as db:
        try:
            from sqlalchemy import text
            await db.execute(text("SET search_path TO guigorez, public"))
            
            stmt = select(ImportOperation).where(
                ImportOperation.id == op_id, 
                ImportOperation.company_id == company_id
            ).options(
                selectinload(ImportOperation.containers).selectinload(PurchaseOrder.items).selectinload(PurchaseItem.variants)
            )
            result = await db.execute(stmt)
            operation = result.scalars().first()
            
            if not operation:
                print("Operation not found")
                return

            print(f"Operation Name: {operation.name}")
            
            # Test serialization (simulating FastAPI response_model)
            from app.modules.purchase.schemas import ImportOperationResponse
            
            # Sanitize datetimes (as done in router)
            from datetime import datetime
            def _sanitize(obj):
                for attr, val in obj.__dict__.items():
                    if isinstance(val, datetime) and val.tzinfo is not None:
                        setattr(obj, attr, val.replace(tzinfo=None))
            
            _sanitize(operation)
            for c in operation.containers:
                _sanitize(c)
                for item in c.items:
                    _sanitize(item)
                    for v in item.variants:
                        _sanitize(v)
            
            print("Validation start...")
            resp = ImportOperationResponse.model_validate(operation)
            print("Validation success!")
            print(f"JSON Output Preview: {resp.model_dump_json()[:200]}...")
            
        except Exception as e:
            print(f"FAILED: {type(e).__name__}: {str(e)}")
            import traceback
            traceback.print_exc()
        finally:
            await engine.dispose()

if __name__ == "__main__":
    # Operation 7 belongs to CompanyID 2
    asyncio.run(test_get_operation(7, 2))
