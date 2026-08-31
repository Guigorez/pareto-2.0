"""Add authority level to company team memberships.

Revision ID: 20260831120000
Revises: 20260829210000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260831120000"
down_revision: Union[str, Sequence[str], None] = "20260829210000"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    columns = {column["name"] for column in sa.inspect(bind).get_columns("organization_team_memberships")}
    if "authority_level" not in columns:
        op.add_column(
            "organization_team_memberships",
            sa.Column("authority_level", sa.String(length=24), nullable=False, server_default="execution"),
        )

    indexes = {item.get("name") for item in sa.inspect(bind).get_indexes("organization_team_memberships")}
    if "ix_organization_team_memberships_authority_level" not in indexes:
        op.create_index(
            "ix_organization_team_memberships_authority_level",
            "organization_team_memberships",
            ["authority_level"],
            unique=False,
        )


def downgrade() -> None:
    bind = op.get_bind()
    columns = {column["name"] for column in sa.inspect(bind).get_columns("organization_team_memberships")}
    if "authority_level" not in columns:
        return

    indexes = {item.get("name") for item in sa.inspect(bind).get_indexes("organization_team_memberships")}
    if "ix_organization_team_memberships_authority_level" in indexes:
        op.drop_index(
            "ix_organization_team_memberships_authority_level",
            table_name="organization_team_memberships",
        )
    op.drop_column("organization_team_memberships", "authority_level")
