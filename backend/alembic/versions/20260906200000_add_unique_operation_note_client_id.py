"""Add unique constraint to purchase_operation_notes on (operation_id, author_id, client_id).

Revision ID: 20260906200000
Revises: 20260906190000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260906200000"
down_revision: Union[str, Sequence[str], None] = "20260906190000"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    notes_table = "purchase_operation_notes"
    if notes_table in existing_tables:
        # 1. Resolve existing duplicate rows where client_id is not null
        # without deleting messages: rename duplicate client_id values with a suffix
        bind.execute(
            sa.text(
                """
                UPDATE purchase_operation_notes
                SET client_id = client_id || '-dup-' || id
                WHERE id IN (
                    SELECT id FROM (
                        SELECT id, ROW_NUMBER() OVER (
                            PARTITION BY operation_id, author_id, client_id 
                            ORDER BY id
                        ) as rn
                        FROM purchase_operation_notes
                        WHERE client_id IS NOT NULL
                    ) t
                    WHERE t.rn > 1
                )
                """
            )
        )

        # 2. Add unique constraint if not already present
        existing_constraints = {
            c["name"] for c in inspector.get_unique_constraints(notes_table)
        }
        constraint_name = "uq_purchase_operation_notes_op_author_client"
        if constraint_name not in existing_constraints:
            op.create_unique_constraint(
                constraint_name,
                notes_table,
                ["operation_id", "author_id", "client_id"],
            )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    notes_table = "purchase_operation_notes"
    if notes_table in existing_tables:
        existing_constraints = {
            c["name"] for c in inspector.get_unique_constraints(notes_table)
        }
        constraint_name = "uq_purchase_operation_notes_op_author_client"
        if constraint_name in existing_constraints:
            op.drop_constraint(constraint_name, notes_table, type_="unique")
