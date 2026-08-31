"""Regression checks for responsibility checklist template instantiation."""

import asyncio

from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlmodel import select

from app.core.company import Company
from app.modules.auth.models import Team
from app.modules.organization.models import OperationalResponsibility, OrganizationFunction
from app.modules.tasks.focus_models import TaskActivity
from app.modules.tasks.models import (
    Task,
    TaskAssignee,
    TaskChecklistItem,
    TaskChecklistTemplate,
    TaskChecklistTemplateItem,
)
from app.modules.tasks.schemas import TaskCreate, UserSchema
from app.modules.tasks.service import create_task


def test_responsibility_template_is_copied_as_an_independent_task_checklist() -> None:
    asyncio.run(_exercise_template_instantiation())


async def _exercise_template_instantiation() -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    session_factory = async_sessionmaker(engine, expire_on_commit=False)

    async with engine.begin() as connection:
        await connection.run_sync(Company.__table__.create)
        await connection.run_sync(Team.__table__.create)
        await connection.run_sync(OrganizationFunction.__table__.create)
        await connection.run_sync(OperationalResponsibility.__table__.create)
        await connection.run_sync(Task.__table__.create)
        await connection.run_sync(TaskAssignee.__table__.create)
        await connection.run_sync(TaskActivity.__table__.create)
        await connection.run_sync(TaskChecklistTemplate.__table__.create)
        await connection.run_sync(TaskChecklistTemplateItem.__table__.create)
        await connection.run_sync(TaskChecklistItem.__table__.create)

    async with session_factory() as session:
        session.add(Company(
            id=1,
            slug="template-test",
            name="Template Test",
            erp_server="unused",
            erp_database="unused",
            erp_user="unused",
            erp_password="unused",
            schema_name="public",
        ))
        responsibility = OperationalResponsibility(
            id=1,
            company_id=1,
            slug="close-month",
            name="Fechar mês",
            default_scope="company",
        )
        session.add(responsibility)
        session.add(TaskChecklistTemplate(
            id=1,
            company_id=1,
            responsibility_id=1,
            name="Fechamento mensal",
            created_by="admin",
            updated_by="admin",
        ))
        session.add(TaskChecklistTemplateItem(
            template_id=1,
            title="Conferir extrato",
            position=0,
            required=True,
        ))
        await session.commit()

        first = await create_task(
            session,
            company_id=1,
            actor_id="worker-1",
            actor_role="admin",
            task_data=TaskCreate(
                title="Fechamento de agosto",
                responsibility_id=1,
                assignees=[UserSchema(id="worker-1", name="Worker")],
            ),
        )
        await session.commit()
        first_items = (await session.execute(
            select(TaskChecklistItem).where(TaskChecklistItem.task_id == first.id)
        )).scalars().all()
        assert [(item.title, item.required) for item in first_items] == [("Conferir extrato", True)]

        template_item = (await session.execute(
            select(TaskChecklistTemplateItem).where(TaskChecklistTemplateItem.template_id == 1)
        )).scalar_one()
        template_item.title = "Conferir extrato bancário"
        await session.commit()

        second = await create_task(
            session,
            company_id=1,
            actor_id="worker-1",
            actor_role="admin",
            task_data=TaskCreate(title="Fechamento de setembro", responsibility_id=1),
        )
        await session.commit()
        second_items = (await session.execute(
            select(TaskChecklistItem).where(TaskChecklistItem.task_id == second.id)
        )).scalars().all()
        assert [item.title for item in second_items] == ["Conferir extrato bancário"]

        first_item = first_items[0]
        first_item.completed = True
        await session.commit()
        persisted_first = (await session.execute(
            select(TaskChecklistItem).where(TaskChecklistItem.task_id == first.id)
        )).scalar_one()
        assert persisted_first.title == "Conferir extrato"
        assert persisted_first.completed is True

    await engine.dispose()
