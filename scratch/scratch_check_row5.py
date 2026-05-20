import openpyxl

wb = openpyxl.load_workbook(r'Adaptações Agente\Nova Planilha de Container Novas 1 e 2.xlsx', data_only=True)
ws = wb['Runchen (2)']

for col in range(1, 100):
    val = ws.cell(5, col).value
    header = ws.cell(3, col).value
    if header:
        print(f"Col {col} ({openpyxl.utils.get_column_letter(col)}) [{header}]: {val}")
