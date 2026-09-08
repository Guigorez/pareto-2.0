"""Finalize legacy RBAC cleanup and ensure canonical capability mappings.

Revision ID: 20260903210000
Revises: 20260903180000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260903210000"
down_revision: Union[str, Sequence[str], None] = "20260903180000"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Finalize legacy RBAC cleanup; all access authorization is handled by
    # the canonical organization access capabilities foundation (access_roles,
    # access_capabilities, access_role_capabilities, user_access_role_assignments).
    pass


def downgrade() -> None:
    pass
