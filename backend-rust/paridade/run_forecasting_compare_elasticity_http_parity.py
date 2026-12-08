"""Compare forecasting /compare and /analytics/elasticity/{sku} HTTP parity on disposable PostgreSQL 18."""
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
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

ROOT = Path(__file__).resolve().parents[2]
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
PG_BIN = Path(r"C:\Program Files\PostgreSQL\18\bin")
KID = "pareto-compare-elasticity-parity"
COMPANY_A = "compare-parity-a"
COMPANY_B = "compare-parity-b"
COMPARE_PATH = "/api/v1/forecasting/compare"
ELASTICITY_BASE = "/api/v1/forecasting/analytics/elasticity"


def build_fixture() -> dict:
    start = date(2025, 1, 6)  # Monday
    # 16 weeks of strongly price-elastic demand on Amazon, plus Shopee noise and terminal orders.
    elastic_prices = [
        100.0, 90.0, 80.0, 110.0, 120.0, 85.0, 95.0, 115.0,
        105.0, 75.0, 125.0, 92.0, 88.0, 108.0, 78.0, 118.0,
    ]
    elastic_qtys = [
        20.0, 26.0, 35.0, 15.0, 12.0, 30.0, 23.0, 14.0,
        18.0, 40.0, 11.0, 25.0, 28.0, 16.0, 37.0, 13.0,
    ]
    # 12 weeks of mild inelastic demand (mapped via inventory material_id=8801, with stockouts).
    inelastic_prices = [50.0, 60.0, 70.0, 55.0, 65.0, 75.0, 52.0, 68.0, 58.0, 72.0, 62.0, 66.0]
    inelastic_qtys = [40.0, 38.0, 36.0, 39.0, 37.0, 35.0, 41.0, 36.0, 39.0, 35.0, 38.0, 37.0]
    # 16 weeks of sparse/intermittent demand (>= 35% zeros).
    intermittent_qtys = [
        12.0, 0.0, 0.0, 8.0, 0.0, 15.0, 0.0, 0.0,
        10.0, 0.0, 0.0, 14.0, 0.0, 0.0, 9.0, 0.0,
    ]
    return {
        "start_date": start.isoformat(),
        "end_date": (start + timedelta(weeks=15)).isoformat(),
        "identities": [
            {"user_id": "cmp-user-a", "subject": "cmp-user-a-sub", "email": "cmp-a@example.test", "company_id": 1},
            {"user_id": "cmp-user-b", "subject": "cmp-user-b-sub", "email": "cmp-b@example.test", "company_id": 2},
            {"user_id": "cmp-unassigned", "subject": "cmp-unassigned-sub", "email": "cmp-none@example.test", "company_id": None},
        ],
        "elastic_prices": elastic_prices,
        "elastic_qtys": elastic_qtys,
        "inelastic_prices": inelastic_prices,
        "inelastic_qtys": inelastic_qtys,
        "intermittent_qtys": intermittent_qtys,
    }


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def request(base: str, token: str | None, path: str, *, method: str = "GET", payload=None, company: str | None = COMPANY_A):
    headers = {"Content-Type": "application/json"}
    if token is not None:
        headers["Authorization"] = f"Bearer {token}"
    if company is not None:
        headers["x-company-slug"] = company
    data = None if payload is None else json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(base + path, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=30) as response:
            raw = response.read()
            return response.status, json.loads(raw) if raw else None
    except urllib.error.HTTPError as error:
        raw = error.read()
        try:
            body = json.loads(raw) if raw else None
        except json.JSONDecodeError:
            body = raw.decode("utf-8", errors="replace")
        return error.code, body


def wait_ready(url: str, process: subprocess.Popen, label: str, log_path: Path) -> None:
    deadline = time.monotonic() + 180
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError(f"{label} exited ({process.returncode}): {log_path.read_text(errors='replace')[-5000:]}")
        try:
            with urllib.request.urlopen(url, timeout=2):
                return
        except OSError:
            time.sleep(0.25)
    raise RuntimeError(f"{label} did not become ready: {log_path.read_text(errors='replace')[-5000:]}")


def bootstrap(database_url: str, fixture: dict) -> None:
    code = r'''import asyncio, json, os
from datetime import date, timedelta
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlmodel import SQLModel
from app.core.database import register_sqlmodel_metadata

register_sqlmodel_metadata()
data = json.loads(os.environ["PARITY_FIXTURE"])

async def main():
    url = os.environ["DATABASE_URL"].replace("postgresql://", "postgresql+asyncpg://")
    engine = create_async_engine(url)
    async with engine.begin() as c:
        await c.run_sync(SQLModel.metadata.create_all)
        await c.execute(text('CREATE TABLE IF NOT EXISTS "user" (id text PRIMARY KEY, name text, nickname text, image text, email text, role text, is_superuser boolean NOT NULL DEFAULT false)'))
        await c.execute(text('CREATE TABLE IF NOT EXISTS account ("accountId" text NOT NULL, "providerId" text NOT NULL, "userId" text NOT NULL)'))
        await c.execute(text('CREATE TABLE IF NOT EXISTS user_companies (user_id text NOT NULL, company_id integer NOT NULL, role text, is_default boolean NOT NULL DEFAULT false)'))
        await c.execute(text("INSERT INTO companies(id,slug,name,erp_server,erp_database,erp_user,erp_password,erp_driver,schema_name,is_active,created_at) VALUES (1,'compare-parity-a','Company A','local','local','local','local','local','public',true,now()),(2,'compare-parity-b','Company B','local','local','local','local','local','public',true,now())"))
        for ident in data["identities"]:
            await c.execute(text('INSERT INTO "user"(id,name,email,role,is_superuser) VALUES (:id,:id,:email,\'user\',false)'), {"id": ident["user_id"], "email": ident["email"]})
            await c.execute(text('INSERT INTO account("accountId","providerId","userId") VALUES (:sub,\'clerk\',:id)'), {"sub": ident["subject"], "id": ident["user_id"]})
            if ident["company_id"] is not None:
                await c.execute(text('INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES (:id,:cid,\'user\',true)'), {"id": ident["user_id"], "cid": ident["company_id"]})

        await c.execute(text("INSERT INTO inventory(company_id,material_id,sku,product_name,quantity,reserved,cost_price,synced_at) VALUES (1,8801,'SKU-INELASTIC','Inelastic Mapped',25,0,20.0,now())"))

        start = date.fromisoformat(data["start_date"])
        next_sale_id = 1
        async def add_sale(cid, when, sku, qty, price, channel="Amazon", status="completed", legacy=False):
            nonlocal next_sale_id
            sid = next_sale_id
            next_sale_id += 1
            items_json = json.dumps([{"code": 8801 if sku == "8801" else sku, "quantity": qty, "price": price}]) if legacy else "[]"
            await c.execute(
                text("INSERT INTO sales(id,company_id,erp_order_id,issue_date,total_value,total_cost,channel,status,items_count,items,freight_value,difal_amount) VALUES (:id,:cid,:id,:d,:val,0,:ch,:st,1,:items,0,0)"),
                {"id": sid, "cid": cid, "d": when, "val": float(qty) * float(price), "ch": channel, "st": status, "items": items_json},
            )
            if not legacy:
                await c.execute(
                    text("INSERT INTO sale_items(company_id,sale_id,code,name,quantity,price,cost) VALUES (:cid,:sid,:sku,:sku,:qty,:price,0)"),
                    {"cid": cid, "sid": sid, "sku": sku, "qty": qty, "price": price},
                )

        # SKU-ELASTIC on Amazon + 2 Shopee rows + 1 cancelled row
        for idx, (qty, price) in enumerate(zip(data["elastic_qtys"], data["elastic_prices"])):
            await add_sale(1, start + timedelta(weeks=idx), "SKU-ELASTIC", qty, price, channel="Amazon", status="completed")
        await add_sale(1, start + timedelta(weeks=1), "SKU-ELASTIC", 50.0, 200.0, channel="Shopee", status="completed")
        await add_sale(1, start + timedelta(weeks=2), "SKU-ELASTIC", 60.0, 210.0, channel="Shopee", status="completed")
        await add_sale(1, start + timedelta(weeks=3), "SKU-ELASTIC", 99.0, 10.0, channel="Amazon", status="cancelled")
        await add_sale(1, start + timedelta(weeks=4), "SKU-ELASTIC", 88.0, 12.0, channel="Amazon", status="Devolvido")

        # SKU-INELASTIC via material_id 8801 (last row in legacy JSON) + inventory_item_history snapshots
        for idx, (qty, price) in enumerate(zip(data["inelastic_qtys"], data["inelastic_prices"])):
            is_legacy = idx == len(data["inelastic_qtys"]) - 1
            await add_sale(1, start + timedelta(weeks=idx), "8801", qty, price, channel="Amazon", status="completed", legacy=is_legacy)
        # Active snapshot dates on weeks 0, 1, 2 (8801 present with stock > 0 on weeks 0,1 and omitted on week 2 -> inferred stockout!)
        await c.execute(text("INSERT INTO inventory_item_history(company_id,material_id,snapshot_date,quantity,reserved,cost_price,synced_at) VALUES (1,8801,:d0,15,0,20,now()),(1,8801,:d1,12,0,20,now()),(1,9999,:d2,10,0,10,now())"),
                        {"d0": start, "d1": start + timedelta(weeks=1), "d2": start + timedelta(weeks=2)})

        # SKU-UNITARY: elasticity around -0.9 (-1.2 <= beta < -0.6)
        unitary_prices = [100.0, 110.0, 90.0, 120.0, 80.0, 105.0, 95.0, 115.0, 85.0, 125.0]
        for idx, p in enumerate(unitary_prices):
            qty = round(50.0 * ((p / 100.0) ** -0.9), 2)
            await add_sale(1, start + timedelta(weeks=idx), "SKU-UNITARY", qty, p)

        # SKU-FLAT-PRICE: constant price 100.0 across 10 weeks
        for idx in range(10):
            await add_sale(1, start + timedelta(weeks=idx), "SKU-FLAT-PRICE", 10.0 + idx, 100.0)

        # SKU-SHORT-ELASTIC: only 3 weeks
        for idx in range(3):
            await add_sale(1, start + timedelta(weeks=idx), "SKU-SHORT-ELASTIC", 10.0 + idx * 2, 50.0 + idx * 10.0)

        # SKU-NO-PRICE: 6 weeks with price = 0
        for idx in range(6):
            await add_sale(1, start + timedelta(weeks=idx), "SKU-NO-PRICE", 12.0 + idx, 0.0)

        # SKU-INTERMITTENT: sparse demand
        for idx, qty in enumerate(data["intermittent_qtys"]):
            if qty > 0:
                await add_sale(1, start + timedelta(weeks=idx), "SKU-INTERMITTENT", qty, 40.0)

        # SKU-ONLY-TERMINAL: only terminal statuses
        for idx in range(10):
            await add_sale(1, start + timedelta(weeks=idx), "SKU-ONLY-TERMINAL", 15.0 + idx, 30.0 + idx * 2.0, status="Cancelado")

        # Company B isolated SKU
        for idx in range(12):
            await add_sale(2, start + timedelta(weeks=idx), "SKU-B-ONLY", 20.0 + idx, 80.0 - idx * 2.0)

        await c.execute(text("SELECT setval(pg_get_serial_sequence('sales','id'), (SELECT COALESCE(MAX(id),1) FROM sales))"))
    await engine.dispose()

asyncio.run(main())'''
    env = os.environ.copy() | {
        "DATABASE_URL": database_url,
        "PYTHONPATH": str(ROOT / "backend"),
        "PARITY_FIXTURE": json.dumps(fixture),
    }
    subprocess.run([str(PYTHON), "-c", code], cwd=ROOT / "backend", env=env, check=True)


def equivalent(left, right) -> bool:
    if isinstance(left, (int, float)) and not isinstance(left, bool) and isinstance(right, (int, float)) and not isinstance(right, bool):
        return abs(float(left) - float(right)) <= 1e-8 * max(1.0, abs(float(left)), abs(float(right)))
    if isinstance(left, list) and isinstance(right, list):
        return len(left) == len(right) and all(equivalent(a, b) for a, b in zip(left, right))
    if isinstance(left, dict) and isinstance(right, dict):
        return left.keys() == right.keys() and all(equivalent(left[k], right[k]) for k in left)
    return left == right


def describe_difference(left, right, location="$") -> str:
    if isinstance(left, dict) and isinstance(right, dict):
        if left.keys() != right.keys():
            return f"{location} keys differ: Python={sorted(left.keys())} vs Rust={sorted(right.keys())}"
        for k in left:
            if not equivalent(left[k], right[k]):
                return describe_difference(left[k], right[k], f"{location}.{k}")
    if isinstance(left, list) and isinstance(right, list) and len(left) == len(right):
        for i, (a, b) in enumerate(zip(left, right)):
            if not equivalent(a, b):
                return describe_difference(a, b, f"{location}[{i}]")
    return f"{location}: Python={left!r} vs Rust={right!r}"


def inspect_zero_writes(database_url: str) -> dict[str, int]:
    code = r'''import asyncio, json, os
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

async def main():
    e = create_async_engine(os.environ["DATABASE_URL"].replace("postgresql://", "postgresql+asyncpg://"))
    async with e.connect() as c:
        counts = {}
        for tbl in ("forecast_runs", "forecast_points", "forecast_metrics", "forecast_alerts", "audit_events"):
            counts[tbl] = int((await c.execute(text(f"SELECT count(*) FROM {tbl}"))).scalar_one())
        print(json.dumps(counts, sort_keys=True))
    await e.dispose()

asyncio.run(main())'''
    env = os.environ.copy() | {"DATABASE_URL": database_url, "PYTHONPATH": str(ROOT / "backend")}
    return json.loads(subprocess.check_output([str(PYTHON), "-c", code], cwd=ROOT / "backend", env=env, text=True))


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path)
    args = parser.parse_args()

    rust_project = ROOT / "backend-rust"
    rust_bin = (args.rust_bin or rust_project / "target/debug/pareto-sales-api.exe").resolve()
    if args.rust_bin and not rust_bin.is_file():
        parser.error(f"Rust executable not found: {rust_bin}")
    if not PYTHON.is_file() or any(not (PG_BIN / n).is_file() for n in ("initdb.exe", "pg_ctl.exe", "createdb.exe")):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")
    if not args.rust_bin:
        subprocess.run(["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"], cwd=rust_project, check=True)

    fixture = build_fixture()
    work = Path(tempfile.mkdtemp(prefix="pareto-compare-elasticity-parity-"))
    pgdata = work / "pgdata"
    pgport, jwks_port, py_port, rust_port = (free_port() for _ in range(4))
    processes: list[tuple[subprocess.Popen, object]] = []
    pg_started = False
    jwks_server = None

    try:
        subprocess.run([str(PG_BIN / "initdb.exe"), "-D", str(pgdata), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(pgdata), "-o", f"-h 127.0.0.1 -p {pgport}", "-l", str(work / "postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True

        urls = []
        for db in ("compare_python_parity", "compare_rust_parity"):
            subprocess.run([str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pgport), "-U", "postgres", db], check=True)
            url = f"postgresql://postgres@127.0.0.1:{pgport}/{db}"
            bootstrap(url, fixture)
            urls.append(url)

        key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        pub = key.public_key().public_numbers()
        issuer = f"http://127.0.0.1:{jwks_port}"
        jwks = json.dumps({
            "keys": [{
                "kty": "RSA",
                "use": "sig",
                "alg": "RS256",
                "kid": KID,
                "n": b64url(pub.n.to_bytes((pub.n.bit_length() + 7) // 8, "big")),
                "e": b64url(pub.e.to_bytes((pub.e.bit_length() + 7) // 8, "big")),
            }]
        }).encode("utf-8")

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                self.send_response(200 if self.path == "/.well-known/jwks.json" else 404)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(jwks)))
                self.end_headers()
                if self.path == "/.well-known/jwks.json":
                    self.wfile.write(jwks)

            def log_message(self, *_args):
                pass

        jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), Handler)
        threading.Thread(target=jwks_server.serve_forever, daemon=True).start()

        now = datetime.now(timezone.utc)
        tokens = {
            ident["subject"]: jwt.encode(
                {"sub": ident["subject"], "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)},
                key,
                algorithm="RS256",
                headers={"kid": KID},
            )
            for ident in fixture["identities"]
        }

        common = os.environ.copy() | {
            "CLERK_ISSUER": issuer,
            "CLERK_JWKS_URL": f"{issuer}/.well-known/jwks.json",
            "ENV": "test",
            "SECRET_KEY": "compare-elasticity-parity-only",
        }
        py_env = common | {"DATABASE_URL": urls[0], "BIND_ADDR": f"127.0.0.1:{py_port}", "PYTHONPATH": str(ROOT / "backend")}
        rs_env = common | {"DATABASE_URL": urls[1], "BIND_ADDR": f"127.0.0.1:{rust_port}"}
        cargo_home, rustup_home = ROOT / ".cargo-vendas", ROOT / ".rustup-vendas"
        if cargo_home.is_dir():
            rs_env["CARGO_HOME"] = str(cargo_home)
        if rustup_home.is_dir():
            rs_env["RUSTUP_HOME"] = str(rustup_home)

        logs: list[Path] = []
        for label, cmd, cwd, env in (
            ("Python", [str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "critical"], ROOT / "backend", py_env),
            ("Rust", [str(rust_bin)], rust_project, rs_env),
        ):
            log_path = work / f"{label.lower()}.log"
            logs.append(log_path)
            stream = log_path.open("w", encoding="utf-8")
            proc = subprocess.Popen(cmd, cwd=cwd, env=env, stdout=stream, stderr=subprocess.STDOUT)
            processes.append((proc, stream))

        bases = (f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rust_port}")
        wait_ready(bases[0] + "/health", processes[0][0], "Python", logs[0])
        wait_ready(bases[1] + "/health", processes[1][0], "Rust", logs[1])

        def assert_both(label: str, path: str, *, method: str = "GET", payload=None, sub: str | None = "cmp-user-a-sub", company: str | None = COMPANY_A, expected: int = 200, compare_body: bool = True):
            token = None if sub is None else tokens[sub]
            py_res = request(bases[0], token, path, method=method, payload=payload, company=company)
            rs_res = request(bases[1], token, path, method=method, payload=payload, company=company)
            if py_res[0] != expected or rs_res[0] != expected:
                raise AssertionError(f"{label}: expected HTTP {expected}, got Python={py_res!r} Rust={rs_res!r}")
            if compare_body and not equivalent(py_res[1], rs_res[1]):
                raise AssertionError(f"{label}: body mismatch at {describe_difference(py_res[1], rs_res[1])}")
            print(f"PASS {label}: HTTP {expected}" + (" (exact parity)" if compare_body else ""))
            return py_res[1], rs_res[1]

        start_s = fixture["start_date"]
        end_s = fixture["end_date"]
        base_compare = {
            "sku": "SKU-ELASTIC",
            "start_date": start_s,
            "end_date": end_s,
            "horizon": 4,
        }

        # 1. Auth & tenant isolation (401 / 403 / 404 / 400)
        assert_both("POST /compare unauthenticated", COMPARE_PATH, method="POST", payload=base_compare, sub=None, expected=401, compare_body=False)
        assert_both("GET /elasticity unauthenticated", f"{ELASTICITY_BASE}/SKU-ELASTIC?start_date={start_s}&end_date={end_s}", sub=None, expected=401, compare_body=False)
        assert_both("POST /compare unassigned user", COMPARE_PATH, method="POST", payload=base_compare, sub="cmp-unassigned-sub", expected=403, compare_body=False)
        assert_both("GET /elasticity unassigned user", f"{ELASTICITY_BASE}/SKU-ELASTIC?start_date={start_s}&end_date={end_s}", sub="cmp-unassigned-sub", expected=403, compare_body=False)
        assert_both("POST /compare cross-company denied", COMPARE_PATH, method="POST", payload=base_compare, sub="cmp-user-a-sub", company=COMPANY_B, expected=403, compare_body=False)
        assert_both("GET /elasticity cross-company denied", f"{ELASTICITY_BASE}/SKU-B-ONLY?start_date={start_s}&end_date={end_s}", sub="cmp-user-a-sub", company=COMPANY_B, expected=403, compare_body=False)
        assert_both("POST /compare isolated SKU-B-ONLY hidden from A", COMPARE_PATH, method="POST", payload={**base_compare, "sku": "SKU-B-ONLY"}, expected=400, compare_body=False)
        assert_both("GET /elasticity isolated SKU-B-ONLY hidden from A", f"{ELASTICITY_BASE}/SKU-B-ONLY?start_date={start_s}&end_date={end_s}", expected=404, compare_body=False)
        assert_both("POST /compare SKU-B-ONLY allowed for B", COMPARE_PATH, method="POST", payload={**base_compare, "sku": "SKU-B-ONLY", "horizon": 2}, sub="cmp-user-b-sub", company=COMPANY_B)
        assert_both("GET /elasticity SKU-B-ONLY allowed for B", f"{ELASTICITY_BASE}/SKU-B-ONLY?start_date={start_s}&end_date={end_s}", sub="cmp-user-b-sub", company=COMPANY_B)

        # 2. Validation (422 / 400 / 404)
        assert_both("POST /compare unknown field", COMPARE_PATH, method="POST", payload={**base_compare, "unexpected": 1}, expected=422, compare_body=False)
        assert_both("POST /compare blank sku", COMPARE_PATH, method="POST", payload={**base_compare, "sku": "   "}, expected=422, compare_body=False)
        assert_both("POST /compare inverted dates", COMPARE_PATH, method="POST", payload={**base_compare, "start_date": end_s, "end_date": start_s}, expected=422, compare_body=False)
        assert_both("POST /compare horizon 0", COMPARE_PATH, method="POST", payload={**base_compare, "horizon": 0}, expected=422, compare_body=False)
        assert_both("POST /compare horizon 105", COMPARE_PATH, method="POST", payload={**base_compare, "horizon": 105}, expected=422, compare_body=False)
        assert_both("POST /compare empty providers", COMPARE_PATH, method="POST", payload={**base_compare, "providers": []}, expected=422, compare_body=False)
        assert_both("POST /compare duplicate providers", COMPARE_PATH, method="POST", payload={**base_compare, "providers": ["ets", "ets"]}, expected=422, compare_body=False)
        assert_both("POST /compare >8 providers", COMPARE_PATH, method="POST", payload={**base_compare, "providers": ["p1", "p2", "p3", "p4", "p5", "p6", "p7", "p8", "p9"]}, expected=422, compare_body=False)
        assert_both("POST /compare non-increasing quantiles", COMPARE_PATH, method="POST", payload={**base_compare, "quantiles": [0.5, 0.5]}, expected=422, compare_body=False)
        assert_both("POST /compare target_coverage=1.0", COMPARE_PATH, method="POST", payload={**base_compare, "target_coverage": 1.0}, expected=422, compare_body=False)
        assert_both("POST /compare unsupported frequency", COMPARE_PATH, method="POST", payload={**base_compare, "frequency": "Q"}, expected=400, compare_body=False)
        assert_both("POST /compare unknown provider", COMPARE_PATH, method="POST", payload={**base_compare, "providers": ["nonexistent_model"]}, expected=400, compare_body=False)
        assert_both("POST /compare missing SKU", COMPARE_PATH, method="POST", payload={**base_compare, "sku": "SKU-DOES-NOT-EXIST"}, expected=400, compare_body=False)
        assert_both("POST /compare terminal-only SKU excluded", COMPARE_PATH, method="POST", payload={**base_compare, "sku": "SKU-ONLY-TERMINAL"}, expected=400, compare_body=False)
        assert_both("GET /elasticity missing SKU", f"{ELASTICITY_BASE}/SKU-DOES-NOT-EXIST?start_date={start_s}&end_date={end_s}", expected=404, compare_body=False)
        assert_both("GET /elasticity terminal-only SKU", f"{ELASTICITY_BASE}/SKU-ONLY-TERMINAL?start_date={start_s}&end_date={end_s}", expected=404, compare_body=False)
        assert_both("GET /elasticity invalid date query", f"{ELASTICITY_BASE}/SKU-ELASTIC?start_date=not-a-date", expected=422, compare_body=False)

        # 3. POST /compare behavioral parity
        assert_both("POST /compare default 4 providers on SKU-ELASTIC", COMPARE_PATH, method="POST", payload=base_compare)
        all_8 = [
            "seasonal_naive",
            "moving_average",
            "ets",
            "croston_sba",
            "ridge_arx",
            "adaptive_mean_reversion",
            "timesfm_2_5",
            "timesfm_3_research",
        ]
        py_all8, _ = assert_both(
            "POST /compare all 8 providers (6 ready + 2 TimesFM failed)",
            COMPARE_PATH,
            method="POST",
            payload={**base_compare, "providers": all_8, "channel": "Amazon", "step": 2, "target_coverage": 0.85},
        )
        statuses = {ev["provider"]: ev["status"] for ev in py_all8["comparison"]["evaluations"]}
        assert statuses["timesfm_2_5"] == "failed" and statuses["timesfm_3_research"] == "failed"
        assert all(statuses[p] == "completed" for p in all_8[:6])

        assert_both(
            "POST /compare TimesFM-only returns failed evaluations & null selected_provider",
            COMPARE_PATH,
            method="POST",
            payload={**base_compare, "providers": ["timesfm_2_5", "timesfm_3_research"]},
        )
        assert_both(
            "POST /compare mapped SKU-INELASTIC with stockout uncensoring & legacy JSON",
            COMPARE_PATH,
            method="POST",
            payload={**base_compare, "sku": "SKU-INELASTIC", "horizon": 2, "providers": all_8[:6]},
        )
        assert_both(
            "POST /compare intermittent SKU-INTERMITTENT",
            COMPARE_PATH,
            method="POST",
            payload={**base_compare, "sku": "SKU-INTERMITTENT", "horizon": 3, "providers": all_8[:6]},
        )
        assert_both(
            "POST /compare short history insufficient folds",
            COMPARE_PATH,
            method="POST",
            payload={**base_compare, "sku": "SKU-SHORT-ELASTIC", "horizon": 2},
        )
        assert_both(
            "POST /compare include_terminal_statuses=true on SKU-ONLY-TERMINAL",
            COMPARE_PATH,
            method="POST",
            payload={**base_compare, "sku": "SKU-ONLY-TERMINAL", "horizon": 2, "include_terminal_statuses": True},
        )
        assert_both(
            "POST /compare frequency=D & include_empty=false",
            COMPARE_PATH,
            method="POST",
            payload={**base_compare, "frequency": "D", "include_empty": False, "horizon": 2, "min_train_size": 8},
        )

        # 4. GET /analytics/elasticity/{sku} behavioral parity
        el_q = f"start_date={start_s}&end_date={end_s}"
        py_neutral, _ = assert_both("GET /elasticity SKU-ELASTIC all channels (neutral)", f"{ELASTICITY_BASE}/SKU-ELASTIC?{el_q}")
        assert py_neutral["classification"] == "neutral", py_neutral
        py_el, _ = assert_both("GET /elasticity SKU-ELASTIC channel=Amazon (elastic)", f"{ELASTICITY_BASE}/SKU-ELASTIC?{el_q}&channel=Amazon")
        assert py_el["classification"] == "elastic", py_el
        py_uni, _ = assert_both("GET /elasticity SKU-UNITARY (unitary)", f"{ELASTICITY_BASE}/SKU-UNITARY?{el_q}")
        assert py_uni["classification"] == "unitary", py_uni
        py_inel, _ = assert_both("GET /elasticity SKU-INELASTIC mapped + legacy (inelastic)", f"{ELASTICITY_BASE}/SKU-INELASTIC?{el_q}")
        assert py_inel["classification"] == "inelastic", py_inel
        py_flat, _ = assert_both("GET /elasticity SKU-FLAT-PRICE (insufficient_variance)", f"{ELASTICITY_BASE}/SKU-FLAT-PRICE?{el_q}")
        assert py_flat["classification"] == "insufficient_variance", py_flat
        py_short, _ = assert_both("GET /elasticity SKU-SHORT-ELASTIC (insufficient_data <5)", f"{ELASTICITY_BASE}/SKU-SHORT-ELASTIC?{el_q}")
        assert py_short["classification"] == "insufficient_data" and py_short["sample_size"] == 3, py_short
        py_noprice, _ = assert_both("GET /elasticity SKU-NO-PRICE (insufficient_data 0 prices)", f"{ELASTICITY_BASE}/SKU-NO-PRICE?{el_q}")
        assert py_noprice["classification"] == "insufficient_data" and py_noprice["sample_size"] == 0, py_noprice

        # 5. Read-only guarantee check in both DBs
        for label, url in zip(("Python", "Rust"), urls):
            counts = inspect_zero_writes(url)
            if any(v != 0 for v in counts.values()):
                raise AssertionError(f"{label} database was mutated by read-only endpoints: {counts!r}")
        print("PASS read-only guarantee: 0 rows written in forecast_runs/points/metrics/alerts/audit_events on both DBs")
        print("Forecasting compare & elasticity HTTP parity passed (100%)")
        return 0
    finally:
        for proc, stream in processes:
            if proc.poll() is None:
                proc.terminate()
            try:
                proc.wait(timeout=10)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait()
            stream.close()
        if jwks_server:
            jwks_server.shutdown()
            jwks_server.server_close()
        if pg_started:
            subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(pgdata), "-m", "fast", "stop"], check=False, stdout=subprocess.DEVNULL)
        shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
