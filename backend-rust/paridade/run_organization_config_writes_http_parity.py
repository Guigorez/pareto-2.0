"""Compare Python/Rust configuration writes against isolated PostgreSQL 18 databases."""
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
FIXTURE = Path(__file__).with_name("fixtures") / "organization_config_writes.psql"
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
PG_BIN = Path(r"C:\Program Files\PostgreSQL\18\bin")
KID = "pareto-config-write-parity"


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def request(base, token, company, path, method="GET", payload=None, request_id=None):
    headers = {"Authorization": f"Bearer {token}", "x-company-slug": company}
    if request_id:
        headers["x-request-id"] = request_id
    data = None if payload is None else json.dumps(payload).encode()
    if data is not None:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(base + path, data=data, method=method, headers=headers)
    try:
        response = urllib.request.urlopen(req, timeout=10)
    except urllib.error.HTTPError as exc:
        body = exc.read()
        try:
            return exc.code, json.loads(body or b"{}")
        except json.JSONDecodeError:
            return exc.code, body.decode("utf-8", errors="replace")
    with response:
        body = response.read()
        return response.status, json.loads(body) if body else None


def wait_ready(url, process, label):
    deadline = time.monotonic() + 300
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError(f"{label} encerrou na inicialização, código={process.returncode}")
        try:
            urllib.request.urlopen(url, timeout=2).close()
            return
        except OSError:
            time.sleep(0.25)
    raise RuntimeError(f"{label} não ficou pronto")


def assert_pair(bases, tokens, identity, company, path, method="GET", payload=None, request_id=None):
    results = [request(base, tokens[identity], company, path, method, payload, request_id) for base in bases]
    if results[0][0] != results[1][0]:
        raise AssertionError((identity, company, method, path, results))
    return results


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="Usa um executável Rust já compilado")
    args = parser.parse_args()
    rust_bin = (args.rust_bin or RUST_PROJECT / "target/debug/pareto-sales-api.exe").resolve()
    if args.rust_bin and not rust_bin.is_file():
        parser.error(f"Executável Rust não encontrado: {rust_bin}")
    if not args.rust_bin:
        subprocess.run(["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"], cwd=RUST_PROJECT, check=True)
    for exe in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe"):
        if not (PG_BIN / exe).is_file():
            raise SystemExit(f"PostgreSQL 18 não encontrado: {PG_BIN / exe}")
    if not PYTHON.is_file():
        raise SystemExit(f"Python do backend não encontrado: {PYTHON}")

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    numbers = key.public_key().public_numbers()
    jwks = json.dumps({"keys": [{"kty": "RSA", "use": "sig", "alg": "RS256", "kid": KID,
        "n": b64(numbers.n.to_bytes((numbers.n.bit_length() + 7) // 8, "big")),
        "e": b64(numbers.e.to_bytes((numbers.e.bit_length() + 7) // 8, "big"))}]}).encode()
    jwks_port, pg_port = free_port(), free_port()
    issuer = f"http://127.0.0.1:{jwks_port}"

    class JWKS(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(jwks)))
            self.end_headers()
            self.wfile.write(jwks)

        def log_message(self, *_args):
            pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), JWKS)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
    temp = Path(tempfile.mkdtemp(prefix="pareto-config-write-parity-"))
    processes = []
    pg_started = False
    try:
        subprocess.run([str(PG_BIN / "initdb.exe"), "-D", str(temp / "data"), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(temp / "data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(temp / "postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        db_urls = []
        for db in ("config_python", "config_rust"):
            subprocess.run([str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", db], check=True)
            url = f"postgresql://postgres@127.0.0.1:{pg_port}/{db}"
            subprocess.run([str(PG_BIN / "psql.exe"), url, "-X", "-P", "pager=off", "-v", "ON_ERROR_STOP=1", "-f", str(FIXTURE)], check=True, stdout=subprocess.DEVNULL)
            db_urls.append(url)

        now = datetime.now(timezone.utc)
        subjects = ("admin-sub", "config-team-sub", "config-denied-sub", "config-legacy-admin-sub")
        tokens = {subject: jwt.encode({"sub": subject, "iss": issuer, "iat": now,
            "exp": now + timedelta(minutes=30)}, key, algorithm="RS256", headers={"kid": KID}) for subject in subjects}
        ports = (free_port(), free_port())
        for runtime, db_url, http_port in zip(("python", "rust"), db_urls, ports):
            env = os.environ.copy() | {"DATABASE_URL": db_url, "CLERK_ISSUER": issuer,
                "CLERK_JWKS_URL": f"{issuer}/.well-known/jwks.json", "ENV": "test",
                "SECRET_KEY": "local-config-parity-only", "BIND_ADDR": f"127.0.0.1:{http_port}"}
            if runtime == "python":
                env["PYTHONPATH"] = str(ROOT / "backend")
                cmd = [str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(http_port), "--lifespan", "off"]
                cwd = ROOT / "backend"
            else:
                cmd, cwd = [str(rust_bin)], RUST_PROJECT
            with (temp / f"{runtime}.log").open("w", encoding="utf-8") as log:
                process = subprocess.Popen(cmd, cwd=cwd, env=env, stdout=log, stderr=subprocess.STDOUT)
            processes.append(process)
            wait_ready(f"http://127.0.0.1:{http_port}/health", process, runtime)

        bases = [f"http://127.0.0.1:{value}" for value in ports]
        config_path = "/api/v1/config/"
        assert assert_pair(bases, tokens, "admin-sub", "org-directory", config_path, "GET")[0][0] == 200
        assert assert_pair(bases, tokens, "config-denied-sub", "org-directory", config_path, "POST",
            {"key": "denied", "value": "no"})[0][0] == 403
        assert assert_pair(bases, tokens, "config-legacy-admin-sub", "org-directory", config_path, "POST",
            {"key": "legacy_admin_denied", "value": "no"})[0][0] == 403
        assert assert_pair(bases, tokens, "config-team-sub", "org-directory", config_path, "POST",
            {"key": "team_setting", "value": "team-value"}, "config-team-audit")[0][0] == 200

        # Client company_id is ignored, and values/descriptions never enter audit.
        credential = "local-only-test-secret-value"
        single = assert_pair(bases, tokens, "admin-sub", "org-directory", config_path, "POST",
            {"id": 50, "key": "service_credential", "value": credential, "description": "credential description", "company_id": 2},
            "config-single-audit")
        assert single[0][0] == 200, single
        fetched = assert_pair(bases, tokens, "admin-sub", "org-directory", config_path, "GET")[0][1]
        credential_row = next(item for item in fetched if item["key"] == "service_credential")
        assert credential_row["id"] == 50 and credential_row["company_id"] == 1 and credential_row["value"] == credential, credential_row

        batch_payload = [
            {"key": "existing_setting", "value": "after_batch"},
            {"key": "new_setting", "value": "first", "description": "new note"},
            {"key": "new_setting", "value": "second"},
        ]
        result = assert_pair(bases, tokens, "config-team-sub", "org-directory", "/api/v1/config/batch", "POST", batch_payload, "config-batch-audit")
        assert result[0][0] == 200, result
        rows = assert_pair(bases, tokens, "admin-sub", "org-directory", config_path, "GET")[0][1]
        rows_by_key = {item["key"]: item for item in rows}
        assert rows_by_key["existing_setting"]["value"] == "after_batch"
        assert rows_by_key["existing_setting"]["description"] == "Original description"
        assert rows_by_key["new_setting"]["value"] == "second"
        assert rows_by_key["new_setting"]["description"] == "new note"

        # An audit failure must roll the whole batch back in both runtimes.
        failed = assert_pair(bases, tokens, "admin-sub", "org-directory", "/api/v1/config/batch", "POST",
            [{"key": "existing_setting", "value": "rolled-back"}, {"key": "rollback_new", "value": "must-not-exist"}],
            "force-audit-failure")
        assert failed[0][0] == 500, failed
        rows = assert_pair(bases, tokens, "admin-sub", "org-directory", config_path, "GET")[0][1]
        rows_by_key = {item["key"]: item for item in rows}
        assert rows_by_key["existing_setting"]["value"] == "after_batch" and "rollback_new" not in rows_by_key

        invalid_statuses = [
            request(base, tokens["admin-sub"], "org-directory", config_path, "POST",
                    {"key": "existing_setting", "value": None})[0]
            for base in bases
        ]
        assert invalid_statuses == [500, 422], invalid_statuses
        print("Diferença registrada: value=null retorna HTTP 500 no Python e 422 no Rust")

        assert assert_pair(bases, tokens, "admin-sub", "org-directory-other", config_path, "POST",
            {"key": "existing_setting", "value": "tenant-two-updated"}, "config-tenant-two-audit")[0][0] == 200
        company_one = assert_pair(bases, tokens, "admin-sub", "org-directory", config_path, "GET")[0][1]
        company_two = assert_pair(bases, tokens, "admin-sub", "org-directory-other", config_path, "GET")[0][1]
        assert next(item for item in company_one if item["key"] == "existing_setting")["value"] == "after_batch"
        assert next(item for item in company_two if item["key"] == "existing_setting")["value"] == "tenant-two-updated"

        audit_snapshots = []
        for url in db_urls:
            psql = [str(PG_BIN / "psql.exe"), url, "-X", "-P", "pager=off", "-At", "-F", "|", "-c"]
            secrets = subprocess.check_output(psql + [
                "SELECT count(*) FROM audit_events WHERE entity_type IN ('app_config','app_config_batch') AND (COALESCE(changes_json,'') LIKE '%local-only-test-secret-value%' OR COALESCE(changes_json,'') LIKE '%credential description%' OR COALESCE(metadata_json,'') LIKE '%local-only-test-secret-value%')"], text=True).strip()
            assert secrets == "0", secrets
            audit = json.loads(subprocess.check_output(psql + [
                "SELECT COALESCE(json_agg(json_build_object('company_id',company_id,'actor_type',actor_type,'actor_id',actor_id,'action',action,'entity_type',entity_type,'entity_id',entity_id,'entity_label_snapshot',entity_label_snapshot,'outcome',outcome,'changes',changes_json::jsonb,'metadata',metadata_json::jsonb,'request_id',request_id) ORDER BY id),'[]'::json) FROM audit_events WHERE entity_type IN ('app_config','app_config_batch')"], text=True))
            persisted = subprocess.check_output(psql + [
                "SELECT company_id||'|'||key||'|'||value||'|'||coalesce(description,'<null>') FROM app_config ORDER BY company_id,key"], text=True).splitlines()
            assert not any(line.split("|", 2)[1] == "rollback_new" for line in persisted)
            audit_snapshots.append((audit, persisted))
        if audit_snapshots[0] != audit_snapshots[1]:
            print("Auditoria Python:", json.dumps(audit_snapshots[0][0], ensure_ascii=False, sort_keys=True))
            print("Auditoria Rust:", json.dumps(audit_snapshots[1][0], ensure_ascii=False, sort_keys=True))
            raise AssertionError("dados/auditoria divergentes entre as bases")
        batch_event = next(event for event in audit_snapshots[0][0] if event["action"] == "configuration.batch_updated")
        assert batch_event["changes"]["count"] == 3
        assert batch_event["changes"]["items"][0]["changed_fields"] == ["value"]
        assert batch_event["changes"]["items"][1]["created"] is True
        assert batch_event["changes"]["items"][2]["created"] is False
        assert all(event["request_id"] for event in audit_snapshots[0][0])
        print("OK HTTP parity: superuser, grant team-scoped explícito, usuário comum e admin legado negados, update, batch e leitura imediata")
        print("OK isolamento de empresa, company_id do cliente ignorado, segredo omitido da auditoria e rollback quando auditoria falha")
        print("OK dados persistidos e auditoria idênticos nas duas bases PostgreSQL 18 descartáveis")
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
            subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(temp / "data"), "-m", "immediate", "stop"], stdout=subprocess.DEVNULL)
        shutil.rmtree(temp, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
