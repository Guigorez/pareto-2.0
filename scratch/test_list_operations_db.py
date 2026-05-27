import asyncio
import sys
from pathlib import Path

# Add backend directory to path
sys.path.append(str(Path(__file__).parent.parent / "backend"))

from app.core.database import init_db, async_session_factory
from app.modules.purchase.models import ImportOperation, PurchaseOrder, PurchaseItem
from app.modules.purchase.router_operation import _sanitize_datetimes
from sqlalchemy import select
from sqlalchemy.orm import selectinload

async def main():
    await init_db()
    
    async with async_session_factory() as db:
        try:
            # Query all companies first
            from app.core.company import Company
            res_comp = await db.execute(select(Company))
            companies = res_comp.scalars().all()
            print(f"COMPANIES IN DB ({len(companies)}):")
            for comp in companies:
                print(f" - ID: {comp.id}, Slug: {comp.slug}, Name: {comp.name}")
            
            # Let's query operations for the first active company
            if companies:
                company_id = companies[0].id
                print(f"\nQuerying operations for Company ID: {company_id}...")
                
                stmt = select(ImportOperation).where(ImportOperation.company_id == company_id).options(
                    selectinload(ImportOperation.containers).selectinload(PurchaseOrder.items).selectinload(PurchaseItem.variants)
                ).order_by(ImportOperation.created_at.desc())
                
                result = await db.execute(stmt)
                ops = result.scalars().all()
                print(f"Retrieved {len(ops)} operations.")
                
                for op in ops:
                    print(f"Operation: {op.id} - {op.name}")
                    _sanitize_datetimes(op)
                    for container in op.containers:
                        print(f"  Container: {container.id} - {container.name}")
                        _sanitize_datetimes(container)
                        for item in container.items:
                            print(f"    Item: {item.id} - {item.product_name}")
                            _sanitize_datetimes(item)
                            for v in item.variants:
                                print(f"      Variant: {v.id} - {v.voltage}")
                                _sanitize_datetimes(v)
                                
            print("\nDatabase query succeeded without issues!")
        except Exception as e:
            import traceback
            print("ERROR:")
            traceback.print_exc()

if __name__ == "__main__":
    asyncio.run(main())
