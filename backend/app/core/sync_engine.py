"""
Async Sync Service - ERP to Local Cache
========================================

High-performance sync service using Polars for bulk data transfer.
Syncs ERP data to local SQLite/PostgreSQL cache.

Modes:
- Delta: Last 24 hours only (fast)
- Full: Complete day synchronization
"""

import asyncio
import json
from contextlib import aclosing
from datetime import date, datetime, timedelta
from typing import Literal, Optional

import polars as pl
import structlog
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_async_session, read_erp_polars
from app.core.time import utcnow

# Structured logger for sync operations
log = structlog.get_logger("sync")


async def sync_sales_from_erp(
    company_id: int,
    sync_type: Literal["delta", "full"] = "delta",
    target_date: date = None
) -> int:
    """
    Main sync function called by scheduler.
    
    Args:
        company_id: The ID of the company to sync
        sync_type: "delta" for last 24h, "full" for complete day
        target_date: Specific date to sync (default: today)
    """

    target = target_date or date.today()
    
    if sync_type == "delta":
        start_date = target - timedelta(days=7)
        end_date = target + timedelta(days=1)
    else:
        start_date = target
        end_date = target
        
    return await sync_sales_range(
        company_id,
        start_date,
        end_date,
        include_cancellations=True,
    )


async def _get_company_erp_creds(db: AsyncSession, company_id: int) -> Optional[dict]:
    """Retrieve ERP credentials for a company directly from DB, falling back to company_context."""
    from app.core.company import Company
    from sqlmodel import select

    try:
        stmt = select(Company).where(Company.id == company_id)
        comp_res = await db.execute(stmt)
        company = comp_res.scalar_one_or_none()
        if company and company.erp_server and company.erp_database:
            return {
                "server": company.erp_server,
                "database": company.erp_database,
                "user": company.erp_user,
                "password": company.erp_password,
            }
    except Exception as e:
        log.warning("get_company_erp_creds_db_error", company_id=company_id, error=str(e))

    from app.core.context import company_context
    ctx = company_context.get()
    if ctx and ctx.get("id") == company_id and ctx.get("erp_server"):
        return {
            "server": ctx.get("erp_server"),
            "database": ctx.get("erp_database"),
            "user": ctx.get("erp_user"),
            "password": ctx.get("erp_password"),
        }
    return None


async def _load_company_erp_creds(company_id: int) -> Optional[dict]:
    """Load ERP credentials in a short-lived session and close it before ERP I/O."""
    async with aclosing(get_async_session()) as session_stream:
        async for db in session_stream:
            try:
                return await _get_company_erp_creds(db, company_id)
            finally:
                if db.in_transaction():
                    await db.rollback()
    return None


def _is_postgres_db(db: AsyncSession) -> bool:
    try:
        bind = db.get_bind()
        dialect = getattr(getattr(bind, "dialect", None), "name", None)
        if dialect:
            return dialect == "postgresql"
        return "postgresql" in str(getattr(bind, "url", ""))
    except Exception:
        try:
            return "postgresql" in str(db.get_bind().url)
        except Exception:
            return False


async def sync_sales_range(
    company_id: int,
    start_date: date,
    end_date: date,
    include_cancellations: bool = True,
) -> int:
    """
    Syncs sales for a specific date range.
    Efficiently handles multiple days.
    """
    start_time = datetime.now()
    log.info(
        "sync_range_started",
        company_id=company_id,
        start_date=str(start_date),
        end_date=str(end_date),
        include_cancellations=include_cancellations,
    )

    creds = await _load_company_erp_creds(company_id)
    if not creds:
        log.error("sync_range_no_credentials", company_id=company_id)
        return 0

    # 1. Fetch from ERP BEFORE opening the Postgres write transaction.
    fetcher = (
        _fetch_sales_polars_with_cancellations
        if include_cancellations
        else _fetch_sales_polars
    )
    sales_df = await asyncio.to_thread(fetcher, start_date, end_date, creds)

    if sales_df.is_empty():
        log.info("sync_range_no_data", start_date=str(start_date), end_date=str(end_date))
        return 0

    async for db in get_async_session():
        try:
            # 2. Bulk upsert to local DB (sales + sale_items)
            upserted = await _bulk_upsert_sales(db, sales_df, company_id)

            # 3. Update daily aggregates
            await _update_daily_summary(db, start_date, end_date, company_id)

            # 4. Commit
            await db.commit()
            from app.modules.sales.analytics_service import AnalyticsService
            from app.modules.sales.data_hub import invalidate_company
            AnalyticsService.clear_cache()
            invalidate_company(company_id)

            elapsed = (datetime.now() - start_time).total_seconds()
            log.info("sync_range_complete", upserted=upserted, elapsed_seconds=round(elapsed, 1))
            return upserted

        except Exception as e:
            await db.rollback()
            log.error("sync_range_error", error=str(e))
            raise
        break

    return 0



async def sync_inventory_from_erp(company_id: int):
    """
    Sync current inventory state from ERP.
    """
    start_time = datetime.now()
    log.info("inventory_sync_started", company_id=company_id)

    creds = await _load_company_erp_creds(company_id)
    if not creds:
        log.error("inventory_sync_no_credentials", company_id=company_id)
        return

    # 1. Fetch from ERP (offloaded to thread) BEFORE opening the write transaction.
    df = await asyncio.to_thread(_fetch_inventory_polars, creds)

    if df.is_empty():
        log.info("inventory_sync_no_data")
        return

    # Prefetch product weights/dimensions while no DB transaction is held.
    erp_material_rows = await asyncio.to_thread(_fetch_erp_material_weights, creds)

    async for db in get_async_session():
        try:
            # Fetch user cost overrides and non-physical flags from product_profiles
            res = await db.execute(
                text(
                    "SELECT product_sku, cost_price, COALESCE(is_hidden, false), COALESCE(is_virtual_kit, false) "
                    "FROM product_profiles WHERE company_id = :company_id"
                ),
                {"company_id": company_id}
            )
            user_costs: dict[str, float] = {}
            non_physical_skus: set[str] = set()
            for sku_raw, cost_val, is_hidden, is_virtual_kit in res.fetchall():
                if not sku_raw:
                    continue
                sku_clean = sku_raw.strip()
                if cost_val is not None:
                    user_costs[sku_clean] = float(cost_val)
                if is_hidden or is_virtual_kit:
                    non_physical_skus.add(sku_clean)

            # Apply overrides to Polars DataFrame
            from app.modules.inventory.cost_overrides import get_cost_for_sku

            def get_correct_cost(sku: str, erp_cost: float) -> float:
                sku_clean = str(sku or "").strip()
                if sku_clean in user_costs:
                    return user_costs[sku_clean]
                return get_cost_for_sku(sku_clean, erp_cost)

            if not df.is_empty():
                skus = df["sku"].to_list()
                costs = df["cost_price"].to_list()
                new_costs = [get_correct_cost(skus[i], float(costs[i] or 0)) for i in range(len(skus))]
                df = df.with_columns(pl.Series("cost_price", new_costs))

            # 2. Bulk Upsert Current Inventory & zero items absent from ERP stock > 0
            upserted = await _bulk_upsert_inventory(db, df, company_id)
            zeroed_items = await _zero_missing_inventory(db, df, company_id)

            # 3. Create History Snapshot (global physical totals)
            await _create_inventory_snapshot(db, df, company_id, non_physical_skus)

            # 4. Create Per-Product History Snapshot (individual SKUs + newly zeroed items)
            await _create_inventory_item_snapshot(db, df, company_id, zeroed_items)

            # 5. Backfill blank product weights & dimensions from ERP MATERIAIS
            await sync_product_weights_from_erp(
                db,
                company_id,
                creds,
                overwrite=False,
                erp_rows=erp_material_rows,
            )

            await db.commit()
            from app.modules.sales.analytics_service import AnalyticsService
            from app.modules.sales.data_hub import invalidate_company
            AnalyticsService.clear_cache()
            invalidate_company(company_id)

            elapsed = (datetime.now() - start_time).total_seconds()
            log.info("inventory_sync_complete", upserted=upserted, elapsed_seconds=round(elapsed, 1))

        except Exception as e:
            await db.rollback()
            log.error("inventory_sync_error", error=str(e))
            raise
        # Exit after first iteration
        break


def _fetch_inventory_polars(creds: Optional[dict] = None) -> pl.DataFrame:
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
    return read_erp_polars(query, creds=creds)


def _fetch_erp_material_weights(creds: Optional[dict] = None) -> list[dict]:
    """Fetch product physical weight (kg) and dimensions (cm) from ERP MATERIAIS."""
    from app.core.erp_gateway import query_rows

    return query_rows(
        """
        SELECT
            LTRIM(RTRIM(COD_INTERNO)) AS sku,
            CAST(PESO AS FLOAT) AS weight_kg,
            CAST(ALTURA AS FLOAT) AS height_cm,
            CAST(LARGURA AS FLOAT) AS width_cm,
            CAST(COMPRIMENTO AS FLOAT) AS length_cm
        FROM dbo.MATERIAIS WITH (NOLOCK)
        WHERE COD_INTERNO IS NOT NULL
          AND LTRIM(RTRIM(COD_INTERNO)) <> ''
          AND (
              COALESCE(PESO, 0) > 0
              OR COALESCE(COMPRIMENTO, 0) > 0
              OR COALESCE(ALTURA, 0) > 0
              OR COALESCE(LARGURA, 0) > 0
          )
        ORDER BY CODID
        """,
        creds=creds,
    )


async def sync_product_weights_from_erp(
    db: AsyncSession,
    company_id: int,
    creds: dict,
    overwrite: bool = False,
    erp_rows: Optional[list[dict]] = None,
) -> dict[str, int]:
    """
    Import weights (kg) and box dimensions (cm) from ERP dbo.MATERIAIS into product_profiles.
    By default preserves manually edited non-null values (overwrite=False).
    """
    from app.modules.inventory.models import ProductProfile
    from sqlmodel import func, select as sm_select

    if erp_rows is None:
        erp_rows = await asyncio.to_thread(_fetch_erp_material_weights, creds)
    by_sku: dict[str, dict[str, Optional[float]]] = {}
    for row in erp_rows:
        sku = str(row.get("sku") or "").strip()
        if not sku:
            continue
        parsed = {
            "weight_kg": float(row["weight_kg"]) if row.get("weight_kg") and float(row["weight_kg"]) > 0 else None,
            "height_cm": float(row["height_cm"]) if row.get("height_cm") and float(row["height_cm"]) > 0 else None,
            "width_cm": float(row["width_cm"]) if row.get("width_cm") and float(row["width_cm"]) > 0 else None,
            "length_cm": float(row["length_cm"]) if row.get("length_cm") and float(row["length_cm"]) > 0 else None,
        }
        if not any(v is not None for v in parsed.values()):
            continue
        prev = by_sku.get(sku)
        if prev is None:
            by_sku[sku] = parsed
        else:
            for key, val in parsed.items():
                if prev.get(key) is None and val is not None:
                    prev[key] = val

    if not by_sku:
        return {"scanned": 0, "created": 0, "updated": 0}

    existing_rows = (
        await db.execute(
            sm_select(ProductProfile).where(
                ProductProfile.company_id == company_id,
                func.trim(ProductProfile.product_sku).in_(list(by_sku.keys())),
            )
        )
    ).scalars().all()
    profiles_by_sku = {
        p.product_sku.strip(): p for p in existing_rows if p.product_sku
    }

    now = utcnow()
    created = 0
    updated = 0
    for sku, erp_vals in by_sku.items():
        profile = profiles_by_sku.get(sku)
        if profile is None:
            profile = ProductProfile(
                company_id=company_id,
                product_sku=sku,
                weight_kg=erp_vals["weight_kg"],
                height_cm=erp_vals["height_cm"],
                width_cm=erp_vals["width_cm"],
                length_cm=erp_vals["length_cm"],
                created_at=now,
                updated_at=now,
            )
            db.add(profile)
            created += 1
            continue

        changed = False
        for field in ("weight_kg", "height_cm", "width_cm", "length_cm"):
            new_val = erp_vals[field]
            cur_val = getattr(profile, field)
            if new_val is not None and (overwrite or cur_val is None or cur_val <= 0):
                if cur_val != new_val:
                    setattr(profile, field, new_val)
                    changed = True
        if changed:
            profile.updated_at = now
            db.add(profile)
            updated += 1

    await db.flush()
    return {"scanned": len(by_sku), "created": created, "updated": updated}


async def _bulk_upsert_inventory(db: AsyncSession, df: pl.DataFrame, company_id: int) -> int:

    """Upsert inventory data."""
    if df.is_empty():
        return 0
        
    records = df.to_dicts()
    now = utcnow()
    
    params_list = []
    for record in records:
        params_list.append({
            "company_id": company_id,
            "material_id": record["material_id"],
            "product_name": record["product_name"] or "Sem Descrição",
            "sku": record["sku"],
            "barcode": record["barcode"],
            "quantity": float(record["quantity"] or 0),
            "reserved": float(record["reserved"] or 0),
            "cost_price": float(record["cost_price"] or 0),
            "synced_at": now
        })


    if params_list:
        distinct_op = "IS DISTINCT FROM" if _is_postgres_db(db) else "IS NOT"
        await db.execute(
            text(f"""
                INSERT INTO inventory (company_id, material_id, product_name, sku, barcode, quantity, reserved, cost_price, synced_at)
                VALUES (:company_id, :material_id, :product_name, :sku, :barcode, :quantity, :reserved, :cost_price, :synced_at)
                ON CONFLICT (company_id, material_id) DO UPDATE SET
                    product_name = :product_name,
                    sku = :sku,
                    barcode = :barcode,
                    quantity = :quantity,
                    reserved = :reserved,
                    cost_price = :cost_price,
                    synced_at = :synced_at
                WHERE
                    inventory.product_name {distinct_op} excluded.product_name
                    OR inventory.sku {distinct_op} excluded.sku
                    OR inventory.barcode {distinct_op} excluded.barcode
                    OR inventory.quantity {distinct_op} excluded.quantity
                    OR inventory.reserved {distinct_op} excluded.reserved
                    OR inventory.cost_price {distinct_op} excluded.cost_price
            """),
            params_list
        )

        
    return len(params_list)


async def _zero_missing_inventory(
    db: AsyncSession,
    df: pl.DataFrame,
    company_id: int,
) -> list[dict]:
    """Zero out cached inventory rows that dropped to <= 0 in the ERP snapshot."""
    if df.is_empty():
        return []

    active_ids = {int(mid) for mid in df["material_id"].to_list() if mid is not None}
    existing_rows = (
        await db.execute(
            text(
                "SELECT id, material_id, cost_price FROM inventory "
                "WHERE company_id = :company_id AND (quantity > 0 OR reserved > 0)"
            ),
            {"company_id": company_id},
        )
    ).fetchall()

    missing = [
        {"id": row[0], "material_id": row[1], "cost_price": float(row[2] or 0)}
        for row in existing_rows
        if row[1] not in active_ids
    ]
    if not missing:
        return []

    now = utcnow()
    await db.execute(
        text(
            "UPDATE inventory SET quantity = 0.0, reserved = 0.0, synced_at = :synced_at "
            "WHERE id = :id"
        ),
        [{"id": m["id"], "synced_at": now} for m in missing],
    )
    return missing


async def _create_inventory_snapshot(
    db: AsyncSession,
    df: pl.DataFrame,
    company_id: int,
    non_physical_skus: Optional[set[str]] = None,
):
    """Create daily history snapshot excluding hidden parts and virtual kits."""
    today = date.today()
    excluded = non_physical_skus or set()

    total_qty = 0.0
    total_val = 0.0
    items_count = 0
    for record in df.to_dicts():
        sku_clean = str(record.get("sku") or "").strip()
        if sku_clean and sku_clean in excluded:
            continue
        qty = float(record.get("quantity") or 0)
        cost = float(record.get("cost_price") or 0)
        total_qty += qty
        total_val += qty * cost
        items_count += 1
    
    distinct_op = "IS DISTINCT FROM" if _is_postgres_db(db) else "IS NOT"
    await db.execute(
        text(f"""
            INSERT INTO inventory_history (company_id, snapshot_date, total_quantity, total_value_cost, total_items_count, synced_at)
            VALUES (:company_id, :snapshot_date, :total_quantity, :total_value_cost, :total_items_count, :synced_at)
            ON CONFLICT (company_id, snapshot_date) DO UPDATE SET
                total_quantity = :total_quantity,
                total_value_cost = :total_value_cost,
                total_items_count = :total_items_count,
                synced_at = :synced_at
            WHERE
                inventory_history.total_quantity {distinct_op} excluded.total_quantity
                OR inventory_history.total_value_cost {distinct_op} excluded.total_value_cost
                OR inventory_history.total_items_count {distinct_op} excluded.total_items_count
        """),
        {
            "company_id": company_id,
            "snapshot_date": today,
            "total_quantity": float(total_qty),
            "total_value_cost": float(total_val),
            "total_items_count": int(items_count),
            "synced_at": utcnow()
        }
    )


async def _create_inventory_item_snapshot(
    db: AsyncSession,
    df: pl.DataFrame,
    company_id: int,
    zeroed_items: Optional[list[dict]] = None,
):
    """Create daily per-product inventory snapshot.
    
    Saves each product's quantity, reserved and cost_price individually
    so we have a full historical record for S&OP projections.
    """
    if df.is_empty() and not zeroed_items:
        return
    
    today = date.today()
    now = utcnow()
    records = df.to_dicts()
    
    params_list = []
    for record in records:
        params_list.append({
            "company_id": company_id,
            "material_id": record["material_id"],
            "snapshot_date": today,
            "quantity": float(record["quantity"] or 0),
            "reserved": float(record["reserved"] or 0),
            "cost_price": float(record["cost_price"] or 0),
            "synced_at": now,
        })
    for z_item in (zeroed_items or []):
        params_list.append({
            "company_id": company_id,
            "material_id": z_item["material_id"],
            "snapshot_date": today,
            "quantity": 0.0,
            "reserved": 0.0,
            "cost_price": float(z_item["cost_price"] or 0),
            "synced_at": now,
        })
    
    if params_list:
        distinct_op = "IS DISTINCT FROM" if _is_postgres_db(db) else "IS NOT"
        await db.execute(
            text(f"""
                INSERT INTO inventory_item_history (company_id, material_id, snapshot_date, quantity, reserved, cost_price, synced_at)
                VALUES (:company_id, :material_id, :snapshot_date, :quantity, :reserved, :cost_price, :synced_at)
                ON CONFLICT (company_id, material_id, snapshot_date) DO UPDATE SET
                    quantity = :quantity,
                    reserved = :reserved,
                    cost_price = :cost_price,
                    synced_at = :synced_at
                WHERE
                    inventory_item_history.quantity {distinct_op} excluded.quantity
                    OR inventory_item_history.reserved {distinct_op} excluded.reserved
                    OR inventory_item_history.cost_price {distinct_op} excluded.cost_price
            """),
            params_list
        )



def _build_sales_query(start_str: str, end_str: str, include_cancellations: bool = False) -> str:
    """
    Build the ERP sales SQL query.

    Args:
        start_str: ISO date string for range start.
        end_str: ISO date string for range end.
        include_cancellations: When True, omits the NOT LIKE '%Cancel%' filter so
            that previously-synced orders whose status changed to cancelled are
            picked up and their local status can be updated.
    """
    cancel_filter = "" if include_cancellations else """
        AND UPPER(LTRIM(RTRIM(ISNULL(p.POSICAO, '')))) NOT LIKE '%CANCEL%'
        AND UPPER(LTRIM(RTRIM(ISNULL(p.STATUS, '')))) NOT LIKE '%CANCEL%'
        AND UPPER(LTRIM(RTRIM(ISNULL(p.STATUS, '')))) NOT LIKE '%REFUND%'
        AND UPPER(LTRIM(RTRIM(ISNULL(p.STATUS, '')))) NOT LIKE '%REEMBOLS%'
        AND UPPER(LTRIM(RTRIM(ISNULL(p.STATUS, '')))) NOT LIKE '%RETURN%'
        AND UPPER(LTRIM(RTRIM(ISNULL(p.STATUS, '')))) NOT LIKE '%DEVOLV%'
        AND UPPER(LTRIM(RTRIM(ISNULL(p.STATUS, '')))) NOT LIKE '%ESTORN%'
        AND UPPER(LTRIM(RTRIM(ISNULL(p.STATUS, '')))) NOT IN ('NOTFOUND', 'TO_CONFIRM')
        AND UPPER(LTRIM(RTRIM(ISNULL(p.POSICAO_API, '')))) NOT IN ('CANCELLED', 'REFUNDED')
        AND p.DTCANCELAMENTO IS NULL
        AND ISNULL(p.ETAPA, '') <> 'C'
    """
    return f"""
    WITH CostBase AS (
        SELECT MATERIAL_ID, MAX(VLR_CUSTO) as VLR_CUSTO
        FROM dbo.ESTOQUE_MATERIAIS WITH (NOLOCK)
        GROUP BY MATERIAL_ID
    )
    SELECT
        p.PEDIDO as erp_order_id,
        CAST(COALESCE(p.DTAPROVACAO, p.DATA) as DATE) as issue_date,
        DATEPART(hour, COALESCE(p.DTAPROVACAO, p.DATA)) as order_hour,
        COALESCE(e.ORIGEM_NOME, 'Loja Física') as channel,
        CASE
            WHEN UPPER(LTRIM(RTRIM(ISNULL(p.STATUS, '')))) LIKE '%REFUND%'
                OR UPPER(LTRIM(RTRIM(ISNULL(p.STATUS, '')))) LIKE '%REEMBOLS%'
                OR UPPER(LTRIM(RTRIM(ISNULL(p.STATUS, '')))) LIKE '%ESTORN%'
                THEN 'REFUNDED'
            WHEN UPPER(LTRIM(RTRIM(ISNULL(p.STATUS, '')))) LIKE '%RETURN%'
                OR UPPER(LTRIM(RTRIM(ISNULL(p.STATUS, '')))) LIKE '%DEVOLV%'
                THEN 'RETURNED'
            WHEN UPPER(LTRIM(RTRIM(ISNULL(p.POSICAO, '')))) LIKE '%CANCEL%'
                OR UPPER(LTRIM(RTRIM(ISNULL(p.STATUS, '')))) LIKE '%CANCEL%'
                THEN 'CANCELLED'
            WHEN UPPER(LTRIM(RTRIM(ISNULL(p.POSICAO_API, '')))) = 'REFUNDED' THEN 'REFUNDED'
            WHEN UPPER(LTRIM(RTRIM(ISNULL(p.POSICAO_API, '')))) = 'CANCELLED' THEN 'CANCELLED'
            WHEN p.DTCANCELAMENTO IS NOT NULL THEN 'CANCELLED'
            WHEN ISNULL(p.ETAPA, '') = 'C' THEN 'CANCELLED'
            WHEN UPPER(LTRIM(RTRIM(ISNULL(p.STATUS, '')))) = 'NOTFOUND' THEN 'NOTFOUND'
            WHEN UPPER(LTRIM(RTRIM(ISNULL(p.STATUS, '')))) = 'TO_CONFIRM' THEN 'TO_CONFIRM'
            ELSE ISNULL(p.STATUS, 'Indefinido')
        END as status,
        -- Faturamento alinhado ao BI: TOTAL_PEDIDO inclui o frete pago pelo comprador (VLRFRETE),
        -- EXCETO para TikTok e Shopee, onde o frete do comprador vai direto para o marketplace/transportadora
        -- e não compõe o faturamento do vendedor.
        -- Fallback para a soma dos itens apenas se o ERP nao informar TOTAL_PEDIDO.
        CASE
            WHEN UPPER(LTRIM(RTRIM(COALESCE(e.ORIGEM_NOME, '')))) LIKE '%TIK%'
              OR UPPER(LTRIM(RTRIM(COALESCE(e.ORIGEM_NOME, '')))) LIKE '%SHOPEE%'
            THEN COALESCE(
                CASE
                    WHEN p.TOTAL_PEDIDO IS NOT NULL
                    THEN CASE
                        WHEN p.TOTAL_PEDIDO - COALESCE(p.VLRFRETE, 0) >= 0
                        THEN p.TOTAL_PEDIDO - COALESCE(p.VLRFRETE, 0)
                        ELSE p.TOTAL_PEDIDO
                    END
                    ELSE NULL
                END,
                totals.total_value,
                0
            )
            ELSE COALESCE(p.TOTAL_PEDIDO, totals.total_value, 0)
        END as total_value,
        totals.items_count,
        totals.total_cost,
        -- Buyer Profile Fields
        c.UF as uf,
        c.CIDADE as city,
        c.GENERO as gender,
        CASE
            WHEN UPPER(LTRIM(RTRIM(COALESCE(e.ORIGEM_NOME, '')))) LIKE '%TIK%'
              OR UPPER(LTRIM(RTRIM(COALESCE(e.ORIGEM_NOME, '')))) LIKE '%SHOPEE%' THEN 0
            ELSE COALESCE(p.VLRFRETE, 0)
        END as freight_value,
        -- Mercado Livre seller shipping cost (Tarifas de envio) comes reliably from ERP VLRFRETE_REAL.
        -- Other channels (e.g. Shopee) store buyer-paid freight in VLRFRETE_REAL and must not populate real_freight.
        CASE
            WHEN (
                UPPER(LTRIM(RTRIM(COALESCE(e.ORIGEM_NOME, '')))) LIKE '%MERCADO%'
                OR UPPER(LTRIM(RTRIM(COALESCE(e.ORIGEM_NOME, '')))) LIKE 'ML %'
                OR UPPER(LTRIM(RTRIM(COALESCE(e.ORIGEM_NOME, '')))) = 'ML'
            ) AND COALESCE(p.VLRFRETE_REAL, 0) > 0
            THEN CAST(p.VLRFRETE_REAL AS FLOAT)
            ELSE NULL
        END as real_freight,
        COALESCE(nf.NF_VLR_VICMSUFDEST, 0) + COALESCE(nf.NF_VLR_VFCPUFDEST, 0) as difal_amount,
        -- External marketplace order ID (market identification)
        COALESCE(
            NULLIF(LTRIM(RTRIM(CAST(p.SEUPEDIDO as NVARCHAR(100)))), ''),
            NULLIF(LTRIM(RTRIM(CAST(p.INTEGRACAO as NVARCHAR(100)))), '')
        ) as marketplace_order_id,
        (
            SELECT 
                i.CODID as code,
                LTRIM(RTRIM(m.COD_INTERNO)) as sku,
                m.DESCRICAO as name,
                i.QUANT as quantity,
                i.VLR_UNIT as price,
                ISNULL(cb2.VLR_CUSTO, 0) as cost
            FROM dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE i WITH (NOLOCK)
            LEFT JOIN dbo.MATERIAIS m WITH (NOLOCK) ON i.CODID = m.CODID
            LEFT JOIN CostBase cb2 ON i.CODID = cb2.MATERIAL_ID
            WHERE i.PEDIDO = p.PEDIDO
            FOR JSON PATH
        ) as items
    FROM dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
    LEFT JOIN dbo.ECOM_ORIGEM e WITH (NOLOCK) ON p.ORIGEM = e.ORIGEM_ID
    LEFT JOIN dbo.GESTOR_CLIENTE c WITH (NOLOCK) ON p.COD_CLIENTE = c.COD_CLIENTE
    OUTER APPLY (
        SELECT TOP 1
            nf_inner.NF_VLR_VICMSUFDEST,
            nf_inner.NF_VLR_VFCPUFDEST
        FROM dbo.NOTA_FISCAL nf_inner WITH (NOLOCK)
        WHERE nf_inner.PEDIDO_ID = p.PEDIDO
        ORDER BY nf_inner.NF_ID DESC
    ) nf
    OUTER APPLY (
        SELECT 
            SUM(i2.QUANT * i2.VLR_UNIT) as total_value,
            SUM(i2.QUANT) as items_count,
            SUM(i2.QUANT * ISNULL(c2.VLR_CUSTO, 0)) as total_cost
        FROM dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE i2 WITH (NOLOCK)
        LEFT JOIN CostBase c2 ON i2.CODID = c2.MATERIAL_ID
        WHERE i2.PEDIDO = p.PEDIDO
    ) totals
    WHERE CAST(COALESCE(p.DTAPROVACAO, p.DATA) as DATE) BETWEEN '{start_str}' AND '{end_str}'
    {cancel_filter}
    """


def _fetch_sales_polars(
    start_date: date,
    end_date: date,
    creds: Optional[dict] = None,
) -> pl.DataFrame:
    """
    Fetch sales from ERP using Polars (blazing fast).
    Excludes cancelled orders — use _fetch_sales_polars_with_cancellations for re-sync.
    """
    query = _build_sales_query(start_date.isoformat(), end_date.isoformat(), include_cancellations=False)
    return read_erp_polars(query, creds=creds)


def _fetch_sales_polars_with_cancellations(
    start_date: date,
    end_date: date,
    creds: Optional[dict] = None,
) -> pl.DataFrame:
    """
    Fetch sales from ERP including orders with cancelled status.
    Used by the daily recent-range reconciliation to detect post-sync status changes.
    """
    query = _build_sales_query(start_date.isoformat(), end_date.isoformat(), include_cancellations=True)
    return read_erp_polars(query, creds=creds)


def _resolve_sale_item_cost(
    code_clean: str,
    sku_clean: str,
    erp_cost: float,
    user_costs: dict[str, float],
    inv_cost_by_key: dict[str, float],
) -> float:
    """Resolve unit cost for a sold item: ProductProfile -> COST_OVERRIDES -> Inventory -> ERP."""
    from app.modules.inventory.cost_overrides import COST_OVERRIDES

    for key in (sku_clean, code_clean):
        if key and key in user_costs:
            return user_costs[key]
    override_key = sku_clean or code_clean
    if override_key and override_key in COST_OVERRIDES:
        return COST_OVERRIDES[override_key]
    for key in (sku_clean, code_clean):
        if key and key in inv_cost_by_key:
            return inv_cost_by_key[key]
    return erp_cost


async def _bulk_upsert_sales(db: AsyncSession, df: pl.DataFrame, company_id: int) -> int:

    """
    Bulk upsert sales from Polars DataFrame to SQLite/Postgres.
    Uses raw SQL for performance.
    Also upserts sale_items (double-write strategy):
      - JSON field kept for backward compatibility
      - sale_items table kept in sync for real-values consolidation
    """
    if df.is_empty():
        return 0
    
    # Fetch user cost overrides from product_profiles
    res = await db.execute(
        text("SELECT product_sku, cost_price FROM product_profiles WHERE company_id = :company_id AND cost_price IS NOT NULL"),
        {"company_id": company_id}
    )
    user_costs = {row[0].strip(): float(row[1]) for row in res.fetchall() if row[0]}

    # Map material_id (CODID) -> SKU and fallback inventory unit costs
    inv_res = await db.execute(
        text("SELECT material_id, sku, cost_price FROM inventory WHERE company_id = :company_id"),
        {"company_id": company_id},
    )
    material_id_to_sku: dict[str, str] = {}
    inv_cost_by_key: dict[str, float] = {}
    for mid, inv_sku, inv_cost in inv_res.fetchall():
        mid_key = str(mid).strip() if mid is not None else ""
        sku_key = str(inv_sku or "").strip()
        cost_val = float(inv_cost or 0)
        if mid_key:
            if sku_key:
                material_id_to_sku[mid_key] = sku_key
            if cost_val > 0:
                inv_cost_by_key[mid_key] = cost_val
        if sku_key and cost_val > 0:
            inv_cost_by_key[sku_key] = cost_val

    # Guard against duplicate erp_order_id rows in a single batch (PostgreSQL ON CONFLICT
    # raises CardinalityViolationError if the same constrained key appears twice in VALUES).
    if "erp_order_id" in df.columns:
        df = df.unique(subset=["erp_order_id"], keep="last", maintain_order=True)

    # Convert to list of dicts
    records = df.to_dicts()
    now = utcnow()

    params_list = []
    # We'll collect (erp_order_id, items_list) pairs for the sale_items upsert
    items_by_order: dict = {}

    for record in records:
        # Process items to apply cost overrides and recalculate total_cost
        items_raw = record["items"]
        total_cost = 0.0
        processed_items = []
        
        try:
            items_list = json.loads(items_raw) if isinstance(items_raw, str) else items_raw
            if items_list:
                for item in items_list:
                    code_clean = str(item.get("code") or "").strip()
                    sku_clean = str(item.get("sku") or "").strip() or material_id_to_sku.get(code_clean, "")
                    qty = float(item.get("quantity") or 0)
                    actual_cost = _resolve_sale_item_cost(
                        code_clean=code_clean,
                        sku_clean=sku_clean,
                        erp_cost=float(item.get("cost") or 0),
                        user_costs=user_costs,
                        inv_cost_by_key=inv_cost_by_key,
                    )
                    if sku_clean and not item.get("sku"):
                        item["sku"] = sku_clean
                    item["cost"] = actual_cost
                    total_cost += (actual_cost * qty)
                    processed_items.append(item)
                
                items_json = "[]"
            else:
                items_json = "[]"
                total_cost = float(record["total_cost"] or 0)
        except Exception as e:
            log.warning("sales_sync_item_process_error", error=str(e), order_id=record["erp_order_id"])
            items_json = "[]"
            total_cost = float(record["total_cost"] or 0)
            processed_items = []

        erp_order_id = record["erp_order_id"]
        items_by_order[erp_order_id] = processed_items

        # Convert issue_date to date object (Polars returns str from ERP)
        raw_date = record["issue_date"]
        if isinstance(raw_date, str):
            issue_date = date.fromisoformat(raw_date)
        elif isinstance(raw_date, datetime):
            issue_date = raw_date.date()
        else:
            issue_date = raw_date  # already a date

        channel_name = (record["channel"] or "").strip()
        raw_total = float(record["total_value"] or 0)
        raw_freight = float(record.get("freight_value") or 0)
        upper_ch = channel_name.upper()
        if "TIKTOK" in upper_ch or "TIK TOK" in upper_ch or "SHOPEE" in upper_ch:
            # TikTok & Shopee buyer-paid shipping does not compose seller revenue.
            raw_total = max(0.0, raw_total - raw_freight)
            raw_freight = 0.0

        is_ml_channel = "MERCADO" in upper_ch or upper_ch == "ML" or upper_ch.startswith("ML ")
        raw_real_freight = record.get("real_freight")
        real_freight_val = None
        if is_ml_channel and raw_real_freight is not None:
            try:
                rf_float = float(raw_real_freight)
                if rf_float > 0:
                    real_freight_val = round(rf_float, 2)
            except (TypeError, ValueError):
                real_freight_val = None

        params_list.append({
            "company_id": company_id,
            "erp_order_id": erp_order_id,
            "issue_date": issue_date,
            "order_hour": int(record["order_hour"]) if record.get("order_hour") is not None else None,
            "channel": channel_name,
            "status": record["status"],
            "total_value": raw_total,
            "total_cost": total_cost,
            "items_count": int(record["items_count"] or 0),
            "items": items_json,
            "uf": record.get("uf"),
            "city": record.get("city"),
            "gender": record.get("gender"),
            "freight_value": raw_freight,
            "real_freight": real_freight_val,
            "difal_amount": float(record.get("difal_amount") or 0),
            "marketplace_order_id": record.get("marketplace_order_id") or None,
            "synced_at": now
        })


    if params_list:
        # Determine DB dialect
        is_postgres = _is_postgres_db(db)
        distinct_op = "IS DISTINCT FROM" if is_postgres else "IS NOT"

        # SQLite caps bound host parameters at ~999 (50 * 18 cols = 900); Postgres handles 500+ easily.
        BATCH_SIZE = 500 if is_postgres else 50
        total_upserted = 0

        from sqlalchemy import bindparam, case as sa_case, func as sa_func, or_
        from sqlalchemy.dialects.postgresql import insert as pg_insert
        from app.modules.sales.models import Sale

        upsert_sales_sql = f"""
            INSERT INTO sales (company_id, erp_order_id, issue_date, order_hour, channel, status, total_value, total_cost, items_count, items, uf, city, gender, freight_value, real_freight, difal_amount, marketplace_order_id, synced_at)
            VALUES (:company_id, :erp_order_id, :issue_date, :order_hour, :channel, :status, :total_value, :total_cost, :items_count, :items, :uf, :city, :gender, :freight_value, :real_freight, :difal_amount, :marketplace_order_id, :synced_at)
            ON CONFLICT (company_id, erp_order_id) DO UPDATE SET
                issue_date = :issue_date,
                order_hour = :order_hour,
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
                real_freight = CASE
                    WHEN sales.consolidated_at IS NOT NULL THEN sales.real_freight
                    ELSE COALESCE(:real_freight, sales.real_freight)
                END,
                difal_amount = :difal_amount,
                marketplace_order_id = COALESCE(:marketplace_order_id, sales.marketplace_order_id),
                synced_at = :synced_at
            WHERE
                sales.issue_date {distinct_op} excluded.issue_date
                OR sales.order_hour {distinct_op} excluded.order_hour
                OR sales.total_value {distinct_op} excluded.total_value
                OR sales.total_cost {distinct_op} excluded.total_cost
                OR sales.status {distinct_op} excluded.status
                OR sales.channel {distinct_op} excluded.channel
                OR sales.items_count {distinct_op} excluded.items_count
                OR sales.items {distinct_op} excluded.items
                OR sales.uf {distinct_op} excluded.uf
                OR sales.city {distinct_op} excluded.city
                OR sales.gender {distinct_op} excluded.gender
                OR sales.freight_value {distinct_op} excluded.freight_value
                OR sales.real_freight {distinct_op} CASE
                    WHEN sales.consolidated_at IS NOT NULL THEN sales.real_freight
                    ELSE COALESCE(excluded.real_freight, sales.real_freight)
                END
                OR sales.difal_amount {distinct_op} excluded.difal_amount
                OR sales.marketplace_order_id {distinct_op} COALESCE(
                    excluded.marketplace_order_id, sales.marketplace_order_id
                )
        """

        for i in range(0, len(params_list), BATCH_SIZE):
            batch_params = params_list[i:i + BATCH_SIZE]
            erp_ids = [p["erp_order_id"] for p in batch_params]

            if is_postgres:
                pg_stmt = pg_insert(Sale).values(batch_params)
                real_freight_expr = sa_case(
                    (Sale.consolidated_at.is_not(None), Sale.real_freight),
                    else_=sa_func.coalesce(
                        pg_stmt.excluded.real_freight,
                        Sale.real_freight,
                    ),
                )
                marketplace_expr = sa_func.coalesce(
                    pg_stmt.excluded.marketplace_order_id,
                    Sale.marketplace_order_id,
                )
                pg_stmt = pg_stmt.on_conflict_do_update(
                    index_elements=["company_id", "erp_order_id"],
                    set_={
                        "issue_date": pg_stmt.excluded.issue_date,
                        "order_hour": pg_stmt.excluded.order_hour,
                        "total_value": pg_stmt.excluded.total_value,
                        "total_cost": pg_stmt.excluded.total_cost,
                        "status": pg_stmt.excluded.status,
                        "channel": pg_stmt.excluded.channel,
                        "items_count": pg_stmt.excluded.items_count,
                        "items": pg_stmt.excluded["items"],
                        "uf": pg_stmt.excluded.uf,
                        "city": pg_stmt.excluded.city,
                        "gender": pg_stmt.excluded.gender,
                        "freight_value": pg_stmt.excluded.freight_value,
                        "real_freight": real_freight_expr,
                        "difal_amount": pg_stmt.excluded.difal_amount,
                        "marketplace_order_id": marketplace_expr,
                        "synced_at": pg_stmt.excluded.synced_at,
                    },
                    where=or_(
                        Sale.issue_date.is_distinct_from(pg_stmt.excluded.issue_date),
                        Sale.order_hour.is_distinct_from(pg_stmt.excluded.order_hour),
                        Sale.total_value.is_distinct_from(pg_stmt.excluded.total_value),
                        Sale.total_cost.is_distinct_from(pg_stmt.excluded.total_cost),
                        Sale.status.is_distinct_from(pg_stmt.excluded.status),
                        Sale.channel.is_distinct_from(pg_stmt.excluded.channel),
                        Sale.items_count.is_distinct_from(pg_stmt.excluded.items_count),
                        Sale.items.is_distinct_from(pg_stmt.excluded["items"]),
                        Sale.uf.is_distinct_from(pg_stmt.excluded.uf),
                        Sale.city.is_distinct_from(pg_stmt.excluded.city),
                        Sale.gender.is_distinct_from(pg_stmt.excluded.gender),
                        Sale.freight_value.is_distinct_from(pg_stmt.excluded.freight_value),
                        Sale.real_freight.is_distinct_from(real_freight_expr),
                        Sale.difal_amount.is_distinct_from(pg_stmt.excluded.difal_amount),
                        Sale.marketplace_order_id.is_distinct_from(marketplace_expr),
                    ),
                ).returning(Sale.id, Sale.erp_order_id)
                id_rows = list((await db.execute(pg_stmt)).fetchall())
                # Rows skipped by WHERE are not returned by RETURNING; fetch their
                # ids so sale_items are still reconciled for unchanged orders.
                returned_ids = {row[1] for row in id_rows}
                missing_ids = [eid for eid in erp_ids if eid not in returned_ids]
                if missing_ids:
                    missing_stmt = text(
                        "SELECT id, erp_order_id FROM sales "
                        "WHERE company_id = :company_id AND erp_order_id IN :ids"
                    ).bindparams(bindparam("ids", expanding=True))
                    id_rows.extend(
                        (
                            await db.execute(
                                missing_stmt,
                                {"company_id": company_id, "ids": missing_ids},
                            )
                        ).fetchall()
                    )
            else:
                await db.execute(text(upsert_sales_sql), batch_params)
                stmt = text(
                    "SELECT id, erp_order_id FROM sales "
                    "WHERE company_id = :company_id AND erp_order_id IN :ids"
                ).bindparams(bindparam("ids", expanding=True))
                id_rows = (
                    await db.execute(stmt, {"company_id": company_id, "ids": erp_ids})
                ).fetchall()

            sale_id_map = {row[1]: row[0] for row in id_rows}
            # Gather items for this batch
            batch_items_by_order = {erp_id: items_by_order[erp_id] for erp_id in erp_ids}
            await _upsert_sale_items(
                db, company_id, sale_id_map, batch_items_by_order, now, is_postgres=is_postgres
            )

            total_upserted += len(batch_params)

    return len(params_list)


async def _upsert_sale_items(
    db: AsyncSession,
    company_id: int,
    sale_id_map: dict,
    items_by_order: dict,
    now: datetime,
    *,
    is_postgres: bool | None = None,
) -> None:
    """
    Upsert sale_items for all synced sales.

    Strategy: INSERT ... ON CONFLICT (sale_id, code) DO UPDATE
    - New items are inserted with real_commission = NULL.
    - Existing non-consolidated items have name/qty/price/cost refreshed from ERP.
    - Existing consolidated items (real_commission IS NOT NULL) have name/qty/price/cost
      refreshed from ERP but real_commission / consolidated_at / consolidation_upload_id
      are left untouched — those fields belong to the consolidation flow.

    This replaces the old delete-then-insert pattern which caused duplicate rows
    whenever a consolidated sale was re-synced (the consolidated row was preserved
    by the DELETE WHERE real_commission IS NULL guard, then a second row was
    immediately inserted by the unconditional INSERT).
    """
    if not sale_id_map:
        return

    from sqlalchemy import bindparam

    # Aggregate duplicate (sale_id, code) rows within the same ERP order so that
    # multi-line same-SKU orders (e.g. TikTok split discount lines) sum quantities
    # instead of overwriting earlier lines on ON CONFLICT (sale_id, code).
    aggregated: dict[tuple[int, str | None], dict] = {}
    synced_sale_ids_with_items: set[int] = set()

    for erp_order_id, items in items_by_order.items():
        sale_id = sale_id_map.get(erp_order_id)
        if sale_id is None or not items:
            continue
        synced_sale_ids_with_items.add(sale_id)
        for item in items:
            # Always normalize missing codes to an empty string: NULLs would
            # otherwise bypass the unique (sale_id, code) constraint on SQLite
            # and Postgres and silently create duplicate rows.
            code = str(item.get("code") or "").strip()
            name = (item.get("name") or "").strip() or None
            qty = float(item.get("quantity") or 0)
            price = float(item.get("price") or 0)
            cost = float(item.get("cost") or 0)
            key = (sale_id, code)
            existing = aggregated.get(key)
            if existing is None:
                aggregated[key] = {
                    "sale_id": sale_id,
                    "company_id": company_id,
                    "code": code,
                    "name": name,
                    "quantity": qty,
                    "price_weighted_sum": price * qty,
                    "cost_weighted_sum": cost * qty,
                    "fallback_price": price,
                    "fallback_cost": cost,
                }
            else:
                existing["quantity"] += qty
                existing["price_weighted_sum"] += price * qty
                existing["cost_weighted_sum"] += cost * qty
                if not existing["name"] and name:
                    existing["name"] = name

    item_params = []
    active_keys: set[tuple[int, str | None]] = set()
    for key, agg in aggregated.items():
        total_qty = agg["quantity"]
        unit_price = (
            round(agg["price_weighted_sum"] / total_qty, 2)
            if total_qty > 0
            else round(agg["fallback_price"], 2)
        )
        unit_cost = (
            round(agg["cost_weighted_sum"] / total_qty, 4)
            if total_qty > 0
            else round(agg["fallback_cost"], 4)
        )
        active_keys.add(key)
        item_params.append({
            "sale_id": agg["sale_id"],
            "company_id": agg["company_id"],
            "code": agg["code"],
            "name": agg["name"],
            "quantity": total_qty,
            "price": unit_price,
            "cost": unit_cost,
        })

    if not item_params:
        return

    if is_postgres is None:
        is_postgres = _is_postgres_db(db)

    # Upsert in batches to stay within SQLite/PostgreSQL parameter limits.
    # ON CONFLICT targets the unique index uq_sale_items_sale_code (sale_id, code).
    # Fields belonging to the consolidation flow (real_commission, consolidated_at,
    # consolidation_upload_id) are never touched by this upsert.
    ITEM_BATCH_SIZE = 500 if is_postgres else 100
    distinct_op = "IS DISTINCT FROM" if is_postgres else "IS NOT"
    for i in range(0, len(item_params), ITEM_BATCH_SIZE):
        batch = item_params[i:i + ITEM_BATCH_SIZE]
        await db.execute(
            text(f"""
                INSERT INTO sale_items
                    (sale_id, company_id, code, name, quantity, price, cost,
                     real_commission, consolidated_at, consolidation_upload_id)
                VALUES
                    (:sale_id, :company_id, :code, :name, :quantity, :price, :cost,
                     NULL, NULL, NULL)
                ON CONFLICT (sale_id, code) DO UPDATE SET
                    name     = excluded.name,
                    quantity = excluded.quantity,
                    price    = excluded.price,
                    cost     = excluded.cost
                WHERE
                    sale_items.name {distinct_op} excluded.name
                    OR sale_items.quantity {distinct_op} excluded.quantity
                    OR sale_items.price {distinct_op} excluded.price
                    OR sale_items.cost {distinct_op} excluded.cost
            """),
            batch
        )

    # Prune stale non-consolidated items (e.g. ghost code='-1' after ERP SKU mapping)
    # whose (sale_id, code) no longer exists in the synced ERP order items.
    sale_ids_list = sorted(synced_sale_ids_with_items)
    stale_item_ids: list[int] = []
    select_existing_stmt = text(
        "SELECT id, sale_id, code FROM sale_items "
        "WHERE company_id = :company_id "
        "  AND real_commission IS NULL "
        "  AND sale_id IN :sale_ids"
    ).bindparams(bindparam("sale_ids", expanding=True))

    for i in range(0, len(sale_ids_list), ITEM_BATCH_SIZE):
        chunk = sale_ids_list[i:i + ITEM_BATCH_SIZE]
        rows = (
            await db.execute(
                select_existing_stmt,
                {"company_id": company_id, "sale_ids": chunk},
            )
        ).fetchall()
        for row in rows:
            if (row[1], row[2]) not in active_keys:
                stale_item_ids.append(row[0])

    if stale_item_ids:
        delete_stale_stmt = text(
            "DELETE FROM sale_items WHERE id IN :stale_ids"
        ).bindparams(bindparam("stale_ids", expanding=True))
        for i in range(0, len(stale_item_ids), ITEM_BATCH_SIZE):
            chunk = stale_item_ids[i:i + ITEM_BATCH_SIZE]
            await db.execute(delete_stale_stmt, {"stale_ids": chunk})


async def _update_daily_summary(db: AsyncSession, start_date: date, end_date: date, company_id: int):

    """
    Recalculate daily aggregates for the synced date range.
    Reads from local cache, not ERP.
    """
    params = {
        "company_id": company_id,
        "start_date": start_date,
        "end_date": end_date,
    }

    # The range is authoritative. Remove previous aggregates first so a day
    # whose last valid sale was cancelled does not keep stale revenue.
    await db.execute(
        text("""
            DELETE FROM daily_summary
            WHERE company_id = :company_id
              AND summary_date BETWEEN :start_date AND :end_date
        """),
        params,
    )

    # Query local sales cache
    result = await db.execute(
        text("""
            SELECT 
                issue_date,
                SUM(total_value) as total_revenue,
                COUNT(*) as total_orders,
                SUM(COALESCE(items_count, 0)) as total_items,
                SUM(COALESCE(total_cost, 0.0)) as total_cmv,
                SUM(COALESCE(difal_amount, 0.0)) as total_difal,
                channel,
                SUM(total_value) as channel_revenue,
                COUNT(*) as channel_volume
            FROM sales
            WHERE company_id = :company_id 
              AND issue_date BETWEEN :start_date AND :end_date
              AND UPPER(TRIM(COALESCE(status, ''))) NOT IN (
                  'NOTFOUND', 'TO_CONFIRM'
              )
              AND UPPER(TRIM(COALESCE(status, ''))) NOT LIKE '%CANCEL%'
              AND UPPER(TRIM(COALESCE(status, ''))) NOT LIKE '%REFUND%'
              AND UPPER(TRIM(COALESCE(status, ''))) NOT LIKE '%REEMBOLS%'
              AND UPPER(TRIM(COALESCE(status, ''))) NOT LIKE '%RETURN%'
              AND UPPER(TRIM(COALESCE(status, ''))) NOT LIKE '%DEVOLV%'
              AND UPPER(TRIM(COALESCE(status, ''))) NOT LIKE '%ESTORN%'
            GROUP BY issue_date, channel
        """),
        params,
    )

    rows = result.fetchall()
    
    # Aggregate by date
    daily_data = {}
    for row in rows:
        d = row[0]  # issue_date
        if d not in daily_data:
            daily_data[d] = {
                "total_revenue": 0.0,
                "total_orders": 0,
                "total_items": 0,
                "total_cmv": 0.0,
                "total_difal": 0.0,
                "channels": {}
            }
        daily_data[d]["total_revenue"] += float(row[1] or 0)
        daily_data[d]["total_orders"] += int(row[2] or 0)
        daily_data[d]["total_items"] += int(row[3] or 0)
        daily_data[d]["total_cmv"] += float(row[4] or 0)
        daily_data[d]["total_difal"] += float(row[5] or 0)
        
        ch_name = str(row[6] or "Outros").strip()
        daily_data[d]["channels"][ch_name] = {
            "revenue": float(row[7] or 0),
            "volume": int(row[8] or 0),
        }
    
    # Upsert daily summaries
    for d, data in daily_data.items():
        avg_ticket = data["total_revenue"] / data["total_orders"] if data["total_orders"] > 0 else 0
        channel_json = json.dumps(data["channels"], ensure_ascii=False)
        
        await db.execute(
            text("""
                INSERT INTO daily_summary (
                    company_id, summary_date, total_revenue, total_orders,
                    total_items, total_cmv, total_difal,
                    avg_ticket, channel_breakdown, synced_at
                )
                VALUES (
                    :company_id, :summary_date, :total_revenue, :total_orders,
                    :total_items, :total_cmv, :total_difal,
                    :avg_ticket, :channel_breakdown, :synced_at
                )
                ON CONFLICT (company_id, summary_date) DO UPDATE SET
                    total_revenue = :total_revenue,
                    total_orders = :total_orders,
                    total_items = :total_items,
                    total_cmv = :total_cmv,
                    total_difal = :total_difal,
                    avg_ticket = :avg_ticket,
                    channel_breakdown = :channel_breakdown,
                    synced_at = :synced_at
            """),
            {
                "company_id": company_id,
                "summary_date": d,
                "total_revenue": data["total_revenue"],
                "total_orders": data["total_orders"],
                "total_items": data["total_items"],
                "total_cmv": data["total_cmv"],
                "total_difal": data["total_difal"],
                "avg_ticket": avg_ticket,
                "channel_breakdown": channel_json,
                "synced_at": utcnow()
            }
        )



async def get_sync_status(company_id: Optional[int] = None) -> dict:
    """Get current sync status for API endpoint."""
    from app.core.scheduler import get_next_sync_time
    
    next_sync = get_next_sync_time()
    
    async for db in get_async_session():
        try:
            # Get last sync time from sales table
            query = "SELECT MAX(synced_at) FROM sales"
            params = {}
            if company_id:
                query += " WHERE company_id = :company_id"
                params["company_id"] = company_id

            result = await db.execute(text(query), params)
            last_sync = result.scalar()

            if not last_sync:
                summary_query = "SELECT MAX(synced_at) FROM daily_summary"
                if company_id:
                    summary_query += " WHERE company_id = :company_id"
                result = await db.execute(text(summary_query), params)
                last_sync = result.scalar()
            
            # Get total cached records
            count_query = "SELECT COUNT(*) FROM sales"
            if company_id:
                count_query += " WHERE company_id = :company_id"
            result = await db.execute(text(count_query), params)
            total_cached = result.scalar() or 0

            last_sync_iso = None
            if last_sync:
                if hasattr(last_sync, 'tzinfo') and last_sync.tzinfo is not None:
                    last_sync_iso = last_sync.isoformat()
                else:
                    last_sync_iso = last_sync.isoformat() + "Z"

            next_sync_iso = None
            if next_sync:
                if hasattr(next_sync, 'tzinfo') and next_sync.tzinfo is not None:
                    next_sync_iso = next_sync.isoformat()
                else:
                    next_sync_iso = next_sync.isoformat() + "Z"
            
            return {
                "last_sync": last_sync_iso,
                "next_sync": next_sync_iso,
                "total_cached_sales": total_cached,
                "status": "healthy"
            }
        except Exception:
            # Tables might not exist yet
            return {
                "last_sync": None,
                "next_sync": next_sync.isoformat() + "Z" if next_sync else None,
                "total_cached_sales": 0,
                "status": "no_data"
            }
        break


async def resync_recent_sales(company_id: int, months: int = 2) -> int:
    """
    Re-sync the last N months of sales **including cancelled orders**.

    This is the ghost-sales detection pass: because the regular sync filters
    out cancelled orders at query time, any sale cancelled after its initial
    sync never gets its local status updated.  This job fetches the same
    period without the cancellation filter so that:
      - Rows that became cancelled get their ``status`` updated locally.
      - No new duplicates are created (upsert on company_id + erp_order_id).
      - Rows already consolidated (real_commission set) are preserved — the
        sale_items upsert only deletes non-consolidated rows.

    Returns the number of sales rows processed.
    """
    end_date = date.today()
    # Go back to the 1st of the month N months ago
    start_month = end_date.month - months
    start_year = end_date.year + start_month // 12
    start_month = start_month % 12 or 12
    start_date = date(start_year, start_month, 1)

    log.info(
        "resync_recent_started",
        company_id=company_id,
        start_date=str(start_date),
        end_date=str(end_date),
    )

    return await sync_sales_range(
        company_id=company_id,
        start_date=start_date,
        end_date=end_date,
        include_cancellations=True,
    )
