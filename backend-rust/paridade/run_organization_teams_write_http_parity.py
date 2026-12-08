"""HTTP comparison for legacy team writes with isolated local PostgreSQL 18."""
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
from urllib.request import urlopen
from pathlib import Path

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

import run_organization_directory_http_parity as harness

ROOT = Path(__file__).resolve().parents[2]
FIXTURE = Path(__file__).with_name("fixtures") / "organization_teams_write.psql"


def verify(bases, tokens, urls):
    def request(base, path, company="org-directory", identity="admin", method="GET", payload=None):
        return harness.request(base, path, tokens.get(identity), company, method, payload)

    for label, base in zip(("Python", "Rust"), bases):
        def call(path, method="POST", payload=None, company="org-directory", identity="admin"):
            return request(base, path, company, identity, method, payload)

        denied_payload = {"name": "Denied fixture team", "description": "sem permissÃ£o"}
        denied = call("/api/v1/teams/", payload=denied_payload, identity="common")
        unauthenticated = call("/api/v1/teams/", payload=denied_payload, identity=None)
        assert denied[0] == 403, (label, denied)
        assert unauthenticated[0] == 401, (label, unauthenticated)
        alias = call("/api/v1/teams", payload={"name":"Other company team"})
        assert alias[0] == (307 if label == "Python" else 409), (label, alias)
        assert call("/api/v1/teams/", payload={"name":"Fixture team","description":"Criada"})[0] == 200
        created = call("/api/v1/teams/", payload={"name":"Fixture team","description":"Criada"})
        assert created[0] == 200 and created[1]["member_count"] == 0, (label, created)
        alias_existing = call("/api/v1/teams", payload={"name":"Fixture team","description":"Criada"})
        assert alias_existing[0] == (307 if label == "Python" else 200), (label, alias_existing)
        repeated = call("/api/v1/teams/", payload={"name":"Fixture team","description":"Outra descrição"})
        assert repeated[0] == 200 and repeated[1]["id"] == created[1]["id"]
        team_id = created[1]["id"]
        deleted = call(f"/api/v1/teams/{team_id}", "DELETE")
        expected_delete = 500 if label == "Python" else 200
        assert deleted[0] == expected_delete, (label, deleted)
        repeated_delete = call(f"/api/v1/teams/{team_id}", "DELETE")
        assert repeated_delete[0] == (500 if label == "Python" else 404), (label, repeated_delete)
        assert call("/api/v1/teams/99999", "DELETE")[0] == 404
        print(f"OK {label}: auth, create and idempotent repeat; delete status {deleted[0]} (expected scope difference)")

    # Name collision is a known scope difference: the old Python handler
    # attached the other tenant's global team; Rust refuses that grant.
    py_collision = request(bases[0], "/api/v1/teams/", method="POST", payload={"name":"Other company team"})
    rs_collision = request(bases[1], "/api/v1/teams/", method="POST", payload={"name":"Other company team"})
    assert py_collision[0] == 200 and rs_collision[0] == 409, (py_collision, rs_collision)
    print("OK cross-tenant name collision: Python legacy auto-link observed; Rust denies with 409")

    # Removing one company link must preserve the other tenant's team,
    # members and company-scoped membership projection in Rust.
    removed = request(bases[1], "/api/v1/teams/13", method="DELETE")
    assert removed[0] == 200
    secondary = request(bases[1], "/api/v1/teams", company="org-directory-other")
    assert secondary[0] == 200 and any(t["id"] == 13 for t in secondary[1]), secondary

    for label, url in zip(("Python", "Rust"), urls):
        audits = subprocess.check_output([str(harness.PG_BIN / "psql.exe"), url, "-At", "-c",
            "SELECT action,count(*) FROM audit_events WHERE action IN ('team.created','team.company_mapping_repaired','team.deleted') GROUP BY action ORDER BY action"], text=True).splitlines()
        effects = subprocess.check_output([str(harness.PG_BIN / "psql.exe"), url, "-At", "-c",
            "SELECT (SELECT count(*) FROM teams WHERE name='Fixture team') || '|' || (SELECT count(*) FROM team_companies WHERE team_id=12 AND company_id=1)"], text=True).strip()
        if label == "Rust":
            assert audits == ["team.created|1", "team.deleted|2"], audits
            assert effects == "0|0", effects
            state = subprocess.check_output([str(harness.PG_BIN / "psql.exe"), url, "-At", "-c",
                "SELECT (SELECT count(*) FROM teams WHERE id=13) || '|' || (SELECT count(*) FROM team_companies WHERE team_id=13) || '|' || (SELECT count(*) FROM team_members WHERE team_id=13) || '|' || (SELECT count(*) FROM organization_team_memberships WHERE team_id=13)"], text=True).strip()
            assert state == "1|1|1|1", state
        else:
            assert audits == ["team.company_mapping_repaired|1", "team.created|1"], audits
            assert effects == "1|1", effects
        print(f"OK {label}: persisted audit events {audits}")
    print("OK Rust shared-team removal preserves remaining tenant link and membership data")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="Use an already built Rust API executable")
    args = parser.parse_args()
    rust_bin = (args.rust_bin or ROOT / "backend-rust/target/debug/pareto-sales-api.exe").resolve()
    if args.rust_bin and not rust_bin.is_file():
        parser.error(f"Rust executable not found: {rust_bin}")
    if not args.rust_bin:
        subprocess.run(["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"], cwd=ROOT / "backend-rust", check=True)
    for exe in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe"):
        if not (harness.PG_BIN / exe).is_file():
            raise SystemExit(f"PostgreSQL 18 nÃ£o encontrado: {harness.PG_BIN / exe}")
    if not harness.PYTHON.is_file():
        raise SystemExit(f"Python do backend nÃ£o encontrado: {harness.PYTHON}")

    pg_port, jwks_port, py_port, rs_port = (harness.free_port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    kid = "pareto-team-write-parity"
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
    pg_data = Path(tempfile.mkdtemp(prefix="pareto-team-write-parity-"))
    processes = []
    pg_started = False
    try:
        subprocess.run([str(harness.PG_BIN / "initdb.exe"), "-D", str(pg_data / "data"), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(harness.PG_BIN / "pg_ctl.exe"), "-D", str(pg_data / "data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(pg_data / "postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        dbs = ("team_write_python", "team_write_rust")
        urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{db}" for db in dbs)
        for db, url in zip(dbs, urls):
            subprocess.run([str(harness.PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", db], check=True)
            subprocess.run([str(harness.PG_BIN / "psql.exe"), url, "-v", "ON_ERROR_STOP=1", "-f", str(FIXTURE)], check=True, stdout=subprocess.DEVNULL)
        now = datetime.now(timezone.utc)
        tokens = {name: jwt.encode({"sub": f"{name}-sub", "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)}, key, algorithm="RS256", headers={"kid": kid}) for name in ("admin", "common")}
        common = os.environ.copy() | {"CLERK_ISSUER": issuer, "CLERK_JWKS_URL": f"{issuer}/.well-known/jwks.json", "ENV": "test", "SECRET_KEY": "local-only-team-write"}
        py_env = common | {"DATABASE_URL": urls[0], "BIND_ADDR": f"127.0.0.1:{py_port}", "PYTHONPATH": str(ROOT / "backend")}
        rs_env = common | {"DATABASE_URL": urls[1], "BIND_ADDR": f"127.0.0.1:{rs_port}"}
        processes.append(subprocess.Popen([str(harness.PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off"], cwd=ROOT / "backend", env=py_env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
        rust_log = (pg_data / "rust.log").open("w", encoding="utf-8")
        processes.append(subprocess.Popen([str(rust_bin)], cwd=ROOT / "backend-rust", env=rs_env, stdout=rust_log, stderr=subprocess.STDOUT))
        harness.wait_ready(f"http://127.0.0.1:{py_port}/health", processes[0], "Python")
        harness.wait_ready(f"http://127.0.0.1:{rs_port}/health", processes[1], "Rust")
        verify((f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rs_port}"), tokens, urls)
        print("PASS organization teams write HTTP comparison")
        rust_log.close()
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
