from app.core.database import read_erp_polars

def main():
    print("Checking dbo.GESTOR_CLIENTE...")
    query = "SELECT COUNT(*) as total FROM dbo.GESTOR_CLIENTE WITH (NOLOCK)"
    try:
        df = read_erp_polars(query)
        print(f"Total rows in GESTOR_CLIENTE: {df['total'][0]}")
    except Exception as e:
        print(f"Error: {e}")

    query = "SELECT TOP 1 * FROM dbo.GESTOR_CLIENTE WITH (NOLOCK)"
    try:
        df = read_erp_polars(query)
        print("Columns in GESTOR_CLIENTE:")
        print(df.columns)
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    main()
