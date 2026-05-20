import openpyxl

wb_v = openpyxl.load_workbook(r'Adaptações Agente\Nova Planilha de Container Novas 1 e 2.xlsx', data_only=True)
ws_v = wb_v['Runchen (2)']

wb_f = openpyxl.load_workbook(r'Adaptações Agente\Nova Planilha de Container Novas 1 e 2.xlsx')
ws_f = wb_f['Runchen (2)']

for row in range(4, 30):
    prod = ws_v.cell(row, 1).value
    price = ws_v.cell(row, 63).value
    fixed_shopee_val = ws_v.cell(row, 75).value
    fixed_shopee_form = ws_f.cell(row, 75).value
    if prod:
        print(f"Row {row}: Product='{prod}' | Sale Price={price} | Fixo Shopee={fixed_shopee_val} (Formula: {fixed_shopee_form})")
