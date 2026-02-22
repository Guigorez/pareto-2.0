import pandas as pd
import openpyxl

file_path = "c:\\Users\\clara\\OneDrive\\Documentos\\Pareto ERP\\Planilha de Container Mixer.xlsx"

# Load workbook with data_only=False to see formulas
wb = openpyxl.load_workbook(file_path, data_only=False)
sheet = wb.active

# Let's find the columns for CTN CBM and TTL CBM
header_row = 1
for row in sheet.iter_rows(max_row=5):
    has_headers = False
    for cell in row:
        if cell.value == "CTN CBM":
            has_headers = True
            header_row = cell.row
            break
    if has_headers:
        break

ctn_cbm_col = None
ttl_cbm_col = None
ctn_l_col = None
ctn_w_col = None
ctn_h_col = None
ctn_qtt_col = None

for cell in sheet[header_row]:
    val = str(cell.value).strip().upper()
    if val == "CTN CBM": ctn_cbm_col = cell.column
    if val == "TTL CBM": ttl_cbm_col = cell.column
    if val == "CTN QTT": ctn_qtt_col = cell.column

print(f"Header row: {header_row}")
print(f"CTN_CBM Col: {ctn_cbm_col}, TTL_CBM Col: {ttl_cbm_col}, CTN_QTT Col: {ctn_qtt_col}")

# Check formula for TTL CBM in row header+1
if ttl_cbm_col:
    cell = sheet.cell(row=header_row+1, column=ttl_cbm_col)
    print(f"Formula for TTL CBM (row {header_row+1}): {cell.value}")
    
if ctn_cbm_col:
    cell = sheet.cell(row=header_row+1, column=ctn_cbm_col)
    print(f"Formula for CTN CBM (row {header_row+1}): {cell.value}")
