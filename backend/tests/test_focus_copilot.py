from datetime import date, timedelta

from app.modules.tasks.focus_copilot import _normalize_suggestion
from app.modules.tasks.focus_service import _context_next_action, _context_risks, _context_subtasks
from app.modules.tasks.models import Task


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
