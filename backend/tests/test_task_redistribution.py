"""Unit tests for deterministic workload recommendations."""

from datetime import date

from app.modules.tasks.models import Task
from app.modules.tasks.service import _task_assignee_ids, _task_assignment_reason


def test_task_assignee_ids_deduplicates_and_ignores_malformed_entries() -> None:
    task = Task(
        company_id=1,
        title="Etiquetas",
        assignees='[{"id":"caio"},{"id":"caio"},{"name":"sem id"}]',
    )

    assert _task_assignee_ids(task) == {"caio"}


def test_assignment_reason_combines_missing_owner_and_overdue_state() -> None:
    task = Task(
        company_id=1,
        title="Cobrar contabilidade",
        due_date=date(2026, 9, 1),
        status="in_progress",
        assignees="[]",
    )

    assert _task_assignment_reason(task, date(2026, 9, 3)) == "Sem responsável e Atrasada"


def test_completed_task_is_not_marked_overdue() -> None:
    task = Task(
        company_id=1,
        title="Entrega concluída",
        due_date=date(2026, 9, 1),
        status="done",
        assignees='[{"id":"operator"}]',
    )

    assert _task_assignment_reason(task, date(2026, 9, 3)) is None
