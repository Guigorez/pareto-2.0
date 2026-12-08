"""Compare category-monthly sales analytics against Python on disposable PostgreSQL 18."""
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
from pathlib import Path

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

ROOT = Path(__file__).resolve().parents[2]
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
PG_BIN = Path(r"C:\Program Files\PostgreSQL\18\bin")
FIXTURE = ROOT / "backend-rust" / "paridade" / "fixtures" / "category_monthly.psql"
ISSUER = ""
KID = "pareto-category-monthly-parity"


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def b64url(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode()


def request(base: str, token: str | None, path: str, company: str):
    headers = {"x-company-slug": company, "x-request-id": "category-monthly-parity"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(base + path, headers=headers)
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
        await c.execute(text("INSERT INTO companies(id,slug,name,erp_server,erp_database,erp_user,erp_password,erp_driver,schema_name,is_active,created_at) VALUES (1,'animoshop','AnimoShop parity','local','local','local','local','local','public',true,now()),(2,'category-other','Other parity','local','local','local','local','local','public',true,now())"))
        await c.execute(text("INSERT INTO \"user\"(id,name,email,role,is_superuser) VALUES ('category-user-1','Category parity 1','category1@example.test','admin',false),('category-user-2','Category parity 2','category2@example.test','admin',false)"))
        await c.execute(text("INSERT INTO account(\"accountId\",\"providerId\",\"userId\") VALUES ('category-sub-1','clerk','category-user-1'),('category-sub-2','clerk','category-user-2')"))
        await c.execute(text("INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES ('category-user-1',1,'admin',true),('category-user-2',2,'admin',true)"))
    await engine.dispose()
asyncio.run(main())'''
    env = os.environ.copy()
    env.update(DATABASE_URL=pg_url, PYTHONPATH=str(ROOT / "backend"))
    subprocess.run([str(PYTHON), "-c", script], cwd=ROOT / "backend", env=env, check=True)


def main() -> int:
    global ISSUER
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="use a prebuilt API executable")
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

    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
    class JWKSHandler(BaseHTTPRequestHandler):
        def do_GET(self):
            body = jwks if self.path == "/.well-known/jwks.json" else b"{}"
            self.send_response(200 if self.path == "/.well-known/jwks.json" else 404)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            if self.path == "/.well-known/jwks.json": self.wfile.write(body)
        def log_message(self, *_): pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), JWKSHandler)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
    scratch = Path(tempfile.mkdtemp(prefix="pareto-category-monthly-parity-"))
    pg_started = False
    processes = []
    log_handle = None
    try:
        subprocess.run([str(PG_BIN / "initdb.exe"), "-D", str(scratch / "data"), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch / "postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        names = ("category_monthly_python", "category_monthly_rust")
        for name in names: subprocess.run([str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", name], check=True)
        urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in names)
        for url in urls:
            bootstrap(url)
            subprocess.run([str(PG_BIN / "psql.exe"), url, "-v", "ON_ERROR_STOP=1", "-f", str(FIXTURE)], check=True, stdout=subprocess.DEVNULL)

        now = datetime.now(timezone.utc)
        def token(subject: str):
            return jwt.encode({"sub": subject, "iss": ISSUER, "iat": now, "exp": now + timedelta(minutes=30)}, key, algorithm="RS256", headers={"kid": KID})
        tokens = {"animoshop": token("category-sub-1"), "category-other": token("category-sub-2")}
        common = os.environ.copy()
        common.update(CLERK_ISSUER=ISSUER, CLERK_JWKS_URL=jwks_url, ENV="test", SECRET_KEY="category-monthly-parity-only")
        pyenv = common | {"DATABASE_URL": urls[0], "BIND_ADDR": f"127.0.0.1:{py_port}", "PYTHONPATH": str(ROOT / "backend")}
        rsenv = common | {"DATABASE_URL": urls[1], "BIND_ADDR": f"127.0.0.1:{rs_port}"}
        cargo_home = ROOT / ".cargo-vendas"
        rustup_home = ROOT / ".rustup-vendas"
        if cargo_home.is_dir(): rsenv["CARGO_HOME"] = str(cargo_home)
        if rustup_home.is_dir(): rsenv["RUSTUP_HOME"] = str(rustup_home)
        rust_exe = args.rust_bin.resolve(strict=True) if args.rust_bin else None
        if rust_exe is None:
            subprocess.run(["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"], cwd=ROOT / "backend-rust", env=rsenv, check=True)
            rust_exe = ROOT / "backend-rust" / "target" / "debug" / "pareto-sales-api.exe"

        rust_log = scratch / "rust.log"
        log_handle = rust_log.open("w", encoding="utf-8")
        processes.append(subprocess.Popen([str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "critical"], cwd=ROOT / "backend", env=pyenv, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
        processes.append(subprocess.Popen([str(rust_exe)], cwd=ROOT / "backend-rust", env=rsenv, stdout=log_handle, stderr=log_handle))
        wait_ready(f"http://127.0.0.1:{py_port}/health", processes[0], "Python", scratch / "python.log")
        wait_ready(f"http://127.0.0.1:{rs_port}/health", processes[1], "Rust", rust_log)
        bases = (f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rs_port}")
        cases = [
            ("all months and item sources", "animoshop", tokens["animoshop"], "/api/v1/sales/analytics/category-monthly?start_date=2025-12-01&end_date=2026-03-31"),
            ("air fryer filter for AnimoShop", "animoshop", tokens["animoshop"], "/api/v1/sales/analytics/category-monthly?start_date=2026-03-01&end_date=2026-03-31&exclude_air_fryer=true"),
            ("air fryer filter false", "animoshop", tokens["animoshop"], "/api/v1/sales/analytics/category-monthly?start_date=2026-03-01&end_date=2026-03-30"),
            ("one date filter and annual boundary", "animoshop", tokens["animoshop"], "/api/v1/sales/analytics/category-monthly?start_date=2026-02-01"),
            ("empty date range", "animoshop", tokens["animoshop"], "/api/v1/sales/analytics/category-monthly?start_date=2026-01-01&end_date=2026-01-31"),
            ("other tenant isolation", "category-other", tokens["category-other"], "/api/v1/sales/analytics/category-monthly?start_date=2026-03-01&end_date=2026-03-31"),
            ("filter applies only to AnimoShop", "category-other", tokens["category-other"], "/api/v1/sales/analytics/category-monthly?start_date=2026-03-01&end_date=2026-03-30&exclude_air_fryer=true"),
        ]
        answers = {}
        failures = 0
        for label, company, auth, path in cases:
            py = request(bases[0], auth, path, company)
            rust = request(bases[1], auth, path, company)
            answers[label] = py[1]
            if py != rust:
                print(f"DIFF {label}: Python={py} Rust={rust}")
                failures += 1
            else:
                print(f"PASS {label}: HTTP {py[0]}")

        for label, base in (("Python", bases[0]), ("Rust", bases[1])):
            unauth = request(base, None, cases[0][3], "animoshop")
            forbidden = request(base, tokens["animoshop"], cases[-1][3], "category-other")
            if unauth[0] != 401 or forbidden[0] != 403:
                print(f"DIFF {label} authorization: unauth={unauth[0]} forbidden-company={forbidden[0]}")
                failures += 1
            else:
                print(f"PASS {label} authorization: unauth=401 forbidden-company=403")

        all_rows = answers["all months and item sources"]
        by_key = {(row["month_key"], row["category"]): row for row in all_rows}
        required = {
            ("2025-12", "Moda e Acessorios"), ("2025-12", "Casa e Cozinha"),
            ("2026-02", "Pet"), ("2026-03", "Moda e Acessorios"), ("2026-03", "Outros"),
        }
        if set(by_key) != required or "2026-01" in {row["month_key"] for row in all_rows}:
            print(f"DIFF expected category/month groups: {sorted(by_key)}")
            failures += 1
        else:
            print("PASS month gaps and cross-year labels")
        if by_key.get(("2025-12", "Moda e Acessorios"), {}).get("revenue") != 60.0 or by_key.get(("2025-12", "Moda e Acessorios"), {}).get("margin_brl") != 20.0:
            print("DIFF item-level revenue/inventory cost override")
            failures += 1
        else:
            print("PASS item revenue and inventory cost override")
        filtered = answers["air fryer filter for AnimoShop"]
        unfiltered = answers["air fryer filter false"]
        other_filtered = answers["filter applies only to AnimoShop"]
        if any(row["category"] == "Outros" for row in filtered) or not any(row["category"] == "Outros" and row["revenue"] == 100.0 for row in unfiltered):
            print("DIFF air fryer filter behavior")
            failures += 1
        else:
            print("PASS AnimoShop air fryer filter")
        if not any(row["category"] == "Outros" and row["revenue"] == 1049.0 for row in other_filtered):
            print("DIFF filter should not apply to other companies")
            failures += 1
        else:
            print("PASS non-AnimoShop filter scope")
        if failures:
            print(f"FAILED: {failures} mismatch(es)")
            return 1
        print("Category-monthly HTTP parity passed")
        return 0
    finally:
        for process in processes:
            process.terminate()
            try: process.wait(timeout=10)
            except subprocess.TimeoutExpired: process.kill()
        if log_handle: log_handle.close()
        jwks_server.shutdown()
        if pg_started:
            subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "stop", "-m", "immediate"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        shutil.rmtree(scratch, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
