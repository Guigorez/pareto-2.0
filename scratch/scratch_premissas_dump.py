import openpyxl

wb_f = openpyxl.load_workbook(r'Adaptações Agente\Nova Planilha de Container Novas 1 e 2.xlsx')
ws_f = wb_f['Premissas']

wb_v = openpyxl.load_workbook(r'Adaptações Agente\Nova Planilha de Container Novas 1 e 2.xlsx', data_only=True)
ws_v = wb_v['Premissas']

with open('scratch/premissas_dump.txt', 'w', encoding='utf-8') as out:
    for row in range(1, 40):
        for col in range(1, 15):
            f = ws_f.cell(row, col).value
            v = ws_v.cell(row, col).value
            col_letter = openpyxl.utils.get_column_letter(col)
            if f is not None or v is not None:
                out.write(f"{row},{col_letter}: Formula='{f}' | Value='{v}'\n")
                print(f"{row},{col_letter}: Formula='{f}' | Value='{v}'")
