import openpyxl

wb = openpyxl.load_workbook(r'Adaptações Agente\Nova Planilha de Container Novas 1 e 2.xlsx', data_only=False)
ws = wb['Runchen (2)']

wb_val = openpyxl.load_workbook(r'Adaptações Agente\Nova Planilha de Container Novas 1 e 2.xlsx', data_only=True)
ws_val = wb_val['Runchen (2)']

print("Row | Product | Formula Col BE | Value Col BE")
print("-" * 70)
for row in [4, 5, 6, 7, 8, 9]:
    prod = ws.cell(row, 1).value
    inland_formula = ws.cell(row, 57).value # col BE is 57
    inland_val = ws_val.cell(row, 57).value
    print(f"{row} | {prod} | Formula='{inland_formula}' | Value={inland_val}")
