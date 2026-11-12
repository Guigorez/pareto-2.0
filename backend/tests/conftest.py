"""Isolated purchase fixtures; never use the developer's application database."""

import pytest_asyncio
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

from app.core.company import Company
from app.modules.purchase.models import MoldFactory, NcmTax, SupplierFactory


@pytest_asyncio.fixture
async def isolated_purchase_sessions():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:", poolclass=StaticPool)
    async with engine.begin() as connection:
        for table in (Company.__table__, SupplierFactory.__table__, MoldFactory.__table__, NcmTax.__table__):
            await connection.run_sync(table.create)
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    async with sessions() as session:
        for company_id in (1, 2):
            session.add(Company(id=company_id, slug=f"test-{company_id}", name=f"Test {company_id}", erp_server="test-only", erp_database="test-only", erp_user="test-only", erp_password="test-only", schema_name="public"))
        await session.commit()
    try:
        yield sessions
    finally:
        await engine.dispose()
