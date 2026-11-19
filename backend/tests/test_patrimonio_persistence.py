"""Tests for shared per-company patrimonio state persistence endpoints."""

import asyncio
from types import SimpleNamespace

from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlmodel import SQLModel, select

from app.core.company import Company
from app.modules.audit.models import AuditEvent
from app.modules.finance.routers import patrimonio as patrimonio_router
from app.modules.finance.schemas import PatrimonioStateUpdate


def _make_request(company_id: int, user_id: str = "usr_1", user_name: str = "Matheus"):
    req = SimpleNamespace()
    req.state = SimpleNamespace(
        company={"id": company_id, "slug": f"comp-{company_id}", "name": f"Comp {company_id}"},
        user={"id": user_id, "name": user_name, "email": f"{user_name.lower()}@example.com"},
    )
    req.headers = {}
    req.client = SimpleNamespace(host="127.0.0.1")
    return req


def test_patrimonio_state_lifecycle_and_tenant_isolation(monkeypatch):
    async def _fake_require_cap(request, session, capability):
        return {"id": request.state.user["id"], "role": "admin"}

    monkeypatch.setattr(patrimonio_router, "require_finance_capability", _fake_require_cap)
    monkeypatch.setattr(patrimonio_router, "get_current_user", lambda req: req.state.user)

    async def _run():
        engine = create_async_engine("sqlite+aiosqlite:///:memory:")
        session_factory = async_sessionmaker(engine, expire_on_commit=False)

        async with engine.begin() as conn:
            await conn.run_sync(SQLModel.metadata.create_all)

        async with session_factory() as session:
            session.add(
                Company(
                    id=1,
                    name="AnimoShop",
                    slug="animoshop",
                    erp_server="unused",
                    erp_database="unused",
                    erp_user="unused",
                    erp_password="unused",
                    schema_name="public",
                )
            )
            session.add(
                Company(
                    id=2,
                    name="Novoon",
                    slug="novoon",
                    erp_server="unused",
                    erp_database="unused",
                    erp_user="unused",
                    erp_password="unused",
                    schema_name="public",
                )
            )
            await session.commit()

            req_novoon = _make_request(2, "usr_matheus", "Matheus")
            req_animo = _make_request(1, "usr_colleague", "Colega")

            # 1. Initially unconfigured
            initial = await patrimonio_router.get_patrimonio_state(req_novoon, session=session)
            assert initial.initialized is False
            assert initial.scope == "propria"
            assert initial.metric_overrides == {}

            # 2. Save overrides & bank accounts for company 2 (Novoon)
            saved = await patrimonio_router.upsert_patrimonio_state(
                req_novoon,
                PatrimonioStateUpdate(
                    scope="propria",
                    metric_overrides={"bankBalance": 124154.0, "inmetrosEmAndamento": 30006.52},
                    bank_accounts=[{"id": 1, "bankId": "santander", "bankName": "Santander", "balance": 124154.0}],
                    history=[{"at": "2026-11-19T15:00:00Z", "source": "indicadores", "changes": []}],
                ),
                session=session,
            )
            await session.commit()

            assert saved.initialized is True
            assert saved.updated_by_name == "Matheus"
            assert saved.metric_overrides["bankBalance"] == 124154.0
            assert saved.bank_accounts is not None and saved.bank_accounts[0]["balance"] == 124154.0

            # 3. Another user on Novoon gets the exact same persisted values
            other_user_read = await patrimonio_router.get_patrimonio_state(
                _make_request(2, "usr_other", "Outro"), session=session
            )
            assert other_user_read.initialized is True
            assert other_user_read.metric_overrides["inmetrosEmAndamento"] == 30006.52
            assert len(other_user_read.history) == 1

            # 4. Partial update (scope only) preserves existing overrides, accounts, and history
            partial = await patrimonio_router.upsert_patrimonio_state(
                req_novoon,
                PatrimonioStateUpdate(scope="consolidado"),
                session=session,
            )
            await session.commit()

            assert partial.scope == "consolidado"
            assert partial.metric_overrides["bankBalance"] == 124154.0
            assert partial.bank_accounts is not None and len(partial.bank_accounts) == 1
            assert len(partial.history) == 1

            # 5. Tenant isolation: company 1 (AnimoShop) remains uninitialized
            animo_read = await patrimonio_router.get_patrimonio_state(req_animo, session=session)
            assert animo_read.initialized is False

            # 6. Audit events created
            audits = (
                await session.execute(
                    select(AuditEvent).where(AuditEvent.company_id == 2).order_by(AuditEvent.id)
                )
            ).scalars().all()
            assert [a.action for a in audits] == [
                "finance.patrimonio_created",
                "finance.patrimonio_updated",
            ]

    asyncio.run(_run())
