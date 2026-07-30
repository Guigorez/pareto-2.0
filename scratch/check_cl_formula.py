import openpyxl

wb_f = openpyxl.load_workbook(r'c:\Users\MatheusSampaio\Documents\Pareto 2.0\planilha de novas air fryer 2026.xlsx', data_only=False)
sheet_f = wb_f['Novos produtos']

wb_d = openpyxl.load_workbook(r'c:\Users\MatheusSampaio\Documents\Pareto 2.0\planilha de novas air fryer 2026.xlsx', data_only=True)
sheet_d = wb_d['Novos produtos']

for c in range(90, 96): # CL (90) to CQ (95)
    h3 = str(sheet_f.cell(3, c).value or '')
    col_let = openpyxl.utils.get_column_letter(c)
    form_r4 = str(sheet_f.cell(4, c).value or '')
    val_r4 = sheet_d.cell(4, c).value
    val_r5 = sheet_d.cell(5, c).value
    print(f"Col {col_let:<2} ({c:<2}) | {h3:<22} | R4 Val: {val_r4!s:<18} | R5 Val: {val_r5!s:<18} | Formula: {form_r4}")
