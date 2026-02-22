import openpyxl

file_path = 'C:\\Users\\clara\\OneDrive\\Documentos\\Pareto ERP\\Planilha de Container Mixer.xlsx'
wb = openpyxl.load_workbook(file_path, data_only=False)
sheet = wb['Runchen Fechado']

with open('excel_formulas_dump.txt', 'w', encoding='utf-8') as f:
    for c in range(70, 91):
        header = sheet.cell(row=3, column=c).value
        formula = sheet.cell(row=6, column=c).value
        f.write(f"COL_{c}: {header}\n")
        f.write(f"FORMULA: {formula}\n\n")
