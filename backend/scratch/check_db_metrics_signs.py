import asyncio
import os
import sys
sys.path.append(os.getcwd())
from sqlalchemy import select
from app.core.database import get_async_session
from app.modules.finance.marketplace.models import MarketplaceSalesRecord, MarketplaceSalesUpload

async def main():
    async for session in get_async_session():
        # Get one Shopee upload and one Amazon upload
        stmt_shopee = select(MarketplaceSalesUpload).where(MarketplaceSalesUpload.marketplace == 'shopee').limit(1)
        shopee_upload = (await session.execute(stmt_shopee)).scalars().first()
        if shopee_upload:
            # Get some records
            stmt_rec = select(MarketplaceSalesRecord).where(MarketplaceSalesRecord.upload_id == shopee_upload.id).limit(3)
            recs = list((await session.execute(stmt_rec)).scalars().all())
            print(f"--- SHOPEE UPLOAD {shopee_upload.id} RECORDS ---")
            for r in recs:
                print(f"Order: {r.order_id} | Faturamento: {r.faturamento} | Frete: {r.frete} | Comissão: {r.comissoes} | Lucro: {r.lucro_liquido}")

        stmt_amazon = select(MarketplaceSalesUpload).where(MarketplaceSalesUpload.marketplace == 'amazon').limit(1)
        amazon_upload = (await session.execute(stmt_amazon)).scalars().first()
        if amazon_upload:
            stmt_rec = select(MarketplaceSalesRecord).where(MarketplaceSalesRecord.upload_id == amazon_upload.id).limit(3)
            recs = list((await session.execute(stmt_rec)).scalars().all())
            print(f"\n--- AMAZON UPLOAD {amazon_upload.id} RECORDS ---")
            for r in recs:
                print(f"Order: {r.order_id} | Faturamento: {r.faturamento} | Frete: {r.frete} | Comissão: {r.comissoes} | Lucro: {r.lucro_liquido}")

if __name__ == "__main__":
    asyncio.run(main())
