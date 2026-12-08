"""Exercise Bot Correios routes against disposable PostgreSQL 18 and loopback JWKS/provider fixtures."""
from __future__ import annotations

import argparse
import base64
import json
import os
import shutil
import socket
import subprocess
import sys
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
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
PG_BIN = Path(r"C:\Program Files\PostgreSQL\18\bin")
COMPANY = "bot-correios-fixture"
OTHER_COMPANY = "bot-correios-other"
KID = "bot-correios-fixture"


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def b64url(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode()


def request(base: str, token: str | None, path: str, *, method="GET", payload=None, company=COMPANY):
    raw = None if payload is None else json.dumps(payload).encode()
    headers = {"x-company-slug": company, "x-request-id": "bot-correios-fixture"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    if raw is not None:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(base + path, data=raw, method=method, headers=headers)
    try:
        response = urllib.request.urlopen(req, timeout=10)
    except urllib.error.HTTPError as error:
        raw_body = error.read()
        return error.code, json.loads(raw_body) if raw_body else None
    with response:
        raw_body = response.read()
        return response.status, json.loads(raw_body) if raw_body else None


def bootstrap(database_url: str) -> None:
    script = r'''import asyncio, os
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlmodel import SQLModel
from app.core.database import register_sqlmodel_metadata
register_sqlmodel_metadata()
async def main():
 url=os.environ['DATABASE_URL'].replace('postgresql://','postgresql+asyncpg://')
 engine=create_async_engine(url)
 async with engine.begin() as c:
  await c.run_sync(SQLModel.metadata.create_all)
  await c.execute(text('CREATE TABLE IF NOT EXISTS "user" (id text PRIMARY KEY,name text,nickname text,image text,email text,role text,is_superuser boolean NOT NULL DEFAULT false)'))
  await c.execute(text('CREATE TABLE IF NOT EXISTS account ("accountId" text NOT NULL,"providerId" text NOT NULL,"userId" text NOT NULL)'))
 await engine.dispose()
asyncio.run(main())'''
    env = os.environ.copy() | {"DATABASE_URL": database_url, "PYTHONPATH": str(ROOT / "backend")}
    subprocess.run([str(PYTHON), "-c", script], cwd=ROOT / "backend", env=env, check=True)


def wait_ready(base: str, process: subprocess.Popen, log_path: Path) -> None:
    deadline = time.monotonic() + 45
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError(f"{log_path.name}: API exited with {process.returncode}: {log_path.read_text(errors='replace')}")
        try:
            urllib.request.urlopen(base + "/", timeout=1).close()
            return
        except Exception:
            time.sleep(0.25)
    raise RuntimeError(f"{log_path.name}: API did not become ready: {log_path.read_text(errors='replace')}")


PYTHON_CORREIOS_FIXTURE = """
import os
import httpx
import uvicorn
from app.modules.shipping.correios_service import CorreiosCwsService

@classmethod
async def local_setup(cls, erp_creds, **kwargs):
    return {}

@classmethod
async def local_cws_request(cls, setup, method, path, *, params=None, json_body=None, timeout=25.0):
    async with httpx.AsyncClient(trust_env=False, follow_redirects=False) as client:
        return await client.request(
            method, 'http://127.0.0.1:' + os.environ['FIXTURE_ADAPTER_PORT'] + path,
            params=params, json=json_body, timeout=timeout,
        )

CorreiosCwsService.get_setup_row = local_setup
CorreiosCwsService._cws_request = local_cws_request
uvicorn.run('app.main:app', host='127.0.0.1', port=int(os.environ['FIXTURE_PYTHON_PORT']), lifespan='off')
"""


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, required=True, help="Prebuilt API executable; this runner does not build")
    parser.add_argument("--python-parity", action="store_true", help="Compare with Python using an independent disposable database")
    args = parser.parse_args()
    rust_bin = args.rust_bin.resolve(strict=True)
    if not PYTHON.is_file() or any(not (PG_BIN / exe).is_file() for exe in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe")):
        raise SystemExit("Requer backend/.venv e binários PostgreSQL 18")
    scratch = Path(tempfile.mkdtemp(prefix="pareto-bot-correios-", dir=Path(__file__).resolve().parent))
    pg_port, jwks_port, adapter_port, api_port, python_port = (free_port() for _ in range(5))
    issuer = f"http://127.0.0.1:{jwks_port}"
    database_url = f"postgresql://postgres@127.0.0.1:{pg_port}/bot_correios_fixture"
    postgres_started = False
    servers: list[ThreadingHTTPServer] = []
    processes: list[subprocess.Popen] = []
    logs = []
    failures = 0

    def check(label: str, actual: object, expected: object) -> None:
        nonlocal failures
        if actual == expected:
            print(f"OK {label}")
        else:
            failures += 1
            print(f"FALHA {label}: esperado {expected}, recebido {actual}")

    try:
        key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        numbers = key.public_key().public_numbers()
        jwks = json.dumps({"keys": [{"kty": "RSA", "use": "sig", "alg": "RS256", "kid": KID,
            "n": b64url(numbers.n.to_bytes((numbers.n.bit_length() + 7) // 8, "big")),
            "e": b64url(numbers.e.to_bytes((numbers.e.bit_length() + 7) // 8, "big"))}]}).encode()
        provider_calls: list[tuple[str, str]] = []

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                if self.path == "/.well-known/jwks.json":
                    self.reply(200, jwks)
                elif self.path.startswith("/prepostagens"):
                    provider_calls.append(("GET", self.path))
                    self.reply(200, json.dumps({"itens": [{"id": "pre-synthetic-1"}], "page": 0, "size": 20, "has_next": False}).encode())
                elif self.path.startswith("/rastreio/"):
                    provider_calls.append(("GET", self.path))
                    self.reply(200, json.dumps({"codigo_objeto": "AB123456789BR", "eventos": []}).encode())
                elif self.path.startswith("/prepostagem/v2/prepostagens"):
                    provider_calls.append(("GET", self.path))
                    self.reply(200, b'{"itens":[{"id":"pre-synthetic-1"}],"page":{"next":false}}')
                elif self.path.startswith("/srorastro/v1/objetos/"):
                    provider_calls.append(("GET", self.path))
                    self.reply(200, b'{"objetos":[{"codObjeto":"AB123456789BR","eventos":[]}]}')
                else:
                    self.reply(404, b'{"detail":"not found"}')
            def do_POST(self):
                provider_calls.append(("POST", self.path))
                payload = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))))
                if payload.get("observacao") == "DROP":
                    self.connection.shutdown(socket.SHUT_RDWR)
                    self.connection.close()
                    return
                if payload.get("observacao") == "REJECT":
                    self.reply(400, b'{"detail":"synthetic rejection"}')
                    return
                if self.path == "/prepostagem/v1/prepostagens":
                    self.reply(201, b'{"id":"pre-synthetic-1","codigoObjeto":"AB123456789BR","eticket":"E-SYNTHETIC"}')
                    return
                self.reply(201, json.dumps({"id": "pre-synthetic-1", "codigo_objeto": "AB123456789BR", "eticket": "E-SYNTHETIC", "raw": payload}).encode())
            def do_DELETE(self):
                provider_calls.append(("DELETE", self.path))
                self.reply(200, b'{"resultadoCancelamento":"OK"}')
            def reply(self, status, body):
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
            def log_message(self, *_args):
                pass

        for port in (jwks_port, adapter_port):
            server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
            servers.append(server)
            threading.Thread(target=server.serve_forever, daemon=True).start()

        subprocess.run([str(PG_BIN / "initdb.exe"), "-D", str(scratch / "pgdata"), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "pgdata"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch / "postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        postgres_started = True
        python_db = database_url + "_python"
        databases = [database_url, python_db] if args.python_parity else [database_url]
        for url in databases:
            db_name = url.rsplit("/", 1)[1]
            subprocess.run([str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", db_name], check=True)
            bootstrap(url)
            subprocess.run([str(PG_BIN / "psql.exe"), url, "-v", "ON_ERROR_STOP=1", "-f", str(Path(__file__).with_name("fixtures") / "bot_correios_http.psql")], check=True, stdout=subprocess.DEVNULL)

        now = datetime.now(timezone.utc)
        def token(subject: str, scope="pareto:write"):
            return jwt.encode({"sub": subject, "iss": issuer, "client_id": "bot-correios-fixture", "scope": scope,
                "iat": now, "exp": now + timedelta(minutes=20)}, key, algorithm="RS256", headers={"kid": KID})
        tokens = {"manager": token("bot-correios-manager-sub"), "reader": token("bot-correios-reader-sub"),
                  "read-only": token("bot-correios-manager-sub", "pareto:read")}
        log_path = scratch / "rust-api.log"
        env = os.environ.copy() | {"DATABASE_URL": database_url, "BIND_ADDR": f"127.0.0.1:{api_port}",
            "CLERK_ISSUER": issuer, "CLERK_JWKS_URL": issuer + "/.well-known/jwks.json",
            "PARETO_MCP_OAUTH_CLIENT_ID": "bot-correios-fixture",
            "CORREIOS_ADAPTER_URL": f"http://127.0.0.1:{adapter_port}", "RUST_LOG": "warn"}
        log = log_path.open("w", encoding="utf-8")
        logs.append(log)
        process = subprocess.Popen([str(rust_bin)], cwd=ROOT, env=env, stdout=log, stderr=subprocess.STDOUT)
        processes.append(process)
        base = f"http://127.0.0.1:{api_port}"
        wait_ready(base, process, log_path)
        python_base = f"http://127.0.0.1:{python_port}"
        if args.python_parity:
            python_env = env | {
                "DATABASE_URL": python_db, "ENV": "test", "SECRET_KEY": "local-correios-fixture-only",
                "FIXTURE_PYTHON_PORT": str(python_port), "FIXTURE_ADAPTER_PORT": str(adapter_port),
                "PARETO_MCP_OAUTH_ALLOW_DYNAMIC_CLIENTS": "false",
            }
            python_log_path = scratch / "python-api.log"
            python_log = python_log_path.open("w", encoding="utf-8")
            logs.append(python_log)
            python_process = subprocess.Popen(
                [str(PYTHON), "-c", PYTHON_CORREIOS_FIXTURE],
                cwd=ROOT / "backend", env=python_env, stdout=python_log, stderr=subprocess.STDOUT,
            )
            processes.append(python_process)
            wait_ready(python_base, python_process, python_log_path)

        def call(token, path, **kwargs):
            rust_response = request(base, token, path, **kwargs)
            if args.python_parity:
                python_response = request(python_base, token, path, **kwargs)
                scenario = (kwargs.get("payload") or {}).get("idempotency_key")
                label = f"paridade {kwargs.get('method', 'GET')} {path}"
                if scenario:
                    label += f" ({scenario})"
                check(label + " status", python_response[0], rust_response[0])
                if 200 <= rust_response[0] < 300 and python_response[0] == rust_response[0]:
                    check(label + " corpo", python_response[1], rust_response[1])
            return rust_response

        check("OAuth requerido", call(None, "/api/v1/bot-query/correios/embalagens")[0], 401)
        check("slug requerido em OAuth", call(tokens["read-only"], "/api/v1/bot-query/correios/embalagens", company="")[0], 400)
        check("tenant isolation", call(tokens["read-only"], "/api/v1/bot-query/correios/embalagens", company=OTHER_COMPANY)[0], 403)
        status, presets = call(tokens["read-only"], "/api/v1/bot-query/correios/embalagens")
        check("GET embalagens read-only", status, 200)
        check("presets defaults", presets["count"], 5)
        check("GET prepostagens", call(tokens["read-only"], "/api/v1/bot-query/correios/prepostagens?page=0&size=20")[0], 200)
        check("GET tracking", call(tokens["read-only"], "/api/v1/bot-query/correios/tracking?codigo_objeto=AB123456789BR")[0], 200)
        check("tracking validation", call(tokens["read-only"], "/api/v1/bot-query/correios/tracking?codigo_objeto=invalid")[0], 422)
        create_payload = {"payload": {"codigo_servico": "03298", "remetente": {"nome": "Sender Synthetic", "endereco": {"cep": "01001000", "logradouro": "Rua A", "numero": "1", "bairro": "Centro", "cidade": "São Paulo", "uf": "SP"}},
            "destinatario": {"nome": "Recipient Synthetic", "endereco": {"cep": "20000000", "logradouro": "Rua B", "numero": "2", "bairro": "Centro", "cidade": "Rio de Janeiro", "uf": "RJ"}}, "peso_gramas": 1200, "altura_cm": 10, "largura_cm": 12, "comprimento_cm": 18,
            "itens_declaracao_conteudo": [{"conteudo": "Synthetic merchandise", "quantidade": "1", "valor": "20.00"}], "ciente_objeto_nao_proibido": True}, "idempotency_key": "synthetic-create-0001"}
        check("POST negado sem capability", call(tokens["reader"], "/api/v1/bot-query/correios/prepostagens", method="POST", payload=create_payload)[0], 403)
        status, created = call(tokens["manager"], "/api/v1/bot-query/correios/prepostagens", method="POST", payload=create_payload)
        check("POST prepostagem", status, 201)
        check("prepostagem replay", call(tokens["manager"], "/api/v1/bot-query/correios/prepostagens", method="POST", payload=create_payload)[1], created)
        check("create external once", len([call for call in provider_calls if call == ("POST", "/prepostagens")]), 1)
        changed = json.loads(json.dumps(create_payload))
        changed["payload"]["peso_gramas"] = 1300
        check("idempotency conflict", call(tokens["manager"], "/api/v1/bot-query/correios/prepostagens", method="POST", payload=changed)[0], 409)
        ambiguous = json.loads(json.dumps(create_payload))
        ambiguous["payload"]["observacao"] = "DROP"
        ambiguous["idempotency_key"] = "synthetic-drop-0001"
        check("ambiguous write fails closed", call(tokens["manager"], "/api/v1/bot-query/correios/prepostagens", method="POST", payload=ambiguous)[0], 502)
        check("ambiguous retry is locked", call(tokens["manager"], "/api/v1/bot-query/correios/prepostagens", method="POST", payload=ambiguous)[0], 423)
        rejected = json.loads(json.dumps(create_payload))
        rejected["payload"]["observacao"] = "REJECT"
        rejected["idempotency_key"] = "synthetic-reject-0001"
        check("provider validation failure", call(tokens["manager"], "/api/v1/bot-query/correios/prepostagens", method="POST", payload=rejected)[0], 400)
        check("provider 4xx clears reservation", call(tokens["manager"], "/api/v1/bot-query/correios/prepostagens", method="POST", payload=rejected)[0], 400)
        cancel_payload = {"prepostagem_id": "pre-synthetic-1", "idempotency_key": "synthetic-cancel-0001"}
        status, cancelled = call(tokens["manager"], "/api/v1/bot-query/correios/prepostagens/cancel", method="POST", payload=cancel_payload)
        check("POST cancellation", status, 200)
        check("cancel replay", call(tokens["manager"], "/api/v1/bot-query/correios/prepostagens/cancel", method="POST", payload=cancel_payload)[1], cancelled)

        sql = "SELECT count(*) FROM audit_events WHERE company_id=7101 AND action IN ('correios.prepostagem_created','correios.prepostagem_cancelled')"
        audited = subprocess.run([str(PG_BIN / "psql.exe"), database_url, "-At", "-c", sql], check=True, capture_output=True, text=True).stdout.strip()
        check("audit create and cancellation", int(audited), 2)
        if args.python_parity:
            audited = subprocess.run([str(PG_BIN / "psql.exe"), python_db, "-At", "-c", sql], check=True, capture_output=True, text=True).stdout.strip()
            check("Python audit create and cancellation", int(audited), 2)
            check("Python external POST count including failures", provider_calls.count(("POST", "/prepostagem/v1/prepostagens")), 4)
            check("Python cancel external once", provider_calls.count(("DELETE", "/prepostagem/v1/prepostagens/pre-synthetic-1")), 1)
        return 1 if failures else 0
    finally:
        for process in processes:
            process.terminate()
            try: process.wait(timeout=5)
            except subprocess.TimeoutExpired: process.kill()
        for log in logs:
            log.close()
        for server in servers:
            server.shutdown()
            server.server_close()
        if postgres_started:
            subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "pgdata"), "-m", "immediate", "stop"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        shutil.rmtree(scratch, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
