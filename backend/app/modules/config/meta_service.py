import polars as pl
from app.core.database import read_erp_polars

def get_database_schema():
    """
    Fetch all user tables and columns from the ERP SQL Server.
    Returns a structured list of tables with their columns.
    """
    query = """
    SELECT 
        t.TABLE_NAME as table_name,
        c.COLUMN_NAME as column_name,
        c.DATA_TYPE as data_type,
        c.IS_NULLABLE as is_nullable
    FROM INFORMATION_SCHEMA.TABLES t
    JOIN INFORMATION_SCHEMA.COLUMNS c ON t.TABLE_NAME = c.TABLE_NAME
    WHERE t.TABLE_TYPE = 'BASE TABLE'
      AND t.TABLE_NAME NOT LIKE 'dtproperties'
      AND t.TABLE_NAME NOT LIKE 'sys%'
    ORDER BY t.TABLE_NAME, c.ORDINAL_POSITION
    """
    
    try:
        df = read_erp_polars(query)
        
        if df.is_empty():
            return []
            
        # Group by table using Polars
        # We can't easily return nested JSON directly from Polars to Pydantic without conversion
        # so we'll iterate.
        
        tables = []
        
        # Get unique tables
        unique_tables = df["table_name"].unique().sort()
        
        for table_name in unique_tables:
            # Filter columns for this table
            table_df = df.filter(pl.col("table_name") == table_name)
            
            columns = []
            for row in table_df.iter_rows(named=True):
                columns.append({
                    "name": row["column_name"],
                    "type": row["data_type"],
                    "nullable": row["is_nullable"] == "YES"
                })
                
            tables.append({
                "name": table_name,
                "columns": columns
            })
            
        return tables

    except Exception as e:
        print(f"Error fetching schema: {e}")
        return []
