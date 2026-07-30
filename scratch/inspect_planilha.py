import openpyxl

wb = openpyxl.load_workbook('planilha de novas air fryer 2026.xlsx', data_only=False)
sheet = wb['Premissas']

print("=== PREMISSAS DETALHADAS (Todas as células preenchidas) ===")
for r in range(1, 40):
    for c in range(1, 10):
        val = sheet.cell(r, c).value
        if val is not None:
            coord = sheet.cell(r, c).coordinate
            print(f"{coord:<5} | {str(val)}")
