"""Compare both shadow-accuracy HTTP endpoints against Python on disposable PostgreSQL 18."""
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
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

ROOT = Path(__file__).resolve().parents[2]
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
PG_BIN = Path(r"C:\Program Files\PostgreSQL\18\bin")
FIXTURE = Path(__file__).with_name("fixtures") / "shadow_accuracy.json"
KID = "pareto-shadow-accuracy-parity"
COMPANY_A, COMPANY_B = "shadow-parity-a", "shadow-parity-b"
BASE = "/api/v1/forecasting/analytics/shadow-accuracy"


def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def request(base, token, path, method="GET", company=COMPANY_A):
    headers = {"x-company-slug": company, "x-request-id": "shadow-accuracy-parity"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(base + path, method=method, headers=headers)
    try:
        response = urllib.request.urlopen(req, timeout=30)
    except urllib.error.HTTPError as error:
        body = error.read()
        try:
            value = json.loads(body) if body else None
        except json.JSONDecodeError:
            value = body.decode("utf-8", errors="replace")
        return error.code, value
    with response:
        body = response.read()
        return response.status, json.loads(body) if body else None


def wait_ready(url, process, label, log):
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


def bootstrap(database_url):
    """Create only synthetic identities, forecast rows and sales used by this comparison."""
    today = date.today()
    dates = [today - timedelta(days=30), today - timedelta(days=23)]
    fixture = json.loads(FIXTURE.read_text(encoding="utf-8"))
    fixture.update(today=today.isoformat(), dates=[d.isoformat() for d in dates])
    code = r'''import asyncio,json,os
from datetime import date
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlmodel import SQLModel
from app.core.database import register_sqlmodel_metadata
register_sqlmodel_metadata(); data=json.loads(os.environ['SHADOW_FIXTURE'])
async def main():
 url=os.environ['DATABASE_URL'].replace('postgresql://','postgresql+asyncpg://'); e=create_async_engine(url)
 async with e.begin() as c:
  await c.run_sync(SQLModel.metadata.create_all)
  await c.execute(text('CREATE TABLE "user" (id text PRIMARY KEY,name text,nickname text,image text,email text,role text,is_superuser boolean NOT NULL DEFAULT false)'))
  await c.execute(text('CREATE TABLE account ("accountId" text NOT NULL,"providerId" text NOT NULL,"userId" text NOT NULL)'))
  await c.execute(text("INSERT INTO companies(id,slug,name,erp_server,erp_database,erp_user,erp_password,erp_driver,schema_name,is_active,created_at) VALUES (1,'shadow-parity-a','Synthetic A','local','local','local','local','local','public',true,now()),(2,'shadow-parity-b','Synthetic B','local','local','local','local','local','public',true,now())"))
  for identity in data['identities']:
   uid,sub,cid=identity['user_id'],identity['subject'],identity['company_id']
   await c.execute(text('INSERT INTO "user"(id,name,email,role,is_superuser) VALUES (:id,:id,:email,\'user\',false)'),{'id':uid,'email':uid+'@example.test'})
   await c.execute(text('INSERT INTO account("accountId","providerId","userId") VALUES (:sub,\'clerk\',:id)'),{'sub':sub,'id':uid})
   await c.execute(text('INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES (:id,:cid,\'user\',true)'),{'id':uid,'cid':cid})
  await c.execute(text("INSERT INTO access_capabilities(id,key,resource,action,is_sensitive,created_at,updated_at) VALUES (1,'procurement.orders_manage','procurement','orders_manage',false,now(),now())"))
  await c.execute(text("INSERT INTO access_roles(id,company_id,slug,name,default_scope,is_system,is_active,created_at,updated_at) VALUES (1,1,'shadow-manager','Shadow Manager','company',true,true,now(),now()),(2,2,'shadow-manager','Shadow Manager','company',true,true,now(),now())"))
  await c.execute(text('INSERT INTO access_role_capabilities(id,role_id,capability_id,created_at) VALUES (1,1,1,now()),(2,2,1,now())'))
  await c.execute(text("INSERT INTO user_access_role_assignments(id,company_id,user_id,role_id,is_active,created_at,updated_at) VALUES (1,1,'shadow-manager-a',1,true,now(),now()),(2,2,'shadow-manager-b',2,true,now(),now())"))
  for cid in (1,):
   for series in data['series']:
    sku=series['sku']
    await c.execute(text("INSERT INTO forecast_runs(company_id,series_id,provider,model_version,frequency,horizon,start_date,end_date,status,created_at) VALUES (:cid,:sku,'seasonal_naive','fixture-1','weekly',2,:start,:end,'completed',now())"),{'cid':cid,'sku':sku,'start':date.fromisoformat(data['dates'][0]),'end':date.fromisoformat(data['dates'][1])})
    run=(await c.execute(text('SELECT id FROM forecast_runs WHERE company_id=:cid AND series_id=:sku ORDER BY id DESC LIMIT 1'),{'cid':cid,'sku':sku})).scalar_one()
    for idx,day in enumerate(data['dates']):
     forecast=series['forecast_per_point']
     await c.execute(text("INSERT INTO forecast_points(run_id,company_id,series_id,period_index,period_date,point_forecast,p10,p50,p90) VALUES (:run,:cid,:sku,:idx,:day,:forecast,:p10,:forecast,:p90)"),{'run':run,'cid':cid,'sku':sku,'idx':idx,'day':date.fromisoformat(day),'forecast':forecast,'p10':forecast*.8,'p90':forecast*1.2})
     sale_date=date.fromisoformat(day)+__import__('datetime').timedelta(days=1)
     actual=series['actual_per_point']
     await c.execute(text("INSERT INTO sales(company_id,erp_order_id,issue_date,total_value,total_cost,freight_value,channel,status,items_count,items) VALUES (:cid,:order,:day,:value,0,0,'synthetic','delivered',1,'[]') RETURNING id"),{'cid':cid,'order':cid*10000+(0 if sku=='SKU-OVER' else 100)+idx,'day':sale_date,'value':actual})
     sale_id=(await c.execute(text('SELECT id FROM sales WHERE company_id=:cid AND erp_order_id=:order'),{'cid':cid,'order':cid*10000+(0 if sku=='SKU-OVER' else 100)+idx})).scalar_one()
     await c.execute(text("INSERT INTO sale_items(sale_id,company_id,code,quantity,price,cost) VALUES (:sale,:cid,:sku,:actual,1,0)"),{'sale':sale_id,'cid':cid,'sku':sku,'actual':actual})
 await e.dispose()
asyncio.run(main())'''
    env = os.environ.copy() | {"DATABASE_URL": database_url, "PYTHONPATH": str(ROOT / "backend"), "SHADOW_FIXTURE": json.dumps(fixture)}
    subprocess.run([str(PYTHON), "-c", code], cwd=ROOT / "backend", env=env, check=True)


def normalize(value):
    if isinstance(value, dict):
        return {k: normalize(v) for k, v in value.items() if k != "evaluated_at"}
    if isinstance(value, list):
        return [normalize(v) for v in value]
    return value


def assert_pair(label, responses, expected=200, compare=True):
    left, right = responses
    if left[0] != expected or right[0] != expected:
        raise AssertionError(f"{label}: expected both HTTP {expected}; Python={left!r}; Rust={right!r}")
    if compare and normalize(left[1]) != normalize(right[1]):
        raise AssertionError(f"{label}: response mismatch\nPython={left[1]!r}\nRust={right[1]!r}")
    print(f"PASS {label}: HTTP {expected}" + (" with equal bodies" if compare else ""))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path)
    args = parser.parse_args()
    rust_project = ROOT / "backend-rust"
    rust_bin = (args.rust_bin or rust_project / "target/debug/pareto-sales-api.exe").resolve()
    if args.rust_bin and not rust_bin.is_file(): parser.error(f"Rust executable not found: {rust_bin}")
    if not PYTHON.is_file() or any(not (PG_BIN / n).is_file() for n in ("initdb.exe", "pg_ctl.exe", "createdb.exe")):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")
    if not args.rust_bin:
        subprocess.run(["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"], cwd=rust_project, check=True)
    work = Path(tempfile.mkdtemp(prefix="pareto-shadow-accuracy-parity-")); pgdata = work / "pgdata"
    pgport, jwks_port, py_port, rust_port = (free_port() for _ in range(4))
    processes, pg_started, jwks_server = [], False, None
    try:
        subprocess.run([str(PG_BIN / "initdb.exe"), "-D", str(pgdata), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(pgdata), "-o", f"-h 127.0.0.1 -p {pgport}", "-l", str(work / "postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL); pg_started = True
        urls=[]
        for db in ("shadow_python_parity", "shadow_rust_parity"):
            subprocess.run([str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pgport), "-U", "postgres", db], check=True)
            url=f"postgresql://postgres@127.0.0.1:{pgport}/{db}"; bootstrap(url); urls.append(url)
        key=rsa.generate_private_key(public_exponent=65537,key_size=2048); issuer=f"http://127.0.0.1:{jwks_port}"; pub=key.public_key().public_numbers()
        jwks=json.dumps({"keys":[{"kty":"RSA","use":"sig","alg":"RS256","kid":KID,"n":b64url(pub.n.to_bytes((pub.n.bit_length()+7)//8,"big")),"e":b64url(pub.e.to_bytes((pub.e.bit_length()+7)//8,"big"))}]}).encode()
        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                self.send_response(200 if self.path=="/.well-known/jwks.json" else 404); self.send_header("Content-Type","application/json"); self.send_header("Content-Length",str(len(jwks))); self.end_headers()
                if self.path=="/.well-known/jwks.json": self.wfile.write(jwks)
            def log_message(self,*_): pass
        jwks_server=ThreadingHTTPServer(("127.0.0.1",jwks_port),Handler); threading.Thread(target=jwks_server.serve_forever,daemon=True).start()
        fixture = json.loads(FIXTURE.read_text(encoding="utf-8"))
        lookback_days = fixture["lookback_days"]
        now=datetime.now(timezone.utc); tokens={}
        for sub in (identity["subject"] for identity in fixture["identities"]):
            tokens[sub]=jwt.encode({"sub":sub,"iss":issuer,"iat":now,"exp":now+timedelta(minutes=30)},key,algorithm="RS256",headers={"kid":KID})
        common=os.environ.copy() | {"CLERK_ISSUER":issuer,"CLERK_JWKS_URL":issuer+"/.well-known/jwks.json","ENV":"test","SECRET_KEY":"shadow-parity-fixture-only"}
        py_port=py_port; rust_port=rust_port
        py_env=common | {"DATABASE_URL":urls[0],"BIND_ADDR":f"127.0.0.1:{py_port}","PYTHONPATH":str(ROOT/"backend")}
        rs_env=common | {"DATABASE_URL":urls[1],"BIND_ADDR":f"127.0.0.1:{rust_port}"}
        cargo_home, rustup_home=ROOT/".cargo-vendas",ROOT/".rustup-vendas"
        if cargo_home.is_dir(): rs_env["CARGO_HOME"]=str(cargo_home)
        if rustup_home.is_dir(): rs_env["RUSTUP_HOME"]=str(rustup_home)
        logs=[]
        for label, cmd, cwd, env in (("Python",[str(PYTHON),"-m","uvicorn","app.main:app","--host","127.0.0.1","--port",str(py_port),"--lifespan","off","--log-level","critical"],ROOT/"backend",py_env),("Rust",[str(rust_bin)],rust_project,rs_env)):
            stream=(work/f"{label.lower()}.log").open("w",encoding="utf-8"); logs.append((stream,work/f"{label.lower()}.log")); processes.append(subprocess.Popen(cmd,cwd=cwd,env=env,stdout=stream,stderr=stream))
        bases=(f"http://127.0.0.1:{py_port}",f"http://127.0.0.1:{rust_port}")
        wait_ready(bases[0]+"/health",processes[0],"Python",logs[0][1]); wait_ready(bases[1]+"/health",processes[1],"Rust",logs[1][1])
        failures=0
        def both(label,path,method="GET",sub="shadow-manager-a-sub",company=COMPANY_A,expected=200,compare=True):
            return assert_pair(label,[request(base,tokens.get(sub),path,method,company) for base in bases],expected,compare)
        for route, method in ((BASE, "GET"), (BASE + "/audit", "POST")):
            both(f"{route} unauthenticated", route, method=method, sub=None, expected=401, compare=False)
            both(f"{route} missing capability", route, method=method, sub="shadow-viewer-a-sub", company=COMPANY_A, expected=403, compare=False)
            for lookback in (6,366): both(f"{route} invalid lookback {lookback}",route+f"?lookback_days={lookback}",method=method,expected=422,compare=False)
            both(f"{route} empty tenant",route+"?lookback_days=90",method=method,sub="shadow-manager-b-sub",company=COMPANY_B)
            both(f"{route} default lookback",route,method=method,sub="shadow-manager-b-sub",company=COMPANY_B)
        # The synthetic fixture balances portfolio totals while creating opposing SKU drift.
        get_path=BASE+f"?lookback_days={lookback_days}"; post_path=BASE+f"/audit?lookback_days={lookback_days}"
        both("GET lookback boundary 7 (outside window)",BASE+"?lookback_days=7")
        both("GET lookback boundary 365",BASE+"?lookback_days=365")
        both("GET realization, quantiles and SKU-level drift",get_path)
        both("POST sees and reuses GET drift alert",post_path,method="POST")
        both("repeat POST is idempotent",post_path,method="POST")
        # Same 4 points, with global warning then critical overforecast, exercise alert updates at both levels.
        sql="UPDATE forecast_points SET point_forecast=CASE WHEN series_id='SKU-OVER' THEN 62.5 ELSE 50 END WHERE company_id=1;"
        for url in urls: subprocess.run([str(PG_BIN/"psql.exe"),url,"-v","ON_ERROR_STOP=1","-c",sql],check=True,capture_output=True,text=True)
        both("warning global drift updates shared alert",get_path)
        sql="UPDATE forecast_points SET point_forecast=CASE WHEN series_id='SKU-OVER' THEN 160 ELSE 50 END WHERE company_id=1;"
        for url in urls: subprocess.run([str(PG_BIN/"psql.exe"),url,"-v","ON_ERROR_STOP=1","-c",sql],check=True,capture_output=True,text=True)
        both("critical global drift updates shared alert",post_path,method="POST")
        both("company A cannot select company B (GET)",get_path,sub="shadow-manager-a-sub",company=COMPANY_B,expected=403,compare=False)
        both("company A cannot select company B (POST)",post_path,method="POST",sub="shadow-manager-a-sub",company=COMPANY_B,expected=403,compare=False)
        # Exercise simultaneous creation attempts on a clean, separately seeded tenant (original fixture values).
        seed_b="""INSERT INTO forecast_runs(company_id,series_id,provider,model_version,frequency,horizon,start_date,end_date,status,created_at) SELECT 2,series_id,provider,model_version,frequency,horizon,start_date,end_date,status,created_at FROM forecast_runs WHERE company_id=1; INSERT INTO forecast_points(run_id,company_id,series_id,period_index,period_date,point_forecast,p10,p50,p90,actual_value) SELECT r2.id,2,p.series_id,p.period_index,p.period_date,CASE WHEN p.series_id='SKU-OVER' THEN 100.0 ELSE 50.0 END,p.p10,p.p50,p.p90,NULL FROM forecast_points p JOIN forecast_runs r1 ON r1.id=p.run_id JOIN forecast_runs r2 ON r2.company_id=2 AND r2.series_id=r1.series_id WHERE r1.company_id=1; INSERT INTO sales(company_id,erp_order_id,issue_date,total_value,total_cost,freight_value,channel,status,items_count,items) SELECT 2,erp_order_id+20000,issue_date,total_value,total_cost,freight_value,channel,status,items_count,items FROM sales WHERE company_id=1; INSERT INTO sale_items(sale_id,company_id,code,quantity,price,cost) SELECT s2.id,2,si.code,si.quantity,si.price,si.cost FROM sale_items si JOIN sales s1 ON s1.id=si.sale_id JOIN sales s2 ON s2.company_id=2 AND s2.erp_order_id=s1.erp_order_id+20000 WHERE s1.company_id=1;"""
        for url in urls: subprocess.run([str(PG_BIN/"psql.exe"),url,"-v","ON_ERROR_STOP=1","-c",seed_b],check=True,capture_output=True,text=True)
        concurrent=[]
        for base in bases:
            with ThreadPoolExecutor(max_workers=8) as pool:
                concurrent.append(list(pool.map(lambda _: request(base,tokens["shadow-manager-b-sub"],post_path,"POST",COMPANY_B),range(8))))
        for label, values in zip(("Python","Rust"),concurrent):
            if any(status!=200 for status,_ in values): raise AssertionError(f"{label} concurrent audit failed: {values!r}")
        left=sorted((json.dumps(normalize(body),sort_keys=True) for _,body in concurrent[0]))
        right=sorted((json.dumps(normalize(body),sort_keys=True) for _,body in concurrent[1]))
        if left!=right: raise AssertionError(f"concurrent responses differ: Python={left!r}; Rust={right!r}")
        print("PASS concurrent audit requests: all 16 calls returned HTTP 200")
        both("company B owns an isolated alert after concurrent creation",BASE+f"?lookback_days={lookback_days}",sub="shadow-manager-b-sub",company=COMPANY_B)
        inspect=r'''import asyncio,json,os
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
async def main():
 e=create_async_engine(os.environ['DATABASE_URL'].replace('postgresql://','postgresql+asyncpg://'))
 async with e.connect() as c:
  rows=(await c.execute(text("SELECT company_id,count(*) AS n,min(severity) AS severity FROM forecast_alerts WHERE alert_type='forecast_drift' AND status='active' GROUP BY company_id ORDER BY company_id"))).mappings().all()
  points=(await c.execute(text("SELECT company_id,count(*) FILTER(WHERE actual_value IS NOT NULL) AS realized FROM forecast_points GROUP BY company_id ORDER BY company_id"))).mappings().all()
  print(json.dumps({'alerts':[dict(x) for x in rows],'points':[dict(x) for x in points]},default=str,sort_keys=True))
 await e.dispose()
asyncio.run(main())'''
        results=[]
        for url in urls:
            env=os.environ.copy() | {"DATABASE_URL":url,"PYTHONPATH":str(ROOT/"backend")}; results.append(json.loads(subprocess.check_output([str(PYTHON),"-c",inspect],cwd=ROOT/"backend",env=env,text=True)))
        if results[0]!=results[1]: raise AssertionError(f"persisted Python/Rust state differs: {results!r}")
        if [r["company_id"] for r in results[0]["alerts"]]!=[1,2] or any(r["n"]!=1 for r in results[0]["alerts"]): raise AssertionError(f"expected one isolated active alert per tenant: {results[0]!r}")
        if [(r["company_id"],r["severity"]) for r in results[0]["alerts"]]!=[(1,"critical"),(2,"warning")]: raise AssertionError(f"shared GET/POST severity updates or tenant isolation differ: {results[0]!r}")
        if any(r["realized"]!=4 for r in results[0]["points"]): raise AssertionError(f"expected all four synthetic points realized per tenant: {results[0]!r}")
        print("PASS database effects: realized values, one shared active alert per tenant, no duplicate on retry/concurrency")
        print("Shadow-accuracy HTTP parity passed")
        return failures
    finally:
        for proc in reversed(processes):
            if proc.poll() is None: proc.terminate()
            try: proc.wait(timeout=10)
            except subprocess.TimeoutExpired: proc.kill(); proc.wait()
        for stream,_ in locals().get("logs",[]): stream.close()
        if jwks_server: jwks_server.shutdown(); jwks_server.server_close()
        if pg_started: subprocess.run([str(PG_BIN/"pg_ctl.exe"),"-D",str(pgdata),"-m","fast","stop"],check=False,stdout=subprocess.DEVNULL)
        shutil.rmtree(work,ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
