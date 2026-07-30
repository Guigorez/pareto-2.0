import openpyxl

wb = openpyxl.load_workbook(r'c:\Users\MatheusSampaio\Documents\Pareto 2.0\planilha de novas air fryer 2026.xlsx', data_only=False)
sheet = wb['Preço Definitivo']

for r in range(1, 45):
    row_str = " | ".join([f"{openpyxl.utils.get_column_letter(c)}: {str(sheet.cell(r, c).value or ''):<20}" for c in range(1, 10)])
    print(f"Row {r:<2}: {row_str}")
