import openpyxl

wb = openpyxl.load_workbook(r"C:\Users\MatheusSampaio\Documents\Pareto 2.0\Adaptações Agente\Nova Planilha de Container Novas 1 e 2.xlsx", data_only=False)
ws = wb["Runchen (2)"]

print("Rows 1 to 4:")
for r in range(1, 5):
    row_vals = [ws.cell(r, c).value for c in range(1, 40)]
    print(f"Row {r}: {row_vals}")
