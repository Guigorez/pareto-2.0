
from app.core.database import Base
from sqlmodel import SQLModel
print(f"Base metadata: {Base.metadata}")
print(f"SQLModel metadata: {SQLModel.metadata}")
print(f"Are they the same? {Base.metadata is SQLModel.metadata}")
