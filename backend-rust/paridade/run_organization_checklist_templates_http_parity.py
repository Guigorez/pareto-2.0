"""Compare Python and Rust checklist-template HTTP behavior on isolated PostgreSQL 18 databases."""
from __future__ import annotations

import argparse
import base64
import json
import os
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
PG_BIN = Path(r"C:\Program Files\PostgreSQL\18\bin")
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
FIXTURE = Path(__file__).with_name("fixtures") / "organization_checklist_templates.psql"
KID = "pareto-checklist-template-parity"


def port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def request(base, token, tenant, path, method="GET", payload=None):
    headers = {"Authorization": f"Bearer {token}", "x-company-slug": tenant}
    data = None if payload is None else json.dumps(payload).encode()
    if data is not None:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(base + path, data=data, method=method, headers=headers)
    try:
        response = urllib.request.urlopen(req, timeout=10)
    except urllib.error.HTTPError as exc:
        return exc.code, json.loads(exc.read() or b"{}")
    with response:
        body = response.read()
        return response.status, json.loads(body) if body else None


def wait_ready(url, process, label):
    deadline = time.monotonic() + 300
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError(f"{label} encerrou, código={process.returncode}")
        try:
            urllib.request.urlopen(url, timeout=2).close()
            return
        except OSError:
            time.sleep(0.25)
    raise RuntimeError(f"{label} não ficou pronto")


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
    public = key.public_key().public_numbers()
    jwks = json.dumps({"keys": [{"kty": "RSA", "use": "sig", "alg": "RS256", "kid": KID,
        "n": b64(public.n.to_bytes((public.n.bit_length()+7)//8, "big")),
        "e": b64(public.e.to_bytes((public.e.bit_length()+7)//8, "big"))}]}).encode()
    jwks_port, pg_port = port(), port()
    issuer = f"http://127.0.0.1:{jwks_port}"

    class JWKS(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200); self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(jwks))); self.end_headers(); self.wfile.write(jwks)
        def log_message(self, *_args): pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), JWKS)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
    temp = Path(tempfile.mkdtemp(prefix="pareto-checklist-parity-"))
    processes = []
    pg_started = False
    try:
        subprocess.run([str(PG_BIN/"initdb.exe"), "-D", str(temp/"data"), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN/"pg_ctl.exe"), "-D", str(temp/"data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(temp/"postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        db_urls = []
        for db in ("checklist_python", "checklist_rust"):
            subprocess.run([str(PG_BIN/"createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", db], check=True)
            url = f"postgresql://postgres@127.0.0.1:{pg_port}/{db}"
            subprocess.run([str(PG_BIN/"psql.exe"), url, "-v", "ON_ERROR_STOP=1", "-f", str(FIXTURE)], check=True, stdout=subprocess.DEVNULL)
            db_urls.append(url)

        now = datetime.now(timezone.utc)
        tokens = {who: jwt.encode({"sub": f"{who}-sub", "iss": issuer, "iat": now,
            "exp": now + timedelta(minutes=30)}, key, algorithm="RS256", headers={"kid": KID})
            for who in ("admin", "common")}
        ports = (port(), port())
        procs = []
        for index, (runtime, db_url, http_port) in enumerate(zip(("python", "rust"), db_urls, ports)):
            env = os.environ.copy() | {"DATABASE_URL": db_url, "CLERK_ISSUER": issuer,
                "CLERK_JWKS_URL": f"{issuer}/.well-known/jwks.json", "ENV": "test",
                "SECRET_KEY": "local-checklist-parity-only", "BIND_ADDR": f"127.0.0.1:{http_port}"}
            if runtime == "python":
                env["PYTHONPATH"] = str(ROOT/"backend")
                cmd = [str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(http_port), "--lifespan", "off"]
                cwd = ROOT/"backend"
            else:
                cmd, cwd = [str(rust_bin)], RUST_PROJECT
            log = (temp/f"{runtime}.log").open("w", encoding="utf-8")
            process = subprocess.Popen(cmd, cwd=cwd, env=env, stdout=log, stderr=subprocess.STDOUT)
            processes.append(process)
            wait_ready(f"http://127.0.0.1:{http_port}/health", process, runtime)
        bases = [f"http://127.0.0.1:{value}" for value in ports]
        path = "/api/v1/organization/responsibilities/1/checklist-template"
        other_path = "/api/v1/organization/responsibilities/3/checklist-template"
        def pair(identity, tenant, route=path, method="GET", payload=None):
            responses = [request(base, tokens[identity], tenant, route, method, payload) for base in bases]
            if responses[0][0] != responses[1][0]:
                raise AssertionError((identity, tenant, method, route, responses))
            return responses
        # Missing template and missing responsibility are scoped by tenant.
        assert pair("admin", "org-directory")[0][0] == 404
        assert pair("admin", "org-directory", route=other_path)[0][0] == 404
        assert pair("common", "org-directory")[0][0] == 403
        assert pair("common", "org-directory", method="PUT", payload={"name":"denied"})[0][0] == 403
        create_payload = {"name":"  Checklist de inspeção ", "description":"base", "items":[
            {"title":"  Conferir   lote ","position":2,"required":True},
            {"title":"Separar amostra","position":0,"required":False}]}
        created = pair("admin", "org-directory", method="PUT", payload=create_payload)
        assert created[0][0] == 200, created
        def stable(body):
            return {k:v for k,v in body.items() if k not in ("created_at","updated_at")}
        assert stable(created[0][1]) == stable(created[1][1]), created
        assert created[0][1]["version"] == 1 and created[0][1]["name"] == "Checklist de inspeção"
        assert created[0][1]["items"][0]["title"] == "Conferir lote"
        get_pair = pair("admin", "org-directory")
        assert stable(get_pair[0][1]) == stable(get_pair[1][1])
        assert [x["position"] for x in get_pair[0][1]["items"]] == [0,2]
        update_payload = {"name":"Checklist revisado", "description":None, "is_active":False,
            "expected_version":1, "items":[{"title":"Fechar etapa","position":0}]}
        updated = pair("admin", "org-directory", method="PUT", payload=update_payload)
        assert updated[0][0] == 200 and stable(updated[0][1]) == stable(updated[1][1])
        assert updated[0][1]["version"] == 2 and updated[0][1]["description"] is None
        assert pair("admin", "org-directory", method="PUT", payload=update_payload)[0][0] == 409
        assert pair("admin", "org-directory", method="PUT", payload={"name":"Bad","items":[
            {"title":"one","position":0},{"title":"two","position":0}]})[0][0] == 422
        # Tenant 2 can create its own record, while tenant 1's row remains unchanged.
        other_payload = {"name":"Tenant 2", "items":[]}
        assert pair("admin", "org-directory-other", route=other_path, method="PUT", payload=other_payload)[0][0] == 200
        assert pair("admin", "org-directory-other", route=other_path)[0][0] == 200
        assert pair("admin", "org-directory", route=other_path)[0][0] == 404
        print("OK HTTP parity: create/read/update/version conflict/validation/permissions/two tenants")

        audit_snapshots = []
        for url in db_urls:
            psql = [str(PG_BIN/"psql.exe"), url, "-At", "-F", "|", "-c"]
            rows = subprocess.check_output(psql + ["SELECT company_id,name,version,is_active FROM task_checklist_templates ORDER BY company_id"], text=True).splitlines()
            assert rows == ["1|Checklist revisado|2|f", "2|Tenant 2|1|t"], (url, rows)
            counts = subprocess.check_output(psql + ["SELECT (SELECT count(*) FROM task_checklist_template_items)||'|'||(SELECT count(*) FROM organization_audit_events WHERE resource_type='task_checklist_template')||'|'||(SELECT count(*) FROM audit_events WHERE entity_type='task_checklist_template')"], text=True).strip()
            assert counts == "1|3|3", (url, counts)
            audit = subprocess.check_output(psql + ["SELECT event_type,resource_id,after_state IS NOT NULL FROM organization_audit_events WHERE resource_type='task_checklist_template' ORDER BY id"], text=True).splitlines()
            assert len(audit) == 3 and all("|t" in item for item in audit), audit
            organization_audit = json.loads(subprocess.check_output(psql + [
                "SELECT COALESCE(json_agg(json_build_object('company_id',company_id,'actor_user_id',actor_user_id,'event_type',event_type,'resource_type',resource_type,'resource_id',resource_id,'after_state',after_state::jsonb) ORDER BY id),'[]'::json) FROM organization_audit_events WHERE resource_type='task_checklist_template'"], text=True))
            api_audit = json.loads(subprocess.check_output(psql + [
                "SELECT COALESCE(json_agg(json_build_object('company_id',company_id,'actor_type',actor_type,'actor_id',actor_id,'action',action,'entity_type',entity_type,'entity_id',entity_id,'outcome',outcome,'changes',changes_json::jsonb) ORDER BY id),'[]'::json) FROM audit_events WHERE entity_type='task_checklist_template'"], text=True))
            audit_snapshots.append((organization_audit, api_audit))
        assert audit_snapshots[0] == audit_snapshots[1], "auditoria gravada diferente entre bases"
        print("OK persisted data and both audit tables match across the two databases")
        return 0
    finally:
        for process in processes:
            process.terminate()
        for process in processes:
            try: process.wait(timeout=10)
            except subprocess.TimeoutExpired: process.kill()
        jwks_server.shutdown()
        if pg_started:
            subprocess.run([str(PG_BIN/"pg_ctl.exe"), "-D", str(temp/"data"), "-m", "immediate", "stop"], stdout=subprocess.DEVNULL)
        import shutil
        shutil.rmtree(temp, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
