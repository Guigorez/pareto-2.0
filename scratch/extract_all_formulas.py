import openpyxl
from openpyxl.utils import get_column_letter
import os

os.chdir(r'c:\Users\MatheusSampaio\Documents\Pareto 2.0')
wb = openpyxl.load_workbook('planilha de novas air fryer 2026.xlsx', data_only=False)

output_path = r'c:\Users\MatheusSampaio\Documents\Pareto 2.0\scratch\full_spreadsheet_dump.txt'

with open(output_path, 'w', encoding='utf-8') as f:
    # ========== SHEET: Novos produtos ==========
    f.write("=" * 120 + "\n")
    f.write("SHEET: Novos produtos\n")
    f.write("=" * 120 + "\n\n")

    sheet = wb['Novos produtos']
    max_col = sheet.max_column
    f.write(f"Max column detected: {max_col} ({get_column_letter(max_col)})\n")
    f.write(f"Max row detected: {sheet.max_row}\n\n")

    num_cols = max(102, max_col)

    for col_num in range(1, num_cols + 1):
        col_letter = get_column_letter(col_num)
        header = sheet.cell(row=3, column=col_num).value
        formula_r4 = sheet.cell(row=4, column=col_num).value
        formula_r5 = sheet.cell(row=5, column=col_num).value
        formula_r6 = sheet.cell(row=6, column=col_num).value
        r1 = sheet.cell(row=1, column=col_num).value
        r2 = sheet.cell(row=2, column=col_num).value

        f.write(f"Col {col_letter:<3} ({col_num:03d})")
        if r1 is not None:
            f.write(f" | Row1: {r1}")
        if r2 is not None:
            f.write(f" | Row2(Sec): {r2}")
        f.write(f" | Header: {header}")
        f.write(f" | R4: {formula_r4}")
        if formula_r5 is not None:
            f.write(f" | R5: {formula_r5}")
        f.write(f" | Totals(R6): {formula_r6}")
        f.write("\n")

    # ========== SHEET: Premissas ==========
    f.write("\n\n" + "=" * 120 + "\n")
    f.write("SHEET: Premissas\n")
    f.write("=" * 120 + "\n\n")

    prem = wb['Premissas']
    f.write(f"Max row: {prem.max_row}, Max col: {prem.max_column}\n\n")
    for row in range(1, prem.max_row + 1):
        for col in range(1, prem.max_column + 1):
            val = prem.cell(row=row, column=col).value
            if val is not None:
                coord = prem.cell(row=row, column=col).coordinate
                f.write(f"{coord:<6} | {val}\n")

    # ========== SHEET: Preco Definitivo ==========
    f.write("\n\n" + "=" * 120 + "\n")
    f.write("SHEET: Preco Definitivo\n")
    f.write("=" * 120 + "\n\n")

    preco_sheet = None
    for name in wb.sheetnames:
        if 'definitiv' in name.lower():
            preco_sheet = wb[name]
            f.write(f"Found sheet: '{name}'\n")
            break

    if preco_sheet:
        f.write(f"Max row: {preco_sheet.max_row}, Max col: {preco_sheet.max_column}\n\n")
        for row in range(1, preco_sheet.max_row + 1):
            for col in range(1, preco_sheet.max_column + 1):
                val = preco_sheet.cell(row=row, column=col).value
                if val is not None:
                    coord = preco_sheet.cell(row=row, column=col).coordinate
                    f.write(f"{coord:<6} | {val}\n")

print(f"Done! Output: {output_path}")
