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
        # Get Magalu uploads
        stmt = select(MarketplaceSalesUpload).where(MarketplaceSalesUpload.marketplace == 'magalu').order_by(MarketplaceSalesUpload.created_at.desc())
        res = await session.execute(stmt)
        uploads = list(res.scalars().all())
        print(f"Total Magalu uploads in DB: {len(uploads)}")
        for u in uploads:
            print(f"Upload ID: {u.id} | Filename: {u.original_filename} | Total Records: {u.total_records} | Company ID: {u.company_id}")
            try:
                preview = await MarketplaceService.get_consolidation_preview(
                    session=session,
                    upload_id=u.id,
                    company_id=u.company_id
                )
                print(f"  Preview match results:")
                print(f"    Total Records: {preview.total_records}")
                print(f"    Matched: {len(preview.matched)}")
                print(f"    Unmatched Sales: {len(preview.unmatched_sales)}")
                print(f"    Unmatched Records: {len(preview.unmatched_records)}")
            except Exception as e:
                print(f"  Error getting preview: {e}")
        break

if __name__ == "__main__":
    asyncio.run(main())
