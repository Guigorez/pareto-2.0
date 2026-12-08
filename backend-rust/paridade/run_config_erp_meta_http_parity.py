"""Compare Python/Rust GET /api/v1/config/erp-meta against disposable PostgreSQL 18 databases."""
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
RUST_PROJECT = ROOT / "backend-rust"
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
PG_BIN = Path(r"C:\Program Files\PostgreSQL\18\bin")
KID = "pareto-config-erp-meta-parity"
ENDPOINT = "/api/v1/config/erp-meta"

ERP_SECRET_USER = "erp_fixture_user"
ERP_SECRET_PASS = "ERP_FIXTURE_SECRET_PASS_9981"


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def build_fixture_sql(unreachable_port: int) -> str:
    return f"""
CREATE TABLE companies (
  id integer PRIMARY KEY,
  slug text UNIQUE NOT NULL,
  name text NOT NULL,
  trading_name text,
  erp_server text NOT NULL,
  erp_database text NOT NULL,
  erp_user text NOT NULL,
  erp_password text NOT NULL,
  erp_driver text NOT NULL DEFAULT 'ODBC Driver 17 for SQL Server',
  schema_name text NOT NULL DEFAULT 'public',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE "user" (
  id text PRIMARY KEY,
  email text,
  name text,
  nickname text,
  image text,
  role text NOT NULL DEFAULT 'user',
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE account (
  "accountId" text NOT NULL,
  "providerId" text NOT NULL,
  "userId" text NOT NULL
);

CREATE TABLE user_companies (
  user_id varchar(64) NOT NULL,
  company_id integer NOT NULL,
  role text NOT NULL DEFAULT 'user',
  is_default boolean NOT NULL DEFAULT false,
  PRIMARY KEY(user_id, company_id)
);

CREATE TABLE teams (
  id integer PRIMARY KEY,
  name text NOT NULL
);

CREATE TABLE team_members (
  id serial PRIMARY KEY,
  team_id integer NOT NULL REFERENCES teams(id),
  user_id text NOT NULL
);

CREATE TABLE team_companies (
  team_id integer NOT NULL REFERENCES teams(id),
  company_id integer NOT NULL REFERENCES companies(id),
  role text NOT NULL DEFAULT 'user',
  PRIMARY KEY(team_id, company_id)
);

CREATE TABLE app_config (
  id serial PRIMARY KEY,
  company_id integer,
  key varchar NOT NULL,
  value varchar NOT NULL,
  description varchar,
  CONSTRAINT uix_company_key UNIQUE(company_id, key)
);

INSERT INTO companies (id, slug, name, erp_server, erp_database, erp_user, erp_password, is_active) VALUES
  (1, 'company-empty-erp', 'Alpha Empty ERP', '', '', '', '', true),
  (2, 'company-unreachable-erp', 'Beta Unreachable ERP', '127.0.0.1,{unreachable_port}', 'AmbarFixture', '{ERP_SECRET_USER}', '{ERP_SECRET_PASS}', true),
  (3, 'company-foreign', 'Gamma Foreign ERP', '127.0.0.1,{unreachable_port}', 'AmbarForeign', '{ERP_SECRET_USER}', '{ERP_SECRET_PASS}', true),
  (4, 'company-inactive', 'Delta Inactive ERP', '', '', '', '', false);

INSERT INTO "user" (id, email, name) VALUES
  ('member-user', 'member@example.invalid', 'Member User'),
  ('team-user', 'team@example.invalid', 'Team User'),
  ('orphan-user', 'orphan@example.invalid', 'Orphan User'),
  ('super-user', 'guilherme.andrade@animoshop.com.br', 'Super User');

INSERT INTO account ("accountId", "providerId", "userId") VALUES
  ('member-sub', 'clerk', 'member-user'),
  ('team-sub', 'clerk', 'team-user'),
  ('orphan-sub', 'clerk', 'orphan-user'),
  ('super-sub', 'clerk', 'super-user');

INSERT INTO user_companies (user_id, company_id, role, is_default) VALUES
  ('member-user', 1, 'user', true),
  ('member-user', 2, 'user', false),
  ('member-user', 4, 'admin', false);

INSERT INTO teams (id, name) VALUES (10, 'Ops Team');
INSERT INTO team_members (team_id, user_id) VALUES (10, 'team-user');
INSERT INTO team_companies (team_id, company_id, role) VALUES (10, 1, 'user');

INSERT INTO app_config (company_id, key, value, description) VALUES
  (1, 'erp-meta', 'must-not-shadow-erp-meta-route', 'Shadow guard'),
  (1, 'existing_setting', 'ok', 'Regular key check');
"""


def request(
    base: str,
    token: str | None,
    company: str | None,
    path: str = ENDPOINT,
) -> tuple[int, object]:
    headers: dict[str, str] = {}
    if token is not None:
        headers["Authorization"] = f"Bearer {token}"
    if company is not None:
        headers["x-company-slug"] = company
    req = urllib.request.Request(base + path, method="GET", headers=headers)
    try:
        response = urllib.request.urlopen(req, timeout=15)
    except urllib.error.HTTPError as exc:
        body = exc.read()
        try:
            return exc.code, json.loads(body or b"{}")
        except json.JSONDecodeError:
            return exc.code, body.decode("utf-8", errors="replace")
    with response:
        body = response.read()
        return response.status, json.loads(body) if body else None


def wait_ready(url: str, process: subprocess.Popen[bytes], label: str, log_path: Path) -> None:
    deadline = time.monotonic() + 180
    while time.monotonic() < deadline:
        if process.poll() is not None:
            tail = log_path.read_text(encoding="utf-8", errors="replace")[-3000:]
            raise RuntimeError(f"{label} encerrou na inicializacao ({process.returncode}):\n{tail}")
        try:
            urllib.request.urlopen(url, timeout=2).close()
            return
        except OSError:
            time.sleep(0.25)
    raise RuntimeError(f"{label} nao ficou pronto em 180s")


def assert_status_pair(
    bases: tuple[str, str],
    token: str | None,
    company: str | None,
    expected_status: int,
    label: str,
    path: str = ENDPOINT,
) -> tuple[tuple[int, object], tuple[int, object]]:
    py_res = request(bases[0], token, company, path)
    rs_res = request(bases[1], token, company, path)
    if py_res[0] != expected_status or rs_res[0] != expected_status:
        raise AssertionError(
            f"[{label}] esperado HTTP {expected_status}; python={py_res}, rust={rs_res}"
        )
    return py_res, rs_res


def assert_empty_erp_error_contract(body: object, label: str) -> None:
    if not isinstance(body, dict):
        raise AssertionError(f"[{label}] corpo nao e JSON object: {body!r}")
    if body.get("tables") != [] or body.get("relationships") != [] or body.get("connection") != {}:
        raise AssertionError(f"[{label}] contrato de fallback ERP inesperado: {body!r}")
    err = body.get("error")
    if not isinstance(err, str) or not err.strip():
        raise AssertionError(f"[{label}] campo 'error' ausente ou vazio: {body!r}")
    serialized = json.dumps(body, ensure_ascii=False)
    if ERP_SECRET_PASS in serialized or ERP_SECRET_USER in serialized:
        raise AssertionError(f"[{label}] credencial ERP vazou na resposta: {serialized}")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="Usa um executavel Rust ja compilado")
    args = parser.parse_args()

    rust_bin = (args.rust_bin or RUST_PROJECT / "target" / "debug" / "pareto-sales-api.exe").resolve()
    if args.rust_bin and not rust_bin.is_file():
        parser.error(f"Executavel Rust nao encontrado: {rust_bin}")
    if not args.rust_bin:
        subprocess.run(
            ["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"],
            cwd=RUST_PROJECT,
            check=True,
        )

    for exe in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe"):
        if not (PG_BIN / exe).is_file():
            raise SystemExit(f"PostgreSQL 18 nao encontrado: {PG_BIN / exe}")
    if not PYTHON.is_file():
        raise SystemExit(f"Python do backend nao encontrado: {PYTHON}")

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    numbers = key.public_key().public_numbers()
    jwks = json.dumps(
        {
            "keys": [
                {
                    "kty": "RSA",
                    "use": "sig",
                    "alg": "RS256",
                    "kid": KID,
                    "n": b64(numbers.n.to_bytes((numbers.n.bit_length() + 7) // 8, "big")),
                    "e": b64(numbers.e.to_bytes((numbers.e.bit_length() + 7) // 8, "big")),
                }
            ]
        }
    ).encode()

    jwks_port = free_port()
    pg_port = free_port()
    unreachable_erp_port = free_port()
    issuer = f"http://127.0.0.1:{jwks_port}"

    class JWKSHandler(BaseHTTPRequestHandler):
        def do_GET(self):  # noqa: N802
            if self.path != "/.well-known/jwks.json":
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(jwks)))
            self.end_headers()
            self.wfile.write(jwks)

        def log_message(self, *_args):
            pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), JWKSHandler)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()

    temp = Path(tempfile.mkdtemp(prefix="pareto-erp-meta-parity-"))
    fixture_file = temp / "fixture.sql"
    fixture_file.write_text(build_fixture_sql(unreachable_erp_port), encoding="utf-8")

    processes: list[subprocess.Popen[bytes]] = []
    pg_started = False
    try:
        subprocess.run(
            [str(PG_BIN / "initdb.exe"), "-D", str(temp / "data"), "-U", "postgres", "--auth=trust"],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        subprocess.run(
            [
                str(PG_BIN / "pg_ctl.exe"),
                "-D",
                str(temp / "data"),
                "-o",
                f"-h 127.0.0.1 -p {pg_port}",
                "-l",
                str(temp / "postgres.log"),
                "start",
            ],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        pg_started = True

        db_urls: list[str] = []
        for db in ("erp_meta_python", "erp_meta_rust"):
            subprocess.run(
                [str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", db],
                check=True,
                stdout=subprocess.DEVNULL,
            )
            url = f"postgresql://postgres@127.0.0.1:{pg_port}/{db}"
            subprocess.run(
                [str(PG_BIN / "psql.exe"), url, "-X", "-P", "pager=off", "-v", "ON_ERROR_STOP=1", "-f", str(fixture_file)],
                check=True,
                stdout=subprocess.DEVNULL,
            )
            db_urls.append(url)

        now = datetime.now(timezone.utc)
        tokens = {
            sub: jwt.encode(
                {"sub": sub, "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)},
                key,
                algorithm="RS256",
                headers={"kid": KID},
            )
            for sub in ("member-sub", "team-sub", "orphan-sub", "super-sub", "unlinked-sub")
        }
        expired_token = jwt.encode(
            {"sub": "member-sub", "iss": issuer, "iat": now - timedelta(hours=2), "exp": now - timedelta(minutes=10)},
            key,
            algorithm="RS256",
            headers={"kid": KID},
        )
        unknown_kid_token = jwt.encode(
            {"sub": "member-sub", "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)},
            key,
            algorithm="RS256",
            headers={"kid": "unknown-kid"},
        )

        ports = (free_port(), free_port())
        for runtime, db_url, http_port in zip(("python", "rust"), db_urls, ports):
            env = os.environ.copy() | {
                "DATABASE_URL": db_url,
                "CLERK_ISSUER": issuer,
                "CLERK_JWKS_URL": f"{issuer}/.well-known/jwks.json",
                "ENV": "test",
                "SECRET_KEY": "local-erp-meta-parity-only",
                "BIND_ADDR": f"127.0.0.1:{http_port}",
            }
            if runtime == "python":
                env["PYTHONPATH"] = str(ROOT / "backend")
                cmd = [
                    str(PYTHON),
                    "-m",
                    "uvicorn",
                    "app.main:app",
                    "--host",
                    "127.0.0.1",
                    "--port",
                    str(http_port),
                    "--lifespan",
                    "off",
                ]
                cwd = ROOT / "backend"
            else:
                cmd = [str(rust_bin)]
                cwd = RUST_PROJECT
            log_path = temp / f"{runtime}.log"
            with log_path.open("w", encoding="utf-8") as log:
                process = subprocess.Popen(cmd, cwd=cwd, env=env, stdout=log, stderr=subprocess.STDOUT)
            processes.append(process)
            wait_ready(f"http://127.0.0.1:{http_port}/health", process, runtime, log_path)

        bases = (f"http://127.0.0.1:{ports[0]}", f"http://127.0.0.1:{ports[1]}")

        # 1. 401 Authentication failures
        assert_status_pair(bases, None, "company-empty-erp", 401, "missing_auth")
        assert_status_pair(bases, "not-a-jwt", "company-empty-erp", 401, "malformed_jwt")
        assert_status_pair(bases, expired_token, "company-empty-erp", 401, "expired_jwt")
        assert_status_pair(bases, unknown_kid_token, "company-empty-erp", 401, "unknown_kid")

        # 2. 403 Authorization and company isolation
        assert_status_pair(bases, tokens["unlinked-sub"], "company-empty-erp", 403, "unlinked_user")
        assert_status_pair(bases, tokens["member-sub"], "company-foreign", 403, "foreign_company")
        assert_status_pair(bases, tokens["member-sub"], "company-inactive", 403, "inactive_company_member")
        assert_status_pair(bases, tokens["super-sub"], "company-inactive", 403, "inactive_company_superuser")
        assert_status_pair(bases, tokens["member-sub"], "company-missing", 403, "nonexistent_company")
        assert_status_pair(bases, tokens["orphan-sub"], None, 403, "orphan_without_slug")
        assert_status_pair(bases, tokens["team-sub"], "company-foreign", 403, "team_member_foreign_company")

        # 3. 200 Unconfigured ERP (empty credentials) across direct, team, superuser, and omitted slug
        py_res, rs_res = assert_status_pair(
            bases, tokens["member-sub"], "company-empty-erp", 200, "direct_member_empty_erp"
        )
        assert_empty_erp_error_contract(py_res[1], "python.direct_member_empty_erp")
        assert_empty_erp_error_contract(rs_res[1], "rust.direct_member_empty_erp")

        py_res, rs_res = assert_status_pair(
            bases, tokens["team-sub"], "company-empty-erp", 200, "team_member_empty_erp"
        )
        assert_empty_erp_error_contract(py_res[1], "python.team_member_empty_erp")
        assert_empty_erp_error_contract(rs_res[1], "rust.team_member_empty_erp")

        py_res, rs_res = assert_status_pair(
            bases, tokens["member-sub"], None, 200, "omitted_slug_default_company"
        )
        assert_empty_erp_error_contract(py_res[1], "python.omitted_slug")
        assert_empty_erp_error_contract(rs_res[1], "rust.omitted_slug")

        # 4. 200 Unreachable ERP (valid-looking credentials, closed loopback port) & no credential leakage
        py_res, rs_res = assert_status_pair(
            bases, tokens["member-sub"], "company-unreachable-erp", 200, "unreachable_erp"
        )
        assert_empty_erp_error_contract(py_res[1], "python.unreachable_erp")
        assert_empty_erp_error_contract(rs_res[1], "rust.unreachable_erp")

        py_res, rs_res = assert_status_pair(
            bases, tokens["super-sub"], "company-foreign", 200, "superuser_cross_company"
        )
        assert_empty_erp_error_contract(py_res[1], "python.superuser_cross_company")
        assert_empty_erp_error_contract(rs_res[1], "rust.superuser_cross_company")

        # 5. Route precedence check: /api/v1/config/erp-meta is not shadowed by /api/v1/config/:key
        py_cfg, rs_cfg = assert_status_pair(
            bases,
            tokens["member-sub"],
            "company-empty-erp",
            200,
            "regular_config_key",
            path="/api/v1/config/existing_setting",
        )
        assert isinstance(py_cfg[1], dict) and py_cfg[1].get("value") == "ok", py_cfg
        assert isinstance(rs_cfg[1], dict) and rs_cfg[1].get("value") == "ok", rs_cfg

        print("OK HTTP parity GET /api/v1/config/erp-meta: 401 auth, 403 isolation/inactive/unlinked, 200 direct/team/superuser/omitted-slug, unconfigured/unreachable ERP fallback without credential leakage, and route precedence over /config/:key")
        return 0
    finally:
        for process in processes:
            process.terminate()
        for process in processes:
            try:
                process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait(timeout=10)
        jwks_server.shutdown()
        jwks_server.server_close()
        if pg_started:
            subprocess.run(
                [str(PG_BIN / "pg_ctl.exe"), "-D", str(temp / "data"), "-m", "immediate", "stop"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        shutil.rmtree(temp, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
