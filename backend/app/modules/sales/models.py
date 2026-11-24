from datetime import date, datetime
from typing import Optional

from sqlalchemy import Index, Numeric
from sqlmodel import Field, SQLModel, Text, UniqueConstraint

from app.core.time import utcnow


class Sale(SQLModel, table=True):
    __tablename__ = "sales"
    __table_args__ = (
        UniqueConstraint("company_id", "erp_order_id", name="uq_sale_company_order"),
        Index("ix_sales_company_issue_date", "company_id", "issue_date"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    erp_order_id: int = Field(index=True)

    issue_date: date = Field(index=True)
    order_hour: Optional[int] = Field(default=None, index=True)
    total_value: float = Field(sa_type=Numeric(14, 2, asdecimal=False))
    total_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False))
    channel: str = Field(index=True)
    status: str
    items_count: int = Field(default=0)
    # Stored as JSON string (kept for backward compatibility)
    items: str = Field(default="[]", sa_type=Text)

    # Buyer Profile
    uf: Optional[str] = Field(default=None, index=True)
    city: Optional[str] = Field(default=None)
    gender: Optional[str] = Field(default=None)
    freight_value: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False))
    difal_amount: Optional[float] = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False))

    # Real values from marketplace spreadsheet (None = not consolidated yet, use estimates)
    real_freight: Optional[float] = Field(default=None, sa_type=Numeric(14, 2, asdecimal=False))
    # marketplace_order_id: populated once we discover the ERP column (Phase 8)
    marketplace_order_id: Optional[str] = Field(default=None, index=True)
    # Consolidation metadata
    consolidated_at: Optional[datetime] = Field(default=None)
    
    # Real ads cost from Ads module - allocated from AdSpend per product per day
    real_ads_cost: Optional[float] = Field(default=None, sa_type=Numeric(14, 2, asdecimal=False))
    ads_consolidated_at: Optional[datetime] = Field(default=None)

    # Metadata
    synced_at: Optional[datetime] = Field(default_factory=utcnow)


class SaleItem(SQLModel, table=True):
    """
    Normalized per-item table extracted from Sale.items JSON.
    Allows storing real commission per item (from marketplace spreadsheets),
    while the estimated commission is computed dynamically from AppConfig.
    """
    __tablename__ = "sale_items"
    __table_args__ = (
        UniqueConstraint("sale_id", "code", name="uq_sale_items_sale_code"),
        Index("ix_sale_items_company_sale_id", "company_id", "sale_id"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    sale_id: int = Field(foreign_key="sales.id", index=True)
    company_id: int = Field(index=True)

    # Product identifiers (from ERP)
    code: Optional[str] = Field(default=None, index=True)   # CODID / material_id
    name: Optional[str] = Field(default=None)
    quantity: float = Field(default=0.0)
    price: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False))    # unit price
    cost: float = Field(default=0.0, sa_type=Numeric(14, 4, asdecimal=False))     # unit cost

    # Real financial values from marketplace spreadsheet
    # NULL means "not consolidated yet — use estimated rates from AppConfig"
    real_commission: Optional[float] = Field(default=None, sa_type=Numeric(14, 2, asdecimal=False))

    # Consolidation traceability
    consolidated_at: Optional[datetime] = Field(default=None)
    consolidation_upload_id: Optional[int] = Field(
        default=None,
        foreign_key="marketplace_sales_uploads.id",
        index=True,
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

    total_revenue: float = Field(default=0, sa_type=Numeric(14, 2, asdecimal=False))
    total_orders: int = Field(default=0)
    total_items: int = Field(default=0)
    total_cmv: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False))
    total_difal: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False))
    avg_ticket: float = Field(default=0, sa_type=Numeric(14, 2, asdecimal=False))
    # Channel breakdown stored as JSON string: {channel: {revenue: float, volume: int}}
    channel_breakdown: str = Field(default="{}", sa_type=Text)
    synced_at: datetime = Field(default_factory=utcnow)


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

    target_revenue: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False))
    target_orders: int = Field(default=0)
    target_items: int = Field(default=0)
    status: str = Field(default="draft") # draft, active, completed
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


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
    
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class GoalActivityLog(SQLModel, table=True):
    """
    Stores activity logs and pricing decision history for sales goals.
    Tracks changes to weekly prices, target margins, spend margins, volumes and strategy tags.
    """
    __tablename__ = "goal_activity_logs"

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    goal_id: Optional[int] = Field(default=None, index=True)
    period: str = Field(index=True)  # e.g., '2026-06'
    sku: Optional[str] = Field(default=None, index=True)
    product_name: Optional[str] = Field(default=None)
    week_number: Optional[int] = Field(default=None)  # 1, 2, 3, 4, 5 or None for monthly
    action_type: str = Field(default="price_change")  # price_change, margin_change, volume_change, tag_change, sop_import, ai_suggestion
    old_value: Optional[str] = Field(default=None)
    new_value: Optional[str] = Field(default=None)
    author: str = Field(default="Matheus")  # e.g., 'Matheus', 'Guilhermina (IA)', 'S&OP'
    description: Optional[str] = Field(default=None)
    created_at: datetime = Field(default_factory=utcnow, index=True)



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
        Index("ix_ad_spend_company_spend_date", "company_id", "spend_date"),
        {"sqlite_autoincrement": True},
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    ads_group_id: Optional[int] = Field(default=None, foreign_key="ads_product_groups.id", index=True)
    product_sku: str = Field(index=True)
    channel: str = Field(index=True)
    spend_date: date = Field(index=True)
    marketplace: Optional[str] = Field(default=None, index=True)
    ads_category: str = Field(default="DIARIO", index=True)
    import_managed: bool = Field(default=False)

    budget: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False))
    spent: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False))
    orders_with_ads: int = Field(default=0)
    total_orders: int = Field(default=0)
    
    # Funnel metrics
    impressions: int = Field(default=0)
    clicks: int = Field(default=0)
    revenue: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False))
    items_sold: int = Field(default=0)
    add_to_cart: int = Field(default=0)

    ads_consolidated_at: Optional[datetime] = Field(default=None)
    
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class AdsPlan(SQLModel, table=True):
    __tablename__ = "ads_plans"
    __table_args__ = (
        UniqueConstraint(
            "company_id",
            "product_sku",
            "channel",
            "period_type",
            "period_start",
            name="uq_ads_plans_company_sku_channel_period",
        ),
        {"sqlite_autoincrement": True},
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    ads_group_id: Optional[int] = Field(default=None, foreign_key="ads_product_groups.id", index=True)
    product_sku: str = Field(index=True)
    channel: str = Field(default="GLOBAL", index=True)
    marketplace: Optional[str] = Field(default=None, index=True)
    period_type: str = Field(default="weekly", index=True)
    period_start: date = Field(index=True)
    period_end: date = Field(index=True)
    budget_amount: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False))
    target_acos: Optional[float] = Field(default=None)
    target_tacos: Optional[float] = Field(default=None)
    status: str = Field(default="active", index=True)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class AdsDailySnapshot(SQLModel, table=True):
    __tablename__ = "ads_daily_snapshots"
    __table_args__ = (
        UniqueConstraint(
            "company_id",
            "snapshot_date",
            "product_sku",
            "channel",
            name="uq_ads_snapshot_company_date_sku_channel",
        ),
        {"sqlite_autoincrement": True},
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    snapshot_date: date = Field(index=True)
    ads_group_id: Optional[int] = Field(default=None, foreign_key="ads_product_groups.id", index=True)
    product_sku: str = Field(index=True)
    channel: str = Field(default="GLOBAL", index=True)
    marketplace: Optional[str] = Field(default=None, index=True)

    budget_amount: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False))
    spent_amount: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False))

    gross_orders: int = Field(default=0)
    gross_orders_with_ads: int = Field(default=0)
    gross_revenue: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False))

    valid_orders: int = Field(default=0)
    valid_orders_with_ads: int = Field(default=0)
    valid_revenue: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False))

    cancelled_orders: int = Field(default=0)
    cancelled_revenue: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False))

    acos_gross: Optional[float] = Field(default=None)
    acos_valid: Optional[float] = Field(default=None)
    tacos_gross: Optional[float] = Field(default=None)
    tacos_valid: Optional[float] = Field(default=None)

    safety_buffer_percent: float = Field(default=0.0)
    acos_adjusted: Optional[float] = Field(default=None)
    tacos_adjusted: Optional[float] = Field(default=None)

    status: str = Field(default="partial", index=True)
    calc_version: int = Field(default=1)
    last_reprocessed_at: Optional[datetime] = Field(default=None)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class AdsAllocationAudit(SQLModel, table=True):
    __tablename__ = "ads_allocation_audit"
    __table_args__ = (
        UniqueConstraint(
            "company_id",
            "snapshot_date",
            "product_sku",
            "sale_id",
            name="uq_ads_allocation_company_date_sku_sale",
        ),
        {"sqlite_autoincrement": True},
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    snapshot_date: date = Field(index=True)
    ads_group_id: Optional[int] = Field(default=None, foreign_key="ads_product_groups.id", index=True)
    product_sku: str = Field(index=True)
    sale_id: int = Field(foreign_key="sales.id", index=True)
    allocation_method: str = Field(default="uniform")
    allocated_ads_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False))
    source_spent: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False))
    created_at: datetime = Field(default_factory=utcnow)


class AdsSafetyProfile(SQLModel, table=True):
    __tablename__ = "ads_safety_profile"
    __table_args__ = (
        UniqueConstraint(
            "company_id",
            "product_sku",
            "channel",
            "window_days",
            name="uq_ads_safety_company_sku_channel_window",
        ),
        {"sqlite_autoincrement": True},
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    ads_group_id: Optional[int] = Field(default=None, foreign_key="ads_product_groups.id", index=True)
    product_sku: str = Field(index=True)
    channel: str = Field(default="GLOBAL", index=True)
    marketplace: Optional[str] = Field(default=None, index=True)
    window_days: int = Field(default=90, index=True)
    cancel_rate_orders: float = Field(default=0.0)
    cancel_rate_revenue: float = Field(default=0.0)
    suggested_buffer_percent: float = Field(default=0.0)
    last_calculated_at: datetime = Field(default_factory=utcnow)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class AdsProductGroup(SQLModel, table=True):
    __tablename__ = "ads_product_groups"
    __table_args__ = (
        UniqueConstraint(
            "company_id",
            "code",
            "channel",
            name="uq_ads_product_groups_company_code_channel",
        ),
        {"sqlite_autoincrement": True},
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    code: str = Field(index=True)
    name: str
    channel: str = Field(default="GLOBAL", index=True)
    marketplace: Optional[str] = Field(default=None, index=True)
    allocation_rule: str = Field(default="equal_split", index=True)
    status: str = Field(default="active", index=True)
    notes: Optional[str] = Field(default=None)
    shopee_product_id: Optional[str] = Field(default=None)
    tiktok_product_id: Optional[str] = Field(default=None)
    ml_product_id: Optional[str] = Field(default=None)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class AdsProductGroupItem(SQLModel, table=True):
    __tablename__ = "ads_product_group_items"
    __table_args__ = (
        UniqueConstraint(
            "company_id",
            "group_id",
            "product_sku",
            name="uq_ads_product_group_items_company_group_sku",
        ),
        Index("ix_ads_group_items_company_sku", "company_id", "product_sku"),
        {"sqlite_autoincrement": True},
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    group_id: int = Field(foreign_key="ads_product_groups.id", index=True)
    product_sku: str = Field(index=True)
    allocation_weight: Optional[float] = Field(default=None)
    is_primary: bool = Field(default=False)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class SOPTarget(SQLModel, table=True):
    __tablename__ = "sop_targets"
    __table_args__ = (
        UniqueConstraint(
            "company_id",
            "material_id",
            "year",
            "month",
            name="uq_sop_target",
        ),
        {"sqlite_autoincrement": True},
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    material_id: int = Field(index=True)
    year: int = Field(index=True)
    month: int = Field(index=True)
    target_qty: int = Field(default=0)
    target_price: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False))
    planned_purchase_qty: int = Field(default=0)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class SOPSheet(SQLModel, table=True):
    """
    Uma aba do S&OP. O usuário cria livremente e adiciona produtos a ela.
    Cada aba tem seu próprio período (mês inicial → mês final).
    """
    __tablename__ = "sop_sheets"
    __table_args__ = ({"sqlite_autoincrement": True},)

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    name: str
    start_year: int = Field(default=2026)
    start_month: int = Field(default=1)
    end_year: int = Field(default=2026)
    end_month: int = Field(default=12)
    display_order: int = Field(default=0)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class SOPSheetProduct(SQLModel, table=True):
    """
    Associação entre uma aba do S&OP e um produto do inventário.
    """
    __tablename__ = "sop_sheet_products"
    __table_args__ = (
        UniqueConstraint("sheet_id", "material_id", name="uq_sop_sheet_product"),
        {"sqlite_autoincrement": True},
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    sheet_id: int = Field(foreign_key="sop_sheets.id", index=True)
    material_id: int = Field(index=True)
    initial_stock: int = Field(default=0)
    display_order: int = Field(default=0)
    created_at: datetime = Field(default_factory=utcnow)


class SyncRun(SQLModel, table=True):
    """Auditable record of an ERP synchronization run."""
    __tablename__ = "sync_runs"
    __table_args__ = (
        Index("ix_sync_runs_company_type", "company_id", "sync_type"),
        {"sqlite_autoincrement": True},
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: Optional[int] = Field(default=None, index=True)
    sync_type: str = Field(index=True)  # delta, full, reconcile, inventory, all
    status: str = Field(default="running", index=True)  # running, success, failed, partial
    started_at: datetime = Field(default_factory=utcnow, index=True)
    finished_at: Optional[datetime] = Field(default=None)
    duration_seconds: Optional[float] = Field(default=None)
    records_synced: int = Field(default=0)
    records_updated: int = Field(default=0)
    records_failed: int = Field(default=0)
    error_detail: Optional[str] = Field(default=None, sa_type=Text)
    triggered_by: str = Field(default="cron")  # cron, manual, scheduler, user
    run_metadata: Optional[str] = Field(default=None, sa_type=Text)


class SyncLock(SQLModel, table=True):
    """Distributed coordination lock for ERP sync operations."""
    __tablename__ = "sync_locks"

    lock_key: str = Field(primary_key=True)
    owner: str = Field(default="")
    acquired_at: datetime = Field(default_factory=utcnow)
    expires_at: datetime = Field(index=True)


class AdsImportBatch(SQLModel, table=True):
    """Immutable receipt for an applied source revision; normalized money is in BRL cents."""
    __tablename__ = "ads_import_batches"
    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    channel: str = Field(default="SHOPEE")
    spend_date: date
    filename: str
    file_sha256: str
    semantic_sha256: str
    resolution: str
    distinct_sources_confirmed: bool = False
    changes_json: str = Field(sa_type=Text)
    created_at: datetime = Field(default_factory=utcnow)


class AdsImportContribution(SQLModel, table=True):
    """Latest value of one listing in one source, never an additive upload event."""
    __tablename__ = "ads_import_contributions"
    __table_args__ = (UniqueConstraint(
        "company_id", "channel", "spend_date", "source_key", "external_id",
        name="uq_ads_import_contribution_origin",
    ),)
    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    channel: str = Field(default="SHOPEE")
    spend_date: date
    source_key: str
    external_id: str
    product_sku: str
    ad_spend_id: int = Field(foreign_key="ad_spend.id", index=True)
    batch_id: Optional[int] = Field(default=None, foreign_key="ads_import_batches.id", index=True)
    report_type: str
    revision: int = 1
    metrics_json: str = Field(sa_type=Text)
