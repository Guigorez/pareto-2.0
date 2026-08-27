from datetime import datetime

from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, String, Text

from app.core.database import Base
from app.core.time import utcnow


class Refund(Base):
    __tablename__ = "refunds"

    id = Column(Integer, primary_key=True, index=True)
    company_id = Column(Integer, ForeignKey("companies.id"), nullable=False, index=True)
    order_id = Column(String, index=True, nullable=True) # Optional reference to original order
    customer_name = Column(String, nullable=False, index=True)
    product_name = Column(String, nullable=True, index=True) # New: Track offending product
    sku = Column(String, nullable=True, index=True)          # New: Track SKU
    request_date = Column(DateTime, default=utcnow)
    amount = Column(Float, nullable=False)
    reason = Column(String, nullable=False) # e.g., "Defeito", "Arrependimento"
    status = Column(String, default="PENDING", index=True) # "PENDING", "APPROVED", "REJECTED"
    details = Column(Text, nullable=True)
    
    # Optional metadata
    created_at = Column(DateTime, default=utcnow)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow)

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
