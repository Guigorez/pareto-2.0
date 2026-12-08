"""Compare Meu Dia HTTP actions against Python with disposable PostgreSQL."""
from __future__ import annotations

import base64
import json
import os
import socket
import subprocess
import sys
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
PG_BIN = harness.PG_BIN
PYTHON = harness.PYTHON
COMPANY = harness.COMPANY
OTHER_COMPANY = harness.OTHER_COMPANY
KID = "pareto-focus-http-parity"


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def normalized(value):
    if isinstance(value, dict):
        result = {}
        for key, child in value.items():
            if key in {"server_time", "elapsed_seconds", "plan_id"} or (key == "id" and "task_id" in value):
                continue
            if key.endswith("_at") and child is not None:
                result[key] = "2000-01-01T00:00:00"
            else:
                result[key] = normalized(child)
        return result
    if isinstance(value, list):
        return [normalized(child) for child in value]
    return value


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    pg_port, jwks_port, py_port, rs_port = (free_port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    scratch = Path(tempfile.mkdtemp(prefix="pareto-focus-http-parity-"))
    processes: list[subprocess.Popen] = []
    jwks_server = None
    pg_started = False
    rust_log = None
    py_log = None
    failures = 0
    for exe in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe"):
        if not (PG_BIN / exe).is_file():
            raise SystemExit(f"PostgreSQL binaries missing: {PG_BIN / exe}")
    if not PYTHON.is_file():
        raise SystemExit(f"Python environment missing: {PYTHON}")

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
            self.send_header("Content-Length", str(len(jwks) if status == 200 else 0))
            self.end_headers()
            if status == 200:
                self.wfile.write(jwks)

        def log_message(self, *_args):
            pass

    try:
        jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), JwksHandler)
        threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
        subprocess.run([str(PG_BIN / "initdb.exe"), "-D", str(scratch / "data"), "-U", "postgres", "--auth=trust", "--no-locale", "-E", "UTF8"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch / "postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        database_urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in ("focus_python", "focus_rust"))
        for name, url in zip(("focus_python", "focus_rust"), database_urls):
            subprocess.run([str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", name], check=True)
            harness.bootstrap(url, "work")
            subprocess.run([str(PG_BIN / "psql.exe"), url, "-v", "ON_ERROR_STOP=1", "-c", '''
                INSERT INTO teams(id,name) VALUES (1,'team-1');
                INSERT INTO "user"(id,name,email,role,is_superuser) VALUES ('team-member','Team Member','team@example.test','user',false);
                INSERT INTO account("accountId","providerId","userId") VALUES ('team-member-sub','clerk','team-member');
                INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES ('team-member',1,'user',true);
                INSERT INTO organization_team_memberships(company_id,user_id,team_id,membership_role,is_active,authority_level,created_at,updated_at) VALUES (1,'team-member',1,'member',true,'management',now(),now());
            '''.strip()], check=True, stdout=subprocess.DEVNULL)

        now = datetime.now(timezone.utc)
        subjects = ("manager-sub", "reader-sub", "other-sub", "team-member-sub")
        tokens = {subject: jwt.encode(
            {"sub": subject, "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)},
            key, algorithm="RS256", headers={"kid": KID},
        ) for subject in subjects}
        common = os.environ.copy() | {
            "CLERK_ISSUER": issuer,
            "CLERK_JWKS_URL": issuer + "/.well-known/jwks.json",
            "ENV": "test",
            "SECRET_KEY": "fixture-only",
        }
        py_env = common | {"DATABASE_URL": database_urls[0], "BIND_ADDR": f"127.0.0.1:{py_port}", "PYTHONPATH": str(ROOT / "backend")}
        rs_env = common | {"DATABASE_URL": database_urls[1], "BIND_ADDR": f"127.0.0.1:{rs_port}"}
        rust_log = (scratch / "rust.log").open("w", encoding="utf-8")
        py_log = (scratch / "python.log").open("w", encoding="utf-8")
        configured_bin = os.environ.get("PARETO_FOCUS_RUST_BIN")
        rust_bin = Path(configured_bin).resolve() if configured_bin else ROOT / "backend-rust" / "target" / "debug" / "pareto-sales-api.exe"
        if not configured_bin:
            subprocess.run(["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"], cwd=ROOT / "backend-rust", check=True)
        elif not rust_bin.is_file():
            raise SystemExit(f"Rust binary not found: {rust_bin}")
        processes.append(subprocess.Popen([str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "critical"], cwd=ROOT / "backend", env=py_env, stdout=py_log, stderr=py_log))
        processes.append(subprocess.Popen([str(rust_bin)], cwd=ROOT / "backend-rust", env=rs_env, stdout=rust_log, stderr=rust_log))

        def wait_ready(url: str, process: subprocess.Popen, label: str):
            deadline = time.monotonic() + 90
            while time.monotonic() < deadline:
                if process.poll() is not None:
                    raise RuntimeError(f"{label} exited: {(scratch / 'rust.log').read_text(encoding='utf-8', errors='replace')[-3000:]}")
                try:
                    urllib.request.urlopen(url, timeout=2).close()
                    return
                except OSError:
                    time.sleep(.25)
            raise RuntimeError(f"{label} did not become ready")

        wait_ready(f"http://127.0.0.1:{py_port}/health", processes[0], "Python API")
        wait_ready(f"http://127.0.0.1:{rs_port}/health", processes[1], "Rust API")
        bases = (f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rs_port}")

        def both(label: str, path: str, method="GET", payload=None, subject="manager-sub", expected=200, company=COMPANY, compare_body=True):
            nonlocal failures
            results = [harness.request(base, tokens.get(subject), path, method, payload, company) for base in bases]
            expected_statuses = (expected, expected) if isinstance(expected, int) else expected
            ok = (results[0][0], results[1][0]) == expected_statuses
            if ok and compare_body and expected_statuses[0] == expected_statuses[1]:
                ok = harness.matching_body(normalized(results[0][1]), normalized(results[1][1]))
            print(("OK " if ok else "FAIL ") + f"{label}: {results[0][0]}/{results[1][0]}")
            if not ok:
                print("  Python:", results[0][1])
                print("  Rust:", results[1][1])
                failures += 1
            return results

        tasks = "/api/v1/tasks/tasks"
        my_day = "/api/v1/tasks/my-day"
        both("missing JWT rejected", f"{my_day}?date=2026-12-04", subject="", expected=401, compare_body=False)

        focus_tasks = both("create first focus task", tasks, "POST", {"title": "Foco um", "visibility_scope": "personal"}, expected=201)
        second_tasks = both("create second focus task", tasks, "POST", {"title": "Foco dois", "visibility_scope": "personal"}, expected=201)
        if all(result[0] == 201 for result in (focus_tasks[0], focus_tasks[1], second_tasks[0], second_tasks[1])):
            ids = [focus_tasks[i][1]["id"] for i in range(2)]
            second_ids = [second_tasks[i][1]["id"] for i in range(2)]
            date = "2026-12-04"
            both("start first focus", "/api/v1/tasks/focus/start", "POST", {"task_id": ids[0], "local_date": date})
            switched = both("switch active focus", "/api/v1/tasks/focus/switch", "POST", {"task_id": second_ids[0], "local_date": date})
            assert all(status == 200 and body["active_session"]["task_id"] == second_ids[index] for index, (status, body) in enumerate(switched))
            both("switch remains visible in My Day", f"{my_day}?date={date}")
            paused = both("pause active focus", "/api/v1/tasks/focus/pause", "POST", {"local_date": date})
            assert all(status == 200 and body["active_session"] is None for status, body in paused)
            restarted = both("restart focus after pause", "/api/v1/tasks/focus/start", "POST", {"task_id": second_ids[0], "local_date": date})
            assert all(status == 200 and body["active_session"]["task_id"] == second_ids[index] for index, (status, body) in enumerate(restarted))
            completed = both("complete focused task after pause", "/api/v1/tasks/focus/complete", "POST", {"task_id": second_ids[0], "local_date": date})
            assert all(status == 200 and body["active_session"] is None for status, body in completed)

        action_date = "2026-12-05"
        quick = both("quick capture creates private task and commitment", "/api/v1/tasks/my-day/quick-capture", "POST", {
            "title": "  Quick capture  ", "description": "Contexto local", "priority": "medium", "local_date": action_date, "position": 0,
        }, expected=201)
        if all(status == 201 for status, _body in quick):
            assert all(body["next_items"][0]["task"]["title"] == "Quick capture" for _status, body in quick)
        scheduled_tasks = both("create scheduled task", tasks, "POST", {"title": "Bloco agendado", "visibility_scope": "personal"}, expected=201)
        if all(result[0] == 201 for result in scheduled_tasks):
            ids = [scheduled_tasks[index][1]["id"] for index in range(2)]
            added = both("add My Day item returns one item", f"/api/v1/tasks/my-day/items?date={action_date}", "POST", {"task_id": ids[0], "position": 1})
            assert all(status == 200 and "next_items" not in body for status, body in added)
            times = {"scheduled_start_at": "2026-12-05T09:00:00Z", "scheduled_end_at": "2026-12-05T09:30:00Z"}
            both("Python rejects frontend RFC3339 values while Rust accepts them", f"/api/v1/tasks/my-day/items/{ids[0]}?date={action_date}", "PATCH", times, expected=(500, 200), compare_body=False)
            query = "SELECT COALESCE(to_char(scheduled_start_at,'YYYY-MM-DD HH24:MI:SS'),'') FROM daily_plan_items WHERE task_id=%s"
            zoned_effects = [subprocess.check_output([str(PG_BIN / "psql.exe"), url, "-At", "-c", query % ids[index]], text=True).strip() for index, url in enumerate(database_urls)]
            if zoned_effects != ["", "2026-12-05 09:00:00"]:
                print("FAIL RFC3339 schedule effects differ from the observed Python failure and Rust UTC normalization:", zoned_effects)
                failures += 1
            else:
                print("OK RFC3339 schedule left Python unchanged and persisted UTC-naive time in Rust")
            local_times = {"scheduled_start_at": "2026-12-05T09:00:00", "scheduled_end_at": "2026-12-05T09:30:00"}
            both("schedule item with legacy naive timestamps", f"/api/v1/tasks/my-day/items/{ids[0]}?date={action_date}", "PATCH", local_times)
            both("reorder commitments", f"/api/v1/tasks/my-day/items?date={action_date}", "PUT", {"task_ids": [ids[0]]})

        team = both("create team-visible task", tasks, "POST", {"title": "Fila do time", "visibility_scope": "team", "team_id": "1"}, expected=201)
        if all(result[0] == 201 for result in team):
            task_ids = [team[index][1]["id"] for index in range(2)]
            team_date = "2026-12-06"
            denied = both("reader cannot add team task without edit grant", f"/api/v1/tasks/my-day/items?date={team_date}", "POST", {"task_id": task_ids[0]}, subject="reader-sub", expected=403, compare_body=False)
            both("team manager can add team task", f"/api/v1/tasks/my-day/items?date={team_date}", "POST", {"task_id": task_ids[0]}, subject="team-member-sub")
            # Shared team work is visible to company members; reordering checks
            # visibility and task state, matching Python's policy boundary.
            both("reader can reorder visible shared team task", f"/api/v1/tasks/my-day/items?date={team_date}", "PUT", {"task_ids": [task_ids[0]]}, subject="reader-sub")
            both("reader sees shared team commitment", f"{my_day}?date={team_date}", subject="reader-sub")

        # Compare durable effects independently of response timestamps.
        query = "SELECT jsonb_agg(jsonb_build_array(task_id,position,commitment_status,source,scheduled_start_at,scheduled_end_at) ORDER BY task_id) FROM daily_plan_items"
        persisted = [subprocess.check_output([str(PG_BIN / "psql.exe"), url, "-At", "-c", query], text=True).strip() for url in database_urls]
        if persisted[0] != persisted[1]:
            print("FAIL persisted daily plan rows differ:", persisted)
            failures += 1
        else:
            print("OK persisted daily plan positions, status and schedules match")
        query = "SELECT jsonb_agg(jsonb_build_array(task_id,end_reason,source_client) ORDER BY task_id,id) FROM focus_sessions"
        sessions = [subprocess.check_output([str(PG_BIN / "psql.exe"), url, "-At", "-c", query], text=True).strip() for url in database_urls]
        if sessions[0] != sessions[1]:
            print("FAIL persisted focus sessions differ:", sessions)
            failures += 1
        else:
            print("OK persisted focus switching and session history match")
        query = "SELECT status FROM tasks WHERE company_id=1 AND title='Foco dois' ORDER BY id LIMIT 1"
        statuses = [subprocess.check_output([str(PG_BIN / "psql.exe"), url, "-At", "-c", query], text=True).strip() for url in database_urls]
        if statuses != ["done", "done"]:
            print("FAIL completed task status differs:", statuses)
            failures += 1
        else:
            print("OK completed task status persisted in both databases")
        if failures:
            python_log_text = (scratch / "python.log").read_text(encoding="utf-8", errors="replace")
            capture_marker = "quick-capture"
            capture_index = python_log_text.find(capture_marker)
            if capture_index >= 0:
                print("Python quick-capture log excerpt:", python_log_text[max(0, capture_index - 12000):capture_index + 3000])
            print("Python API log tail:", python_log_text[-3000:])
            print("Rust API log tail:", (scratch / "rust.log").read_text(encoding="utf-8", errors="replace")[-4000:])
        print(f"HTTP parity failures: {failures}")
        return int(bool(failures))
    finally:
        for process in processes:
            process.terminate()
            try:
                process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                process.kill()
        if rust_log:
            rust_log.close()
        if py_log:
            py_log.close()
        if pg_started:
            subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-m", "fast", "stop"], check=False, stdout=subprocess.DEVNULL)
        if jwks_server:
            jwks_server.shutdown()
            jwks_server.server_close()
        import shutil
        shutil.rmtree(scratch, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
