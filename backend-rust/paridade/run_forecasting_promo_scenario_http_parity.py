"""Compare the promotional what-if endpoint over Python and Rust HTTP apps."""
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
FIXTURE = Path(__file__).with_name("fixtures") / "forecasting_promo_scenario.json"
KID = "pareto-forecast-promo-parity"
ENDPOINT = "/api/v1/forecasting/scenarios/simulate-promo"


def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def request(base, token, payload, company="forecast-promo-parity"):
    headers = {"Content-Type": "application/json"}
    if token is not None:
        headers["Authorization"] = f"Bearer {token}"
    if company is not None:
        headers["x-company-slug"] = company
    req = urllib.request.Request(
        base + ENDPOINT,
        data=json.dumps(payload).encode(),
        method="POST",
        headers=headers,
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as response:
            return response.status, json.loads(response.read())
    except urllib.error.HTTPError as error:
        try:
            body = json.loads(error.read())
        except json.JSONDecodeError:
            body = None
        return error.code, body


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


def bootstrap(database_url, fixture):
    code = r'''import asyncio,json,os
from datetime import date,timedelta
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlmodel import SQLModel
from app.core.database import register_sqlmodel_metadata
register_sqlmodel_metadata()
data=json.loads(os.environ['PROMO_FIXTURE'])
async def main():
 url=os.environ['DATABASE_URL'].replace('postgresql://','postgresql+asyncpg://')
 engine=create_async_engine(url)
 async with engine.begin() as c:
  await c.run_sync(SQLModel.metadata.create_all)
  await c.execute(text('CREATE TABLE IF NOT EXISTS "user" (id text primary key,name text,nickname text,image text,email text,role text,is_superuser boolean default false)'))
  await c.execute(text('CREATE TABLE IF NOT EXISTS account ("accountId" text,"providerId" text,"userId" text)'))
  await c.execute(text('CREATE TABLE IF NOT EXISTS user_companies (user_id text,company_id integer,role text,is_default boolean default false)'))
  for cid,slug in [(1,data['company']['slug']),(2,'forecast-promo-other')]:
   await c.execute(text("INSERT INTO companies(id,slug,name,erp_server,erp_database,erp_user,erp_password,erp_driver,schema_name,is_active,created_at) VALUES (:id,:slug,:slug,'local','local','local','local','local','public',true,now())"),{'id':cid,'slug':slug})
  for ident,link_company in [(data['identity'],True),(data['unassigned_identity'],False)]:
   await c.execute(text('INSERT INTO "user"(id,name,email,role,is_superuser) VALUES (:id,:id,:email,\'user\',false)'),{'id':ident['user_id'],'email':ident['email']})
   await c.execute(text('INSERT INTO account("accountId","providerId","userId") VALUES (:sub,\'clerk\',:id)'),{'sub':ident['subject'],'id':ident['user_id']})
   if link_company:
    await c.execute(text('INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES (:id,1,\'user\',true)'),{'id':ident['user_id']})
  await c.execute(text("INSERT INTO inventory(company_id,material_id,sku,product_name,quantity,reserved,cost_price,synced_at) VALUES (1,7701,'SKU-PROMO-MAPPED','Mapped SKU',10,0,15.0,now())"))
  start=date.fromisoformat(data['start_date'])
  rows=[]
  for index,qty in enumerate(data['quantities']): rows.append((start+timedelta(weeks=index),'SKU-PROMO-CONTINUOUS',qty,'Amazon','completed'))
  for index,qty in enumerate(data['sparse_quantities']): rows.append((start+timedelta(weeks=index),'SKU-PROMO-SPARSE',qty,'Amazon','completed'))
  for index,qty in enumerate(data['mapped_quantities'][:-1]): rows.append((start+timedelta(weeks=index),'7701',qty,'Amazon','completed'))
  for index,(when,sku,qty,channel,status) in enumerate(rows,1):
   sid=await c.scalar(text("INSERT INTO sales(id,company_id,erp_order_id,issue_date,total_value,total_cost,channel,status,items_count,items,freight_value,difal_amount) VALUES (:id,1,:id,:date,0,0,:channel,:status,1,'[]',0,0) RETURNING id"),{'id':index,'date':when,'channel':channel,'status':status})
   await c.execute(text("INSERT INTO sale_items(company_id,sale_id,code,name,quantity,price,cost) VALUES (1,:id,:sku,:sku,:qty,49.9,22.5)"),{'id':sid,'sku':sku,'qty':qty})
  legacy_id=900
  legacy_date=start+timedelta(weeks=len(data['mapped_quantities'])-1)
  legacy_qty=data['mapped_quantities'][-1]
  await c.execute(text("INSERT INTO sales(id,company_id,erp_order_id,issue_date,total_value,total_cost,channel,status,items_count,items,freight_value,difal_amount) VALUES (:id,1,:id,:date,0,0,'Amazon','completed',1,:items,0,0)"),{'id':legacy_id,'date':legacy_date,'items':json.dumps([{'code':7701,'quantity':legacy_qty}])})
  terminal_statuses=['cancelled','Cancelado','Reembolsado','Devolvido','Estornado','notfound','to_confirm']
  for offset,status in enumerate(terminal_statuses):
   tid=1000+offset
   await c.execute(text("INSERT INTO sales(id,company_id,erp_order_id,issue_date,total_value,total_cost,channel,status,items_count,items,freight_value,difal_amount) VALUES (:id,1,:id,:date,0,0,'Amazon',:status,1,'[]',0,0)"),{'id':tid,'date':start+timedelta(weeks=offset+1),'status':status})
   await c.execute(text("INSERT INTO sale_items(company_id,sale_id,code,name,quantity,price,cost) VALUES (1,:id,'SKU-PROMO-CONTINUOUS','Terminal line',99,49.9,22.5)"),{'id':tid})
   only_tid=1100+offset
   await c.execute(text("INSERT INTO sales(id,company_id,erp_order_id,issue_date,total_value,total_cost,channel,status,items_count,items,freight_value,difal_amount) VALUES (:id,1,:id,:date,0,0,'Amazon',:status,1,'[]',0,0)"),{'id':only_tid,'date':start+timedelta(weeks=offset+1),'status':status})
   await c.execute(text("INSERT INTO sale_items(company_id,sale_id,code,name,quantity,price,cost) VALUES (1,:id,'SKU-PROMO-TERMINAL-ONLY','Terminal only',25,49.9,22.5)"),{'id':only_tid})
  for oid,sku,qty in [(2000,'SKU-PROMO-CONTINUOUS',500),(2001,'SKU-OTHER-COMPANY-ONLY',42)]:
   other=await c.scalar(text("INSERT INTO sales(id,company_id,erp_order_id,issue_date,total_value,total_cost,channel,status,items_count,items,freight_value,difal_amount) VALUES (:id,2,:id,:date,0,0,'Amazon','completed',1,'[]',0,0) RETURNING id"),{'id':oid,'date':start})
   await c.execute(text("INSERT INTO sale_items(company_id,sale_id,code,name,quantity,price,cost) VALUES (2,:id,:sku,'Other company',:qty,49.9,22.5)"),{'id':other,'sku':sku,'qty':qty})
 await engine.dispose()
asyncio.run(main())'''
    env = os.environ.copy()
    env.update(DATABASE_URL=database_url, PYTHONPATH=str(ROOT / "backend"), PROMO_FIXTURE=json.dumps(fixture))
    subprocess.run([str(PYTHON), "-c", code], cwd=ROOT / "backend", env=env, check=True)


def inspect_counts(database_url):
    code = r'''import asyncio,json,os
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
async def main():
 e=create_async_engine(os.environ['DATABASE_URL'].replace('postgresql://','postgresql+asyncpg://'))
 tables=('sales','sale_items','inventory','forecast_runs','forecast_points','forecast_metrics','forecast_decisions','forecast_alerts')
 async with e.connect() as c:
  counts={t:int(await c.scalar(text(f'SELECT count(*) FROM {t}'))) for t in tables}
 print(json.dumps(counts,sort_keys=True))
 await e.dispose()
asyncio.run(main())'''
    env = os.environ.copy()
    env.update(DATABASE_URL=database_url, PYTHONPATH=str(ROOT / "backend"))
    return json.loads(subprocess.check_output([str(PYTHON), "-c", code], cwd=ROOT / "backend", env=env, text=True))


def equivalent(left, right, path="$", diffs=None):
    diffs = [] if diffs is None else diffs
    if isinstance(left, (int, float)) and not isinstance(left, bool) and isinstance(right, (int, float)) and not isinstance(right, bool):
        if abs(float(left)-float(right)) > 1e-8 * max(1.0, abs(float(left)), abs(float(right))): diffs.append(f"{path}: Python={left!r} Rust={right!r}")
    elif isinstance(left, dict) and isinstance(right, dict):
        if left.keys() != right.keys(): diffs.append(f"{path}: keys Python={sorted(left)} Rust={sorted(right)}")
        else:
            for key in left: equivalent(left[key],right[key],f"{path}.{key}",diffs)
    elif isinstance(left, list) and isinstance(right, list):
        if len(left)!=len(right): diffs.append(f"{path}: lengths Python={len(left)} Rust={len(right)}")
        else:
            for i,(a,b) in enumerate(zip(left,right)): equivalent(a,b,f"{path}[{i}]",diffs)
    elif left != right: diffs.append(f"{path}: Python={left!r} Rust={right!r}")
    return diffs


def main():
    parser=argparse.ArgumentParser(description=__doc__); parser.add_argument("--rust-bin",type=Path); args=parser.parse_args()
    rust_project=ROOT/"backend-rust"; rust_bin=(args.rust_bin or rust_project/"target/debug/pareto-sales-api.exe").resolve()
    if args.rust_bin and not rust_bin.is_file(): parser.error(f"Rust executable not found: {rust_bin}")
    if not PYTHON.is_file() or any(not (PG_BIN/n).is_file() for n in ("initdb.exe","pg_ctl.exe","createdb.exe")): raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")
    if not args.rust_bin: subprocess.run(["cargo","build","--locked","--offline","--bin","pareto-sales-api"],cwd=rust_project,check=True)
    fixture=json.loads(FIXTURE.read_text(encoding="utf-8")); work=Path(tempfile.mkdtemp(prefix="pareto-forecast-promo-")); pgdata=work/"pgdata"
    pgport,jwks_port,py_port,rust_port=(free_port() for _ in range(4)); processes=[]; pg_started=False; jwks_server=None
    try:
        subprocess.run([str(PG_BIN/"initdb.exe"),"-D",str(pgdata),"-U","postgres","--auth=trust"],check=True,stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN/"pg_ctl.exe"),"-D",str(pgdata),"-o",f"-h 127.0.0.1 -p {pgport}","-l",str(work/"postgres.log"),"start"],check=True,stdout=subprocess.DEVNULL); pg_started=True
        urls=[]; initial_counts=[]
        for name in ("forecast_promo_py","forecast_promo_rs"):
            subprocess.run([str(PG_BIN/"createdb.exe"),"-h","127.0.0.1","-p",str(pgport),"-U","postgres",name],check=True)
            url=f"postgresql://postgres@127.0.0.1:{pgport}/{name}"; bootstrap(url,fixture); urls.append(url); initial_counts.append(inspect_counts(url))
        key=rsa.generate_private_key(public_exponent=65537,key_size=2048); public=key.public_key().public_numbers(); issuer=f"http://127.0.0.1:{jwks_port}"
        jwks=json.dumps({"keys":[{"kty":"RSA","use":"sig","alg":"RS256","kid":KID,"n":b64url(public.n.to_bytes((public.n.bit_length()+7)//8,"big")),"e":b64url(public.e.to_bytes((public.e.bit_length()+7)//8,"big"))}]}).encode()
        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                self.send_response(200 if self.path=="/.well-known/jwks.json" else 404); self.send_header("Content-Type","application/json"); self.end_headers()
                if self.path=="/.well-known/jwks.json": self.wfile.write(jwks)
            def log_message(self,*_args): pass
        jwks_server=ThreadingHTTPServer(("127.0.0.1",jwks_port),Handler); threading.Thread(target=jwks_server.serve_forever,daemon=True).start()
        identity=fixture["identity"]; unassigned=fixture["unassigned_identity"]; now=datetime.now(timezone.utc)
        token=jwt.encode({"sub":identity["subject"],"iss":issuer,"iat":now,"exp":now+timedelta(minutes=20)},key,algorithm="RS256",headers={"kid":KID})
        unassigned_token=jwt.encode({"sub":unassigned["subject"],"iss":issuer,"iat":now,"exp":now+timedelta(minutes=20)},key,algorithm="RS256",headers={"kid":KID})
        common=os.environ.copy(); common.update(CLERK_ISSUER=issuer,CLERK_JWKS_URL=issuer+"/.well-known/jwks.json",ENV="test",SECRET_KEY="local-forecast-promo-only")
        pyenv=common.copy(); pyenv.update(DATABASE_URL=urls[0],BIND_ADDR=f"127.0.0.1:{py_port}",PYTHONPATH=str(ROOT/"backend"))
        rsenv=common.copy(); rsenv.update(DATABASE_URL=urls[1],BIND_ADDR=f"127.0.0.1:{rust_port}")
        logs=[]
        for label,cmd,env in (("python",[str(PYTHON),"-m","uvicorn","app.main:app","--host","127.0.0.1","--port",str(py_port),"--lifespan","off","--log-level","error"],pyenv),("rust",[str(rust_bin)],rsenv)):
            log=work/f"{label}.log"; logs.append(log); stream=log.open("w",encoding="utf-8"); proc=subprocess.Popen(cmd,cwd=ROOT,env=env,stdout=stream,stderr=subprocess.STDOUT); processes.append((proc,stream))
        wait_ready(f"http://127.0.0.1:{py_port}/health",processes[0][0],"Python",logs[0]); wait_ready(f"http://127.0.0.1:{rust_port}/health",processes[1][0],"Rust",logs[1])

        py_base, rs_base = f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rust_port}"

        success_cases = [
            ("continuous", fixture["request"]),
            ("intermittent", fixture["sparse_request"]),
            (
                "promo_order_and_pricing_fallback",
                {
                    **fixture["request"],
                    "selling_price": 0.0,
                    "cost_price": 22.5,
                    "current_stock": 32.0,
                    "inbound_by_period": [],
                    "promotions": [
                        {"name": "Overlap A", "period_start": 1, "duration_periods": 2, "expected_lift": 1.35, "discount_percentage": 0.1},
                        {"name": "Overlap B", "period_start": 2, "duration_periods": 2, "expected_lift": 1.2, "discount_percentage": 0.15},
                    ],
                },
            ),
            (
                "covered_no_stockout",
                {
                    **fixture["request"],
                    "current_stock": 500.0,
                    "inbound_by_period": [],
                },
            ),
            (
                "intermittent_overlapping_q85",
                {
                    **fixture["sparse_request"],
                    "service_level": 0.85,
                    "lead_time_weeks": 2,
                    "cost_price": 12.0,
                    "cbm_per_unit": 0.01,
                    "promotions": [
                        {"name": "Sparse A", "period_start": 0, "duration_periods": 2, "expected_lift": 1.4, "discount_percentage": 0.05},
                        {"name": "Sparse B", "period_start": 1, "duration_periods": 2, "expected_lift": 1.25, "discount_percentage": 0.1},
                    ],
                },
            ),
            (
                "mapped_and_legacy_items",
                {
                    **fixture["request"],
                    "sku": " SKU-PROMO-MAPPED ",
                    "start_date": "2025-01-06",
                    "end_date": "2025-02-24",
                    "horizon": 4,
                    "inbound_by_period": [0, 5],
                    "lead_time_weeks": 2,
                    "current_stock": 5.0,
                },
            ),
        ]
        for label, payload in success_cases:
            py = request(py_base, token, payload)
            rs = request(rs_base, token, payload)
            if py[0] != 200 or rs[0] != 200:
                raise AssertionError(f"{label}: Python={py!r} Rust={rs!r}\nPython log={logs[0].read_text(errors='replace')[-4000:]}\nRust log={logs[1].read_text(errors='replace')[-4000:]}")
            diffs = equivalent(py[1], rs[1])
            if diffs:
                raise AssertionError(f"{label} response mismatch: {diffs[:12]}")
            if label == "continuous":
                assert rs[1]["promo_suggested_order"] > rs[1]["base_suggested_order"] > 0.0
                assert rs[1]["stockout_risk_flag"] is True
            if label == "covered_no_stockout":
                assert rs[1]["base_suggested_order"] == 0.0 and rs[1]["promo_suggested_order"] == 0.0
                assert rs[1]["stockout_risk_flag"] is False and rs[1]["stockout_week_index"] is None
            print(f"PASS {label}: HTTP 200 and full response matches")

        not_found_cases = [
            ("SKU without history", {**fixture["request"], "sku": "SKU-NO-HISTORY"}),
            ("SKU with only terminal sales", {**fixture["request"], "sku": "SKU-PROMO-TERMINAL-ONLY"}),
            ("SKU channel mismatch", {**fixture["request"], "channel": "Shopee"}),
            ("SKU isolated to another company", {**fixture["request"], "sku": "SKU-OTHER-COMPANY-ONLY"}),
        ]
        for label, payload in not_found_cases:
            py = request(py_base, token, payload)
            rs = request(rs_base, token, payload)
            if py[0] != 404 or rs[0] != 404:
                raise AssertionError(f"{label}: expected HTTP 404, Python={py!r} Rust={rs!r}")
            print(f"PASS {label}: Python and Rust both return HTTP 404")

        validation_cases = [
            ("empty sku", {**fixture["request"], "sku": "   "}),
            ("non-positive company_id", {**fixture["request"], "company_id": 0}),
            ("start_date after end_date", {**fixture["request"], "start_date": "2025-05-20", "end_date": "2025-05-19"}),
            ("horizon zero", {**fixture["request"], "horizon": 0}),
            ("horizon above 104", {**fixture["request"], "horizon": 105}),
            ("empty promotions", {**fixture["request"], "promotions": []}),
            ("empty promotion name", {**fixture["request"], "promotions": [{"name": "   ", "period_start": 0}]}),
            ("negative period_start", {**fixture["request"], "promotions": [{"name": "Bad", "period_start": -1}]}),
            ("zero duration_periods", {**fixture["request"], "promotions": [{"name": "Bad", "period_start": 0, "duration_periods": 0}]}),
            ("non-positive expected_lift", {**fixture["request"], "promotions": [{"name": "Bad", "period_start": 0, "expected_lift": 0.0}]}),
            ("negative discount_percentage", {**fixture["request"], "promotions": [{"name": "Bad", "period_start": 0, "discount_percentage": -0.1}]}),
            ("discount_percentage >= 1", {**fixture["request"], "promotions": [{"name": "Bad", "period_start": 0, "discount_percentage": 1.0}]}),
            ("negative current_stock", {**fixture["request"], "current_stock": -1}),
            ("negative inbound_by_period item", {**fixture["request"], "inbound_by_period": [-1]}),
            ("inbound longer than horizon", {**fixture["request"], "inbound_by_period": [1] * 9}),
            ("negative lead_time_weeks", {**fixture["request"], "lead_time_weeks": -1}),
            ("service_level zero", {**fixture["request"], "service_level": 0.0}),
            ("service_level one", {**fixture["request"], "service_level": 1.0}),
            ("negative cost_price", {**fixture["request"], "cost_price": -1}),
            ("negative selling_price", {**fixture["request"], "selling_price": -1}),
            ("negative cbm_per_unit", {**fixture["request"], "cbm_per_unit": -1}),
            ("negative weight_kg_per_unit", {**fixture["request"], "weight_kg_per_unit": -1}),
            ("unknown root field", {**fixture["request"], "unexpected": True}),
            ("unknown promotion field", {**fixture["request"], "promotions": [{"name": "Bad", "period_start": 0, "extra": 1}]}),
            ("validation takes precedence over payload company mismatch", {**fixture["request"], "company_id": 2, "horizon": 0}),
        ]
        for label, payload in validation_cases:
            py = request(py_base, token, payload)
            rs = request(rs_base, token, payload)
            if py[0] != 422 or rs[0] != 422:
                raise AssertionError(f"{label}: expected HTTP 422, Python={py!r} Rust={rs!r}")
        print(f"PASS validation boundaries ({len(validation_cases)} cases): Python and Rust both return HTTP 422")

        auth_cases = [
            ("missing bearer token", None, fixture["request"], fixture["company"]["slug"], 401),
            ("invalid bearer token", "not-a-valid-jwt", fixture["request"], fixture["company"]["slug"], 401),
            ("company payload mismatch", token, {**fixture["request"], "company_id": 2}, fixture["company"]["slug"], 403),
            ("unauthorized company slug", token, fixture["request"], "forecast-promo-other", 403),
            ("user without company membership", unassigned_token, fixture["request"], fixture["company"]["slug"], 403),
        ]
        for label, tok, payload, slug, expected in auth_cases:
            py = request(py_base, tok, payload, slug)
            rs = request(rs_base, tok, payload, slug)
            if py[0] != expected or rs[0] != expected:
                raise AssertionError(f"{label}: expected HTTP {expected}, Python={py!r} Rust={rs!r}")
            print(f"PASS {label}: Python and Rust both return HTTP {expected}")

        for label, url, before in (("python", urls[0], initial_counts[0]), ("rust", urls[1], initial_counts[1])):
            after = inspect_counts(url)
            for table in ("forecast_runs", "forecast_points", "forecast_metrics", "forecast_decisions", "forecast_alerts"):
                if after[table] != 0:
                    raise AssertionError(f"{label} unexpectedly wrote {after[table]} rows to {table}")
            if after != before:
                raise AssertionError(f"{label} DB counts changed: before={before!r} after={after!r}")
        print("PASS no-persistence check: Python and Rust both recorded 0 rows across forecasting/operational tables")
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
