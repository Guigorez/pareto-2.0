from typing import List

from sqlalchemy import text
from sqlmodel import Session

from app.core.database import erp_engine
from app.modules.inventory.cost_overrides import get_cost_for_sku
from app.modules.inventory.schemas import InventoryItem


def get_legacy_inventory(session: Session, limit: int = 100) -> List[InventoryItem]:
    # We ignore the passed 'session' (App DB) and use erp_engine
    with Session(erp_engine) as erp_session:
        return _get_legacy_inventory_internal(erp_session, limit)


def _get_legacy_inventory_internal(
    session: Session, limit: int = 100
) -> List[InventoryItem]:
    """
    Recupera o estoque do banco legado via Raw SQL.
    """
    query = text("""
        SELECT TOP (:limit)
            e.MATERIAL_ID as material_id,
            MAX(m.DESCRICAO) as product_name,
            MAX(m.COD_INTERNO) as sku,
            MAX(m.COD_BARRAS) as barcode,
            SUM(e.ESTOQUE) as quantity,
            SUM(e.RESERVA) as reserved,
            MAX(e.VLR_CUSTO) as cost_price
        FROM dbo.ESTOQUE_MATERIAIS e WITH (NOLOCK)
        LEFT JOIN dbo.MATERIAIS m WITH (NOLOCK) ON e.MATERIAL_ID = m.CODID
        WHERE e.ESTOQUE > 0
        GROUP BY e.MATERIAL_ID
        ORDER BY SUM(e.ESTOQUE) DESC
    """)

    # Use execute() for raw SQL in SQLAlchemy 2.0+ / SQLModel
    # Note: SQL Server requires simple parameter binding for TOP
    result = session.execute(query, {"limit": limit})

    inventory_items = []
    for row in result.mappings():
        item = InventoryItem(
            material_id=row["material_id"],
            product_name=row["product_name"] or "Sem Descrição",
            sku=(row["sku"] or "").strip() or None,
            barcode=(row["barcode"] or "").strip() or None,
            quantity=float(row["quantity"] or 0),
            reserved=float(row["reserved"] or 0),
            cost_price=get_cost_for_sku(row["sku"], float(row["cost_price"] or 0)),
            sales_period=0,  # Placeholder para V1
        )
        inventory_items.append(item)

    return inventory_items
