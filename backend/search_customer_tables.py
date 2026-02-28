from app.core.database import read_erp_polars


def main():
    print("Searching for customer-related tables in ERP...")
    query = """
        SELECT TABLE_NAME 
        FROM INFORMATION_SCHEMA.TABLES 
        WHERE TABLE_NAME LIKE '%CLIENTE%' 
           OR TABLE_NAME LIKE '%PARTICIPANTE%'
           OR TABLE_NAME LIKE '%CONTATO%'
    """
    try:
        df = read_erp_polars(query)
        print("Candidate tables:")
        print(df)
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    main()
