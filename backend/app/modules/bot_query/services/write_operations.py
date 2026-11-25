from hashlib import sha256
import json
from typing import Any

from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.dialects.postgresql import insert as postgres_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.time import utcnow
from app.modules.bot_query.models import McpWriteOperation


async def reserve_write(
    db: AsyncSession,
    *,
    company_id: int,
    operation: str,
    idempotency_key: str,
    payload: dict[str, Any],
    external: bool = False,
) -> tuple[McpWriteOperation, dict[str, Any] | None]:
    """Reserve before a write. For Correios, persist the reservation before sending it."""
    fingerprint = sha256(
        json.dumps(payload, sort_keys=True, allow_nan=False).encode()
    ).hexdigest()
    pk = (company_id, operation, idempotency_key)
    postgres = db.get_bind().dialect.name == "postgresql"
    insert = postgres_insert if postgres else sqlite_insert
    statement = (
        insert(McpWriteOperation)
        .values(
            company_id=company_id,
            operation=operation,
            idempotency_key=idempotency_key,
            payload_hash=fingerprint,
            created_at=utcnow(),
        )
        .on_conflict_do_nothing(
            index_elements=["company_id", "operation", "idempotency_key"]
        )
        .returning(McpWriteOperation.idempotency_key)
    )
    inserted = (await db.execute(statement)).scalar_one_or_none() is not None
    if inserted and external:
        search_path = (
            await db.scalar(text("SELECT current_setting('search_path')"))
            if postgres
            else None
        )
        await db.commit()
        if search_path is not None:
            await db.execute(
                text("SELECT set_config('search_path', :search_path, true)"),
                {"search_path": search_path},
            )

    record = await db.get(McpWriteOperation, pk)
    if record is None:
        raise HTTPException(
            status_code=409, detail="O estado da operação mudou durante esta tentativa."
        )
    if inserted:
        return record, None
    if record.payload_hash != fingerprint:
        raise HTTPException(
            status_code=409, detail="Chave de idempotência já usada com outros dados."
        )
    if record.response is None:
        raise HTTPException(
            status_code=423,
            detail="Confirme o estado da operação nos Correios antes de reenviar.",
        )
    return record, record.response
