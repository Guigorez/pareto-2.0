"""Tests for Task Execution Context, Operational Resource Links and Financial Reading Adapter."""

import asyncio
from datetime import date, datetime, timedelta
from decimal import Decimal
import pytest
from unittest.mock import patch
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

from app.core.company import Company
from app.core.time import utcnow
from sqlmodel import select
from app.modules.finance.models import FinancialCategory, FinancialPosting
from app.modules.organization.authorization import CapabilityGrant, EffectiveAccess
from app.modules.purchase.models import ImportOperation, PurchaseOrder
from app.modules.tasks.adapters.finance_adapter import (
    actor_can_view_finance,
    resolve_financial_period,
    resolve_financial_posting,
)
from app.modules.tasks.adapters.procurement_adapter import (
    actor_can_view_purchases,
    resolve_purchase_operation,
)
from app.modules.tasks.execution_schemas import TaskResourceLinkCreate
from app.modules.tasks.focus_models import (
    DailyPlan,
    DailyPlanItem,
    FocusSession,
    TaskActivity,
    TaskFocusPlan,
)
from app.modules.tasks.focus_schemas import FocusCompletionCriterion, TaskFocusPlanUpdate
from app.modules.tasks.focus_service import (
    get_focus_state,
    get_task_focus_plan,
    update_task_focus_plan,
)
from app.modules.tasks.models import (
    Task,
    TaskAssignee,
    TaskChecklistItem,
    TaskDependency,
    TaskResourceLink,
)
from app.modules.tasks.resource_service import (
    apply_execution_proposal,
    create_resource_link,
    delete_resource_link,
    get_task_execution_context,
    list_resource_links,
)
from app.modules.tasks.schemas import TaskCreate
from app.modules.tasks.service import (
    TaskWorkflowConflict,
    assert_task_completion_ready,
    create_task,
    decide_task_approval,
    submit_task_for_review,
)
from app.modules.tasks.workflow_models import ApprovalDecision, ApprovalRequest


def _make_company(id: int = 1, name: str = "Animoshop", slug: str = "animoshop") -> Company:
    return Company(
        id=id,
        name=name,
        slug=slug,
        erp_server="unused",
        erp_database="unused",
        erp_user="unused",
        erp_password="unused",
        schema_name="public",
    )


async def _create_test_session_factory():
    engine = create_async_engine(
        "sqlite+aiosqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    async with engine.begin() as conn:
        await conn.run_sync(Company.__table__.create)
        await conn.run_sync(Task.__table__.create)
        await conn.run_sync(TaskAssignee.__table__.create)
        await conn.run_sync(TaskChecklistItem.__table__.create)
        await conn.run_sync(TaskDependency.__table__.create)
        await conn.run_sync(TaskFocusPlan.__table__.create)
        await conn.run_sync(TaskActivity.__table__.create)
        await conn.run_sync(TaskResourceLink.__table__.create)
        await conn.run_sync(ApprovalRequest.__table__.create)
        await conn.run_sync(ApprovalDecision.__table__.create)
        await conn.run_sync(FinancialCategory.__table__.create)
        await conn.run_sync(FinancialPosting.__table__.create)
        await conn.run_sync(DailyPlan.__table__.create)
        await conn.run_sync(DailyPlanItem.__table__.create)
        await conn.run_sync(FocusSession.__table__.create)
        await conn.run_sync(ImportOperation.__table__.create)
        await conn.run_sync(PurchaseOrder.__table__.create)
    return engine, async_sessionmaker(engine, expire_on_commit=False)


def test_canonical_checklist_synchronization() -> None:
    """Fase 0: Focus plan completion_criteria must synchronize into TaskChecklistItem."""
    asyncio.run(_canonical_checklist_synchronization())


async def _canonical_checklist_synchronization() -> None:
    engine, session_factory = await _create_test_session_factory()
    try:
        async with session_factory() as session:
            session.add(_make_company(id=1, name="Animoshop", slug="animoshop"))
            await session.commit()

        actor = {
            "id": "camila-1",
            "role": "user",
            "team_ids": [],
            "is_superuser": False,
            "organization_access": EffectiveAccess(
                "camila-1", 1, [CapabilityGrant("tasks.create"), CapabilityGrant("tasks.edit")]
            ),
        }

        # 1. Create a task
        async with session_factory() as session:
            task = await create_task(
                session,
                1,
                TaskCreate(title="Conferência Financeira - Agosto/2026"),
                actor_id=actor["id"],
            )
            await session.commit()
            task_id = task.id

        # 2. Update focus plan with completion criteria
        async with session_factory() as session:
            payload = TaskFocusPlanUpdate(
                objective="Conferir todos os lançamentos bancários de agosto",
                completion_criteria=[
                    FocusCompletionCriterion(id="c1", title="Verificar pendências de categoria", required=True),
                    FocusCompletionCriterion(id="c2", title="Identificar pagamentos sem data", required=True),
                    FocusCompletionCriterion(id="c3", title="Anotar justificativas", required=False),
                ],
            )
            plan = await update_task_focus_plan(session, 1, actor, task_id, payload)
            await session.commit()

            assert len(plan["completion_criteria"]) == 3

        # 3. Verify that TaskChecklistItem rows were created canonically
        async with session_factory() as session:
            plan_read = await get_task_focus_plan(session, 1, actor, task_id)
            assert len(plan_read["completion_criteria"]) == 3

            # Completion gate must block because required items are pending
            with pytest.raises(TaskWorkflowConflict, match="Verifique todos os itens obrigatórios"):
                await assert_task_completion_ready(session, 1, task_id)

        # 4. Mark required items as completed via focus plan update
        async with session_factory() as session:
            payload = TaskFocusPlanUpdate(
                completion_criteria=[
                    FocusCompletionCriterion(id="c1", title="Verificar pendências de categoria", required=True, completed=True),
                    FocusCompletionCriterion(id="c2", title="Identificar pagamentos sem data", required=True, completed=True),
                    FocusCompletionCriterion(id="c3", title="Anotar justificativas", required=False, completed=False),
                ],
            )
            await update_task_focus_plan(session, 1, actor, task_id, payload)
            await session.commit()

        # 5. Now completion must succeed
        async with session_factory() as session:
            await assert_task_completion_ready(session, 1, task_id)
    finally:
        await engine.dispose()


def test_resource_links_crud_and_validation() -> None:
    """Fase 1: Manage operational resource links on tasks."""
    asyncio.run(_resource_links_crud_and_validation())


async def _resource_links_crud_and_validation() -> None:
    engine, session_factory = await _create_test_session_factory()
    try:
        async with session_factory() as session:
            session.add(_make_company(id=1, name="Animoshop", slug="animoshop"))
            await session.commit()

        actor = {
            "id": "andre-1",
            "role": "user",
            "team_ids": [],
            "is_superuser": False,
            "organization_access": EffectiveAccess(
                "andre-1", 1, [CapabilityGrant("tasks.create"), CapabilityGrant("tasks.edit")]
            ),
        }

        async with session_factory() as session:
            task = await create_task(session, 1, TaskCreate(title="Conferir Agosto"), actor_id=actor["id"])
            await session.commit()
            task_id = task.id

        # 1. Add valid financial_period link
        async with session_factory() as session:
            link_payload = TaskResourceLinkCreate(
                resource_type="financial_period",
                parameters={"start_date": "2026-08-01", "end_date": "2026-08-31", "date_basis": "due_date"},
                purpose="verification",
            )
            created = await create_resource_link(session, 1, actor, task_id, link_payload)
            await session.commit()
            assert created.id is not None
            assert created.resource_type == "financial_period"
            assert created.parameters["date_basis"] == "due_date"
            link_id = created.id

        # 2. Add invalid link (disallowed resource type)
        async with session_factory() as session:
            invalid_payload = TaskResourceLinkCreate(
                resource_type="arbitrary_sql_injection",
                parameters={"query": "SELECT * FROM users"},
            )
            with pytest.raises(ValueError, match="Tipo de recurso 'arbitrary_sql_injection' não suportado"):
                await create_resource_link(session, 1, actor, task_id, invalid_payload)

        # 3. List links
        async with session_factory() as session:
            links = await list_resource_links(session, 1, actor, task_id)
            assert len(links) == 1
            assert links[0].id == link_id

        # 4. Delete link
        async with session_factory() as session:
            deleted = await delete_resource_link(session, 1, actor, task_id, link_id)
            await session.commit()
            assert deleted is True

            links_after = await list_resource_links(session, 1, actor, task_id)
            assert len(links_after) == 0
    finally:
        await engine.dispose()


def test_deterministic_financial_adapter_and_findings() -> None:
    """Fase 1 & 2: Financial reading adapter executes deterministic rules (zero IA)."""
    asyncio.run(_deterministic_financial_adapter_and_findings())


async def _deterministic_financial_adapter_and_findings() -> None:
    engine, session_factory = await _create_test_session_factory()
    today = date.today()
    yesterday = today - timedelta(days=2)

    try:
        async with session_factory() as session:
            session.add(_make_company(id=1, name="Animoshop", slug="animoshop"))
            session.add(_make_company(id=2, name="OtherCo", slug="otherco"))

            # Company 1 Category
            cat_supplies = FinancialCategory(id=10, company_id=1, name="Insumos")
            session.add(cat_supplies)

            # Postings in Company 1:
            # 1. Normal paid posting
            session.add(FinancialPosting(
                id=101,
                company_id=1,
                type="payable",
                title="Fornecedor Embalagens",
                category_id=10,
                due_date=date(2026, 8, 10),
                payment_date=date(2026, 8, 10),
                amount=Decimal("1500.00"),
                status="paid",
                beneficiary="Embalagens SA",
            ))
            # 2. Missing category
            session.add(FinancialPosting(
                id=102,
                company_id=1,
                type="payable",
                title="Despesa Sem Categoria",
                category_id=None,
                due_date=date(2026, 8, 15),
                amount=Decimal("350.00"),
                status="pending",
                beneficiary="Papelaria Silva",
            ))
            # 3. Paid without payment date
            session.add(FinancialPosting(
                id=103,
                company_id=1,
                type="payable",
                title="Serviço de Limpeza",
                category_id=10,
                due_date=date(2026, 8, 20),
                payment_date=None,  # Inconsistent!
                amount=Decimal("800.00"),
                status="paid",
                beneficiary="Limpa Bem",
            ))
            # 4. Duplicate candidate A
            session.add(FinancialPosting(
                id=104,
                company_id=1,
                type="payable",
                title="Assinatura Software (A)",
                category_id=10,
                due_date=date(2026, 8, 25),
                amount=Decimal("99.90"),
                status="pending",
                beneficiary="TechCorp",
            ))
            # 5. Duplicate candidate B (same type, amount, due_date)
            session.add(FinancialPosting(
                id=105,
                company_id=1,
                type="payable",
                title="Assinatura Software (B)",
                category_id=10,
                due_date=date(2026, 8, 25),
                amount=Decimal("99.90"),
                status="pending",
                beneficiary="TechCorp",
            ))
            # 6. Overdue pending posting
            session.add(FinancialPosting(
                id=106,
                company_id=1,
                type="payable",
                title="Boleto Antigo Vencido",
                category_id=10,
                due_date=yesterday,
                amount=Decimal("400.00"),
                status="pending",
                beneficiary="Telefonia",
            ))

            # Posting in Company 2 (Multi-tenant check)
            session.add(FinancialPosting(
                id=201,
                company_id=2,
                type="payable",
                title="Conta OtherCo",
                category_id=None,
                due_date=date(2026, 8, 15),
                amount=Decimal("9999.00"),
                status="pending",
                beneficiary="Segredo",
            ))
            await session.commit()

        actor_authorized = {
            "id": "camila-1",
            "role": "user",
            "team_ids": [],
            "is_superuser": False,
            "organization_access": EffectiveAccess(
                "camila-1", 1, [
                    CapabilityGrant("tasks.create"),
                    CapabilityGrant("tasks.edit"),
                    CapabilityGrant("finance.view"),
                ]
            ),
        }

        # Create Task linked to August 2026
        async with session_factory() as session:
            task = await create_task(session, 1, TaskCreate(title="Conferir Lançamentos"), actor_id=actor_authorized["id"])
            task_id = task.id

            await create_resource_link(
                session,
                1,
                actor_authorized,
                task_id,
                TaskResourceLinkCreate(
                    resource_type="financial_period",
                    parameters={"start_date": "2026-08-01", "end_date": "2026-08-31", "date_basis": "due_date"},
                ),
            )
            await session.commit()

        # Query execution context
        async with session_factory() as session:
            ctx = await get_task_execution_context(session, 1, actor_authorized, task_id)

            assert ctx.task_id == task_id
            assert len(ctx.operational_facts) == 1
            fact = ctx.operational_facts[0]
            assert fact.access_granted is True
            assert fact.metrics["total_postings"] == 5  # 101, 102, 103, 104, 105
            assert fact.metrics["payable_total"] == 2849.80

            # Findings checks
            finding_codes = {f.code for f in ctx.findings}
            assert "MISSING_CATEGORY" in finding_codes
            assert "MISSING_PAYMENT_DATE" in finding_codes
            assert "SUSPECTED_DUPLICATE" in finding_codes

            # Verify critical finding was prioritized in next_action
            assert ctx.pending_summary["critical"] == 1  # MISSING_PAYMENT_DATE is critical
            assert ctx.next_action is not None
            assert ctx.next_action.code == "resolve_critical_inconsistency"
            assert "103" in (ctx.next_action.navigation_url or "")

            # Verify Company 2 data was NOT included (Isolation)
            assert not any(f.resource_id == "201" for f in ctx.findings)
    finally:
        await engine.dispose()


def test_empty_period_does_not_claim_finance_correct() -> None:
    """Fase 1: Empty period query returns 'no records in scope', not 'finance is correct'."""
    asyncio.run(_empty_period_does_not_claim_finance_correct())


async def _empty_period_does_not_claim_finance_correct() -> None:
    engine, session_factory = await _create_test_session_factory()
    try:
        async with session_factory() as session:
            session.add(_make_company(id=1, name="Animoshop", slug="animoshop"))
            await session.commit()

        actor = {
            "id": "camila-1",
            "role": "user",
            "team_ids": [],
            "is_superuser": False,
            "organization_access": EffectiveAccess(
                "camila-1", 1, [
                    CapabilityGrant("tasks.create"),
                    CapabilityGrant("tasks.edit"),
                    CapabilityGrant("finance.view"),
                ]
            ),
        }

        async with session_factory() as session:
            task = await create_task(session, 1, TaskCreate(title="Conferir Julho"), actor_id=actor["id"])
            task_id = task.id

            await create_resource_link(
                session,
                1,
                actor,
                task_id,
                TaskResourceLinkCreate(
                    resource_type="financial_period",
                    parameters={"start_date": "2026-07-01", "end_date": "2026-07-31", "date_basis": "due_date"},
                ),
            )
            await session.commit()

        async with session_factory() as session:
            ctx = await get_task_execution_context(session, 1, actor, task_id)
            assert len(ctx.findings) == 1
            finding = ctx.findings[0]
            assert finding.code == "EMPTY_PERIOD"
            assert finding.severity == "info"
            assert finding.status == "insufficient_info"
            assert "Nenhum registro" in finding.title
            assert "não garantia de regularidade" in finding.message
    finally:
        await engine.dispose()


def test_unauthorized_actor_does_not_leak_financial_data() -> None:
    """Security check: Actor without finance capabilities cannot read financial records."""
    asyncio.run(_unauthorized_actor_does_not_leak_financial_data())


async def _unauthorized_actor_does_not_leak_financial_data() -> None:
    engine, session_factory = await _create_test_session_factory()
    try:
        async with session_factory() as session:
            session.add(_make_company(id=1, name="Animoshop", slug="animoshop"))
            session.add(FinancialPosting(
                id=301,
                company_id=1,
                type="payable",
                title="Salário Confidencial",
                due_date=date(2026, 8, 5),
                amount=Decimal("25000.00"),
                beneficiary="Diretor Executivo",
            ))
            await session.commit()

        # Actor has task permissions, but NO finance capability
        actor_without_finance = {
            "id": "estagiario-1",
            "role": "user",
            "team_ids": [],
            "is_superuser": False,
            "organization_access": EffectiveAccess(
                "estagiario-1", 1, [
                    CapabilityGrant("tasks.create"),
                    CapabilityGrant("tasks.edit"),
                ]
            ),
        }

        async with session_factory() as session:
            task = await create_task(session, 1, TaskCreate(title="Tarefa Pública"), actor_id=actor_without_finance["id"])
            task_id = task.id

            await create_resource_link(
                session,
                1,
                actor_without_finance,
                task_id,
                TaskResourceLinkCreate(
                    resource_type="financial_period",
                    parameters={"start_date": "2026-08-01", "end_date": "2026-08-31"},
                ),
            )
            await session.commit()

        async with session_factory() as session:
            ctx = await get_task_execution_context(session, 1, actor_without_finance, task_id)
            assert len(ctx.operational_facts) == 1
            fact = ctx.operational_facts[0]
            assert fact.access_granted is False
            assert "Acesso restrito" in fact.summary_text
            assert "25000" not in fact.summary_text
            assert "Salário" not in fact.summary_text
            assert len(ctx.findings) == 0
    finally:
        await engine.dispose()


def test_r01_private_task_resource_links_hidden() -> None:
    """R01: Resource links of a private task must return 404 for another member of the same company."""
    asyncio.run(_r01_private_task_resource_links_hidden())


async def _r01_private_task_resource_links_hidden() -> None:
    engine, session_factory = await _create_test_session_factory()
    try:
        async with session_factory() as session:
            session.add(_make_company(id=1, name="Animoshop", slug="animoshop"))
            await session.commit()

        owner_actor = {
            "id": "owner-1",
            "role": "user",
            "team_ids": [],
            "is_superuser": False,
            "organization_access": EffectiveAccess(
                "owner-1", 1, [CapabilityGrant("tasks.create"), CapabilityGrant("tasks.edit")]
            ),
        }

        other_actor = {
            "id": "colleague-2",
            "role": "user",
            "team_ids": [],
            "is_superuser": False,
            "organization_access": EffectiveAccess(
                "colleague-2", 1, [CapabilityGrant("tasks.create"), CapabilityGrant("tasks.edit")]
            ),
        }

        async with session_factory() as session:
            task = await create_task(
                session, 1, TaskCreate(title="Confidencial", visibility_scope="private"), actor_id=owner_actor["id"]
            )
            task_id = task.id
            await create_resource_link(
                session, 1, owner_actor, task_id,
                TaskResourceLinkCreate(
                    resource_type="financial_period",
                    parameters={"start_date": "2026-08-01", "end_date": "2026-08-31"},
                )
            )
            await session.commit()

        async with session_factory() as session:
            # Colleague cannot see private task -> LookupError (404)
            with pytest.raises(LookupError, match="Task not found"):
                await list_resource_links(session, 1, other_actor, task_id)

            # Owner can see private task
            links = await list_resource_links(session, 1, owner_actor, task_id)
            assert len(links) == 1
    finally:
        await engine.dispose()


def test_r06_canonical_finance_authorization() -> None:
    """R06: Financial adapter must reject role names and honor only canonical access."""
    # 1. Role strings alone (including admin) do NOT grant access without organization_access or superuser
    for role_name in ["admin", "administrator", "administrador", "finance", "financial", "gestor_financeiro", "analista_financeiro"]:
        actor = {"id": "u-1", "role": role_name, "is_superuser": False, "organization_access": None}
        assert actor_can_view_finance(actor) is False

    # 2. Superuser grants access
    assert actor_can_view_finance({"id": "u-1", "role": "member", "is_superuser": True}) is True

    # 4. Explicit capability grant
    actor_with_grant = {
        "id": "u-1",
        "role": "member",
        "is_superuser": False,
        "organization_access": EffectiveAccess("u-1", 1, [CapabilityGrant("finance.view")]),
    }
    assert actor_can_view_finance(actor_with_grant) is True

    # 5. Team-scoped capability grant
    actor_with_team_grant = {
        "id": "u-1",
        "role": "member",
        "is_superuser": False,
        "organization_access": EffectiveAccess(
            "u-1", 1, [CapabilityGrant("finance.manage", scope="team", team_id="fin-team")],
            team_ids=["fin-team"]
        ),
    }
    assert actor_can_view_finance(actor_with_team_grant) is True


def test_r03_completion_gate_normalizes_legacy_criteria_without_opening_plan() -> None:
    """R03: Unmigrated required criteria in JSON/subtasks block task completion even if focus plan was never opened."""
    asyncio.run(_r03_completion_gate_normalizes_legacy_criteria_without_opening_plan())


async def _r03_completion_gate_normalizes_legacy_criteria_without_opening_plan() -> None:
    engine, session_factory = await _create_test_session_factory()
    try:
        async with session_factory() as session:
            session.add(_make_company(id=1, name="Animoshop", slug="animoshop"))
            await session.commit()

        actor = {
            "id": "camila-1",
            "role": "user",
            "team_ids": [],
            "is_superuser": False,
            "organization_access": EffectiveAccess(
                "camila-1", 1, [CapabilityGrant("tasks.create"), CapabilityGrant("tasks.edit")]
            ),
        }

        async with session_factory() as session:
            task = await create_task(session, 1, TaskCreate(title="Tarefa Legada"), actor_id=actor["id"])
            # Directly insert an unmigrated TaskFocusPlan with an uncompleted required criterion in JSON
            plan = TaskFocusPlan(
                company_id=1,
                task_id=task.id,
                objective="Conciliar contas pendentes",
                created_by=actor["id"],
                updated_by=actor["id"],
                completion_criteria='[{"id": "crit-legacy-1", "title": "Conferir extrato bancário", "required": true, "completed": false}]',
            )
            session.add(plan)
            await session.commit()
            task_id = task.id

        # Attempt to complete without ever opening the focus plan
        async with session_factory() as session:
            with pytest.raises(TaskWorkflowConflict, match="Verifique todos os itens obrigatórios do checklist antes de concluir"):
                await assert_task_completion_ready(session, 1, task_id)
            await session.commit()

        # Verify it normalized to TaskChecklistItem
        async with session_factory() as session:
            result = await session.execute(
                select(TaskChecklistItem).where(TaskChecklistItem.task_id == task_id)
            )
            items = list(result.scalars().all())
            assert len(items) == 1
            assert items[0].title == "Conferir extrato bancário"
            assert items[0].completed is False
            assert items[0].required is True
    finally:
        await engine.dispose()


def test_r04_global_focus_state_consistency() -> None:
    """R04: Global focus state projects normalized checklist criteria identically."""
    asyncio.run(_r04_global_focus_state_consistency())


async def _r04_global_focus_state_consistency() -> None:
    engine, session_factory = await _create_test_session_factory()
    try:
        async with session_factory() as session:
            session.add(_make_company(id=1, name="Animoshop", slug="animoshop"))
            await session.commit()

        actor = {
            "id": "camila-1",
            "role": "user",
            "team_ids": [],
            "is_superuser": False,
            "organization_access": EffectiveAccess(
                "camila-1", 1, [CapabilityGrant("tasks.create"), CapabilityGrant("tasks.edit")]
            ),
        }

        async with session_factory() as session:
            task = await create_task(session, 1, TaskCreate(title="Tarefa Foco"), actor_id=actor["id"])
            item = TaskChecklistItem(
                company_id=1,
                task_id=task.id,
                title="Critério Normalizado",
                position=0,
                required=True,
                completed=False,
            )
            session.add(item)
            # Create active focus session
            active_sess = FocusSession(
                company_id=1,
                task_id=task.id,
                user_id=actor["id"],
                started_at=utcnow(),
                source_client="web",
            )
            session.add(active_sess)
            await session.commit()
            task_id = task.id

        async with session_factory() as session:
            state = await get_focus_state(session, 1, actor, date.today())
            assert state["active_session"] is not None
            fp = state["active_session"]["focus_plan"]
            assert fp is not None
            assert len(fp["completion_criteria"]) == 1
            assert fp["completion_criteria"][0]["title"] == "Critério Normalizado"
            assert fp["completion_criteria"][0]["completed"] is False
    finally:
        await engine.dispose()


def test_r02_submission_snapshot_and_stale_approval_blocking() -> None:
    """R02: Submission captures operational snapshot; modifying postings blocks approval and flags stale."""
    asyncio.run(_r02_submission_snapshot_and_stale_approval_blocking())


async def _r02_submission_snapshot_and_stale_approval_blocking() -> None:
    engine, session_factory = await _create_test_session_factory()
    try:
        async with session_factory() as session:
            session.add(_make_company(id=1, name="Animoshop", slug="animoshop"))
            session.add(FinancialPosting(
                id=501,
                company_id=1,
                type="payable",
                title="Fornecedor Alpha",
                amount=Decimal("1500.00"),
                status="paid",
                due_date=date(2026, 8, 10),
                payment_date=date(2026, 8, 10),
                category_id=1,
                beneficiary="Fornecedor Alpha",
            ))
            await session.commit()

        worker_actor = {
            "id": "camila-1",
            "role": "user",
            "team_ids": [],
            "is_superuser": False,
            "organization_access": EffectiveAccess(
                "camila-1", 1, [
                    CapabilityGrant("tasks.create"),
                    CapabilityGrant("tasks.edit"),
                    CapabilityGrant("finance.view"),
                ]
            ),
        }

        manager_actor = {
            "id": "andre-1",
            "role": "user",
            "team_ids": [],
            "is_superuser": False,
            "organization_access": EffectiveAccess(
                "andre-1", 1, [
                    CapabilityGrant("tasks.approve"),
                    CapabilityGrant("finance.view"),
                ]
            ),
        }

        # 1. Create task with financial_period link
        async with session_factory() as session:
            task = await create_task(session, 1, TaskCreate(title="Conferência Agosto"), actor_id=worker_actor["id"])
            await create_resource_link(
                session, 1, worker_actor, task.id,
                TaskResourceLinkCreate(
                    resource_type="financial_period",
                    parameters={"start_date": "2026-08-01", "end_date": "2026-08-31", "date_basis": "due_date"},
                )
            )
            await session.commit()
            task_id = task.id

        # 2. Worker submits task for review
        async with session_factory() as session:
            submitted = await submit_task_for_review(
                session,
                task_id,
                1,
                actor_id=worker_actor["id"],
                actor_role=worker_actor["role"],
                organization_access=worker_actor["organization_access"],
            )
            await session.commit()
            assert submitted.approval_state == "pending"

        # 3. Verify snapshot contains operational evaluation and fingerprint
        async with session_factory() as session:
            req_result = await session.execute(
                select(ApprovalRequest).where(ApprovalRequest.task_id == task_id)
            )
            req = req_result.scalars().first()
            assert req is not None
            import json
            snap = json.loads(req.snapshot)
            assert "operational_evaluation" in snap
            assert snap["operational_fingerprint"] != ""

        # 4. Modify a financial posting in the period after submission
        async with session_factory() as session:
            posting = await session.get(FinancialPosting, 501)
            assert posting is not None
            posting.amount = Decimal("2000.00")  # Modified!
            await session.commit()

        # 5. Check that execution context detects is_stale = True
        async with session_factory() as session:
            ctx = await get_task_execution_context(session, 1, worker_actor, task_id)
            assert ctx.evidence_state.review_status["is_stale"] is True
            assert ctx.next_action.code == "review_stale_recheck"

        # 6. Manager attempts to approve -> blocked with TaskWorkflowConflict!
        async with session_factory() as session:
            with pytest.raises(TaskWorkflowConflict, match="Os dados operacionais vinculados foram alterados após o envio para revisão"):
                await decide_task_approval(
                    session,
                    task_id,
                    1,
                    decision="approve",
                    reason="Aprovado",
                    actor_id=manager_actor["id"],
                    actor_role=manager_actor["role"],
                    organization_access=manager_actor["organization_access"],
                )

        # 7. Original ApprovalRequest and pending status are preserved
        async with session_factory() as session:
            task = await session.get(Task, task_id)
            assert task.approval_state == "pending"
    finally:
        await engine.dispose()


def test_r05_next_action_preconditions() -> None:
    """R05: Next action respects read-only actors, terminal states, blocked dependencies and required evidence."""
    asyncio.run(_r05_next_action_preconditions())


async def _r05_next_action_preconditions() -> None:
    engine, session_factory = await _create_test_session_factory()
    try:
        async with session_factory() as session:
            session.add(_make_company(id=1, name="Animoshop", slug="animoshop"))
            await session.commit()

        read_only_actor = {
            "id": "viewer-1",
            "role": "user",
            "team_ids": [],
            "is_superuser": False,
            "organization_access": EffectiveAccess("viewer-1", 1, []),
        }

        creator_actor = {
            "id": "creator-1",
            "role": "user",
            "team_ids": [],
            "is_superuser": False,
            "organization_access": EffectiveAccess("creator-1", 1, [CapabilityGrant("tasks.create"), CapabilityGrant("tasks.edit")]),
        }

        # 1. Read-only user on checklist item -> is_executable is False
        async with session_factory() as session:
            task = await create_task(session, 1, TaskCreate(title="Tarefa Checklist"), actor_id=creator_actor["id"])
            session.add(TaskChecklistItem(company_id=1, task_id=task.id, title="Item 1", position=0, required=True, completed=False))
            await session.commit()
            task_id = task.id

        async with session_factory() as session:
            ctx = await get_task_execution_context(session, 1, read_only_actor, task_id)
            assert ctx.next_action.code == "complete_checklist_item"
            assert ctx.next_action.is_executable is False
            assert "apenas de visualização" in ctx.next_action.blocked_reason

        # 2. Terminal state (done) -> task_closed
        async with session_factory() as session:
            task = await session.get(Task, task_id)
            task.status = "done"
            await session.commit()

        async with session_factory() as session:
            ctx = await get_task_execution_context(session, 1, creator_actor, task_id)
            assert ctx.next_action.code == "task_closed"
            assert ctx.next_action.is_executable is False

        # 3. Requires evidence but evidence is missing -> register_evidence before submit_review
        async with session_factory() as session:
            task_ev = await create_task(session, 1, TaskCreate(title="Tarefa com Evidência", requires_evidence=True), actor_id=creator_actor["id"])
            await session.commit()
            ev_id = task_ev.id

        async with session_factory() as session:
            ctx = await get_task_execution_context(session, 1, creator_actor, ev_id)
            assert ctx.next_action.code == "register_evidence"
            assert ctx.next_action.is_executable is True
    finally:
        await engine.dispose()


def test_r07_strict_temporal_selectors_and_boundaries() -> None:
    """R07: Strict validation for non-strings, inverted dates, and exact monthly calendar boundaries."""
    asyncio.run(_r07_strict_temporal_selectors_and_boundaries())


async def _r07_strict_temporal_selectors_and_boundaries() -> None:
    engine, session_factory = await _create_test_session_factory()
    try:
        async with session_factory() as session:
            session.add(_make_company(id=1, name="Animoshop", slug="animoshop"))
            # Posting on March 1st (should NOT be included in February query!)
            session.add(FinancialPosting(
                id=601,
                company_id=1,
                type="payable",
                title="Lançamento Primeiro de Março",
                amount=Decimal("100.00"),
                due_date=date(2024, 3, 1),
                category_id=1,
                beneficiary="Fornecedor Março",
            ))
            # Posting on Feb 29 (leap year, should be included in February query!)
            session.add(FinancialPosting(
                id=602,
                company_id=1,
                type="payable",
                title="Lançamento Vinte e Nove de Fev",
                amount=Decimal("200.00"),
                due_date=date(2024, 2, 29),
                category_id=1,
                beneficiary="Fornecedor Fev",
            ))
            await session.commit()

        actor = {
            "id": "andre-1",
            "role": "user",
            "team_ids": [],
            "is_superuser": False,
            "organization_access": EffectiveAccess(
                "andre-1", 1, [CapabilityGrant("tasks.create"), CapabilityGrant("tasks.edit"), CapabilityGrant("finance.view")]
            ),
        }

        async with session_factory() as session:
            task = await create_task(session, 1, TaskCreate(title="Conferência Fev Bissexto"), actor_id=actor["id"])
            await session.commit()
            task_id = task.id

        # 1. Non-string start_date rejected with ValueError
        async with session_factory() as session:
            with pytest.raises(ValueError, match="parâmetro 'start_date' é obrigatório"):
                await create_resource_link(
                    session, 1, actor, task_id,
                    TaskResourceLinkCreate(resource_type="financial_period", parameters={"start_date": 12345, "end_date": "2026-08-31"})
                )

        # 2. Inverted dates (start_date > end_date) rejected with ValueError
        async with session_factory() as session:
            with pytest.raises(ValueError, match="Intervalo de datas inválido"):
                await create_resource_link(
                    session, 1, actor, task_id,
                    TaskResourceLinkCreate(resource_type="financial_period", parameters={"start_date": "2026-08-31", "end_date": "2026-08-01"})
                )

        # 3. Query February 2024 (leap year) -> includes Feb 29, does NOT include March 1st!
        async with session_factory() as session:
            fact, findings = await resolve_financial_period(
                session, 1, actor,
                {"start_date": "2024-02-01", "end_date": "2024-02-29", "date_basis": "due_date"}
            )
            assert fact.metrics["total_postings"] == 1
            assert fact.metrics["payable_total"] == Decimal("200.00")
    finally:
        await engine.dispose()


def test_s01_satisfied_and_unviewable_dependencies() -> None:
    """S01: Satisfied deps do not block; unviewable pending deps block without leaking title/data."""
    asyncio.run(_s01_satisfied_and_unviewable_dependencies())


async def _s01_satisfied_and_unviewable_dependencies() -> None:
    engine, session_factory = await _create_test_session_factory()
    try:
        async with session_factory() as session:
            session.add(_make_company(id=1, name="Animoshop", slug="animoshop"))
            await session.commit()

        actor_a = {
            "id": "alice-1",
            "role": "user",
            "team_ids": [],
            "is_superuser": False,
            "organization_access": EffectiveAccess("alice-1", 1, [CapabilityGrant("tasks.create"), CapabilityGrant("tasks.edit")]),
        }
        actor_b = {
            "id": "bob-1",
            "role": "user",
            "team_ids": [],
            "is_superuser": False,
            "organization_access": EffectiveAccess("bob-1", 1, [CapabilityGrant("tasks.create"), CapabilityGrant("tasks.edit")]),
        }

        # Main task owned by Alice
        async with session_factory() as session:
            main_task = await create_task(session, 1, TaskCreate(title="Tarefa Principal"), actor_id=actor_a["id"])
            prereq_done = await create_task(session, 1, TaskCreate(title="Predecessora Concluída"), actor_id=actor_a["id"])
            prereq_done.status = "done"
            session.add(TaskDependency(company_id=1, task_id=main_task.id, depends_on_task_id=prereq_done.id, dependency_type="blocks"))
            await session.commit()
            main_id = main_task.id

        # Case 1: Only satisfied dependency -> should NOT be blocked by dependencies
        async with session_factory() as session:
            ctx = await get_task_execution_context(session, 1, actor_a, main_id)
            assert ctx.next_action.code != "blocked_by_dependencies"

        # Case 2: Add unviewable pending predecessor (personal task owned by Bob)
        async with session_factory() as session:
            secret_task = await create_task(session, 1, TaskCreate(title="Segredo Confidencial Bob", visibility_scope="personal"), actor_id=actor_b["id"])
            session.add(TaskDependency(company_id=1, task_id=main_id, depends_on_task_id=secret_task.id, dependency_type="blocks"))
            await session.commit()

        # Alice checks execution context: MUST be blocked, but MUST NOT leak secret task title!
        async with session_factory() as session:
            ctx = await get_task_execution_context(session, 1, actor_a, main_id)
            assert ctx.next_action.code == "blocked_by_dependencies"
            assert "Segredo" not in ctx.next_action.blocked_reason
            assert "Confidencial" not in ctx.next_action.blocked_reason
            assert "Existem tarefas predecessoras pendentes antes da liberação desta etapa." == ctx.next_action.blocked_reason
    finally:
        await engine.dispose()


def test_s02_canonical_canceled_status() -> None:
    """S02: Canonical status 'canceled' (single 'l') is recognized as terminal state."""
    asyncio.run(_s02_canonical_canceled_status())


async def _s02_canonical_canceled_status() -> None:
    engine, session_factory = await _create_test_session_factory()
    try:
        async with session_factory() as session:
            session.add(_make_company(id=1, name="Animoshop", slug="animoshop"))
            await session.commit()

        actor = {
            "id": "alice-1",
            "role": "user",
            "team_ids": [],
            "is_superuser": False,
            "organization_access": EffectiveAccess("alice-1", 1, [CapabilityGrant("tasks.create")]),
        }

        async with session_factory() as session:
            task = await create_task(session, 1, TaskCreate(title="Tarefa Cancelada"), actor_id=actor["id"])
            task.status = "canceled"
            await session.commit()
            task_id = task.id

        async with session_factory() as session:
            ctx = await get_task_execution_context(session, 1, actor, task_id)
            assert ctx.next_action.code == "task_closed"
            assert ctx.next_action.is_executable is False
            assert "canceled" in ctx.next_action.title
    finally:
        await engine.dispose()


def test_s03_volume_limit_and_hash_over_entire_dataset() -> None:
    """S03: Totals and hash calculated over all postings; >1000 sets is_partial and rejects approval."""
    asyncio.run(_s03_volume_limit_and_hash_over_entire_dataset())


async def _s03_volume_limit_and_hash_over_entire_dataset() -> None:
    engine, session_factory = await _create_test_session_factory()
    try:
        async with session_factory() as session:
            session.add(_make_company(id=1, name="Animoshop", slug="animoshop"))
            # Insert 1002 postings
            postings = [
                FinancialPosting(
                    id=10000 + i,
                    company_id=1,
                    type="payable",
                    title=f"Lançamento {i}",
                    amount=Decimal("10.00"),
                    due_date=date(2026, 8, 15),
                    category_id=1,
                    status="paid",
                    payment_date=date(2026, 8, 15),
                    beneficiary=f"Fornecedor {i}",
                )
                for i in range(1, 1003)
            ]
            session.add_all(postings)
            await session.commit()

        worker_actor = {
            "id": "worker-1",
            "role": "admin",
            "team_ids": [],
            "is_superuser": True,
            "organization_access": None,
        }
        manager_actor = {
            "id": "manager-1",
            "role": "admin",
            "team_ids": [],
            "is_superuser": True,
            "organization_access": None,
        }

        # 1. Resolve period with 1002 postings
        async with session_factory() as session:
            fact, findings = await resolve_financial_period(
                session, 1, worker_actor,
                {"start_date": "2026-08-01", "end_date": "2026-08-31", "date_basis": "due_date"}
            )
            assert fact.metrics["total_postings"] == 1002
            assert fact.metrics["is_partial"] is True
            assert fact.metrics["payable_total"] == 10020.0
            assert any(f.code == "VOLUME_LIMIT_EXCEEDED" for f in findings)
            orig_fingerprint = fact.fingerprint

        # 2. Modify the 1002nd posting -> fingerprint MUST change!
        async with session_factory() as session:
            p_last = await session.get(FinancialPosting, 11002)
            assert p_last is not None
            p_last.amount = Decimal("99.00")
            await session.commit()

        async with session_factory() as session:
            fact2, _ = await resolve_financial_period(
                session, 1, worker_actor,
                {"start_date": "2026-08-01", "end_date": "2026-08-31", "date_basis": "due_date"}
            )
            assert fact2.fingerprint != orig_fingerprint
            assert fact2.metrics["payable_total"] == 10109.0

        # 3. Create task linked to this period, submit for review, try to approve -> must reject!
        async with session_factory() as session:
            task = await create_task(session, 1, TaskCreate(title="Tarefa Volume Alto"), actor_id=worker_actor["id"])
            await create_resource_link(
                session, 1, worker_actor, task.id,
                TaskResourceLinkCreate(
                    resource_type="financial_period",
                    parameters={"start_date": "2026-08-01", "end_date": "2026-08-31", "date_basis": "due_date"}
                )
            )
            await session.commit()
            t_id = task.id

        async with session_factory() as session:
            await submit_task_for_review(session, t_id, 1, actor_id=worker_actor["id"], actor_role=worker_actor["role"], actor_is_superuser=True)
            await session.commit()

        async with session_factory() as session:
            with pytest.raises(TaskWorkflowConflict, match="parcial"):
                await decide_task_approval(session, t_id, 1, decision="approve", reason="Aprovado", actor_id=manager_actor["id"], actor_role=manager_actor["role"], actor_is_superuser=True)
    finally:
        await engine.dispose()


def test_s04_flush_instead_of_commit_in_normalization() -> None:
    """S04: ensure_task_criteria_normalized flushes without committing external session."""
    asyncio.run(_s04_flush_instead_of_commit_in_normalization())


async def _s04_flush_instead_of_commit_in_normalization() -> None:
    from app.modules.tasks.service import ensure_task_criteria_normalized
    engine, session_factory = await _create_test_session_factory()
    try:
        async with session_factory() as session:
            session.add(_make_company(id=1, name="Animoshop", slug="animoshop"))
            task = await create_task(session, 1, TaskCreate(title="Tarefa Transacional"), actor_id="user-1")
            task.subtasks = '[{"id": "s1", "title": "Subtarefa", "completed": false}]'
            session.add(task)
            await session.commit()
            task_id = task.id

        async with session_factory() as session:
            task = await session.get(Task, task_id)
            await ensure_task_criteria_normalized(session, 1, task)
            # Explicitly roll back the transaction!
            await session.rollback()

        # In a new session, verify that checklist items were rolled back because no premature commit was performed!
        async with session_factory() as session:
            items = (await session.execute(select(TaskChecklistItem).where(TaskChecklistItem.task_id == task_id))).scalars().all()
            assert len(items) == 0
    finally:
        await engine.dispose()


def test_s05_mandatory_criteria_protection_and_legacy_cleared() -> None:
    """S05: Mandatory criteria cannot be demoted to optional; legacy completion_criteria cleared to avoid resurrection."""
    asyncio.run(_s05_mandatory_criteria_protection_and_legacy_cleared())


async def _s05_mandatory_criteria_protection_and_legacy_cleared() -> None:
    from app.modules.tasks.service import ensure_task_criteria_normalized
    engine, session_factory = await _create_test_session_factory()
    try:
        async with session_factory() as session:
            session.add(_make_company(id=1, name="Animoshop", slug="animoshop"))
            await session.commit()

        actor = {
            "id": "alice-1",
            "role": "user",
            "team_ids": [],
            "is_superuser": False,
            "organization_access": EffectiveAccess("alice-1", 1, [CapabilityGrant("tasks.create"), CapabilityGrant("tasks.edit")]),
        }

        # 1. Protection against demoting mandatory criteria
        async with session_factory() as session:
            task = await create_task(session, 1, TaskCreate(title="Tarefa Critérios"), actor_id=actor["id"])
            session.add(TaskChecklistItem(company_id=1, task_id=task.id, title="Item Obrigatório", position=0, required=True, completed=False))
            await session.commit()
            task_id = task.id

        async with session_factory() as session:
            # Try to update focus plan setting required=False for the existing mandatory item
            plan_read = await get_task_focus_plan(session, 1, actor, task_id)
            crit_id = plan_read["completion_criteria"][0]["id"]
            await update_task_focus_plan(
                session, 1, actor, task_id,
                TaskFocusPlanUpdate(completion_criteria=[FocusCompletionCriterion(id=crit_id, title="Item Obrigatório", required=False)])
            )
            await session.commit()

        async with session_factory() as session:
            item = (await session.execute(select(TaskChecklistItem).where(TaskChecklistItem.task_id == task_id))).scalars().first()
            assert item is not None
            assert item.required is True  # Protected from demotion!

        # 2. Legacy completion_criteria and subtasks cleared
        async with session_factory() as session:
            task_legacy = await create_task(session, 1, TaskCreate(title="Tarefa Legada Clear"), actor_id=actor["id"])
            task_legacy.subtasks = '[{"id": "sub1", "title": "Sub 1", "completed": false}]'
            session.add(task_legacy)
            plan = TaskFocusPlan(
                company_id=1,
                task_id=task_legacy.id,
                objective="Obj",
                created_by=actor["id"],
                updated_by=actor["id"],
                completion_criteria='[{"id": "c_leg", "title": "Crit Legado", "required": true, "completed": false}]',
            )
            session.add(plan)
            await session.commit()
            leg_id = task_legacy.id

        async with session_factory() as session:
            t = await session.get(Task, leg_id)
            p = (await session.execute(select(TaskFocusPlan).where(TaskFocusPlan.task_id == leg_id))).scalars().first()
            await ensure_task_criteria_normalized(session, 1, t)
            await session.commit()

            assert p.completion_criteria == "[]"
            assert t.subtasks == "[]"
    finally:
        await engine.dispose()


def test_s07_deep_links_bidi_and_parameters() -> None:
    """S07: Deep links include date_basis and from_task_id context."""
    asyncio.run(_s07_deep_links_bidi_and_parameters())


async def _s07_deep_links_bidi_and_parameters() -> None:
    engine, session_factory = await _create_test_session_factory()
    try:
        async with session_factory() as session:
            session.add(_make_company(id=1, name="Animoshop", slug="animoshop"))
            session.add(FinancialPosting(
                id=999,
                company_id=1,
                type="payable",
                title="Lançamento Sem Categoria",
                amount=Decimal("50.00"),
                due_date=date(2026, 8, 15),
                category_id=None,  # MISSING_CATEGORY
                status="pending",
                beneficiary="Fornecedor Alpha",
            ))
            await session.commit()

        actor = {
            "id": "admin-1",
            "role": "admin",
            "team_ids": [],
            "is_superuser": True,
            "organization_access": None,
        }

        async with session_factory() as session:
            task = await create_task(session, 1, TaskCreate(title="Tarefa Deep Link"), actor_id=actor["id"])
            await create_resource_link(
                session, 1, actor, task.id,
                TaskResourceLinkCreate(
                    resource_type="financial_period",
                    parameters={"start_date": "2026-08-01", "end_date": "2026-08-31", "date_basis": "competence_date"}
                )
            )
            await session.commit()
            task_id = task.id

        async with session_factory() as session:
            ctx = await get_task_execution_context(session, 1, actor, task_id)
            assert len(ctx.findings) > 0
            for finding in ctx.findings:
                assert f"from_task_id={task_id}" in finding.deep_link
                assert "date_basis=competence_date" in finding.deep_link
            assert ctx.next_action.navigation_url is not None
            assert f"from_task_id={task_id}" in ctx.next_action.navigation_url
    finally:
        await engine.dispose()


def test_s08_autonomous_activity_survives_rollback_on_stale_data() -> None:
    """S08: Stale data block persists TaskActivity event independently of caller rollback."""
    asyncio.run(_s08_autonomous_activity_survives_rollback_on_stale_data())


async def _s08_autonomous_activity_survives_rollback_on_stale_data() -> None:
    engine, session_factory = await _create_test_session_factory()
    try:
        async with session_factory() as session:
            session.add(_make_company(id=1, name="Animoshop", slug="animoshop"))
            session.add(FinancialPosting(
                id=801,
                company_id=1,
                type="payable",
                title="Lançamento Stale",
                amount=Decimal("100.00"),
                due_date=date(2026, 8, 10),
                payment_date=date(2026, 8, 10),
                status="paid",
                category_id=1,
                beneficiary="Fornecedor Alpha",
            ))
            await session.commit()

        worker_actor = {
            "id": "worker-1",
            "role": "admin",
            "team_ids": [],
            "is_superuser": True,
            "organization_access": None,
        }
        manager_actor = {
            "id": "manager-1",
            "role": "admin",
            "team_ids": [],
            "is_superuser": True,
            "organization_access": None,
        }

        async with session_factory() as session:
            task = await create_task(session, 1, TaskCreate(title="Tarefa Stale Audit"), actor_id=worker_actor["id"])
            await create_resource_link(
                session, 1, worker_actor, task.id,
                TaskResourceLinkCreate(
                    resource_type="financial_period",
                    parameters={"start_date": "2026-08-01", "end_date": "2026-08-31", "date_basis": "due_date"}
                )
            )
            await session.commit()
            task_id = task.id

        async with session_factory() as session:
            await submit_task_for_review(session, task_id, 1, actor_id=worker_actor["id"], actor_role=worker_actor["role"], actor_is_superuser=True)
            await session.commit()

        # Modify financial data after submission
        async with session_factory() as session:
            p = await session.get(FinancialPosting, 801)
            p.amount = Decimal("999.00")
            await session.commit()

        # Manager attempts to approve in a transaction that gets rolled back
        async with session_factory() as session:
            try:
                await decide_task_approval(session, task_id, 1, decision="approve", reason="Aprovado", actor_id=manager_actor["id"], actor_role=manager_actor["role"], actor_is_superuser=True)
            except TaskWorkflowConflict:
                await session.rollback()

        # Check in a fresh session: the autonomous audit activity MUST be present!
        async with session_factory() as session:
            activities = (await session.execute(
                select(TaskActivity).where(
                    TaskActivity.task_id == task_id,
                    TaskActivity.event_type == "approval_blocked_data_stale"
                )
            )).scalars().all()
            assert len(activities) == 1
            assert activities[0].event_type == "approval_blocked_data_stale"
    finally:
        await engine.dispose()


def test_t01_title_collision_reconciles_mandatory_requirement_and_distinct_ids() -> None:
    """T01: Title collisions reconcile required=True without loss; distinct IDs with same title both persist; idempotent."""
    asyncio.run(_t01_title_collision_reconciles_mandatory_requirement_and_distinct_ids())


async def _t01_title_collision_reconciles_mandatory_requirement_and_distinct_ids() -> None:
    from app.modules.tasks.service import assert_task_completion_ready, ensure_task_criteria_normalized
    engine, session_factory = await _create_test_session_factory()
    try:
        async with session_factory() as session:
            session.add(_make_company(id=1, name="Animoshop", slug="animoshop"))
            await session.commit()

        # 1. Existing optional item + legacy mandatory criterion with identical title
        async with session_factory() as session:
            task = await create_task(session, 1, TaskCreate(title="Tarefa Conciliação T01"), actor_id="user-1")
            # Relational item is optional (required=False, completed=False)
            relational_item = TaskChecklistItem(
                company_id=1,
                task_id=task.id,
                title="Conferir Extrato Bancário",
                position=0,
                required=False,
                completed=False,
            )
            session.add(relational_item)
            # Legacy plan has mandatory criterion with same title (required=True, completed=False)
            plan = TaskFocusPlan(
                company_id=1,
                task_id=task.id,
                objective="Conciliar",
                created_by="user-1",
                updated_by="user-1",
                completion_criteria='[{"id": "crit-legacy-mandatory", "title": "Conferir Extrato Bancário", "required": true, "completed": false}]',
            )
            session.add(plan)
            await session.commit()
            task_id = task.id

        # Attempt to complete without ever opening the plan -> must block because mandatory requirement was reconciled!
        async with session_factory() as session:
            with pytest.raises(TaskWorkflowConflict, match="obrigatórios"):
                await assert_task_completion_ready(session, 1, task_id)
            await session.commit()

        # Verify in DB: relational item was promoted to required=True
        async with session_factory() as session:
            items = (await session.execute(
                select(TaskChecklistItem).where(TaskChecklistItem.task_id == task_id)
            )).scalars().all()
            assert len(items) == 1
            assert items[0].title == "Conferir Extrato Bancário"
            assert items[0].required is True
            assert items[0].completed is False

        # 2. Distinct IDs with identical titles in legacy: both must persist!
        async with session_factory() as session:
            task2 = await create_task(session, 1, TaskCreate(title="Tarefa Títulos Duplicados"), actor_id="user-1")
            plan2 = TaskFocusPlan(
                company_id=1,
                task_id=task2.id,
                objective="Duplicados",
                created_by="user-1",
                updated_by="user-1",
                completion_criteria=(
                    '[{"id": "c-1", "title": "Mesmo Título", "required": true, "completed": false}, '
                    '{"id": "c-2", "title": "Mesmo Título", "required": false, "completed": false}]'
                ),
            )
            session.add(plan2)
            await session.commit()
            task2_id = task2.id

        async with session_factory() as session:
            t2 = await session.get(Task, task2_id)
            await ensure_task_criteria_normalized(session, 1, t2)
            await session.commit()

        async with session_factory() as session:
            items2 = (await session.execute(
                select(TaskChecklistItem).where(TaskChecklistItem.task_id == task2_id)
            )).scalars().all()
            assert len(items2) == 2
            assert items2[0].title == "Mesmo Título"
            assert items2[1].title == "Mesmo Título"
            assert items2[0].required is True
            assert items2[1].required is False

        # 3. Idempotency check: re-executing must not duplicate items
        async with session_factory() as session:
            t2 = await session.get(Task, task2_id)
            await ensure_task_criteria_normalized(session, 1, t2)
            await session.commit()

        async with session_factory() as session:
            items2_after = (await session.execute(
                select(TaskChecklistItem).where(TaskChecklistItem.task_id == task2_id)
            )).scalars().all()
            assert len(items2_after) == 2
    finally:
        await engine.dispose()


def test_t02_backend_postings_date_basis_filtering() -> None:
    """T02: FinanceService.list_postings filters correctly by date_basis."""
    asyncio.run(_t02_backend_postings_date_basis_filtering())


async def _t02_backend_postings_date_basis_filtering() -> None:
    from app.modules.finance.services import FinanceService
    engine, session_factory = await _create_test_session_factory()
    try:
        async with session_factory() as session:
            session.add(_make_company(id=1, name="Animoshop", slug="animoshop"))
            session.add(FinancialPosting(
                id=601,
                company_id=1,
                type="payable",
                title="Lançamento Vencimento Agosto Competência Julho",
                amount=Decimal("150.00"),
                due_date=date(2026, 8, 10),
                competence_date=date(2026, 7, 15),
                payment_date=date(2026, 8, 12),
                status="paid",
                beneficiary="Fornecedor Beta",
            ))
            await session.commit()

        async with session_factory() as session:
            # Query by competence_date in July -> must find
            res_comp = await FinanceService.list_postings(
                session, 1, start_date=date(2026, 7, 1), end_date=date(2026, 7, 31), date_basis="competence_date"
            )
            assert len(res_comp) == 1
            assert res_comp[0].id == 601

            # Query by competence_date in August -> must NOT find
            res_comp_aug = await FinanceService.list_postings(
                session, 1, start_date=date(2026, 8, 1), end_date=date(2026, 8, 31), date_basis="competence_date"
            )
            assert len(res_comp_aug) == 0

            # Query by due_date in August -> must find
            res_due = await FinanceService.list_postings(
                session, 1, start_date=date(2026, 8, 1), end_date=date(2026, 8, 31), date_basis="due_date"
            )
            assert len(res_due) == 1
            assert res_due[0].id == 601
    finally:
        await engine.dispose()


def test_t03_autonomous_activity_observability_on_failure(caplog: pytest.LogCaptureFixture) -> None:
    """T03: Autonomous activity failure logs error with observability while approval rejection remains enforced."""
    asyncio.run(_t03_autonomous_activity_observability_on_failure(caplog))


async def _t03_autonomous_activity_observability_on_failure(caplog: pytest.LogCaptureFixture) -> None:
    import logging
    from unittest.mock import patch
    from app.modules.tasks.service import _record_autonomous_task_activity
    engine, session_factory = await _create_test_session_factory()
    try:
        async with session_factory() as session:
            session.add(_make_company(id=1, name="Animoshop", slug="animoshop"))
            task = await create_task(session, 1, TaskCreate(title="Tarefa T03"), actor_id="user-1")
            await session.commit()
            task_id = task.id

        # 1. Direct call with simulated bind failure triggers logger.error and returns False
        async with session_factory() as session:
            with caplog.at_level(logging.ERROR):
                with patch.object(session, "bind", None), patch.object(session, "get_bind", side_effect=Exception("No bind")):
                    recorded = await _record_autonomous_task_activity(
                        session,
                        company_id=1,
                        task_id=task_id,
                        actor_id="user-1",
                        event_type="approval_blocked_data_stale",
                    )
            assert recorded is False
            assert "Falha de auditoria autônoma" in caplog.text

        # 2. Business rejection is strictly preserved even when autonomous audit fails
        worker_actor = {
            "id": "worker-1",
            "role": "admin",
            "team_ids": [],
            "is_superuser": True,
            "organization_access": None,
        }
        manager_actor = {
            "id": "manager-1",
            "role": "admin",
            "team_ids": [],
            "is_superuser": True,
            "organization_access": None,
        }

        async with session_factory() as session:
            p = FinancialPosting(
                id=701,
                company_id=1,
                type="payable",
                title="Lançamento Stale T03",
                amount=Decimal("200.00"),
                due_date=date(2026, 8, 10),
                payment_date=date(2026, 8, 10),
                status="paid",
                category_id=1,
                beneficiary="Fornecedor Beta",
            )
            session.add(p)
            task_stale = await create_task(session, 1, TaskCreate(title="Tarefa Stale Rejection"), actor_id=worker_actor["id"])
            await create_resource_link(
                session, 1, worker_actor, task_stale.id,
                TaskResourceLinkCreate(
                    resource_type="financial_period",
                    parameters={"start_date": "2026-08-01", "end_date": "2026-08-31", "date_basis": "due_date"}
                )
            )
            await session.commit()
            stale_id = task_stale.id

        async with session_factory() as session:
            await submit_task_for_review(session, stale_id, 1, actor_id=worker_actor["id"], actor_role=worker_actor["role"], actor_is_superuser=True)
            await session.commit()

        # Modify financial data after submission
        async with session_factory() as session:
            p = await session.get(FinancialPosting, 701)
            p.amount = Decimal("999.00")
            await session.commit()

        # Approval must still raise TaskWorkflowConflict even if _record_autonomous_task_activity fails
        async with session_factory() as session:
            with patch("app.modules.tasks.service._record_autonomous_task_activity", side_effect=Exception("Audit system down")):
                with pytest.raises(TaskWorkflowConflict, match="conferência"):
                    await decide_task_approval(
                        session, stale_id, 1,
                        decision="approve",
                        reason="Aprovado",
                        actor_id=manager_actor["id"],
                        actor_role=manager_actor["role"],
                        actor_is_superuser=True,
                    )
    finally:
        await engine.dispose()


def test_procurement_adapter_and_findings() -> None:
    """Fase 5: Procurement adapter resolves facts and findings for linked purchase operations."""
    asyncio.run(_procurement_adapter_and_findings())


async def _procurement_adapter_and_findings() -> None:
    engine, session_factory = await _create_test_session_factory()
    try:
        async with session_factory() as session:
            session.add(_make_company(id=1, name="Animoshop", slug="animoshop"))

            # Create an import operation with changes_requested
            op1 = ImportOperation(
                id=10,
                company_id=1,
                name="Importação Maquinário",
                approval_status="changes_requested",
                review_notes="Favor revisar alíquotas de ICMS antes de prosseguir.",
                container_type="40_hc",
                exchange_rate=5.50,
            )
            session.add(op1)

            # Create an import operation pending approval (in_review)
            op2 = ImportOperation(
                id=20,
                company_id=1,
                name="Importação Embalagens",
                approval_status="in_review",
                submitted_by="carlos@empresa.com",
                submitted_at=utcnow(),
                container_type="20_dry",
                exchange_rate=5.60,
            )
            session.add(op2)

            # Create an approved operation missing landed cost
            op3 = ImportOperation(
                id=30,
                company_id=1,
                name="Importação Aprovada Sem Landed",
                approval_status="approved",
                approved_total_fob=50000.0,
                approved_total_landed_cost=None,
                container_type="40_hc",
                exchange_rate=5.50,
            )
            session.add(op3)

            await session.commit()

        # Actor without purchases capability
        actor_no_purchases = {
            "id": "user-no-purchases",
            "role": "user",
            "team_ids": [],
            "is_superuser": False,
            "organization_access": EffectiveAccess(
                "user-no-purchases", 1, [CapabilityGrant("tasks.create"), CapabilityGrant("tasks.edit")]
            ),
        }

        # Actor with purchases capability
        actor_with_purchases = {
            "id": "carlos-buyer",
            "role": "user",
            "team_ids": [],
            "is_superuser": False,
            "organization_access": EffectiveAccess(
                "carlos-buyer", 1, [
                    CapabilityGrant("tasks.create"),
                    CapabilityGrant("tasks.edit"),
                    CapabilityGrant("purchases.view"),
                ]
            ),
        }

        # 1. Check access denied when actor lacks purchases.view
        async with session_factory() as session:
            fact_denied, findings_denied = await resolve_purchase_operation(
                session, 1, actor_no_purchases, "10"
            )
            assert fact_denied.access_granted is False
            assert "Acesso restrito" in fact_denied.summary_text
            assert len(findings_denied) == 0

        # 2. Check operation with changes_requested (critical finding) + no containers (info)
        async with session_factory() as session:
            fact_op1, findings_op1 = await resolve_purchase_operation(
                session, 1, actor_with_purchases, "10", task_id=100
            )
            assert fact_op1.access_granted is True
            assert fact_op1.metrics["container_count"] == 0
            codes = {f.code for f in findings_op1}
            assert "OPERATION_CHANGES_REQUESTED" in codes
            assert "OPERATION_NO_CONTAINERS" in codes
            crit_finding = next(f for f in findings_op1 if f.code == "OPERATION_CHANGES_REQUESTED")
            assert crit_finding.severity == "critical"
            assert "revisar alíquotas de ICMS" in crit_finding.message
            assert "from_task_id=100" in crit_finding.deep_link

        # 3. Check operation in_review
        async with session_factory() as session:
            fact_op2, findings_op2 = await resolve_purchase_operation(
                session, 1, actor_with_purchases, "20"
            )
            assert fact_op2.access_granted is True
            codes = {f.code for f in findings_op2}
            assert "OPERATION_PENDING_APPROVAL" in codes

        # 4. Check approved operation missing landed cost
        async with session_factory() as session:
            fact_op3, findings_op3 = await resolve_purchase_operation(
                session, 1, actor_with_purchases, "30"
            )
            assert fact_op3.access_granted is True
            codes = {f.code for f in findings_op3}
            assert "LANDED_COST_MISSING" in codes

        # 5. Link purchase_operation to a Task and verify get_task_execution_context
        async with session_factory() as session:
            task = await create_task(
                session, 1, TaskCreate(title="Conferência de Compras"), actor_id=actor_with_purchases["id"]
            )
            await create_resource_link(
                session, 1, actor_with_purchases, task.id,
                TaskResourceLinkCreate(
                    resource_type="purchase_operation",
                    resource_id="10",
                    purpose="verification",
                )
            )
            await session.commit()
            task_id = task.id

        async with session_factory() as session:
            ctx = await get_task_execution_context(session, 1, actor_with_purchases, task_id)
            assert len(ctx.operational_facts) == 1
            assert ctx.operational_facts[0].resource_type == "purchase_operation"
            assert ctx.pending_summary["critical"] >= 1
            assert ctx.next_action is not None
            assert ctx.next_action.code == "resolve_critical_inconsistency"
            assert "/compras/operacoes" in (ctx.next_action.navigation_url or "")
    finally:
        await engine.dispose()


def test_execution_proposals_and_application() -> None:
    """Fase 4: Execution proposals are generated deterministically and applied with audit trail."""
    asyncio.run(_execution_proposals_and_application())


async def _execution_proposals_and_application() -> None:
    engine, session_factory = await _create_test_session_factory()
    try:
        async with session_factory() as session:
            session.add(_make_company(id=1, name="Animoshop", slug="animoshop"))

            # Create operation in_review
            op = ImportOperation(
                id=40,
                company_id=1,
                name="Importação Teste Proposta",
                approval_status="in_review",
                submitted_by="analista@empresa.com",
                submitted_at=utcnow(),
                container_type="40_hc",
                exchange_rate=5.50,
            )
            session.add(op)
            await session.commit()

        actor_manager = {
            "id": "manager-1",
            "role": "user",
            "team_ids": [],
            "is_superuser": False,
            "organization_access": EffectiveAccess(
                "manager-1", 1, [
                    CapabilityGrant("tasks.create"),
                    CapabilityGrant("tasks.edit"),
                    CapabilityGrant("purchases.view"),
                ]
            ),
        }

        actor_viewer = {
            "id": "viewer-2",
            "role": "user",
            "team_ids": [],
            "is_superuser": False,
            "organization_access": EffectiveAccess(
                "viewer-2", 1, [CapabilityGrant("tasks.view"), CapabilityGrant("purchases.view")]
            ),
        }

        async with session_factory() as session:
            task = await create_task(
                session, 1, TaskCreate(title="Tarefa com Propostas"), actor_id=actor_manager["id"]
            )
            await create_resource_link(
                session, 1, actor_manager, task.id,
                TaskResourceLinkCreate(
                    resource_type="purchase_operation",
                    resource_id="40",
                )
            )
            await session.commit()
            task_id = task.id

        # 1. Fetch context and verify generated proposals
        async with session_factory() as session:
            ctx = await get_task_execution_context(session, 1, actor_manager, task_id)
            assert len(ctx.proposals) > 0
            proposal = next(p for p in ctx.proposals if p.finding_code == "OPERATION_PENDING_APPROVAL")
            assert proposal.action_type == "create_subtask"
            assert "Aprovação formal" in proposal.payload["title"]

        # 2. Applying proposal as viewer must fail (permission check)
        async with session_factory() as session:
            with pytest.raises(PermissionError, match="permissão para aplicar propostas"):
                await apply_execution_proposal(
                    session, 1, actor_viewer, task_id, proposal.id
                )

        # 3. Applying invalid proposal ID must fail (LookupError)
        async with session_factory() as session:
            with pytest.raises(LookupError, match="não encontrada"):
                await apply_execution_proposal(
                    session, 1, actor_manager, task_id, "prop-nonexistent-999"
                )

        # 4. Applying create_subtask proposal successfully
        async with session_factory() as session:
            apply_res = await apply_execution_proposal(
                session, 1, actor_manager, task_id, proposal.id
            )
            await session.commit()
            assert apply_res.success is True
            assert apply_res.created_task_id is not None

            # Verify subtask was created and dependency was established
            subtask = await session.get(Task, apply_res.created_task_id)
            assert subtask is not None
            assert "Aprovação formal" in subtask.title

            deps_res = await session.execute(
                select(TaskDependency).where(
                    TaskDependency.task_id == task_id,
                    TaskDependency.depends_on_task_id == apply_res.created_task_id,
                )
            )
            dep = deps_res.scalars().first()
            assert dep is not None
            assert dep.dependency_type == "blocks"

            # Verify TaskActivity was recorded
            activity_res = await session.execute(
                select(TaskActivity).where(
                    TaskActivity.task_id == task_id,
                    TaskActivity.event_type == "execution_proposal_applied",
                )
            )
            act = activity_res.scalars().first()
            assert act is not None
            assert proposal.id in act.payload
    finally:
        await engine.dispose()


def test_focus_router_apply_proposal_endpoint() -> None:
    """Fase 4: focus_router.apply_execution_proposal endpoint handles requests correctly."""
    asyncio.run(_focus_router_apply_proposal_endpoint())


async def _focus_router_apply_proposal_endpoint() -> None:
    from types import SimpleNamespace
    from app.modules.tasks.focus_router import apply_execution_proposal as router_apply_proposal
    from app.modules.tasks.execution_schemas import ApplyProposalRequest

    engine, session_factory = await _create_test_session_factory()
    try:
        async with session_factory() as session:
            session.add(_make_company(id=1, name="Animoshop", slug="animoshop"))
            op = ImportOperation(
                id=50,
                company_id=1,
                name="Importação Router Test",
                approval_status="in_review",
                submitted_by="user@test.com",
                submitted_at=utcnow(),
                container_type="40_hc",
                exchange_rate=5.50,
            )
            session.add(op)
            await session.commit()

        actor_manager = {
            "id": "manager-1",
            "role": "user",
            "team_ids": [],
            "is_superuser": False,
            "organization_access": EffectiveAccess(
                "manager-1", 1, [
                    CapabilityGrant("tasks.create"),
                    CapabilityGrant("tasks.edit"),
                    CapabilityGrant("purchases.view"),
                ]
            ),
        }

        async with session_factory() as session:
            task = await create_task(session, 1, TaskCreate(title="Tarefa Router"), actor_id=actor_manager["id"])
            await create_resource_link(
                session, 1, actor_manager, task.id,
                TaskResourceLinkCreate(
                    resource_type="purchase_operation",
                    resource_id="50",
                )
            )
            await session.commit()
            task_id = task.id

        mock_request = SimpleNamespace(
            state=SimpleNamespace(
                company={"id": 1, "slug": "animoshop"},
                user={"id": "manager-1", "role": "user", "is_superuser": False},
                organization_access=actor_manager["organization_access"],
            )
        )

        async with session_factory() as session:
            with patch("app.modules.tasks.focus_router.resolve_task_actor", return_value=actor_manager):
                res = await router_apply_proposal(
                    task_id=task_id,
                    proposal_id=f"prop-subtask-approval-{task_id}",
                    payload=ApplyProposalRequest(parameters={"title": "Subtarefa criada via router"}),
                    request=mock_request,
                    db=session,
                )
                await session.commit()
                assert res.success is True
                assert res.created_task_id is not None
                sub = await session.get(Task, res.created_task_id)
                assert sub.title == "Subtarefa criada via router"
    finally:
        await engine.dispose()




