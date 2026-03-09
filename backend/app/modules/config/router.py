from typing import List, Optional

from fastapi import APIRouter, Depends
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
def get_all_config(session: Session = Depends(get_tenant_db_sync)):
    return session.exec(select(AppConfig)).all()

@router.get("/{key}", response_model=Optional[AppConfig])
def get_config(key: str, session: Session = Depends(get_tenant_db_sync)):
    config = session.exec(select(AppConfig).where(AppConfig.key == key)).first()
    return config

from pydantic import BaseModel


class ConfigUpdate(BaseModel):
    key: str
    value: str
    description: Optional[str] = None

@router.post("/")
def set_config(config: AppConfig, session: Session = Depends(get_tenant_db_sync)):
    existing = session.exec(select(AppConfig).where(AppConfig.key == config.key)).first()
    if existing:
        existing.value = config.value
        if config.description is not None:
            existing.description = config.description
        session.add(existing)
    else:
        session.add(config)
    session.commit()
    return {"message": "Config updated", "key": config.key}

@router.post("/batch")
def set_configs_batch(configs: List[ConfigUpdate], session: Session = Depends(get_tenant_db_sync)):
    for config in configs:
        existing = session.exec(select(AppConfig).where(AppConfig.key == config.key)).first()
        if existing:
            existing.value = config.value
            if config.description is not None:
                existing.description = config.description
            session.add(existing)
        else:
            new_config = AppConfig(key=config.key, value=config.value, description=config.description)
            session.add(new_config)
    session.commit()
    return {"message": "Configs batch updated"}
