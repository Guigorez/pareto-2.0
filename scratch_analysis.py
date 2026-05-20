"""
Comparison: Spreadsheet vs Code Logic
Objective: Find WHY MC % sem Difal differs
"""

# ========================================
# SPREADSHEET REFERENCE VALUES
# ========================================

# Air Fryer 12L (127v, qty=300)
af12l = {
    'sale_price': 530,
    'unit_cost_import': 235.318601,
    'difal_venda': 74.20,      # 530 * 14%
    'icms_venda': 5.30,        # 530 * 1%
    'pis_cofins_venda': 41.67, # (530-74.2-5.3) * 9.25%
    'c_shopee': 74.20,         # 530 * 14%
    'cupom': 26.50,            # 530 * 5%
    'fixo_shopee': 26.00,      # HARDCODED =26
    'outros': 5.62,            # =2.07+3.55
    'unit_cost_final': 488.81,
    'mc': 41.19,
    'icms_acre': 3.109,
    'pis_cofins_acre': 8.059,
    'pis_cofins_shopee': 6.864, # c_shopee * 9.25%
    'frete_interno': 2.941,     # (sale_price*6%) * 9.25%
    'ipi_acre': 0,              # =0 (hardcoded)
    'mc_neto': 62.164,
    'mc_sem_difal': 136.364,
    'mc_sem_difal_pct': 0.2573, # 25.73%
}

# Air Fryer 3L Preto (127v, qty=300)
af3l = {
    'sale_price': 160,
    'unit_cost_import': 84.134,
    'difal_venda': 22.40,       # 160 * 14%
    'icms_venda': 1.60,         # 160 * 1%
    'pis_cofins_venda': 12.58,  # (160-22.4-1.6) * 9.25%
    'c_shopee': 22.40,          # 160 * 14%
    'cupom': 8.00,              # 160 * 5%
    'fixo_shopee': None,        # *** NOT PRESENT - None/0 ***
    'outros': 5.62,
    'unit_cost_final': 156.734,
    'mc': 3.266,
    'icms_acre': 1.136,
    'pis_cofins_acre': 2.945,
    'pis_cofins_shopee': 2.072,
    'frete_interno': 0.888,
    'ipi_acre': 2.307,          # *** NON-ZERO: =IPI/QTT ***
    'mc_neto': 12.613,
    'mc_sem_difal': 35.013,
    'mc_sem_difal_pct': 0.2188, # 21.88%
}

# Air Fryer 8LD (220v, qty=1000)
af8ld = {
    'sale_price': 326.90,
    'unit_cost_import': 165.816,
    'difal_venda': 45.766,      # 326.9 * 14%
    'icms_venda': 3.269,        # 326.9 * 1%
    'pis_cofins_venda': 25.703, # (326.9-45.766-3.269) * 9.25%
    'c_shopee': 45.766,         # 326.9 * 14%
    'cupom': 16.345,            # 326.9 * 5%
    'fixo_shopee': 26.00,       # =26
    'outros': 5.62,
    'unit_cost_final': 334.285,
    'mc': -7.385,
    'icms_acre': 2.263,
    'pis_cofins_acre': 5.867,
    'pis_cofins_shopee': 4.233,
    'frete_interno': 1.814,
    'ipi_acre': 0,
    'mc_neto': 6.793,
    'mc_sem_difal': 52.559,
    'mc_sem_difal_pct': 0.1608, # 16.08%
}

# ========================================
# CODE LOGIC SIMULATION (what the backend does)
# ========================================
print("=" * 70)
print("DIFFERENCE ANALYSIS: Spreadsheet vs Code")
print("=" * 70)

for name, ref in [("Air Fryer 12L", af12l), ("Air Fryer 3L Preto", af3l), ("Air Fryer 8LD", af8ld)]:
    sp = ref['sale_price']
    uci = ref['unit_cost_import']
    
    # Code always applies cfg_shopee_fixed = 26.0
    code_fixo = 26.0
    # Spreadsheet fixo
    sheet_fixo = ref['fixo_shopee'] if ref['fixo_shopee'] is not None else 0.0
    
    # Code ipi_acre is always 0
    code_ipi_acre = 0.0
    sheet_ipi_acre = ref['ipi_acre']
    
    # Unit cost final (code)
    code_ucf = uci + ref['difal_venda'] + ref['icms_venda'] + ref['pis_cofins_venda'] + ref['c_shopee'] + ref['cupom'] + code_fixo + ref['outros']
    # Unit cost final (sheet)
    sheet_ucf = uci + ref['difal_venda'] + ref['icms_venda'] + ref['pis_cofins_venda'] + ref['c_shopee'] + ref['cupom'] + sheet_fixo + ref['outros']
    
    # MC
    code_mc = sp - code_ucf
    sheet_mc = sp - sheet_ucf
    
    # MC Neto
    code_mc_neto = code_mc + ref['icms_acre'] + ref['pis_cofins_acre'] + ref['pis_cofins_shopee'] + ref['frete_interno'] + code_ipi_acre
    sheet_mc_neto = sheet_mc + ref['icms_acre'] + ref['pis_cofins_acre'] + ref['pis_cofins_shopee'] + ref['frete_interno'] + sheet_ipi_acre
    
    # MC sem Difal
    code_mc_sd = code_mc_neto + ref['difal_venda']
    sheet_mc_sd = sheet_mc_neto + ref['difal_venda']
    
    # Percentages
    code_pct = code_mc_sd / sp if sp > 0 else 0
    sheet_pct = sheet_mc_sd / sp if sp > 0 else 0
    
    diff_pct = (sheet_pct - code_pct) * 100
    
    print(f"\n--- {name} (sale_price={sp}) ---")
    print(f"  FIXO SHOPEE:     code={code_fixo:.2f}  sheet={sheet_fixo:.2f}  delta={code_fixo-sheet_fixo:.2f}")
    print(f"  IPI ACRE:        code={code_ipi_acre:.4f}  sheet={sheet_ipi_acre:.4f}  delta={sheet_ipi_acre-code_ipi_acre:.4f}")
    print(f"  Unit Cost Final: code={code_ucf:.4f}  sheet={sheet_ucf:.4f}  delta={code_ucf-sheet_ucf:.4f}")
    print(f"  MC:              code={code_mc:.4f}  sheet={sheet_mc:.4f}")
    print(f"  MC Neto:         code={code_mc_neto:.4f}  sheet={sheet_mc_neto:.4f}")
    print(f"  MC sem Difal:    code={code_mc_sd:.4f}  sheet={sheet_mc_sd:.4f}")
    print(f"  MC % sem Difal:  code={code_pct*100:.2f}%  sheet={sheet_pct*100:.2f}%  DIFF={diff_pct:.2f}pp")
    print(f"")
    print(f"  Impact of FIXO bug:      {((code_fixo-sheet_fixo)/sp)*100:.2f}pp")
    print(f"  Impact of IPI ACRE bug:  {(sheet_ipi_acre/sp)*100:.2f}pp")
    print(f"  Total explained:         {((code_fixo-sheet_fixo)/sp + sheet_ipi_acre/sp)*100:.2f}pp")
