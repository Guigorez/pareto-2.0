import openpyxl
wb_f = openpyxl.load_workbook(r'Adaptações Agente\Nova Planilha de Container Novas 1 e 2.xlsx')
ws_f = wb_f['Runchen (2)']

# Check TTL IMPORT COST formula (col 56) for row 4
print("TTL IMPORT COST formula (row 4):")
print(f"  {ws_f.cell(4, 56).value}")
print()

# Check if there are inland/FCA cost formulas
print("INLAND COST formula (row 4, col 57):")
print(f"  {ws_f.cell(4, 57).value}")
print("FCA COST formula (row 4, col 58):")
print(f"  {ws_f.cell(4, 58).value}")
print()

# Check what TTL IMPORT COST includes
# It says: =SUM(TTL_PYMT, DI_TAXES, BRAZIL_MAN, ICMS, FREIGHT, THC:INSURANCE, COACHING)
# Let's verify: THC is col 35, INSURANCE is col 36, so THC:INSURANCE = cols 35-36

# Now check EXTRA COST (col 59) and REAL TTL (col 61)
print("EXTRA COST formula (row 4, col 59):")
print(f"  {ws_f.cell(4, 59).value}")
print("TTL EXTRA COST formula (row 4, col 60):")
print(f"  {ws_f.cell(4, 60).value}")
print("REAL TTL IMPORT COST formula (row 4, col 61):")
print(f"  {ws_f.cell(4, 61).value}")

# Also check National/Inland specifically
# Premissas shows: Transporte Terrestre=1200, Recebimento Lisa=1680
# Let's verify if these are used in Runchen sheet
wb_v = openpyxl.load_workbook(r'Adaptações Agente\Nova Planilha de Container Novas 1 e 2.xlsx', data_only=True)
ws_v = wb_v['Runchen (2)']
print()
print("Values for EXTRA COSTS area (row 4):")
for col in [56, 57, 58, 59, 60, 61, 62]:
    h = ws_v.cell(3, col).value
    v = ws_v.cell(4, col).value
    print(f"  Col {col} ({h}): {v}")
