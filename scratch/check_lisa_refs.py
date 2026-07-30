import openpyxl

wb = openpyxl.load_workbook(r'c:\Users\MatheusSampaio\Documents\Pareto 2.0\planilha de novas air fryer 2026.xlsx', data_only=False)

for sheetname in wb.sheetnames:
    sheet = wb[sheetname]
    for r in range(1, sheet.max_row + 1):
        for c in range(1, sheet.max_column + 1):
            val = str(sheet.cell(r, c).value or '')
            if 'f24' in val.lower() or 'a36' in val.lower() or 'lisa' in val.lower():
                print(f"Sheet '{sheetname}' Cell {openpyxl.utils.get_column_letter(c)}{r}: {val}")
