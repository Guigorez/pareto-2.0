from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict

class RmaTicketBase(BaseModel):
    product_sku: str
    product_name: Optional[str] = None
    quantity: int = 1
    status: str = "estoque"
    customer_info: Optional[str] = None
    order_id: Optional[str] = None
    notes: Optional[str] = None

class RmaTicketCreate(RmaTicketBase):
    pass

class RmaTicketUpdate(BaseModel):
    status: Optional[str] = None
    quantity: Optional[int] = None
    customer_info: Optional[str] = None
    order_id: Optional[str] = None
    notes: Optional[str] = None

class RmaTicketResponse(RmaTicketBase):
    id: int
    company_id: int
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
