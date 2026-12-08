"""Compare the ads dashboard and by-product endpoints on disposable PostgreSQL 18."""
from __future__ import annotations

import argparse
import base64
import json
import os
import shutil
import socket
import subprocess
import tempfile
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

ROOT = Path(__file__).resolve().parents[2]
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
PG_BIN = Path(r"C:\Program Files\PostgreSQL\18\bin")
FIXTURE = ROOT / "backend-rust" / "paridade" / "fixtures" / "ads_analytics.psql"
ISSUER = ""
KID = "pareto-ads-analytics-parity"


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def b64url(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode()


def request(base: str, token: str | None, path: str, company: str, method="GET", payload=None):
    headers = {"x-company-slug": company, "x-request-id": "ads-analytics-parity"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = None
    if payload is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(payload).encode()
    req = urllib.request.Request(base + path, headers=headers, method=method, data=data)
    try:
        response = urllib.request.urlopen(req, timeout=20)
    except urllib.error.HTTPError as error:
        body = error.read()
        try:
            return error.code, json.loads(body) if body else None
        except ValueError:
            return error.code, body.decode(errors="replace")
    with response:
        body = response.read()
        return response.status, json.loads(body) if body else None


def wait_ready(url: str, process: subprocess.Popen, label: str, log: Path):
    deadline = time.monotonic() + 180
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError(f"{label} exited ({process.returncode}): {log.read_text(errors='replace')[-4000:]}")
        try:
            with urllib.request.urlopen(url, timeout=2):
                return
        except OSError:
            time.sleep(.25)
    raise RuntimeError(f"{label} did not become ready")


def bootstrap(pg_url: str):
    script = r'''import asyncio, os
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlmodel import SQLModel
from app.core.database import register_sqlmodel_metadata
register_sqlmodel_metadata()
async def main():
    url=os.environ['DATABASE_URL'].replace('postgresql://','postgresql+asyncpg://')
    engine=create_async_engine(url)
    async with engine.begin() as c:
        await c.run_sync(SQLModel.metadata.create_all)
        await c.execute(text('CREATE TABLE "user" (id text primary key, name text, nickname text, image text, email text, role text, is_superuser boolean default false)'))
        await c.execute(text('CREATE TABLE account ("accountId" text, "providerId" text, "userId" text)'))
        await c.execute(text("INSERT INTO companies(id,slug,name,erp_server,erp_database,erp_user,erp_password,erp_driver,schema_name,is_active,created_at) VALUES (1,'ads-parity','ADS parity','local','local','local','local','local','public',true,now()),(2,'ads-parity-other','Other ADS parity','local','local','local','local','local','public',true,now())"))
        await c.execute(text("INSERT INTO \"user\"(id,name,email,role,is_superuser) VALUES ('ads-parity-user','ADS parity','ads-parity@example.test','admin',false)"))
        await c.execute(text("INSERT INTO account(\"accountId\",\"providerId\",\"userId\") VALUES ('ads-parity-sub','clerk','ads-parity-user')"))
        await c.execute(text("INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES ('ads-parity-user',1,'admin',true),('ads-parity-user',2,'admin',false)"))
    await engine.dispose()
asyncio.run(main())'''
    env = os.environ.copy()
    env.update(DATABASE_URL=pg_url, PYTHONPATH=str(ROOT / "backend"))
    subprocess.run([str(PYTHON), "-c", script], cwd=ROOT / "backend", env=env, check=True)


def main() -> int:
    global ISSUER
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--weekly", action="store_true", help="also compare the weekly grid")
    parser.add_argument("--bot-reads", action="store_true", help="also compare the Bot marketing reads")
    parser.add_argument("--rust-bin", type=Path, help="use a prebuilt API")
    args = parser.parse_args()
    if not PYTHON.is_file() or not FIXTURE.is_file() or any(not (PG_BIN / x).is_file() for x in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe")):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")
    pg_port, jwks_port, py_port, rs_port = (free_port() for _ in range(4))
    ISSUER = f"http://127.0.0.1:{jwks_port}"
    jwks_url = ISSUER + "/.well-known/jwks.json"
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    numbers = key.public_key().public_numbers()
    jwks = json.dumps({"keys": [{"kty": "RSA", "use": "sig", "alg": "RS256", "kid": KID,
        "n": b64url(numbers.n.to_bytes((numbers.n.bit_length() + 7) // 8, "big")),
        "e": b64url(numbers.e.to_bytes((numbers.e.bit_length() + 7) // 8, "big"))}]}).encode()

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            body = jwks if self.path == "/.well-known/jwks.json" else b"{}"
            self.send_response(200 if self.path == "/.well-known/jwks.json" else 404)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            if self.path == "/.well-known/jwks.json": self.wfile.write(body)
        def log_message(self, *_): pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), Handler)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
    scratch = Path(tempfile.mkdtemp(prefix="pareto-ads-analytics-parity-"))
    pg_started = False
    processes = []
    failures = 0
    try:
        subprocess.run([str(PG_BIN / "initdb.exe"), "-D", str(scratch / "data"), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch / "postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        names = ("ads_analytics_python", "ads_analytics_rust")
        for name in names: subprocess.run([str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", name], check=True)
        urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in names)
        for url in urls:
            bootstrap(url)
            subprocess.run([str(PG_BIN / "psql.exe"), url, "-v", "ON_ERROR_STOP=1", "-f", str(FIXTURE)], check=True, stdout=subprocess.DEVNULL)
            if args.bot_reads:
                for table in ("ads_product_groups", "ads_product_group_items"):
                    sql(url, f"UPDATE {table} SET created_at='2026-01-01 00:00:00',updated_at='2026-01-01 00:00:00'")

        now = datetime.now(timezone.utc)
        token = jwt.encode({"sub": "ads-parity-sub", "iss": ISSUER, "iat": now, "exp": now + timedelta(minutes=30)}, key, algorithm="RS256", headers={"kid": KID})
        common = os.environ.copy()
        common.update(CLERK_ISSUER=ISSUER, CLERK_JWKS_URL=jwks_url, ENV="test", SECRET_KEY="ads-parity-only")
        if args.bot_reads:
            common.update(PARETO_MCP_OAUTH_CLIENT_ID="ads-parity-client",
                          PARETO_MCP_OAUTH_ALLOW_DYNAMIC_CLIENTS="false",
                          PARETO_MCP_HTTP_RESOURCE_URL=ISSUER + "/mcp")
        pyenv = common | {"DATABASE_URL": urls[0], "BIND_ADDR": f"127.0.0.1:{py_port}", "PYTHONPATH": str(ROOT / "backend")}
        rsenv = common | {"DATABASE_URL": urls[1], "BIND_ADDR": f"127.0.0.1:{rs_port}"}
        cargo_home = ROOT / ".cargo-vendas"
        rustup_home = ROOT / ".rustup-vendas"
        if cargo_home.is_dir(): rsenv["CARGO_HOME"] = str(cargo_home)
        if rustup_home.is_dir(): rsenv["RUSTUP_HOME"] = str(rustup_home)
        if args.rust_bin:
            rust_exe = args.rust_bin.resolve(strict=True)
        else:
            subprocess.run(["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"], cwd=ROOT / "backend-rust", env=rsenv, check=True)
            rust_exe = ROOT / "backend-rust" / "target" / "debug" / "pareto-sales-api.exe"
        rust_log = scratch / "rust.log"
        log_handle = rust_log.open("w", encoding="utf-8")
        processes.append(subprocess.Popen([str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "critical"], cwd=ROOT / "backend", env=pyenv, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
        processes.append(subprocess.Popen([str(rust_exe)], cwd=ROOT / "backend-rust", env=rsenv, stdout=log_handle, stderr=log_handle))
        wait_ready(f"http://127.0.0.1:{py_port}/health", processes[0], "Python", scratch / "python.log")
        wait_ready(f"http://127.0.0.1:{rs_port}/health", processes[1], "Rust", rust_log)
        bases = (f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rs_port}")
        cases = (
            ("dashboard company 1", "ads-parity", "/api/v1/ads/dashboard?start_date=2026-01-01&end_date=2026-01-31", "object", 25.0),
            ("by product company 1", "ads-parity", "/api/v1/ads/by-product?start_date=2026-01-01&end_date=2026-01-31", "list", 25.0),
            ("dashboard company 2", "ads-parity-other", "/api/v1/ads/dashboard?start_date=2026-01-01&end_date=2026-01-31", "object", 999.0),
            ("by product company 2", "ads-parity-other", "/api/v1/ads/by-product?start_date=2026-01-01&end_date=2026-01-31", "list", 999.0),
            ("empty dashboard", "ads-parity", "/api/v1/ads/dashboard?start_date=2026-01-06&end_date=2026-01-31", "empty_object", 0.0),
            ("empty by product", "ads-parity", "/api/v1/ads/by-product?start_date=2026-01-06&end_date=2026-01-31", "empty_list", 0.0),
        )
        for label, company, path, shape, expected_spent in cases:
            py = request(bases[0], token, path, company)
            rust = request(bases[1], token, path, company)
            if py != rust:
                print(f"DIFF {label}: Python={py} Rust={rust}")
                failures += 1
            elif py[0] != 200:
                print(f"FAIL {label}: HTTP {py[0]} {py[1]}")
                failures += 1
            elif shape == "object" and py[1].get("total_spent", 0) <= 0:
                print(f"FAIL {label}: expected spend metrics, got {py[1]}")
                failures += 1
            elif shape == "object" and py[1].get("total_spent") != expected_spent:
                print(f"FAIL {label}: expected tenant spend {expected_spent}, got {py[1].get('total_spent')}")
                failures += 1
            elif shape == "object" and company == "ads-parity" and py[1].get("shopee_reported_revenue") != 100:
                print(f"FAIL {label}: expected group-attributed ADS revenue 100, got {py[1].get('shopee_reported_revenue')}")
                failures += 1
            elif shape == "list" and not py[1]:
                print(f"FAIL {label}: expected product rows")
                failures += 1
            elif shape == "list" and sum(row["total_spent"] for row in py[1]) != expected_spent:
                print(f"FAIL {label}: expected tenant product spend {expected_spent}, got {py[1]}")
                failures += 1
            elif shape == "list" and company == "ads-parity" and not any(row["revenue"] == 100 for row in py[1]):
                print(f"FAIL {label}: expected SKU revenue 100, got {py[1]}")
                failures += 1
            elif shape == "empty_object" and (py[1].get("total_spent") != 0 or py[1].get("total_sales_revenue") != 0):
                print(f"FAIL {label}: expected zero metrics, got {py[1]}")
                failures += 1
            elif shape == "empty_list" and py[1] != []:
                print(f"FAIL {label}: expected [], got {py[1]}")
                failures += 1
            else:
                print(f"OK {label}: HTTP 200, {shape}")
        if args.weekly:
            failures += compare_weekly(bases, token)
            failures += compare_weekly_writes(bases, urls, token)
        if args.bot_reads:
            claims = {"sub": "ads-parity-sub", "iss": ISSUER, "iat": now,
                      "exp": now + timedelta(minutes=30), "client_id": "ads-parity-client",
                      "aud": ISSUER + "/mcp"}
            oauth = {
                scope: jwt.encode(claims | {"scope": scope}, key, algorithm="RS256", headers={"kid": KID})
                for scope in ("pareto:read", "pareto:write")
            }
            failures += compare_bot_reads(bases, token, oauth)
        print(f"ADS analytics HTTP parity failures: {failures}")
        if failures: print("RUST LOG:", rust_log.read_text(encoding="utf-8", errors="replace")[-6000:])
        return int(bool(failures))
    finally:
        for process in reversed(processes):
            if process.poll() is None:
                process.terminate()
                try: process.wait(timeout=10)
                except subprocess.TimeoutExpired: process.kill()
        if pg_started: subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-m", "fast", "stop"], check=False, stdout=subprocess.DEVNULL)
        jwks_server.shutdown()
        jwks_server.server_close()
        try: log_handle.close()
        except UnboundLocalError: pass
        shutil.rmtree(scratch, ignore_errors=True)


def compare_bot_reads(bases, token, oauth):
    prefix = "/api/v1/bot-query/marketing/"
    period = "?start_date=2026-01-01&end_date=2026-01-31"
    paths = ("dashboard" + period, "grid" + period + "&include_daily=false", "groups?include_items=true")
    failures = 0
    for path in paths:
        cases = (
            ("session", token, "ads-parity", 200),
            ("OAuth read", oauth["pareto:read"], "ads-parity-other", 200),
            ("OAuth write without read", oauth["pareto:write"], "ads-parity", 403),
            ("unauthenticated", None, "ads-parity", 401),
            ("unknown company", token, "ads-parity-not-allowed", 403),
        )
        for label, bearer, company, expected in cases:
            python, rust = (request(base, bearer, prefix + path, company) for base in bases)
            statuses = python[0], rust[0]
            diff = first_difference(python[1], rust[1]) if statuses == (200, 200) else None
            if statuses != (expected, expected) or diff:
                print(f"FAIL Bot {path} {label}: expected HTTP {expected}, got {statuses}, payload difference={diff}")
                failures += 1
            else:
                print(f"OK Bot {path} {label}: HTTP {expected}")
    return failures


def compare_weekly(bases: tuple[str, str], token: str) -> int:
    grid = "/api/v1/ads/spend/weekly-grid"
    week = f"{grid}?week_start_date=2026-01-05"
    cases = (
        ("week with linked SKUs", "ads-parity", week, 200, 25),
        ("week across tenants", "ads-parity-other", week, 200, 999),
        ("filter by secondary member", "ads-parity", f"{week}&product_sku=SKU-ADS-B", 200, 25),
        ("unknown SKU", "ads-parity", f"{week}&product_sku=missing", 200, 0),
        ("week without spend", "ads-parity", f"{grid}?week_start_date=2026-01-12", 200, 0),
        ("overlapping dates", "ads-parity", f"{grid}/range?start_date=2026-01-06&end_date=2026-01-13", 200, 25),
        ("invalid week", "ads-parity", f"{grid}?week_start_date=invalid", 400, None),
        ("inverted range", "ads-parity", f"{grid}/range?start_date=2026-01-13&end_date=2026-01-06", 400, None),
    )
    failures = 0
    for label, company, path, status, spend in cases:
        py, rust = (request(base, token, path, company) for base in bases)
        if py != rust or py[0] != status:
            print(f"DIFF {label}: HTTP Python={py[0]} Rust={rust[0]} ({first_difference(py[1], rust[1])})")
            failures += 1
        elif spend is not None and (
            sum(row["weekly_spent"] for row in py[1]) != spend
            or any(len(row["days"]) != 7 for row in py[1])
            or (spend == 0 and py[1])
        ):
            print(f"FAIL {label}: unexpected spend or shape")
            failures += 1
        else:
            print(f"OK {label}: HTTP {status}, weekly_spent={spend}")
    return failures


def first_difference(py, rust, path="$") -> str | None:
    if py == rust:
        return None
    if isinstance(py, dict) and isinstance(rust, dict) and py.keys() == rust.keys():
        for key, value in py.items():
            if difference := first_difference(value, rust[key], f"{path}.{key}"):
                return difference
    if isinstance(py, list) and isinstance(rust, list) and len(py) == len(rust):
        for index, (left, right) in enumerate(zip(py, rust)):
            if difference := first_difference(left, right, f"{path}[{index}]"):
                return difference
    return f"{path}: Python={repr(py)[:240]} Rust={repr(rust)[:240]}"


def sql(url: str, query: str) -> str:
    return subprocess.check_output(
        [str(PG_BIN / "psql.exe"), url, "-v", "ON_ERROR_STOP=1", "-qAt", "-c", query],
        text=True,
    ).strip()


def compare_weekly_writes(bases, urls, token) -> int:
    endpoint = "/api/v1/ads/spend/weekly"
    company = "ads-parity"
    payload = {"product_sku": " SKU-ADS-A ", "ads_group_id": 1, "channel": "SHOPEE",
               "week_start_date": "2026-01-05T00:00:00", "orders_with_ads": 14, "total_orders": 28}
    failures = 0
    denied = tuple(request(base, token, endpoint, company, "POST", payload) for base in bases)
    if denied[0] != denied[1] or denied[0][0] != 403:
        print(f"DIFF weekly write without explicit capability: {denied}")
        failures += 1
    else:
        print("OK weekly write requires the explicit capability")
    for url in urls:
        sql(url, """INSERT INTO access_capabilities(id,key,resource,action,is_sensitive,created_at,updated_at)
                  VALUES (1,'marketing.ads_spend_manage','marketing','ads_spend_manage',false,now(),now());
                  INSERT INTO access_roles(id,company_id,slug,name,default_scope,is_system,is_active,created_at,updated_at)
                  VALUES (1,1,'ads-manager','ADS Manager','company',false,true,now(),now());
                  INSERT INTO access_role_capabilities(role_id,capability_id,created_at) VALUES (1,1,now());
                  INSERT INTO user_access_role_assignments(company_id,user_id,role_id,is_active,created_at,updated_at)
                  VALUES (1,'ads-parity-user',1,true,now(),now());""")
        sql(url, "SELECT setval(pg_get_serial_sequence('ad_spend','id'), (SELECT max(id) FROM ad_spend))")
        sql(url, "UPDATE ad_spend SET ads_category='MANUAL' WHERE id=1")
        sql(url, """INSERT INTO ad_spend(company_id,product_sku,channel,spend_date,ads_category,
                  budget,spent,orders_with_ads,total_orders,impressions,clicks,revenue,items_sold,
                  add_to_cart,import_managed,created_at,updated_at)
                  VALUES (1,'SKU-BLOCKED','SHOPEE','2026-01-14','DIARIO',1,2,0,0,0,0,0,0,0,true,now(),now())""")
    delete = endpoint + "?product_sku=SKU-ADS-A&channel=SHOPEE&week_start_date=2026-01-05&ads_group_id=1"
    cases = (
        ("create week", "POST", endpoint, payload, 200, lambda rows: (
            len(rows) == 7 and rows[0]["spent"] == 20 and rows[0]["orders_with_ads"] == 1
            and all(row["orders_with_ads"] == 2 and row["total_orders"] == 4 for row in rows[1:])
        )),
        ("repeat preserves the daily counts", "POST", endpoint, payload | {"orders_with_ads": 70}, 200,
         lambda rows: len(rows) == 7 and all(row["orders_with_ads"] == 2 for row in rows[1:])),
        ("import-managed rollback", "POST", endpoint, payload | {"product_sku": "SKU-BLOCKED",
         "ads_group_id": None, "week_start_date": "2026-01-12"}, 400, None),
    )
    for label, method, path, body, status, verify in cases:
        py, rust = (request(base, token, path, company, method, body) for base in bases)
        if py != rust or py[0] != status or (verify and not verify(rust[1])):
            print(f"DIFF {label}: HTTP Python={py[0]} Rust={rust[0]} ({first_difference(py[1], rust[1])})")
            failures += 1
        else:
            print(f"OK {label}: HTTP {status}")
    persisted_query = """SELECT
      (SELECT count(*) FROM ad_spend WHERE company_id=1 AND ads_group_id=1),
      (SELECT count(*) FROM ad_spend WHERE company_id=1 AND product_sku='SKU-BLOCKED'),
      (SELECT ads_category FROM ad_spend WHERE id=1),
      (SELECT real_ads_cost FROM sales WHERE id=1),
      (SELECT count(*) FROM audit_events WHERE action='sales.ad_spend_week_updated')"""
    actual = tuple(sql(url, persisted_query) for url in urls)
    expected = "7|1|MANUAL|20.00|2"
    if actual != (expected, expected):
        print(f"DIFF persisted spend, allocation and audit: {actual}")
        failures += 1
    else:
        print("OK persisted spend, allocation and audit")
    denied_group = request(bases[1], token, endpoint, company, "POST", payload | {"ads_group_id": 2})
    anonymous = request(bases[1], None, endpoint, company, "POST", payload)
    if denied_group[0] != 404 or anonymous[0] != 401:
        print(f"FAIL weekly group scope/authentication: {denied_group[0]}/{anonymous[0]}")
        failures += 1
    else:
        print("OK weekly group scope and authentication")
    for expected_count in (7, 0):
        expected_body = (200, {"ok": True, "deleted_count": expected_count})
        actual = tuple(request(base, token, delete, company, "DELETE") for base in bases)
        if actual != (expected_body, expected_body):
            print(f"DIFF scoped deletion: {actual}")
            failures += 1
        else:
            print(f"OK scoped deletion: {expected_count} rows")
    query_after_delete = """SELECT
      (SELECT count(*) FROM ad_spend WHERE id IN (2,3)),
      (SELECT count(*) FROM audit_events WHERE action='sales.ad_spend_week_deleted')"""
    actual = tuple(sql(url, query_after_delete) for url in urls)
    if actual != ("2|2", "2|2"):
        print(f"DIFF remaining tenant/SKU rows and audit: {actual}")
        failures += 1
    return failures


if __name__ == "__main__": raise SystemExit(main())
