"""Compare the active Python and Rust RMA ticket HTTP/persistence contracts."""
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
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
PG_BIN = Path(r"C:\Program Files\PostgreSQL\18\bin")
FIXTURE = Path(__file__).with_name("fixtures") / "rma_http_parity.json"
KID = "pareto-rma-parity"


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def local_jwks(key: rsa.RSAPrivateKey) -> dict:
    pub = key.public_key().public_numbers()
    return {"keys": [{"kty": "RSA", "use": "sig", "alg": "RS256", "kid": KID,
                      "n": b64url(pub.n.to_bytes((pub.n.bit_length()+7)//8, "big")),
                      "e": b64url(pub.e.to_bytes((pub.e.bit_length()+7)//8, "big"))}]}


def request(base: str, token: str | None, path: str, method="GET", payload=None, company="rma-parity-a"):
    raw = None if payload is None else json.dumps(payload).encode()
    headers = {"x-company-slug": company, "Content-Type": "application/json", "x-request-id": "rma-parity"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(base + path, data=raw, method=method, headers=headers)
    try:
        response = urllib.request.urlopen(req, timeout=15)
    except urllib.error.HTTPError as error:
        body = error.read()
        try:
            value = json.loads(body) if body else None
        except json.JSONDecodeError:
            value = body.decode(errors="replace")
        return error.code, value
    with response:
        body = response.read()
        return response.status, json.loads(body) if body else None


def wait_ready(url: str, process: subprocess.Popen, label: str, log: Path):
    deadline = time.monotonic() + 180
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError(f"{label} exited ({process.returncode}): {log.read_text(errors='replace')[-5000:]}")
        try:
            with urllib.request.urlopen(url, timeout=2):
                return
        except OSError:
            time.sleep(.25)
    raise RuntimeError(f"{label} did not become ready: {log.read_text(errors='replace')[-5000:]}")


def bootstrap(database_url: str):
    code = r'''import asyncio, os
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
        await c.execute(text('CREATE TABLE "user" (id text primary key, name text, nickname text, image text, email text, role text, is_superuser boolean default false)'))
        await c.execute(text('CREATE TABLE account ("accountId" text, "providerId" text, "userId" text)'))
        await c.execute(text("INSERT INTO companies(id,slug,name,erp_server,erp_database,erp_user,erp_password,erp_driver,schema_name,is_active,created_at) VALUES (1,'rma-parity-a','RMA parity A','local','local','local','local','local','public',true,now()),(2,'rma-parity-b','RMA parity B','local','local','local','local','local','public',true,now())"))
        await c.execute(text("INSERT INTO \"user\"(id,name,email,role,is_superuser) VALUES ('rma-manager','RMA Manager','manager@example.test','user',false),('rma-reader','RMA Reader','reader@example.test','user',false),('rma-other','Other Manager','other@example.test','user',false)"))
        await c.execute(text("INSERT INTO account(\"accountId\",\"providerId\",\"userId\") VALUES ('rma-manager-sub','clerk','rma-manager'),('rma-reader-sub','clerk','rma-reader'),('rma-other-sub','clerk','rma-other')"))
        await c.execute(text("INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES ('rma-manager',1,'user',true),('rma-reader',1,'user',false),('rma-other',2,'user',true)"))
        await c.execute(text("INSERT INTO access_capabilities(id,key,resource,action,is_sensitive,created_at,updated_at) VALUES (1,'rma.manage','rma','manage',false,now(),now())"))
        await c.execute(text("INSERT INTO access_roles(id,company_id,slug,name,default_scope,is_system,is_active,created_at,updated_at) VALUES (1,1,'rma-manager','RMA Manager','company',true,true,now(),now()),(2,2,'rma-manager','RMA Manager','company',true,true,now(),now())"))
        await c.execute(text("INSERT INTO access_role_capabilities(id,role_id,capability_id,created_at) VALUES (1,1,1,now()),(2,2,1,now())"))
        await c.execute(text("INSERT INTO user_access_role_assignments(id,company_id,user_id,role_id,is_active,created_at,updated_at) VALUES (1,1,'rma-manager',1,true,now(),now()),(2,2,'rma-other',2,true,now(),now())"))
        await c.execute(text("INSERT INTO rma_ticket(id,company_id,product_sku,product_name,quantity,status,customer_info,order_id,technician,scheduled_date,due_date,notes,created_at,updated_at) VALUES (1001,1,'RMA-A-1','Sintético A',2,'estoque','cliente sintético','pedido-a','Técnica A',NULL,NULL,'nota sensível sintética',now(),now()),(2001,2,'RMA-B-1','Sintético B',1,'bancada',NULL,'pedido-b',NULL,NULL,NULL,NULL,now(),now())"))
    await engine.dispose()
asyncio.run(main())'''
    env=os.environ.copy()
    env.update(DATABASE_URL=database_url, PYTHONPATH=str(ROOT / "backend"))
    subprocess.run([str(PYTHON), "-c", code], cwd=ROOT / "backend", env=env, check=True)


def canonical(value):
    if isinstance(value, dict):
        return {key: canonical(item) for key, item in value.items()}
    if isinstance(value, list):
        return [canonical(item) for item in value]
    if isinstance(value, str) and "T" in value and (value.endswith("Z") or "+" in value[10:]):
        try:
            return datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(timezone.utc).isoformat()
        except ValueError:
            pass
    return value


def compare(label, left, right, expected=None):
    def comparable_body(value):
        if isinstance(value, list):
            return [comparable_body(row) for row in value]
        if isinstance(value, dict) and "product_sku" in value:
            created = datetime.fromisoformat(value["created_at"])
            updated = datetime.fromisoformat(value["updated_at"])
            assert created <= updated, (label, created, updated)
            return {key: item for key, item in value.items() if key not in ("created_at", "updated_at")}
        return value

    if left[0] != right[0] or canonical(comparable_body(left[1])) != canonical(comparable_body(right[1])):
        raise AssertionError(f"{label}: HTTP mismatch\nPython={left!r}\nRust={right!r}")
    if expected is not None and left[0] != expected:
        raise AssertionError(f"{label}: expected HTTP {expected}, got {left[0]}")
    print(f"PASS {label}: HTTP {left[0]} body parity")


def compare_status(label, left, right, expected):
    if left[0] != right[0] or left[0] != expected:
        raise AssertionError(f"{label}: expected both APIs HTTP {expected}, got {left[0]} and {right[0]}")
    print(f"PASS {label}: HTTP {expected} status parity")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="Use an already built Rust API executable")
    args = parser.parse_args()
    rust_project = ROOT / "backend-rust"
    rust_bin = (args.rust_bin or rust_project / "target/debug/pareto-sales-api.exe").resolve()
    if args.rust_bin and not rust_bin.is_file():
        parser.error(f"Rust executable not found: {rust_bin}")
    if not PYTHON.is_file() or any(not (PG_BIN / item).is_file() for item in ("initdb.exe", "pg_ctl.exe", "createdb.exe")):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")
    if not args.rust_bin:
        subprocess.run(["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"], cwd=rust_project, check=True)
    fixture=json.loads(FIXTURE.read_text(encoding="utf-8"))
    work=Path(tempfile.mkdtemp(prefix="pareto-rma-parity-"))
    pgdata=work / "pgdata"
    pgport, jwks_port, py_port, rust_port=(free_port() for _ in range(4))
    processes=[]
    pg_started=False
    jwks_server=None
    try:
        subprocess.run([str(PG_BIN/"initdb.exe"), "-D", str(pgdata), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN/"pg_ctl.exe"), "-D", str(pgdata), "-o", f"-h 127.0.0.1 -p {pgport}", "-l", str(work/"postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started=True
        urls=[]
        for db in ("rma_python_parity", "rma_rust_parity"):
            subprocess.run([str(PG_BIN/"createdb.exe"), "-h", "127.0.0.1", "-p", str(pgport), "-U", "postgres", db], check=True)
            url=f"postgresql://postgres@127.0.0.1:{pgport}/{db}"
            bootstrap(url)
            urls.append(url)

        key=rsa.generate_private_key(public_exponent=65537,key_size=2048)
        issuer=f"http://127.0.0.1:{jwks_port}"
        jwks=json.dumps(local_jwks(key)).encode()
        class JwksHandler(BaseHTTPRequestHandler):
            def do_GET(self):
                if self.path!="/.well-known/jwks.json": self.send_error(404); return
                self.send_response(200);self.send_header("Content-Type","application/json");self.send_header("Content-Length",str(len(jwks)));self.end_headers();self.wfile.write(jwks)
            def log_message(self,*_args): pass
        jwks_server=ThreadingHTTPServer(("127.0.0.1",jwks_port),JwksHandler)
        threading.Thread(target=jwks_server.serve_forever,daemon=True).start()

        tokens={}
        for identity in fixture["identities"]:
            now=datetime.now(timezone.utc)
            tokens[identity["user_id"]]=jwt.encode({"sub":identity["subject"],"iss":issuer,"iat":now,"exp":now+timedelta(minutes=20)},key,algorithm="RS256",headers={"kid":KID})
        common=os.environ.copy();common.update(CLERK_ISSUER=issuer,CLERK_JWKS_URL=issuer+"/.well-known/jwks.json",ENV="test",SECRET_KEY="local-rma-parity-only")
        pyenv=common.copy();pyenv.update(DATABASE_URL=urls[0],BIND_ADDR=f"127.0.0.1:{py_port}",PYTHONPATH=str(ROOT/"backend"))
        rustenv=common.copy();rustenv.update(DATABASE_URL=urls[1],BIND_ADDR=f"127.0.0.1:{rust_port}")
        logs=[]
        for label,cmd,env in (("python",[str(PYTHON),"-m","uvicorn","app.main:app","--host","127.0.0.1","--port",str(py_port),"--lifespan","off","--log-level","error"],pyenv),
                              ("rust",[str(rust_bin)],rustenv)):
            log=work/f"{label}.log";logs.append(log);stream=log.open("w",encoding="utf-8")
            proc=subprocess.Popen(cmd,cwd=ROOT,env=env,stdout=stream,stderr=subprocess.STDOUT);processes.append((proc,stream))
        wait_ready(f"http://127.0.0.1:{py_port}/health",processes[0][0],"Python",logs[0])
        wait_ready(f"http://127.0.0.1:{rust_port}/health",processes[1][0],"Rust",logs[1])
        py=f"http://127.0.0.1:{py_port}/api/v1/rma/tickets";rs=f"http://127.0.0.1:{rust_port}/api/v1/rma/tickets"
        manager=tokens["rma-manager"]
        compare("listing/detail source",request(py,manager,"",company="rma-parity-a"),request(rs,manager,"",company="rma-parity-a"),200)
        status,body=request(py,manager,"",company="rma-parity-a")
        assert status==200 and len(body)==1 and body[0]["id"]==1001
        created_py=request(py,manager,"", "POST",fixture["journey"]["create"],"rma-parity-a")
        created_rs=request(rs,manager,"", "POST",fixture["journey"]["create"],"rma-parity-a")
        compare("create",created_py,created_rs,200)
        ticket_id=created_py[1]["id"]
        for label,payload in (("status transition",fixture["journey"]["transition"]),("clear optional values",fixture["journey"]["clear_optional"])):
            compare(label,request(py,manager,f"/{ticket_id}","PUT",payload),request(rs,manager,f"/{ticket_id}","PUT",payload),200)
        compare_status("invalid status",request(py,manager,f"/{ticket_id}","PUT",fixture["journey"]["invalid_transition"]),request(rs,manager,f"/{ticket_id}","PUT",fixture["journey"]["invalid_transition"]),422)
        reader=tokens["rma-reader"]
        compare("permission denial",request(py,reader,"", "POST",fixture["journey"]["create"],"rma-parity-a"),request(rs,reader,"", "POST",fixture["journey"]["create"],"rma-parity-a"),403)
        other=tokens["rma-other"]
        compare("tenant isolation",request(py,other,"",company="rma-parity-b"),request(rs,other,"",company="rma-parity-b"),200)
        compare("cross-tenant ticket concealment",request(py,other,"/1001","PUT",{"status":"finalizado"},"rma-parity-b"),request(rs,other,"/1001","PUT",{"status":"finalizado"},"rma-parity-b"),404)
        fail_py=request(py,manager,f"/{ticket_id}","PUT",fixture["journey"]["constraint_failure"])
        fail_rs=request(rs,manager,f"/{ticket_id}","PUT",fixture["journey"]["constraint_failure"])
        if fail_py[0]!=500 or fail_rs[0]!=500: raise AssertionError(f"constraint failure statuses: {fail_py[0]}, {fail_rs[0]}")
        print("PASS failed update: both APIs return HTTP 500 and must roll back")
        inspect=r'''import asyncio,json,os
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
async def main():
 e=create_async_engine(os.environ['DATABASE_URL'].replace('postgresql://','postgresql+asyncpg://'))
 async with e.connect() as c:
  rows=(await c.execute(text("SELECT id,company_id,product_sku,product_name,quantity,status,customer_info,order_id,technician,scheduled_date,due_date,notes FROM rma_ticket ORDER BY id"))).mappings().all()
  events=(await c.execute(text("SELECT company_id,actor_id,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json::jsonb AS changes,metadata_json::jsonb AS metadata FROM audit_events WHERE entity_type='rma_ticket' ORDER BY id"))).mappings().all()
  print(json.dumps({'tickets':[dict(x) for x in rows],'events':[dict(x) for x in events]},default=str,sort_keys=True))
 await e.dispose()
asyncio.run(main())'''
        snapshots=[]
        for url in urls:
            env=os.environ.copy();env.update(DATABASE_URL=url,PYTHONPATH=str(ROOT/"backend"))
            out=subprocess.check_output([str(PYTHON),"-c",inspect],cwd=ROOT/"backend",env=env,text=True)
            snapshots.append(json.loads(out))
        for snap in snapshots:
            snap["tickets"]=[{k:v for k,v in row.items() if k not in {"created_at","updated_at"}} for row in snap["tickets"]]
        if canonical(snapshots[0])!=canonical(snapshots[1]): raise AssertionError("HTTP-equal calls persisted different ticket or audit data")
        if len(snapshots[0]["events"])!=3: raise AssertionError(f"expected create/update/update audit events, got {len(snapshots[0]['events'])}")
        serialized=json.dumps(snapshots[0]["events"],ensure_ascii=False)
        if "cliente sintético" in serialized or "nota sensível sintética" in serialized or "contato sintético" in serialized or "detalhe sintético" in serialized:
            raise AssertionError("sensitive RMA fields leaked into audit payload")
        print(f"PASS persistence parity: {len(snapshots[0]['tickets'])} tickets, {len(snapshots[0]['events'])} audited writes; failed update left no changes")
        compare("delete", request(py, manager, f"/{ticket_id}", "DELETE"), request(rs, manager, f"/{ticket_id}", "DELETE"), 200)
        offset = {"product_sku": "RMA-OFFSET", "scheduled_date": "2026-12-09T09:00:00-03:00", "due_date": "2026-12-20T12:00:00Z"}
        python_offset_status, _ = request(py, manager, "", "POST", offset)
        status, body = request(rs, manager, "", "POST", offset)
        assert status == 200, (status, body)
        assert body["scheduled_date"] == "2026-12-09T12:00:00" and body["due_date"] == "2026-12-20T12:00:00", body
        print(f"PASS Rust creation with RFC 3339 dates sent by the web editor; Python HTTP {python_offset_status}")
        print("NOTE detail is local UI state hydrated by GET /tickets; neither active router exposes GET /tickets/{id}.")
        return 0
    finally:
        for proc,stream in processes:
            if proc.poll() is None: proc.terminate()
            try: proc.wait(timeout=10)
            except subprocess.TimeoutExpired: proc.kill();proc.wait()
            stream.close()
        if jwks_server: jwks_server.shutdown();jwks_server.server_close()
        if pg_started: subprocess.run([str(PG_BIN/"pg_ctl.exe"),"-D",str(pgdata),"-m","fast","stop"],check=False,stdout=subprocess.DEVNULL)
        shutil.rmtree(work,ignore_errors=True)


if __name__=="__main__":
    raise SystemExit(main())
