def test_cbm_64():
    cbm_base = 64.05693
    total_freight_brl = 32400.00 # Premissas F3
    total_insurance_brl = 1080.00 # Premissas F4
    total_thc_brl = 2000.00 # Premissas F5
    total_siscomex_brl = 150.0 # Let's check what Siscomex was in Premissas F6 or math_logic
    total_handling_fees = 25367.0 # Premissas F23 (Brazil Man)
    op_extra_cost_brl = 2160.0 # Premissas F26
    total_coaching_brl = 20000.0 # Premissas F27
    icms_rate = 0.026
    prejuizo_estimado = 0.0 # Premissas F31 is 0
    
    items_data = [
        {"name": "4L Glass", "qtt": 300, "cbm": 21.353625, "exw_brl": 34800.0, "ii_rate": 0.18, "ipi_rate": 0.065, "pis_rate": 0.021, "cofins_rate": 0.0965, "sale_price": 300.0, "normal_enter_inv_pct": 0.4552467, "siscomex_normal": 75.0, "normal_ipi_acre": 3617.90/300},
        {"name": "4.5L+4.5L", "qtt": 300, "cbm": 42.703305, "exw_brl": 43472.0, "ii_rate": 0.18, "ipi_rate": 0.065, "pis_rate": 0.021, "cofins_rate": 0.0965, "sale_price": 600.0, "normal_enter_inv_pct": 0.5447533, "siscomex_normal": 75.0, "normal_ipi_acre": 4518.25/300},
    ]
    
    global_cbm_sum = sum(it["cbm"] for it in items_data)
    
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
        recup_cn = (icms_cbm + pis_cbm + cofins_cbm) / it["qtt"] + it["normal_ipi_acre"]
        
        difal_venda = it["sale_price"] * 0.14
        icms_venda = it["sale_price"] * 0.01
        pis_cofins_venda = (it["sale_price"] - difal_venda - icms_venda) * 0.0925
        shopee = it["sale_price"] * 0.14
        shopee_fixed = 26.0 if it["sale_price"] >= 199 else 0.0
        outros_venda = 0.0
        sales_costs = difal_venda + icms_venda + pis_cofins_venda + shopee + shopee_fixed + outros_venda
        
        pis_cofins_shopee = shopee * 0.0925
        frete_interno = (it["sale_price"] * 0.06) * 0.0925
        
        mc_cbm_com_difal = (it["sale_price"] - (custo_import_unit_cbm + sales_costs) + recup_unit_cbm + pis_cofins_shopee + frete_interno) / it["sale_price"]
        mc_cbm_sem_difal = mc_cbm_com_difal + (difal_venda / it["sale_price"])
        mc_sem_prejuizo = mc_cbm_sem_difal + (prejuizo_estimado * it["normal_enter_inv_pct"] / it["qtt"] / it["sale_price"]) if prejuizo_estimado != 0 else mc_cbm_sem_difal
        
        print(f"--- {it['name']} ---")
        print(f"CL (% ENTER INVOICE CBM): {enter_cbm_pct:.10f} (Excel expected: ~0.370811 / ~0.629189)")
        print(f"CN (RECUP IMPOSTOS CBM):  {recup_cn:.10f} (Excel expected: ~15.0714 / ~22.4825)")
        print(f"CO (MC % CBM COM DIFAL):  {mc_cbm_com_difal:.10f} (Excel expected: ~-0.038034 / ~0.123889)")
        print(f"CP (MC % CBM SEM DIFAL):  {mc_cbm_sem_difal:.10f} (Excel expected: ~0.101966 / ~0.263889)")
        print(f"CQ (MC % SEM PREJUIZO):   {mc_sem_prejuizo:.10f} (Excel expected: ~0.048897 / ~0.290423)")

test_cbm_64()
