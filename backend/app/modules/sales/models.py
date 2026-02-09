from datetime import date, datetime
from typing import Dict, List, Optional

from sqlmodel import Field, SQLModel, Text


class Sale(SQLModel, table=True):
    __tablename__ = "sales"

    id: Optional[int] = Field(default=None, primary_key=True)
    erp_order_id: int = Field(
        index=True, unique=True, sa_column_kwargs={"unique": True}
    )
    issue_date: date = Field(index=True)
    total_value: float
    channel: str = Field(index=True)
    status: str
    items_count: int = Field(default=0)
    # SQL Server often simpler with Text for JSON storage if JSON type not auto-detected
    items: List[Dict] = Field(default=[], sa_type=Text)

    # Metadata
    synced_at: Optional[datetime] = Field(default_factory=datetime.utcnow)



class DailySummary(SQLModel, table=True):
    """
    Pre-calculated daily aggregations for instant dashboard loads.
    Updated by sync jobs, never queried in real-time from ERP.
    """
    __tablename__ = "daily_summary"
    
    id: Optional[int] = Field(default=None, primary_key=True)
    summary_date: date = Field(unique=True, index=True)  # Renamed from 'date' to avoid conflict
    total_revenue: float = Field(default=0)
    total_orders: int = Field(default=0)
    avg_ticket: float = Field(default=0)
    # Channel breakdown stored as JSON string
    channel_breakdown: str = Field(default="{}", sa_type=Text)
    synced_at: datetime = Field(default_factory=datetime.utcnow)


class SmartGoal(SQLModel, table=True):
    """
    Stores monthly sales measure targets.
    Allows removing hardcoded values from code.
    """
    __tablename__ = "smart_goals"
    
    id: Optional[int] = Field(default=None, primary_key=True)
    year: int = Field(index=True)
    month: int = Field(index=True)
    target_revenue: float = Field(default=0.0)
    target_orders: int = Field(default=0)
    created_at: datetime = Field(default_factory=datetime.utcnow)



