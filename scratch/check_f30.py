import openpyxl

wb = openpyxl.load_workbook(r'c:\Users\MatheusSampaio\Documents\Pareto 2.0\planilha de novas air fryer 2026.xlsx', data_only=True)
sheet = wb['Premissas']

for r in [3, 4, 5, 6, 23, 25, 26, 27, 30, 31]:
    lbl = str(sheet.cell(r, 5).value or '')
    val = sheet.cell(r, 6).value
    print(f"Row F{r:<2} | {lbl:<35} | {val}")
