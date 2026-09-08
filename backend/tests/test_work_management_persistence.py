"""Integration checks for the shared Kanban/widget task contract."""

import asyncio
from datetime import datetime, time

import pytest
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlmodel import select

from app.core.company import Company
from app.modules.tasks.focus_models import DailyPlan, DailyPlanItem, FocusSession, TaskActivity, TaskFocusPlan
from app.modules.tasks.focus_service import (
    add_plan_item,
    block_task,
    complete_focus,
    get_focus_state,
    get_activity_feed,
    get_unified_calendar,
    get_plan_candidates,
    get_task_focus_plan,
    quick_capture_task,
    remove_plan_item,
    unblock_task,
    update_task_focus_plan,
    update_plan_item_schedule,
)
from app.modules.tasks.models import CalendarEvent, Task, TaskAssignee, TaskBoard, TaskChecklistItem
from app.modules.tasks.focus_schemas import (
    FocusCompletionCriterion,
    FocusEvidence,
    QuickCaptureCreate,
    TaskFocusPlanUpdate,
)
from app.modules.tasks.schemas import BoardCreate, TaskCreate, TaskUpdate, UserSchema
from app.modules.tasks.service import create_board, create_task, get_boards, get_tasks, update_task


def test_task_lifecycle_persists_assignments_visibility_and_activity() -> None:
    asyncio.run(_exercise_task_lifecycle())


async def _exercise_task_lifecycle() -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    session_factory = async_sessionmaker(engine, expire_on_commit=False)

    async with engine.begin() as connection:
        await connection.run_sync(Company.__table__.create)
        await connection.run_sync(TaskBoard.__table__.create)
        await connection.run_sync(Task.__table__.create)
        await connection.run_sync(CalendarEvent.__table__.create)
        await connection.run_sync(TaskAssignee.__table__.create)
        await connection.run_sync(DailyPlan.__table__.create)
        await connection.run_sync(DailyPlanItem.__table__.create)
        await connection.run_sync(FocusSession.__table__.create)
        await connection.run_sync(TaskFocusPlan.__table__.create)
        await connection.run_sync(TaskActivity.__table__.create)
        await connection.run_sync(TaskChecklistItem.__table__.create)

    async with session_factory() as session:
        session.add(Company(
            id=1,
            slug="pareto-test",
            name="Pareto Test",
            erp_server="unused",
            erp_database="unused",
            erp_user="unused",
            erp_password="unused",
            schema_name="public",
        ))
        await session.flush()

        board = await create_board(session, 1, BoardCreate(name="Campanhas", description="Fluxo de marketing"), actor_role="user")
        assert board.id is not None
        assert [item.id for item in await get_boards(session, 1)] == [board.id]

        task = await create_task(
            session,
            company_id=1,
            actor_id="user-1",
            actor_role="user",
            actor_teams=["marketing"],
            task_data=TaskCreate(
                title="Publicar campanha",
                board_id=board.id,
                visibility_scope="team",
                team_id="marketing",
                assignees=[UserSchema(id="user-1", name="Clara")],
            ),
        )

        assert task.id is not None
        assert task.board_id == board.id
        assignment = (await session.execute(
            select(TaskAssignee).where(TaskAssignee.task_id == task.id)
        )).scalar_one()
        assert assignment.user_id == "user-1"
        assert assignment.role == "primary"

        focus_plan = await update_task_focus_plan(
            session,
            company_id=1,
            actor={
                "id": "user-1",
                "role": "user",
                "team_ids": ["marketing"],
                "is_superuser": False,
            },
            task_id=task.id,
            payload=TaskFocusPlanUpdate(
                objective="Campanha publicada e validada",
                next_action="Revisar o criativo final",
                completion_criteria=[
                    FocusCompletionCriterion(
                        id="criterion-1",
                        title="Criativo aprovado",
                        completed=False,
                    )
                ],
                evidence=[
                    FocusEvidence(
                        id="evidence-1",
                        title="Aprovação registrada",
                        note="Validada pela liderança",
                    )
                ],
            ),
        )
        assert focus_plan["objective"] == "Campanha publicada e validada"
        assert focus_plan["completion_criteria"][0]["completed"] is False
        persisted_focus_plan = await get_task_focus_plan(
            session,
            1,
            {
                "id": "user-1",
                "role": "user",
                "team_ids": ["marketing"],
                "is_superuser": False,
            },
            task.id,
        )
        assert persisted_focus_plan["version"] == 2
        assert persisted_focus_plan["evidence"][0]["title"] == "Aprovação registrada"

        with pytest.raises(ValueError, match=r"(?:critérios|itens) obrigatórios"):
            await complete_focus(
                session,
                company_id=1,
                actor={
                    "id": "user-1",
                    "role": "user",
                    "team_ids": ["marketing"],
                    "is_superuser": False,
                },
                task_id=task.id,
            )

        await update_task_focus_plan(
            session,
            company_id=1,
            actor={
                "id": "user-1",
                "role": "user",
                "team_ids": ["marketing"],
                "is_superuser": False,
            },
            task_id=task.id,
            payload=TaskFocusPlanUpdate(
                completion_criteria=[
                    FocusCompletionCriterion(
                        id="criterion-1",
                        title="Criativo aprovado",
                        completed=True,
                    )
                ],
            ),
        )

        visible = await get_tasks(
            session,
            company_id=1,
            actor_id="user-1",
            actor_teams=["marketing"],
            owner_id="user-1",
            scope="team",
            team_id="marketing",
        )
        hidden = await get_tasks(
            session,
            company_id=1,
            actor_id="user-2",
            actor_teams=["financeiro"],
            owner_id="user-2",
            scope="team",
            team_id="financeiro",
        )
        assert [item.id for item in visible] == [task.id]
        assert hidden == []

        actor = {
            "id": "user-1",
            "role": "user",
            "team_ids": ["marketing"],
            "is_superuser": False,
        }
        today = task.created_at.date()
        planned = await add_plan_item(
            session,
            1,
            actor,
            today,
            task.id,
            position=0,
            scheduled_start_at=datetime.combine(today, time(9, 0)),
            scheduled_end_at=datetime.combine(today, time(10, 0)),
        )
        assert planned["task_id"] == task.id
        calendar = await get_unified_calendar(session, 1, actor, today, today)
        planned_blocks = [entry for entry in calendar["entries"] if entry["kind"] == "planned_block"]
        assert planned_blocks[0]["task_id"] == task.id
        assert planned_blocks[0]["start_at"].hour == 9
        await update_plan_item_schedule(
            session,
            1,
            actor,
            today,
            task.id,
            datetime.combine(today, time(11, 0)),
            datetime.combine(today, time(12, 0)),
        )
        rescheduled_calendar = await get_unified_calendar(session, 1, actor, today, today)
        rescheduled_blocks = [entry for entry in rescheduled_calendar["entries"] if entry["kind"] == "planned_block"]
        assert rescheduled_blocks[0]["start_at"].hour == 11
        candidates = await get_plan_candidates(session, 1, actor, today)
        assert candidates == []
        removed_state = await remove_plan_item(session, 1, actor, today, task.id)
        assert removed_state["next_items"] == []

        quick_state = await quick_capture_task(
            session,
            1,
            actor,
            QuickCaptureCreate(title="Anotar ideia", local_date=today),
        )
        assert len(quick_state["next_items"]) == 1

        blocked = await block_task(
            session,
            company_id=1,
            actor=actor,
            task_id=task.id,
            reason="Aguardando aprovação",
        )
        assert blocked.status == "blocked"

        unblocked = await unblock_task(
            session,
            company_id=1,
            actor=actor,
            task_id=task.id,
        )
        assert unblocked.status == "todo"

        restored_state = await get_focus_state(session, 1, actor, today)
        assert len(restored_state["next_items"]) == 1

        moved = await update_task(
            session,
            task.id,
            company_id=1,
            actor_id="user-1",
            actor_role="user",
            actor_teams=["marketing"],
            task_data=TaskUpdate(status="done"),
        )
        assert moved is not None
        assert moved.status == "done"
        assert moved.completed_at is not None

        activities = (await session.execute(
            select(TaskActivity)
            .where(TaskActivity.task_id == task.id)
            .order_by(TaskActivity.id)
        )).scalars().all()
        assert [activity.event_type for activity in activities] == [
            "task_created",
            "focus_plan_updated",
            "focus_plan_updated",
            "daily_plan_schedule_updated",
            "task_blocked",
            "task_unblocked",
            "task_status_changed",
        ]
        assert activities[-1].from_status == "todo"
        assert activities[-1].to_status == "done"

        activity_feed = await get_activity_feed(session, 1, actor, limit=20)
        assert activity_feed[0]["task_title"] == "Publicar campanha"
        assert any(item["event_type"] == "focus_plan_updated" for item in activity_feed)

    await engine.dispose()
