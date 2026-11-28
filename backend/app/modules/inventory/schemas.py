from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field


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
    sales_revenue: float = 0.0
    transit_qty: float = 0.0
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
    total_invested: float
    stock_coverage: float = 0.0


class ProductProfileBase(BaseModel):
    display_name: Optional[str] = None
    image_url: Optional[str] = None
    weight_kg: Optional[float] = None
    height_cm: Optional[float] = None
    width_cm: Optional[float] = None
    length_cm: Optional[float] = None
    
    storage_cost_m2: Optional[float] = None
    units_per_pallet: Optional[float] = None
    supplier_name: Optional[str] = None
    supplier_moq: Optional[float] = None
    supplier_lead_time: Optional[int] = None
    ncm: Optional[str] = None
    ean: Optional[str] = None
    qc_score: Optional[float] = None
    qc_problems: Optional[str] = None

    notes: Optional[str] = None
    tax_credit: Optional[float] = 0.0
    cost_price: Optional[float] = None
    shopee_product_id: Optional[str] = None
    tiktok_product_id: Optional[str] = None
    ml_product_id: Optional[str] = None
    tags: Optional[str] = "[]"


class ProductProfileUpsert(ProductProfileBase):
    # This endpoint is also used for partial updates (photo, notes, cost,
    # visibility). Keep omitted fields distinguishable from explicit nulls.
    tax_credit: Optional[float] = None
    tags: Optional[str] = None
    is_hidden: Optional[bool] = None
    is_virtual_kit: Optional[bool] = None


class ProductWeightBatchItem(BaseModel):
    product_sku: str
    weight_kg: Optional[float] = Field(default=None, ge=0)
    height_cm: Optional[float] = Field(default=None, ge=0)
    width_cm: Optional[float] = Field(default=None, ge=0)
    length_cm: Optional[float] = Field(default=None, ge=0)


class ProductWeightsBatchPayload(BaseModel):
    items: List[ProductWeightBatchItem]


class InventoryMovementCreate(BaseModel):
    quantity: float = Field(gt=0)
    unit_cost: float = Field(ge=0)


class InventoryMovementResponse(BaseModel):
    product_sku: str
    quantity_added: float
    quantity: float
    cost_price: float


class ProductProfileResponse(ProductProfileBase):
    id: int
    product_sku: str
    is_hidden: bool = False
    is_virtual_kit: bool = False
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ProductProfileCatalogItem(BaseModel):
    product_sku: str
    erp_name: str
    display_name: Optional[str] = None
    image_url: Optional[str] = None
    weight_kg: Optional[float] = None
    height_cm: Optional[float] = None
    width_cm: Optional[float] = None
    length_cm: Optional[float] = None
    storage_cost_m2: Optional[float] = None
    units_per_pallet: Optional[float] = None
    supplier_name: Optional[str] = None
    supplier_moq: Optional[float] = None
    supplier_lead_time: Optional[int] = None
    ncm: Optional[str] = None
    ean: Optional[str] = None
    qc_score: Optional[float] = None
    qc_problems: Optional[str] = None
    notes: Optional[str] = None
    is_hidden: bool = False
    is_virtual_kit: bool = False
    quantity: float = 0
    reserved: float = 0
    cost_price: float = 0
    shopee_product_id: Optional[str] = None
    tiktok_product_id: Optional[str] = None
    ml_product_id: Optional[str] = None
    tax_credit: float = 0.0
    product_group_id: Optional[int] = None
    product_group_name: Optional[str] = None
    product_group_code: Optional[str] = None
    tags: Optional[str] = "[]"
