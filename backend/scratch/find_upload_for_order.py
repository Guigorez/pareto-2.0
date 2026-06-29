import asyncio
import os
import sys
sys.path.append(os.getcwd())
from sqlalchemy import select
from app.core.database import get_async_session
from app.modules.finance.marketplace.models import MarketplaceSalesRecord, MarketplaceSalesUpload

async def main():
    target_id = "2602097U6797S3"
    async for session in get_async_session():
        stmt = select(MarketplaceSalesRecord).where(MarketplaceSalesRecord.order_id == target_id)
        res = await session.execute(stmt)
        records = list(res.scalars().all())
        print(f"Found {len(records)} records in MarketplaceSalesRecord for order '{target_id}'")
        for r in records:
            # Get upload details
            upload_stmt = select(MarketplaceSalesUpload).where(MarketplaceSalesUpload.id == r.upload_id)
            upload = (await session.execute(upload_stmt)).scalars().first()
            print(f"Record ID: {r.id} | Upload ID: {r.upload_id} | Month: {r.mes} | Year: {r.ano} | Filename: {upload.original_filename if upload else 'N/A'}")

        # Let's list all uploads in the system to see what we have
        stmt_uploads = select(MarketplaceSalesUpload).order_by(MarketplaceSalesUpload.created_at.desc())
        res_uploads = await session.execute(stmt_uploads)
        uploads = list(res_uploads.scalars().all())
        print(f"\nTotal uploads in DB: {len(uploads)}")
        for u in uploads[:10]:
            print(f"Upload ID: {u.id} | Marketplace: {u.marketplace} | Filename: {u.original_filename} | Total Records: {u.total_records}")

if __name__ == "__main__":
    asyncio.run(main())
