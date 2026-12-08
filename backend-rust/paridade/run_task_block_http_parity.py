"""Exercise task block/unblock over Python and Rust HTTP APIs on disposable PostgreSQL 18 databases."""
from __future__ import annotations

import argparse
import base64
import json
import os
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

import run_tasks_crud_http_parity as harness

ROOT = Path(__file__).resolve().parents[2]
FIXTURE = Path(__file__).with_name("fixtures") / "task_block.psql"
COMPANY = harness.COMPANY
OTHER_COMPANY = harness.OTHER_COMPANY
KID = "pareto-task-block-parity"


def port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def request(base: str, token: str | None, path: str, method: str = "GET", payload=None, company=COMPANY):
    raw = None if payload is None else json.dumps(payload).encode()
    headers = {"x-company-slug": company}
    if raw is not None:
        headers["Content-Type"] = "application/json"
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(base + path, data=raw, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=20) as response:
            return response.status, json.loads(response.read())
    except urllib.error.HTTPError as error:
        body = error.read()
        return error.code, json.loads(body) if body else None


def normalize(value):
    if isinstance(value, dict):
        return {key: ("2000-01-01T00:00:00" if key.endswith("_at") and child is not None else normalize(child)) for key, child in value.items()}
    if isinstance(value, list):
        return [normalize(child) for child in value]
    return value


def matching(python, rust):
    python = normalize(python)
    rust = normalize(rust)
    if isinstance(python, dict) and isinstance(rust, dict):
        if "visibility_scope" in python:
            for field, default in harness.RUST_TASK_FIELDS.items():
                if field not in python and rust.get(field) != default:
                    return False
            rust = {key: value for key, value in rust.items() if key in python}
        return python.keys() == rust.keys() and all(matching(python[key], rust[key]) for key in python)
    if isinstance(python, list) and isinstance(rust, list):
        return len(python) == len(rust) and all(matching(left, right) for left, right in zip(python, rust))
    return python == rust


def first_difference(python, rust, path="$ "):
    python = normalize(python)
    rust = normalize(rust)
    if isinstance(python, dict) and isinstance(rust, dict):
        if "visibility_scope" in python:
            rust = {key: value for key, value in rust.items() if key in python}
        if python.keys() != rust.keys():
            return f"{path}: keys Python={sorted(python)} Rust={sorted(rust)}"
        for key in python:
            difference = first_difference(python[key], rust[key], f"{path}.{key}")
            if difference:
                return difference
        return None
    if isinstance(python, list) and isinstance(rust, list):
        if len(python) != len(rust):
            return f"{path}: lengths Python={len(python)} Rust={len(rust)}"
        for index, (left, right) in enumerate(zip(python, rust)):
            difference = first_difference(left, right, f"{path}[{index}]")
            if difference:
                return difference
        return None
    return None if python == rust else f"{path}: Python={ascii(python)} {list(map(ord, python))} Rust={ascii(rust)} {list(map(ord, rust))}"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, default=ROOT / "backend-rust" / "target" / "debug" / "pareto-sales-api.exe")
    args = parser.parse_args()
    rust_bin = args.rust_bin.resolve()
    if not rust_bin.is_file():
        parser.error(f"Rust executable not found: {rust_bin}")
    pg_bin = harness.PG_BIN
    python = harness.PYTHON
    for exe in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe"):
        if not (pg_bin / exe).is_file():
            parser.error(f"PostgreSQL 18 binary missing: {pg_bin / exe}")
    if not python.is_file():
        parser.error(f"Python environment missing: {python}")

    pg_port, jwks_port, py_port, rs_port = (port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    scratch = Path(tempfile.mkdtemp(prefix="pareto-task-block-parity-"))
    processes: list[subprocess.Popen] = []
    logs = []
    servers: list[ThreadingHTTPServer] = []
    pg_started = False
    failures = 0
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    numbers = key.public_key().public_numbers()
    encode = lambda value: base64.urlsafe_b64encode(value).rstrip(b"=").decode("ascii")
    jwks = json.dumps({"keys": [{
        "kty": "RSA", "use": "sig", "alg": "RS256", "kid": KID,
        "n": encode(numbers.n.to_bytes((numbers.n.bit_length() + 7) // 8, "big")),
        "e": encode(numbers.e.to_bytes((numbers.e.bit_length() + 7) // 8, "big")),
    }]}).encode()

    class JwksHandler(BaseHTTPRequestHandler):
        def do_GET(self):  # noqa: N802
            status = 200 if self.path == "/.well-known/jwks.json" else 404
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            if status == 200:
                self.wfile.write(jwks)

        def log_message(self, *_args):
            pass

    try:
        servers.append(ThreadingHTTPServer(("127.0.0.1", jwks_port), JwksHandler))
        threading.Thread(target=servers[0].serve_forever, daemon=True).start()
        subprocess.run([str(pg_bin / "initdb.exe"), "-D", str(scratch / "pg"), "-U", "postgres", "--auth=trust", "--no-locale", "-E", "UTF8"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(pg_bin / "pg_ctl.exe"), "-D", str(scratch / "pg"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch / "postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        db_names = ("task_block_python", "task_block_rust")
        urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in db_names)
        old_env = os.environ.copy()
        os.environ.update(TASK_COMPANY=COMPANY, TASK_OTHER=OTHER_COMPANY)
        try:
            for name, url in zip(db_names, urls):
                subprocess.run([str(pg_bin / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", name], check=True)
                harness.bootstrap(url, "work")
                subprocess.run([str(pg_bin / "psql.exe"), url, "-v", "ON_ERROR_STOP=1", "-f", str(FIXTURE)], check=True, stdout=subprocess.DEVNULL)
        finally:
            os.environ.clear()
            os.environ.update(old_env)

        now = datetime.now(timezone.utc)
        subjects = ("manager-sub", "reader-sub", "other-sub")
        tokens = {subject: jwt.encode({"sub": subject, "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)}, key, algorithm="RS256", headers={"kid": KID}) for subject in subjects}
        common = os.environ.copy() | {"CLERK_ISSUER": issuer, "CLERK_JWKS_URL": issuer + "/.well-known/jwks.json", "ENV": "test", "SECRET_KEY": "task-block-fixture"}
        envs = [
            common | {"DATABASE_URL": urls[0], "BIND_ADDR": f"127.0.0.1:{py_port}", "PYTHONPATH": str(ROOT / "backend")},
            common | {"DATABASE_URL": urls[1], "BIND_ADDR": f"127.0.0.1:{rs_port}"},
        ]
        commands = [
            [str(python), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "critical"],
            [str(rust_bin)],
        ]
        for index, (env, command) in enumerate(zip(envs, commands)):
            log = (scratch / ("python.log" if index == 0 else "rust.log")).open("w", encoding="utf-8")
            logs.append(log)
            processes.append(subprocess.Popen(command, cwd=ROOT / ("backend" if index == 0 else "backend-rust"), env=env, stdout=log, stderr=log))
        bases = [f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rs_port}"]
        for base, process in zip(bases, processes):
            deadline = time.monotonic() + 90
            while time.monotonic() < deadline:
                if process.poll() is not None:
                    raise RuntimeError(f"API exited before readiness: {process.returncode}")
                try:
                    urllib.request.urlopen(base + "/health", timeout=2).close()
                    break
                except OSError:
                    time.sleep(0.25)
            else:
                raise RuntimeError(f"API readiness timeout: {base}")

        def both(label, path, method="POST", payload=None, subject="manager-sub", expected=200, company=COMPANY, compare=True):
            nonlocal failures
            pair = [request(base, tokens.get(subject), path, method, payload, company) for base in bases]
            ok = tuple(item[0] for item in pair) == ((expected, expected) if isinstance(expected, int) else expected)
            if ok and compare:
                ok = matching(pair[0][1], pair[1][1])
            print(("OK " if ok else "FAIL ") + f"{label}: {pair[0][0]}/{pair[1][0]}")
            if not ok:
                print("  Python:", pair[0][1])
                print("  Rust:", pair[1][1])
                if isinstance(pair[0][1], (dict, list)) and isinstance(pair[1][1], (dict, list)):
                    print("  First difference:", first_difference(pair[0][1], pair[1][1]))
                failures += 1
            return pair

        both("missing JWT is rejected", "/api/v1/tasks/501/block", payload={"reason": "Needs input"}, subject="", expected=401, compare=False)
        blocked = both("block records status and reason", "/api/v1/tasks/501/block", payload={"reason": "  Waiting   for supplier  ", "source_client": "web"})
        if blocked[0][1].get("version") != 8 or blocked[1][1].get("blocked_reason") != "Waiting for supplier":
            failures += 1
            print("FAIL block version/reason projection")
        both("repeated block is idempotent", "/api/v1/tasks/501/block", payload={"reason": "Waiting for supplier"})
        both("reader cannot block visible task", "/api/v1/tasks/502/block", payload={"reason": "Needs input"}, subject="reader-sub", expected=403, compare=False)
        both("reader cannot see private task", "/api/v1/tasks/501/block", payload={"reason": "Needs input"}, subject="reader-sub", expected=404, compare=False)
        both("terminal task cannot be blocked", "/api/v1/tasks/503/block", payload={"reason": "Needs input"}, expected=400, compare=False)
        both("other-company task is isolated", "/api/v1/tasks/520/block", payload={"reason": "Needs input"}, subject="other-sub", expected=404, company=COMPANY, compare=False)
        unblocked = both("unblock restores prior status", "/api/v1/tasks/501/unblock")
        if unblocked[0][1].get("status") != "in_progress" or unblocked[1][1].get("version") != 9:
            failures += 1
            print("FAIL restored status/version")
        both("repeated unblock is idempotent", "/api/v1/tasks/501/unblock")
        both("context matches deterministic projection", "/api/v1/tasks/501/context", method="GET")
        both("context migrates legacy task subtasks", "/api/v1/tasks/511/context", method="GET")
        both("context migrates legacy focus criteria", "/api/v1/tasks/512/context", method="GET")
        both("context does not expose private task", "/api/v1/tasks/501/context", method="GET", subject="reader-sub", expected=404, compare=False)
        both("context is isolated by company", "/api/v1/tasks/520/context", method="GET", subject="other-sub", expected=404, company=COMPANY, compare=False)

        queries = [
            "SELECT status||'|'||COALESCE(blocked_from_status,'')||'|'||version FROM tasks WHERE id=501 AND company_id=1",
            "SELECT commitment_status FROM daily_plan_items WHERE task_id=501",
            "SELECT COALESCE(end_reason,'')||'|'||CASE WHEN ended_at IS NULL THEN 'active' ELSE 'ended' END FROM focus_sessions WHERE task_id=501",
            "SELECT string_agg(event_type||':'||COALESCE(from_status,'')||':'||COALESCE(to_status,''),',' ORDER BY id) FROM task_activity WHERE task_id=501",
            "SELECT payload::jsonb->>'blocked_by' FROM task_activity WHERE task_id=501 AND event_type='focus_ended_blocked' ORDER BY id LIMIT 1",
            "SELECT subtasks FROM tasks WHERE id=511",
            "SELECT title||'|'||required||'|'||completed FROM task_checklist_items WHERE task_id=511 ORDER BY position,id LIMIT 1",
            "SELECT completion_criteria FROM task_focus_plans WHERE task_id=512",
            "SELECT title||'|'||required||'|'||completed FROM task_checklist_items WHERE task_id=512 ORDER BY position,id LIMIT 1",
        ]
        for label, query, expected in zip(("task state", "daily commitment", "active focus session", "activity history", "focus audit payload", "legacy subtasks cleared", "subtask checklist", "legacy focus criteria cleared", "focus checklist"), queries,
            ("in_progress||9", "queued", "blocked|ended", "focus_ended_blocked::,task_blocked:in_progress:blocked,task_unblocked:blocked:in_progress", "task-manager", "[]", "Legacy subtask criterion|true|false", "[]", "Legacy plan criterion|true|true")):
            persisted = [subprocess.check_output([str(pg_bin / "psql.exe"), url, "-At", "-c", query], text=True).strip() for url in urls]
            ok = persisted == [expected, expected]
            print(("OK " if ok else "FAIL ") + f"persisted {label}: {persisted}")
            failures += int(not ok)
        if failures:
            for name in ("python.log", "rust.log"):
                path = scratch / name
                if path.exists():
                    print(name + " tail:", path.read_text(encoding="utf-8", errors="replace")[-3000:])
        print(f"Task block/unblock HTTP parity failures: {failures}")
        return int(bool(failures))
    finally:
        for process in processes:
            process.terminate()
        for process in processes:
            try:
                process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                process.kill()
        for log in logs:
            log.close()
        for server in servers:
            server.shutdown()
            server.server_close()
        if pg_started:
            subprocess.run([str(pg_bin / "pg_ctl.exe"), "-D", str(scratch / "pg"), "-m", "fast", "stop"], check=False, stdout=subprocess.DEVNULL)
        import shutil
        shutil.rmtree(scratch, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
