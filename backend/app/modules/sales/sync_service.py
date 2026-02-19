import json
from typing import Optional

from sqlmodel import Session, select

from app.modules.sales.integrations.erp_repository import get_raw_sales_year
from app.modules.sales.models import Sale

BATCH_SIZE = 1000


class SyncService:
    @staticmethod
    def sync_historical_sales(session: Session, year: int, erp_session: Optional[Session] = None):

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
        
        # Polars-based repository doesn't need session
        raw_sales = get_raw_sales_year(year)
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
            existing = session.exec(
                select(Sale).where(Sale.erp_order_id == erp_id)
            ).first()

            # Serialize JSON
            items_json = json.dumps(sale_data["items"], default=str)

            # Calculate total items count (sum of quantities)
            items_count = sum(item.get("quantity", 0) for item in sale_data.get("items", []))

            if existing:
                # Update fields
                existing.total_value = sale_data["total_value"]
                existing.total_cost = sale_data.get("total_cost", 0.0)
                existing.status = sale_data["status"]
                existing.items = items_json
                existing.items_count = items_count
                existing.channel = sale_data["channel"]
                existing.uf = sale_data.get("uf")
                existing.city = sale_data.get("city")
                existing.gender = sale_data.get("gender")
                existing.freight_value = sale_data.get("freight_value", 0.0)
                session.add(existing)
            else:
                # Create new
                new_sale = Sale(
                    erp_order_id=sale_data["erp_order_id"],
                    issue_date=sale_data["issue_date"],
                    total_value=sale_data["total_value"],
                    total_cost=sale_data.get("total_cost", 0.0),
                    channel=sale_data["channel"],
                    status=sale_data["status"],
                    items=items_json,
                    items_count=items_count,
                    uf=sale_data.get("uf"),
                    city=sale_data.get("city"),
                    gender=sale_data.get("gender"),
                    freight_value=sale_data.get("freight_value", 0.0),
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
