import asyncio
import structlog
from app.core.database import init_db
from app.core.sync_engine import sync_inventory_from_erp

# Configure structlog to print to console
structlog.configure(
    processors=[
        structlog.processors.JSONRenderer()
    ]
)

async def main():
    print("Initializing DB...")
    await init_db()
    
    print("Starting Inventory Sync...")
    try:
        await sync_inventory_from_erp()
        print("Sync completed successfully!")
    except Exception as e:
        print(f"Sync failed: {e}")

if __name__ == "__main__":
    asyncio.run(main())
