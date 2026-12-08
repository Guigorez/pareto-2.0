"""Create LisaLog business tables from the real app SQLModel metadata."""
import os

from sqlalchemy import create_engine
from sqlmodel import SQLModel

from app.modules.finance.models import FinancialCategory, FinancialPosting, LisaLogUpload, LisaLogUploadLine

engine = create_engine(os.environ["DATABASE_URL"])
SQLModel.metadata.create_all(
    engine,
    tables=[
        FinancialCategory.__table__,
        FinancialPosting.__table__,
        LisaLogUpload.__table__,
        LisaLogUploadLine.__table__,
    ],
)
print("LisaLog SQLModel tables created")
