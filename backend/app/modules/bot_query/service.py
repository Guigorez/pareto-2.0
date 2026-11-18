from collections import defaultdict
from datetime import date, datetime, timedelta
import json
import uuid
from typing import Any, Callable, TypeVar

from sqlalchemy import desc, exists, func, or_, text
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import Session as SQLModelSession, select

from app.core.company import Company, UserCompany
from app.core.time import utcnow
from app.modules.audit.service import record_audit_event
from app.modules.auth.models import TeamCompany, TeamMember
from app.modules.guilhermina.models import GuilherminaReport
from app.modules.inventory.models import Inventory
from app.modules.sales.ads_group_service import AdsGroupService
from app.modules.sales.ads_guidance.service import AdsGuidanceService
from app.modules.sales.ads_safety_service import AdsSafetyService
from app.modules.sales.ads_service import AdsService
from app.modules.sales.ads_snapshot_service import AdsSnapshotService
from app.modules.sales.goals_service import GoalsService
from app.modules.sales.models import (
    AdSpend,
    AdsProductGroup,
    AdsProductGroupItem,
    GoalActivityLog,
    Sale,
    SaleItem,
    SmartGoal,
)
from app.modules.sales.schemas import (
    AdSpendCreate,
    AdSpendWeeklyCreate,
    AdsProductGroupCreate,
    AdsProductGroupItemCreate,
    AdsProductGroupItemUpdate,
    AdsProductGroupUpdate,
)
from app.modules.sales.margin_engine import is_valid_sale_status
from app.modules.sales.period_utils import get_current_period, get_periods_for_month
from app.modules.tasks import service as tasks_service
from app.modules.tasks.focus_models import TaskActivity
from app.modules.tasks.models import Task
from app.modules.tasks.schemas import SubtaskSchema, TaskCreate, TaskUpdate, UserSchema
from app.modules.bot_query.constants import (
    MAX_INVENTORY_ROWS,
    MAX_LIST_ROWS,
    MAX_PERIOD_DAYS,
)
from app.modules.workflow.contracts import CaseCategory, CaseStatus, OperationalCaseContract
from app.modules.workflow.models import OperationalCase
from app.modules.workflow.service import WorkflowService


ACTIVE_CASE_STATUSES = (
    CaseStatus.OPEN.value,
    CaseStatus.IN_ANALYSIS.value,
    CaseStatus.ACTION_PROPOSED.value,
    CaseStatus.WAITING_EVIDENCE.value,
)
OPEN_OR_UPDATE_CASE_STATUSES = frozenset(ACTIVE_CASE_STATUSES)
CASE_SEVERITIES = frozenset({"LOW", "MEDIUM", "HIGH", "CRITICAL"})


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


def _json_safe(value: Any) -> Any:
    if hasattr(value, "model_dump") and callable(value.model_dump):
        return _json_safe(value.model_dump())
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, list):
        return [_json_safe(item) for item in value]
    if isinstance(value, dict):
        return {key: _json_safe(item) for key, item in value.items()}
    return value


def _serialize_task(task: Task) -> dict[str, Any]:
    data = tasks_service.task_to_response(task)
    data.update({
        "requires_evidence": bool(task.requires_evidence),
        "evidence_text": task.evidence_text,
        "evidence_url": task.evidence_url,
        "evidence_protocol": task.evidence_protocol,
        "evidence_registered_by": task.evidence_registered_by,
        "evidence_registered_at": task.evidence_registered_at,
    })
    return _json_safe(data)


def _serialize_case(case: OperationalCase) -> dict[str, Any]:
    return _json_safe({
        "id": case.id,
        "case_id": case.case_id,
        "company_id": case.company_id,
        "category": case.category,
        "cause_identifier": case.cause_identifier,
        "title": case.title,
        "description": case.description,
        "severity": case.severity,
        "status": case.status,
        "affected_entities": case.affected_entities or [],
        "assignee_user_id": case.assignee_user_id,
        "assignee_user_name": case.assignee_user_name,
        "task_id": case.task_id,
        "last_processed_version": case.last_processed_version,
        "resolution_evidence": case.resolution_evidence,
        "resolved_at": case.resolved_at,
        "resolved_by": case.resolved_by,
        "created_at": case.created_at,
        "updated_at": case.updated_at,
    })


async def _resolve_assignees(
    db: AsyncSession,
    *,
    company_id: int,
    assignee_ids: list[str],
    team_id: str | None = None,
) -> list[UserSchema]:
    clean_ids: list[str] = []
    for raw_id in assignee_ids:
        uid = str(raw_id).strip()
        if uid and uid not in clean_ids:
            clean_ids.append(uid)
    if not clean_ids:
        return []
    candidates = await tasks_service.get_task_assignees(db, company_id, team_id=team_id)
    by_id = {str(item["id"]): item for item in candidates}
    resolved: list[UserSchema] = []
    for uid in clean_ids:
        candidate = by_id.get(uid)
        if candidate is None:
            raise ValueError(f"Responsável inválido ou fora da empresa: {uid}")
        resolved.append(
            UserSchema(
                id=str(candidate["id"]),
                name=str(candidate["name"]),
                avatar=candidate.get("avatar"),
                role=candidate.get("role"),
            )
        )
    return resolved


def _can_actor_submit_new_task_for_review(actor: dict, task: Task) -> bool:
    org_access = actor.get("organization_access")
    if org_access is None:
        return True
    target_scope = (
        "own"
        if task.visibility_scope in {"personal", "private"}
        else ("team" if task.visibility_scope == "team" else "company")
    )
    return org_access.allows(
        "tasks.edit",
        target_scope=target_scope,
        target_team_id=task.team_id,
        target_owner_id=task.owner_id,
    )


async def list_company_tasks(
    db: AsyncSession,
    *,
    company_id: int,
    actor: dict,
    status: str | None = None,
    priority: str | None = None,
    due_date: date | None = None,
    scope: str | None = None,
    team_id: str | None = None,
    limit: int = 50,
    include_checklist: bool = False,
) -> dict[str, Any]:
    effective_limit = max(1, min(int(limit), MAX_LIST_ROWS))
    effective_owner_id = actor["id"] if scope in {None, "personal", "private"} else None
    tasks = await tasks_service.get_tasks(
        db,
        company_id,
        status=status.strip() if status else None,
        due_date=due_date.isoformat() if due_date else None,
        scope=scope.strip() if scope else None,
        owner_id=effective_owner_id,
        team_id=team_id.strip() if team_id else None,
        actor_role=actor["role"],
        actor_teams=actor["team_ids"],
        actor_id=actor["id"],
        actor_is_superuser=bool(actor.get("is_superuser") or actor["role"] == "admin"),
        organization_access=actor.get("organization_access"),
    )
    if priority:
        wanted_priority = priority.strip().lower()
        tasks = [task for task in tasks if (task.priority or "").lower() == wanted_priority]

    truncated = len(tasks) > effective_limit
    sliced = tasks[:effective_limit]
    items: list[dict[str, Any]] = []
    for task in sliced:
        payload = _serialize_task(task)
        if include_checklist and task.id is not None:
            checklist = await tasks_service.get_task_checklist(
                db,
                company_id,
                task.id,
            )
            payload["checklist"] = [
                _json_safe({
                    "id": row.id,
                    "title": row.title,
                    "position": row.position,
                    "required": row.required,
                    "completed": row.completed,
                    "completed_by": row.completed_by,
                    "completed_at": row.completed_at,
                })
                for row in (checklist or [])
            ]
        items.append(payload)

    return {
        "company_id": company_id,
        "count": len(items),
        "truncated": truncated,
        "tasks": items,
        "read_only": True,
    }


async def create_company_task(
    db: AsyncSession,
    *,
    company_id: int,
    actor: dict,
    title: str,
    description: str | None = None,
    status: str = "todo",
    priority: str = "medium",
    due_date: date | None = None,
    project: str | None = None,
    visibility_scope: str = "general",
    team_id: str | None = None,
    tags: list[str] | None = None,
    assignee_ids: list[str] | None = None,
    checklist_items: list[str] | None = None,
    requires_evidence: bool = False,
    submit_for_approval: bool = False,
    request_id: str | None = None,
) -> dict[str, Any]:
    clean_title = (title or "").strip()
    if not clean_title:
        raise ValueError("Título da tarefa é obrigatório.")

    assignees = (
        await _resolve_assignees(
            db, company_id=company_id, assignee_ids=assignee_ids, team_id=team_id
        )
        if assignee_ids
        else []
    )
    subtasks = [
        SubtaskSchema(id=f"step-{idx + 1}-{uuid.uuid4().hex[:6]}", title=item.strip(), completed=False)
        for idx, item in enumerate(checklist_items or [])
        if item and item.strip()
    ]
    task_data = TaskCreate(
        title=clean_title,
        description=description,
        status=status,
        priority=priority,
        due_date=due_date,
        project=project,
        visibility_scope=visibility_scope,
        team_id=team_id,
        tags=tags or [],
        assignees=assignees,
        subtasks=subtasks,
        requires_evidence=requires_evidence,
    )
    task = await tasks_service.create_task(
        db,
        company_id,
        task_data,
        actor_id=actor["id"],
        actor_role=actor["role"],
        actor_teams=actor["team_ids"],
        organization_access=actor.get("organization_access"),
    )

    if submit_for_approval and task.id is not None:
        can_use_org_access = _can_actor_submit_new_task_for_review(actor, task)
        submitted = await tasks_service.submit_task_for_review(
            db,
            task.id,
            company_id,
            actor_id=actor["id"],
            actor_role=actor["role"] if can_use_org_access else "admin",
            actor_teams=actor["team_ids"],
            actor_is_superuser=bool(actor.get("is_superuser")),
            organization_access=actor.get("organization_access") if can_use_org_access else None,
        )
        if submitted is not None:
            task = submitted

    record_audit_event(
        db,
        company_id=company_id,
        actor_type="agent",
        actor_id=actor["id"],
        action="mcp.task.created",
        entity_type="task",
        entity_id=task.id,
        entity_label_snapshot=task.title,
        changes={
            "status": task.status,
            "priority": task.priority,
            "approval_state": task.approval_state,
            "submit_for_approval": submit_for_approval,
        },
        source_client="mcp",
        request_id=request_id,
    )
    await db.commit()
    await db.refresh(task)
    return {
        "company_id": company_id,
        "task": _serialize_task(task),
        "submitted_for_approval": bool(submit_for_approval),
        "read_only": False,
    }


async def update_company_task(
    db: AsyncSession,
    *,
    company_id: int,
    actor: dict,
    task_id: int,
    title: str | None = None,
    description: str | None = None,
    status: str | None = None,
    priority: str | None = None,
    due_date: date | None = None,
    tags: list[str] | None = None,
    assignee_ids: list[str] | None = None,
    comment: str | None = None,
    expected_version: int | None = None,
    request_id: str | None = None,
) -> dict[str, Any] | None:
    existing = await tasks_service.get_task_by_id(db, task_id, company_id)
    if not existing or not tasks_service.can_view_task(
        existing,
        actor_id=actor["id"],
        actor_role=actor["role"],
        actor_teams=actor["team_ids"],
        actor_is_superuser=bool(actor.get("is_superuser")),
        organization_access=actor.get("organization_access"),
    ):
        return None

    update_payload: dict[str, Any] = {}
    if title is not None:
        clean_title = title.strip()
        if not clean_title:
            raise ValueError("Título da tarefa não pode ser vazio.")
        update_payload["title"] = clean_title
    if description is not None:
        update_payload["description"] = description
    if status is not None:
        update_payload["status"] = status
    if priority is not None:
        update_payload["priority"] = priority
    if due_date is not None:
        update_payload["due_date"] = due_date
    if tags is not None:
        update_payload["tags"] = tags
    if assignee_ids is not None:
        update_payload["assignees"] = await _resolve_assignees(
            db,
            company_id=company_id,
            assignee_ids=assignee_ids,
            team_id=existing.team_id,
        )
    if expected_version is not None:
        update_payload["expected_version"] = expected_version

    clean_comment = comment.strip() if comment and comment.strip() else None
    if clean_comment is not None:
        now_label = utcnow().strftime("%d/%m/%Y %H:%M")
        base_description = update_payload.get("description", existing.description) or ""
        separator = "\n" if base_description else ""
        update_payload["description"] = f"{base_description}{separator}[Nota MCP {now_label}]: {clean_comment}"

    if not update_payload:
        raise ValueError("Nenhum campo de atualização fornecido.")

    task_update = TaskUpdate(**update_payload)
    task = await tasks_service.update_task(
        db,
        task_id,
        company_id,
        task_update,
        actor_id=actor["id"],
        actor_role=actor["role"],
        actor_teams=actor["team_ids"],
        organization_access=actor.get("organization_access"),
    )
    if not task:
        return None

    if clean_comment is not None and task.id is not None:
        db.add(
            TaskActivity(
                company_id=company_id,
                task_id=task.id,
                actor_id=actor["id"],
                event_type="task_comment_added",
                source_client="mcp",
                payload=tasks_service.serialize_json_field({"comment": clean_comment}),
            )
        )

    record_audit_event(
        db,
        company_id=company_id,
        actor_type="agent",
        actor_id=actor["id"],
        action="mcp.task.updated",
        entity_type="task",
        entity_id=task.id,
        entity_label_snapshot=task.title,
        changes=task_update.model_dump(exclude_unset=True),
        source_client="mcp",
        request_id=request_id,
    )
    await db.commit()
    await db.refresh(task)
    return {
        "company_id": company_id,
        "task": _serialize_task(task),
        "read_only": False,
    }


async def register_task_evidence_and_review(
    db: AsyncSession,
    *,
    company_id: int,
    actor: dict,
    task_id: int,
    evidence_text: str | None = None,
    evidence_url: str | None = None,
    evidence_protocol: str | None = None,
    submit_for_review: bool = False,
    request_id: str | None = None,
) -> dict[str, Any] | None:
    existing = await tasks_service.get_task_by_id(db, task_id, company_id)
    if not existing or not tasks_service.can_view_task(
        existing,
        actor_id=actor["id"],
        actor_role=actor["role"],
        actor_teams=actor["team_ids"],
        actor_is_superuser=bool(actor.get("is_superuser")),
        organization_access=actor.get("organization_access"),
    ):
        return None

    has_evidence = any(
        value is not None and value.strip()
        for value in (evidence_text, evidence_url, evidence_protocol)
    )
    if not has_evidence and not submit_for_review:
        raise ValueError("Informe evidência ou solicite envio para revisão.")

    task = existing
    if has_evidence:
        updated = await tasks_service.register_task_evidence(
            db,
            task_id,
            company_id,
            evidence_text=evidence_text,
            evidence_url=evidence_url,
            evidence_protocol=evidence_protocol,
            actor_id=actor["id"],
            actor_role=actor["role"],
            actor_teams=actor["team_ids"],
            organization_access=actor.get("organization_access"),
        )
        if not updated:
            return None
        task = updated

    if submit_for_review:
        submitted = await tasks_service.submit_task_for_review(
            db,
            task_id,
            company_id,
            actor_id=actor["id"],
            actor_role=actor["role"],
            actor_teams=actor["team_ids"],
            actor_is_superuser=bool(actor.get("is_superuser")),
            organization_access=actor.get("organization_access"),
        )
        if not submitted:
            return None
        task = submitted

    record_audit_event(
        db,
        company_id=company_id,
        actor_type="agent",
        actor_id=actor["id"],
        action="mcp.task.evidence_review",
        entity_type="task",
        entity_id=task.id,
        entity_label_snapshot=task.title,
        changes={
            "has_evidence": has_evidence,
            "submit_for_review": submit_for_review,
            "approval_state": task.approval_state,
        },
        source_client="mcp",
        request_id=request_id,
    )
    await db.commit()
    await db.refresh(task)
    return {
        "company_id": company_id,
        "task": _serialize_task(task),
        "approval_state": task.approval_state,
        "read_only": False,
    }


async def list_company_cases(
    db: AsyncSession,
    *,
    company_id: int,
    status: str | None = None,
    category: str | None = None,
    limit: int = 50,
) -> dict[str, Any]:
    effective_limit = max(1, min(int(limit), MAX_LIST_ROWS))
    cases = await WorkflowService.list_cases(
        db,
        company_id=company_id,
        status=status.strip().upper() if status else None,
        category=category.strip().upper() if category else None,
        limit=effective_limit,
    )
    return {
        "company_id": company_id,
        "count": len(cases),
        "cases": [_serialize_case(case) for case in cases],
        "read_only": True,
    }


async def open_or_update_company_case(
    db: AsyncSession,
    *,
    company_id: int,
    actor: dict,
    category: str,
    cause_identifier: str,
    title: str,
    description: str,
    severity: str = "MEDIUM",
    status: str = "OPEN",
    affected_skus: list[str] | None = None,
    submit_task_for_approval: bool = False,
    request_id: str | None = None,
) -> dict[str, Any]:
    norm_category = (category or "").strip().upper()
    valid_categories = {item.value for item in CaseCategory}
    if norm_category not in valid_categories:
        raise ValueError(f"Categoria inválida: {category}. Permitidas: {sorted(valid_categories)}")

    norm_severity = (severity or "MEDIUM").strip().upper()
    if norm_severity not in CASE_SEVERITIES:
        raise ValueError(f"Severidade inválida: {severity}. Permitidas: {sorted(CASE_SEVERITIES)}")

    norm_status = (status or "OPEN").strip().upper()
    if norm_status not in OPEN_OR_UPDATE_CASE_STATUSES:
        raise ValueError(
            f"Status inválido para abertura/atualização: {status}. Permitidos: {sorted(OPEN_OR_UPDATE_CASE_STATUSES)}"
        )

    clean_cause = (cause_identifier or "").strip()
    clean_title = (title or "").strip()
    clean_desc = (description or "").strip()
    if not clean_cause or not clean_title or not clean_desc:
        raise ValueError("cause_identifier, title e description são obrigatórios.")

    dedup_hash = OperationalCaseContract.compute_deduplication_hash(
        company_id=company_id,
        category=norm_category,
        cause_identifier=clean_cause,
    )

    existing_stmt = select(OperationalCase).where(
        OperationalCase.company_id == company_id,
        OperationalCase.deduplication_hash == dedup_hash,
        OperationalCase.status.in_(ACTIVE_CASE_STATUSES),
    )
    existing_case = (await db.execute(existing_stmt)).scalars().first()

    now = utcnow()
    clean_skus = [sku.strip() for sku in (affected_skus or []) if sku and sku.strip()]
    task: Task | None = None

    if existing_case is not None:
        action = "updated"
        existing_case.last_processed_version += 1
        existing_case.severity = norm_severity
        existing_case.status = norm_status
        note = f"\n[Atualização MCP {now.strftime('%d/%m/%Y %H:%M')}]: {clean_desc}"
        existing_case.description = (existing_case.description or "") + note
        existing_case.updated_at = now

        entities = list(existing_case.affected_entities or [])
        known_ids = {str(entry.get("entity_id")) for entry in entities if isinstance(entry, dict)}
        for sku in clean_skus:
            if sku not in known_ids:
                entities.append({
                    "entity_type": "sku",
                    "entity_id": sku,
                    "canonical_sku": sku,
                    "impact_description": f"Entidade afetada em {clean_title}",
                })
                known_ids.add(sku)
        existing_case.affected_entities = entities
        db.add(existing_case)

        if existing_case.task_id is not None:
            task = (
                await db.execute(
                    select(Task).where(Task.id == existing_case.task_id, Task.company_id == company_id)
                )
            ).scalars().first()
            if task is not None:
                task.description = (task.description or "") + note
                task.priority = "urgent" if norm_severity in {"HIGH", "CRITICAL"} else "high"
                task.version += 1
                task.updated_at = now
                db.add(task)
        case = existing_case
    else:
        action = "created"
        prior_count_res = await db.execute(
            select(func.count(OperationalCase.id)).where(
                OperationalCase.company_id == company_id,
                OperationalCase.deduplication_hash == dedup_hash,
            )
        )
        prior_count = int(prior_count_res.scalar_one() or 0)
        suffix = f"-{prior_count + 1}" if prior_count > 0 else ""
        case_id = f"case:{company_id}:{norm_category.lower()}:{dedup_hash[:10]}{suffix}"

        entities = [
            {
                "entity_type": "sku",
                "entity_id": sku,
                "canonical_sku": sku,
                "impact_description": f"Entidade afetada em {clean_title}",
            }
            for sku in clean_skus
        ]

        task = Task(
            company_id=company_id,
            title=f"[Caso Operacional] {clean_title}",
            description=(
                f"Caso Operacional: {case_id}\n\n"
                f"{clean_desc}\n\n"
                "Regra de Encerramento: A resolução deste caso exige registro de evidência factual comprobatória."
            ),
            status="todo",
            priority="urgent" if norm_severity in {"HIGH", "CRITICAL"} else "high",
            requires_evidence=True,
            version=1,
            created_at=now,
            updated_at=now,
        )
        db.add(task)
        await db.flush()

        case = OperationalCase(
            case_id=case_id,
            company_id=company_id,
            deduplication_hash=dedup_hash,
            cause_identifier=clean_cause,
            category=norm_category,
            title=clean_title,
            description=clean_desc,
            severity=norm_severity,
            status=norm_status,
            affected_entities=entities,
            assignee_user_id=None,
            assignee_user_name=None,
            task_id=task.id,
            last_processed_version=1,
            resolution_evidence=None,
            created_at=now,
            updated_at=now,
        )
        db.add(case)
        await db.flush()

    should_submit = submit_task_for_approval or norm_status == CaseStatus.ACTION_PROPOSED.value
    if should_submit and task is not None and task.id is not None and task.approval_state not in {"pending", "approved"}:
        can_use_org_access = _can_actor_submit_new_task_for_review(actor, task)
        submitted = await tasks_service.submit_task_for_review(
            db,
            task.id,
            company_id,
            actor_id=actor["id"],
            actor_role=actor["role"] if can_use_org_access else "admin",
            actor_teams=actor["team_ids"],
            actor_is_superuser=bool(actor.get("is_superuser")),
            organization_access=actor.get("organization_access") if can_use_org_access else None,
        )
        if submitted is not None:
            task = submitted

    record_audit_event(
        db,
        company_id=company_id,
        actor_type="agent",
        actor_id=actor["id"],
        action="mcp.case.upserted",
        entity_type="operational_case",
        entity_id=case.case_id,
        entity_label_snapshot=case.title,
        changes={
            "action": action,
            "category": case.category,
            "severity": case.severity,
            "status": case.status,
            "task_id": case.task_id,
            "approval_state": task.approval_state if task else None,
        },
        source_client="mcp",
        request_id=request_id,
    )
    await db.commit()
    await db.refresh(case)
    if task is not None:
        await db.refresh(task)

    return {
        "company_id": company_id,
        "action": action,
        "case": _serialize_case(case),
        "task_id": case.task_id,
        "approval_state": task.approval_state if task else None,
        "read_only": False,
    }


async def resolve_company_case(
    db: AsyncSession,
    *,
    company_id: int,
    actor: dict,
    case_id: str,
    resolution_evidence: str,
    request_id: str | None = None,
) -> dict[str, Any]:
    case = await WorkflowService.get_case(db, company_id, case_id)
    if case is None:
        raise LookupError(f"Caso {case_id} não encontrado para a empresa {company_id}.")

    if case.task_id is not None:
        linked_task = (
            await db.execute(
                select(Task).where(Task.id == case.task_id, Task.company_id == company_id)
            )
        ).scalars().first()
        if linked_task is not None and linked_task.approval_state == "pending":
            raise RuntimeError(
                "O caso possui uma proposta aguardando aprovação humana e não pode ser encerrado antes da decisão."
            )

    record_audit_event(
        db,
        company_id=company_id,
        actor_type="agent",
        actor_id=actor["id"],
        action="mcp.case.resolved",
        entity_type="operational_case",
        entity_id=case.case_id,
        entity_label_snapshot=case.title,
        changes={"resolution_evidence": resolution_evidence.strip()},
        source_client="mcp",
        request_id=request_id,
    )
    resolved = await WorkflowService.resolve_case(
        db,
        company_id=company_id,
        case_id=case_id,
        resolved_by=actor["id"],
        resolution_evidence=resolution_evidence,
    )
    return {
        "company_id": company_id,
        "case": _serialize_case(resolved),
        "read_only": False,
    }


_T = TypeVar("_T")
VALID_LUNETA_STATUSES = frozenset({"draft", "active", "completed"})


async def _run_sync_sqlmodel(
    db: AsyncSession,
    fn: Callable[[SQLModelSession], _T],
) -> _T:
    def _runner(sa_session: Any) -> _T:
        with SQLModelSession(bind=sa_session.connection()) as sm_session:
            result = fn(sm_session)
            sm_session.flush()
            return result

    return await db.run_sync(_runner)


def _normalize_optional_sku(sku: str | None) -> str | None:
    if sku is None:
        return None
    cleaned = sku.strip()
    if not cleaned:
        raise ValueError("sku não pode estar vazio.")
    return cleaned


def _parse_weekly_config(raw: Any) -> list[dict[str, Any]]:
    if isinstance(raw, list):
        return raw
    if isinstance(raw, str) and raw.strip():
        try:
            parsed = json.loads(raw)
            return parsed if isinstance(parsed, list) else []
        except Exception:
            return []
    return []


def _serialize_luneta_product(product: Any) -> dict[str, Any]:
    data = product.model_dump()
    data["weekly_config"] = _parse_weekly_config(data.get("weekly_config"))
    return _json_safe(data)


def _filter_sku_items(items: Any, sku_upper: str) -> Any:
    if not isinstance(items, list):
        return items
    filtered = []
    for item in items:
        if not isinstance(item, dict):
            continue
        code = str(item.get("product_code") or item.get("sku") or "").strip().upper()
        if code == sku_upper:
            filtered.append(item)
    return filtered


def _luneta_actor_author(actor: dict[str, Any]) -> str:
    return str(actor.get("name") or actor.get("email") or actor.get("id") or "Agente MCP")


async def list_company_luneta_cycles(
    db: AsyncSession,
    *,
    company_id: int,
) -> dict[str, Any]:
    cycles = await _run_sync_sqlmodel(
        db,
        lambda sm: GoalsService.get_all_cycles(sm, company_id),
    )
    return {
        "company_id": company_id,
        "cycles": _json_safe(cycles),
        "count": len(cycles),
        "read_only": True,
    }


async def get_company_luneta_period(
    db: AsyncSession,
    *,
    company_id: int,
    year: int,
    month: int,
    sku: str | None = None,
    include_context: bool = False,
    include_ai_insights: bool = True,
    include_sop_preview: bool = False,
    sheet_id: int | None = None,
) -> dict[str, Any]:
    sku_clean = _normalize_optional_sku(sku)
    sku_upper = sku_clean.upper() if sku_clean else None
    period_str = f"{year:04d}-{month:02d}"

    def _load(sm: SQLModelSession) -> dict[str, Any]:
        goal = GoalsService.get_goal_by_period(sm, year, month, company_id)
        products: list[dict[str, Any]] = []
        goal_data: dict[str, Any] | None = None
        if goal and goal.id is not None:
            goal_data = _json_safe(goal.model_dump())
            products = [_serialize_luneta_product(p) for p in GoalsService.get_goal_products(sm, goal.id)]

        performance = _json_safe(GoalsService.get_goal_performance_detail(sm, year, month, company_id))
        progress = _json_safe(GoalsService.get_goal_progress(sm, year, month, company_id))

        context_data: dict[str, Any] | None = None
        if include_context:
            context_data = _json_safe(GoalsService.get_goal_context(sm, year, month, company_id))

        ai_insights: dict[str, Any] | None = None
        if include_ai_insights:
            cached = sm.exec(
                select(GuilherminaReport)
                .where(
                    GuilherminaReport.company_id == company_id,
                    GuilherminaReport.agent_type == "luneta",
                    GuilherminaReport.period == period_str,
                )
                .order_by(desc(GuilherminaReport.updated_at))
                .limit(1)
            ).first()
            if cached:
                ai_insights = {
                    "macro": cached.get_macro(),
                    "micro": cached.get_micro(),
                    "metadata": {
                        "is_cached": True,
                        "report_id": cached.id,
                        "generated_at": cached.updated_at.strftime("%d/%m/%Y às %H:%M"),
                        "generated_by": cached.generated_by,
                    },
                }
            else:
                ai_insights = _json_safe(GoalsService.get_luneta_ai_insights(sm, year, month, company_id))

        sop_preview: dict[str, Any] | None = None
        if include_sop_preview:
            sop_preview = _json_safe(
                GoalsService.get_sop_preview(sm, year, month, company_id, sheet_id=sheet_id)
            )

        if sku_upper:
            products = _filter_sku_items(products, sku_upper)
            if isinstance(performance, dict) and "products" in performance:
                performance["products"] = _filter_sku_items(performance["products"], sku_upper)
            if isinstance(progress, dict) and "products" in progress:
                progress["products"] = _filter_sku_items(progress["products"], sku_upper)
            if isinstance(context_data, dict) and "products" in context_data:
                context_data["products"] = _filter_sku_items(context_data["products"], sku_upper)
            if isinstance(sop_preview, dict) and "products" in sop_preview:
                sop_preview["products"] = _filter_sku_items(sop_preview["products"], sku_upper)
            if isinstance(ai_insights, dict) and isinstance(ai_insights.get("micro"), dict):
                ai_insights["micro"] = {
                    k: v
                    for k, v in ai_insights["micro"].items()
                    if str(k).strip().upper() == sku_upper
                    or (isinstance(v, dict) and str(v.get("sku") or "").strip().upper() == sku_upper)
                }

        periods = _json_safe({
            "periods": get_periods_for_month(year, month),
            "current_period": get_current_period(),
        })
        return {
            "company_id": company_id,
            "year": year,
            "month": month,
            "period": period_str,
            "sku_filter": sku_clean,
            "periods": periods,
            "goal": goal_data,
            "products": products,
            "performance": performance,
            "progress": progress,
            "context": context_data,
            "ai_insights": ai_insights,
            "sop_preview": sop_preview,
            "read_only": True,
        }

    return await _run_sync_sqlmodel(db, _load)


async def save_company_luneta_goal(
    db: AsyncSession,
    *,
    company_id: int,
    actor: dict[str, Any],
    year: int,
    month: int,
    products: list[dict[str, Any]],
    status: str = "draft",
    request_id: str | None = None,
) -> dict[str, Any]:
    normalized_status = status.strip().lower()
    if normalized_status not in VALID_LUNETA_STATUSES:
        raise ValueError(f"Status inválido para meta da Luneta: {status}")

    cleaned_products: list[dict[str, Any]] = []
    for item in products:
        code = str(item.get("product_code") or "").strip()
        if not code:
            raise ValueError("Cada produto da Luneta precisa informar product_code não vazio.")
        entry: dict[str, Any] = {
            "product_code": code,
            "product_name": (str(item.get("product_name") or code).strip() or code),
            "target_volume": int(item.get("target_volume") or 0),
            "weekly_config": list(item.get("weekly_config") or []),
        }
        cleaned_products.append(entry)

    period_str = f"{year:04d}-{month:02d}"
    author = _luneta_actor_author(actor)

    def _save(sm: SQLModelSession) -> dict[str, Any]:
        before_goal = GoalsService.get_goal_by_period(sm, year, month, company_id)
        before_snapshot = (
            {
                "id": before_goal.id,
                "status": before_goal.status,
                "target_revenue": before_goal.target_revenue,
                "target_items": before_goal.target_items,
            }
            if before_goal and before_goal.id is not None
            else None
        )
        goal = GoalsService.save_goal(
            session=sm,
            year=year,
            month=month,
            company_id=company_id,
            products_data=cleaned_products,
            status=normalized_status,
            author=author,
            commit=False,
        )
        saved_products = (
            [_serialize_luneta_product(p) for p in GoalsService.get_goal_products(sm, goal.id)]
            if goal.id is not None
            else []
        )
        return {
            "before": before_snapshot,
            "goal": _json_safe(goal.model_dump()),
            "products": saved_products,
        }

    saved = await _run_sync_sqlmodel(db, _save)
    goal_data = saved["goal"]
    record_audit_event(
        db,
        company_id=company_id,
        actor_type="agent",
        actor_id=actor["id"],
        action="mcp.luneta.goal_saved",
        entity_type="smart_goal",
        entity_id=goal_data.get("id"),
        entity_label_snapshot=period_str,
        changes={
            "before": saved["before"],
            "after": {
                "status": goal_data.get("status"),
                "target_revenue": goal_data.get("target_revenue"),
                "target_items": goal_data.get("target_items"),
            },
            "product_count": len(saved["products"]),
        },
        source_client="mcp",
        request_id=request_id,
    )
    await db.commit()
    return {
        "company_id": company_id,
        "period": period_str,
        "goal": goal_data,
        "products": saved["products"],
        "read_only": False,
    }


async def list_company_luneta_logs(
    db: AsyncSession,
    *,
    company_id: int,
    year: int,
    month: int,
    sku: str | None = None,
    limit: int = 50,
) -> dict[str, Any]:
    sku_clean = _normalize_optional_sku(sku)
    period_str = f"{year:04d}-{month:02d}"
    logs = await _run_sync_sqlmodel(
        db,
        lambda sm: [
            _json_safe(entry.model_dump())
            for entry in GoalsService.get_activity_logs(
                session=sm,
                company_id=company_id,
                period=period_str,
                sku=sku_clean,
                limit=limit,
            )
        ],
    )
    return {
        "company_id": company_id,
        "period": period_str,
        "logs": logs,
        "count": len(logs),
        "read_only": True,
    }


async def create_company_luneta_log(
    db: AsyncSession,
    *,
    company_id: int,
    actor: dict[str, Any],
    year: int,
    month: int,
    description: str,
    action_type: str = "note",
    sku: str | None = None,
    product_name: str | None = None,
    week_number: int | None = None,
    old_value: str | None = None,
    new_value: str | None = None,
    request_id: str | None = None,
) -> dict[str, Any]:
    desc_clean = description.strip()
    if not desc_clean:
        raise ValueError("description não pode estar vazia.")
    action_clean = action_type.strip()
    if not action_clean:
        raise ValueError("action_type não pode estar vazio.")
    sku_clean = _normalize_optional_sku(sku)
    period_str = f"{year:04d}-{month:02d}"
    author = _luneta_actor_author(actor)

    log_data = await _run_sync_sqlmodel(
        db,
        lambda sm: _json_safe(
            GoalsService.create_activity_log(
                session=sm,
                company_id=company_id,
                period=period_str,
                sku=sku_clean,
                product_name=product_name.strip() if product_name and product_name.strip() else None,
                week_number=week_number,
                action_type=action_clean,
                old_value=old_value.strip() if old_value and old_value.strip() else None,
                new_value=new_value.strip() if new_value and new_value.strip() else None,
                author=author,
                description=desc_clean,
                commit=False,
            ).model_dump()
        ),
    )
    record_audit_event(
        db,
        company_id=company_id,
        actor_type="agent",
        actor_id=actor["id"],
        action="mcp.luneta.log_created",
        entity_type="goal_activity_log",
        entity_id=log_data.get("id"),
        entity_label_snapshot=sku_clean or period_str,
        changes={
            "action_type": action_clean,
            "sku": sku_clean,
            "week_number": week_number,
            "old_value": log_data.get("old_value"),
            "new_value": log_data.get("new_value"),
        },
        source_client="mcp",
        request_id=request_id,
    )
    await db.commit()
    return {
        "company_id": company_id,
        "period": period_str,
        "log": log_data,
        "read_only": False,
    }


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
