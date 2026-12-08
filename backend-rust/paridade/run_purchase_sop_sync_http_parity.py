"""Compare purchase-to-S&OP sync on two disposable PostgreSQL databases."""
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
FIXTURE = Path(__file__).with_name("fixtures") / "sop_sync.psql"
COMPANY = "sop-sync-parity"
OTHER = "sop-sync-other"
KID = "pareto-sop-sync-parity"
PATH = "/api/v1/purchase/sync-to-sop"


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def b64url(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode()


def request(base: str, token: str | None, company: str, payload=None):
    body = None if payload is None else json.dumps(payload).encode()
    headers = {"x-company-slug": company, "Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(base + PATH, data=body, method="POST", headers=headers)
    try:
        response = urllib.request.urlopen(req, timeout=20)
    except urllib.error.HTTPError as error:
        raw = error.read()
        try:
            body = json.loads(raw) if raw else None
        except json.JSONDecodeError:
            body = raw.decode(errors="replace")
        return error.code, body
    with response:
        raw = response.read()
        return response.status, json.loads(raw) if raw else None


def bootstrap(url: str, slug: str, other: str):
    script = r'''import asyncio, os
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlmodel import SQLModel
from app.core.database import register_sqlmodel_metadata
register_sqlmodel_metadata()
async def main():
    engine=create_async_engine(os.environ['DATABASE_URL'].replace('postgresql://','postgresql+asyncpg://'))
    async with engine.begin() as c:
        await c.execute(text("CREATE TABLE companies (id serial primary key,slug text unique not null,name text not null,trading_name text,erp_server text not null,erp_database text not null,erp_user text not null,erp_password text not null,erp_driver text not null default 'ODBC Driver 17 for SQL Server',schema_name text not null default 'public',is_active boolean not null default true,created_at timestamp not null default now())"))
        await c.run_sync(SQLModel.metadata.create_all)
        await c.execute(text('CREATE TABLE "user" (id text primary key,name text,nickname text,image text,email text,role text,is_superuser boolean default false)'))
        await c.execute(text('CREATE TABLE account ("accountId" text,"providerId" text,"userId" text)'))
    await engine.dispose()
asyncio.run(main())'''
    env = os.environ.copy() | {
        "DATABASE_URL": url,
        "PYTHONPATH": str(ROOT / "backend"),
        "SOP_SYNC_COMPANY": slug,
        "SOP_SYNC_OTHER": other,
    }
    subprocess.run([str(PYTHON), "-c", script], cwd=ROOT / "backend", env=env, check=True)
    subprocess.run([str(PG_BIN / "psql.exe"), url, "-v", "ON_ERROR_STOP=1", "-f", str(FIXTURE)], check=True)
    seed_script = r'''import asyncio, os
from datetime import datetime
from sqlalchemy.ext.asyncio import create_async_engine
from app.modules.purchase.models import ImportOperation, PurchaseOrder, PurchaseItem
async def main():
    engine=create_async_engine(os.environ['DATABASE_URL'].replace('postgresql://','postgresql+asyncpg://'))
    async with engine.begin() as c:
        await c.execute(ImportOperation.__table__.insert(), [
          {'id':101,'company_id':1,'name':'January Operation','date_entregue':datetime(2026,1,31)},
          {'id':102,'company_id':1,'name':'January Operation 2','date_entregue':datetime(2026,1,15)},
          {'id':103,'company_id':1,'name':'February Operation','date_entregue':datetime(2026,2,28)},
          {'id':104,'company_id':1,'name':'No Date Operation','date_entregue':None},
          {'id':201,'company_id':2,'name':'Other Company Operation','date_entregue':datetime(2026,1,31)},
        ])
        await c.execute(PurchaseOrder.__table__.insert(), [
          {'id':301,'company_id':1,'operation_id':101,'name':'Container 1'},
          {'id':302,'company_id':1,'operation_id':102,'name':'Container 2'},
          {'id':303,'company_id':1,'operation_id':103,'name':'Container 3'},
          {'id':401,'company_id':2,'operation_id':201,'name':'Other Container'},
        ])
        await c.execute(PurchaseItem.__table__.insert(), [
          {'id':501,'company_id':1,'operation_id':101,'order_id':301,'product_name':'Sync Widget','ncm_code':'N/A','product_sku':'SKU-SYNC','quantity':5},
          {'id':502,'company_id':1,'operation_id':101,'order_id':301,'product_name':'Missing Inventory','ncm_code':'N/A','product_sku':'SKU-MISSING','quantity':2},
          {'id':503,'company_id':1,'operation_id':101,'order_id':301,'product_name':'No SKU Item','ncm_code':'N/A','product_sku':None,'quantity':3},
          {'id':504,'company_id':1,'operation_id':102,'order_id':302,'product_name':'Sync Widget','ncm_code':'N/A','product_sku':' SKU-SYNC ','quantity':7},
          {'id':505,'company_id':1,'operation_id':103,'order_id':303,'product_name':'Second Sync Widget','ncm_code':'N/A','product_sku':'SKU-SECOND','quantity':4},
          {'id':601,'company_id':2,'operation_id':201,'order_id':401,'product_name':'Other company item','ncm_code':'N/A','product_sku':'SKU-SYNC','quantity':99},
        ])
    await engine.dispose()
asyncio.run(main())'''
    subprocess.run([str(PYTHON), "-c", seed_script], cwd=ROOT / "backend", env=env, check=True)


def wait_ready(base: str, process: subprocess.Popen, log: Path, label: str):
    deadline = time.monotonic() + 90
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError(f"{label} exited ({process.returncode}): {log.read_text(errors='replace')[-3000:]}")
        try:
            urllib.request.urlopen(base + "/health", timeout=2).close()
            return
        except OSError:
            time.sleep(.25)
    raise RuntimeError(f"{label} did not become ready")


def db_json(url: str, query: str):
    raw = subprocess.check_output(
        [str(PG_BIN / "psql.exe"), url, "-At", "-c", query], text=True
    ).strip()
    return json.loads(raw or "null")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="Use a prebuilt Rust API binary")
    args = parser.parse_args()
    if not PYTHON.is_file():
        raise SystemExit(f"Backend venv missing: {PYTHON}")
    for name in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe"):
        if not (PG_BIN / name).is_file():
            raise SystemExit(f"PostgreSQL 18 required: {PG_BIN / name}")

    pg_port, jwks_port, py_port, rs_port = (free_port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    public = key.public_key().public_numbers()
    jwks = json.dumps({"keys": [{
        "kty": "RSA", "use": "sig", "alg": "RS256", "kid": KID,
        "n": b64url(public.n.to_bytes((public.n.bit_length() + 7) // 8, "big")),
        "e": b64url(public.e.to_bytes((public.e.bit_length() + 7) // 8, "big")),
    }]}).encode()

    class Jwks(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200 if self.path == "/.well-known/jwks.json" else 404)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(jwks)))
            self.end_headers()
            if self.path == "/.well-known/jwks.json":
                self.wfile.write(jwks)
        def log_message(self, *_args):
            pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), Jwks)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
    scratch = Path(tempfile.mkdtemp(prefix="pareto-purchase-sop-sync-"))
    pg_started = False
    processes: list[subprocess.Popen] = []
    logs = []
    failures = 0
    try:
        subprocess.run([str(PG_BIN / "initdb.exe"), "-D", str(scratch / "data"), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch / "postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        names = ("sop_sync_python", "sop_sync_rust")
        for name in names:
            subprocess.run([str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", name], check=True)
        urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in names)
        for url in urls:
            bootstrap(url, COMPANY, OTHER)

        now = datetime.now(timezone.utc)
        subjects = ("sync-manager-sub", "sync-reader-sub", "sync-other-sub")
        tokens = {subject: jwt.encode({"sub": subject, "iss": issuer, "iat": now,
            "exp": now + timedelta(minutes=30)}, key, algorithm="RS256", headers={"kid": KID})
            for subject in subjects}
        common = os.environ.copy() | {
            "CLERK_ISSUER": issuer,
            "CLERK_JWKS_URL": issuer + "/.well-known/jwks.json",
            "ENV": "test", "SECRET_KEY": "sop-sync-parity-only",
        }
        pyenv = common | {"DATABASE_URL": urls[0], "BIND_ADDR": f"127.0.0.1:{py_port}", "PYTHONPATH": str(ROOT / "backend")}
        rsen = common | {"DATABASE_URL": urls[1], "BIND_ADDR": f"127.0.0.1:{rs_port}"}
        if args.rust_bin:
            rust_bin = args.rust_bin.resolve(strict=True)
        else:
            cargo_home, rustup_home = ROOT / ".cargo-vendas", ROOT / ".rustup-vendas"
            if cargo_home.is_dir(): rsen["CARGO_HOME"] = str(cargo_home)
            if rustup_home.is_dir(): rsen["RUSTUP_HOME"] = str(rustup_home)
            rsen["RUSTUP_TOOLCHAIN"] = "nightly-x86_64-pc-windows-gnu"
            subprocess.run(["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"], cwd=ROOT / "backend-rust", env=rsen, check=True)
            rust_bin = ROOT / "backend-rust" / "target" / "debug" / "pareto-sales-api.exe"

        for label, env, command, cwd in (
            ("Python", pyenv, [str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "error"], ROOT / "backend"),
            ("Rust", rsen, [str(rust_bin)], ROOT / "backend-rust"),
        ):
            log_path = scratch / f"{label.lower()}.log"
            handle = log_path.open("w", encoding="utf-8")
            logs.append(handle)
            processes.append(subprocess.Popen(command, cwd=cwd, env=env, stdout=handle, stderr=handle))
        bases = (f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rs_port}")
        for base, process, label in zip(bases, processes, ("Python", "Rust")):
            wait_ready(base, process, scratch / f"{label.lower()}.log", label)

        def check(label: str, status: int, token: str | None, company: str, payload=None):
            nonlocal failures
            results = [request(base, token, company, payload) for base in bases]
            same = results[0] == results[1] if status < 400 else results[0][0] == results[1][0]
            if results[0][0] != status or results[1][0] != status or not same:
                print(f"FAIL {label}: Python={results[0]} Rust={results[1]} expected HTTP {status}")
                for side, log_file in (("Python", scratch / "python.log"), ("Rust", scratch / "rust.log")):
                    if log_file.exists() and (results[0 if side == "Python" else 1][0] >= 500):
                        print(f"{side} log tail:", log_file.read_text(errors="replace")[-4000:])
                failures += 1
            else:
                comparison = "body and status match" if status < 400 else "status matches"
                print(f"OK {label}: HTTP {status}, {comparison}")
            return results[1]

        check("authentication required", 401, None, COMPANY, {"operation_ids": [101]})
        check("capability denied", 403, tokens["sync-reader-sub"], COMPANY, {"operation_ids": [101]})
        check("company access denied", 403, tokens["sync-manager-sub"], OTHER, {"operation_ids": [101]})
        check("request validation", 422, tokens["sync-manager-sub"], COMPANY, {"mode": "overwrite"})
        expected_overwrite = {"operation_ids": [101, 102, 103, 104, 201], "mode": "overwrite"}
        first = check("overwrite aggregation and skipped items", 200, tokens["sync-manager-sub"], COMPANY, expected_overwrite)
        if first and first[1] != {
            "synced": [
                {"material_id": 7001, "sku": "SKU-SYNC", "qty": 12, "year": 2026, "month": 1},
                {"material_id": 7002, "sku": "SKU-SECOND", "qty": 4, "year": 2026, "month": 2},
            ],
            "skipped": [
                {"sku": "SKU-MISSING", "reason": "SKU SKU-MISSING não encontrado no Inventário"},
                {"sku": "N/A", "reason": "Item 'No SKU Item' sem SKU"},
            ],
        }:
            print("FAIL returned sync result did not match expected aggregation:", first)
            failures += 1
        check("repeated overwrite is idempotent", 200, tokens["sync-manager-sub"], COMPANY, expected_overwrite)
        added = check("add mode", 200, tokens["sync-manager-sub"], COMPANY, {"operation_ids": [101], "mode": "add"})
        if added and added[1] != {
            "synced": [{"material_id": 7001, "sku": "SKU-SYNC", "qty": 5, "year": 2026, "month": 1}],
            "skipped": [
                {"sku": "SKU-MISSING", "reason": "SKU SKU-MISSING não encontrado no Inventário"},
                {"sku": "N/A", "reason": "Item 'No SKU Item' sem SKU"},
            ],
        }:
            print("FAIL add response did not match expected delta:", added)
            failures += 1
        no_eligible = check("no eligible operation response", 200, tokens["sync-manager-sub"], COMPANY, {"operation_ids": [104]})
        if no_eligible and no_eligible[1] != {
            "synced": [],
            "skipped": [{"sku": "N/A", "reason": "Nenhuma operação válida (com data de entrega) encontrada"}],
        }:
            print("FAIL no-eligible response did not match the Python contract:", no_eligible)
            failures += 1

        expected = [
            {"company_id": 1, "material_id": 7001, "year": 2026, "month": 1, "planned_purchase_qty": 17},
            {"company_id": 1, "material_id": 7002, "year": 2026, "month": 2, "planned_purchase_qty": 4},
            {"company_id": 2, "material_id": 7001, "year": 2026, "month": 1, "planned_purchase_qty": 700},
        ]
        query = "SELECT COALESCE(json_agg(json_build_object('company_id',company_id,'material_id',material_id,'year',year,'month',month,'planned_purchase_qty',planned_purchase_qty) ORDER BY company_id,material_id,year,month),'[]'::json) FROM sop_targets"
        for label, url in zip(("Python", "Rust"), urls):
            actual = db_json(url, query)
            if actual != expected:
                print(f"FAIL {label} persisted targets/isolation: expected={expected} actual={actual}")
                failures += 1
            else:
                print(f"OK {label} persisted targets: overwrite, add, and second-company isolation")
        return 1 if failures else 0
    finally:
        for process in processes:
            if process.poll() is None:
                process.terminate()
                try: process.wait(timeout=10)
                except subprocess.TimeoutExpired: process.kill()
        for handle in logs:
            handle.close()
        jwks_server.shutdown()
        if pg_started:
            subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-m", "fast", "stop"], check=False, stdout=subprocess.DEVNULL)
        shutil.rmtree(scratch, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
