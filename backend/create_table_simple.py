import pyodbc
from app.core.config import settings

def create_table_simple():
    conn_str = (
        f"DRIVER={{{settings.DB_DRIVER}}};"
        f"SERVER={settings.DB_SERVER};"
        f"DATABASE={settings.DB_NAME};"
        f"UID={settings.DB_USER};"
        f"PWD={settings.DB_PASSWORD};"
        "TrustServerCertificate=yes;"
    )
    print("Connecting via pyodbc...")
    try:
        conn = pyodbc.connect(conn_str, autocommit=True)
        cursor = conn.cursor()
        print("Dropping table if exists (blindly)...")
        try:
            cursor.execute("DROP TABLE dbo.sales")
        except:
            pass
            
        print("Creating table 'dbo.sales'...")
        sql = """
        CREATE TABLE dbo.sales (
            id INT IDENTITY(1,1) PRIMARY KEY,
            erp_order_id INT NOT NULL UNIQUE,
            issue_date DATE NOT NULL,
            total_value FLOAT NOT NULL,
            channel NVARCHAR(255) NOT NULL,
            status NVARCHAR(255) NOT NULL,
            items NVARCHAR(MAX) NOT NULL,
            sync_at DATE NULL
        );
        """
        cursor.execute(sql)
        print("Table created successfully!")
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    create_table_simple()
