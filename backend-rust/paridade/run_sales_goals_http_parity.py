"""Exercise sales-goal HTTP parity against Python and Rust on disposable PostgreSQL 18."""
from __future__ import annotations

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
COMPANY = "sales-goals-parity"
ISSUER = ""
KID = "pareto-sales-goals-parity"


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def request(base: str, token: str, path: str, method="GET", payload=None, company=COMPANY):
    raw = None if payload is None else json.dumps(payload).encode()
    headers={"x-company-slug":company,"Content-Type":"application/json","x-request-id":"sales-goals-parity"}
    if token:headers["Authorization"]=f"Bearer {token}"
    req = urllib.request.Request(base + path, data=raw, method=method, headers=headers)
    try:
        response = urllib.request.urlopen(req, timeout=20)
    except urllib.error.HTTPError as error:
        body = error.read()
        return error.code, json.loads(body) if body else None
    with response:
        body = response.read()
        return response.status, json.loads(body) if body else None


def wait_ready(url: str, process: subprocess.Popen, label: str, log: Path):
    deadline = time.monotonic() + 180
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError(f"{label} exited ({process.returncode}): {log.read_text(errors='replace')[-4000:]}")
        try:
            with urllib.request.urlopen(url, timeout=2):
                return
        except OSError:
            time.sleep(.25)
    raise RuntimeError(f"{label} did not become ready")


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
        await c.execute(text("INSERT INTO companies(id,slug,name,erp_server,erp_database,erp_user,erp_password,erp_driver,schema_name,is_active,created_at) VALUES (1,:slug,'Goal parity','local','local','local','local','local','public',true,now()),(2,'other-goals','Other','local','local','local','local','local','public',true,now())"),{'slug':os.environ['GOAL_COMPANY']})
        await c.execute(text("INSERT INTO \"user\"(id,name,email,role,is_superuser) VALUES ('goal-admin','Goal Admin','goal-admin@example.test','admin',false),('goal-manager','Goal Manager','goal-manager@example.test','sales',false),('goal-reader','Goal Reader','goal-reader@example.test','sales',false)"))
        await c.execute(text("INSERT INTO account(\"accountId\",\"providerId\",\"userId\") VALUES ('goal-admin-sub','clerk','goal-admin'),('goal-manager-sub','clerk','goal-manager'),('goal-reader-sub','clerk','goal-reader')"))
        await c.execute(text("INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES ('goal-admin',1,'admin',true),('goal-manager',1,'user',false),('goal-reader',1,'user',false)"))
        await c.execute(text("INSERT INTO access_capabilities(key,resource,action,is_sensitive,created_at,updated_at) VALUES ('sales.goals_manage','sales','goals_manage',false,now(),now()),('sales.goals_activity','sales','goals_activity',false,now(),now())"))
        await c.execute(text("INSERT INTO access_roles(id,company_id,slug,name,default_scope,is_system,is_active,created_at,updated_at) VALUES (1,1,'goal-manager','Goal Manager','company',true,true,now(),now()),(2,1,'goal-reader','Goal Reader','team',true,true,now(),now())"))
        await c.execute(text("INSERT INTO teams(id,name,description,created_at) VALUES (1,'Goal Team','Team-scoped permission test',now())"))
        await c.execute(text("INSERT INTO organization_team_memberships(company_id,team_id,user_id,membership_role,authority_level,is_active,starts_at,ends_at,created_at,updated_at) VALUES (1,1,'goal-manager','member','execution',true,NULL,NULL,now(),now()),(1,1,'goal-reader','member','execution',true,NULL,NULL,now(),now())"))
        await c.execute(text("INSERT INTO access_role_capabilities(role_id,capability_id,created_at) SELECT r.id,c.id,now() FROM access_roles r CROSS JOIN access_capabilities c WHERE r.id IN (1,2)"))
        await c.execute(text("INSERT INTO user_access_role_assignments(company_id,user_id,role_id,is_active,created_at,updated_at) VALUES (1,'goal-manager',1,true,now(),now()),(1,'goal-reader',2,true,now(),now())"))
        await c.execute(text("INSERT INTO app_config(company_id,key,value) VALUES (1,'tax_percent','0'),(1,'marketplace_SHOPEE_difal','0'),(1,'marketplace_SHOPEE_commission','0'),(1,'marketplace_SHOPEE_freight','0')"))
        await c.execute(text("INSERT INTO inventory(company_id,material_id,product_name,sku,quantity,reserved,cost_price,synced_at) VALUES (1,7001,'Goal Widget','SKU-GOAL',10,0,10,now()),(2,7001,'Other Widget','SKU-GOAL',10,0,10,now())"))
        await c.execute(text("INSERT INTO sales(company_id,erp_order_id,issue_date,freight_value,total_value,total_cost,channel,status,items_count,items) VALUES (1,7001,'2026-01-12',0,60,20,'SHOPEE','entregue',3,'[]'),(2,7001,'2026-01-12',0,999,0,'SHOPEE','entregue',1,'[]')"))
        await c.execute(text("INSERT INTO sale_items(sale_id,company_id,code,name,quantity,price,cost,real_commission) SELECT id,company_id,'SKU-GOAL','Goal Widget',3,20,10,0 FROM sales"))
        await c.execute(text("INSERT INTO sop_sheets(id,company_id,name,start_year,start_month,end_year,end_month,display_order,created_at,updated_at) VALUES (1,1,'Goals sheet',2026,1,2026,12,1,now(),now()),(2,2,'Other sheet',2026,1,2026,12,1,now(),now())"))
        await c.execute(text("INSERT INTO sop_sheet_products(sheet_id,material_id,initial_stock,display_order,created_at) VALUES (1,7001,0,1,now()),(2,7001,0,1,now())"))
        await c.execute(text("INSERT INTO sop_targets(company_id,material_id,year,month,target_qty,target_price,planned_purchase_qty,created_at,updated_at) VALUES (1,7001,2026,2,7,20,0,now(),now()),(2,7001,2026,2,999,20,0,now(),now())"))
    await engine.dispose()
asyncio.run(main())'''
    env=os.environ.copy();env.update(DATABASE_URL=pg_url,GOAL_COMPANY=COMPANY,PYTHONPATH=str(ROOT/"backend"))
    subprocess.run([str(PYTHON),"-c",script],cwd=ROOT/"backend",env=env,check=True)


def comparable(value):
    if isinstance(value, dict):
        return {k: comparable(v) for k,v in value.items() if k not in {"created_at","updated_at"}}
    if isinstance(value, list): return [comparable(v) for v in value]
    return value


def main() -> int:
    global ISSUER
    if not PYTHON.is_file() or any(not (PG_BIN/x).is_file() for x in ("initdb.exe","pg_ctl.exe","createdb.exe")):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")
    pg_port,jwks_port,py_port,rs_port=(free_port() for _ in range(4));ISSUER=f"http://127.0.0.1:{jwks_port}";jwks_url=ISSUER+"/.well-known/jwks.json"
    key=rsa.generate_private_key(public_exponent=65537,key_size=2048);numbers=key.public_key().public_numbers()
    jwks=json.dumps({"keys":[{"kty":"RSA","use":"sig","alg":"RS256","kid":KID,"n":b64url(numbers.n.to_bytes((numbers.n.bit_length()+7)//8,"big")),"e":b64url(numbers.e.to_bytes((numbers.e.bit_length()+7)//8,"big"))}]}).encode()
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200 if self.path=="/.well-known/jwks.json" else 404);self.send_header("Content-Type","application/json");self.send_header("Content-Length",str(len(jwks)));self.end_headers()
            if self.path=="/.well-known/jwks.json":self.wfile.write(jwks)
        def log_message(self,*_):pass
    jwks_server=ThreadingHTTPServer(("127.0.0.1",jwks_port),Handler);threading.Thread(target=jwks_server.serve_forever,daemon=True).start()
    scratch=Path(tempfile.mkdtemp(prefix="pareto-goals-parity-"));pg_started=False;processes=[];failures=0
    try:
        subprocess.run([str(PG_BIN/"initdb.exe"),"-D",str(scratch/"data"),"-U","postgres","--auth=trust"],check=True,stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN/"pg_ctl.exe"),"-D",str(scratch/"data"),"-o",f"-h 127.0.0.1 -p {pg_port}","-l",str(scratch/"postgres.log"),"start"],check=True,stdout=subprocess.DEVNULL);pg_started=True
        names=("goals_python","goals_rust")
        for name in names:subprocess.run([str(PG_BIN/"createdb.exe"),"-h","127.0.0.1","-p",str(pg_port),"-U","postgres",name],check=True)
        urls=tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{n}" for n in names)
        for url in urls:bootstrap(url)
        now=datetime.now(timezone.utc);tokens={sub:jwt.encode({"sub":sub,"iss":ISSUER,"iat":now,"exp":now+timedelta(minutes=30)},key,algorithm="RS256",headers={"kid":KID}) for sub in ("goal-admin-sub","goal-manager-sub","goal-reader-sub")}
        common=os.environ.copy();common.update(CLERK_ISSUER=ISSUER,CLERK_JWKS_URL=jwks_url,ENV="test",SECRET_KEY="goals-parity-only")
        pyenv=common|{"DATABASE_URL":urls[0],"BIND_ADDR":f"127.0.0.1:{py_port}","PYTHONPATH":str(ROOT/"backend")};rsenv=common|{"DATABASE_URL":urls[1],"BIND_ADDR":f"127.0.0.1:{rs_port}"}
        rust_log=scratch/"rust.log";log_handle=rust_log.open("w",encoding="utf-8")
        cargo_home=ROOT/".cargo-vendas";rustup_home=ROOT/".rustup-vendas"
        if cargo_home.is_dir():rsenv["CARGO_HOME"]=str(cargo_home)
        if rustup_home.is_dir():rsenv["RUSTUP_HOME"]=str(rustup_home)
        subprocess.run(["cargo","build","--locked","--offline","--bin","pareto-sales-api"],cwd=ROOT/"backend-rust",env=rsenv,check=True)
        rust_exe=ROOT/"backend-rust"/"target"/"debug"/"pareto-sales-api.exe"
        processes.append(subprocess.Popen([str(PYTHON),"-m","uvicorn","app.main:app","--host","127.0.0.1","--port",str(py_port),"--lifespan","off","--log-level","critical"],cwd=ROOT/"backend",env=pyenv,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL))
        processes.append(subprocess.Popen([str(rust_exe)],cwd=ROOT/"backend-rust",env=rsenv,stdout=log_handle,stderr=log_handle))
        wait_ready(f"http://127.0.0.1:{py_port}/health",processes[0],"Python",scratch/"python.log");wait_ready(f"http://127.0.0.1:{rs_port}/health",processes[1],"Rust",rust_log)
        bases=(f"http://127.0.0.1:{py_port}",f"http://127.0.0.1:{rs_port}");admin=tokens["goal-admin-sub"];manager=tokens["goal-manager-sub"]
        def both(label,path,method="GET",payload=None,token=admin,expected=200,company=COMPANY):
            nonlocal failures
            py=request(bases[0],token,path,method,payload,company);rs=request(bases[1],token,path,method,payload,company)
            if py[0]!=rs[0] or comparable(py[1])!=comparable(rs[1]):
                print(f"DIFF {label}: Python={py} Rust={rs}");failures+=1
            elif py[0]!=expected:print(f"FAIL {label}: HTTP {py[0]} expected {expected}: {py[1]}");failures+=1
            else:print(f"OK {label}: HTTP {py[0]}")
            return py
        base="/api/v1/sales/goals";period=base+"/2026/1";feb=base+"/2026/2"
        both("period listing requires authentication",base+"/periods/2026/2",token=None,expected=401)
        both("goal cycles require authentication",base+"/cycles",token=None,expected=401)
        both("goal absent",period)
        both("company access denied",period,token=admin,expected=403,company="other-goals")
        both("period listing",base+"/periods/2026/2")
        both("empty performance",base+"/performance/2026/2")
        preview=both("SOP preview",base+"/sop-preview/2026/2?sheet_id=1")
        if preview[1]["total_target_volume"]!=7 or preview[1]["projected_revenue"]!=112 or preview[1]["matched_skus_count"]!=1:
            print(f"FAIL SOP preview values: {preview[1]}");failures+=1
        both("cross-company S&OP sheet is hidden",base+"/sop-preview/2026/2?sheet_id=2")
        both("permission denied",period,"POST",{"products":[],"status":"draft"},tokens["goal-reader-sub"],403)
        both("activity permission denied",base+"/logs/2026/2","POST",{"description":"must not persist"},tokens["goal-reader-sub"],403)
        both("initial goal create",period,"POST",{"products":[{"product_code":"SKU-GOAL","product_name":"Goal Widget","weekly_config":[{"period":294,"volume":3,"price":20},{"period":295,"volume":2,"price":30}]}],"status":"draft"},manager)
        saved=both("goal read after create",period,token=admin)
        if saved[1]["goal"]["target_revenue"]!=120 or saved[1]["goal"]["target_items"]!=5:print(f"FAIL persisted totals {saved[1]['goal']}");failures+=1
        both("repeat upsert",period,"POST",{"products":[{"product_code":"SKU-GOAL","product_name":"Goal Widget","weekly_config":[{"period":294,"volume":4,"price":22},{"period":295,"volume":2,"price":30}]}],"status":"active"},manager)
        repeated=both("goal read after repeat",period,token=admin)
        if repeated[1]["goal"]["status"]!="active" or repeated[1]["goal"]["target_revenue"]!=148 or repeated[1]["goal"]["target_items"]!=6:
            print(f"FAIL repeated upsert values: {repeated[1]['goal']}");failures+=1
        for label,url in zip(("Python","Rust"),urls):
            count=subprocess.run([str(PG_BIN/"psql.exe"),url,"-At","-c","SELECT count(*) || ':' || (SELECT count(*) FROM goal_products WHERE goal_id=(SELECT id FROM smart_goals WHERE company_id=1 AND year=2026 AND month=1)) FROM smart_goals WHERE company_id=1 AND year=2026 AND month=1"],check=True,capture_output=True,text=True).stdout.strip()
            if count!="1:1":print(f"FAIL repeated upsert duplicated rows {label}: {count}");failures+=1
        cycles=both("cycles",base+"/cycles")
        if len(cycles[1])!=1 or cycles[1][0]["target_revenue"]!=148 or cycles[1][0]["target_items"]!=6:
            print(f"FAIL cycles totals: {cycles[1]}");failures+=1
        context=both("context",base+"/context/2026/2")
        if context[1]["products"]!=[{"product_code":"SKU-GOAL","last_month_sales":3,"last_month_goal":6,"success_rate":50.0}]:
            print(f"FAIL context values: {context[1]}");failures+=1
        progress=both("progress",base+"/progress/2026/1")
        if (progress[1]["total_target_volume"],progress[1]["total_sold_volume"],progress[1]["total_actual_revenue"],progress[1]["total_actual_margin_brl"],progress[1]["progress_pct"])!=(6,3,60.0,30.0,50):
            print(f"FAIL progress values: {progress[1]}");failures+=1
        performance=both("performance",base+"/performance/2026/1")
        period_perf=performance[1]["products"][0]["periods"][0]
        if (period_perf["period"],period_perf["plan_vol"],period_perf["real_vol"],period_perf["real_price"],period_perf["margin_brl"],period_perf["margin_percent"],period_perf["status"])!=(294,4,3,20.0,10.0,50.0,"warning"):
            print(f"FAIL performance values: {period_perf}");failures+=1
        activity=both("automatic activity logs",base+"/logs/2026/1?sku=SKU-GOAL")
        if len(activity[1])!=2 or activity[1][0]["action_type"]!="price_change" or activity[1][1]["old_value"]!="5":
            print(f"FAIL automatic activity values: {activity[1]}");failures+=1
        both("manual activity log",base+"/logs/2026/2","POST",{"sku":"SKU-GOAL","product_name":"Goal Widget","week_number":284,"description":"manual parity note"},manager)
        both("manual log persisted",base+"/logs/2026/2?limit=10")
        both("delete existing",period,"DELETE",None,manager)
        both("absent after delete",period)
        both("delete absent",period,"DELETE",None,manager,404)
        # Assert observed totals and transactional audit records in both independent databases.
        for label,url in zip(("Python","Rust"),urls):
            query="SELECT action || ':' || count(*) FROM audit_events WHERE company_id=1 AND entity_type IN ('smart_goal','goal_activity_log') GROUP BY action ORDER BY action"
            out=subprocess.run([str(PG_BIN/"psql.exe"),url,"-At","-c",query],check=True,capture_output=True,text=True).stdout.strip()
            print(f"AUDIT {label}: {out}")
            got=set(out.splitlines());expected={"sales.goal_activity_log_created:1","sales.goal_deleted:1","sales.goal_upserted:2"}
            if got!=expected:print(f"FAIL audit actions {label}: {got}");failures+=1
            audit_context=subprocess.run([str(PG_BIN/"psql.exe"),url,"-At","-c","SELECT count(*) FROM audit_events WHERE company_id=1 AND actor_id='goal-manager' AND actor_name_snapshot='Goal Manager' AND request_id='sales-goals-parity'"],check=True,capture_output=True,text=True).stdout.strip()
            if audit_context!="4":print(f"FAIL audit actor/request context {label}: {audit_context}");failures+=1
            after=subprocess.run([str(PG_BIN/"psql.exe"),url,"-At","-c","SELECT count(*) FROM smart_goals WHERE company_id=1 AND year=2026 AND month=1"],check=True,capture_output=True,text=True).stdout.strip()
            if after!="0":print(f"FAIL goal row remained in {label}: {after}");failures+=1
        print(f"Sales goals HTTP parity failures: {failures}")
        if failures:
            print("RUST LOG:", rust_log.read_text(encoding="utf-8", errors="replace")[-6000:])
        return int(bool(failures))
    except Exception:
        if (scratch / "rust.log").exists():
            print("RUST LOG:", (scratch / "rust.log").read_text(encoding="utf-8", errors="replace")[-6000:])
        raise
    finally:
        for process in reversed(processes):
            if process.poll() is None:
                process.terminate()
                try:process.wait(timeout=10)
                except subprocess.TimeoutExpired:process.kill()
        if pg_started:subprocess.run([str(PG_BIN/"pg_ctl.exe"),"-D",str(scratch/"data"),"-m","fast","stop"],check=False,stdout=subprocess.DEVNULL)
        jwks_server.shutdown();jwks_server.server_close()
        try:log_handle.close()
        except UnboundLocalError:pass
        shutil.rmtree(scratch,ignore_errors=True)


if __name__=="__main__":raise SystemExit(main())
