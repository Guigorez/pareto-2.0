import os
from sqlalchemy import create_engine
from sqlmodel import Session, select
from app.core.company import Company
from dotenv import load_dotenv

load_dotenv()
DB_PATH = os.environ.get('DATABASE_URL').replace('postgresql://', 'postgresql+psycopg2://')
engine = create_engine(DB_PATH)

with Session(engine) as s:
    companies = s.exec(select(Company)).all()
    print("Companies:")
    for c in companies:
        print(f"ID: {c.id}, Name: {c.name}")
