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
    total_cost: float = Field(default=0.0)
    channel: str = Field(index=True)
    status: str
    items_count: int = Field(default=0)
    # Stored as JSON string
    items: str = Field(default="[]", sa_type=Text)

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


class ForecastSnapshot(SQLModel, table=True):
    """
    Stores daily forecast snapshots for accuracy tracking and auditing.
    Each snapshot is a prediction generated for a specific target date.
    """
    __tablename__ = "forecast_snapshots"

    id: Optional[int] = Field(default=None, primary_key=True)
    generated_at: datetime = Field(default_factory=datetime.utcnow)
    target_date: date = Field(index=True)  # The day being predicted
    month_ref: date = Field(index=True)    # First day of the reference month

    # Predicted values (stored at generation time)
    predicted_revenue: float = Field(default=0.0)
    predicted_orders: int = Field(default=0)
    predicted_items: int = Field(default=0)

    # Actual values (filled when data becomes available)
    actual_revenue: Optional[float] = Field(default=None)
    actual_orders: Optional[int] = Field(default=None)
    actual_items: Optional[int] = Field(default=None)

    # Accuracy metrics (calculated when actuals are available)
    revenue_accuracy_pct: Optional[float] = Field(default=None)  # 0-100
    items_accuracy_pct: Optional[float] = Field(default=None)    # 0-100



