import json
from sqlmodel import Session, select
from typing import List
from app.modules.sales.models import Sale
from app.modules.sales.integrations.erp_repository import get_raw_sales_year

BATCH_SIZE = 1000

class SyncService:
    @staticmethod
    def sync_historical_sales(session: Session, year: int, erp_session: Session = None):
        """
        Sincroniza vendas de um ano específico do ERP legado para o banco local.
        Processa em memória, mas salva em lotes para evitar sobrecarga.
        
        Args:
            session: Sessão do banco LOCAL (Postgres/SQLite) para escrita.
            erp_session: Sessão do banco ERP (SQL Server) para leitura. Se None, usa a mesma (teste).
        """
        print(f"--- STARTING SYNC FOR {year} ---")
        
        # 1. Fetch All (Repository already aggregates)
        # Note: If memory becomes an issue, repository should yield chunks.
        # For now, fetching one year is acceptable (~50k orders).
        # Use a sessão do ERP se fornecida, senão tenta usar a local (vai falhar em prod se não for a mesma)
        read_session = erp_session if erp_session else session
        raw_sales = get_raw_sales_year(read_session, year)
        total_sales = len(raw_sales)
        print(f"Fetched {total_sales} sales from ERP.")
        
        # 2. Process in Batches
        processed = 0
        
        # We can't really do "batch insert" easily with upsert logic in pure SQLModel without specific dialect support.
        # A simple approach for stability: Loop and Merge.
        # Ideally: Check existance of batch IDs, then insert new / update existing.
        
        for sale_data in raw_sales:
            # Check if exists
            erp_id = sale_data["erp_order_id"]
            existing = session.exec(select(Sale).where(Sale.erp_order_id == erp_id)).first()
            
            # Serialize JSON
            items_json = json.dumps(sale_data["items"], default=str)
            
            if existing:
                # Update fields
                existing.total_value = sale_data["total_value"]
                existing.status = sale_data["status"]
                existing.items = items_json
                existing.channel = sale_data["channel"]
                session.add(existing)
            else:
                # Create new
                new_sale = Sale(
                    erp_order_id=sale_data["erp_order_id"],
                    issue_date=sale_data["issue_date"],
                    total_value=sale_data["total_value"],
                    channel=sale_data["channel"],
                    status=sale_data["status"],
                    items=items_json
                )
                session.add(new_sale)
            
            processed += 1
            
            # Commit every BATCH_SIZE
            if processed % BATCH_SIZE == 0:
                session.commit()
                print(f"Synced {processed}/{total_sales}...")
                
        # Final Commit
        session.commit()
        print(f"--- SYNC COMPLETE: {processed} SALES ---")
