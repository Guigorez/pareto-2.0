"""Compare Python vs Rust for the 8 remaining Organization, Search, and Infra HTTP routes.

Routes covered:
1. DELETE /api/v1/members/{user_id}
2. POST /api/v1/admin/companies/
3. POST /api/v1/admin/companies/{company_id}/users
4. GET /api/v1/search/
5. HEAD /api/v1/openapi.json
6. HEAD /docs
7. HEAD /docs/oauth2-redirect
8. HEAD /redoc

Runs against two disposable PostgreSQL 18 databases with local RSA JWT/JWKS and
cleans up all temporary directories in `finally`.
"""
from __future__ import annotations

import argparse
import base64
import http.client
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

ROOT = Path(__file__).resolve().parents[2]
RUST_PROJECT = ROOT / "backend-rust"
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
PG_BIN = Path(r"C:\Program Files\PostgreSQL\18\bin")
KID = "pareto-org-admin-infra-parity"
ERP_SECRET_PASS = "SECRET_ERP_PASSWORD_9911"


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def scalar(url: str, sql: str) -> str:
    return subprocess.check_output(
        [str(PG_BIN / "psql.exe"), url, "-X", "-At", "-v", "ON_ERROR_STOP=1", "-c", sql],
        text=True,
    ).strip()


def bootstrap_db(pg_url: str) -> None:
    script = r'''import asyncio, os
from datetime import datetime
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlmodel import SQLModel
from sqlmodel.ext.asyncio.session import AsyncSession
from app.core.database import register_sqlmodel_metadata
from app.modules.purchase.models import ImportOperation
from app.modules.tasks.models import Task
from app.modules.inventory.models import ProductProfile
from app.modules.sales.models import Sale

register_sqlmodel_metadata()

async def main():
    url = os.environ["DATABASE_URL"].replace("postgresql://", "postgresql+asyncpg://")
    engine = create_async_engine(url)
    async with engine.begin() as c:
        await c.execute(text("CREATE EXTENSION IF NOT EXISTS unaccent"))
        await c.execute(text("CREATE EXTENSION IF NOT EXISTS pg_trgm"))
        await c.run_sync(SQLModel.metadata.create_all)
        await c.execute(text(
            'CREATE TABLE "user" ('
            '  id text PRIMARY KEY,'
            '  name text,'
            '  nickname text,'
            '  image text,'
            '  email text,'
            '  role text NOT NULL DEFAULT \'user\','
            '  is_active boolean NOT NULL DEFAULT true,'
            '  "emailVerified" boolean NOT NULL DEFAULT false,'
            '  "createdAt" timestamp NOT NULL DEFAULT now(),'
            '  "updatedAt" timestamp NOT NULL DEFAULT now()'
            ')'
        ))
        await c.execute(text(
            'CREATE TABLE account ("accountId" text NOT NULL, "providerId" text NOT NULL, "userId" text NOT NULL)'
        ))
        await c.execute(text(
            "INSERT INTO companies(id, slug, name, trading_name, erp_server, erp_database, erp_user, erp_password, erp_driver, schema_name, is_active, created_at) VALUES "
            "(1, 'company-alpha', 'Alpha Co', 'Alpha', 'local', 'erp_a', 'u_a', 'p_a', 'ODBC Driver 17 for SQL Server', 'public', true, now()),"
            "(2, 'company-beta', 'Beta Co', 'Beta', 'local', 'erp_b', 'u_b', 'p_b', 'ODBC Driver 17 for SQL Server', 'public', true, now()),"
            "(3, 'company-inactive', 'Inactive Co', NULL, 'local', 'erp_c', 'u_c', 'p_c', 'ODBC Driver 17 for SQL Server', 'public', false, now())"
        ))
        await c.execute(text(
            "SELECT setval(pg_get_serial_sequence('companies', 'id'), (SELECT max(id) FROM companies))"
        ))
        await c.execute(text(
            'INSERT INTO "user"(id, email, name) VALUES '
            "('super-user', 'guilherme.andrade@animoshop.com.br', 'Super User'),"
            "('admin-alpha', 'admin-alpha@animoshop.com.br', 'Admin Alpha'),"
            "('common-alpha', 'common-alpha@animoshop.com.br', 'Common Alpha'),"
            "('deletable-user', 'deletable@animoshop.com.br', 'Deletable Member'),"
            "('shared-user', 'shared@animoshop.com.br', 'Shared Multi-Company'),"
            "('foreign-only-user', 'foreign@animoshop.com.br', 'Foreign Only'),"
            "('rollback-member-user', 'rollback@animoshop.com.br', 'Rollback Member'),"
            "('target-link-user', 'target-link@animoshop.com.br', 'Target Link User'),"
            "('user_2sZ9R09B3tq3HhT9sUa3lC22xXx', 'root-protected@animoshop.com.br', 'Protected Root')"
        ))
        await c.execute(text(
            'INSERT INTO account("accountId", "providerId", "userId") VALUES '
            "('super-sub', 'clerk', 'super-user'),"
            "('admin-alpha-sub', 'clerk', 'admin-alpha'),"
            "('common-alpha-sub', 'clerk', 'common-alpha'),"
            "('deletable-sub', 'clerk', 'deletable-user'),"
            "('shared-sub', 'clerk', 'shared-user'),"
            "('foreign-sub', 'clerk', 'foreign-only-user'),"
            "('rollback-sub', 'clerk', 'rollback-member-user'),"
            "('target-link-sub', 'clerk', 'target-link-user')"
        ))
        await c.execute(text(
            "INSERT INTO user_companies(user_id, company_id, role, is_default) VALUES "
            "('super-user', 1, 'admin', true),"
            "('admin-alpha', 1, 'admin', true),"
            "('common-alpha', 1, 'user', true),"
            "('deletable-user', 1, 'user', true),"
            "('shared-user', 1, 'user', true),"
            "('shared-user', 2, 'user', false),"
            "('foreign-only-user', 2, 'user', true),"
            "('rollback-member-user', 1, 'user', true),"
            "('user_2sZ9R09B3tq3HhT9sUa3lC22xXx', 1, 'admin', true)"
        ))
        await c.execute(text("INSERT INTO teams(id, name) VALUES (10, 'Alpha Team'), (20, 'Beta Team')"))
        await c.execute(text("SELECT setval(pg_get_serial_sequence('teams', 'id'), (SELECT max(id) FROM teams))"))
        await c.execute(text("INSERT INTO team_companies(team_id, company_id, role) VALUES (10, 1, 'user'), (20, 2, 'user')"))
        await c.execute(text("INSERT INTO team_members(team_id, user_id) VALUES (10, 'deletable-user'), (10, 'shared-user'), (20, 'shared-user'), (10, 'rollback-member-user')"))
        await c.execute(text("""
            CREATE FUNCTION fail_selected_audit() RETURNS trigger AS $$
            BEGIN
              IF NEW.request_id = 'force-audit-failure'
                 OR COALESCE(NEW.changes_json, '') LIKE '%ROLLBACK_AUDIT_MARKER%' THEN
                RAISE EXCEPTION 'fixture audit failure';
              END IF;
              RETURN NEW;
            END;
            $$ LANGUAGE plpgsql;
        """))
        await c.execute(text("""
            CREATE TRIGGER audit_failure_fixture
            BEFORE INSERT ON audit_events
            FOR EACH ROW EXECUTE FUNCTION fail_selected_audit();
        """))
    async with AsyncSession(engine) as s:
        s.add_all([
            ImportOperation(id=101, company_id=1, name='Alpha Import Op', description='Searchable operation alpha', status='planning'),
            ImportOperation(id=102, company_id=2, name='Alpha Foreign Op', description='Must stay hidden from company 1', status='planning'),
            Task(id=201, company_id=1, title='Alpha Task Item', project='AlphaProj'),
            Task(id=202, company_id=2, title='Alpha Foreign Task', project='BetaProj'),
            ProductProfile(id=301, company_id=1, product_sku='SKU-ALPHA-1', display_name='Alpha Gadget'),
            ProductProfile(id=302, company_id=2, product_sku='SKU-ALPHA-2', display_name='Alpha Foreign Gadget'),
            Sale(id=401, company_id=1, erp_order_id=10001, marketplace_order_id='Alpha Order 1', channel='ML', total_value=150.0, issue_date=datetime(2026, 1, 10), status='PAID'),
            Sale(id=402, company_id=2, erp_order_id=10002, marketplace_order_id='Alpha Order Foreign', channel='ML', total_value=250.0, issue_date=datetime(2026, 1, 10), status='PAID'),
        ])
        await s.commit()
    await engine.dispose()

asyncio.run(main())
'''
    env = os.environ.copy() | {"DATABASE_URL": pg_url, "PYTHONPATH": str(ROOT / "backend")}
    subprocess.run([str(PYTHON), "-c", script], env=env, check=True)


def request(
    base: str,
    method: str,
    path: str,
    token: str | None = None,
    company: str | None = None,
    payload: dict | None = None,
    extra_headers: dict[str, str] | None = None,
) -> tuple[int, dict[str, str], object, bytes]:
    headers: dict[str, str] = {}
    if token is not None:
        headers["Authorization"] = f"Bearer {token}"
    if company is not None:
        headers["x-company-slug"] = company
    if extra_headers:
        headers.update(extra_headers)
    data: bytes | None = None
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"

    parsed = urllib.parse.urlparse(base + path)
    conn = http.client.HTTPConnection(parsed.hostname, parsed.port, timeout=15)
    target = parsed.path + (f"?{parsed.query}" if parsed.query else "")
    try:
        conn.request(method, target, body=data, headers=headers)
        resp = conn.getresponse()
        raw = resp.read()
        resp_headers = {k.lower(): v for k, v in resp.getheaders()}
        if not raw:
            return resp.status, resp_headers, None, raw
        try:
            return resp.status, resp_headers, json.loads(raw), raw
        except json.JSONDecodeError:
            return resp.status, resp_headers, raw.decode("utf-8", errors="replace"), raw
    finally:
        conn.close()


def wait_ready(url: str, process: subprocess.Popen[bytes], label: str, log_path: Path) -> None:
    deadline = time.monotonic() + 180
    while time.monotonic() < deadline:
        if process.poll() is not None:
            tail = log_path.read_text(encoding="utf-8", errors="replace")[-3000:]
            raise RuntimeError(f"{label} encerrou na inicializacao ({process.returncode}):\n{tail}")
        try:
            urllib.request.urlopen(url, timeout=2).close()
            return
        except OSError:
            time.sleep(0.25)
    raise RuntimeError(f"{label} nao ficou pronto em 180s")


def verify_inventory_detection() -> None:
    import importlib.util

    spec = importlib.util.spec_from_file_location("inventario", RUST_PROJECT / "paridade" / "inventario.py")
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    rust = mod._rust_routes()
    declared = {(r["method"], r["path"]) for r in rust["declared_routes"]}
    expected = {
        ("DELETE", "/api/v1/members/{user_id}"),
        ("POST", "/api/v1/admin/companies/"),
        ("POST", "/api/v1/admin/companies/{company_id}/users"),
        ("GET", "/api/v1/search/"),
        ("HEAD", "/api/v1/openapi.json"),
        ("HEAD", "/docs"),
        ("HEAD", "/docs/oauth2-redirect"),
        ("HEAD", "/redoc"),
    }
    missing = sorted(expected - declared)
    assert not missing, f"inventario.py did not detect routes: {missing}"
    print("OK inventario.py: all 8 routes detected in declared Rust routes")


def run_cases(bases: tuple[str, str], urls: list[str], tokens: dict[str, str]) -> None:
    py_base, rs_base = bases
    py_url, rs_url = urls

    # ------------------------------------------------------------------
    # 1. HEAD /api/v1/openapi.json, /docs, /docs/oauth2-redirect, /redoc
    # ------------------------------------------------------------------
    for path, expected_ct_prefix in (
        ("/api/v1/openapi.json", "application/json"),
        ("/docs", "text/html"),
        ("/docs/oauth2-redirect", "text/html"),
        ("/redoc", "text/html"),
    ):
        py_st, py_hdr, _, py_raw = request(py_base, "HEAD", path, tokens["super"], "company-alpha")
        rs_st, rs_hdr, _, rs_raw = request(rs_base, "HEAD", path, tokens["super"], "company-alpha")
        assert py_st == 200 and rs_st == 200, (path, py_st, rs_st)
        assert py_raw == b"" and rs_raw == b"", (path, len(py_raw), len(rs_raw))
        assert py_hdr.get("content-type", "").startswith(expected_ct_prefix), (path, py_hdr)
        assert rs_hdr.get("content-type", "").startswith(expected_ct_prefix), (path, rs_hdr)
        # Rust also answers HEAD publicly without auth (matching GET docs behavior)
        rs_pub_st, _, _, rs_pub_raw = request(rs_base, "HEAD", path)
        assert rs_pub_st == 200 and rs_pub_raw == b"", (path, rs_pub_st, len(rs_pub_raw))
    print("OK HEAD infra_http: /api/v1/openapi.json, /docs, /docs/oauth2-redirect, /redoc return 200 empty body with matching Content-Type")

    # ------------------------------------------------------------------
    # 2. GET /api/v1/search/ (trailing slash alias)
    # ------------------------------------------------------------------
    assert request(py_base, "GET", "/api/v1/search/?q=Alpha", None, "company-alpha")[0] == 401
    assert request(rs_base, "GET", "/api/v1/search/?q=Alpha", None, "company-alpha")[0] == 401
    assert request(py_base, "GET", "/api/v1/search/?q=Alpha", tokens["unlinked"], "company-alpha")[0] == 403
    assert request(rs_base, "GET", "/api/v1/search/?q=Alpha", tokens["unlinked"], "company-alpha")[0] == 403
    assert request(py_base, "GET", "/api/v1/search/?q=Alpha", tokens["common"], "company-beta")[0] == 403
    assert request(rs_base, "GET", "/api/v1/search/?q=Alpha", tokens["common"], "company-beta")[0] == 403

    # Python FastAPI may 307 redirect /api/v1/search/ -> /api/v1/search; Rust serves 200 directly
    py_st, py_hdr, py_body, _ = request(py_base, "GET", "/api/v1/search/?q=Alpha", tokens["common"], "company-alpha")
    if py_st == 307:
        loc = py_hdr.get("location", "")
        parsed_loc = urllib.parse.urlparse(loc)
        redir_path = parsed_loc.path + (f"?{parsed_loc.query}" if parsed_loc.query else "")
        py_st, _, py_body, _ = request(py_base, "GET", redir_path, tokens["common"], "company-alpha")
    rs_st, _, rs_body, _ = request(rs_base, "GET", "/api/v1/search/?q=Alpha", tokens["common"], "company-alpha")
    assert py_st == 200 and rs_st == 200, (py_st, rs_st, py_body, rs_body)
    assert isinstance(py_body, dict) and isinstance(rs_body, dict)
    assert py_body == rs_body, (py_body, rs_body)
    ids = {item["id"] for item in rs_body["results"]}
    assert ids == {"op_101", "task_201", "prod_301", "sale_401"}, ids
    print("OK GET /api/v1/search/: 401/403 isolation and identical search payload without cross-company leaks")

    # ------------------------------------------------------------------
    # 3. DELETE /api/v1/members/{user_id}
    # ------------------------------------------------------------------
    assert request(py_base, "DELETE", "/api/v1/members/deletable-user", None, "company-alpha")[0] == 401
    assert request(rs_base, "DELETE", "/api/v1/members/deletable-user", None, "company-alpha")[0] == 401
    assert request(rs_base, "DELETE", "/api/v1/members/deletable-user", tokens["admin-alpha"], None)[0] == 400
    assert request(py_base, "DELETE", "/api/v1/members/deletable-user", tokens["common"], "company-alpha")[0] == 403
    assert request(rs_base, "DELETE", "/api/v1/members/deletable-user", tokens["common"], "company-alpha")[0] == 403
    assert request(py_base, "DELETE", "/api/v1/members/user_2sZ9R09B3tq3HhT9sUa3lC22xXx", tokens["super"], "company-alpha")[0] == 403
    assert request(rs_base, "DELETE", "/api/v1/members/user_2sZ9R09B3tq3HhT9sUa3lC22xXx", tokens["super"], "company-alpha")[0] == 403
    # Company-local admin in Rust cannot delete explicit superuser
    assert request(rs_base, "DELETE", "/api/v1/members/super-user", tokens["admin-alpha"], "company-alpha")[0] == 403
    # Missing user -> 404
    assert request(py_base, "DELETE", "/api/v1/members/missing-user", tokens["admin-alpha"], "company-alpha")[0] == 404
    assert request(rs_base, "DELETE", "/api/v1/members/missing-user", tokens["admin-alpha"], "company-alpha")[0] == 404
    # Foreign-only user: Rust hides with 404 & preserves user in company 2; Python legacy deletes globally
    assert request(rs_base, "DELETE", "/api/v1/members/foreign-only-user", tokens["admin-alpha"], "company-alpha")[0] == 404
    assert scalar(rs_url, "SELECT count(*) FROM \"user\" WHERE id='foreign-only-user'") == "1"

    # Rollback on audit failure
    py_rb = request(py_base, "DELETE", "/api/v1/members/rollback-member-user", tokens["admin-alpha"], "company-alpha", extra_headers={"x-request-id": "force-audit-failure"})
    rs_rb = request(rs_base, "DELETE", "/api/v1/members/rollback-member-user", tokens["admin-alpha"], "company-alpha", extra_headers={"x-request-id": "force-audit-failure"})
    assert py_rb[0] == 500 and rs_rb[0] == 500, (py_rb[0], rs_rb[0])
    assert scalar(py_url, "SELECT count(*) FROM \"user\" WHERE id='rollback-member-user'") == "1"
    assert scalar(rs_url, "SELECT count(*) FROM \"user\" WHERE id='rollback-member-user'") == "1"
    assert scalar(rs_url, "SELECT count(*) FROM user_companies WHERE user_id='rollback-member-user' AND company_id=1") == "1"

    # Successful deletion of single-company member
    py_del = request(py_base, "DELETE", "/api/v1/members/deletable-user", tokens["admin-alpha"], "company-alpha")
    rs_del = request(rs_base, "DELETE", "/api/v1/members/deletable-user", tokens["admin-alpha"], "company-alpha")
    assert py_del[0] == 200 and py_del[2] == {"message": "Member deleted"}, py_del
    assert rs_del[0] == 200 and rs_del[2] == {"message": "Member deleted"}, rs_del
    for db_url in (py_url, rs_url):
        assert scalar(db_url, "SELECT count(*) FROM \"user\" WHERE id='deletable-user'") == "0"
        assert scalar(db_url, "SELECT count(*) FROM account WHERE \"userId\"='deletable-user'") == "0"
        assert scalar(db_url, "SELECT count(*) FROM user_companies WHERE user_id='deletable-user'") == "0"
        assert scalar(db_url, "SELECT count(*) FROM team_members WHERE user_id='deletable-user'") == "0"
        assert scalar(db_url, "SELECT count(*) FROM audit_events WHERE action='member.deleted' AND entity_id='deletable-user' AND company_id=1 AND actor_id='admin-alpha'") == "1"
    # Repeat delete -> 404
    assert request(py_base, "DELETE", "/api/v1/members/deletable-user", tokens["admin-alpha"], "company-alpha")[0] == 404
    assert request(rs_base, "DELETE", "/api/v1/members/deletable-user", tokens["admin-alpha"], "company-alpha")[0] == 404

    # Multi-company isolation on Rust: removing shared-user from company 1 preserves company 2 access
    rs_shared_del = request(rs_base, "DELETE", "/api/v1/members/shared-user", tokens["admin-alpha"], "company-alpha")
    assert rs_shared_del[0] == 200 and rs_shared_del[2] == {"message": "Member deleted"}, rs_shared_del
    assert scalar(rs_url, "SELECT count(*) FROM user_companies WHERE user_id='shared-user' AND company_id=1") == "0"
    assert scalar(rs_url, "SELECT count(*) FROM team_members WHERE user_id='shared-user' AND team_id=10") == "0"
    assert scalar(rs_url, "SELECT count(*) FROM \"user\" WHERE id='shared-user'") == "1"
    assert scalar(rs_url, "SELECT count(*) FROM account WHERE \"userId\"='shared-user'") == "1"
    assert scalar(rs_url, "SELECT count(*) FROM user_companies WHERE user_id='shared-user' AND company_id=2") == "1"
    assert scalar(rs_url, "SELECT count(*) FROM team_members WHERE user_id='shared-user' AND team_id=20") == "1"
    assert request(rs_base, "DELETE", "/api/v1/members/shared-user", tokens["admin-alpha"], "company-alpha")[0] == 404
    assert request(rs_base, "GET", "/api/v1/search/?q=Alpha", tokens["shared"], "company-beta")[0] == 200
    print("OK DELETE /api/v1/members/{user_id}: 401/403/404, atomic audit+rollback, single-company delete, and multi-company isolation")

    # ------------------------------------------------------------------
    # 4. POST /api/v1/admin/companies/
    # ------------------------------------------------------------------
    company_payload = {
        "slug": "nova_empresa",
        "name": "Nova Empresa Ltda",
        "trading_name": "Nova",
        "erp_server": "127.0.0.1",
        "erp_database": "AmbarNova",
        "erp_user": "erp_nova",
        "erp_password": ERP_SECRET_PASS,
    }
    assert request(py_base, "POST", "/api/v1/admin/companies/", None, "company-alpha", company_payload)[0] == 401
    assert request(rs_base, "POST", "/api/v1/admin/companies/", None, "company-alpha", company_payload)[0] == 401
    assert request(py_base, "POST", "/api/v1/admin/companies/", tokens["common"], "company-alpha", company_payload)[0] == 403
    assert request(rs_base, "POST", "/api/v1/admin/companies/", tokens["common"], "company-alpha", company_payload)[0] == 403
    # Rust rejects non-superuser legacy company admin; Python RequirePermission allows company admin
    assert request(rs_base, "POST", "/api/v1/admin/companies/", tokens["admin-alpha"], "company-alpha", company_payload)[0] == 403
    assert request(rs_base, "POST", "/api/v1/admin/companies/", tokens["super"], "company-inactive", company_payload)[0] == 403
    assert request(py_base, "POST", "/api/v1/admin/companies/", tokens["super"], "company-alpha", {})[0] == 400
    assert request(rs_base, "POST", "/api/v1/admin/companies/", tokens["super"], "company-alpha", {})[0] == 400

    # Rollback on audit failure
    rb_company = dict(company_payload, slug="rollback_co")
    py_rb_co = request(py_base, "POST", "/api/v1/admin/companies/", tokens["super"], "company-alpha", rb_company, {"x-request-id": "force-audit-failure"})
    rs_rb_co = request(rs_base, "POST", "/api/v1/admin/companies/", tokens["super"], "company-alpha", rb_company, {"x-request-id": "force-audit-failure"})
    assert py_rb_co[0] == 500 and rs_rb_co[0] == 500, (py_rb_co[0], rs_rb_co[0])
    assert scalar(py_url, "SELECT count(*) FROM companies WHERE slug='rollback_co'") == "0"
    assert scalar(rs_url, "SELECT count(*) FROM companies WHERE slug='rollback_co'") == "0"

    # Successful create (even without x-company-slug in Rust!)
    py_co = request(py_base, "POST", "/api/v1/admin/companies/", tokens["super"], "company-alpha", company_payload)
    rs_co = request(rs_base, "POST", "/api/v1/admin/companies/", tokens["super"], None, company_payload)
    assert py_co[0] == 200 and rs_co[0] == 200, (py_co, rs_co)
    for field in ("id", "slug", "name", "trading_name", "erp_server", "erp_database", "erp_user", "erp_driver", "schema_name", "is_active"):
        assert py_co[2][field] == rs_co[2][field], (field, py_co[2], rs_co[2])
    assert ERP_SECRET_PASS not in json.dumps(rs_co[2]), "erp_password leaked in Rust response"
    new_company_id = int(rs_co[2]["id"])
    for db_url in (py_url, rs_url):
        assert scalar(db_url, "SELECT count(*) FROM companies WHERE slug='nova_empresa' AND schema_name='company_nova_empresa'") == "1"
        audit_row = scalar(db_url, f"SELECT changes_json FROM audit_events WHERE action='organization.company_created' AND company_id={new_company_id}")
        assert ERP_SECRET_PASS not in audit_row and '"erp_credentials_present": true' in audit_row.replace('":', '": '), (db_url, audit_row)
    # Duplicate slug -> 400 in Python, 409 in Rust
    assert request(py_base, "POST", "/api/v1/admin/companies/", tokens["super"], "company-alpha", company_payload)[0] == 400
    assert request(rs_base, "POST", "/api/v1/admin/companies/", tokens["super"], "company-alpha", company_payload)[0] == 409
    print("OK POST /api/v1/admin/companies/: 401/403/400/409, superuser guard, audit without secret leak, rollback")

    # ------------------------------------------------------------------
    # 5. POST /api/v1/admin/companies/{company_id}/users
    # ------------------------------------------------------------------
    assign_url = f"/api/v1/admin/companies/{new_company_id}/users"
    assign_payload = {"user_id": "target-link-user", "role": "admin"}
    assert request(py_base, "POST", assign_url, None, "company-alpha", assign_payload)[0] == 401
    assert request(rs_base, "POST", assign_url, None, "company-alpha", assign_payload)[0] == 401
    assert request(py_base, "POST", assign_url, tokens["common"], "company-alpha", assign_payload)[0] == 403
    assert request(rs_base, "POST", assign_url, tokens["common"], "company-alpha", assign_payload)[0] == 403
    # Rust blocks non-superuser company-alpha admin from assigning users across companies or in /admin/companies
    assert request(rs_base, "POST", assign_url, tokens["admin-alpha"], "company-alpha", assign_payload)[0] == 403
    assert request(rs_base, "POST", "/api/v1/admin/companies/1/users", tokens["admin-alpha"], "company-alpha", assign_payload)[0] == 403
    # Nonexistent company -> 404
    assert request(py_base, "POST", "/api/v1/admin/companies/99999/users", tokens["super"], "company-alpha", assign_payload)[0] == 404
    assert request(rs_base, "POST", "/api/v1/admin/companies/99999/users", tokens["super"], "company-alpha", assign_payload)[0] == 404
    # Nonexistent user -> 404 in Rust
    assert request(rs_base, "POST", assign_url, tokens["super"], "company-alpha", {"user_id": "no-such-user", "role": "user"})[0] == 404

    # Rollback on audit failure
    py_rb_as = request(py_base, "POST", assign_url, tokens["super"], "company-alpha", assign_payload, {"x-request-id": "force-audit-failure"})
    rs_rb_as = request(rs_base, "POST", assign_url, tokens["super"], "company-alpha", assign_payload, {"x-request-id": "force-audit-failure"})
    assert py_rb_as[0] == 500 and rs_rb_as[0] == 500, (py_rb_as[0], rs_rb_as[0])
    assert scalar(py_url, f"SELECT count(*) FROM user_companies WHERE user_id='target-link-user' AND company_id={new_company_id}") == "0"
    assert scalar(rs_url, f"SELECT count(*) FROM user_companies WHERE user_id='target-link-user' AND company_id={new_company_id}") == "0"

    # Successful user link (and superuser sending x-company-slug=company-alpha while linking to new_company_id)
    py_as = request(py_base, "POST", assign_url, tokens["super"], "company-alpha", assign_payload)
    rs_as = request(rs_base, "POST", assign_url, tokens["super"], "company-alpha", assign_payload)
    assert py_as[0] == 200 and py_as[2] == {"message": "Usuário vinculado com sucesso"}, py_as
    assert rs_as[0] == 200 and rs_as[2] == {"message": "Usuário vinculado com sucesso"}, rs_as
    for db_url in (py_url, rs_url):
        assert scalar(db_url, f"SELECT role FROM user_companies WHERE user_id='target-link-user' AND company_id={new_company_id}") == "admin"
        assert scalar(db_url, f"SELECT count(*) FROM audit_events WHERE action='organization.access_granted' AND company_id={new_company_id} AND entity_id='target-link-user:{new_company_id}'") == "1"
    # Duplicate link -> 400 in Python, 409 in Rust
    assert request(py_base, "POST", assign_url, tokens["super"], "company-alpha", assign_payload)[0] == 400
    assert request(rs_base, "POST", assign_url, tokens["super"], "company-alpha", assign_payload)[0] == 409
    # Linked user can now access the newly provisioned company (200), still denied in company-beta (403)
    assert request(rs_base, "GET", "/api/v1/search/?q=Alpha", tokens["target-link"], "nova_empresa")[0] == 200
    assert request(rs_base, "GET", "/api/v1/search/?q=Alpha", tokens["target-link"], "company-beta")[0] == 403
    print("OK POST /api/v1/admin/companies/{company_id}/users: 401/403/404/409, audit+rollback, tenant access granted")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="Usa um executavel Rust ja compilado")
    args = parser.parse_args()

    verify_inventory_detection()

    rust_bin = (args.rust_bin or RUST_PROJECT / "target" / "debug" / "pareto-sales-api.exe").resolve()
    if args.rust_bin and not rust_bin.is_file():
        parser.error(f"Executavel Rust nao encontrado: {rust_bin}")
    if not args.rust_bin:
        subprocess.run(
            ["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"],
            cwd=RUST_PROJECT,
            check=True,
        )

    for exe in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe"):
        if not (PG_BIN / exe).is_file():
            raise SystemExit(f"PostgreSQL 18 nao encontrado: {PG_BIN / exe}")
    if not PYTHON.is_file():
        raise SystemExit(f"Python do backend nao encontrado: {PYTHON}")

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    numbers = key.public_key().public_numbers()
    jwks = json.dumps(
        {
            "keys": [
                {
                    "kty": "RSA",
                    "use": "sig",
                    "alg": "RS256",
                    "kid": KID,
                    "n": b64(numbers.n.to_bytes((numbers.n.bit_length() + 7) // 8, "big")),
                    "e": b64(numbers.e.to_bytes((numbers.e.bit_length() + 7) // 8, "big")),
                }
            ]
        }
    ).encode()

    jwks_port = free_port()
    pg_port = free_port()
    issuer = f"http://127.0.0.1:{jwks_port}"

    class JWKSHandler(BaseHTTPRequestHandler):
        def do_GET(self):  # noqa: N802
            if self.path != "/.well-known/jwks.json":
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(jwks)))
            self.end_headers()
            self.wfile.write(jwks)

        def log_message(self, *_args):
            pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), JWKSHandler)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()

    temp = Path(tempfile.mkdtemp(prefix="pareto-org-admin-infra-"))
    processes: list[subprocess.Popen[bytes]] = []
    pg_started = False
    try:
        subprocess.run(
            [str(PG_BIN / "initdb.exe"), "-D", str(temp / "data"), "-U", "postgres", "--auth=trust"],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        subprocess.run(
            [
                str(PG_BIN / "pg_ctl.exe"),
                "-D",
                str(temp / "data"),
                "-o",
                f"-h 127.0.0.1 -p {pg_port}",
                "-l",
                str(temp / "postgres.log"),
                "start",
            ],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        pg_started = True

        db_urls: list[str] = []
        for db in ("org_admin_infra_python", "org_admin_infra_rust"):
            subprocess.run(
                [str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", db],
                check=True,
                stdout=subprocess.DEVNULL,
            )
            url = f"postgresql://postgres@127.0.0.1:{pg_port}/{db}"
            bootstrap_db(url)
            db_urls.append(url)

        now = datetime.now(timezone.utc)
        subs = {
            "super": "super-sub",
            "admin-alpha": "admin-alpha-sub",
            "common": "common-alpha-sub",
            "shared": "shared-sub",
            "target-link": "target-link-sub",
            "unlinked": "unlinked-sub",
        }
        tokens = {
            name: jwt.encode(
                {"sub": sub, "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)},
                key,
                algorithm="RS256",
                headers={"kid": KID},
            )
            for name, sub in subs.items()
        }

        ports = (free_port(), free_port())
        for runtime, db_url, http_port in zip(("python", "rust"), db_urls, ports):
            env = os.environ.copy() | {
                "DATABASE_URL": db_url,
                "CLERK_ISSUER": issuer,
                "CLERK_JWKS_URL": f"{issuer}/.well-known/jwks.json",
                "ENV": "test",
                "SECRET_KEY": "local-org-admin-infra-parity-only",
                "BIND_ADDR": f"127.0.0.1:{http_port}",
            }
            if runtime == "python":
                env["PYTHONPATH"] = str(ROOT / "backend")
                cmd = [
                    str(PYTHON),
                    "-m",
                    "uvicorn",
                    "app.main:app",
                    "--host",
                    "127.0.0.1",
                    "--port",
                    str(http_port),
                    "--lifespan",
                    "off",
                ]
                cwd = ROOT / "backend"
            else:
                cmd = [str(rust_bin)]
                cwd = RUST_PROJECT
            log_path = temp / f"{runtime}.log"
            with log_path.open("w", encoding="utf-8") as log:
                process = subprocess.Popen(cmd, cwd=cwd, env=env, stdout=log, stderr=subprocess.STDOUT)
            processes.append(process)
            wait_ready(f"http://127.0.0.1:{http_port}/health", process, runtime, log_path)

        bases = (f"http://127.0.0.1:{ports[0]}", f"http://127.0.0.1:{ports[1]}")
        run_cases(bases, db_urls, tokens)
        print("OK ALL 8 ROUTES: DELETE /members/{user_id}, POST /admin/companies/, POST /admin/companies/{company_id}/users, GET /search/, HEAD /api/v1/openapi.json, /docs, /docs/oauth2-redirect, /redoc")
        return 0
    finally:
        for process in processes:
            process.terminate()
        for process in processes:
            try:
                process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait(timeout=10)
        jwks_server.shutdown()
        jwks_server.server_close()
        if pg_started:
            subprocess.run(
                [str(PG_BIN / "pg_ctl.exe"), "-D", str(temp / "data"), "-m", "immediate", "stop"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        shutil.rmtree(temp, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
