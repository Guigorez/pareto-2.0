import sys
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import asyncio
from sqlmodel import select
from app.core.database import get_async_session
from app.modules.purchase.models import PurchaseItem
from app.modules.inventory.models import ProductProfile

async def main():
    async for session in get_async_session():
        # Get all purchase items
        result = await session.execute(select(PurchaseItem))
        items = result.scalars().all()
        
        # Get all product profiles with images
        result_pp = await session.execute(select(ProductProfile).where(ProductProfile.image_url != None, ProductProfile.image_url != ''))
        profiles = result_pp.scalars().all()
        
        # Map sku to image
        img_map = {p.product_sku: p.image_url for p in profiles}
        print(f"Loaded {len(img_map)} profiles with images.")
        
        updated = 0
        for item in items:
            if not item.photo_url:
                # check skus
                skus = [item.product_sku, item.sku_127v, item.sku_220v, item.sku_bivolt]
                for sku in skus:
                    if sku and sku in img_map:
                        item.photo_url = img_map[sku]
                        updated += 1
                        break
        
        if updated > 0:
            await session.commit()
            print(f'Updated {updated} items')
        else:
            print('No items to update')
        break

asyncio.run(main())
