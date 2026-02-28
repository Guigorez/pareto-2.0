from sqlalchemy import create_engine
from sqlmodel import Session

from app.core.config import settings
from app.modules.sales.sync_service import SyncService


def main():
    print("Starting manual sync for 2024, 2025, and 2026...")
    
    # Create a synchronous engine for the manual sync
    # settings.DATABASE_URL should be something like sqlite:///...
    engine = create_engine(settings.DATABASE_URL, connect_args={"check_same_thread": False})
    
    with Session(engine) as session:
        try:
            print("Syncing 2024...")
            SyncService.sync_historical_sales(session, 2024)
            print("Syncing 2025...")
            SyncService.sync_historical_sales(session, 2025)
            print("Syncing 2026...")
            SyncService.sync_historical_sales(session, 2026)
            print("Syncing complete!")
        except Exception as e:
            print(f"Error during sync: {e}")

if __name__ == "__main__":
    main()
