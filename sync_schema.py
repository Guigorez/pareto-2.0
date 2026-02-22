
import asyncio
from sqlmodel import SQLModel, create_engine
from app.modules.purchase.models import ImportOperation, PurchaseOrder, PurchaseItem, NcmTax, ImportCost, SiscomexTax
from app.core.database import async_engine
import os

async def sync_db():
    print(f"Syncing DB schema for {async_engine.url}")
    # We use the sync engine for schema creation as it is more reliable in SQLite for this task
    sync_url = str(async_engine.url).replace("sqlite+aiosqlite", "sqlite")
    engine = create_engine(sync_url)
    
    print("Creating tables if not exists...")
    SQLModel.metadata.create_all(engine)
    print("Schema sync complete.")

if __name__ == "__main__":
    asyncio.run(sync_db())
