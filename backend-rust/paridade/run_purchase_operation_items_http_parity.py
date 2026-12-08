"""Compare operation item create/update/delete over HTTP on disposable PostgreSQL 18."""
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
FIXTURE = Path(__file__).parent / "fixtures" / "purchase_operation_items.json"
COMPANY, OTHER_COMPANY = "operation-items", "operation-items-other"
KID = "pareto-operation-items-parity"


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def request(base, token, path, method="GET", payload=None, company=COMPANY):
    raw = None if payload is None else json.dumps(payload).encode()
    headers = {"x-company-slug": company, "Content-Type": "application/json", "x-request-id": "operation-items-parity"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(base + path, data=raw, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=20) as response:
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
  await c.execute(text("INSERT INTO companies(id,slug,name,erp_server,erp_database,erp_user,erp_password,erp_driver,schema_name,is_active,created_at) VALUES (1,:slug,'Items','local','local','local','local','local','public',true,now()),(2,:other,'Other','local','local','local','local','local','public',true,now())"), {'slug':os.environ['PURCHASE_COMPANY'],'other':os.environ['PURCHASE_OTHER_COMPANY']})
  await c.execute(text("INSERT INTO \"user\"(id,name,email,role,is_superuser) VALUES ('item-manager','Manager','manager@example.test','viewer',false),('item-reader','Reader','reader@example.test','viewer',false),('other-reader','Other','other@example.test','viewer',false)"))
  await c.execute(text("INSERT INTO account(\"accountId\",\"providerId\",\"userId\") VALUES ('item-manager-sub','clerk','item-manager'),('item-reader-sub','clerk','item-reader'),('other-reader-sub','clerk','other-reader')"))
  await c.execute(text("INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES ('item-manager',1,'user',true),('item-reader',1,'user',true),('other-reader',2,'user',true)"))
  await c.execute(text("INSERT INTO access_capabilities(key,resource,action,is_sensitive,created_at,updated_at) VALUES ('procurement.operations_manage','procurement','operations_manage',false,now(),now())"))
  await c.execute(text("INSERT INTO access_roles(id,company_id,slug,name,default_scope,is_system,is_active,created_at,updated_at) VALUES (1,1,'item-manager','Manager','company',true,true,now(),now())"))
  await c.execute(text("INSERT INTO access_role_capabilities(role_id,capability_id,created_at) SELECT 1,id,now() FROM access_capabilities WHERE key='procurement.operations_manage'"))
  await c.execute(text("INSERT INTO user_access_role_assignments(company_id,user_id,role_id,is_active,created_at,updated_at) VALUES (1,'item-manager',1,true,now(),now())"))
 from sqlmodel.ext.asyncio.session import AsyncSession
 from app.modules.purchase.models import ImportOperation, OperationDefinitiveCost, PurchaseOrder
 async with AsyncSession(engine) as s:
  for company_id, op_id in ((1,93001),(2,93002),(1,93003)):
   s.add(ImportOperation(id=op_id,company_id=company_id,name='Items fixture',calculation_mode='preco_definitivo'))
  await s.flush()
  for company_id, op_id, order_id in ((1,93001,94001),(2,93002,94002),(1,93003,94003)):
   s.add(PurchaseOrder(id=order_id,company_id=company_id,operation_id=op_id,name='Container fixture'))
  s.add(OperationDefinitiveCost(operation_id=93001,ii_value=200,dynamic_costs={'terminal':50}))
  await s.commit()
 await engine.dispose()
asyncio.run(main())'''
    env = os.environ.copy()
    env.update(DATABASE_URL=pg_url, PURCHASE_COMPANY=COMPANY, PURCHASE_OTHER_COMPANY=OTHER_COMPANY, PYTHONPATH=str(ROOT / "backend"))
    subprocess.run([str(PYTHON), "-c", script], cwd=ROOT / "backend", env=env, check=True)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    rebuild = parser.add_mutually_exclusive_group()
    rebuild.add_argument("--reuse-built-binary", action="store_true")
    rebuild.add_argument("--rust-bin", type=Path, help="Use an integrated Rust binary copied away from Cargo's output")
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
    scratch=Path(tempfile.mkdtemp(prefix="pareto-operation-items-parity-")); pg_started=False; processes=[]
    try:
        subprocess.run([str(PG_BIN/"initdb.exe"),"-D",str(scratch/"data"),"-U","postgres","--auth=trust"],check=True,stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN/"pg_ctl.exe"),"-D",str(scratch/"data"),"-o",f"-h 127.0.0.1 -p {pg_port}","-l",str(scratch/"postgres.log"),"start"],check=True,stdout=subprocess.DEVNULL); pg_started=True
        names=("operation_items_python","operation_items_rust")
        for name in names: subprocess.run([str(PG_BIN/"createdb.exe"),"-h","127.0.0.1","-p",str(pg_port),"-U","postgres",name],check=True)
        urls=tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in names)
        for url in urls: bootstrap(url)
        now=datetime.now(timezone.utc); subjects=("item-manager-sub","item-reader-sub","other-reader-sub")
        tokens={sub:jwt.encode({"sub":sub,"iss":issuer,"iat":now,"exp":now+timedelta(minutes=30)},key,algorithm="RS256",headers={"kid":KID}) for sub in subjects}
        common=os.environ.copy(); common.update(CLERK_ISSUER=issuer,CLERK_JWKS_URL=issuer+"/.well-known/jwks.json",ENV="test",SECRET_KEY="items-parity-only")
        pyenv=common|{"DATABASE_URL":urls[0],"BIND_ADDR":f"127.0.0.1:{py_port}","PYTHONPATH":str(ROOT/"backend")}
        rsenv=common|{"DATABASE_URL":urls[1],"BIND_ADDR":f"127.0.0.1:{rs_port}"}
        rust_exe = (args.rust_bin or ROOT/"backend-rust"/"target"/"debug"/"pareto-sales-api.exe").resolve()
        if not (args.reuse_built_binary or args.rust_bin):
            subprocess.run(["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"],
                           cwd=ROOT/"backend-rust", env=rsenv, check=True)
        if not rust_exe.is_file():
            raise SystemExit(f"Missing integrated Rust binary: {rust_exe}")
        processes.append(subprocess.Popen([str(PYTHON),"-m","uvicorn","app.main:app","--host","127.0.0.1","--port",str(py_port),"--lifespan","off","--log-level","critical"],cwd=ROOT/"backend",env=pyenv,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL))
        with (scratch/"rust.log").open("w", encoding="utf-8") as log:
            processes.append(subprocess.Popen([str(rust_exe)],cwd=ROOT/"backend-rust",env=rsenv,stdout=log,stderr=log))
        def ready(url, process, label):
            deadline=time.monotonic()+180
            while time.monotonic()<deadline:
                if process.poll() is not None: raise RuntimeError(f"{label} exited with {process.returncode}")
                try:
                    with urllib.request.urlopen(url,timeout=2): return
                except OSError: time.sleep(.25)
            raise RuntimeError(f"{label} failed readiness")
        ready(f"http://127.0.0.1:{py_port}/health",processes[0],"Python"); ready(f"http://127.0.0.1:{rs_port}/health",processes[1],"Rust")
        bases=(f"http://127.0.0.1:{py_port}",f"http://127.0.0.1:{rs_port}"); path=f"/api/v1/purchase/operations/{fixture['operation_id']}/items"; failures=0
        def both(label, method="GET", suffix="", payload=None, sub="item-manager-sub", expected=200, company=COMPANY, route=path):
            nonlocal failures
            values=[request(base,tokens.get(sub),route+suffix,method,payload,company) for base in bases]
            statuses=[value[0] for value in values]
            if statuses[0]!=statuses[1] or statuses[0]!=expected:
                print(f"FAIL {label}: Python={statuses[0]} Rust={statuses[1]} expected={expected}")
                for side, (status, body) in zip(("Python", "Rust"), values):
                    if status != expected: print(f"  {side}: {str(body)[:400]}")
                failures+=1
            else: print(f"OK {label}: HTTP {expected}")
            return values
        both("authentication required",method="POST",payload=fixture["create"],sub=None,expected=401)
        both("write capability required",method="POST",payload=fixture["create"],sub="item-reader-sub",expected=403)
        both("unauthorized company", method="POST", payload=fixture["create"], company=OTHER_COMPANY, expected=403)
        both("operation from other company", method="POST", payload=fixture["create"], expected=404,
             route=f"/api/v1/purchase/operations/{fixture['other_operation_id']}/items")
        created=both("create variants",method="POST",payload=fixture["create"])
        ids=[]
        for code, value in created:
            if code == 200 and isinstance(value,dict): ids.append(value.get("id"))
        if len(ids)!=2 or not all(ids) or ids[0] != ids[1]:
            print((scratch/"rust.log").read_text(encoding="utf-8", errors="replace")[-3000:])
            return 1
        item_id=ids[0]
        def projected(item, *, include_unit_exw=True):
            fields = ("id", "product_name", "product_code", "product_sku", "ncm_code", "description",
                      "operation_id", "order_id", "quantity", "quantity_per_carton", "carton_quantity",
                      "unit_fob", "total_fob", "sale_price", "voltage_mode")
            if include_unit_exw:
                fields += ("unit_exw",)
            variants = ("voltage", "quantity", "fob_unit_price", "selling_price", "sku")
            return ({field: item[field] for field in fields},
                    [{field: variant[field] for field in variants} for variant in item["variants"]])
        if projected(created[0][1], include_unit_exw=False) != projected(created[1][1], include_unit_exw=False):
            print("FAIL created inputs/subtotals/variants:", [projected(value) for _, value in created])
            failures += 1
        if (created[0][1]["unit_exw"], created[1][1]["unit_exw"]) != (11.0, 3.75):
            print("FAIL expected EXW values in create responses:", [value["unit_exw"] for _, value in created])
            failures += 1
        else:
            print("DIFFERENCE POST EXW: Python echoes the input; Rust responds with the recalculated value.")
        both("cross-operation item hidden", method="PATCH", suffix=f"/{item_id}", payload={"description":"no"},
             expected=404, route="/api/v1/purchase/operations/93003/items")
        both("denied update", method="PATCH", suffix=f"/{item_id}", payload={"product_name":"Denied"},
             sub="item-reader-sub", expected=403)
        updates = both("patch variants and move to container", method="PATCH", suffix=f"/{item_id}",
                       payload=fixture["patch"] | {"voltage_mode": "dual", "order_id": 94001})
        if all(status == 200 for status, _ in updates) and projected(updates[0][1]) != projected(updates[1][1]):
            print("FAIL updated inputs/subtotals/variants:", [projected(value) for _, value in updates])
            failures += 1
        order_fob = tuple(subprocess.check_output(
            [str(PG_BIN/"psql.exe"), url, "-Atc", "SELECT total_products_value FROM purchase_order WHERE id=94001"],
            text=True).strip() for url in urls)
        if order_fob != ("125.00", "125.00"):
            print("FAIL container FOB after item movement:", order_fob)
            failures += 1
        landed = tuple(subprocess.check_output(
            [str(PG_BIN/"psql.exe"), url, "-Atc", f"""SELECT unit_exw,total_exw,final_total_cost,unit_import_cost
                FROM purchase_item WHERE id={item_id}"""], text=True).strip() for url in urls)
        if landed != ("3.7500|37.50|250.00|25.0000",)*2:
            print("FAIL recalculated EXW and definitive cost:", landed)
            failures += 1
        else:
            print("OK persisted definitive cost R$250.00 and R$25.00 per unit in both APIs")
        invalid_variants = [fixture["patch"]["variants"][0], {"voltage": "220V", "quantity": "invalid"}]
        both("invalid variant rejected without replacing the previous variants", method="PATCH", suffix=f"/{item_id}",
             payload={"voltage_mode": "dual", "variants": invalid_variants}, expected=422)
        status, body = request(bases[1], tokens["item-manager-sub"], path+f"/{item_id}",
                               "PATCH", {"order_id": 94002})
        if status != 404:
            print(f"FAIL cross-company container rejected: {status} {body}")
            failures += 1
        else:
            print("OK Rust rejects moves to a container in another company")
        second = both("create second item before deleting it", method="POST", payload=fixture["create"])
        if any(status != 200 for status, _ in second) or second[0][1]["id"] != second[1][1]["id"]:
            return 1
        delete_id = second[0][1]["id"]
        both("detach while keeping catalog",method="DELETE",suffix=f"/{item_id}?keep_in_catalog=true",expected=204)
        both("delete item and variants",method="DELETE",suffix=f"/{delete_id}",expected=204)
        audit_history = []
        for db_name in names:
            conn=f"postgresql://postgres@127.0.0.1:{pg_port}/{db_name}"
            state=subprocess.check_output([str(PG_BIN/"psql.exe"),conn,"-Atc",f"SELECT count(*)||'|'||count(*) FILTER (WHERE operation_id IS NULL AND order_id IS NULL) FROM purchase_item WHERE id={item_id}; SELECT string_agg(quantity::text, ',' ORDER BY voltage) FROM purchase_item_variant WHERE item_id={item_id}; SELECT count(*) FROM purchase_item WHERE id={delete_id}; SELECT count(*) FROM purchase_item_variant WHERE item_id={delete_id};"],text=True).strip()
            if state!="1|1\n5,5\n0\n0": print("FAIL persisted delete/detach/variant state",db_name,state); failures+=1
            query = """SELECT jsonb_agg(jsonb_build_array(action,actor_id,entity_id,changes_json::jsonb) ORDER BY id)
                       FROM audit_events WHERE entity_type='purchase_item' AND company_id=1"""
            audit_history.append(json.loads(subprocess.check_output(
                [str(PG_BIN/"psql.exe"), conn, "-Atc", query], text=True).strip()))
            print(f"{db_name}: detached/deleted rows and audit persisted")
        if audit_history[0] != audit_history[1] or len(audit_history[0]) != 5:
            print("FAIL audit contents:", audit_history)
            failures += 1
        subprocess.run([str(PG_BIN/"psql.exe"), urls[1], "-v", "ON_ERROR_STOP=1", "-q", "-c",
                        """CREATE FUNCTION fail_purchase_item_audit() RETURNS trigger LANGUAGE plpgsql AS $$
                             BEGIN RAISE EXCEPTION 'local purchase audit fixture failure'; END $$;
                           CREATE TRIGGER fail_purchase_item_audit BEFORE INSERT ON audit_events
                             FOR EACH ROW EXECUTE FUNCTION fail_purchase_item_audit();"""], check=True)
        rejected = request(bases[1], tokens["item-manager-sub"], path, "POST",
                           fixture["create"] | {"product_name": "Rollback fixture"})
        state = subprocess.check_output([str(PG_BIN/"psql.exe"), urls[1], "-Atc",
                                         "SELECT count(*) FROM purchase_item; SELECT count(*) FROM purchase_item_variant;"],
                                        text=True).strip()
        if rejected[0] != 500 or state != "1\n2":
            print(f"FAIL Rust audit rollback: {rejected[0]}, item/variant counts {state}")
            failures += 1
        else:
            print("OK Rust rolls back the new item and both variants when audit fails")
        if failures:
            print((scratch/"rust.log").read_text(encoding="utf-8", errors="replace")[-3000:])
            return 1
        print("PASS: operation-item POST/PATCH/DELETE, authorization, variants, subtotals, definitive costs, audit and rollback. Full channel profitability is outside this comparison.")
        return 0
    finally:
        for process in processes: process.terminate()
        for process in processes:
            try: process.wait(timeout=10)
            except subprocess.TimeoutExpired: process.kill()
        if pg_started: subprocess.run([str(PG_BIN/"pg_ctl.exe"),"-D",str(scratch/"data"),"-m","immediate","stop"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        jwks_server.shutdown(); shutil.rmtree(scratch,ignore_errors=True)

if __name__ == "__main__": raise SystemExit(main())
