import openpyxl

file_path = "C:\\Users\\clara\\OneDrive\\Documentos\\Pareto ERP\\Planilha de Container Mixer.xlsx"
wb = openpyxl.load_workbook(file_path, data_only=True)
sheet = wb.active

headers = {}
for col in range(1, 100):
    val = sheet.cell(row=3, column=col).value
    if val:
        headers[str(val).strip()] = col

item_row = 6 # teste mixer

col_cstm = headers.get("% CSTM VALUE")
col_brazil = headers.get("BRAZIL MAN")
col_ttlpymt = headers.get("TTL PYMT")
col_product = headers.get("PRODUCT")

print(f"PRODUCT: {sheet.cell(row=item_row, column=col_product).value if col_product else 'N/A'}")
print(f"TTL PYMT: {sheet.cell(row=item_row, column=col_ttlpymt).value if col_ttlpymt else 'N/A'}")
print(f"BRAZIL MAN: {sheet.cell(row=item_row, column=col_brazil).value if col_brazil else 'N/A'}")
print(f"% CSTM VALUE: {sheet.cell(row=item_row, column=col_cstm).value if col_cstm else 'N/A'}")

# Dump all to see where 23043.19 is in row 6?
for col in range(1, 100):
    val = sheet.cell(row=item_row, column=col).value
    header = sheet.cell(row=3, column=col).value
    if val and isinstance(val, (int, float)):
        if abs(val - 23043) < 100 or abs(val - 7324) < 100:
            print(f"Found close value in Col {col} ({header}): {val}")
