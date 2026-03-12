import asyncio
import os
import sys
from datetime import date, timedelta
from sqlalchemy import select, func, or_, and_
from sqlmodel import Session

# Add current dir
sys.path.append(os.getcwd())

from app.modules.sales.models import Sale
from app.modules.finance.marketplace.models import MarketplaceSalesUpload, MarketplaceSalesRecord
from app.core.database import get_async_session

MONTH_MAP = {
    "Janeiro": 1, "Fevereiro": 2, "Março": 3, "Abril": 4, 
    "Maio": 5, "Junho": 6, "Julho": 7, "Agosto": 8,
    "Setembro": 9, "Outubro": 10, "Novembro": 11, "Dezembro": 12
}

async def simulate_preview():
    async for session in get_async_session():
        # Get the Shopee upload
        stmt = select(MarketplaceSalesUpload).where(MarketplaceSalesUpload.marketplace == 'shopee').order_by(MarketplaceSalesUpload.created_at.desc())
        upload = (await session.execute(stmt)).scalars().first()
        
        if not upload:
            print("No Shopee upload found.")
            return
            
        print(f"--- Simulating Preview for Upload {upload.id} ({upload.original_filename}) ---")
        
        # 2. Extract period metadata
        records_result = await session.execute(
            select(MarketplaceSalesRecord).where(MarketplaceSalesRecord.upload_id == upload.id)
        )
        records = list(records_result.scalars().all())
        print(f"Fetched {len(records)} records for this upload.")
        
        years = {r.ano for r in records if r.ano}
        months = {MONTH_MAP.get(r.mes) for r in records if r.mes}
        months = {m for m in months if m is not None}
        
        print(f"Detected Years: {years}")
        print(f"Detected Months: {months}")

        if not years or not months:
            print("Falling back to absolute range (2026-02-01 to 2026-02-28)")
            start_date = date(2026, 2, 1)
            end_date = date(2026, 2, 28)
        else:
            min_year, max_year = min(years), max(years)
            min_month, max_month = min(months), max(months)
            
            import calendar
            start_date = date(min_year, min_month, 1)
            last_day = calendar.monthrange(max_year, max_month)[1]
            end_date = date(max_year, max_month, last_day)
        
        print(f"Spreadsheet period: {start_date} to {end_date}")
        
        all_order_ids = {r.order_id for r in records if r.order_id}
        channel_variants = ["shopee", "shopee ANIMO SHOP", "Shopee", "SHOPEE", "SHOPEE ANIMO SHOP"]
        
        # 3. RUN THE NEW QUERY LOGIC (Copy-pasted from services.py)
        sales_result = await session.execute(
            select(Sale).where(
                Sale.company_id == upload.company_id,
                or_(
                    Sale.marketplace_order_id.in_(list(all_order_ids)),
                    and_(
                        Sale.issue_date >= start_date - timedelta(days=45),
                        Sale.issue_date <= end_date + timedelta(days=45)
                    )
                ),
                func.trim(Sale.channel).in_(channel_variants),
            )
        )
        sales = list(sales_result.scalars().all())
        
        print(f"Total sales found in pool: {len(sales)}")
        
        # Check specific order 2602097U6797S3
        target_id = "2602097U6797S3"
        matched = [s for s in sales if s.marketplace_order_id == target_id]
        if matched:
            print(f"SUCCESS: Order {target_id} found in matching pool!")
            print(f"Sale ID: {matched[0].id} | ERP ID: {matched[0].erp_order_id}")
            print(f"Sale Date: {matched[0].issue_date} | Channel: {matched[0].channel}")
        else:
            print(f"FAILURE: Order {target_id} NOT found in matching pool.")
            
        break

if __name__ == "__main__":
    asyncio.run(simulate_preview())
