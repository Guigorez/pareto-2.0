
from typing import Optional, List
from datetime import datetime
from pydantic import BaseModel

# --- NCM Tax ---
class NcmTaxBase(BaseModel):
    ncm_code: str
    ii_rate: float = 0.0
    ipi_rate: float = 0.0
    pis_rate: float = 0.0
    cofins_rate: float = 0.0
    icms_rate: float = 0.0
    description: Optional[str] = None

class NcmTaxCreate(NcmTaxBase):
    pass

class NcmTaxUpdate(BaseModel):
    ncm_code: Optional[str] = None
    ii_rate: Optional[float] = None
    ipi_rate: Optional[float] = None
    pis_rate: Optional[float] = None
    cofins_rate: Optional[float] = None
    icms_rate: Optional[float] = None
    description: Optional[str] = None

class NcmTaxResponse(NcmTaxBase):
    id: int
    
    class Config:
        from_attributes = True

# --- Import Cost ---
class ImportCostBase(BaseModel):
    name: str
    value: float = 0.0
    is_percentage: bool = False
    currency: str = "BRL"
    description: Optional[str] = None

class ImportCostCreate(ImportCostBase):
    pass

class ImportCostUpdate(BaseModel):
    name: Optional[str] = None
    value: Optional[float] = None
    is_percentage: Optional[bool] = None
    currency: Optional[str] = None
    description: Optional[str] = None

class ImportCostResponse(ImportCostBase):
    id: int
    
    class Config:
        from_attributes = True

# --- Siscomex Fee Scale ---
class SiscomexTaxResponse(BaseModel):
    num_ncms: int
    value: float

    class Config:
        from_attributes = True

# --- Purchase Item ---
class PurchaseItemBase(BaseModel):
    product_name: str
    photo_url: Optional[str] = None
    ncm_code: str
    description: Optional[str] = None
    quantity: int
    unit_exw: float = 0.0
    unit_fob: float = 0.0
    quantity_per_carton: int = 1
    
    # Optional input overrides (if user wants to manually set dims)
    carton_length: Optional[float] = 0.0
    carton_width: Optional[float] = 0.0
    carton_height: Optional[float] = 0.0
    carton_net_weight: Optional[float] = 0.0
    carton_gross_weight: Optional[float] = 0.0
    
    ml_link_1: Optional[str] = None
    sale_price: Optional[float] = 0.0
    market_price_comp: Optional[float] = 0.0

class PurchaseItemCreate(PurchaseItemBase):
    order_id: int

class PurchaseItemUpdate(BaseModel):
    product_name: Optional[str] = None
    ncm_code: Optional[str] = None
    quantity: Optional[int] = None
    unit_fob: Optional[float] = None
    # ... allow updating any field that affects calculation
    carton_cbm: Optional[float] = None

class PurchaseItemResponse(PurchaseItemBase):
    id: int
    order_id: int
    
    # Calculated fields included in response
    total_fob: float
    total_cbm: float
    customs_value: float
    total_import_cost: float
    unit_final_cost: float
    margin_net: float
    markup: float
    
    class Config:
        from_attributes = True

# --- Purchase Order ---
class PurchaseOrderBase(BaseModel):
    name: str
    description: Optional[str] = None
    status: str = "draft"
    supplier: Optional[str] = None
    exchange_rate: float = 1.0

class PurchaseOrderCreate(PurchaseOrderBase):
    pass

class PurchaseOrderUpdate(BaseModel):
    name: Optional[str] = None
    status: Optional[str] = None
    exchange_rate: Optional[float] = None
    supplier: Optional[str] = None

class PurchaseOrderResponse(PurchaseOrderBase):
    id: int
    created_at: datetime
    updated_at: datetime
    
    # Totals
    total_products_value: float
    total_freight: float
    total_insurance: float
    total_cif: float
    total_import_cost: float
    final_total_cost: float
    
    items: List[PurchaseItemResponse] = []
    
    class Config:
        from_attributes = True
