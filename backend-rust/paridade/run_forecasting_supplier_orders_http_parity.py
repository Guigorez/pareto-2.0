"""Compare Python and Rust supplier-order consolidation endpoints over disposable PostgreSQL 18."""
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
from datetime import date, datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

ROOT = Path(__file__).resolve().parents[2]
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
PG_BIN = Path(r"C:\Program Files\PostgreSQL\18\bin")
KID = "pareto-supplier-orders-parity"
ENDPOINT = "/api/v1/forecasting/supplier-orders/consolidate"
COMPANY_A = "supplier-orders-a"
COMPANY_B = "supplier-orders-b"


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def request(base: str, token: str | None, payload: dict, company: str = COMPANY_A) -> tuple[int, object]:
    headers = {"x-company-slug": company, "Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(
        base + ENDPOINT,
        data=json.dumps(payload).encode("utf-8"),
        method="POST",
        headers=headers,
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as response:
            return response.status, json.loads(response.read())
    except urllib.error.HTTPError as error:
        raw = error.read()
        try:
            body = json.loads(raw) if raw else None
        except json.JSONDecodeError:
            body = raw.decode("utf-8", errors="replace")
        return error.code, body


def wait_ready(url: str, process: subprocess.Popen, label: str, log: Path) -> None:
    deadline = time.monotonic() + 180
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError(
                f"{label} exited ({process.returncode}): {log.read_text(errors='replace')[-5000:]}"
            )
        try:
            with urllib.request.urlopen(url, timeout=2):
                return
        except OSError:
            time.sleep(0.25)
    raise RuntimeError(f"{label} did not become ready: {log.read_text(errors='replace')[-5000:]}")


def equivalent(left: object, right: object, path: str = "$", diffs: list[str] | None = None) -> list[str]:
    diffs = [] if diffs is None else diffs
    if (
        isinstance(left, (int, float))
        and not isinstance(left, bool)
        and isinstance(right, (int, float))
        and not isinstance(right, bool)
    ):
        if abs(float(left) - float(right)) > 1e-8 * max(1.0, abs(float(left)), abs(float(right))):
            diffs.append(f"{path}: Python={left!r} Rust={right!r}")
    elif isinstance(left, dict) and isinstance(right, dict):
        if left.keys() != right.keys():
            diffs.append(f"{path}: keys Python={sorted(left)} Rust={sorted(right)}")
        else:
            for key in left:
                equivalent(left[key], right[key], f"{path}.{key}", diffs)
    elif isinstance(left, list) and isinstance(right, list):
        if len(left) != len(right):
            diffs.append(f"{path}: lengths Python={len(left)} Rust={len(right)}")
        else:
            for idx, (a, b) in enumerate(zip(left, right)):
                equivalent(a, b, f"{path}[{idx}]", diffs)
    elif left != right:
        diffs.append(f"{path}: Python={left!r} Rust={right!r}")
    return diffs


def bootstrap(database_url: str, start: date) -> None:
    code = r'''import asyncio, json, os
from datetime import date, timedelta
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlmodel import SQLModel
from app.core.database import register_sqlmodel_metadata

register_sqlmodel_metadata()
start = date.fromisoformat(os.environ["START_DATE"])

async def main():
    url = os.environ["DATABASE_URL"].replace("postgresql://", "postgresql+asyncpg://")
    engine = create_async_engine(url)
    async with engine.begin() as c:
        await c.run_sync(SQLModel.metadata.create_all)
        await c.execute(text('CREATE TABLE IF NOT EXISTS "user" (id text primary key, name text, nickname text, image text, email text, role text, is_superuser boolean default false)'))
        await c.execute(text('CREATE TABLE IF NOT EXISTS account ("accountId" text, "providerId" text, "userId" text)'))
        await c.execute(text('CREATE TABLE IF NOT EXISTS user_companies (user_id text, company_id integer, role text, is_default boolean default false)'))

        await c.execute(text(
            "INSERT INTO companies(id,slug,name,erp_server,erp_database,erp_user,erp_password,erp_driver,schema_name,is_active,created_at) "
            "VALUES (1,'supplier-orders-a','Supplier Orders A','local','local','local','local','local','public',true,now()),"
            "(2,'supplier-orders-b','Supplier Orders B','local','local','local','local','local','public',true,now())"
        ))

        identities = [
            ("user-reader-a", "reader-a-sub", "reader-a@example.test", 1),
            ("user-manager-a", "manager-a-sub", "manager-a@example.test", 1),
            ("user-b", "user-b-sub", "user-b@example.test", 2),
        ]
        for uid, sub, email, cid in identities:
            await c.execute(text('INSERT INTO "user"(id,name,email,role,is_superuser) VALUES (:id,:id,:email,\'user\',false)'), {"id": uid, "email": email})
            await c.execute(text('INSERT INTO account("accountId","providerId","userId") VALUES (:sub,\'clerk\',:id)'), {"sub": sub, "id": uid})
            await c.execute(text('INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES (:id,:cid,\'user\',true)'), {"id": uid, "cid": cid})

        await c.execute(text("INSERT INTO access_capabilities(id,key,resource,action,is_sensitive,created_at,updated_at) VALUES (1,'procurement.orders_manage','procurement','orders_manage',false,now(),now()) ON CONFLICT (id) DO NOTHING"))
        await c.execute(text("INSERT INTO access_roles(id,company_id,slug,name,default_scope,is_system,is_active,created_at,updated_at) VALUES (1,1,'sup-mgr','Sup Manager','company',true,true,now(),now()),(2,2,'sup-mgr','Sup Manager','company',true,true,now(),now()) ON CONFLICT (id) DO NOTHING"))
        await c.execute(text("INSERT INTO access_role_capabilities(id,role_id,capability_id,created_at) VALUES (1,1,1,now()),(2,2,1,now()) ON CONFLICT (id) DO NOTHING"))
        await c.execute(text("INSERT INTO user_access_role_assignments(id,company_id,user_id,role_id,is_active,created_at,updated_at) VALUES (1,1,'user-manager-a',1,true,now(),now()),(2,2,'user-b',2,true,now(),now()) ON CONFLICT (id) DO NOTHING"))

        # Inventory mapping to test SKU <-> material_id resolution
        await c.execute(text("INSERT INTO inventory(company_id,material_id,product_name,sku,quantity,reserved,cost_price,synced_at) VALUES (1,9001,'Mapped Product','SKU-MAT',10,0,30,now())"))

        sale_seq = 1
        async def add_sale(cid, when, sku, qty, price=120.0, channel="Amazon", status="completed", legacy_json=False):
            nonlocal sale_seq
            sid = sale_seq
            sale_seq += 1
            items_payload = json.dumps([{"code": sku, "quantity": qty, "price": price}]) if legacy_json else "[]"
            await c.execute(text(
                "INSERT INTO sales(id,company_id,erp_order_id,issue_date,total_value,total_cost,channel,status,items_count,items,freight_value,difal_amount) "
                "VALUES (:id,:cid,:id,:dt,0,0,:ch,:st,1,:items,0,0)"
            ), {"id": sid, "cid": cid, "dt": when, "ch": channel, "st": status, "items": items_payload})
            if not legacy_json:
                await c.execute(text(
                    "INSERT INTO sale_items(company_id,sale_id,code,name,quantity,price,cost) VALUES (:cid,:sid,:sku,:sku,:qty,:price,20)"
                ), {"cid": cid, "sid": sid, "sku": sku, "qty": qty, "price": price})

        alpha_series = [18, 22, 20, 25, 24, 21, 23, 28, 26, 24, 29, 31, 27, 25, 30, 32, 28, 26, 33, 35]
        beta_series = [8, 9, 7, 10, 8, 9, 11, 10, 9, 8, 10, 12, 9, 11, 10, 12, 11, 10, 12, 13]
        gamma_series = [0, 6, 0, 0, 8, 0, 0, 5, 0, 0, 9, 0, 0, 4, 0, 0, 7, 0, 0, 8]

        for idx in range(20):
            dt = start + timedelta(weeks=idx)
            await add_sale(1, dt, "SKU-ALPHA", alpha_series[idx], price=120.0, channel="Amazon")
            await add_sale(1, dt, "SKU-BETA", beta_series[idx], price=60.0, channel="Amazon")
            await add_sale(1, dt, "SKU-GAMMA", gamma_series[idx], price=180.0, channel="Amazon")
            # Multi-channel + terminal status + material_id legacy fallback
            await add_sale(1, dt, "SKU-CHANNEL", 10 + (idx % 4), price=55.0, channel="Mercado Livre", status="completed")
            await add_sale(1, dt, "SKU-CHANNEL", 40, price=55.0, channel="Amazon", status="completed")
            if idx in (4, 10, 15):
                await add_sale(1, dt, "SKU-CHANNEL", 99, price=55.0, channel="Mercado Livre", status="devolvido")
            await add_sale(1, dt, "9001", 12 + (idx % 3), price=45.0, channel="Amazon", legacy_json=(idx % 2 == 0))
            # Company B distinct demand for SKU-ALPHA
            await add_sale(2, dt, "SKU-ALPHA", 500 + idx * 5, price=150.0, channel="Amazon")

    await engine.dispose()

asyncio.run(main())'''
    env = os.environ.copy()
    env.update(DATABASE_URL=database_url, PYTHONPATH=str(ROOT / "backend"), START_DATE=start.isoformat())
    subprocess.run([str(PYTHON), "-c", code], cwd=ROOT / "backend", env=env, check=True)


def inspect_db(database_url: str) -> dict:
    code = r'''import asyncio, json, os
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

async def main():
    e = create_async_engine(os.environ["DATABASE_URL"].replace("postgresql://", "postgresql+asyncpg://"))
    async with e.connect() as c:
        runs = (await c.execute(text(
            "SELECT id,company_id,series_id,provider,model_version,frequency,horizon,start_date,end_date,status,metadata_json::jsonb AS metadata FROM forecast_runs ORDER BY id"
        ))).mappings().all()
        points = (await c.execute(text(
            "SELECT run_id,company_id,series_id,period_index,period_date,point_forecast,p10,p50,p90 FROM forecast_points ORDER BY run_id,period_index"
        ))).mappings().all()
        metrics = (await c.execute(text(
            "SELECT run_id,company_id,metric_name,metric_value,fold_count FROM forecast_metrics ORDER BY run_id,metric_name"
        ))).mappings().all()
        decisions = (await c.execute(text(
            "SELECT id,run_id,company_id,series_id,status,current_stock,stock_position,expected_demand,service_level_demand,safety_stock,"
            "suggested_quantity,stockout_probability,likely_stockout_period,likely_stockout_date,reorder_point,target_stock,"
            "economic_order_quantity,cost_price::float8 AS cost_price,estimated_order_value::float8 AS estimated_order_value,"
            "supplier_id,supplier_name,requires_approval,metadata_json::jsonb AS metadata FROM forecast_decisions ORDER BY id"
        ))).mappings().all()
        extra_counts = {}
        for tbl in ("purchase_import_operation", "purchase_order", "purchase_item", "audit_events", "forecast_alerts"):
            extra_counts[tbl] = (await c.execute(text(f"SELECT count(*) FROM {tbl}"))).scalar_one()
        print(json.dumps({
            "runs": [dict(r) for r in runs],
            "points": [dict(p) for p in points],
            "metrics": [dict(m) for m in metrics],
            "decisions": [dict(d) for d in decisions],
            "extra_counts": extra_counts,
        }, default=str, sort_keys=True))
    await e.dispose()

asyncio.run(main())'''
    env = os.environ.copy()
    env.update(DATABASE_URL=database_url, PYTHONPATH=str(ROOT / "backend"))
    return json.loads(subprocess.check_output([str(PYTHON), "-c", code], cwd=ROOT / "backend", env=env, text=True))


def assert_equal_http(label: str, py_resp: tuple[int, object], rs_resp: tuple[int, object], expected_status: int = 200) -> None:
    if py_resp[0] != expected_status or rs_resp[0] != expected_status:
        raise AssertionError(
            f"{label}: expected HTTP {expected_status}; Python={py_resp!r}; Rust={rs_resp!r}"
        )
    if expected_status == 200:
        diffs = equivalent(py_resp[1], rs_resp[1])
        if diffs:
            raise AssertionError(f"{label} response mismatch:\n" + "\n".join(diffs[:12]))
    print(f"PASS {label}: HTTP {expected_status}" + (" with full payload parity" if expected_status == 200 else ""))


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path)
    args = parser.parse_args()
    rust_project = ROOT / "backend-rust"
    rust_bin = (args.rust_bin or rust_project / "target/debug/pareto-sales-api.exe").resolve()
    if args.rust_bin and not rust_bin.is_file():
        parser.error(f"Rust executable not found: {rust_bin}")
    if not PYTHON.is_file() or any(not (PG_BIN / name).is_file() for name in ("initdb.exe", "pg_ctl.exe", "createdb.exe")):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")
    if not args.rust_bin:
        subprocess.run(["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"], cwd=rust_project, check=True)

    start = date(2026, 1, 5)
    end = start + timedelta(weeks=19)
    sub_start = start + timedelta(weeks=6)
    sub_end = start + timedelta(weeks=18)

    work = Path(tempfile.mkdtemp(prefix="pareto-supplier-orders-parity-"))
    pgdata = work / "pgdata"
    pgport, jwks_port, py_port, rust_port = (free_port() for _ in range(4))
    processes, pg_started, jwks_server = [], False, None

    try:
        subprocess.run([str(PG_BIN / "initdb.exe"), "-D", str(pgdata), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(pgdata), "-o", f"-h 127.0.0.1 -p {pgport}", "-l", str(work / "postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True

        urls = []
        for db_name in ("supplier_orders_py", "supplier_orders_rs"):
            subprocess.run([str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pgport), "-U", "postgres", db_name], check=True)
            url = f"postgresql://postgres@127.0.0.1:{pgport}/{db_name}"
            bootstrap(url, start)
            urls.append(url)

        key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        public = key.public_key().public_numbers()
        issuer = f"http://127.0.0.1:{jwks_port}"
        jwks = json.dumps({
            "keys": [{
                "kty": "RSA",
                "use": "sig",
                "alg": "RS256",
                "kid": KID,
                "n": b64url(public.n.to_bytes((public.n.bit_length() + 7) // 8, "big")),
                "e": b64url(public.e.to_bytes((public.e.bit_length() + 7) // 8, "big")),
            }]
        }).encode()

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
            name: jwt.encode(
                {"sub": sub, "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)},
                key,
                algorithm="RS256",
                headers={"kid": KID},
            )
            for name, sub in (
                ("reader_a", "reader-a-sub"),
                ("manager_a", "manager-a-sub"),
                ("user_b", "user-b-sub"),
                ("unlinked", "unlinked-sub"),
            )
        }

        common = os.environ.copy()
        common.update(
            CLERK_ISSUER=issuer,
            CLERK_JWKS_URL=issuer + "/.well-known/jwks.json",
            ENV="test",
            SECRET_KEY="local-supplier-orders-parity-only",
        )
        pyenv = common.copy()
        pyenv.update(DATABASE_URL=urls[0], BIND_ADDR=f"127.0.0.1:{py_port}", PYTHONPATH=str(ROOT / "backend"))
        rsenv = common.copy()
        rsenv.update(DATABASE_URL=urls[1], BIND_ADDR=f"127.0.0.1:{rust_port}")

        logs = []
        for label, cmd, cwd, env in (
            ("python", [str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "error"], ROOT / "backend", pyenv),
            ("rust", [str(rust_bin)], rust_project, rsenv),
        ):
            log = work / f"{label}.log"
            logs.append(log)
            stream = log.open("w", encoding="utf-8")
            proc = subprocess.Popen(cmd, cwd=cwd, env=env, stdout=stream, stderr=subprocess.STDOUT)
            processes.append((proc, stream))

        py_base = f"http://127.0.0.1:{py_port}"
        rs_base = f"http://127.0.0.1:{rust_port}"
        wait_ready(py_base + "/health", processes[0][0], "Python", logs[0])
        wait_ready(rs_base + "/health", processes[1][0], "Rust", logs[1])

        def both(label: str, payload: dict, token: str | None = None, company: str = COMPANY_A, expected: int = 200) -> tuple[object, object]:
            tok = tokens["manager_a"] if token is None else (None if token == "" else token)
            py_res = request(py_base, tok, payload, company)
            rs_res = request(rs_base, tok, payload, company)
            assert_equal_http(label, py_res, rs_res, expected)
            return py_res, rs_res

        # 1. Multi-SKU consolidation + MOV top-up (persist=false default)
        s1_payload = {
            "supplier_id": "SUP-1",
            "supplier_name": "Fornecedor Um",
            "min_order_value": 15000.0,
            "container_type": "40_hc",
            "items": [
                {
                    "sku": "SKU-ALPHA",
                    "start_date": start.isoformat(),
                    "end_date": end.isoformat(),
                    "horizon": 4,
                    "provider": "seasonal_naive",
                    "frequency": "W",
                    "current_stock": 10.0,
                    "lead_time_periods": 2,
                    "review_periods": 1,
                    "service_level": 0.9,
                    "min_order_quantity": 20.0,
                    "order_multiple": 5.0,
                    "cost_price": 50.0,
                    "cbm_per_unit": 0.04,
                    "weight_kg_per_unit": 1.1,
                    "master_box_qty": 10.0,
                    "supplier_id": "SUP-1",
                    "supplier_name": "Fornecedor Um",
                },
                {
                    "sku": "SKU-BETA",
                    "start_date": start.isoformat(),
                    "end_date": end.isoformat(),
                    "horizon": 4,
                    "provider": "moving_average",
                    "frequency": "W",
                    "current_stock": 15.0,
                    "lead_time_periods": 2,
                    "review_periods": 1,
                    "inbound_by_period": [5.0, 0.0, 0.0, 0.0],
                    "min_order_quantity": 10.0,
                    "order_multiple": 5.0,
                    "cost_price": 30.0,
                    "cbm_per_unit": 0.05,
                    "weight_kg_per_unit": 1.2,
                    "master_box_qty": 10.0,
                    "supplier_id": "SUP-1",
                    "supplier_name": "Fornecedor Um",
                },
            ],
        }
        py_s1, _ = both("multi-SKU MOV top-up (persist=false default)", s1_payload)
        assert not py_s1[1]["meets_minimum_value"] and len(py_s1[1]["top_up_suggestions"]) > 0
        for url in urls:
            snap = inspect_db(url)
            if snap["runs"] or snap["points"] or snap["metrics"] or snap["decisions"]:
                raise AssertionError(f"persist=false wrote rows to DB: {snap!r}")
        print("PASS persist=false (default): zero database rows written")

        # 2. Multi-supplier grouping fallback + croston_sba + EOQ + 20_dry container
        s2_payload = {
            "min_order_value": 10000.0,
            "container_type": "20_dry",
            "items": [
                {
                    "sku": "SKU-GAMMA",
                    "start_date": start.isoformat(),
                    "end_date": end.isoformat(),
                    "horizon": 4,
                    "provider": "croston_sba",
                    "frequency": "W",
                    "current_stock": 0.0,
                    "lead_time_periods": 2,
                    "review_periods": 2,
                    "cost_price": 80.0,
                    "order_fixed_cost": 400.0,
                    "holding_rate_annual": 0.25,
                    "min_order_quantity": 15.0,
                    "order_multiple": 5.0,
                    "master_box_qty": 5.0,
                    "cbm_per_unit": 0.08,
                    "weight_kg_per_unit": 2.0,
                    "supplier_id": "SUP-2",
                    "supplier_name": "Fornecedor Dois",
                },
                {
                    "sku": "SKU-ALPHA",
                    "start_date": start.isoformat(),
                    "end_date": end.isoformat(),
                    "horizon": 4,
                    "provider": "seasonal_naive",
                    "frequency": "W",
                    "current_stock": 40.0,
                    "lead_time_periods": 2,
                    "review_periods": 1,
                    "cost_price": 50.0,
                    "supplier_id": "SUP-1",
                    "supplier_name": "Fornecedor Um",
                },
            ],
        }
        py_s2, _ = both("multi-supplier fallback + croston_sba + EOQ + 20_dry", s2_payload)
        assert py_s2[1]["supplier_id"] == "SUP-2"
        assert py_s2[1]["items"][0]["recommendation"]["supplier_id"] == "SUP-2"
        assert py_s2[1]["items"][1]["recommendation"]["supplier_id"] == "SUP-1"
        assert py_s2[1]["items"][0]["recommendation"]["economic_order_quantity"] is not None

        # 3. Budget ceiling + global & item max_coverage_periods + weight/CBM caps
        s3_payload = {
            "supplier_id": "SUP-1",
            "min_order_value": 25000.0,
            "container_type": "40_hc",
            "container_cbm_capacity": 12.0,
            "container_weight_capacity_kg": 250.0,
            "budget_ceiling": 8500.0,
            "max_coverage_periods": 10,
            "items": [
                {
                    **s1_payload["items"][0],
                    "max_coverage_periods": 5,  # stricter than global 10
                },
                s1_payload["items"][1],
            ],
        }
        both("constrained top-up (budget, weight, CBM, global+item max coverage)", s3_payload)

        # 3b. Budget exceeded when initial order already exceeds budget_ceiling + include_terminal_statuses=true
        s3b_payload = {
            "supplier_id": "SUP-OVER",
            "min_order_value": 0.0,
            "budget_ceiling": 100.0,
            "items": [
                {
                    **s1_payload["items"][0],
                    "include_terminal_statuses": True,
                }
            ],
        }
        py_s3b, _ = both("budget_exceeded=true + include_terminal_statuses=true", s3b_payload)
        assert py_s3b[1]["budget_exceeded"] is True

        # 4. Sub-window + channel filter + terminal status + material_id mapping + run_backtest=false
        s4_payload = {
            "supplier_id": "SUP-CH",
            "min_order_value": 0.0,
            "items": [
                {
                    "sku": "SKU-CHANNEL",
                    "start_date": sub_start.isoformat(),
                    "end_date": sub_end.isoformat(),
                    "horizon": 4,
                    "provider": "moving_average",
                    "frequency": "W",
                    "channel": "Mercado Livre",
                    "include_terminal_statuses": False,
                    "include_empty": False,
                    "run_backtest": False,
                    "current_stock": 5.0,
                    "lead_time_periods": 2,
                    "cost_price": 25.0,
                },
                {
                    "sku": "SKU-MAT",
                    "start_date": sub_start.isoformat(),
                    "end_date": sub_end.isoformat(),
                    "horizon": 4,
                    "provider": "seasonal_naive",
                    "frequency": "W",
                    "run_backtest": True,
                    "current_stock": 2.0,
                    "lead_time_periods": 2,
                    "cost_price": 20.0,
                },
            ],
        }
        both("sub-window + channel + terminal exclusion + SKU-material mapping", s4_payload)

        # 5. Permissions: regular company user (no procurement.orders_manage) must match Python (200)
        both("regular company member without procurement.orders_manage", s1_payload, token=tokens["reader_a"])

        # 6. persist=true (writes ONLY forecast_runs, forecast_points, forecast_metrics, forecast_decisions)
        s5_payload = {
            "supplier_id": "SUP-PERSIST",
            "supplier_name": "Persisted Supplier",
            "min_order_value": 5000.0,
            "items": [
                {**s1_payload["items"][0], "persist": True},
                {**s1_payload["items"][1], "persist": True, "run_backtest": False},
            ],
        }
        both("persist=true HTTP response", s5_payload)

        db_py, db_rs = (inspect_db(url) for url in urls)
        for snap in (db_py, db_rs):
            assert len(snap["runs"]) == 2
            assert len(snap["points"]) == 8
            assert len(snap["decisions"]) == 2
            assert len(snap["metrics"]) > 0
            assert snap["extra_counts"] == {
                "purchase_import_operation": 0,
                "purchase_order": 0,
                "purchase_item": 0,
                "audit_events": 0,
                "forecast_alerts": 0,
            }
        diffs = equivalent(db_py, db_rs)
        if diffs:
            raise AssertionError("Persisted DB mismatch:\n" + "\n".join(diffs[:12]))
        print("PASS persist=true: forecast_runs, forecast_points, forecast_metrics, forecast_decisions match Python and no extra tables touched")

        # 7. Auth 401 / 403 and tenant isolation
        both("missing auth token returns 401", s1_payload, token="", expected=401)
        both("invalid auth token returns 401", s1_payload, token="invalid.jwt.token", expected=401)
        both("unlinked user returns 403", s1_payload, token=tokens["unlinked"], expected=403)
        both("cross-company slug denied with 403", s1_payload, token=tokens["manager_a"], company=COMPANY_B, expected=403)
        py_b, _ = both(
            "company B isolated SKU-ALPHA series (persist=true)",
            {
                "min_order_value": 0.0,
                "items": [{**s1_payload["items"][0], "supplier_id": "SUP-B", "persist": True}],
            },
            token=tokens["user_b"],
            company=COMPANY_B,
        )
        assert py_b[1]["items"][0]["forecast"]["point_forecast"][0] >= 500.0
        db_py_after_b, db_rs_after_b = (inspect_db(url) for url in urls)
        assert [r["company_id"] for r in db_py_after_b["runs"]] == [1, 1, 2]
        assert [d["company_id"] for d in db_py_after_b["decisions"]] == [1, 1, 2]
        diffs_b = equivalent(db_py_after_b, db_rs_after_b)
        if diffs_b:
            raise AssertionError("Persisted DB after company B mismatch:\n" + "\n".join(diffs_b[:12]))
        print("PASS company B persistence isolation: company 1 and company 2 runs/decisions isolated and identical across Python/Rust")

        # 8. Error parity (400 / 422 / 503)
        both("empty items returns 400", {"items": []}, expected=400)
        both("missing SKU returns 400", {"items": [{**s1_payload["items"][0], "sku": "SKU-NO-HISTORY"}]}, expected=400)
        both("inbound longer than horizon returns 400", {"items": [{**s1_payload["items"][0], "inbound_by_period": [1.0] * 5}]}, expected=400)
        both("unavailable provider returns 503", {"items": [{**s1_payload["items"][0], "provider": "timesfm_2_5"}]}, expected=503)
        both("negative min_order_value returns 422", {**s1_payload, "min_order_value": -1.0}, expected=422)
        both("zero budget_ceiling returns 422", {**s1_payload, "budget_ceiling": 0.0}, expected=422)
        both(
            "start_date > end_date returns 422",
            {"items": [{**s1_payload["items"][0], "start_date": end.isoformat(), "end_date": start.isoformat()}]},
            expected=422,
        )

        print("Supplier-orders consolidation HTTP parity passed")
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
