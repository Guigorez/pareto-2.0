"""Compare the remaining 6 work routes (notifications & legacy task actions) over Python and Rust HTTP APIs on disposable PostgreSQL 18 databases."""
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
KID = "pareto-work-legacy-notifications-parity"


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def request(
    base: str,
    token: str | None,
    path: str,
    method: str = "GET",
    payload=None,
    company: str = COMPANY,
):
    raw = None if payload is None else json.dumps(payload).encode()
    headers = {
        "x-company-slug": company,
        "x-request-id": "work-legacy-notifications-parity",
    }
    if raw is not None:
        headers["Content-Type"] = "application/json"
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(base + path, data=raw, method=method, headers=headers)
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


def normalize_timestamps(value):
    if isinstance(value, dict):
        return {
            key: (
                "<timestamp>"
                if key in {"created_at", "updated_at", "edit_lock_at", "completed_at", "archived_at", "evidence_registered_at", "waiting_third_party_since"}
                and child is not None
                else normalize_timestamps(child)
            )
            for key, child in value.items()
        }
    if isinstance(value, list):
        return [normalize_timestamps(child) for child in value]
    return value


def matching_body(python, rust, *, ignore_python_evidence_omission: bool = False):
    py_norm = normalize_timestamps(python)
    rs_norm = normalize_timestamps(rust)
    if isinstance(py_norm, dict) and "visibility_scope" in py_norm and isinstance(rs_norm, dict):
        rs_filtered = dict(rs_norm)
        for field, default in harness.RUST_TASK_FIELDS.items():
            if field not in rs_filtered:
                return False
            if field not in py_norm:
                if not ignore_python_evidence_omission and rs_filtered[field] != default:
                    return False
                rs_filtered.pop(field)
            elif ignore_python_evidence_omission and field in {
                "requires_evidence",
                "waiting_third_party_since",
                "waiting_third_party_entity",
                "evidence_text",
                "evidence_url",
                "evidence_protocol",
                "evidence_registered_by",
                "evidence_registered_at",
            }:
                py_norm.pop(field, None)
                rs_filtered.pop(field, None)
        return py_norm == rs_filtered
    return py_norm == rs_norm


def psql_scalar(pg_bin: Path, url: str, sql: str) -> str:
    return subprocess.check_output(
        [str(pg_bin / "psql.exe"), url, "-At", "-c", sql],
        text=True,
    ).strip()


def psql_exec(pg_bin: Path, url: str, sql: str) -> None:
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
    scratch = Path(tempfile.mkdtemp(prefix="pareto-work-legacy-notif-"))
    processes: list[subprocess.Popen] = []
    logs = []
    servers: list[ThreadingHTTPServer] = []
    pg_started = False
    failures = 0

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    numbers = key.public_key().public_numbers()
    encode = lambda value: base64.urlsafe_b64encode(value).rstrip(b"=").decode("ascii")
    jwks = json.dumps(
        {
            "keys": [
                {
                    "kty": "RSA",
                    "use": "sig",
                    "alg": "RS256",
                    "kid": KID,
                    "n": encode(numbers.n.to_bytes((numbers.n.bit_length() + 7) // 8, "big")),
                    "e": encode(numbers.e.to_bytes((numbers.e.bit_length() + 7) // 8, "big")),
                }
            ]
        }
    ).encode()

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
            [
                str(pg_bin / "initdb.exe"),
                "-D",
                str(scratch / "pg"),
                "-U",
                "postgres",
                "--auth=trust",
                "--no-locale",
                "-E",
                "UTF8",
            ],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        subprocess.run(
            [
                str(pg_bin / "pg_ctl.exe"),
                "-D",
                str(scratch / "pg"),
                "-o",
                f"-h 127.0.0.1 -p {pg_port}",
                "-l",
                str(scratch / "postgres.log"),
                "start",
            ],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        pg_started = True

        db_names = ("work_legacy_notif_python", "work_legacy_notif_rust")
        urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in db_names)
        for name, url in zip(db_names, urls):
            subprocess.run(
                [
                    str(pg_bin / "createdb.exe"),
                    "-h",
                    "127.0.0.1",
                    "-p",
                    str(pg_port),
                    "-U",
                    "postgres",
                    name,
                ],
                check=True,
            )
            harness.bootstrap(url, "work")

        now = datetime.now(timezone.utc)
        subjects = ("manager-sub", "reader-sub", "other-sub")
        tokens = {
            subject: jwt.encode(
                {
                    "sub": subject,
                    "iss": issuer,
                    "iat": now,
                    "exp": now + timedelta(minutes=30),
                },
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
            "SECRET_KEY": "work-legacy-notifications-parity",
        }
        envs = [
            common
            | {
                "DATABASE_URL": urls[0],
                "BIND_ADDR": f"127.0.0.1:{py_port}",
                "PYTHONPATH": str(ROOT / "backend"),
            },
            common
            | {
                "DATABASE_URL": urls[1],
                "BIND_ADDR": f"127.0.0.1:{rs_port}",
            },
        ]
        commands = [
            [
                str(python),
                "-m",
                "uvicorn",
                "app.main:app",
                "--host",
                "127.0.0.1",
                "--port",
                str(py_port),
                "--lifespan",
                "off",
                "--log-level",
                "critical",
            ],
            [str(rust_bin)],
        ]
        for index, (env, command) in enumerate(zip(envs, commands)):
            log = (scratch / ("python.log" if index == 0 else "rust.log")).open(
                "w", encoding="utf-8"
            )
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

        def check_true(label: str, cond: bool, detail: str = ""):
            nonlocal failures
            print(("OK " if cond else "FAIL ") + label + (f" ({detail})" if detail and not cond else ""))
            if not cond:
                failures += 1

        def both(
            label: str,
            path: str,
            method: str = "GET",
            payload=None,
            subject: str | None = "manager-sub",
            expected: int = 200,
            company: str = COMPANY,
            compare: bool = True,
            ignore_python_evidence_omission: bool = False,
        ):
            nonlocal failures
            pair = [
                request(base, tokens.get(subject) if subject else None, path, method, payload, company)
                for base in bases
            ]
            ok = tuple(item[0] for item in pair) == (expected, expected)
            if ok and compare:
                ok = matching_body(
                    pair[0][1],
                    pair[1][1],
                    ignore_python_evidence_omission=ignore_python_evidence_omission,
                )
            print(("OK " if ok else "FAIL ") + f"{label}: {pair[0][0]}/{pair[1][0]}")
            if not ok:
                print("  Python:", pair[0][1])
                print("  Rust:  ", pair[1][1])
                failures += 1
            return pair

        # ------------------------------------------------------------------
        # 1. Notifications: GET /api/v1/notifications/ & POST /api/v1/notifications(/)
        # ------------------------------------------------------------------
        both("notifications GET/ rejects unauthenticated", "/api/v1/notifications/", "GET", subject=None, expected=401, compare=False)
        both("notifications POST/ rejects unauthenticated", "/api/v1/notifications/", "POST", payload={"title": "A", "message": "B"}, subject=None, expected=401, compare=False)
        both("notifications POST rejects unauthenticated", "/api/v1/notifications", "POST", payload={"title": "A", "message": "B"}, subject=None, expected=401, compare=False)
        both("notifications GET/ rejects unauthorized company", "/api/v1/notifications/", "GET", subject="reader-sub", company=OTHER_COMPANY, expected=403, compare=False)
        both("notifications POST rejects invalid payload", "/api/v1/notifications", "POST", payload={"title": "Missing message"}, expected=422, compare=False)

        # Verify trailing-slash POST behavior: Python returns 307 to /api/v1/notifications; Rust serves /api/v1/notifications/ directly
        py_slash_status, _ = request(bases[0], tokens["manager-sub"], "/api/v1/notifications/", "POST", payload={"title": "Missing message"})
        rs_slash_status, _ = request(bases[1], tokens["manager-sub"], "/api/v1/notifications/", "POST", payload={"title": "Missing message"})
        check_true(
            f"notifications POST/ trailing slash (Python 307 redirect vs Rust 422 direct): {py_slash_status}/{rs_slash_status}",
            py_slash_status == 307 and rs_slash_status == 422,
        )
        rs_slash_ok_status, rs_slash_ok_body = request(
            bases[1],
            tokens["manager-sub"],
            "/api/v1/notifications/",
            "POST",
            payload={"title": "Slash OK", "message": "Direct on Rust trailing slash"},
        )
        check_true(
            f"Rust POST /api/v1/notifications/ succeeds directly: {rs_slash_ok_status}",
            rs_slash_ok_status == 200 and rs_slash_ok_body["title"] == "Slash OK",
        )
        # Create matching row on Python via canonical /api/v1/notifications so both DBs stay in sync
        py_slash_ok_status, py_slash_ok_body = request(
            bases[0],
            tokens["manager-sub"],
            "/api/v1/notifications",
            "POST",
            payload={"title": "Slash OK", "message": "Direct on Rust trailing slash"},
        )
        check_true(
            "notifications POST/ (Rust) matches Python POST /api/v1/notifications",
            py_slash_ok_status == 200 and matching_body(py_slash_ok_body, rs_slash_ok_body),
        )

        both("notifications GET/ initially has Slash OK", "/api/v1/notifications/", "GET")
        n_broadcast = both(
            "notifications POST broadcast",
            "/api/v1/notifications",
            "POST",
            payload={"title": "Broadcast", "message": "All company users"},
        )
        both(
            "notifications POST targeted to manager",
            "/api/v1/notifications",
            "POST",
            payload={
                "title": "Task due",
                "message": "Check task #1",
                "type": "warning",
                "entity_type": "task",
                "entity_id": 1,
                "url": "/tasks/1",
                "user_id": "task-manager",
            },
        )
        both(
            "notifications POST targeted to reader",
            "/api/v1/notifications",
            "POST",
            payload={
                "title": "Reader only",
                "message": "Only reader sees this",
                "type": "success",
                "user_id": "task-reader",
            },
        )
        both(
            "notifications POST isolated in other company",
            "/api/v1/notifications",
            "POST",
            payload={"title": "Other Co", "message": "Hidden from company 1"},
            subject="other-sub",
            company=OTHER_COMPANY,
        )

        mgr_list = both("notifications GET/ manager sees broadcast + own", "/api/v1/notifications/", "GET", subject="manager-sub")
        check_true(
            "manager unread_count is 3 and reader notification excluded",
            mgr_list[0][1]["unread_count"] == 3
            and mgr_list[1][1]["unread_count"] == 3
            and [n["title"] for n in mgr_list[1][1]["notifications"]] == ["Task due", "Broadcast", "Slash OK"],
            f"got {mgr_list[1][1]}",
        )
        rdr_list = both("notifications GET/ reader sees broadcast + own", "/api/v1/notifications/", "GET", subject="reader-sub")
        check_true(
            "reader unread_count is 3 and manager notification excluded",
            rdr_list[0][1]["unread_count"] == 3
            and rdr_list[1][1]["unread_count"] == 3
            and [n["title"] for n in rdr_list[1][1]["notifications"]] == ["Reader only", "Broadcast", "Slash OK"],
            f"got {rdr_list[1][1]}",
        )

        # Mark manager's targeted notification as read, verify unread-first ordering & unread_count
        mgr_targeted_id = next(n["id"] for n in mgr_list[0][1]["notifications"] if n["title"] == "Task due")
        both(
            "mark manager targeted notification read",
            f"/api/v1/notifications/{mgr_targeted_id}/read",
            "PATCH",
            subject="manager-sub",
        )
        mgr_after_read = both("notifications GET/ orders unread first", "/api/v1/notifications/", "GET", subject="manager-sub")
        check_true(
            "unread comes before read and unread_count == 2",
            mgr_after_read[1][1]["unread_count"] == 2
            and [n["title"] for n in mgr_after_read[1][1]["notifications"]] == ["Broadcast", "Slash OK", "Task due"]
            and mgr_after_read[1][1]["notifications"][0]["is_read"] is False
            and mgr_after_read[1][1]["notifications"][1]["is_read"] is False
            and mgr_after_read[1][1]["notifications"][2]["is_read"] is True,
            f"got {mgr_after_read[1][1]}",
        )

        # ------------------------------------------------------------------
        # Seed tasks for evidence, lock, unlock, restore
        # ------------------------------------------------------------------
        shared_pair = both("create shared task (without evidence fields)", "/api/v1/tasks/tasks", "POST", payload={"title": "Shared work", "visibility_scope": "general"}, expected=201)
        shared_id = shared_pair[0][1]["id"]
        check_true("shared task IDs match", shared_id == shared_pair[1][1]["id"])

        ext_pair = both(
            "create external task requiring evidence",
            "/api/v1/tasks/tasks",
            "POST",
            payload={"title": "External work", "visibility_scope": "general", "requires_evidence": True},
            expected=201,
            ignore_python_evidence_omission=True,
        )
        ext_id = ext_pair[0][1]["id"]
        check_true("external task IDs match", ext_id == ext_pair[1][1]["id"])

        private_pair = both("create private task", "/api/v1/tasks/tasks", "POST", payload={"title": "Private work", "visibility_scope": "personal"}, expected=201)
        private_id = private_pair[0][1]["id"]
        check_true("private task IDs match", private_id == private_pair[1][1]["id"])

        other_pair = both("create other-company task", "/api/v1/tasks/tasks", "POST", payload={"title": "Other Co work", "visibility_scope": "general"}, subject="other-sub", company=OTHER_COMPANY, expected=201)
        other_id = other_pair[0][1]["id"]
        check_true("other-company task IDs match", other_id == other_pair[1][1]["id"])

        # ------------------------------------------------------------------
        # 2. Evidence: POST /api/v1/tasks/tasks/:task_id/evidence
        # ------------------------------------------------------------------
        both("evidence rejects unauthenticated", f"/api/v1/tasks/tasks/{ext_id}/evidence", "POST", payload={"evidence_text": "Proof"}, subject=None, expected=401, compare=False)
        both("evidence 404 on missing task", "/api/v1/tasks/tasks/99999/evidence", "POST", payload={"evidence_text": "Proof"}, expected=404, compare=False)
        both("evidence 404 on other-company task", f"/api/v1/tasks/tasks/{other_id}/evidence", "POST", payload={"evidence_text": "Proof"}, subject="other-sub", company=COMPANY, expected=404, compare=False)
        both("evidence 404 on another user's private task", f"/api/v1/tasks/tasks/{private_id}/evidence", "POST", payload={"evidence_text": "Proof"}, subject="reader-sub", expected=404, compare=False)
        both("evidence 403 for reader on shared task", f"/api/v1/tasks/tasks/{ext_id}/evidence", "POST", payload={"evidence_text": "Proof"}, subject="reader-sub", expected=403, compare=False)
        both("evidence 422 on overly long protocol", f"/api/v1/tasks/tasks/{ext_id}/evidence", "POST", payload={"evidence_protocol": "P" * 101}, expected=422, compare=False)

        ev1 = both(
            "evidence registers and trims fields",
            f"/api/v1/tasks/tasks/{ext_id}/evidence",
            "POST",
            payload={
                "evidence_text": "  Nota fiscal anexada  ",
                "evidence_url": "  https://example.com/nf.pdf  ",
                "evidence_protocol": "  PROT-123  ",
            },
            ignore_python_evidence_omission=True,
        )
        check_true(
            "Rust evidence HTTP response includes persisted evidence fields",
            ev1[1][1]["evidence_text"] == "Nota fiscal anexada"
            and ev1[1][1]["evidence_url"] == "https://example.com/nf.pdf"
            and ev1[1][1]["evidence_protocol"] == "PROT-123"
            and ev1[1][1]["evidence_registered_by"] == "task-manager"
            and ev1[1][1]["evidence_registered_at"] is not None
            and ev1[1][1]["version"] == 2,
            f"got {ev1[1][1]}",
        )

        # Partial update: clearing evidence_text with whitespace keeps url/protocol
        ev2 = both(
            "evidence whitespace clears text while preserving other fields",
            f"/api/v1/tasks/tasks/{ext_id}/evidence",
            "POST",
            payload={"evidence_text": "   "},
            ignore_python_evidence_omission=True,
        )
        check_true(
            "Rust evidence HTTP response reflects cleared text and preserved url",
            ev2[1][1]["evidence_text"] is None
            and ev2[1][1]["evidence_url"] == "https://example.com/nf.pdf"
            and ev2[1][1]["evidence_protocol"] == "PROT-123"
            and ev2[1][1]["version"] == 3,
            f"got {ev2[1][1]}",
        )

        # ------------------------------------------------------------------
        # 3. Lock & Unlock: POST .../lock and POST .../unlock (strict full JSON parity on shared_id)
        # ------------------------------------------------------------------
        both("lock rejects unauthenticated", f"/api/v1/tasks/tasks/{shared_id}/lock", "POST", subject=None, expected=401, compare=False)
        both("unlock rejects unauthenticated", f"/api/v1/tasks/tasks/{shared_id}/unlock", "POST", subject=None, expected=401, compare=False)
        both("lock 404 on missing task", "/api/v1/tasks/tasks/99999/lock", "POST", expected=404, compare=False)
        both("unlock 404 on missing task", "/api/v1/tasks/tasks/99999/unlock", "POST", expected=404, compare=False)
        both("lock 404 on other-company task", f"/api/v1/tasks/tasks/{other_id}/lock", "POST", subject="other-sub", company=COMPANY, expected=404, compare=False)
        both("unlock 404 on other-company task", f"/api/v1/tasks/tasks/{other_id}/unlock", "POST", subject="other-sub", company=COMPANY, expected=404, compare=False)
        both("lock 403 for reader on shared task", f"/api/v1/tasks/tasks/{shared_id}/lock", "POST", subject="reader-sub", expected=403, compare=False)
        both("lock 403 for reader on private task", f"/api/v1/tasks/tasks/{private_id}/lock", "POST", subject="reader-sub", expected=403, compare=False)
        both("unlock 403 when task is unlocked", f"/api/v1/tasks/tasks/{shared_id}/unlock", "POST", expected=403, compare=False)

        locked1 = both("lock acquires edit lock without bumping version", f"/api/v1/tasks/tasks/{shared_id}/lock", "POST")
        check_true(
            "lock sets edit_lock_user_id and keeps version=1",
            locked1[0][1]["edit_lock_user_id"] == "task-manager"
            and locked1[1][1]["edit_lock_user_id"] == "task-manager"
            and locked1[0][1]["edit_lock_at"] is not None
            and locked1[1][1]["edit_lock_at"] is not None
            and locked1[0][1]["version"] == 1
            and locked1[1][1]["version"] == 1,
        )
        both("lock repeated by same owner is idempotent", f"/api/v1/tasks/tasks/{shared_id}/lock", "POST")
        both("lock 423 when locked by another editor", f"/api/v1/tasks/tasks/{shared_id}/lock", "POST", subject="other-sub", expected=423, compare=False)
        both("unlock 403 for non-owner", f"/api/v1/tasks/tasks/{shared_id}/unlock", "POST", subject="other-sub", expected=403, compare=False)

        unlocked1 = both("unlock releases edit lock", f"/api/v1/tasks/tasks/{shared_id}/unlock", "POST")
        check_true(
            "unlock clears lock fields and keeps version=1",
            unlocked1[0][1]["edit_lock_user_id"] is None
            and unlocked1[1][1]["edit_lock_user_id"] is None
            and unlocked1[0][1]["edit_lock_at"] is None
            and unlocked1[1][1]["edit_lock_at"] is None
            and unlocked1[0][1]["version"] == 1
            and unlocked1[1][1]["version"] == 1,
        )

        # Expired lock (> 15 min) can be taken over by another editor, but cannot be unlocked by non-owner
        for url in urls:
            psql_exec(
                pg_bin,
                url,
                f"UPDATE tasks SET edit_lock_user_id='other-manager', edit_lock_at=timezone('UTC', CURRENT_TIMESTAMP) - INTERVAL '20 minutes' WHERE id={shared_id}",
            )
        both("unlock 403 even on expired lock of another user", f"/api/v1/tasks/tasks/{shared_id}/unlock", "POST", subject="manager-sub", expected=403, compare=False)
        both("lock takes over expired lock", f"/api/v1/tasks/tasks/{shared_id}/lock", "POST", subject="manager-sub")
        both("unlock cleans up taken-over lock", f"/api/v1/tasks/tasks/{shared_id}/unlock", "POST", subject="manager-sub")

        # ------------------------------------------------------------------
        # 4. Archive & Restore: POST /api/v1/tasks/tasks/:task_id/restore
        # ------------------------------------------------------------------
        both("restore rejects unauthenticated", f"/api/v1/tasks/tasks/{shared_id}/restore", "POST", subject=None, expected=401, compare=False)
        both("restore 404 on active (non-archived) task", f"/api/v1/tasks/tasks/{shared_id}/restore", "POST", expected=404, compare=False)
        both("restore 404 on missing task", "/api/v1/tasks/tasks/99999/restore", "POST", expected=404, compare=False)

        both("archive shared task", f"/api/v1/tasks/tasks/{shared_id}", "DELETE", expected=204, compare=False)
        both("archive external task", f"/api/v1/tasks/tasks/{ext_id}", "DELETE", expected=204, compare=False)
        both("archive private task", f"/api/v1/tasks/tasks/{private_id}", "DELETE", expected=204, compare=False)
        both("archive other-company task", f"/api/v1/tasks/tasks/{other_id}", "DELETE", subject="other-sub", company=OTHER_COMPANY, expected=204, compare=False)

        both("evidence 404 on archived task", f"/api/v1/tasks/tasks/{ext_id}/evidence", "POST", payload={"evidence_text": "Late"}, expected=404, compare=False)
        both("lock 404 on archived task", f"/api/v1/tasks/tasks/{shared_id}/lock", "POST", expected=404, compare=False)
        both("unlock 404 on archived task", f"/api/v1/tasks/tasks/{shared_id}/unlock", "POST", expected=404, compare=False)

        both("restore 404 on other-company archived task", f"/api/v1/tasks/tasks/{other_id}/restore", "POST", subject="other-sub", company=COMPANY, expected=404, compare=False)
        both("restore 403 for reader on archived shared task", f"/api/v1/tasks/tasks/{shared_id}/restore", "POST", subject="reader-sub", expected=403, compare=False)
        both("restore 403 for reader on archived private task", f"/api/v1/tasks/tasks/{private_id}/restore", "POST", subject="reader-sub", expected=403, compare=False)

        # Active edit lock blocks restore with 423
        for url in urls:
            psql_exec(
                pg_bin,
                url,
                f"UPDATE tasks SET edit_lock_user_id='other-manager', edit_lock_at=timezone('UTC', CURRENT_TIMESTAMP) WHERE id={shared_id}",
            )
        both("restore 423 when archived task has active lock by another user", f"/api/v1/tasks/tasks/{shared_id}/restore", "POST", subject="manager-sub", expected=423, compare=False)
        for url in urls:
            psql_exec(
                pg_bin,
                url,
                f"UPDATE tasks SET edit_lock_user_id=NULL, edit_lock_at=NULL WHERE id={shared_id}",
            )

        restored = both("restore archived shared task", f"/api/v1/tasks/tasks/{shared_id}/restore", "POST")
        check_true(
            "restore clears archive fields and increments version to 3",
            restored[0][1]["archived_at"] is None
            and restored[1][1]["archived_at"] is None
            and restored[0][1]["archived_by"] is None
            and restored[1][1]["archived_by"] is None
            and restored[0][1]["archive_reason"] is None
            and restored[1][1]["archive_reason"] is None
            and restored[0][1]["version"] == 3
            and restored[1][1]["version"] == 3,
        )
        restored_ext = both(
            "restore archived external task",
            f"/api/v1/tasks/tasks/{ext_id}/restore",
            "POST",
            ignore_python_evidence_omission=True,
        )
        check_true(
            "restore external task increments version to 5",
            restored_ext[0][1]["version"] == 5 and restored_ext[1][1]["version"] == 5,
        )
        both("restore 404 when repeated on already-restored task", f"/api/v1/tasks/tasks/{shared_id}/restore", "POST", expected=404, compare=False)

        # ------------------------------------------------------------------
        # 5. Persisted Database Verification (Python DB == Rust DB)
        # ------------------------------------------------------------------
        db_checks = [
            (
                "notifications count & titles company 1",
                "SELECT count(*)||'|'||string_agg(title,',' ORDER BY id) FROM notifications WHERE company_id=1",
                "4|Slash OK,Broadcast,Task due,Reader only",
            ),
            (
                "notifications company 2 isolated",
                "SELECT count(*)||'|'||string_agg(title,',' ORDER BY id) FROM notifications WHERE company_id=2",
                "1|Other Co",
            ),
            (
                "persisted task evidence & version",
                f"SELECT COALESCE(evidence_text,'<NULL>')||'|'||COALESCE(evidence_url,'')||'|'||COALESCE(evidence_protocol,'')||'|'||COALESCE(evidence_registered_by,'')||'|'||version||'|'||CASE WHEN archived_at IS NULL THEN 'active' ELSE 'archived' END FROM tasks WHERE id={ext_id} AND company_id=1",
                "<NULL>|https://example.com/nf.pdf|PROT-123|task-manager|5|active",
            ),
            (
                "task_activity events for evidence & restore",
                f"SELECT string_agg(event_type||':'||actor_id,',' ORDER BY id) FROM task_activity WHERE task_id={ext_id} AND company_id=1 AND event_type IN ('evidence_registered','task_restored')",
                "evidence_registered:task-manager,evidence_registered:task-manager,task_restored:task-manager",
            ),
            (
                "task_activity evidence payload matches",
                f"SELECT payload::jsonb->>'evidence_url' FROM task_activity WHERE task_id={ext_id} AND event_type='evidence_registered' ORDER BY id DESC LIMIT 1",
                "https://example.com/nf.pdf",
            ),
            (
                "audit_events actions for evidence, archive & restore",
                f"SELECT string_agg(action||':'||actor_id,',' ORDER BY id) FROM audit_events WHERE company_id=1 AND entity_type='task' AND entity_id='{ext_id}' AND action IN ('task.evidence_registered','task.archived','task.restored')",
                "task.evidence_registered:task-manager,task.evidence_registered:task-manager,task.archived:task-manager,task.restored:task-manager",
            ),
            (
                "audit_events restore changes_json",
                f"SELECT changes_json::jsonb->>'archived_at' IS NULL FROM audit_events WHERE company_id=1 AND entity_type='task' AND entity_id='{ext_id}' AND action='task.restored' ORDER BY id DESC LIMIT 1",
                "t",
            ),
        ]
        for label, query, expected_val in db_checks:
            persisted = [psql_scalar(pg_bin, url, query) for url in urls]
            ok = persisted == [expected_val, expected_val]
            print(("OK " if ok else "FAIL ") + f"persisted {label}: {persisted}")
            failures += int(not ok)

        if failures:
            for name in ("python.log", "rust.log"):
                path = scratch / name
                if path.exists():
                    print(name + " tail:", path.read_text(encoding="utf-8", errors="replace")[-3000:])
        print(f"Work legacy & notifications HTTP parity failures: {failures}")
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
