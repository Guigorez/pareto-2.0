"""Compare local forecast generation and persisted history on disposable PostgreSQL."""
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
from datetime import date, datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

ROOT = Path(__file__).resolve().parents[2]
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
PG_BIN = Path(r"C:\Program Files\PostgreSQL\18\bin")
FIXTURE = Path(__file__).with_name("fixtures") / "forecasting_generation.json"
KID = "pareto-forecast-generation"


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def request(base: str, token: str, path: str, payload=None, company="forecast-generation-parity"):
    body = None if payload is None else json.dumps(payload).encode()
    req = urllib.request.Request(base + path, data=body, method="POST" if body else "GET", headers={
        "Authorization": f"Bearer {token}", "x-company-slug": company,
        "Content-Type": "application/json",
    })
    try:
        with urllib.request.urlopen(req, timeout=30) as response:
            return response.status, json.loads(response.read())
    except urllib.error.HTTPError as error:
        try: value = json.loads(error.read())
        except json.JSONDecodeError: value = None
        return error.code, value


def wait_ready(url, process, label, log):
    deadline = time.monotonic() + 180
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError(f"{label} exited ({process.returncode}): {log.read_text(errors='replace')[-5000:]}")
        try:
            with urllib.request.urlopen(url, timeout=2): return
        except OSError: time.sleep(.25)
    raise RuntimeError(f"{label} did not become ready: {log.read_text(errors='replace')[-5000:]}")


def bootstrap(database_url, fixture):
    code = r'''import asyncio,json,os
from datetime import date
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlmodel import SQLModel
from app.core.database import register_sqlmodel_metadata
register_sqlmodel_metadata()
data=json.loads(os.environ['FORECAST_FIXTURE'])
async def main():
 url=os.environ['DATABASE_URL'].replace('postgresql://','postgresql+asyncpg://')
 engine=create_async_engine(url)
 async with engine.begin() as c:
  await c.run_sync(SQLModel.metadata.create_all)
  await c.execute(text('CREATE TABLE IF NOT EXISTS "user" (id text primary key,name text,nickname text,image text,email text,role text,is_superuser boolean default false)'))
  await c.execute(text('CREATE TABLE IF NOT EXISTS account ("accountId" text,"providerId" text,"userId" text)'))
  await c.execute(text('CREATE TABLE IF NOT EXISTS user_companies (user_id text,company_id integer,role text,is_default boolean default false)'))
  await c.execute(text('INSERT INTO companies(id,slug,name,erp_server,erp_database,erp_user,erp_password,erp_driver,schema_name,is_active,created_at) VALUES (1,:slug,\'Forecast\',\'local\',\'local\',\'local\',\'local\',\'local\',\'public\',true,now())'),{'slug':data['company']['slug']})
  await c.execute(text("INSERT INTO companies(id,slug,name,erp_server,erp_database,erp_user,erp_password,erp_driver,schema_name,is_active,created_at) VALUES (2,'forecast-generation-other','Other','local','local','local','local','local','public',true,now())"))
  u=data['identity']
  await c.execute(text('INSERT INTO "user"(id,name,email,role,is_superuser) VALUES (:id,:id,:email,\'user\',false)'),{'id':u['user_id'],'email':u['email']})
  await c.execute(text('INSERT INTO account("accountId","providerId","userId") VALUES (:sub,\'clerk\',:id)'),{'sub':u['subject'],'id':u['user_id']})
  await c.execute(text('INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES (:id,1,\'user\',true)'),{'id':u['user_id']})
  for index,row in enumerate(data['series'],1):
   sale_id=await c.scalar(text("INSERT INTO sales(id,company_id,erp_order_id,issue_date,total_value,total_cost,channel,status,items_count,items,freight_value,difal_amount) VALUES (:id,1,:id,:date,0,0,'Amazon','completed',1,'[]',0,0) RETURNING id"),{'id':index,'date':date.fromisoformat(row['date'])})
   await c.execute(text("INSERT INTO sale_items(company_id,sale_id,code,name,quantity,price,cost) VALUES (1,:id,'SKU-FORECAST-1','Forecast item',:quantity,10,0)"),{'id':sale_id,'quantity':row['quantity']})
 await engine.dispose()
asyncio.run(main())'''
    env = os.environ.copy()
    env.update(DATABASE_URL=database_url, PYTHONPATH=str(ROOT / "backend"), FORECAST_FIXTURE=json.dumps(fixture))
    subprocess.run([str(PYTHON), "-c", code], cwd=ROOT / "backend", env=env, check=True)


def inspect_persistence(database_url):
    code = r'''import asyncio,json,os
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
async def main():
 e=create_async_engine(os.environ['DATABASE_URL'].replace('postgresql://','postgresql+asyncpg://'))
 async with e.connect() as c:
  runs=(await c.execute(text('SELECT id,company_id,series_id,provider,model_version,frequency,horizon,start_date,end_date FROM forecast_runs ORDER BY id'))).mappings().all()
  points=(await c.execute(text('SELECT run_id,period_index,period_date,point_forecast,p10,p50,p90 FROM forecast_points ORDER BY run_id,period_index'))).mappings().all()
  metrics=(await c.execute(text('SELECT run_id,company_id,metric_name,metric_value,fold_count FROM forecast_metrics ORDER BY run_id,metric_name'))).mappings().all()
  print(json.dumps({'runs':[dict(r) for r in runs],'points':[dict(p) for p in points],'metrics':[dict(m) for m in metrics]},default=str,sort_keys=True))
 await e.dispose()
asyncio.run(main())'''
    env = os.environ.copy(); env.update(DATABASE_URL=database_url, PYTHONPATH=str(ROOT / "backend"))
    return json.loads(subprocess.check_output([str(PYTHON), "-c", code], cwd=ROOT / "backend", env=env, text=True))


def equivalent(left, right):
    if isinstance(left, (int, float)) and not isinstance(left, bool) and isinstance(right, (int, float)) and not isinstance(right, bool):
        return abs(float(left) - float(right)) <= 1e-9 * max(1.0, abs(float(left)), abs(float(right)))
    if isinstance(left, list) and isinstance(right, list):
        return len(left) == len(right) and all(equivalent(a, b) for a, b in zip(left, right))
    if isinstance(left, dict) and isinstance(right, dict):
        return left.keys() == right.keys() and all(equivalent(left[k], right[k]) for k in left)
    return left == right


def describe_difference(left, right, location="$"):
    if isinstance(left, dict) and isinstance(right, dict) and left.keys() == right.keys():
        for key in left:
            if not equivalent(left[key], right[key]):
                return describe_difference(left[key], right[key], f"{location}.{key}")
    if isinstance(left, list) and isinstance(right, list) and len(left) == len(right):
        for index, (a, b) in enumerate(zip(left, right)):
            if not equivalent(a, b):
                return describe_difference(a, b, f"{location}[{index}]")
    return f"{location}: Python={str(left)[:250]!r}; Rust={str(right)[:250]!r}"


def main():
    parser=argparse.ArgumentParser(description=__doc__); parser.add_argument("--rust-bin",type=Path); args=parser.parse_args()
    rust_project=ROOT/"backend-rust"; rust_bin=(args.rust_bin or rust_project/"target/debug/pareto-sales-api.exe").resolve()
    if args.rust_bin and not rust_bin.is_file(): parser.error(f"Rust executable not found: {rust_bin}")
    if not PYTHON.is_file() or any(not (PG_BIN/name).is_file() for name in ("initdb.exe","pg_ctl.exe","createdb.exe")):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")
    if not args.rust_bin: subprocess.run(["cargo","build","--locked","--offline","--bin","pareto-sales-api"],cwd=rust_project,check=True)
    fixture=json.loads(FIXTURE.read_text(encoding="utf-8"))
    start=date.fromisoformat(fixture.pop("series_start_date")); values=fixture.pop("series_values")
    fixture["series"]=[{"date":(start+timedelta(weeks=index)).isoformat(),"quantity":value} for index,value in enumerate(values)]
    fixture["request"]["start_date"]=start.isoformat(); fixture["request"]["end_date"]=(start+timedelta(weeks=len(values)-1)).isoformat()
    work=Path(tempfile.mkdtemp(prefix="pareto-forecast-generation-")); pgdata=work/"pgdata"
    pgport,jwks_port,py_port,rust_port=(free_port() for _ in range(4)); processes=[]; pg_started=False; jwks_server=None
    try:
        subprocess.run([str(PG_BIN/"initdb.exe"),"-D",str(pgdata),"-U","postgres","--auth=trust"],check=True,stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN/"pg_ctl.exe"),"-D",str(pgdata),"-o",f"-h 127.0.0.1 -p {pgport}","-l",str(work/"postgres.log"),"start"],check=True,stdout=subprocess.DEVNULL); pg_started=True
        urls=[]
        for db in ("forecast_python_generation","forecast_rust_generation"):
            subprocess.run([str(PG_BIN/"createdb.exe"),"-h","127.0.0.1","-p",str(pgport),"-U","postgres",db],check=True)
            url=f"postgresql://postgres@127.0.0.1:{pgport}/{db}"; bootstrap(url,fixture); urls.append(url)
        key=rsa.generate_private_key(public_exponent=65537,key_size=2048); public=key.public_key().public_numbers(); issuer=f"http://127.0.0.1:{jwks_port}"
        jwks=json.dumps({"keys":[{"kty":"RSA","use":"sig","alg":"RS256","kid":KID,"n":b64url(public.n.to_bytes((public.n.bit_length()+7)//8,"big")),"e":b64url(public.e.to_bytes((public.e.bit_length()+7)//8,"big"))}]}).encode()
        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                self.send_response(200 if self.path=="/.well-known/jwks.json" else 404); self.send_header("Content-Type","application/json"); self.send_header("Content-Length",str(len(jwks))); self.end_headers()
                if self.path=="/.well-known/jwks.json": self.wfile.write(jwks)
            def log_message(self,*_args): pass
        jwks_server=ThreadingHTTPServer(("127.0.0.1",jwks_port),Handler); threading.Thread(target=jwks_server.serve_forever,daemon=True).start()
        now=datetime.now(timezone.utc); identity=fixture["identity"]; token=jwt.encode({"sub":identity["subject"],"iss":issuer,"iat":now,"exp":now+timedelta(minutes=20)},key,algorithm="RS256",headers={"kid":KID})
        common=os.environ.copy(); common.update(CLERK_ISSUER=issuer,CLERK_JWKS_URL=issuer+"/.well-known/jwks.json",ENV="test",SECRET_KEY="local-forecast-parity-only")
        pyenv=common.copy(); pyenv.update(DATABASE_URL=urls[0],BIND_ADDR=f"127.0.0.1:{py_port}",PYTHONPATH=str(ROOT/"backend"))
        rustenv=common.copy(); rustenv.update(DATABASE_URL=urls[1],BIND_ADDR=f"127.0.0.1:{rust_port}")
        logs=[]
        for label,cmd,env in (("python",[str(PYTHON),"-m","uvicorn","app.main:app","--host","127.0.0.1","--port",str(py_port),"--lifespan","off","--log-level","error"],pyenv),("rust",[str(rust_bin)],rustenv)):
            log=work/f"{label}.log"; logs.append(log); stream=log.open("w",encoding="utf-8"); proc=subprocess.Popen(cmd,cwd=ROOT,env=env,stdout=stream,stderr=subprocess.STDOUT); processes.append((proc,stream))
        wait_ready(f"http://127.0.0.1:{py_port}/health",processes[0][0],"Python",logs[0]); wait_ready(f"http://127.0.0.1:{rust_port}/health",processes[1][0],"Rust",logs[1])
        responses=[]
        for provider in ("seasonal_naive","moving_average","croston_sba"):
            payload={**fixture["request"],"provider":provider}; py=request(f"http://127.0.0.1:{py_port}/api/v1/forecasting",token,"/forecast",payload); rs=request(f"http://127.0.0.1:{rust_port}/api/v1/forecasting",token,"/forecast",payload)
            if py[0]!=200 or rs[0]!=200: raise AssertionError(f"{provider}: Python={py!r}; Rust={rs!r}\nPython log:\n{logs[0].read_text(errors='replace')[-8000:]}\nRust log:\n{logs[1].read_text(errors='replace')[-4000:]}")
            for section,keys in (("series",("series_id","frequency","dates","values","observed","stockout")),("forecast",("provider","model_version","series_id","horizon","point_forecast","quantiles"))):
                for key in keys:
                    if not equivalent(py[1][section].get(key),rs[1][section].get(key)): raise AssertionError(f"{provider} {section}.{key} differs: Python={py[1][section].get(key)!r}; Rust={rs[1][section].get(key)!r}")
            if rs[1]["metadata"].get("backtest_status")!="completed" or py[1]["metadata"].get("backtest_status")!="completed": raise AssertionError(f"{provider}: expected completed backtest: Python={py[1]['metadata']!r}; Rust={rs[1]['metadata']!r}")
            if not equivalent(py[1].get("backtest"), rs[1].get("backtest")):
                raise AssertionError(f"{provider} backtest differs: {describe_difference(py[1].get('backtest'), rs[1].get('backtest'))}")
            if py[1]["metadata"].get("input_snapshot_sha256")!=rs[1]["metadata"].get("input_snapshot_sha256"): raise AssertionError(f"{provider}: input snapshot hashes differ")
            repeat_payload={**payload,"persist":False}
            py_repeat = request(f"http://127.0.0.1:{py_port}/api/v1/forecasting", token, "/forecast", repeat_payload)
            rs_repeat = request(f"http://127.0.0.1:{rust_port}/api/v1/forecasting", token, "/forecast", repeat_payload)
            for name, initial, repeated in (("Python", py, py_repeat), ("Rust", rs, rs_repeat)):
                if repeated[0] != 200:
                    raise AssertionError(f"{name} repeated {provider} returned {repeated!r}")
                if not equivalent(initial[1].get("backtest"), repeated[1].get("backtest")):
                    raise AssertionError(f"{name} repeated {provider} differs: {describe_difference(initial[1].get('backtest'), repeated[1].get('backtest'))}")
            print(f"PASS {provider}: {len(rs[1]['backtest']['folds'])} rolling folds, shared Python/Rust schema and repeatability match")
            responses.append((py[1],rs[1]))
        for provider in ("timesfm_2_5","timesfm_3_research"):
            payload={**fixture["request"],"provider":provider,"persist":False}
            py=request(f"http://127.0.0.1:{py_port}/api/v1/forecasting",token,"/forecast",payload)
            rs=request(f"http://127.0.0.1:{rust_port}/api/v1/forecasting",token,"/forecast",payload)
            if py[0]!=503 or rs[0]!=503: raise AssertionError(f"{provider} must be reported unavailable without execution: Python={py!r}; Rust={rs!r}")
        print("PASS TimesFM providers: both runtimes report unavailable without executing a model")
        persisted=[inspect_persistence(url) for url in urls]
        for index,state in enumerate(persisted):
            if len(state["runs"])!=3 or len(state["points"])!=fixture["request"]["horizon"]*3: raise AssertionError(f"persistence incomplete: {state!r}")
        for i in range(3):
            left=[p for p in persisted[0]["points"] if p["run_id"]==persisted[0]["runs"][i]["id"]]; right=[p for p in persisted[1]["points"] if p["run_id"]==persisted[1]["runs"][i]["id"]]
            for points in (left,right):
                points.sort(key=lambda p:p["period_index"])
            for key in ("period_index","period_date","point_forecast","p10","p50","p90"):
                if not equivalent([p[key] for p in left], [p[key] for p in right]): raise AssertionError(f"persisted {key} mismatch: {left!r} vs {right!r}")
            for api_result, points in zip(responses[i], (left,right)):
                expected=api_result["forecast"]
                if not equivalent([p["point_forecast"] for p in points],expected["point_forecast"]): raise AssertionError("persisted point forecast differs from HTTP response")
                for level,column in (("0.1","p10"),("0.5","p50"),("0.9","p90")):
                    if not equivalent([p[column] for p in points],expected["quantiles"][level]): raise AssertionError(f"persisted {column} differs from HTTP quantiles")
            for state, api_result in zip(persisted, responses[i]):
                run_id = state["runs"][i]["id"]
                report = api_result["backtest"]
                actual = {row["metric_name"]: (row["metric_value"], row["fold_count"], row["company_id"])
                          for row in state["metrics"] if row["run_id"] == run_id}
                expected = {key: (value, report["fold_count"], 1)
                            for key, value in report["aggregate_metrics"].items() if value is not None}
                assert actual.keys() == expected.keys()
                for key, (value, folds, company_id) in actual.items():
                    assert equivalent(value, expected[key][0]) and (folds, company_id) == expected[key][1:], (key, actual, expected)
        for port in (py_port,rust_port):
            history=request(f"http://127.0.0.1:{port}/api/v1/forecasting",token,"/runs/SKU-FORECAST-1")
            if history[0]!=200 or len(history[1])!=3: raise AssertionError(f"persisted run history endpoint failed: {history!r}")
        forbidden=[request(f"http://127.0.0.1:{port}/api/v1/forecasting",token,"/forecast",{**fixture["request"],"persist":False},"forecast-generation-other") for port in (py_port,rust_port)]
        if [response[0] for response in forbidden]!=[403,403]: raise AssertionError(f"cross-company forecast access was not denied: {forbidden!r}")
        print("PASS tenant boundary: forecast is denied outside the authorized company")
        print(f"PASS PostgreSQL: 3 runs, {fixture['request']['horizon']*3} forecast points and {len(persisted[0]['metrics'])} backtest metrics matched in isolated databases")
        return 0
    finally:
        for proc,stream in processes:
            if proc.poll() is None: proc.terminate()
            try: proc.wait(timeout=10)
            except subprocess.TimeoutExpired: proc.kill(); proc.wait()
            stream.close()
        if jwks_server: jwks_server.shutdown(); jwks_server.server_close()
        if pg_started: subprocess.run([str(PG_BIN/"pg_ctl.exe"),"-D",str(pgdata),"-m","fast","stop"],check=False,stdout=subprocess.DEVNULL)
        shutil.rmtree(work,ignore_errors=True)


if __name__=="__main__": raise SystemExit(main())
