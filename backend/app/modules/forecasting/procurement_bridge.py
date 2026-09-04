"""Bridge connecting forecasting replenishment recommendations to the Purchase module."""

from __future__ import annotations

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.time import utcnow
from app.modules.purchase.models import ImportOperation, PurchaseItem, PurchaseOrder

from .api_schemas import (
    GeneratePurchaseOperationRequest,
    GeneratePurchaseOperationResponse,
)


async def create_import_operation_from_forecast(
    session: AsyncSession,
    company_id: int,
    payload: GeneratePurchaseOperationRequest,
    *,
    commit: bool = True,
) -> GeneratePurchaseOperationResponse:
    """Instantiate an official operation inside the caller's transaction.

    The HTTP route is responsible for authorization, decision validation and
    idempotency.  ``commit=False`` lets it atomically persist the decision,
    operation and audit event together.
    """
    now = utcnow()

    # 1. Create the Macro Import Operation
    operation = ImportOperation(
        company_id=company_id,
        name=payload.operation_name,
        status="planning",
        incoterms="FOB",
        container_type=payload.container_type,
        calculation_mode="premissas",
        exchange_rate=payload.exchange_rate,
        dispatch_port=payload.dispatch_port,
        dispatch_destination=payload.dispatch_destination,
        description=(
            f"Gerado automaticamente pelo Pareto Forecast Engine para o fornecedor {payload.supplier_name}"
        ),
        created_at=now,
        updated_at=now,
    )
    session.add(operation)
    await session.flush()
    await session.refresh(operation)

    # 2. Create the Primary Container (PurchaseOrder)
    container = PurchaseOrder(
        company_id=company_id,
        operation_id=operation.id,
        name=f"Container {payload.container_type.upper()} #1",
        supplier=payload.supplier_name,
        container_type=payload.container_type,
        status="negociacao",
        exchange_rate=payload.exchange_rate,
        created_at=now,
        updated_at=now,
    )
    session.add(container)
    await session.flush()
    await session.refresh(container)

    # 3. Create Line Items
    total_qty = 0
    total_fob_usd = 0.0
    total_fob_brl = 0.0

    for item_data in payload.items:
        qty = int(item_data.quantity)
        fob_usd = float(item_data.unit_cost_fob_usd)
        if fob_usd <= 0.0 and item_data.unit_cost_brl > 0.0:
            fob_usd = float(item_data.unit_cost_brl) / float(payload.exchange_rate)
        fob_brl = fob_usd * float(payload.exchange_rate)

        total_qty += qty
        total_fob_usd += qty * fob_usd
        total_fob_brl += qty * fob_brl

        item = PurchaseItem(
            company_id=company_id,
            operation_id=operation.id,
            order_id=container.id,
            product_name=item_data.product_name,
            product_sku=item_data.sku,
            product_code=item_data.sku,
            ncm_code=item_data.ncm_code,
            quantity=qty,
            unit_fob=fob_usd,
            products_value_brl=fob_brl * qty,
            supplier=item_data.supplier or payload.supplier_name,
        )
        session.add(item)

    container.total_products_value = total_fob_usd
    session.add(container)

    if commit:
        await session.commit()
    await session.refresh(operation)
    await session.refresh(container)

    return GeneratePurchaseOperationResponse(
        operation_id=operation.id,
        operation_name=operation.name,
        container_id=container.id,
        container_name=container.name,
        company_id=company_id,
        total_items=len(payload.items),
        total_quantity=total_qty,
        total_fob_usd=total_fob_usd,
        total_fob_brl=total_fob_brl,
        status=operation.status,
        created_at=operation.created_at.isoformat(),
    )


__all__ = ["create_import_operation_from_forecast"]
