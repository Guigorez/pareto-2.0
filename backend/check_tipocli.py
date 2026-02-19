from app.core.database import read_erp_polars

def main():
    print("Checking unique values of TipoCli in dbo.CLIENTES...")
    query = "SELECT DISTINCT TipoCli FROM dbo.CLIENTES WITH (NOLOCK)"
    try:
        df = read_erp_polars(query)
        print(df)
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    main()
