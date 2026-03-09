import duckdb
from pathlib import Path

DUCKDB_PATH = Path("DADOS_VENDAS.duckdb")

def verify():
    con = duckdb.connect(str(DUCKDB_PATH), read_only=True)
    
    print(">>> Verificando View 'vendas'...")
    try:
        res = con.execute("""
            SELECT empresa, MarketPlace, COUNT(*) as qtd, SUM(faturamento) as faturamento_total
            FROM vendas
            GROUP BY empresa, MarketPlace
            ORDER BY empresa, MarketPlace
        """).fetchall()
        
        print(f"{'Empresa':<15} | {'Canal':<15} | {'Qtd':>8} | {'Faturamento':>15}")
        print("-" * 60)
        for row in res:
            empresa, canal, qtd, fat = row
            fat_fmt = f"{fat:,.2f}" if fat else "0.00"
            print(f"{empresa:<15} | {canal:<15} | {qtd:>8} | {fat_fmt:>15}")
            
    except Exception as e:
        print(f"Erro ao consultar: {e}")
        
    con.close()

if __name__ == "__main__":
    verify()
