"""Tests for multi-tenant isolation of SupplierFactory and MoldFactory."""

import pytest
from sqlalchemy import select
from app.core.database import async_session_factory
from app.modules.purchase.models import SupplierFactory, MoldFactory


@pytest.mark.asyncio
async def test_factories_multitenant_isolation():
    async with async_session_factory() as session:
        company_1 = 1
        company_2 = 2

        # 1. Clean any test factories
        stmt = select(SupplierFactory).where(SupplierFactory.name.in_(["Test Factory C1", "Test Factory C2"]))
        for row in (await session.execute(stmt)).scalars().all():
            await session.delete(row)

        stmt_m = select(MoldFactory).where(MoldFactory.name.in_(["Test Mold C1", "Test Mold C2"]))
        for row in (await session.execute(stmt_m)).scalars().all():
            await session.delete(row)

        await session.commit()

        # 2. Create factory in Company 1
        factory_c1 = SupplierFactory(
            name="Test Factory C1",
            company_id=company_1,
            shipper_name="Shipper C1",
            port_of_loading="Ningbo",
        )
        session.add(factory_c1)

        # Create factory in Company 2
        factory_c2 = SupplierFactory(
            name="Test Factory C2",
            company_id=company_2,
            shipper_name="Shipper C2",
            port_of_loading="Shanghai",
        )
        session.add(factory_c2)

        # Create mold in Company 1
        mold_c1 = MoldFactory(
            name="Test Mold C1",
            company_id=company_1,
            seller_name="Seller C1",
        )
        session.add(mold_c1)

        # Create mold in Company 2
        mold_c2 = MoldFactory(
            name="Test Mold C2",
            company_id=company_2,
            seller_name="Seller C2",
        )
        session.add(mold_c2)

        await session.commit()
        await session.refresh(factory_c1)
        await session.refresh(factory_c2)
        await session.refresh(mold_c1)
        await session.refresh(mold_c2)

        # 3. Query Company 1 factories and molds
        res_c1_factories = (
            await session.execute(
                select(SupplierFactory).where(SupplierFactory.company_id == company_1)
            )
        ).scalars().all()
        c1_names = [f.name for f in res_c1_factories]
        assert "Test Factory C1" in c1_names
        assert "Test Factory C2" not in c1_names

        res_c1_molds = (
            await session.execute(
                select(MoldFactory).where(MoldFactory.company_id == company_1)
            )
        ).scalars().all()
        c1_mold_names = [m.name for m in res_c1_molds]
        assert "Test Mold C1" in c1_mold_names
        assert "Test Mold C2" not in c1_mold_names

        # 4. Query Company 2 factories and molds
        res_c2_factories = (
            await session.execute(
                select(SupplierFactory).where(SupplierFactory.company_id == company_2)
            )
        ).scalars().all()
        c2_names = [f.name for f in res_c2_factories]
        assert "Test Factory C2" in c2_names
        assert "Test Factory C1" not in c2_names

        res_c2_molds = (
            await session.execute(
                select(MoldFactory).where(MoldFactory.company_id == company_2)
            )
        ).scalars().all()
        c2_mold_names = [m.name for m in res_c2_molds]
        assert "Test Mold C2" in c2_mold_names
        assert "Test Mold C1" not in c2_mold_names

        # 5. Clean up
        await session.delete(factory_c1)
        await session.delete(factory_c2)
        await session.delete(mold_c1)
        await session.delete(mold_c2)
        await session.commit()
