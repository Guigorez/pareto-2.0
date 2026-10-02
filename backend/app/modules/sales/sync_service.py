import json
from typing import Optional

from sqlmodel import Session, select

from app.modules.sales.integrations.erp_repository import get_raw_sales_year
from app.modules.sales.models import Sale

BATCH_SIZE = 1000


class SyncService:
    @staticmethod
    async def sync_historical_sales(session: Session, year: int, erp_session: Optional[Session] = None):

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
        raw_sales = await get_raw_sales_year(year)
        total_sales = len(raw_sales)
        print(f"Fetched {total_sales} sales from ERP.")

        # 2. Process in Batches
        processed = 0

        # Create batches to avoid memory issues and N+1 queries
        for i in range(0, total_sales, BATCH_SIZE):
            batch = raw_sales[i:i + BATCH_SIZE]

            # 2.1 Fetch all existing IDs for the current batch at once
            batch_erp_ids = [sale_data["erp_order_id"] for sale_data in batch]
            existing_sales = session.exec(
                select(Sale).where(Sale.erp_order_id.in_(batch_erp_ids))
            ).all()

            # Create a dictionary for quick lookup
            existing_map = {sale.erp_order_id: sale for sale in existing_sales}

            for sale_data in batch:
                erp_id = sale_data["erp_order_id"]
                existing = existing_map.get(erp_id)

                # Serialize JSON
                items_json = json.dumps(sale_data["items"], default=str)

                # Calculate total items count (sum of quantities)
                items_count = sum(item.get("quantity", 0) for item in sale_data.get("items", []))

                if existing:
                    # Update fields
                    existing.issue_date = sale_data["issue_date"]
                    existing.order_hour = sale_data.get("order_hour")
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
                        order_hour=sale_data.get("order_hour"),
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

            # Commit the batch
            session.commit()
            print(f"Synced {processed}/{total_sales}...")
        print(f"--- SYNC COMPLETE: {processed} SALES ---")
