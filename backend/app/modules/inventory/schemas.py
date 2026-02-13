from typing import Optional, List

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
    trend: List[float] = []

    model_config = ConfigDict(from_attributes=True)


class GlobalKPI(BaseModel):
    value: float
    unit: str
    trend: float = 0.0
    status: str = "neutral" 


class InventoryAnalytics(BaseModel):
    gmroi: GlobalKPI
    sell_through_rate: GlobalKPI
    opportunity_cost: float
    aging_breakdown: dict[str, float]
    stock_coverage: float
