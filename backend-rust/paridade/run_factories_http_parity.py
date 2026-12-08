"""Exercise purchasing factory CRUD against disposable PostgreSQL 18."""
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
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
PG_BIN = Path(r"C:\Program Files\PostgreSQL\18\bin")


def port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def request(base, token, method, path, payload=None, company="factory-parity"):
    data = None if payload is None else json.dumps(payload).encode()
    headers = {"x-company-slug": company, "Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(base + path, data=data, headers=headers, method=method)
    try:
        response = urllib.request.urlopen(req, timeout=12)
    except urllib.error.HTTPError as error:
        raw = error.read()
        return error.code, json.loads(raw) if raw else None
    with response:
        raw = response.read()
        return response.status, json.loads(raw) if raw else None


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reuse-built-binary", action="store_true", help="use the current integrated Rust executable")
    args = parser.parse_args()
    rust_exe = ROOT / "backend-rust" / "target" / "debug" / "pareto-sales-api.exe"
    if args.reuse_built_binary and not rust_exe.is_file():
        parser.error(f"Rust executable not found: {rust_exe}")
    for exe in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe"):
        if not (PG_BIN / exe).is_file():
            raise SystemExit(f"PostgreSQL 18 is required: {PG_BIN / exe}")
    if not PYTHON.is_file():
        raise SystemExit(f"Backend virtualenv Python is required: {PYTHON}")

    pg_port, jwks_port, py_port, rs_port = port(), port(), port(), port()
    issuer = f"http://127.0.0.1:{jwks_port}"
    kid = "pareto-factory-parity"
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    pub = key.public_key().public_numbers()
    jwks = json.dumps({"keys": [{"kty":"RSA", "use":"sig", "alg":"RS256", "kid":kid,
        "n":b64(pub.n.to_bytes((pub.n.bit_length()+7)//8,"big")),
        "e":b64(pub.e.to_bytes((pub.e.bit_length()+7)//8,"big"))}]}).encode()

    class Jwks(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200 if self.path == "/.well-known/jwks.json" else 404)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(jwks)))
            self.end_headers()
            if self.path == "/.well-known/jwks.json": self.wfile.write(jwks)
        def log_message(self, *_): pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), Jwks)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
    scratch = Path(tempfile.mkdtemp(prefix="pareto-factory-parity-"))
    pg_started = False
    processes = []
    log_handle = None
    try:
        subprocess.run([str(PG_BIN/"initdb.exe"), "-D", str(scratch/"data"), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN/"pg_ctl.exe"), "-D", str(scratch/"data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch/"postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        for dbname in ("factories_python", "factories_rust"):
            subprocess.run([str(PG_BIN/"createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", dbname], check=True)
        databases = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{dbname}" for dbname in ("factories_python", "factories_rust"))
        bootstrap = r'''import asyncio, os
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlmodel import SQLModel
from app.core.database import register_sqlmodel_metadata
register_sqlmodel_metadata()
async def main():
 e=create_async_engine(os.environ['DATABASE_URL'].replace('postgresql://','postgresql+asyncpg://'))
 async with e.begin() as c:
  await c.run_sync(SQLModel.metadata.create_all)
  await c.execute(text('CREATE TABLE "user" (id text primary key, name text, nickname text, image text, email text, role text, is_superuser boolean default false)'))
  await c.execute(text('CREATE TABLE account ("accountId" text, "providerId" text, "userId" text)'))
  await c.execute(text("INSERT INTO companies(id,slug,name,erp_server,erp_database,erp_user,erp_password,erp_driver,schema_name,is_active,created_at) VALUES (1,'factory-parity','Factory parity','local','local','local','local','local','public',true,now()),(2,'factory-other','Factory other','local','local','local','local','local','public',true,now())"))
  await c.execute(text("INSERT INTO \"user\"(id,name,email,role,is_superuser) VALUES ('factory-manager','Manager','manager@example.test','viewer',false),('factory-reader','Reader','reader@example.test','viewer',false),('other-manager','Other','other@example.test','viewer',false)"))
  await c.execute(text("INSERT INTO account(\"accountId\",\"providerId\",\"userId\") VALUES ('factory-manager-sub','clerk','factory-manager'),('factory-reader-sub','clerk','factory-reader'),('other-manager-sub','clerk','other-manager')"))
  await c.execute(text("INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES ('factory-manager',1,'user',true),('factory-reader',1,'user',true),('other-manager',2,'user',true)"))
  await c.execute(text("INSERT INTO access_capabilities(key,resource,action,is_sensitive,created_at,updated_at) VALUES ('procurement.factories_manage','procurement','factories_manage',false,now(),now())"))
  await c.execute(text("INSERT INTO access_roles(id,company_id,slug,name,default_scope,is_system,is_active,created_at,updated_at) VALUES (1,1,'factory-manager','Factory Manager','company',true,true,now(),now()),(2,2,'other-manager','Other Manager','company',true,true,now(),now())"))
  await c.execute(text("INSERT INTO access_role_capabilities(role_id,capability_id,created_at) SELECT r.id,c.id,now() FROM access_roles r CROSS JOIN access_capabilities c WHERE c.key='procurement.factories_manage'"))
  await c.execute(text("INSERT INTO user_access_role_assignments(company_id,user_id,role_id,is_active,created_at,updated_at) VALUES (1,'factory-manager',1,true,now(),now()),(2,'other-manager',2,true,now(),now())"))
 await e.dispose()
asyncio.run(main())'''
        for database in databases:
            env = os.environ.copy() | {"DATABASE_URL":database, "PYTHONPATH":str(ROOT/"backend")}
            subprocess.run([str(PYTHON), "-c", bootstrap], cwd=ROOT/"backend", env=env, check=True)

        now = datetime.now(timezone.utc)
        token = lambda sub: jwt.encode({"sub":sub,"iss":issuer,"iat":now,"exp":now+timedelta(minutes=20)},key,algorithm="RS256",headers={"kid":kid})
        tokens = {sub: token(sub) for sub in ("factory-manager-sub","factory-reader-sub","other-manager-sub")}
        py_env = os.environ.copy() | {"DATABASE_URL":databases[0],"BIND_ADDR":f"127.0.0.1:{py_port}","CLERK_ISSUER":issuer,"CLERK_JWKS_URL":issuer+"/.well-known/jwks.json","ENV":"test","SECRET_KEY":"factory-parity-only","PYTHONPATH":str(ROOT/"backend")}
        rust_env = os.environ.copy() | {"DATABASE_URL":databases[1],"BIND_ADDR":f"127.0.0.1:{rs_port}","CLERK_ISSUER":issuer,"CLERK_JWKS_URL":issuer+"/.well-known/jwks.json","ENV":"test","SECRET_KEY":"factory-parity-only"}
        cargo_home, rustup_home = ROOT/".cargo-vendas", ROOT/".rustup-vendas"
        if cargo_home.is_dir(): rust_env["CARGO_HOME"] = str(cargo_home)
        if rustup_home.is_dir(): rust_env["RUSTUP_HOME"] = str(rustup_home)
        rust_env["RUSTUP_TOOLCHAIN"] = "nightly-x86_64-pc-windows-gnu"
        if not args.reuse_built_binary:
            subprocess.run(["cargo","build","--locked","--offline","--bin","pareto-sales-api"],cwd=ROOT/"backend-rust",env=rust_env,check=True)
        log_handle = (scratch/"rust.log").open("w", encoding="utf-8")
        processes.append(subprocess.Popen([str(PYTHON),"-m","uvicorn","app.main:app","--host","127.0.0.1","--port",str(py_port),"--lifespan","off","--log-level","critical"],cwd=ROOT/"backend",env=py_env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL))
        processes.append(subprocess.Popen([str(rust_exe)],cwd=ROOT/"backend-rust",env=rust_env,stdout=log_handle,stderr=log_handle))
        bases = (f"http://127.0.0.1:{py_port}",f"http://127.0.0.1:{rs_port}")
        for base, process, label in zip(bases, processes, ("Python", "Rust")):
            for _ in range(180):
                if process.poll() is not None: raise RuntimeError(f"{label} API exited; Rust log: {(scratch/'rust.log').read_text(errors='replace')[-4000:]}")
                try:
                    urllib.request.urlopen(base+"/health",timeout=1); break
                except OSError: time.sleep(.25)
            else: raise RuntimeError(f"{label} API did not become ready")

        failures = 0
        def check(label, expected, method, path, *, sub="factory-manager-sub", company="factory-parity", payload=None):
            nonlocal failures
            py = request(bases[0],tokens.get(sub),method,path,payload,company)
            rs = request(bases[1],tokens.get(sub),method,path,payload,company)
            status, body = rs
            if py[0] != rs[0] or status != expected:
                print(f"FAIL {label}: Python={py[0]} Rust={rs[0]}, expected {expected}; bodies Python={py[1]} Rust={rs[1]}"); failures += 1
            elif expected < 300:
                def comparable(value):
                    if isinstance(value, list): return [comparable(item) for item in value]
                    if isinstance(value, dict): return {key:comparable(item) for key,item in value.items() if key not in {"created_at","updated_at"}}
                    return value
                if comparable(py[1]) != comparable(rs[1]):
                    print(f"FAIL {label} response mismatch: Python={py[1]} Rust={rs[1]}"); failures += 1
                else: print(f"OK {label}: Python=Rust HTTP {status}")
            else: print(f"OK {label}: Python=Rust HTTP {status}")
            if status >= 500 and (scratch/"rust.log").exists():
                print((scratch/"rust.log").read_text(errors="replace")[-2500:])
            return body

        check("auth required",401,"GET","/api/v1/purchase/factories",sub=None)
        check("read-only factory creation forbidden",403,"POST","/api/v1/purchase/factories",sub="factory-reader-sub",payload={"name":"Denied"})
        check("company context denied",403,"GET","/api/v1/purchase/factories",company="unknown")
        created = check("create factory and override company_id",201,"POST","/api/v1/purchase/factories",payload={"company_id":2,"name":"North Factory","factory_name":"North Works","shipper_email":"ops@example.test"})
        if not isinstance(created,dict) or created.get("company_id") != 1 or created.get("name") != "North Factory" or not created.get("created_at") or not created.get("updated_at"):
            print(f"FAIL create response contract: {created}"); failures += 1
        factory_id = created["id"]
        check("list and search",200,"GET","/api/v1/purchase/factories?search=nOrTh&skip=0&limit=1")
        listed = check("list respects pagination",200,"GET","/api/v1/purchase/factories?skip=1&limit=1")
        if listed != []: print(f"FAIL pagination result: {listed}"); failures += 1
        detail = check("get factory",200,"GET",f"/api/v1/purchase/factories/{factory_id}")
        check("company isolation hides detail",404,"GET",f"/api/v1/purchase/factories/{factory_id}",sub="other-manager-sub",company="factory-other")
        updated = check("partial update",200,"PUT",f"/api/v1/purchase/factories/{factory_id}",payload={"name":"North Factory Revised","factory_address":"Dock 4"})
        if not isinstance(updated,dict) or updated.get("factory_name") != "North Works" or updated.get("factory_address") != "Dock 4":
            print(f"FAIL partial update preservation: {updated}"); failures += 1
        check("missing detail",404,"GET","/api/v1/purchase/factories/999999")
        check("delete factory",204,"DELETE",f"/api/v1/purchase/factories/{factory_id}")
        check("repeat delete reports missing",404,"DELETE",f"/api/v1/purchase/factories/{factory_id}")
        check("other company data remains isolated",200,"GET","/api/v1/purchase/factories",sub="other-manager-sub",company="factory-other")

        mold = check("create mold factory",201,"POST","/api/v1/purchase/mold-factories",payload={"company_id":2,"name":"Tooling North","seller_name":"Tooling Seller","bank_code":"BK-7"})
        if not isinstance(mold,dict) or mold.get("company_id") != 1 or mold.get("name") != "Tooling North" or "created_at" in mold:
            print(f"FAIL mold create response contract: {mold}"); failures += 1
        mold_id = mold["id"]
        check("list and search mold factories",200,"GET","/api/v1/purchase/mold-factories?search=tooling")
        mold_detail = check("get mold factory",200,"GET",f"/api/v1/purchase/mold-factories/{mold_id}")
        check("company isolation hides mold factory",404,"GET",f"/api/v1/purchase/mold-factories/{mold_id}",sub="other-manager-sub",company="factory-other")
        mold_updated = check("partial mold update",200,"PUT",f"/api/v1/purchase/mold-factories/{mold_id}",payload={"name":"Tooling Revised","branch_code":"BR-8"})
        if not isinstance(mold_updated,dict) or mold_updated.get("seller_name") != "Tooling Seller" or mold_updated.get("branch_code") != "BR-8":
            print(f"FAIL mold partial update: {mold_updated}"); failures += 1
        check("read-only mold delete forbidden",403,"DELETE",f"/api/v1/purchase/mold-factories/{mold_id}",sub="factory-reader-sub")
        check("delete mold factory",204,"DELETE",f"/api/v1/purchase/mold-factories/{mold_id}")
        check("repeat mold delete reports missing",404,"DELETE",f"/api/v1/purchase/mold-factories/{mold_id}")
        return failures
    finally:
        for process in processes:
            if process.poll() is None:
                process.terminate(); process.wait(timeout=10)
        if log_handle:
            log_handle.close()
        jwks_server.shutdown()
        if pg_started:
            subprocess.run([str(PG_BIN/"pg_ctl.exe"),"-D",str(scratch/"data"),"-m","immediate","stop"],check=False,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        import shutil
        shutil.rmtree(scratch,ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
