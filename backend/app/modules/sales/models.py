from datetime import date
from typing import Dict, List, Optional

from sqlmodel import Field, SQLModel, Text


class Sale(SQLModel, table=True):
    __tablename__ = "sales"

    id: Optional[int] = Field(default=None, primary_key=True)
    erp_order_id: int = Field(
        index=True, unique=True, sa_column_kwargs={"unique": True}
    )
    issue_date: date
    total_value: float
    channel: str
    status: str
    # SQL Server often simpler with Text for JSON storage if JSON type not auto-detected
    items: List[Dict] = Field(default=[], sa_type=Text)

    # Metadata
    sync_at: Optional[date] = Field(default_factory=date.today)
