import asyncio
import os
import sys
sys.path.append(os.getcwd())
from sqlalchemy import select
from app.core.database import get_async_session
from app.modules.finance.marketplace.models import MarketplaceSalesUpload, MarketplaceSalesRecord
from app.modules.sales.models import Sale

async def main():
    async for session in get_async_session():
        # Let's inspect Upload ID 40 unmatched records
        stmt = select(MarketplaceSalesRecord).where(
            MarketplaceSalesRecord.upload_id == 40
        )
        res = await session.execute(stmt)
        records = list(res.scalars().all())
        
        # Let's find sales for company 2
        stmt_sales = select(Sale).where(Sale.company_id == 2)
        res_sales = await session.execute(stmt_sales)
        sales = list(res_sales.scalars().all())
        sales_by_ext_id = {s.marketplace_order_id: s for s in sales if s.marketplace_order_id}
        
        print("--- UNMATCHED RECORDS FOR UPLOAD 40 ---")
        unmatched_count = 0
        for r in records:
            oid = (r.order_id or "").strip()
            # Clean LU-
            clean_oid = oid.replace("LU-", "")
            
            # Check if this clean_oid matches any sale in the DB (casing/spaces/etc.)
            matched_sale = None
            for ext_id, s in sales_by_ext_id.items():
                clean_ext = ext_id.strip().replace("LU-", "")
                if clean_ext == clean_oid:
                    matched_sale = s
                    break
                    
            if not matched_sale:
                unmatched_count += 1
                print(f"Record Order ID: {oid} (Clean: {clean_oid}) | Product: {r.product_name} | Value: {r.faturamento}")
                # Let's search the DB for any sale with similar total_value and date
                # to see if the sale exists but with a different or missing order ID
                similar_sales_stmt = select(Sale).where(
                    Sale.company_id == 2,
                    Sale.total_value == r.faturamento,
                )
                similar_sales = list((await session.execute(similar_sales_stmt)).scalars().all())
                if similar_sales:
                    print(f"  Found {len(similar_sales)} sales in DB with value {r.faturamento}:")
                    for ss in similar_sales:
                        print(f"    Sale ID: {ss.id} | ERP ID: {ss.erp_order_id} | Channel: {ss.channel} | Date: {ss.issue_date} | Ext ID: {ss.marketplace_order_id}")
                else:
                    print("  No sale in DB with same total_value.")
                    
        print(f"Total unmatched records: {unmatched_count}")
        break

if __name__ == "__main__":
    asyncio.run(main())
