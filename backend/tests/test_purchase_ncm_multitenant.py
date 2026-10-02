"""Tests for multi-tenant isolation of NCM tax rules."""

import pytest
from sqlalchemy import select
from app.core.database import async_session_factory
from app.modules.purchase import service
from app.modules.purchase.models import NcmTax
from app.modules.purchase.schemas import NcmTaxCreate, NcmTaxUpdate


@pytest.mark.asyncio
async def test_ncm_tenant_isolation():
    async with async_session_factory() as session:
        # Ensure two distinct companies (1 and 2)
        company_1 = 1
        company_2 = 2

        # Clean test NCM codes if lingering
        test_code_a = "99990001"
        test_code_b = "99990002"

        existing = await session.execute(
            select(NcmTax).where(NcmTax.ncm_code.in_([test_code_a, test_code_b]))
        )
        for row in existing.scalars().all():
            await session.delete(row)
        await session.commit()

        # 1. Create NCM in Company 1
        ncm_c1 = await service.create_ncm_tax(
            session,
            NcmTaxCreate(
                ncm_code=test_code_a,
                description="Company 1 Custom Item",
                ii_rate=0.10,
                ipi_rate=0.05,
                pis_rate=0.02,
                cofins_rate=0.08,
                icms_rate=0.18,
            ),
            company_id=company_1,
        )
        await session.commit()

        # Verify Company 1 sees it, but Company 2 does not
        c1_list = await service.get_all_ncms(session, company_id=company_1)
        c2_list = await service.get_all_ncms(session, company_id=company_2)

        assert any(n.ncm_code == test_code_a for n in c1_list)
        assert not any(n.ncm_code == test_code_a for n in c2_list)

        # 2. Company 2 can create the SAME NCM code with completely different tax rates
        ncm_c2 = await service.create_ncm_tax(
            session,
            NcmTaxCreate(
                ncm_code=test_code_a,
                description="Company 2 Different Rates",
                ii_rate=0.25,
                ipi_rate=0.15,
                pis_rate=0.03,
                cofins_rate=0.10,
                icms_rate=0.20,
            ),
            company_id=company_2,
        )
        await session.commit()

        # Check each company retrieves its own specific rates
        fetched_c1 = await service.get_ncm_tax_by_code(session, test_code_a, company_id=company_1)
        fetched_c2 = await service.get_ncm_tax_by_code(session, test_code_a, company_id=company_2)

        assert fetched_c1 is not None
        assert fetched_c2 is not None
        assert fetched_c1.ii_rate == 0.10
        assert fetched_c2.ii_rate == 0.25
        assert fetched_c1.description == "Company 1 Custom Item"
        assert fetched_c2.description == "Company 2 Different Rates"

        # 3. Update in Company 1 does not affect Company 2
        await service.update_ncm_tax(
            session,
            test_code_a,
            NcmTaxUpdate(ii_rate=0.12, description="Company 1 Updated"),
            company_id=company_1,
        )
        await session.commit()

        refetched_c1 = await service.get_ncm_tax_by_code(session, test_code_a, company_id=company_1)
        refetched_c2 = await service.get_ncm_tax_by_code(session, test_code_a, company_id=company_2)

        assert refetched_c1.ii_rate == 0.12
        assert refetched_c1.description == "Company 1 Updated"
        # Company 2 must remain unchanged!
        assert refetched_c2.ii_rate == 0.25
        assert refetched_c2.description == "Company 2 Different Rates"

        # 4. Deleting in Company 1 does NOT delete from Company 2
        deleted = await service.delete_ncm_tax(session, test_code_a, company_id=company_1)
        assert deleted is True
        await session.commit()

        after_delete_c1 = await service.get_ncm_tax_by_code(session, test_code_a, company_id=company_1)
        after_delete_c2 = await service.get_ncm_tax_by_code(session, test_code_a, company_id=company_2)

        assert after_delete_c1 is None
        assert after_delete_c2 is not None
        assert after_delete_c2.ncm_code == test_code_a

        # Cleanup Company 2 record
        await service.delete_ncm_tax(session, test_code_a, company_id=company_2)
        await session.commit()
