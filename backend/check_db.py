import sys
import asyncio
sys.path.append('.')
from sqlalchemy import select
from app.db.database import SessionLocal
from app.modules.sales.models import AdsProductGroup, AdsProductGroupItem
from app.modules.inventory.models import ProductProfile

def main():
    with SessionLocal() as db:
        print("=== ProductProfile ===")
        profiles = db.query(ProductProfile).filter(ProductProfile.shopee_product_id.isnot(None)).all()
        for p in profiles:
            print(f"Company: {p.company_id} | SKU: {p.product_sku} | Shopee ID: {p.shopee_product_id}")
            
        print("\n=== AdsProductGroup ===")
        groups = db.query(AdsProductGroup).filter(AdsProductGroup.shopee_product_id.isnot(None)).all()
        for g in groups:
            print(f"Company: {g.company_id} | Group ID: {g.id} | Name: {g.name} | Shopee ID: {g.shopee_product_id}")
            
        print("\n=== AdsProductGroupItem ===")
        items = db.query(AdsProductGroupItem).all()
        for i in items:
            print(f"Company: {i.company_id} | Group ID: {i.group_id} | SKU: {i.product_sku} | Primary: {i.is_primary}")

if __name__ == "__main__":
    main()
