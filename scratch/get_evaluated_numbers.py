import openpyxl

wb = openpyxl.load_workbook(r'c:\Users\MatheusSampaio\Documents\Pareto 2.0\planilha de novas air fryer 2026.xlsx', data_only=True)
sheet = wb['Novos produtos']

headers = [sheet.cell(3, c).value for c in range(1, 103)]
r4_vals = [sheet.cell(4, c).value for c in range(1, 103)]
r5_vals = [sheet.cell(5, c).value for c in range(1, 103)]
r6_vals = [sheet.cell(6, c).value for c in range(1, 103)]

with open(r'c:\Users\MatheusSampaio\Documents\Pareto 2.0\scratch\evaluated_numbers.txt', 'w', encoding='utf-8') as f:
    for c in range(102):
        col_letter = openpyxl.utils.get_column_letter(c + 1)
        f.write(f"Col {col_letter:<3} | {str(headers[c]):<22} | R4: {str(r4_vals[c]):<15} | R5: {str(r5_vals[c]):<15} | Totals(R6): {str(r6_vals[c])}\n")

print("Evaluated numbers extracted successfully.")
