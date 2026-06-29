import asyncio
import os
import sys
sys.path.append(os.getcwd())
from sqlalchemy import select
from app.core.database import get_async_session
from app.modules.finance.marketplace.models import MarketplaceSalesUpload
from app.modules.finance.marketplace.services import MarketplaceService

async def main():
    async for session in get_async_session():
        # Get Amazon uploads
        stmt = select(MarketplaceSalesUpload).where(MarketplaceSalesUpload.marketplace == 'amazon').order_by(MarketplaceSalesUpload.created_at.desc())
        res = await session.execute(stmt)
        uploads = list(res.scalars().all())
        print(f"Total Amazon uploads: {len(uploads)}")
        
        for u in uploads:
            print(f"\n--- Amazon Upload ID {u.id} Preview ---")
            try:
                preview = await MarketplaceService.get_consolidation_preview(
                    session=session,
                    upload_id=u.id,
                    company_id=u.company_id
                )
                print(f"Matched sales: {len(preview.matched)}")
                for m in preview.matched[:5]:
                    print(f"  Sale ID: {m.sale_id} | ERP Order: {m.erp_order_id}")
                    print(f"    Estimated Freight: {m.estimated_freight} | Real Freight: {m.real_freight} | Delta: {m.freight_delta}")
                    for item in m.items:
                        print(f"      Item SKU: {item.sku} | Est Comm: {item.estimated_commission} | Real Comm: {item.real_commission} | Delta: {item.commission_delta}")
            except Exception as e:
                print(f"  Error: {e}")
            break

if __name__ == "__main__":
    asyncio.run(main())
