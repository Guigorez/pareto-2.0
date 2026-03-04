from datetime import date, datetime
from typing import Optional

from sqlmodel import Field, SQLModel, UniqueConstraint



class Inventory(SQLModel, table=True):
    """
    Current state of inventory.
    Synced from ERP (ESTOQUE_MATERIAIS).
    """
    __tablename__ = "inventory"
    __table_args__ = (
        UniqueConstraint("company_id", "material_id", name="uq_inventory_company_material"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    material_id: int = Field(index=True)

    product_name: str
    sku: Optional[str] = Field(index=True)
    barcode: Optional[str] = Field(index=True)
    quantity: float = Field(default=0)
    reserved: float = Field(default=0)
    cost_price: float = Field(default=0)
    
    # Metadata
    synced_at: datetime = Field(default_factory=datetime.utcnow)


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
    total_value_cost: float
    total_items_count: int
    
    synced_at: datetime = Field(default_factory=datetime.utcnow)
