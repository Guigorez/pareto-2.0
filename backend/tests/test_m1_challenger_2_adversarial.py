"""Adversarial stress-test suite for Milestone 1 by Challenger 2.

Covers:
1. Schema Portability & SQLite/PostgreSQL Type Compatibility
2. Alembic Migration Upgrade/Downgrade Lifecycle & Offline SQL Generation
3. Repository Migration Test Suite Integrity (test_migrations.py regression)
4. Backward Compatibility of GET /api/v1/home/hub against legacy clients
5. Edge Cases & Boundary Stress in Preferences API
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
from datetime import date, datetime, timedelta
from pathlib import Path
from types import SimpleNamespace

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.company import Company
from app.modules.home.models import (
    UserDashboardPreference,
)
from app.modules.home.router import (
    get_home_hub,
    get_home_preferences,
    reset_home_preferences,
    update_home_preferences,
)
from app.modules.home.schemas import (
    HomeHubResponse,
    UserDashboardPreferenceUpdate,
)
from app.modules.notifications.models import Notification
from app.modules.purchase.models import ImportOperation, OperationNote
from app.modules.sales.models import Sale
from app.modules.tasks.models import Task


BACKEND_DIR = Path(__file__).resolve().parents[1]


# =============================================================================
# PART 1: SCHEMA PORTABILITY & DB CONSTRAINTS
# =============================================================================

class TestSchemaPortability:
    """Empirical verification of schema portability and type compatibility."""

    def test_user_dashboard_preference_unique_constraint(self):
        """Verify unique constraint on (user_id, company_id, dashboard_key)."""
        engine = create_engine("sqlite:///:memory:")
        Company.__table__.create(engine)
        UserDashboardPreference.__table__.create(engine)

        with engine.connect() as conn:
            conn.execute(
                text(
                    "INSERT INTO companies (id, slug, name, is_active, erp_driver, erp_server, erp_database, erp_user, erp_password, schema_name, created_at) "
                    "VALUES (1, 'co1', 'Company 1', 1, 'sqlite', 'localhost', 'erp1', 'sa', 'pw', 'public', '2026-09-17 12:00:00'), "
                    "(2, 'co2', 'Company 2', 1, 'sqlite', 'localhost', 'erp2', 'sa', 'pw', 'public', '2026-09-17 12:00:00')"
                )
            )
            # Insert valid row
            conn.execute(
                text(
                    "INSERT INTO user_dashboard_preferences "
                    "(user_id, company_id, dashboard_key, layout, version, created_at, updated_at) "
                    "VALUES ('user1', 1, 'home', '{}', 1, '2026-09-17 12:00:00', '2026-09-17 12:00:00')"
                )
            )
            conn.commit()

            # 1. Attempt duplicate insert with same (user_id, company_id, dashboard_key) -> MUST fail
            with pytest.raises(IntegrityError):
                conn.execute(
                    text(
                        "INSERT INTO user_dashboard_preferences "
                        "(user_id, company_id, dashboard_key, layout, version, created_at, updated_at) "
                        "VALUES ('user1', 1, 'home', '{\"widgets\": []}', 1, '2026-09-17 12:00:00', '2026-09-17 12:00:00')"
                    )
                )
                conn.commit()
            conn.rollback()

            # 2. Insert same user and company with different dashboard_key -> MUST succeed
            conn.execute(
                text(
                    "INSERT INTO user_dashboard_preferences "
                    "(user_id, company_id, dashboard_key, layout, version, created_at, updated_at) "
                    "VALUES ('user1', 1, 'sales', '{}', 1, '2026-09-17 12:00:00', '2026-09-17 12:00:00')"
                )
            )
            conn.commit()

            # 3. Insert same user and dashboard_key with different company_id -> MUST succeed
            conn.execute(
                text(
                    "INSERT INTO user_dashboard_preferences "
                    "(user_id, company_id, dashboard_key, layout, version, created_at, updated_at) "
                    "VALUES ('user1', 2, 'home', '{}', 1, '2026-09-17 12:00:00', '2026-09-17 12:00:00')"
                )
            )
            conn.commit()

            count = conn.execute(text("SELECT COUNT(*) FROM user_dashboard_preferences")).scalar()
            assert count == 3
        engine.dispose()

    def test_layout_text_field_handles_large_and_complex_payloads(self):
        """Verify that Text field supports arbitrarily large and nested JSON configurations."""
        large_layout = {
            "version": 1,
            "preset": "custom_enterprise",
            "widgets": [
                {
                    "id": f"widget_{i}",
                    "visible": i % 2 == 0,
                    "order": i,
                    "size": "half" if i % 2 == 0 else "full",
                    "settings": {
                        "filters": {"date_range": "30d", "category": f"cat_{i}"},
                        "metadata": {"nested_key": [j for j in range(50)]},
                    },
                }
                for i in range(100)
            ],
        }
        serialized = json.dumps(large_layout)
        pref = UserDashboardPreference(
            user_id="u-large",
            company_id=1,
            dashboard_key="home",
            layout=serialized,
        )
        parsed = pref.get_layout()
        assert parsed["version"] == 1
        assert len(parsed["widgets"]) == 100
        assert parsed["widgets"][99]["id"] == "widget_99"


# =============================================================================
# PART 2: ALEMBIC MIGRATION UPGRADE & DOWNGRADE LIFECYCLE
# =============================================================================

class TestAlembicLifecycle:
    """Stress-test migration upgrade, downgrade, idempotency, and offline mode."""

    def test_migration_upgrade_downgrade_cycle_on_isolated_db(self, tmp_path: Path):
        """Cycle the Home preference revisions against their minimal base schema."""
        db_file = tmp_path / "lifecycle_test.db"
        env = os.environ.copy()
        env["DATABASE_URL"] = f"sqlite+aiosqlite:///{db_file}"
        env["ENV"] = "test"
        env["SECRET_KEY"] = "test-secret"

        # Pre-seed base tables at previous head 20260909120000
        engine = create_engine(f"sqlite:///{db_file}")
        with engine.connect() as conn:
            conn.execute(text("CREATE TABLE alembic_version (version_num VARCHAR(32) NOT NULL)"))
            conn.execute(text("INSERT INTO alembic_version (version_num) VALUES ('20260909120000')"))
            conn.execute(text("CREATE TABLE companies (id INTEGER PRIMARY KEY, name VARCHAR(100))"))
            conn.execute(text("CREATE TABLE user (id VARCHAR(64) PRIMARY KEY, email VARCHAR(100))"))
            conn.commit()
        engine.dispose()

        # Run via isolated subprocess so settings.DATABASE_URL picks up sqlite URL
        script = f"""
import sys, sqlite3
from pathlib import Path
from alembic.config import Config
from alembic import command

backend_dir = Path('{BACKEND_DIR.as_posix()}')
cfg = Config(str(backend_dir / 'alembic.ini'))
cfg.set_main_option('script_location', str(backend_dir / 'alembic'))

# 1. Upgrade to intermediate revision: 20260917150000
command.upgrade(cfg, '20260917150000')
with sqlite3.connect('{db_file.as_posix()}') as conn:
    cols = [r[1] for r in conn.execute('PRAGMA table_info(user)').fetchall()]
    assert 'is_active' in cols

# 2. Upgrade to head: 20260917160000
command.upgrade(cfg, '20260917160000')
with sqlite3.connect('{db_file.as_posix()}') as conn:
    tables = {{r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()}}
    assert 'user_dashboard_preferences' in tables
    conn.execute(
        "INSERT INTO user_dashboard_preferences "
        "(id, user_id, company_id, dashboard_key, layout, version, created_at, updated_at) "
        "VALUES (1, 'u1', 1, 'home', '{{}}', 1, '2026-09-17 12:00:00', '2026-09-17 12:00:00')"
    )
    conn.commit()

# 3. Downgrade from 20260917160000 to 20260917150000
command.downgrade(cfg, '20260917150000')
with sqlite3.connect('{db_file.as_posix()}') as conn:
    tables = {{r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()}}
    assert 'user_dashboard_preferences' not in tables
    version = conn.execute("SELECT version_num FROM alembic_version").fetchone()[0]
    assert version == '20260917150000'

# 4. Downgrade from 20260917150000 to 20260909120000
command.downgrade(cfg, '20260909120000')
with sqlite3.connect('{db_file.as_posix()}') as conn:
    version = conn.execute("SELECT version_num FROM alembic_version").fetchone()[0]
    assert version == '20260909120000'

# 5. Re-upgrade back to the preference revision covered by this fixture
command.upgrade(cfg, '20260917160000')
with sqlite3.connect('{db_file.as_posix()}') as conn:
    tables = {{r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()}}
    assert 'user_dashboard_preferences' in tables
    version = conn.execute("SELECT version_num FROM alembic_version").fetchone()[0]
    assert version == '20260917160000'

print('SUCCESS')
"""
        res = subprocess.run(
            [sys.executable, "-c", script],
            cwd=BACKEND_DIR,
            env=env,
            capture_output=True,
            text=True,
            check=False,
        )
        assert res.returncode == 0, f"Lifecycle failed: {res.stderr}\n{res.stdout}"
        assert "SUCCESS" in res.stdout

    def test_offline_sql_generation_fails_due_to_sa_inspect(self):
        """EMPRICAL TEST of offline SQL bug: sa.inspect(bind) fails on MockConnection."""
        cfg = Config(str(BACKEND_DIR / "alembic.ini"))
        cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
        cfg.set_main_option("sqlalchemy.url", "postgresql://user:pass@localhost/db")

        # Running upgrade with sql=True triggers offline mode with MockConnection
        with pytest.raises(Exception) as exc_info:
            command.upgrade(cfg, "20260909120000:20260917160000", sql=True)
        assert "No inspection system is available for object of type" in str(exc_info.value) or \
               "MockConnection" in str(exc_info.value)


# =============================================================================
# PART 3: BACKWARD COMPATIBILITY OF /home/hub
# =============================================================================

@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
async def hub_test_db():
    """Create in-memory SQLite async DB for hub tests with full schema."""
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(Company.__table__.create)
        await conn.run_sync(Task.__table__.create)
        await conn.run_sync(Notification.__table__.create)
        await conn.run_sync(OperationNote.__table__.create)
        await conn.run_sync(ImportOperation.__table__.create)
        await conn.run_sync(Sale.__table__.create)
        await conn.run_sync(UserDashboardPreference.__table__.create)

    session_maker = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with session_maker() as session:
        # Pre-seed company 10 and company 20
        c10 = Company(
            id=10,
            slug="tenant-10",
            name="Tenant 10",
            erp_server="localhost",
            erp_database="erp_10",
            erp_user="sa",
            erp_password="pw",
            schema_name="public",
        )
        c20 = Company(
            id=20,
            slug="tenant-20",
            name="Tenant 20",
            erp_server="localhost",
            erp_database="erp_20",
            erp_user="sa",
            erp_password="pw",
            schema_name="public",
        )
        session.add_all([c10, c20])
        await session.commit()
        yield session

    await engine.dispose()


class TestHomeHubBackwardCompatibility:
    """Stress-test contract fidelity and edge cases for GET /api/v1/home/hub."""

    @pytest.mark.anyio
    async def test_empty_database_returns_exact_contract_defaults(self, hub_test_db: AsyncSession):
        """Verify contract defaults on completely empty tables."""
        req = SimpleNamespace(
            state=SimpleNamespace(
                user={"id": "u-clean", "role": "diretoria"},
                company={"id": 10},
            )
        )
        res = await get_home_hub(req, hub_test_db)
        validated = HomeHubResponse(**res)

        assert validated.my_day.pending_tasks == 0
        assert validated.my_day.next_task is None
        assert validated.my_day.unread_notifications == 0
        assert validated.my_day.recent_mentions == []
        assert validated.team.active_imports == 0
        assert validated.team.team_tasks_pending == 0
        assert validated.team.sales_today == 0
        assert validated.team.role_context == "diretoria"

    @pytest.mark.anyio
    async def test_rich_data_contract_types(self, hub_test_db: AsyncSession):
        """Verify strict types with real data populated."""
        # 1. User tasks: 1 completed, 2 in progress with due dates
        t1 = Task(
            company_id=10,
            owner_id="u-active",
            title="Task Urgent",
            status="in_progress",
            priority="urgent",
            due_date=date.today() + timedelta(days=1),
            visibility_scope="team",
        )
        t2 = Task(
            company_id=10,
            owner_id="u-active",
            title="Task Later",
            status="todo",
            priority="low",
            due_date=date.today() + timedelta(days=5),
            visibility_scope="general",
        )
        t3 = Task(
            company_id=10,
            owner_id="u-active",
            title="Task Done",
            status="done",
            priority="high",
            visibility_scope="team",
        )
        # 2. Team task (other user, team visibility)
        t_team = Task(
            company_id=10,
            owner_id="other-user",
            title="Team Task",
            status="todo",
            visibility_scope="team",
        )
        # 3. Notification unread
        notif = Notification(company_id=10, title="Notice", message="Alert", is_read=False, user_id="u-active")

        # 4. Import operation active
        op_active = ImportOperation(
            name="Operation 1",
            company_id=10,
            status="embarque_autorizado",
            supplier="Factory A",
        )
        op_closed = ImportOperation(
            name="Operation 2",
            company_id=10,
            status="concluida",
            supplier="Factory B",
        )

        # 5. Sales today
        s_today = Sale(
            company_id=10,
            erp_order_id=1001,
            issue_date=date.today(),
            total_value=2500.0,
            channel="Mercado Livre",
            status="APROVADO",
        )
        s_cancelled = Sale(
            company_id=10,
            erp_order_id=1002,
            issue_date=date.today(),
            total_value=500.0,
            channel="Mercado Livre",
            status="CANCELADO",
        )
        s_past = Sale(
            company_id=10,
            erp_order_id=1003,
            issue_date=date.today() - timedelta(days=1),
            total_value=1000.0,
            channel="Bling",
            status="APROVADO",
        )

        # 6. Operation note with mention
        note = OperationNote(
            operation_id=1,
            author_id="author-1",
            author_name="Carlos Silva",
            content="Por favor revisar @u-active",
            mentions='["u-active"]',
            created_at=datetime(2026, 9, 17, 10, 0, 0),
        )

        hub_test_db.add_all([
            t1, t2, t3, t_team, notif, op_active, op_closed,
            s_today, s_cancelled, s_past, note
        ])
        await hub_test_db.commit()

        req = SimpleNamespace(
            state=SimpleNamespace(
                user={"id": "u-active", "role": "finance"},
                company={"id": 10},
            )
        )
        res = await get_home_hub(req, hub_test_db)
        validated = HomeHubResponse(**res)

        # Assertions
        assert validated.my_day.pending_tasks == 2
        assert validated.my_day.next_task is not None
        assert validated.my_day.next_task.title == "Task Urgent"
        assert validated.my_day.next_task.priority == "urgent"
        assert validated.my_day.next_task.due_date == (date.today() + timedelta(days=1)).isoformat()
        assert validated.my_day.unread_notifications == 1

        assert len(validated.my_day.recent_mentions) == 1
        assert validated.my_day.recent_mentions[0].author == "Carlos Silva"
        assert validated.my_day.recent_mentions[0].created_at == "2026-09-17T10:00:00"

        # Team assertions: 2 active tasks for u-active + 1 for other-user = 3
        assert validated.team.team_tasks_pending == 3
        # Active imports: 1 (op_closed is excluded)
        assert validated.team.active_imports == 1
        # Sales today: 1 (s_cancelled and s_past excluded)
        assert validated.team.sales_today == 1
        assert validated.team.role_context == "finance"

    @pytest.mark.anyio
    async def test_company_extraction_unhandled_keyerror(self, hub_test_db: AsyncSession):
        """EMPRICAL TEST: Missing or empty company in request.state causes KeyError instead of HTTPException."""
        req = SimpleNamespace(
            state=SimpleNamespace(
                user={"id": "u1", "role": "admin"},
                company={},  # empty dict
            )
        )
        with pytest.raises(KeyError) as exc_info:
            await get_home_hub(req, hub_test_db)
        assert "'id'" in str(exc_info.value)

    @pytest.mark.anyio
    async def test_operation_note_mentions_substring_collision(self, hub_test_db: AsyncSession):
        """SECURITY TEST: user-1 must not receive mentions written for user-10."""
        operation = ImportOperation(
            name="Collision operation",
            company_id=10,
            status="embarque_autorizado",
            supplier="Factory A",
        )
        hub_test_db.add(operation)
        await hub_test_db.commit()
        await hub_test_db.refresh(operation)

        # Create note that mentions user-10, NOT user-1
        note = OperationNote(
            operation_id=operation.id,
            author_id="boss",
            author_name="Admin",
            content="Task for @user-10",
            mentions='["user-10"]',
            created_at=datetime(2026, 9, 17, 12, 0, 0),
        )
        hub_test_db.add(note)
        await hub_test_db.commit()

        # Query for user-1
        req = SimpleNamespace(
            state=SimpleNamespace(
                user={"id": "user-1", "role": "admin"},
                company={"id": 10},
            )
        )
        res = await get_home_hub(req, hub_test_db)
        # Quoted-id matching prevents '%user-1%' from colliding with '["user-10"]'.
        mentions = res["my_day"]["recent_mentions"]
        assert mentions == []

    @pytest.mark.anyio
    async def test_operation_note_cross_tenant_leak(self, hub_test_db: AsyncSession):
        """SECURITY TEST: notes from another company must not leak mentions across tenants."""
        operation = ImportOperation(
            name="Other tenant operation",
            company_id=20,
            status="embarque_autorizado",
            supplier="Factory B",
        )
        hub_test_db.add(operation)
        await hub_test_db.commit()
        await hub_test_db.refresh(operation)

        # Note from an operation owned by another company
        note = OperationNote(
            operation_id=operation.id,
            author_id="competitor",
            author_name="Secret Author",
            content="Confidential info for @shared-user",
            mentions='["shared-user"]',
            created_at=datetime(2026, 9, 17, 14, 0, 0),
        )
        hub_test_db.add(note)
        await hub_test_db.commit()

        req_tenant_10 = SimpleNamespace(
            state=SimpleNamespace(
                user={"id": "shared-user", "role": "user"},
                company={"id": 10},
            )
        )
        res = await get_home_hub(req_tenant_10, hub_test_db)
        # Mentions are scoped to the requesting company via ImportOperation.
        assert res["my_day"]["recent_mentions"] == []


# =============================================================================
# PART 4: PREFERENCES API RESILIENCE & EDGE CASES
# =============================================================================

class TestPreferencesApiEdgeCases:
    """Stress-test preference endpoints with invalid, malicious, or boundary inputs."""

    @pytest.mark.anyio
    async def test_put_preferences_with_extra_fields_ignored(self, hub_test_db: AsyncSession):
        """Verify that extra unknown fields sent by newer clients are safely ignored (extra='ignore')."""
        req = SimpleNamespace(
            state=SimpleNamespace(user={"id": "u-compat", "role": "admin"}, company={"id": 10})
        )
        payload = UserDashboardPreferenceUpdate.model_validate({
            "widgets": [
                {"id": "my_day", "visible": True, "order": 0, "size": "full", "unknown_field": "foo"}
            ],
            "preset": "custom",
            "future_field": {"bar": 123},
        })
        res = await update_home_preferences(payload, req, hub_test_db)
        assert res.status == "ok"

    @pytest.mark.anyio
    async def test_get_preferences_case_insensitive_and_synonym_roles(self, hub_test_db: AsyncSession):
        """Verify role resolution handles variations: 'Financeiro', 'FINANCE', 'GERENTE', 'vendas'."""
        roles_to_expected = {
            "Financeiro": "finance",
            "FINANCE": "finance",
            "gerente": "executive",
            "DIRETORIA": "executive",
            "Vendas": "sales",
            "compras": "purchases",
            "Logistica": "operations",
            "super_admin": "default",
        }
        for role_input, expected_preset in roles_to_expected.items():
            req = SimpleNamespace(
                state=SimpleNamespace(user={"id": f"u-{role_input}", "role": role_input}, company={"id": 10})
            )
            res = await get_home_preferences(req, hub_test_db)
            assert res.preset == expected_preset, f"Failed for role input '{role_input}'"

    @pytest.mark.anyio
    async def test_reset_when_no_existing_record_succeeds_idempotently(self, hub_test_db: AsyncSession):
        """Calling reset when no record exists should return default layout without errors."""
        req = SimpleNamespace(
            state=SimpleNamespace(user={"id": "u-never-saved", "role": "vendas"}, company={"id": 10})
        )
        res = await reset_home_preferences(req, hub_test_db)
        assert res.preset == "sales"
        assert len(res.widgets) == 6
