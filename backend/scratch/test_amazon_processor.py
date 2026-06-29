import asyncio
import os
import sys
sys.path.append(os.getcwd())
from app.modules.finance.marketplace.processors.amazon import AmazonProcessor

def main():
    processor = AmazonProcessor()
    file_path = r"c:\Users\clara\OneDrive\Documentos\pareto\2026.05 - Novoon - Relatório de Vendas - Amazon.xlsx"
    with open(file_path, "rb") as f:
        file_bytes = f.read()
    
    df = processor._read_bytes(file_bytes, "2026.05 - Novoon - Relatório de Vendas - Amazon.xlsx")
    if df is not None:
        print("Success! DataFrame loaded.")
        print(f"Shape: {df.shape}")
        print("Columns:", df.columns.tolist()[:10])
    else:
        print("Failed to read dataframe!")

if __name__ == "__main__":
    main()
