import asyncio
import os
import sys
sys.path.append(os.getcwd())
from sqlalchemy import select
from app.core.database import get_async_session
from app.modules.finance.marketplace.services import MarketplaceService
from app.modules.finance.marketplace.schemas import ConsolidationConfirmRequest
from app.modules.sales.models import Sale, SaleItem

async def main():
    async for session in get_async_session():
        # Let's test with Upload 40 (Magalu) or Upload 39 (Shopee)
        upload_id = 40
        company_id = 2
        
        # 1. Run preview
        print(f"Running preview for Upload {upload_id}...")
        preview = await MarketplaceService.get_consolidation_preview(
            session=session,
            upload_id=upload_id,
            company_id=company_id
        )
        print(f"Matched {len(preview.matched)} sales.")
        
        if not preview.matched:
            print("No matched sales found to confirm.")
            return
            
        # Get sale_ids of matches
        accepted_ids = [m.sale_id for m in preview.matched]
        print(f"Accepting matches for sales: {accepted_ids[:10]}...")
        
        # Prepare request
        req = ConsolidationConfirmRequest(
            upload_id=upload_id,
            accepted_match_ids=accepted_ids,
            cancel_sale_ids=[]
        )
        
        # 2. Confirm consolidation
        print("Confirming consolidation...")
        response = await MarketplaceService.confirm_consolidation(
            session=session,
            payload=req,
            company_id=company_id
        )
        print(f"Result: Sales Consolidated={response.sales_consolidated} | Items Consolidated={response.items_consolidated}")
        
        # 3. Verify in DB
        print("\nVerifying DB updates...")
        stmt_check = select(Sale).where(
            Sale.id.in_(accepted_ids)
        )
        res_check = await session.execute(stmt_check)
        sales_check = list(res_check.scalars().all())
        
        updated_sales = 0
        for s in sales_check:
            if s.consolidated_at is not None and s.real_freight is not None:
                updated_sales += 1
                
        print(f"Verified: {updated_sales}/{len(sales_check)} sales have real_freight and consolidated_at set.")
        
        # Also check items
        stmt_items = select(SaleItem).where(
            SaleItem.sale_id.in_(accepted_ids)
        )
        res_items = await session.execute(stmt_items)
        items_check = list(res_items.scalars().all())
        
        updated_items = 0
        for item in items_check:
            if item.consolidated_at is not None and item.real_commission is not None:
                updated_items += 1
                
        print(f"Verified: {updated_items}/{len(items_check)} sale items have real_commission and consolidated_at set.")
        
        # Rollback so we don't pollute the dev database persistently before user decides
        print("Rolling back transaction to keep DB clean...")
        await session.rollback()
        break

if __name__ == "__main__":
    asyncio.run(main())
