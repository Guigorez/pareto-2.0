from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_tenant_db as get_async_session
from app.modules.purchase.repurchase_service import calculate_repurchase_suggestions

router = APIRouter()

@router.get("/repurchase-suggestions", response_model=List[dict])
async def get_repurchase_suggestions(
    min_urgency: Optional[str] = Query(None, description="Filtra por urgência (ex: Crítico, Atenção, Planejável)"),
    db: AsyncSession = Depends(get_async_session)
):
    """
    Retorna uma lista de SKUs que precisam de recompra, baseada no forecast de 30 dias e estoque atual.
    """
    suggestions = await calculate_repurchase_suggestions(db, min_urgency)
    return suggestions
