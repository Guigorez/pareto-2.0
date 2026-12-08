"""Compare Mercado Livre OAuth login and callback endpoints (Python vs Rust) on disposable PostgreSQL 18."""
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
from urllib.parse import parse_qs, urlencode, urlparse

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

ROOT = Path(__file__).resolve().parents[2]
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
PG_BIN = Path(os.environ.get("PARETO_PG_BIN", r"C:\Program Files\PostgreSQL\18\bin"))
RUST_DIR = ROOT / "backend-rust"

COMPANY_ONE = "ml-parity-one"
COMPANY_TWO = "ml-parity-two"
COMPANY_INACTIVE = "ml-parity-inactive"
KID = "pareto-ml-auth-parity"
TEST_SECRET = "ml-auth-parity-local-secret-key-2026"
ML_CLIENT_ID = "ml-parity-client-id"
ML_CLIENT_SECRET = "ml-parity-client-secret-top-secret"
ML_REDIRECT_URI = "http://127.0.0.1:3000/api/v1/ml/auth/callback"


class NoRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


NO_REDIRECT_OPENER = urllib.request.build_opener(NoRedirectHandler())


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def http_get(
    base: str,
    path: str,
    *,
    token: str | None = None,
    company: str | None = COMPANY_ONE,
    request_id: str = "ml-auth-parity",
):
    headers = {"x-request-id": request_id}
    if company is not None:
        headers["x-company-slug"] = company
    if token is not None:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(base + path, method="GET", headers=headers)
    try:
        with NO_REDIRECT_OPENER.open(req, timeout=15) as response:
            body = response.read()
            decoded = json.loads(body) if body else None
            return response.status, dict(response.headers), decoded
    except urllib.error.HTTPError as error:
        body = error.read()
        try:
            decoded = json.loads(body) if body else None
        except json.JSONDecodeError:
            decoded = body.decode("utf-8", errors="replace")
        return error.code, dict(error.headers), decoded


def wait_ready(url: str, process: subprocess.Popen, label: str, log: Path) -> None:
    deadline = time.monotonic() + 180
    while time.monotonic() < deadline:
        if process.poll() is not None:
            tail = log.read_text(encoding="utf-8", errors="replace")[-5000:] if log.is_file() else ""
            raise RuntimeError(f"{label} exited ({process.returncode}): {tail}")
        try:
            with urllib.request.urlopen(url, timeout=2):
                return
        except OSError:
            time.sleep(0.25)
    raise RuntimeError(f"{label} failed readiness: {url}")


def psql(url: str, statement: str) -> str:
    return subprocess.check_output(
        [str(PG_BIN / "psql.exe"), url, "-XAt", "-v", "ON_ERROR_STOP=1", "-c", statement],
        env=os.environ | {"PGCLIENTENCODING": "UTF8"},
        text=True,
        encoding="utf-8",
    ).strip()


def bootstrap_db(pg_url: str) -> None:
    seed_script = r'''import asyncio, os
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlmodel import SQLModel
from app.core.database import register_sqlmodel_metadata

register_sqlmodel_metadata()

async def main():
    url = os.environ["DATABASE_URL"].replace("postgresql://", "postgresql+asyncpg://")
    engine = create_async_engine(url)
    async with engine.begin() as conn:
        await conn.run_sync(SQLModel.metadata.create_all)
        await conn.execute(text(
            'CREATE TABLE IF NOT EXISTS "user" '
            '(id text primary key, name text, nickname text, image text, email text, role text, is_superuser boolean default false)'
        ))
        await conn.execute(text(
            'CREATE TABLE IF NOT EXISTS account ("accountId" text, "providerId" text, "userId" text)'
        ))
        await conn.execute(text(
            "INSERT INTO companies(id,slug,name,erp_server,erp_database,erp_user,erp_password,erp_driver,schema_name,is_active,created_at) VALUES "
            "(1,:c1,'ML Parity One','local','local','local','local','local','public',true,now()),"
            "(2,:c2,'ML Parity Two','local','local','local','local','local','public',true,now()),"
            "(3,:c3,'ML Parity Inactive','local','local','local','local','local','public',false,now())"
        ), {"c1": os.environ["C1"], "c2": os.environ["C2"], "c3": os.environ["C3"]})

        await conn.execute(text(
            'INSERT INTO "user"(id,name,email,role,is_superuser) VALUES '
            "('user-manager','ML Manager','manager@mlparity.test','user',false),"
            "('user-reader','ML Reader','reader@mlparity.test','user',false),"
            "('user-other','ML Other','other@mlparity.test','user',false),"
            "('user-revoked','ML Revoked','revoked@mlparity.test','user',false),"
            "('user-super','Super User','guilherme.andrade@animoshop.com.br','admin',true)"
        ))
        await conn.execute(text(
            'INSERT INTO account("accountId","providerId","userId") VALUES '
            "('clerk-manager','clerk','user-manager'),"
            "('clerk-reader','clerk','user-reader'),"
            "('clerk-other','clerk','user-other'),"
            "('clerk-revoked','clerk','user-revoked'),"
            "('clerk-super','clerk','user-super')"
        ))
        await conn.execute(text(
            "INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES "
            "('user-manager',1,'admin',true),"
            "('user-reader',1,'user',true),"
            "('user-other',2,'admin',true),"
            "('user-revoked',1,'admin',true)"
        ))
        await conn.execute(text(
            "INSERT INTO access_capabilities(id,key,resource,action,description,is_sensitive,created_at,updated_at) VALUES "
            "(1,'integrations.mercadolivre_manage','integrations','mercadolivre_manage','Manage ML',true,now(),now()),"
            "(2,'sales.view','sales','view','View sales',false,now(),now())"
        ))
        await conn.execute(text(
            "INSERT INTO access_roles(id,company_id,name,slug,default_scope,is_active,is_system,created_at,updated_at) VALUES "
            "(10,1,'ML Admin','ml-admin','company',true,false,now(),now()),"
            "(11,1,'Sales Reader','sales-reader','company',true,false,now(),now()),"
            "(20,2,'ML Admin Two','ml-admin-two','company',true,false,now(),now())"
        ))
        await conn.execute(text(
            "INSERT INTO access_role_capabilities(role_id,capability_id,created_at) VALUES "
            "(10,1,now()),(11,2,now()),(20,1,now())"
        ))
        await conn.execute(text(
            "INSERT INTO user_access_role_assignments(company_id,user_id,role_id,is_active,created_at,updated_at) VALUES "
            "(1,'user-manager',10,true,now(),now()),"
            "(1,'user-reader',11,true,now(),now()),"
            "(1,'user-revoked',10,true,now(),now()),"
            "(2,'user-other',20,true,now(),now())"
        ))
    await engine.dispose()

asyncio.run(main())
'''
    env = os.environ.copy() | {
        "DATABASE_URL": pg_url,
        "PYTHONPATH": str(ROOT / "backend"),
        "C1": COMPANY_ONE,
        "C2": COMPANY_TWO,
        "C3": COMPANY_INACTIVE,
    }
    subprocess.run([str(PYTHON), "-c", seed_script], cwd=ROOT / "backend", env=env, check=True)


def python_server_command(port: int) -> list[str]:
    startup = """import os, uvicorn
from app.modules.mercado_livre import services as ml_services
ml_services.ML_API_BASE = os.environ["ML_API_BASE_URL"].rstrip("/")
uvicorn.main()
"""
    return [
        str(PYTHON),
        "-c",
        startup,
        "app.main:app",
        "--host",
        "127.0.0.1",
        "--port",
        str(port),
        "--lifespan",
        "off",
        "--log-level",
        "critical",
    ]


def start_mock_ml_server() -> tuple[ThreadingHTTPServer, int, list[dict]]:
    token_requests: list[dict] = []
    lock = threading.Lock()

    class MlHandler(BaseHTTPRequestHandler):
        def do_POST(self):
            if self.path != "/oauth/token":
                self.send_response(404)
                self.end_headers()
                return
            length = int(self.headers.get("Content-Length", "0"))
            raw_body = self.rfile.read(length).decode("utf-8", errors="replace")
            form = {k: v[0] for k, v in parse_qs(raw_body, keep_blank_values=True).items()}
            with lock:
                token_requests.append(form)

            if (
                form.get("grant_type") != "authorization_code"
                or form.get("client_id") != ML_CLIENT_ID
                or form.get("client_secret") != ML_CLIENT_SECRET
                or form.get("redirect_uri") != ML_REDIRECT_URI
            ):
                payload = {"message": "invalid_client_or_redirect", "error": "invalid_request", "status": 400}
                self._send_json(400, payload)
                return

            code = form.get("code", "")
            responses = {
                "valid-code-c1": {
                    "access_token": "APP_USR-access-c1-secret-token",
                    "refresh_token": "TG-refresh-c1-secret-token",
                    "expires_in": 21600,
                    "user_id": 1001001,
                },
                "valid-code-c1-refresh": {
                    "access_token": "APP_USR-access-c1-v2-secret-token",
                    "refresh_token": "TG-refresh-c1-v2-secret-token",
                    "expires_in": 21600,
                    "user_id": 1001001,
                },
                "valid-code-c2": {
                    "access_token": "APP_USR-access-c2-secret-token",
                    "refresh_token": "TG-refresh-c2-secret-token",
                    "expires_in": 21600,
                    "user_id": "2002002",
                },
                "valid-code-super": {
                    "access_token": "APP_USR-access-super-secret-token",
                    "refresh_token": "TG-refresh-super-secret-token",
                    "expires_in": 21600,
                    "user_id": 3003003,
                },
                "bad-upstream-json": {
                    "access_token": "",
                    "refresh_token": "",
                },
            }
            if code in responses:
                self._send_json(200, responses[code])
            else:
                self._send_json(
                    400,
                    {"message": "Error validating grant", "error": "invalid_grant", "status": 400},
                )

        def _send_json(self, status: int, data: dict) -> None:
            encoded = json.dumps(data).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(encoded)))
            self.end_headers()
            self.wfile.write(encoded)

        def log_message(self, *_):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), MlHandler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, server.server_address[1], token_requests


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="Use an already built Rust API executable")
    args = parser.parse_args()

    if not PYTHON.is_file() or any(
        not (PG_BIN / name).is_file()
        for name in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe")
    ):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")

    pg_port, jwks_port, py_port, rs_port = (free_port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    pub = private_key.public_key().public_numbers()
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
    ).encode("utf-8")

    class JwksHandler(BaseHTTPRequestHandler):
        def do_GET(self):
            if self.path == "/.well-known/jwks.json":
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(jwks_bytes)
            else:
                self.send_response(404)
                self.end_headers()

        def log_message(self, *_):
            pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), JwksHandler)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
    ml_server, ml_port, ml_requests = start_mock_ml_server()
    ml_api_base = f"http://127.0.0.1:{ml_port}"

    now = datetime.now(timezone.utc)
    tokens = {
        sub: jwt.encode(
            {"sub": sub, "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)},
            private_key,
            algorithm="RS256",
            headers={"kid": KID},
        )
        for sub in (
            "clerk-manager",
            "clerk-reader",
            "clerk-other",
            "clerk-revoked",
            "clerk-super",
            "clerk-unlinked",
        )
    }
    tokens["expired"] = jwt.encode(
        {
            "sub": "clerk-manager",
            "iss": issuer,
            "iat": now - timedelta(hours=2),
            "exp": now - timedelta(hours=1),
        },
        private_key,
        algorithm="RS256",
        headers={"kid": KID},
    )
    tokens["mcp-oauth"] = jwt.encode(
        {
            "sub": "clerk-manager",
            "iss": issuer,
            "client_id": "mcp-client",
            "scope": "pareto:read",
            "iat": now,
            "exp": now + timedelta(minutes=30),
        },
        private_key,
        algorithm="RS256",
        headers={"kid": KID},
    )

    scratch = Path(tempfile.mkdtemp(prefix="pareto-ml-auth-parity-"))
    procs: list[subprocess.Popen] = []
    pg_started = False
    failures = 0

    def check(condition: bool, label: str, detail: str = "") -> None:
        nonlocal failures
        if condition:
            print(f"OK {label}")
        else:
            failures += 1
            print(f"FAIL {label}: {detail}")

    try:
        subprocess.run(
            [
                str(PG_BIN / "initdb.exe"),
                "-D",
                str(scratch / "data"),
                "-U",
                "postgres",
                "--auth=trust",
                "--encoding=UTF8",
                "--locale=C",
            ],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        subprocess.run(
            [
                str(PG_BIN / "pg_ctl.exe"),
                "-D",
                str(scratch / "data"),
                "-o",
                f"-h 127.0.0.1 -p {pg_port}",
                "-l",
                str(scratch / "pg.log"),
                "start",
            ],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        pg_started = True

        db_names = ("ml_auth_python", "ml_auth_rust")
        urls = [f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in db_names]
        for db_name, db_url in zip(db_names, urls):
            subprocess.run(
                [str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", db_name],
                check=True,
                stdout=subprocess.DEVNULL,
            )
            bootstrap_db(db_url)

        common = os.environ.copy() | {
            "ENV": "test",
            "SECRET_KEY": TEST_SECRET,
            "CLERK_ISSUER": issuer,
            "CLERK_JWKS_URL": f"{issuer}/.well-known/jwks.json",
            "ML_CLIENT_ID": ML_CLIENT_ID,
            "ML_CLIENT_SECRET": ML_CLIENT_SECRET,
            "ML_REDIRECT_URI": ML_REDIRECT_URI,
            "ML_API_BASE_URL": ml_api_base,
        }
        pyenv = common | {
            "DATABASE_URL": urls[0],
            "BIND_ADDR": f"127.0.0.1:{py_port}",
            "PYTHONPATH": str(ROOT / "backend"),
        }
        rsenv = common | {
            "DATABASE_URL": urls[1],
            "BIND_ADDR": f"127.0.0.1:{rs_port}",
        }
        for key, directory in (("CARGO_HOME", ROOT / ".cargo-vendas"), ("RUSTUP_HOME", ROOT / ".rustup-vendas")):
            if directory.is_dir():
                rsenv[key] = str(directory)

        if args.rust_bin:
            rust_bin = args.rust_bin.resolve(strict=True)
        else:
            subprocess.run(
                ["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"],
                cwd=RUST_DIR,
                env=rsenv,
                check=True,
            )
            rust_bin = RUST_DIR / "target" / "debug" / "pareto-sales-api.exe"

        py_log_path = scratch / "python.log"
        rs_log_path = scratch / "rust.log"
        with py_log_path.open("w", encoding="utf-8") as py_log, rs_log_path.open("w", encoding="utf-8") as rs_log:
            procs.append(
                subprocess.Popen(
                    python_server_command(py_port),
                    cwd=ROOT / "backend",
                    env=pyenv,
                    stdout=py_log,
                    stderr=py_log,
                )
            )
            procs.append(
                subprocess.Popen(
                    [str(rust_bin)],
                    cwd=RUST_DIR,
                    env=rsenv,
                    stdout=rs_log,
                    stderr=rs_log,
                )
            )

            py_base = f"http://127.0.0.1:{py_port}"
            rs_base = f"http://127.0.0.1:{rs_port}"
            wait_ready(f"{py_base}/health", procs[0], "Python", py_log_path)
            wait_ready(f"{rs_base}/health", procs[1], "Rust", rs_log_path)

            # 1. Authentication & authorization parity on GET /api/v1/ml/auth/login
            auth_cases = [
                ("missing auth", None, COMPANY_ONE, 401),
                ("invalid jwt", "not-a-jwt", COMPANY_ONE, 401),
                ("expired jwt", tokens["expired"], COMPANY_ONE, 401),
                ("unlinked user", tokens["clerk-unlinked"], COMPANY_ONE, 403),
                ("wrong company", tokens["clerk-manager"], COMPANY_TWO, 403),
                ("inactive company", tokens["clerk-super"], COMPANY_INACTIVE, 403),
                ("mcp oauth token", tokens["mcp-oauth"], COMPANY_ONE, 403),
            ]
            for label, tok, comp, expected_status in auth_cases:
                py_res = http_get(py_base, "/api/v1/ml/auth/login", token=tok, company=comp)
                rs_res = http_get(rs_base, "/api/v1/ml/auth/login", token=tok, company=comp)
                check(
                    py_res[0] == expected_status and rs_res[0] == expected_status,
                    f"login {label} -> {expected_status}",
                    f"Python={py_res[0]} Rust={rs_res[0]}",
                )

            # Capability check on /login (Rust enforces integrations.mercadolivre_manage; Python legacy router does not)
            py_reader = http_get(py_base, "/api/v1/ml/auth/login", token=tokens["clerk-reader"], company=COMPANY_ONE)
            rs_reader = http_get(rs_base, "/api/v1/ml/auth/login", token=tokens["clerk-reader"], company=COMPANY_ONE)
            check(
                rs_reader[0] == 403 and py_reader[0] == 307,
                "login missing integrations.mercadolivre_manage (Rust 403 hardening vs Python 307)",
                f"Python={py_reader[0]} Rust={rs_reader[0]}",
            )

            # 2. Login redirect URL & signed state
            py_login = http_get(py_base, "/api/v1/ml/auth/login", token=tokens["clerk-manager"], company=COMPANY_ONE)
            rs_login = http_get(rs_base, "/api/v1/ml/auth/login", token=tokens["clerk-manager"], company=COMPANY_ONE)
            py_loc = py_login[1].get("Location") or py_login[1].get("location") or ""
            rs_loc = rs_login[1].get("Location") or rs_login[1].get("location") or ""
            py_parsed = urlparse(py_loc)
            rs_parsed = urlparse(rs_loc)
            py_qs = parse_qs(py_parsed.query)
            rs_qs = parse_qs(rs_parsed.query)
            state_c1 = (rs_qs.get("state") or [""])[0]
            state_claims = jwt.decode(state_c1, TEST_SECRET, algorithms=["HS256"]) if state_c1 else {}
            check(
                py_login[0] == 307
                and rs_login[0] == 307
                and (py_parsed.scheme, py_parsed.netloc, py_parsed.path)
                == (rs_parsed.scheme, rs_parsed.netloc, rs_parsed.path)
                == ("https", "auth.mercadolivre.com.br", "/authorization")
                and py_qs.get("response_type") == rs_qs.get("response_type") == ["code"]
                and py_qs.get("client_id") == rs_qs.get("client_id") == [ML_CLIENT_ID]
                and py_qs.get("redirect_uri") == rs_qs.get("redirect_uri") == [ML_REDIRECT_URI]
                and state_claims.get("company_id") == 1
                and state_claims.get("user_id") == "user-manager"
                and state_claims.get("purpose") == "ml_oauth_state",
                "login 307 authorization URL parity + signed state in Rust",
                f"py={py_loc} rs={rs_loc}",
            )

            rs_login_c2 = http_get(rs_base, "/api/v1/ml/auth/login", token=tokens["clerk-other"], company=COMPANY_TWO)
            state_c2 = (parse_qs(urlparse(rs_login_c2[1].get("Location") or rs_login_c2[1].get("location") or "").query).get("state") or [""])[0]
            rs_login_super = http_get(rs_base, "/api/v1/ml/auth/login", token=tokens["clerk-super"], company=COMPANY_TWO)
            state_super = (parse_qs(urlparse(rs_login_super[1].get("Location") or rs_login_super[1].get("location") or "").query).get("state") or [""])[0]
            check(
                rs_login_c2[0] == 307 and rs_login_super[0] == 307 and bool(state_c2) and bool(state_super),
                "login 307 for company 2 manager and superuser",
                f"c2={rs_login_c2[0]} super={rs_login_super[0]}",
            )

            # 3. Invalid callback handling (400 / 401 / 403)
            expired_state = jwt.encode(
                {
                    "purpose": "ml_oauth_state",
                    "company_id": 1,
                    "user_id": "user-manager",
                    "nonce": "deadbeef",
                    "iat": 1,
                    "exp": 2,
                },
                TEST_SECRET,
                algorithm="HS256",
            )
            wrong_secret_state = jwt.encode(
                {
                    "purpose": "ml_oauth_state",
                    "company_id": 1,
                    "user_id": "user-manager",
                    "nonce": "deadbeef",
                    "iat": int(now.timestamp()),
                    "exp": int((now + timedelta(minutes=5)).timestamp()),
                },
                "wrong-secret-key-for-parity-test-2026",
                algorithm="HS256",
            )
            invalid_rs_callbacks = [
                ("missing state", "/api/v1/ml/auth/callback?code=valid-code-c1"),
                ("tampered state", f"/api/v1/ml/auth/callback?code=valid-code-c1&state={state_c1}tamper"),
                ("expired state", f"/api/v1/ml/auth/callback?code=valid-code-c1&state={expired_state}"),
                ("wrong-secret state", f"/api/v1/ml/auth/callback?code=valid-code-c1&state={wrong_secret_state}"),
                ("company_id mismatch", f"/api/v1/ml/auth/callback?code=valid-code-c1&company_id=2&state={state_c1}"),
                ("missing code", f"/api/v1/ml/auth/callback?state={state_c1}"),
                ("empty code", f"/api/v1/ml/auth/callback?code=&state={state_c1}"),
                ("oauth error param", f"/api/v1/ml/auth/callback?error=access_denied&error_description=denied&state={state_c1}"),
            ]
            for label, path in invalid_rs_callbacks:
                res = http_get(rs_base, path, token=None, company=None)
                check(res[0] == 400, f"callback invalid ({label}) -> 400", f"got {res}")

            # Invalid grant from ML server -> 400 in both Python & Rust
            py_bad_grant = http_get(
                py_base,
                "/api/v1/ml/auth/callback?code=invalid-code&company_id=1",
                token=tokens["clerk-manager"],
                company=COMPANY_ONE,
            )
            rs_bad_grant = http_get(
                rs_base,
                f"/api/v1/ml/auth/callback?code=invalid-code&state={state_c1}",
                token=None,
                company=None,
            )
            check(
                py_bad_grant[0] == 400 and rs_bad_grant[0] == 400,
                "callback invalid_grant from ML -> 400 in both",
                f"Python={py_bad_grant} Rust={rs_bad_grant}",
            )

            # Malformed upstream JSON -> 400 in both Python & Rust
            py_bad_json = http_get(
                py_base,
                "/api/v1/ml/auth/callback?code=bad-upstream-json&company_id=1",
                token=tokens["clerk-manager"],
                company=COMPANY_ONE,
            )
            rs_bad_json = http_get(
                rs_base,
                f"/api/v1/ml/auth/callback?code=bad-upstream-json&state={state_c1}",
                token=None,
                company=None,
            )
            check(
                py_bad_json[0] == 400 and rs_bad_json[0] == 400,
                "callback malformed ML token payload -> 400 in both",
                f"Python={py_bad_json} Rust={rs_bad_json}",
            )

            # Invalid Authorization header on callback -> 401; mismatched caller -> 403
            rs_cb_bad_auth = http_get(
                rs_base,
                f"/api/v1/ml/auth/callback?code=valid-code-c1&state={state_c1}",
                token="invalid-token",
                company=COMPANY_ONE,
            )
            rs_cb_wrong_caller = http_get(
                rs_base,
                f"/api/v1/ml/auth/callback?code=valid-code-c1&state={state_c1}",
                token=tokens["clerk-other"],
                company=COMPANY_TWO,
            )
            check(
                rs_cb_bad_auth[0] == 401 and rs_cb_wrong_caller[0] == 403,
                "callback rejects invalid Bearer (401) and cross-tenant Bearer (403)",
                f"bad_auth={rs_cb_bad_auth[0]} wrong_caller={rs_cb_wrong_caller[0]}",
            )

            # Capability revocation between /login and /callback -> 403
            revoked_login = http_get(rs_base, "/api/v1/ml/auth/login", token=tokens["clerk-revoked"], company=COMPANY_ONE)
            revoked_state = (parse_qs(urlparse(revoked_login[1].get("Location") or revoked_login[1].get("location") or "").query).get("state") or [""])[0]
            psql(urls[1], "DELETE FROM user_access_role_assignments WHERE user_id='user-revoked'")
            rs_revoked_cb = http_get(
                rs_base,
                f"/api/v1/ml/auth/callback?code=valid-code-c1&state={revoked_state}",
                token=None,
                company=None,
            )
            check(
                revoked_login[0] == 307 and rs_revoked_cb[0] == 403,
                "callback enforces live capability revocation -> 403",
                f"login={revoked_login[0]} cb={rs_revoked_cb}",
            )

            # 4. Happy-path token exchange & persistence parity (company 1)
            ml_requests.clear()
            py_ok_1 = http_get(
                py_base,
                "/api/v1/ml/auth/callback?code=valid-code-c1&company_id=1",
                token=tokens["clerk-manager"],
                company=COMPANY_ONE,
            )
            rs_ok_1 = http_get(
                rs_base,
                f"/api/v1/ml/auth/callback?code=valid-code-c1&state={state_c1}",
                token=None,
                company=None,
            )
            expected_c1 = {"status": "success", "message": "Tokens salvos com sucesso!", "ml_user_id": "1001001"}
            check(
                py_ok_1[0] == 200 and rs_ok_1[0] == 200 and py_ok_1[2] == expected_c1 and rs_ok_1[2] == expected_c1,
                "callback browser redirect (no Bearer) exchanges code and matches Python response (company 1)",
                f"Python={py_ok_1} Rust={rs_ok_1}",
            )
            check(
                len(ml_requests) == 2 and ml_requests[0] == ml_requests[1],
                "mock ML /oauth/token received identical form parameters from Python and Rust",
                f"requests={ml_requests}",
            )

            # Upsert / refresh token for same company 1 (with Bearer header matching state)
            py_ok_1b = http_get(
                py_base,
                "/api/v1/ml/auth/callback?code=valid-code-c1-refresh&company_id=1",
                token=tokens["clerk-manager"],
                company=COMPANY_ONE,
            )
            rs_ok_1b = http_get(
                rs_base,
                f"/api/v1/ml/auth/callback?code=valid-code-c1-refresh&state={state_c1}",
                token=tokens["clerk-manager"],
                company=COMPANY_ONE,
            )
            check(
                py_ok_1b[0] == 200 and rs_ok_1b[0] == 200 and py_ok_1b[2] == expected_c1 and rs_ok_1b[2] == expected_c1,
                "callback upsert updates existing company_id=1 record",
                f"Python={py_ok_1b} Rust={rs_ok_1b}",
            )

            # Company 2 tenant isolation (string user_id from ML)
            py_ok_2 = http_get(
                py_base,
                "/api/v1/ml/auth/callback?code=valid-code-c2&company_id=2",
                token=tokens["clerk-other"],
                company=COMPANY_TWO,
            )
            rs_ok_2 = http_get(
                rs_base,
                f"/api/v1/ml/auth/callback?code=valid-code-c2&state={state_c2}",
                token=None,
                company=None,
            )
            expected_c2 = {"status": "success", "message": "Tokens salvos com sucesso!", "ml_user_id": "2002002"}
            check(
                py_ok_2[0] == 200 and rs_ok_2[0] == 200 and py_ok_2[2] == expected_c2 and rs_ok_2[2] == expected_c2,
                "callback tenant isolation for company_id=2 with string ML user_id",
                f"Python={py_ok_2} Rust={rs_ok_2}",
            )

            # Verify DB persistence parity
            db_query = (
                "SELECT company_id||'|'||ml_user_id||'|'||access_token||'|'||refresh_token||'|'||"
                "(EXTRACT(EPOCH FROM (expires_at - updated_at)) BETWEEN 21590 AND 21610) "
                "FROM mercado_livre_auth ORDER BY company_id"
            )
            py_rows = psql(urls[0], db_query).splitlines()
            rs_rows = psql(urls[1], db_query).splitlines()
            expected_rows = [
                "1|1001001|APP_USR-access-c1-v2-secret-token|TG-refresh-c1-v2-secret-token|true",
                "2|2002002|APP_USR-access-c2-secret-token|TG-refresh-c2-secret-token|true",
            ]
            check(
                py_rows == expected_rows and rs_rows == expected_rows,
                "DB mercado_livre_auth rows match identically (Python vs Rust)",
                f"py={py_rows} rs={rs_rows}",
            )

            # Superuser callback on company 2
            rs_ok_super = http_get(
                rs_base,
                f"/api/v1/ml/auth/callback?code=valid-code-super&state={state_super}",
                token=None,
                company=None,
            )
            check(
                rs_ok_super[0] == 200 and rs_ok_super[2] == {"status": "success", "message": "Tokens salvos com sucesso!", "ml_user_id": "3003003"},
                "callback superuser succeeds on company 2",
                f"got {rs_ok_super}",
            )

            # Verify transactional audit_events & zero secret leaks in DB + logs
            audit_rows = psql(
                urls[1],
                "SELECT company_id||'|'||actor_id||'|'||action||'|'||entity_type||'|'||outcome "
                "FROM audit_events WHERE action='integration.mercadolivre_connected' ORDER BY id",
            ).splitlines()
            check(
                audit_rows == [
                    "1|user-manager|integration.mercadolivre_connected|mercado_livre_auth|success",
                    "1|user-manager|integration.mercadolivre_connected|mercado_livre_auth|success",
                    "2|user-other|integration.mercadolivre_connected|mercado_livre_auth|success",
                    "2|user-super|integration.mercadolivre_connected|mercado_livre_auth|success",
                ],
                "audit_events recorded transactionally for all successful connections",
                f"audit_rows={audit_rows}",
            )

            audit_dump = psql(
                urls[1],
                "SELECT coalesce(changes_json,'')||' '||coalesce(metadata_json,'')||' '||coalesce(entity_label_snapshot,'')||' '||coalesce(reason,'') FROM audit_events",
            )
            rs_log_text = rs_log_path.read_text(encoding="utf-8", errors="replace")
            secrets_to_never_leak = (
                "APP_USR-access",
                "TG-refresh",
                ML_CLIENT_SECRET,
                "valid-code-c1",
                "valid-code-c2",
                "valid-code-super",
                state_c1,
                state_c2,
                TEST_SECRET,
            )
            leaked_audit = [s for s in secrets_to_never_leak if s in audit_dump]
            leaked_logs = [s for s in secrets_to_never_leak if s in rs_log_text]
            check(
                not leaked_audit and not leaked_logs,
                "zero secret/code/state leakage in audit_events or Rust logs",
                f"audit={leaked_audit} logs={leaked_logs}",
            )

            print(f"ML Auth HTTP parity failures: {failures}")
            return int(bool(failures))
    finally:
        for proc in reversed(procs):
            if proc.poll() is None:
                proc.terminate()
                try:
                    proc.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    proc.kill()
        ml_server.shutdown()
        ml_server.server_close()
        jwks_server.shutdown()
        jwks_server.server_close()
        if pg_started:
            subprocess.run(
                [str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "stop", "-m", "fast"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                check=False,
            )
        shutil.rmtree(scratch, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
