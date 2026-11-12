"""isolate_ncm_taxes_by_company

Revision ID: 20261002140000
Revises: 20261002100000
Create Date: 2026-10-02 14:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '20261002140000'
down_revision: Union[str, Sequence[str], None] = '20261002100000'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    columns = [col["name"] for col in inspector.get_columns("purchase_ncm_tax")]
    indexes = [idx["name"] for idx in inspector.get_indexes("purchase_ncm_tax")]

    # 1. Add company_id column if not exists
    if "company_id" not in columns:
        op.add_column(
            "purchase_ncm_tax",
            sa.Column("company_id", sa.Integer(), nullable=True),
        )

    # 2. Populate company_id = 1 for existing records
    op.execute("UPDATE purchase_ncm_tax SET company_id = 1 WHERE company_id IS NULL;")

    # 3. Restore 85162900 for company 1 if missing (deleted during multi-tenant leak test)
    op.execute("""
        INSERT INTO purchase_ncm_tax (ncm_code, ii_rate, ipi_rate, pis_rate, cofins_rate, icms_rate, description, company_id)
        SELECT '85162900', 0.20, 0.15, 0.021, 0.0965, 0.026, 'Aquecedor - 2000W', 1
        WHERE NOT EXISTS (
            SELECT 1 FROM purchase_ncm_tax WHERE ncm_code = '85162900' AND company_id = 1
        ) AND EXISTS (
            SELECT 1 FROM companies WHERE id = 1
        );
    """)

    # 4. Drop old global unique index on ncm_code BEFORE inserting duplicates for other companies
    if "ix_purchase_ncm_tax_ncm_code" in indexes:
        op.drop_index("ix_purchase_ncm_tax_ncm_code", table_name="purchase_ncm_tax")

    # 5. Duplicate existing records to company 2 (Novoon) if company 2 exists so it has its own baseline
    op.execute("""
        INSERT INTO purchase_ncm_tax (ncm_code, ii_rate, ipi_rate, pis_rate, cofins_rate, icms_rate, description, company_id)
        SELECT ncm_code, ii_rate, ipi_rate, pis_rate, cofins_rate, icms_rate, description, 2
        FROM purchase_ncm_tax
        WHERE company_id = 1
          AND EXISTS (SELECT 1 FROM companies WHERE id = 2)
          AND NOT EXISTS (
              SELECT 1 FROM purchase_ncm_tax p2
              WHERE p2.company_id = 2 AND p2.ncm_code = purchase_ncm_tax.ncm_code
          );
    """)

    # 6. Make company_id NOT NULL
    with op.batch_alter_table("purchase_ncm_tax") as batch:
        batch.alter_column("company_id", existing_type=sa.Integer(), nullable=False)

    # 7. Add Foreign Key to companies table if not exists
    fks = [fk["name"] for fk in inspector.get_foreign_keys("purchase_ncm_tax")]
    if "fk_purchase_ncm_tax_company" not in fks:
        with op.batch_alter_table("purchase_ncm_tax") as batch:
            batch.create_foreign_key(
                "fk_purchase_ncm_tax_company",
                "companies",
                ["company_id"],
                ["id"],
                ondelete="CASCADE",
            )

    # 8. Re-create non-unique index on ncm_code
    op.create_index(
        "ix_purchase_ncm_tax_ncm_code",
        "purchase_ncm_tax",
        ["ncm_code"],
        unique=False,
    )

    # 9. Create index on company_id
    if "ix_purchase_ncm_tax_company_id" not in indexes:
        op.create_index(
            "ix_purchase_ncm_tax_company_id",
            "purchase_ncm_tax",
            ["company_id"],
            unique=False,
        )

    # 10. Create unique constraint per company + ncm_code
    constraints = [c["name"] for c in inspector.get_unique_constraints("purchase_ncm_tax")]
    if "uq_purchase_ncm_tax_company_ncm" not in constraints:
        with op.batch_alter_table("purchase_ncm_tax") as batch:
            batch.create_unique_constraint(
                "uq_purchase_ncm_tax_company_ncm",
                ["company_id", "ncm_code"],
            )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    constraints = [c["name"] for c in inspector.get_unique_constraints("purchase_ncm_tax")]
    if "uq_purchase_ncm_tax_company_ncm" in constraints:
        with op.batch_alter_table("purchase_ncm_tax") as batch:
            batch.drop_constraint("uq_purchase_ncm_tax_company_ncm", type_="unique")

    indexes = [idx["name"] for idx in inspector.get_indexes("purchase_ncm_tax")]
    if "ix_purchase_ncm_tax_company_id" in indexes:
        op.drop_index("ix_purchase_ncm_tax_company_id", table_name="purchase_ncm_tax")

    if "ix_purchase_ncm_tax_ncm_code" in indexes:
        op.drop_index("ix_purchase_ncm_tax_ncm_code", table_name="purchase_ncm_tax")

    # Keep only one row per ncm_code before restoring global unique index
    op.execute("""
        DELETE FROM purchase_ncm_tax
        WHERE id NOT IN (
            SELECT MIN(id) FROM purchase_ncm_tax GROUP BY ncm_code
        );
    """)

    op.create_index(
        "ix_purchase_ncm_tax_ncm_code",
        "purchase_ncm_tax",
        ["ncm_code"],
        unique=True,
    )

    columns = [col["name"] for col in inspector.get_columns("purchase_ncm_tax")]
    if "company_id" in columns:
        fks = [fk["name"] for fk in inspector.get_foreign_keys("purchase_ncm_tax")]
        if "fk_purchase_ncm_tax_company" in fks:
            with op.batch_alter_table("purchase_ncm_tax") as batch:
                batch.drop_constraint("fk_purchase_ncm_tax_company", type_="foreignkey")
        op.drop_column("purchase_ncm_tax", "company_id")
