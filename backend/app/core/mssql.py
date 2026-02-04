import pyodbc
from app.core.config import settings

def get_mssql_connection():
    """
    Retorna uma conexão síncrona com o SQL Server usando pyodbc.
    Utilizado para consultas diretas ao AtonERP.
    """
    conn_str = (
        f"DRIVER={{{settings.DB_DRIVER}}};"
        f"SERVER={settings.DB_SERVER};"
        f"DATABASE={settings.DB_NAME};"
        f"UID={settings.DB_USER};"
        f"PWD={settings.DB_PASSWORD}"
    )
    
    # Se usuário for vazio, assume Trusted_Connection (Windows Auth)
    if not settings.DB_USER:
        conn_str = (
            f"DRIVER={{{settings.DB_DRIVER}}};"
            f"SERVER={settings.DB_SERVER};"
            f"DATABASE={settings.DB_NAME};"
            f"Trusted_Connection=yes;"
        )

    try:
        return pyodbc.connect(conn_str)
    except Exception as e:
        print(f"Erro ao conectar ao SQL Server: {e}")
        raise e

# Exemplo de uso para o Service do ERP
def fetch_aton_data(query: str, params: tuple = ()):
    with get_mssql_connection() as conn:
        cursor = conn.cursor()
        cursor.execute(query, params)
        columns = [column[0] for column in cursor.description]
        results = []
        for row in cursor.fetchall():
            results.append(dict(zip(columns, row)))
        return results
