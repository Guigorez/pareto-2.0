
from typing import List, Optional
from datetime import datetime
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from sqlalchemy.orm import selectinload, joinedload
from sqlalchemy import func

from app.modules.purchase.models import (
    NcmTax, ImportCost, PurchaseOrder, PurchaseItem, SiscomexTax, ImportOperation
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
    # Re-fetch with items loaded (selectinload) for safe serialization
    return await get_order(db, order.id)

async def get_order(db: AsyncSession, order_id: int) -> Optional[PurchaseOrder]:
    # Eager load items
    result = await db.execute(
        select(PurchaseOrder).where(PurchaseOrder.id == order_id).options(
            selectinload(PurchaseOrder.items),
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

async def recalculate_order(db: AsyncSession, order_id: int) -> Optional[PurchaseOrder]:
    """
    Core Logic: Recalculate all totals, allocated costs, and taxes for the order (Container) and its items.
    Supports Operation -> Container hierarchy.
    Updated Phase 20: 
    - EXW = 30% of FOB
    - Customs Value = EXW + Freight + Insurance
    - Handling Alloc = % Customs Value
    """
    # Eager load items and operation
    stmt = (
        select(PurchaseOrder)
        .where(PurchaseOrder.id == order_id)
        .options(
            selectinload(PurchaseOrder.items),
            # joinedload(PurchaseOrder.operation) # Relationship loading is flaky, we will fetch explicitly
        )
    ).execution_options(populate_existing=True)
    result = await db.execute(stmt)
    order = result.scalars().first()

    if not order:
        return None
    
    items = order.items
    if not items:
        # Reset totals if no items
        order.total_products_value = 0
        order.total_cif = 0
        order.total_import_cost = 0
        order.total_freight = 0
        order.total_insurance = 0
        db.add(order)
        await db.commit()
        return order
    
    # 1. Determine Global Parameters (Operation vs Order Override)
    # Explicitly fetch operation to ensure we have it
    op = None
    if order.operation_id:
        op_res = await db.execute(select(ImportOperation).where(ImportOperation.id == order.operation_id))
        op = op_res.scalars().first()
    
    # Defaults
    usd_rate = order.exchange_rate or 1.0 
    if op and op.exchange_rate > 0:
        usd_rate = op.exchange_rate

    # Initialize Global Values (in BRL unless specified)
    total_freight_global = 0.0
    total_insurance_global = 0.0
    total_thc_global = 0.0
    total_siscomex_val = 0.0
    
    # Handling / Local Costs components
    cost_freight_agent = 0.0
    cost_merchant_marine = 0.0
    cost_storage = 0.0
    cost_li_licensing = 0.0
    cost_li_emission = 0.0
    cost_pro_employment = 0.0
    cost_customs_broker = 0.0
    cost_national_transport = 0.0
    cost_lisa = 0.0
    cost_inspection = 0.0
    cost_advisory = 0.0
    cost_icms_fixed = 0.0

    if op:
        # Use Operation Values
        total_freight_global = op.freight_value * usd_rate
        total_insurance_global = op.insurance_value
        total_thc_global = op.thc_value
        total_siscomex_val = op.siscomex_value
        
        cost_freight_agent = op.freight_agent_fee
        cost_merchant_marine = op.merchant_marine_tax
        cost_storage = op.storage_fee
        cost_li_licensing = op.li_licensing_fee
        cost_li_emission = op.li_emission_fee
        cost_pro_employment = op.pro_employment_fund
        cost_customs_broker = op.customs_broker_fee
        cost_national_transport = op.national_transport_cost
        
        cost_lisa = op.lisa_reception_fee
        cost_inspection = op.inspection_fee 
        op_icms_rate = op.icms_fixed_cost / 100.0
        cost_advisory = op.advisory_fee
        
    else:
        op_icms_rate = 0.0
        # Legacy Fallback
        import_costs = await get_import_costs(db)
        cost_map = {c.name: c for c in import_costs}
        
        def get_legacy_val(name: str) -> float:
            c = cost_map.get(name)
            if not c: return 0.0
            val = c.value
            if c.currency == "USD": return val * usd_rate
            return val
            
        total_freight_global = get_legacy_val("Frete Marítimo")
        total_insurance_global = get_legacy_val("Seguro Internacional")
        total_thc_global = get_legacy_val("Capatazia / THC")
        total_siscomex_val = get_legacy_val("Taxa Siscomex")

    # Siscomex Calc
    if total_siscomex_val == 0:
        unique_ncms = set(item.ncm_code for item in items if item.ncm_code)
        num_unique = len(unique_ncms)
        if num_unique > 0:
            res_sc = await db.execute(select(SiscomexTax).where(SiscomexTax.num_ncms == num_unique))
            stax = res_sc.scalars().first()
            if stax:
                total_siscomex_val = stax.value
            elif num_unique > 100:
                total_siscomex_val = 845.80 + (num_unique - 100) * 2.95

    # ... (Start of function remains similar, fetching and initializing)
    
    # 3. First Pass: Calculate individual item basics and Order totals for allocation
    order_total_fob = 0.0
    order_total_cbm = 0.0
    order_total_nw = 0.0
    order_total_payment_exw = 0.0
    
    import math
    
    for item in items:
        # Quantities & Dimensions
        if item.quantity_per_carton > 0:
             item.carton_quantity = math.ceil(item.quantity / item.quantity_per_carton)
             item.unit_net_weight = item.carton_net_weight / item.quantity_per_carton
             item.unit_gross_weight = item.carton_gross_weight / item.quantity_per_carton
        
        if item.carton_length > 0 and item.carton_width > 0 and item.carton_height > 0:
            item.carton_cbm = (item.carton_length * item.carton_width * item.carton_height) / 1_000_000.0
        else:
            item.carton_cbm = 0.0
            
        item.total_cbm = item.carton_cbm * (item.carton_quantity or 0)
        
        # Weights
        item.total_net_weight = item.unit_net_weight * item.quantity
        item.total_gross_weight = item.carton_gross_weight * (item.carton_quantity or 0) if item.carton_gross_weight > 0 else (item.unit_gross_weight * item.quantity)
        
        # FOB / EXW
        item.total_fob = item.unit_fob * item.quantity
        item.unit_exw = item.unit_fob * 0.30
        item.total_exw = item.unit_exw * item.quantity
        
        # Payment
        item.payment_exw = item.total_exw
        item.fob_30_percent = item.payment_exw
        item.payment_100_usd = item.total_fob
        item.total_payment = item.payment_100_usd * usd_rate
        
        # Aggregates
        order_total_fob += item.total_fob
        order_total_cbm += item.total_cbm
        order_total_nw += item.total_net_weight
        order_total_payment_exw += item.payment_exw

    # Totals for allocation relative to the whole OPERATION
    others_exw_sum = 0.0
    others_enter_invoice_sum = 0.0
    
    if op:
        # Global EXW Sum
        stmt_others_exw = (
            select(func.sum(PurchaseItem.payment_exw))
            .join(PurchaseOrder)
            .where(PurchaseOrder.operation_id == op.id, PurchaseOrder.id != order_id)
        )
        res_others_exw = await db.execute(stmt_others_exw)
        others_exw_sum = res_others_exw.scalar() or 0.0
        
        # Global Enter Invoice Sum (For Extra Cost allocation)
        # Note: This relies on 'enter_invoice' being persisted from previous recalcs of other orders.
        stmt_others_ei = (
            select(func.sum(PurchaseItem.enter_invoice))
            .join(PurchaseOrder)
            .where(PurchaseOrder.operation_id == op.id, PurchaseOrder.id != order_id)
        )
        res_others_ei = await db.execute(stmt_others_ei)
        others_enter_invoice_sum = res_others_ei.scalar() or 0.0
    
    global_exw_operation_total = others_exw_sum + order_total_payment_exw
    
    # CIF Approx for Ratio
    global_cif_operation_total = (global_exw_operation_total * usd_rate) + total_freight_global + total_insurance_global
    
    # Global Fees
    total_handling_fees = (
        cost_storage + cost_freight_agent + cost_li_licensing + cost_li_emission +
        cost_pro_employment + cost_lisa + cost_inspection + cost_customs_broker + cost_advisory
    )
    
    # Retrieve Extra Global Cost (F26) - Now mapped to Inspection Fee (USD) * Rate
    # User Formula: Premissas!$F$26 * [@[% ENTER INVOICE]]
    # Premissas F26 is Inspection Fee.
    op_extra_cost_brl = (op.inspection_fee * usd_rate) if op else 0.0

    # 4. Second Pass: Taxes, Handling, Enter Invoice

    # 4. Second Pass: Taxes, Handling, Enter Invoice
    local_enter_invoice_sum = 0.0
    
    for item in items:
        # Ratios
        cbm_ratio = (item.total_cbm / order_total_cbm) if order_total_cbm > 0 else 0
        fob_ratio = (item.total_fob / order_total_fob) if order_total_fob > 0 else 0
        
        item.cbm_percent = cbm_ratio
        item.net_weight_percent = (item.total_net_weight / order_total_nw) if order_total_nw > 0 else 0
        
        # Allocations
        item.freight_cost = total_freight_global * cbm_ratio
        item.insurance_cost = total_insurance_global * fob_ratio
        item.freight_di = item.freight_cost 
        item.insurance_di = item.insurance_cost
        
        # CIF (BRL)
        item.customs_value = (item.payment_exw * usd_rate) + item.freight_di + item.insurance_di
        
        # % CSTM VALUE
        if global_cif_operation_total > 0:
            item.customs_value_percent = item.customs_value / global_cif_operation_total
        else:
            item.customs_value_percent = 0.0
            
        # Taxes
        item.ii_value = item.customs_value * item.ii_tax_rate
        item.ipi_value = (item.customs_value + item.ii_value) * item.ipi_tax_rate
        item.pis_value = item.customs_value * item.pis_tax_rate
        item.cofins_value = item.customs_value * item.cofins_tax_rate
        item.siscomex_value = total_siscomex_val * fob_ratio
        
        item.di_taxes_value = (
            item.ii_value + item.ipi_value + item.pis_value + 
            item.cofins_value + item.siscomex_value
        )
        
        # BRAZIL MAN (Handling)
        item.handling_cost = total_handling_fees * item.customs_value_percent
        
        # Enter Invoice
        item.enter_invoice = item.di_taxes_value + item.handling_cost + item.customs_value
        local_enter_invoice_sum += item.enter_invoice
        
        # Intermediate Allocations (Inland, etc.) for use in Pass 3
        item.thc_cost = total_thc_global * cbm_ratio
        item.coaching_cost = cost_advisory * fob_ratio
        item.inland_cost = cost_national_transport * cbm_ratio

    # 5. Third Pass: Extra Cost Allocation & Finalizing
    
    # Global Enter Invoice Total
    global_enter_invoice_total = others_enter_invoice_sum + local_enter_invoice_sum
    
    for item in items:
        # % ENTER INVOICE
        if global_enter_invoice_total > 0:
            item.enter_invoice_percent = item.enter_invoice / global_enter_invoice_total
        else:
            item.enter_invoice_percent = 0.0
            
        # Extra Cost (Allocated Inspection Fee)
        item.extra_cost = op_extra_cost_brl * item.enter_invoice_percent
        
        # TTL EXTRA COST = INLAND + FCA + EXTRA
        # Note: We include Inland Cost as requested by user formula implied range (Inland:Extra)
        item.total_extra_cost = item.inland_cost + item.fca_cost + item.extra_cost
        
        # Products Value & ICMS
        icms_rate_to_use = op_icms_rate if op_icms_rate > 0 else item.icms_rate
        if 0 < icms_rate_to_use < 1.0:
            item.products_value_brl = item.enter_invoice / (1 - icms_rate_to_use)
            item.icms_value = item.products_value_brl * icms_rate_to_use
        else:
            item.products_value_brl = item.enter_invoice
            item.icms_value = 0.0
            
        # Total Import Cost
        item.total_import_cost = (
            item.di_taxes_value + item.thc_cost + item.handling_cost +
            item.total_extra_cost + item.coaching_cost +
            (cost_merchant_marine * fob_ratio) # Verify if Merchant Marine is separate or in Handling? Usually separate tax.
        )
        item.real_total_import_cost = item.total_import_cost
        
        # Final Total Cost
        item.final_total_cost = (item.total_fob * usd_rate) + item.total_import_cost
        
        # Unit Costs
        item.unit_import_cost = item.total_import_cost / item.quantity if item.quantity > 0 else 0
        item.unit_final_cost = item.final_total_cost / item.quantity if item.quantity > 0 else 0
        
        # Market Analysis
        if item.unit_final_cost > 0:
            item.markup = (item.sale_price - item.unit_final_cost) / item.unit_final_cost
            
        # Sales Taxes (Automated Formulas)
        item.difal_venda_cost = item.sale_price * 0.01
        item.pis_cofins_venda_cost = item.sale_price * 0.20
        item.shopee_cost = item.sale_price * 0.05
        item.shopee_coupon_cost = item.sale_price * 0.05
        item.other_sales_cost = 2.07 + 3.55 # = 5.62
        
        # ICMS formula: (Price - DIFAL - ICMS) * 9.25%
        # Resolves to: ICMS * (1 + 0.0925) = 0.0925 * (Price - DIFAL)
        item.icms_venda_cost = (item.sale_price - item.difal_venda_cost) * 0.0925 / 1.0925
            
        # Sales Taxes Total Unit
        sales_taxes_unit = (
            item.difal_venda_cost + item.icms_venda_cost + item.pis_cofins_venda_cost +
            item.shopee_cost + item.shopee_coupon_cost + item.other_sales_cost
        )
        
        # Unit Final Cost = Unit Import Cost + Sales Taxes
        item.unit_final_cost = item.unit_final_cost + sales_taxes_unit
        
        item.margin_contribution = (item.sale_price * item.quantity) - item.final_total_cost - (sales_taxes_unit * item.quantity)
        if (item.sale_price * item.quantity) > 0:
            item.margin_contribution_percent = item.margin_contribution / (item.sale_price * item.quantity)
            
        # MC Neto (Acre Costs remain manual or zero for now)
        acre_costs_unit = (
            item.icms_acre_cost + item.pis_cofins_acre_cost + 
            item.pis_cofins_shopee_cost + item.inland_freight_cost + item.ipi_acre_cost + item.difal_cost
        )
        item.margin_net = item.margin_contribution - (acre_costs_unit * item.quantity)
        if (item.sale_price * item.quantity) > 0:
            item.margin_net_percent = item.margin_net / (item.sale_price * item.quantity)

        db.add(item)
    
    # 6. Update Order Record
    order.exchange_rate = usd_rate
    order.total_freight = total_freight_global
    order.total_insurance = total_insurance_global
    order.total_products_value = order_total_fob
    
    order.total_cif = sum(i.customs_value for i in items)
    order.total_di_taxes = sum(i.di_taxes_value for i in items)
    order.total_import_cost = sum(i.total_import_cost for i in items)
    order.final_total_cost = (order.total_products_value * usd_rate) + order.total_import_cost
    
    order.total_ii = sum(i.ii_value for i in items)
    order.total_ipi = sum(i.ipi_value for i in items)
    order.total_pis = sum(i.pis_value for i in items)
    order.total_cofins = sum(i.cofins_value for i in items)
    order.total_siscomex = sum(i.siscomex_value for i in items)
    order.total_handling = sum(i.handling_cost for i in items)
    
    db.add(order)
    await db.commit()
    await db.refresh(order)
    return order

async def create_purchase_item(db: AsyncSession, item_data: PurchaseItemCreate) -> PurchaseItem:
    item = PurchaseItem.model_validate(item_data)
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
    
    if item.order_id:
        await recalculate_order(db, item.order_id)
        await db.refresh(item)
        
    return item


async def update_purchase_item(db: AsyncSession, order_id: int, item_id: int, item_data: PurchaseItemUpdate) -> Optional[PurchaseItem]:
    from sqlalchemy import select
    result = await db.execute(
        select(PurchaseItem).where(PurchaseItem.id == item_id, PurchaseItem.order_id == order_id)
    )
    item = result.scalar_one_or_none()
    if not item: return None
    data = item_data.model_dump(exclude_unset=True)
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
    await db.refresh(item)
    await recalculate_order(db, order_id)
    await db.refresh(item)
    return item

async def delete_purchase_item(db: AsyncSession, order_id: int, item_id: int) -> bool:
    from sqlalchemy import select
    result = await db.execute(
        select(PurchaseItem).where(PurchaseItem.id == item_id, PurchaseItem.order_id == order_id)
    )
    item = result.scalar_one_or_none()
    if not item: return False
    await db.delete(item)
    await db.commit()
    await recalculate_order(db, order_id)
    return True
