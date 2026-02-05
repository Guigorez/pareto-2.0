from typing import List

from fastapi import APIRouter, Depends, Query
from sqlmodel import Session

from app.core.database import get_session
from app.modules.inventory.repository import get_legacy_inventory
from app.modules.inventory.schemas import InventoryItem

router = APIRouter()


@router.get("/", response_model=List[InventoryItem])
def get_inventory(
    limit: int = Query(
        default=100, ge=1, le=1000, description="Limite de registros a retornar"
    ),
    session: Session = Depends(get_session),
):
    """
    Retorna o estoque atual lido do ERP legado.

    - **limit**: Quantidade máxima de itens (1-1000)

    Retorna lista de produtos em estoque ordenados por quantidade (maior primeiro).
    """
    inventory = get_legacy_inventory(session, limit=limit)
    return inventory
