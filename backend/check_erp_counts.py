from app.core.database import read_erp_polars

def main():
    print("Checking row count of dbo.CLIENTES...")
    query = "SELECT COUNT(*) as total FROM dbo.CLIENTES WITH (NOLOCK)"
    try:
        df = read_erp_polars(query)
        print(df)
    except Exception as e:
        print(f"Error: {e}")

    print("\nChecking row count of dbo.PEDIDO_MATERIAIS_CLIENTE...")
    query = "SELECT COUNT(*) as total FROM dbo.PEDIDO_MATERIAIS_CLIENTE WITH (NOLOCK)"
    try:
        df = read_erp_polars(query)
        print(df)
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    main()
