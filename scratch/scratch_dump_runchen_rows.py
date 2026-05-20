import openpyxl

wb_v = openpyxl.load_workbook(r'Adaptações Agente\Nova Planilha de Container Novas 1 e 2.xlsx', data_only=True)
ws_v = wb_v['Runchen (2)']

for row in range(1, 20):
    prod = ws_v.cell(row, 1).value
    desc = ws_v.cell(row, 4).value
    qty = ws_v.cell(row, 6).value
    fob = ws_v.cell(row, 8).value
    print(f"Row {row}: Product='{prod}' | Desc='{desc}' | Qty={qty} | FOB={fob}")
