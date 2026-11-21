from datetime import date, datetime
from typing import Any, Callable, TypeVar

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import Session as SQLModelSession

_T = TypeVar("_T")


def _json_safe(value: Any) -> Any:
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, dict):
        return {k: _json_safe(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_json_safe(v) for v in value]
    return value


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
