from app.core.time import utcnow
from app.core.company import Company

from typing import List, Optional

from sqlalchemy import func, or_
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

async def get_ncm_tax_by_code(db: AsyncSession, ncm_code: str, company_id: Optional[int] = None) -> Optional[NcmTax]:
    query = select(NcmTax).where(NcmTax.ncm_code == ncm_code)
    if company_id is not None:
        query = query.where(NcmTax.company_id == company_id)
    result = await db.execute(query)
    return result.scalars().first()

async def create_ncm_tax(db: AsyncSession, ncm_data: NcmTaxCreate, company_id: int) -> NcmTax:
    data_dict = ncm_data.model_dump()
    data_dict["company_id"] = company_id
    ncm = NcmTax(**data_dict)
    db.add(ncm)
    await db.flush()
    await db.refresh(ncm)
    return ncm

async def update_ncm_tax(db: AsyncSession, ncm_code: str, ncm_data: NcmTaxUpdate, company_id: int) -> Optional[NcmTax]:
    ncm = await get_ncm_tax_by_code(db, ncm_code, company_id)
    if not ncm:
        return None
    
    old_code = ncm.ncm_code
    ncm_data_dict = ncm_data.model_dump(exclude_unset=True)
    new_code = ncm_data_dict.get("ncm_code")
    
    # Update NCM Record
    for key, value in ncm_data_dict.items():
        setattr(ncm, key, value)
    
    db.add(ncm)
    
    # Cascade to PurchaseItems for this company only if code changed
    if new_code and new_code != old_code:
        from sqlalchemy import update
        from .models import PurchaseItem
        await db.execute(
            update(PurchaseItem)
            .where(
                PurchaseItem.company_id == company_id,
                PurchaseItem.ncm_code == old_code,
            )
            .values(ncm_code=new_code)
        )
    
    await db.flush()
    await db.refresh(ncm)
    return ncm

async def get_all_ncms(db: AsyncSession, company_id: Optional[int] = None) -> List[NcmTax]:
    query = select(NcmTax)
    if company_id is not None:
        query = query.where(NcmTax.company_id == company_id)
    query = query.order_by(NcmTax.ncm_code)
    result = await db.execute(query)
    return result.scalars().all()

async def delete_ncm_tax(db: AsyncSession, ncm_code: str, company_id: int) -> bool:
    ncm = await get_ncm_tax_by_code(db, ncm_code, company_id)
    if not ncm:
        return False
    await db.delete(ncm)
    await db.flush()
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
    await db.flush()
    await db.refresh(cost)
    return cost

# =============================================================================
# PURCHASE ORDER LOGIC
# =============================================================================

async def create_order(
    db: AsyncSession,
    order_data: PurchaseOrderCreate,
    company_id: int,
) -> PurchaseOrder:
    order = PurchaseOrder(company_id=company_id, **order_data.model_dump())
    db.add(order)
    await db.flush()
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
    await db.flush()
    await db.refresh(order)
    
    # Recalculate everything after basic info update (especially if exchange_rate changed)
    await recalculate_order(db, order_id, commit=False)
    return await get_order(db, order_id)

async def delete_order(db: AsyncSession, order_id: int) -> bool:
    order = await get_order(db, order_id)
    if not order: return False
    
    await db.delete(order)
    await db.flush()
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
    dynamic_total = 0.0
    if getattr(costs, "dynamic_costs", None) and isinstance(costs.dynamic_costs, dict):
        dynamic_total = sum(float(v) for v in costs.dynamic_costs.values() if v)
    return (
        import_tax_total + nationalization_total + costs.inmetro_value +
        taxes_total + products_total + costs.frete_gnh_value + dynamic_total
    )

async def recalculate_operation(
    db: AsyncSession,
    operation_id: int,
    *,
    commit: bool = True,
) -> Optional[ImportOperation]:
    """Recalculate an operation and optionally leave the transaction open.

    Most callers own the recalculation as a standalone write and keep the
    default ``commit=True``. Composite operations, such as updating an
    operation's calculation mode, can pass ``commit=False`` to persist the
    input change and the derived totals in one transaction.
    """
    res_op = await db.execute(
        select(ImportOperation).where(ImportOperation.id == operation_id)
        .options(
            selectinload(ImportOperation.items).selectinload(PurchaseItem.variants),
            selectinload(ImportOperation.containers).selectinload(PurchaseOrder.items).selectinload(PurchaseItem.variants)
        )
    )
    op = res_op.scalars().first()
    if not op: return None

    container_ids = [c.id for c in op.containers] if op.containers else []
    item_filters = [PurchaseItem.operation_id == operation_id]
    if container_ids:
        item_filters.append(PurchaseItem.order_id.in_(container_ids))

    res_items = await db.execute(
        select(PurchaseItem)
        .where(or_(*item_filters))
        .options(selectinload(PurchaseItem.variants))
    )
    all_items = list(res_items.scalars().all())

    # Fallback to relationship collections if direct query returned nothing
    if not all_items:
        if op.items:
            all_items.extend(op.items)
        for c in op.containers:
            if c.items:
                all_items.extend(c.items)

    # Deduplicate items
    seen_ids = set()
    deduped_items = []
    for it in all_items:
        it_id = getattr(it, 'id', None)
        it_key = it_id if it_id is not None else id(it)
        if it_key not in seen_ids:
            seen_ids.add(it_key)
            deduped_items.append(it)
    all_items = deduped_items

    if not all_items:
        for c in op.containers:
            c.total_products_value = 0
            c.total_cif = 0
            c.total_import_cost = 0
            c.final_total_cost = 0
            db.add(c)
        if commit:
            await db.commit()
        return op

    configs_res = await db.execute(select(AppConfig))
    configs = {c.key: c.value for c in configs_res.scalars().all()}

    definitive_total = 0.0
    if op.calculation_mode == "preco_definitivo":
        definitive_res = await db.execute(
            select(OperationDefinitiveCost).where(OperationDefinitiveCost.operation_id == op.id)
        )
        definitive_costs = definitive_res.scalars().first()
        if definitive_costs:
            definitive_total = calculate_definitive_total(definitive_costs)

    usd_rate = op.exchange_rate if (op.exchange_rate and op.exchange_rate > 0) else 1.0

    from app.modules.purchase.math_logic import calculate_operation_math
    calculate_operation_math(all_items, op, configs, usd_rate, definitive_total)

    for item in all_items:
        db.add(item)
        if getattr(item, 'variants', None):
            for v in item.variants:
                db.add(v)

    for c in op.containers:
        o_items = [i for i in all_items if i.order_id == c.id]
        c.exchange_rate = usd_rate
        c.total_products_value = sum(i.total_fob for i in o_items)
        c.total_freight = sum(i.freight_cost for i in o_items)
        c.total_insurance = sum(i.insurance_cost for i in o_items)
        c.total_cif = sum(i.customs_value for i in o_items)
        c.total_ii = sum(i.ii_value for i in o_items)
        c.total_ipi = sum(i.ipi_value for i in o_items)
        c.total_pis = sum(i.pis_value for i in o_items)
        c.total_cofins = sum(i.cofins_value for i in o_items)
        c.total_siscomex = sum(i.siscomex_value for i in o_items)
        c.total_import_cost = sum(i.total_import_cost for i in o_items)
        c.final_total_cost = sum(i.final_total_cost for i in o_items)
        c.total_di_taxes = sum(i.di_taxes_value for i in o_items)
        c.total_handling = sum(i.handling_cost for i in o_items)
        db.add(c)

    if commit:
        await db.commit()
    return op


async def recalculate_order(
    db: AsyncSession,
    order_id: int,
    *,
    commit: bool = True,
) -> Optional[PurchaseOrder]:
    """
    Core Logic: Recalculate all totals, allocated costs, and taxes.
    Ensures operation-wide distribution across all containers.
    """
    res = await db.execute(
        select(PurchaseOrder).where(PurchaseOrder.id == order_id)
        .options(selectinload(PurchaseOrder.items).selectinload(PurchaseItem.variants))
    )
    order = res.scalars().first()
    if not order: return None

    if order.operation_id:
        await recalculate_operation(db, order.operation_id, commit=commit)
        res = await db.execute(select(PurchaseOrder).where(PurchaseOrder.id == order_id))
        return res.scalars().first()

    all_items = list(order.items or [])
    if not all_items:
        order.total_products_value = 0
        order.total_cif = 0
        order.total_import_cost = 0
        order.final_total_cost = 0
        db.add(order)
        if commit:
            await db.commit()
        return order

    configs_res = await db.execute(select(AppConfig))
    configs = {c.key: c.value for c in configs_res.scalars().all()}
    usd_rate = order.exchange_rate or 1.0

    from app.modules.purchase.math_logic import calculate_operation_math
    calculate_operation_math(all_items, None, configs, usd_rate, 0.0)

    for item in all_items:
        db.add(item)

    order.total_products_value = sum(i.total_fob for i in all_items)
    order.total_freight = sum(i.freight_cost for i in all_items)
    order.total_insurance = sum(i.insurance_cost for i in all_items)
    order.total_cif = sum(i.customs_value for i in all_items)
    order.total_ii = sum(i.ii_value for i in all_items)
    order.total_ipi = sum(i.ipi_value for i in all_items)
    order.total_pis = sum(i.pis_value for i in all_items)
    order.total_cofins = sum(i.cofins_value for i in all_items)
    order.total_siscomex = sum(i.siscomex_value for i in all_items)
    order.total_import_cost = sum(i.total_import_cost for i in all_items)
    order.final_total_cost = sum(i.final_total_cost for i in all_items)
    order.total_di_taxes = sum(i.di_taxes_value for i in all_items)
    order.total_handling = sum(i.handling_cost for i in all_items)
    db.add(order)

    if commit:
        await db.commit()
        await db.refresh(order)
    return order

async def create_purchase_item(db: AsyncSession, item_data: PurchaseItemCreate, company_id: int) -> PurchaseItem:
    from app.modules.purchase.models import PurchaseItemVariant
    
    variants_data = item_data.variants
    item_dict = item_data.model_dump(exclude={"variants"})
    item = PurchaseItem.model_validate(item_dict)
    item.company_id = company_id
    ncm = await get_ncm_tax_by_code(db, item.ncm_code, company_id)
    if ncm:
        item.ii_tax_rate = ncm.ii_rate
        item.ipi_tax_rate = ncm.ipi_rate
        item.pis_tax_rate = ncm.pis_rate
        item.cofins_tax_rate = ncm.cofins_rate
        item.icms_rate = ncm.icms_rate
    
    # Initialize packaging and volume dimensions
    qpc = item.quantity_per_carton or 1
    item.carton_quantity = int(item.quantity / qpc) if qpc > 0 else 0
    if item.carton_length and item.carton_width and item.carton_height:
        item.carton_cbm = (item.carton_length * item.carton_width * item.carton_height) / 1_000_000.0
        item.total_cbm = item.carton_cbm * item.carton_quantity
    else:
        item.carton_cbm = 0.0
        item.total_cbm = 0.0

    # For dual mode, aggregate quantity and FOB from variants
    if item.voltage_mode == "dual" and variants_data:
        total_qty = sum(v.quantity for v in variants_data)
        total_fob = sum(v.quantity * v.fob_unit_price for v in variants_data)
        item.quantity = total_qty
        item.unit_fob = round(total_fob / total_qty, 4) if total_qty > 0 else 0.0
        item.total_fob = round(total_fob, 2)
        # Use weighted average selling price
        total_sale = sum(v.quantity * v.selling_price for v in variants_data)
        item.sale_price = round(total_sale / total_qty, 2) if total_qty > 0 else 0.0
        # Recalculate carton quantities if total_qty changed
        item.carton_quantity = int(item.quantity / qpc) if qpc > 0 else 0
        item.total_cbm = item.carton_cbm * item.carton_quantity
    else:
        item.total_fob = round((item.unit_fob or 0.0) * (item.quantity or 0), 2)

    db.add(item)
    await db.flush()
    await db.refresh(item)
    
    # Create variant records
    if item.voltage_mode == "dual" and variants_data:
        for v_data in variants_data:
            variant = PurchaseItemVariant(
                company_id=company_id,
                item_id=item.id,
                voltage=v_data.voltage,
                quantity=v_data.quantity,
                fob_unit_price=v_data.fob_unit_price,
                selling_price=v_data.selling_price,
                sku=getattr(v_data, 'sku', None),
            )
            db.add(variant)
        await db.flush()
        await db.refresh(item)
    
    if item.operation_id:
        await recalculate_operation(db, item.operation_id, commit=False)
        await db.refresh(item)
    elif item.order_id:
        await recalculate_order(db, item.order_id, commit=False)
        await db.refresh(item)
        
    return item


async def update_purchase_item(db: AsyncSession, item_id: int, item_data: PurchaseItemUpdate, order_id: Optional[int] = None, operation_id: Optional[int] = None) -> Optional[PurchaseItem]:
    from sqlalchemy import select, delete
    from app.modules.purchase.models import PurchaseItemVariant
    
    # Construindo o filtro de forma dinâmica
    filters = [PurchaseItem.id == item_id]
    if order_id is not None:
        filters.append(PurchaseItem.order_id == order_id)
    if operation_id is not None:
        filters.append(
            or_(
                PurchaseItem.operation_id == operation_id,
                PurchaseItem.order_id.in_(
                    select(PurchaseOrder.id).where(PurchaseOrder.operation_id == operation_id)
                )
            )
        )
        
    # Reload with variants to ensure they are accessible
    result = await db.execute(
        select(PurchaseItem).where(*filters)
        .options(selectinload(PurchaseItem.variants))
    )
    item = result.scalar_one_or_none()
    if not item: return None

    if operation_id is not None and not item.operation_id:
        item.operation_id = operation_id
    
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
                company_id=item.company_id,
                item_id=item.id,
                voltage=v_data.voltage,
                quantity=v_data.quantity,
                fob_unit_price=v_data.fob_unit_price,
                selling_price=v_data.selling_price,
                sku=getattr(v_data, 'sku', None),
            )
            item.variants.append(variant)

    data = item_data.model_dump(exclude_unset=True, exclude={"variants", "sync_to_catalog"})
    for key, value in data.items(): setattr(item, key, value)
    
    if item_data.ncm_code:
        ncm = await get_ncm_tax_by_code(db, item.ncm_code, item.company_id)
        if ncm:
            item.ii_tax_rate = ncm.ii_rate
            item.ipi_tax_rate = ncm.ipi_rate
            item.pis_tax_rate = ncm.pis_rate
            item.cofins_tax_rate = ncm.cofins_rate
            item.icms_rate = ncm.icms_rate

    # Propagate to catalog if requested
    if getattr(item_data, "sync_to_catalog", False) and item.product_name:
        from sqlalchemy import update
        catalog_values = {}
        if item_data.description is not None:
            catalog_values["description"] = item_data.description
        if item_data.product_code is not None:
            catalog_values["product_code"] = item_data.product_code
        if item_data.photo_url is not None:
            catalog_values["photo_url"] = item_data.photo_url
        if catalog_values:
            await db.execute(
                update(PurchaseItem)
                .where(
                    PurchaseItem.company_id == item.company_id,
                    PurchaseItem.product_name == item.product_name
                )
                .values(**catalog_values)
            )

    db.add(item)
    await db.flush()
    if item.operation_id or operation_id:
        await recalculate_operation(db, item.operation_id or operation_id, commit=False)
    elif item.order_id or order_id:
        await recalculate_order(db, item.order_id or order_id, commit=False)
    
    # Reload item with variants to prevent MissingGreenlet on Pydantic serialization
    stmt = select(PurchaseItem).where(PurchaseItem.id == item.id).options(selectinload(PurchaseItem.variants))
    res = await db.execute(stmt)
    return res.scalars().first()

async def delete_purchase_item(db: AsyncSession, item_id: int, order_id: Optional[int] = None, operation_id: Optional[int] = None, keep_in_catalog: bool = False) -> bool:
    from sqlalchemy import select, delete, or_
    from sqlalchemy.orm.exc import StaleDataError, ObjectDeletedError
    from app.modules.purchase.models import PurchaseOrder
    
    filters = [PurchaseItem.id == item_id]
    if order_id is not None:
        filters.append(PurchaseItem.order_id == order_id)
    if operation_id is not None:
        filters.append(
            or_(
                PurchaseItem.operation_id == operation_id,
                PurchaseItem.order_id.in_(
                    select(PurchaseOrder.id).where(PurchaseOrder.operation_id == operation_id)
                ),
            )
        )
        
    result = await db.execute(select(PurchaseItem).where(*filters))
    item = result.scalar_one_or_none()
    if not item: return False
    
    target_op_id = item.operation_id or operation_id
    if not target_op_id and item.order_id:
        res_order = await db.execute(select(PurchaseOrder.operation_id).where(PurchaseOrder.id == item.order_id))
        target_op_id = res_order.scalar_one_or_none()
    target_order_id = item.order_id or order_id
    
    if keep_in_catalog:
        item.order_id = None
        item.operation_id = None
        db.add(item)
    else:
        from app.modules.purchase.models import PurchaseItemVariant
        await db.execute(delete(PurchaseItemVariant).where(PurchaseItemVariant.item_id == item_id))
        await db.delete(item)
        
    try:
        await db.flush()
    except (StaleDataError, ObjectDeletedError):
        return True

    if target_op_id:
        await recalculate_operation(db, target_op_id, commit=False)
    elif target_order_id:
        await recalculate_order(db, target_order_id, commit=False)
    return True

# =============================================================================
# PRODUCT CATALOG SERVICE
# =============================================================================

async def get_product_catalog(db: AsyncSession, company_id: int) -> List[PurchaseItem]:
    from .models import PurchaseItem
    from sqlalchemy import or_
    
    # Subquery to get the latest ID for each normalized product_name for the company (excluding items marked as catalog deleted)
    subquery = (
        select(
            func.lower(func.trim(PurchaseItem.product_name)).label("norm_name"),
            func.max(PurchaseItem.id).label("max_id")
        )
        .where(
            PurchaseItem.company_id == company_id,
            or_(PurchaseItem.is_catalog_deleted.is_(False), PurchaseItem.is_catalog_deleted.is_(None))
        )
        .group_by(func.lower(func.trim(PurchaseItem.product_name)))
        .subquery()
    )
    
    # Final query to get the full item details
    stmt = (
        select(PurchaseItem)
        .options(selectinload(PurchaseItem.variants))
        .join(subquery, PurchaseItem.id == subquery.c.max_id)
        .where(or_(PurchaseItem.is_catalog_deleted.is_(False), PurchaseItem.is_catalog_deleted.is_(None)))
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
                company_id=company_id,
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
        ncm = await get_ncm_tax_by_code(db, item.ncm_code, company_id)
        if ncm:
            item.ii_tax_rate = ncm.ii_rate
            item.ipi_tax_rate = ncm.ipi_rate
            item.pis_tax_rate = ncm.pis_rate
            item.cofins_tax_rate = ncm.cofins_rate
            item.icms_rate = ncm.icms_rate
            
    db.add(item)
    await db.flush()
    
    stmt = select(PurchaseItem).where(PurchaseItem.id == item.id).options(selectinload(PurchaseItem.variants))
    res = await db.execute(stmt)
    return res.scalars().first()

async def delete_catalog_item(db: AsyncSession, item_id: int, company_id: int) -> bool:
    from sqlalchemy import select, delete, update, func, or_
    from app.modules.purchase.models import PurchaseItemVariant, PurchaseItem
    
    result = await db.execute(
        select(PurchaseItem).where(PurchaseItem.id == item_id, PurchaseItem.company_id == company_id)
    )
    item = result.scalar_one_or_none()
    if not item: return False
    
    product_name = item.product_name
    
    # 1. Soft-delete across all matching records for this product name in this company so older historical shipments won't resurface
    if product_name and product_name.strip():
        await db.execute(
            update(PurchaseItem)
            .where(
                PurchaseItem.company_id == company_id,
                func.trim(func.lower(PurchaseItem.product_name)) == func.trim(func.lower(product_name))
            )
            .values(is_catalog_deleted=True)
        )
    else:
        await db.execute(
            update(PurchaseItem)
            .where(PurchaseItem.id == item_id)
            .values(is_catalog_deleted=True)
        )
        
    # 2. Hard-delete any pure standalone catalog templates (not attached to orders or operations)
    conditions = [
        PurchaseItem.company_id == company_id,
        PurchaseItem.order_id.is_(None),
        PurchaseItem.operation_id.is_(None),
    ]
    if product_name and product_name.strip():
        conditions.append(func.trim(func.lower(PurchaseItem.product_name)) == func.trim(func.lower(product_name)))
    else:
        conditions.append(PurchaseItem.id == item_id)
        
    res = await db.execute(select(PurchaseItem.id).where(*conditions))
    standalone_ids = res.scalars().all()
    
    if standalone_ids:
        await db.execute(
            delete(PurchaseItemVariant).where(PurchaseItemVariant.item_id.in_(standalone_ids))
        )
        await db.execute(
            delete(PurchaseItem).where(PurchaseItem.id.in_(standalone_ids))
        )
        
    await db.flush()
    return True


async def submit_operation_for_review(
    db: AsyncSession,
    operation_id: int,
    company_id: int,
    actor_id: str,
    notes: Optional[str] = None,
) -> Optional[ImportOperation]:
    """Submit an import operation / purchase order for supervisory review."""
    stmt = (
        select(ImportOperation)
        .where(
            ImportOperation.id == operation_id,
            ImportOperation.company_id == company_id,
        )
        .options(
            selectinload(ImportOperation.containers).selectinload(PurchaseOrder.items).selectinload(PurchaseItem.variants),
            selectinload(ImportOperation.items).selectinload(PurchaseItem.variants),
        )
    )
    result = await db.execute(stmt)
    operation = result.scalars().first()
    if not operation:
        return None

    if operation.approval_status in ("approved", "in_review"):
        raise ValueError(f"A operação já está no estado '{operation.approval_status}'.")

    now = utcnow()
    operation.approval_status = "in_review"
    operation.submitted_by = actor_id
    operation.submitted_at = now
    operation.submission_notes = notes
    operation.review_decision = None
    operation.updated_at = now

    db.add(operation)
    await db.flush()
    await db.refresh(operation)
    return operation


async def decide_operation_review(
    db: AsyncSession,
    operation_id: int,
    company_id: int,
    decision: str,
    actor_id: str,
    actor_role: Optional[str] = None,
    notes: Optional[str] = None,
    is_superuser: bool = False,
) -> Optional[ImportOperation]:
    """Approve, request changes or reopen an import operation review."""
    stmt = (
        select(ImportOperation)
        .where(
            ImportOperation.id == operation_id,
            ImportOperation.company_id == company_id,
        )
        .options(
            selectinload(ImportOperation.containers).selectinload(PurchaseOrder.items).selectinload(PurchaseItem.variants),
            selectinload(ImportOperation.items).selectinload(PurchaseItem.variants),
        )
    )
    result = await db.execute(stmt)
    operation = result.scalars().first()
    if not operation:
        return None

    now = utcnow()

    if decision == "approve":
        # Anti-self-approval rule: submitter cannot approve their own purchase order
        if not is_superuser and actor_role != "admin" and operation.submitted_by and operation.submitted_by == actor_id:
            raise PermissionError("A pessoa que preparou e submeteu a operação de compras não pode autoaprovar.")

        # Calculate totals snapshot
        total_fob = sum(
            float(getattr(item, "total_fob", 0.0) or (getattr(item, "quantity", 0) * getattr(item, "unit_fob", 0.0)))
            for item in (operation.items or [])
        )
        total_cif = sum(float(getattr(order, "total_cif", 0.0) or 0.0) for order in (operation.containers or []))
        total_landed = sum(float(getattr(order, "final_total_cost", 0.0) or 0.0) for order in (operation.containers or []))

        operation.approval_status = "approved"
        operation.approved_total_fob = round(total_fob, 2)
        operation.approved_total_cif = round(total_cif, 2)
        operation.approved_total_landed_cost = round(total_landed, 2)
        operation.approved_exchange_rate = float(operation.exchange_rate or 1.0)
        operation.reviewed_by = actor_id
        operation.reviewed_at = now
        operation.review_decision = "approved"
        operation.review_notes = notes

    elif decision == "changes_requested":
        operation.approval_status = "changes_requested"
        operation.reviewed_by = actor_id
        operation.reviewed_at = now
        operation.review_decision = "changes_requested"
        operation.review_notes = notes

    elif decision == "reopen":
        operation.approval_status = "draft"
        operation.review_decision = "reopened"
        operation.review_notes = notes

    else:
        raise ValueError(f"Decisão de revisão inválida: {decision}")

    operation.updated_at = now
    db.add(operation)
    await db.flush()
    await db.refresh(operation)
    return operation
