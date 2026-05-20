import openpyxl

wb = openpyxl.load_workbook(r'Adaptações Agente\Nova Planilha de Container Novas 1 e 2.xlsx', data_only=True)
ws = wb['Runchen (2)']

for r in [4, 5, 6, 7, 8, 9]:
    vals = [ws.cell(r, c).value for c in range(1, 11)]
    print(f"Row {r}: {vals}")
