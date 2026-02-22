import openpyxl

file_path = "C:\\Users\\clara\\OneDrive\\Documentos\\Pareto ERP\\Planilha de Container Mixer.xlsx"
wb = openpyxl.load_workbook(file_path)
sheet = wb.active

for col in range(1, 60):
    v1 = sheet.cell(row=2, column=col).value
    v2 = sheet.cell(row=3, column=col).value
    print(f"Col {col}: r2='{v1}', r3='{v2}'")
