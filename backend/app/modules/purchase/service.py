
from typing import List, Optional
from datetime import datetime
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from sqlalchemy.orm import selectinload, joinedload
from sqlalchemy import func

from app.modules.purchase.models import (
    NcmTax, ImportCost, PurchaseOrder, PurchaseItem, SiscomexTax, ImportOperation
)
from app.modules.config.models import AppConfig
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

async def get_all_ncms(db: AsyncSession, offset: int = 0, limit: int = 50) -> List[NcmTax]:
    result = await db.execute(select(NcmTax).offset(offset).limit(limit))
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

async def get_import_costs(db: AsyncSession, offset: int = 0, limit: int = 50) -> List[ImportCost]:
    result = await db.execute(select(ImportCost).offset(offset).limit(limit))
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
    Core Logic: Recalculate all totals, allocated costs, and taxes.
    Rewritten with verified formulas from the user's spreadsheet.
    """
    import math

    stmt = (
        select(PurchaseOrder)
        .where(PurchaseOrder.id == order_id)
        .options(selectinload(PurchaseOrder.items))
    ).execution_options(populate_existing=True)
    result = await db.execute(stmt)
    order = result.scalars().first()

    if not order:
        return None
    
    items = order.items
    if not items:
        order.total_products_value = 0
        order.total_cif = 0
        order.total_import_cost = 0
        order.total_freight = 0
        order.total_insurance = 0
        db.add(order)
        await db.commit()
        return order
    
    # =========================================================================
    # 0. FETCH CONFIGURATIONS
    # =========================================================================
    configs_res = await db.execute(select(AppConfig))
    configs = {c.key: c.value for c in configs_res.scalars().all()}
    
    def get_cfg_float(key: str, default: float) -> float:
        val = configs.get(key)
        try:
            return float(val) if val is not None else default
        except (ValueError, TypeError):
            return default

    # Rates from config
    cfg_difal = get_cfg_float('difal_rate', 0.14)
    cfg_icms_venda = get_cfg_float('icms_venda_rate', 0.02)
    cfg_pis_cofins = get_cfg_float('pis_cofins_rate', 0.0925)
    cfg_shopee = get_cfg_float('shopee_rate', 0.20)
    cfg_shopee_coupon = get_cfg_float('shopee_coupon_rate', 0.05)
    cfg_inland_freight = get_cfg_float('inland_freight_rate', 0.06)
    cfg_other_sales = get_cfg_float('other_sales_cost', 5.62)
    
    # =========================================================================
    # 1. GLOBAL PARAMETERS
    # =========================================================================
    op = None
    if order.operation_id:
        op_res = await db.execute(select(ImportOperation).where(ImportOperation.id == order.operation_id))
        op = op_res.scalars().first()
    
    usd_rate = order.exchange_rate or 1.0 
    if op and op.exchange_rate > 0:
        usd_rate = op.exchange_rate

    # Freight & Insurance in BRL (using same rate)
    total_freight_brl = 0.0
    total_insurance_brl = 0.0
    total_thc_global = 0.0
    total_siscomex_val = 0.0
    
    # Handling / Local Costs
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
    op_icms_rate = 0.0

    if op:
        total_freight_brl = op.freight_value * usd_rate
        total_insurance_brl = op.insurance_value * usd_rate if op.insurance_value > 0 else 0.0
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
        import_costs = await get_import_costs(db)
        cost_map = {c.name: c for c in import_costs}
        def get_legacy_val(name: str) -> float:
            c = cost_map.get(name)
            if not c: return 0.0
            val = c.value
            if c.currency == "USD": return val * usd_rate
            return val
        total_freight_brl = get_legacy_val("Frete Marítimo")
        total_insurance_brl = get_legacy_val("Seguro Internacional")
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

    # =========================================================================
    # 2. PASS 1 — Item Basics, FOB, EXW, Payment
    # =========================================================================
    order_total_fob = 0.0
    order_total_cbm = 0.0
    order_total_nw = 0.0
    order_total_payment = 0.0
    
    for item in items:
        # Carton quantities
        if item.quantity_per_carton > 0:
            item.carton_quantity = math.ceil(item.quantity / item.quantity_per_carton)
            item.unit_net_weight = item.carton_net_weight / item.quantity_per_carton
            item.unit_gross_weight = item.carton_gross_weight / item.quantity_per_carton
        
        # CBM
        if item.carton_length > 0 and item.carton_width > 0 and item.carton_height > 0:
            item.carton_cbm = (item.carton_length * item.carton_width * item.carton_height) / 1_000_000.0
        else:
            item.carton_cbm = 0.0
            
        # Total CBM uses the exact carton CBM
        item.total_cbm = item.carton_cbm * (item.carton_quantity or 0)
        
        # Weights
        item.total_net_weight = item.unit_net_weight * item.quantity
        item.total_gross_weight = item.carton_gross_weight * (item.carton_quantity or 0) if item.carton_gross_weight > 0 else 0
        
        # FOB / EXW
        item.total_fob = item.unit_fob * item.quantity
        item.unit_exw = item.unit_fob * 0.30
        item.total_exw = item.unit_exw * item.quantity
        
        # Payment splits
        item.fob_30_percent = item.total_fob * 0.30
        item.fob_70_percent = item.total_fob * 0.70
        
        # Payment in BRL (using same rate)
        item.payment_exw = item.total_exw * usd_rate
        item.payment_est = item.total_fob * usd_rate
        item.payment_100_usd = usd_rate
        
        # TTL PYMT = ROUNDUP(TTL_FOB * PYMT_100_USD, 2) if > 0, else PYMT_EST
        ttl_pymt_calc = math.ceil(item.total_fob * item.payment_100_usd * 100) / 100.0
        item.total_payment = ttl_pymt_calc if ttl_pymt_calc > 0 else item.payment_est
        
        # Aggregates
        order_total_fob += item.total_fob
        order_total_cbm += item.total_cbm
        order_total_nw += item.total_net_weight
        order_total_payment += item.total_payment

    # =========================================================================
    # 3. PASS 2 — Ratios, Freight, CIF, Taxes, Handling, Enter Invoice
    # =========================================================================
    
    # Operation-level totals for allocation
    others_enter_invoice_sum = 0.0
    global_fob_sum = order_total_fob
    global_cbm_sum = order_total_cbm
    global_nw_sum = order_total_nw
    
    if op:
        stmt_others_ei = (
            select(
                func.sum(PurchaseItem.enter_invoice),
                func.sum(PurchaseItem.total_fob),
                func.sum(PurchaseItem.total_cbm),
                func.sum(PurchaseItem.total_net_weight)
            )
            .join(PurchaseOrder)
            .where(PurchaseOrder.operation_id == op.id, PurchaseOrder.id != order_id)
        )
        res_others_ei = await db.execute(stmt_others_ei)
        row = res_others_ei.first()
        if row:
            others_enter_invoice_sum = row[0] or 0.0
            global_fob_sum += row[1] or 0.0
            global_cbm_sum += row[2] or 0.0
            global_nw_sum += row[3] or 0.0
            
    global_payment_exw_sum = global_fob_sum * 0.30 * usd_rate
    
    # Global Handling Fees
    total_handling_fees = (
        cost_storage + cost_freight_agent + cost_li_licensing + cost_li_emission +
        cost_pro_employment + cost_lisa + cost_inspection + cost_customs_broker + cost_advisory
    )
    
    # Global CIF for % allocation
    global_cif_operation_total = global_payment_exw_sum + total_freight_brl + total_insurance_brl
    
    local_enter_invoice_sum = 0.0
    
    for item in items:
        # Ratios
        cbm_ratio = (item.total_cbm / global_cbm_sum) if global_cbm_sum > 0 else 0
        fob_ratio = (item.total_fob / global_fob_sum) if global_fob_sum > 0 else 0
        nw_ratio = (item.total_net_weight / global_nw_sum) if global_nw_sum > 0 else 0
        
        item.cbm_percent = cbm_ratio
        item.net_weight_percent = nw_ratio
        
        # % PYMT
        item.payment_percent = (item.total_payment / order_total_payment) if order_total_payment > 0 else 0
        
        # FREIGHT = % CBM × Frete Marítimo BRL
        item.freight_cost = total_freight_brl * cbm_ratio
        
        # FREIGHT DI = % NW × Frete Marítimo BRL  (KEY FIX!)
        item.freight_di = total_freight_brl * nw_ratio
        
        # INSURANCE = % FOB × Insurance BRL
        item.insurance_cost = total_insurance_brl * fob_ratio
        
        # INSURANCE DI = % NW × Insurance BRL  (KEY FIX!)
        item.insurance_di = total_insurance_brl * nw_ratio
        
        # CUSTOM VALUE = PYMT_EXW + FREIGHT_DI + INSURANCE_DI  (REVERT To Match EXCEL)
        item.customs_value = item.payment_exw + item.freight_di + item.insurance_di
        
        # % CSTM VALUE
        if global_cif_operation_total > 0:
            item.customs_value_percent = item.customs_value / global_cif_operation_total
        else:
            item.customs_value_percent = 0.0
            
        # Taxes on Customs Value
        item.ii_value = item.customs_value * item.ii_tax_rate
        item.ipi_value = (item.customs_value + item.ii_value) * item.ipi_tax_rate
        item.pis_value = item.customs_value * item.pis_tax_rate
        item.cofins_value = item.customs_value * item.cofins_tax_rate
        item.siscomex_value = total_siscomex_val * fob_ratio
        
        item.di_taxes_value = (
            item.ii_value + item.ipi_value + item.pis_value + 
            item.cofins_value + item.siscomex_value
        )
        
        # BRAZIL MAN (Handling) — allocated by % CSTM VALUE
        item.handling_cost = total_handling_fees * item.customs_value_percent
        
        # ENTER INVOICE
        item.enter_invoice = item.di_taxes_value + item.handling_cost + item.customs_value
        local_enter_invoice_sum += item.enter_invoice
        
        # THC, COACHING, INLAND allocations
        item.thc_cost = total_thc_global * cbm_ratio
        item.coaching_cost = cost_advisory * fob_ratio
        item.inland_cost = 0.0
    # =========================================================================
    # 4. PASS 3 — Products Value, ICMS, Import Costs, Sales, Margins
    # =========================================================================
    global_enter_invoice_total = others_enter_invoice_sum + local_enter_invoice_sum
    
    # Extra Cost (allocated inspection fee)
    op_extra_cost_brl = (op.inspection_fee * usd_rate) if op else 0.0
    
    for item in items:
        fob_ratio = (item.total_fob / global_fob_sum) if global_fob_sum > 0 else 0
        
        # % ENTER INVOICE
        if global_enter_invoice_total > 0:
            item.enter_invoice_percent = item.enter_invoice / global_enter_invoice_total
        else:
            item.enter_invoice_percent = 0.0
        
        # EXTRA COST
        item.extra_cost = op_extra_cost_brl * item.enter_invoice_percent
        
        # TTL EXTRA COST = INLAND + FCA + EXTRA
        item.total_extra_cost = item.inland_cost + item.fca_cost + item.extra_cost
        
        # PRODUCTS VALUE & ICMS
        icms_rate_to_use = op_icms_rate if op_icms_rate > 0 else item.icms_rate
        if 0 < icms_rate_to_use < 1.0:
            item.products_value_brl = item.enter_invoice / (1 - icms_rate_to_use)
            item.icms_value = item.products_value_brl * icms_rate_to_use
        else:
            item.products_value_brl = item.enter_invoice
            item.icms_value = 0.0
        
        # TTL IMPORT COST = SUM(TTL_PYMT, DI_TAXES, BRAZIL_MAN, ICMS, FREIGHT, THC, INSURANCE, COACHING)
        item.total_import_cost = (
            item.total_payment +       # TTL PYMT
            item.di_taxes_value +      # DI TAXES
            item.handling_cost +       # BRAZIL MAN
            item.icms_value +          # ICMS
            item.freight_cost +        # FREIGHT
            item.thc_cost +            # THC
            item.insurance_cost +      # INSURANCE
            item.coaching_cost         # COACHING
        )
        
        # REAL TTL IMPORT COST = TTL IMPORT COST + TTL EXTRA COST
        item.real_total_import_cost = item.total_import_cost + item.total_extra_cost
        
        # FINAL TTL COST ≈ REAL TTL IMPORT COST
        # (Spreadsheet uses: % ENTER INVOICE * global 'Preço Definitivo' value)
        item.final_total_cost = item.real_total_import_cost
        
        # UNIT COSTS
        item.unit_import_cost = item.final_total_cost / item.quantity if item.quantity > 0 else 0
        
        # =====================================================================
        # SALES COSTS (Automated Formulas)
        # =====================================================================
        item.difal_venda_cost = item.sale_price * cfg_difal
        item.icms_venda_cost = item.sale_price * cfg_icms_venda
        item.pis_cofins_venda_cost = (item.sale_price - item.difal_venda_cost - item.icms_venda_cost) * cfg_pis_cofins
        item.shopee_cost = item.sale_price * cfg_shopee
        item.shopee_coupon_cost = item.sale_price * cfg_shopee_coupon
        item.other_sales_cost = cfg_other_sales

        # ACRE REGIONAL ADJUSTMENTS (MISSING VALUES FIX)
        item.icms_acre_cost = item.icms_value / item.quantity if item.quantity > 0 else 0.0
        item.pis_cofins_acre_cost = (item.pis_value + item.cofins_value) / item.quantity if item.quantity > 0 else 0.0
        item.pis_cofins_shopee_cost = item.shopee_cost * cfg_pis_cofins
        item.inland_freight_cost = (item.sale_price * cfg_inland_freight) * cfg_pis_cofins
        item.ipi_acre_cost = 0.0
        
        sales_taxes_unit = (
            item.difal_venda_cost + item.icms_venda_cost + item.pis_cofins_venda_cost +
            item.shopee_cost + item.shopee_coupon_cost + item.other_sales_cost
        )
        
        # UNIT COST FINAL = UNIT COST IMPORT + Sales Taxes
        item.unit_final_cost = item.unit_import_cost + sales_taxes_unit
        
        # =====================================================================
        # PROFITABILITY
        # =====================================================================
        # MARKUP (as a factor, e.g., 1.0116)
        if item.unit_final_cost > 0:
            item.markup = item.sale_price / item.unit_final_cost
        else:
            item.markup = 0.0
        
        # MC (per unit) = SALE - UCF
        item.margin_contribution = item.sale_price - item.unit_final_cost
        
        # % MC = MC / SALE
        if item.sale_price > 0:
            item.margin_contribution_percent = item.margin_contribution / item.sale_price
        else:
            item.margin_contribution_percent = 0.0
        
        # MC NETO = MC + Acre Adjustments (conforme planilha, são acréscimos na margem)
        acre_adjust_unit = (
            item.icms_acre_cost + item.pis_cofins_acre_cost + 
            item.pis_cofins_shopee_cost + item.inland_freight_cost + item.ipi_acre_cost
        )
        item.margin_net = item.margin_contribution + acre_adjust_unit
        if item.sale_price > 0:
            item.margin_net_percent = item.margin_net / item.sale_price
        else:
            item.margin_net_percent = 0.0
        
        # DIFAL = DIFAL VENDA (conforme planilha: =[@[DIFAL VENDA]])
        item.difal_cost = item.difal_venda_cost
        
        # MC Sem Difal = MC NETO + DIFAL
        item.margin_no_difal = item.margin_net + item.difal_cost
        if item.sale_price > 0:
            item.margin_no_difal_percent = item.margin_no_difal / item.sale_price
        else:
            item.margin_no_difal_percent = 0.0
        
        # =====================================================================
        # OUR PRICE (Shopee weight-tier formula)
        # =====================================================================
        unit_gw_grams = item.unit_gross_weight * 1000
        if item.sale_price > 79:
            if unit_gw_grams < 501:
                shipping = 26.95
            elif unit_gw_grams < 1001:
                shipping = 29.95
            elif unit_gw_grams < 2001:
                shipping = 34.95
            elif unit_gw_grams < 5001:
                shipping = 42.45
            elif unit_gw_grams < 9001:
                shipping = 55.45
            else:
                shipping = 79.95
        else:
            shipping = 0
        
        net_for_price = (item.sale_price - shipping) * 0.9
        # MROUND to nearest 5
        item.our_price = round(net_for_price / 5) * 5 - 0.1
        
        db.add(item)
    
    # =========================================================================
    # 5. UPDATE ORDER RECORD
    # =========================================================================
    order.exchange_rate = usd_rate
    order.total_freight = total_freight_brl
    order.total_insurance = total_insurance_brl
    order.total_products_value = order_total_fob
    
    order.total_cif = sum(i.customs_value for i in items)
    order.total_di_taxes = sum(i.di_taxes_value for i in items)
    order.total_import_cost = sum(i.total_import_cost for i in items)
    order.final_total_cost = sum(i.final_total_cost for i in items)
    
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
