import os
import sys
from urllib.parse import quote_plus

from dotenv import load_dotenv
from sqlalchemy import create_engine, text

# Forçar UTF-8 para evitar erros de charmap no Windows
if sys.stdout.encoding != "utf-8":
    import io

    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8")

load_dotenv()


def inspect_schema():
    server = os.getenv("DB_SERVER")
    user = os.getenv("DB_USER")
    password = os.getenv("DB_PASSWORD")
    db = os.getenv("DB_NAME")
    driver = os.getenv("DB_DRIVER")

    print(f"=== Auditoria de Tabelas e Views: {db} ===")

    connection_string = (
        f"DRIVER={{{driver}}};"
        f"SERVER={server};"
        f"DATABASE={db};"
        f"UID={user};"
        f"PWD={password};"
        "TrustServerCertificate=yes;"
    )

    url = f"mssql+pyodbc:///?odbc_connect={quote_plus(connection_string)}"

    try:
        engine = create_engine(url)
        keywords = [
            "VENDA",
            "FATURA",
            "PEDIDO",
            "ITEM",
            "PROD",
            "CLI",
            "ESTOQUE",
            "FINANC",
        ]

        with open("schema_report.txt", "w", encoding="utf-8") as f:
            f.write(f"=== Auditoria de Tabelas e Views: {db} ===\n")

            with engine.connect() as connection:
                f.write("\n--- 👁️ VIEWS Relacionadas (Keywords) ---\n")
                query_views = text(
                    "SELECT TABLE_SCHEMA, TABLE_NAME FROM INFORMATION_SCHEMA.VIEWS ORDER BY TABLE_NAME;"
                )
                views = connection.execute(query_views).fetchall()
                for v in views:
                    name = v[1].upper()
                    if any(k in name for k in keywords):
                        f.write(f"  [{v[0]}].[{v[1]}]\n")

                f.write("\n--- 📊 TABELAS Relacionadas (Keywords) ---\n")
                query_tables = text(
                    "SELECT TABLE_SCHEMA, TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_TYPE = 'BASE TABLE' ORDER BY TABLE_NAME;"
                )
                tables = connection.execute(query_tables).fetchall()
                for t in tables:
                    name = t[1].upper()
                    if any(k in name for k in keywords):
                        f.write(f"  [{t[0]}].[{t[1]}]\n")

                f.write(
                    f"\nResumo: Total de {len(views)} Views e {len(tables)} Tabelas no banco.\n"
                )

        print("✅ Relatório detalhado gerado em schema_report.txt")

    except Exception as e:
        print(f"\n❌ Erro ao inspecionar schema: {e}")

    except Exception as e:
        print(f"\n❌ Erro ao inspecionar schema: {e}")


if __name__ == "__main__":
    inspect_schema()
