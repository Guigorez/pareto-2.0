from datetime import datetime
from typing import Optional

from sqlalchemy import Column, Numeric, Text, UniqueConstraint
from sqlmodel import Field, SQLModel

from app.core.time import utcnow


class RomaneioImportBatch(SQLModel, table=True):
    __tablename__ = "romaneio_import_batches"
    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="companies.id", index=True)
    marketplace: str = "shopee"
    source_type: str
    filename: str
    file_hash: str
    total_rows: int = 0
    imported_rows: int = 0
    updated_rows: int = 0
    skipped_rows: int = 0
    skipped_summary_json: str = Field(default="{}", sa_column=Column(Text, nullable=False))
    uploaded_by: Optional[str] = None
    created_at: datetime = Field(default_factory=utcnow)


class RomaneioItem(SQLModel, table=True):
    __tablename__ = "romaneio_items"
    __table_args__ = (UniqueConstraint("company_id", "marketplace", "order_id", "sku", name="uq_romaneio_item_identity"),)
    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="companies.id", index=True)
    marketplace: str = "shopee"
    order_id: str = Field(index=True)
    return_id: Optional[str] = Field(default=None, index=True)
    sku: str = Field(index=True)
    parent_sku: Optional[str] = None
    product_name: Optional[str] = None
    variation_name: Optional[str] = None
    quantity: int = 1
    returned_quantity: int = 0
    source_types_json: str = Field(default="[]", sa_column=Column(Text, nullable=False))
    expects_physical_return: bool = False
    shopee_order_status: Optional[str] = None
    shopee_return_status: Optional[str] = None
    shopee_solution: Optional[str] = None
    shopee_failed_delivery_status: Optional[str] = None
    shopee_return_reason: Optional[str] = None
    cancellation_reason: Optional[str] = None
    buyer_return_notes: Optional[str] = Field(default=None, sa_column=Column(Text))
    revised_reason: Optional[str] = None
    logistics_responsibility: Optional[str] = None
    outbound_tracking_code: Optional[str] = Field(default=None, index=True)
    return_tracking_code: Optional[str] = Field(default=None, index=True)
    return_shipping_option: Optional[str] = None
    return_tracking_status: Optional[str] = None
    order_created_at: Optional[datetime] = None
    shipped_at: Optional[datetime] = None
    return_requested_at: Optional[datetime] = None
    return_delivered_at: Optional[datetime] = None
    seller_action_due_at: Optional[datetime] = None
    refund_amount: Optional[float] = Field(default=None, sa_column=Column(Numeric(14, 2, asdecimal=False)))
    order_paid_amount: Optional[float] = Field(default=None, sa_column=Column(Numeric(14, 2, asdecimal=False)))
    compensation_amount: Optional[float] = Field(default=None, sa_column=Column(Numeric(14, 2, asdecimal=False)))
    validation_status: str = "pending"
    validation_notes: Optional[str] = Field(default=None, sa_column=Column(Text))
    validated_by: Optional[str] = None
    validated_at: Optional[datetime] = None
    lisa_status: str = "not_checked"
    lisa_received_at: Optional[datetime] = None
    lisa_reference: Optional[str] = None
    lisa_notes: Optional[str] = Field(default=None, sa_column=Column(Text))
    lisa_updated_by: Optional[str] = None
    lisa_updated_at: Optional[datetime] = None
    last_batch_id: Optional[int] = Field(default=None, foreign_key="romaneio_import_batches.id")
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class RomaneioEvidence(SQLModel, table=True):
    __tablename__ = "romaneio_evidences"
    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="companies.id", index=True)
    item_id: int = Field(foreign_key="romaneio_items.id", ondelete="CASCADE", index=True)
    kind: str
    file_name: str
    stored_name: str
    mime_type: str
    size_bytes: int
    caption: Optional[str] = None
    uploaded_by: Optional[str] = None
    created_at: datetime = Field(default_factory=utcnow)
