import openpyxl

wb = openpyxl.load_workbook(r'Adaptações Agente\Nova Planilha de Container Novas 1 e 2.xlsx', data_only=False)
ws = wb['Runchen (2)']

wb_val = openpyxl.load_workbook(r'Adaptações Agente\Nova Planilha de Container Novas 1 e 2.xlsx', data_only=True)
ws_val = wb_val['Runchen (2)']

print("Row | Product | Formula Col AJ | Value Col AJ")
print("-" * 70)
for row in [4, 5, 6, 7, 8, 9]:
    prod = ws.cell(row, 1).value
    ins_formula = ws.cell(row, 36).value # col AJ is 36
    ins_val = ws_val.cell(row, 36).value
    print(f"{row} | {prod} | Formula='{ins_formula}' | Value={ins_val}")
