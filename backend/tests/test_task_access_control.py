"""Focused regression tests for task visibility boundaries."""

from app.modules.organization.authorization import CapabilityGrant, EffectiveAccess
from app.modules.tasks.models import Task
from app.modules.tasks.service import _can_approve_task, _can_assign_task_users, _can_edit_task, _can_supervise_task, can_view_task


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


def test_team_task_is_visible_to_company_members() -> None:
    task = _task(
        visibility_scope="team",
        team_id="team-1",
        assignees='[{"id":"assigned-user","name":"Assigned"}]',
    )

    assert can_view_task(task, "member", actor_teams=["team-1"]) is True
    assert can_view_task(task, "assigned-user", actor_teams=["team-2"]) is True
    assert can_view_task(task, "outsider", actor_teams=["team-2"]) is True


def test_general_task_is_visible_to_authenticated_company_member() -> None:
    assert can_view_task(_task(), "any-user") is True


def test_task_assignment_is_self_service_without_delegation_capability() -> None:
    assert _can_assign_task_users(
        [{"id": "actor-1"}],
        actor_id="actor-1",
        actor_role="user",
        organization_access=EffectiveAccess("actor-1", 1),
    ) is True
    assert _can_assign_task_users(
        [{"id": "other-user"}],
        actor_id="actor-1",
        actor_role="user",
        organization_access=EffectiveAccess("actor-1", 1),
    ) is False


def test_shared_task_edit_requires_explicit_capability_when_access_is_resolved() -> None:
    task = _task(visibility_scope="team", team_id="finance", assignees='[{"id":"actor-1"}]')
    no_edit_access = EffectiveAccess("actor-1", 1, team_ids=["finance"])
    edit_access = EffectiveAccess(
        "actor-1",
        1,
        [CapabilityGrant("tasks.edit", scope="team", team_id="finance")],
        team_ids=["finance"],
    )

    assert _can_edit_task(task, "actor-1", None, "user", ["finance"], no_edit_access) is False
    assert _can_edit_task(task, "actor-1", None, "user", ["finance"], edit_access) is True


def test_task_assignment_allows_supervisory_capability() -> None:
    access = EffectiveAccess(
        "actor-1",
        1,
        [CapabilityGrant("tasks.assign", scope="company")],
    )
    assert _can_assign_task_users(
        [{"id": "other-user"}],
        actor_id="actor-1",
        actor_role="user",
        organization_access=access,
    ) is True


def test_team_authority_can_approve_only_tasks_in_the_same_team() -> None:
    access = EffectiveAccess(
        "supervisor-1",
        1,
        [CapabilityGrant("tasks.approve", scope="team", team_id="finance", source_type="team_authority")],
        team_ids=["finance"],
    )

    assert _can_approve_task(
        _task(visibility_scope="team", team_id="finance"),
        actor_id="supervisor-1",
        actor_role="user",
        organization_access=access,
    ) is True
    assert _can_approve_task(
        _task(visibility_scope="team", team_id="marketing"),
        actor_id="supervisor-1",
        actor_role="user",
        organization_access=access,
    ) is False


def test_private_task_cannot_be_approved_by_team_authority() -> None:
    access = EffectiveAccess(
        "supervisor-1",
        1,
        [CapabilityGrant("tasks.approve", scope="team", team_id="finance", source_type="team_authority")],
        team_ids=["finance"],
    )

    assert _can_approve_task(
        _task(visibility_scope="private", owner_id="owner-1", team_id="finance"),
        actor_id="supervisor-1",
        actor_role="user",
        organization_access=access,
    ) is False


def test_supervision_queue_uses_the_same_team_boundary_as_approval() -> None:
    access = EffectiveAccess(
        "supervisor-1",
        1,
        [CapabilityGrant("tasks.assign", scope="team", team_id="finance", source_type="team_authority")],
        team_ids=["finance"],
    )

    assert _can_supervise_task(
        _task(visibility_scope="team", team_id="finance"),
        actor_id="supervisor-1",
        actor_role="user",
        organization_access=access,
    ) is True
    assert _can_supervise_task(
        _task(visibility_scope="team", team_id="operations"),
        actor_id="supervisor-1",
        actor_role="user",
        organization_access=access,
    ) is False
