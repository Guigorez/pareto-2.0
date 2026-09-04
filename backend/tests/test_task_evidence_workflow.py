"""Tests for task waiting_third_party status and external activity evidence gates."""

import asyncio
import pytest
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.core.company import Company
from app.modules.organization.authorization import CapabilityGrant, EffectiveAccess
from app.modules.tasks.focus_models import TaskActivity
from app.modules.tasks.models import Task, TaskAssignee
from app.modules.tasks.schemas import TaskCreate, TaskUpdate
from app.modules.tasks.service import (
    TaskWorkflowConflict,
    create_task,
    register_task_evidence,
    update_task,
)


def test_task_waiting_third_party_and_evidence_gate() -> None:
    asyncio.run(_exercise_evidence_workflow())


async def _exercise_evidence_workflow() -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    session_factory = async_sessionmaker(engine, expire_on_commit=False)

    async with engine.begin() as connection:
        await connection.run_sync(Company.__table__.create)
        await connection.run_sync(Task.__table__.create)
        await connection.run_sync(TaskAssignee.__table__.create)
        await connection.run_sync(TaskActivity.__table__.create)

    user_access = EffectiveAccess(
        "worker-1",
        1,
        [
            CapabilityGrant("tasks.create", scope="company"),
            CapabilityGrant("tasks.edit", scope="company"),
        ],
    )

    async with session_factory() as session:
        session.add(
            Company(
                id=1,
                name="Animoshop",
                slug="animoshop",
                erp_server="unused",
                erp_database="unused",
                erp_user="unused",
                erp_password="unused",
                schema_name="public",
            )
        )
        await session.commit()

    # Step 1: Create a task for external billing/follow-up
    async with session_factory() as session:
        task = await create_task(
            session,
            1,
            TaskCreate(
                title="Cobrar fechamento fiscal da contabilidade",
                status="todo",
                owner_id="worker-1",
                waiting_third_party_entity="Contabilidade Externa",
            ),
            actor_id="worker-1",
        )
        await session.commit()
        assert task.id is not None
        task_id = task.id

    # Step 2: Transition to waiting_third_party
    async with session_factory() as session:
        updated = await update_task(
            session,
            task_id,
            1,
            TaskUpdate(status="waiting_third_party"),
            actor_id="worker-1",
            organization_access=user_access,
        )
        await session.commit()
        assert updated.status == "waiting_third_party"
        assert updated.waiting_third_party_since is not None
        assert updated.requires_evidence is True

    # Step 3: Attempt to mark as done without evidence fails
    async with session_factory() as session:
        with pytest.raises(TaskWorkflowConflict, match="requer registro de evidência"):
            await update_task(
                session,
                task_id,
                1,
                TaskUpdate(status="done"),
                actor_id="worker-1",
                organization_access=user_access,
            )

    # Step 4: Register evidence (e.g. ticket protocol / receipt link)
    async with session_factory() as session:
        evidenced = await register_task_evidence(
            session,
            task_id,
            1,
            evidence_protocol="PROTO-2026-08819",
            evidence_url="https://drive.google.com/file/d/comprovante_fiscal.pdf",
            evidence_text="Retorno recebido e validado com o contador.",
            actor_id="worker-1",
            organization_access=user_access,
        )
        await session.commit()
        assert evidenced.evidence_protocol == "PROTO-2026-08819"
        assert evidenced.evidence_registered_by == "worker-1"
        assert evidenced.evidence_registered_at is not None

    # Step 5: Now marking as done succeeds
    async with session_factory() as session:
        done_task = await update_task(
            session,
            task_id,
            1,
            TaskUpdate(status="done"),
            actor_id="worker-1",
            organization_access=user_access,
        )
        await session.commit()
        assert done_task.status == "done"
        assert done_task.completed_at is not None
