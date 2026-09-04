"""Database helpers shared by audit route regression tests."""

from __future__ import annotations

from sqlalchemy import Column, Integer, Table, create_engine
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlmodel import Session

from app.core.company import Company
from app.modules.audit.models import AuditEvent
from app.modules.refunds.models import Refund


async def _session(*tables, include_user: bool = False):
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    if any(table.name == "refunds" for table in tables):
        # Refund uses the legacy SQLAlchemy Base, while Company/AuditEvent use
        # SQLModel metadata. Register the referenced table in both metadata
        # collections so SQLite can compile the isolated test schema.
        if "companies" not in Refund.metadata.tables:
            Table("companies", Refund.metadata, Column("id", Integer, primary_key=True))
    async with engine.begin() as connection:
        for table in (Company.__table__, AuditEvent.__table__, *tables):
            await connection.run_sync(table.create)
        if include_user:
            await connection.exec_driver_sql(
                '''
                CREATE TABLE "user" (
                    id TEXT PRIMARY KEY,
                    name TEXT,
                    email TEXT,
                    "emailVerified" BOOLEAN,
                    "createdAt" DATETIME,
                    "updatedAt" DATETIME,
                    role_id INTEGER,
                    image TEXT,
                    nickname TEXT
                )
                '''
            )

    sessions = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    session = sessions()
    session.add(
        Company(
            id=1,
            slug="legacy-audit-company",
            name="Legacy Audit Company",
            erp_server="server",
            erp_database="database",
            erp_user="user",
            erp_password="password",
            schema_name="public",
        )
    )
    await session.flush()
    return engine, session


def _sync_session(*tables):
    engine = create_engine("sqlite:///:memory:")
    with engine.begin() as connection:
        for table in (Company.__table__, AuditEvent.__table__, *tables):
            table.create(connection)

    session = Session(engine)
    session.add(
        Company(
            id=1,
            slug="legacy-audit-company",
            name="Legacy Audit Company",
            erp_server="server",
            erp_database="database",
            erp_user="user",
            erp_password="password",
            schema_name="public",
        )
    )
    session.flush()
    return engine, session
