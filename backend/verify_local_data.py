from sqlalchemy import create_engine, text
from sqlmodel import Session
from app.core.config import settings

def main():
    print("Verifying synchronized data in LOCAL database...")
    engine = create_engine(settings.DATABASE_URL)
    
    with Session(engine) as session:
        # Check a few records with data
        result = session.execute(text("""
            SELECT erp_order_id, issue_date, uf, city, gender, freight_value 
            FROM sales 
            WHERE uf IS NOT NULL 
            LIMIT 10
        """))
        rows = result.fetchall()
        
        print(f"Found {len(rows)} records with UF data:")
        for row in rows:
            print(row)
            
        # Check counts
        total = session.execute(text("SELECT COUNT(*) FROM sales")).scalar()
        with_uf = session.execute(text("SELECT COUNT(*) FROM sales WHERE uf IS NOT NULL")).scalar()
        with_freight = session.execute(text("SELECT COUNT(*) FROM sales WHERE freight_value > 0")).scalar()
        
        print(f"\nTotal sales: {total}")
        print(f"Sales with UF: {with_uf}")
        print(f"Sales with Freight > 0: {with_freight}")

if __name__ == "__main__":
    main()
