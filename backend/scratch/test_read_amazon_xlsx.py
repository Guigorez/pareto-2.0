import pandas as pd
import sys
import os

def test():
    file_path = r"c:\Users\clara\OneDrive\Documentos\pareto\2026.05 - Novoon - Relatório de Vendas - Amazon.xlsx"
    print(f"Checking file: {file_path}")
    print(f"Exists: {os.path.exists(file_path)}")
    if not os.path.exists(file_path):
        return
        
    try:
        # Tenta ler como Excel diretamente
        df = pd.read_excel(file_path, sheet_name=0)
        print("Successfully read as Excel!")
        print(f"Shape: {df.shape}")
        print("Columns:")
        print(df.columns.tolist()[:10])
        print("First 3 rows:")
        print(df.head(3))
    except Exception as e:
        print(f"Failed to read as Excel: {e}")

if __name__ == "__main__":
    test()
