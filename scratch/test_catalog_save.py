import asyncio
import os
import sys

# Add backend directory to sys.path
sys.path.append(os.path.join(os.path.dirname(__file__), "..", "backend"))

# Load env manually
from dotenv import load_dotenv
load_dotenv(os.path.join(os.path.dirname(__file__), "..", "backend", ".env"))

from app.core.database import async_session_factory
from app.modules.purchase.schemas import PurchaseItemCreate
from app.modules.purchase.service import create_purchase_item

async def test_add_to_catalog():
    item_data = PurchaseItemCreate(
        product_name="Test Product",
        ncm_code="8516.79.90",
        quantity=100,
        unit_fob=10.0,
        voltage_mode="single"
    )
    
    async with async_session_factory() as session:
        try:
            print("Creating item in catalog...")
            item = await create_purchase_item(session, item_data, company_id=1)
            print(f"Success! Item ID: {item.id}")
            
            # Cleanup
            await session.delete(item)
            await session.commit()
            print("Cleaned up test item.")
            
        except Exception as e:
            print("Error occurred:")
            import traceback
            traceback.print_exc()

if __name__ == "__main__":
    asyncio.run(test_add_to_catalog())
