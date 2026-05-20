import openpyxl

wb = openpyxl.load_workbook(r'Adaptações Agente\Nova Planilha de Container Novas 1 e 2.xlsx', data_only=True)
ws = wb['Premissas']
for r in range(1, 20):
    row_vals = [ws.cell(r, c).value for c in range(10, 16)]
    print(f"Row {r}: {row_vals}")
