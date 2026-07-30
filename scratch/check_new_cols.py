import openpyxl

wb = openpyxl.load_workbook(r'c:\Users\MatheusSampaio\Documents\Pareto 2.0\planilha de novas air fryer 2026.xlsx', data_only=False)
sheet = wb['Novos produtos']

for c in range(75, 100): # BW (75) to CV (100)
    h2 = str(sheet.cell(2, c).value or '')
    h3 = str(sheet.cell(3, c).value or '')
    val_r4 = str(sheet.cell(4, c).value or '')
    col_let = openpyxl.utils.get_column_letter(c)
    if h2.strip() or h3.strip() or val_r4.strip():
        print(f"Col {col_let:<2} ({c:<2}) | H2: {h2:<20} | H3: {h3:<25} | R4 Value: {val_r4}")
