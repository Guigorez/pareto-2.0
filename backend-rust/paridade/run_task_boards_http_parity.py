"""Exercise task-board HTTP behavior against Python and Rust on disposable PostgreSQL 18."""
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
COMPANY = "task-board-parity"
OTHER_COMPANY = "task-board-parity-other"
KID = "pareto-task-board-parity"


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def request(base: str, token: str | None, path: str, method="GET", payload=None, company=COMPANY):
    raw = None if payload is None else json.dumps(payload).encode("utf-8")
    headers = {"x-company-slug": company, "x-request-id": "task-board-parity"}
    if raw is not None:
        headers["Content-Type"] = "application/json"
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(base + path, data=raw, method=method, headers=headers)
    try:
        response = urllib.request.urlopen(req, timeout=20)
    except urllib.error.HTTPError as error:
        body = error.read()
        if not body:
            return error.code, None
        try:
            return error.code, json.loads(body)
        except json.JSONDecodeError:
            return error.code, body.decode("utf-8", errors="replace")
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
            time.sleep(0.25)
    raise RuntimeError(f"{label} did not become ready")


def comparable(value):
    if isinstance(value, dict):
        return {key: comparable(item) for key, item in value.items() if key not in {"created_at", "updated_at"}}
    if isinstance(value, list):
        return [comparable(item) for item in value]
    return value


def bootstrap(database_url: str):
    script = r'''import asyncio, os
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlmodel import SQLModel
from app.core.database import register_sqlmodel_metadata
register_sqlmodel_metadata()
async def main():
    url=os.environ['DATABASE_URL'].replace('postgresql://','postgresql+asyncpg://')
    engine=create_async_engine(url)
    async with engine.begin() as conn:
        await conn.run_sync(SQLModel.metadata.create_all)
        await conn.execute(text('CREATE TABLE "user" (id text PRIMARY KEY, name text, nickname text, image text, email text, role text, is_superuser boolean NOT NULL DEFAULT false)'))
        await conn.execute(text('CREATE TABLE account ("accountId" text NOT NULL, "providerId" text NOT NULL, "userId" text NOT NULL)'))
        await conn.execute(text("INSERT INTO companies(id,slug,name,erp_server,erp_database,erp_user,erp_password,erp_driver,schema_name,is_active,created_at) VALUES (1,:slug,'Task boards','local','local','local','local','local','public',true,now()),(2,:other,'Other task boards','local','local','local','local','local','public',true,now())"), {'slug':os.environ['TASK_BOARD_COMPANY'],'other':os.environ['TASK_BOARD_OTHER_COMPANY']})
        await conn.execute(text('INSERT INTO "user"(id,name,email,role,is_superuser) VALUES (\'board-manager\',\'Board Manager\',\'board-manager@example.test\',\'user\',false),(\'board-reader\',\'Board Reader\',\'board-reader@example.test\',\'user\',false),(\'other-manager\',\'Other Manager\',\'other-manager@example.test\',\'user\',false)'))
        await conn.execute(text('INSERT INTO account("accountId","providerId","userId") VALUES (\'board-manager-sub\',\'clerk\',\'board-manager\'),(\'board-reader-sub\',\'clerk\',\'board-reader\'),(\'other-manager-sub\',\'clerk\',\'other-manager\')'))
        await conn.execute(text("INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES ('board-manager',1,'user',true),('board-reader',1,'user',false),('other-manager',2,'user',true)"))
        await conn.execute(text("INSERT INTO access_capabilities(key,resource,action,is_sensitive,created_at,updated_at) VALUES ('tasks.boards_manage','tasks','boards_manage',false,now(),now())"))
        await conn.execute(text("INSERT INTO access_roles(id,company_id,slug,name,default_scope,is_system,is_active,created_at,updated_at) VALUES (1,1,'board-manager','Board Manager','company',true,true,now(),now()),(2,2,'other-board-manager','Other Board Manager','company',true,true,now(),now())"))
        await conn.execute(text("INSERT INTO access_role_capabilities(role_id,capability_id,created_at) SELECT r.id,c.id,now() FROM access_roles r CROSS JOIN access_capabilities c WHERE c.key='tasks.boards_manage'"))
        await conn.execute(text("INSERT INTO user_access_role_assignments(company_id,user_id,role_id,is_active,created_at,updated_at) VALUES (1,'board-manager',1,true,now(),now()),(2,'other-manager',2,true,now(),now())"))
    await engine.dispose()
asyncio.run(main())'''
    env = os.environ.copy()
    env.update(DATABASE_URL=database_url, TASK_BOARD_COMPANY=COMPANY,
               TASK_BOARD_OTHER_COMPANY=OTHER_COMPANY, PYTHONPATH=str(ROOT / "backend"))
    subprocess.run([str(PYTHON), "-c", script], cwd=ROOT / "backend", env=env, check=True)


def main() -> int:
    required = ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe")
    if not PYTHON.is_file() or any(not (PG_BIN / exe).is_file() for exe in required):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")

    pg_port, jwks_port, py_port, rs_port = (free_port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    jwks_url = issuer + "/.well-known/jwks.json"
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    numbers = key.public_key().public_numbers()
    jwks = json.dumps({"keys": [{"kty": "RSA", "use": "sig", "alg": "RS256", "kid": KID,
        "n": b64url(numbers.n.to_bytes((numbers.n.bit_length()+7)//8, "big")),
        "e": b64url(numbers.e.to_bytes((numbers.e.bit_length()+7)//8, "big"))}]}).encode()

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
    scratch = Path(tempfile.mkdtemp(prefix="pareto-task-boards-parity-"))
    processes: list[subprocess.Popen] = []
    pg_started = False
    rust_log = scratch / "rust.log"
    log_handle = None
    failures = 0
    try:
        subprocess.run([str(PG_BIN / "initdb.exe"), "-D", str(scratch / "data"), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch / "postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        db_names = ("task_boards_python", "task_boards_rust")
        for name in db_names:
            subprocess.run([str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", name], check=True)
        urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in db_names)
        for url in urls:
            bootstrap(url)

        now = datetime.now(timezone.utc)
        subjects = ("board-manager-sub", "board-reader-sub", "other-manager-sub")
        tokens = {subject: jwt.encode({"sub": subject, "iss": issuer, "iat": now,
            "exp": now + timedelta(minutes=30)}, key, algorithm="RS256", headers={"kid": KID})
            for subject in subjects}
        common = os.environ.copy()
        common.update(CLERK_ISSUER=issuer, CLERK_JWKS_URL=jwks_url, ENV="test", SECRET_KEY="task-board-parity-only")
        python_env = common | {"DATABASE_URL": urls[0], "BIND_ADDR": f"127.0.0.1:{py_port}", "PYTHONPATH": str(ROOT / "backend")}
        rust_env = common | {"DATABASE_URL": urls[1], "BIND_ADDR": f"127.0.0.1:{rs_port}"}
        cargo_home, rustup_home = ROOT / ".cargo-vendas", ROOT / ".rustup-vendas"
        if cargo_home.is_dir(): rust_env["CARGO_HOME"] = str(cargo_home)
        if rustup_home.is_dir(): rust_env["RUSTUP_HOME"] = str(rustup_home)
        log_handle = rust_log.open("w", encoding="utf-8")
        subprocess.run(["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"], cwd=ROOT / "backend-rust", env=rust_env, check=True)
        rust_exe = ROOT / "backend-rust" / "target" / "debug" / "pareto-sales-api.exe"
        processes.append(subprocess.Popen([str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "critical"], cwd=ROOT / "backend", env=python_env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
        processes.append(subprocess.Popen([str(rust_exe)], cwd=ROOT / "backend-rust", env=rust_env, stdout=log_handle, stderr=log_handle))
        wait_ready(f"http://127.0.0.1:{py_port}/health", processes[0], "Python", scratch / "python.log")
        wait_ready(f"http://127.0.0.1:{rs_port}/health", processes[1], "Rust", rust_log)
        bases = (f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rs_port}")

        def both(label: str, path: str, method="GET", payload=None, subject="board-manager-sub", expected=200, company=COMPANY):
            nonlocal failures
            responses = [request(base, tokens.get(subject), path, method, payload, company) for base in bases]
            if responses[0][0] != responses[1][0]:
                print(f"DIFF {label}: Python={responses[0][0]} Rust={responses[1][0]}")
                failures += 1
            elif expected in (200, 201) and comparable(responses[0][1]) != comparable(responses[1][1]):
                print(f"DIFF {label} bodies: Python={responses[0][1]} Rust={responses[1][1]}")
                failures += 1
            elif responses[0][0] != expected:
                print(f"FAIL {label}: HTTP {responses[0][0]} expected {expected}: {responses[0][1]}")
                failures += 1
            else:
                print(f"OK {label}: HTTP {expected}")
            return responses

        boards_path = "/api/v1/tasks/boards"
        both("boards require authentication", boards_path, subject="", expected=401)
        both("blank board name rejected", boards_path, "POST", {"name": "   "}, expected=400)
        both("missing name rejected by schema", boards_path, "POST", {"description": "Missing name"}, expected=422)
        both("reader cannot create board", boards_path, "POST", {"name": "Denied"}, subject="board-reader-sub", expected=403)
        denied = both("manager cannot select another company", boards_path, "POST", {"name": "Cross tenant"}, company=OTHER_COMPANY, expected=403)
        first = both("create trimmed board and normalize empty description", boards_path, "POST", {"name": "  Alpha  ", "description": "  "}, expected=201)
        first_id = first[0][1]["id"]
        if first[0][1]["name"] != "Alpha" or first[0][1]["description"] is not None:
            print(f"FAIL board normalization: {first[0][1]}"); failures += 1
        both("read after create", boards_path)
        second = both("create second board", boards_path, "POST", {"name": "Beta", "description": "  Planning  "}, expected=201)
        if second[0][1]["description"] != "Planning":
            print(f"FAIL description normalization: {second[0][1]}"); failures += 1
        listed = both("created boards retain creation order", boards_path)
        if [item["name"] for item in listed[0][1]] != ["Alpha", "Beta"]:
            print(f"FAIL board order: {listed[0][1]}"); failures += 1
        both("company two starts isolated", boards_path, subject="other-manager-sub", company=OTHER_COMPANY)
        other = both("company two can create own board", boards_path, "POST", {"name": "Other Alpha"}, subject="other-manager-sub", expected=201, company=OTHER_COMPANY)
        if other[0][1]["id"] == first_id:
            print("FAIL global company ids should differ in independent API databases"); failures += 1

        trigger_sql = "CREATE FUNCTION fail_task_board_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action='task.board_created' THEN RAISE EXCEPTION 'fixture audit failure'; END IF; RETURN NEW; END $$; CREATE TRIGGER fail_task_board_audit BEFORE INSERT ON audit_events FOR EACH ROW EXECUTE FUNCTION fail_task_board_audit();"
        for url in urls:
            subprocess.run([str(PG_BIN / "psql.exe"), url, "-v", "ON_ERROR_STOP=1", "-c", trigger_sql], check=True, capture_output=True, text=True)
        rollback_responses = [request(base, tokens["board-manager-sub"], boards_path, "POST", {"name": "Rollback"}) for base in bases]
        print(f"AUDIT FAILURE HTTP: Python={rollback_responses[0][0]} Rust={rollback_responses[1][0]}")
        if rollback_responses[0][0] not in (201, 500) or rollback_responses[1][0] != 500:
            print(f"FAIL unexpected audit failure responses: {rollback_responses}"); failures += 1
        for label, url in zip(("Python", "Rust"), urls):
            persisted = subprocess.run([str(PG_BIN / "psql.exe"), url, "-At", "-c", "SELECT (SELECT count(*) FROM task_boards WHERE name='Rollback') || ':' || (SELECT count(*) FROM audit_events WHERE entity_type='task_board')"], check=True, capture_output=True, text=True).stdout.strip()
            if persisted != "0:3":
                print(f"FAIL non-atomic board/audit write {label}: {persisted}"); failures += 1
            subprocess.run([str(PG_BIN / "psql.exe"), url, "-c", "DROP TRIGGER fail_task_board_audit ON audit_events; DROP FUNCTION fail_task_board_audit()"], check=True, capture_output=True, text=True)

        for label, url in zip(("Python", "Rust"), urls):
            boards = subprocess.run([str(PG_BIN / "psql.exe"), url, "-At", "-c", "SELECT company_id || ':' || name FROM task_boards ORDER BY company_id,created_at,id"], check=True, capture_output=True, text=True).stdout.strip().splitlines()
            columns = subprocess.run([str(PG_BIN / "psql.exe"), url, "-At", "-c", "SELECT count(*) FROM board_columns"], check=True, capture_output=True, text=True).stdout.strip()
            audit = subprocess.run([str(PG_BIN / "psql.exe"), url, "-At", "-c", "SELECT action || ':' || actor_id || ':' || actor_name_snapshot || ':' || request_id || ':' || changes_json FROM audit_events WHERE entity_type='task_board' ORDER BY id"], check=True, capture_output=True, text=True).stdout.strip().splitlines()
            print(f"DB {label}: boards={boards}; board_columns={columns}; board_audit={audit}")
            if boards != ["1:Alpha", "1:Beta", "2:Other Alpha"]:
                print(f"FAIL persisted tenant board rows {label}: {boards}"); failures += 1
            if columns != "0":
                print(f"FAIL board creation unexpectedly synthesized columns {label}: {columns}"); failures += 1
            if len(audit) != 3 or not all("task.board_created:" in line and "task-board-parity" in line for line in audit):
                print(f"FAIL audit event persistence/context {label}: {audit}"); failures += 1

        print(f"Task boards HTTP parity failures: {failures}")
        if failures:
            print("RUST LOG:", rust_log.read_text(encoding="utf-8", errors="replace")[-6000:])
        return int(bool(failures))
    except Exception:
        if rust_log.exists():
            print("RUST LOG:", rust_log.read_text(encoding="utf-8", errors="replace")[-6000:])
        raise
    finally:
        for process in reversed(processes):
            if process.poll() is None:
                process.terminate()
                try: process.wait(timeout=10)
                except subprocess.TimeoutExpired: process.kill()
        if pg_started:
            subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-m", "fast", "stop"], check=False, stdout=subprocess.DEVNULL)
        jwks_server.shutdown()
        jwks_server.server_close()
        if log_handle:
            log_handle.close()
        shutil.rmtree(scratch, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
