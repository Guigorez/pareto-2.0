import openpyxl

file_path = "c:\\Users\\clara\\OneDrive\\Documentos\\Pareto ERP\\Planilha de Container Mixer.xlsx"
wb = openpyxl.load_workbook(file_path, data_only=False)
sheet = wb.active

ttl_cbm_col_idx = None
ctn_cbm_col_idx = None
row_idx = None

for i, row in enumerate(sheet.iter_rows(values_only=True), 1):
    for j, val in enumerate(row, 1):
        if str(val).strip() == "TTL CBM":
            ttl_cbm_col_idx = j
            row_idx = i
        if str(val).strip() == "CTN CBM":
            ctn_cbm_col_idx = j

if ttl_cbm_col_idx:
    val_cell = sheet.cell(row=row_idx+1, column=ttl_cbm_col_idx)
    print(f"TTL CBM Formula: {val_cell.value}")
    
if ctn_cbm_col_idx:
    val_cell = sheet.cell(row=row_idx+1, column=ctn_cbm_col_idx)
    print(f"CTN CBM Formula: {val_cell.value}")
