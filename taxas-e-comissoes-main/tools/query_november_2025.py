import duckdb

import pandas as pd
from pathlib import Path

DUCKDB_PATH = Path("DADOS_VENDAS.duckdb")

def query_nov_2025():
    con = duckdb.connect(str(DUCKDB_PATH), read_only=True)
    
    query = """
        SELECT 
            empresa,
            MarketPlace,
            COUNT(*) as qtd_pedidos,
            SUM(faturamento) as faturamento,
            SUM(ABS(frete)) as frete,
            SUM(ABS(comissoes)) as comissoes,
            SUM(ABS(frete) + ABS(comissoes)) as custo_marketplace
        FROM vendas
        WHERE ano = 2025
          AND (mes = 'Novembro' OR mes = '11')
        GROUP BY empresa, MarketPlace
        ORDER BY empresa, MarketPlace
    """
    
    try:
        df = con.execute(query).df()
        
        print("\n=== RESUMO NOVEMBRO 2025 (AnimoShop / Novoon / Novoon na AnimoShop) ===\n")
        
        # Format for display
        pd.options.display.float_format = '{:,.2f}'.format
        print(df.to_string(index=False))
        
        print("\n" + "-"*60)
        total_costs = df['custo_marketplace'].sum()
        print(f"Total Geral de Custos (Frete + Comissão): R$ {total_costs:,.2f}")
        print("-"*60)

    except Exception as e:
        print(f"Erro na query: {e}")
    finally:
        con.close()

if __name__ == "__main__":
    query_nov_2025()
