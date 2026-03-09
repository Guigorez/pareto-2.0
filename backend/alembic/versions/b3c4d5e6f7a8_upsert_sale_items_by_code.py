"""upsert_sale_items_by_code

Revision ID: b3c4d5e6f7a8
Revises: 79fd78719c4d
Create Date: 2026-03-08 00:00:00.000000

Fix critical double-counting bug in analytics: re-syncing a sale (consolidated
or not) was inserting a duplicate sale_item row, causing analytics to sum the
same item twice and inflate reported revenue.

Root causes found in the data:
  a) Consolidated + non-consolidated twin: a consolidated row
     (real_commission IS NOT NULL) coexists with a duplicate non-consolidated
     row (real_commission IS NULL) for the same (sale_id, code).
  b) Double non-consolidated twins: the legacy sync ran multiple times without
     an upsert guard, producing two identical rows both with real_commission IS
     NULL.

This migration:
1. For case (a): deletes the non-consolidated duplicate, keeping the
   consolidated row as the source of truth.
2. For case (b): for every remaining (sale_id, code) pair that still has
   duplicates, keeps the row with the highest id (most recently inserted) and
   deletes the rest.
3. Adds a UNIQUE index on (sale_id, code) to enforce idempotency at the DB
   level going forward, enabling the ON CONFLICT upsert in
   sync_engine._upsert_sale_items.
"""
from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "b3c4d5e6f7a8"
down_revision: Union[str, Sequence[str], None] = "79fd78719c4d"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    conn = op.get_bind()

    # ------------------------------------------------------------------
    # 1. Case (a): (sale_id, code) has both a consolidated row and a
    #    non-consolidated duplicate.  Keep the consolidated one; delete
    #    the non-consolidated twin.
    # ------------------------------------------------------------------
    conn.execute(sa.text("""
        DELETE FROM sale_items
        WHERE real_commission IS NULL
          AND EXISTS (
              SELECT 1 FROM sale_items s2
              WHERE s2.sale_id = sale_items.sale_id
                AND s2.code    = sale_items.code
                AND s2.real_commission IS NOT NULL
          )
    """))

    # ------------------------------------------------------------------
    # 2. Case (b): remaining (sale_id, code) duplicates where all rows
    #    have real_commission IS NULL (legacy sync ran multiple times).
    #    Keep the row with MAX(id) per (sale_id, code); delete all others.
    # ------------------------------------------------------------------
    conn.execute(sa.text("""
        DELETE FROM sale_items
        WHERE id NOT IN (
            SELECT MAX(id)
            FROM sale_items
            GROUP BY sale_id, code
        )
    """))

    # ------------------------------------------------------------------
    # 3. Add UNIQUE index on (sale_id, code).
    #    Enables ON CONFLICT upsert in sync_engine._upsert_sale_items and
    #    prevents any future duplicates from being inserted.
    # ------------------------------------------------------------------
    conn.execute(sa.text("""
        CREATE UNIQUE INDEX IF NOT EXISTS uq_sale_items_sale_code
        ON sale_items (sale_id, code)
    """))


def downgrade() -> None:
    conn = op.get_bind()

    # Drop the unique index.
    # We do NOT re-insert the deleted duplicates — they were corrupted data.
    conn.execute(sa.text(
        "DROP INDEX IF EXISTS uq_sale_items_sale_code"
    ))
