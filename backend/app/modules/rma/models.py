from datetime import datetime
from typing import Optional

from sqlmodel import Field, SQLModel

from app.core.time import utcnow

class RmaTicketBase(SQLModel):
    company_id: int = Field(default=1, index=True)
    product_sku: str = Field(index=True)
    product_name: Optional[str] = None
    quantity: int = Field(default=1)
    status: str = Field(default="estoque", description="estoque, bancada, aguardando_envio, finalizado, sucata")
    customer_info: Optional[str] = None
    order_id: Optional[str] = None
    technician: Optional[str] = None
    scheduled_date: Optional[datetime] = None
    due_date: Optional[datetime] = None
    notes: Optional[str] = None
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)

class RmaTicket(RmaTicketBase, table=True):
    __tablename__ = "rma_ticket"
    id: Optional[int] = Field(default=None, primary_key=True)
