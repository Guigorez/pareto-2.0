from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict


class RefundBase(BaseModel):
    order_id: Optional[str] = None
    customer_name: str
    product_name: Optional[str] = None
    sku: Optional[str] = None
    amount: float
    reason: str
    details: Optional[str] = None
    request_date: Optional[datetime] = None

class RefundCreate(RefundBase):
    pass

class RefundUpdate(BaseModel):
    status: Optional[str] = None
    details: Optional[str] = None
    amount: Optional[float] = None
    reason: Optional[str] = None

class RefundResponse(RefundBase):
    id: int
    status: str
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)

class RefundStats(BaseModel):
    volume: float
    volume_trend: float
    requests_count: int
    pending_count: int
    average_ticket: float
