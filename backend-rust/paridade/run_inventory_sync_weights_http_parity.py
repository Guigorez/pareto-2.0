#!/usr/bin/env python3
"""Exercise POST /api/v1/inventory/product-profiles/sync-weights-from-erp parity on disposable PostgreSQL 18."""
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

ROOT = Path(__file__).resolve().parents[2]
RUST = ROOT / "backend-rust"
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
FIXTURE_SQL = Path(__file__).with_name("fixtures") / "supply_api.psql"
PG_BIN = Path(os.environ.get("PARETO_PG_BIN", r"C:\Program Files\PostgreSQL\18\bin"))

ENDPOINT = "/api/v1/inventory/product-profiles/sync-weights-from-erp"
COMPANY_1 = "supply-parity"
COMPANY_2 = "supply-parity-other"
COMPANY_NO_CREDS = "supply-no-erp-creds"
COMPANY_BAD_ERP = "supply-unreachable-erp"
KID = "inventory-sync-weights-parity"


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def request(
    base: str,
    path: str = ENDPOINT,
    *,
    token: str | None = None,
    company: str = COMPANY_1,
    request_id: str | None = None,
) -> tuple[int, object]:
    headers = {"x-company-slug": company}
    if token is not None:
        headers["Authorization"] = f"Bearer {token}"
    if request_id is not None:
        headers["x-request-id"] = request_id
    req = urllib.request.Request(base + path, data=b"", method="POST", headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=25) as resp:
            raw = resp.read()
            return resp.status, json.loads(raw) if raw else None
    except urllib.error.HTTPError as err:
        raw = err.read()
        try:
            body = json.loads(raw) if raw else {}
        except json.JSONDecodeError:
            body = raw.decode("utf-8", errors="replace")
        return err.code, body


def wait_ready(url: str, proc: subprocess.Popen, log_path: Path, label: str) -> None:
    deadline = time.monotonic() + 90
    while time.monotonic() < deadline:
        if proc.poll() is not None:
            tail = log_path.read_text(encoding="utf-8", errors="replace")[-4000:] if log_path.is_file() else ""
            raise RuntimeError(f"{label} exited early ({proc.returncode}):\n{tail}")
        try:
            with urllib.request.urlopen(url, timeout=2):
                return
        except (OSError, urllib.error.URLError):
            time.sleep(0.2)
    raise RuntimeError(f"{label} did not become ready within 90s")


def psql_exec(db_url: str, sql: str) -> None:
    subprocess.run(
        [str(PG_BIN / "psql.exe"), db_url, "-v", "ON_ERROR_STOP=1", "-c", sql],
        check=True,
        capture_output=True,
        text=True,
    )


def psql_query(db_url: str, sql: str) -> list[str]:
    out = subprocess.check_output(
        [str(PG_BIN / "psql.exe"), db_url, "-At", "-F", "|", "-c", sql],
        text=True,
    )
    return [line for line in out.splitlines() if line]


def seed_database(db_url: str, closed_port: int) -> None:
    subprocess.run(
        [str(PG_BIN / "psql.exe"), db_url, "-v", "ON_ERROR_STOP=1", "-f", str(FIXTURE_SQL)],
        check=True,
        capture_output=True,
        text=True,
    )
    psql_exec(
        db_url,
        f"""
        INSERT INTO companies (id, slug, name, erp_server, erp_database, erp_user, erp_password)
        VALUES
          (3, '{COMPANY_NO_CREDS}', 'No ERP Creds', '', '', '', ''),
          (4, '{COMPANY_BAD_ERP}', 'Unreachable ERP', '127.0.0.1:{closed_port}', 'erp_db', 'u', 'p');

        INSERT INTO "user" (id, email, name)
        VALUES ('company2-user', 'c2@example.invalid', 'Company Two User');
        INSERT INTO account ("accountId", "providerId", "userId")
        VALUES ('company2-sub', 'clerk', 'company2-user');

        INSERT INTO user_companies (user_id, company_id)
        VALUES
          ('active-user', 3),
          ('active-user', 4),
          ('company2-user', 2);

        INSERT INTO access_capabilities (id, key, resource, action)
        VALUES (2, 'inventory.update', 'inventory', 'update');

        INSERT INTO access_roles (id, company_id, slug, name, default_scope)
        VALUES
          (10, 1, 'inv-updater-1', 'Inventory Updater 1', 'company'),
          (11, 2, 'inv-updater-2', 'Inventory Updater 2', 'company'),
          (12, 3, 'inv-updater-3', 'Inventory Updater 3', 'company'),
          (13, 4, 'inv-updater-4', 'Inventory Updater 4', 'company');

        INSERT INTO access_role_capabilities (role_id, capability_id)
        VALUES (10, 2), (11, 2), (12, 2), (13, 2);

        INSERT INTO user_access_role_assignments (company_id, user_id, role_id, is_active)
        VALUES
          (1, 'active-user', 10, true),
          (2, 'company2-user', 11, true),
          (3, 'active-user', 12, true),
          (4, 'active-user', 13, true);

        UPDATE product_profiles
        SET weight_kg = 0.0, width_cm = 4.0
        WHERE company_id = 1 AND product_sku = 'SKU-810';

        UPDATE product_profiles
        SET weight_kg = 3.0, height_cm = 4.0, width_cm = 5.0, length_cm = 6.0
        WHERE company_id = 1 AND product_sku = 'SKU-811';

        UPDATE product_profiles
        SET weight_kg = 77.0
        WHERE company_id = 2 AND product_sku = 'SKU-809';
        """,
    )


def snapshot_profiles(db_url: str) -> list[str]:
    return psql_query(
        db_url,
        """
        SELECT company_id,
               product_sku,
               COALESCE(weight_kg::text, 'NULL'),
               COALESCE(height_cm::text, 'NULL'),
               COALESCE(width_cm::text, 'NULL'),
               COALESCE(length_cm::text, 'NULL')
        FROM product_profiles
        ORDER BY company_id, product_sku
        """,
    )


def snapshot_updated_at(db_url: str, company_id: int) -> list[str]:
    return psql_query(
        db_url,
        f"""
        SELECT product_sku, updated_at::text
        FROM product_profiles
        WHERE company_id = {company_id}
        ORDER BY product_sku
        """,
    )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--rust-bin",
        type=Path,
        help="Use an already built pareto-sales-api binary (must include inventory-sync-fixture)",
    )
    args = parser.parse_args()

    for exe in ("initdb.exe", "pg_ctl.exe", "pg_isready.exe", "createdb.exe", "psql.exe"):
        if not (PG_BIN / exe).is_file():
            raise SystemExit(f"PostgreSQL 18 binary missing: {PG_BIN / exe}")
    if not PYTHON.is_file():
        raise SystemExit(f"Backend venv Python missing: {PYTHON}")

    rust_bin = (args.rust_bin or RUST / "target" / "debug" / "pareto-sales-api.exe").resolve()
    if args.rust_bin:
        if not rust_bin.is_file():
            parser.error(f"Rust executable not found: {rust_bin}")
    else:
        build_env = os.environ.copy()
        for keyname, env_key in ((".cargo-vendas", "CARGO_HOME"), (".rustup-vendas", "RUSTUP_HOME")):
            if (ROOT / keyname).is_dir():
                build_env[env_key] = str(ROOT / keyname)
        subprocess.run(
            [
                "cargo",
                "build",
                "--locked",
                "--offline",
                "--features",
                "inventory-sync-fixture",
                "--bin",
                "pareto-sales-api",
            ],
            cwd=RUST,
            env=build_env,
            check=True,
        )

    work = Path(tempfile.mkdtemp(prefix="pareto-sync-weights-"))
    pg_data = work / "data"
    pg_port, jwks_port, py_port, rs_port, closed_port = (free_port() for _ in range(5))
    pg_started = False
    pg_proc: subprocess.Popen | None = None
    jwks_server = None
    py_proc: subprocess.Popen | None = None
    rs_proc: subprocess.Popen | None = None
    py_log = work / "py.log"
    rs_log = work / "rs.log"

    try:
        print("Starting disposable PostgreSQL 18", flush=True)
        subprocess.run(
            [str(PG_BIN / "initdb.exe"), "-D", str(pg_data), "-U", "postgres", "--auth=trust", "--encoding=UTF8", "--locale=C"],
            check=True,
            capture_output=True,
        )
        with (work / "pg.log").open("a", encoding="utf-8") as pg_log:
            pg_proc = subprocess.Popen(
                [str(PG_BIN / "postgres.exe"), "-D", str(pg_data), "-h", "127.0.0.1", "-p", str(pg_port)],
                stdout=pg_log,
                stderr=pg_log,
            )
        pg_started = True
        print(f"Waiting for PostgreSQL on 127.0.0.1:{pg_port}", flush=True)
        deadline = time.monotonic() + 25
        while time.monotonic() < deadline:
            if pg_proc.poll() is not None:
                raise RuntimeError("disposable PostgreSQL exited before becoming ready")
            if subprocess.run([str(PG_BIN / "pg_isready.exe"), "-h", "127.0.0.1", "-p", str(pg_port)], capture_output=True).returncode == 0:
                break
            time.sleep(0.2)
        else:
            raise RuntimeError("disposable PostgreSQL 18 did not start")

        db_urls: list[str] = []
        for db_name in ("sync_weights_py", "sync_weights_rs"):
            print(f"Creating and seeding disposable database {db_name}", flush=True)
            subprocess.run([str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", db_name], check=True)
            db_url = f"postgresql://postgres@127.0.0.1:{pg_port}/{db_name}"
            seed_database(db_url, closed_port)
            db_urls.append(db_url)
        py_db, rs_db = db_urls
        # The Python SQLModel maps ProductProfile.tags as TEXT; the shared Rust
        # fixture uses JSONB. Keep each disposable DB faithful to its API model.
        psql_exec(py_db, "ALTER TABLE product_profiles ALTER COLUMN tags TYPE text USING tags::text")

        key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        pub = key.public_key().public_numbers()
        jwks_bytes = json.dumps(
            {
                "keys": [
                    {
                        "kty": "RSA",
                        "use": "sig",
                        "alg": "RS256",
                        "kid": KID,
                        "n": b64url(pub.n.to_bytes((pub.n.bit_length() + 7) // 8, "big")),
                        "e": b64url(pub.e.to_bytes((pub.e.bit_length() + 7) // 8, "big")),
                    }
                ]
            }
        ).encode()

        class JwksHandler(BaseHTTPRequestHandler):
            def do_GET(self):  # noqa: N802
                if self.path != "/.well-known/jwks.json":
                    self.send_error(404)
                    return
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(jwks_bytes)))
                self.end_headers()
                self.wfile.write(jwks_bytes)

            def log_message(self, *_args):
                pass

        jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), JwksHandler)
        threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
        issuer = f"http://127.0.0.1:{jwks_port}"
        now = datetime.now(timezone.utc)
        tokens = {
            sub: jwt.encode(
                {"sub": sub, "iss": issuer, "iat": now, "exp": now + timedelta(minutes=20)},
                key,
                algorithm="RS256",
                headers={"kid": KID},
            )
            for sub in ("active-sub", "inactive-sub", "company2-sub")
        }

        common_env = os.environ.copy()
        common_env.update(
            {
                "CLERK_ISSUER": issuer,
                "CLERK_JWKS_URL": f"{issuer}/.well-known/jwks.json",
                "ENV": "test",
                "SECRET_KEY": "sync-weights-parity-local-only",
            }
        )
        py_base = f"http://127.0.0.1:{py_port}"

        def start_python(extra_env: dict[str, str]) -> str:
            nonlocal py_proc
            if py_proc is not None and py_proc.poll() is None:
                py_proc.terminate()
                py_proc.wait(timeout=10)
                py_proc = None
            py_env = common_env | {
                "DATABASE_URL": py_db,
                "BIND_ADDR": f"127.0.0.1:{py_port}",
                "PYTHONPATH": os.pathsep.join((str(Path(__file__).with_name("fixtures")), str(ROOT / "backend"))),
                **extra_env,
            }
            with py_log.open("a", encoding="utf-8") as log:
                py_proc = subprocess.Popen(
                    [str(PYTHON), "-m", "uvicorn", "inventory_sync_weights_python_fixture:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off"],
                    cwd=ROOT / "backend",
                    env=py_env,
                    stdout=log,
                    stderr=log,
                )
            wait_ready(f"{py_base}/health", py_proc, py_log, "Python API")
            return py_base

        start_python({})
        print("Python API ready", flush=True)

        fixture_catalog = {
            "1": [
                {"sku": "SKU-809", "weight_kg": 1.5, "height_cm": 10.0, "width_cm": 20.0, "length_cm": 30.0},
                {"sku": "SKU-810", "weight_kg": 2.25, "height_cm": 5.0, "width_cm": 8.0, "length_cm": 12.0},
                {"sku": "SKU-811", "weight_kg": 3.0, "height_cm": 4.0, "width_cm": 5.0, "length_cm": 6.0},
                {"sku": " SKU-NEW ", "weight_kg": 4.5, "height_cm": None, "width_cm": 7.0, "length_cm": None},
                {"sku": "SKU-NEW", "weight_kg": 9.9, "height_cm": 15.0, "width_cm": None, "length_cm": 25.0},
                {"sku": "SKU-ZERO", "weight_kg": 0.0, "height_cm": -1.0, "width_cm": None, "length_cm": 0.0},
                {"sku": "   ", "weight_kg": 2.0, "height_cm": 2.0, "width_cm": 2.0, "length_cm": 2.0},
            ],
            "2": [
                {"sku": "SKU-809", "weight_kg": 12.0, "height_cm": 88.0, "width_cm": None, "length_cm": None},
            ],
        }

        def start_rust(extra_env: dict[str, str]) -> str:
            nonlocal rs_proc
            if rs_proc is not None and rs_proc.poll() is None:
                rs_proc.terminate()
                rs_proc.wait(timeout=10)
                rs_proc = None
            rs_env = common_env | {
                "DATABASE_URL": rs_db,
                "BIND_ADDR": f"127.0.0.1:{rs_port}",
                **extra_env,
            }
            with rs_log.open("a", encoding="utf-8") as log:
                rs_proc = subprocess.Popen(
                    [str(rust_bin)],
                    cwd=RUST,
                    env=rs_env,
                    stdout=log,
                    stderr=log,
                )
            base = f"http://127.0.0.1:{rs_port}"
            wait_ready(f"{base}/health", rs_proc, rs_log, "Rust API")
            return base

        # Phase 1: Parity checks without fixture env var (auth, capabilities, tenant isolation, 400, 422, real ERP unreachable 500)
        rs_base = start_rust({})
        print("Rust API ready", flush=True)

        # 1) 401 Unauthorized (missing token and invalid token)
        for label, base in (("Python", py_base), ("Rust", rs_base)):
            missing_token = request(base, token=None)
            invalid_token = request(base, token="invalid.jwt.token")
            assert missing_token[0] == 401, (label, "missing token", missing_token)
            assert invalid_token[0] == 401, (label, "invalid token", invalid_token)
        print("OK 401 unauthenticated/invalid JWT (Python & Rust)")

        # 2) 403 Capability missing & cross-company isolation
        py_cap = request(py_base, token=tokens["inactive-sub"], company=COMPANY_1, request_id="req-denied-capability")
        rs_cap = request(rs_base, token=tokens["inactive-sub"], company=COMPANY_1, request_id="req-denied-capability")
        assert py_cap == rs_cap == (403, {"detail": "Permissão necessária: inventory.update."}), (py_cap, rs_cap)

        py_cross = request(py_base, token=tokens["active-sub"], company=COMPANY_2)
        rs_cross = request(rs_base, token=tokens["active-sub"], company=COMPANY_2)
        assert py_cross[0] == 403 and rs_cross[0] == 403, (py_cross, rs_cross)
        print("OK 403 capability denial & cross-company isolation (Python & Rust)")

        # 3) 422 Invalid overwrite query parameter
        py_422 = request(py_base, f"{ENDPOINT}?overwrite=notabool", token=tokens["active-sub"], company=COMPANY_1)
        rs_422 = request(rs_base, f"{ENDPOINT}?overwrite=notabool", token=tokens["active-sub"], company=COMPANY_1)
        assert py_422[0] == 422 and rs_422[0] == 422, (py_422, rs_422)
        print("OK 422 overwrite validation (Python & Rust)")

        # 4) 400 Missing ERP credentials for active company
        py_400 = request(py_base, token=tokens["active-sub"], company=COMPANY_NO_CREDS)
        rs_400 = request(rs_base, token=tokens["active-sub"], company=COMPANY_NO_CREDS)
        assert py_400 == rs_400 == (400, {"detail": "Credenciais ERP não configuradas para esta empresa."}), (py_400, rs_400)
        print("OK 400 missing ERP credentials (Python & Rust)")

        # 5) 500 Real TCP/TDS failure when ERP server is unreachable -> zero DB mutations
        py_before = snapshot_profiles(py_db)
        rs_before = snapshot_profiles(rs_db)
        py_audit_before = psql_query(py_db, "SELECT count(*) FROM audit_events")
        rs_audit_before = psql_query(rs_db, "SELECT count(*) FROM audit_events")
        py_err = request(py_base, token=tokens["active-sub"], company=COMPANY_BAD_ERP)
        rs_err = request(rs_base, token=tokens["active-sub"], company=COMPANY_BAD_ERP)
        assert py_err[0] == 500 and rs_err[0] == 500, (py_err, rs_err)
        assert snapshot_profiles(py_db) == py_before
        assert snapshot_profiles(rs_db) == rs_before
        assert psql_query(py_db, "SELECT count(*) FROM audit_events") == py_audit_before
        assert psql_query(rs_db, "SELECT count(*) FROM audit_events") == rs_audit_before
        print("OK 500 unreachable ERP leaves DB and audit_events untouched (Python & Rust)")

        # Phase 2: Local ERP fixture sync tests on Rust
        fixture_by_user = {
            "fixture-user-1": fixture_catalog["1"],
            "fixture-user-2": fixture_catalog["2"],
        }
        fixture_json = json.dumps(fixture_by_user)
        py_base = start_python({"PARETO_SYNC_WEIGHTS_FIXTURE_JSON": fixture_json})
        rs_base = start_rust({"PARETO_SYNC_WEIGHTS_FIXTURE_JSON": json.dumps(fixture_catalog)})

        # Still enforces 400 when company has no ERP credentials even in fixture mode
        rs_no_creds = request(rs_base, token=tokens["active-sub"], company=COMPANY_NO_CREDS)
        assert rs_no_creds == (400, {"detail": "Credenciais ERP não configuradas para esta empresa."}), rs_no_creds

        # 6) Initial sync (overwrite=false default)
        status, body = request(
            rs_base,
            ENDPOINT,
            token=tokens["active-sub"],
            company=COMPANY_1,
            request_id="req-sync-weights-1",
        )
        py_initial = request(
            py_base,
            ENDPOINT,
            token=tokens["active-sub"],
            company=COMPANY_1,
            request_id="req-sync-weights-1",
        )
        assert (status, body) == py_initial, (status, body, py_initial)
        assert (status, body) == (200, {"ok": True, "scanned": 4, "created": 1, "updated": 2}), (status, body)
        assert snapshot_profiles(py_db) == snapshot_profiles(rs_db)
        assert snapshot_profiles(rs_db) == [
            "1|SKU-809|99|10|20|30",
            "1|SKU-810|2.25|5|4|12",
            "1|SKU-811|3|4|5|6",
            "1|SKU-NEW|4.5|15|7|25",
            "2|SKU-809|77|NULL|NULL|NULL",
        ], snapshot_profiles(rs_db)

        audit_rows = psql_query(
            rs_db,
            """
            SELECT company_id, actor_type, actor_id, actor_name_snapshot, action, entity_type, outcome, request_id, changes_json
            FROM audit_events
            WHERE action = 'inventory.product_weights_erp_synced'
            ORDER BY id
            """,
        )
        assert len(audit_rows) == 1, audit_rows
        parts = audit_rows[0].split("|", 8)
        assert parts[:8] == [
            "1",
            "user",
            "active-user",
            "Active",
            "inventory.product_weights_erp_synced",
            "product_profile",
            "success",
            "req-sync-weights-1",
        ], parts
        assert json.loads(parts[8]) == {"overwrite": False, "scanned": 4, "created": 1, "updated": 2}, parts[8]
        py_audit_rows = psql_query(
            py_db,
            """
            SELECT company_id, actor_type, actor_id, actor_name_snapshot, action, entity_type, outcome, request_id, changes_json
            FROM audit_events
            WHERE action = 'inventory.product_weights_erp_synced'
            ORDER BY id
            """,
        )
        def normalize_audit_rows(rows: list[str]) -> list[tuple]:
            normalized = []
            for raw in rows:
                fields = raw.split("|", 8)
                normalized.append((*fields[:8], json.loads(fields[8]) if len(fields) == 9 and fields[8] else None))
            return normalized

        assert normalize_audit_rows(py_audit_rows) == normalize_audit_rows(audit_rows), {
            "python_audit": py_audit_rows,
            "rust_audit": audit_rows,
        }
        py_denied_audit = psql_query(
            py_db,
            "SELECT company_id, actor_type, actor_id, actor_name_snapshot, action, entity_type, outcome, request_id FROM audit_events WHERE action = 'security.access_denied'",
        )
        rs_denied_audit = psql_query(
            rs_db,
            "SELECT company_id, actor_type, actor_id, actor_name_snapshot, action, entity_type, outcome, request_id FROM audit_events WHERE action = 'security.access_denied'",
        )
        assert py_denied_audit == rs_denied_audit == [
            "1|user|inactive-user|Inactive|security.access_denied|route|denied|req-denied-capability"
        ], (py_denied_audit, rs_denied_audit)
        print("OK initial sync (overwrite=false): partial backfill, duplicate SKU merge, ignore <=0, company isolation & audit")

        # 7) Idempotent repeat (overwrite=false)
        ts_before = snapshot_updated_at(rs_db, 1)
        status, body = request(rs_base, f"{ENDPOINT}?overwrite=false", token=tokens["active-sub"], company=COMPANY_1)
        assert (status, body) == (200, {"ok": True, "scanned": 4, "created": 0, "updated": 0}), (status, body)
        py_repeat = request(py_base, f"{ENDPOINT}?overwrite=false", token=tokens["active-sub"], company=COMPANY_1)
        assert py_repeat == (status, body), (status, body, py_repeat)
        assert snapshot_updated_at(rs_db, 1) == ts_before
        assert snapshot_profiles(py_db) == snapshot_profiles(rs_db)
        assert psql_query(py_db, "SELECT count(*) FROM audit_events") == psql_query(rs_db, "SELECT count(*) FROM audit_events")
        print("OK idempotent repeat (overwrite=false): zero creates/updates and preserved updated_at")

        # 8) Overwrite sync (?overwrite=true) and idempotent repeat (?overwrite=true)
        status, body = request(rs_base, f"{ENDPOINT}?overwrite=true", token=tokens["active-sub"], company=COMPANY_1)
        py_overwrite = request(py_base, f"{ENDPOINT}?overwrite=true", token=tokens["active-sub"], company=COMPANY_1)
        assert py_overwrite == (status, body), (status, body, py_overwrite)
        assert (status, body) == (200, {"ok": True, "scanned": 4, "created": 0, "updated": 2}), (status, body)
        assert snapshot_profiles(rs_db) == [
            "1|SKU-809|1.5|10|20|30",
            "1|SKU-810|2.25|5|8|12",
            "1|SKU-811|3|4|5|6",
            "1|SKU-NEW|4.5|15|7|25",
            "2|SKU-809|77|NULL|NULL|NULL",
        ], snapshot_profiles(rs_db)
        assert snapshot_profiles(py_db) == snapshot_profiles(rs_db)

        status, body = request(rs_base, f"{ENDPOINT}?overwrite=true", token=tokens["active-sub"], company=COMPANY_1)
        py_overwrite_repeat = request(py_base, f"{ENDPOINT}?overwrite=true", token=tokens["active-sub"], company=COMPANY_1)
        assert py_overwrite_repeat == (status, body), (status, body, py_overwrite_repeat)
        assert snapshot_profiles(py_db) == snapshot_profiles(rs_db)
        assert (status, body) == (200, {"ok": True, "scanned": 4, "created": 0, "updated": 0}), (status, body)
        print("OK overwrite=true update and idempotent repeat")

        # 9) Company 2 authorized sync isolates Company 1
        c1_ts_before = snapshot_updated_at(rs_db, 1)
        status, body = request(rs_base, ENDPOINT, token=tokens["company2-sub"], company=COMPANY_2)
        py_company2 = request(py_base, ENDPOINT, token=tokens["company2-sub"], company=COMPANY_2)
        assert py_company2 == (status, body), (status, body, py_company2)
        assert (status, body) == (200, {"ok": True, "scanned": 1, "created": 0, "updated": 1}), (status, body)
        assert snapshot_profiles(rs_db) == [
            "1|SKU-809|1.5|10|20|30",
            "1|SKU-810|2.25|5|8|12",
            "1|SKU-811|3|4|5|6",
            "1|SKU-NEW|4.5|15|7|25",
            "2|SKU-809|77|88|NULL|NULL",
        ], snapshot_profiles(rs_db)
        assert snapshot_updated_at(rs_db, 1) == c1_ts_before
        assert snapshot_profiles(py_db) == snapshot_profiles(rs_db)
        print("OK company 2 isolated sync")

        # Empty but valid ERP source must preserve profiles while recording a successful no-op.
        py_base = start_python({"PARETO_SYNC_WEIGHTS_FIXTURE_JSON": json.dumps({"fixture-user-1": []})})
        rs_base = start_rust({"PARETO_SYNC_WEIGHTS_FIXTURE_JSON": json.dumps({"1": []})})
        empty_py_before = snapshot_profiles(py_db)
        empty_rs_before = snapshot_profiles(rs_db)
        empty_py_audit_before = int(psql_query(py_db, "SELECT count(*) FROM audit_events")[0])
        empty_rs_audit_before = int(psql_query(rs_db, "SELECT count(*) FROM audit_events")[0])
        py_empty = request(py_base, ENDPOINT, token=tokens["active-sub"], company=COMPANY_1)
        rs_empty = request(rs_base, ENDPOINT, token=tokens["active-sub"], company=COMPANY_1)
        assert py_empty == rs_empty == (200, {"ok": True, "scanned": 0, "created": 0, "updated": 0}), (py_empty, rs_empty)
        assert snapshot_profiles(py_db) == empty_py_before
        assert snapshot_profiles(rs_db) == empty_rs_before
        assert int(psql_query(py_db, "SELECT count(*) FROM audit_events")[0]) == empty_py_audit_before + 1
        assert int(psql_query(rs_db, "SELECT count(*) FROM audit_events")[0]) == empty_rs_audit_before + 1
        print("OK valid empty ERP source preserves profiles and writes success audit")

        # 10) Synthetic ERP failure must not mutate product_profiles or write audit_events
        py_base = start_python(
            {
                "PARETO_SYNC_WEIGHTS_FIXTURE_JSON": fixture_json,
                "PARETO_SYNC_WEIGHTS_FIXTURE_ERROR": "1",
            }
        )
        rs_base = start_rust(
            {
                "PARETO_SYNC_WEIGHTS_FIXTURE_JSON": json.dumps(
                    {"1": [{"sku": "SKU-FAIL", "weight_kg": 50.0, "height_cm": 50.0, "width_cm": 50.0, "length_cm": 50.0}]}
                ),
                "PARETO_SYNC_WEIGHTS_FIXTURE_ERROR": "1",
            }
        )
        profiles_before_fail = snapshot_profiles(rs_db)
        audit_count_before_fail = psql_query(rs_db, "SELECT count(*) FROM audit_events")
        py_audit_count_before_fail = psql_query(py_db, "SELECT count(*) FROM audit_events")
        status, body = request(rs_base, f"{ENDPOINT}?overwrite=true", token=tokens["active-sub"], company=COMPANY_1)
        py_status, py_body = request(py_base, f"{ENDPOINT}?overwrite=true", token=tokens["active-sub"], company=COMPANY_1)
        assert py_status == status == 500, (py_status, py_body, status, body)
        assert status == 500, (status, body)
        assert snapshot_profiles(rs_db) == profiles_before_fail
        assert snapshot_profiles(py_db) == profiles_before_fail
        assert psql_query(rs_db, "SELECT count(*) FROM audit_events") == audit_count_before_fail
        assert psql_query(py_db, "SELECT count(*) FROM audit_events") == py_audit_count_before_fail
        print("OK synthetic ERP failure leaves product_profiles and audit_events untouched")

        print("ALL inventory sync-weights-from-erp HTTP parity checks passed (100%)")
        return 0
    except Exception:
        for label, log in (("Python", py_log), ("Rust", rs_log)):
            if log.is_file():
                print(f"--- {label} log tail ---")
                print(log.read_text(encoding="utf-8", errors="replace")[-3000:])
        raise
    finally:
        for proc in (rs_proc, py_proc):
            if proc is not None and proc.poll() is None:
                proc.terminate()
                try:
                    proc.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    proc.kill()
        if jwks_server is not None:
            jwks_server.shutdown()
            jwks_server.server_close()
        if pg_started:
            subprocess.run(
                [str(PG_BIN / "pg_ctl.exe"), "-D", str(pg_data), "-m", "fast", "stop"],
                capture_output=True,
                check=False,
            )
        shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
