from datetime import date
from app.core.database import erp_engine
from sqlmodel import Session
from sqlalchemy import text

def debug_sales_0202():
    target_date = date(2026, 2, 2)
    
    # Query details for 2026-02-02
    query = text("""
        SELECT
            p.PEDIDO as order_id,
            p.DATA as date,
            p.STATUS as status,
            COUNT(DISTINCT i.AUTOID) as items_lines,
            SUM(i.QUANT) as total_quantity,
            SUM(i.QUANT * i.VLR_UNIT) as total_value
        FROM dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
        JOIN dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE i WITH (NOLOCK) ON p.PEDIDO = i.PEDIDO
        WHERE CAST(p.DATA as DATE) = :target_date
          AND ISNULL(p.STATUS, '') NOT LIKE '%Cancel%'
        GROUP BY p.PEDIDO, p.DATA, p.STATUS
        ORDER BY p.DATA ASC
    """)
    
    print(f"=== Detailed Sales Analysis for {target_date} ===")
    
    with Session(erp_engine) as session:
        result = session.execute(query, {
            "target_date": target_date.strftime("%Y-%m-%d")
        })
        
        rows = list(result.mappings())
        
        total_qty = 0
        total_orders = 0
        cancelled_qty = 0
        
        print(f"{'Order ID':<10} | {'Time':<8} | {'Status':<15} | {'Qty':<5} | {'Value'}")
        print("-" * 60)
        
        for row in rows:
            status = row['status'] or 'NULL'
            time_str = row['date'].strftime("%H:%M")
            qty = row['total_quantity']
            
            is_cancelled = 'Cancel' in status
            
            print(f"{row['order_id']:<10} | {time_str:<8} | {status:<15} | {qty:<5} | R$ {row['total_value']:.2f}")
            
            if not is_cancelled:
                total_qty += qty
                total_orders += 1
            else:
                cancelled_qty += qty

        print("-" * 60)
        print(f"Total Active Orders: {total_orders}")
        print(f"Total Active Quantity: {total_qty}")
        print(f"Total Cancelled Quantity: {cancelled_qty}")
        print(f"Grand Total Quantity (Active + Cancelled): {total_qty + cancelled_qty}")

if __name__ == "__main__":
    debug_sales_0202()
