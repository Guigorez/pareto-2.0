from datetime import datetime
from typing import List, Dict, Any
from sqlmodel import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from app.modules.purchase.models import ImportOperation, PurchaseOrder, PurchaseItem
from app.modules.inventory.models import Inventory
from app.modules.sales.models import SOPTarget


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
            ImportOperation.date_entregue.is_not(None),
        )
    )
    operations = result.scalars().all()
    
    if not operations:
        return {"synced": [], "skipped": [{"sku": "N/A", "reason": "Nenhuma operação válida (com data de entrega) encontrada"}]}
        
    synced_items = []
    skipped_items = []

    valid_operations = []
    for op in operations:
        delivery_date = op.date_entregue
        if not isinstance(delivery_date, datetime):
            skipped_items.append({"sku": "N/A", "reason": f"Operação {op.name} com formato de data inválido"})
            continue

        valid_operations.append((op, delivery_date.year, delivery_date.month))

    # Load the complete operation tree in bulk instead of querying orders and
    # items once per parent.
    operation_ids = [op.id for op, _, _ in valid_operations if op.id is not None]
    orders_by_operation: Dict[int, List[PurchaseOrder]] = {}
    if operation_ids:
        orders_result = await session.execute(
            select(PurchaseOrder).where(
                PurchaseOrder.company_id == company_id,
                PurchaseOrder.operation_id.in_(operation_ids),
            )
        )
        for order in orders_result.scalars().all():
            orders_by_operation.setdefault(order.operation_id, []).append(order)

    order_ids = [
        order.id
        for orders in orders_by_operation.values()
        for order in orders
        if order.id is not None
    ]
    items_by_order: Dict[int, List[PurchaseItem]] = {}
    if order_ids:
        items_result = await session.execute(
            select(PurchaseItem).where(
                PurchaseItem.company_id == company_id,
                PurchaseItem.order_id.in_(order_ids),
            )
        )
        for item in items_result.scalars().all():
            items_by_order.setdefault(item.order_id, []).append(item)

    clean_skus = {
        item.product_sku.strip()
        for items in items_by_order.values()
        for item in items
        if item.product_sku
    }
    inventory_by_sku = {}
    if clean_skus:
        inventory_result = await session.execute(
            select(Inventory).where(
                Inventory.company_id == company_id,
                func.trim(Inventory.sku).in_(clean_skus),
            )
        )
        for inventory_item in inventory_result.scalars().all():
            if inventory_item.sku:
                inventory_by_sku.setdefault(inventory_item.sku.strip(), inventory_item)

    # Map quantities to update by (material_id, year, month).
    quantities_to_sync = {}
    for op, year, month in valid_operations:
        for order in orders_by_operation.get(op.id, []):
            for item in items_by_order.get(order.id, []):
                if not item.product_sku:
                    skipped_items.append({"sku": "N/A", "reason": f"Item '{item.product_name}' sem SKU"})
                    continue

                sku = item.product_sku.strip()
                if not sku:
                    skipped_items.append({"sku": "N/A", "reason": f"Item '{item.product_name}' sem SKU"})
                    continue

                inventory_item = inventory_by_sku.get(sku)
                if not inventory_item:
                    skipped_items.append({"sku": sku, "reason": f"SKU {sku} não encontrado no Inventário"})
                    continue

                mat_id = inventory_item.material_id
                key = (mat_id, year, month)
                if key not in quantities_to_sync:
                    quantities_to_sync[key] = {
                        "sku": sku,
                        "qty": 0,
                    }
                quantities_to_sync[key]["qty"] += item.quantity
                
    # Load existing targets once, then apply all changes in memory.
    targets_by_key = {}
    if quantities_to_sync:
        targets_result = await session.execute(
            select(SOPTarget).where(SOPTarget.company_id == company_id)
        )
        for target in targets_result.scalars().all():
            targets_by_key.setdefault(
                (target.material_id, target.year, target.month), target
            )

    # Aplica as quantidades no SOPTarget em ordem determinística, sem depender
    # da ordem de retorno do banco para os itens ou do dicionário.
    for key in sorted(quantities_to_sync, key=lambda value: (str(value[0]), value[1], value[2])):
        data = quantities_to_sync[key]
        mat_id, year, month = key
        qty = data["qty"]
        sku = data["sku"]

        target = targets_by_key.get(key)
        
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
