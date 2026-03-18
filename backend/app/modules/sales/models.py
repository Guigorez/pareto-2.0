from datetime import date, datetime
from typing import Optional

from sqlmodel import Field, SQLModel, Text, UniqueConstraint



class Sale(SQLModel, table=True):
    __tablename__ = "sales"
    __table_args__ = (
        UniqueConstraint("company_id", "erp_order_id", name="uq_sale_company_order"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    erp_order_id: int = Field(index=True)

    issue_date: date = Field(index=True)
    total_value: float
    total_cost: float = Field(default=0.0)
    channel: str = Field(index=True)
    status: str
    items_count: int = Field(default=0)
    # Stored as JSON string (kept for backward compatibility)
    items: str = Field(default="[]", sa_type=Text)

    # Buyer Profile
    uf: Optional[str] = Field(default=None, index=True)
    city: Optional[str] = Field(default=None)
    gender: Optional[str] = Field(default=None)
    freight_value: float = Field(default=0.0)

    # Real values from marketplace spreadsheet (None = not consolidated yet, use estimates)
    real_freight: Optional[float] = Field(default=None)
    # marketplace_order_id: populated once we discover the ERP column (Phase 8)
    marketplace_order_id: Optional[str] = Field(default=None, index=True)
    # Consolidation metadata
    consolidated_at: Optional[datetime] = Field(default=None)
    
    # Real ads cost from Ads module - allocated from AdSpend per product per day
    real_ads_cost: Optional[float] = Field(default=None)
    ads_consolidated_at: Optional[datetime] = Field(default=None)

    # Metadata
    synced_at: Optional[datetime] = Field(default_factory=datetime.utcnow)


class SaleItem(SQLModel, table=True):
    """
    Normalized per-item table extracted from Sale.items JSON.
    Allows storing real commission per item (from marketplace spreadsheets),
    while the estimated commission is computed dynamically from AppConfig.
    """
    __tablename__ = "sale_items"
    __table_args__ = (
        UniqueConstraint("sale_id", "code", name="uq_sale_items_sale_code"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    sale_id: int = Field(foreign_key="sales.id", index=True)
    company_id: int = Field(index=True)

    # Product identifiers (from ERP)
    code: Optional[str] = Field(default=None, index=True)   # CODID / material_id
    name: Optional[str] = Field(default=None)
    quantity: float = Field(default=0.0)
    price: float = Field(default=0.0)    # unit price
    cost: float = Field(default=0.0)     # unit cost

    # Real financial values from marketplace spreadsheet
    # NULL means "not consolidated yet — use estimated rates from AppConfig"
    real_commission: Optional[float] = Field(default=None)

    # Consolidation traceability
    consolidated_at: Optional[datetime] = Field(default=None)
    consolidation_upload_id: Optional[int] = Field(
        default=None,
        foreign_key="marketplace_sales_uploads.id"
    )



class DailySummary(SQLModel, table=True):
    """
    Pre-calculated daily aggregations for instant dashboard loads.
    Updated by sync jobs, never queried in real-time from ERP.
    """
    __tablename__ = "daily_summary"
    __table_args__ = (
        UniqueConstraint("company_id", "summary_date", name="uq_daily_summary_company_date"),
    )
    
    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    summary_date: date = Field(index=True)  # Renamed from 'date' to avoid conflict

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
    __table_args__ = (
        UniqueConstraint("company_id", "year", "month", name="uq_smart_goal_company_period"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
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
    User inputs: budget, spent, orders_with_ads, total_orders per product per day.
    ACOS and TACOS are calculated automatically.
    """
    __tablename__ = "ad_spend"
    __table_args__ = (
        UniqueConstraint("company_id", "product_sku", "channel", "spend_date", name="uq_ad_spend_company_product_channel_date"),
        {"sqlite_autoincrement": True},
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    product_sku: str = Field(index=True)
    channel: str = Field(index=True)
    spend_date: date = Field(index=True)
    marketplace: Optional[str] = Field(default=None, index=True)

    budget: float = Field(default=0.0)
    spent: float = Field(default=0.0)
    orders_with_ads: int = Field(default=0)
    total_orders: int = Field(default=0)
    
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)


