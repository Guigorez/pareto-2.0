"""Compare import costs, NCM and Siscomex on disposable PostgreSQL 18."""
from __future__ import annotations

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
COMPANY = "purchase-costs-parity"
OTHER_COMPANY = "purchase-costs-other"
KID = "pareto-purchase-costs-parity"


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def request(base: str, token: str | None, path: str, method="GET", payload=None, company=COMPANY):
    raw = None if payload is None else json.dumps(payload).encode()
    headers = {"x-company-slug": company, "Content-Type": "application/json", "x-request-id": "purchase-costs-parity"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(base + path, data=raw, method=method, headers=headers)
    try:
        response = urllib.request.urlopen(req, timeout=15)
    except urllib.error.HTTPError as error:
        body = error.read()
        try:
            decoded = json.loads(body) if body else None
        except json.JSONDecodeError:
            decoded = body.decode(errors="replace")
        return error.code, decoded
    with response:
        body = response.read()
        return response.status, json.loads(body) if body else None


def wait_ready(url: str, process: subprocess.Popen, label: str, log: Path):
    deadline = time.monotonic() + 180
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError(f"{label} exited ({process.returncode}): {log.read_text(errors='replace')[-5000:]}")
        try:
            with urllib.request.urlopen(url, timeout=2):
                return
        except OSError:
            time.sleep(.25)
    raise RuntimeError(f"{label} not ready: {url}")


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
        await c.execute(text("INSERT INTO companies(id,slug,name,erp_server,erp_database,erp_user,erp_password,erp_driver,schema_name,is_active,created_at) VALUES (1,:slug,'Purchase costs parity','local','local','local','local','local','public',true,now()),(2,:other,'Purchase costs other','local','local','local','local','local','public',true,now())"), {'slug':os.environ['PURCHASE_COMPANY'], 'other':os.environ['PURCHASE_OTHER_COMPANY']})
        await c.execute(text('INSERT INTO "user"(id,name,email,role,is_superuser) VALUES (\'cost-manager\',\'Cost Manager\',\'manager@example.test\',\'procurement\',false),(\'cost-reader\',\'Cost Reader\',\'reader@example.test\',\'viewer\',false),(\'other-reader\',\'Other Reader\',\'other@example.test\',\'viewer\',false)'))
        await c.execute(text('INSERT INTO account("accountId","providerId","userId") VALUES (\'cost-manager-sub\',\'clerk\',\'cost-manager\'),(\'cost-reader-sub\',\'clerk\',\'cost-reader\'),(\'other-reader-sub\',\'clerk\',\'other-reader\')'))
        await c.execute(text("INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES ('cost-manager',1,'user',true),('cost-reader',1,'user',true),('other-reader',2,'user',true)"))
        await c.execute(text("INSERT INTO access_capabilities(key,resource,action,is_sensitive,created_at,updated_at) VALUES ('procurement.taxes_manage','procurement','taxes_manage',false,now(),now())"))
        await c.execute(text("INSERT INTO access_roles(id,company_id,slug,name,default_scope,is_system,is_active,created_at,updated_at) VALUES (1,1,'cost-manager','Cost Manager','company',true,true,now(),now())"))
        await c.execute(text("INSERT INTO access_role_capabilities(role_id,capability_id,created_at) SELECT 1,id,now() FROM access_capabilities WHERE key='procurement.taxes_manage'"))
        await c.execute(text("INSERT INTO user_access_role_assignments(company_id,user_id,role_id,is_active,created_at,updated_at) VALUES (1,'cost-manager',1,true,now(),now())"))
        await c.execute(text("INSERT INTO purchase_import_cost(id,name,value,is_percentage,currency,description) VALUES (1,'Default freight',0,false,'BRL',NULL),(2,'Insurance',12.34,true,'USD','seed')"))
        await c.execute(text("INSERT INTO purchase_siscomex_tax(num_ncms,value) VALUES (2,29.43),(1,18.75)"))
        await c.execute(text("INSERT INTO purchase_ncm_tax(company_id,ncm_code,ii_rate,ipi_rate,pis_rate,cofins_rate,icms_rate,description) VALUES (2,'11111111',7,0,0,0,0,'Other company'),(1,'33333333',0,0,0,0,0,'Conflict')"))
    from sqlmodel.ext.asyncio.session import AsyncSession
    from app.modules.purchase.models import PurchaseItem
    async with AsyncSession(engine) as session:
        for company_id in (1,2):
            session.add(PurchaseItem(company_id=company_id,product_name='NCM parity item',ncm_code='11111111',quantity=1))
        await session.commit()
    await engine.dispose()
asyncio.run(main())'''
    env = os.environ.copy()
    env.update(DATABASE_URL=pg_url, PURCHASE_COMPANY=COMPANY, PURCHASE_OTHER_COMPANY=OTHER_COMPANY, PYTHONPATH=str(ROOT / "backend"))
    subprocess.run([str(PYTHON), "-c", script], cwd=ROOT / "backend", env=env, check=True)


def main() -> int:
    if not PYTHON.is_file() or any(not (PG_BIN / exe).is_file() for exe in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe")):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")
    pg_port, jwks_port, py_port, rs_port = (free_port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    jwks_url = issuer + "/.well-known/jwks.json"
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    numbers = key.public_key().public_numbers()
    jwks = json.dumps({"keys": [{"kty": "RSA", "use": "sig", "alg": "RS256", "kid": KID,
        "n": b64url(numbers.n.to_bytes((numbers.n.bit_length() + 7) // 8, "big")),
        "e": b64url(numbers.e.to_bytes((numbers.e.bit_length() + 7) // 8, "big"))}]}).encode()

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200 if self.path == "/.well-known/jwks.json" else 404)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(jwks)))
            self.end_headers()
            if self.path == "/.well-known/jwks.json":
                self.wfile.write(jwks)
        def log_message(self, *_):
            pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), Handler)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
    scratch = Path(tempfile.mkdtemp(prefix="pareto-purchase-costs-parity-"))
    pg_started = False
    processes: list[subprocess.Popen] = []
    log_handle = None
    failures = 0
    try:
        subprocess.run([str(PG_BIN / "initdb.exe"), "-D", str(scratch / "data"), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch / "postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        names = ("purchase_costs_python", "purchase_costs_rust")
        for name in names:
            subprocess.run([str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", name], check=True)
        urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in names)
        for url in urls:
            bootstrap(url)
        now = datetime.now(timezone.utc)
        subjects = ("cost-manager-sub", "cost-reader-sub", "other-reader-sub")
        tokens = {sub: jwt.encode({"sub": sub, "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)}, key, algorithm="RS256", headers={"kid": KID}) for sub in subjects}
        common = os.environ.copy()
        common.update(CLERK_ISSUER=issuer, CLERK_JWKS_URL=jwks_url, ENV="test", SECRET_KEY="purchase-costs-parity-only")
        pyenv = common | {"DATABASE_URL": urls[0], "BIND_ADDR": f"127.0.0.1:{py_port}", "PYTHONPATH": str(ROOT / "backend")}
        rsenv = common | {"DATABASE_URL": urls[1], "BIND_ADDR": f"127.0.0.1:{rs_port}"}
        cargo_home = ROOT / ".cargo-vendas"
        rustup_home = ROOT / ".rustup-vendas"
        if cargo_home.is_dir(): rsenv["CARGO_HOME"] = str(cargo_home)
        if rustup_home.is_dir(): rsenv["RUSTUP_HOME"] = str(rustup_home)
        log_path = scratch / "rust.log"
        log_handle = log_path.open("w", encoding="utf-8")
        subprocess.run(["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"], cwd=ROOT / "backend-rust", env=rsenv, check=True)
        rust_exe = ROOT / "backend-rust" / "target" / "debug" / "pareto-sales-api.exe"
        processes.append(subprocess.Popen([str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "critical"], cwd=ROOT / "backend", env=pyenv, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
        processes.append(subprocess.Popen([str(rust_exe)], cwd=ROOT / "backend-rust", env=rsenv, stdout=log_handle, stderr=log_handle))
        wait_ready(f"http://127.0.0.1:{py_port}/health", processes[0], "Python", scratch / "python.log")
        wait_ready(f"http://127.0.0.1:{rs_port}/health", processes[1], "Rust", log_path)
        bases = (f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rs_port}")

        def both(label, path, method="GET", payload=None, token="cost-manager-sub", expected=200, company=COMPANY):
            nonlocal failures
            py = request(bases[0], tokens.get(token) if token else None, path, method, payload, company)
            rs = request(bases[1], tokens.get(token) if token else None, path, method, payload, company)
            if py != rs:
                print(f"DIFF {label}: Python={py} Rust={rs}")
                failures += 1
            elif py[0] != expected:
                print(f"FAIL {label}: HTTP {py[0]} expected {expected}: {py[1]}")
                failures += 1
            else:
                print(f"OK {label}: HTTP {py[0]}")
            return py

        path = "/api/v1/purchase/costs"
        both("authentication required", path, token=None, expected=401)
        listed = both("list with authenticated read-only identity", path, token="cost-reader-sub")
        if listed[1] and listed[1][0] != {"id": 1, "name": "Default freight", "value": 0.0, "is_percentage": False, "currency": "BRL", "description": None}:
            print(f"FAIL defaults/absence response: {listed[1][0]}"); failures += 1
        both("list is shared across companies per Python schema", path, token="other-reader-sub", company=OTHER_COMPANY)
        both("company context denied", path, token="cost-manager-sub", expected=403, company="unknown-purchase-company")
        both("write denied without taxes_manage", path + "/1", "PUT", {"value": 5.5}, "cost-reader-sub", 403)
        both("other-company write denied without local grant", path + "/1", "PUT", {"value": 5.5}, "other-reader-sub", 403, OTHER_COMPANY)
        both("cross-company header denied", path + "/1", "PUT", {"value": 5.5}, "cost-manager-sub", 403, OTHER_COMPANY)
        missing = both("missing cost", path + "/9999", "PUT", {"value": 1}, expected=404)
        updated = both("partial update with decimal value", path + "/2", "PUT", {"value": 1234.5678, "description": "revised"})
        if updated[1] and (updated[1]["value"], updated[1]["description"], updated[1]["currency"], updated[1]["is_percentage"]) != (1234.5678, "revised", "USD", True):
            print(f"FAIL partial update/default preservation: {updated[1]}"); failures += 1
        both("repeat update is value-coherent", path + "/2", "PUT", {"value": 1234.5678, "description": "revised"})
        both("invalid numeric value rejected", path + "/2", "PUT", {"value": {"unexpected": True}}, expected=422)
        both("nullable description accepted", path + "/2", "PUT", {"description": None})
        both("required currency null rejected", path + "/2", "PUT", {"currency": None}, expected=500)

        taxes = "/api/v1/purchase/ncms"
        fees = "/api/v1/purchase/siscomex-fees"
        expected_fees = [{"num_ncms":1,"value":18.75},{"num_ncms":2,"value":29.43}]
        for token, company in (("cost-reader-sub", COMPANY), ("other-reader-sub", OTHER_COMPANY)):
            _, fee_rows = both("shared Siscomex rates", fees, token=token, company=company)
            if fee_rows != expected_fees:
                print(f"FAIL Siscomex fixture values: {fee_rows}"); failures += 1
        ncm = {"ncm_code":"11111111","ii_rate":12.3456,"description":"Fixture"}
        both("NCM requires a session", taxes, token=None, expected=401)
        both("NCM write requires its capability", taxes, "POST", ncm, token="cost-reader-sub", expected=403)
        both("NCM create with defaults", taxes, "POST", ncm, expected=201)
        both("duplicate NCM is rejected", taxes, "POST", ncm, expected=400)
        _, other_rows = both("list another company's NCMs", taxes, token="other-reader-sub", company=OTHER_COMPANY)
        if not isinstance(other_rows, list) or len(other_rows) != 1 or other_rows[0].get("ii_rate") != 7:
            print(f"FAIL NCM company isolation: {other_rows}"); failures += 1
        both("NCM rename conflicts with an existing code", taxes + "/11111111", "PUT", {"ncm_code":"33333333"}, expected=400)
        _, renamed = both("NCM rename and partial rate update", taxes + "/11111111", "PUT", {"ncm_code":"22222222","ipi_rate":2.75})
        if not isinstance(renamed, dict) or any(renamed.get(k) != v for k,v in {"ii_rate":12.3456,"ipi_rate":2.75,"description":"Fixture"}.items()):
            print(f"FAIL NCM partial update: {renamed}"); failures += 1
        both("old NCM no longer exists", taxes + "/11111111", "DELETE", expected=404)
        both("delete renamed NCM", taxes + "/22222222", "DELETE", expected=204)
        both("repeat delete reports missing NCM", taxes + "/22222222", "DELETE", expected=404)
        audit_rows = []
        for label, url in zip(("Python","Rust"), urls):
            rows = subprocess.check_output([str(PG_BIN / "psql.exe"),url,"-Atc","SELECT company_id || ':' || ncm_code FROM purchase_item WHERE product_name='NCM parity item' ORDER BY company_id"],text=True).strip()
            if rows.splitlines() != ["1:22222222","2:11111111"]:
                print(f"FAIL {label} NCM rename propagation: {rows}"); failures += 1
            audit = subprocess.check_output([str(PG_BIN / "psql.exe"),url,"-Atc","SELECT COALESCE(json_agg(json_build_object('company',company_id,'actor',actor_id,'action',action,'entity_id',entity_id,'changes',changes_json::jsonb) ORDER BY id),'[]') FROM audit_events WHERE entity_type='ncm_tax'"],text=True)
            audit_rows.append(json.loads(audit))
        if audit_rows[0] != audit_rows[1] or [event["action"] for event in audit_rows[1]] != ["purchase.ncm_created","purchase.ncm_updated","purchase.ncm_deleted"]:
            print(f"FAIL NCM audit: {audit_rows}"); failures += 1
        else:
            print("OK NCM audit and tenant-scoped rename checked on both databases")

        for label, url in zip(("Python", "Rust"), urls):
            conn = f"postgresql://postgres@127.0.0.1:{pg_port}/{url.rsplit('/', 1)[1]}"
            persisted = subprocess.run([str(PG_BIN / "psql.exe"), conn, "-At", "-c", "SELECT value::text || '|' || coalesce(description,'<null>') || '|' || currency || '|' || is_percentage::text FROM purchase_import_cost WHERE id=2"], check=True, capture_output=True, text=True).stdout.strip()
            if persisted != "1234.5678|<null>|USD|true":
                # The null-description write above intentionally clears it.
                print(f"FAIL persisted {label} state: {persisted}"); failures += 1
            audit = subprocess.run([str(PG_BIN / "psql.exe"), conn, "-At", "-c", "SELECT count(*) || '|' || min(company_id)::text || '|' || min(action) FROM audit_events WHERE entity_type='import_cost' AND entity_id='2'"], check=True, capture_output=True, text=True).stdout.strip()
            if audit != "3|1|purchase.import_cost_updated":
                print(f"FAIL audit {label}: {audit}"); failures += 1
            else:
                print(f"OK {label} persistence and audit: {persisted}; {audit}")
        if failures:
            print(f"FAILED {failures} parity assertion(s); disposable cluster at {scratch}")
            return 1
        print("PASS: Python/Rust HTTP and persisted import-cost and tax behavior match on two PostgreSQL 18 databases.")
        return 0
    finally:
        for process in processes:
            process.terminate()
        for process in processes:
            try: process.wait(timeout=10)
            except subprocess.TimeoutExpired: process.kill()
        if log_handle:
            log_handle.close()
        if pg_started:
            subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-m", "immediate", "stop"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        jwks_server.shutdown()
        shutil.rmtree(scratch, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
