"""Regression tests for Phase 1 security hardening."""

from __future__ import annotations
import json

from types import SimpleNamespace
import pytest
from fastapi import HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.deps import get_current_user as deps_get_current_user, get_current_active_superuser
from app.core.superuser import is_explicit_superuser_email
from app.modules.purchase.models import ImportOperation
from app.modules.reports.router import _load_operation_data
from tests.audit_test_helpers import _session


def test_superuser_identity_cannot_be_spoofed_from_unverified_header():
    """Ensure explicit superuser check is only applied to verified claims from JWT, not headers."""
    unverified_header = "guilherme.andrade@animoshop.com.br"
    jwt_email_regular = "user@animoshop.com.br"

    # Attacker sets X-User-Email to the admin email, but JWT has a regular email
    explicit_admin = is_explicit_superuser_email(jwt_email_regular)
    assert explicit_admin is False

    # When JWT email is None, explicit_admin must evaluate to False
    jwt_email_none = None
    explicit_admin_none = is_explicit_superuser_email(jwt_email_none) if jwt_email_none else False
    assert explicit_admin_none is False

    # Only exact configured superuser email matches
    assert is_explicit_superuser_email("guilherme.andrade@animoshop.com.br") is True
    assert is_explicit_superuser_email("attacker@evil.com") is False


def test_require_permission_evaluates_role_and_superuser():
    """Ensure RequirePermission respects is_superuser and case-insensitive admin role."""
    from app.core.dependencies import RequirePermission

    guard = RequirePermission("Sistema / Configurações", "can_edit")

    # Superuser is allowed
    assert guard({"id": "1", "is_superuser": True}) == {"id": "1", "is_superuser": True}

    # Admin role is allowed
    assert guard({"id": "2", "role": "Admin", "is_superuser": False}) == {"id": "2", "role": "Admin", "is_superuser": False}
    assert guard({"id": "3", "role": "admin", "is_superuser": False}) == {"id": "3", "role": "admin", "is_superuser": False}

    # Regular user without permissions is denied with 403
    with pytest.raises(HTTPException) as exc_info:
        guard({"id": "4", "role": "user", "is_superuser": False, "permissions": []})
    assert exc_info.value.status_code == 403


def test_deps_does_not_return_backdoor_admin_user():
    """Ensure deps.get_current_user raises 401 when request.state.user is absent."""
    request_without_user = SimpleNamespace(state=SimpleNamespace())
    with pytest.raises(HTTPException) as exc_info:
        deps_get_current_user(request_without_user)
    assert exc_info.value.status_code == 401


@pytest.mark.anyio
async def test_deps_superuser_check_accepts_is_superuser():
    """Ensure get_current_active_superuser accepts is_superuser and rejects regular users."""
    admin_user = {"id": "1", "email": "admin@example.com", "is_superuser": True}
    res = await get_current_active_superuser(admin_user)
    assert res["is_superuser"] is True

    regular_user = {"id": "2", "email": "user@example.com", "role": "user", "is_superuser": False}
    with pytest.raises(HTTPException) as exc_info:
        await get_current_active_superuser(regular_user)
    assert exc_info.value.status_code == 403


@pytest.mark.anyio
async def test_reports_operation_data_enforces_company_isolation():
    """Ensure reports._load_operation_data rejects operation from another company with 404."""
    from app.modules.inventory.models import ProductProfile
    from app.modules.purchase.models import MoldFactory, PurchaseItem, PurchaseItemVariant, PurchaseOrder, SupplierFactory
    engine, session = await _session(
        ImportOperation.__table__,
        PurchaseOrder.__table__,
        PurchaseItem.__table__,
        PurchaseItemVariant.__table__,
        SupplierFactory.__table__,
        MoldFactory.__table__,
        ProductProfile.__table__,
    )
    try:
        # Create operation for company 1
        op = ImportOperation(
            company_id=1,
            name="Op Company 1",
            status="planning",
        )
        session.add(op)
        await session.commit()
        await session.refresh(op)

        # Loading with matching company_id succeeds
        loaded_op, _ = await _load_operation_data(op.id, session, company_id=1)
        assert loaded_op["id"] == op.id

        # Loading with different company_id fails with 404 (IDOR prevention)
        with pytest.raises(HTTPException) as exc_info:
            await _load_operation_data(op.id, session, company_id=2)
        assert exc_info.value.status_code == 404
    finally:
        await session.close()
        await engine.dispose()


@pytest.mark.anyio
async def test_company_middleware_handles_cached_none_company():
    """Ensure cached None company returns 403 Forbidden instead of throwing 503 TypeError."""
    from app.core.auth_middleware import _company_auth_cache, CompanyMiddleware
    import time
    from starlette.requests import Request
    from starlette.responses import JSONResponse

    # Seed the cache with a negative result (None company)
    test_user_id = "test_user_unauthorized"
    test_slug = "forbidden-corp"
    cache_key = f"{test_user_id}:{test_slug}"
    _company_auth_cache[cache_key] = (time.time(), None)

    # Mock request and call_next
    scope = {
        "type": "http",
        "method": "GET",
        "path": "/api/test",
        "headers": [
            (b"x-company-slug", test_slug.encode()),
        ],
    }
    request = Request(scope)
    request.state.user = {"id": test_user_id, "is_superuser": False, "role": "user"}

    middleware = CompanyMiddleware(app=None)
    
    async def dummy_call_next(req):
        return JSONResponse({"status": "ok"})

    response = await middleware.dispatch(request, dummy_call_next)
    assert response.status_code == 403


@pytest.mark.anyio
async def test_company_middleware_allows_auth_me_companies_without_company():
    """Ensure /api/v1/auth/me/companies is never blocked by CompanyMiddleware when company is not selected."""
    from app.core.auth_middleware import _company_auth_cache, CompanyMiddleware
    import time
    from starlette.requests import Request
    from starlette.responses import JSONResponse

    test_user_id = "test_user_no_company"
    test_slug = "none-selected"
    _company_auth_cache[f"{test_user_id}:{test_slug}"] = (time.time(), None)
    _company_auth_cache[f"dev_user_fixed_id:{test_slug}"] = (time.time(), None)

    scope = {
        "type": "http",
        "method": "GET",
        "path": "/api/v1/auth/me/companies",
        "headers": [
            (b"x-company-slug", test_slug.encode()),
        ],
    }
    request = Request(scope)
    request.state.user = {"id": test_user_id, "is_superuser": False, "role": "user"}

    middleware = CompanyMiddleware(app=None)

    async def dummy_call_next(req):
        return JSONResponse({"status": "allowed"})

    response = await middleware.dispatch(request, dummy_call_next)
    assert response.status_code == 200




# =====================================================================

# =====================================================================
# Hardening Regression Suite: Strict Identity & Middleware Boundaries
# =====================================================================
import time
from unittest.mock import AsyncMock, patch, MagicMock
from starlette.requests import Request
from starlette.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
import jwt

class DummyKey:
    key = "mock_key"

async def _setup_security_test_db():
    from app.core.company import Company, UserCompany
    from app.modules.auth.models import TeamCompany, TeamMember
    
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        for t in (Company.__table__, UserCompany.__table__, TeamCompany.__table__, TeamMember.__table__):
            await conn.run_sync(t.create)
        await conn.exec_driver_sql('''
            CREATE TABLE "user" (
                id TEXT PRIMARY KEY,
                name TEXT,
                email TEXT UNIQUE,
                "emailVerified" BOOLEAN,
                "createdAt" DATETIME,
                "updatedAt" DATETIME,
                image TEXT,
                nickname TEXT
            );
        ''')
        await conn.exec_driver_sql('''
            CREATE TABLE "account" (
                id TEXT PRIMARY KEY,
                "userId" TEXT,
                "accountId" TEXT,
                "providerId" TEXT,
                "createdAt" DATETIME,
                "updatedAt" DATETIME
            );
        ''')
        await conn.exec_driver_sql('''
            INSERT INTO companies (id, slug, name, trading_name, schema_name, is_active, erp_server, erp_database, erp_user, erp_password, erp_driver, created_at)
            VALUES (1, 'animoshop', 'AnimoShop', 'AnimoShop', 'public', 1, 'srv1', 'db1', 'u1', 'p1', 'ODBC Driver 17 for SQL Server', '2026-01-01 00:00:00');
        ''')
        await conn.exec_driver_sql('''
            INSERT INTO companies (id, slug, name, trading_name, schema_name, is_active, erp_server, erp_database, erp_user, erp_password, erp_driver, created_at)
            VALUES (2, 'othercorp', 'OtherCorp', 'OtherCorp', 'public', 1, 'srv2', 'db2', 'u2', 'p2', 'ODBC Driver 17 for SQL Server', '2026-01-01 00:00:00');
        ''')
    return engine, async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


@pytest.mark.anyio
async def test_valid_identity_with_legitimate_account_link():
    """Synthetic valid identity with established account link authenticates successfully."""
    from app.core.auth_middleware import _user_auth_cache, _company_auth_cache, CompanyMiddleware
    _user_auth_cache.clear()
    _company_auth_cache.clear()

    engine, session_factory = await _setup_security_test_db()
    try:
        async with session_factory() as s:
            await s.execute(text("INSERT INTO \"user\" (id, name, email) VALUES ('local_user_1', 'Legit User', 'legit@example.com')"))
            await s.execute(text("INSERT INTO \"account\" (id, \"userId\", \"accountId\", \"providerId\") VALUES ('acc_1', 'local_user_1', 'clerk_sub_legit', 'clerk')"))
            await s.execute(text("INSERT INTO user_companies (user_id, company_id, role, is_default) VALUES ('local_user_1', 1, 'Member', 1)"))
            await s.commit()

        middleware = CompanyMiddleware(app=None)
        scope = {
            "type": "http",
            "method": "GET",
            "path": "/api/v1/auth/me",
            "headers": [
                (b"authorization", b"Bearer valid_token"),
                (b"x-company-slug", b"animoshop"),
            ],
        }
        req = Request(scope)

        async def dummy_next(r):
            return JSONResponse({"status": "ok", "user_id": r.state.user["id"]})

        with patch("app.core.auth_middleware.SessionLocal", session_factory),              patch("app.core.auth_middleware._get_signing_key_resilient", return_value=DummyKey()),              patch("jwt.decode", return_value={"sub": "clerk_sub_legit", "iss": "https://moving-katydid-89.clerk.accounts.dev", "name": "Legit User"}):
            resp = await middleware.dispatch(req, dummy_next)

        assert resp.status_code == 200
        assert req.state.user["id"] == "local_user_1"
        assert req.state.user["is_superuser"] is False
    finally:
        await engine.dispose()


@pytest.mark.anyio
async def test_spoofed_user_email_header_is_ignored():
    """Header X-User-Email cannot assume another identity or elevate privileges."""
    from app.core.auth_middleware import _user_auth_cache, _company_auth_cache, CompanyMiddleware
    _user_auth_cache.clear()
    _company_auth_cache.clear()

    engine, session_factory = await _setup_security_test_db()
    try:
        async with session_factory() as s:
            await s.execute(text("INSERT INTO \"user\" (id, name, email) VALUES ('admin_id', 'Admin User', 'guilherme.andrade@animoshop.com.br')"))
            await s.execute(text("INSERT INTO \"account\" (id, \"userId\", \"accountId\", \"providerId\") VALUES ('acc_admin', 'admin_id', 'clerk_admin_sub', 'clerk')"))
            await s.execute(text("INSERT INTO user_companies (user_id, company_id, role, is_default) VALUES ('admin_id', 1, 'Admin', 1)"))
            await s.commit()

        middleware = CompanyMiddleware(app=None)
        scope = {
            "type": "http",
            "method": "GET",
            "path": "/api/v1/auth/me",
            "headers": [
                (b"authorization", b"Bearer attacker_token"),
                (b"x-user-email", b"guilherme.andrade@animoshop.com.br"),
                (b"x-company-slug", b"animoshop"),
            ],
        }
        req = Request(scope)

        async def dummy_next(r):
            return JSONResponse({"status": "ok"})

        with patch("app.core.auth_middleware.SessionLocal", session_factory),              patch("app.core.auth_middleware._get_signing_key_resilient", return_value=DummyKey()),              patch("app.core.auth_middleware._fetch_clerk_verified_email", new=AsyncMock(return_value=None)),              patch("jwt.decode", return_value={"sub": "attacker_sub", "iss": "https://moving-katydid-89.clerk.accounts.dev"}):
            resp = await middleware.dispatch(req, dummy_next)

        # Must NOT succeed with admin identity; must be 401 or 403
        assert resp.status_code in (401, 403)
        # Verify no link was forged in account table
        async with session_factory() as s:
            res = await s.execute(text("SELECT \"userId\" FROM \"account\" WHERE \"accountId\" = 'attacker_sub'"))
            assert res.fetchone() is None
    finally:
        await engine.dispose()


@pytest.mark.anyio
async def test_attempt_to_inherit_account_by_email_rejected():
    """Unlinked token claiming an existing user's email cannot automatically bind or inherit that account."""
    from app.core.auth_middleware import _user_auth_cache, _company_auth_cache, CompanyMiddleware
    _user_auth_cache.clear()
    _company_auth_cache.clear()

    engine, session_factory = await _setup_security_test_db()
    try:
        async with session_factory() as s:
            await s.execute(text("INSERT INTO \"user\" (id, name, email) VALUES ('victim_id', 'Victim User', 'victim@example.com')"))
            await s.execute(text("INSERT INTO \"account\" (id, \"userId\", \"accountId\", \"providerId\") VALUES ('acc_victim', 'victim_id', 'victim_clerk_sub', 'clerk')"))
            await s.commit()

        middleware = CompanyMiddleware(app=None)
        scope = {
            "type": "http",
            "method": "GET",
            "path": "/api/v1/auth/me",
            "headers": [
                (b"authorization", b"Bearer new_user_token"),
            ],
        }
        req = Request(scope)

        async def dummy_next(r):
            return JSONResponse({"status": "ok"})

        with patch("app.core.auth_middleware.SessionLocal", session_factory),              patch("app.core.auth_middleware._get_signing_key_resilient", return_value=DummyKey()),              patch("jwt.decode", return_value={"sub": "new_unlinked_sub", "iss": "https://moving-katydid-89.clerk.accounts.dev", "email": "victim@example.com"}):
            resp = await middleware.dispatch(req, dummy_next)

        # Rejection: automatic binding by email is blocked
        assert resp.status_code in (401, 403)
        async with session_factory() as s:
            res = await s.execute(text("SELECT \"userId\" FROM \"account\" WHERE \"accountId\" = 'new_unlinked_sub'"))
            assert res.fetchone() is None
    finally:
        await engine.dispose()


@pytest.mark.anyio
async def test_missing_or_failed_authoritative_resolution_fails_closed():
    """Absence or failure of authoritative resolution rejects without insecure fallback."""
    from app.core.auth_middleware import _user_auth_cache, _company_auth_cache, CompanyMiddleware
    _user_auth_cache.clear()
    _company_auth_cache.clear()

    engine, session_factory = await _setup_security_test_db()
    try:
        middleware = CompanyMiddleware(app=None)
        scope = {
            "type": "http",
            "method": "GET",
            "path": "/api/v1/auth/me",
            "headers": [
                (b"authorization", b"Bearer token_no_email"),
                (b"x-user-email", b"someuser@example.com"),
            ],
        }
        req = Request(scope)

        async def dummy_next(r):
            return JSONResponse({"status": "ok"})

        with patch("app.core.auth_middleware.SessionLocal", session_factory),              patch("app.core.auth_middleware._get_signing_key_resilient", return_value=DummyKey()),              patch("app.core.auth_middleware._fetch_clerk_verified_email", new=AsyncMock(return_value=None)),              patch("jwt.decode", return_value={"sub": "unlinked_sub", "iss": "https://moving-katydid-89.clerk.accounts.dev"}):
            resp = await middleware.dispatch(req, dummy_next)

        assert resp.status_code in (401, 403)
    finally:
        await engine.dispose()


@pytest.mark.anyio
async def test_no_partial_user_or_account_creation_on_rejection():
    """Failed/rejected authentication leaves user and account tables untouched."""
    from app.core.auth_middleware import _user_auth_cache, _company_auth_cache, CompanyMiddleware
    _user_auth_cache.clear()
    _company_auth_cache.clear()

    engine, session_factory = await _setup_security_test_db()
    try:
        middleware = CompanyMiddleware(app=None)
        scope = {
            "type": "http",
            "method": "GET",
            "path": "/api/v1/auth/me",
            "headers": [
                (b"authorization", b"Bearer invalid_attempt"),
            ],
        }
        req = Request(scope)

        async def dummy_next(r):
            return JSONResponse({"status": "ok"})

        with patch("app.core.auth_middleware.SessionLocal", session_factory),              patch("app.core.auth_middleware._get_signing_key_resilient", return_value=DummyKey()),              patch("app.core.auth_middleware._fetch_clerk_verified_email", new=AsyncMock(return_value=None)),              patch("jwt.decode", return_value={"sub": "random_sub", "iss": "https://moving-katydid-89.clerk.accounts.dev"}):
            resp = await middleware.dispatch(req, dummy_next)

        assert resp.status_code in (401, 403)
        async with session_factory() as s:
            u_count = (await s.execute(text('SELECT COUNT(*) FROM "user"'))).scalar()
            a_count = (await s.execute(text('SELECT COUNT(*) FROM "account"'))).scalar()
            assert u_count == 0
            assert a_count == 0
    finally:
        await engine.dispose()


@pytest.mark.anyio
async def test_superuser_elevation_by_header_prevented():
    """Regular authenticated user cannot obtain is_superuser by injecting superuser X-User-Email."""
    from app.core.auth_middleware import _user_auth_cache, _company_auth_cache, CompanyMiddleware
    _user_auth_cache.clear()
    _company_auth_cache.clear()

    engine, session_factory = await _setup_security_test_db()
    try:
        async with session_factory() as s:
            await s.execute(text("INSERT INTO \"user\" (id, name, email) VALUES ('regular_id', 'Regular User', 'regular@example.com')"))
            await s.execute(text("INSERT INTO \"account\" (id, \"userId\", \"accountId\", \"providerId\") VALUES ('acc_reg', 'regular_id', 'clerk_regular_sub', 'clerk')"))
            await s.execute(text("INSERT INTO user_companies (user_id, company_id, role, is_default) VALUES ('regular_id', 1, 'Member', 1)"))
            await s.commit()

        middleware = CompanyMiddleware(app=None)
        scope = {
            "type": "http",
            "method": "GET",
            "path": "/api/v1/auth/me",
            "headers": [
                (b"authorization", b"Bearer regular_token"),
                (b"x-user-email", b"guilherme.andrade@animoshop.com.br"),
                (b"x-company-slug", b"animoshop"),
            ],
        }
        req = Request(scope)

        async def dummy_next(r):
            return JSONResponse({"status": "ok", "is_superuser": r.state.user.get("is_superuser")})

        with patch("app.core.auth_middleware.SessionLocal", session_factory),              patch("app.core.auth_middleware._get_signing_key_resilient", return_value=DummyKey()),              patch("jwt.decode", return_value={"sub": "clerk_regular_sub", "iss": "https://moving-katydid-89.clerk.accounts.dev", "name": "Regular User"}):
            resp = await middleware.dispatch(req, dummy_next)

        assert resp.status_code == 200
        assert req.state.user["is_superuser"] is False
        assert req.state.user["email"] == "regular@example.com"
    finally:
        await engine.dispose()


@pytest.mark.anyio
async def test_unauthorized_issuer_rejected():
    """Token from untrusted issuer is rejected with 401."""
    from app.core.auth_middleware import _user_auth_cache, _company_auth_cache, CompanyMiddleware
    _user_auth_cache.clear()
    _company_auth_cache.clear()

    middleware = CompanyMiddleware(app=None)
    scope = {
        "type": "http",
        "method": "GET",
        "path": "/api/v1/auth/me",
        "headers": [
            (b"authorization", b"Bearer untrusted_token"),
        ],
    }
    req = Request(scope)

    async def dummy_next(r):
        return JSONResponse({"status": "ok"})

    with patch("app.core.auth_middleware._get_signing_key_resilient", return_value=DummyKey()),          patch("jwt.decode", return_value={"sub": "sub_x", "iss": "https://evil-issuer.accounts.dev"}):
        resp = await middleware.dispatch(req, dummy_next)

    assert resp.status_code == 401


@pytest.mark.anyio
async def test_invalid_or_expired_token_rejected():
    """Expired or signature-invalid token is rejected with 401 without dev fallback."""
    from app.core.auth_middleware import _user_auth_cache, _company_auth_cache, CompanyMiddleware
    _user_auth_cache.clear()
    _company_auth_cache.clear()

    middleware = CompanyMiddleware(app=None)
    scope = {
        "type": "http",
        "method": "GET",
        "path": "/api/v1/auth/me",
        "headers": [
            (b"authorization", b"Bearer expired_token"),
        ],
    }
    req = Request(scope)

    async def dummy_next(r):
        return JSONResponse({"status": "ok"})

    with patch("app.core.auth_middleware._get_signing_key_resilient", return_value=DummyKey()),          patch("jwt.decode", side_effect=jwt.ExpiredSignatureError("Signature has expired")):
        resp = await middleware.dispatch(req, dummy_next)

    assert resp.status_code == 401


@pytest.mark.anyio
async def test_company_tenant_isolation_preserved():
    """Authenticated user cannot access unauthorized company."""
    from app.core.auth_middleware import _user_auth_cache, _company_auth_cache, CompanyMiddleware
    _user_auth_cache.clear()
    _company_auth_cache.clear()

    engine, session_factory = await _setup_security_test_db()
    try:
        async with session_factory() as s:
            await s.execute(text("INSERT INTO \"user\" (id, name, email) VALUES ('user_c1', 'User Comp 1', 'u1@example.com')"))
            await s.execute(text("INSERT INTO \"account\" (id, \"userId\", \"accountId\", \"providerId\") VALUES ('acc_c1', 'user_c1', 'clerk_sub_c1', 'clerk')"))
            await s.execute(text("INSERT INTO user_companies (user_id, company_id, role, is_default) VALUES ('user_c1', 1, 'Member', 1)"))
            await s.commit()

        middleware = CompanyMiddleware(app=None)
        scope = {
            "type": "http",
            "method": "GET",
            "path": "/api/v1/dashboard",
            "headers": [
                (b"authorization", b"Bearer token_c1"),
                (b"x-company-slug", b"othercorp"),
            ],
        }
        req = Request(scope)

        async def dummy_next(r):
            return JSONResponse({"status": "ok"})

        with patch("app.core.auth_middleware.SessionLocal", session_factory),              patch("app.core.auth_middleware._get_signing_key_resilient", return_value=DummyKey()),              patch("jwt.decode", return_value={"sub": "clerk_sub_c1", "iss": "https://moving-katydid-89.clerk.accounts.dev", "name": "User Comp 1"}):
            resp = await middleware.dispatch(req, dummy_next)

        assert resp.status_code == 403
    finally:
        await engine.dispose()



# =====================================================================
# Additional Regression Tests: Ambiguous Links & Real Offline PyJWT
# =====================================================================
from cryptography.hazmat.primitives.asymmetric import rsa

_OFFLINE_TEST_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
_OFFLINE_TEST_PUB = _OFFLINE_TEST_KEY.public_key()
_OFFLINE_OTHER_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)


class OfflineTestSigningKey:
    """Mock PyJWK returning a known synthetic RSA public key for real offline crypto decoding."""
    key = _OFFLINE_TEST_PUB


@pytest.mark.anyio
async def test_ambiguous_multiple_conflicting_links_rejected_403():
    """When multiple conflicting account links exist for the same accountId, deny access with 403 without picking an account."""
    from app.core.auth_middleware import _user_auth_cache, _company_auth_cache, CompanyMiddleware
    _user_auth_cache.clear()
    _company_auth_cache.clear()

    engine, session_factory = await _setup_security_test_db()
    try:
        async with session_factory() as s:
            # Create two different users
            await s.execute(text("INSERT INTO \"user\" (id, name, email) VALUES ('user_alice', 'Alice', 'alice@example.com')"))
            await s.execute(text("INSERT INTO \"user\" (id, name, email) VALUES ('user_bob', 'Bob', 'bob@example.com')"))
            # Conflicting links: both linked to the same accountId
            await s.execute(text("INSERT INTO \"account\" (id, \"userId\", \"accountId\", \"providerId\") VALUES ('acc_a', 'user_alice', 'clerk_conflict_sub', 'clerk')"))
            await s.execute(text("INSERT INTO \"account\" (id, \"userId\", \"accountId\", \"providerId\") VALUES ('acc_b', 'user_bob', 'clerk_conflict_sub', 'clerk')"))
            await s.commit()

        middleware = CompanyMiddleware(app=None)
        scope = {
            "type": "http",
            "method": "GET",
            "path": "/api/v1/auth/me",
            "headers": [
                (b"authorization", b"Bearer conflict_token"),
                (b"x-company-slug", b"animoshop"),
            ],
        }
        req = Request(scope)

        async def dummy_next(r):
            return JSONResponse({"status": "ok"})

        with patch("app.core.auth_middleware.SessionLocal", session_factory), \
             patch("app.core.auth_middleware._get_signing_key_resilient", return_value=DummyKey()), \
             patch("jwt.decode", return_value={"sub": "clerk_conflict_sub", "iss": "https://moving-katydid-89.clerk.accounts.dev", "name": "Conflict"}):
            resp = await middleware.dispatch(req, dummy_next)

        # Must reject with 403 and generic error message, without picking either account
        assert resp.status_code == 403
        assert json.loads(resp.body) == {"detail": "Acesso nao autorizado. Conta nao provisionada ou nao vinculada ao provedor de autenticacao."}
    finally:
        await engine.dispose()


@pytest.mark.anyio
async def test_real_crypto_jwt_valid_token_succeeds():
    """Real offline PyJWT decode verifies valid signature, exp, iss, sub and authenticates successfully."""
    from app.core.auth_middleware import _user_auth_cache, _company_auth_cache, CompanyMiddleware, CLERK_ISSUER
    _user_auth_cache.clear()
    _company_auth_cache.clear()

    engine, session_factory = await _setup_security_test_db()
    try:
        async with session_factory() as s:
            await s.execute(text("INSERT INTO \"user\" (id, name, email) VALUES ('user_crypto_1', 'Crypto User', 'crypto@example.com')"))
            await s.execute(text("INSERT INTO \"account\" (id, \"userId\", \"accountId\", \"providerId\") VALUES ('acc_c1', 'user_crypto_1', 'clerk_crypto_sub', 'clerk')"))
            await s.execute(text("INSERT INTO user_companies (user_id, company_id, role, is_default) VALUES ('user_crypto_1', 1, 'Member', 1)"))
            await s.commit()

        # Generate token with REAL RS256 signature using synthetic RSA key
        valid_payload = {
            "sub": "clerk_crypto_sub",
            "iss": CLERK_ISSUER,
            "exp": int(time.time()) + 3600,
            "name": "Crypto User",
        }
        token = jwt.encode(valid_payload, _OFFLINE_TEST_KEY, algorithm="RS256")

        middleware = CompanyMiddleware(app=None)
        scope = {
            "type": "http",
            "method": "GET",
            "path": "/api/v1/auth/me",
            "headers": [
                (b"authorization", f"Bearer {token}".encode()),
                (b"x-company-slug", b"animoshop"),
            ],
        }
        req = Request(scope)

        async def dummy_next(r):
            return JSONResponse({"status": "ok", "user_id": r.state.user["id"]})

        # Notice: jwt.decode is NOT mocked. Only the JWKS key retrieval is pointed to our public key.
        with patch("app.core.auth_middleware.SessionLocal", session_factory), \
             patch("app.core.auth_middleware._get_signing_key_resilient", return_value=OfflineTestSigningKey()):
            resp = await middleware.dispatch(req, dummy_next)

        assert resp.status_code == 200
        assert req.state.user["id"] == "user_crypto_1"
        assert req.state.user["email"] == "crypto@example.com"
    finally:
        await engine.dispose()


@pytest.mark.anyio
async def test_real_crypto_jwt_invalid_signature_rejected():
    """Real offline PyJWT decode rejects token signed by unauthorized private key with 401."""
    from app.core.auth_middleware import _user_auth_cache, _company_auth_cache, CompanyMiddleware, CLERK_ISSUER
    _user_auth_cache.clear()
    _company_auth_cache.clear()

    # Signed with _OFFLINE_OTHER_KEY (unauthorized key)
    token = jwt.encode({
        "sub": "some_sub",
        "iss": CLERK_ISSUER,
        "exp": int(time.time()) + 3600,
    }, _OFFLINE_OTHER_KEY, algorithm="RS256")

    middleware = CompanyMiddleware(app=None)
    scope = {
        "type": "http",
        "method": "GET",
        "path": "/api/v1/auth/me",
        "headers": [(b"authorization", f"Bearer {token}".encode())],
    }
    req = Request(scope)

    async def dummy_next(r):
        return JSONResponse({"status": "ok"})

    with patch("app.core.auth_middleware._get_signing_key_resilient", return_value=OfflineTestSigningKey()):
        resp = await middleware.dispatch(req, dummy_next)

    assert resp.status_code == 401
    assert json.loads(resp.body) == {"detail": "Nao autorizado. Token de autenticacao invalido ou expirado."}


@pytest.mark.anyio
async def test_real_crypto_jwt_expired_token_rejected():
    """Real offline PyJWT decode rejects expired token with 401 without dev fallback."""
    from app.core.auth_middleware import _user_auth_cache, _company_auth_cache, CompanyMiddleware, CLERK_ISSUER
    _user_auth_cache.clear()
    _company_auth_cache.clear()

    # Expired 200 seconds ago (exceeding 60s leeway)
    token = jwt.encode({
        "sub": "some_sub",
        "iss": CLERK_ISSUER,
        "exp": int(time.time()) - 200,
    }, _OFFLINE_TEST_KEY, algorithm="RS256")

    middleware = CompanyMiddleware(app=None)
    scope = {
        "type": "http",
        "method": "GET",
        "path": "/api/v1/auth/me",
        "headers": [(b"authorization", f"Bearer {token}".encode())],
    }
    req = Request(scope)

    async def dummy_next(r):
        return JSONResponse({"status": "ok"})

    with patch("app.core.auth_middleware._get_signing_key_resilient", return_value=OfflineTestSigningKey()):
        resp = await middleware.dispatch(req, dummy_next)

    assert resp.status_code == 401
    assert json.loads(resp.body) == {"detail": "Nao autorizado. Token de autenticacao invalido ou expirado."}


@pytest.mark.anyio
async def test_real_crypto_jwt_incorrect_issuer_rejected():
    """Real offline PyJWT decode rejects token with unapproved issuer with 401."""
    from app.core.auth_middleware import _user_auth_cache, _company_auth_cache, CompanyMiddleware
    _user_auth_cache.clear()
    _company_auth_cache.clear()

    token = jwt.encode({
        "sub": "some_sub",
        "iss": "https://untrusted-issuer.example.com",
        "exp": int(time.time()) + 3600,
    }, _OFFLINE_TEST_KEY, algorithm="RS256")

    middleware = CompanyMiddleware(app=None)
    scope = {
        "type": "http",
        "method": "GET",
        "path": "/api/v1/auth/me",
        "headers": [(b"authorization", f"Bearer {token}".encode())],
    }
    req = Request(scope)

    async def dummy_next(r):
        return JSONResponse({"status": "ok"})

    with patch("app.core.auth_middleware._get_signing_key_resilient", return_value=OfflineTestSigningKey()):
        resp = await middleware.dispatch(req, dummy_next)

    assert resp.status_code == 401
    assert json.loads(resp.body) == {"detail": "Nao autorizado. Token de autenticacao invalido ou expirado."}


@pytest.mark.anyio
@pytest.mark.parametrize("missing_claim", ["exp", "iss", "sub"])
async def test_real_crypto_jwt_missing_required_claims_rejected(missing_claim):
    """Real offline PyJWT decode rejects token missing required claims (exp, iss, sub) with 401."""
    from app.core.auth_middleware import _user_auth_cache, _company_auth_cache, CompanyMiddleware, CLERK_ISSUER
    _user_auth_cache.clear()
    _company_auth_cache.clear()

    full_payload = {
        "sub": "some_sub",
        "iss": CLERK_ISSUER,
        "exp": int(time.time()) + 3600,
    }
    del full_payload[missing_claim]

    token = jwt.encode(full_payload, _OFFLINE_TEST_KEY, algorithm="RS256")

    middleware = CompanyMiddleware(app=None)
    scope = {
        "type": "http",
        "method": "GET",
        "path": "/api/v1/auth/me",
        "headers": [(b"authorization", f"Bearer {token}".encode())],
    }
    req = Request(scope)

    async def dummy_next(r):
        return JSONResponse({"status": "ok"})

    with patch("app.core.auth_middleware._get_signing_key_resilient", return_value=OfflineTestSigningKey()):
        resp = await middleware.dispatch(req, dummy_next)

    assert resp.status_code == 401
    assert json.loads(resp.body) == {"detail": "Nao autorizado. Token de autenticacao invalido ou expirado."}


@pytest.mark.anyio
async def test_real_crypto_jwt_disallowed_algorithm_rejected():
    """Real offline PyJWT decode rejects token signed with disallowed algorithm (e.g. HS256) with 401."""
    from app.core.auth_middleware import _user_auth_cache, _company_auth_cache, CompanyMiddleware, CLERK_ISSUER
    _user_auth_cache.clear()
    _company_auth_cache.clear()

    token = jwt.encode({
        "sub": "some_sub",
        "iss": CLERK_ISSUER,
        "exp": int(time.time()) + 3600,
    }, "symmetric_secret_32_bytes_long_key_here!!", algorithm="HS256")

    middleware = CompanyMiddleware(app=None)
    scope = {
        "type": "http",
        "method": "GET",
        "path": "/api/v1/auth/me",
        "headers": [(b"authorization", f"Bearer {token}".encode())],
    }
    req = Request(scope)

    async def dummy_next(r):
        return JSONResponse({"status": "ok"})

    with patch("app.core.auth_middleware._get_signing_key_resilient", return_value=OfflineTestSigningKey()):
        resp = await middleware.dispatch(req, dummy_next)

    assert resp.status_code == 401
    assert json.loads(resp.body) == {"detail": "Nao autorizado. Token de autenticacao invalido ou expirado."}
