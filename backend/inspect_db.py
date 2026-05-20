
import os
import sys
import json

# Adiciona o diretório backend ao path
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from app.db.session import SessionLocal
from app.modules.sales.models import Sale

def inspect():
    db = SessionLocal()
    try:
        sale = db.query(Sale).filter(Sale.company_id == 1).first()
        if sale:
            print(f"Sale ID: {sale.id}")
            print(f"Items (raw): {sale.items}")
            try:
                items = json.loads(sale.items)
                print(f"Items (parsed): {json.dumps(items, indent=2)}")
            except Exception as e:
                print(f"JSON Parse Error: {e}")
        else:
            print("No sale found for company 1")
    finally:
        db.close()

if __name__ == "__main__":
    inspect()
