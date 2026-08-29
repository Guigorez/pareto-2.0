"""Focused regression tests for task visibility boundaries."""

from app.modules.tasks.models import Task
from app.modules.tasks.service import can_view_task


def _task(**overrides: object) -> Task:
    values = {
        "company_id": 1,
        "title": "Test task",
        "visibility_scope": "general",
    }
    values.update(overrides)
    return Task(**values)


def test_private_task_is_visible_only_to_owner_even_for_admin() -> None:
    task = _task(visibility_scope="private", owner_id="owner-1")

    assert can_view_task(task, "owner-1") is True
    assert can_view_task(task, "other-user", actor_role="admin", actor_is_superuser=True) is False


def test_team_task_requires_membership_or_assignment() -> None:
    task = _task(
        visibility_scope="team",
        team_id="team-1",
        assignees='[{"id":"assigned-user","name":"Assigned"}]',
    )

    assert can_view_task(task, "member", actor_teams=["team-1"]) is True
    assert can_view_task(task, "assigned-user", actor_teams=["team-2"]) is True
    assert can_view_task(task, "outsider", actor_teams=["team-2"]) is False


def test_general_task_is_visible_to_authenticated_company_member() -> None:
    assert can_view_task(_task(), "any-user") is True
