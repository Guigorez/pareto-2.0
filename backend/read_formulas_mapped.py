import openpyxl

file_path = "c:\\Users\\MatheusSampaio\\Documents\\Pareto 2.0\\planilha de mixers 2027 definitiva.xlsx"
wb = openpyxl.load_workbook(file_path, data_only=False)

def print_table_formulas(sheet_name, row_header=2, row_data=3):
    sheet = wb[sheet_name]
    print(f"\n--- {sheet_name} ---")
    headers = {}
    
    # get headers
    for cell in sheet[row_header]:
        if cell.value:
            headers[cell.column] = str(cell.value).strip()
            
    # get formulas
    for cell in sheet[row_data]:
        header = headers.get(cell.column, f"Col_{cell.column_letter}")
        val = str(cell.value)
        if val.startswith('='):
            print(f"{header}: {val}")
        else:
            print(f"{header}: (Value) {val}")

print_table_formulas('Novos produtos', 2, 3)

# For Premissas, it seems it's not a single horizontal table.
# Let's just dump row 1 to 40, col A to G.
sheet = wb['Premissas']
print("\n--- Premissas (A:H) ---")
for r in range(1, 41):
    row_vals = []
    for c in "ABCDEFGH":
        cell = sheet[f"{c}{r}"]
        row_vals.append(str(cell.value) if cell.value is not None else "")
    if any(row_vals):
        print(f"Row {r}: " + " | ".join(row_vals))
