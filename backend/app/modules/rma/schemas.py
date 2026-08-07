from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict

class RmaTicketBase(BaseModel):
    product_sku: str
    product_name: Optional[str] = None
    quantity: int = 1
    status: Literal["estoque", "bancada", "aguardando_envio", "finalizado", "sucata"] = "estoque"
    customer_info: Optional[str] = None
    order_id: Optional[str] = None
    technician: Optional[str] = None
    scheduled_date: Optional[datetime] = None
    due_date: Optional[datetime] = None
    notes: Optional[str] = None

class RmaTicketCreate(RmaTicketBase):
    pass

class RmaTicketUpdate(BaseModel):
    product_sku: Optional[str] = None
    product_name: Optional[str] = None
    status: Optional[Literal["estoque", "bancada", "aguardando_envio", "finalizado", "sucata"]] = None
    quantity: Optional[int] = None
    customer_info: Optional[str] = None
    order_id: Optional[str] = None
    technician: Optional[str] = None
    scheduled_date: Optional[datetime] = None
    due_date: Optional[datetime] = None
    notes: Optional[str] = None

class RmaTicketResponse(RmaTicketBase):
    id: int
    company_id: int
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
