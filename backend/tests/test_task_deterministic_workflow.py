"""Regression tests for normalized checklist and dependency gates."""

import asyncio
import json

import pytest
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.core.company import Company
from app.modules.tasks.focus_models import TaskActivity
from app.modules.tasks.focus_service import _assert_completion_ready
from app.modules.tasks.models import Task, TaskChecklistItem, TaskDependency
from app.modules.tasks.schemas import (
    TaskChecklistItemCreate,
    TaskChecklistItemUpdate,
    TaskDependencyCreate,
    TaskUpdate,
)
from app.modules.tasks.service import (
    TaskWorkflowConflict,
    _dependency_cycle_exists,
    create_task_checklist_item,
    create_task_dependency,
    update_task,
    update_task_checklist_item,
)


def test_checklist_and_dependencies_form_a_deterministic_completion_gate() -> None:
    asyncio.run(_exercise_deterministic_workflow())


async def _exercise_deterministic_workflow() -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    session_factory = async_sessionmaker(engine, expire_on_commit=False)

    async with engine.begin() as connection:
        await connection.run_sync(Company.__table__.create)
        await connection.run_sync(Task.__table__.create)
        await connection.run_sync(TaskActivity.__table__.create)
        await connection.run_sync(TaskChecklistItem.__table__.create)
        await connection.run_sync(TaskDependency.__table__.create)

    async with session_factory() as session:
        session.add(Company(
            id=1,
            slug="deterministic-test",
            name="Deterministic Test",
            erp_server="unused",
            erp_database="unused",
            erp_user="unused",
            erp_password="unused",
            schema_name="public",
        ))
        prerequisite = Task(company_id=1, title="Liberar compra", status="todo")
        delivery = Task(company_id=1, title="Enviar pedido", status="todo")
        session.add(prerequisite)
        session.add(delivery)
        await session.flush()
        assert prerequisite.id is not None
        assert delivery.id is not None

        item = await create_task_checklist_item(
            session,
            1,
            delivery.id,
            TaskChecklistItemCreate(title="Conferir documento", expected_version=1),
            actor_id="worker-1",
            actor_role="admin",
        )
        assert item is not None
        assert item.required is True
        assert delivery.version == 2
        assert json.loads(delivery.subtasks or "[]")[0]["title"] == "Conferir documento"

        dependency = await create_task_dependency(
            session,
            1,
            delivery.id,
            TaskDependencyCreate(depends_on_task_id=prerequisite.id, expected_version=2),
            actor_id="worker-1",
            actor_role="admin",
        )
        assert dependency is not None
        assert delivery.version == 3

        with pytest.raises(TaskWorkflowConflict, match="checklist"):
            await _assert_completion_ready(session, 1, delivery.id)

        completed_item = await update_task_checklist_item(
            session,
            1,
            delivery.id,
            item.id,
            TaskChecklistItemUpdate(completed=True, expected_version=3),
            actor_id="worker-1",
            actor_role="admin",
        )
        assert completed_item is not None
        assert completed_item.completed is True
        assert json.loads(delivery.subtasks or "[]")[0]["completed"] is True

        with pytest.raises(TaskWorkflowConflict, match="predecessoras"):
            await _assert_completion_ready(session, 1, delivery.id)

        with pytest.raises(TaskWorkflowConflict, match="predecessoras"):
            await update_task(
                session,
                delivery.id,
                company_id=1,
                actor_id="worker-1",
                actor_role="admin",
                task_data=TaskUpdate(status="done", expected_version=4),
            )

        prerequisite.status = "done"
        await session.flush()
        await _assert_completion_ready(session, 1, delivery.id)

        with pytest.raises(ValueError, match="ciclo"):
            await create_task_dependency(
                session,
                1,
                prerequisite.id,
                TaskDependencyCreate(depends_on_task_id=delivery.id, expected_version=1),
                actor_id="worker-1",
                actor_role="admin",
            )

        assert await _dependency_cycle_exists(
            session,
            1,
            task_id=prerequisite.id,
            depends_on_task_id=delivery.id,
        ) is True

    await engine.dispose()
