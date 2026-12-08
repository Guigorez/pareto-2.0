"""HTTP parity for company-scoped organization team and role assignments."""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import tempfile
import threading
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

import run_organization_directory_http_parity as harness

ROOT = Path(__file__).resolve().parents[2]
FIXTURE = Path(__file__).with_name("fixtures") / "organization_team_assignments.psql"


def raw_request(base, path, company, token=None, method="GET", payload=None):
    headers = {"x-company-slug": company}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = None if payload is None else json.dumps(payload).encode()
    if data is not None:
        headers["Content-Type"] = "application/json"
    req = Request(base + path, method=method, data=data, headers=headers)
    try:
        response = urlopen(req, timeout=8)
    except HTTPError as error:
        body = error.read()
        return error.code, json.loads(body) if body else None
    with response:
        body = response.read()
        return response.status, json.loads(body) if body else None


def verify(bases, tokens, pg_urls):
    target_user = "coverage-target"
    team_path = f"/api/v1/organization/users/{target_user}/teams"
    role_path = f"/api/v1/organization/users/{target_user}/roles"
    for label, base in zip(("Python", "Rust"), bases):
        def call(path, method="GET", payload=None, company="org-directory", identity="admin"):
            return raw_request(base, path, company, tokens.get(identity), method, payload)

        assert call(team_path, identity="common")[0] == 403
        assert call(team_path, "POST", {"team_id": 11}, identity="common")[0] == 403
        assert call(role_path, "POST", {"role_id": 1}, identity="common")[0] == 403
        assert call(team_path, identity=None)[0] == 401
        assert call(team_path, company="org-directory-other")[0] == 404
        assert call(team_path, "POST", {"team_id": 12})[0] == 404
        status, rows = call(team_path)
        assert status == 200 and rows == [], (label, status, rows)

        payload = {"team_id": 11, "membership_role": "  lead  ", "authority_level": "management", "reason": "fixture"}
        status, assigned = call(team_path, "POST", payload)
        assert status == 201 and assigned["membership_role"] == "lead" and assigned["authority_level"] == "management", (label, status, assigned)
        membership_id = assigned["id"]
        assert call(team_path)[1][0]["id"] == membership_id
        assert call(team_path + "/11", "DELETE")[0] == 204
        assert call(team_path + "/11", "DELETE")[0] == 404
        assert call(team_path)[1] == []
        status, restored = call(team_path, "POST", {"team_id": 11})
        assert status == 201 and restored["id"] == membership_id and restored["is_active"]
        assert call(team_path)[1][0]["membership_role"] == "member"

        role_payload = {"role_id": 1, "reason": "fixture role"}
        status, assignment = call(role_path, "POST", role_payload)
        assert status == 201 and assignment["user_id"] == target_user and assignment["role_id"] == 1, (label, status, assignment)
        assert call(role_path, "POST", {"role_id": 3})[0] == 404
        print(f"OK {label}: team list/assign/remove/repeat/reactivate, role assignment, auth and tenant checks")

    for company, expected_id, name, description, members in (
        ("org-directory", 11, "Alpha team", "Equipe da primeira empresa", 1),
        ("org-directory-other", 12, "Other company team", None, 0),
    ):
        alias = raw_request(bases[1], "/api/v1/teams", company, tokens["admin"])
        canonical = raw_request(bases[1], "/api/v1/teams/", company, tokens["admin"])
        assert alias == canonical == (200, [{
            "id": expected_id, "name": name, "description": description, "member_count": members,
        }]), (company, alias, canonical)
    assert raw_request(bases[1], "/api/v1/teams", "org-directory")[0] == 401
    assert raw_request(bases[1], "/api/v1/teams", "org-directory", tokens["common"])[0] == 403
    print("OK Rust GET /teams matches /teams/ for both companies and enforces access")

    for label, pg_url in zip(("Python", "Rust"), pg_urls):
        counts = subprocess.check_output([
            str(harness.PG_BIN / "psql.exe"), pg_url, "-At", "-c",
            "SELECT event_type,count(*) FROM organization_audit_events WHERE event_type IN ('organization_team_membership_assigned','organization_team_membership_removed','access_role_assigned') GROUP BY event_type ORDER BY event_type",
        ], text=True).splitlines()
        expected = ["access_role_assigned|1", "organization_team_membership_assigned|2", "organization_team_membership_removed|1"]
        assert counts == expected, (label, counts, expected)
        state = subprocess.check_output([
            str(harness.PG_BIN / "psql.exe"), pg_url, "-At", "-c",
            "SELECT (SELECT count(*) FROM team_members WHERE team_id=11 AND user_id='coverage-target') || '|' || (SELECT count(*) FROM organization_team_memberships WHERE company_id=1 AND team_id=11 AND user_id='coverage-target' AND is_active)",
        ], text=True).strip()
        assert state == "1|1", (label, state)
    print("OK persisted audit counts and synchronized legacy/new team membership projections")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="Use an already built Rust API executable")
    args = parser.parse_args()
    rust_bin = (args.rust_bin or ROOT / "backend-rust/target/debug/pareto-sales-api.exe").resolve()
    if args.rust_bin and not rust_bin.is_file():
        parser.error(f"Rust executable not found: {rust_bin}")
    if not args.rust_bin:
        subprocess.run(["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"], cwd=ROOT / "backend-rust", check=True)
    for name in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe"):
        if not (harness.PG_BIN / name).is_file():
            raise SystemExit(f"PostgreSQL not found: {harness.PG_BIN / name}")
    if not harness.PYTHON.is_file():
        raise SystemExit(f"Python do backend não encontrado: {harness.PYTHON}")

    pg_port, jwks_port, py_port, rs_port = (harness.free_port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    kid = "pareto-team-assignment-parity"
    harness.KID = kid
    harness.ISSUER = issuer
    harness.JWKS_URL = f"{issuer}/.well-known/jwks.json"
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    jwks = json.dumps(harness.jwks_for(key)).encode()

    class JwksHandler(BaseHTTPRequestHandler):
        def do_GET(self):
            if self.path != "/.well-known/jwks.json":
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(jwks)))
            self.end_headers()
            self.wfile.write(jwks)
        def log_message(self, *_args): pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), JwksHandler)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
    pg_data = Path(tempfile.mkdtemp(prefix="pareto-team-assignment-parity-"))
    processes = []
    pg_started = False
    try:
        subprocess.run([str(harness.PG_BIN / "initdb.exe"), "-D", str(pg_data / "data"), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(harness.PG_BIN / "pg_ctl.exe"), "-D", str(pg_data / "data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(pg_data / "postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        dbs = ("team_assignment_python", "team_assignment_rust")
        pg_urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{db}" for db in dbs)
        for db, url in zip(dbs, pg_urls):
            subprocess.run([str(harness.PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", db], check=True)
            subprocess.run([str(harness.PG_BIN / "psql.exe"), url, "-v", "ON_ERROR_STOP=1", "-f", str(FIXTURE)], check=True, stdout=subprocess.DEVNULL)
        now = datetime.now(timezone.utc)
        tokens = {name: jwt.encode({"sub": f"{name}-sub", "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)}, key, algorithm="RS256", headers={"kid": kid}) for name in ("admin", "common")}
        common = os.environ.copy() | {"CLERK_ISSUER": issuer, "CLERK_JWKS_URL": f"{issuer}/.well-known/jwks.json", "ENV": "test", "SECRET_KEY": "local-only-team-parity"}
        py_env = common | {"DATABASE_URL": pg_urls[0], "BIND_ADDR": f"127.0.0.1:{py_port}", "PYTHONPATH": str(ROOT / "backend")}
        rs_env = common | {"DATABASE_URL": pg_urls[1], "BIND_ADDR": f"127.0.0.1:{rs_port}"}
        processes.append(subprocess.Popen([str(harness.PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off"], cwd=ROOT / "backend", env=py_env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
        log = (pg_data / "rust.log").open("w", encoding="utf-8")
        processes.append(subprocess.Popen([str(rust_bin)], cwd=ROOT / "backend-rust", env=rs_env, stdout=log, stderr=subprocess.STDOUT))
        harness.wait_ready(f"http://127.0.0.1:{py_port}/health", processes[0], "Python")
        harness.wait_ready(f"http://127.0.0.1:{rs_port}/health", processes[1], "Rust")
        verify((f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rs_port}"), tokens, pg_urls)
        print("PASS organization team assignment HTTP parity")
    finally:
        for process in reversed(processes):
            process.terminate()
            try: process.wait(timeout=10)
            except subprocess.TimeoutExpired: process.kill()
        if pg_started:
            subprocess.run([str(harness.PG_BIN / "pg_ctl.exe"), "-D", str(pg_data / "data"), "-m", "fast", "stop"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        jwks_server.shutdown()
        shutil.rmtree(pg_data, ignore_errors=True)


if __name__ == "__main__":
    main()
