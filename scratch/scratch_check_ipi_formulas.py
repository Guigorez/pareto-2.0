import openpyxl

wb = openpyxl.load_workbook(r'Adaptações Agente\Nova Planilha de Container Novas 1 e 2.xlsx', data_only=False)
ws = wb['Runchen (2)']

for row in [4, 5, 6, 7, 8, 9]:
    val_formula = ws.cell(row, 85).value # CG is col 85
    print(f"Row {row}: IPI ACRE Formula = '{val_formula}'")
