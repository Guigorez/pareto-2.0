"""Regression tests for normalized, versioned task approvals."""

import asyncio
import json

import pytest
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlmodel import select

from app.core.company import Company
from app.modules.organization.authorization import CapabilityGrant, EffectiveAccess
from app.modules.tasks.focus_models import TaskActivity
from app.modules.tasks.models import Task
from app.modules.tasks.service import (
    TaskWorkflowConflict,
    decide_task_approval,
    submit_task_for_review,
    update_task,
)
from app.modules.tasks.schemas import TaskUpdate
from app.modules.tasks.workflow_models import ApprovalDecision, ApprovalRequest


def test_task_approval_is_versioned_and_cannot_be_self_approved() -> None:
    asyncio.run(_exercise_approval_workflow())


async def _exercise_approval_workflow() -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    session_factory = async_sessionmaker(engine, expire_on_commit=False)

    async with engine.begin() as connection:
        await connection.run_sync(Company.__table__.create)
        await connection.run_sync(Task.__table__.create)
        await connection.run_sync(TaskActivity.__table__.create)
        await connection.run_sync(ApprovalRequest.__table__.create)
        await connection.run_sync(ApprovalDecision.__table__.create)

    worker_access = EffectiveAccess(
        "worker-1",
        1,
        [CapabilityGrant("tasks.edit", scope="company")],
    )
    dual_role_access = EffectiveAccess(
        "worker-1",
        1,
        [
            CapabilityGrant("tasks.edit", scope="company"),
            CapabilityGrant("tasks.approve", scope="company"),
        ],
    )
    manager_access = EffectiveAccess(
        "manager-1",
        1,
        [CapabilityGrant("tasks.approve", scope="company")],
    )

    async with session_factory() as session:
        session.add(Company(
            id=1,
            slug="approval-test",
            name="Approval Test",
            erp_server="unused",
            erp_database="unused",
            erp_user="unused",
            erp_password="unused",
            schema_name="public",
        ))
        await session.flush()
        task = Task(company_id=1, title="Validar pedido", status="review")
        session.add(task)
        await session.flush()
        task_id = task.id
        assert task_id is not None

        submitted = await submit_task_for_review(
            session,
            task_id,
            1,
            actor_id="worker-1",
            actor_role="user",
            organization_access=worker_access,
        )
        assert submitted is not None
        assert submitted.approval_state == "pending"
        assert submitted.version == 2

        request = (await session.execute(
            select(ApprovalRequest).where(ApprovalRequest.task_id == task_id)
        )).scalar_one()
        assert request.state == "pending"
        assert request.submitted_task_version == 2
        assert json.loads(request.snapshot)["title"] == "Validar pedido"

        with pytest.raises(TaskWorkflowConflict):
            await update_task(
                session,
                task_id,
                company_id=1,
                actor_id="worker-1",
                actor_role="user",
                organization_access=worker_access,
                task_data=TaskUpdate(title="Tentativa durante revisão"),
            )

        with pytest.raises(PermissionError, match="não pode aprová-la"):
            await decide_task_approval(
                session,
                task_id,
                1,
                "approve",
                None,
                actor_id="worker-1",
                actor_role="user",
                organization_access=dual_role_access,
            )

        approved = await decide_task_approval(
            session,
            task_id,
            1,
            "approve",
            "Entrega validada",
            actor_id="manager-1",
            actor_role="user",
            organization_access=manager_access,
        )
        assert approved is not None
        assert approved.approval_state == "approved"
        assert approved.version == 3

        session.expire_all()
        persisted_request = (await session.execute(
            select(ApprovalRequest).where(ApprovalRequest.task_id == task_id)
        )).scalar_one()
        persisted_decision = (await session.execute(
            select(ApprovalDecision).where(ApprovalDecision.task_id == task_id)
        )).scalar_one()
        assert persisted_request.state == "approved"
        assert persisted_request.closed_at is not None
        assert persisted_decision.decision == "approve"
        assert persisted_decision.decided_by == "manager-1"
        assert persisted_decision.evaluated_task_version == 3
        assert persisted_decision.snapshot == persisted_request.snapshot

    await engine.dispose()
