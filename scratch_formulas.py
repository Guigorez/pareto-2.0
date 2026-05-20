import openpyxl

# Load with formulas
wb_f = openpyxl.load_workbook(r'Adaptações Agente\Nova Planilha de Container Novas 1 e 2.xlsx')
ws_f = wb_f['Runchen (2)']

# Load with values
wb_v = openpyxl.load_workbook(r'Adaptações Agente\Nova Planilha de Container Novas 1 e 2.xlsx', data_only=True)
ws_v = wb_v['Runchen (2)']

# Check formulas for key columns for row 4 (Air Fryer 12L 127v)
print("=== FORMULAS for Air Fryer 12L (Row 4) ===")
key_cols = {
    69: 'UNIT_COST_IMPORT', 70: 'DIFAL_VENDA', 71: 'ICMS_VENDA',
    72: 'PIS_COFINS_VENDA', 73: 'C_SHOPEE', 74: 'CUPOM',
    75: 'FIXO_SHOPEE', 76: 'OUTROS', 77: 'UNIT_COST_FINAL',
    79: 'MC', 80: 'MC_PCT', 81: 'ICMS_ACRE', 82: 'PIS_COFINS_ACRE',
    83: 'PIS_COFINS_SHOPEE', 84: 'FRETE_INTERNO', 85: 'IPI_ACRE',
    86: 'MC_NETO', 87: 'MC_NETO_PCT', 88: 'DIFAL',
    89: 'MC_SEM_DIFAL', 90: 'MC_SEM_DIFAL_PCT',
    56: 'TTL_IMPORT_COST', 57: 'INLAND_COST', 58: 'FCA_COST'
}
for col, name in sorted(key_cols.items()):
    f = ws_f.cell(4, col).value
    v = ws_v.cell(4, col).value
    print(f"  Col {col} ({name}): formula={f}  value={v}")

# Same for row 6 (Air Fryer 3L Preto 127v)
print("\n=== FORMULAS for Air Fryer 3L Preto 127v (Row 6) ===")
for col, name in sorted(key_cols.items()):
    f = ws_f.cell(6, col).value
    v = ws_v.cell(6, col).value
    print(f"  Col {col} ({name}): formula={f}  value={v}")

# Same for row 8 (Air Fryer 8LD 220v)
print("\n=== FORMULAS for Air Fryer 8LD 220v (Row 8) ===")
for col, name in sorted(key_cols.items()):
    f = ws_f.cell(8, col).value
    v = ws_v.cell(8, col).value
    print(f"  Col {col} ({name}): formula={f}  value={v}")
