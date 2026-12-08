"""Compare Python and Rust forecasting recommendation, decision review, and PO creation endpoints over disposable PostgreSQL 18."""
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
KID = "pareto-forecast-rec-parity"
COMPANY_A = "rec-parity-a"
COMPANY_B = "rec-parity-b"


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def request(
    base: str,
    path: str,
    token: str | None,
    payload: dict | None = None,
    company: str = COMPANY_A,
    request_id: str = "forecast-rec-parity",
) -> tuple[int, object]:
    headers = {
        "x-company-slug": company,
        "Content-Type": "application/json",
        "x-request-id": request_id,
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = None if payload is None else json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        base + path,
        data=data,
        method="POST",
        headers=headers,
    )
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


def equivalent(
    left: object,
    right: object,
    path: str = "$",
    diffs: list[str] | None = None,
    ignore_keys: set[str] | None = None,
) -> list[str]:
    diffs = [] if diffs is None else diffs
    ignore_keys = ignore_keys or set()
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
                if key in ignore_keys:
                    continue
                equivalent(left[key], right[key], f"{path}.{key}", diffs, ignore_keys)
    elif isinstance(left, list) and isinstance(right, list):
        if len(left) != len(right):
            diffs.append(f"{path}: lengths Python={len(left)} Rust={len(right)}")
        else:
            for idx, (a, b) in enumerate(zip(left, right)):
                equivalent(a, b, f"{path}[{idx}]", diffs, ignore_keys)
    elif left != right:
        diffs.append(f"{path}: Python={left!r} Rust={right!r}")
    return diffs


def exec_sql(database_url: str, sql: str) -> None:
    subprocess.run(
        [str(PG_BIN / "psql.exe"), database_url, "-v", "ON_ERROR_STOP=1", "-c", sql],
        check=True,
        stdout=subprocess.DEVNULL,
    )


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
            "VALUES (1,'rec-parity-a','Rec Parity A','local','local','local','local','local','public',true,now()),"
            "(2,'rec-parity-b','Rec Parity B','local','local','local','local','local','public',true,now())"
        ))

        identities = [
            ("user-reader-a", "reader-a-sub", "Reader A", "reader-a@example.test", "user", 1),
            ("user-orders-a", "orders-a-sub", "Orders A", "orders-a@example.test", "user", 1),
            ("user-ops-a", "ops-a-sub", "Ops A", "ops-a@example.test", "user", 1),
            ("user-full-a", "full-a-sub", "Full A", "full-a@example.test", "user", 1),
            ("user-admin-legacy", "admin-legacy-sub", "Admin Legacy", "admin-legacy@example.test", "admin", 1),
            ("user-b", "user-b-sub", "User B", "user-b@example.test", "user", 2),
        ]
        for uid, sub, name, email, role, cid in identities:
            await c.execute(text('INSERT INTO "user"(id,name,email,role,is_superuser) VALUES (:id,:name,:email,:role,false)'), {"id": uid, "name": name, "email": email, "role": role})
            await c.execute(text('INSERT INTO account("accountId","providerId","userId") VALUES (:sub,\'clerk\',:id)'), {"sub": sub, "id": uid})
            await c.execute(text('INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES (:id,:cid,:role,true)'), {"id": uid, "cid": cid, "role": role})

        await c.execute(text(
            "INSERT INTO access_capabilities(id,key,resource,action,is_sensitive,created_at,updated_at) "
            "VALUES (1,'procurement.orders_manage','procurement','orders_manage',false,now(),now()),"
            "(2,'procurement.operations_manage','procurement','operations_manage',false,now(),now()) "
            "ON CONFLICT (id) DO NOTHING"
        ))
        await c.execute(text(
            "INSERT INTO access_roles(id,company_id,slug,name,default_scope,is_system,is_active,created_at,updated_at) "
            "VALUES (1,1,'orders-mgr','Orders Mgr','company',true,true,now(),now()),"
            "(2,1,'ops-mgr','Ops Mgr','company',true,true,now(),now()),"
            "(3,2,'full-mgr-b','Full Mgr B','company',true,true,now(),now()) "
            "ON CONFLICT (id) DO NOTHING"
        ))
        await c.execute(text(
            "INSERT INTO access_role_capabilities(id,role_id,capability_id,created_at) "
            "VALUES (1,1,1,now()),(2,2,2,now()),(3,3,1,now()),(4,3,2,now()) "
            "ON CONFLICT (id) DO NOTHING"
        ))
        await c.execute(text(
            "INSERT INTO user_access_role_assignments(id,company_id,user_id,role_id,is_active,created_at,updated_at) "
            "VALUES (1,1,'user-orders-a',1,true,now(),now()),"
            "(2,1,'user-ops-a',2,true,now(),now()),"
            "(3,1,'user-full-a',1,true,now(),now()),"
            "(4,1,'user-full-a',2,true,now(),now()),"
            "(5,2,'user-b',3,true,now(),now()) "
            "ON CONFLICT (id) DO NOTHING"
        ))

        await c.execute(text("INSERT INTO inventory(company_id,material_id,product_name,sku,quantity,reserved,cost_price,synced_at) VALUES (1,9001,'Mapped Product','SKU-MAT',10,0,30,now()),(1,9002,'Other Material','SKU-OTHER',15,0,20,now())"))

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
            await add_sale(1, dt, "SKU-CHANNEL", 10 + (idx % 4), price=55.0, channel="Mercado Livre", status="completed")
            await add_sale(1, dt, "SKU-CHANNEL", 40, price=55.0, channel="Amazon", status="completed")
            if idx in (4, 10, 15):
                await add_sale(1, dt, "SKU-CHANNEL", 99, price=55.0, channel="Mercado Livre", status="devolvido")
            await add_sale(1, dt, "9001", 12 + (idx % 3), price=45.0, channel="Amazon", legacy_json=(idx % 2 == 0))
            await add_sale(2, dt, "SKU-ALPHA", 500 + idx * 5, price=150.0, channel="Amazon")

            # Inventory snapshots for material 9001 (with stockout at week 10 and omitted row at week 14)
            await c.execute(text(
                "INSERT INTO inventory_item_history(company_id,material_id,snapshot_date,quantity,reserved,cost_price,synced_at) VALUES (1,9002,:dt,10,0,20,now())"
            ), {"dt": dt})
            if idx != 14:
                qty_val = 0.0 if idx == 10 else 20.0
                await c.execute(text(
                    "INSERT INTO inventory_item_history(company_id,material_id,snapshot_date,quantity,reserved,cost_price,synced_at) VALUES (1,9001,:dt,:qty,0,30,now())"
                ), {"dt": dt, "qty": qty_val})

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
            "suggested_quantity,modified_quantity,stockout_probability,likely_stockout_period,likely_stockout_date,reorder_point,target_stock,"
            "economic_order_quantity,cost_price::float8 AS cost_price,estimated_order_value::float8 AS estimated_order_value,"
            "supplier_id,supplier_name,requires_approval,reviewed_by,review_decision,review_notes,"
            "purchase_operation_id,purchase_idempotency_key,metadata_json::jsonb AS metadata FROM forecast_decisions ORDER BY id"
        ))).mappings().all()
        operations = (await c.execute(text(
            "SELECT id,company_id,name,description,incoterms,container_type,status,calculation_mode,extra_cost::float8 AS extra_cost,"
            "dispatch_port,dispatch_destination,exchange_rate,approval_status FROM purchase_import_operation ORDER BY id"
        ))).mappings().all()
        orders = (await c.execute(text(
            "SELECT id,company_id,operation_id,name,supplier,container_type,status,exchange_rate,total_products_value::float8 AS total_products_value FROM purchase_order ORDER BY id"
        ))).mappings().all()
        items = (await c.execute(text(
            "SELECT id,company_id,operation_id,order_id,product_name,product_sku,product_code,ncm_code,quantity,unit_fob::float8 AS unit_fob,"
            "products_value_brl::float8 AS products_value_brl,supplier FROM purchase_item ORDER BY id"
        ))).mappings().all()
        audits = (await c.execute(text(
            "SELECT company_id,actor_type,actor_id,actor_name_snapshot,action,entity_type,entity_id,entity_label_snapshot,"
            "outcome,changes_json::jsonb AS changes,source_client,request_id FROM audit_events "
            "WHERE action IN ('forecast.decision_reviewed','forecast.purchase_operation_created') ORDER BY id"
        ))).mappings().all()
        print(json.dumps({
            "runs": [dict(r) for r in runs],
            "points": [dict(p) for p in points],
            "metrics": [dict(m) for m in metrics],
            "decisions": [dict(d) for d in decisions],
            "operations": [dict(o) for o in operations],
            "orders": [dict(o) for o in orders],
            "items": [dict(i) for i in items],
            "audits": [dict(a) for a in audits],
        }, default=str, sort_keys=True))
    await e.dispose()

asyncio.run(main())'''
    env = os.environ.copy()
    env.update(DATABASE_URL=database_url, PYTHONPATH=str(ROOT / "backend"))
    return json.loads(subprocess.check_output([str(PYTHON), "-c", code], cwd=ROOT / "backend", env=env, text=True))


def assert_equal_http(
    label: str,
    py_resp: tuple[int, object],
    rs_resp: tuple[int, object],
    expected_status: int = 200,
    ignore_keys: set[str] | None = None,
) -> None:
    if py_resp[0] != expected_status or rs_resp[0] != expected_status:
        raise AssertionError(
            f"{label}: expected HTTP {expected_status}; Python={py_resp!r}; Rust={rs_resp!r}"
        )
    if expected_status == 200:
        diffs = equivalent(py_resp[1], rs_resp[1], ignore_keys=ignore_keys)
        if diffs:
            raise AssertionError(f"{label} response mismatch:\n" + "\n".join(diffs[:12]))
    elif expected_status in (400, 404, 409, 503):
        if label.startswith("rec "):
            if not (isinstance(py_resp[1], dict) and "detail" in py_resp[1] and isinstance(rs_resp[1], dict) and "detail" in rs_resp[1]):
                raise AssertionError(f"{label} missing error detail: Python={py_resp[1]!r}; Rust={rs_resp[1]!r}")
        elif py_resp[1] != rs_resp[1]:
            raise AssertionError(
                f"{label} error detail mismatch: Python={py_resp[1]!r}; Rust={rs_resp[1]!r}"
            )
    elif expected_status == 403:
        py_detail = py_resp[1].get("detail", "") if isinstance(py_resp[1], dict) else ""
        rs_detail = rs_resp[1].get("detail", "") if isinstance(rs_resp[1], dict) else ""
        if py_detail.startswith("Permissão necessária:") and py_detail != rs_detail:
            raise AssertionError(
                f"{label} 403 capability detail mismatch: Python={py_resp[1]!r}; Rust={rs_resp[1]!r}"
            )
    print(f"PASS {label}: HTTP {expected_status}" + (" with payload parity" if expected_status == 200 else ""))


def start_servers(
    work: Path,
    rust_bin: Path,
    urls: list[str],
    issuer: str,
    write_actions_enabled: bool,
) -> tuple[list[tuple[subprocess.Popen, object]], str, str]:
    py_port, rust_port = free_port(), free_port()
    common = os.environ.copy()
    common.update(
        CLERK_ISSUER=issuer,
        CLERK_JWKS_URL=issuer + "/.well-known/jwks.json",
        ENV="test",
        SECRET_KEY="local-forecast-rec-parity-only",
        FORECAST_WRITE_ACTIONS_ENABLED="true" if write_actions_enabled else "false",
    )
    pyenv = common.copy()
    pyenv.update(DATABASE_URL=urls[0], BIND_ADDR=f"127.0.0.1:{py_port}", PYTHONPATH=str(ROOT / "backend"))
    rsenv = common.copy()
    rsenv.update(DATABASE_URL=urls[1], BIND_ADDR=f"127.0.0.1:{rust_port}")

    processes = []
    logs = []
    suffix = "enabled" if write_actions_enabled else "disabled"
    for label, cmd, cwd, env in (
        ("python", [str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "error"], ROOT / "backend", pyenv),
        ("rust", [str(rust_bin)], ROOT / "backend-rust", rsenv),
    ):
        log = work / f"{label}_{suffix}.log"
        logs.append(log)
        stream = log.open("w", encoding="utf-8")
        proc = subprocess.Popen(cmd, cwd=cwd, env=env, stdout=stream, stderr=subprocess.STDOUT)
        processes.append((proc, stream))

    py_base = f"http://127.0.0.1:{py_port}"
    rs_base = f"http://127.0.0.1:{rust_port}"
    wait_ready(py_base + "/health", processes[0][0], f"Python ({suffix})", logs[0])
    wait_ready(rs_base + "/health", processes[1][0], f"Rust ({suffix})", logs[1])
    return processes, py_base, rs_base


def stop_servers(processes: list[tuple[subprocess.Popen, object]]) -> None:
    for proc, stream in processes:
        if proc.poll() is None:
            proc.terminate()
        try:
            proc.wait(timeout=10)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait()
        stream.close()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path)
    args = parser.parse_args()
    rust_project = ROOT / "backend-rust"
    rust_bin = (args.rust_bin or rust_project / "target/debug/pareto-sales-api.exe").resolve()
    if args.rust_bin and not rust_bin.is_file():
        parser.error(f"Rust executable not found: {rust_bin}")
    if not PYTHON.is_file() or any(not (PG_BIN / name).is_file() for name in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe")):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")
    if not args.rust_bin:
        subprocess.run(["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"], cwd=rust_project, check=True)

    start = date(2026, 1, 5)
    end = start + timedelta(weeks=19)
    sub_start = start + timedelta(weeks=6)
    sub_end = start + timedelta(weeks=18)

    work = Path(tempfile.mkdtemp(prefix="pareto-forecast-rec-parity-"))
    pgdata = work / "pgdata"
    pgport, jwks_port = free_port(), free_port()
    active_processes: list[tuple[subprocess.Popen, object]] = []
    pg_started, jwks_server = False, None

    try:
        subprocess.run([str(PG_BIN / "initdb.exe"), "-D", str(pgdata), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(pgdata), "-o", f"-h 127.0.0.1 -p {pgport}", "-l", str(work / "postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True

        urls = []
        for db_name in ("forecast_rec_py", "forecast_rec_rs"):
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
                ("orders_a", "orders-a-sub"),
                ("ops_a", "ops-a-sub"),
                ("full_a", "full-a-sub"),
                ("admin_legacy", "admin-legacy-sub"),
                ("user_b", "user-b-sub"),
                ("unlinked", "unlinked-sub"),
            )
        }

        # Phase 1: FORECAST_WRITE_ACTIONS_ENABLED=false (test 503 gate + auth/validation precedence)
        active_processes, py_base, rs_base = start_servers(work, rust_bin, urls, issuer, write_actions_enabled=False)

        def both(
            label: str,
            path: str,
            payload: dict,
            token: str | None = None,
            company: str = COMPANY_A,
            expected: int = 200,
            ignore_keys: set[str] | None = None,
        ) -> tuple[tuple[int, object], tuple[int, object]]:
            tok = tokens["full_a"] if token is None else (None if token == "" else token)
            py_res = request(py_base, path, tok, payload, company)
            rs_res = request(rs_base, path, tok, payload, company)
            assert_equal_http(label, py_res, rs_res, expected, ignore_keys=ignore_keys)
            return py_res, rs_res

        sample_po_payload = {
            "decision_id": 1,
            "idempotency_key": "idem-gate-check-0001",
            "operation_name": "Op Gate Check",
            "supplier_name": "Fornecedor Um",
            "container_type": "40_hc",
            "dispatch_port": "Ningbo",
            "dispatch_destination": "Santos",
            "exchange_rate": 5.0,
            "items": [
                {
                    "sku": "SKU-ALPHA",
                    "product_name": "Alpha",
                    "quantity": 100,
                    "unit_cost_fob_usd": 10.0,
                    "unit_cost_brl": 0.0,
                    "ncm_code": "8504.40.90",
                    "supplier": "Fornecedor Um",
                }
            ],
        }
        both("PO gate disabled returns 503", "/api/v1/forecasting/purchase-orders/create-from-recommendation", sample_po_payload, expected=503)
        both("PO gate disabled still returns 401 when unauthenticated", "/api/v1/forecasting/purchase-orders/create-from-recommendation", sample_po_payload, token="", expected=401)
        both("PO gate disabled still returns 422 on invalid payload", "/api/v1/forecasting/purchase-orders/create-from-recommendation", {**sample_po_payload, "decision_id": 0}, expected=422)

        stop_servers(active_processes)
        active_processes = []

        # Phase 2: FORECAST_WRITE_ACTIONS_ENABLED=true
        active_processes, py_base, rs_base = start_servers(work, rust_bin, urls, issuer, write_actions_enabled=True)

        # --- ROUTE 1: POST /api/v1/forecasting/recommendation ---
        rec_alpha = {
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
            "order_fixed_cost": 300.0,
            "holding_rate_annual": 0.25,
            "cbm_per_unit": 0.04,
            "weight_kg_per_unit": 1.1,
            "master_box_qty": 10.0,
            "max_coverage_periods": 12,
            "supplier_id": "SUP-1",
            "supplier_name": "Fornecedor Um",
        }
        both("recommendation seasonal_naive (persist=false)", "/api/v1/forecasting/recommendation", rec_alpha, token=tokens["reader_a"])
        both(
            "recommendation moving_average + inbound (persist=false)",
            "/api/v1/forecasting/recommendation",
            {
                **rec_alpha,
                "sku": "SKU-BETA",
                "provider": "moving_average",
                "current_stock": 15.0,
                "inbound_by_period": [5.0, 0.0, 0.0, 0.0],
                "cost_price": 30.0,
            },
        )
        both(
            "recommendation croston_sba (persist=false)",
            "/api/v1/forecasting/recommendation",
            {
                **rec_alpha,
                "sku": "SKU-GAMMA",
                "provider": "croston_sba",
                "current_stock": 0.0,
                "cost_price": 80.0,
            },
        )
        py_cov, _ = both(
            "recommendation covered status (high stock)",
            "/api/v1/forecasting/recommendation",
            {**rec_alpha, "current_stock": 5000.0, "order_fixed_cost": 0.0},
        )
        assert py_cov[1]["recommendation"]["status"] == "covered"
        assert py_cov[1]["recommendation"]["suggested_quantity"] == 0.0

        py_insuf, _ = both(
            "recommendation insufficient_horizon",
            "/api/v1/forecasting/recommendation",
            {**rec_alpha, "horizon": 2, "lead_time_periods": 3, "review_periods": 1},
        )
        assert py_insuf[1]["recommendation"]["status"] == "insufficient_horizon"

        both(
            "recommendation SKU-MAT stockout uncensoring + sub-window",
            "/api/v1/forecasting/recommendation",
            {
                **rec_alpha,
                "sku": "SKU-MAT",
                "start_date": sub_start.isoformat(),
                "end_date": sub_end.isoformat(),
                "cost_price": 30.0,
            },
        )
        both(
            "recommendation channel + terminal status exclusion + run_backtest=false",
            "/api/v1/forecasting/recommendation",
            {
                **rec_alpha,
                "sku": "SKU-CHANNEL",
                "provider": "moving_average",
                "channel": "Mercado Livre",
                "include_terminal_statuses": False,
                "include_empty": False,
                "run_backtest": False,
            },
        )

        snap_zero = [inspect_db(u) for u in urls]
        for s in snap_zero:
            if s["runs"] or s["points"] or s["metrics"] or s["decisions"]:
                raise AssertionError(f"persist=false wrote rows: {s!r}")
        print("PASS recommendation persist=false: zero rows written")

        # Recommendation error cases
        both("rec 401 missing token", "/api/v1/forecasting/recommendation", rec_alpha, token="", expected=401)
        both("rec 401 invalid token", "/api/v1/forecasting/recommendation", rec_alpha, token="bad.jwt", expected=401)
        both("rec 403 unlinked user", "/api/v1/forecasting/recommendation", rec_alpha, token=tokens["unlinked"], expected=403)
        both("rec 403 cross-company", "/api/v1/forecasting/recommendation", rec_alpha, company=COMPANY_B, expected=403)
        both("rec 400 missing SKU", "/api/v1/forecasting/recommendation", {**rec_alpha, "sku": "NO-SUCH-SKU"}, expected=400)
        both("rec 400 bad frequency", "/api/v1/forecasting/recommendation", {**rec_alpha, "frequency": "Q"}, expected=400)
        both("rec 400 unknown provider", "/api/v1/forecasting/recommendation", {**rec_alpha, "provider": "bogus"}, expected=400)
        both("rec 400 inbound > horizon", "/api/v1/forecasting/recommendation", {**rec_alpha, "inbound_by_period": [1.0] * 5}, expected=400)
        both("rec 503 unavailable provider", "/api/v1/forecasting/recommendation", {**rec_alpha, "provider": "timesfm_2_5"}, expected=503)
        both("rec 422 negative stock", "/api/v1/forecasting/recommendation", {**rec_alpha, "current_stock": -1.0}, expected=422)
        both("rec 422 invalid service_level", "/api/v1/forecasting/recommendation", {**rec_alpha, "service_level": 1.0}, expected=422)
        both("rec 422 start > end", "/api/v1/forecasting/recommendation", {**rec_alpha, "start_date": end.isoformat(), "end_date": start.isoformat()}, expected=422)
        both("rec 422 unknown field", "/api/v1/forecasting/recommendation", {**rec_alpha, "unexpected": 1}, expected=422)

        # Persist decisions 1..9 for review & PO scenarios
        persisted_defs = [
            ("d1_approve_fob", rec_alpha, COMPANY_A, tokens["reader_a"]),
            ("d2_modify_brl", {**rec_alpha, "sku": "SKU-BETA", "provider": "moving_average", "cost_price": 30.0, "order_fixed_cost": 0.0, "supplier_name": "Fornecedor Dois"}, COMPANY_A, tokens["reader_a"]),
            ("d3_reject", {**rec_alpha, "sku": "SKU-GAMMA", "provider": "croston_sba", "cost_price": 80.0}, COMPANY_A, tokens["reader_a"]),
            ("d4_covered_zero", {**rec_alpha, "current_stock": 5000.0, "order_fixed_cost": 0.0}, COMPANY_A, tokens["reader_a"]),
            ("d5_no_supplier", {**rec_alpha, "supplier_name": None}, COMPANY_A, tokens["reader_a"]),
            ("d6_zero_cost", {**rec_alpha, "cost_price": 0.0, "order_fixed_cost": 0.0}, COMPANY_A, tokens["reader_a"]),
            ("d7_company_b", {**rec_alpha, "supplier_id": "SUP-B", "supplier_name": "Fornecedor B"}, COMPANY_B, tokens["user_b"]),
            ("d8_unreviewed", {**rec_alpha, "sku": "SKU-BETA"}, COMPANY_A, tokens["reader_a"]),
            ("d9_rollback_then_conflict", rec_alpha, COMPANY_A, tokens["reader_a"]),
        ]
        decision_ids = {}
        for label, payload, comp, tok in persisted_defs:
            py_r, rs_r = both(f"persist {label}", "/api/v1/forecasting/recommendation", {**payload, "persist": True}, token=tok, company=comp)
            d_py = py_r[1]["metadata"]["decision_id"]
            d_rs = rs_r[1]["metadata"]["decision_id"]
            assert d_py == d_rs, (label, d_py, d_rs)
            decision_ids[label] = d_py

        # Rollback test on /recommendation persist=true when forecast_decisions insert fails
        rec_rb_trigger = (
            "CREATE FUNCTION fail_decision_insert() RETURNS trigger LANGUAGE plpgsql AS $$ "
            "BEGIN RAISE EXCEPTION 'fixture decision insert failure'; END $$; "
            "CREATE TRIGGER fail_decision_insert BEFORE INSERT ON forecast_decisions FOR EACH ROW EXECUTE FUNCTION fail_decision_insert();"
        )
        for u in urls:
            exec_sql(u, rec_rb_trigger)
        try:
            before_runs = [len(inspect_db(u)["runs"]) for u in urls]
            both("rec persist=true rollback on decision failure", "/api/v1/forecasting/recommendation", {**rec_alpha, "persist": True}, expected=500)
            after_runs = [len(inspect_db(u)["runs"]) for u in urls]
            assert before_runs == after_runs, (before_runs, after_runs)
            print("PASS recommendation persist=true rollback: zero orphan forecast_runs on failure")
        finally:
            for u in urls:
                exec_sql(u, "DROP TRIGGER IF EXISTS fail_decision_insert ON forecast_decisions; DROP FUNCTION IF EXISTS fail_decision_insert();")

        # --- ROUTE 2: POST /api/v1/forecasting/decisions/:decision_id/review ---
        d1 = decision_ids["d1_approve_fob"]
        d2 = decision_ids["d2_modify_brl"]
        d3 = decision_ids["d3_reject"]
        d4 = decision_ids["d4_covered_zero"]
        d5 = decision_ids["d5_no_supplier"]
        d6 = decision_ids["d6_zero_cost"]
        d7 = decision_ids["d7_company_b"]
        d8 = decision_ids["d8_unreviewed"]
        d9 = decision_ids["d9_rollback_then_conflict"]

        # Auth / permission / validation / 404
        both("review 401 missing token", f"/api/v1/forecasting/decisions/{d1}/review", {"decision": "approved"}, token="", expected=401)
        both("review 403 reader_a", f"/api/v1/forecasting/decisions/{d1}/review", {"decision": "approved"}, token=tokens["reader_a"], expected=403)
        both("review 403 ops_a (lacks orders_manage)", f"/api/v1/forecasting/decisions/{d1}/review", {"decision": "approved"}, token=tokens["ops_a"], expected=403)
        both("review 403 admin_legacy without capability", f"/api/v1/forecasting/decisions/{d1}/review", {"decision": "approved"}, token=tokens["admin_legacy"], expected=403)
        both("review 403 cross-company slug", f"/api/v1/forecasting/decisions/{d1}/review", {"decision": "approved"}, token=tokens["orders_a"], company=COMPANY_B, expected=403)
        both("review 404 nonexistent", "/api/v1/forecasting/decisions/999999/review", {"decision": "approved"}, token=tokens["orders_a"], expected=404)
        both("review 404 cross-tenant concealment", f"/api/v1/forecasting/decisions/{d1}/review", {"decision": "approved"}, token=tokens["user_b"], company=COMPANY_B, expected=404)
        both("review 422 invalid decision value", f"/api/v1/forecasting/decisions/{d1}/review", {"decision": "pending"}, token=tokens["orders_a"], expected=422)
        both("review 422 negative modified_quantity", f"/api/v1/forecasting/decisions/{d1}/review", {"decision": "modified", "modified_quantity": -5.0}, token=tokens["orders_a"], expected=422)
        both("review 422 extra field", f"/api/v1/forecasting/decisions/{d1}/review", {"decision": "approved", "extra": 1}, token=tokens["orders_a"], expected=422)
        both("review 400 modified without modified_quantity", f"/api/v1/forecasting/decisions/{d1}/review", {"decision": "modified"}, token=tokens["orders_a"], expected=400)

        # Rollback on review audit failure
        rev_rb_trigger = (
            "CREATE FUNCTION fail_review_audit() RETURNS trigger LANGUAGE plpgsql AS $$ "
            "BEGIN IF NEW.action='forecast.decision_reviewed' THEN RAISE EXCEPTION 'fixture review audit failure'; END IF; RETURN NEW; END $$; "
            "CREATE TRIGGER fail_review_audit BEFORE INSERT ON audit_events FOR EACH ROW EXECUTE FUNCTION fail_review_audit();"
        )
        for u in urls:
            exec_sql(u, rev_rb_trigger)
        try:
            both("review rollback on audit failure", f"/api/v1/forecasting/decisions/{d1}/review", {"decision": "approved", "notes": "rollback"}, token=tokens["orders_a"], expected=500)
            for u in urls:
                d1_row = [d for d in inspect_db(u)["decisions"] if d["id"] == d1][0]
                assert d1_row["review_decision"] is None and d1_row["reviewed_by"] is None, d1_row
            print("PASS review rollback: decision unchanged on audit failure")
        finally:
            for u in urls:
                exec_sql(u, "DROP TRIGGER IF EXISTS fail_review_audit ON audit_events; DROP FUNCTION IF EXISTS fail_review_audit();")

        # Valid reviews
        py_rev1, _ = both("review d1 approved", f"/api/v1/forecasting/decisions/{d1}/review", {"decision": "approved", "notes": "Aprovado"}, token=tokens["orders_a"], ignore_keys={"reviewed_at"})
        d1_suggested = py_rev1[1]["suggested_quantity"]
        both("review d2 modified", f"/api/v1/forecasting/decisions/{d2}/review", {"decision": "modified", "modified_quantity": 120.0, "notes": "Ajustado para 120"}, token=tokens["orders_a"], ignore_keys={"reviewed_at"})
        both("review d3 rejected", f"/api/v1/forecasting/decisions/{d3}/review", {"decision": "rejected", "notes": "Sem orçamento"}, token=tokens["orders_a"], ignore_keys={"reviewed_at"})
        both("review d4 approved (covered)", f"/api/v1/forecasting/decisions/{d4}/review", {"decision": "approved"}, token=tokens["orders_a"], ignore_keys={"reviewed_at"})
        both("review d5 approved (no supplier)", f"/api/v1/forecasting/decisions/{d5}/review", {"decision": "approved"}, token=tokens["orders_a"], ignore_keys={"reviewed_at"})
        both("review d6 approved (zero cost)", f"/api/v1/forecasting/decisions/{d6}/review", {"decision": "approved"}, token=tokens["orders_a"], ignore_keys={"reviewed_at"})
        py_rev7, _ = both("review d7 approved (company B)", f"/api/v1/forecasting/decisions/{d7}/review", {"decision": "approved", "notes": "B approved"}, token=tokens["user_b"], company=COMPANY_B, ignore_keys={"reviewed_at"})
        d7_suggested = py_rev7[1]["suggested_quantity"]
        both("review d9 approved", f"/api/v1/forecasting/decisions/{d9}/review", {"decision": "approved"}, token=tokens["orders_a"], ignore_keys={"reviewed_at"})

        # 409 re-review
        both("review 409 already reviewed", f"/api/v1/forecasting/decisions/{d1}/review", {"decision": "rejected"}, token=tokens["orders_a"], expected=409)

        # --- ROUTE 3: POST /api/v1/forecasting/purchase-orders/create-from-recommendation ---
        po_path = "/api/v1/forecasting/purchase-orders/create-from-recommendation"
        po_d1 = {
            "decision_id": d1,
            "idempotency_key": "idem-key-company-a-0001",
            "operation_name": "Importação Alpha Q1",
            "supplier_name": "fornecedor um",  # case-insensitive match
            "container_type": "40_hc",
            "dispatch_port": "Ningbo",
            "dispatch_destination": "Santos",
            "exchange_rate": 5.0,
            "items": [
                {
                    "sku": "SKU-ALPHA",
                    "product_name": "Alpha Widget",
                    "quantity": int(round(d1_suggested)),
                    "unit_cost_fob_usd": 10.0,  # 10 * 5.0 = 50.0 == decision.cost_price
                    "unit_cost_brl": 0.0,
                    "ncm_code": "8504.40.90",
                    "supplier": "Fornecedor Um",
                }
            ],
        }

        # Auth / permission / validation checks
        both("PO 401 missing token", po_path, po_d1, token="", expected=401)
        both("PO 403 reader_a", po_path, po_d1, token=tokens["reader_a"], expected=403)
        both("PO 403 orders_a (lacks operations_manage)", po_path, po_d1, token=tokens["orders_a"], expected=403)
        both("PO 403 admin_legacy without capability", po_path, po_d1, token=tokens["admin_legacy"], expected=403)
        both("PO 403 cross-company slug", po_path, po_d1, token=tokens["ops_a"], company=COMPANY_B, expected=403)

        both("PO 422 invalid ncm_code", po_path, {**po_d1, "items": [{**po_d1["items"][0], "ncm_code": "1234"}]}, token=tokens["ops_a"], expected=422)
        both("PO 422 short idempotency_key", po_path, {**po_d1, "idempotency_key": "short"}, token=tokens["ops_a"], expected=422)
        both("PO 422 zero exchange_rate", po_path, {**po_d1, "exchange_rate": 0.0}, token=tokens["ops_a"], expected=422)
        both("PO 422 empty items", po_path, {**po_d1, "items": []}, token=tokens["ops_a"], expected=422)
        both("PO 422 extra unknown field", po_path, {**po_d1, "unknown": True}, token=tokens["ops_a"], expected=422)

        # 404 & 400 & 409 business checks
        both("PO 404 nonexistent decision", po_path, {**po_d1, "decision_id": 999999}, token=tokens["ops_a"], expected=404)
        both("PO 404 cross-tenant concealment", po_path, po_d1, token=tokens["user_b"], company=COMPANY_B, expected=404)
        both("PO 409 unreviewed decision", po_path, {**po_d1, "decision_id": d8}, token=tokens["ops_a"], expected=409)
        both("PO 409 rejected decision", po_path, {**po_d1, "decision_id": d3}, token=tokens["ops_a"], expected=409)
        both("PO 409 zero-qty covered decision", po_path, {**po_d1, "decision_id": d4}, token=tokens["ops_a"], expected=409)
        both("PO 409 no supplier on decision", po_path, {**po_d1, "decision_id": d5}, token=tokens["ops_a"], expected=409)
        both("PO 409 zero cost on decision", po_path, {**po_d1, "decision_id": d6}, token=tokens["ops_a"], expected=409)
        both("PO 400 multiple items", po_path, {**po_d1, "items": [po_d1["items"][0], po_d1["items"][0]]}, token=tokens["ops_a"], expected=400)
        both("PO 409 SKU mismatch", po_path, {**po_d1, "items": [{**po_d1["items"][0], "sku": "SKU-BETA"}]}, token=tokens["ops_a"], expected=409)
        both("PO 409 supplier mismatch", po_path, {**po_d1, "supplier_name": "Outro"}, token=tokens["ops_a"], expected=409)
        both("PO 409 item supplier mismatch", po_path, {**po_d1, "items": [{**po_d1["items"][0], "supplier": "Outro"}]}, token=tokens["ops_a"], expected=409)
        both("PO 409 quantity mismatch", po_path, {**po_d1, "items": [{**po_d1["items"][0], "quantity": int(round(d1_suggested)) + 5}]}, token=tokens["ops_a"], expected=409)
        both("PO 409 FOB cost mismatch", po_path, {**po_d1, "items": [{**po_d1["items"][0], "unit_cost_fob_usd": 12.0}]}, token=tokens["ops_a"], expected=409)
        both("PO 409 unit_cost_brl mismatch", po_path, {**po_d1, "items": [{**po_d1["items"][0], "unit_cost_brl": 40.0}]}, token=tokens["ops_a"], expected=409)

        # Rollback test on PO creation (audit trigger failure)
        po_rb_trigger = (
            "CREATE FUNCTION fail_po_audit() RETURNS trigger LANGUAGE plpgsql AS $$ "
            "BEGIN IF NEW.action='forecast.purchase_operation_created' THEN RAISE EXCEPTION 'fixture PO audit failure'; END IF; RETURN NEW; END $$; "
            "CREATE TRIGGER fail_po_audit BEFORE INSERT ON audit_events FOR EACH ROW EXECUTE FUNCTION fail_po_audit();"
        )
        for u in urls:
            exec_sql(u, po_rb_trigger)
        try:
            both("PO rollback on audit failure", po_path, {**po_d1, "decision_id": d9, "idempotency_key": "idem-key-rollback-0001"}, token=tokens["ops_a"], expected=500)
            for u in urls:
                snap = inspect_db(u)
                assert not snap["operations"] and not snap["orders"] and not snap["items"], snap
                d9_row = [d for d in snap["decisions"] if d["id"] == d9][0]
                assert d9_row["purchase_operation_id"] is None and d9_row["purchase_idempotency_key"] is None, d9_row
            print("PASS PO creation rollback: zero operations/orders/items and decision unlinked on failure")
        finally:
            for u in urls:
                exec_sql(u, "DROP TRIGGER IF EXISTS fail_po_audit ON audit_events; DROP FUNCTION IF EXISTS fail_po_audit();")

        # Happy paths
        both("PO create d1 (FOB USD)", po_path, po_d1, token=tokens["ops_a"], ignore_keys={"created_at"})
        po_d2 = {
            "decision_id": d2,
            "idempotency_key": "idem-key-company-a-0002",
            "operation_name": "Importação Beta Modificada",
            "supplier_name": "Fornecedor Dois",
            "container_type": "20_dry",
            "dispatch_port": "Shanghai",
            "dispatch_destination": "Itapoá",
            "exchange_rate": 5.0,
            "items": [
                {
                    "sku": "SKU-BETA",
                    "product_name": "Beta Widget",
                    "quantity": 120,
                    "unit_cost_fob_usd": 0.0,
                    "unit_cost_brl": 30.0,
                    "ncm_code": "8504.40.90",
                }
            ],
        }
        both("PO create d2 (modified qty + BRL cost)", po_path, po_d2, token=tokens["ops_a"], ignore_keys={"created_at"})

        # Cross-tenant idempotency isolation: Company B can reuse the exact same idempotency_key string as Company A
        po_d7 = {
            **po_d1,
            "decision_id": d7,
            "operation_name": "Importação Company B",
            "supplier_name": "Fornecedor B",
            "items": [{**po_d1["items"][0], "quantity": int(round(d7_suggested)), "supplier": "Fornecedor B"}],
        }
        both("PO create d7 (Company B reusing same idempotency_key)", po_path, po_d7, token=tokens["user_b"], company=COMPANY_B, ignore_keys={"created_at"})

        # Idempotency conflict checks
        both("PO 409 retry on same linked decision", po_path, {**po_d1, "idempotency_key": "idem-key-company-a-9999"}, token=tokens["ops_a"], expected=409)
        both("PO 409 idempotency_key already used by d1", po_path, {**po_d1, "decision_id": d9}, token=tokens["ops_a"], expected=409)

        # Full PostgreSQL parity verification
        db_py, db_rs = (inspect_db(u) for u in urls)
        assert len(db_py["runs"]) == 9 and len(db_py["decisions"]) == 9
        assert len(db_py["operations"]) == 3 and len(db_py["orders"]) == 3 and len(db_py["items"]) == 3
        assert len(db_py["audits"]) == 11  # 8 reviews + 3 PO creations
        diffs = equivalent(db_py, db_rs)
        if diffs:
            raise AssertionError("Persisted DB mismatch between Python and Rust:\n" + "\n".join(diffs[:15]))
        print("PASS PostgreSQL parity: all 9 runs/decisions, 3 operations/orders/items, and 11 audit events match identically")

        return 0
    finally:
        stop_servers(active_processes)
        if jwks_server:
            jwks_server.shutdown()
            jwks_server.server_close()
        if pg_started:
            subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(pgdata), "-m", "fast", "stop"], check=False, stdout=subprocess.DEVNULL)
        shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
