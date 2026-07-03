from datetime import datetime
from typing import List, Dict, Any
from sqlmodel import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from app.modules.purchase.models import ImportOperation, PurchaseOrder, PurchaseItem
from app.modules.inventory.models import Inventory
from app.modules.sales.models import SOPTarget
import logging

logger = logging.getLogger(__name__)

async def sync_operations_to_sop(
    session: AsyncSession,
    company_id: int,
    operation_ids: List[int],
    mode: str = "overwrite"
) -> Dict[str, List[Any]]:
    """
    Sincroniza compras planejadas (ImportOperations) com as metas de compra no SOPTarget.
    
    mode: "overwrite" substitui as quantidades no SOP, "add" soma incrementalmente.
    """
    # 1. Busca operacoes selecionadas e com date_entregue preenchido
    result = await session.execute(
        select(ImportOperation)
        .where(
            ImportOperation.company_id == company_id,
            ImportOperation.id.in_(operation_ids),
            ImportOperation.date_entregue != None,
            ImportOperation.date_entregue != ""
        )
    )
    operations = result.scalars().all()
    
    if not operations:
        return {"synced": [], "skipped": [{"sku": "N/A", "reason": "Nenhuma operação válida (com data de entrega) encontrada"}]}
        
    synced_items = []
    skipped_items = []
    
    # Mapear quantidades a atualizar por (material_id, year, month)
    quantities_to_sync = {}
    
    for op in operations:
        try:
            date_str = op.date_entregue.split("T")[0]
            dt = datetime.strptime(date_str, "%Y-%m-%d")
            year = dt.year
            month = dt.month
        except Exception as e:
            logger.error(f"Erro ao parsear date_entregue {op.date_entregue}: {e}")
            skipped_items.append({"sku": "N/A", "reason": f"Operação {op.name} com formato de data inválido"})
            continue
            
        # Busca ordens da operação
        orders_result = await session.execute(
            select(PurchaseOrder).where(PurchaseOrder.operation_id == op.id)
        )
        orders = orders_result.scalars().all()
        
        for order in orders:
            items_result = await session.execute(
                select(PurchaseItem).where(PurchaseItem.order_id == order.id)
            )
            items = items_result.scalars().all()
            
            for item in items:
                if not item.product_sku:
                    skipped_items.append({"sku": "N/A", "reason": f"Item '{item.product_name}' sem SKU"})
                    continue
                    
                # Buscar material_id no inventário
                inv_result = await session.execute(
                    select(Inventory)
                    .where(
                        Inventory.company_id == company_id,
                        func.trim(Inventory.sku) == item.product_sku.strip()
                    )
                )
                inventory_item = inv_result.scalars().first()
                
                if not inventory_item:
                    skipped_items.append({"sku": item.product_sku, "reason": f"SKU {item.product_sku} não encontrado no Inventário"})
                    continue
                    
                mat_id = inventory_item.material_id
                key = (mat_id, year, month)
                if key not in quantities_to_sync:
                    quantities_to_sync[key] = {
                        "sku": item.product_sku,
                        "qty": 0
                    }
                quantities_to_sync[key]["qty"] += item.quantity
                
    # Aplica as quantidades no SOPTarget
    for key, data in quantities_to_sync.items():
        mat_id, year, month = key
        qty = data["qty"]
        sku = data["sku"]
        
        target_result = await session.execute(
            select(SOPTarget)
            .where(
                SOPTarget.company_id == company_id,
                SOPTarget.material_id == mat_id,
                SOPTarget.year == year,
                SOPTarget.month == month
            )
        )
        target = target_result.scalars().first()
        
        if not target:
            target = SOPTarget(
                company_id=company_id,
                material_id=mat_id,
                year=year,
                month=month,
                planned_purchase_qty=qty
            )
            session.add(target)
        else:
            if mode == "overwrite":
                target.planned_purchase_qty = qty
            else: # add
                target.planned_purchase_qty += qty
                
        synced_items.append({
            "material_id": mat_id,
            "sku": sku,
            "qty": qty,
            "year": year,
            "month": month
        })
        
    await session.commit()
    
    return {
        "synced": synced_items,
        "skipped": skipped_items
    }
