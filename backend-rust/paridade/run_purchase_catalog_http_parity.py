"""Compare purchasing product catalog HTTP behavior on disposable PostgreSQL 18."""
from __future__ import annotations
import argparse
import base64, json, os, shutil, socket, subprocess, tempfile, threading, time, urllib.error, urllib.request
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import jwt
from cryptography.hazmat.primitives.asymmetric import rsa
from run_ads_analytics_http_parity import first_difference, sql

ROOT=Path(__file__).resolve().parents[2]
PYTHON=ROOT/"backend"/".venv"/"Scripts"/"python.exe"
PG_BIN=Path(r"C:\Program Files\PostgreSQL\18\bin")
COMPANY="purchase-catalog-parity"; OTHER="purchase-catalog-other"; KID="catalog-parity"
def port():
    with socket.socket() as s: s.bind(("127.0.0.1",0)); return s.getsockname()[1]
def b64(x): return base64.urlsafe_b64encode(x).rstrip(b"=").decode()
def req(base,token,method,path,payload=None,company=COMPANY):
    data=None if payload is None else json.dumps(payload).encode(); headers={"x-company-slug":company,"Content-Type":"application/json"}
    if token: headers["Authorization"]="Bearer "+token
    try:
        with urllib.request.urlopen(urllib.request.Request(base+path,data=data,headers=headers,method=method),timeout=15) as r:
            raw=r.read(); return r.status,json.loads(raw) if raw else None
    except urllib.error.HTTPError as e:
        raw=e.read(); return e.code,json.loads(raw) if raw else None
def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="Use a prebuilt Rust API")
    args = parser.parse_args()
    for exe in ("initdb.exe","pg_ctl.exe","createdb.exe","psql.exe"):
        if not (PG_BIN/exe).is_file(): raise SystemExit(f"PostgreSQL 18 required: {PG_BIN/exe}")
    if not PYTHON.is_file(): raise SystemExit(f"Backend venv missing: {PYTHON}")
    pg,jwks,py,rs=port(),port(),port(),port(); issuer=f"http://127.0.0.1:{jwks}"; key=rsa.generate_private_key(public_exponent=65537,key_size=2048); pub=key.public_key().public_numbers()
    jwks_body=json.dumps({"keys":[{"kty":"RSA","use":"sig","alg":"RS256","kid":KID,"n":b64(pub.n.to_bytes((pub.n.bit_length()+7)//8,"big")),"e":b64(pub.e.to_bytes((pub.e.bit_length()+7)//8,"big"))}]}).encode()
    class Jwks(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200); self.send_header("Content-Type","application/json"); self.send_header("Content-Length",str(len(jwks_body))); self.end_headers(); self.wfile.write(jwks_body)
        def log_message(self,*a): pass
    js=ThreadingHTTPServer(("127.0.0.1",jwks),Jwks); threading.Thread(target=js.serve_forever,daemon=True).start()
    scratch=Path(tempfile.mkdtemp(prefix="pareto-purchase-catalog-")); pg_started=False; processes=[]; log=None; failures=0
    try:
        subprocess.run([str(PG_BIN/"initdb.exe"),"-D",str(scratch/"data"),"-U","postgres","--auth=trust"],check=True,stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN/"pg_ctl.exe"),"-D",str(scratch/"data"),"-o",f"-h 127.0.0.1 -p {pg}","-l",str(scratch/"pg.log"),"start"],check=True,stdout=subprocess.DEVNULL); pg_started=True
        for db in ("catalog_py","catalog_rs"): subprocess.run([str(PG_BIN/"createdb.exe"),"-h","127.0.0.1","-p",str(pg),"-U","postgres",db],check=True)
        urls=tuple(f"postgresql://postgres@127.0.0.1:{pg}/{db}" for db in ("catalog_py","catalog_rs"))
        bootstrap=r'''import asyncio,os
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlmodel import SQLModel
from app.core.database import register_sqlmodel_metadata
register_sqlmodel_metadata()
async def main():
 e=create_async_engine(os.environ['DATABASE_URL'].replace('postgresql://','postgresql+asyncpg://'))
 async with e.begin() as c:
  await c.run_sync(SQLModel.metadata.create_all)
  await c.execute(text('CREATE TABLE "user" (id text primary key,name text,nickname text,image text,email text,role text,is_superuser boolean default false)'))
  await c.execute(text('CREATE TABLE account ("accountId" text,"providerId" text,"userId" text)'))
  await c.execute(text("INSERT INTO companies(id,slug,name,erp_server,erp_database,erp_user,erp_password,erp_driver,schema_name,is_active,created_at) VALUES (1,:slug,'Catalog parity','local','local','local','local','local','public',true,now()),(2,:other,'Catalog other','local','local','local','local','local','public',true,now())"),{'slug':os.environ['CATALOG_COMPANY'],'other':os.environ['CATALOG_OTHER']})
  await c.execute(text("INSERT INTO \"user\"(id,name,email,role,is_superuser) VALUES ('mgr','Manager','m@example.test','viewer',false),('reader','Reader','r@example.test','viewer',false),('other','Other','o@example.test','viewer',false)"))
  await c.execute(text("INSERT INTO account(\"accountId\",\"providerId\",\"userId\") VALUES ('mgr-sub','clerk','mgr'),('reader-sub','clerk','reader'),('other-sub','clerk','other')"))
  await c.execute(text("INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES ('mgr',1,'user',true),('reader',1,'user',true),('other',2,'user',true)"))
  await c.execute(text("INSERT INTO access_capabilities(key,resource,action,is_sensitive,created_at,updated_at) VALUES ('procurement.catalog_manage','procurement','catalog_manage',false,now(),now())"))
  await c.execute(text("INSERT INTO access_roles(id,company_id,slug,name,default_scope,is_system,is_active,created_at,updated_at) VALUES (1,1,'catalog-manager','Manager','company',true,true,now(),now()),(2,2,'catalog-manager','Manager','company',true,true,now(),now())"))
  await c.execute(text("INSERT INTO access_role_capabilities(role_id,capability_id,created_at) SELECT r.id,c.id,now() FROM access_roles r CROSS JOIN access_capabilities c WHERE c.key='procurement.catalog_manage'"))
  await c.execute(text("INSERT INTO user_access_role_assignments(company_id,user_id,role_id,is_active,created_at,updated_at) VALUES (1,'mgr',1,true,now(),now()),(2,'other',2,true,now(),now())"))
  await c.execute(text("INSERT INTO purchase_ncm_tax(company_id,ncm_code,ii_rate,ipi_rate,pis_rate,cofins_rate,icms_rate) VALUES (1,'1234',.1,.2,.03,.04,.17),(2,'1234',.9,.9,.9,.9,.9)"))
 await e.dispose()
asyncio.run(main())'''
        for url,slug,other in zip(urls,(COMPANY,COMPANY),(OTHER,OTHER)):
            env=os.environ.copy()|{"DATABASE_URL":url,"PYTHONPATH":str(ROOT/"backend"),"CATALOG_COMPANY":slug,"CATALOG_OTHER":other}
            subprocess.run([str(PYTHON),"-c",bootstrap],cwd=ROOT/"backend",env=env,check=True)
        now=datetime.now(timezone.utc); tokens={s:jwt.encode({"sub":s,"iss":issuer,"iat":now,"exp":now+timedelta(minutes=20)},key,algorithm="RS256",headers={"kid":KID}) for s in ("mgr-sub","reader-sub","other-sub")}
        pyenv=os.environ.copy()|{"DATABASE_URL":urls[0],"BIND_ADDR":f"127.0.0.1:{py}","CLERK_ISSUER":issuer,"CLERK_JWKS_URL":issuer+"/.well-known/jwks.json","ENV":"test","SECRET_KEY":"fixture","PYTHONPATH":str(ROOT/"backend")}
        rsen=os.environ.copy()|{"DATABASE_URL":urls[1],"BIND_ADDR":f"127.0.0.1:{rs}","CLERK_ISSUER":issuer,"CLERK_JWKS_URL":issuer+"/.well-known/jwks.json","ENV":"test","SECRET_KEY":"fixture"}
        for env in (rsen,):
            if (ROOT/".cargo-vendas").is_dir(): env["CARGO_HOME"]=str(ROOT/".cargo-vendas")
            if (ROOT/".rustup-vendas").is_dir(): env["RUSTUP_HOME"]=str(ROOT/".rustup-vendas")
            env["RUSTUP_TOOLCHAIN"]="nightly-x86_64-pc-windows-gnu"
            # Keep parity builds isolated from a developer's shared target/debug binary.
            env["CARGO_TARGET_DIR"] = str(ROOT / "backend-rust" / "target" / "purchase-catalog-parity")
        if args.rust_bin:
            rust_binary = args.rust_bin.resolve(strict=True)
        else:
            subprocess.run(["cargo","build","--locked","--offline","--bin","pareto-sales-api"],cwd=ROOT/"backend-rust",env=rsen,check=True)
            rust_binary = Path(rsen["CARGO_TARGET_DIR"]) / "debug" / "pareto-sales-api.exe"
        log=(scratch/"rust.log").open("w",encoding="utf-8")
        processes.append(subprocess.Popen([str(PYTHON),"-m","uvicorn","app.main:app","--host","127.0.0.1","--port",str(py),"--lifespan","off","--log-level","critical"],cwd=ROOT/"backend",env=pyenv,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL))
        processes.append(subprocess.Popen([str(rust_binary)],cwd=ROOT/"backend-rust",env=rsen,stdout=log,stderr=log)); bases=(f"http://127.0.0.1:{py}",f"http://127.0.0.1:{rs}")
        for base,proc in zip(bases,processes):
            for _ in range(180):
                if proc.poll() is not None: raise RuntimeError("API process exited: "+(scratch/"rust.log").read_text(errors="replace")[-3000:])
                try: urllib.request.urlopen(base+"/health",timeout=1); break
                except OSError: time.sleep(.25)
        def check(label,method,path,status,payload=None,sub="mgr-sub",company=COMPANY):
            nonlocal failures
            a=req(bases[0],tokens.get(sub),method,path,payload,company); b=req(bases[1],tokens.get(sub),method,path,payload,company)
            if a[0]!=b[0] or b[0]!=status: print(f"FAIL {label}: Python={a} Rust={b}"); failures+=1
            elif status < 300 and (difference := first_difference(a[1], b[1])):
                print(f"FAIL {label}: {difference}")
                failures += 1
            else: print(f"OK {label} HTTP {status}")
            if b[0] >= 500 and log:
                log.flush()
                print("Rust server log:", (scratch/"rust.log").read_text(errors="replace")[-4000:])
            return b[1]
        path="/api/v1/purchase/products/catalog"
        check("anonymous read", "GET",path,401,sub=None)
        check("reader cannot mutate","POST",path,403,payload={"product_name":"No","ncm_code":"1234","quantity":1},sub="reader-sub")
        check("other tenant cannot see catalog","GET",path,200,sub="other-sub",company=OTHER)
        single=check("create single item ignores variants","POST",path,201,payload={"product_name":"Single Product","ncm_code":"1234","quantity":2,"unit_fob":4,"voltage_mode":"single","variants":[{"voltage":"127V","quantity":2,"fob_unit_price":4,"selling_price":10,"sku":"S-127"}]})
        if not isinstance(single,dict) or "id" not in single: return failures or 1
        if single.get("quantity")!=2 or single.get("variants")!=[] or single.get("total_fob")!=8: print("FAIL single item variant handling/defaults",single); failures+=1
        check("delete single standalone item","DELETE",path+f"/{single['id']}",204)
        payload={"product_name":"Dual Product","product_code":"DP","product_sku":"DP-01","ncm_code":"1234","quantity":8,"unit_fob":10,"unit_exw":8,"quantity_per_carton":2,"carton_length":10,"carton_width":20,"carton_height":30,"voltage_mode":"dual","variants":[{"voltage":"127V","quantity":3,"fob_unit_price":10.25,"selling_price":100,"sku":"DP-127"},{"voltage":"220V","quantity":5,"fob_unit_price":11.5,"selling_price":120,"sku":"DP-220"}]}
        created=check("create dual catalog item","POST",path,201,payload=payload)
        if not isinstance(created,dict) or "id" not in created: return failures or 1
        item_id=created["id"]
        check("GET includes company item and variants","GET",path,200)
        variant={"voltage":"127V","quantity":2,"fob_unit_price":12,"selling_price":110,"sku":"DP-127R"}
        partial=check("replace variants without resending voltage mode","PUT",path+f"/{item_id}",200,{"variants":[variant]})
        assert partial["quantity"] == 8 and len(partial["variants"]) == 1, partial
        updated=check("update item and aggregate dual variants","PUT",path+f"/{item_id}",200,{"product_name":"Dual Revised","voltage_mode":"dual","variants":[variant]})
        if updated.get("quantity")!=2 or updated.get("ii_tax_rate")!=.1 or len(updated.get("variants",[]))!=1: print("FAIL persisted update aggregation/NCM/variants",updated); failures+=1
        check("company isolation on update","PUT",path+f"/{item_id}",404,{"product_name":"stolen"},sub="other-sub",company=OTHER)
        check("company isolation on delete","DELETE",path+f"/{item_id}",404,sub="other-sub",company=OTHER)
        check("delete standalone item and variants","DELETE",path+f"/{item_id}",204)
        listed=check("delete is persisted and does not reappear","GET",path,200)
        if any(p.get("id")==item_id or p.get("product_name")=="Dual Revised" for p in listed): print("FAIL deleted item resurfaced",listed); failures+=1
        check("repeat delete missing","DELETE",path+f"/{item_id}",404)
        for name, url in zip(("Python", "Rust"), urls):
            remaining = sql(url, "SELECT (SELECT count(*) FROM purchase_item),(SELECT count(*) FROM purchase_item_variant)")
            audit = sql(url, "SELECT action,actor_id,count(*) FROM audit_events WHERE company_id=1 AND action LIKE 'purchase.catalog_item_%' GROUP BY action,actor_id ORDER BY action,actor_id")
            expected = "purchase.catalog_item_created|mgr|2\npurchase.catalog_item_deleted|mgr|2\npurchase.catalog_item_updated|mgr|2"
            if remaining.split("|")[0] != "0" or (name == "Rust" and remaining != "0|0") or audit != expected:
                print(f"FAIL {name} persisted catalog rows or audit: {remaining!r}; {audit!r}")
                failures += 1
            else:
                print(f"OK {name}: six audit events and no standalone items; remaining variants={remaining.split('|')[1]}")
        print(f"Catalog parity complete; failures={failures}"); return failures
    finally:
        for p in processes:
            if p.poll() is None: p.terminate(); p.wait(timeout=10)
        if log: log.close()
        js.shutdown()
        if pg_started: subprocess.run([str(PG_BIN/"pg_ctl.exe"),"-D",str(scratch/"data"),"-m","immediate","stop"],check=False,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        shutil.rmtree(scratch,ignore_errors=True)
if __name__=="__main__": raise SystemExit(main())
