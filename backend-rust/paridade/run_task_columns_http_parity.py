"""Exercise task column CRUD against Python and Rust with disposable PostgreSQL 18."""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import threading
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend-rust" / "paridade"))
from run_task_boards_http_parity import (  # reuse the existing isolated PG/JWKS harness
    COMPANY, OTHER_COMPANY, KID, PYTHON, PG_BIN, b64url, bootstrap, free_port,
    request, wait_ready,
)


def comparable(value):
    if isinstance(value, dict):
        return {k: comparable(v) for k, v in value.items() if k not in {"created_at", "updated_at"}}
    if isinstance(value, list):
        return [comparable(v) for v in value]
    return value


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="Use an already built Rust API executable")
    args = parser.parse_args()
    rust_bin = (args.rust_bin or ROOT / "backend-rust" / "target" / "debug" / "pareto-sales-api.exe").resolve()
    if not rust_bin.is_file():
        parser.error(f"Rust executable not found: {rust_bin}; build it or pass --rust-bin")
    if not PYTHON.is_file() or not all((PG_BIN / name).is_file() for name in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe")):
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
            if self.path == "/.well-known/jwks.json": self.wfile.write(jwks)
        def log_message(self, *_args): pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), Handler)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
    import tempfile, time, shutil
    scratch = Path(tempfile.mkdtemp(prefix="pareto-task-columns-parity-"))
    processes = []
    pg_started = False
    server_log = (scratch / "rust.log").open("w", encoding="utf-8")
    failures = 0
    try:
        subprocess.run([str(PG_BIN / "initdb.exe"), "-D", str(scratch / "data"), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch / "postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        dbnames = ("task_columns_python", "task_columns_rust")
        for dbname in dbnames:
            subprocess.run([str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", dbname], check=True)
        urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in dbnames)
        for url in urls:
            bootstrap(url)
            grant = r'''import asyncio,os
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
async def main():
 e=create_async_engine(os.environ['DATABASE_URL'].replace('postgresql://','postgresql+asyncpg://'))
 async with e.begin() as c:
  await c.execute(text("INSERT INTO access_capabilities(key,resource,action,is_sensitive,created_at,updated_at) VALUES ('tasks.columns_manage','tasks','columns_manage',false,now(),now()) ON CONFLICT (key) DO NOTHING"))
  await c.execute(text("INSERT INTO access_role_capabilities(role_id,capability_id,created_at) SELECT r.id,c.id,now() FROM access_roles r CROSS JOIN access_capabilities c WHERE c.key='tasks.columns_manage'"))
 await e.dispose()
asyncio.run(main())'''
            env = os.environ.copy() | {"DATABASE_URL": url}
            subprocess.run([str(PYTHON), "-c", grant], cwd=ROOT / "backend", env=env, check=True)

        now = datetime.now(timezone.utc)
        subjects = ("board-manager-sub", "board-reader-sub", "other-manager-sub")
        tokens = {subject: jwt.encode({"sub": subject, "iss": issuer, "iat": now,
            "exp": now + timedelta(minutes=30)}, key, algorithm="RS256", headers={"kid": KID}) for subject in subjects}
        common = os.environ.copy() | {"CLERK_ISSUER": issuer, "CLERK_JWKS_URL": jwks_url, "ENV": "test", "SECRET_KEY": "task-columns-fixture"}
        pyenv = common | {"DATABASE_URL": urls[0], "BIND_ADDR": f"127.0.0.1:{py_port}", "PYTHONPATH": str(ROOT / "backend")}
        rsenv = common | {"DATABASE_URL": urls[1], "BIND_ADDR": f"127.0.0.1:{rs_port}"}
        processes.append(subprocess.Popen([str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "critical"], cwd=ROOT / "backend", env=pyenv, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
        processes.append(subprocess.Popen([str(rust_bin)], cwd=ROOT / "backend-rust", env=rsenv, stdout=server_log, stderr=server_log))
        wait_ready(f"http://127.0.0.1:{py_port}/health", processes[0], "Python", scratch / "python.log")
        wait_ready(f"http://127.0.0.1:{rs_port}/health", processes[1], "Rust", scratch / "rust.log")
        bases = (f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rs_port}")
        url = "/api/v1/tasks/columns"

        def both(label, path, method="GET", payload=None, subject="board-manager-sub", company=COMPANY, expected=200, body=True):
            nonlocal failures
            responses = [request(base, tokens.get(subject), path, method, payload, company) for base in bases]
            statuses = [r[0] for r in responses]
            if statuses != [expected, expected]:
                print(f"FAIL {label}: statuses={statuses}; bodies={[r[1] for r in responses]}"); failures += 1
            elif body and expected in (200,201) and comparable(responses[0][1]) != comparable(responses[1][1]):
                print(f"FAIL {label}: response difference: {[r[1] for r in responses]}"); failures += 1
            else: print(f"OK {label}: HTTP {statuses}")
            return responses

        both("auth required", url, subject="", expected=401)
        both("empty company list", url)
        both("reader cannot create", url, "POST", {"id":"denied","title":"Denied","order":1}, subject="board-reader-sub", expected=403, body=False)
        both("create column", url, "POST", {"id":"todo","title":"To do","order":20,"color":"#123456"}, expected=201)
        both("create earlier order", url, "POST", {"id":"backlog","title":"Backlog","order":10}, expected=201)
        listed = both("list ordered by order", url)
        if [row["id"] for row in listed[0][1]] != ["backlog","todo"]:
            print(f"FAIL ordering: {listed[0][1]}"); failures += 1
        changed = both("update title, order and color", url+"/todo", "PUT", {"title":"Doing","order":5,"color":None})[0][1]
        if changed["title"] != "Doing" or changed["order"] != 5 or changed["color"] is not None:
            print(f"FAIL update result: {changed}"); failures += 1
        both("other company isolated", url, subject="other-manager-sub", company=OTHER_COMPANY)
        both("cross-company update is hidden", url+"/todo", "PUT", {"title":"Intrusion"}, subject="other-manager-sub", company=OTHER_COMPANY, expected=404, body=False)
        both("delete column", url+"/todo", "DELETE", expected=204, body=False)
        both("deleted column is absent", url)
        persisted_audits = []
        for label, dburl in zip(("Python", "Rust"), urls):
            sql = """SELECT json_build_object(
                'columns', (SELECT json_agg(id ORDER BY id) FROM board_columns),
                'audits', (SELECT json_agg(json_build_array(company_id, actor_id, action, entity_id, changes_json::json) ORDER BY id)
                           FROM audit_events WHERE entity_type='board_column')
            )"""
            stored = json.loads(subprocess.check_output(
                [str(PG_BIN / "psql.exe"), dburl, "-At", "-c", sql], text=True, encoding="utf-8",
            ))
            if stored["columns"] != ["backlog"] or len(stored["audits"] or []) != 4:
                print(f"FAIL persisted results in {label}: {stored}")
                failures += 1
            persisted_audits.append(stored["audits"])
        if persisted_audits[0] != persisted_audits[1]:
            print(f"FAIL persisted audit comparison: {persisted_audits}")
            failures += 1
        else:
            print("OK database: four matching audit events and only backlog remains")
    finally:
        for process in processes:
            process.terminate()
            try: process.wait(timeout=8)
            except subprocess.TimeoutExpired: process.kill()
        server_log.close()
        if pg_started: subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "stop", "-m", "fast"], stdout=subprocess.DEVNULL, check=False)
        jwks_server.shutdown()
        shutil.rmtree(scratch, ignore_errors=True)
    print(f"task columns parity failures={failures}")
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
