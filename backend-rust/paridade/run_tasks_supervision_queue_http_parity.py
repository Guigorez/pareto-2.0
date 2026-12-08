"""Exercise GET /api/v1/tasks/supervision-queue over Python and Rust HTTP APIs on disposable PostgreSQL 18 databases."""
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
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

import run_tasks_crud_http_parity as harness

ROOT = Path(__file__).resolve().parents[2]
COMPANY = harness.COMPANY
OTHER_COMPANY = harness.OTHER_COMPANY
EMPTY_COMPANY = "supervision-queue-parity-empty"
KID = "pareto-supervision-queue-parity"
ENDPOINT = "/api/v1/tasks/supervision-queue"


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def request(base: str, token: str | None, path: str, company: str = COMPANY):
    headers = {"x-company-slug": company, "x-request-id": "supervision-queue-parity"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(base + path, method="GET", headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=20) as response:
            body = response.read()
            return response.status, json.loads(body) if body else None
    except urllib.error.HTTPError as error:
        body = error.read()
        try:
            return error.code, json.loads(body) if body else None
        except json.JSONDecodeError:
            return error.code, body.decode(errors="replace")


def normalize_timestamp(value: object) -> object:
    if isinstance(value, str):
        try:
            return datetime.fromisoformat(value).isoformat()
        except ValueError:
            return value
    return value


def normalize(value: object) -> object:
    if isinstance(value, dict):
        return {
            key: (
                normalize_timestamp(child)
                if key.endswith("_at") or key == "waiting_third_party_since"
                else normalize(child)
            )
            for key, child in value.items()
        }
    if isinstance(value, list):
        return [normalize(child) for child in value]
    return value


def first_difference(python: object, rust: object, path: str = "$") -> str | None:
    python = normalize(python)
    rust = normalize(rust)
    if isinstance(python, dict) and isinstance(rust, dict):
        if python.keys() != rust.keys():
            return f"{path}: keys Python={sorted(python)} Rust={sorted(rust)}"
        for key in python:
            diff = first_difference(python[key], rust[key], f"{path}.{key}")
            if diff:
                return diff
        return None
    if isinstance(python, list) and isinstance(rust, list):
        if len(python) != len(rust):
            return f"{path}: lengths Python={len(python)} Rust={len(rust)}"
        for idx, (left, right) in enumerate(zip(python, rust)):
            diff = first_difference(left, right, f"{path}[{idx}]")
            if diff:
                return diff
        return None
    return None if python == rust else f"{path}: Python={python!r} Rust={rust!r}"


def seed_fixture(pg_bin: Path, url: str) -> None:
    today = datetime.now(timezone.utc).date()
    d_minus_2 = (today - timedelta(days=2)).isoformat()
    d_minus_1 = (today - timedelta(days=1)).isoformat()
    d_minus_5 = (today - timedelta(days=5)).isoformat()
    d_plus_1 = (today + timedelta(days=1)).isoformat()
    d_plus_2 = (today + timedelta(days=2)).isoformat()
    d_plus_3 = (today + timedelta(days=3)).isoformat()
    d_plus_4 = (today + timedelta(days=4)).isoformat()
    d_plus_5 = (today + timedelta(days=5)).isoformat()
    d_plus_10 = (today + timedelta(days=10)).isoformat()

    sql = f"""
    INSERT INTO companies(id, slug, name, erp_server, erp_database, erp_user, erp_password, erp_driver, schema_name, is_active, created_at)
    VALUES (3, '{EMPTY_COMPANY}', 'Empty task fixture', 'local', 'local', 'local', 'local', 'local', 'public', true, now());

    INSERT INTO "user"(id, name, email, role, is_superuser) VALUES
      ('team-supervisor', 'Team 10 Supervisor', 'team-sup@example.test', 'user', false),
      ('empty-supervisor', 'Team 30 Supervisor', 'empty-sup@example.test', 'user', false),
      ('company-approver', 'Company Approver', 'approver@example.test', 'user', false),
      ('super-admin', 'Super Admin', 'guilherme.andrade@animoshop.com.br', 'admin', true);

    INSERT INTO account("accountId", "providerId", "userId") VALUES
      ('team-sup-sub', 'clerk', 'team-supervisor'),
      ('empty-sup-sub', 'clerk', 'empty-supervisor'),
      ('approver-sub', 'clerk', 'company-approver'),
      ('super-sub', 'clerk', 'super-admin');

    INSERT INTO user_companies(user_id, company_id, role, is_default) VALUES
      ('team-supervisor', 1, 'user', true),
      ('empty-supervisor', 1, 'user', true),
      ('company-approver', 1, 'user', true),
      ('super-admin', 1, 'admin', true),
      ('other-manager', 3, 'user', false);

    INSERT INTO teams(id, name) VALUES (10, 'Team 10'), (20, 'Team 20'), (30, 'Team 30');
    INSERT INTO team_companies(team_id, company_id, role) VALUES (10, 1, 'user'), (20, 1, 'user'), (30, 1, 'user');

    INSERT INTO organization_team_memberships(company_id, team_id, user_id, membership_role, authority_level, is_active, created_at, updated_at)
    VALUES
      (1, 10, 'team-supervisor', 'lead', 'supervision', true, now(), now()),
      (1, 30, 'empty-supervisor', 'lead', 'supervision', true, now(), now()),
      (1, 20, 'task-reader', 'member', 'execution', true, now(), now());

    INSERT INTO access_capabilities(key, resource, action, is_sensitive, created_at, updated_at)
    VALUES ('tasks.approve', 'tasks', 'approve', false, now(), now());

    INSERT INTO access_roles(id, company_id, slug, name, default_scope, is_system, is_active, created_at, updated_at)
    VALUES
      (3, 1, 'company-approver', 'Company Approver', 'company', false, true, now(), now()),
      (4, 3, 'empty-manager', 'Empty Manager', 'global', false, true, now(), now());

    INSERT INTO access_role_capabilities(role_id, capability_id, created_at)
    SELECT 3, id, now() FROM access_capabilities WHERE key = 'tasks.approve'
    UNION ALL
    SELECT 4, id, now() FROM access_capabilities WHERE key = 'tasks.assign';

    INSERT INTO user_access_role_assignments(company_id, user_id, role_id, is_active, created_at, updated_at)
    VALUES
      (1, 'company-approver', 3, true, now(), now()),
      (3, 'other-manager', 4, true, now(), now());

    INSERT INTO tasks(
      id, company_id, title, description, status, priority, approval_state,
      start_date, due_date, visibility_scope, owner_id, team_id,
      tags, assignees, subtasks, requires_evidence, version, created_at, updated_at
    ) VALUES
      (101, 1, 'Approval pending future', 'Needs review', 'review', 'high', 'pending',
       NULL, '{d_plus_2}', 'general', 'task-reader', NULL,
       '["review"]', '[{{"id":"task-reader","name":"Task Reader","avatar":null,"role":"collaborator"}}]', '[]', false, 2,
       '2026-12-01T10:00:00', '2026-12-01T10:00:00'),

      (102, 1, 'Team 10 pending even done', 'Needs sign-off', 'done', 'medium', 'pending',
       NULL, '{d_plus_1}', 'team', 'task-reader', '10',
       '[]', '[{{"id":"task-reader","name":"Task Reader","avatar":null,"role":"collaborator"}}]', '[]', false, 3,
       '2026-12-01T11:00:00', '2026-12-01T11:00:00'),

      (103, 1, 'Team 10 blocked', 'Blocked item', 'blocked', 'urgent', 'not_required',
       NULL, '{d_plus_5}', 'team', 'task-reader', '10',
       '[]', '[{{"id":"task-reader","name":"Task Reader","avatar":null,"role":"collaborator"}}]', '[]', false, 1,
       '2026-12-01T12:00:00', '2026-12-01T12:00:00'),

      (104, 1, 'General unassigned no due', 'Unassigned', 'todo', 'medium', 'not_required',
       NULL, NULL, 'general', 'task-manager', NULL,
       '[]', '[]', '[]', false, 1,
       '2026-12-01T13:00:00', '2026-12-01T13:00:00'),

      (105, 1, 'Team 20 overdue', 'Overdue', 'in_progress', 'high', 'not_required',
       NULL, '{d_minus_2}', 'team', 'task-reader', '20',
       '[]', '[{{"id":"task-reader","name":"Task Reader","avatar":null,"role":"collaborator"}}]', '[]', false, 1,
       '2026-12-01T14:00:00', '2026-12-01T14:00:00'),

      (106, 1, 'Team 10 overdue', 'Overdue', 'in_progress', 'medium', 'not_required',
       NULL, '{d_minus_1}', 'team', 'task-reader', '10',
       '[]', '[{{"id":"task-reader","name":"Task Reader","avatar":null,"role":"collaborator"}}]', '[]', false, 1,
       '2026-12-01T15:00:00', '2026-12-01T15:00:00'),

      (107, 1, 'Team 10 healthy', 'Not actionable', 'todo', 'low', 'not_required',
       NULL, '{d_plus_3}', 'team', 'task-reader', '10',
       '[]', '[{{"id":"task-reader","name":"Task Reader","avatar":null,"role":"collaborator"}}]', '[]', false, 1,
       '2026-12-01T16:00:00', '2026-12-01T16:00:00'),

      (108, 1, 'Team 30 healthy', 'Not actionable', 'todo', 'low', 'not_required',
       NULL, '{d_plus_3}', 'team', 'task-reader', '30',
       '[]', '[{{"id":"task-reader","name":"Task Reader","avatar":null,"role":"collaborator"}}]', '[]', false, 1,
       '2026-12-01T17:00:00', '2026-12-01T17:00:00'),

      (109, 1, 'Reader private actionable', 'Private hidden', 'blocked', 'urgent', 'pending',
       NULL, '{d_minus_5}', 'private', 'task-reader', NULL,
       '[]', '[]', '[]', false, 1,
       '2026-12-01T18:00:00', '2026-12-01T18:00:00'),

      (110, 1, 'Manager personal actionable', 'Personal hidden', 'blocked', 'urgent', 'pending',
       NULL, '{d_minus_5}', 'personal', 'task-manager', NULL,
       '[]', '[]', '[]', false, 1,
       '2026-12-01T19:00:00', '2026-12-01T19:00:00'),

      (111, 1, 'Alpha tie', 'Older created_at', 'todo', 'medium', 'not_required',
       NULL, '{d_plus_4}', 'general', 'task-manager', NULL,
       '[]', '[]', '[]', false, 1,
       '2026-12-01T08:00:00', '2026-12-01T08:00:00'),

      (112, 1, 'alpha tie', 'Newer created_at', 'todo', 'medium', 'not_required',
       NULL, '{d_plus_4}', 'general', 'task-manager', NULL,
       '[]', '[]', '[]', false, 1,
       '2026-12-02T08:00:00', '2026-12-02T08:00:00'),

      (113, 1, 'General empty assignee id', 'Falsy assignee id', 'todo', 'low', 'not_required',
       NULL, '{d_plus_10}', 'general', 'task-manager', NULL,
       '[]', '[{{"id":"","name":"Blank"}}]', '[]', false, 1,
       '2026-12-01T20:00:00', '2026-12-01T20:00:00'),

      (201, 2, 'Company 2 blocked', 'Tenant isolation', 'blocked', 'high', 'not_required',
       NULL, '{d_plus_1}', 'general', 'other-manager', NULL,
       '[]', '[]', '[]', false, 1,
       '2026-12-01T21:00:00', '2026-12-01T21:00:00');

    SELECT setval(pg_get_serial_sequence('tasks', 'id'), GREATEST((SELECT max(id) FROM tasks), 1));
    SELECT setval(pg_get_serial_sequence('access_roles', 'id'), GREATEST((SELECT max(id) FROM access_roles), 1));
    """
    subprocess.run(
        [str(pg_bin / "psql.exe"), url, "-v", "ON_ERROR_STOP=1", "-c", sql],
        check=True,
        stdout=subprocess.DEVNULL,
    )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--rust-bin",
        type=Path,
        default=ROOT / "backend-rust" / "target" / "debug" / "pareto-sales-api.exe",
    )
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

    pg_port, jwks_port, py_port, rs_port = (free_port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    scratch = Path(tempfile.mkdtemp(prefix="pareto-supervision-queue-parity-"))
    processes: list[subprocess.Popen] = []
    logs = []
    servers: list[ThreadingHTTPServer] = []
    pg_started = False
    failures = 0

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    numbers = key.public_key().public_numbers()
    encode = lambda value: base64.urlsafe_b64encode(value).rstrip(b"=").decode("ascii")
    jwks = json.dumps({
        "keys": [{
            "kty": "RSA",
            "use": "sig",
            "alg": "RS256",
            "kid": KID,
            "n": encode(numbers.n.to_bytes((numbers.n.bit_length() + 7) // 8, "big")),
            "e": encode(numbers.e.to_bytes((numbers.e.bit_length() + 7) // 8, "big")),
        }]
    }).encode()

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

        subprocess.run(
            [str(pg_bin / "initdb.exe"), "-D", str(scratch / "pg"), "-U", "postgres", "--auth=trust", "--no-locale", "-E", "UTF8"],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        subprocess.run(
            [str(pg_bin / "pg_ctl.exe"), "-D", str(scratch / "pg"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch / "postgres.log"), "start"],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        pg_started = True

        db_names = ("supervision_queue_python", "supervision_queue_rust")
        urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in db_names)
        old_env = os.environ.copy()
        os.environ.update(TASK_COMPANY=COMPANY, TASK_OTHER=OTHER_COMPANY)
        try:
            for name, url in zip(db_names, urls):
                subprocess.run(
                    [str(pg_bin / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", name],
                    check=True,
                )
                harness.bootstrap(url, "work")
                seed_fixture(pg_bin, url)
        finally:
            os.environ.clear()
            os.environ.update(old_env)

        now = datetime.now(timezone.utc)
        subjects = ("manager-sub", "reader-sub", "team-sup-sub", "empty-sup-sub", "approver-sub", "super-sub", "other-sub")
        tokens = {
            subject: jwt.encode(
                {"sub": subject, "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)},
                key,
                algorithm="RS256",
                headers={"kid": KID},
            )
            for subject in subjects
        }
        common = os.environ.copy() | {
            "CLERK_ISSUER": issuer,
            "CLERK_JWKS_URL": issuer + "/.well-known/jwks.json",
            "ENV": "test",
            "SECRET_KEY": "supervision-queue-fixture",
        }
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
            processes.append(
                subprocess.Popen(
                    command,
                    cwd=ROOT / ("backend" if index == 0 else "backend-rust"),
                    env=env,
                    stdout=log,
                    stderr=log,
                )
            )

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

        def both(label: str, subject: str | None, expected_status: int, company: str = COMPANY, expected_ids: list[int] | None = None, compare_body: bool = True, query: str = ""):
            nonlocal failures
            pair = [request(base, tokens.get(subject) if subject else None, ENDPOINT + query, company) for base in bases]
            ok = tuple(item[0] for item in pair) == (expected_status, expected_status)
            diff = None
            if ok and compare_body:
                diff = first_difference(pair[0][1], pair[1][1])
                ok = diff is None
            if ok and expected_ids is not None:
                py_ids = [item["id"] for item in pair[0][1]]
                rs_ids = [item["id"] for item in pair[1][1]]
                if py_ids != expected_ids or rs_ids != expected_ids:
                    ok = False
                    diff = f"unexpected IDs: expected={expected_ids} Python={py_ids} Rust={rs_ids}"
            print(("OK " if ok else "FAIL ") + f"{label}: {pair[0][0]}/{pair[1][0]}")
            if not ok:
                print("  Python:", pair[0][1])
                print("  Rust:", pair[1][1])
                if diff:
                    print("  Difference:", diff)
                failures += 1
            return pair

        # 1. Missing / invalid JWT -> 401
        both("missing JWT is rejected with 401", None, 401, compare_body=False)

        # 2. Common member without supervisory capabilities -> 403
        both("common member without supervision capability gets 403", "reader-sub", 403, compare_body=False)

        # 3. Global supervisor (tasks.assign global): sees all shared actionable tasks in company 1,
        #    sorted by urgency (pending=0, blocked=1, unassigned=2, overdue=3) -> due_date ASC -> title casefold -> created_at DESC,
        #    excluding healthy (107, 108), private (109), personal (110), and company 2 (201)
        expected_company_1_ids = [102, 101, 103, 112, 111, 113, 104, 105, 106]
        both(
            "global supervisor receives ordered shared actionable queue without private/personal/other-company tasks",
            "manager-sub",
            200,
            COMPANY,
            expected_ids=expected_company_1_ids,
        )

        # The reference endpoint has no pagination or filter parameters; these
        # query values must not silently change the complete queue.
        both(
            "pagination and filter query parameters preserve the complete queue",
            "manager-sub",
            200,
            COMPANY,
            expected_ids=expected_company_1_ids,
            query="?limit=1&offset=1&status=done&team_id=10",
        )

        # 4. Company-scoped approver (only tasks.approve, scope='company') sees the exact same shared actionable queue
        both(
            "company-scoped approver sees general and team actionable tasks",
            "approver-sub",
            200,
            COMPANY,
            expected_ids=expected_company_1_ids,
        )

        # 5. Superuser sees the same company 1 queue and still never sees private/personal tasks
        both(
            "superuser sees shared actionable queue without private/personal tasks",
            "super-sub",
            200,
            COMPANY,
            expected_ids=expected_company_1_ids,
        )

        # 6. Team supervisor (team 10 only): sees only actionable team 10 tasks (102, 103, 106)
        both(
            "team supervisor sees only actionable tasks in team 10",
            "team-sup-sub",
            200,
            COMPANY,
            expected_ids=[102, 103, 106],
        )

        # 7. Empty queue for supervisor of team 30 (only healthy task 108)
        both(
            "team supervisor with no actionable tasks gets empty list",
            "empty-sup-sub",
            200,
            COMPANY,
            expected_ids=[],
        )

        # 8. Company isolation: other-manager in company 2 sees only task 201
        both(
            "company isolation returns only company 2 actionable tasks",
            "other-sub",
            200,
            OTHER_COMPANY,
            expected_ids=[201],
        )

        # 9. Empty queue at company level: other-manager in company 3 gets []
        both(
            "company with no tasks returns empty list",
            "other-sub",
            200,
            EMPTY_COMPANY,
            expected_ids=[],
        )

        # 10. Non-member of company 2 (team-supervisor) gets 403 on company 2
        both(
            "user without membership in company 2 gets 403",
            "team-sup-sub",
            403,
            OTHER_COMPANY,
            compare_body=False,
        )

        if failures:
            for name in ("python.log", "rust.log"):
                path = scratch / name
                if path.exists():
                    print(name + " tail:", path.read_text(encoding="utf-8", errors="replace")[-3000:])
        print(f"Tasks supervision-queue HTTP parity failures: {failures}")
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
            subprocess.run(
                [str(pg_bin / "pg_ctl.exe"), "-D", str(scratch / "pg"), "-m", "fast", "stop"],
                check=False,
                stdout=subprocess.DEVNULL,
            )
        shutil.rmtree(scratch, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
