from typing import Optional

from sqlalchemy import UniqueConstraint
from sqlmodel import Field, SQLModel


class AppConfig(SQLModel, table=True):
    __tablename__ = "app_config"
    __table_args__ = (UniqueConstraint("company_id", "key", name="uix_company_key"),)
    
    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: Optional[int] = Field(default=None, index=True)
    key: str = Field(index=True)
    value: str
    description: Optional[str] = None


