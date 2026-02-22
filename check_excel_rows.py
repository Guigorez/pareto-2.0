import openpyxl

file_path = "c:\\Users\\clara\\OneDrive\\Documentos\\Pareto ERP\\Planilha de Container Mixer.xlsx"
wb = openpyxl.load_workbook(file_path, data_only=False)
sheet = wb.active

for row in sheet.iter_rows(max_row=5):
    row_vals = []
    for cell in row:
        row_vals.append(cell.value)
    print(f"Row {row[0].row}: {row_vals[:20]}") # Print first 20 cols
