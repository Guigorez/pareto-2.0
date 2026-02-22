import openpyxl

file_path = 'C:\\Users\\clara\\OneDrive\\Documentos\\Pareto ERP\\Planilha de Container Mixer.xlsx'
wb = openpyxl.load_workbook(file_path, data_only=False)
sheet = wb.active

for sheet_name in wb.sheetnames:
    sheet = wb[sheet_name]
    print(f"\n--- Checking sheet: {sheet_name} ---")
    for r in range(1, 6):
        for c in range(1, 300):
            val = sheet.cell(row=r, column=c).value
            if val:
                s_val = str(val).upper()
                if any(x in s_val for x in ['ACRE', 'SHOPEE', 'INTERNO', 'PIS', 'COFINS', 'MARKUP']):
                    print(f"Row {r}, Col {c}: {val}")
                    # Also print the value/formula in row 6 for this column
                    f_val = sheet.cell(row=6, column=c).value
                    print(f"  Formula/Value in Row 6: {f_val}")
