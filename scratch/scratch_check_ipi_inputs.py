import openpyxl

wb = openpyxl.load_workbook(r'Adaptações Agente\Nova Planilha de Container Novas 1 e 2.xlsx', data_only=False)
ws = wb['Runchen (2)']

print("Row | Product | % IPI | IPI | IPI ACRE")
print("-" * 50)
for row in [4, 5, 6, 7, 8, 9]:
    prod = ws.cell(row, 1).value
    pct_ipi = ws.cell(row, 42).value # col AP
    ipi = ws.cell(row, 43).value     # col AQ
    ipi_acre = ws.cell(row, 85).value # col CG
    print(f"{row} | {prod} | PctIPI={pct_ipi} | IPI={ipi} | IpiAcre={ipi_acre}")
