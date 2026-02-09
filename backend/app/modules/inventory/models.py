from datetime import date, datetime
from typing import Optional

from sqlmodel import Field, SQLModel


class Inventory(SQLModel, table=True):
    """
    Current state of inventory.
    Synced from ERP (ESTOQUE_MATERIAIS).
    """
    __tablename__ = "inventory"

    id: Optional[int] = Field(default=None, primary_key=True)
    material_id: int = Field(unique=True, index=True)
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

    id: Optional[int] = Field(default=None, primary_key=True)
    snapshot_date: date = Field(unique=True, index=True)
    total_quantity: float
    total_value_cost: float
    total_items_count: int
    
    synced_at: datetime = Field(default_factory=datetime.utcnow)
