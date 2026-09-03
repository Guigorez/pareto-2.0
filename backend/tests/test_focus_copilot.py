from datetime import date, timedelta
from unittest.mock import AsyncMock

import pytest

from app.modules.organization.authorization import CapabilityGrant, EffectiveAccess
from app.modules.tasks import focus_copilot
from app.modules.tasks.focus_copilot import _normalize_suggestion
from app.modules.tasks.focus_service import _context_next_action, _context_risks, _context_subtasks
from app.modules.tasks.models import Task


class _ActivitySession:
    def __init__(self) -> None:
        self.added = []

    def add(self, value) -> None:
        self.added.append(value)

    async def flush(self) -> None:
        return None


def test_copilot_normalizes_output_without_accepting_fabricated_evidence() -> None:
    suggestion = _normalize_suggestion(
        42,
        {
            "objective": "  Entrega pronta e validada  ",
            "next_action": "Abrir o briefing final",
            "completion_criteria": [
                {"title": "Validar conteúdo", "required": True},
                {"title": "Validar conteúdo", "required": True},
                {"title": "Registrar decisão", "required": False},
            ],
            "evidence": [{"title": "A IA não pode inventar isto", "url": "https://example.com"}],
            "rationale": "O contexto indica uma revisão final antes da entrega.",
            "risks": ["Aprovação externa", "Aprovação externa"],
        },
    )

    assert suggestion.task_id == 42
    assert suggestion.next_action == "Abrir o briefing final"
    assert [item.title for item in suggestion.completion_criteria] == [
        "Validar conteúdo",
        "Registrar decisão",
    ]
    assert all(not item.completed for item in suggestion.completion_criteria)
    assert suggestion.evidence == []
    assert suggestion.risks == ["Aprovação externa"]


def test_deterministic_task_context_flags_blocked_overdue_and_missing_owner() -> None:
    task = Task(
        company_id=1,
        title="Conferir etiquetas",
        status="blocked",
        due_date=date.today() - timedelta(days=1),
        subtasks='[{"id":"step-1","title":"Validar lote","completed":false}]',
        assignees="[]",
    )

    subtasks = _context_subtasks(task)
    risks = _context_risks(task, now=task.updated_at)

    assert subtasks == [{"id": "step-1", "title": "Validar lote", "completed": False}]
    assert {risk["code"] for risk in risks} == {"unassigned", "blocked", "overdue"}
    assert _context_next_action(task, None) == "Validar lote"


@pytest.mark.asyncio
async def test_copilot_requires_explicit_capability_and_audits_success(monkeypatch: pytest.MonkeyPatch) -> None:
    task = Task(company_id=1, title="Conferir etiquetas", visibility_scope="general")
    actor = {
        "id": "operator-1",
        "role": "user",
        "team_ids": [],
        "is_superuser": False,
        "organization_access": EffectiveAccess(
            "operator-1",
            1,
            [
                CapabilityGrant("tasks.edit"),
                CapabilityGrant("tasks.focus_ai_suggest"),
            ],
        ),
    }
    session = _ActivitySession()
    monkeypatch.setattr(focus_copilot, "_get_visible_task", AsyncMock(return_value=task))
    monkeypatch.setattr(
        focus_copilot,
        "get_task_context",
        AsyncMock(return_value={"context_version": "3"}),
    )
    monkeypatch.setattr(
        focus_copilot.GuilherminaLLMClient,
        "call_llm",
        AsyncMock(return_value={"objective": "Etiquetas conferidas"}),
    )

    suggestion = await focus_copilot.suggest_focus_plan(session, 1, actor, 10)

    assert suggestion.objective == "Etiquetas conferidas"
    assert len(session.added) == 1
    assert session.added[0].event_type == "focus_copilot_suggested"
    assert session.added[0].source_client == "ai"

    actor["organization_access"] = EffectiveAccess(
        "operator-1",
        1,
        [CapabilityGrant("tasks.edit")],
    )
    with pytest.raises(PermissionError, match="sugestões de IA"):
        await focus_copilot.suggest_focus_plan(session, 1, actor, 10)
