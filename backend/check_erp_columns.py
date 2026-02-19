from app.core.database import read_erp_polars

def main():
    print("Checking PEDIDO_MATERIAIS_CLIENTE columns...")
    query = "SELECT TOP 1 * FROM dbo.PEDIDO_MATERIAIS_CLIENTE WITH (NOLOCK)"
    try:
        df = read_erp_polars(query)
        print("Columns found:")
        print(df.columns)
    except Exception as e:
        print(f"Error: {e}")

    print("\nChecking PEDIDO_MATERIAIS_ITENS_CLIENTE columns...")
    query = "SELECT TOP 1 * FROM dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE WITH (NOLOCK)"
    try:
        df = read_erp_polars(query)
        print("Columns found:")
        print(df.columns)
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    main()
