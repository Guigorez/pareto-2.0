import openpyxl

file_path = "C:\\Users\\clara\\OneDrive\\Documentos\\Pareto ERP\\Planilha de Container Mixer.xlsx"
wb = openpyxl.load_workbook(file_path)
sheet = wb.active

brazil_col = None
brazil_row = None

for row in range(1, 10):
    for col in range(1, 100):
        val = str(sheet.cell(row=row, column=col).value).strip()
        if "BRAZIL MAN" in val:
            brazil_col = col
            brazil_row = row
            break
    if brazil_col:
        break

print(f"BRAZIL MAN is at row {brazil_row}, col {brazil_col}")
if brazil_col:
    for i in range(brazil_row + 1, brazil_row + 10):
        print(f"Row {i}, Col {brazil_col}: val={sheet.cell(row=i, column=brazil_col).value} formula={sheet.cell(row=i, column=brazil_col).value if str(sheet.cell(row=i, column=brazil_col).value).startswith('=') else 'data'}")
