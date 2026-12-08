"""Compare the S&OP planned-purchase export on disposable Python/Rust databases."""
from __future__ import annotations

import base64
import importlib.util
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
PG = Path(r"C:\Program Files\PostgreSQL\18\bin")
GOALS_RUNNER = ROOT / "backend-rust" / "paridade" / "run_sales_goals_http_parity.py"
COMPANY = "sales-goals-parity"
KID = "pareto-sop-purchase-parity"
ROUTE = "/api/v1/sales/sop/export-purchase"


def port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def request(base: str, token: str | None, year: int, company: str = COMPANY):
    data = json.dumps({"year": year}).encode()
    headers = {"x-company-slug": company, "Content-Type": "application/json", "x-request-id": "sop-purchase-parity"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(base + ROUTE, data=data, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=30) as response:
            return response.status, json.loads(response.read() or b"null")
    except urllib.error.HTTPError as error:
        body = error.read()
        try:
            return error.code, json.loads(body or b"null")
        except json.JSONDecodeError:
            return error.code, body.decode(errors="replace")


def wait_ready(url: str, process: subprocess.Popen, label: str, log: Path):
    deadline = time.monotonic() + 180
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError(f"{label} exited ({process.returncode}): {log.read_text(errors='replace')[-5000:]}")
        try:
            with urllib.request.urlopen(url, timeout=2):
                return
        except OSError:
            time.sleep(0.25)
    raise RuntimeError(f"{label} did not become ready")


def bootstrap(url: str):
    os.environ["GOAL_COMPANY"] = COMPANY
    spec = importlib.util.spec_from_file_location("sales_goals_setup", GOALS_RUNNER)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    module.bootstrap(url)
    seed = r'''import asyncio, os
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlmodel.ext.asyncio.session import AsyncSession
from app.modules.inventory.models import Inventory
from app.modules.sales.models import SOPTarget
async def main():
 url=os.environ['DATABASE_URL'].replace('postgresql://','postgresql+asyncpg://'); engine=create_async_engine(url)
 async with engine.begin() as c:
  await c.execute(text("INSERT INTO companies(id,slug,name,erp_server,erp_database,erp_user,erp_password,erp_driver,schema_name,is_active,created_at) VALUES (1,:slug,'SOP export','local','local','local','local','local','public',true,now()),(2,'other-goals','Other','local','local','local','local','local','public',true,now()) ON CONFLICT (id) DO NOTHING"),{'slug':os.environ['SOP_COMPANY']})
  await c.execute(text("INSERT INTO access_capabilities(key,resource,action,is_sensitive,created_at,updated_at) VALUES ('sales.sop_export','sales','sop_export',false,now(),now()) ON CONFLICT (key) DO NOTHING"))
  await c.execute(text("INSERT INTO access_role_capabilities(role_id,capability_id,created_at) SELECT 1,id,now() FROM access_capabilities WHERE key='sales.sop_export' ON CONFLICT DO NOTHING"))
 async with AsyncSession(engine,expire_on_commit=False) as session:
  session.add_all([
   Inventory(company_id=1,material_id=8100,product_name='Air Fryer RC008 127V',sku='5000',quantity=0),
   Inventory(company_id=1,material_id=8101,product_name='Mixer Compact 220V',sku='5008',quantity=0),
   Inventory(company_id=1,material_id=8102,product_name='Gadget 127 V 700 W',sku='SKU-GADGET',quantity=0),
   Inventory(company_id=1,material_id=8103,product_name='Rollback Trigger',sku='SKU-ROLLBACK',quantity=0),
   Inventory(company_id=2,material_id=8100,product_name='Other Company Air Fryer',sku='5000',quantity=0),
   # 743 units cross 45 CBM with the export catalog, but not with the pallet-table volume.
   SOPTarget(company_id=1,material_id=8100,year=2026,month=1,target_qty=0,target_price=0,planned_purchase_qty=743),
   SOPTarget(company_id=1,material_id=8101,year=2026,month=1,target_qty=0,target_price=0,planned_purchase_qty=20),
   SOPTarget(company_id=1,material_id=8102,year=2026,month=1,target_qty=0,target_price=0,planned_purchase_qty=4),
   SOPTarget(company_id=1,material_id=9999,year=2026,month=2,target_qty=0,target_price=0,planned_purchase_qty=3),
   SOPTarget(company_id=1,material_id=8100,year=2026,month=3,target_qty=0,target_price=0,planned_purchase_qty=-7),
   SOPTarget(company_id=1,material_id=8100,year=2027,month=1,target_qty=0,target_price=0,planned_purchase_qty=-9),
   SOPTarget(company_id=1,material_id=8103,year=2028,month=2,target_qty=0,target_price=0,planned_purchase_qty=1),
   SOPTarget(company_id=2,material_id=8100,year=2026,month=1,target_qty=0,target_price=0,planned_purchase_qty=500),
  ])
  await session.commit()
 async with engine.begin() as c:
  await c.execute(text("ALTER TABLE purchase_item ADD CONSTRAINT sop_purchase_rollback_fixture CHECK (product_name <> 'Rollback Trigger')"))
 await engine.dispose()
asyncio.run(main())'''
    env = os.environ.copy()
    env.update(DATABASE_URL=url, SOP_COMPANY=COMPANY, PYTHONPATH=str(ROOT / "backend"))
    subprocess.run([str(PYTHON), "-c", seed], cwd=ROOT / "backend", env=env, check=True)


def snapshot(url: str, company_id: int = 1):
    script = r'''import asyncio,json,os
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
async def main():
 e=create_async_engine(os.environ['DATABASE_URL'].replace('postgresql://','postgresql+asyncpg://'))
 async with e.connect() as c:
  result={}
  result['operations']=[dict(r) for r in (await c.execute(text("SELECT name,status,date_entregue::date::text AS delivery_date FROM purchase_import_operation WHERE company_id=:c ORDER BY id"),{'c':int(os.environ['SNAPSHOT_COMPANY'])})).mappings()]
  result['orders']=[dict(r) for r in (await c.execute(text("SELECT name,status,operation_id FROM purchase_order WHERE company_id=:c ORDER BY id"),{'c':int(os.environ['SNAPSHOT_COMPANY'])})).mappings()]
  result['items']=[dict(r) for r in (await c.execute(text("SELECT product_name,product_sku,ncm_code,quantity,quantity_per_carton,unit_exw,unit_fob,operation_id,order_id FROM purchase_item WHERE company_id=:c ORDER BY order_id,product_name,id"),{'c':int(os.environ['SNAPSHOT_COMPANY'])})).mappings()]
  result['audit']=[dict(r) for r in (await c.execute(text("SELECT actor_id,actor_name_snapshot,action,entity_type,outcome,changes_json,request_id FROM audit_events WHERE company_id=:c AND action='sales.sop_purchase_exported' ORDER BY id"),{'c':int(os.environ['SNAPSHOT_COMPANY'])})).mappings()]
  print(json.dumps(result,sort_keys=True,default=str))
 await e.dispose()
asyncio.run(main())'''
    env = os.environ.copy()
    env.update(DATABASE_URL=url, SNAPSHOT_COMPANY=str(company_id), PYTHONPATH=str(ROOT / "backend"))
    raw = subprocess.check_output([str(PYTHON), "-c", script], cwd=ROOT / "backend", env=env, text=True)
    result = json.loads(raw)
    for row in result["audit"]:
        if row["changes_json"]:
            row["changes_json"] = json.loads(row["changes_json"])
    return result


def main() -> int:
    if not PYTHON.is_file() or any(not (PG / binary).is_file() for binary in ("initdb.exe", "pg_ctl.exe", "createdb.exe")):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")
    pg_port, jwks_port, py_port, rust_port = (port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    numbers = private_key.public_key().public_numbers()
    jwks = json.dumps({"keys": [{"kty": "RSA", "use": "sig", "alg": "RS256", "kid": KID,
        "n": b64(numbers.n.to_bytes((numbers.n.bit_length() + 7) // 8, "big")),
        "e": b64(numbers.e.to_bytes((numbers.e.bit_length() + 7) // 8, "big"))}]}).encode()

    class JWKSHandler(BaseHTTPRequestHandler):
        def do_GET(self):
            body = jwks if self.path == "/.well-known/jwks.json" else b"{}"
            self.send_response(200 if self.path == "/.well-known/jwks.json" else 404)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        def log_message(self, *_): pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), JWKSHandler)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
    scratch = Path(tempfile.mkdtemp(prefix="pareto-sop-purchase-parity-"))
    processes = []
    pg_started = False
    log_handle = None
    py_log_handle = None
    failures = 0
    try:
        subprocess.run([str(PG / "initdb.exe"), "-D", str(scratch / "data"), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG / "pg_ctl.exe"), "-D", str(scratch / "data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch / "postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        names = ("sop_purchase_python", "sop_purchase_rust")
        for name in names:
            subprocess.run([str(PG / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", name], check=True)
        urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in names)
        for url in urls: bootstrap(url)

        now = datetime.now(timezone.utc)
        tokens = {subject: jwt.encode({"sub": subject, "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)},
            private_key, algorithm="RS256", headers={"kid": KID})
            for subject in ("goal-manager-sub", "goal-reader-sub")}
        common = os.environ.copy()
        common.update(CLERK_ISSUER=issuer, CLERK_JWKS_URL=issuer + "/.well-known/jwks.json", ENV="test", SECRET_KEY="sop-purchase-parity-only")
        py_env = common | {"DATABASE_URL": urls[0], "BIND_ADDR": f"127.0.0.1:{py_port}", "PYTHONPATH": str(ROOT / "backend")}
        rust_env = common | {"DATABASE_URL": urls[1], "BIND_ADDR": f"127.0.0.1:{rust_port}"}
        cargo_home = ROOT / ".cargo-vendas"
        rustup_home = ROOT / ".rustup-vendas"
        if cargo_home.is_dir(): rust_env["CARGO_HOME"] = str(cargo_home)
        if rustup_home.is_dir(): rust_env["RUSTUP_HOME"] = str(rustup_home)
        subprocess.run(["cargo", "+nightly-x86_64-pc-windows-gnu", "build", "--locked", "--offline", "--bin", "pareto-sales-api"], cwd=ROOT / "backend-rust", env=rust_env, check=True)
        rust_log = scratch / "rust.log"
        log_handle = rust_log.open("w", encoding="utf-8")
        py_log = scratch / "python.log"
        py_log_handle = py_log.open("w", encoding="utf-8")
        processes.append(subprocess.Popen([str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "error"], cwd=ROOT / "backend", env=py_env, stdout=py_log_handle, stderr=py_log_handle))
        processes.append(subprocess.Popen([str(ROOT / "backend-rust" / "target" / "debug" / "pareto-sales-api.exe")], cwd=ROOT / "backend-rust", env=rust_env, stdout=log_handle, stderr=log_handle))
        wait_ready(f"http://127.0.0.1:{py_port}/health", processes[0], "Python", scratch / "python.log")
        wait_ready(f"http://127.0.0.1:{rust_port}/health", processes[1], "Rust", rust_log)
        bases = (f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rust_port}")

        def compare_request(label: str, year: int, expected: int, token: str | None = tokens["goal-manager-sub"], company: str = COMPANY):
            nonlocal failures
            results = [request(base, token, year, company) for base in bases]
            equal = results[0][0] == results[1][0] and (expected >= 400 or results[0][1] == results[1][1])
            if results[0][0] != expected or results[1][0] != expected or not equal:
                print(f"FAIL {label}: Python={results[0]} Rust={results[1]} expected={expected}")
                failures += 1
            else:
                result = "payloads match" if expected < 400 else "statuses match"
                print(f"OK {label}: HTTP {expected}, {result}")
            return results

        compare_request("auth required", 2026, 401, token=None)
        compare_request("capability denied", 2026, 403, token=tokens["goal-reader-sub"])
        compare_request("cross-company denied", 2026, 403, company="other-goals")
        compare_request("monthly export with containers, item names, fallback material and negative exclusion", 2026, 200)
        after_first = [snapshot(url) for url in urls]
        rust_first = after_first[1]
        if len(rust_first["operations"]) != 2 or len(rust_first["orders"]) != 3 or len(rust_first["items"]) != 4 or len(rust_first["audit"]) != 1:
            print(f"FAIL first Rust export snapshot has unexpected counts: {rust_first}")
            failures += 1
        else:
            print("OK Rust export snapshot: 2 operations, 3 containers, 4 items, 1 audit")
        expected_operations = [
            {"name": "Importa\u00e7\u00e3o S&OP - Janeiro/2026", "status": "negociacao", "delivery_date": "2026-01-31"},
            {"name": "Importa\u00e7\u00e3o S&OP - Fevereiro/2026", "status": "negociacao", "delivery_date": "2026-02-28"},
        ]
        actual_operations = [{k: row[k] for k in ("name", "status", "delivery_date")} for row in rust_first["operations"]]
        if actual_operations != expected_operations:
            print(f"FAIL operation details differ: {actual_operations}")
            failures += 1
        expected_order_names = ["Air Fryer 12 Litros", "Gadget + Mixer", "Material 9999"]
        if sorted(row["name"] for row in rust_first["orders"]) != expected_order_names:
            print(f"FAIL container family names differ: {[row['name'] for row in rust_first['orders']]}")
            failures += 1
        expected_item_quantities = {"Air Fryer RC008 127V": 743, "Mixer Compact 220V": 20, "Gadget 127 V 700 W": 4, "Material 9999": 3}
        actual_item_quantities = {row["product_name"]: row["quantity"] for row in rust_first["items"]}
        if actual_item_quantities != expected_item_quantities:
            print(f"FAIL item snapshot differs: {actual_item_quantities}")
            failures += 1
        audit = rust_first["audit"][0]
        expected_audit = {"year": 2026, "operations_created": 2, "orders_created": 3, "items_created": 4, "source": "sop"}
        if audit["action"] != "sales.sop_purchase_exported" or audit["changes_json"] != expected_audit:
            print(f"FAIL audit snapshot differs: {audit}")
            failures += 1
        if after_first[0] != rust_first:
            print(f"FAIL first export persistence: Python={after_first[0]} Rust={rust_first}")
            failures += 1
        else:
            print("OK both databases persisted matching operations, orders, items and export audit")
        compare_request("re-export creates a second full purchase set", 2026, 200)
        after_repeat = [snapshot(url) for url in urls]
        if after_repeat[0] != after_repeat[1] or len(after_repeat[1]["operations"]) != 4 or len(after_repeat[1]["orders"]) != 6 or len(after_repeat[1]["items"]) != 8 or len(after_repeat[1]["audit"]) != 2:
            print("FAIL repeat export effects/audit snapshot counts differ")
            failures += 1
        else:
            print("OK repeat snapshot: both APIs persisted 4 operations, 6 orders, 8 items and 2 audit events")
        before_negative = after_repeat
        compare_request("negative-only year has no effects", 2027, 200)
        after_negative = [snapshot(url) for url in urls]
        if after_negative != before_negative:
            print("FAIL negative-only export mutated data")
            failures += 1
        compare_request("rollback after a late item constraint", 2028, 500)
        after_rollback = [snapshot(url) for url in urls]
        if after_rollback != after_negative:
            print("FAIL failed export left partial operations/orders/items/audit")
            failures += 1
        for url in urls:
            company_two = snapshot(url, company_id=2)
            if company_two["operations"] or company_two["orders"] or company_two["items"] or company_two["audit"]:
                print("FAIL cross-company target caused company 2 side effects")
                failures += 1
        print(f"S&OP planned-purchase HTTP parity failures: {failures}")
        if failures:
            print("PYTHON LOG:", py_log.read_text(encoding="utf-8", errors="replace")[-5000:].encode("ascii", "replace").decode())
            print("RUST LOG:", rust_log.read_text(encoding="utf-8", errors="replace")[-5000:].encode("ascii", "replace").decode())
        return int(bool(failures))
    finally:
        for process in reversed(processes):
            if process.poll() is None:
                process.terminate()
                try: process.wait(timeout=10)
                except subprocess.TimeoutExpired: process.kill()
        if pg_started:
            subprocess.run([str(PG / "pg_ctl.exe"), "-D", str(scratch / "data"), "-m", "fast", "stop"], check=False, stdout=subprocess.DEVNULL)
        if log_handle: log_handle.close()
        if py_log_handle: py_log_handle.close()
        jwks_server.shutdown()
        jwks_server.server_close()
        shutil.rmtree(scratch, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
