from sqlmodel import Session

from app.core.database import engine
from app.modules.inventory.repository import get_legacy_inventory


def verify():
    print("Verifying Inventory Module...")
    try:
        with Session(engine) as session:
            print("Fetching inventory...")
            items = get_legacy_inventory(session, limit=5)
            print(f"✅ Fetched {len(items)} items successfully!")
            for item in items:
                print(f"  - {item.product_name} (Qty: {item.quantity})")
    except Exception as e:
        print(f"❌ Error: {e}")
        import traceback

        traceback.print_exc()


if __name__ == "__main__":
    verify()
