from fastapi import APIRouter, Depends, Query
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_tenant_db as get_async_session

# Models
from app.modules.purchase.models import ImportOperation, PurchaseOrder
from app.modules.tasks.models import Task

router = APIRouter()

@router.get("")
async def global_search(
    q: str = Query(..., min_length=2, description="Search query"),
    db: AsyncSession = Depends(get_async_session)
):
    results = []
    
    search_term = f"%{q}%"

    # 1. Search Operations
    op_stmt = select(ImportOperation).where(
        or_(
            ImportOperation.name.ilike(search_term),
            ImportOperation.description.ilike(search_term),
            ImportOperation.status.ilike(search_term)
        )
    ).limit(5)
    
    op_result = await db.execute(op_stmt)
    operations = op_result.scalars().all()
    
    for op in operations:
        results.append({
            "id": f"op_{op.id}",
            "type": "operation",
            "title": op.name,
            "subtitle": f"Status: {op.status}",
            "url": f"/purchases/planning?operationId={op.id}"
        })

    # 2. Search Containers (Purchase Orders)
    po_stmt = select(PurchaseOrder).where(
        or_(
            PurchaseOrder.name.ilike(search_term),
            PurchaseOrder.supplier.ilike(search_term)
        )
    ).limit(5)
    
    po_result = await db.execute(po_stmt)
    containers = po_result.scalars().all()
    
    for container in containers:
        # Default route; if it belongs to an operation, point there
        url = f"/purchases/planning?operationId={container.operation_id}&tab=containers" if container.operation_id else "/purchases"
        results.append({
            "id": f"po_{container.id}",
            "type": "container",
            "title": container.name,
            "subtitle": f"Fornecedor: {container.supplier or 'N/A'}",
            "url": url
        })

    # 3. Search Tasks
    task_stmt = select(Task).where(
        or_(
            Task.title.ilike(search_term),
            Task.project.ilike(search_term)
        )
    ).limit(5)
    
    task_result = await db.execute(task_stmt)
    tasks = task_result.scalars().all()
    
    for task in tasks:
        results.append({
            "id": f"task_{task.id}",
            "type": "task",
            "title": task.title,
            "subtitle": f"Projeto: {task.project or 'N/A'}",
            "url": "/tasks"
        })

    return {"results": results}
