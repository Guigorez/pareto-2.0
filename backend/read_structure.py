import pandas as pd

file_path = "c:\\Users\\MatheusSampaio\\Documents\\Pareto 2.0\\planilha de mixers 2027 definitiva.xlsx"

xl = pd.ExcelFile(file_path)
df = pd.read_excel(xl, sheet_name='Premissas', header=None)

# Drop completely empty columns
df = df.dropna(axis=1, how='all')

print(df.head(40).to_string())
