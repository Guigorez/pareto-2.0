from datetime import date, datetime
from typing import Optional

from sqlmodel import Field, SQLModel, Text


class Sale(SQLModel, table=True):
    __tablename__ = "sales"

    id: Optional[int] = Field(default=None, primary_key=True)
    erp_order_id: int = Field(
        index=True, unique=True, sa_column_kwargs={"unique": True}
    )
    issue_date: date = Field(index=True)
    total_value: float
    total_cost: float = Field(default=0.0)
    channel: str = Field(index=True)
    status: str
    items_count: int = Field(default=0)
    # Stored as JSON string
    items: str = Field(default="[]", sa_type=Text)

    # Buyer Profile
    uf: Optional[str] = Field(default=None, index=True)
    city: Optional[str] = Field(default=None)
    gender: Optional[str] = Field(default=None)
    freight_value: float = Field(default=0.0)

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
    target_items: int = Field(default=0)
    status: str = Field(default="draft") # draft, active, completed
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)


class GoalProduct(SQLModel, table=True):
    """
    Per-product goals for a specific monthly goal cycle.
    """
    __tablename__ = "goal_products"

    id: Optional[int] = Field(default=None, primary_key=True)
    goal_id: int = Field(foreign_key="smart_goals.id", index=True)
    product_code: str = Field(index=True)
    product_name: str
    target_volume: int = Field(default=0)
    
    # Weekly distribution and pricing stored as JSON
    # Format: [{"week": 1, "volume": 50, "price": 100.0}, ...]
    weekly_config: str = Field(default="[]", sa_type=Text)
    
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)


class AdSpend(SQLModel, table=True):
    """
    Daily ad spend per product per marketplace.
    Tracks budget vs actual spend for ROAS/TACoS calculations.
    """
    __tablename__ = "ad_spend"
    __table_args__ = (
        {"sqlite_autoincrement": True},
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    product_sku: str = Field(index=True)
    channel: str = Field(index=True)
    spend_date: date = Field(index=True)
    budget: float = Field(default=0.0)
    spent: float = Field(default=0.0)
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)


