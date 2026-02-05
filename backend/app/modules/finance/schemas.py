from datetime import date, datetime
from decimal import Decimal
from typing import Optional

from pydantic import BaseModel, ConfigDict

from app.modules.finance.models import TransactionKind, TransactionStatus


class TransactionBase(BaseModel):
    title: str
    amount: Decimal
    kind: TransactionKind
    status: TransactionStatus = TransactionStatus.PENDING
    due_date: date
    payment_date: Optional[date] = None


class TransactionCreate(TransactionBase):
    pass


class TransactionResponse(TransactionBase):
    id: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
