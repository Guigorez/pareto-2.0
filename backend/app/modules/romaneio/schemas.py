from datetime import datetime
from datetime import timezone
from typing import Annotated, Literal
from pydantic import AfterValidator, BaseModel, ConfigDict


def as_utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


UtcTimestamp = Annotated[datetime, AfterValidator(as_utc)]

ValidationStatus = Literal['pending', 'valid', 'divergent', 'disputed', 'not_applicable']
LisaStatus = Literal['not_checked', 'awaiting', 'received', 'divergent', 'not_applicable']
EvidenceKind = Literal['buyer_photo', 'receiving_photo', 'dispute_evidence', 'other']

class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)

class RomaneioImportBatchResponse(ORMModel):
    id: int
    marketplace: str
    source_type: str
    filename: str
    file_hash: str
    total_rows: int
    imported_rows: int
    updated_rows: int
    skipped_rows: int
    skipped_summary: dict[str, int]
    uploaded_by: str | None
    created_at: UtcTimestamp

class RomaneioMultiImportResponse(BaseModel):
    batches: list[RomaneioImportBatchResponse]
    total_files: int
    total_rows: int
    total_imported: int
    total_updated: int
    total_skipped: int

class RomaneioEvidenceResponse(ORMModel):
    id: int
    item_id: int
    kind: EvidenceKind
    file_name: str
    mime_type: str
    size_bytes: int
    caption: str | None
    uploaded_by: str | None
    created_at: UtcTimestamp
    download_url: str

class RomaneioItemListItem(ORMModel):
    id: int
    company_id: int
    marketplace: str
    order_id: str
    return_id: str | None
    sku: str
    parent_sku: str | None
    product_name: str | None
    variation_name: str | None
    quantity: int
    returned_quantity: int
    source_types: list[str]
    expects_physical_return: bool
    shopee_order_status: str | None
    shopee_return_status: str | None
    shopee_solution: str | None
    shopee_failed_delivery_status: str | None
    shopee_return_reason: str | None
    buyer_return_notes: str | None
    revised_reason: str | None
    logistics_responsibility: str | None
    outbound_tracking_code: str | None
    return_tracking_code: str | None
    return_shipping_option: str | None
    return_tracking_status: str | None
    order_created_at: datetime | None
    shipped_at: datetime | None
    return_requested_at: datetime | None
    return_delivered_at: datetime | None
    seller_action_due_at: datetime | None
    refund_amount: float | None
    order_paid_amount: float | None
    compensation_amount: float | None
    validation_status: ValidationStatus
    validation_notes: str | None
    validated_by: str | None
    validated_at: UtcTimestamp | None
    lisa_status: LisaStatus
    lisa_received_at: UtcTimestamp | None
    lisa_reference: str | None
    lisa_notes: str | None
    lisa_updated_by: str | None
    lisa_updated_at: UtcTimestamp | None
    last_batch_id: int | None
    created_at: UtcTimestamp
    updated_at: UtcTimestamp
    effective_reason: str
    evidence_count: int

class RomaneioItemDetailResponse(RomaneioItemListItem):
    evidences: list[RomaneioEvidenceResponse]

class RomaneioItemListResponse(BaseModel):
    items: list[RomaneioItemListItem]
    total: int
    skip: int
    limit: int

class RomaneioItemUpdateRequest(BaseModel):
    validation_status: ValidationStatus | None = None
    revised_reason: str | None = None
    validation_notes: str | None = None
    lisa_status: LisaStatus | None = None
    lisa_received_at: datetime | None = None
    lisa_reference: str | None = None
    lisa_notes: str | None = None

class RomaneioReasonSummaryItem(BaseModel):
    reason: str
    count: int
    physical_count: int
    total_refund_amount: float

class RomaneioSummaryResponse(BaseModel):
    total_items: int
    physical_return_count: int
    no_physical_return_count: int
    validation_counts: dict[str, int]
    with_evidence_count: int
    without_evidence_physical_count: int
    lisa_counts: dict[str, int]
    total_refund_amount: float
    reasons_breakdown: list[RomaneioReasonSummaryItem]
