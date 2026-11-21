from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.capability_guard import require_capability
from app.core.database import run_sync_sqlmodel
from app.core.dependencies import get_tenant_db
from app.modules.audit.service import audit_request_context, record_audit_event
from app.modules.config.models import AppConfig

router = APIRouter()

_TAX_CONFIG_KEYS = ("commission_percent", "freight_percent")


async def _require_config_manage(request: Request, session: AsyncSession) -> dict:
    """Require the explicit configuration capability for every write route."""

    user = getattr(request.state, "user", {})
    if isinstance(user, dict) and user.get("is_superuser"):
        return user
    return await require_capability(
        request,
        session,
        "config.manage",
        allow_any_active_team=True,
    )


async def _config_snapshot(
    session: AsyncSession, company_id: int, keys: tuple[str, ...]
) -> dict[str, str]:
    configs = (
        await session.execute(
            select(AppConfig).where(
                AppConfig.company_id == company_id,
                AppConfig.key.in_(keys),
            )
        )
    ).scalars().all()
    return {config.key: config.value for config in configs}


def _record_config_audit(
    request: Request,
    session: AsyncSession,
    *,
    company_id: int,
    action: str,
    entity_type: str,
    entity_id: str | int | None,
    entity_label_snapshot: str | None,
    changes: dict,
    metadata: dict,
) -> None:
    context = audit_request_context(request)
    record_audit_event(
        session,
        company_id=company_id,
        actor_type=context["actor_type"] or "user",
        actor_id=context["actor_id"],
        actor_name_snapshot=context["actor_name_snapshot"],
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        entity_label_snapshot=entity_label_snapshot,
        changes=changes,
        metadata=metadata,
        request_id=context["request_id"],
        deployment_sha=context["deployment_sha"],
    )


@router.get("/erp-meta")
def get_erp_metadata():
    """
    Fetch ERP Database Schema (Tables & Columns).
    Read-only operation on SQL Server.
    """
    from app.modules.config.meta_service import get_database_schema
    return get_database_schema()


@router.get("/", response_model=List[AppConfig])
async def get_all_config(request: Request, session: AsyncSession = Depends(get_tenant_db)):
    company_id = request.state.company["id"]
    result = await session.execute(select(AppConfig).where(AppConfig.company_id == company_id))
    return result.scalars().all()


@router.get("/{key}", response_model=Optional[AppConfig])
async def get_config(key: str, request: Request, session: AsyncSession = Depends(get_tenant_db)):
    company_id = request.state.company["id"]
    config = (
        await session.execute(
            select(AppConfig)
            .where(AppConfig.key == key)
            .where(AppConfig.company_id == company_id)
        )
    ).scalars().first()
    return config


class ConfigUpdate(BaseModel):
    key: str
    value: str
    description: Optional[str] = None


@router.post("/")
async def set_config(
    request: Request, config: AppConfig, session: AsyncSession = Depends(get_tenant_db)
):
    await _require_config_manage(request, session)
    company_id = request.state.company["id"]
    existing = (
        await session.execute(
            select(AppConfig)
            .where(AppConfig.key == config.key)
            .where(AppConfig.company_id == company_id)
        )
    ).scalars().first()
    previous_value = existing.value if existing else None
    previous_description = existing.description if existing else None

    if existing:
        existing.value = config.value
        if config.description is not None:
            existing.description = config.description
        session.add(existing)
    else:
        config.company_id = company_id
        session.add(config)

    await session.flush()
    target = existing or config
    changed_fields = ["value"] if existing is None or previous_value != config.value else []
    if config.description is not None and (
        existing is None or previous_description != config.description
    ):
        changed_fields.append("description")
    _record_config_audit(
        request,
        session,
        company_id=company_id,
        action="configuration.updated",
        entity_type="app_config",
        entity_id=target.id,
        entity_label_snapshot=config.key,
        changes={
            "key": config.key,
            "created": existing is None,
            "changed_fields": changed_fields,
            "description_present_before": bool(previous_description),
            "description_present_after": bool(target.description),
        },
        metadata={"route": "config", "values_omitted": True},
    )
    await session.commit()
    from app.modules.sales.analytics_service import AnalyticsService
    AnalyticsService.clear_cache()
    return {"message": "Config updated", "key": config.key}


@router.post("/batch")
async def set_configs_batch(
    request: Request, configs: List[ConfigUpdate], session: AsyncSession = Depends(get_tenant_db)
):
    await _require_config_manage(request, session)
    company_id = request.state.company["id"]
    audited_items = []
    keys = [c.key for c in configs]
    existing_map: dict[str, AppConfig] = {}
    if keys:
        existing_rows = (
            await session.execute(
                select(AppConfig)
                .where(AppConfig.company_id == company_id)
                .where(AppConfig.key.in_(keys))
            )
        ).scalars().all()
        existing_map = {row.key: row for row in existing_rows}

    for config in configs:
        existing = existing_map.get(config.key)
        previous_value = existing.value if existing else None
        previous_description = existing.description if existing else None

        if existing:
            existing.value = config.value
            if config.description is not None:
                existing.description = config.description
            session.add(existing)
            changed_fields = ["value"] if previous_value != config.value else []
            if config.description is not None and previous_description != config.description:
                changed_fields.append("description")
            audited_items.append(
                {"key": config.key, "created": False, "changed_fields": changed_fields}
            )
        else:
            new_config = AppConfig(
                key=config.key,
                value=config.value,
                description=config.description,
                company_id=company_id,
            )
            existing_map[config.key] = new_config
            session.add(new_config)
            audited_items.append(
                {
                    "key": config.key,
                    "created": True,
                    "changed_fields": [
                        "value",
                        *(["description"] if config.description is not None else []),
                    ],
                }
            )

    if audited_items:
        await session.flush()
        _record_config_audit(
            request,
            session,
            company_id=company_id,
            action="configuration.batch_updated",
            entity_type="app_config_batch",
            entity_id=None,
            entity_label_snapshot="batch",
            changes={"items": audited_items, "count": len(audited_items)},
            metadata={"route": "config", "values_omitted": True},
        )
    await session.commit()
    from app.modules.sales.analytics_service import AnalyticsService
    AnalyticsService.clear_cache()
    return {"message": "Configs batch updated"}


@router.post("/recalculate-taxes")
async def recalculate_taxes(
    request: Request, session: AsyncSession = Depends(get_tenant_db)
):
    """
    Recalculates global commission and freight based on the weighted average 
    of marketplace sales from the last 30 days.
    """
    await _require_config_manage(request, session)
    from app.modules.config.tax_service import calculate_weighted_taxes

    company_id = request.state.company["id"]
    before = await _config_snapshot(session, company_id, _TAX_CONFIG_KEYS)
    result = await run_sync_sqlmodel(session, lambda sync_s: calculate_weighted_taxes(sync_s, company_id))
    if "error" in result:
        raise HTTPException(status_code=400, detail=result["error"])
    await session.flush()
    after = await _config_snapshot(session, company_id, _TAX_CONFIG_KEYS)
    _record_config_audit(
        request,
        session,
        company_id=company_id,
        action="configuration.taxes_recalculated",
        entity_type="app_config",
        entity_id=None,
        entity_label_snapshot="commission_percent,freight_percent",
        changes={
            key: {"before": before.get(key), "after": after.get(key)}
            for key in _TAX_CONFIG_KEYS
        },
        metadata={
            "route": "config",
            "source": "weighted_sales_30_days",
            "weights": result.get("weights", {}),
        },
    )
    await session.commit()
    return result
