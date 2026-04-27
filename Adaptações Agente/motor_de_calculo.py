"""
Motor de Cálculo de Importação — Standalone.
Clonado de: backend/app/modules/purchase/service.py → recalculate_order()

Fluxo: Operação (premissas) → Produtos → Resultado com margens.
Zero dependências de banco de dados.
"""

import math
from dataclasses import dataclass

from premissas import (
    DIFAL_RATE,
    ICMS_VENDA_RATE,
    INLAND_FREIGHT_RATE,
    OTHER_SALES_COST,
    PIS_COFINS_RATE,
    SHOPEE_COUPON_RATE,
    SHOPEE_RATE,
    get_ncm_rates,
    get_siscomex_fee,
)


@dataclass
class Operation:
    """Dados da operação de importação (espelho do ImportOperation do SaaS)."""

    name: str = "Operação Sem Nome"
    exchange_rate: float = 5.80

    # Custos Internacionais (USD)
    freight_value_usd: float = 0.0
    insurance_value_usd: float = 0.0

    # Custos Nacionais (BRL)
    thc_value: float = 0.0
    siscomex_value: float = 0.0

    # Custos de Nacionalização (BRL)
    freight_agent_fee: float = 0.0
    storage_fee: float = 0.0
    li_licensing_fee: float = 0.0
    li_emission_fee: float = 0.0
    pro_employment_fund: float = 0.0
    customs_broker_fee: float = 0.0
    lisa_reception_fee: float = 0.0
    inspection_fee_usd: float = 0.0
    advisory_fee: float = 0.0
    icms_fixed_percent: float = 4.0


@dataclass
class ProductResult:
    """Resultado completo do cálculo para um produto."""

    product_name: str = ""
    ncm_code: str = ""
    quantity: int = 0
    unit_fob: float = 0.0
    sale_price: float = 0.0

    # Caixa / Físico
    quantity_per_carton: int = 1
    carton_length: float = 0.0
    carton_width: float = 0.0
    carton_height: float = 0.0
    carton_net_weight: float = 0.0
    carton_gross_weight: float = 0.0

    # Calculados — Físico
    carton_quantity: int = 0
    carton_cbm: float = 0.0
    total_cbm: float = 0.0
    unit_net_weight: float = 0.0
    unit_gross_weight: float = 0.0
    total_net_weight: float = 0.0
    total_gross_weight: float = 0.0

    # Calculados — FOB / EXW / Pagamento
    total_fob: float = 0.0
    unit_exw: float = 0.0
    total_exw: float = 0.0
    fob_30_percent: float = 0.0
    fob_70_percent: float = 0.0
    payment_exw: float = 0.0
    payment_est: float = 0.0
    payment_100_usd: float = 0.0
    total_payment: float = 0.0

    # Rateios
    cbm_percent: float = 0.0
    fob_percent: float = 0.0
    nw_percent: float = 0.0
    payment_percent: float = 0.0

    # Custos alocados
    freight_cost: float = 0.0
    freight_di: float = 0.0
    insurance_cost: float = 0.0
    insurance_di: float = 0.0
    customs_value: float = 0.0
    customs_value_percent: float = 0.0

    # Impostos DI
    ii_rate: float = 0.0
    ipi_rate: float = 0.0
    pis_rate: float = 0.0
    cofins_rate: float = 0.0
    ii_value: float = 0.0
    ipi_value: float = 0.0
    pis_value: float = 0.0
    cofins_value: float = 0.0
    siscomex_value: float = 0.0
    di_taxes_value: float = 0.0

    # Handling / Nota
    handling_cost: float = 0.0
    enter_invoice: float = 0.0
    enter_invoice_percent: float = 0.0
    thc_cost: float = 0.0
    coaching_cost: float = 0.0

    # ICMS e Valor Produtos
    icms_rate: float = 0.0
    products_value_brl: float = 0.0
    icms_value: float = 0.0

    # Custo Total Importação
    total_import_cost: float = 0.0
    extra_cost: float = 0.0
    real_total_import_cost: float = 0.0
    final_total_cost: float = 0.0
    unit_import_cost: float = 0.0

    # Custos de Venda
    difal_venda: float = 0.0
    icms_venda: float = 0.0
    pis_cofins_venda: float = 0.0
    shopee: float = 0.0
    shopee_coupon: float = 0.0
    other_sales: float = 0.0
    unit_final_cost: float = 0.0

    # Ajustes Acre
    icms_acre: float = 0.0
    pis_cofins_acre: float = 0.0
    pis_cofins_shopee: float = 0.0
    inland_freight: float = 0.0

    # Margens
    markup: float = 0.0
    margin_contribution: float = 0.0
    margin_contribution_pct: float = 0.0
    margin_net: float = 0.0
    margin_net_pct: float = 0.0
    margin_no_difal: float = 0.0
    margin_no_difal_pct: float = 0.0

    # Preço Sugerido
    our_price: float = 0.0


def calculate_products(operation: Operation, products: list[dict]) -> list[ProductResult]:
    """
    Recebe uma Operação (com premissas) e uma lista de dicts de produtos.
    Retorna lista de ProductResult com todos os campos calculados.

    Campos obrigatórios por produto:
        product_name, ncm_code, quantity, unit_fob, sale_price
    Campos opcionais (físico da caixa):
        quantity_per_carton, carton_length, carton_width, carton_height,
        carton_net_weight, carton_gross_weight
    """
    if not products:
        return []

    rate = operation.exchange_rate

    # Converter premissas da operação para BRL
    total_freight_brl = operation.freight_value_usd * rate
    total_insurance_brl = operation.insurance_value_usd * rate
    total_thc = operation.thc_value
    op_icms_rate = operation.icms_fixed_percent / 100.0
    inspection_brl = operation.inspection_fee_usd * rate

    total_handling_fees = (
        operation.storage_fee + operation.freight_agent_fee
        + operation.li_licensing_fee + operation.li_emission_fee
        + operation.pro_employment_fund + operation.lisa_reception_fee
        + operation.inspection_fee_usd + operation.customs_broker_fee
        + operation.advisory_fee
    )

    # =========================================================================
    # PASS 1 — Montar itens e calcular básicos
    # =========================================================================
    items: list[ProductResult] = []

    for p in products:
        r = ProductResult(
            product_name=p["product_name"],
            ncm_code=p["ncm_code"],
            quantity=p["quantity"],
            unit_fob=p["unit_fob"],
            sale_price=p.get("sale_price", 0.0),
            quantity_per_carton=p.get("quantity_per_carton", 1),
            carton_length=p.get("carton_length", 0.0),
            carton_width=p.get("carton_width", 0.0),
            carton_height=p.get("carton_height", 0.0),
            carton_net_weight=p.get("carton_net_weight", 0.0),
            carton_gross_weight=p.get("carton_gross_weight", 0.0),
        )

        # Taxas NCM
        rates = get_ncm_rates(r.ncm_code)
        r.ii_rate = rates["ii"]
        r.ipi_rate = rates["ipi"]
        r.pis_rate = rates["pis"]
        r.cofins_rate = rates["cofins"]
        r.icms_rate = rates["icms"]

        # Caixas
        if r.quantity_per_carton > 0:
            r.carton_quantity = math.ceil(r.quantity / r.quantity_per_carton)
            r.unit_net_weight = r.carton_net_weight / r.quantity_per_carton
            r.unit_gross_weight = r.carton_gross_weight / r.quantity_per_carton

        # CBM
        if r.carton_length > 0 and r.carton_width > 0 and r.carton_height > 0:
            r.carton_cbm = (r.carton_length * r.carton_width * r.carton_height) / 1_000_000.0
        r.total_cbm = r.carton_cbm * r.carton_quantity

        # Pesos
        r.total_net_weight = r.unit_net_weight * r.quantity
        r.total_gross_weight = r.carton_gross_weight * r.carton_quantity if r.carton_gross_weight > 0 else 0.0

        # FOB / EXW
        r.total_fob = r.unit_fob * r.quantity
        r.unit_exw = r.unit_fob * 0.30
        r.total_exw = r.unit_exw * r.quantity

        # Pagamento
        r.fob_30_percent = r.total_fob * 0.30
        r.fob_70_percent = r.total_fob * 0.70
        r.payment_exw = r.total_exw * rate
        r.payment_est = r.total_fob * rate
        r.payment_100_usd = rate
        ttl_pymt = math.ceil(r.total_fob * r.payment_100_usd * 100) / 100.0
        r.total_payment = ttl_pymt if ttl_pymt > 0 else r.payment_est

        items.append(r)

    # Totais globais
    global_fob = sum(i.total_fob for i in items)
    global_cbm = sum(i.total_cbm for i in items)
    global_nw = sum(i.total_net_weight for i in items)
    global_payment = sum(i.total_payment for i in items)
    global_payment_exw = global_fob * 0.30 * rate
    global_cif = global_payment_exw + total_freight_brl + total_insurance_brl

    # Siscomex
    siscomex_val = operation.siscomex_value
    if siscomex_val == 0:
        unique_ncms = {i.ncm_code for i in items}
        siscomex_val = get_siscomex_fee(len(unique_ncms))

    # =========================================================================
    # PASS 2 — Rateios, Impostos, Handling, Enter Invoice
    # =========================================================================
    for item in items:
        cbm_ratio = (item.total_cbm / global_cbm) if global_cbm > 0 else 0
        fob_ratio = (item.total_fob / global_fob) if global_fob > 0 else 0
        nw_ratio = (item.total_net_weight / global_nw) if global_nw > 0 else 0

        item.cbm_percent = cbm_ratio
        item.fob_percent = fob_ratio
        item.nw_percent = nw_ratio
        item.payment_percent = (item.total_payment / global_payment) if global_payment > 0 else 0

        # Frete e Seguro
        item.freight_cost = total_freight_brl * cbm_ratio
        item.freight_di = total_freight_brl * nw_ratio
        item.insurance_cost = total_insurance_brl * fob_ratio
        item.insurance_di = total_insurance_brl * nw_ratio

        # Valor Aduaneiro
        item.customs_value = item.payment_exw + item.freight_di + item.insurance_di
        item.customs_value_percent = (item.customs_value / global_cif) if global_cif > 0 else 0

        # Impostos DI
        item.ii_value = item.customs_value * item.ii_rate
        item.ipi_value = (item.customs_value + item.ii_value) * item.ipi_rate
        item.pis_value = item.customs_value * item.pis_rate
        item.cofins_value = item.customs_value * item.cofins_rate
        item.siscomex_value = siscomex_val * fob_ratio
        item.di_taxes_value = item.ii_value + item.ipi_value + item.pis_value + item.cofins_value + item.siscomex_value

        # Handling e THC
        item.handling_cost = total_handling_fees * item.customs_value_percent
        item.thc_cost = total_thc * cbm_ratio
        item.coaching_cost = operation.advisory_fee * fob_ratio

        # Enter Invoice
        item.enter_invoice = item.di_taxes_value + item.handling_cost + item.customs_value

    # =========================================================================
    # PASS 3 — ICMS, Custo Importação, Vendas, Margens
    # =========================================================================
    global_enter_invoice = sum(i.enter_invoice for i in items)

    for item in items:
        item.enter_invoice_percent = (item.enter_invoice / global_enter_invoice) if global_enter_invoice > 0 else 0

        # Extra Cost
        item.extra_cost = inspection_brl * item.enter_invoice_percent

        # ICMS "por dentro"
        icms_to_use = op_icms_rate if op_icms_rate > 0 else item.icms_rate
        if 0 < icms_to_use < 1.0:
            item.products_value_brl = item.enter_invoice / (1 - icms_to_use)
            item.icms_value = item.products_value_brl * icms_to_use
        else:
            item.products_value_brl = item.enter_invoice
            item.icms_value = 0.0

        # Custo Total Importação
        item.total_import_cost = (
            item.total_payment + item.di_taxes_value + item.handling_cost
            + item.icms_value + item.freight_cost + item.thc_cost
            + item.insurance_cost + item.coaching_cost
        )
        item.real_total_import_cost = item.total_import_cost + item.extra_cost
        item.final_total_cost = item.real_total_import_cost
        item.unit_import_cost = item.final_total_cost / item.quantity if item.quantity > 0 else 0

        # Custos de Venda
        item.difal_venda = item.sale_price * DIFAL_RATE
        item.icms_venda = item.sale_price * ICMS_VENDA_RATE
        item.pis_cofins_venda = (item.sale_price - item.difal_venda - item.icms_venda) * PIS_COFINS_RATE
        item.shopee = item.sale_price * SHOPEE_RATE
        item.shopee_coupon = item.sale_price * SHOPEE_COUPON_RATE
        item.other_sales = OTHER_SALES_COST

        sales_taxes = item.difal_venda + item.icms_venda + item.pis_cofins_venda + item.shopee + item.shopee_coupon + item.other_sales
        item.unit_final_cost = item.unit_import_cost + sales_taxes

        # Ajustes Acre
        item.icms_acre = item.icms_value / item.quantity if item.quantity > 0 else 0
        item.pis_cofins_acre = (item.pis_value + item.cofins_value) / item.quantity if item.quantity > 0 else 0
        item.pis_cofins_shopee = item.shopee * PIS_COFINS_RATE
        item.inland_freight = (item.sale_price * INLAND_FREIGHT_RATE) * PIS_COFINS_RATE

        # Margens
        item.markup = (item.sale_price / item.unit_final_cost) if item.unit_final_cost > 0 else 0
        item.margin_contribution = item.sale_price - item.unit_final_cost
        item.margin_contribution_pct = (item.margin_contribution / item.sale_price) if item.sale_price > 0 else 0

        acre_adj = item.icms_acre + item.pis_cofins_acre + item.pis_cofins_shopee + item.inland_freight
        item.margin_net = item.margin_contribution + acre_adj
        item.margin_net_pct = (item.margin_net / item.sale_price) if item.sale_price > 0 else 0

        item.margin_no_difal = item.margin_net + item.difal_venda
        item.margin_no_difal_pct = (item.margin_no_difal / item.sale_price) if item.sale_price > 0 else 0

        # Preço Sugerido Shopee
        gw_grams = item.unit_gross_weight * 1000
        if item.sale_price > 79:
            if gw_grams < 501:
                shipping = 26.95
            elif gw_grams < 1001:
                shipping = 29.95
            elif gw_grams < 2001:
                shipping = 34.95
            elif gw_grams < 5001:
                shipping = 42.45
            elif gw_grams < 9001:
                shipping = 55.45
            else:
                shipping = 79.95
        else:
            shipping = 0
        net = (item.sale_price - shipping) * 0.9
        item.our_price = round(net / 5) * 5 - 0.1

    return items
