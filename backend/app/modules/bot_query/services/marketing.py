from datetime import date, timedelta
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import Session as SQLModelSession, select

from app.modules.audit.service import record_audit_event
from app.modules.bot_query.constants import MAX_PERIOD_DAYS
from app.modules.bot_query.services._common import (
    _json_safe,
    _normalize_optional_sku,
    _run_sync_sqlmodel,
)
from app.modules.sales.ads_group_service import AdsGroupService
from app.modules.sales.ads_guidance.service import AdsGuidanceService
from app.modules.sales.ads_safety_service import AdsSafetyService
from app.modules.sales.ads_service import AdsService
from app.modules.sales.ads_snapshot_service import AdsSnapshotService
from app.modules.sales.models import AdSpend
from app.modules.sales.schemas import (
    AdSpendCreate,
    AdSpendWeeklyCreate,
    AdsProductGroupCreate,
    AdsProductGroupItemCreate,
    AdsProductGroupItemUpdate,
    AdsProductGroupUpdate,
)

def _norm_marketing_channel(channel: str | None) -> str | None:
    if channel is None:
        return None
    clean = channel.strip().upper()
    if not clean:
        raise ValueError("channel não pode estar vazio.")
    return AdsService._normalize_marketplace(clean) or clean


def _pct_variation(current: float, previous: float) -> float | None:
    if previous > 0:
        return round((current - previous) / previous * 100, 1)
    if current > 0:
        return 100.0
    return None


def _summarize_marketing_grid(
    grid_rows: list[Any],
    *,
    start_date: date,
    end_date: date,
    norm_channel: str | None = None,
    include_daily: bool = True,
) -> dict[str, Any]:
    """Summarize AdsService.get_weekly_grid_range rows strictly inside [start_date, end_date]."""
    totals = {
        "budget": 0.0,
        "spend": 0.0,
        "pareto_ads_revenue": 0.0,
        "platform_ads_revenue": 0.0,
        "total_sales_revenue": 0.0,
        "orders_with_ads": 0,
        "total_orders": 0,
        "total_items": 0,
        "impressions": 0,
        "clicks": 0,
        "items_sold": 0,
        "add_to_cart": 0,
    }
    by_channel: dict[str, dict[str, Any]] = {}
    products_map: dict[str, dict[str, Any]] = {}
    group_channel_days: dict[tuple[tuple[str, ...], str, str], dict[date, dict[str, Any]]] = {}
    group_channel_primary_sku: dict[tuple[tuple[str, ...], str, str], str] = {}
    serialized_rows: list[dict[str, Any]] = []

    for row in grid_rows:
        row_mkt = (
            AdsService._normalize_marketplace(row.marketplace)
            or AdsService._normalize_marketplace(row.channel)
            or (row.channel or "GLOBAL").strip().upper()
        )
        if norm_channel and row_mkt != norm_channel:
            continue

        filtered_days = [d for d in row.days if start_date <= d.date <= end_date]
        if not filtered_days:
            continue

        row_budget = sum(float(d.budget or 0.0) for d in filtered_days)
        row_spent = sum(float(d.spent or 0.0) for d in filtered_days)
        _, row_pareto_rev = AdsService._reconcile_ads_revenue(
            [
                (
                    float(d.total_sales_revenue or 0.0),
                    int(d.total_orders or 0),
                    int(d.orders_with_ads or 0),
                )
                for d in filtered_days
            ]
        )
        row_plat_rev = sum(
            float(src.revenue or 0.0)
            for d in filtered_days
            for src in (d.sources or [])
        )
        row_sales_rev = sum(float(d.total_sales_revenue or 0.0) for d in filtered_days)
        row_ads_orders = sum(int(d.orders_with_ads or 0) for d in filtered_days)
        row_orders = sum(int(d.total_orders or 0) for d in filtered_days)
        row_items = sum(int(d.total_items or 0) for d in filtered_days)
        row_impr = sum(int(d.impressions or 0) for d in filtered_days)
        row_clicks = sum(int(d.clicks or 0) for d in filtered_days)
        row_items_sold = sum(int(d.items_sold or 0) for d in filtered_days)
        row_cart = sum(int(d.add_to_cart or 0) for d in filtered_days)

        # Preserve full-week slice if any activity exists or days fell in range
        has_period_activity = any(
            v > 0
            for v in (
                row_budget,
                row_spent,
                row_pareto_rev,
                row_plat_rev,
                row_sales_rev,
                row_ads_orders,
                row_orders,
                row_impr,
                row_clicks,
            )
        )
        if not has_period_activity:
            continue

        sku_key = (row.product_sku or "").strip()
        members_key = tuple(sorted(set(row.member_skus or [sku_key])))
        bucket_key = (members_key, row_mkt, sku_key)
        group_channel_primary_sku[bucket_key] = sku_key
        day_acc = group_channel_days.setdefault(bucket_key, {})
        for d in filtered_days:
            prev_pt = day_acc.get(d.date)
            if prev_pt is None:
                day_acc[d.date] = {
                    "sales_rev": float(d.total_sales_revenue or 0.0),
                    "total_orders": int(d.total_orders or 0),
                    "orders_with_ads": int(d.orders_with_ads or 0),
                }
            else:
                prev_pt["sales_rev"] = max(prev_pt["sales_rev"], float(d.total_sales_revenue or 0.0))
                prev_pt["total_orders"] = max(prev_pt["total_orders"], int(d.total_orders or 0))
                prev_pt["orders_with_ads"] += int(d.orders_with_ads or 0)

        totals["budget"] += row_budget
        totals["spend"] += row_spent
        totals["platform_ads_revenue"] += row_plat_rev
        totals["total_sales_revenue"] += row_sales_rev
        totals["orders_with_ads"] += row_ads_orders
        totals["total_orders"] += row_orders
        totals["total_items"] += row_items
        totals["impressions"] += row_impr
        totals["clicks"] += row_clicks
        totals["items_sold"] += row_items_sold
        totals["add_to_cart"] += row_cart

        ch = by_channel.setdefault(
            row_mkt,
            {
                "channel": row_mkt,
                "budget": 0.0,
                "spend": 0.0,
                "pareto_ads_revenue": 0.0,
                "platform_ads_revenue": 0.0,
                "total_sales_revenue": 0.0,
                "orders_with_ads": 0,
                "total_orders": 0,
                "impressions": 0,
                "clicks": 0,
                "items_sold": 0,
                "add_to_cart": 0,
                "products_count": 0,
            },
        )
        ch["budget"] += row_budget
        ch["spend"] += row_spent
        ch["platform_ads_revenue"] += row_plat_rev
        ch["total_sales_revenue"] += row_sales_rev
        ch["orders_with_ads"] += row_ads_orders
        ch["total_orders"] += row_orders
        ch["impressions"] += row_impr
        ch["clicks"] += row_clicks
        ch["items_sold"] += row_items_sold
        ch["add_to_cart"] += row_cart
        ch["products_count"] += 1

        prod = products_map.setdefault(
            sku_key,
            {
                "product_sku": sku_key,
                "product_name": row.product_name,
                "member_skus": list(row.member_skus or [sku_key]),
                "marketplaces": [],
                "budget": 0.0,
                "spend": 0.0,
                "pareto_ads_revenue": 0.0,
                "platform_ads_revenue": 0.0,
                "total_sales_revenue": 0.0,
                "orders_with_ads": 0,
                "total_orders": 0,
                "impressions": 0,
                "clicks": 0,
                "items_sold": 0,
                "add_to_cart": 0,
            },
        )
        prod["member_skus"] = sorted(set(prod["member_skus"]) | set(row.member_skus or [sku_key]))
        if row_mkt not in prod["marketplaces"]:
            prod["marketplaces"].append(row_mkt)
        prod["budget"] += row_budget
        prod["spend"] += row_spent
        prod["platform_ads_revenue"] += row_plat_rev
        prod["total_sales_revenue"] += row_sales_rev
        prod["orders_with_ads"] += row_ads_orders
        prod["total_orders"] += row_orders
        prod["impressions"] += row_impr
        prod["clicks"] += row_clicks
        prod["items_sold"] += row_items_sold
        prod["add_to_cart"] += row_cart

        row_dict = _json_safe(row.model_dump())
        row_dict["period_budget"] = round(row_budget, 2)
        row_dict["period_spent"] = round(row_spent, 2)
        row_dict["period_pareto_revenue"] = round(row_pareto_rev, 2)
        row_dict["period_platform_revenue"] = round(row_plat_rev, 2)
        row_dict["period_total_sales_revenue"] = round(row_sales_rev, 2)
        row_dict["period_orders_with_ads"] = row_ads_orders
        row_dict["period_total_orders"] = row_orders
        row_dict["period_acos"] = round(row_spent / row_pareto_rev * 100, 1) if row_pareto_rev > 0 else None
        row_dict["period_tacos"] = round(row_spent / row_sales_rev * 100, 1) if row_sales_rev > 0 else None
        if include_daily:
            row_dict["days"] = [d_dict for d_dict in row_dict["days"] if start_date.isoformat() <= d_dict["date"] <= end_date.isoformat()]
        else:
            row_dict["days"] = []
        serialized_rows.append(row_dict)

    # Reconcile period spillover across full [start_date, end_date] (even across Mon-Sun week boundaries)
    # so pareto_ads_revenue matches AdsService.get_dashboard / pareto_query.
    for (members_key, row_mkt, sku_key), day_acc in group_channel_days.items():
        pts = [
            (
                pt["sales_rev"],
                pt["total_orders"],
                pt["orders_with_ads"],
            )
            for _, pt in sorted(day_acc.items(), key=lambda kv: kv[0])
        ]
        _, reconciled_rev = AdsService._reconcile_ads_revenue(pts)
        totals["pareto_ads_revenue"] += reconciled_rev
        by_channel[row_mkt]["pareto_ads_revenue"] += reconciled_rev
        products_map[sku_key]["pareto_ads_revenue"] += reconciled_rev

    def _finalize_bucket(b: dict[str, Any]) -> dict[str, Any]:
        for money_key in ("budget", "spend", "pareto_ads_revenue", "platform_ads_revenue", "total_sales_revenue"):
            b[money_key] = round(b[money_key], 2)
        b["platform_orders_with_ads"] = int(b.get("orders_with_ads") or 0)
        b["erp_orders_count"] = int(b.get("total_orders") or 0)
        b["acos"] = round(b["spend"] / b["pareto_ads_revenue"] * 100, 1) if b["pareto_ads_revenue"] > 0 else None
        b["platform_acos"] = round(b["spend"] / b["platform_ads_revenue"] * 100, 1) if b["platform_ads_revenue"] > 0 else None
        b["tacos"] = round(b["spend"] / b["total_sales_revenue"] * 100, 1) if b["total_sales_revenue"] > 0 else None
        b["roas"] = round(b["pareto_ads_revenue"] / b["spend"], 2) if b["spend"] > 0 and b["pareto_ads_revenue"] > 0 else None
        return b

    return {
        "totals": _finalize_bucket(dict(totals)),
        "by_channel": [_finalize_bucket(b) for b in sorted(by_channel.values(), key=lambda x: x["channel"])],
        "products_summary": [_finalize_bucket(b) for b in sorted(products_map.values(), key=lambda x: x["spend"], reverse=True)],
        "rows": serialized_rows,
    }


_MARKETING_METRICS_BASIS = {
    "acos": "spend / pareto_ads_revenue * 100 (ERP order total_value including freight allocated proportionally across items for ad-attributed orders; matches /marketing UI)",
    "platform_acos": "spend / platform_ads_revenue * 100 (GMV/revenue reported by the ad platform)",
    "tacos": "spend / total_sales_revenue * 100 (ERP order total_value including freight allocated proportionally across items for the scope; matches pareto_query channel totals)",
    "orders_with_ads": "Alias for platform_orders_with_ads: ad-attributed conversions reported by marketplace Ads spreadsheets/APIs",
    "total_orders": "Alias for erp_orders_count: distinct valid ERP orders in Sale for the filtered SKU(s)/channel; platform conversions can exceed ERP day orders due to attribution windows or multi-item carts",
}


def _scoped_dashboard_kpis(
    company_dash: dict[str, Any],
    totals: dict[str, Any],
    *,
    norm_channel: str | None,
    sku_clean: str | None,
) -> dict[str, Any]:
    if norm_channel is None and sku_clean is None:
        return {**company_dash, "scope": "company"}
    budget = float(totals.get("budget") or 0.0)
    spend = float(totals.get("spend") or 0.0)
    ads_orders = int(totals.get("orders_with_ads") or 0)
    return {
        "scope": "filtered",
        "filtered_by": {"channel": norm_channel, "product_sku": sku_clean},
        "total_budget": budget,
        "total_spent": spend,
        "budget_utilization": round(spend / budget * 100, 1) if budget > 0 else 0.0,
        "roas": totals.get("roas"),
        "acos": totals.get("acos"),
        "platform_acos": totals.get("platform_acos"),
        "tacos": totals.get("tacos"),
        "cpa": round(spend / ads_orders, 2) if ads_orders > 0 else None,
        "pareto_ads_revenue": totals.get("pareto_ads_revenue", 0.0),
        "platform_ads_revenue": totals.get("platform_ads_revenue", 0.0),
        "shopee_reported_revenue": totals.get("platform_ads_revenue", 0.0),
        "total_sales_revenue": totals.get("total_sales_revenue", 0.0),
        "orders_with_ads": ads_orders,
        "platform_orders_with_ads": int(totals.get("platform_orders_with_ads") or ads_orders),
        "total_orders": int(totals.get("total_orders") or 0),
        "erp_orders_count": int(totals.get("erp_orders_count") or 0),
        "kpi_metadata": {
            "scope": "filtered",
            "source": "marketing_grid_totals",
            "channel": norm_channel,
            "product_sku": sku_clean,
        },
    }


async def get_company_marketing_dashboard(
    db: AsyncSession,
    *,
    company_id: int,
    start_date: date,
    end_date: date,
    compare_start_date: date | None = None,
    compare_end_date: date | None = None,
    channel: str | None = None,
    product_sku: str | None = None,
) -> dict[str, Any]:
    if start_date > end_date or (end_date - start_date).days >= MAX_PERIOD_DAYS:
        raise ValueError("Período inválido ou superior a 366 dias.")
    if (compare_start_date is None) != (compare_end_date is None):
        raise ValueError("compare_start_date e compare_end_date devem ser informados juntos.")
    if compare_start_date and compare_end_date and (
        compare_start_date > compare_end_date or (compare_end_date - compare_start_date).days >= MAX_PERIOD_DAYS
    ):
        raise ValueError("Período de comparação inválido ou superior a 366 dias.")

    sku_clean = _normalize_optional_sku(product_sku)
    norm_channel = _norm_marketing_channel(channel)

    def _load(sm: SQLModelSession) -> dict[str, Any]:
        dash = _json_safe(AdsService.get_dashboard(sm, company_id, start_date, end_date).model_dump())
        grid_rows = AdsService.get_weekly_grid_range(sm, company_id, start_date, end_date, product_sku=sku_clean)
        agg = _summarize_marketing_grid(
            grid_rows,
            start_date=start_date,
            end_date=end_date,
            norm_channel=norm_channel,
            include_daily=False,
        )
        scoped_kpis = _scoped_dashboard_kpis(
            dash,
            agg["totals"],
            norm_channel=norm_channel,
            sku_clean=sku_clean,
        )
        result: dict[str, Any] = {
            "company_id": company_id,
            "period": {"start": start_date.isoformat(), "end": end_date.isoformat(), "inclusive": True},
            "channel": norm_channel or "ALL",
            "sku": sku_clean,
            "dashboard_kpis": scoped_kpis,
            "company_dashboard_kpis": {**dash, "scope": "company"},
            "period_totals": agg["totals"],
            "by_channel": agg["by_channel"],
            "products_summary": agg["products_summary"],
            "metrics_basis": _MARKETING_METRICS_BASIS,
            "read_only": True,
        }
        if compare_start_date and compare_end_date:
            prev_dash = _json_safe(AdsService.get_dashboard(sm, company_id, compare_start_date, compare_end_date).model_dump())
            prev_grid = AdsService.get_weekly_grid_range(sm, company_id, compare_start_date, compare_end_date, product_sku=sku_clean)
            prev_agg = _summarize_marketing_grid(
                prev_grid,
                start_date=compare_start_date,
                end_date=compare_end_date,
                norm_channel=norm_channel,
                include_daily=False,
            )
            cur_t = agg["totals"]
            prev_t = prev_agg["totals"]
            result["comparison"] = {
                "period": {"start": compare_start_date.isoformat(), "end": compare_end_date.isoformat(), "inclusive": True},
                "dashboard_kpis": _scoped_dashboard_kpis(
                    prev_dash,
                    prev_t,
                    norm_channel=norm_channel,
                    sku_clean=sku_clean,
                ),
                "company_dashboard_kpis": {**prev_dash, "scope": "company"},
                "period_totals": prev_t,
                "variations_percent": {
                    "spend": _pct_variation(cur_t["spend"], prev_t["spend"]),
                    "pareto_ads_revenue": _pct_variation(cur_t["pareto_ads_revenue"], prev_t["pareto_ads_revenue"]),
                    "orders_with_ads": _pct_variation(cur_t["orders_with_ads"], prev_t["orders_with_ads"]),
                    "acos": _pct_variation(cur_t["acos"], prev_t["acos"]) if cur_t["acos"] is not None and prev_t["acos"] is not None else None,
                    "tacos": _pct_variation(cur_t["tacos"], prev_t["tacos"]) if cur_t["tacos"] is not None and prev_t["tacos"] is not None else None,
                },
            }
        return result

    return await _run_sync_sqlmodel(db, _load)


async def get_company_marketing_grid(
    db: AsyncSession,
    *,
    company_id: int,
    start_date: date,
    end_date: date,
    product_sku: str | None = None,
    channel: str | None = None,
    include_daily: bool = True,
) -> dict[str, Any]:
    if start_date > end_date or (end_date - start_date).days >= MAX_PERIOD_DAYS:
        raise ValueError("Período inválido ou superior a 366 dias.")
    sku_clean = _normalize_optional_sku(product_sku)
    norm_channel = _norm_marketing_channel(channel)

    def _load(sm: SQLModelSession) -> dict[str, Any]:
        grid_rows = AdsService.get_weekly_grid_range(sm, company_id, start_date, end_date, product_sku=sku_clean)
        agg = _summarize_marketing_grid(
            grid_rows,
            start_date=start_date,
            end_date=end_date,
            norm_channel=norm_channel,
            include_daily=include_daily,
        )
        return {
            "company_id": company_id,
            "period": {"start": start_date.isoformat(), "end": end_date.isoformat(), "inclusive": True},
            "channel": norm_channel or "ALL",
            "sku": sku_clean,
            "totals": agg["totals"],
            "by_channel": agg["by_channel"],
            "products_summary": agg["products_summary"],
            "rows": agg["rows"],
            "count": len(agg["rows"]),
            "read_only": True,
        }

    return await _run_sync_sqlmodel(db, _load)


async def list_company_marketing_groups(
    db: AsyncSession,
    *,
    company_id: int,
    channel: str | None = None,
    status: str | None = None,
    include_items: bool = True,
) -> dict[str, Any]:
    norm_channel = _norm_marketing_channel(channel)
    clean_status = status.strip() if status and status.strip() else None

    def _load(sm: SQLModelSession) -> list[dict[str, Any]]:
        groups = AdsGroupService.list_groups(sm, company_id, channel=norm_channel, status=clean_status)
        output: list[dict[str, Any]] = []
        for g in groups:
            row = _json_safe(g.model_dump())
            if include_items and g.id is not None:
                items = AdsGroupService.list_group_items(sm, company_id, g.id)
                row["items"] = [_json_safe(it.model_dump()) for it in items]
            else:
                row["items"] = []
            output.append(row)
        return output

    groups_data = await _run_sync_sqlmodel(db, _load)
    return {
        "company_id": company_id,
        "groups": groups_data,
        "count": len(groups_data),
        "read_only": True,
    }


async def get_company_marketing_guidance(
    db: AsyncSession,
    *,
    company_id: int,
    sku: str | None = None,
    channel: str = "geral",
    period: str | None = None,
    include_safety_profiles: bool = True,
    window_days: int = 90,
    include_daily_snapshots: bool = False,
    start_date: date | None = None,
    end_date: date | None = None,
) -> dict[str, Any]:
    sku_clean = _normalize_optional_sku(sku)
    period_str = (period or date.today().strftime("%Y-%m")).strip()
    channel_clean = (channel or "geral").strip() or "geral"

    if sku_clean:
        guidance = [(await AdsGuidanceService.get_guidance_for_sku_async(
            db=db,
            company_id=company_id,
            sku=sku_clean,
            channel=channel_clean,
            period=period_str,
        )).to_dict()]
    else:
        guidance = [
            item.to_dict()
            for item in await AdsGuidanceService.list_guidance_async(
                db=db,
                company_id=company_id,
                channel=channel_clean,
                period=period_str,
            )
        ]

    safety_profiles: list[dict[str, Any]] = []
    daily_snapshots: list[dict[str, Any]] = []
    if include_safety_profiles or include_daily_snapshots:
        safety_channel = None if channel_clean.lower() == "geral" else _norm_marketing_channel(channel_clean)

        def _load_extra(sm: SQLModelSession) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
            sp: list[dict[str, Any]] = []
            snaps: list[dict[str, Any]] = []
            if include_safety_profiles:
                sp = [
                    _json_safe(item.model_dump())
                    for item in AdsSafetyService.list_profiles(
                        session=sm,
                        company_id=company_id,
                        window_days=window_days,
                        product_sku=sku_clean,
                        channel=safety_channel,
                    )
                ]
            if include_daily_snapshots:
                today = date.today()
                sd = start_date or today.replace(day=1)
                ed = end_date or today
                if sd > ed or (ed - sd).days >= MAX_PERIOD_DAYS:
                    raise ValueError("Período de snapshots inválido ou superior a 366 dias.")
                snaps = [
                    _json_safe(item.model_dump())
                    for item in AdsSnapshotService.list_daily_snapshots(
                        session=sm,
                        company_id=company_id,
                        start_date=sd,
                        end_date=ed,
                        product_sku=sku_clean,
                        channel=safety_channel,
                        refresh=False,
                        commit=False,
                    )
                ]
            return sp, snaps

        safety_profiles, daily_snapshots = await _run_sync_sqlmodel(db, _load_extra)

    return {
        "company_id": company_id,
        "period": period_str,
        "channel": channel_clean,
        "sku": sku_clean,
        "guidance": _json_safe(guidance),
        "safety_profiles": safety_profiles,
        "daily_snapshots": daily_snapshots,
        "read_only": True,
    }


async def upsert_company_marketing_spend(
    db: AsyncSession,
    *,
    company_id: int,
    actor: dict[str, Any],
    mode: str,
    entries: list[dict[str, Any]] | None = None,
    weekly_entry: dict[str, Any] | None = None,
    request_id: str | None = None,
) -> dict[str, Any]:
    if mode not in {"daily", "weekly"}:
        raise ValueError("mode deve ser 'daily' ou 'weekly'.")

    if mode == "weekly":
        if not weekly_entry:
            raise ValueError("weekly_entry é obrigatório quando mode='weekly'.")
        validated_weekly = AdSpendWeeklyCreate.model_validate(weekly_entry)
        rows = await _run_sync_sqlmodel(
            db,
            lambda sm: [
                _json_safe(r.model_dump())
                for r in AdsService.upsert_weekly(sm, company_id, validated_weekly, commit=False)
            ],
        )
        audit_changes = {
            "mode": "weekly",
            "product_sku": validated_weekly.product_sku.strip(),
            "channel": validated_weekly.channel,
            "week_start_date": str(validated_weekly.week_start_date)[:10],
            "weekly_budget": validated_weekly.weekly_budget,
            "weekly_spent": validated_weekly.weekly_spent,
            "affected_rows": len(rows),
        }
        label = validated_weekly.product_sku.strip()
    else:
        if not entries:
            raise ValueError("entries é obrigatório quando mode='daily'.")
        validated_entries = [AdSpendCreate.model_validate(e) for e in entries]
        rows = await _run_sync_sqlmodel(
            db,
            lambda sm: [
                _json_safe(r.model_dump())
                for r in AdsService.upsert_batch(sm, company_id, validated_entries, commit=False)
            ],
        )
        skus = sorted({e.product_sku.strip() for e in validated_entries if e.product_sku})
        audit_changes = {
            "mode": "daily",
            "sku_count": len(skus),
            "sku_sample": skus[:20],
            "affected_rows": len(rows),
        }
        label = skus[0] if len(skus) == 1 else f"{len(skus)} SKUs"

    record_audit_event(
        db,
        company_id=company_id,
        actor_type="agent",
        actor_id=actor["id"],
        action="mcp.marketing.spend_upserted",
        entity_type="ad_spend",
        entity_label_snapshot=label,
        changes=audit_changes,
        source_client="mcp",
        request_id=request_id,
    )
    await db.commit()
    return {
        "company_id": company_id,
        "mode": mode,
        "records": rows,
        "count": len(rows),
        "read_only": False,
    }


async def delete_company_marketing_spend(
    db: AsyncSession,
    *,
    company_id: int,
    actor: dict[str, Any],
    spend_id: int | None = None,
    product_sku: str | None = None,
    channel: str | None = None,
    week_start_date: date | None = None,
    ads_group_id: int | None = None,
    confirm_import_managed: bool = False,
    request_id: str | None = None,
) -> dict[str, Any]:
    if spend_id is None and not (product_sku and channel and week_start_date):
        raise ValueError("Informe spend_id ou (product_sku, channel, week_start_date).")

    def _delete(sm: SQLModelSession) -> dict[str, Any]:
        if spend_id is not None:
            rec = sm.get(AdSpend, spend_id)
            if not rec or rec.company_id != company_id:
                raise LookupError("Registro de AdSpend não encontrado.")
            if rec.import_managed and not confirm_import_managed:
                raise ValueError(
                    "Registro gerenciado por importação (import_managed=True). "
                    "Defina confirm_import_managed=True para excluir explicitamente."
                )
            ok = AdsService.delete_spend(sm, company_id, spend_id, commit=False)
            return {
                "deleted_count": 1 if ok else 0,
                "label": rec.product_sku.strip(),
                "changes": {"mode": "single", "spend_id": spend_id, "product_sku": rec.product_sku.strip()},
            }

        assert product_sku and channel and week_start_date
        clean_sku = product_sku.strip()
        ws = week_start_date
        we = ws + timedelta(days=6)
        existing_managed = sm.execute(
            select(AdSpend).where(
                AdSpend.company_id == company_id,
                AdSpend.channel == AdsService._resolve_channel(None, channel),
                AdSpend.spend_date >= ws,
                AdSpend.spend_date <= we,
                AdSpend.import_managed == True,  # noqa: E712
            )
        ).scalars().all()
        if existing_managed and not confirm_import_managed:
            matched_managed = [r for r in existing_managed if r.product_sku.strip() == clean_sku or ads_group_id]
            if matched_managed:
                raise ValueError(
                    "Há registros gerenciados por importação (import_managed=True) nesta semana. "
                    "Defina confirm_import_managed=True para excluir explicitamente."
                )
        deleted_count = AdsService.delete_weekly(
            sm,
            company_id,
            clean_sku,
            channel,
            ws,
            ads_group_id=ads_group_id,
            commit=False,
        )
        return {
            "deleted_count": deleted_count,
            "label": clean_sku,
            "changes": {
                "mode": "weekly",
                "product_sku": clean_sku,
                "channel": channel,
                "week_start_date": ws.isoformat(),
                "ads_group_id": ads_group_id,
                "deleted_count": deleted_count,
            },
        }

    result = await _run_sync_sqlmodel(db, _delete)
    record_audit_event(
        db,
        company_id=company_id,
        actor_type="agent",
        actor_id=actor["id"],
        action="mcp.marketing.spend_deleted",
        entity_type="ad_spend",
        entity_label_snapshot=result["label"],
        changes=result["changes"],
        source_client="mcp",
        request_id=request_id,
    )
    await db.commit()
    return {
        "company_id": company_id,
        "deleted_count": result["deleted_count"],
        "read_only": False,
    }


async def manage_company_marketing_group(
    db: AsyncSession,
    *,
    company_id: int,
    actor: dict[str, Any],
    action: str,
    group_id: int | None = None,
    item_id: int | None = None,
    payload: dict[str, Any] | None = None,
    request_id: str | None = None,
) -> dict[str, Any]:
    data = payload or {}

    def _run(sm: SQLModelSession) -> dict[str, Any]:
        if action == "create_group":
            grp = AdsGroupService.create_group(sm, company_id, AdsProductGroupCreate.model_validate(data), commit=False)
            return {"entity_id": grp.id, "label": grp.code, "result": _json_safe(grp.model_dump())}
        if action == "update_group":
            if group_id is None:
                raise ValueError("group_id é obrigatório para update_group.")
            grp = AdsGroupService.update_group(sm, company_id, group_id, AdsProductGroupUpdate.model_validate(data), commit=False)
            return {"entity_id": grp.id, "label": grp.code, "result": _json_safe(grp.model_dump())}
        if action == "delete_group":
            if group_id is None:
                raise ValueError("group_id é obrigatório para delete_group.")
            ok = AdsGroupService.delete_group(sm, company_id, group_id, commit=False)
            if not ok:
                raise LookupError("Grupo ADS não encontrado.")
            return {"entity_id": group_id, "label": str(group_id), "result": {"deleted": True, "group_id": group_id}}
        if action == "add_item":
            if group_id is None:
                raise ValueError("group_id é obrigatório para add_item.")
            item = AdsGroupService.add_group_item(sm, company_id, group_id, AdsProductGroupItemCreate.model_validate(data), commit=False)
            return {"entity_id": item.id, "label": item.product_sku, "result": _json_safe(item.model_dump())}
        if action == "update_item":
            if item_id is None:
                raise ValueError("item_id é obrigatório para update_item.")
            item = AdsGroupService.update_group_item(sm, company_id, item_id, AdsProductGroupItemUpdate.model_validate(data), commit=False)
            return {"entity_id": item.id, "label": item.product_sku, "result": _json_safe(item.model_dump())}
        if action == "delete_item":
            if item_id is None:
                raise ValueError("item_id é obrigatório para delete_item.")
            ok = AdsGroupService.delete_group_item(sm, company_id, item_id, commit=False)
            if not ok:
                raise LookupError("Item do grupo ADS não encontrado.")
            return {"entity_id": item_id, "label": str(item_id), "result": {"deleted": True, "item_id": item_id}}
        raise ValueError(f"action inválida para grupo: {action}")

    res = await _run_sync_sqlmodel(db, _run)
    record_audit_event(
        db,
        company_id=company_id,
        actor_type="agent",
        actor_id=actor["id"],
        action=f"mcp.marketing.{action}",
        entity_type="ads_product_group" if "group" in action else "ads_product_group_item",
        entity_id=res["entity_id"],
        entity_label_snapshot=res["label"],
        changes={"action": action, "group_id": group_id, "item_id": item_id, "payload": _json_safe(data)},
        source_client="mcp",
        request_id=request_id,
    )
    await db.commit()
    return {
        "company_id": company_id,
        "action": action,
        "data": res["result"],
        "read_only": False,
    }


async def reprocess_company_marketing(
    db: AsyncSession,
    *,
    company_id: int,
    actor: dict[str, Any],
    start_date: date | None = None,
    end_date: date | None = None,
    product_sku: str | None = None,
    channel: str | None = None,
    rebuild_snapshots: bool = True,
    rebuild_safety_profiles: bool = True,
    window_days: int = 90,
    request_id: str | None = None,
) -> dict[str, Any]:
    today = date.today()
    sd = start_date or today.replace(day=1)
    ed = end_date or today
    if sd > ed or (ed - sd).days >= MAX_PERIOD_DAYS:
        raise ValueError("Período inválido ou superior a 366 dias.")
    sku_clean = _normalize_optional_sku(product_sku)
    norm_channel = _norm_marketing_channel(channel)

    def _run(sm: SQLModelSession) -> dict[str, Any]:
        snaps: list[dict[str, Any]] = []
        profiles: list[dict[str, Any]] = []
        if rebuild_snapshots:
            snaps = [
                _json_safe(item.model_dump())
                for item in AdsSnapshotService.rebuild_daily_snapshots(
                    session=sm,
                    company_id=company_id,
                    start_date=sd,
                    end_date=ed,
                    product_sku=sku_clean,
                    channel=norm_channel,
                    commit=False,
                )
            ]
        if rebuild_safety_profiles:
            profiles = [
                _json_safe(item.model_dump())
                for item in AdsSafetyService.rebuild_profiles(
                    session=sm,
                    company_id=company_id,
                    end_date=ed,
                    window_days=window_days,
                    product_sku=sku_clean,
                    channel=norm_channel,
                    commit=False,
                )
            ]
        return {"snapshots_count": len(snaps), "safety_profiles_count": len(profiles), "snapshots": snaps, "safety_profiles": profiles}

    res = await _run_sync_sqlmodel(db, _run)
    record_audit_event(
        db,
        company_id=company_id,
        actor_type="agent",
        actor_id=actor["id"],
        action="mcp.marketing.reprocessed",
        entity_type="ads_snapshot_reprocess",
        entity_label_snapshot=sku_clean or f"{sd.isoformat()}..{ed.isoformat()}",
        changes={
            "start_date": sd.isoformat(),
            "end_date": ed.isoformat(),
            "channel": norm_channel,
            "sku": sku_clean,
            "snapshots_count": res["snapshots_count"],
            "safety_profiles_count": res["safety_profiles_count"],
        },
        source_client="mcp",
        request_id=request_id,
    )
    await db.commit()
    return {
        "company_id": company_id,
        "period": {"start": sd.isoformat(), "end": ed.isoformat()},
        **res,
        "read_only": False,
    }
