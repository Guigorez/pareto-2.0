import openpyxl
wb = openpyxl.load_workbook(r'Adaptações Agente\Nova Planilha de Container Novas 1 e 2.xlsx', data_only=True)
ws = wb['Premissas']
print('=== Premissas Sheet ===')
for row in range(1, 40):
    vals = []
    for col in range(1, 10):
        v = ws.cell(row, col).value
        if v is not None:
            vals.append(f'C{col}={v}')
    if vals:
        print(f'Row {row}: ' + '  |  '.join(vals))
