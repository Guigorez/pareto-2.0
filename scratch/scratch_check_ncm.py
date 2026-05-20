import openpyxl

wb = openpyxl.load_workbook(r'Adaptações Agente\Nova Planilha de Container Novas 1 e 2.xlsx', data_only=True)
ws = wb['Runchen (2)']

print("Row | Product | NCM | % IPI | IPI | IPI ACRE")
print("-" * 60)
for row in [4, 5, 6, 7, 8, 9]:
    prod = ws.cell(row, 1).value
    ncm = ws.cell(row, 10).value      # col J is NCM
    pct_ipi = ws.cell(row, 42).value  # col AP
    ipi = ws.cell(row, 43).value      # col AQ
    ipi_acre = ws.cell(row, 85).value # col CG
    print(f"{row} | {prod} | NCM={ncm} | PctIPI={pct_ipi} | IPI={ipi} | IpiAcre={ipi_acre}")
