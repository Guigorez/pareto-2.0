from typing import List, Optional

from fastapi import APIRouter, Depends, Request
from sqlmodel import Session, select

from app.core.dependencies import get_tenant_db_sync
from app.modules.config.models import AppConfig

router = APIRouter()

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
    company_id = request.state.company["id"]
    existing = session.exec(
        select(AppConfig)
        .where(AppConfig.key == config.key)
        .where(AppConfig.company_id == company_id)
    ).first()
    
    if existing:
        existing.value = config.value
        if config.description is not None:
            existing.description = config.description
        session.add(existing)
    else:
        config.company_id = company_id
        session.add(config)
    
    session.commit()
    from app.modules.sales.analytics_service import AnalyticsService
    AnalyticsService.clear_cache()
    return {"message": "Config updated", "key": config.key}

@router.post("/batch")
def set_configs_batch(request: Request, configs: List[ConfigUpdate], session: Session = Depends(get_tenant_db_sync)):
    company_id = request.state.company["id"]
    for config in configs:
        existing = session.exec(
            select(AppConfig)
            .where(AppConfig.key == config.key)
            .where(AppConfig.company_id == company_id)
        ).first()
        
        if existing:
            existing.value = config.value
            if config.description is not None:
                existing.description = config.description
            session.add(existing)
        else:
            new_config = AppConfig(
                key=config.key, 
                value=config.value, 
                description=config.description,
                company_id=company_id
            )
            session.add(new_config)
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
    from app.modules.config.tax_service import calculate_weighted_taxes
    company_id = request.state.company["id"]
    result = calculate_weighted_taxes(session, company_id)
    if "error" in result:
        from fastapi import HTTPException
        raise HTTPException(status_code=400, detail=result["error"])
    return result
