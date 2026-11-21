from collections import defaultdict
from datetime import date
from typing import Any

from sqlalchemy import exists, func, or_, text
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.company import Company, UserCompany
from app.modules.auth.models import TeamCompany, TeamMember
from app.modules.bot_query.constants import (
    MAX_INVENTORY_ROWS,
)
from app.modules.inventory.models import Inventory
from app.modules.sales.ads_service import AdsService
from app.modules.sales.margin_engine import is_valid_sale_status
from app.modules.sales.models import (
    AdSpend,
    AdsProductGroup,
    AdsProductGroupItem,
    Sale,
    SaleItem,
)

async def list_authorized_companies(
    db: AsyncSession,
    *,
    user: dict[str, Any],
) -> dict[str, Any]:
    """List active companies accessible to the authenticated Clerk/Pareto user."""
    user_id = str(user.get("id") or "").strip()
    if not user_id:
        return {"companies": [], "count": 0, "read_only": True}

    is_superuser = bool(user.get("is_superuser"))
    stmt = select(Company).where(Company.is_active == True)  # noqa: E712
    if not is_superuser:
        direct_access = exists(
            select(1)
            .select_from(UserCompany)
            .where(
                UserCompany.user_id == user_id,
                UserCompany.company_id == Company.id,
            )
        )
        team_access = exists(
            select(1)
            .select_from(TeamCompany)
            .join(TeamMember, TeamMember.team_id == TeamCompany.team_id)
            .where(
                TeamCompany.company_id == Company.id,
                TeamMember.user_id == user_id,
            )
        )
        stmt = stmt.where(or_(direct_access, team_access))

    rows = (await db.execute(stmt.order_by(Company.name))).scalars().all()
    companies = [
        {
            "id": int(row.id),
            "slug": row.slug,
            "name": row.name,
            "trading_name": row.trading_name,
        }
        for row in rows
        if row.id is not None
    ]
    return {"companies": companies, "count": len(companies), "read_only": True}


async def _has_ads_group_tables(db: AsyncSession) -> bool:
    """Verify via read-only SELECT whether ads product-group tables exist in the active DB."""
    conn = await db.connection()
    if conn.dialect.name == "sqlite":
        row = (
            await db.execute(
                text(
                    "SELECT 1 FROM sqlite_master WHERE type = 'table' "
                    "AND name IN ('ads_product_groups', 'ads_product_group_items')"
                )
            )
        ).first()
        return row is not None
    return True


async def _load_voltage_group_members(
    db: AsyncSession,
    company_id: int,
    skus: list[str],
) -> dict[str, list[str]]:
    """Map each SKU to sorted non-campaign AdsProductGroup sibling SKUs (e.g. 127V/220V)."""
    clean_skus = sorted({s.strip() for s in skus if s and s.strip()})
    if not clean_skus or not await _has_ads_group_tables(db):
        return {}

    group_rows = (
        await db.execute(
            select(AdsProductGroup.id)
            .join(AdsProductGroupItem, AdsProductGroupItem.group_id == AdsProductGroup.id)
            .where(
                AdsProductGroup.company_id == company_id,
                AdsProductGroupItem.company_id == company_id,
                func.trim(AdsProductGroupItem.product_sku).in_(clean_skus),
                ~func.coalesce(AdsProductGroup.code, "").startswith("CAMP-"),
            )
            .distinct()
        )
    ).scalars().all()
    if not group_rows:
        return {}

    item_rows = (
        await db.execute(
            select(
                AdsProductGroupItem.group_id,
                func.trim(AdsProductGroupItem.product_sku),
                AdsProductGroupItem.is_primary,
            )
            .where(
                AdsProductGroupItem.company_id == company_id,
                AdsProductGroupItem.group_id.in_(group_rows),
            )
        )
    ).all()

    members_by_group: dict[int, list[str]] = defaultdict(list)
    for gid, m_sku, _ in item_rows:
        if m_sku and m_sku not in members_by_group[gid]:
            members_by_group[gid].append(m_sku)

    sku_to_members: dict[str, list[str]] = {}
    for gid, m_sku, _ in item_rows:
        if m_sku in clean_skus and gid in members_by_group:
            merged = sorted(set(sku_to_members.get(m_sku, [])) | set(members_by_group[gid]))
            sku_to_members[m_sku] = merged
    return sku_to_members


async def query_company(
    db: AsyncSession,
    *,
    company_id: int,
    start_date: date,
    end_date: date,
    channel: str | None = None,
    sku: str | None = None,
    inventory_limit: int = MAX_INVENTORY_ROWS,
) -> dict:
    sku = sku.strip() if sku is not None else None
    raw_channel = channel.strip().upper() if channel else None
    norm_channel = (
        (AdsService._normalize_marketplace(raw_channel) or raw_channel)
        if raw_channel
        else None
    )

    material_id = None
    target_skus: list[str] = [sku] if sku else []
    target_material_ids: list[Any] = []
    sku_link_status = "not_requested"
    if sku:
        material_ids = (
            await db.execute(
                select(Inventory.material_id)
                .where(
                    Inventory.company_id == company_id,
                    func.trim(Inventory.sku) == sku,
                )
                .distinct()
                .limit(2)
            )
        ).scalars().all()
        sku_link_status = (
            "linked"
            if len(material_ids) == 1
            else (
                "missing_inventory_mapping"
                if not material_ids
                else "ambiguous_inventory_mapping"
            )
        )
        if len(material_ids) == 1:
            material_id = material_ids[0]
            group_map = await _load_voltage_group_members(db, company_id, [sku])
            target_skus = group_map.get(sku) or [sku]
            if len(target_skus) > 1:
                resolved_mids = (
                    await db.execute(
                        select(Inventory.material_id)
                        .where(
                            Inventory.company_id == company_id,
                            func.trim(Inventory.sku).in_(target_skus),
                        )
                        .distinct()
                    )
                ).scalars().all()
                target_material_ids = [mid for mid in resolved_mids if mid is not None]
            if not target_material_ids:
                target_material_ids = [material_id]

    spend_stmt = select(AdSpend).where(
        AdSpend.company_id == company_id,
        AdSpend.spend_date >= start_date,
        AdSpend.spend_date <= end_date,
    )
    if target_skus:
        spend_stmt = spend_stmt.where(func.trim(AdSpend.product_sku).in_(target_skus))
    all_spend_rows = list((await db.execute(spend_stmt)).scalars().all())
    if norm_channel:
        filtered_spend_rows = [
            r
            for r in all_spend_rows
            if (
                AdsService._normalize_marketplace(r.marketplace)
                or AdsService._normalize_marketplace(r.channel)
                or (r.channel or "").strip().upper()
            )
            == norm_channel
        ]
    else:
        filtered_spend_rows = all_spend_rows

    spend = sum(float(r.spent or 0.0) for r in filtered_spend_rows)
    ads_revenue = sum(float(r.revenue or 0.0) for r in filtered_spend_rows)
    orders_with_ads = sum(int(r.orders_with_ads or 0) for r in filtered_spend_rows)
    spend_rows = len(filtered_spend_rows)
    ads_updated_at = max((r.updated_at for r in filtered_spend_rows if r.updated_at), default=None)

    sales_rows_raw = (
        await db.execute(
            select(Sale).where(
                Sale.company_id == company_id,
                Sale.issue_date >= start_date,
                Sale.issue_date <= end_date,
                is_valid_sale_status(),
            )
        )
    ).scalars().all()
    matching_sales = (
        [
            s
            for s in sales_rows_raw
            if (
                AdsService._normalize_marketplace(s.channel)
                or (s.channel or "").strip().upper()
            )
            == norm_channel
        ]
        if norm_channel
        else list(sales_rows_raw)
    )
    matching_sale_ids = [s.id for s in matching_sales if s.id is not None]
    sale_by_id = {s.id: s for s in matching_sales if s.id is not None}

    if sku:
        if material_id is not None and matching_sale_ids:
            target_code_strs = [str(mid).strip() for mid in target_material_ids]
            item_rows = (
                await db.execute(
                    select(SaleItem.sale_id, SaleItem.quantity, SaleItem.price).where(
                        SaleItem.company_id == company_id,
                        SaleItem.sale_id.in_(matching_sale_ids),
                        func.trim(SaleItem.code).in_(target_code_strs),
                    )
                )
            ).all()
            sales_revenue = sum(float(q or 0.0) * float(p or 0.0) for _, q, p in item_rows)
            distinct_sale_ids = {sid for sid, _, _ in item_rows}
            sales_count = len(distinct_sale_ids)
            sales_updated_at = max(
                (sale_by_id[sid].synced_at for sid in distinct_sale_ids if sale_by_id[sid].synced_at),
                default=None,
            )
        elif material_id is not None:
            sales_revenue = 0.0
            sales_count = 0
            sales_updated_at = None
        else:
            sales_revenue = None
            sales_count = None
            sales_updated_at = None
    else:
        sales_revenue = sum(float(s.total_value or 0.0) for s in matching_sales)
        sales_count = len(matching_sales)
        sales_updated_at = max((s.synced_at for s in matching_sales if s.synced_at), default=None)
    linked_sales_revenue = sales_revenue if sku else None

    # Compute Pareto ERP-anchored Ads revenue & ACOS using the same _reconcile_ads_revenue engine as the UI
    pareto_attributed_revenue = 0.0
    if filtered_spend_rows and any(int(r.orders_with_ads or 0) > 0 for r in filtered_spend_rows) and matching_sale_ids:
        spend_skus = sorted({r.product_sku.strip() for r in filtered_spend_rows if r.product_sku})
        group_members_map = await _load_voltage_group_members(db, company_id, spend_skus)
        spend_groups: dict[tuple, dict[date, int]] = defaultdict(lambda: defaultdict(int))
        for r in filtered_spend_rows:
            c_sku = r.product_sku.strip()
            members = tuple(group_members_map.get(c_sku) or [c_sku])
            r_mkt = (
                AdsService._normalize_marketplace(r.marketplace)
                or AdsService._normalize_marketplace(r.channel)
                or "GLOBAL"
            )
            spend_groups[(members, r_mkt)][AdsService._normalize_sale_date(r.spend_date)] += int(
                r.orders_with_ads or 0
            )
        all_tracked_skus = sorted({m for members, _ in spend_groups for m in members})
        inv_map_rows = (
            await db.execute(
                select(func.trim(Inventory.sku), Inventory.material_id).where(
                    Inventory.company_id == company_id,
                    func.trim(Inventory.sku).in_(all_tracked_skus),
                )
            )
        ).all()
        mat_to_sku = {str(mid): m_sku for m_sku, mid in inv_map_rows if mid is not None and m_sku}
        tracked_codes = set(all_tracked_skus) | set(mat_to_sku.keys())
        tracked_items = (
            await db.execute(
                select(SaleItem.sale_id, func.trim(SaleItem.code), SaleItem.quantity, SaleItem.price).where(
                    SaleItem.company_id == company_id,
                    SaleItem.sale_id.in_(matching_sale_ids),
                    func.trim(SaleItem.code).in_(tracked_codes),
                )
            )
        ).all()
        tracked_sale_ids = sorted({sid for sid, _, _, _ in tracked_items})
        sale_items_raw_sum: dict[int, float] = {}
        if tracked_sale_ids:
            sum_rows = (
                await db.execute(
                    select(SaleItem.sale_id, func.sum(SaleItem.quantity * SaleItem.price))
                    .where(
                        SaleItem.company_id == company_id,
                        SaleItem.sale_id.in_(tracked_sale_ids),
                    )
                    .group_by(SaleItem.sale_id)
                )
            ).all()
            sale_items_raw_sum = {int(sid): float(s_sum or 0.0) for sid, s_sum in sum_rows}
        valid_sku_orders: dict[tuple, set[int]] = defaultdict(set)
        valid_sku_revenue: dict[tuple, float] = defaultdict(float)
        for sid, code_str, qty, price in tracked_items:
            s_obj = sale_by_id.get(sid)
            if not s_obj or not code_str:
                continue
            sku_match = code_str if code_str in all_tracked_skus else mat_to_sku.get(code_str)
            if not sku_match:
                continue
            s_mkt = AdsService._normalize_marketplace(s_obj.channel) or "GLOBAL"
            s_dt = AdsService._normalize_sale_date(s_obj.issue_date)
            raw_rev = float(qty or 0.0) * float(price or 0.0)
            valid_sku_orders[(sku_match, s_mkt, s_dt)].add(sid)
            valid_sku_revenue[(sku_match, s_mkt, s_dt)] += AdsService._allocate_sale_item_revenue(
                s_obj, raw_rev, sale_items_raw_sum.get(int(sid), 0.0)
            )

        for (members, row_mkt), ads_orders_by_date in spend_groups.items():
            sale_dates = {
                dt
                for m_sku in members
                for (sku_k, mkt_k, dt) in valid_sku_orders
                if sku_k == m_sku and mkt_k == row_mkt
            }
            all_dates = sorted(set(ads_orders_by_date.keys()) | sale_dates)
            daily_points = [
                (
                    sum(valid_sku_revenue[(m_sku, row_mkt, d)] for m_sku in members),
                    len(set().union(*(valid_sku_orders[(m_sku, row_mkt, d)] for m_sku in members))),
                    ads_orders_by_date.get(d, 0),
                )
                for d in all_dates
            ]
            _, period_ads_rev = AdsService._reconcile_ads_revenue(daily_points)
            pareto_attributed_revenue += period_ads_rev
        pareto_attributed_revenue = round(pareto_attributed_revenue, 2)

    inventory_stmt = select(Inventory).where(Inventory.company_id == company_id)
    if sku:
        inventory_stmt = (
            inventory_stmt.where(Inventory.material_id.in_(target_material_ids))
            if target_material_ids
            else inventory_stmt.where(Inventory.material_id == material_id)
        )
    inventory_stmt = inventory_stmt.order_by(Inventory.id).limit(inventory_limit + 1)
    inventory_rows = list((await db.execute(inventory_stmt)).scalars().all())
    truncated = len(inventory_rows) > inventory_limit
    inventory_rows = inventory_rows[:inventory_limit]
    inventory_status = "unavailable" if sku and material_id is None else ("truncated" if truncated else ("available" if inventory_rows else "unknown"))

    acos = round(spend / ads_revenue * 100, 2) if ads_revenue > 0 else None
    pareto_acos = round(spend / pareto_attributed_revenue * 100, 2) if pareto_attributed_revenue > 0 else None
    tacos = round(spend / sales_revenue * 100, 2) if sales_revenue is not None and sales_revenue > 0 else None
    return {
        "company_id": company_id,
        "period": {"start": start_date.isoformat(), "end": end_date.isoformat(), "inclusive": True},
        "channel": raw_channel or "all_channels",
        "sku": sku,
        "ads": {
            "source": "ad_spend", "spend": round(spend, 2),
            "attributed_revenue": round(ads_revenue, 2),
            "platform_attributed_revenue": round(ads_revenue, 2),
            "pareto_attributed_revenue": pareto_attributed_revenue,
            "orders_with_ads": orders_with_ads,
            "spend_rows": spend_rows,
            "acos_percent": acos,
            "platform_acos_percent": acos,
            "pareto_acos_percent": pareto_acos,
            "last_updated_at": ads_updated_at.isoformat() if ads_updated_at else None,
            "acos_basis": (
                "AdSpend.spent / AdSpend.revenue * 100 (platform GMV; None when denominator is zero). "
                "For the Pareto UI ACOS anchored in valid ERP revenue proportional to orders_with_ads, "
                "use pareto_acos_percent / pareto_attributed_revenue."
            ),
            "status": "available" if spend_rows else "empty",
        },
        "sales": {
            "source": "sale_items" if sku else "sales.total_value", "revenue": round(sales_revenue, 2) if sales_revenue is not None else None, "valid_order_count": sales_count,
            "revenue_basis": "SUM(SaleItem.quantity * SaleItem.price) for exact mapped material_id; item revenue excludes order freight; valid statuses only" if sku else "SUM(Sale.total_value); valid statuses only; stored order total; freight treatment can vary by source",
            "tacos_percent": tacos,
            "last_updated_at": sales_updated_at.isoformat() if sales_updated_at else None,
            "tacos_basis": "AdSpend.spent / SUM(SaleItem.quantity * SaleItem.price) for exact mapped material_id * 100; item revenue excludes order freight" if sku else "AdSpend.spent / SUM(Sale.total_value) * 100; stored order total; freight treatment can vary by source",
            "sku_item_revenue": round(linked_sales_revenue, 2) if linked_sales_revenue is not None else None,
            "sku_link_status": sku_link_status,
            "status": "unavailable" if sales_count is None else ("available" if sales_count else "empty"),
        },
        "inventory": {
            "source": "inventory", "status": inventory_status, "truncated": truncated,
            "sku_link_status": sku_link_status,
            "scope": "current synchronized snapshot; independent of period and channel",
            "rows": [
                {"sku": row.sku.strip(), "product_name": row.product_name, "quantity": row.quantity,
                 "reserved": row.reserved, "synced_at": row.synced_at.isoformat() if row.synced_at else None}
                for row in inventory_rows
            ],
        },
        "read_only": True,
    }

