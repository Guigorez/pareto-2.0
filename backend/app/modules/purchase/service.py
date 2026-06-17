
from typing import List, Optional

from sqlalchemy import func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from sqlalchemy.orm import selectinload

from app.modules.config.models import AppConfig
from app.modules.purchase.models import (
    ImportCost,
    ImportOperation,
    NcmTax,
    OperationDefinitiveCost,
    PurchaseItem,
    PurchaseOrder,
    SiscomexTax,
)
from app.modules.purchase.schemas import (
    ImportCostUpdate,
    NcmTaxCreate,
    NcmTaxUpdate,
    PurchaseItemCreate,
    PurchaseItemUpdate,
    PurchaseOrderCreate,
    PurchaseOrderUpdate,
)

# =============================================================================
# NCM TAX SERVICE
# =============================================================================

async def get_ncm_tax_by_code(db: AsyncSession, ncm_code: str) -> Optional[NcmTax]:
    result = await db.execute(select(NcmTax).where(NcmTax.ncm_code == ncm_code))
    return result.scalars().first()

async def create_ncm_tax(db: AsyncSession, ncm_data: NcmTaxCreate) -> NcmTax:
    ncm = NcmTax.model_validate(ncm_data)
    db.add(ncm)
    await db.commit()
    await db.refresh(ncm)
    return ncm

async def update_ncm_tax(db: AsyncSession, ncm_code: str, ncm_data: NcmTaxUpdate) -> Optional[NcmTax]:
    ncm = await get_ncm_tax_by_code(db, ncm_code)
    if not ncm:
        return None
    
    old_code = ncm.ncm_code
    ncm_data_dict = ncm_data.model_dump(exclude_unset=True)
    new_code = ncm_data_dict.get("ncm_code")
    
    # Update NCM Record
    for key, value in ncm_data_dict.items():
        setattr(ncm, key, value)
    
    db.add(ncm)
    
    # Cascade to PurchaseItems if code changed
    if new_code and new_code != old_code:
        # We need to import PurchaseItem here to avoid circular dependencies 
        # but since it's already in the module, we just use it.
        from sqlalchemy import update

        from .models import PurchaseItem
        await db.execute(
            update(PurchaseItem)
            .where(PurchaseItem.ncm_code == old_code)
            .values(ncm_code=new_code)
        )
    
    await db.commit()
    await db.refresh(ncm)
    return ncm

async def get_all_ncms(db: AsyncSession) -> List[NcmTax]:
    result = await db.execute(select(NcmTax))
    return result.scalars().all()

async def delete_ncm_tax(db: AsyncSession, ncm_code: str) -> bool:
    ncm = await get_ncm_tax_by_code(db, ncm_code)
    if not ncm:
        return False
    await db.delete(ncm)
    await db.commit()
    return True

# =============================================================================
# IMPORT COST SERVICE (PREMISSAS)
# =============================================================================

async def get_import_costs(db: AsyncSession) -> List[ImportCost]:
    result = await db.execute(select(ImportCost))
    return result.scalars().all()

async def get_siscomex_fees(db: AsyncSession) -> List[SiscomexTax]:
    result = await db.execute(select(SiscomexTax).order_by(SiscomexTax.num_ncms))
    return result.scalars().all()

async def update_import_cost(db: AsyncSession, cost_id: int, cost_data: ImportCostUpdate) -> Optional[ImportCost]:
    result = await db.execute(select(ImportCost).where(ImportCost.id == cost_id))
    cost = result.scalars().first()
    if not cost:
        return None
    
    cost_data_dict = cost_data.model_dump(exclude_unset=True)
    for key, value in cost_data_dict.items():
        setattr(cost, key, value)
    
    db.add(cost)
    await db.commit()
    await db.refresh(cost)
    return cost

# =============================================================================
# PURCHASE ORDER LOGIC
# =============================================================================

async def create_order(db: AsyncSession, order_data: PurchaseOrderCreate) -> PurchaseOrder:
    order = PurchaseOrder.model_validate(order_data)
    db.add(order)
    await db.commit()
    # Re-fetch with items loaded (selectinload) for safe serialization
    return await get_order(db, order.id)



async def get_order(db: AsyncSession, order_id: int) -> Optional[PurchaseOrder]:
    # Eager load items + variants
    result = await db.execute(
        select(PurchaseOrder).where(PurchaseOrder.id == order_id).options(
            selectinload(PurchaseOrder.items).selectinload(PurchaseItem.variants),
            selectinload(PurchaseOrder.operation)
        )
    )
    return result.scalars().first()

async def update_order(db: AsyncSession, order_id: int, order_data: PurchaseOrderUpdate) -> Optional[PurchaseOrder]:
    order = await get_order(db, order_id)
    if not order: return None
    
    data = order_data.model_dump(exclude_unset=True)
    for key, value in data.items():
        setattr(order, key, value)
    
    db.add(order)
    await db.commit()
    await db.refresh(order)
    
    # Recalculate everything after basic info update (especially if exchange_rate changed)
    await recalculate_order(db, order_id)
    return await get_order(db, order_id)

async def delete_order(db: AsyncSession, order_id: int) -> bool:
    order = await get_order(db, order_id)
    if not order: return False
    
    await db.delete(order)
    await db.commit()
    return True

def calculate_siscomex(n: int) -> float:
    """Calculates the Siscomex fee based on the number of additions (SKUs)."""
    if n <= 0: return 0.0
    base = 115.67
    total = base
    for i in range(1, n + 1):
        if i <= 2: total += 38.56
        elif i <= 5: total += 30.85
        elif i <= 10: total += 23.14
        elif i <= 20: total += 15.43
        elif i <= 50: total += 7.72
        else: total += 3.86
    return total

def calculate_definitive_total(costs: OperationDefinitiveCost) -> float:
    """Matches the Preco Definitivo grand total used by the frontend sheet."""
    import_tax_total = (
        costs.ii_value + costs.ipi_value + costs.pis_value +
        costs.cofins_value + costs.siscomex_value
    )
    nationalization_total = (
        costs.icms_value + costs.afrmm_value + costs.armazenagem_dtc +
        costs.armazenagem_clif + costs.transporte_dtc + costs.scanner_ioa +
        costs.honorarios_despacho + costs.emissao_li + costs.taxa_li +
        costs.sda_value + costs.transporte_value + costs.tarifas_bancarias
    )
    taxes_total = costs.recebimento_lisa + costs.inspecao_qima
    products_total = costs.produtos_pi + costs.produtos_mold
    return (
        import_tax_total + nationalization_total + costs.inmetro_value +
        taxes_total + products_total + costs.frete_gnh_value
    )

async def recalculate_order(db: AsyncSession, order_id: int) -> Optional[PurchaseOrder]:
    """
    Core Logic: Recalculate all totals, allocated costs, and taxes.
    Ensures operation-wide distribution across all containers.
    """
    import math

    # 1. Fetch the Target Order
    res = await db.execute(
        select(PurchaseOrder).where(PurchaseOrder.id == order_id)
        .options(selectinload(PurchaseOrder.items).selectinload(PurchaseItem.variants))
    )
    order = res.scalars().first()
    if not order: return None

    # 2. Identify all Orders in the Operation
    op_id = order.operation_id
    all_orders = [order]
    if op_id:
        res_ops = await db.execute(
            select(PurchaseOrder).where(PurchaseOrder.operation_id == op_id, PurchaseOrder.id != order_id)
            .options(selectinload(PurchaseOrder.items).selectinload(PurchaseItem.variants))
        )
        all_orders.extend(res_ops.scalars().all())

    # 3. Collect all items across all orders
    all_items = []
    for o in all_orders:
        all_items.extend(o.items)

    if not all_items:
        # Reset current order if empty
        order.total_products_value = 0
        order.total_cif = 0
        order.total_import_cost = 0
        order.final_total_cost = 0
        db.add(order)
        await db.commit()
        return order

    # =========================================================================
    # 0. FETCH CONFIGURATIONS & OPERATION
    # =========================================================================
    configs_res = await db.execute(select(AppConfig))
    configs = {c.key: c.value for c in configs_res.scalars().all()}
    
    op = None
    if op_id:
        op_res = await db.execute(select(ImportOperation).where(ImportOperation.id == op_id))
        op = op_res.scalars().first()

    definitive_total = 0.0
    if op and op.calculation_mode == "preco_definitivo":
        definitive_res = await db.execute(
            select(OperationDefinitiveCost).where(OperationDefinitiveCost.operation_id == op.id)
        )
        definitive_costs = definitive_res.scalars().first()
        if definitive_costs:
            definitive_total = calculate_definitive_total(definitive_costs)

    usd_rate = order.exchange_rate or 1.0 
    if op and op.exchange_rate > 0:
        usd_rate = op.exchange_rate
    from app.modules.purchase.math_logic import calculate_operation_math
    calculate_operation_math(all_items, op, configs, usd_rate, definitive_total)
    
    for item in all_items:
        db.add(item)
        if getattr(item, 'variants', None):
            for v in item.variants:
                db.add(v)

    # 4. Update all orders affected
    for o in all_orders:
        o_items = [i for i in all_items if i.order_id == o.id]
        o.exchange_rate = usd_rate
        o.total_products_value = sum(i.total_fob for i in o_items)
        o.total_freight = sum(i.freight_cost for i in o_items)
        o.total_insurance = sum(i.insurance_cost for i in o_items)
        o.total_cif = sum(i.customs_value for i in o_items)
        o.total_ii = sum(i.ii_value for i in o_items)
        o.total_ipi = sum(i.ipi_value for i in o_items)
        o.total_pis = sum(i.pis_value for i in o_items)
        o.total_cofins = sum(i.cofins_value for i in o_items)
        o.total_siscomex = sum(i.siscomex_value for i in o_items)
        o.total_import_cost = sum(i.total_import_cost for i in o_items)
        o.final_total_cost = sum(i.final_total_cost for i in o_items)
        o.total_di_taxes = sum(i.di_taxes_value for i in o_items)
        o.total_handling = sum(i.handling_cost for i in o_items)
        db.add(o)

    await db.commit()
    await db.refresh(order)
    return order

async def create_purchase_item(db: AsyncSession, item_data: PurchaseItemCreate, company_id: int) -> PurchaseItem:
    from app.modules.purchase.models import PurchaseItemVariant
    
    variants_data = item_data.variants
    item_dict = item_data.model_dump(exclude={"variants"})
    item = PurchaseItem.model_validate(item_dict)
    item.company_id = company_id
    ncm = await get_ncm_tax_by_code(db, item.ncm_code)
    if ncm:
        item.ii_tax_rate = ncm.ii_rate
        item.ipi_tax_rate = ncm.ipi_rate
        item.pis_tax_rate = ncm.pis_rate
        item.cofins_tax_rate = ncm.cofins_rate
        item.icms_rate = ncm.icms_rate
    
    # For dual mode, aggregate quantity and FOB from variants
    if item.voltage_mode == "dual" and variants_data:
        total_qty = sum(v.quantity for v in variants_data)
        total_fob = sum(v.quantity * v.fob_unit_price for v in variants_data)
        item.quantity = total_qty
        item.unit_fob = round(total_fob / total_qty, 4) if total_qty > 0 else 0.0
        # Use weighted average selling price
        total_sale = sum(v.quantity * v.selling_price for v in variants_data)
        item.sale_price = round(total_sale / total_qty, 2) if total_qty > 0 else 0.0
    
    db.add(item)
    await db.commit()
    await db.refresh(item)
    
    # Create variant records
    if item.voltage_mode == "dual" and variants_data:
        for v_data in variants_data:
            variant = PurchaseItemVariant(
                item_id=item.id,
                voltage=v_data.voltage,
                quantity=v_data.quantity,
                fob_unit_price=v_data.fob_unit_price,
                selling_price=v_data.selling_price,
                sku=getattr(v_data, 'sku', None),
            )
            db.add(variant)
        await db.commit()
        await db.refresh(item)
    
    if item.order_id:
        await recalculate_order(db, item.order_id)
        await db.refresh(item)
        
    return item


async def update_purchase_item(db: AsyncSession, order_id: int, item_id: int, item_data: PurchaseItemUpdate) -> Optional[PurchaseItem]:
    from sqlalchemy import select, delete
    from app.modules.purchase.models import PurchaseItemVariant
    
    # Reload with variants to ensure they are accessible
    result = await db.execute(
        select(PurchaseItem).where(PurchaseItem.id == item_id, PurchaseItem.order_id == order_id)
        .options(selectinload(PurchaseItem.variants))
    )
    item = result.scalar_one_or_none()
    if not item: return None
    
    # Handle Variants if provided
    variants_data = item_data.variants
    if variants_data is not None:
        # Clear relationship to avoid InvalidRequestError on deleted objects
        item.variants = []
        # Sync variants: delete and recreate
        await db.execute(delete(PurchaseItemVariant).where(PurchaseItemVariant.item_id == item_id))
        
        mode_to_use = item_data.voltage_mode or item.voltage_mode
        if mode_to_use == "dual":
            total_qty = sum(v.quantity for v in variants_data)
            total_fob = sum(v.quantity * v.fob_unit_price for v in variants_data)
            total_sale = sum(v.quantity * v.selling_price for v in variants_data)
            
            # Update parent item quantity and prices based on variants
            item.quantity = total_qty
            item.unit_fob = round(total_fob / total_qty, 4) if total_qty > 0 else 0.0
            item.sale_price = round(total_sale / total_qty, 2) if total_qty > 0 else 0.0
            
        # Create new variants
        for v_data in variants_data:
            variant = PurchaseItemVariant(
                item_id=item.id,
                voltage=v_data.voltage,
                quantity=v_data.quantity,
                fob_unit_price=v_data.fob_unit_price,
                selling_price=v_data.selling_price,
                sku=getattr(v_data, 'sku', None),
            )
            item.variants.append(variant)

    data = item_data.model_dump(exclude_unset=True, exclude={"variants"})
    for key, value in data.items(): setattr(item, key, value)
    
    if item_data.ncm_code:
        ncm = await get_ncm_tax_by_code(db, item.ncm_code)
        if ncm:
            item.ii_tax_rate = ncm.ii_rate
            item.ipi_tax_rate = ncm.ipi_rate
            item.pis_tax_rate = ncm.pis_rate
            item.cofins_tax_rate = ncm.cofins_rate
            item.icms_rate = ncm.icms_rate
            
    db.add(item)
    await db.commit()
    await recalculate_order(db, order_id)
    
    # Reload item with variants to prevent MissingGreenlet on Pydantic serialization
    stmt = select(PurchaseItem).where(PurchaseItem.id == item.id).options(selectinload(PurchaseItem.variants))
    res = await db.execute(stmt)
    return res.scalars().first()

async def delete_purchase_item(db: AsyncSession, order_id: int, item_id: int, keep_in_catalog: bool = False) -> bool:
    from sqlalchemy import select
    result = await db.execute(
        select(PurchaseItem).where(PurchaseItem.id == item_id, PurchaseItem.order_id == order_id)
    )
    item = result.scalar_one_or_none()
    if not item: return False
    
    if keep_in_catalog:
        item.order_id = None
        db.add(item)
    else:
        await db.delete(item)
        
    await db.commit()
    await recalculate_order(db, order_id)
    return True

# =============================================================================
# PRODUCT CATALOG SERVICE
# =============================================================================

async def get_product_catalog(db: AsyncSession, company_id: int) -> List[PurchaseItem]:
    from .models import PurchaseItem, PurchaseOrder, ImportOperation
    
    # Subquery to get the latest ID for each product_name for the company
    subquery = (
        select(
            PurchaseItem.product_name,
            func.max(PurchaseItem.id).label("max_id")
        )
        .where(PurchaseItem.company_id == company_id)
        .group_by(PurchaseItem.product_name)
        .subquery()
    )
    
    # Final query to get the full item details
    stmt = (
        select(PurchaseItem)
        .options(selectinload(PurchaseItem.variants))
        .join(subquery, PurchaseItem.id == subquery.c.max_id)
        .order_by(PurchaseItem.product_name)
    )
    
    result = await db.execute(stmt)
    return result.scalars().all()

async def update_catalog_item(db: AsyncSession, item_id: int, item_data: PurchaseItemUpdate, company_id: int) -> Optional[PurchaseItem]:
    from sqlalchemy import select, delete
    from app.modules.purchase.models import PurchaseItemVariant
    
    result = await db.execute(
        select(PurchaseItem).where(PurchaseItem.id == item_id, PurchaseItem.company_id == company_id)
        .options(selectinload(PurchaseItem.variants))
    )
    item = result.scalar_one_or_none()
    if not item: return None
    
    # Handle Variants if provided
    variants_data = item_data.variants
    if variants_data is not None:
        # Clear relationship to avoid InvalidRequestError on deleted objects
        item.variants = []
        # Sync variants: delete and recreate
        await db.execute(delete(PurchaseItemVariant).where(PurchaseItemVariant.item_id == item_id))
        
        mode_to_use = item_data.voltage_mode or item.voltage_mode
        if mode_to_use == "dual":
            total_qty = sum(v.quantity for v in variants_data)
            total_fob = sum(v.quantity * v.fob_unit_price for v in variants_data)
            total_sale = sum(v.quantity * v.selling_price for v in variants_data)
            
            item.quantity = total_qty
            item.unit_fob = round(total_fob / total_qty, 4) if total_qty > 0 else 0.0
            item.sale_price = round(total_sale / total_qty, 2) if total_qty > 0 else 0.0
            
        for v_data in variants_data:
            variant = PurchaseItemVariant(
                item_id=item.id,
                voltage=v_data.voltage,
                quantity=v_data.quantity,
                fob_unit_price=v_data.fob_unit_price,
                selling_price=v_data.selling_price,
                sku=getattr(v_data, 'sku', None),
            )
            item.variants.append(variant)

    data = item_data.model_dump(exclude_unset=True, exclude={"variants"})
    for key, value in data.items(): setattr(item, key, value)
    
    if item_data.ncm_code:
        ncm = await get_ncm_tax_by_code(db, item.ncm_code)
        if ncm:
            item.ii_tax_rate = ncm.ii_rate
            item.ipi_tax_rate = ncm.ipi_rate
            item.pis_tax_rate = ncm.pis_rate
            item.cofins_tax_rate = ncm.cofins_rate
            item.icms_rate = ncm.icms_rate
            
    db.add(item)
    await db.commit()
    
    stmt = select(PurchaseItem).where(PurchaseItem.id == item.id).options(selectinload(PurchaseItem.variants))
    res = await db.execute(stmt)
    return res.scalars().first()

async def delete_catalog_item(db: AsyncSession, item_id: int, company_id: int) -> bool:
    from sqlalchemy import select, delete
    from app.modules.purchase.models import PurchaseItemVariant
    
    result = await db.execute(
        select(PurchaseItem).where(PurchaseItem.id == item_id, PurchaseItem.company_id == company_id)
    )
    item = result.scalar_one_or_none()
    if not item: return False
    
    # Delete variants first
    await db.execute(delete(PurchaseItemVariant).where(PurchaseItemVariant.item_id == item_id))
    
    await db.delete(item)
    await db.commit()
    return True