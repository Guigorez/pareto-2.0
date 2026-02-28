from typing import Optional

from sqlmodel import Field, SQLModel


class AppConfig(SQLModel, table=True):
    __tablename__ = "app_config"
    
    id: Optional[int] = Field(default=None, primary_key=True)
    key: str = Field(unique=True, index=True)
    value: str
    description: Optional[str] = None
