import openpyxl

wb = openpyxl.load_workbook('C:\\Users\\clara\\OneDrive\\Documentos\\Pareto ERP\\Planilha de Container Mixer.xlsx', data_only=False)
sheet = wb.active

for col in range(50, 110):
    header = sheet.cell(row=3, column=col).value
    val = sheet.cell(row=6, column=col).value
    if header and ('ACRE' in str(header) or 'Shopee' in str(header) or 'Interno' in str(header) or 'PIS' in str(header)):
        print(f"[{col}] {header}: {val}")
