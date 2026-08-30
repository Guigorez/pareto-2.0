"""Add the organization and capability-based access foundation.

Revision ID: 20260829120000
Revises: 76d3d7a97563, d3e4f5a6b7c8
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260829120000"
down_revision: Union[str, Sequence[str], None] = ("76d3d7a97563", "d3e4f5a6b7c8")
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _create_index_if_missing(bind, name: str, table: str, columns: list[str]) -> None:
    indexes = {item.get("name") for item in sa.inspect(bind).get_indexes(table)}
    if name not in indexes:
        op.create_index(name, table, columns, unique=False)


def upgrade() -> None:
    bind = op.get_bind()
    existing = set(sa.inspect(bind).get_table_names())

    if "organization_functions" not in existing:
        op.create_table(
            "organization_functions",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("company_id", sa.Integer(), nullable=False),
            sa.Column("slug", sa.String(length=80), nullable=False),
            sa.Column("name", sa.String(length=120), nullable=False),
            sa.Column("description", sa.Text(), nullable=True),
            sa.Column("is_active", sa.Boolean(), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("company_id", "slug", name="uq_org_function_company_slug"),
        )
        op.create_index("ix_organization_functions_company_id", "organization_functions", ["company_id"])
        op.create_index("ix_organization_functions_slug", "organization_functions", ["slug"])
        op.create_index("ix_organization_functions_is_active", "organization_functions", ["is_active"])

    if "access_capabilities" not in existing:
        op.create_table(
            "access_capabilities",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("key", sa.String(length=120), nullable=False),
            sa.Column("resource", sa.String(length=80), nullable=False),
            sa.Column("action", sa.String(length=40), nullable=False),
            sa.Column("description", sa.Text(), nullable=True),
            sa.Column("is_sensitive", sa.Boolean(), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("key"),
        )
        op.create_index("ix_access_capabilities_key", "access_capabilities", ["key"])
        op.create_index("ix_access_capabilities_resource", "access_capabilities", ["resource"])
        op.create_index("ix_access_capabilities_action", "access_capabilities", ["action"])
        op.create_index("ix_access_capabilities_is_sensitive", "access_capabilities", ["is_sensitive"])

    if "access_roles" not in existing:
        op.create_table(
            "access_roles",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("company_id", sa.Integer(), nullable=False),
            sa.Column("slug", sa.String(length=80), nullable=False),
            sa.Column("name", sa.String(length=120), nullable=False),
            sa.Column("description", sa.Text(), nullable=True),
            sa.Column("default_scope", sa.String(length=16), nullable=False),
            sa.Column("is_system", sa.Boolean(), nullable=False),
            sa.Column("is_active", sa.Boolean(), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("company_id", "slug", name="uq_access_role_company_slug"),
        )
        op.create_index("ix_access_roles_company_id", "access_roles", ["company_id"])
        op.create_index("ix_access_roles_slug", "access_roles", ["slug"])
        op.create_index("ix_access_roles_default_scope", "access_roles", ["default_scope"])
        op.create_index("ix_access_roles_is_system", "access_roles", ["is_system"])
        op.create_index("ix_access_roles_is_active", "access_roles", ["is_active"])

    if "access_role_capabilities" not in existing:
        op.create_table(
            "access_role_capabilities",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("role_id", sa.Integer(), nullable=False),
            sa.Column("capability_id", sa.Integer(), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(["capability_id"], ["access_capabilities.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["role_id"], ["access_roles.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("role_id", "capability_id", name="uq_access_role_capability"),
        )
        op.create_index("ix_access_role_capabilities_role_id", "access_role_capabilities", ["role_id"])
        op.create_index("ix_access_role_capabilities_capability_id", "access_role_capabilities", ["capability_id"])

    if "organization_team_memberships" not in existing:
        op.create_table(
            "organization_team_memberships",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("company_id", sa.Integer(), nullable=False),
            sa.Column("team_id", sa.Integer(), nullable=False),
            sa.Column("user_id", sa.String(length=64), nullable=False),
            sa.Column("membership_role", sa.String(length=32), nullable=False),
            sa.Column("is_active", sa.Boolean(), nullable=False),
            sa.Column("starts_at", sa.DateTime(), nullable=True),
            sa.Column("ends_at", sa.DateTime(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
            sa.ForeignKeyConstraint(["team_id"], ["teams.id"]),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("company_id", "team_id", "user_id", name="uq_org_team_membership_company_team_user"),
        )
        op.create_index("ix_organization_team_memberships_company_id", "organization_team_memberships", ["company_id"])
        op.create_index("ix_organization_team_memberships_team_id", "organization_team_memberships", ["team_id"])
        op.create_index("ix_organization_team_memberships_user_id", "organization_team_memberships", ["user_id"])
        op.create_index("ix_organization_team_memberships_membership_role", "organization_team_memberships", ["membership_role"])
        op.create_index("ix_organization_team_memberships_is_active", "organization_team_memberships", ["is_active"])

    if "user_function_assignments" not in existing:
        op.create_table(
            "user_function_assignments",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("company_id", sa.Integer(), nullable=False),
            sa.Column("user_id", sa.String(length=64), nullable=False),
            sa.Column("function_id", sa.Integer(), nullable=False),
            sa.Column("is_primary", sa.Boolean(), nullable=False),
            sa.Column("is_active", sa.Boolean(), nullable=False),
            sa.Column("starts_at", sa.DateTime(), nullable=True),
            sa.Column("ends_at", sa.DateTime(), nullable=True),
            sa.Column("assigned_by", sa.String(length=64), nullable=True),
            sa.Column("reason", sa.String(length=500), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
            sa.ForeignKeyConstraint(["function_id"], ["organization_functions.id"]),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint(
                "company_id",
                "user_id",
                "function_id",
                name="uq_user_function_assignment_company_user_function",
            ),
        )
        op.create_index("ix_user_function_assignments_company_id", "user_function_assignments", ["company_id"])
        op.create_index("ix_user_function_assignments_user_id", "user_function_assignments", ["user_id"])
        op.create_index("ix_user_function_assignments_function_id", "user_function_assignments", ["function_id"])
        op.create_index("ix_user_function_assignments_is_primary", "user_function_assignments", ["is_primary"])
        op.create_index("ix_user_function_assignments_is_active", "user_function_assignments", ["is_active"])
        op.create_index("ix_user_function_assignments_assigned_by", "user_function_assignments", ["assigned_by"])

    if "operational_responsibilities" not in existing:
        op.create_table(
            "operational_responsibilities",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("company_id", sa.Integer(), nullable=False),
            sa.Column("function_id", sa.Integer(), nullable=True),
            sa.Column("team_id", sa.Integer(), nullable=True),
            sa.Column("slug", sa.String(length=100), nullable=False),
            sa.Column("name", sa.String(length=160), nullable=False),
            sa.Column("description", sa.Text(), nullable=True),
            sa.Column("default_scope", sa.String(length=16), nullable=False),
            sa.Column("is_sensitive", sa.Boolean(), nullable=False),
            sa.Column("is_active", sa.Boolean(), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
            sa.ForeignKeyConstraint(["function_id"], ["organization_functions.id"]),
            sa.ForeignKeyConstraint(["team_id"], ["teams.id"]),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("company_id", "slug", name="uq_operational_responsibility_company_slug"),
        )
        op.create_index("ix_operational_responsibilities_company_id", "operational_responsibilities", ["company_id"])
        op.create_index("ix_operational_responsibilities_function_id", "operational_responsibilities", ["function_id"])
        op.create_index("ix_operational_responsibilities_team_id", "operational_responsibilities", ["team_id"])
        op.create_index("ix_operational_responsibilities_slug", "operational_responsibilities", ["slug"])
        op.create_index("ix_operational_responsibilities_default_scope", "operational_responsibilities", ["default_scope"])
        op.create_index("ix_operational_responsibilities_is_sensitive", "operational_responsibilities", ["is_sensitive"])
        op.create_index("ix_operational_responsibilities_is_active", "operational_responsibilities", ["is_active"])

    if "responsibility_capabilities" not in existing:
        op.create_table(
            "responsibility_capabilities",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("responsibility_id", sa.Integer(), nullable=False),
            sa.Column("capability_id", sa.Integer(), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(["capability_id"], ["access_capabilities.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["responsibility_id"], ["operational_responsibilities.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("responsibility_id", "capability_id", name="uq_responsibility_capability"),
        )
        op.create_index("ix_responsibility_capabilities_responsibility_id", "responsibility_capabilities", ["responsibility_id"])
        op.create_index("ix_responsibility_capabilities_capability_id", "responsibility_capabilities", ["capability_id"])

    if "user_access_role_assignments" not in existing:
        op.create_table(
            "user_access_role_assignments",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("company_id", sa.Integer(), nullable=False),
            sa.Column("user_id", sa.String(length=64), nullable=False),
            sa.Column("role_id", sa.Integer(), nullable=False),
            sa.Column("is_active", sa.Boolean(), nullable=False),
            sa.Column("starts_at", sa.DateTime(), nullable=True),
            sa.Column("ends_at", sa.DateTime(), nullable=True),
            sa.Column("granted_by", sa.String(length=64), nullable=True),
            sa.Column("reason", sa.String(length=500), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
            sa.ForeignKeyConstraint(["role_id"], ["access_roles.id"]),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_user_access_role_assignments_company_id", "user_access_role_assignments", ["company_id"])
        op.create_index("ix_user_access_role_assignments_user_id", "user_access_role_assignments", ["user_id"])
        op.create_index("ix_user_access_role_assignments_role_id", "user_access_role_assignments", ["role_id"])
        op.create_index("ix_user_access_role_assignments_is_active", "user_access_role_assignments", ["is_active"])
        op.create_index("ix_user_access_role_assignments_granted_by", "user_access_role_assignments", ["granted_by"])

    if "user_responsibility_assignments" not in existing:
        op.create_table(
            "user_responsibility_assignments",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("company_id", sa.Integer(), nullable=False),
            sa.Column("user_id", sa.String(length=64), nullable=False),
            sa.Column("responsibility_id", sa.Integer(), nullable=False),
            sa.Column("assignment_kind", sa.String(length=16), nullable=False),
            sa.Column("is_active", sa.Boolean(), nullable=False),
            sa.Column("starts_at", sa.DateTime(), nullable=True),
            sa.Column("ends_at", sa.DateTime(), nullable=True),
            sa.Column("granted_by", sa.String(length=64), nullable=True),
            sa.Column("reason", sa.String(length=500), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
            sa.ForeignKeyConstraint(["responsibility_id"], ["operational_responsibilities.id"]),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_user_responsibility_assignments_company_id", "user_responsibility_assignments", ["company_id"])
        op.create_index("ix_user_responsibility_assignments_user_id", "user_responsibility_assignments", ["user_id"])
        op.create_index("ix_user_responsibility_assignments_responsibility_id", "user_responsibility_assignments", ["responsibility_id"])
        op.create_index("ix_user_responsibility_assignments_assignment_kind", "user_responsibility_assignments", ["assignment_kind"])
        op.create_index("ix_user_responsibility_assignments_is_active", "user_responsibility_assignments", ["is_active"])
        op.create_index("ix_user_responsibility_assignments_granted_by", "user_responsibility_assignments", ["granted_by"])

    if "coverage_plans" not in existing:
        op.create_table(
            "coverage_plans",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("company_id", sa.Integer(), nullable=False),
            sa.Column("absent_user_id", sa.String(length=64), nullable=False),
            sa.Column("starts_at", sa.DateTime(), nullable=False),
            sa.Column("ends_at", sa.DateTime(), nullable=False),
            sa.Column("status", sa.String(length=16), nullable=False),
            sa.Column("reason", sa.String(length=500), nullable=True),
            sa.Column("created_by", sa.String(length=64), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_coverage_plans_company_id", "coverage_plans", ["company_id"])
        op.create_index("ix_coverage_plans_absent_user_id", "coverage_plans", ["absent_user_id"])
        op.create_index("ix_coverage_plans_starts_at", "coverage_plans", ["starts_at"])
        op.create_index("ix_coverage_plans_ends_at", "coverage_plans", ["ends_at"])
        op.create_index("ix_coverage_plans_status", "coverage_plans", ["status"])
        op.create_index("ix_coverage_plans_created_by", "coverage_plans", ["created_by"])

    if "coverage_assignments" not in existing:
        op.create_table(
            "coverage_assignments",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("coverage_plan_id", sa.Integer(), nullable=False),
            sa.Column("responsibility_id", sa.Integer(), nullable=False),
            sa.Column("source_user_id", sa.String(length=64), nullable=False),
            sa.Column("target_user_id", sa.String(length=64), nullable=False),
            sa.Column("mode", sa.String(length=16), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(["coverage_plan_id"], ["coverage_plans.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["responsibility_id"], ["operational_responsibilities.id"]),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("coverage_plan_id", "responsibility_id", "target_user_id", name="uq_coverage_plan_responsibility_target"),
        )
        op.create_index("ix_coverage_assignments_coverage_plan_id", "coverage_assignments", ["coverage_plan_id"])
        op.create_index("ix_coverage_assignments_responsibility_id", "coverage_assignments", ["responsibility_id"])
        op.create_index("ix_coverage_assignments_source_user_id", "coverage_assignments", ["source_user_id"])
        op.create_index("ix_coverage_assignments_target_user_id", "coverage_assignments", ["target_user_id"])
        op.create_index("ix_coverage_assignments_mode", "coverage_assignments", ["mode"])

    if "organization_audit_events" not in existing:
        op.create_table(
            "organization_audit_events",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("company_id", sa.Integer(), nullable=False),
            sa.Column("actor_user_id", sa.String(length=64), nullable=False),
            sa.Column("subject_user_id", sa.String(length=64), nullable=True),
            sa.Column("event_type", sa.String(length=64), nullable=False),
            sa.Column("resource_type", sa.String(length=64), nullable=True),
            sa.Column("resource_id", sa.String(length=64), nullable=True),
            sa.Column("reason", sa.String(length=500), nullable=True),
            sa.Column("before_state", sa.Text(), nullable=True),
            sa.Column("after_state", sa.Text(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_organization_audit_events_company_id", "organization_audit_events", ["company_id"])
        op.create_index("ix_organization_audit_events_actor_user_id", "organization_audit_events", ["actor_user_id"])
        op.create_index("ix_organization_audit_events_subject_user_id", "organization_audit_events", ["subject_user_id"])
        op.create_index("ix_organization_audit_events_event_type", "organization_audit_events", ["event_type"])
        op.create_index("ix_organization_audit_events_resource_type", "organization_audit_events", ["resource_type"])
        op.create_index("ix_organization_audit_events_resource_id", "organization_audit_events", ["resource_id"])
        op.create_index("ix_organization_audit_events_created_at", "organization_audit_events", ["created_at"])


def downgrade() -> None:
    bind = op.get_bind()
    existing = set(sa.inspect(bind).get_table_names())
    tables = [
        "organization_audit_events",
        "coverage_assignments",
        "coverage_plans",
        "user_responsibility_assignments",
        "user_access_role_assignments",
        "user_function_assignments",
        "responsibility_capabilities",
        "operational_responsibilities",
        "organization_team_memberships",
        "access_role_capabilities",
        "access_roles",
        "access_capabilities",
        "organization_functions",
    ]
    for table in tables:
        if table in existing:
            op.drop_table(table)
