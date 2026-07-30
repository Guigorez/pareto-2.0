import openpyxl
from openpyxl.utils.cell import get_column_letter

def extract_formulas(filepath):
    wb = openpyxl.load_workbook(filepath, data_only=False)
    
    print(f"File: {filepath}")
    for sheet_name in wb.sheetnames:
        sheet = wb[sheet_name]
        print(f"\n--- Sheet: {sheet_name} ---")
        
        # We look for formulas
        for row in sheet.iter_rows():
            for cell in row:
                if cell.value and isinstance(cell.value, str) and cell.value.startswith('='):
                    coord = f"{get_column_letter(cell.column)}{cell.row}"
                    # Print context by showing the row's A, B, C values to help identify what the formula is
                    context = ""
                    try:
                        col_a = sheet[f"A{cell.row}"].value
                        col_b = sheet[f"B{cell.row}"].value
                        col_c = sheet[f"C{cell.row}"].value
                        context = f" [{col_a} | {col_b} | {col_c}]"
                    except:
                        pass
                    print(f"{coord}: {cell.value} {context}")

if __name__ == "__main__":
    extract_formulas("c:\\Users\\MatheusSampaio\\Documents\\Pareto 2.0\\planilha de mixers 2027 definitiva.xlsx")
