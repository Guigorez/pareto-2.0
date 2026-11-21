"""
Reports Router
==============
GET /api/v1/reports/operations/{id}/summary      → PDF resumo interno
GET /api/v1/reports/operations/{id}/proforma     → Proforma Invoice
GET /api/v1/reports/operations/{id}/packing-list → Packing List
GET /api/v1/reports/operations/{id}/unit-cost    → Custo Unitário
"""

import asyncio

from fastapi import APIRouter, Body, Depends, HTTPException, Request
from fastapi.responses import Response
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.dependencies import get_tenant_db
from app.core.http_client import get_http_client
from app.modules.purchase.access import require_procurement_capability
from app.modules.purchase.models import ImportOperation, PurchaseItem, PurchaseOrder
from app.modules.reports.xlsx_service import (
    _prefetched_images_ctx,
    generate_commercial_invoice_xlsx,
    generate_mold_invoice_xlsx,
    generate_operation_summary_xlsx,
    generate_packing_list_xlsx,
    generate_proforma_invoice_xlsx,
    generate_spare_parts_xlsx,
    generate_unit_cost_xlsx,
    is_safe_public_url,
)

router = APIRouter()

XLSX_HEADERS = {
    "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition": "attachment",
}


async def _prefetch_operation_images(containers: list[dict]) -> dict[str, bytes]:
    """Fetch remote HTTP(S) product photos concurrently with SSRF checks."""
    urls = {
        str(item.get("photo_url"))
        for c in containers
        for item in c.get("items", [])
        if isinstance(item.get("photo_url"), str)
        and item["photo_url"].startswith(("http://", "https://"))
    }
    if not urls:
        return {}

    client = get_http_client()

    async def _fetch_one(url: str) -> tuple[str, bytes | None]:
        if not await asyncio.to_thread(is_safe_public_url, url):
            return url, None
        try:
            resp = await client.get(
                url,
                headers={"User-Agent": "Mozilla/5.0"},
                timeout=5.0,
                follow_redirects=False,
            )
            if resp.status_code == 200 and resp.content:
                return url, resp.content
        except Exception:
            pass
        return url, None

    pairs = await asyncio.gather(*(_fetch_one(u) for u in urls))
    return {u: data for u, data in pairs if data is not None}


async def _render_xlsx(containers: list[dict], builder, *args, **kwargs) -> bytes:
    """Prefetch remote photos on the event loop and render XLSX inside a worker thread."""
    prefetched = await _prefetch_operation_images(containers)
    token = _prefetched_images_ctx.set(prefetched)
    try:
        return await asyncio.to_thread(builder, *args, **kwargs)
    finally:
        _prefetched_images_ctx.reset(token)


async def _load_operation_data(
    operation_id: int, db: AsyncSession, company_id: int | None = None
) -> tuple[dict, list[dict]]:
    """Load operation + containers + items and serialize to plain dicts."""
    # Fetch operation
    op_stmt = select(ImportOperation).where(ImportOperation.id == operation_id)
    if company_id is not None:
        op_stmt = op_stmt.where(ImportOperation.company_id == company_id)
    op_result = await db.execute(op_stmt)
    operation = op_result.scalars().first()
    if not operation:
        raise HTTPException(status_code=404, detail="Operação não encontrada.")

    # Fetch containers scoped to operation and company
    co_stmt = select(PurchaseOrder).where(
        PurchaseOrder.operation_id == operation_id,
        PurchaseOrder.company_id == company_id,
    )
    co_result = await db.execute(co_stmt)
    containers_orm = co_result.scalars().all()

    # Fetch product profiles scoped to company
    res_prof = await db.execute(
        text("SELECT product_sku, display_name, image_url FROM product_profiles WHERE company_id = :company_id"),
        {"company_id": company_id},
    )
    profiles_by_sku = {r[0]: {"display_name": r[1], "image_url": r[2]} for r in res_prof.fetchall() if r[0]}

    def _serialize_item(item) -> dict:
        item_dict = {k: v for k, v in (
            item.model_dump().items() if hasattr(item, "model_dump")
            else item.__dict__.items()
        ) if k != "_sa_instance_state"}
        
        # Serialize variants
        variants_list = [
            {k: v for k, v in (
                variant.model_dump().items() if hasattr(variant, "model_dump")
                else variant.__dict__.items()
            ) if k != "_sa_instance_state"}
            for variant in getattr(item, "variants", [])
        ]
        item_dict["variants"] = variants_list

        # Enrich from product_profiles
        found_prof = None
        for v in variants_list:
            v_sku = v.get("sku")
            if v_sku and v_sku in profiles_by_sku:
                found_prof = profiles_by_sku[v_sku]
                break
        if not found_prof:
            for p_sku, p_data in profiles_by_sku.items():
                d_name = p_data.get("display_name") or ""
                if item_dict.get("product_name") and item_dict["product_name"].lower() in d_name.lower():
                    found_prof = p_data
                    break
        if found_prof:
            if not item_dict.get("photo_url") and found_prof.get("image_url"):
                item_dict["photo_url"] = found_prof["image_url"]
            if not item_dict.get("product_code"):
                d_name = found_prof.get("display_name") or ""
                import re
                match = re.search(r'\b(RA\d+[A-Z]?|RC\d+[A-Z]?)\b', d_name, re.IGNORECASE)
                if match:
                    code = match.group(1).upper()
                    if code == "RA861D":
                        code = "RA862D"
                    item_dict["product_code"] = code

        return item_dict

    # Batch-fetch items for all containers in a single query
    container_ids = [c.id for c in containers_orm if c.id is not None]
    items_by_order_id: dict[int, list] = {}
    if container_ids:
        it_stmt = (
            select(PurchaseItem)
            .where(PurchaseItem.order_id.in_(container_ids))
            .options(selectinload(PurchaseItem.variants))
        )
        it_result = await db.execute(it_stmt)
        for item in it_result.scalars().all():
            items_by_order_id.setdefault(item.order_id, []).append(item)

    containers = []
    for c in containers_orm:
        items_orm = items_by_order_id.get(c.id, [])
        container_dict = c.model_dump() if hasattr(c, "model_dump") else dict(c.__dict__)
        container_dict.pop("_sa_instance_state", None)
        container_dict["items"] = [_serialize_item(i) for i in items_orm]
        containers.append(container_dict)

    # Fetch direct operation items
    dir_stmt = select(PurchaseItem).where(
        PurchaseItem.operation_id == operation_id,
        PurchaseItem.order_id.is_(None)
    ).options(selectinload(PurchaseItem.variants))
    dir_result = await db.execute(dir_stmt)
    direct_items_orm = dir_result.scalars().all()
    direct_items = [_serialize_item(i) for i in direct_items_orm]

    if not containers:
        container_dict = {
            "id": -1,
            "name": getattr(operation, "name", "Contêiner Principal") or "Contêiner Principal",
            "container_type": getattr(operation, "container_type", "40' HC") or "40' HC",
            "items": direct_items,
        }
        containers.append(container_dict)
    elif direct_items:
        containers[0]["items"].extend(direct_items)

    op_dict = operation.model_dump() if hasattr(operation, "model_dump") else dict(operation.__dict__)
    op_dict.pop("_sa_instance_state", None)

    from app.modules.purchase.models import MoldFactory, SupplierFactory

    op_company_id = getattr(operation, "company_id", None)
    all_suppliers: list = []
    all_molds: list = []
    if op_company_id is not None:
        all_suppliers = (
            await db.execute(select(SupplierFactory).where(SupplierFactory.company_id == op_company_id))
        ).scalars().all()
        all_molds = (
            await db.execute(select(MoldFactory).where(MoldFactory.company_id == op_company_id))
        ).scalars().all()

    def _serialize_factory(orm_obj) -> dict:
        data = orm_obj.model_dump() if hasattr(orm_obj, "model_dump") else dict(orm_obj.__dict__)
        data.pop("_sa_instance_state", None)
        return data

    def _match_factory(rows: list, needle: str | None) -> dict | None:
        if not rows:
            return None
        if needle:
            needle_lower = needle.strip().lower()
            for row in rows:
                if needle_lower in (getattr(row, "name", None) or "").lower():
                    return _serialize_factory(row)
        return _serialize_factory(rows[0])

    for container_dict in containers:
        supplier_name = None
        mold_supplier = None
        if container_dict.get("supplier"):
            supplier_name = container_dict.get("supplier")

        if container_dict.get("items"):
            for item in container_dict["items"]:
                if not supplier_name:
                    if item.get("supplier"):
                        supplier_name = item.get("supplier")
                    elif item.get("exporter"):
                        supplier_name = item.get("exporter")

                if not mold_supplier and item.get("mold_supplier"):
                    mold_supplier = item.get("mold_supplier")

        supplier_dict = _match_factory(all_suppliers, supplier_name)
        if supplier_dict:
            container_dict["factory_data"] = supplier_dict
            if not op_dict.get("factory_data"):
                op_dict["factory_data"] = supplier_dict

        mold_dict = _match_factory(all_molds, mold_supplier)
        if mold_dict:
            container_dict["mold_factory_data"] = mold_dict
            if not op_dict.get("mold_factory_data"):
                op_dict["mold_factory_data"] = mold_dict

    return op_dict, containers


@router.get("/operations/{operation_id}/summary")
async def report_summary(
    operation_id: int,
    request: Request,
    db: AsyncSession = Depends(get_tenant_db),
):
    """Download: Resumo Interno da Operação (XLSX)."""
    await require_procurement_capability(request, db, "procurement.reports_export")
    company_id = request.state.company.get("id") if getattr(request.state, "company", None) else None
    op, containers = await _load_operation_data(operation_id, db, company_id=company_id)
    xlsx_bytes = await _render_xlsx(containers, generate_operation_summary_xlsx, op, containers)
    filename = f"resumo_{op.get('name', operation_id)}.xlsx".replace(" ", "_")
    headers = {**XLSX_HEADERS, "Content-Disposition": f"attachment; filename={filename}"}
    return Response(content=xlsx_bytes, media_type=XLSX_HEADERS["Content-Type"], headers=headers)


@router.get("/operations/{operation_id}/proforma")
async def report_proforma(
    operation_id: int,
    request: Request,
    db: AsyncSession = Depends(get_tenant_db),
):
    """Download: Proforma Invoice para o fornecedor (XLSX)."""
    await require_procurement_capability(request, db, "procurement.reports_export")
    company_id = request.state.company.get("id") if getattr(request.state, "company", None) else None
    op, containers = await _load_operation_data(operation_id, db, company_id=company_id)
    doc_overrides = op.get("document_overrides") or {}
    prof_ov = doc_overrides.get("proforma") if isinstance(doc_overrides.get("proforma"), dict) else doc_overrides
    xlsx_bytes = await _render_xlsx(containers, generate_proforma_invoice_xlsx, op, containers, overrides=prof_ov)
    filename = f"proforma_{op.get('name', operation_id)}.xlsx".replace(" ", "_")
    headers = {**XLSX_HEADERS, "Content-Disposition": f"attachment; filename={filename}"}
    return Response(content=xlsx_bytes, media_type=XLSX_HEADERS["Content-Type"], headers=headers)


@router.post("/operations/{operation_id}/proforma")
async def report_proforma_custom(
    operation_id: int,
    request: Request,
    overrides: dict = Body(default_factory=dict),
    db: AsyncSession = Depends(get_tenant_db),
):
    """Download: Proforma Invoice customizada com overrides de edição/preview (XLSX)."""
    await require_procurement_capability(request, db, "procurement.reports_export")
    company_id = request.state.company.get("id") if getattr(request.state, "company", None) else None
    op, containers = await _load_operation_data(operation_id, db, company_id=company_id)
    doc_overrides = op.get("document_overrides") or {}
    base_ov = doc_overrides.get("proforma") if isinstance(doc_overrides.get("proforma"), dict) else doc_overrides
    effective_overrides = dict(base_ov or {})
    if overrides:
        effective_overrides.update(overrides)
    xlsx_bytes = await _render_xlsx(
        containers, generate_proforma_invoice_xlsx, op, containers, overrides=effective_overrides
    )
    filename = f"proforma_{op.get('name', operation_id)}.xlsx".replace(" ", "_")
    headers = {**XLSX_HEADERS, "Content-Disposition": f"attachment; filename={filename}"}
    return Response(content=xlsx_bytes, media_type=XLSX_HEADERS["Content-Type"], headers=headers)


@router.get("/operations/{operation_id}/mold")
async def report_mold(
    operation_id: int,
    request: Request,
    db: AsyncSession = Depends(get_tenant_db),
):
    """Download: Proforma Invoice do Molde (70%) para a fábrica de moldes (XLSX)."""
    await require_procurement_capability(request, db, "procurement.reports_export")
    company_id = request.state.company.get("id") if getattr(request.state, "company", None) else None
    op, containers = await _load_operation_data(operation_id, db, company_id=company_id)
    doc_overrides = op.get("document_overrides") or {}
    mold_ov = doc_overrides.get("mold") if isinstance(doc_overrides.get("mold"), dict) else doc_overrides
    xlsx_bytes = await _render_xlsx(containers, generate_mold_invoice_xlsx, op, containers, overrides=mold_ov)
    filename = f"proforma_mold_{op.get('name', operation_id)}.xlsx".replace(" ", "_")
    headers = {**XLSX_HEADERS, "Content-Disposition": f"attachment; filename={filename}"}
    return Response(content=xlsx_bytes, media_type=XLSX_HEADERS["Content-Type"], headers=headers)


@router.post("/operations/{operation_id}/mold")
async def report_mold_custom(
    operation_id: int,
    request: Request,
    overrides: dict = Body(default_factory=dict),
    db: AsyncSession = Depends(get_tenant_db),
):
    """Download: Proforma Invoice do Molde customizada com overrides de edição/preview (XLSX)."""
    await require_procurement_capability(request, db, "procurement.reports_export")
    company_id = request.state.company.get("id") if getattr(request.state, "company", None) else None
    op, containers = await _load_operation_data(operation_id, db, company_id=company_id)
    doc_overrides = op.get("document_overrides") or {}
    effective_overrides = dict(doc_overrides.get("mold") if isinstance(doc_overrides.get("mold"), dict) else doc_overrides)
    if overrides:
        effective_overrides.update(overrides)
    xlsx_bytes = await _render_xlsx(
        containers, generate_mold_invoice_xlsx, op, containers, overrides=effective_overrides
    )
    filename = f"proforma_mold_{op.get('name', operation_id)}.xlsx".replace(" ", "_")
    headers = {**XLSX_HEADERS, "Content-Disposition": f"attachment; filename={filename}"}
    return Response(content=xlsx_bytes, media_type=XLSX_HEADERS["Content-Type"], headers=headers)


@router.get("/operations/{operation_id}/commercial-invoice")
async def report_commercial_invoice(
    operation_id: int,
    request: Request,
    db: AsyncSession = Depends(get_tenant_db),
):
    """Download: Commercial Invoice para o fornecedor (XLSX)."""
    await require_procurement_capability(request, db, "procurement.reports_export")
    company_id = request.state.company.get("id") if getattr(request.state, "company", None) else None
    op, containers = await _load_operation_data(operation_id, db, company_id=company_id)
    xlsx_bytes = await _render_xlsx(containers, generate_commercial_invoice_xlsx, op, containers)
    filename = f"commercial_invoice_{op.get('name', operation_id)}.xlsx".replace(" ", "_")
    headers = {**XLSX_HEADERS, "Content-Disposition": f"attachment; filename={filename}"}
    return Response(content=xlsx_bytes, media_type=XLSX_HEADERS["Content-Type"], headers=headers)


@router.get("/operations/{operation_id}/packing-list")
async def report_packing_list(
    operation_id: int,
    request: Request,
    db: AsyncSession = Depends(get_tenant_db),
):
    """Download: Packing List para a transportadora (XLSX)."""
    await require_procurement_capability(request, db, "procurement.reports_export")
    company_id = request.state.company.get("id") if getattr(request.state, "company", None) else None
    op, containers = await _load_operation_data(operation_id, db, company_id=company_id)
    xlsx_bytes = await _render_xlsx(containers, generate_packing_list_xlsx, op, containers)
    filename = f"packing_list_{op.get('name', operation_id)}.xlsx".replace(" ", "_")
    headers = {**XLSX_HEADERS, "Content-Disposition": f"attachment; filename={filename}"}
    return Response(content=xlsx_bytes, media_type=XLSX_HEADERS["Content-Type"], headers=headers)


@router.get("/operations/{operation_id}/spare-parts")
async def report_spare_parts(
    operation_id: int,
    request: Request,
    db: AsyncSession = Depends(get_tenant_db),
):
    """Download: Detalhes de Peças de Reposição (Spare Parts) (XLSX)."""
    await require_procurement_capability(request, db, "procurement.reports_export")
    company_id = request.state.company.get("id") if getattr(request.state, "company", None) else None
    op, containers = await _load_operation_data(operation_id, db, company_id=company_id)
    xlsx_bytes = await _render_xlsx(containers, generate_spare_parts_xlsx, op, containers)
    filename = f"spare_parts_{op.get('name', operation_id)}.xlsx".replace(" ", "_")
    headers = {**XLSX_HEADERS, "Content-Disposition": f"attachment; filename={filename}"}
    return Response(content=xlsx_bytes, media_type=XLSX_HEADERS["Content-Type"], headers=headers)


@router.get("/operations/{operation_id}/unit-cost")
async def report_unit_cost(
    operation_id: int,
    request: Request,
    db: AsyncSession = Depends(get_tenant_db),
):
    """Download: Custo Unitário por Produto para gerência (XLSX)."""
    await require_procurement_capability(request, db, "procurement.reports_export")
    company_id = request.state.company.get("id") if getattr(request.state, "company", None) else None
    op, containers = await _load_operation_data(operation_id, db, company_id=company_id)
    xlsx_bytes = await _render_xlsx(containers, generate_unit_cost_xlsx, op, containers)
    filename = f"custo_unitario_{op.get('name', operation_id)}.xlsx".replace(" ", "_")
    headers = {**XLSX_HEADERS, "Content-Disposition": f"attachment; filename={filename}"}
    return Response(content=xlsx_bytes, media_type=XLSX_HEADERS["Content-Type"], headers=headers)
