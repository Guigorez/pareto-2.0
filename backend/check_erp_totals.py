
import sys
import os
sys.path.append(os.getcwd())

from app.core.database import read_erp_polars

query = """
SELECT 
    YEAR(DATA) as yr, 
    count(*) as total 
FROM dbo.PEDIDO_MATERIAIS_CLIENTE 
WHERE YEAR(DATA) IN (2024, 2025) 
GROUP BY YEAR(DATA)
"""

try:
    df = read_erp_polars(query)
    for row in df.iter_rows(named=True):
        print(f"{row['yr']}: {row['total']}")
except Exception as e:
    print(f"Error: {e}")
