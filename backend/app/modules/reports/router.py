"""
Reports Router
==============
GET /api/v1/reports/operations/{id}/summary      → PDF resumo interno
GET /api/v1/reports/operations/{id}/proforma     → Proforma Invoice
GET /api/v1/reports/operations/{id}/packing-list → Packing List
GET /api/v1/reports/operations/{id}/unit-cost    → Custo Unitário
"""

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.core.database import get_async_session
from app.modules.purchase.models import ImportOperation, PurchaseOrder, PurchaseItem
from app.modules.reports.service import (
    generate_operation_summary,
    generate_proforma_invoice,
    generate_packing_list,
    generate_unit_cost,
)

router = APIRouter()

PDF_HEADERS = {
    "Content-Type": "application/pdf",
    "Content-Disposition": "attachment",
}


async def _load_operation_data(operation_id: int, db: AsyncSession) -> tuple[dict, list[dict]]:
    """Load operation + containers + items and serialize to plain dicts."""
    # Fetch operation
    op_stmt = select(ImportOperation).where(ImportOperation.id == operation_id)
    op_result = await db.execute(op_stmt)
    operation = op_result.scalars().first()
    if not operation:
        raise HTTPException(status_code=404, detail="Operação não encontrada.")

    # Fetch containers
    co_stmt = select(PurchaseOrder).where(PurchaseOrder.operation_id == operation_id)
    co_result = await db.execute(co_stmt)
    containers_orm = co_result.scalars().all()

    # Fetch items per container
    containers = []
    for c in containers_orm:
        it_stmt = select(PurchaseItem).where(PurchaseItem.order_id == c.id)
        it_result = await db.execute(it_stmt)
        items_orm = it_result.scalars().all()

        container_dict = c.model_dump() if hasattr(c, "model_dump") else dict(c.__dict__)
        container_dict.pop("_sa_instance_state", None)
        container_dict["items"] = [
            {k: v for k, v in (
                item.model_dump().items() if hasattr(item, "model_dump")
                else item.__dict__.items()
            ) if k != "_sa_instance_state"}
            for item in items_orm
        ]
        containers.append(container_dict)

    op_dict = operation.model_dump() if hasattr(operation, "model_dump") else dict(operation.__dict__)
    op_dict.pop("_sa_instance_state", None)

    return op_dict, containers


@router.get("/operations/{operation_id}/summary")
async def pdf_summary(
    operation_id: int,
    db: AsyncSession = Depends(get_async_session),
):
    """Download: Resumo Interno da Operação."""
    op, containers = await _load_operation_data(operation_id, db)
    pdf_bytes = generate_operation_summary(op, containers)
    filename = f"resumo_{op.get('name', operation_id)}.pdf".replace(" ", "_")
    headers = {**PDF_HEADERS, "Content-Disposition": f"attachment; filename={filename}"}
    return Response(content=pdf_bytes, media_type="application/pdf", headers=headers)


@router.get("/operations/{operation_id}/proforma")
async def pdf_proforma(
    operation_id: int,
    db: AsyncSession = Depends(get_async_session),
):
    """Download: Proforma Invoice para o fornecedor."""
    op, containers = await _load_operation_data(operation_id, db)
    pdf_bytes = generate_proforma_invoice(op, containers)
    filename = f"proforma_{op.get('name', operation_id)}.pdf".replace(" ", "_")
    headers = {**PDF_HEADERS, "Content-Disposition": f"attachment; filename={filename}"}
    return Response(content=pdf_bytes, media_type="application/pdf", headers=headers)


@router.get("/operations/{operation_id}/packing-list")
async def pdf_packing_list(
    operation_id: int,
    db: AsyncSession = Depends(get_async_session),
):
    """Download: Packing List para a transportadora."""
    op, containers = await _load_operation_data(operation_id, db)
    pdf_bytes = generate_packing_list(op, containers)
    filename = f"packing_list_{op.get('name', operation_id)}.pdf".replace(" ", "_")
    headers = {**PDF_HEADERS, "Content-Disposition": f"attachment; filename={filename}"}
    return Response(content=pdf_bytes, media_type="application/pdf", headers=headers)


@router.get("/operations/{operation_id}/unit-cost")
async def pdf_unit_cost(
    operation_id: int,
    db: AsyncSession = Depends(get_async_session),
):
    """Download: Custo Unitário por Produto para gerência."""
    op, containers = await _load_operation_data(operation_id, db)
    pdf_bytes = generate_unit_cost(op, containers)
    filename = f"custo_unitario_{op.get('name', operation_id)}.pdf".replace(" ", "_")
    headers = {**PDF_HEADERS, "Content-Disposition": f"attachment; filename={filename}"}
    return Response(content=pdf_bytes, media_type="application/pdf", headers=headers)
