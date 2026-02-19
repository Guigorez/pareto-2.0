from app.core.database import read_erp_polars

def main():
    print("Investigating join IDs in ERP...")
    
    # 1. Check COD_CLIENTE in PEDIDO_MATERIAIS_CLIENTE
    query = "SELECT TOP 10 PEDIDO, COD_CLIENTE FROM dbo.PEDIDO_MATERIAIS_CLIENTE"
    df_sales = read_erp_polars(query)
    print("\nSales table samples (COD_CLIENTE):")
    print(df_sales)
    
    # 2. Check CodCli in CLIENTES
    query = "SELECT TOP 10 CodCli, Razao FROM dbo.CLIENTES"
    df_clients = read_erp_polars(query)
    print("\nClients table samples (CodCli):")
    print(df_clients)
    
    # 3. Try manual join for one of the IDs found
    if not df_sales.is_empty():
        sample_id = df_sales["COD_CLIENTE"][0]
        print(f"\nTrying manual join for sample_id: {sample_id}")
        query = f"""
            SELECT p.PEDIDO, c.CodCli, c.UF 
            FROM dbo.PEDIDO_MATERIAIS_CLIENTE p 
            JOIN dbo.CLIENTES c ON p.COD_CLIENTE = c.CodCli 
            WHERE p.COD_CLIENTE = '{sample_id}'
        """
        try:
            df_join = read_erp_polars(query)
            print("Join result:")
            print(df_join)
        except Exception as e:
            print(f"Join error: {e}")

if __name__ == "__main__":
    main()
