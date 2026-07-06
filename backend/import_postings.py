import csv
import sys
from datetime import datetime
from decimal import Decimal
import os
from sqlalchemy import create_engine
from sqlmodel import Session, select
from app.modules.finance.models import FinancialPosting, FinancialCategory
from dotenv import load_dotenv

print("Loading dotenv...", flush=True)
load_dotenv()

DB_PATH = os.environ.get("DATABASE_URL")
if not DB_PATH:
    # fallback
    DB_PATH = "postgresql://neondb_owner:npg_Wqn8dxvUE1YS@ep-proud-truth-adtjagbl-pooler.c-2.us-east-1.aws.neon.tech/neondb?sslmode=require"

if DB_PATH.startswith("postgresql://"):
    DB_PATH = DB_PATH.replace("postgresql://", "postgresql+psycopg2://")

print(f"Connecting to DB...", flush=True)
engine = create_engine(DB_PATH)

def parse_date(date_str):
    if not date_str:
        return None
    try:
        return datetime.strptime(date_str.strip(), "%m/%d/%Y").date()
    except Exception as e:
        print(f"Error parsing date {date_str}: {e}")
        return None

def parse_amount(amount_str):
    if not amount_str:
        return Decimal("0.0")
    val = amount_str.replace(",", "").strip()
    try:
        return Decimal(val)
    except:
        return Decimal("0.0")

def import_csv(file_path):
    company_id = 2
    print(f"Opening CSV {file_path}...", flush=True)
    with open(file_path, newline='', encoding='utf-8-sig') as csvfile:
        reader = csv.DictReader(csvfile)
        rows = list(reader)
        
        print("Starting session...", flush=True)
        with Session(engine) as session:
            # Preload categories
            print("Preloading categories...", flush=True)
            existing_cats = session.exec(select(FinancialCategory).where(FinancialCategory.company_id == company_id)).all()
            cat_map = {c.name: c.id for c in existing_cats}
            
            count = 0
            for row in rows:
                title = row.get("Item", "").strip()
                if not title:
                    continue
                
                amount = parse_amount(row.get("Amount"))
                category_name = row.get("Category", "").strip()
                
                cat_id = None
                if category_name:
                    if category_name not in cat_map:
                        print(f"Creating category: {category_name}", flush=True)
                        cat = FinancialCategory(company_id=company_id, name=category_name)
                        session.add(cat)
                        session.commit()
                        session.refresh(cat)
                        cat_map[category_name] = cat.id
                    cat_id = cat_map[category_name]
                
                due_date = parse_date(row.get("Date"))
                if not due_date:
                    due_date = datetime.now().date()
                
                is_paid = row.get("Pago", "").strip().lower() == "true"
                status = "paid" if is_paid else "pending"
                
                payment_date = parse_date(row.get("Data de Pagamento"))
                if is_paid and not payment_date:
                    payment_date = due_date
                
                beneficiary = row.get("Responsavel", "").strip()
                if not beneficiary:
                    beneficiary = title
                    
                obs = row.get("Modelo de Pagamento", "").strip()
                
                posting = FinancialPosting(
                    company_id=company_id,
                    type="payable",
                    title=title,
                    category_id=cat_id,
                    competence_date=due_date,
                    due_date=due_date,
                    payment_date=payment_date if is_paid else None,
                    amount=amount,
                    status=status,
                    beneficiary=beneficiary,
                    observation=obs
                )
                session.add(posting)
                count += 1
            
            print("Committing postings...", flush=True)
            session.commit()
            print(f"Import completed successfully. Imported {count} rows.", flush=True)

if __name__ == "__main__":
    try:
        import_csv("../Novoon Controle de Pagamentos.csv")
    except Exception as e:
        print(f"Error: {e}", flush=True)
