from datetime import date, datetime
from typing import Optional

from sqlalchemy import Index, Numeric, Text
from sqlmodel import Field, SQLModel, UniqueConstraint

from app.core.time import utcnow


class Inventory(SQLModel, table=True):
    """
    Current state of inventory.
    Synced from ERP (ESTOQUE_MATERIAIS).
    """
    __tablename__ = "inventory"
    __table_args__ = (
        UniqueConstraint("company_id", "material_id", name="uq_inventory_company_material"),
        Index("ix_inventory_company_sku", "company_id", "sku"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    material_id: int = Field(index=True)

    product_name: str
    sku: Optional[str] = Field(index=True)
    barcode: Optional[str] = Field(index=True)
    quantity: float = Field(default=0)
    reserved: float = Field(default=0)
    cost_price: float = Field(default=0, sa_type=Numeric(14, 4, asdecimal=False))
    
    # Metadata
    synced_at: datetime = Field(default_factory=utcnow)


class InventoryHistory(SQLModel, table=True):
    """
    Daily snapshot of inventory value and quantity.
    Used for valuation analysis over time.
    """
    __tablename__ = "inventory_history"
    __table_args__ = (
        UniqueConstraint("company_id", "snapshot_date", name="uq_inventory_history_company_date"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    snapshot_date: date = Field(index=True)

    total_quantity: float
    total_value_cost: float = Field(sa_type=Numeric(14, 2, asdecimal=False))
    total_items_count: int
    
    synced_at: datetime = Field(default_factory=utcnow)


class InventoryItemHistory(SQLModel, table=True):
    """
    Daily snapshot of inventory per individual product (material_id).
    Enables accurate S&OP stock projection without reverse-engineering from sales.
    One row per company + material + day.
    """
    __tablename__ = "inventory_item_history"
    __table_args__ = (
        UniqueConstraint("company_id", "material_id", "snapshot_date", name="uq_inv_item_hist_company_mat_date"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    material_id: int = Field(index=True)
    snapshot_date: date = Field(index=True)

    quantity: float = Field(default=0)
    reserved: float = Field(default=0)
    cost_price: float = Field(default=0, sa_type=Numeric(14, 4, asdecimal=False))

    synced_at: datetime = Field(default_factory=utcnow)


class ProductProfile(SQLModel, table=True):
    """
    Enriched product profile maintained by Pareto.
    Keeps commercial metadata that does not exist reliably in the ERP source.
    """

    __tablename__ = "product_profiles"
    __table_args__ = (
        UniqueConstraint("company_id", "product_sku", name="uq_product_profiles_company_sku"),
        {"sqlite_autoincrement": True},
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    product_sku: str = Field(index=True)

    display_name: Optional[str] = Field(default=None)
    image_url: Optional[str] = Field(default=None)
    
    # Logística
    weight_kg: Optional[float] = Field(default=None)
    height_cm: Optional[float] = Field(default=None)
    width_cm: Optional[float] = Field(default=None)
    length_cm: Optional[float] = Field(default=None)
    storage_cost_m2: Optional[float] = Field(default=None, sa_type=Numeric(14, 2, asdecimal=False))
    units_per_pallet: Optional[float] = Field(default=None)
    
    # Fornecedor
    supplier_name: Optional[str] = Field(default=None)
    supplier_moq: Optional[float] = Field(default=None)
    supplier_lead_time: Optional[int] = Field(default=None)
    
    # Aduaneira & Qualidade
    ncm: Optional[str] = Field(default=None)
    ean: Optional[str] = Field(default=None)
    qc_score: Optional[float] = Field(default=None)
    qc_problems: Optional[str] = Field(default=None)

    notes: Optional[str] = Field(default=None)
    is_hidden: bool = Field(default=False)
    is_virtual_kit: bool = Field(default=False)
    tax_credit: float = Field(default=0.0, sa_type=Numeric(14, 4, asdecimal=False))
    cost_price: Optional[float] = Field(default=None, sa_type=Numeric(14, 4, asdecimal=False))
    shopee_product_id: Optional[str] = Field(default=None)
    tiktok_product_id: Optional[str] = Field(default=None)
    ml_product_id: Optional[str] = Field(default=None)
    tags: str = Field(default="[]", sa_type=Text)

    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)
