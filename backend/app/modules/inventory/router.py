from typing import List

from fastapi import APIRouter, Depends, Query
from sqlmodel import Session, select

from app.core.database import get_session
from app.modules.inventory.models import Inventory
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
    Retorna o estoque atual lido do CACHE LOCAL (Sincronizado).
    
    - **limit**: Quantidade máxima de itens (1-1000)
    
    Retorna lista de produtos em estoque ordenados por quantidade (maior primeiro).
    """
    # Query local database instead of ERP
    query = select(Inventory).where(Inventory.quantity > 0).order_by(Inventory.quantity.desc()).limit(limit)
    results = session.exec(query).all()
    
    # Map to Schema
    inventory_items = []
    for item in results:
        inventory_items.append(InventoryItem(
            material_id=item.material_id,
            product_name=item.product_name,
            sku=item.sku,
            barcode=item.barcode,
            quantity=item.quantity,
            reserved=item.reserved,
            cost_price=item.cost_price,
            sales_period=0  # Placeholder
        ))
        
    return inventory_items
