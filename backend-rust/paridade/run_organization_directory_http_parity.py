"""Run isolated HTTP parity checks for organization directory reads.

Requires PostgreSQL 18 in the standard Windows install path, backend/.venv,
and a Rust toolchain. All services bind to loopback and the database is temporary.
"""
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
FIXTURE = Path(__file__).with_name("fixtures") / "organization_directory.psql"
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
PG_BIN = Path(r"C:\Program Files\PostgreSQL\18\bin")
ISSUER = ""
JWKS_URL = ""
KID = "pareto-organization-parity"
COMPANIES = {"org-directory": (2, 2, 2), "org-directory-other": (1, 1, 1)}
PATHS = (
    "/api/v1/organization/overview",
    "/api/v1/organization/functions",
    "/api/v1/organization/capabilities",
    "/api/v1/organization/roles",
    "/api/v1/organization/responsibilities",
)


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def jwks_for(key: rsa.RSAPrivateKey) -> dict:
    public = key.public_key().public_numbers()
    return {"keys": [{
        "kty": "RSA", "use": "sig", "alg": "RS256", "kid": KID,
        "n": b64url(public.n.to_bytes((public.n.bit_length() + 7) // 8, "big")),
        "e": b64url(public.e.to_bytes((public.e.bit_length() + 7) // 8, "big")),
    }]}


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def request(base: str, path: str, token: str, company: str, method="GET", payload=None):
    headers = {
        "Authorization": f"Bearer {token}", "x-company-slug": company,
    }
    raw = None if payload is None else json.dumps(payload).encode()
    if raw is not None:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(f"{base}{path}", method=method, data=raw, headers=headers)
    try:
        response = urllib.request.urlopen(req, timeout=8)
    except urllib.error.HTTPError as error:
        return error.code, json.loads(error.read() or b"{}")
    with response:
        body = response.read()
        return response.status, json.loads(body) if body else None


def wait_ready(url: str, process: subprocess.Popen, label: str):
    deadline = time.monotonic() + 300
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError(f"{label} encerrou na inicialização, código={process.returncode}")
        try:
            with urllib.request.urlopen(url, timeout=2):
                return
        except (OSError, urllib.error.URLError):
            time.sleep(0.25)
    raise RuntimeError(f"{label} não ficou pronto em 300 segundos")


def verify_directory_writes(bases, tokens, database_url):
    functions = "/api/v1/organization/functions"
    roles = "/api/v1/organization/roles"
    primary, secondary = COMPANIES
    for suffix, base in zip(("python", "rust"), bases):
        def call(path, method="GET", payload=None, company=primary, identity="admin"):
            return request(base, path, tokens[identity], company, method, payload)

        function = {"slug": f"fixture-{suffix}", "name": "   Revisão local   ", "description": "Ação testada"}
        role = {"slug": f"fixture-{suffix}", "name": "Gestão local", "default_scope": "company", "capability_ids": [1]}
        assert call(functions, "POST", function, identity="common")[0] == 403
        assert call(roles, "POST", role, identity="common")[0] == 403
        status, created = call(functions, "POST", function)
        assert status == 201 and created["company_id"] == 1 and created["name"] == "Revisão local", (suffix, status, created)
        assert call(functions, "POST", function)[0] == 409
        function_path = f"{functions}/{created['id']}"
        assert call(function_path, "PUT", {"name": "Inacessível"}, company=secondary)[0] == 404
        status, updated = call(function_path, "PUT", {"is_active": False, "description": None})
        assert status == 200 and not updated["is_active"] and updated["description"] == function["description"], (suffix, status, updated)
        status, created = call(roles, "POST", role)
        assert status == 201 and created["capability_ids"] == [1], (suffix, status, created)
        assert call(roles + "/2", "PUT", {"name": "Alterar papel do sistema"})[0] == 403
        role_path = f"{roles}/{created['id']}"
        assert call(role_path, "PUT", {"capability_ids": [2]}, company=secondary)[0] == 404
        status, updated = call(role_path, "PUT", {"capability_ids": [2]})
        assert status == 200 and updated["capability_ids"] == [2] and updated["name"] == role["name"], (suffix, status, updated)
        print(f"OK function and role writes, permissions and company boundaries: {suffix}")
    query = "SELECT event_type, count(*) FROM organization_audit_events GROUP BY 1 ORDER BY 1"
    audited = subprocess.check_output([str(PG_BIN / "psql.exe"), database_url, "-At", "-c", query], text=True).splitlines()
    assert audited == ["access_role_created|2", "access_role_updated|2", "organization_function_created|2", "organization_function_updated|2"], audited
    print("OK persisted audit events for both APIs")


def main() -> int:
    global ISSUER, JWKS_URL
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="Use an already built Rust API executable")
    args = parser.parse_args()
    rust_bin = (args.rust_bin or RUST_PROJECT / "target/debug/pareto-sales-api.exe").resolve()
    if args.rust_bin and not rust_bin.is_file():
        parser.error(f"Rust executable not found: {rust_bin}")
    if not args.rust_bin:
        subprocess.run(["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"], cwd=RUST_PROJECT, check=True)
    pg_port, jwks_port, py_port, rs_port = (free_port() for _ in range(4))
    ISSUER = f"http://127.0.0.1:{jwks_port}"
    JWKS_URL = f"{ISSUER}/.well-known/jwks.json"
    for exe in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe"):
        if not (PG_BIN / exe).is_file():
            raise SystemExit(f"PostgreSQL 18 não encontrado: {PG_BIN / exe}")
    if not PYTHON.is_file():
        raise SystemExit(f"Python do backend não encontrado: {PYTHON}")

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    jwks = json.dumps(jwks_for(key)).encode()

    class JwksHandler(BaseHTTPRequestHandler):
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

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), JwksHandler)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
    pg_data = Path(tempfile.mkdtemp(prefix="pareto-organization-parity-"))
    processes: list[subprocess.Popen] = []
    pg_started = False
    try:
        subprocess.run([str(PG_BIN / "initdb.exe"), "-D", str(pg_data / "data"),
                        "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(pg_data / "data"),
                        "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(pg_data / "postgres.log"), "start"],
                       check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        pg_url = f"postgresql://postgres@127.0.0.1:{pg_port}/pareto_organization_parity"
        subprocess.run([str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port),
                        "-U", "postgres", "pareto_organization_parity"], check=True)
        subprocess.run([str(PG_BIN / "psql.exe"), pg_url, "-v", "ON_ERROR_STOP=1", "-f", str(FIXTURE)], check=True)

        now = datetime.now(timezone.utc)
        tokens = {name: jwt.encode({"sub": f"{name}-sub", "iss": ISSUER, "iat": now,
                                    "exp": now + timedelta(minutes=30)}, key,
                                   algorithm="RS256", headers={"kid": KID})
                  for name in ("admin", "common")}
        common = os.environ.copy()
        common.update({"DATABASE_URL": pg_url, "CLERK_ISSUER": ISSUER,
                       "CLERK_JWKS_URL": JWKS_URL, "ENV": "test",
                       "SECRET_KEY": "local-organization-parity-only"})
        python_env = common | {"BIND_ADDR": f"127.0.0.1:{py_port}", "PYTHONPATH": str(ROOT / "backend")}
        rust_env = common | {"BIND_ADDR": f"127.0.0.1:{rs_port}"}
        rust_log = (pg_data / "rust-api.log").open("w", encoding="utf-8")
        processes.append(subprocess.Popen(
            [str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1",
             "--port", str(py_port), "--lifespan", "off"], cwd=ROOT / "backend", env=python_env))
        processes.append(subprocess.Popen(
            [str(rust_bin)], cwd=RUST_PROJECT,
            env=rust_env, stdout=rust_log, stderr=subprocess.STDOUT))
        wait_ready(f"http://127.0.0.1:{py_port}/health", processes[0], "Python")
        wait_ready(f"http://127.0.0.1:{rs_port}/health", processes[1], "Rust")

        failures = 0
        bases = (f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rs_port}")
        for company, expected_counts in COMPANIES.items():
            for path_index, path in enumerate(PATHS):
                py = request(bases[0], path, tokens["admin"], company)
                rs = request(bases[1], path, tokens["admin"], company)
                if py != rs or py[0] != 200:
                    print(f"FAIL parity {company} {path}: Python={py} Rust={rs}")
                    failures += 1
                    continue
                body = py[1]
                if path_index == 0:
                    keys = ("team_memberships", "function_assignments", "responsibility_assignments")
                    counts = tuple(len(body[key]) for key in keys)
                    if counts != expected_counts:
                        print(f"FAIL overview count/company scope {company}: {counts}")
                        failures += 1
                    else:
                        print(f"OK non-empty overview parity and inactive/company filters {company}: {counts}")
                else:
                    if not body:
                        print(f"FAIL expected non-empty payload {company} {path}")
                        failures += 1
                    else:
                        expected_company_ids = {1} if company == "org-directory" else {2}
                        actual_company_ids = {row["company_id"] for row in body if "company_id" in row}
                        if actual_company_ids and actual_company_ids != expected_company_ids:
                            print(f"FAIL company isolation {company} {path}: {actual_company_ids}")
                            failures += 1
                        else:
                            print(f"OK non-empty payload, order and tenant filter {company} {path}")

        for company in COMPANIES:
            for path in PATHS:
                py = request(bases[0], path, tokens["common"], company)
                rs = request(bases[1], path, tokens["common"], company)
                if py != rs or py[0] != 403:
                    print(f"FAIL common user denied {company} {path}: Python={py} Rust={rs}")
                    failures += 1
                else:
                    print(f"OK common user denied {company} {path}")

        for base in bases:
            denied = request(base, PATHS[0], tokens["admin"], "not-authorized")
            if denied[0] != 403:
                print(f"FAIL unauthorized company should be forbidden: {base} {denied}")
                failures += 1
        verify_directory_writes(bases, tokens, pg_url)
        rust_log.close()
        if failures:
            print(f"FAIL organization directory HTTP parity: {failures} assertion(s)")
            print((pg_data / "rust-api.log").read_text(encoding="utf-8", errors="replace")[-6000:])
            return 1
        print("PASS organization directory HTTP parity, authorization, and tenant isolation")
        return 0
    finally:
        for process in reversed(processes):
            process.terminate()
            try:
                process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                process.kill()
        if pg_started:
            subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(pg_data / "data"), "-m", "fast", "stop"],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        jwks_server.shutdown()
        shutil.rmtree(pg_data, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
