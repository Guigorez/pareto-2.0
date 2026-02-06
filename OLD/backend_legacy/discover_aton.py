import pyodbc


def search_aton_databases():
    print("=== Pareto 2.0: Buscador de Base AtonERP ===")

    drivers = [d for d in pyodbc.drivers() if "SQL Server" in d]
    if not drivers:
        print("❌ Erro: Nenhum driver SQL Server encontrado.")
        return

    driver = drivers[0]
    # Tentativas de instâncias comuns na Pareto
    targets = ["localhost", ".\\SQLEXPRESS", "PARETO-SERVER", "127.0.0.1"]

    found_any = False

    for server in targets:
        print(f"\nVerificando servidor: {server}...")
        try:
            # Tenta Windows Authentication primeiro
            conn_str = (
                f"DRIVER={{{driver}}};SERVER={server};Trusted_Connection=yes;Timeout=2"
            )
            conn = pyodbc.connect(conn_str)
            cursor = conn.cursor()

            cursor.execute(
                "SELECT name FROM master.dbo.sysdatabases WHERE name NOT IN ('master', 'model', 'msdb', 'tempdb')"
            )
            dbs = [row[0] for row in cursor.fetchall()]

            if not dbs:
                print("  - Conectado, mas nenhum banco de dados encontrado.")
                continue

            print(f"  - Bancos encontrados ({len(dbs)}):")
            for db in dbs:
                # Verificar se parece ser uma base Aton (procurando tabelas típicas como 'usuarios' ou 'vendas' com prefixo aton se houver)
                print(f"    🔎 Analisando {db}...")
                try:
                    cursor.execute(f"USE [{db}]")
                    # Exemplo de tabela que deve existir no ERP
                    cursor.execute(
                        "SELECT TOP 1 * FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME LIKE '%Venda%'"
                    )
                    if cursor.fetchone():
                        print(
                            f"    ⭐ POSSÍVEL BASE ERP: {db} (Tabelas de Venda encontradas)"
                        )
                    else:
                        print(f"    - {db} (Base genérica)")
                except:
                    print(f"    - {db} (Sem permissão de acesso)")

            found_any = True
            conn.close()

        except Exception:
            # print(f"  - Falha na conexão: {str(e)[:50]}...")
            pass

    if not found_any:
        print("\n❌ Nenhuma instância SQL Server acessível via Windows Authentication.")
        print(
            "Sugestão: Verifique se o SQL Server está rodando ou se precisa de usuário/senha (sa)."
        )


if __name__ == "__main__":
    search_aton_databases()
