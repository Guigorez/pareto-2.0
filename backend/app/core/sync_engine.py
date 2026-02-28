"""
Async Sync Service - ERP to Local Cache
========================================

High-performance sync service using Polars for bulk data transfer.
Syncs ERP data to local SQLite/PostgreSQL cache.

Modes:
- Delta: Last 24 hours only (fast)
- Full: Complete day synchronization
"""

import json
import asyncio
from datetime import timezone, date, datetime, timedelta
from typing import Literal

import polars as pl
import structlog
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_async_session, read_erp_polars
from app.modules.sales.models import DailySummary, Sale
from app.modules.inventory.models import Inventory, InventoryHistory
from app.modules.inventory.cost_overrides import get_cost_for_sku

# Structured logger for sync operations
log = structlog.get_logger("sync")


async def sync_sales_from_erp(
    sync_type: Literal["delta", "full"] = "delta",
    target_date: date = None
):
    """
    Main sync function called by scheduler.
    
    Args:
        sync_type: "delta" for last 24h, "full" for complete day
        target_date: Specific date to sync (default: today)
    """
    start_time = datetime.now()
    target = target_date or date.today()
    
    log.info("sync_started", sync_type=sync_type, target_date=str(target))
    
    # Get async session
    async for db in get_async_session():
        try:
            if sync_type == "delta":
                # Last 7 days (increased to prevent gaps from weekends/holidays)
                start_date = target - timedelta(days=7)
                # Fix: Extend end_date to tomorrow to ensure we cover all of "today" 
                # regardless of timezones or "BETWEEN" boundary behaviors
                end_date = target + timedelta(days=1)
            else:
                # Full day (for nightly sync)
                start_date = target
                end_date = target
            
            # 1. Fetch from ERP via Polars (offloaded to thread to avoid blocking)
            sales_df = await asyncio.to_thread(_fetch_sales_polars, start_date, end_date)
            
            if sales_df.is_empty():
                log.info("sync_no_data", start_date=str(start_date), end_date=str(end_date))
                return
            
            # 2. Bulk upsert to local DB
            upserted = await _bulk_upsert_sales(db, sales_df)
            
            # 3. Update daily aggregates
            await _update_daily_summary(db, start_date, end_date)
            
            # 4. Commit
            await db.commit()
            
            elapsed = (datetime.now() - start_time).total_seconds()
            log.info("sync_complete", upserted=upserted, elapsed_seconds=round(elapsed, 1))
            
        except Exception as e:
            await db.rollback()
            log.error("sync_error", error=str(e))
            raise
        # Exit after first iteration (async generator pattern)
        break


async def sync_inventory_from_erp():
    """
    Sync current inventory state from ERP.
    """
    start_time = datetime.now()
    log.info("inventory_sync_started")
    
    async for db in get_async_session():
        try:
            # 1. Fetch from ERP (offloaded to thread)
            df = await asyncio.to_thread(_fetch_inventory_polars)
            
            if df.is_empty():
                log.info("inventory_sync_no_data")
                return

            # 2. Bulk Upsert Current Inventory
            upserted = await _bulk_upsert_inventory(db, df)
            
            # 3. Create History Snapshot
            await _create_inventory_snapshot(db, df)
            
            await db.commit()
            
            elapsed = (datetime.now() - start_time).total_seconds()
            log.info("inventory_sync_complete", upserted=upserted, elapsed_seconds=round(elapsed, 1))
            
        except Exception as e:
            await db.rollback()
            log.error("inventory_sync_error", error=str(e))
            raise
        # Exit after first iteration
        break


def _fetch_inventory_polars() -> pl.DataFrame:
    """Fetch current inventory from ERP."""
    query = """
        SELECT
            e.MATERIAL_ID as material_id,
            MAX(m.DESCRICAO) as product_name,
            MAX(m.COD_INTERNO) as sku,
            MAX(m.COD_BARRAS) as barcode,
            SUM(e.ESTOQUE) as quantity,
            SUM(e.RESERVA) as reserved,
            MAX(e.VLR_CUSTO) as cost_price
        FROM dbo.ESTOQUE_MATERIAIS e WITH (NOLOCK)
        LEFT JOIN dbo.MATERIAIS m WITH (NOLOCK) ON e.MATERIAL_ID = m.CODID
        WHERE e.ESTOQUE > 0
        GROUP BY e.MATERIAL_ID
    """
    return read_erp_polars(query)


async def _bulk_upsert_inventory(db: AsyncSession, df: pl.DataFrame) -> int:
    """Upsert inventory data."""
    if df.is_empty():
        return 0
        
    records = df.to_dicts()
    count = 0
    now = datetime.now(timezone.utc)
    
    for record in records:
        await db.execute(
            text("""
                INSERT INTO inventory (material_id, product_name, sku, barcode, quantity, reserved, cost_price, synced_at)
                VALUES (:material_id, :product_name, :sku, :barcode, :quantity, :reserved, :cost_price, :synced_at)
                ON CONFLICT (material_id) DO UPDATE SET
                    product_name = :product_name,
                    sku = :sku,
                    barcode = :barcode,
                    quantity = :quantity,
                    reserved = :reserved,
                    cost_price = :cost_price,
                    synced_at = :synced_at
            """),
            {
                "material_id": record["material_id"],
                "product_name": record["product_name"] or "Sem Descrição",
                "sku": record["sku"],
                "barcode": record["barcode"],
                "quantity": float(record["quantity"] or 0),
                "reserved": float(record["reserved"] or 0),
                "cost_price": get_cost_for_sku(record["sku"], float(record["cost_price"] or 0)),
                "synced_at": now
            }
        )
        count += 1
        
    return count


async def _create_inventory_snapshot(db: AsyncSession, df: pl.DataFrame):
    """Create daily history snapshot."""
    today = date.today()
    
    total_qty = df["quantity"].sum()
    # Calculate approximate total cost value (qty * cost)
    # Handle nulls carefully in polars
    total_val = (df["quantity"] * df["cost_price"]).sum()
    items_count = len(df)
    
    await db.execute(
        text("""
            INSERT INTO inventory_history (snapshot_date, total_quantity, total_value_cost, total_items_count, synced_at)
            VALUES (:snapshot_date, :total_quantity, :total_value_cost, :total_items_count, :synced_at)
            ON CONFLICT (snapshot_date) DO UPDATE SET
                total_quantity = :total_quantity,
                total_value_cost = :total_value_cost,
                total_items_count = :total_items_count,
                synced_at = :synced_at
        """),
        {
            "snapshot_date": today,
            "total_quantity": float(total_qty or 0),
            "total_value_cost": float(total_val or 0),
            "total_items_count": int(items_count),
            "synced_at": datetime.now(timezone.utc)
        }
    )


def _fetch_sales_polars(start_date: date, end_date: date) -> pl.DataFrame:
    """
    Fetch sales from ERP using Polars (blazing fast).
    
    Note: start_date and end_date are Python date objects,
    so they're safely formatted as YYYY-MM-DD strings.
    """
    # Format dates safely (Python date objects are always YYYY-MM-DD)
    start_str = start_date.isoformat()
    end_str = end_date.isoformat()
    
    query = f"""
    WITH CostBase AS (
        SELECT MATERIAL_ID, MAX(VLR_CUSTO) as VLR_CUSTO
        FROM dbo.ESTOQUE_MATERIAIS WITH (NOLOCK)
        GROUP BY MATERIAL_ID
    )
    SELECT
        p.PEDIDO as erp_order_id,
        CAST(p.DATA as DATE) as issue_date,
        COALESCE(e.ORIGEM_NOME, 'Loja Física') as channel,
        ISNULL(p.STATUS, 'Indefinido') as status,
        totals.total_value,
        totals.items_count,
        totals.total_cost,
        -- Buyer Profile Fields
        c.UF as uf,
        c.CIDADE as city,
        c.GENERO as gender,
        COALESCE(p.VLRFRETE, 0) as freight_value,
        (
            SELECT 
                i.CODID as code,
                m.DESCRICAO as name,
                i.QUANT as quantity,
                i.VLR_UNIT as price,
                ISNULL(c.VLR_CUSTO, 0) as cost
            FROM dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE i WITH (NOLOCK)
            LEFT JOIN dbo.MATERIAIS m WITH (NOLOCK) ON i.CODID = m.CODID
            LEFT JOIN CostBase c ON i.CODID = c.MATERIAL_ID
            WHERE i.PEDIDO = p.PEDIDO
            FOR JSON PATH
        ) as items
    FROM dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
    LEFT JOIN dbo.ECOM_ORIGEM e WITH (NOLOCK) ON p.ORIGEM = e.ORIGEM_ID
    LEFT JOIN dbo.GESTOR_CLIENTE c WITH (NOLOCK) ON p.COD_CLIENTE = c.COD_CLIENTE
    OUTER APPLY (
        SELECT 
            SUM(i2.QUANT * i2.VLR_UNIT) as total_value,
            SUM(i2.QUANT) as items_count,
            SUM(i2.QUANT * ISNULL(c2.VLR_CUSTO, 0)) as total_cost
        FROM dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE i2 WITH (NOLOCK)
        LEFT JOIN CostBase c2 ON i2.CODID = c2.MATERIAL_ID
        WHERE i2.PEDIDO = p.PEDIDO
    ) totals
    WHERE CAST(p.DATA as DATE) BETWEEN '{start_str}' AND '{end_str}'
      AND ISNULL(p.STATUS, '') NOT LIKE '%Cancel%'
    """
    return read_erp_polars(query)


async def _bulk_upsert_sales(db: AsyncSession, df: pl.DataFrame) -> int:
    """
    Bulk upsert sales from Polars DataFrame to SQLite/Postgres.
    Uses raw SQL for performance.
    """
    if df.is_empty():
        return 0
    
    # Convert to list of dicts
    records = df.to_dicts()
    count = 0
    
    for record in records:
        # Process items to apply cost overrides and recalculate total_cost
        items_raw = record["items"]
        total_cost = 0.0
        processed_items = []
        
        try:
            items_list = json.loads(items_raw) if isinstance(items_raw, str) else items_raw
            if items_list:
                for item in items_list:
                    sku = item.get("code")
                    qty = float(item.get("quantity") or 0)
                    # Apply override
                    actual_cost = get_cost_for_sku(sku, float(item.get("cost") or 0))
                    item["cost"] = actual_cost
                    total_cost += (actual_cost * qty)
                    processed_items.append(item)
                
                items_json = json.dumps(processed_items)
            else:
                items_json = "[]"
                total_cost = float(record["total_cost"] or 0)
        except Exception as e:
            log.warning("sales_sync_item_process_error", error=str(e), order_id=record["erp_order_id"])
            items_json = items_raw if isinstance(items_raw, str) else "[]"
            total_cost = float(record["total_cost"] or 0)

        # Use SQLite/Postgres compatible upsert
        # SQLite: INSERT OR REPLACE
        # Postgres: ON CONFLICT DO UPDATE
        await db.execute(
            text("""
                INSERT INTO sales (erp_order_id, issue_date, channel, status, total_value, total_cost, items_count, items, uf, city, gender, freight_value, synced_at)
                VALUES (:erp_order_id, :issue_date, :channel, :status, :total_value, :total_cost, :items_count, :items, :uf, :city, :gender, :freight_value, :synced_at)
                ON CONFLICT (erp_order_id) DO UPDATE SET
                    total_value = :total_value,
                    total_cost = :total_cost,
                    status = :status,
                    channel = :channel,
                    items_count = :items_count,
                    items = :items,
                    uf = :uf,
                    city = :city,
                    gender = :gender,
                    freight_value = :freight_value,
                    synced_at = :synced_at
            """),
            {
                "erp_order_id": record["erp_order_id"],
                "issue_date": record["issue_date"],
                "channel": record["channel"],
                "status": record["status"],
                "total_value": float(record["total_value"] or 0),
                "total_cost": total_cost,
                "items_count": int(record["items_count"] or 0),
                "items": items_json,
                "uf": record.get("uf"),
                "city": record.get("city"),
                "gender": record.get("gender"),
                "freight_value": float(record.get("freight_value") or 0),
                "synced_at": datetime.now(timezone.utc)
            }
        )
        count += 1
    
    return count


async def _update_daily_summary(db: AsyncSession, start_date: date, end_date: date):
    """
    Recalculate daily aggregates for the synced date range.
    Reads from local cache, not ERP.
    """
    # Query local sales cache
    result = await db.execute(
        text("""
            SELECT 
                issue_date,
                SUM(total_value) as total_revenue,
                COUNT(*) as total_orders,
                channel,
                SUM(total_value) as channel_revenue
            FROM sales
            WHERE issue_date BETWEEN :start_date AND :end_date
            GROUP BY issue_date, channel
        """),
        {"start_date": start_date, "end_date": end_date}
    )
    rows = result.fetchall()
    
    # Aggregate by date
    daily_data = {}
    for row in rows:
        d = row[0]  # issue_date
        if d not in daily_data:
            daily_data[d] = {
                "total_revenue": 0,
                "total_orders": 0,
                "channels": {}
            }
        daily_data[d]["total_revenue"] += float(row[1] or 0)
        daily_data[d]["total_orders"] += int(row[2] or 0)
        daily_data[d]["channels"][row[3]] = float(row[4] or 0)
    
    # Upsert daily summaries
    for d, data in daily_data.items():
        avg_ticket = data["total_revenue"] / data["total_orders"] if data["total_orders"] > 0 else 0
        channel_json = json.dumps(data["channels"], ensure_ascii=False)
        
        await db.execute(
            text("""
                INSERT INTO daily_summary (summary_date, total_revenue, total_orders, avg_ticket, channel_breakdown, synced_at)
                VALUES (:summary_date, :total_revenue, :total_orders, :avg_ticket, :channel_breakdown, :synced_at)
                ON CONFLICT (summary_date) DO UPDATE SET
                    total_revenue = :total_revenue,
                    total_orders = :total_orders,
                    avg_ticket = :avg_ticket,
                    channel_breakdown = :channel_breakdown,
                    synced_at = :synced_at
            """),
            {
                "summary_date": d,
                "total_revenue": data["total_revenue"],
                "total_orders": data["total_orders"],
                "avg_ticket": avg_ticket,
                "channel_breakdown": channel_json,
                "synced_at": datetime.now(timezone.utc)
            }
        )


async def get_sync_status() -> dict:
    """Get current sync status for API endpoint."""
    from app.core.scheduler import get_next_sync_time
    
    next_sync = get_next_sync_time()
    
    async for db in get_async_session():
        try:
            # Get last sync time
            result = await db.execute(
                text("SELECT MAX(synced_at) FROM daily_summary")
            )
            last_sync = result.scalar()
            
            # Get total cached records
            result = await db.execute(
                text("SELECT COUNT(*) FROM sales")
            )
            total_cached = result.scalar() or 0
            
            return {
                "last_sync": last_sync.isoformat() if last_sync else None,
                "next_sync": next_sync.isoformat() if next_sync else None,
                "total_cached_sales": total_cached,
                "status": "healthy"
            }
        except Exception:
            # Tables might not exist yet
            return {
                "last_sync": None,
                "next_sync": next_sync.isoformat() if next_sync else None,
                "total_cached_sales": 0,
                "status": "no_data"
            }
        # Exit after first iteration
        break
