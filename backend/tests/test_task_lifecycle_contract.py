"""Regression tests for the first operational lifecycle contract."""

import asyncio

import pytest
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.core.company import Company
from app.modules.tasks.models import Task
from app.modules.tasks.schemas import TaskUpdate
from app.modules.tasks.service import (
    TaskVersionConflict,
    delete_task,
    get_task_by_id,
    restore_task,
    update_task,
    validate_task_transition,
)


def test_task_transition_contract_keeps_intake_states_and_rejects_invalid_values() -> None:
    validate_task_transition("inbox", "in_progress")
    validate_task_transition("todo", "done")
    validate_task_transition("blocked", "in_progress")

    with pytest.raises(ValueError, match="Estado de tarefa inválido"):
        validate_task_transition("todo", "not-a-task-state")

    with pytest.raises(ValueError, match="Transição de tarefa inválida"):
        validate_task_transition("canceled", "done")


def test_task_version_conflict_and_archive_are_recoverable() -> None:
    asyncio.run(_exercise_task_version_and_archive())


async def _exercise_task_version_and_archive() -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    session_factory = async_sessionmaker(engine, expire_on_commit=False)

    async with engine.begin() as connection:
        await connection.run_sync(Company.__table__.create)
        await connection.run_sync(Task.__table__.create)

    async with session_factory() as session:
        session.add(Company(
            id=1,
            slug="contract-test",
            name="Contract Test",
            erp_server="unused",
            erp_database="unused",
            erp_user="unused",
            erp_password="unused",
            schema_name="public",
        ))
        await session.flush()
        task = Task(company_id=1, title="Contrato de execução", status="todo")
        session.add(task)
        await session.flush()
        task_id = task.id
        assert task_id is not None
        assert task.version == 1

        updated = await update_task(
            session,
            task_id,
            company_id=1,
            actor_role="admin",
            task_data=TaskUpdate(title="Contrato atualizado", expected_version=1),
        )
        assert updated is not None
        assert updated.version == 2

        with pytest.raises(TaskVersionConflict):
            await update_task(
                session,
                task_id,
                company_id=1,
                actor_role="admin",
                task_data=TaskUpdate(title="Sobrescrita indevida", expected_version=1),
            )

        assert await delete_task(session, task_id, company_id=1, actor_role="admin") is True
        assert await get_task_by_id(session, task_id, company_id=1) is None

        archived = await get_task_by_id(
            session,
            task_id,
            company_id=1,
            include_archived=True,
        )
        assert archived is not None
        assert archived.archived_at is not None
        assert archived.version == 3
        assert archived.archive_reason

        restored = await restore_task(
            session,
            task_id,
            company_id=1,
            actor_role="admin",
        )
        assert restored is not None
        assert restored.archived_at is None
        assert restored.version == 4
        assert await get_task_by_id(session, task_id, company_id=1) is not None

    await engine.dispose()
