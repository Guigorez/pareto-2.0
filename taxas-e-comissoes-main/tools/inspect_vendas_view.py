import duckdb
from pathlib import Path

DUCKDB_PATH = Path("DADOS_VENDAS.duckdb")

try:
    con = duckdb.connect(str(DUCKDB_PATH), read_only=True)
    result = con.execute("SELECT sql FROM sqlite_master WHERE name='vendas'").fetchone()
    if result:
        print(result[0])
    else:
        print("View 'vendas' not found.")
except Exception as e:
    print(f"Error: {e}")
