"""Tests for financial posting comments and audit trail retrieval."""

import asyncio
import json
from datetime import datetime, date
from decimal import Decimal
import pytest
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlmodel import SQLModel

from app.core.company import Company
from app.modules.finance.models import (
    FinancialPosting,
    FinancialPostingComment,
    PostingType,
    PostingStatus,
)
from app.modules.finance.services import FinanceService
from app.modules.audit.models import AuditEvent


def test_finance_comments_lifecycle():
    asyncio.run(_exercise_finance_comments())


def test_finance_posting_audit_trail():
    asyncio.run(_exercise_finance_audit_trail())


async def _exercise_finance_comments():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    session_factory = async_sessionmaker(engine, expire_on_commit=False)

    async with engine.begin() as connection:
        await connection.run_sync(SQLModel.metadata.create_all)

    async with session_factory() as session:
        session.add(
            Company(
                id=1,
                name="Test Company",
                slug="test-company",
                erp_server="unused",
                erp_database="unused",
                erp_user="unused",
                erp_password="unused",
                schema_name="public",
            )
        )
        posting = FinancialPosting(
            id=101,
            company_id=1,
            type=PostingType.PAYABLE,
            title="Conta de Luz",
            amount=Decimal("350.00"),
            status=PostingStatus.PENDING,
            due_date=date(2026, 10, 15),
            beneficiary="Enel Distribuição",
        )
        session.add(posting)
        await session.commit()

    # 1. Create comments
    async with session_factory() as session:
        c1 = await FinanceService.create_comment(
            session=session,
            company_id=1,
            posting_id=101,
            user_id="user-123",
            user_name="Matheus Sampaio",
            content="Favor aguardar aprovação da diretoria antes de pagar.",
            user_avatar=None,
        )
        assert c1.id is not None
        assert c1.posting_id == 101
        assert c1.user_name == "Matheus Sampaio"
        assert c1.content == "Favor aguardar aprovação da diretoria antes de pagar."

        c2 = await FinanceService.create_comment(
            session=session,
            company_id=1,
            posting_id=101,
            user_id="user-456",
            user_name="Clara Mendes",
            content="Aprovado por e-mail hoje às 14h.",
            user_avatar=None,
        )
        assert c2.id is not None
        await session.commit()

    # 2. List comments
    async with session_factory() as session:
        comments = await FinanceService.list_comments(
            session=session, company_id=1, posting_id=101
        )
        assert len(comments) == 2
        assert comments[0].id == c1.id
        assert comments[1].id == c2.id

    # 3. Non-author non-admin cannot delete
    async with session_factory() as session:
        with pytest.raises(Exception):
            await FinanceService.delete_comment(
                session=session,
                company_id=1,
                posting_id=101,
                comment_id=c1.id,
                user_id="user-999",
                is_admin=False,
            )

    # 4. Author can delete own comment
    async with session_factory() as session:
        deleted = await FinanceService.delete_comment(
            session=session,
            company_id=1,
            posting_id=101,
            comment_id=c1.id,
            user_id="user-123",
            is_admin=False,
        )
        assert deleted is True
        await session.commit()

    # 5. Verify remaining comment
    async with session_factory() as session:
        comments_after = await FinanceService.list_comments(
            session=session, company_id=1, posting_id=101
        )
        assert len(comments_after) == 1
        assert comments_after[0].id == c2.id


async def _exercise_finance_audit_trail():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    session_factory = async_sessionmaker(engine, expire_on_commit=False)

    async with engine.begin() as connection:
        await connection.run_sync(SQLModel.metadata.create_all)

    async with session_factory() as session:
        session.add(
            Company(
                id=1,
                name="Test Company",
                slug="test-company",
                erp_server="unused",
                erp_database="unused",
                erp_user="unused",
                erp_password="unused",
                schema_name="public",
            )
        )
        posting = FinancialPosting(
            id=202,
            company_id=1,
            type=PostingType.RECEIVABLE,
            title="Fatura Cliente ABC",
            amount=Decimal("15000.00"),
            status=PostingStatus.PENDING,
            due_date=date(2026, 9, 30),
            beneficiary="Cliente ABC",
        )
        session.add(posting)

        audit_evt = AuditEvent(
            company_id=1,
            action="finance.posting_created",
            actor_id="user-123",
            actor_name_snapshot="Matheus",
            entity_type="financial_posting",
            entity_id="202",
            changes_json=json.dumps({"after": {"amount": 15000.0, "status": "pending"}}),
            outcome="success",
        )
        session.add(audit_evt)
        await session.commit()

    async with session_factory() as session:
        trail = await FinanceService.get_posting_audit_trail(
            session=session, company_id=1, posting_id=202
        )
        assert len(trail) == 1
        assert trail[0].action == "finance.posting_created"
        assert trail[0].actor_name == "Matheus"
        assert trail[0].changes == {"after": {"amount": 15000.0, "status": "pending"}}
