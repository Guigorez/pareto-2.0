import openpyxl

wb = openpyxl.load_workbook('C:\\Users\\clara\\OneDrive\\Documentos\\Pareto ERP\\Planilha de Container Mixer.xlsx', data_only=True)
sheet = wb['Runchen Fechado']

with open('row6_full_dump.txt', 'w', encoding='utf-8') as f:
    for c in range(58, 90):
        header = sheet.cell(row=3, column=c).value
        val = sheet.cell(row=6, column=c).value
        if header:
            f.write(f"COL_{c}: {header} = {val}\n")
