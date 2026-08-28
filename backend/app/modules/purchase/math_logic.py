import math

def calculate_siscomex(num_items: int) -> float:
    if num_items <= 1: return 214.50
    elif num_items == 2: return 246.00
    return 246.00 + ((num_items - 2) * 31.50)

def calculate_operation_math(all_items: list, op, configs: dict, usd_rate: float, definitive_total: float = 0.0) -> None:
    # Normalize numeric fields of all items to prevent TypeError / NoneType crashes
    for item in all_items:
        for attr, default in [
            ('quantity', 0),
            ('unit_fob', 0.0),
            ('quantity_per_carton', 1),
            ('carton_length', 0.0),
            ('carton_width', 0.0),
            ('carton_height', 0.0),
            ('carton_net_weight', 0.0),
            ('carton_gross_weight', 0.0),
            ('ii_tax_rate', 0.0),
            ('ipi_tax_rate', 0.0),
            ('pis_tax_rate', 0.0),
            ('cofins_tax_rate', 0.0),
            ('icms_rate', 0.0),
            ('extra_cost', 0.0),
            ('inland_cost', 0.0),
            ('fca_cost', 0.0),
            ('coaching_cost', 0.0),
            ('sale_price', 0.0),
            ('market_price_comp', 0.0),
            ('our_price', 0.0),
            ('difal_venda_cost', 0.0),
            ('icms_venda_cost', 0.0),
            ('pis_cofins_venda_cost', 0.0),
            ('shopee_cost', 0.0),
            ('shopee_coupon_cost', 0.0),
            ('other_sales_cost', 0.0),
            ('icms_acre_cost', 0.0),
            ('ipi_acre_cost', 0.0),
            ('pis_cofins_acre_cost', 0.0),
            ('difal_cost', 0.0),
            ('pis_cofins_shopee_cost', 0.0),
            ('inland_freight_cost', 0.0),
        ]:
            val = getattr(item, attr, None)
            if val is None:
                setattr(item, attr, default)
        
        # Normalize variants if present
        if getattr(item, 'variants', None):
            for v in item.variants:
                for attr, default in [
                    ('fob_unit_price', 0.0),
                    ('selling_price', 0.0),
                    ('quantity', 0),
                ]:
                    val = getattr(v, attr, None)
                    if val is None:
                        setattr(v, attr, default)

    if op:
        for attr, default in [
            ('exchange_rate', 1.0),
            ('freight_value', 0.0),
            ('insurance_value', 0.0),
            ('thc_value', 0.0),
            ('freight_agent_fee', 0.0),
            ('merchant_marine_tax', 0.0),
            ('storage_fee', 0.0),
            ('siscomex_value', 0.0),
            ('customs_broker_fee', 0.0),
            ('li_licensing_fee', 0.0),
            ('other_customs_expenses', 0.0),
            ('lisa_reception_fee', 0.0),
            ('icms_fixed_cost', 0.0),
            ('extra_cost', 0.0),
            ('advisory_fee', 0.0),
        ]:
            val = getattr(op, attr, None)
            if val is None:
                setattr(op, attr, default)

    def get_cfg_float(key: str, default: float) -> float:
        val = configs.get(key)
        try: return float(val) if val is not None else default
        except: return default

    cfg_difal = get_cfg_float('difal_rate', 0.14)
    cfg_icms_venda = get_cfg_float('icms_venda_rate', 0.01)
    cfg_pis_cofins = get_cfg_float('pis_cofins_rate', 0.0925)
    cfg_shopee = get_cfg_float('shopee_rate', 0.14)
    cfg_shopee_fixed = get_cfg_float('shopee_fixed_cost', 26.0)
    cfg_shopee_coupon = get_cfg_float('shopee_coupon_rate', 0.05)
    cfg_inland_freight = get_cfg_float('inland_freight_rate', 0.06)
    cfg_other_sales = get_cfg_float('other_sales_cost', 20.00)
    
    # usd_rate is passed as an argument, but we override it if op.exchange_rate is set and valid
    if op and getattr(op, "exchange_rate", 0) > 0:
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
            item.carton_quantity = (item.quantity / item.quantity_per_carton)
            item.unit_net_weight = (item.carton_net_weight / item.quantity_per_carton) * 1000
            item.unit_gross_weight = (item.carton_gross_weight / item.quantity_per_carton) * 1000
        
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
        item.total_payment = item.total_fob * usd_rate
    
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
        # Auto-calculate if not provided by user
        if not op.siscomex_value:
            op.siscomex_value = calculate_siscomex(unique_products_count)
        if not getattr(op, 'merchant_marine_tax', 0) or op.merchant_marine_tax == 0:
            op.merchant_marine_tax = (total_freight_brl + total_insurance_brl) * 0.08
    
        # Brazil Man follows Premissas!F22: agent, AFRMM, storage, Siscomex,
        # broker, and other customs expenses. Other-cost fields stay separate.
        total_handling_fees = (
            op.freight_agent_fee + op.merchant_marine_tax + op.storage_fee +
            op.siscomex_value + op.customs_broker_fee + op.li_licensing_fee +
            getattr(op, 'other_customs_expenses', 0.0)
        )

        # Process any custom dynamic costs configured by the user
        custom_costs = getattr(op, 'custom_costs', None) or []
        standard_ids = {
            'exchange_rate', 'freight_value', 'insurance_value', 'thc_value',
            'freight_agent_fee', 'merchant_marine_tax', 'storage_fee', 'siscomex_value',
            'customs_broker_fee', 'li_licensing_fee', 'other_customs_expenses',
            'lisa_reception_fee', 'icms_fixed_cost', 'inspection_fee', 'advisory_fee',
            'national_transport_cost'
        }
        for cost in custom_costs:
            c_id = cost.get('id')
            if c_id not in standard_ids:
                c_val = float(cost.get('value') or 0.0)
                c_curr = cost.get('currency', 'BRL')
                c_cat = cost.get('category', 'nacionalizacao')
                cost_brl = c_val * usd_rate if c_curr == 'USD' else c_val
                
                if c_cat == 'nacionalizacao':
                    total_handling_fees += cost_brl
                elif c_cat == 'outros':
                    op_extra_cost_brl += cost_brl
                elif c_cat == 'origem':
                    total_thc_brl += cost_brl

        op_icms_rate = op.icms_fixed_cost / 100.0
        op_extra_cost_brl = (op.extra_cost or 0.0) + getattr(op, 'lisa_reception_fee', 0.0)
    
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
        nw_ratio = (item.total_net_weight / global_nw_sum) if global_nw_sum > 0 else 0
        item.handling_cost = total_handling_fees * nw_ratio
        item.enter_invoice = item.di_taxes_value + item.handling_cost + item.customs_value
        global_enter_invoice_sum += item.enter_invoice
    
    # CBM Base for simulation columns (CL, CN, CO)
    cbm_base_to_use = getattr(op, 'cbm_base', 0.0) if op and getattr(op, 'cbm_base', 0.0) > 0 else global_cbm_sum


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
        item.unit_import_cost = item.final_total_cost / item.quantity if item.quantity > 0 else 0
    
        # Sales Calculations
        if item.voltage_mode == "dual" and item.variants:
            total_qty = sum(v.quantity or 0 for v in item.variants)
            total_sale = sum((v.quantity or 0) * (v.selling_price or 0.0) for v in item.variants)
            if total_qty > 0:
                item.sale_price = round(total_sale / total_qty, 2)

        item.difal_venda_cost = item.sale_price * cfg_difal
        item.icms_venda_cost = item.sale_price * cfg_icms_venda
        item.pis_cofins_venda_cost = (item.sale_price - item.difal_venda_cost - item.icms_venda_cost) * cfg_pis_cofins
        # Allow user manual override or compute via default formulas:
        # C.SHOPEE = SALE_PRICE * 14%
        # CUPOM SHOPEE = SALE_PRICE * 5%
        # OUTROS = R$ 20.00
        if not getattr(item, 'shopee_cost', None) or item.shopee_cost == 0:
            item.shopee_cost = round(item.sale_price * cfg_shopee, 2)
        if not getattr(item, 'shopee_coupon_cost', None) or item.shopee_coupon_cost == 0:
            item.shopee_coupon_cost = round(item.sale_price * cfg_shopee_coupon, 2)
        if not getattr(item, 'other_sales_cost', None) or item.other_sales_cost == 0:
            item.other_sales_cost = cfg_other_sales

        item.inland_freight_cost = item.sale_price * cfg_inland_freight * 0.0925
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

        effective_shopee_fixed = cfg_shopee_fixed if item.sale_price >= 199 else 0.0
        item.shopee_fixed_cost = effective_shopee_fixed
        sales_taxes_unit = (
            item.difal_venda_cost + item.icms_venda_cost + item.pis_cofins_venda_cost +
            item.shopee_cost + item.shopee_fixed_cost + item.shopee_coupon_cost + item.other_sales_cost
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
        frete_interno_acre = item.inland_freight_cost
        # Preserve user manual input for ipi_acre_cost if it is already set (non-zero), otherwise default to IPI/QTT
        if getattr(item, 'ipi_acre_cost', None) is not None and item.ipi_acre_cost != 0.0:
            ipi_acre = item.ipi_acre_cost
        else:
            ipi_acre = item.ipi_value / item.quantity if item.quantity > 0 else 0.0
            
        item.icms_acre_cost = icms_acre
        item.pis_cofins_acre_cost = pis_cofins_acre
        item.pis_cofins_shopee_cost = pis_cofins_venda_shopee_acre
        item.ipi_acre_cost = ipi_acre
        
        item.margin_net = item.margin_contribution + icms_acre + pis_cofins_acre + ipi_acre + pis_cofins_venda_shopee_acre + frete_interno_acre
        item.margin_net_percent = (item.margin_net / item.sale_price) if item.sale_price > 0 else 0
        
        # MC Sem Difal
        item.margin_no_difal = item.margin_net + item.difal_cost
        item.margin_no_difal_percent = (item.margin_no_difal / item.sale_price) if item.sale_price > 0 else 0
        
        # Analytic Simulation Columns (Mixers 2027 Definitiva)
        cbm_ratio_base = (item.total_cbm / cbm_base_to_use) if cbm_base_to_use > 0 else 0.0
        cbm_ratio_100 = (item.total_cbm / global_cbm_sum) if global_cbm_sum > 0 else 0.0
        icms_rate_cbm = op_icms_rate if op_icms_rate > 0 else item.icms_rate
        
        # Col_CL: % ENTER INVOICE CBM
        item.enter_invoice_cbm_percent = cbm_ratio_base
        
        # Col_CN: RECUP IMPOSTOS CBM (uses % CBM/TTL = 100% ratio for frete/seguro)
        # CN uses the item's REAL siscomex value + cbm*THC + cbm*Nacionalizacao
        cv_cbm_100 = item.payment_exw + (cbm_ratio_100 * total_freight_brl) + (cbm_ratio_100 * total_insurance_brl)
        ii_cbm_100 = item.ii_tax_rate * cv_cbm_100
        ipi_cbm_100 = item.ipi_tax_rate * (cv_cbm_100 + ii_cbm_100)
        pis_cbm_100 = item.pis_tax_rate * cv_cbm_100
        cofins_cbm_100 = item.cofins_tax_rate * cv_cbm_100
        # CN uses the item's real SISCOMEX (not simulated), + cbm*Nacionalizacao + cbm*THC
        enter_cbm_100 = (cv_cbm_100 + ii_cbm_100 + ipi_cbm_100 + pis_cbm_100 + cofins_cbm_100 +
                         item.siscomex_value + (cbm_ratio_100 * total_handling_fees) + (cbm_ratio_100 * total_thc_brl))
        icms_cbm_100 = (enter_cbm_100 / (1.0 - icms_rate_cbm) * icms_rate_cbm) if 0 < icms_rate_cbm < 1.0 else 0.0
        
        item.recup_impostos_cbm = ((icms_cbm_100 + pis_cbm_100 + cofins_cbm_100) / item.quantity) + ipi_acre if item.quantity > 0 else 0.0
        
        # Col_CO: MC % CBM COM DIFAL (uses CBM Base ratio)
        # Recalculate everything with cbm_ratio_base
        frete_cbm_base = cbm_ratio_base * total_freight_brl
        seguro_cbm_base = cbm_ratio_base * total_insurance_brl
        thc_cbm_base = cbm_ratio_base * total_thc_brl
        siscomex_cbm_base = cbm_ratio_base * (op.siscomex_value if op else 0.0)
        handling_cbm_base = cbm_ratio_base * total_handling_fees
        extra_cbm_base = cbm_ratio_base * (getattr(op, 'inspection_fee', 0.0) if op else 0.0)
        coaching_cbm_base = cbm_ratio_base * (op.advisory_fee if op else 0.0)
        
        # CO uses fob_total = UNIT_FOB * QTT * Dolar (no ceiling, unlike total_payment)
        fob_total_cbm = item.unit_fob * item.quantity * usd_rate
        cv_cbm_base = fob_total_cbm + frete_cbm_base + seguro_cbm_base
        ii_cbm_base = item.ii_tax_rate * cv_cbm_base
        ipi_cbm_base = item.ipi_tax_rate * (cv_cbm_base + ii_cbm_base)
        pis_cbm_base = item.pis_tax_rate * cv_cbm_base
        cofins_cbm_base = item.cofins_tax_rate * cv_cbm_base
        di_taxes_cbm_base = ii_cbm_base + ipi_cbm_base + pis_cbm_base + cofins_cbm_base + siscomex_cbm_base
        enter_cbm_base = cv_cbm_base + di_taxes_cbm_base + handling_cbm_base
        icms_cbm_base = (enter_cbm_base / (1.0 - icms_rate_cbm) * icms_rate_cbm) if 0 < icms_rate_cbm < 1.0 else 0.0
        
        custo_import_cbm_total_base = (
            fob_total_cbm + frete_cbm_base + seguro_cbm_base + thc_cbm_base +
            siscomex_cbm_base + handling_cbm_base + extra_cbm_base + coaching_cbm_base +
            ii_cbm_base + ipi_cbm_base + pis_cbm_base + cofins_cbm_base + icms_cbm_base
        )
        
        # Col_CM: UNIT COST IMPORT CBM
        if definitive_total > 0:
            item.unit_import_cost_cbm = (item.enter_invoice_cbm_percent * definitive_total) / item.quantity if item.quantity > 0 else 0.0
        else:
            item.unit_import_cost_cbm = custo_import_cbm_total_base / item.quantity if item.quantity > 0 else 0.0
            
        recup_unit_cbm_base = (icms_cbm_base + pis_cbm_base + cofins_cbm_base + ipi_cbm_base) / item.quantity if item.quantity > 0 else 0.0
        
        sales_taxes_unit = (
            item.difal_venda_cost + item.icms_venda_cost + item.pis_cofins_venda_cost +
            item.shopee_cost + item.shopee_fixed_cost + item.shopee_coupon_cost + item.other_sales_cost
        )
        
        if item.sale_price > 0:
            item.mc_cbm_com_difal_percent = (
                item.sale_price - ((custo_import_cbm_total_base / item.quantity if item.quantity > 0 else 0.0) + sales_taxes_unit) +
                recup_unit_cbm_base + pis_cofins_venda_shopee_acre + frete_interno_acre
            ) / item.sale_price
            item.mc_cbm_sem_difal_percent = item.mc_cbm_com_difal_percent + (item.difal_venda_cost / item.sale_price)
            item.mc_sem_prejuizo_percent = 0.0
        else:
            item.mc_cbm_com_difal_percent = 0.0
            item.mc_cbm_sem_difal_percent = 0.0
            item.mc_sem_prejuizo_percent = 0.0
    
        # Variant Logic
        if item.voltage_mode == "dual":
            # Ensure variants are loaded
            if not item.variants and item.id:
                 # This shouldn't happen with selectinload but safety first
                 pass
            
            for v in item.variants:
                non_fob_total_cost = item.final_total_cost - (item.total_fob * usd_rate)
                v_unit_non_fob = non_fob_total_cost / item.quantity if item.quantity > 0 else 0
                v.unit_import_cost = (v.fob_unit_price * usd_rate) + v_unit_non_fob
                v_price = v.selling_price if v.selling_price > 0 else item.sale_price
                v_difal_venda_cost = v_price * cfg_difal
                v_icms_venda_cost = v_price * cfg_icms_venda
                v_pis_cofins_venda_cost = (v_price - v_difal_venda_cost - v_icms_venda_cost) * cfg_pis_cofins
                v_shopee_cost = v_price * cfg_shopee
                v_shopee_coupon_cost = v_price * cfg_shopee_coupon
                v_inland_freight_cost = v_price * cfg_inland_freight * 0.0925
                v_effective_shopee_fixed = cfg_shopee_fixed if v_price >= 199 else 0.0
                v_shopee_cost = v_price * cfg_shopee
                v_sales_taxes_unit = (
                    v_difal_venda_cost + v_icms_venda_cost + v_pis_cofins_venda_cost +
                    v_shopee_cost + v_effective_shopee_fixed + v_shopee_coupon_cost + cfg_other_sales
                )
                v.unit_final_cost = v.unit_import_cost + v_sales_taxes_unit
                v.margin_contribution = v_price - v.unit_final_cost
                v.margin_contribution_percent = v.margin_contribution / v_price if v_price > 0 else 0
                v_pis_cofins_venda_shopee_acre = v_shopee_cost * 0.0925
                v_frete_interno_acre = v_inland_freight_cost
                
                if getattr(v, 'ipi_acre_cost', None) is not None and v.ipi_acre_cost != 0.0:
                    v_ipi_acre = v.ipi_acre_cost
                else:
                    # Fallback to the item's IPI / QTT if variant doesn't have it
                    v_ipi_acre = item.ipi_value / item.quantity if item.quantity > 0 else 0.0
                    
                v.margin_net = v.margin_contribution + icms_acre + pis_cofins_acre + v_pis_cofins_venda_shopee_acre + v_frete_interno_acre + v_ipi_acre
                v.margin_net_percent = v.margin_net / v_price if v_price > 0 else 0
                v.margin_no_difal = v.margin_net + v_difal_venda_cost
                v.margin_no_difal_percent = v.margin_no_difal / v_price if v_price > 0 else 0
