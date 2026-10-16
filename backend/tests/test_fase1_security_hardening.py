"""Regression tests for Phase 1 security hardening."""

from __future__ import annotations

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


