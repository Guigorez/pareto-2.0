from app.core.database import read_erp_polars

def main():
    print("Listing all candidate tables...")
    query = """
        SELECT TABLE_NAME 
        FROM INFORMATION_SCHEMA.TABLES 
        WHERE TABLE_NAME LIKE '%CLIENTE%' 
           OR TABLE_NAME LIKE '%PARTICIPANTE%'
    """
    try:
        df = read_erp_polars(query)
        for name in df["TABLE_NAME"].to_list():
            print(name)
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    main()
