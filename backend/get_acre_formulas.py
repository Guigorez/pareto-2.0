import openpyxl

file_path = 'C:\\Users\\clara\\OneDrive\\Documentos\\Pareto ERP\\Planilha de Container Mixer.xlsx'
wb = openpyxl.load_workbook(file_path, data_only=False)

target_sheet = 'Runchen Fechado'
if target_sheet in wb.sheetnames:
    sheet = wb[target_sheet]
    print(f"--- Data from sheet: {target_sheet} ---")
    for c in range(60, 95):
        header = sheet.cell(row=3, column=c).value
        # Formula in row 6
        formula = sheet.cell(row=6, column=c).value
        if header:
             print(f"COL_{c}|HEADER:{header}|FORMULA:{formula}")
else:
    print(f"Sheet {target_sheet} not found")
