import asyncio
import os
import sys
from datetime import date, timedelta

# Add backend to path
sys.path.append(os.path.abspath("backend"))

from app.modules.finance.dre_service import DREService
from app.core.database import async_session_factory

async def test_dre_diagnostic():
    today = date.today()
    # Test for last 7 days
    start_date = today - timedelta(days=7)
    end_date = today
    
    companies = [1, 2]
    
    for company_id in companies:
        print(f"\n{'='*50}")
        print(f"DIAGNOSTIC DRE FOR COMPANY {company_id}")
        print(f"Period: {start_date} to {end_date}")
        print(f"{'='*50}")
        
        async with async_session_factory() as session:
            try:
                dre = await DREService.get_dre(
                    session=session,
                    company_id=company_id,
                    start_date=start_date,
                    end_date=end_date
                )
                
                print(f"Gross Revenue: {dre.gross_revenue:.2f}")
                print(f"Net Revenue: {dre.net_revenue:.2f}")
                print(f"Gross Profit: {dre.gross_profit:.2f}")
                
                for block in dre.blocks:
                    print(f"\n--- {block.label} ---")
                    for line in block.items:
                        print(f"  {line.label}: {line.value:.2f}")
                    print(f"  RESULT {block.result_label}: {block.result_value:.2f}")
            except Exception as e:
                print(f"Error testing company {company_id}: {str(e)}")
                import traceback
                traceback.print_exc()

if __name__ == "__main__":
    asyncio.run(test_dre_diagnostic())
