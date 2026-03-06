"""category_fk_migration

Revision ID: a1b2c3d4e5f6
Revises: 79fd78719c4d
Create Date: 2026-03-06 00:00:00.000000

Migration plan:
1. Ensure financial_categories and financial_postings tables exist (they are
   created by SQLModel metadata — this migration only handles the FK column).
2. Add category_id column (nullable INTEGER FK -> financial_categories.id).
3. For every distinct (company_id, category) string in financial_postings,
   create a row in financial_categories if it does not already exist, then
   backfill category_id.
4. Drop the old category text column.
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op


# revision identifiers, used by Alembic.
revision: str = "a1b2c3d4e5f6"
down_revision: Union[str, Sequence[str], None] = "79fd78719c4d"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    conn = op.get_bind()

    # ------------------------------------------------------------------
    # 1. Create financial_categories table if it doesn't exist yet.
    #    (SQLModel creates it on startup, but migration must be
    #     self-contained for fresh environments.)
    # ------------------------------------------------------------------
    conn.execute(sa.text("""
        CREATE TABLE IF NOT EXISTS financial_categories (
            id SERIAL PRIMARY KEY,
            company_id INTEGER NOT NULL,
            name VARCHAR NOT NULL,
            color VARCHAR NOT NULL DEFAULT '#64748b',
            description VARCHAR,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            CONSTRAINT uq_category_company_name UNIQUE (company_id, name)
        )
    """))
    conn.execute(sa.text(
        "CREATE INDEX IF NOT EXISTS ix_financial_categories_company_id "
        "ON financial_categories (company_id)"
    ))
    conn.execute(sa.text(
        "CREATE INDEX IF NOT EXISTS ix_financial_categories_name "
        "ON financial_categories (name)"
    ))

    # ------------------------------------------------------------------
    # 2. Create financial_postings table if it doesn't exist yet.
    # ------------------------------------------------------------------
    conn.execute(sa.text("""
        CREATE TABLE IF NOT EXISTS financial_postings (
            id SERIAL PRIMARY KEY,
            company_id INTEGER NOT NULL,
            type VARCHAR NOT NULL,
            title VARCHAR NOT NULL,
            category VARCHAR,
            due_date DATE NOT NULL,
            payment_date DATE,
            amount NUMERIC(12,2) NOT NULL DEFAULT 0,
            fines NUMERIC(12,2) NOT NULL DEFAULT 0,
            interest NUMERIC(12,2) NOT NULL DEFAULT 0,
            status VARCHAR NOT NULL DEFAULT 'pending',
            barcode VARCHAR,
            beneficiary VARCHAR NOT NULL,
            observation TEXT,
            attachments TEXT NOT NULL DEFAULT '[]',
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            recurrence_id VARCHAR,
            recurrence_period VARCHAR
        )
    """))

    # ------------------------------------------------------------------
    # 3. Add category_id column (nullable) to financial_postings if absent.
    # ------------------------------------------------------------------
    conn.execute(sa.text("""
        ALTER TABLE financial_postings
        ADD COLUMN IF NOT EXISTS category_id INTEGER
        REFERENCES financial_categories(id) ON DELETE SET NULL
    """))
    conn.execute(sa.text(
        "CREATE INDEX IF NOT EXISTS ix_financial_postings_category_id "
        "ON financial_postings (category_id)"
    ))

    # ------------------------------------------------------------------
    # 4. Backfill: for each distinct (company_id, category) string,
    #    upsert a row into financial_categories and update category_id.
    # ------------------------------------------------------------------
    conn.execute(sa.text("""
        INSERT INTO financial_categories (company_id, name, color, created_at, updated_at)
        SELECT DISTINCT
            company_id,
            category,
            '#64748b',
            now(),
            now()
        FROM financial_postings
        WHERE category IS NOT NULL AND category <> ''
        ON CONFLICT (company_id, name) DO NOTHING
    """))

    conn.execute(sa.text("""
        UPDATE financial_postings fp
        SET category_id = fc.id
        FROM financial_categories fc
        WHERE fc.company_id = fp.company_id
          AND fc.name = fp.category
          AND fp.category IS NOT NULL
          AND fp.category <> ''
    """))

    # ------------------------------------------------------------------
    # 5. Drop old category text column.
    # ------------------------------------------------------------------
    conn.execute(sa.text("""
        ALTER TABLE financial_postings DROP COLUMN IF EXISTS category
    """))


def downgrade() -> None:
    conn = op.get_bind()

    # Re-add the category text column
    conn.execute(sa.text("""
        ALTER TABLE financial_postings
        ADD COLUMN IF NOT EXISTS category VARCHAR
    """))

    # Backfill category text from the FK join
    conn.execute(sa.text("""
        UPDATE financial_postings fp
        SET category = fc.name
        FROM financial_categories fc
        WHERE fc.id = fp.category_id
    """))

    # Drop category_id column and its index
    conn.execute(sa.text(
        "DROP INDEX IF EXISTS ix_financial_postings_category_id"
    ))
    conn.execute(sa.text("""
        ALTER TABLE financial_postings DROP COLUMN IF EXISTS category_id
    """))
