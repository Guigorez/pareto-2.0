
from datetime import datetime
from typing import Optional

from sqlalchemy import Numeric, Text
from sqlmodel import Field, SQLModel

from app.core.time import utcnow


class Refund(SQLModel, table=True):
    __tablename__ = "refunds"

    id: Optional[int] = Field(default=None, primary_key=True, index=True)
    company_id: int = Field(foreign_key="companies.id", nullable=False, index=True)
    order_id: Optional[str] = Field(default=None, index=True)  # Optional reference to original order
    customer_name: str = Field(nullable=False, index=True)
    product_name: Optional[str] = Field(default=None, index=True)  # New: Track offending product
    sku: Optional[str] = Field(default=None, index=True)  # New: Track SKU
    request_date: Optional[datetime] = Field(default_factory=utcnow)
    amount: float = Field(sa_type=Numeric(14, 2, asdecimal=False), nullable=False)
    reason: str = Field(nullable=False)  # e.g., "Defeito", "Arrependimento"
    status: str = Field(default="PENDING", index=True)  # "PENDING", "APPROVED", "REJECTED"
    details: Optional[str] = Field(default=None, sa_type=Text)

    # Optional metadata
    created_at: Optional[datetime] = Field(default_factory=utcnow)
    updated_at: Optional[datetime] = Field(
        default_factory=utcnow,
        sa_column_kwargs={"onupdate": utcnow},
    )

    def to_dict(self):
        return {
            "id": self.id,
            "order_id": self.order_id,
            "customer_name": self.customer_name,
            "request_date": self.request_date.isoformat() if self.request_date else None,
            "amount": self.amount,
            "reason": self.reason,
            "status": self.status,
            "details": self.details,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
