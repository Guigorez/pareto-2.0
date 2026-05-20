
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
    
    def get_cfg_float(key: str, default: float) -> float:
        val = configs.get(key)
        try: return float(val) if val is not None else default
        except: return default

    # Rates from config
    cfg_difal = get_cfg_float('difal_rate', 0.14)
    cfg_icms_venda = get_cfg_float('icms_venda_rate', 0.01)
    cfg_pis_cofins = get_cfg_float('pis_cofins_rate', 0.0925)
    cfg_shopee = get_cfg_float('shopee_rate', 0.14)
    cfg_shopee_fixed = get_cfg_float('shopee_fixed_cost', 26.0)
    cfg_shopee_coupon = get_cfg_float('shopee_coupon_rate', 0.05)
    cfg_inland_freight = get_cfg_float('inland_freight_rate', 0.06)
    cfg_other_sales = get_cfg_float('other_sales_cost', 5.62)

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

    # =========================================================================
    # 1. PASS 1 — Item Basics & Global Sums
    # =========================================================================
    global_fob_sum = 0.0
    global_cbm_sum = 0.0
    global_nw_sum = 0.0
    global_payment_sum = 0.0
    
    for item in all_items:
        # Carton quantities & Weights
        if item.quantity_per_carton > 0:
            item.carton_quantity = math.ceil(item.quantity / item.quantity_per_carton)
            item.unit_net_weight = math.ceil((item.carton_net_weight / item.quantity_per_carton) * 1000)
            item.unit_gross_weight = math.ceil((item.carton_gross_weight / item.quantity_per_carton) * 1000)
        
        # CBM
        if item.carton_length > 0 and item.carton_width > 0 and item.carton_height > 0:
            item.carton_cbm = (item.carton_length * item.carton_width * item.carton_height) / 1_000_000.0
        else:
            item.carton_cbm = 0.0
            
        item.total_cbm = item.carton_cbm * (item.carton_quantity or 0)
        item.total_net_weight = item.carton_net_weight * (item.carton_quantity or 0) if item.carton_net_weight > 0 else (item.unit_net_weight / 1000) * item.quantity
        item.total_gross_weight = item.carton_gross_weight * (item.carton_quantity or 0) if item.carton_gross_weight > 0 else 0
        
        # Variants Aggregate
        if item.voltage_mode == "dual" and item.variants:
            v_qty = sum(v.quantity for v in item.variants)
            v_fob = sum(v.fob_unit_price * v.quantity for v in item.variants)
            if v_qty > 0:
                item.quantity = v_qty
                item.unit_fob = v_fob / v_qty
            item.total_fob = v_fob
        else:
            item.total_fob = item.unit_fob * item.quantity

        item.unit_exw = item.unit_fob * 0.30
        item.total_exw = round(item.unit_exw * item.quantity, 2)
        item.fob_30_percent = round(item.total_fob * 0.30, 2)
        item.fob_70_percent = item.total_fob - item.fob_30_percent
        item.payment_exw = item.total_exw * usd_rate
        item.payment_est = item.total_fob * usd_rate
        item.payment_100_usd = 0.0
        item.total_payment = math.ceil(item.total_fob * usd_rate * 100) / 100.0

        global_fob_sum += item.total_fob
        global_cbm_sum += item.total_cbm
        global_nw_sum += item.total_net_weight
        global_payment_sum += item.total_payment

    # =========================================================================
    # 2. OPERATION-WIDE COSTS
    # =========================================================================
    # Group items by product name to allocate fixed costs at product level
    product_totals = {}
    for item in all_items:
        key = item.product_name.strip().lower()
        if key not in product_totals:
            product_totals[key] = {"total_qty": 0, "items": []}
        product_totals[key]["total_qty"] += item.quantity
        product_totals[key]["items"].append(item)
        
    unique_products_count = len(product_totals) if len(product_totals) > 0 else 1
    
    item_shares = {}
    for key, data in product_totals.items():
        tot_qty = data["total_qty"]
        for item in data["items"]:
            share = (item.quantity / tot_qty) if tot_qty > 0 else (1.0 / len(data["items"]))
            item_shares[id(item)] = share

    total_freight_brl = (op.freight_value * usd_rate) if op and op.freight_value else 0.0
    total_insurance_brl = (op.insurance_value * usd_rate) if op and op.insurance_value else 0.0
    total_thc_brl = op.thc_value if op and op.thc_value else 0.0
    total_handling_fees = 0.0
    op_icms_rate = 0.0
    op_extra_cost_brl = 0.0
    
    if op:
        # Auto-Siscomex based on total additions (one per product SKU across ALL containers)
        op.siscomex_value = calculate_siscomex(unique_products_count)
        op.merchant_marine_tax = (total_freight_brl + total_insurance_brl) * 0.08

        # Brazil Man follows Premissas!F22: agent, AFRMM, storage, Siscomex,
        # broker, and other customs expenses. Other-cost fields stay separate.
        total_handling_fees = (
            op.freight_agent_fee + op.merchant_marine_tax + op.storage_fee +
            op.siscomex_value + op.customs_broker_fee + op.li_licensing_fee
        )
        op_icms_rate = op.icms_fixed_cost / 100.0
        op_extra_cost_brl = op.extra_cost or 0.0
    
    # In the current Premissas layout, Siscomex belongs to the Nacionalizacao block
    # that feeds Brazil Man, not to the DI taxes line.
    total_siscomex_brl = 0.0 if op else calculate_siscomex(unique_products_count)

    # =========================================================================
    # 3. PASS 2 — Distribution & Taxes
    # =========================================================================
    global_enter_invoice_sum = 0.0
    global_customs_value_sum = 0.0
    
    # First pass of Pass 2 to calculate Enter Invoice sum for all items
    for item in all_items:
        cbm_ratio = (item.total_cbm / global_cbm_sum) if global_cbm_sum > 0 else 0
        nw_ratio = (item.total_net_weight / global_nw_sum) if global_nw_sum > 0 else 0
        
        item.freight_cost = total_freight_brl * cbm_ratio
        item.freight_di = total_freight_brl * nw_ratio
        item.insurance_cost = (total_insurance_brl / unique_products_count) * item_shares[id(item)]
        item.insurance_di = total_insurance_brl * nw_ratio
        item.customs_value = item.payment_exw + item.freight_di + item.insurance_di
        global_customs_value_sum += item.customs_value
        
        item.ii_value = item.customs_value * item.ii_tax_rate
        item.ipi_value = (item.customs_value + item.ii_value) * item.ipi_tax_rate
        item.pis_value = item.customs_value * item.pis_tax_rate
        item.cofins_value = item.customs_value * item.cofins_tax_rate
        item.siscomex_value = (total_siscomex_brl / unique_products_count) * item_shares[id(item)]
        
        item.di_taxes_value = (
            item.ii_value + item.ipi_value + item.pis_value + 
            item.cofins_value + item.siscomex_value
        )
        
    for item in all_items:
        cstm_value_ratio = (item.customs_value / global_customs_value_sum) if global_customs_value_sum > 0 else 0
        item.handling_cost = total_handling_fees * cstm_value_ratio
        item.enter_invoice = item.di_taxes_value + item.handling_cost + item.customs_value
        global_enter_invoice_sum += item.enter_invoice

    # Final Pass — Extra Costs, ICMS, Profitability
    for item in all_items:
        cbm_ratio = (item.total_cbm / global_cbm_sum) if global_cbm_sum > 0 else 0
        nw_ratio = (item.total_net_weight / global_nw_sum) if global_nw_sum > 0 else 0
        
        item.cbm_percent = cbm_ratio
        item.enter_invoice_percent = (item.enter_invoice / global_enter_invoice_sum) if global_enter_invoice_sum > 0 else 0
        item.payment_percent = (item.total_payment / global_payment_sum) if global_payment_sum > 0 else 0.0
        item.net_weight_percent = nw_ratio
        
        item.extra_cost = op_extra_cost_brl * item.enter_invoice_percent
        item.total_extra_cost = item.extra_cost
        
        icms_rate_to_use = op_icms_rate if op_icms_rate > 0 else item.icms_rate
        if 0 < icms_rate_to_use < 1.0:
            item.products_value_brl = item.enter_invoice / (1 - icms_rate_to_use)
            item.icms_value = item.products_value_brl * icms_rate_to_use
        else:
            item.products_value_brl = item.enter_invoice
            item.icms_value = 0.0
            
        item.thc_cost = total_thc_brl * nw_ratio
        item.coaching_cost = ((op.advisory_fee if op else 0.0) / unique_products_count) * item_shares[id(item)]
        
        # Total Import Cost
        item.total_import_cost = (
            item.total_payment + item.di_taxes_value + item.handling_cost + 
            item.icms_value + item.freight_cost + 
            item.thc_cost + item.insurance_cost + item.coaching_cost
        )
        item.real_total_import_cost = item.total_import_cost + item.total_extra_cost
        item.final_total_cost = (
            definitive_total * item.enter_invoice_percent
            if definitive_total > 0
            else item.real_total_import_cost
        )
        item.unit_import_cost = item.real_total_import_cost / item.quantity if item.quantity > 0 else 0

        # Sales Calculations
        item.difal_venda_cost = item.sale_price * cfg_difal
        item.icms_venda_cost = item.sale_price * cfg_icms_venda
        item.pis_cofins_venda_cost = (item.sale_price - item.difal_venda_cost - item.icms_venda_cost) * cfg_pis_cofins
        item.shopee_cost = item.sale_price * cfg_shopee
        item.shopee_coupon_cost = item.sale_price * cfg_shopee_coupon
        item.other_sales_cost = cfg_other_sales
        item.inland_freight_cost = item.sale_price * cfg_inland_freight
        item.difal_cost = item.difal_venda_cost
        gross_weight_g = item.unit_gross_weight * 1000 if item.unit_gross_weight < 100 else item.unit_gross_weight
        if item.sale_price > 79:
            if gross_weight_g < 501:
                marketplace_shipping = 26.95
            elif gross_weight_g < 1001:
                marketplace_shipping = 29.95
            elif gross_weight_g < 2001:
                marketplace_shipping = 34.95
            elif gross_weight_g < 5001:
                marketplace_shipping = 42.45
            elif gross_weight_g < 9001:
                marketplace_shipping = 55.45
            else:
                marketplace_shipping = 79.95
        else:
            marketplace_shipping = 0.0
        item.our_price = (math.floor((((item.sale_price - marketplace_shipping) * 0.9) / 5) + 0.5) * 5) - 0.1 if item.sale_price > 0 else 0.0
        
        # Shopee fixed fee only applies for products with sale_price >= R$199
        effective_shopee_fixed = cfg_shopee_fixed if item.sale_price >= 199 else 0.0
        sales_taxes_unit = (
            item.difal_venda_cost + item.icms_venda_cost + item.pis_cofins_venda_cost +
            item.shopee_cost + effective_shopee_fixed + item.shopee_coupon_cost + item.other_sales_cost
        )
        item.unit_final_cost = item.unit_import_cost + sales_taxes_unit
        
        # Profitability
        item.markup = (item.sale_price / item.unit_final_cost) if item.unit_final_cost > 0 else 0
        item.margin_contribution = item.sale_price - item.unit_final_cost
        item.margin_contribution_percent = (item.margin_contribution / item.sale_price) if item.sale_price > 0 else 0
        
        # MC Neto (after fixed taxes that might not be in MC)
        icms_acre = item.icms_value / item.quantity if item.quantity > 0 else 0
        pis_cofins_acre = (item.pis_value + item.cofins_value) / item.quantity if item.quantity > 0 else 0
        pis_cofins_venda_shopee_acre = item.shopee_cost * 0.0925
        frete_interno_acre = item.inland_freight_cost * 0.0925
        # Preserve user manual input for ipi_acre_cost if it is already set (non-zero), otherwise default to 0.0
        if item.ipi_acre_cost is not None and item.ipi_acre_cost != 0.0:
            ipi_acre = item.ipi_acre_cost
        else:
            ipi_acre = 0.0
            
        item.icms_acre_cost = icms_acre
        item.pis_cofins_acre_cost = pis_cofins_acre
        item.pis_cofins_shopee_cost = pis_cofins_venda_shopee_acre
        item.ipi_acre_cost = ipi_acre
        
        item.margin_net = item.margin_contribution + icms_acre + pis_cofins_acre + pis_cofins_venda_shopee_acre + frete_interno_acre + ipi_acre
        item.margin_net_percent = (item.margin_net / item.sale_price) if item.sale_price > 0 else 0
        
        # MC Sem Difal
        item.margin_no_difal = item.margin_net + item.difal_cost
        item.margin_no_difal_percent = (item.margin_no_difal / item.sale_price) if item.sale_price > 0 else 0

        # Variant Logic
        if item.voltage_mode == "dual":
            # Ensure variants are loaded
            if not item.variants and item.id:
                 # This shouldn't happen with selectinload but safety first
                 pass
            
            for v in item.variants:
                non_fob_total_cost = item.real_total_import_cost - (item.total_fob * usd_rate)
                v_unit_non_fob = non_fob_total_cost / item.quantity if item.quantity > 0 else 0
                v.unit_import_cost = (v.fob_unit_price * usd_rate) + v_unit_non_fob
                v_price = v.selling_price if v.selling_price > 0 else item.sale_price
                v_difal_venda_cost = v_price * cfg_difal
                v_icms_venda_cost = v_price * cfg_icms_venda
                v_pis_cofins_venda_cost = (v_price - v_difal_venda_cost - v_icms_venda_cost) * cfg_pis_cofins
                v_shopee_cost = v_price * cfg_shopee
                v_shopee_coupon_cost = v_price * cfg_shopee_coupon
                v_inland_freight_cost = v_price * cfg_inland_freight
                v_effective_shopee_fixed = cfg_shopee_fixed if v_price >= 199 else 0.0
                v_sales_taxes_unit = (
                    v_difal_venda_cost + v_icms_venda_cost + v_pis_cofins_venda_cost +
                    v_shopee_cost + v_effective_shopee_fixed + v_shopee_coupon_cost + cfg_other_sales
                )
                v.unit_final_cost = v.unit_import_cost + v_sales_taxes_unit
                v.margin_contribution = v_price - v.unit_final_cost
                v.margin_contribution_percent = v.margin_contribution / v_price if v_price > 0 else 0
                v_pis_cofins_venda_shopee_acre = v_shopee_cost * 0.0925
                v_frete_interno_acre = v_inland_freight_cost * 0.0925
                v.margin_net = v.margin_contribution + icms_acre + pis_cofins_acre + v_pis_cofins_venda_shopee_acre + v_frete_interno_acre + ipi_acre
                v.margin_net_percent = v.margin_net / v_price if v_price > 0 else 0
                db.add(v)

        db.add(item)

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
            )
            db.add(variant)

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
    await db.refresh(item)
    await recalculate_order(db, order_id)
    await db.refresh(item)
    return item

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