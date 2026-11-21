import polars as pl
from app.core.database import read_erp_polars

# Static mapping of tables to modules
TABLE_MODULE_MAP = {
    "PEDIDO_MATERIAIS_CLIENTE": ["Vendas", "Sync"],
    "PEDIDO_MATERIAIS_ITENS_CLIENTE": ["Vendas", "Sync"],
    "ECOM_ORIGEM": ["Vendas"],
    "ESTOQUE_MATERIAIS": ["Estoque", "Vendas", "Sync"],
    "MATERIAIS": ["Estoque", "Sync"],
    "PEDIDO_MATERIAIS_STATUS": ["Vendas"],
    "REPRESENTANTE": ["Vendas"],
    "CLIENTES": ["Vendas", "CRM"],
    "FORNECEDORES": ["Compras"],
}

def get_database_schema():
    """
    Fetch comprehensive ERP Database Schema.
    Includes: Tables, Columns, PKs, FKs, Row Counts, Module Mapping.
    """
    
    # 1. Fetch Columns (Base Schema)
    query_columns = """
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

    # 2. Fetch Primary Keys
    query_pks = """
    SELECT
        t.name AS table_name,
        c.name AS column_name
    FROM sys.indexes i
    JOIN sys.index_columns ic ON i.object_id = ic.object_id AND i.index_id = ic.index_id
    JOIN sys.tables t ON i.object_id = t.object_id
    JOIN sys.columns c ON ic.object_id = c.object_id AND ic.column_id = c.column_id
    WHERE i.is_primary_key = 1
    """

    # 3. Fetch Foreign Keys
    query_fks = """
    SELECT
        tp.name AS table_name,
        cp.name AS column_name,
        tr.name AS referenced_table,
        cr.name AS referenced_column
    FROM sys.foreign_keys fk
    JOIN sys.foreign_key_columns fkc ON fk.object_id = fkc.constraint_object_id
    JOIN sys.tables tp ON fkc.parent_object_id = tp.object_id
    JOIN sys.columns cp ON fkc.parent_object_id = cp.object_id AND fkc.parent_column_id = cp.column_id
    JOIN sys.tables tr ON fkc.referenced_object_id = tr.object_id
    JOIN sys.columns cr ON fkc.referenced_object_id = cr.object_id AND fkc.referenced_column_id = cr.column_id
    """

    # 4. Fetch Row Counts (Fast Approx)
    query_stats = """
    SELECT
        t.NAME AS table_name,
        p.rows AS row_count
    FROM sys.tables t
    INNER JOIN sys.partitions p ON t.object_id = p.OBJECT_ID
    WHERE p.index_id < 2
    """
    
    # 5. Fetch Connection Info
    query_conn = "SELECT @@SERVERNAME as server, DB_NAME() as database_name, SYSTEM_USER as system_user"

    try:
        # Execute queries (Polars handles connection pooling via ConnectorX)
        df_cols = read_erp_polars(query_columns)
        
        # Guard clause: if no connection or empty DB
        if df_cols.is_empty():
            return {"tables": [], "relationships": [], "connection": {}}

        try:
            df_pks = read_erp_polars(query_pks)
        except Exception:
            df_pks = pl.DataFrame({"table_name": [], "column_name": []})
            
        try:
            df_fks = read_erp_polars(query_fks)
        except Exception:
            df_fks = pl.DataFrame({"table_name": [], "column_name": [], "referenced_table": [], "referenced_column": []})
            
        try:
            df_stats = read_erp_polars(query_stats)
        except Exception:
            df_stats = pl.DataFrame({"table_name": [], "row_count": []})

        try:
            df_conn = read_erp_polars(query_conn)
            conn_info = {
                "server": df_conn["server"][0] if not df_conn.is_empty() else "Unknown",
                "database": df_conn["database_name"][0] if not df_conn.is_empty() else "Unknown",
                "user": df_conn["system_user"][0] if not df_conn.is_empty() else "Unknown"
            }
        except Exception:
            conn_info = {"server": "Unknown", "database": "Unknown", "user": "Unknown"}

        # Process Results
        tables = []
        relationships = []
        
        # Unique tables from columns query
        unique_tables = df_cols["table_name"].unique().sort()
        
        for table_name in unique_tables:
            # Filter parts
            table_cols = df_cols.filter(pl.col("table_name") == table_name)
            table_pk_rows = df_pks.filter(pl.col("table_name") == table_name)
            table_stat_rows = df_stats.filter(pl.col("table_name") == table_name)
            
            # Module Mapping
            modules = TABLE_MODULE_MAP.get(table_name, [])
            
            # Row Count
            row_count = 0
            if not table_stat_rows.is_empty():
                row_count = table_stat_rows["row_count"][0]
            
            # PK Set for quick lookup
            pk_cols = set(table_pk_rows["column_name"].to_list())
            
            columns = []
            for row in table_cols.iter_rows(named=True):
                col_name = row["column_name"]
                is_pk = col_name in pk_cols
                
                # Check directly in FK dataframe for this column
                # (Optimization: could filter df_fks once per table, but this is fine for meta)
                fk_row = df_fks.filter(
                    (pl.col("table_name") == table_name) & 
                    (pl.col("column_name") == col_name)
                )
                
                is_fk = not fk_row.is_empty()
                
                columns.append({
                    "name": col_name,
                    "type": row["data_type"],
                    "nullable": row["is_nullable"] == "YES",
                    "isPrimaryKey": is_pk,
                    "isForeignKey": is_fk
                })

                # If FK, add to relationships list
                if is_fk:
                    for fk in fk_row.iter_rows(named=True):
                        relationships.append({
                            "fromTable": table_name,
                            "fromColumn": col_name,
                            "toTable": fk["referenced_table"],
                            "toColumn": fk["referenced_column"]
                        })

            tables.append({
                "name": table_name,
                "columns": columns,
                "rowCount": row_count,
                "modules": modules
            })
            
        return {
            "tables": tables,
            "relationships": relationships,
            "connection": conn_info
        }

    except Exception as e:
        import structlog
        structlog.get_logger("config.meta_service").warning(
            "meta_service.fetch_schema_failed", error=str(e)
        )
        return {"tables": [], "relationships": [], "connection": {}, "error": str(e)}
