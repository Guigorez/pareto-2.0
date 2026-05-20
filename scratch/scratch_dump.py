import openpyxl
from openpyxl.utils import get_column_letter

wb_f = openpyxl.load_workbook(r'Adaptações Agente\Nova Planilha de Container Novas 1 e 2.xlsx')
ws_f = wb_f['Runchen (2)']

wb_v = openpyxl.load_workbook(r'Adaptações Agente\Nova Planilha de Container Novas 1 e 2.xlsx', data_only=True)
ws_v = wb_v['Runchen (2)']

with open('scratch/runchen_dump.txt', 'w', encoding='utf-8') as out:
    out.write("Col,Letter,Header,Formula,Value\n")
    for col in range(1, 91): # 1 to 90 (CL is 90)
        col_letter = get_column_letter(col)
        header = ws_f.cell(3, col).value
        formula = ws_f.cell(4, col).value
        value = ws_v.cell(4, col).value
        out.write(f"{col},{col_letter},{header},{formula},{value}\n")
        print(f"Col {col} ({col_letter}): Header='{header}' | Formula='{formula}' | Value='{value}'")
