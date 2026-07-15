import os
import pymssql
from dotenv import load_dotenv

load_dotenv('backend/.env')

try:
    conn = pymssql.connect(
        server=os.getenv('DB_SERVER'),
        user=os.getenv('DB_USER'),
        password=os.getenv('DB_PASSWORD'),
        database=os.getenv('DB_NAME')
    )

    cursor = conn.cursor()
    cursor.execute("""
        SELECT TOP 1 *
        FROM PEDIDO_MATERIAIS_CLIENTE 
    """)
    columns = [column[0] for column in cursor.description]
    print("Columns in PEDIDO_MATERIAIS_CLIENTE:")
    for col in columns:
        print(col)

except Exception as e:
    print(f"Error: {e}")
