import asyncio
from datetime import date
from sqlmodel import Session, select
from app.core.database import engine, init_db
from app.modules.sales.ads_snapshot_service import AdsSnapshotService

async def main():
    await init_db()
    with Session(engine) as session:
        # Get first company id
        from app.modules.auth.models import Company
        company = session.exec(select(Company)).first()
        if not company:
            print("No company found")
            return
            
        print(f"Using company {company.id}")
        start_date = date(2026, 5, 1)
        end_date = date(2026, 5, 6)
        try:
            results = AdsSnapshotService.list_daily_snapshots(
                session=session,
                company_id=company.id,
                start_date=start_date,
                end_date=end_date,
                refresh=True
            )
            print("Success! Got", len(results), "snapshots.")
        except Exception as e:
            import traceback
            traceback.print_exc()

if __name__ == "__main__":
    asyncio.run(main())
