import openpyxl

wb = openpyxl.load_workbook(r'c:\Users\MatheusSampaio\Documents\Pareto 2.0\planilha de novas air fryer 2026.xlsx', data_only=False)
sheet = wb['Novos produtos']

for c in range(69, 77): # BQ to BX
    header3 = str(sheet.cell(3, c).value or '')
    val_r4 = str(sheet.cell(4, c).value or '')
    col_let = openpyxl.utils.get_column_letter(c)
    print(f"Col {col_let:<2} ({c:<2}) | H3: {header3:<25} | R4 Value: {val_r4}")
