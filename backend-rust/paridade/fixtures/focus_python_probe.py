"""Run the Python focus service against the disposable focus parity database."""
import asyncio
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "backend"))

from sqlalchemy import text
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from app.core.company import Company as _Company  # register the company FK target in SQLModel metadata
from app.modules.tasks import focus_service
from app.modules.tasks.service import TaskWorkflowConflict


ACTOR = {"id": "u1", "role": "admin", "team_ids": [], "is_superuser": True, "organization_access": None}
COMPANY = 1
LOCAL_DATE = __import__("datetime").date(2026, 12, 4)


async def main() -> None:
    engine = create_async_engine(os.environ["PARETO_TEST_DATABASE_URL"])
    sessions = async_sessionmaker(engine, expire_on_commit=False)

    async with sessions() as db, db.begin():
        started = await focus_service.start_focus(db, COMPANY, ACTOR, 101, "web", LOCAL_DATE)
        assert started["active_session"]["task_id"] == 101
        assert started["active_session"]["focus_plan"]["task_id"] == 101

    async with sessions() as db, db.begin():
        state = await focus_service.get_focus_state(db, COMPANY, ACTOR, LOCAL_DATE)
        assert all(task["id"] != 202 for task in state["blocked_items"])

    try:
        async with sessions() as db, db.begin():
            await focus_service.complete_focus(db, COMPANY, ACTOR, 101, LOCAL_DATE)
    except TaskWorkflowConflict:
        pass
    else:
        raise AssertionError("required checklist must block completion")

    async with sessions() as db, db.begin():
        paused = await focus_service.pause_focus(db, COMPANY, ACTOR, "paused", LOCAL_DATE)
        assert paused["active_session"] is None
    async with sessions() as db, db.begin():
        ended = await db.execute(text("SELECT ended_at IS NOT NULL FROM focus_sessions WHERE company_id=1 AND user_id='u1' AND task_id=101 ORDER BY id DESC LIMIT 1"))
        assert ended.scalar_one()
        await db.execute(text("UPDATE task_checklist_items SET completed=TRUE,completed_by='u1',completed_at=CURRENT_TIMESTAMP WHERE company_id=1 AND task_id=101"))
    async with sessions() as db, db.begin():
        await focus_service.start_focus(db, COMPANY, ACTOR, 101, "web", LOCAL_DATE)
    async with sessions() as db, db.begin():
        completed = await focus_service.complete_focus(db, COMPANY, ACTOR, 101, LOCAL_DATE)
        assert completed["active_session"] is None
        assert any(item["task_id"] == 101 for item in completed["completed_items"])
    async with sessions() as db:
        status = await db.execute(text("SELECT status FROM tasks WHERE company_id=1 AND id=101"))
        history = await db.execute(text("SELECT COUNT(*) FROM task_activity WHERE company_id=1 AND task_id=101 AND event_type IN ('focus_started','focus_paused','task_completed')"))
        assert status.scalar_one() == "done"
        assert history.scalar_one() >= 4

    await engine.dispose()
    print("Python focus fixture: start/state, checklist conflict, pause persistence, tenant isolation and completion passed")


asyncio.run(main())
