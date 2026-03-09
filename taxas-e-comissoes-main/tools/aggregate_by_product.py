"""
Agregação de dados do DuckDB por Produto (SKU)

Operação 1: Manter tabelas originais (por id/comprador) - NÃO MODIFICAR
Operação 2: Criar tabelas agregadas por produto (SKU + Mes + Ano)

As tabelas agregadas terão sufixo "_por_produto"
"""

import duckdb
from pathlib import Path

DUCKDB_PATH = Path("DADOS_VENDAS.duckdb")

MARKETPLACES = ['shopee', 'amazon', 'magalu', 'ml', 'olist', 'mm']

def log(msg):
    print(f"[LOG] {msg}")

def create_product_aggregation():
    log("=" * 60)
    log("AGREGAÇÃO POR PRODUTO - DuckDB")
    log("=" * 60)
    
    con = duckdb.connect(str(DUCKDB_PATH))
    
    # Colunas possíveis para busca
    candidate_cols = {
        'sku': ['sku', 'SKU', 'Cod. Referencia', 'Codigo SKU seller'],
        'qty': ['quantidade', 'contagem_pedidos', 'qtde', 'Quantidade', 'Qtd', 'quant', 'Quantidade de itens'],
        'fat': ['faturamento', 'Valor', 'Faturamento', 'Preco', 'valor_total'],
        'frete': ['frete', 'Frete', 'custo_envio'],
        'com': ['comissoes', 'comissao', 'Comissao', 'custo_comissao'],
        'lucro': ['lucro_bruto', 'lucro_liquido', 'Lucro', 'Resultado'],
        'prod': ['produto', 'Produto', 'nome_produto', 'descricao']
    }

    for mkt in MARKETPLACES:
        source_table = f"{mkt}_finalizados_animoshop"
        target_table = f"{mkt}_por_produto_animoshop"
        
        try:
            # Check if source table exists
            con.execute(f"SELECT 1 FROM {source_table} LIMIT 1")
            
            # Get columns
            db_cols = [c[0] for c in con.execute(f"DESCRIBE {source_table}").fetchall()]
            db_cols_lower = {c.lower(): c for c in db_cols}
            
            def find_col(candidates, default=None):
                for c in candidates:
                    if c.lower() in db_cols_lower:
                        return db_cols_lower[c.lower()]
                    # Check exact match if no lower match (unlikely with above logic but safe)
                    if c in db_cols: 
                        return c
                return default

            c_sku = find_col(candidate_cols['sku'])
            c_qty = find_col(candidate_cols['qty'])
            c_fat = find_col(candidate_cols['fat'])
            c_frete = find_col(candidate_cols['frete'])
            c_com = find_col(candidate_cols['com'])
            c_lucro = find_col(candidate_cols['lucro'])
            c_prod = find_col(candidate_cols['prod'])
            
            if not c_sku:
                log(f"  → {mkt}: Erro - Coluna SKU não encontrada")
                continue
                
            # Drop target if exists
            con.execute(f"DROP TABLE IF EXISTS {target_table}")
            
            # Create query parts
            qty_expr = f"SUM(CAST(\"{c_qty}\" AS DOUBLE))" if c_qty else "0"
            fat_expr = f"SUM(CAST(\"{c_fat}\" AS DOUBLE))" if c_fat else "0"
            frete_expr = f"SUM(CAST(\"{c_frete}\" AS DOUBLE))" if c_frete else "0"
            com_expr = f"SUM(CAST(\"{c_com}\" AS DOUBLE))" if c_com else "0"
            lucro_expr = f"SUM(CAST(\"{c_lucro}\" AS DOUBLE))" if c_lucro else "0"
            prod_expr = f"MAX(CAST(\"{c_prod}\" AS VARCHAR))" if c_prod else "NULL"
            
            log(f"Criando {target_table} (Cols: {c_sku}, {c_qty}, {c_fat})...")
            
            query = f"""
                CREATE TABLE {target_table} AS
                SELECT 
                    UPPER(TRIM(CAST("{c_sku}" AS VARCHAR))) as sku,
                    mes,
                    ano,
                    COUNT(*) as qtd_transacoes,
                    {qty_expr} as quantidade_total,
                    {fat_expr} as faturamento,
                    {frete_expr} as frete,
                    {com_expr} as comissoes,
                    {lucro_expr} as lucro_bruto,
                    {prod_expr} as produto_nome
                FROM {source_table}
                GROUP BY 
                    UPPER(TRIM(CAST("{c_sku}" AS VARCHAR))),
                    mes,
                    ano
            """
            con.execute(query)
            
            # Count rows
            count = con.execute(f"SELECT COUNT(*) FROM {target_table}").fetchone()[0]
            log(f"  → {target_table}: {count} SKU-mês combinações")
            
        except Exception as e:
            log(f"  → {mkt}: Erro - {e}")
    
    # Verify totals by Month/Year
    log("\n" + "=" * 60)
    log("VERIFICAÇÃO GERAL DE TOTAIS (Todas as Datas)")
    log("=" * 60)
    
    # Extract distinct month/year combinations from all tables
    queries = []
    for mkt in MARKETPLACES:
        target_table = f"{mkt}_por_produto_animoshop"
        try:
            con.execute(f"SELECT 1 FROM {target_table} LIMIT 1")
            queries.append(f"SELECT DISTINCT mes, ano FROM {target_table}")
        except:
            pass
            
    if not queries:
        print("Nenhuma tabela encontrada.")
        return

    full_union = " UNION ".join(queries)
    periods = con.execute(f"SELECT DISTINCT mes, ano FROM ({full_union}) t ORDER BY ano DESC, mes DESC").fetchall()
    
    for month, year in periods:
        print(f"\n>>> PERÍODO: {month}/{year}")
        print("-" * 80)
        
        total_frete = 0
        total_comissao = 0
        total_faturamento = 0
        
        for mkt in MARKETPLACES:
            target_table = f"{mkt}_por_produto_animoshop"
            try:
                # Check table existence first to avoid errors
                try: 
                    con.execute(f"SELECT 1 FROM {target_table} LIMIT 1")
                except:
                    continue

                result = con.execute(f"""
                    SELECT 
                        SUM(frete) as frete,
                        SUM(comissoes) as comissao,
                        SUM(faturamento) as faturamento,
                        COUNT(DISTINCT sku) as skus
                    FROM {target_table}
                    WHERE mes = '{month}' AND ano = {year}
                """).fetchone()
                
                frete = result[0] or 0
                comissao = result[1] or 0
                faturamento = result[2] or 0
                skus = result[3] or 0
                
                print(f"{mkt.upper():10}: SKUs={skus:3d} | Frete={frete:10.2f} | Comissão={comissao:10.2f} | Faturamento={faturamento:12.2f}")
                
                total_frete += frete
                total_comissao += comissao
                total_faturamento += faturamento
                
            except Exception as e:
                pass
        
        print("-" * 80)
        print(f"{'TOTAL':10}: {'':4} | Frete={total_frete:10.2f} | Comissão={total_comissao:10.2f} | Faturamento={total_faturamento:12.2f}")
    
    con.close()
    log("\n✅ Agregação concluída!")

if __name__ == "__main__":
    create_product_aggregation()
