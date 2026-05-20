import openpyxl

wb = openpyxl.load_workbook(r'Adaptações Agente\Nova Planilha de Container Novas 1 e 2.xlsx', data_only=True)
ws = wb['Runchen (2)']

print("Row | Product | NCM")
print("-" * 30)
for row in [4, 5, 6, 7, 8, 9]:
    prod = ws.cell(row, 1).value
    ncm = ws.cell(row, 3).value # col C is 3
    print(f"{row} | {prod} | NCM={ncm}")
