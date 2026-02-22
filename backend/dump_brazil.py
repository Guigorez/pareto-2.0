import openpyxl

file_path = "C:\\Users\\clara\\OneDrive\\Documentos\\Pareto ERP\\Planilha de Container Mixer.xlsx"
wb = openpyxl.load_workbook(file_path, data_only=False)
sheet = wb.active

for row in range(4, 25):
    val = sheet.cell(row=row, column=49).value
    if val is not None:
        print(f"Row {row}, formula: {val}")

wb_data = openpyxl.load_workbook(file_path, data_only=True)
sheet_data = wb_data.active
for row in range(4, 25):
    val = sheet_data.cell(row=row, column=49).value
    if val is not None:
        print(f"Row {row}, value: {val}")
