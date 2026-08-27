from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_tenant_db as get_async_session

# Models
from app.modules.purchase.models import ImportOperation, PurchaseOrder
from app.modules.tasks.models import Task
from app.modules.inventory.models import ProductProfile
from app.modules.sales.models import Sale

router = APIRouter()

def get_similarity_clause(column, term: str):
    # Uses unaccent and pg_trgm similarity
    return or_(
        func.unaccent(column).ilike(func.unaccent(f"%{term}%")),
        func.similarity(func.unaccent(column), func.unaccent(term)) > 0.25
    )

@router.get("")
async def global_search(
    request: Request,
    q: str = Query(..., min_length=2, description="Search query"),
    db: AsyncSession = Depends(get_async_session)
):
    results = []
    terms = q.strip().split()
    
    # 1. Search Operations
    company_id = request.state.company["id"]

    op_stmt = select(ImportOperation).where(ImportOperation.company_id == company_id)
    for term in terms:
        op_stmt = op_stmt.where(
            or_(
                get_similarity_clause(ImportOperation.name, term),
                get_similarity_clause(ImportOperation.description, term),
                get_similarity_clause(ImportOperation.status, term)
            )
        )
    op_stmt = op_stmt.limit(5)
    
    op_result = await db.execute(op_stmt)
    for op in op_result.scalars().all():
        results.append({
            "id": f"op_{op.id}",
            "type": "operation",
            "title": op.name,
            "subtitle": f"Status: {op.status}",
            "url": f"/purchases/planning?operationId={op.id}"
        })

    # 2. Search Containers (Purchase Orders)
    po_stmt = select(PurchaseOrder).where(PurchaseOrder.company_id == company_id)
    for term in terms:
        po_stmt = po_stmt.where(
            or_(
                get_similarity_clause(PurchaseOrder.name, term),
                get_similarity_clause(PurchaseOrder.supplier, term)
            )
        )
    po_stmt = po_stmt.limit(5)
    
    po_result = await db.execute(po_stmt)
    for container in po_result.scalars().all():
        url = f"/purchases/planning?operationId={container.operation_id}&tab=containers" if container.operation_id else "/purchases"
        results.append({
            "id": f"po_{container.id}",
            "type": "container",
            "title": container.name,
            "subtitle": f"Fornecedor: {container.supplier or 'N/A'}",
            "url": url
        })

    # 3. Search Tasks
    task_stmt = select(Task).where(Task.company_id == company_id)
    for term in terms:
        task_stmt = task_stmt.where(
            or_(
                get_similarity_clause(Task.title, term),
                get_similarity_clause(Task.project, term)
            )
        )
    task_stmt = task_stmt.limit(5)
    
    task_result = await db.execute(task_stmt)
    for task in task_result.scalars().all():
        results.append({
            "id": f"task_{task.id}",
            "type": "task",
            "title": task.title,
            "subtitle": f"Projeto: {task.project or 'N/A'}",
            "url": "/tasks"
        })

    # 4. Search Products
    prod_stmt = select(ProductProfile).where(ProductProfile.company_id == company_id)
    for term in terms:
        prod_stmt = prod_stmt.where(
            or_(
                get_similarity_clause(ProductProfile.display_name, term),
                get_similarity_clause(ProductProfile.product_sku, term)
            )
        )
    prod_stmt = prod_stmt.limit(5)
    
    prod_result = await db.execute(prod_stmt)
    for p in prod_result.scalars().all():
        results.append({
            "id": f"prod_{p.id}",
            "type": "product",
            "title": p.display_name or p.product_sku,
            "subtitle": f"SKU: {p.product_sku}",
            "url": "/sales/products"
        })

    # 5. Search Sales
    sale_stmt = select(Sale).where(Sale.company_id == company_id)
    for term in terms:
        sale_stmt = sale_stmt.where(
            or_(
                get_similarity_clause(Sale.marketplace_order_id, term),
                get_similarity_clause(Sale.channel, term)
            )
        )
    sale_stmt = sale_stmt.limit(5)
    
    sale_result = await db.execute(sale_stmt)
    for s in sale_result.scalars().all():
        results.append({
            "id": f"sale_{s.id}",
            "type": "sale",
            "title": f"Pedido {s.marketplace_order_id or s.erp_order_id}",
            "subtitle": f"Canal: {s.channel} - Total: R$ {s.total_value:.2f}" if s.total_value else f"Canal: {s.channel}",
            "url": "/sales"
        })

    return {"results": results}
