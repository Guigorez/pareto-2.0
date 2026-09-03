from typing import List, Optional

from fastapi import APIRouter, Depends, Request
from sqlmodel import Session, select

from app.core.capability_guard import require_capability_sync
from app.core.dependencies import get_tenant_db_sync
from app.modules.audit.service import audit_request_context, record_audit_event_sync
from app.modules.config.models import AppConfig

router = APIRouter()

_TAX_CONFIG_KEYS = ("commission_percent", "freight_percent")


def _require_config_manage(request: Request, session: Session) -> dict:
    """Require the explicit configuration capability for every write route."""

    user = getattr(request.state, "user", {})
    if isinstance(user, dict) and user.get("is_superuser"):
        return user
    return require_capability_sync(
        request,
        session,
        "config.manage",
        allow_any_active_team=True,
    )


def _config_snapshot(session: Session, company_id: int, keys: tuple[str, ...]) -> dict[str, str]:
    configs = session.exec(
        select(AppConfig).where(
            AppConfig.company_id == company_id,
            AppConfig.key.in_(keys),
        )
    ).all()
    return {config.key: config.value for config in configs}


def _record_config_audit(
    request: Request,
    session: Session,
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
    record_audit_event_sync(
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
def get_all_config(request: Request, session: Session = Depends(get_tenant_db_sync)):
    company_id = request.state.company["id"]
    return session.exec(select(AppConfig).where(AppConfig.company_id == company_id)).all()

@router.get("/{key}", response_model=Optional[AppConfig])
def get_config(key: str, request: Request, session: Session = Depends(get_tenant_db_sync)):
    company_id = request.state.company["id"]
    config = session.exec(
        select(AppConfig)
        .where(AppConfig.key == key)
        .where(AppConfig.company_id == company_id)
    ).first()
    return config

from pydantic import BaseModel

class ConfigUpdate(BaseModel):
    key: str
    value: str
    description: Optional[str] = None

@router.post("/")
def set_config(request: Request, config: AppConfig, session: Session = Depends(get_tenant_db_sync)):
    _require_config_manage(request, session)
    company_id = request.state.company["id"]
    existing = session.exec(
        select(AppConfig)
        .where(AppConfig.key == config.key)
        .where(AppConfig.company_id == company_id)
    ).first()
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

    session.flush()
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
    session.commit()
    from app.modules.sales.analytics_service import AnalyticsService
    AnalyticsService.clear_cache()
    return {"message": "Config updated", "key": config.key}

@router.post("/batch")
def set_configs_batch(request: Request, configs: List[ConfigUpdate], session: Session = Depends(get_tenant_db_sync)):
    _require_config_manage(request, session)
    company_id = request.state.company["id"]
    audited_items = []
    for config in configs:
        existing = session.exec(
            select(AppConfig)
            .where(AppConfig.key == config.key)
            .where(AppConfig.company_id == company_id)
        ).first()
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
                company_id=company_id
            )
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
        session.flush()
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
    session.commit()
    from app.modules.sales.analytics_service import AnalyticsService
    AnalyticsService.clear_cache()
    return {"message": "Configs batch updated"}

@router.post("/recalculate-taxes")
def recalculate_taxes(request: Request, session: Session = Depends(get_tenant_db_sync)):
    """
    Recalculates global commission and freight based on the weighted average 
    of marketplace sales from the last 30 days.
    """
    _require_config_manage(request, session)
    from app.modules.config.tax_service import calculate_weighted_taxes
    company_id = request.state.company["id"]
    before = _config_snapshot(session, company_id, _TAX_CONFIG_KEYS)
    result = calculate_weighted_taxes(session, company_id)
    if "error" in result:
        from fastapi import HTTPException
        raise HTTPException(status_code=400, detail=result["error"])
    session.flush()
    after = _config_snapshot(session, company_id, _TAX_CONFIG_KEYS)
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
    session.commit()
    return result
