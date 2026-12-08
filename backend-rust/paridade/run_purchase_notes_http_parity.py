"""Run synthetic purchase-note CRUD/counts checks against a disposable PostgreSQL."""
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
PG_BIN = Path(os.environ.get("PARETO_PG_BIN", r"C:\Program Files\PostgreSQL\18\bin"))
RUST = ROOT / "backend-rust"
FIXTURES = Path(__file__).with_name("fixtures")
SUBJECT, COMPANY, KID = "active-sub", "supply-parity", "purchase-notes-fixture"


def port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def request(base: str, path: str, token: str, method="GET", payload=None, company=COMPANY):
    data = None if payload is None else json.dumps(payload).encode()
    req = urllib.request.Request(base + path, data=data, method=method, headers={
        "Authorization": f"Bearer {token}", "x-company-slug": company,
        "Content-Type": "application/json",
    })
    try:
        response = urllib.request.urlopen(req, timeout=8)
    except urllib.error.HTTPError as exc:
        return exc.code, json.loads(exc.read() or b"{}"), dict(exc.headers)
    with response:
        raw = response.read()
        return response.status, json.loads(raw) if raw else None, dict(response.headers)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="Use an already built Rust API executable")
    args = parser.parse_args()
    rust_bin = (args.rust_bin or RUST / "target" / "debug" / "pareto-sales-api.exe").resolve()
    if args.rust_bin and not rust_bin.is_file():
        parser.error(f"Rust executable not found: {rust_bin}")
    if not PG_BIN.joinpath("initdb.exe").is_file():
        raise SystemExit(f"PostgreSQL binaries missing: {PG_BIN}")
    if not args.rust_bin:
        subprocess.run(["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"], cwd=RUST, check=True)
    work = Path(tempfile.mkdtemp(prefix="pareto-purchase-notes-"))
    pg_data = work / "data"
    pg_port, api_port, jwks_port = port(), port(), port()
    pg = api = None
    jwks_server = None
    try:
        subprocess.run([str(PG_BIN / "initdb.exe"), "-D", str(pg_data), "-U", "postgres", "--auth=trust"], check=True, capture_output=True)
        pg = subprocess.Popen([str(PG_BIN / "pg_ctl.exe"), "-D", str(pg_data), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(work / "pg.log"), "start"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        deadline = time.monotonic() + 20
        while time.monotonic() < deadline:
            if subprocess.run([str(PG_BIN / "pg_isready.exe"), "-h", "127.0.0.1", "-p", str(pg_port)], capture_output=True).returncode == 0:
                break
            time.sleep(.2)
        else:
            raise RuntimeError("disposable PostgreSQL did not start")
        subprocess.run([str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", "pareto_notes"], check=True)
        db = f"postgresql://postgres@127.0.0.1:{pg_port}/pareto_notes"
        for fixture in (FIXTURES / "supply_api.psql", FIXTURES / "purchase_notes.psql"):
            subprocess.run([str(PG_BIN / "psql.exe"), db, "-v", "ON_ERROR_STOP=1", "-f", str(fixture)], check=True, capture_output=True)

        key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        pub = key.public_key().public_numbers()
        jwks = json.dumps({"keys": [{"kty": "RSA", "alg": "RS256", "use": "sig", "kid": KID,
            "n": b64(pub.n.to_bytes((pub.n.bit_length()+7)//8, "big")), "e": b64(pub.e.to_bytes((pub.e.bit_length()+7)//8, "big"))}]}).encode()
        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                self.send_response(200); self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(jwks))); self.end_headers(); self.wfile.write(jwks)
            def log_message(self, *_args): pass
        jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), Handler)
        threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
        issuer = f"http://127.0.0.1:{jwks_port}"
        now = datetime.now(timezone.utc)
        token = jwt.encode({"sub": SUBJECT, "iss": issuer, "iat": now, "exp": now + timedelta(minutes=15)}, key, algorithm="RS256", headers={"kid": KID})
        env = os.environ.copy(); env.update({"DATABASE_URL": db, "CLERK_ISSUER": issuer,
            "CLERK_JWKS_URL": issuer + "/.well-known/jwks.json", "BIND_ADDR": f"127.0.0.1:{api_port}", "ENV": "test"})
        api_log = work / "rust.log"
        with api_log.open("w", encoding="utf-8") as log:
            api = subprocess.Popen([str(rust_bin)], cwd=RUST, env=env, stdout=log, stderr=log)
        base = f"http://127.0.0.1:{api_port}"
        deadline = time.monotonic() + 90
        while time.monotonic() < deadline:
            if api.poll() is not None:
                raise RuntimeError(f"Rust API failed to start: {api_log.read_text(encoding='utf-8', errors='replace')[-4000:]}")
            try:
                urllib.request.urlopen(base + "/health", timeout=1); break
            except (OSError, urllib.error.URLError): time.sleep(.25)
        else: raise RuntimeError("Rust API did not become ready")

        path = "/api/v1/purchase/operations/1/notes"
        note_payload = {
            "content": "fixture message",
            "category": "urgente",
            "mentions": json.dumps(["fixture-mention-user", "foreign-user"]),
            "client_id": "fixture-client",
        }
        status, created, _ = request(base, path, token, "POST", note_payload)
        assert status == 200 and created["mentions"] == '["fixture-mention-user"]', (status, created)
        status, repeated, _ = request(base, path, token, "POST", note_payload)
        assert status == 200 and repeated["id"] == created["id"], (status, repeated)
        status, page, headers = request(base, path + "?limit=1", token)
        assert status == 200 and len(page) == 1 and headers.get("x-has-more") == "false", (status, page, headers)
        assert page[0]["author_id"] == "active-user" and page[0]["author_name"] == "Active"
        status, counts, _ = request(base, path + "/counts", token)
        assert status == 200 and counts == {"total": 1, "categories": {"geral": 0, "logistica": 0, "financeiro": 0, "documentos": 0, "urgente": 1}}, counts
        status, updated, _ = request(base, path + f"/{created['id']}", token, "PUT", {"content":"edited fixture", "mentions":"[]"})
        assert status == 200 and updated["content"] == "edited fixture", (status, updated)
        foreign, _, _ = request(base, "/api/v1/purchase/operations/2/notes", token, company="supply-parity-other")
        assert foreign == 403, f"cross-company operation status={foreign}"
        status, deleted, _ = request(base, path + f"/{created['id']}", token, "DELETE")
        assert status == 200 and deleted == {"ok": True}, (status, deleted)
        status, counts, _ = request(base, path + "/counts", token)
        assert status == 200 and counts["total"] == 0, counts
        query = """
            SELECT
              (SELECT count(*) FROM notifications WHERE company_id=1 AND user_id='fixture-mention-user' AND entity_id=1),
              (SELECT count(*) FROM audit_events WHERE entity_type='operation_note'),
              (SELECT count(*) FROM audit_events WHERE entity_type='operation_note' AND changes_json LIKE '%fixture message%')
        """
        persisted = subprocess.check_output([str(PG_BIN / "psql.exe"), db, "-At", "-c", query], text=True).strip()
        assert persisted == "1|3|0", persisted
        print("purchase notes HTTP fixture: CRUD, retry, counts, mention, audit and tenant isolation passed")
        return 0
    except (OSError, ValueError):
        if (work / "rust.log").is_file():
            print((work / "rust.log").read_text(encoding="utf-8", errors="replace")[-4000:])
        raise
    finally:
        if api and api.poll() is None: api.terminate(); api.wait(timeout=10)
        if jwks_server: jwks_server.shutdown(); jwks_server.server_close()
        if pg:
            subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(pg_data), "-m", "fast", "stop"], capture_output=True)
        shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())

