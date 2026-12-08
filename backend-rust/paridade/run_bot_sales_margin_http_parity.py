"""Compare bot-query margin simulation HTTP results against Python on disposable PostgreSQL 18."""
from __future__ import annotations

import argparse
import asyncio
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
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from sqlalchemy import inspect, text
from sqlalchemy.ext.asyncio import create_async_engine

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

ROOT = Path(__file__).resolve().parents[2]
PG = Path(r"C:\Program Files\PostgreSQL\18\bin")
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
FIX = Path(__file__).with_name("fixtures")
COMPANY = "parity-fixture"
OTHER = "parity-secondary"
KID = "pareto-bot-sales-margin-parity"
CLIENT_ID = "openmausbot-test-client"


def port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def call(base: str, path: str, token: str | None, company: str | None = COMPANY):
    headers = {}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    if company is not None:
        headers["x-company-slug"] = company
    request = urllib.request.Request(base + path, headers=headers)
    try:
        with urllib.request.urlopen(request, timeout=25) as response:
            return response.status, json.loads(response.read() or b"null")
    except urllib.error.HTTPError as error:
        body = error.read()
        return error.code, json.loads(body) if body else None


def wait_ready(url: str, process: subprocess.Popen, log: Path):
    deadline = time.monotonic() + 180
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError(f"server exited: {log.read_text(errors='replace')[-4000:]}")
        try:
            urllib.request.urlopen(url, timeout=2).close()
            return
        except OSError:
            time.sleep(0.25)
    raise RuntimeError(f"server readiness timeout: {log.read_text(errors='replace')[-4000:]}")


def complete_purchase_item_fixture_schema(database_url: str):
    """Add nullable model columns absent from the compact shared bootstrap SQL."""
    import sys
    sys.path.insert(0, str(ROOT / "backend"))
    from app.modules.purchase.models import PurchaseItem

    async def apply():
        url = database_url.replace("postgresql://", "postgresql+asyncpg://", 1)
        engine = create_async_engine(url)
        async with engine.begin() as connection:
            current = await connection.run_sync(lambda sync: {column["name"] for column in inspect(sync).get_columns("purchase_item")})
            for column in PurchaseItem.__table__.columns:
                if column.name not in current:
                    sql_type = column.type.compile(dialect=engine.sync_engine.dialect)
                    await connection.execute(text(f'ALTER TABLE purchase_item ADD COLUMN "{column.name}" {sql_type}'))
        await engine.dispose()

    asyncio.run(apply())


def same(a, b, path="$", tolerance=1e-6):
    if isinstance(a, dict) and isinstance(b, dict):
        if a.keys() != b.keys():
            return f"{path} keys differ: {a.keys()} vs {b.keys()}"
        for key in a:
            issue = same(a[key], b[key], f"{path}.{key}", tolerance)
            if issue:
                return issue
    elif isinstance(a, list) and isinstance(b, list):
        if len(a) != len(b):
            return f"{path} lengths differ: {len(a)} vs {len(b)}"
        for index, (left, right) in enumerate(zip(a, b)):
            issue = same(left, right, f"{path}[{index}]", tolerance)
            if issue:
                return issue
    elif isinstance(a, (int, float)) and not isinstance(a, bool) and isinstance(b, (int, float)) and not isinstance(b, bool):
        if abs(a - b) > tolerance:
            return f"{path}: {a} != {b}"
    elif a != b:
        return f"{path}: {a!r} != {b!r}"
    return None


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--rust-bin", required=True, type=Path, help="prebuilt pareto-sales-api executable; runner does not rebuild")
    args = parser.parse_args()
    binary = args.rust_bin.resolve()
    if not PYTHON.is_file() or not binary.is_file() or any(not (PG / name).is_file() for name in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe")):
        raise SystemExit("Requires backend/.venv, --rust-bin and PostgreSQL 18 binaries")

    pg_port, jwks_port, py_port, rs_port = (port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    public = key.public_key().public_numbers()
    jwks = json.dumps({"keys": [{"kty": "RSA", "use": "sig", "alg": "RS256", "kid": KID,
        "n": b64url(public.n.to_bytes((public.n.bit_length() + 7) // 8, "big")),
        "e": b64url(public.e.to_bytes((public.e.bit_length() + 7) // 8, "big"))}]}).encode()

    class JWKS(BaseHTTPRequestHandler):
        def do_GET(self):
            payload = jwks if self.path == "/.well-known/jwks.json" else b"{}"
            self.send_response(200 if self.path == "/.well-known/jwks.json" else 404)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
        def log_message(self, *_):
            pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), JWKS)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
    now = datetime.now(timezone.utc)
    session_token = jwt.encode({"sub": "parity-sub", "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)}, key, algorithm="RS256", headers={"kid": KID})
    oauth_read = jwt.encode({"sub": "parity-sub", "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30), "client_id": CLIENT_ID, "scope": "pareto:read"}, key, algorithm="RS256", headers={"kid": KID})
    oauth_no_scope = jwt.encode({"sub": "parity-sub", "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30), "client_id": CLIENT_ID, "scope": "openid"}, key, algorithm="RS256", headers={"kid": KID})

    scratch = Path(tempfile.mkdtemp(prefix="pareto-bot-sales-margin-", dir="D:/"))
    pg_started = False
    processes: list[subprocess.Popen] = []
    log_files = []
    failures = 0
    try:
        subprocess.run([str(PG / "initdb.exe"), "-D", str(scratch / "data"), "-U", "postgres", "--auth=trust", "--encoding=UTF8", "--locale=C"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG / "pg_ctl.exe"), "-D", str(scratch / "data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch / "postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        urls = []
        for name in ("margin_python", "margin_rust"):
            subprocess.run([str(PG / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", name], check=True)
            url = f"postgresql://postgres@127.0.0.1:{pg_port}/{name}"
            urls.append(url)
            env = os.environ.copy()
            env["PGCLIENTENCODING"] = "UTF8"
            for fixture in (FIX / "sales_dashboard.sql", FIX / "sales_margin_simulation.psql"):
                subprocess.run([str(PG / "psql.exe"), url, "-v", "ON_ERROR_STOP=1", "-f", str(fixture)], check=True, stdout=subprocess.DEVNULL, env=env)
            complete_purchase_item_fixture_schema(url)

        common = os.environ.copy()
        common.update(CLERK_ISSUER=issuer, CLERK_JWKS_URL=issuer + "/.well-known/jwks.json", ENV="test", SECRET_KEY="local-margin-parity-only", PARETO_MCP_OAUTH_CLIENT_ID=CLIENT_ID)
        pyenv = common | {"DATABASE_URL": urls[0], "BIND_ADDR": f"127.0.0.1:{py_port}", "PYTHONPATH": str(ROOT / "backend")}
        rsenv = common | {"DATABASE_URL": urls[1], "BIND_ADDR": f"127.0.0.1:{rs_port}"}
        if (ROOT / ".cargo-vendas").is_dir(): rsenv["CARGO_HOME"] = str(ROOT / ".cargo-vendas")
        if (ROOT / ".rustup-vendas").is_dir(): rsenv["RUSTUP_HOME"] = str(ROOT / ".rustup-vendas")
        pylog = (scratch / "python.log").open("w", encoding="utf-8")
        rslog = (scratch / "rust.log").open("w", encoding="utf-8")
        log_files.extend((pylog, rslog))
        processes = [
            subprocess.Popen([str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "critical"], cwd=ROOT / "backend", env=pyenv, stdout=pylog, stderr=pylog),
            subprocess.Popen([str(binary)], cwd=ROOT / "backend-rust", env=rsenv, stdout=rslog, stderr=rslog),
        ]
        bases = (f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rs_port}")
        wait_ready(bases[0] + "/health", processes[0], scratch / "python.log")
        wait_ready(bases[1] + "/health", processes[1], scratch / "rust.log")

        def check(label, path, *, token=session_token, company=COMPANY, status=200, compare=True):
            nonlocal failures
            results = [call(base, path, token, company) for base in bases]
            issue = None
            if results[0][0] != status or results[1][0] != status:
                issue = f"HTTP Python/Rust={results[0][0]}/{results[1][0]}, expected {status}"
            elif compare and status == 200:
                issue = same(results[0][1], results[1][1])
            if issue:
                print(f"FAIL {label}: {issue}; Python={results[0][1]} Rust={results[1][1]}")
                failures += 1
            else:
                print(f"OK {label}: HTTP {status}" + (f", {results[0][1].get('unit_price')} BRL/item" if status == 200 else ""))
            return results

        base = "/api/v1/bot-query/sales/margin/simulation?"
        quote = lambda s: urllib.parse.quote(s, safe="")
        check("direct input, rules, volume and explicit freight", base + "marketplace=SHOPEE&volume=3&unit_cost=20.125&unit_price=80&freight_per_unit=2.35&tax_credit_per_unit=0.75&ads_cost=7.33&other_costs=4.44")
        check("catalog cost precedence, tax credit and weight-tier freight", base + "marketplace=SHOPEE&volume=2&sku=SKU-MARGIN&unit_price=120&ads_cost=3.21")
        check("target margin rounds upward through commission and freight tiers", base + "marketplace=SHOPEE&volume=5&sku=SKU-MARGIN&target_margin_percent=12.5&ads_cost=13.17&other_costs=6.28")
        check("numeric SKU resolves material id", base + "marketplace=ML&volume=4&sku=008102&unit_price=50")
        check("empty costs use company defaults", base + "marketplace=GERAL&volume=1&unit_cost=0&unit_price=10&freight_per_unit=0")
        check("empty catalog match returns not found", base + "volume=1&sku=ABSENT&unit_price=10", status=404, compare=False)
        check("company isolation uses secondary product/config", base + "marketplace=SHOPEE&volume=1&sku=SKU-MARGIN&unit_price=100", company=OTHER)
        check("unauthorized company is forbidden", base + "volume=1&unit_cost=1&unit_price=10", company="no-such-company", status=403, compare=False)
        check("session required", base + "volume=1&unit_cost=1&unit_price=10", token=None, status=401, compare=False)
        check("OAuth read scope permitted", base + "volume=1&unit_cost=10&unit_price=30", token=oauth_read)
        check("OAuth missing read scope denied", base + "volume=1&unit_cost=10&unit_price=30", token=oauth_no_scope, status=403, compare=False)
        check("route rejects unrelated period filter", base + "volume=1&unit_cost=1&unit_price=10&start_date=2026-01-01", status=422, compare=False)
        check("invalid numeric query rejected", base + "volume=1&unit_cost=NaN&unit_price=10", status=422, compare=False)
        print(f"Bot sales margin HTTP parity failures: {failures}")
        if failures:
            print("PYTHON LOG:", (scratch / "python.log").read_text(errors="replace")[-4000:])
            print("RUST LOG:", (scratch / "rust.log").read_text(errors="replace")[-4000:])
        return int(bool(failures))
    finally:
        for process in reversed(processes):
            if process.poll() is None:
                process.terminate()
                process.wait(timeout=10)
        jwks_server.shutdown()
        jwks_server.server_close()
        if pg_started:
            subprocess.run([str(PG / "pg_ctl.exe"), "-D", str(scratch / "data"), "stop", "-m", "fast"], stdout=subprocess.DEVNULL, check=False)
        for log_file in log_files:
            log_file.close()
        shutil.rmtree(scratch, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
