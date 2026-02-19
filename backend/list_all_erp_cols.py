from app.core.database import read_erp_polars

def main():
    print("Listing ALL columns of PEDIDO_MATERIAIS_CLIENTE...")
    query = """
        SELECT COLUMN_NAME 
        FROM INFORMATION_SCHEMA.COLUMNS 
        WHERE TABLE_NAME = 'PEDIDO_MATERIAIS_CLIENTE'
        ORDER BY COLUMN_NAME
    """
    try:
        df = read_erp_polars(query)
        for col in df["COLUMN_NAME"].to_list():
            print(col)
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    main()
