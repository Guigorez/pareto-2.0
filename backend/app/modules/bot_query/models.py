from datetime import datetime
from typing import Any

from sqlalchemy import JSON
from sqlmodel import Field, SQLModel

from app.core.time import utcnow


class McpWriteOperation(SQLModel, table=True):
    __tablename__ = "mcp_write_operations"

    company_id: int = Field(primary_key=True)
    operation: str = Field(primary_key=True, max_length=40)
    idempotency_key: str = Field(primary_key=True, max_length=128)
    payload_hash: str = Field(max_length=64)
    created_at: datetime = Field(default_factory=utcnow)
    response: dict[str, Any] | None = Field(default=None, sa_type=JSON)
