import math
import json

def round_excel(val: float, decimals: int = 2) -> float:
    factor = 10 ** decimals
    return math.floor(val * factor + 0.5) / factor

def calculate_siscomex(num_items: int) -> float:
    if num_items <= 1: return 214.50
    elif num_items == 2: return 246.00
    return 246.00 + ((num_items - 2) * 31.50)

def resolve_channel_commission_rules(
    channel_key: str,
    sale_price: float,
    parsed_rules_by_channel: dict,
    default_comm_rate: float,
    default_fixed_fee: float,
    default_coupon_rate: float = 0.0,
) -> tuple[float, float, float]:
    """
    Given channel_key ('shopee', 'mercado_livre', 'amazon', 'magalu'),
    item sale price, and pre-parsed rules dict:
    Resolves (commission_rate, fixed_fee, pix_subsidy_rate).
    If no rule matches or no rules exist, returns (default_comm_rate, default_fixed_fee, default_coupon_rate).
    """
    rules = parsed_rules_by_channel.get(channel_key.lower()) if parsed_rules_by_channel else None
    if not rules or sale_price <= 0:
        return default_comm_rate, default_fixed_fee, default_coupon_rate

    for rule in rules:
        min_p = rule.get("minPrice")
        max_p = rule.get("maxPrice")
        above_min = (min_p is None or sale_price >= (float(min_p) - 1e-5))
        below_max = (max_p is None or sale_price <= (float(max_p) + 1e-5))
        if above_min and below_max:
            comm_pct = (float(rule.get("percent", 0.0)) / 100.0) if rule.get("percent") is not None else default_comm_rate
            fixed = float(rule.get("fixedFee", 0.0)) if rule.get("fixedFee") is not None else default_fixed_fee
            pix_sub = (float(rule.get("pixSubsidyPercent", 0.0)) / 100.0) if rule.get("pixSubsidyPercent") is not None else default_coupon_rate
            return comm_pct, fixed, pix_sub

    return default_comm_rate, default_fixed_fee, default_coupon_rate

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
            ('national_transport_cost', 0.0),
        ]:
            val = getattr(op, attr, None)
            if val is None:
                setattr(op, attr, default)

    def get_cfg_rate(key: str, default: float) -> float:
        val = configs.get(key)
        if val is None:
            return default
        try:
            f = float(val)
            return f / 100.0 if f > 1.0 else f
        except:
            return default

    def get_cfg_float(key: str, default: float) -> float:
        val = configs.get(key)
        try: return float(val) if val is not None else default
        except: return default

    cfg_difal = get_cfg_rate('difal_rate', 0.14)
    cfg_icms_venda = get_cfg_rate('icms_venda_rate', 0.01)
    cfg_pis_cofins = get_cfg_rate('pis_cofins_rate', 0.0925)
    cfg_inland_freight = get_cfg_rate('inland_freight_rate', 0.06)

    # Multichannel Marketplace Configurations
    # 1. Shopee
    shopee_comm = get_cfg_rate('marketplace_SHOPEE_commission', 0.14)
    shopee_coupon = get_cfg_rate('marketplace_SHOPEE_coupon', 0.05)
    shopee_freight = get_cfg_rate('marketplace_SHOPEE_freight', 0.00)
    shopee_fixed = get_cfg_float('marketplace_SHOPEE_fixed_cost', get_cfg_float('shopee_fixed_cost', 26.00))
    shopee_share = get_cfg_rate('marketplace_SHOPEE_share', 0.60)

    # 2. Mercado Livre
    ml_comm = get_cfg_rate('marketplace_ML_commission', 0.16)
    ml_coupon = get_cfg_rate('marketplace_ML_coupon', 0.00)
    ml_freight = get_cfg_rate('marketplace_ML_freight', 0.12)
    ml_fixed = get_cfg_float('marketplace_ML_fixed_cost', 0.00)
    ml_share = get_cfg_rate('marketplace_ML_share', 0.30)

    # 3. Amazon
    amazon_comm = get_cfg_rate('marketplace_AMAZON_commission', 0.12)
    amazon_coupon = get_cfg_rate('marketplace_AMAZON_coupon', 0.00)
    amazon_freight = get_cfg_rate('marketplace_AMAZON_freight', 0.14)
    amazon_fixed = get_cfg_float('marketplace_AMAZON_fixed_cost', 0.00)
    amazon_share = get_cfg_rate('marketplace_AMAZON_share', 0.05)

    # 4. Magalu
    magalu_comm = get_cfg_rate('marketplace_MAGALU_commission', 0.13)
    magalu_coupon = get_cfg_rate('marketplace_MAGALU_coupon', 0.00)
    magalu_freight = get_cfg_rate('marketplace_MAGALU_freight', 0.12)
    magalu_fixed = get_cfg_float('marketplace_MAGALU_fixed_cost', 0.00)
    magalu_share = get_cfg_rate('marketplace_MAGALU_share', 0.05)

    # 5. Site
    site_comm = get_cfg_rate('marketplace_SITE_commission', 0.05)
    site_coupon = get_cfg_rate('marketplace_SITE_coupon', 0.00)
    site_freight = get_cfg_rate('marketplace_SITE_freight', 0.00)
    site_fixed = get_cfg_float('marketplace_SITE_fixed_cost', 0.00)
    site_share = get_cfg_rate('marketplace_SITE_share', 0.00)

    # 6. TikTok Shop: rates stay neutral until the company configures them.
    tiktok_comm = get_cfg_rate('marketplace_TIKTOK_commission', 0.00)
    tiktok_coupon = get_cfg_rate('marketplace_TIKTOK_coupon', 0.00)
    tiktok_freight = get_cfg_rate('marketplace_TIKTOK_freight', 0.00)
    tiktok_fixed = get_cfg_float('marketplace_TIKTOK_fixed_cost', 0.00)
    tiktok_share = get_cfg_rate('marketplace_TIKTOK_share', 0.00)

    # Legacy variables for compatibility
    cfg_shopee = shopee_comm
    cfg_shopee_fixed = shopee_fixed
    cfg_shopee_coupon = shopee_coupon
    cfg_other_sales = shopee_fixed

    channels_def = [
        {"key": "shopee", "name": "Shopee", "commission": shopee_comm, "coupon": shopee_coupon, "freight": shopee_freight, "fixed": shopee_fixed, "share": shopee_share},
        {"key": "mercado_livre", "name": "Mercado Livre", "commission": ml_comm, "coupon": ml_coupon, "freight": ml_freight, "fixed": ml_fixed, "share": ml_share},
        {"key": "amazon", "name": "Amazon", "commission": amazon_comm, "coupon": amazon_coupon, "freight": amazon_freight, "fixed": amazon_fixed, "share": amazon_share},
        {"key": "magalu", "name": "Magalu", "commission": magalu_comm, "coupon": magalu_coupon, "freight": magalu_freight, "fixed": magalu_fixed, "share": magalu_share},
        {"key": "site", "name": "Site", "commission": site_comm, "coupon": site_coupon, "freight": site_freight, "fixed": site_fixed, "share": site_share},
        {"key": "tiktok", "name": "TikTok", "commission": tiktok_comm, "coupon": tiktok_coupon, "freight": tiktok_freight, "fixed": tiktok_fixed, "share": tiktok_share},
    ]
    total_share = sum(ch["share"] for ch in channels_def)
    if total_share <= 0:
        total_share = 1.0

    ponderado_comm = sum(ch["share"] * ch["commission"] for ch in channels_def) / total_share
    ponderado_coupon = sum(ch["share"] * ch["coupon"] for ch in channels_def) / total_share
    ponderado_freight = sum(ch["share"] * ch["freight"] for ch in channels_def) / total_share
    ponderado_fixed = sum(ch["share"] * ch["fixed"] for ch in channels_def) / total_share
    
    # Parse marketplace commission tier rules from configs
    parsed_rules_by_channel = {}
    if configs:
        channel_name_aliases = {
            "shopee": "shopee",
            "ml": "mercado_livre",
            "mercado_livre": "mercado_livre",
            "mercadolivre": "mercado_livre",
            "amazon": "amazon",
            "magalu": "magalu",
            "site": "site",
            "tray": "site",
            "tiktok": "tiktok",
        }
        for k, v in configs.items():
            if k.startswith("marketplace_") and k.endswith("_commission_rules") and v:
                mkt_raw = k[len("marketplace_"):-len("_commission_rules")].lower()
                canonical = channel_name_aliases.get(mkt_raw, mkt_raw)
                try:
                    parsed = json.loads(v) if isinstance(v, str) else v
                    if isinstance(parsed, list):
                        parsed_rules_by_channel[canonical] = parsed
                except Exception:
                    pass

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
            item.total_fob = round_excel(item.unit_fob * item.quantity, 2)
    
        item.unit_exw = round_excel(item.unit_fob * 0.30, 2)
        if item.voltage_mode == "dual" and item.variants:
            item.total_exw = sum(round_excel(round_excel(v.fob_unit_price * 0.30, 2) * v.quantity, 2) for v in item.variants)
        else:
            item.total_exw = round_excel(item.unit_exw * item.quantity, 2)
        item.fob_30_percent = round_excel(item.total_fob * 0.30, 2)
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
    
        # Brazil Man follows Premissas!F23: agent, AFRMM, storage, Siscomex,
        # broker, other customs expenses, and national transport.
        total_handling_fees = (
            op.freight_agent_fee + op.merchant_marine_tax + op.storage_fee +
            op.siscomex_value + op.customs_broker_fee + op.li_licensing_fee +
            getattr(op, 'other_customs_expenses', 0.0) +
            getattr(op, 'national_transport_cost', 0.0)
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
        item.difal_cost = item.difal_venda_cost  # Col 87: DIFAL = DIFAL VENDA
        item.icms_venda_cost = item.sale_price * cfg_icms_venda
        item.pis_cofins_venda_cost = (item.sale_price - item.difal_venda_cost - item.icms_venda_cost) * cfg_pis_cofins
        # Preserve user manual input for ipi_acre_cost if it is already set (non-zero), otherwise default to IPI/QTT
        if getattr(item, 'ipi_acre_cost', None) is not None and item.ipi_acre_cost != 0.0:
            ipi_acre = item.ipi_acre_cost
        else:
            ipi_acre = item.ipi_value / item.quantity if item.quantity > 0 else 0.0

        icms_acre = item.icms_value / item.quantity if item.quantity > 0 else 0
        pis_cofins_acre = (item.pis_value + item.cofins_value) / item.quantity if item.quantity > 0 else 0

        # Col 83: Frete Interno = (SALE PRICE * 6%) * 9.25%
        if getattr(item, 'inland_freight_cost', None) is not None and item.inland_freight_cost > 0:
            frete_interno_acre = item.inland_freight_cost
        else:
            frete_interno_acre = (item.sale_price * 0.06) * 0.0925
            item.inland_freight_cost = frete_interno_acre

        item.icms_acre_cost = icms_acre
        item.pis_cofins_acre_cost = pis_cofins_acre
        item.ipi_acre_cost = ipi_acre

        # Col 64: OUR PRICE (Planilha Novos Produtos) based on Gross Weight tiered shipping
        if not getattr(item, 'our_price', None) or item.our_price == 0:
            gw_g = item.unit_gross_weight or ((item.carton_gross_weight / item.quantity_per_carton * 1000) if item.quantity_per_carton > 0 else 0)
            if item.sale_price > 79:
                if gw_g < 501: shipping = 26.95
                elif gw_g < 1001: shipping = 29.95
                elif gw_g < 2001: shipping = 34.95
                elif gw_g < 5001: shipping = 42.45
                elif gw_g < 9001: shipping = 55.45
                else: shipping = 79.95
            else:
                shipping = 0.0
            val_op = (item.sale_price - shipping) * 0.9
            mround_val = round(val_op / 5.0) * 5.0
            item.our_price = max(0.0, round(mround_val - 0.1, 2))

        # Compute individual marketplace channels
        channel_metrics_dict = {}
        for ch in channels_def:
            ckey = ch["key"]
            ch_comm_rate, ch_fixed_fee, ch_pix_subsidy = resolve_channel_commission_rules(
                channel_key=ckey,
                sale_price=item.sale_price,
                parsed_rules_by_channel=parsed_rules_by_channel,
                default_comm_rate=ch["commission"],
                default_fixed_fee=ch["fixed"],
                default_coupon_rate=ch["coupon"],
            )

            # Col 73: Comissão / Col 74: Cupom-Subsídio / Col 75: Fixo / Frete
            c_comm_rate = ch_comm_rate
            c_fixed = ch_fixed_fee
            c_coupon_rate = ch_pix_subsidy if ch_pix_subsidy > 0 else ch["coupon"]
            c_freight_rate = ch["freight"]

            c_comm = round(item.sale_price * c_comm_rate, 2)
            c_coupon = round(item.sale_price * c_coupon_rate, 2)
            c_freight = round(item.sale_price * c_freight_rate, 2)

            c_marketplace_total = c_comm + c_coupon + c_freight + c_fixed
            c_sales_taxes = item.difal_venda_cost + item.icms_venda_cost + item.pis_cofins_venda_cost + c_marketplace_total
            c_unit_final = item.unit_import_cost + c_sales_taxes
            c_markup = (item.sale_price / c_unit_final) if c_unit_final > 0 else 0.0
            c_mc = item.sale_price - c_unit_final
            c_mc_pct = (c_mc / item.sale_price) if item.sale_price > 0 else 0.0
            c_pis_cofins_comm_acre = c_comm * 0.0925
            c_mc_neto = c_mc + icms_acre + pis_cofins_acre + ipi_acre + c_pis_cofins_comm_acre + frete_interno_acre
            c_mc_neto_pct = (c_mc_neto / item.sale_price) if item.sale_price > 0 else 0.0
            c_mc_no_difal = c_mc_neto + item.difal_cost
            c_mc_no_difal_pct = (c_mc_no_difal / item.sale_price) if item.sale_price > 0 else 0.0

            channel_metrics_dict[ckey] = {
                "channel_key": ckey,
                "channel_name": ch["name"],
                "commission_rate": round(c_comm_rate, 4),
                "coupon_rate": round(c_coupon_rate, 4),
                "freight_rate": round(c_freight_rate, 4),
                "fixed_cost": round(c_fixed, 2),
                "share": ch["share"],
                "commission_cost": round(c_comm, 2),
                "coupon_cost": round(c_coupon, 2),
                "freight_cost": round(c_freight, 2),
                "total_channel_cost": round(c_marketplace_total, 2),
                "sales_taxes_unit": round(c_sales_taxes, 2),
                "unit_final_cost": round(c_unit_final, 2),
                "markup": round(c_markup, 4),
                "margin_contribution": round(c_mc, 2),
                "margin_contribution_percent": round(c_mc_pct, 4),
                "margin_net": round(c_mc_neto, 2),
                "margin_net_percent": round(c_mc_neto_pct, 4),
                "margin_no_difal": round(c_mc_no_difal, 2),
                "margin_no_difal_percent": round(c_mc_no_difal_pct, 4),
            }

        # Weighted Mix (Ponderado)
        w_comm = sum(channel_metrics_dict[ch["key"]]["commission_cost"] * (ch["share"] / total_share) for ch in channels_def)
        w_coupon = sum(channel_metrics_dict[ch["key"]]["coupon_cost"] * (ch["share"] / total_share) for ch in channels_def)
        w_freight = sum(channel_metrics_dict[ch["key"]]["freight_cost"] * (ch["share"] / total_share) for ch in channels_def)
        w_fixed = sum(channel_metrics_dict[ch["key"]]["fixed_cost"] * (ch["share"] / total_share) for ch in channels_def)
        w_marketplace_total = w_comm + w_coupon + w_freight + w_fixed
        w_sales_taxes = item.difal_venda_cost + item.icms_venda_cost + item.pis_cofins_venda_cost + w_marketplace_total
        w_unit_final = item.unit_import_cost + w_sales_taxes
        w_markup = (item.sale_price / w_unit_final) if w_unit_final > 0 else 0.0
        w_mc = item.sale_price - w_unit_final
        w_mc_pct = (w_mc / item.sale_price) if item.sale_price > 0 else 0.0
        w_pis_cofins_comm_acre = w_comm * 0.0925
        w_mc_neto = w_mc + icms_acre + pis_cofins_acre + ipi_acre + w_pis_cofins_comm_acre + frete_interno_acre
        w_mc_neto_pct = (w_mc_neto / item.sale_price) if item.sale_price > 0 else 0.0
        w_mc_no_difal = w_mc_neto + item.difal_cost
        w_mc_no_difal_pct = (w_mc_no_difal / item.sale_price) if item.sale_price > 0 else 0.0

        ponderado_comm_rate = sum(channel_metrics_dict[ch["key"]]["commission_rate"] * (ch["share"] / total_share) for ch in channels_def)
        ponderado_coupon_rate = sum(channel_metrics_dict[ch["key"]]["coupon_rate"] * (ch["share"] / total_share) for ch in channels_def)
        ponderado_freight_rate = sum(channel_metrics_dict[ch["key"]]["freight_rate"] * (ch["share"] / total_share) for ch in channels_def)
        ponderado_fixed_cost = sum(channel_metrics_dict[ch["key"]]["fixed_cost"] * (ch["share"] / total_share) for ch in channels_def)

        channel_metrics_dict["ponderado"] = {
            "channel_key": "ponderado",
            "channel_name": "Mix Ponderado",
            "commission_rate": round(ponderado_comm_rate, 4),
            "coupon_rate": round(ponderado_coupon_rate, 4),
            "freight_rate": round(ponderado_freight_rate, 4),
            "fixed_cost": round(ponderado_fixed_cost, 2),
            "share": 1.0,
            "commission_cost": round(w_comm, 2),
            "coupon_cost": round(w_coupon, 2),
            "freight_cost": round(w_freight, 2),
            "total_channel_cost": round(w_marketplace_total, 2),
            "sales_taxes_unit": round(w_sales_taxes, 2),
            "unit_final_cost": round(w_unit_final, 2),
            "markup": round(w_markup, 4),
            "margin_contribution": round(w_mc, 2),
            "margin_contribution_percent": round(w_mc_pct, 4),
            "margin_net": round(w_mc_neto, 2),
            "margin_net_percent": round(w_mc_neto_pct, 4),
            "margin_no_difal": round(w_mc_no_difal, 2),
            "margin_no_difal_percent": round(w_mc_no_difal_pct, 4),
        }

        item.channel_metrics = channel_metrics_dict

        # Backward compatibility Shopee values
        shopee_m = channel_metrics_dict["shopee"]
        item.shopee_cost = shopee_m["commission_cost"]
        item.shopee_coupon_cost = shopee_m["coupon_cost"]
        item.shopee_fixed_cost = shopee_m["fixed_cost"]
        item.other_sales_cost = shopee_m["fixed_cost"]
        item.pis_cofins_shopee_cost = shopee_m["commission_cost"] * 0.0925
        pis_cofins_venda_shopee_acre = w_pis_cofins_comm_acre

        # Primary metrics default to Ponderado
        item.unit_final_cost = round(w_unit_final, 2)
        item.markup = round(w_markup, 4)
        item.margin_contribution = round(w_mc, 2)
        item.margin_contribution_percent = round(w_mc_pct, 4)
        item.margin_net = round(w_mc_neto, 2)
        item.margin_net_percent = round(w_mc_neto_pct, 4)
        item.margin_no_difal = round(w_mc_no_difal, 2)
        item.margin_no_difal_percent = round(w_mc_no_difal_pct, 4)
        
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
        siscomex_cbm_base = 0.0 # Premissas!F6 is empty in template; Siscomex is already inside handling_cbm_base (Premissas!F23)
        handling_cbm_base = cbm_ratio_base * total_handling_fees
        extra_cbm_base = cbm_ratio_base * op_extra_cost_brl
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
        
        sales_taxes_unit = w_sales_taxes
        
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

        for ckey, cm in channel_metrics_dict.items():
            if ckey == "ponderado":
                cm["mc_cbm_sem_difal_percent"] = round(item.mc_cbm_sem_difal_percent, 4)
            else:
                c_st = cm.get("sales_taxes_unit", 0.0)
                c_comm_cost = cm.get("commission_cost", 0.0)
                if item.sale_price > 0:
                    c_cbm_com_difal = (
                        item.sale_price - ((custo_import_cbm_total_base / item.quantity if item.quantity > 0 else 0.0) + c_st) +
                        recup_unit_cbm_base + (c_comm_cost * 0.0925) + frete_interno_acre
                    ) / item.sale_price
                    cm["mc_cbm_sem_difal_percent"] = round(c_cbm_com_difal + (item.difal_venda_cost / item.sale_price), 4)
                else:
                    cm["mc_cbm_sem_difal_percent"] = 0.0

    
        # Variant Logic
        if getattr(item, "variants", None):
            for v in item.variants:
                if (not v.fob_unit_price or v.fob_unit_price <= 0) and item.unit_fob > 0:
                    v.fob_unit_price = item.unit_fob
                if (not v.selling_price or v.selling_price <= 0) and item.sale_price > 0:
                    v.selling_price = item.sale_price
                if (not v.quantity or v.quantity <= 0) and item.quantity > 0:
                    v.quantity = item.quantity

                non_fob_total_cost = item.final_total_cost - (item.total_fob * usd_rate)
                v_unit_non_fob = non_fob_total_cost / item.quantity if item.quantity > 0 else 0
                v_fob = v.fob_unit_price if (v.fob_unit_price and v.fob_unit_price > 0) else item.unit_fob
                v.unit_import_cost = (v_fob * usd_rate) + v_unit_non_fob
                v_price = v.selling_price if (v.selling_price and v.selling_price > 0) else item.sale_price
                v_difal_venda_cost = v_price * cfg_difal
                try:
                    v.difal_cost = v_difal_venda_cost
                except (AttributeError, ValueError):
                    pass
                v_icms_venda_cost = v_price * cfg_icms_venda
                v_pis_cofins_venda_cost = (v_price - v_difal_venda_cost - v_icms_venda_cost) * cfg_pis_cofins
                if getattr(v, 'inland_freight_cost', None) is not None and v.inland_freight_cost > 0:
                    v_inland_freight_cost = v.inland_freight_cost
                else:
                    v_inland_freight_cost = (v_price * 0.06) * 0.0925
                    try:
                        v.inland_freight_cost = v_inland_freight_cost
                    except (AttributeError, ValueError):
                        pass

                # Variant weighted channel calculations with dynamic rules
                v_channel_metrics = {}
                for ch in channels_def:
                    v_ckey = ch["key"]
                    v_comm_rate, v_fixed_fee, v_pix_sub = resolve_channel_commission_rules(
                        channel_key=v_ckey,
                        sale_price=v_price,
                        parsed_rules_by_channel=parsed_rules_by_channel,
                        default_comm_rate=ch["commission"],
                        default_fixed_fee=ch["fixed"],
                        default_coupon_rate=ch["coupon"],
                    )
                    v_c_comm = round(v_price * v_comm_rate, 2)
                    v_c_coupon_rate = v_pix_sub if v_pix_sub > 0 else ch["coupon"]
                    v_c_coupon = round(v_price * v_c_coupon_rate, 2)
                    v_c_freight = round(v_price * ch["freight"], 2)
                    v_c_fixed = v_fixed_fee

                    v_channel_metrics[v_ckey] = {
                        "commission_rate": round(v_comm_rate, 4),
                        "coupon_rate": round(v_c_coupon_rate, 4),
                        "freight_rate": round(ch["freight"], 4),
                        "commission_cost": v_c_comm,
                        "coupon_cost": v_c_coupon,
                        "freight_cost": v_c_freight,
                        "fixed_cost": v_c_fixed,
                    }

                try:
                    shopee_vm = v_channel_metrics.get("shopee", {})
                    v.shopee_cost = shopee_vm.get("commission_cost", 0.0)
                    v.shopee_coupon_cost = shopee_vm.get("coupon_cost", 0.0)
                    v.shopee_fixed_cost = shopee_vm.get("fixed_cost", 0.0)
                    v.other_sales_cost = shopee_vm.get("fixed_cost", 0.0)
                except (AttributeError, ValueError):
                    pass

                v_w_comm = sum(v_channel_metrics[ch["key"]]["commission_cost"] * (ch["share"] / total_share) for ch in channels_def)
                v_w_coupon = sum(v_channel_metrics[ch["key"]]["coupon_cost"] * (ch["share"] / total_share) for ch in channels_def)
                v_w_freight = sum(v_channel_metrics[ch["key"]]["freight_cost"] * (ch["share"] / total_share) for ch in channels_def)
                v_w_fixed = sum(v_channel_metrics[ch["key"]]["fixed_cost"] * (ch["share"] / total_share) for ch in channels_def)
                v_w_marketplace_total = v_w_comm + v_w_coupon + v_w_freight + v_w_fixed

                v_sales_taxes_unit = (
                    v_difal_venda_cost + v_icms_venda_cost + v_pis_cofins_venda_cost + v_w_marketplace_total
                )
                v.unit_final_cost = v.unit_import_cost + v_sales_taxes_unit
                v.margin_contribution = v_price - v.unit_final_cost
                v.margin_contribution_percent = v.margin_contribution / v_price if v_price > 0 else 0
                v_pis_cofins_venda_comm_acre = v_w_comm * 0.0925
                v_frete_interno_acre = v_inland_freight_cost
                
                if getattr(v, 'ipi_acre_cost', None) is not None and v.ipi_acre_cost != 0.0:
                    v_ipi_acre = v.ipi_acre_cost
                else:
                    # Fallback to the item's IPI / QTT if variant doesn't have it
                    v_ipi_acre = item.ipi_value / item.quantity if item.quantity > 0 else 0.0
                    
                v.margin_net = v.margin_contribution + icms_acre + pis_cofins_acre + v_pis_cofins_venda_comm_acre + v_frete_interno_acre + v_ipi_acre
                v.margin_net_percent = v.margin_net / v_price if v_price > 0 else 0
                v.margin_no_difal = v.margin_net + v_difal_venda_cost
                v.margin_no_difal_percent = v.margin_no_difal / v_price if v_price > 0 else 0
