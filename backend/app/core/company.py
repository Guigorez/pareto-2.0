from datetime import datetime
from typing import Optional

from sqlmodel import Field, SQLModel

from app.core.time import utcnow


class Company(SQLModel, table=True):
    """
    Tenant/Company model.
    Stores core company info and its specific ERP DB credentials.
    Stored in the 'public' schema.
    """
    __tablename__ = "companies"

    id: Optional[int] = Field(default=None, primary_key=True)
    slug: str = Field(unique=True, index=True, description="Unique identifier for URLs and schema generation")
    name: str
    trading_name: Optional[str] = None
    
    # ERP Connection info (isolated per company)
    erp_server: str
    erp_database: str
    erp_user: str
    erp_password: str
    erp_driver: str = Field(default="ODBC Driver 17 for SQL Server")
    
    schema_name: str = Field(index=True) # All will be "public" in beta
    
    is_active: bool = Field(default=True)
    created_at: datetime = Field(default_factory=utcnow)


class UserCompany(SQLModel, table=True):
    """
    Mapping table linking Better-Auth Users to Companies.
    Stored in the 'public' schema.
    """
    __tablename__ = "user_companies"

    user_id: str = Field(primary_key=True, max_length=64, description="better-auth user ID")
    company_id: int = Field(primary_key=True, foreign_key="companies.id", index=True)
    role: str = Field(default="user")
    is_default: bool = Field(default=False, description="Whether this is the user's default active company")

