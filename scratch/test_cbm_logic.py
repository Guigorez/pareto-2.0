import sys
import os

# Test CBM simulation formulas against Excel values
# Excel expected for Item 1 (4L Glass, R4):
# CL (% ENTER INVOICE CBM): ~0.3708111658
# CN (RECUP IMPOSTOS CBM):  ~15.07142094
# CO (MC % CBM COM DIFAL):  ~-0.0380344874
# CP (MC % CBM SEM DIFAL):  ~0.1019655126
# CQ (MC % SEM PREJUIZO):   ~0.0488967838

# Excel expected for Item 2 (4.5L+4.5L, R5):
# CL (% ENTER INVOICE CBM): ~0.6291888342
# CN (RECUP IMPOSTOS CBM):  ~22.48249686
# CO (MC % CBM COM DIFAL):  ~0.1238890770
# CP (MC % CBM SEM DIFAL):  ~0.2638890770
# CQ (MC % SEM PREJUIZO):   ~0.2904234414

def test_cbm_calc():
    # Setup global sums from 2026 sheet
    global_cbm_sum = 0.035 * 300 + 0.0594 * 300 # 10.5 + 17.82 = 28.32
    total_freight_brl = 3000 * 5.765 # 17295.0
    total_insurance_brl = 50 * 5.765 # 288.25
    total_thc_brl = 2500.0 # Premissas F5
    total_siscomex_brl = 150.0 # Premissas F6
    total_handling_fees = 25367.0 # Premissas F23 (Brazil Man)
    op_extra_cost_brl = 2680.0 # Premissas F26 (1000 extra + 1680 Lisa)
    total_coaching_brl = 0.0 # Premissas F27
    icms_rate = 0.026
    prejuizo_estimado = -12000.0 # Premissas F31 is -12000 in the sheet! Let's check what F31 is in Excel!
    
    items_data = [
        {"name": "4L Glass", "qtt": 300, "cbm": 10.5, "exw_brl": 15000 * 1.45, "ii_rate": 0.18, "ipi_rate": 0.065, "pis_rate": 0.021, "cofins_rate": 0.0965, "sale_price": 300.0, "normal_enter_inv_pct": 0.4552467, "siscomex_normal": 75.0, "normal_ipi_acre": 3617.90/300},
        {"name": "4.5L+4.5L", "qtt": 300, "cbm": 17.82, "exw_brl": 18720 * 1.45, "ii_rate": 0.18, "ipi_rate": 0.065, "pis_rate": 0.021, "cofins_rate": 0.0965, "sale_price": 600.0, "normal_enter_inv_pct": 0.5447533, "siscomex_normal": 75.0, "normal_ipi_acre": 4518.25/300},
    ]
    
    # First calculate enter invoice CBM for all items to get global sum
    enter_cbm_list = []
    for it in items_data:
        cbm_ratio = it["cbm"] / global_cbm_sum
        frete_cbm = cbm_ratio * total_freight_brl
        seguro_cbm = cbm_ratio * total_insurance_brl
        thc_cbm = cbm_ratio * total_thc_brl
        siscomex_cbm = cbm_ratio * total_siscomex_brl
        nacionalizacao_cbm = cbm_ratio * total_handling_fees
        
        cv_cbm = it["exw_brl"] + frete_cbm + seguro_cbm
        ii_cbm = it["ii_rate"] * cv_cbm
        ipi_cbm = it["ipi_rate"] * (cv_cbm + ii_cbm)
        pis_cbm = it["pis_rate"] * cv_cbm
        cofins_cbm = it["cofins_rate"] * cv_cbm
        
        di_taxes_cbm = ii_cbm + ipi_cbm + pis_cbm + cofins_cbm + siscomex_cbm
        enter_cbm = cv_cbm + di_taxes_cbm + nacionalizacao_cbm
        enter_cbm_list.append(enter_cbm)
        
    global_enter_cbm_sum = sum(enter_cbm_list)
    print(f"Global Enter CBM Sum: {global_enter_cbm_sum:.2f}")
    
    for idx, it in enumerate(items_data):
        cbm_ratio = it["cbm"] / global_cbm_sum
        enter_cbm_pct = enter_cbm_list[idx] / global_enter_cbm_sum
        
        frete_cbm = cbm_ratio * total_freight_brl
        seguro_cbm = cbm_ratio * total_insurance_brl
        thc_cbm = cbm_ratio * total_thc_brl
        siscomex_cbm = cbm_ratio * total_siscomex_brl
        nacionalizacao_cbm = cbm_ratio * total_handling_fees
        extra_cbm = cbm_ratio * op_extra_cost_brl
        coaching_cbm = cbm_ratio * total_coaching_brl
        
        cv_cbm = it["exw_brl"] + frete_cbm + seguro_cbm
        ii_cbm = it["ii_rate"] * cv_cbm
        ipi_cbm = it["ipi_rate"] * (cv_cbm + ii_cbm)
        pis_cbm = it["pis_rate"] * cv_cbm
        cofins_cbm = it["cofins_rate"] * cv_cbm
        di_taxes_cbm = ii_cbm + ipi_cbm + pis_cbm + cofins_cbm + siscomex_cbm
        enter_cbm = cv_cbm + di_taxes_cbm + nacionalizacao_cbm
        
        products_cbm = enter_cbm / (1 - icms_rate)
        icms_cbm = products_cbm * icms_rate
        
        custo_import_unit_cbm = (it["exw_brl"] + frete_cbm + seguro_cbm + thc_cbm + siscomex_cbm + nacionalizacao_cbm + extra_cbm + coaching_cbm + ii_cbm + ipi_cbm + pis_cbm + cofins_cbm + icms_cbm) / it["qtt"]
        recup_unit_cbm = (icms_cbm + pis_cbm + cofins_cbm + ipi_cbm) / it["qtt"]
        
        # In Col CN formula, let's check what recup was:
        recup_cn = (icms_cbm + pis_cbm + cofins_cbm) / it["qtt"] + it["normal_ipi_acre"]
        
        # Sales costs
        difal_venda = it["sale_price"] * 0.14
        icms_venda = it["sale_price"] * 0.01
        pis_cofins_venda = (it["sale_price"] - difal_venda - icms_venda) * 0.0925
        shopee = it["sale_price"] * 0.14
        shopee_fixed = 26.0 if it["sale_price"] >= 199 else 0.0
        outros_venda = 0.0 # since shopee_fixed is 26
        sales_costs = difal_venda + icms_venda + pis_cofins_venda + shopee + shopee_fixed + outros_venda
        
        pis_cofins_shopee = shopee * 0.0925
        frete_interno = (it["sale_price"] * 0.06) * 0.0925
        
        mc_cbm_com_difal = (it["sale_price"] - (custo_import_unit_cbm + sales_costs) + recup_unit_cbm + pis_cofins_shopee + frete_interno) / it["sale_price"]
        mc_cbm_sem_difal = mc_cbm_com_difal + (difal_venda / it["sale_price"])
        
        # Prejuizo
        mc_sem_prejuizo = mc_cbm_sem_difal + (prejuizo_estimado * it["normal_enter_inv_pct"] / it["qtt"] / it["sale_price"]) if prejuizo_estimado != 0 else mc_cbm_sem_difal
        
        print(f"--- {it['name']} ---")
        print(f"CL (% ENTER INVOICE CBM): {enter_cbm_pct:.10f}")
        print(f"CN (RECUP IMPOSTOS CBM):  {recup_cn:.10f} (vs CO recup: {recup_unit_cbm:.10f})")
        print(f"CO (MC % CBM COM DIFAL):  {mc_cbm_com_difal:.10f}")
        print(f"CP (MC % CBM SEM DIFAL):  {mc_cbm_sem_difal:.10f}")
        print(f"CQ (MC % SEM PREJUIZO):   {mc_sem_prejuizo:.10f}")

test_cbm_calc()
