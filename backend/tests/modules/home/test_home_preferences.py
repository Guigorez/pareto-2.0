"""Integration and unit tests for User Dashboard Preferences Endpoints.

Path: backend/tests/modules/home/test_home_preferences.py
"""

from types import SimpleNamespace
import pytest
from fastapi import HTTPException
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlmodel import SQLModel

from app.core.company import Company  # noqa: F401
from app.modules.home.models import UserDashboardPreference
from app.modules.home.router import (
    get_home_preferences,
    reset_home_preferences,
    update_home_preferences,
)
from app.modules.home.schemas import (
    UserDashboardPreferenceResponse,
    UserDashboardPreferenceUpdate,
    WidgetConfigItem,
)


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
async def test_session():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(Company.__table__.create)
        await conn.run_sync(UserDashboardPreference.__table__.create)

    sessions = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with sessions() as session:
        # Pre-seed test companies for foreign key integrity
        c1 = Company(
            id=1,
            slug="test-co-1",
            name="Test Company 1",
            erp_server="localhost",
            erp_database="erp_1",
            erp_user="sa",
            erp_password="pw",
            schema_name="public",
        )
        c100 = Company(
            id=100,
            slug="test-co-100",
            name="Test Company 100",
            erp_server="localhost",
            erp_database="erp_100",
            erp_user="sa",
            erp_password="pw",
            schema_name="public",
        )
        c200 = Company(
            id=200,
            slug="test-co-200",
            name="Test Company 200",
            erp_server="localhost",
            erp_database="erp_200",
            erp_user="sa",
            erp_password="pw",
            schema_name="public",
        )
        session.add_all([c1, c100, c200])
        await session.commit()
        yield session

    await engine.dispose()


@pytest.mark.anyio
async def test_get_preferences_returns_default_when_no_row(test_session: AsyncSession):
    req = SimpleNamespace(
        state=SimpleNamespace(
            user={"id": "user-test", "role": "finance"},
            company={"id": 1},
        )
    )
    res: UserDashboardPreferenceResponse = await get_home_preferences(req, test_session)
    assert res.preset == "finance"
    assert res.version == 1
    assert len(res.widgets) == 6
    assert res.widgets[1].id == "finance_dre"
    assert res.widgets[1].size == "full"


@pytest.mark.anyio
async def test_put_and_get_preferences_persistence(test_session: AsyncSession):
    req = SimpleNamespace(
        state=SimpleNamespace(
            user={"id": "user-custom", "role": "sales"},
            company={"id": 1},
        )
    )
    custom_widgets = [
        WidgetConfigItem(id="sales_mtd", visible=True, order=0, size="full"),
        WidgetConfigItem(id="my_day", visible=True, order=1, size="half"),
    ]
    payload = UserDashboardPreferenceUpdate(widgets=custom_widgets, preset="custom")

    # 1. Update preferences
    update_res = await update_home_preferences(payload, req, test_session)
    assert update_res.status == "ok"
    assert update_res.updated_at is not None

    # 2. Get preferences
    get_res: UserDashboardPreferenceResponse = await get_home_preferences(req, test_session)
    assert get_res.preset == "custom"
    assert len(get_res.widgets) == 2
    assert get_res.widgets[0].id == "sales_mtd"
    assert get_res.widgets[1].id == "my_day"


@pytest.mark.anyio
async def test_reset_preferences_restores_default(test_session: AsyncSession):
    req = SimpleNamespace(
        state=SimpleNamespace(
            user={"id": "user-reset", "role": "admin"},
            company={"id": 1},
        )
    )
    # Save custom first
    custom_widgets = [WidgetConfigItem(id="sales_mtd", visible=True, order=0, size="half")]
    await update_home_preferences(
        UserDashboardPreferenceUpdate(widgets=custom_widgets), req, test_session
    )

    # Reset
    reset_res: UserDashboardPreferenceResponse = await reset_home_preferences(req, test_session)
    assert reset_res.preset == "admin"
    assert len(reset_res.widgets) == 6
    assert reset_res.widgets[0].id == "my_day"

    # Verify that subsequent GET also returns default
    get_res: UserDashboardPreferenceResponse = await get_home_preferences(req, test_session)
    assert get_res.preset == "admin"
    assert len(get_res.widgets) == 6


@pytest.mark.anyio
async def test_multi_tenant_isolation(test_session: AsyncSession):
    # Same user ID in Company 100 vs Company 200
    user_id = "cross-tenant-user"
    req_company_1 = SimpleNamespace(
        state=SimpleNamespace(user={"id": user_id, "role": "user"}, company={"id": 100})
    )
    req_company_2 = SimpleNamespace(
        state=SimpleNamespace(user={"id": user_id, "role": "user"}, company={"id": 200})
    )

    # Save custom layout in Company 100
    widgets_c1 = [WidgetConfigItem(id="finance_dre", visible=True, order=0, size="full")]
    await update_home_preferences(
        UserDashboardPreferenceUpdate(widgets=widgets_c1), req_company_1, test_session
    )

    # Company 200 should still get default layout
    res_c2 = await get_home_preferences(req_company_2, test_session)
    assert res_c2.preset == "default"
    assert res_c2.widgets[0].id == "my_day"


@pytest.mark.anyio
async def test_missing_company_context_raises_400(test_session: AsyncSession):
    req_no_company = SimpleNamespace(
        state=SimpleNamespace(user={"id": "u1", "role": "admin"}, company=None)
    )
    with pytest.raises(HTTPException) as exc_info:
        await get_home_preferences(req_no_company, test_session)
    assert exc_info.value.status_code == 400


@pytest.mark.anyio
async def test_corrupted_layout_fallback(test_session: AsyncSession):
    req = SimpleNamespace(
        state=SimpleNamespace(user={"id": "corrupt-user", "role": "finance"}, company={"id": 1})
    )
    # Insert corrupted JSON manually
    pref = UserDashboardPreference(
        user_id="corrupt-user",
        company_id=1,
        dashboard_key="home",
        layout="{not valid json",
    )
    test_session.add(pref)
    await test_session.commit()

    # Query should safely fall back to role default preset
    res: UserDashboardPreferenceResponse = await get_home_preferences(req, test_session)
    assert res.preset == "finance"
    assert len(res.widgets) == 6


@pytest.mark.anyio
async def test_put_preferences_rejects_duplicate_widgets(test_session: AsyncSession):
    req = SimpleNamespace(
        state=SimpleNamespace(user={"id": "user-dup", "role": "admin"}, company={"id": 1})
    )
    # Testing that duplicate widget IDs are caught
    from pydantic import ValidationError
    with pytest.raises(ValidationError) as exc:
        UserDashboardPreferenceUpdate(
            widgets=[
                WidgetConfigItem(id="my_day", order=0),
                WidgetConfigItem(id="my_day", order=1),
            ]
        )
    assert "Duplicate widget id" in str(exc.value)


@pytest.mark.anyio
async def test_put_preferences_rejects_empty_widgets(test_session: AsyncSession):
    from pydantic import ValidationError
    with pytest.raises(ValidationError):
        UserDashboardPreferenceUpdate(widgets=[])

