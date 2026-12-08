"""Exercise definitive operation costs against Python and Rust on disposable PostgreSQL 18."""
from __future__ import annotations

import base64
import argparse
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
FIXTURE = Path(__file__).parent / "fixtures" / "purchase_definitive_costs.json"
COMPANY, OTHER_COMPANY = "definitive-costs", "definitive-costs-other"
KID = "pareto-definitive-costs-parity"


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def request(base: str, token: str | None, path: str, method="GET", payload=None, company=COMPANY):
    raw = None if payload is None else json.dumps(payload).encode()
    headers = {"x-company-slug": company, "Content-Type": "application/json", "x-request-id": "definitive-costs-parity"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(base + path, data=raw, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=15) as response:
            body = response.read()
            return response.status, json.loads(body) if body else None
    except urllib.error.HTTPError as error:
        body = error.read()
        try:
            return error.code, json.loads(body) if body else None
        except json.JSONDecodeError:
            return error.code, body.decode(errors="replace")


def bootstrap(pg_url: str):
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
  await c.execute(text('CREATE TABLE "user" (id text primary key, name text, nickname text, image text, email text, role text, is_superuser boolean default false)'))
  await c.execute(text('CREATE TABLE account ("accountId" text, "providerId" text, "userId" text)'))
  await c.execute(text("INSERT INTO companies(id,slug,name,erp_server,erp_database,erp_user,erp_password,erp_driver,schema_name,is_active,created_at) VALUES (1,:slug,'Definitive costs','local','local','local','local','local','public',true,now()),(2,:other,'Other company','local','local','local','local','local','public',true,now())"), {'slug':os.environ['PURCHASE_COMPANY'],'other':os.environ['PURCHASE_OTHER_COMPANY']})
  await c.execute(text("INSERT INTO \"user\"(id,name,email,role,is_superuser) VALUES ('cost-manager','Cost Manager','manager@example.test','procurement',false),('cost-reader','Cost Reader','reader@example.test','viewer',false),('other-reader','Other Reader','other@example.test','viewer',false)"))
  await c.execute(text("INSERT INTO account(\"accountId\",\"providerId\",\"userId\") VALUES ('cost-manager-sub','clerk','cost-manager'),('cost-reader-sub','clerk','cost-reader'),('other-reader-sub','clerk','other-reader')"))
  await c.execute(text("INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES ('cost-manager',1,'user',true),('cost-reader',1,'user',true),('other-reader',2,'user',true)"))
  await c.execute(text("INSERT INTO access_capabilities(key,resource,action,is_sensitive,created_at,updated_at) VALUES ('procurement.taxes_manage','procurement','taxes_manage',false,now(),now())"))
  await c.execute(text("INSERT INTO access_roles(id,company_id,slug,name,default_scope,is_system,is_active,created_at,updated_at) VALUES (1,1,'cost-manager','Cost Manager','company',true,true,now(),now())"))
  await c.execute(text("INSERT INTO access_role_capabilities(role_id,capability_id,created_at) SELECT 1,id,now() FROM access_capabilities WHERE key='procurement.taxes_manage'"))
  await c.execute(text("INSERT INTO user_access_role_assignments(company_id,user_id,role_id,is_active,created_at,updated_at) VALUES (1,'cost-manager',1,true,now(),now())"))
 from sqlmodel.ext.asyncio.session import AsyncSession
 from app.modules.purchase.models import ImportOperation, PurchaseOrder, PurchaseItem
 async with AsyncSession(engine) as s:
  for company_id, op_id, order_id in ((1,91001,92001),(2,91002,92002)):
   op=ImportOperation(id=op_id,company_id=company_id,name='Definitive fixture',calculation_mode='preco_definitivo')
   s.add(op); await s.flush()
   order=PurchaseOrder(id=order_id,company_id=company_id,operation_id=op_id,name='Fixture order')
   s.add(order); await s.flush()
   s.add_all([PurchaseItem(company_id=company_id,operation_id=op_id,order_id=order_id,product_name='Cost A',ncm_code='11111111',quantity=1,unit_fob=100,customs_value=30,enter_invoice=30,real_total_import_cost=10),PurchaseItem(company_id=company_id,operation_id=op_id,order_id=order_id,product_name='Cost B',ncm_code='22222222',quantity=1,unit_fob=300,customs_value=90,enter_invoice=90,real_total_import_cost=30)])
  await s.commit()
 await engine.dispose()
asyncio.run(main())'''
    env = os.environ.copy()
    env.update(DATABASE_URL=pg_url, PURCHASE_COMPANY=COMPANY, PURCHASE_OTHER_COMPANY=OTHER_COMPANY, PYTHONPATH=str(ROOT / "backend"))
    subprocess.run([str(PYTHON), "-c", script], cwd=ROOT / "backend", env=env, check=True)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reuse-built-binary", action="store_true", help="run an already-built integrated Rust API binary")
    args = parser.parse_args()
    if not PYTHON.is_file() or any(not (PG_BIN / exe).is_file() for exe in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe")):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")
    fixture = json.loads(FIXTURE.read_text(encoding="utf-8"))
    pg_port, jwks_port, py_port, rs_port = (free_port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    numbers = key.public_key().public_numbers()
    jwks = json.dumps({"keys": [{"kty":"RSA","use":"sig","alg":"RS256","kid":KID,
        "n":b64url(numbers.n.to_bytes((numbers.n.bit_length()+7)//8,"big")),
        "e":b64url(numbers.e.to_bytes((numbers.e.bit_length()+7)//8,"big"))}]}).encode()
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200 if self.path == "/.well-known/jwks.json" else 404)
            self.send_header("Content-Type","application/json"); self.send_header("Content-Length",str(len(jwks))); self.end_headers()
            if self.path == "/.well-known/jwks.json": self.wfile.write(jwks)
        def log_message(self,*_): pass
    jwks_server=ThreadingHTTPServer(("127.0.0.1",jwks_port),Handler)
    threading.Thread(target=jwks_server.serve_forever,daemon=True).start()
    scratch=Path(tempfile.mkdtemp(prefix="pareto-definitive-costs-parity-")); pg_started=False; processes=[]
    try:
        subprocess.run([str(PG_BIN/"initdb.exe"),"-D",str(scratch/"data"),"-U","postgres","--auth=trust"],check=True,stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN/"pg_ctl.exe"),"-D",str(scratch/"data"),"-o",f"-h 127.0.0.1 -p {pg_port}","-l",str(scratch/"postgres.log"),"start"],check=True,stdout=subprocess.DEVNULL); pg_started=True
        names=("definitive_python","definitive_rust")
        for name in names: subprocess.run([str(PG_BIN/"createdb.exe"),"-h","127.0.0.1","-p",str(pg_port),"-U","postgres",name],check=True)
        urls=tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in names)
        for url in urls: bootstrap(url)
        now=datetime.now(timezone.utc); subjects=("cost-manager-sub","cost-reader-sub","other-reader-sub")
        tokens={sub:jwt.encode({"sub":sub,"iss":issuer,"iat":now,"exp":now+timedelta(minutes=30)},key,algorithm="RS256",headers={"kid":KID}) for sub in subjects}
        common=os.environ.copy(); common.update(CLERK_ISSUER=issuer,CLERK_JWKS_URL=issuer+"/.well-known/jwks.json",ENV="test",SECRET_KEY="definitive-costs-parity-only")
        pyenv=common|{"DATABASE_URL":urls[0],"BIND_ADDR":f"127.0.0.1:{py_port}","PYTHONPATH":str(ROOT/"backend")}
        rsenv=common|{"DATABASE_URL":urls[1],"BIND_ADDR":f"127.0.0.1:{rs_port}"}
        for key_name,path in (("CARGO_HOME",ROOT/".cargo-vendas"),("RUSTUP_HOME",ROOT/".rustup-vendas")):
            if path.is_dir(): rsenv[key_name]=str(path)
        rust_exe=ROOT/"backend-rust"/"target"/"debug"/"pareto-sales-api.exe"
        if args.reuse_built_binary:
            if not rust_exe.is_file(): raise SystemExit(f"Missing integrated Rust binary: {rust_exe}")
            print(f"Using existing integrated binary: {rust_exe}")
        else:
            subprocess.run(["cargo","build","--locked","--offline","--bin","pareto-sales-api"],cwd=ROOT/"backend-rust",env=rsenv,check=True)
        processes.append(subprocess.Popen([str(PYTHON),"-m","uvicorn","app.main:app","--host","127.0.0.1","--port",str(py_port),"--lifespan","off","--log-level","critical"],cwd=ROOT/"backend",env=pyenv,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL))
        processes.append(subprocess.Popen([str(rust_exe)],cwd=ROOT/"backend-rust",env=rsenv,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL))
        def ready(url,process,label):
            deadline=time.monotonic()+180
            while time.monotonic()<deadline:
                if process.poll() is not None: raise RuntimeError(f"{label} exited with {process.returncode}")
                try:
                    with urllib.request.urlopen(url,timeout=2): return
                except OSError: time.sleep(.25)
            raise RuntimeError(f"{label} failed readiness")
        ready(f"http://127.0.0.1:{py_port}/health",processes[0],"Python"); ready(f"http://127.0.0.1:{rs_port}/health",processes[1],"Rust")
        bases=(f"http://127.0.0.1:{py_port}",f"http://127.0.0.1:{rs_port}"); failures=0
        path=f"/api/v1/purchase/operations/{fixture['operation_id']}/definitive-costs"
        def both(label,method="GET",payload=None,sub="cost-manager-sub",expected=200,company=COMPANY):
            nonlocal failures
            values=[request(base,tokens.get(sub),path,method,payload,company) for base in bases]
            if values[0][0]!=values[1][0] or values[0][0]!=expected or (expected < 400 and values[0][1]!=values[1][1]):
                print(f"FAIL {label}: python={values[0]} rust={values[1]} expected={expected}"); failures+=1
            else: print(f"OK {label}: HTTP {expected}")
            return values
        both("authentication required",sub=None,expected=401)
        both("default costs",sub="cost-reader-sub")
        both("cross-company operation is hidden",sub="other-reader-sub",company=OTHER_COMPANY,expected=404)
        both("write requires tax capability",method="PUT",payload={"ii_value":8},sub="cost-reader-sub",expected=403)
        both("write",method="PUT",payload=fixture["initial_costs"])
        both("invalid numeric write rolls back",method="PUT",payload={"ii_value":"not-a-number"},expected=500)
        both("failed write preserves saved values",sub="cost-reader-sub")
        both("partial update",method="PUT",payload=fixture["partial_update"])
        both("repeat update",method="PUT",payload=fixture["partial_update"])
        both("tenant header mismatch",method="PUT",payload={"ii_value":2},company=OTHER_COMPANY,expected=403)
        audit_values=[]; price_values=[]
        for db in names:
            conn=f"postgresql://postgres@127.0.0.1:{pg_port}/{db}"
            persisted=subprocess.check_output([str(PG_BIN/"psql.exe"),conn,"-Atc",f"SELECT json_build_object('ii_value',ii_value,'ipi_value',ipi_value,'dynamic_costs',dynamic_costs)::text FROM purchase_definitive_cost WHERE operation_id={fixture['operation_id']}"],text=True).strip()
            persisted_json=json.loads(persisted) if persisted else None
            if persisted_json!={"ii_value":12.34,"ipi_value":20.75,"dynamic_costs":{"inspection":7.25,"bank":1.1}}:
                print(f"FAIL persisted {db}: {persisted}"); failures+=1
            audit=subprocess.check_output([str(PG_BIN/"psql.exe"),conn,"-Atc",f"SELECT json_agg(json_build_object('company',company_id,'actor',actor_id,'action',action,'entity_id',entity_id,'label',entity_label_snapshot,'changes',changes_json::jsonb) ORDER BY id)::text FROM audit_events WHERE entity_type='operation_definitive_cost' AND entity_label_snapshot='{fixture['operation_id']}'"],text=True).strip()
            audit_values.append(json.loads(audit) if audit else None)
            totals=subprocess.check_output([str(PG_BIN/"psql.exe"),conn,"-Atc",f"SELECT string_agg(final_total_cost::text,',' ORDER BY id)||'|'||(SELECT final_total_cost::text FROM purchase_order WHERE id=92001) FROM purchase_item WHERE operation_id={fixture['operation_id']}"],text=True).strip()
            price_values.append(totals)
            print(f"{db}: persisted={persisted}; audit={audit}; distributed={totals}")
        if audit_values[0]!=audit_values[1] or len(audit_values[0] or [])!=3 or any(event["action"]!="purchase.definitive_costs_updated" for event in audit_values[0] or []): failures+=1
        if price_values[0]!=price_values[1] or price_values[0]!="10.36,31.08|41.44":
            print(f"FAIL definitive-price distribution differs: {price_values}"); failures+=1
        if failures: return 1
        print("PASS: definitive-cost GET/PUT, tenant/capability isolation, persistence, audit, and landed-cost distribution matched on two disposable PostgreSQL 18 databases.")
        return 0
    finally:
        for process in processes: process.terminate()
        for process in processes:
            try: process.wait(timeout=10)
            except subprocess.TimeoutExpired: process.kill()
        if pg_started: subprocess.run([str(PG_BIN/"pg_ctl.exe"),"-D",str(scratch/"data"),"-m","immediate","stop"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        jwks_server.shutdown(); shutil.rmtree(scratch,ignore_errors=True)

if __name__ == "__main__": raise SystemExit(main())
