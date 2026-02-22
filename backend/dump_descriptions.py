import openpyxl

file_path = "C:\\Users\\clara\\OneDrive\\Documentos\\Pareto ERP\\Planilha de Container Mixer.xlsx"
wb = openpyxl.load_workbook(file_path, data_only=True)
sheet = wb.active

for i in range(8, 23):
    val = sheet.cell(row=i, column=6).value
    desc = None
    for j in range(1, 15):
        v = sheet.cell(row=i, column=j).value
        print(f"Row {i}, Col {j}: {v}")
        if isinstance(v, str) and v.strip():
            desc = str(v).strip()
            # break
    print(f"=> Row {i}: {desc} = {val}")
