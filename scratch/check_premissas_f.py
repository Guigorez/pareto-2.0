import openpyxl

wb = openpyxl.load_workbook(r'c:\Users\MatheusSampaio\Documents\Pareto 2.0\planilha de novas air fryer 2026.xlsx', data_only=False)
sheet = wb['Premissas']

for r in range(15, 32):
    val_d = str(sheet.cell(r, 4).value or '') # Col D: Label
    val_e = str(sheet.cell(r, 5).value or '') # Col E
    val_f = str(sheet.cell(r, 6).value or '') # Col F: Value/Formula
    print(f"Row {r:<2} | D: {val_d:<25} | E: {val_e:<15} | F: {val_f}")
