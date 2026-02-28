from app.core.database import read_erp_polars


def main():
    print("Searching for freight columns in PEDIDO_MATERIAIS_CLIENTE...")
    query = """
        SELECT COLUMN_NAME 
        FROM INFORMATION_SCHEMA.COLUMNS 
        WHERE TABLE_NAME = 'PEDIDO_MATERIAIS_CLIENTE' 
          AND COLUMN_NAME LIKE '%FRETE%'
    """
    try:
        df = read_erp_polars(query)
        print("Columns matching '%FRETE%':")
        print(df)
    except Exception as e:
        print(f"Error: {e}")

    print("\nListing first 50 columns of PEDIDO_MATERIAIS_CLIENTE...")
    query = "SELECT TOP 1 * FROM dbo.PEDIDO_MATERIAIS_CLIENTE WITH (NOLOCK)"
    try:
        df = read_erp_polars(query)
        print(df.columns[:50])
        print(df.columns[50:100])
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    main()
