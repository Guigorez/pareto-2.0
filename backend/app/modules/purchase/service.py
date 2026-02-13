
from typing import List, Optional
from datetime import datetime
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from sqlalchemy.orm import selectinload
from sqlalchemy import func

from app.modules.purchase.models import (
    NcmTax, ImportCost, PurchaseOrder, PurchaseItem, SiscomexTax
)
from app.modules.purchase.schemas import (
    NcmTaxCreate, NcmTaxUpdate,
    ImportCostCreate, ImportCostUpdate,
    PurchaseOrderCreate, PurchaseOrderUpdate,
    PurchaseItemCreate, PurchaseItemUpdate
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
    await db.refresh(order)
    return order

async def get_order(db: AsyncSession, order_id: int) -> Optional[PurchaseOrder]:
    # Eager load items
    result = await db.execute(
        select(PurchaseOrder).where(PurchaseOrder.id == order_id).options(selectinload(PurchaseOrder.items))
    )
    return result.scalars().first()

async def recalculate_order(db: AsyncSession, order_id: int) -> Optional[PurchaseOrder]:
    """
    Core Logic: Recalculate all totals, allocated costs, and taxes for the order and its items.
    Steps:
    1. Sum Basic Totals (FOB, CBM, Weight).
    2. Fetch Fixed Costs (Freight, Insurance, etc.).
    3. Allocate costs to items.
    4. Calculate Item Taxes.
    5. Sum Final Totals.
    """
    order = await get_order(db, order_id)
    if not order:
        return None
    
    items = order.items
    if not items:
        # Reset totals if no items
        order.total_products_value = 0
        order.total_cif = 0
        order.total_import_cost = 0
        # ... reset others
        db.add(order)
        await db.commit()
        return order

    # 1. Fetch Global Parameters (Exchange Rate is in Order)
    usd_rate = order.exchange_rate or 1.0 # BRL per USD
    
    # 2. Fetch Import Costs (Fixed Costs in USD or BRL)
    # We suppose we have a map of costs. 
    # For now, let's look for specific names used in spreadsheet
    # "Frete Marítimo", "Seguro Internacional", "Taxa Siscomex", etc.
    import_costs = await get_import_costs(db)
    cost_map = {c.name: c for c in import_costs}
    
    # Helper to get value
    def get_cost_val(name: str) -> float:
        c = cost_map.get(name)
        if not c: return 0.0
        val = c.value
        # If currency is USD, convert to BRL? 
        # Spreadsheet Premissas: "Valor" (USD?) vs "Valor Real" (BRL).
        # Usually freight is USD.
        # Let's assume ImportCost value is in its native currency.
        if c.currency == "USD":
            return val * usd_rate
        return val

    total_freight_global = get_cost_val("Frete Marítimo")
    total_insurance_global = get_cost_val("Seguro Internacional")
    
    # Siscomex: Count unique NCMs and lookup fee scale
    unique_ncms = set(item.ncm_code for item in items if item.ncm_code)
    num_unique = len(unique_ncms)
    
    # Defaults to get_cost_val if not found in scale
    total_siscomex_global = get_cost_val("Taxa Siscomex")
    
    if num_unique > 0:
        result = await db.execute(select(SiscomexTax).where(SiscomexTax.num_ncms == num_unique))
        stax = result.scalars().first()
        if stax:
            total_siscomex_global = stax.value
        elif num_unique > 100:
            # Fallback for > 100 NCMs (following the trend of +2.95 from 51 onwards)
            # This is a safe assumption but usually orders don't exceed 100 NCMs.
            total_siscomex_global = 845.80 + (num_unique - 100) * 2.95

    # 3. Aggregate Item Basic Totals
    total_fob = 0.0
    total_cbm = 0.0
    total_nw = 0.0
    
    for item in items:
        # Calculate Item line totals
        item.total_exw = item.unit_exw * item.quantity
        item.total_fob = item.unit_fob * item.quantity
        
        # Calculate Dimensions
        # If carton_cbm is 0, try to calc from L/W/H
        if item.carton_cbm == 0 and item.carton_length > 0:
            # Assming cm -> cbm (L*W*H / 1000000)
            item.carton_cbm = (item.carton_length * item.carton_width * item.carton_height) / 1000000.0
            
        item.total_cbm = item.carton_cbm * item.carton_quantity
        # If cartons not set, maybe calc from qty / qty_per_carton
        if item.carton_quantity == 0 and item.quantity_per_carton > 0:
             import math
             item.carton_quantity = math.ceil(item.quantity / item.quantity_per_carton)
             item.total_cbm = item.carton_cbm * item.carton_quantity
        
        item.total_net_weight = item.unit_net_weight * item.quantity
        item.total_gross_weight = item.carton_gross_weight * item.carton_quantity
        
        total_fob += item.total_fob
        total_cbm += item.total_cbm
        total_nw += item.total_net_weight

    # Update Order Basic Sums
    order.total_products_value = total_fob # USD
    # Note: total_fob is USD.
    
    # 4. Allocate Costs and Calculate Taxes PER ITEM
    order_total_import_cost = 0.0
    order_total_cif = 0.0
    order_total_ii = 0.0
    order_total_ipi = 0.0
    order_total_pis = 0.0
    order_total_cofins = 0.0
    order_total_siscomex = 0.0
    order_total_icms = 0.0
    
    for item in items:
        # Ratios
        cbm_ratio = (item.total_cbm / total_cbm) if total_cbm > 0 else 0
        fob_ratio = (item.total_fob / total_fob) if total_fob > 0 else 0
        
        item.cbm_percent = cbm_ratio
        
        # Freight Allocation (by CBM)
        # Note: total_freight_global is in BRL (converted above). 
        # But Cost Structure usually does:
        # FOB (USD) + Freight (USD) + Insurance (USD) = CIF (USD) -> converted to BRL for Taxes.
        # Spreadsheet: "FREIGHT" column (W) is in BRL? 
        # Check col W formula: `Premissas!F$3 * O4`. 
        # Premissas F$3 "Frete Maritimo" "Valor Real" (BRL).
        # So yes, calculation is in BRL?
        # But FOB is USD.
        # Let's convert FOB to BRL for tax calc foundation.
        
        item_fob_brl = item.total_fob * usd_rate
        
        item.freight_cost = total_freight_global * cbm_ratio # BRL
        item.insurance_cost = total_insurance_global * fob_ratio # BRL (Usually allocated by value)
        
        # CIF (BRL) - "Valor Aduaneiro"
        item.customs_value = item_fob_brl + item.freight_cost + item.insurance_cost
        
        # Fetch Tax Rates (if not set on item, try to update from NCM table?)
        # For efficiency, we should have eager loaded NCMs or just rely on what is in item.
        # Ideally, when item created, we copy rates. Recalc might need to refresh them.
        # For now assume item has current rates.
        
        # II
        item.ii_value = item.customs_value * item.ii_tax_rate
        
        # IPI (Base = CIF + II)
        item.ipi_value = (item.customs_value + item.ii_value) * item.ipi_tax_rate
        
        # PIS (Base = CIF)
        item.pis_value = item.customs_value * item.pis_tax_rate
        
        # COFINS (Base = CIF)
        item.cofins_value = item.customs_value * item.cofins_tax_rate
        
        # Siscomex (Allocated by FOB ratio for simplicity)
        item.siscomex_value = total_siscomex_global * fob_ratio
        
        # ICMS (Standard Brazilian Import Calculation)
        # Base = (CIF + II + IPI + PIS + COFINS + SISCOMEX) / (1 - ICMS_Rate)
        if item.icms_rate < 1.0:
            numerator = item.customs_value + item.ii_value + item.ipi_value + item.pis_value + item.cofins_value + item.siscomex_value
            item_icms_base = numerator / (1 - item.icms_rate)
            item.icms_value = item_icms_base * item.icms_rate
        else:
            item.icms_value = 0.0

        # Sum Taxes
        item.di_taxes_value = item.ii_value + item.ipi_value + item.pis_value + item.cofins_value + item.siscomex_value + item.icms_value
        
        # Other Costs (Handling, Inland, etc)
        # Assuming 0 for now or user input.
        
        # Total Import Cost
        # = Taxes + Freight + Insurance + Handling...
        # Wait, Freight/Insurance are costs too.
        # "TTL IMPORT COST" (BH) = SUM(DI Taxes + Handling + Inland + Extras...)
        item.total_import_cost = item.di_taxes_value + item.handling_cost + item.inland_cost
        
        # Final Cost
        # = Item FOB (BRL) + Import Cost
        item.final_total_cost = item_fob_brl + item.total_import_cost
        item.unit_final_cost = item.final_total_cost / item.quantity if item.quantity > 0 else 0
        
        # Unit Import Cost (Cost added on top of FOB)
        item.unit_import_cost = item.total_import_cost / item.quantity if item.quantity > 0 else 0
        
        # Accumulate Order Totals
        order_total_import_cost += item.total_import_cost
        order_total_cif += item.customs_value
        
        order_total_ii += item.ii_value
        order_total_ipi += item.ipi_value
        order_total_pis += item.pis_value
        order_total_cofins += item.cofins_value
        order_total_siscomex += item.siscomex_value
        order_total_icms += item.icms_value
        
        db.add(item)
    
    # Update Order Fields
    order.total_freight = total_freight_global
    order.total_insurance = total_insurance_global
    order.total_cif = order_total_cif
    order.total_ii = order_total_ii
    order.total_ipi = order_total_ipi
    order.total_pis = order_total_pis
    order.total_cofins = order_total_cofins
    order.total_siscomex = order_total_siscomex
    order.total_di_taxes = order_total_ii + order_total_ipi + order_total_pis + order_total_cofins + order_total_siscomex + order_total_icms
    
    order.total_import_cost = order_total_import_cost
    order.final_total_cost = (order.total_products_value * usd_rate) + order_total_import_cost
    
    db.add(order)
    await db.commit()
    await db.refresh(order)
    return order

async def create_purchase_item(db: AsyncSession, item_data: PurchaseItemCreate) -> PurchaseItem:
    item = PurchaseItem.model_validate(item_data)
    
    # Fetch NCM rates
    ncm = await get_ncm_tax_by_code(db, item.ncm_code)
    if ncm:
        item.ii_tax_rate = ncm.ii_rate
        item.ipi_tax_rate = ncm.ipi_rate
        item.pis_tax_rate = ncm.pis_rate
        item.cofins_tax_rate = ncm.cofins_rate
        item.icms_rate = ncm.icms_rate
    
    db.add(item)
    await db.commit()
    await db.refresh(item)
    
    # Trigger Recalculate
    if item.order_id:
        await recalculate_order(db, item.order_id)
        # Refresh item to get updated calcs
        await db.refresh(item)
        
    return item
