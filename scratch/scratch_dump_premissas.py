import openpyxl

wb = openpyxl.load_workbook(r'Adaptações Agente\Nova Planilha de Container Novas 1 e 2.xlsx', data_only=True)
if 'Premissas' in wb.sheetnames:
    ws = wb['Premissas']
    for r in range(1, 100):
        for c in range(1, 20):
            val = ws.cell(r, c).value
            if val and "IPI" in str(val):
                print(f"Row {r}, Col {c}: '{val}'")
else:
    print("No Premissas sheet found.")
