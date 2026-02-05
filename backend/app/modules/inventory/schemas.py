from typing import Optional

from pydantic import BaseModel, ConfigDict


class InventoryItem(BaseModel):
    """
    Modelo de resposta para item de estoque lido do ERP legado.
    """

    material_id: int
    product_name: str
    sku: Optional[str] = None
    barcode: Optional[str] = None
    quantity: float
    reserved: float
    cost_price: float
    sales_period: int = 0

    model_config = ConfigDict(from_attributes=True)
