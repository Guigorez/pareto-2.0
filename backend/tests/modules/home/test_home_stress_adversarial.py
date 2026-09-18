"""Adversarial and stress tests for Home Cockpit and User Dashboard Preferences.

Target: backend/app/modules/home/
Testing:
1. Concurrency & race conditions on PUT /preferences and POST /preferences/reset.
2. Unique constraint violation scenarios on (user_id, company_id, dashboard_key).
3. Malformed payloads, SQL injection tokens, extreme JSON payloads, unicode keys.
4. Missing headers, missing company context, missing auth state.
"""

from __future__ import annotations

import asyncio
import json
from types import SimpleNamespace
from typing import Any, Dict, List

import pytest
from fastapi import HTTPException
from pydantic import ValidationError
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlmodel import SQLModel, select

from app.core.time import utcnow
from app.core.company import Company
from app.modules.home.models import UserDashboardPreference, get_default_layout_for_role
from app.modules.home.router import (
    _extract_auth_context,
    get_home_preferences,
    reset_home_preferences,
    update_home_preferences,
)
from app.modules.home.schemas import (
    PreferenceUpdateResponse,
    UserDashboardPreferenceResponse,
    UserDashboardPreferenceUpdate,
    WidgetConfigItem,
)


@pytest.fixture
def anyio_backend():
    return "asyncio"


import os
import tempfile
import uuid

@pytest.fixture
async def concurrency_session_factory():
    db_path = os.path.join(tempfile.gettempdir(), f"test_concurrency_{uuid.uuid4().hex}.db")
    engine = create_async_engine(f"sqlite+aiosqlite:///{db_path}", echo=False)
    async with engine.begin() as conn:
        await conn.run_sync(Company.__table__.create)
        await conn.run_sync(UserDashboardPreference.__table__.create)

    session_maker = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with session_maker() as session:
        c1 = Company(
            id=1,
            slug="co-1",
            name="Company 1",
            erp_server="localhost",
            erp_database="erp_1",
            erp_user="sa",
            erp_password="pw",
            schema_name="public",
        )
        session.add(c1)
        await session.commit()

    yield session_maker

    await engine.dispose()
    if os.path.exists(db_path):
        try:
            os.remove(db_path)
        except OSError:
            pass


@pytest.fixture
async def db_engine():
    db_path = os.path.join(tempfile.gettempdir(), f"test_home_{uuid.uuid4().hex}.db")
    engine = create_async_engine(f"sqlite+aiosqlite:///{db_path}", echo=False)
    async with engine.begin() as conn:
        await conn.run_sync(Company.__table__.create)
        await conn.run_sync(UserDashboardPreference.__table__.create)

    session_maker = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with session_maker() as session:
        c1 = Company(
            id=1,
            slug="co-1",
            name="Company 1",
            erp_server="localhost",
            erp_database="erp_1",
            erp_user="sa",
            erp_password="pw",
            schema_name="public",
        )
        c2 = Company(
            id=2,
            slug="co-2",
            name="Company 2",
            erp_server="localhost",
            erp_database="erp_2",
            erp_user="sa",
            erp_password="pw",
            schema_name="public",
        )
        session.add_all([c1, c2])
        await session.commit()

    yield engine

    await engine.dispose()
    if os.path.exists(db_path):
        try:
            os.remove(db_path)
        except OSError:
            pass


@pytest.fixture
def session_factory(db_engine):
    return async_sessionmaker(db_engine, class_=AsyncSession, expire_on_commit=False)


# ============================================================================
# 1. CONCURRENCY & RACE CONDITIONS
# ============================================================================

@pytest.mark.anyio
async def test_concurrent_put_preferences_race_condition(concurrency_session_factory):
    """Regression test: Concurrent initial PUT /preferences must atomically converge without HTTP 500."""
    user_id = "toctou-race-user"
    company_id = 1

    req_1 = SimpleNamespace(
        state=SimpleNamespace(
            user={"id": user_id, "role": "admin"},
            company={"id": company_id},
        )
    )
    req_2 = SimpleNamespace(
        state=SimpleNamespace(
            user={"id": user_id, "role": "admin"},
            company={"id": company_id},
        )
    )
    payload_1 = UserDashboardPreferenceUpdate(
        widgets=[WidgetConfigItem(id="my_day", visible=True, order=0)],
        preset="client-tab-1",
    )
    payload_2 = UserDashboardPreferenceUpdate(
        widgets=[WidgetConfigItem(id="sales_mtd", visible=True, order=0)],
        preset="client-tab-2",
    )

    async def run_worker(payload, req):
        async with concurrency_session_factory() as session:
            return await update_home_preferences(payload, req, session)

    res_1, res_2 = await asyncio.gather(
        run_worker(payload_1, req_1),
        run_worker(payload_2, req_2),
    )

    assert res_1.status == "ok"
    assert res_2.status == "ok"

    # Verify that exactly one row remains in the database, and layout is valid JSON
    async with concurrency_session_factory() as session:
        stmt = select(UserDashboardPreference).where(
            UserDashboardPreference.user_id == user_id,
            UserDashboardPreference.company_id == company_id,
            UserDashboardPreference.dashboard_key == "home",
        )
        rows = (await session.execute(stmt)).scalars().all()
        assert len(rows) == 1
        layout = json.loads(rows[0].layout)
        assert "widgets" in layout
        assert len(layout["widgets"]) >= 1


@pytest.mark.anyio
async def test_concurrent_put_on_existing_row(session_factory):
    """Stress test: N concurrent PUT requests when row already exists.

    Tests if concurrent updates on an existing row cause database locking issues
    or data corruption in the JSON layout string.
    """
    user_id = "concurrent-user-existing"
    company_id = 1

    # First seed existing preference
    async with session_factory() as session:
        req = SimpleNamespace(
            state=SimpleNamespace(
                user={"id": user_id, "role": "admin"},
                company={"id": company_id},
            )
        )
        await update_home_preferences(
            UserDashboardPreferenceUpdate(
                widgets=[WidgetConfigItem(id="my_day", visible=True, order=0)]
            ),
            req,
            session,
        )

    concurrency_count = 15

    async def worker(worker_id: int):
        req = SimpleNamespace(
            state=SimpleNamespace(
                user={"id": user_id, "role": "admin"},
                company={"id": company_id},
            )
        )
        payload = UserDashboardPreferenceUpdate(
            widgets=[
                WidgetConfigItem(id="my_day", visible=True, order=worker_id % 5),
                WidgetConfigItem(id="finance_dre", visible=(worker_id % 2 == 0), order=(worker_id + 1) % 5),
            ],
            preset=f"run-{worker_id}",
        )
        async with session_factory() as session:
            try:
                res = await update_home_preferences(payload, req, session)
                return {"status": "success", "worker_id": worker_id}
            except Exception as exc:
                return {"status": "error", "worker_id": worker_id, "error": str(exc)}

    tasks = [worker(i) for i in range(concurrency_count)]
    results = await asyncio.gather(*tasks)

    successes = [r for r in results if r["status"] == "success"]
    print(f"\n[Concurrency Existing PUT Results] Success: {len(successes)} / {concurrency_count}")

    # Verify final state is valid JSON and exactly one row
    async with session_factory() as session:
        stmt = select(UserDashboardPreference).where(
            UserDashboardPreference.user_id == user_id,
            UserDashboardPreference.company_id == company_id,
            UserDashboardPreference.dashboard_key == "home",
        )
        rows = (await session.execute(stmt)).scalars().all()
        assert len(rows) == 1
        pref = rows[0]
        layout = json.loads(pref.layout)
        assert "widgets" in layout
        assert len(layout["widgets"]) == 2


@pytest.mark.anyio
async def test_concurrent_put_and_reset(session_factory):
    """Stress test: Interleaved concurrent PUT and POST /reset calls.

    Verifies system stability when reset and update collide on the same row.
    """
    user_id = "interleaved-user"
    company_id = 1

    # Pre-seed
    async with session_factory() as session:
        req = SimpleNamespace(
            state=SimpleNamespace(user={"id": user_id, "role": "admin"}, company={"id": company_id})
        )
        await update_home_preferences(
            UserDashboardPreferenceUpdate(
                widgets=[WidgetConfigItem(id="my_day", visible=True, order=0)]
            ),
            req,
            session,
        )

    req = SimpleNamespace(
        state=SimpleNamespace(user={"id": user_id, "role": "admin"}, company={"id": company_id})
    )

    async def do_put(i: int):
        async with session_factory() as session:
            payload = UserDashboardPreferenceUpdate(
                widgets=[WidgetConfigItem(id="sales_mtd", visible=True, order=i)]
            )
            return await update_home_preferences(payload, req, session)

    async def do_reset(i: int):
        async with session_factory() as session:
            return await reset_home_preferences(req, session)

    tasks = []
    for i in range(10):
        tasks.append(do_put(i))
        tasks.append(do_reset(i))

    results = await asyncio.gather(*tasks, return_exceptions=True)
    exceptions = [r for r in results if isinstance(r, Exception)]
    assert len(exceptions) == 0, f"Encountered unexpected exceptions during concurrent PUT/reset: {exceptions}"

    # Database must remain in a consistent state: either 0 or 1 row, never corrupted
    async with session_factory() as session:
        stmt = select(UserDashboardPreference).where(
            UserDashboardPreference.user_id == user_id,
            UserDashboardPreference.company_id == company_id,
            UserDashboardPreference.dashboard_key == "home",
        )
        rows = (await session.execute(stmt)).scalars().all()
        assert len(rows) in (0, 1)


# ============================================================================
# 2. UNIQUE CONSTRAINT VIOLATION SCENARIOS
# ============================================================================

@pytest.mark.anyio
async def test_database_unique_constraint_enforcement(session_factory):
    """Verify that the database layer strictly enforces uq_user_company_dashboard."""
    async with session_factory() as session:
        p1 = UserDashboardPreference(
            user_id="strict-unique-user",
            company_id=1,
            dashboard_key="home",
            layout="{}",
        )
        session.add(p1)
        await session.commit()

    async with session_factory() as session:
        p2 = UserDashboardPreference(
            user_id="strict-unique-user",
            company_id=1,
            dashboard_key="home",
            layout="{}",
        )
        session.add(p2)
        with pytest.raises(IntegrityError):
            await session.commit()


@pytest.mark.anyio
async def test_different_dashboard_keys_do_not_conflict(session_factory):
    """Verify that the same user in the same company can hold preferences for different dashboards."""
    async with session_factory() as session:
        p_home = UserDashboardPreference(
            user_id="multi-dash-user",
            company_id=1,
            dashboard_key="home",
            layout='{"dashboard": "home"}',
        )
        p_crm = UserDashboardPreference(
            user_id="multi-dash-user",
            company_id=1,
            dashboard_key="crm",
            layout='{"dashboard": "crm"}',
        )
        p_finance = UserDashboardPreference(
            user_id="multi-dash-user",
            company_id=1,
            dashboard_key="finance_cockpit",
            layout='{"dashboard": "finance"}',
        )
        session.add_all([p_home, p_crm, p_finance])
        await session.commit()

    async with session_factory() as session:
        stmt = select(UserDashboardPreference).where(
            UserDashboardPreference.user_id == "multi-dash-user",
            UserDashboardPreference.company_id == 1,
        )
        rows = (await session.execute(stmt)).scalars().all()
        assert len(rows) == 3
        keys = {r.dashboard_key for r in rows}
        assert keys == {"home", "crm", "finance_cockpit"}


# ============================================================================
# 3. MALFORMED PAYLOADS, SQL INJECTION, EXTREME JSON, UNICODE
# ============================================================================

@pytest.mark.anyio
async def test_sql_injection_tokens_in_widget_id_and_preset(session_factory):
    """Adversarial: Test that SQL injection payloads are neutralized and safely parameterized."""
    sql_injection_payloads = [
        "'; DROP TABLE user_dashboard_preferences; --",
        "' OR '1'='1' --",
        "admin'--",
        "1; SELECT pg_sleep(5); --",
        "' UNION SELECT * FROM companies; --",
    ]

    for idx, sqli in enumerate(sql_injection_payloads):
        user_id = f"sqli-user-{idx}"
        req = SimpleNamespace(
            state=SimpleNamespace(
                user={"id": user_id, "role": "user"},
                company={"id": 1},
            )
        )
        # We test if the injection payload causes syntax errors or table drop
        custom_widgets = [
            WidgetConfigItem(
                id=f"w_{idx}_{sqli[:40]}",
                visible=True,
                order=0,
                settings={"query": sqli},
            )
        ]
        payload = UserDashboardPreferenceUpdate(
            widgets=custom_widgets,
            preset=sqli[:50],
        )

        async with session_factory() as session:
            res = await update_home_preferences(payload, req, session)
            assert res.status == "ok"

            # Retrieve and verify table and data are intact
            get_res = await get_home_preferences(req, session)
            assert get_res.widgets[0].id == f"w_{idx}_{sqli[:40]}"
            assert get_res.preset == sqli[:50]

    # Verify table was NOT dropped
    async with session_factory() as session:
        stmt = select(UserDashboardPreference)
        all_rows = (await session.execute(stmt)).scalars().all()
        assert len(all_rows) >= len(sql_injection_payloads)


@pytest.mark.anyio
async def test_unicode_and_special_characters(session_factory):
    """Adversarial: Emojis, RTL characters, accented characters, null bytes, symbols."""
    user_id = "unicode-user"
    req = SimpleNamespace(
        state=SimpleNamespace(
            user={"id": user_id, "role": "user"},
            company={"id": 1},
        )
    )

    unicode_widgets = [
        WidgetConfigItem(id="📊_vendas_2026_🚀", visible=True, order=0, size="full"),
        WidgetConfigItem(id="مرحبا_بالعالم", visible=True, order=1, size="half"),
        WidgetConfigItem(id="Владивосток_123", visible=False, order=2, size="half"),
        WidgetConfigItem(id="ñ_ç_ã_é_ü", visible=True, order=3, size="full"),
    ]

    payload = UserDashboardPreferenceUpdate(
        widgets=unicode_widgets,
        preset="🎨_custom_preset_中文",
    )

    async with session_factory() as session:
        update_res = await update_home_preferences(payload, req, session)
        assert update_res.status == "ok"

        get_res = await get_home_preferences(req, session)
        assert get_res.preset == "🎨_custom_preset_中文"
        assert len(get_res.widgets) == 4
        assert get_res.widgets[0].id == "📊_vendas_2026_🚀"
        assert get_res.widgets[1].id == "مرحبا_بالعالم"
        assert get_res.widgets[2].id == "Владивосток_123"
        assert get_res.widgets[3].id == "ñ_ç_ã_é_ü"


@pytest.mark.anyio
async def test_extreme_json_payloads_and_deep_nesting(session_factory):
    """Adversarial: Extremely large widget count and deeply nested settings."""
    user_id = "extreme-json-user"
    req = SimpleNamespace(
        state=SimpleNamespace(
            user={"id": user_id, "role": "user"},
            company={"id": 1},
        )
    )

    # 1. Boundary list of widgets (50 widgets)
    large_widgets = [
        WidgetConfigItem(
            id=f"widget_{i}",
            visible=(i % 2 == 0),
            order=i,
            size="half",
            settings={"index": i, "meta": "x" * 50},
        )
        for i in range(50)
    ]
    payload = UserDashboardPreferenceUpdate(widgets=large_widgets, preset="large_test")

    async with session_factory() as session:
        res = await update_home_preferences(payload, req, session)
        assert res.status == "ok"

        get_res = await get_home_preferences(req, session)
        assert len(get_res.widgets) == 50
        assert get_res.widgets[49].id == "widget_49"

    # 2. Deeply nested settings object (15 levels deep)
    nested = {"val": "bottom"}
    for i in range(15):
        nested = {f"level_{i}": nested}

    deep_widgets = [
        WidgetConfigItem(
            id="deep_widget",
            visible=True,
            order=0,
            settings=nested,
        )
    ]
    deep_payload = UserDashboardPreferenceUpdate(widgets=deep_widgets)

    async with session_factory() as session:
        res = await update_home_preferences(deep_payload, req, session)
        assert res.status == "ok"

        get_res = await get_home_preferences(req, session)
        retrieved_settings = get_res.widgets[0].settings
        curr = retrieved_settings
        for i in reversed(range(15)):
            assert f"level_{i}" in curr
            curr = curr[f"level_{i}"]
        assert curr["val"] == "bottom"


@pytest.mark.anyio
async def test_malformed_input_rejections(session_factory):
    """Adversarial: Schema boundary testing for rejection of malformed payloads."""

    # 1. Negative order value
    with pytest.raises(ValidationError) as exc:
        WidgetConfigItem(id="my_day", order=-1)
    assert "greater than or equal to 0" in str(exc.value)

    # 2. Empty string widget ID
    with pytest.raises(ValidationError) as exc:
        WidgetConfigItem(id="", order=0)
    assert "at least 1 character" in str(exc.value)

    # 3. Widget ID exceeding 64 chars
    with pytest.raises(ValidationError) as exc:
        WidgetConfigItem(id="a" * 65, order=0)
    assert "at most 64 characters" in str(exc.value)

    # 4. Duplicate widget IDs in list
    with pytest.raises(ValidationError) as exc:
        UserDashboardPreferenceUpdate(
            widgets=[
                WidgetConfigItem(id="my_day", order=0),
                WidgetConfigItem(id="my_day", order=1),
            ]
        )
    assert "Duplicate widget id" in str(exc.value)

    # 5. Empty widgets list
    with pytest.raises(ValidationError) as exc:
        UserDashboardPreferenceUpdate(widgets=[])
    assert "at least 1 item" in str(exc.value)

    # 6. Version < 1
    with pytest.raises(ValidationError) as exc:
        UserDashboardPreferenceUpdate(
            widgets=[WidgetConfigItem(id="my_day", order=0)],
            version=0,
        )
    assert "greater than or equal to 1" in str(exc.value)

    # 7. Widgets list exceeding 50 items raises ValidationError
    with pytest.raises(ValidationError) as exc:
        UserDashboardPreferenceUpdate(
            widgets=[WidgetConfigItem(id=f"w_{i}", order=i) for i in range(51)]
        )
    assert "at most 50 items" in str(exc.value)



# ============================================================================
# 4. MISSING HEADERS & AUTH STATE CORNER CASES
# ============================================================================

@pytest.mark.anyio
async def test_auth_extraction_edge_cases():
    """Adversarial: Stress test _extract_auth_context against missing/corrupt request states."""

    # 1. None company raises 400
    req_no_company = SimpleNamespace(
        state=SimpleNamespace(user={"id": "u1"}, company=None)
    )
    with pytest.raises(HTTPException) as exc:
        _extract_auth_context(req_no_company)
    assert exc.value.status_code == 400
    assert "Contexto de empresa" in exc.value.detail

    # 2. Company dict with missing id raises 400
    req_bad_company_dict = SimpleNamespace(
        state=SimpleNamespace(user={"id": "u1"}, company={"slug": "no-id"})
    )
    with pytest.raises(HTTPException) as exc:
        _extract_auth_context(req_bad_company_dict)
    assert exc.value.status_code == 400

    # 3. Company object without id raises 400
    req_bad_company_obj = SimpleNamespace(
        state=SimpleNamespace(user={"id": "u1"}, company=SimpleNamespace(slug="co"))
    )
    with pytest.raises(HTTPException) as exc:
        _extract_auth_context(req_bad_company_obj)
    assert exc.value.status_code == 400

    # 4. Company with id as string integer string evaluates cleanly
    req_str_company = SimpleNamespace(
        state=SimpleNamespace(user={"id": "u1"}, company={"id": "42"})
    )
    uid, role, is_super, cid = _extract_auth_context(req_str_company)
    assert cid == 42

    # 5. Missing user state raises 401 Unauthorized
    req_no_user = SimpleNamespace(
        state=SimpleNamespace(user=None, company={"id": 10})
    )
    with pytest.raises(HTTPException) as exc_5:
        _extract_auth_context(req_no_user)
    assert exc_5.value.status_code == 401
    assert "não autenticado" in exc_5.value.detail.lower()

    # 6. User state without id raises 401 Unauthorized
    req_empty_user = SimpleNamespace(
        state=SimpleNamespace(user={"name": "No Id User"}, company={"id": 10})
    )
    with pytest.raises(HTTPException) as exc_6:
        _extract_auth_context(req_empty_user)
    assert exc_6.value.status_code == 401
    assert "não autenticado" in exc_6.value.detail.lower()

