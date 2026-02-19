from app.core.database import get_session
from app.modules.sales.models import Sale
from sqlmodel import select
import json

def debug_items():
    session = next(get_session())
    sales = session.exec(select(Sale).limit(100)).all()
    
    print(f"Scanning {len(sales)} sales for 'Preta'...")
    found = False
    for s in sales:
        try:
            items = json.loads(s.items)
            for item in items:
                if "Preta" in item.get("name", ""):
                    print(f"Found item in Sale {s.id}:")
                    print(json.dumps(item, indent=2))
                    found = True
                    break
        except Exception as e:
            pass
        if found: break

if __name__ == "__main__":
    debug_items()
