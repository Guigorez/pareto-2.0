import duckdb
from pathlib import Path

DUCKDB_PATH = Path("DADOS_VENDAS.duckdb")

def recreate_vendas_view():
    print(f"Connecting to {DUCKDB_PATH}...")
    con = duckdb.connect(str(DUCKDB_PATH))
    
    # List all tables
    tables = con.execute("SHOW TABLES").fetchall()
    tables = [t[0] for t in tables]
    
    # Filter for finalized tables
    animoshop_tables = [t for t in tables if t.endswith('_finalizados_animoshop')]
    novoon_tables = [t for t in tables if t.endswith('_finalizados_novoon')]
    
    if not animoshop_tables and not novoon_tables:
        print("No finalized tables found. Run 'tools/run_full_update.py' first.")
        return

    queries = []
    
    for t in animoshop_tables:
        queries.append(f"SELECT *, 'AnimoShop' as empresa FROM {t}")
        
    for t in novoon_tables:
        queries.append(f"SELECT *, 'Novoon' as empresa FROM {t}")

    # Segregated Tables
    segregated_tables = [t for t in tables if t.endswith('_finalizados_novoon_animoshop')]
    for t in segregated_tables:
        queries.append(f"SELECT *, 'Novoon na AnimoShop' as empresa FROM {t}")
        
    # Construct UNION BY NAME query
    final_query = "\nUNION ALL BY NAME\n".join(queries)
    
    view_query = f"CREATE OR REPLACE VIEW vendas AS \n{final_query}"
    
    print("Executing View Creation...")
    con.execute(view_query)
    
    # Verify
    count = con.execute("SELECT COUNT(*) FROM vendas").fetchone()[0]
    print(f"✅ View 'vendas' created/updated with {count} rows.")
    
    # Check distinct companies
    companies = con.execute("SELECT DISTINCT empresa FROM vendas").fetchall()
    print(f"Companies found: {[c[0] for c in companies]}")
    
    con.close()

if __name__ == "__main__":
    recreate_vendas_view()
