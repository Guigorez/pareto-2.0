"""Compare Python and Rust forecasting alert reads and acknowledgement on disposable PostgreSQL."""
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
FIXTURE = Path(__file__).with_name("fixtures") / "forecasting_alerts.json"
KID = "pareto-forecast-alert-parity"


def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def request(base, token, path, method="GET", payload=None, company="forecast-parity-a"):
    raw = None if payload is None else json.dumps(payload).encode()
    headers = {"x-company-slug": company, "Content-Type": "application/json", "x-request-id": "forecast-alert-parity"}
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
from datetime import date,datetime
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
  await c.execute(text("CREATE TABLE IF NOT EXISTS \"user\" (id text primary key, name text, nickname text, image text, email text, role text, is_superuser boolean default false)"))
  await c.execute(text("CREATE TABLE IF NOT EXISTS account (\"accountId\" text, \"providerId\" text, \"userId\" text)"))
  await c.execute(text("INSERT INTO companies(id,slug,name,erp_server,erp_database,erp_user,erp_password,erp_driver,schema_name,is_active,created_at) VALUES (1,'forecast-parity-a','Forecast A','local','local','local','local','local','public',true,now()),(2,'forecast-parity-b','Forecast B','local','local','local','local','local','public',true,now())"))
  identities=data['identities']
  for i,u in enumerate(identities,1):
   await c.execute(text('INSERT INTO "user"(id,name,email,role,is_superuser) VALUES (:id,:name,:email,:role,false)'),{'id':u['user_id'],'name':u['user_id'],'email':u['user_id']+'@example.test','role':u['role']})
   await c.execute(text('INSERT INTO account("accountId","providerId","userId") VALUES (:sub,\'clerk\',:id)'),{'sub':u['subject'],'id':u['user_id']})
   company=1 if u['company']=='forecast-parity-a' else 2
   await c.execute(text('INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES (:id,:company,\'user\',true)'),{'id':u['user_id'],'company':company})
  await c.execute(text("INSERT INTO access_capabilities(id,key,resource,action,is_sensitive,created_at,updated_at) VALUES (1,'procurement.orders_manage','procurement','orders_manage',false,now(),now()) ON CONFLICT (id) DO NOTHING"))
  await c.execute(text("INSERT INTO access_roles(id,company_id,slug,name,default_scope,is_system,is_active,created_at,updated_at) VALUES (1,1,'forecast-manager','Forecast Manager','company',true,true,now(),now()),(2,2,'forecast-manager','Forecast Manager','company',true,true,now(),now()) ON CONFLICT (id) DO NOTHING"))
  await c.execute(text("INSERT INTO access_role_capabilities(id,role_id,capability_id,created_at) VALUES (1,1,1,now()),(2,2,1,now()) ON CONFLICT (id) DO NOTHING"))
  await c.execute(text("INSERT INTO user_access_role_assignments(id,company_id,user_id,role_id,is_active,created_at,updated_at) VALUES (1,1,'forecast-manager',1,true,now(),now()),(2,2,'forecast-other',2,true,now(),now()) ON CONFLICT (id) DO NOTHING"))
  for a in data['alerts']:
   a['created_at']=datetime.fromisoformat(a['created_at'])
   a['stockout_date']=date.fromisoformat(a['stockout_date']) if a['stockout_date'] else None
   await c.execute(text("INSERT INTO forecast_alerts(id,company_id,sku,product_name,alert_type,severity,current_stock,inbound_stock,projected_weekly_demand,coverage_days,lead_time_days,stockout_date,financial_impact,revenue_at_risk,margin_at_risk,capital_at_risk,price_source,data_confidence,suggested_action,status,acknowledged_by,created_at,updated_at) VALUES (:id,:company_id,:sku,:product_name,:alert_type,:severity,:current_stock,:inbound_stock,:projected_weekly_demand,:coverage_days,:lead_time_days,:stockout_date,:financial_impact,:revenue_at_risk,:margin_at_risk,:capital_at_risk,:price_source,:data_confidence,:suggested_action,:status,:acknowledged_by,:created_at,:created_at)"),a)
  for run in data['runs']:
   run['start_date']=date.fromisoformat(run['start_date']); run['end_date']=date.fromisoformat(run['end_date']); run['created_at']=datetime.fromisoformat(run['created_at'])
   await c.execute(text("INSERT INTO forecast_runs(id,company_id,series_id,provider,model_version,frequency,horizon,start_date,end_date,status,created_at) VALUES (:id,:company_id,:series_id,:provider,:model_version,:frequency,:horizon,:start_date,:end_date,:status,:created_at)"),run)
  for item in data.get('scan_inventory',[]):
   await c.execute(text("INSERT INTO inventory(company_id,material_id,product_name,sku,quantity,reserved,cost_price,synced_at) VALUES (:company_id,:material_id,:product_name,:sku,:quantity,:reserved,:cost_price,now())"),item)
 await engine.dispose()
asyncio.run(main())'''
    env = os.environ.copy()
    env.update(DATABASE_URL=database_url, PYTHONPATH=str(ROOT / "backend"), FORECAST_FIXTURE=json.dumps(fixture))
    subprocess.run([str(PYTHON), "-c", code], cwd=ROOT / "backend", env=env, check=True)


def compare(label, left, right, expected=200):
    if left != right or left[0] != expected:
        raise AssertionError(f"{label}: mismatch, expected HTTP {expected}\nPython={left!r}\nRust={right!r}")
    print(f"PASS {label}: HTTP {expected} response parity")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path)
    args = parser.parse_args()
    rust_project = ROOT / "backend-rust"
    rust_bin = (args.rust_bin or rust_project / "target/debug/pareto-sales-api.exe").resolve()
    if args.rust_bin and not rust_bin.is_file():
        parser.error(f"Rust executable not found: {rust_bin}")
    if not PYTHON.is_file() or any(not (PG_BIN / name).is_file() for name in ("initdb.exe", "pg_ctl.exe", "createdb.exe")):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")
    if not args.rust_bin:
        subprocess.run(["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"], cwd=rust_project, check=True)
    fixture = json.loads(FIXTURE.read_text(encoding="utf-8"))
    work = Path(tempfile.mkdtemp(prefix="pareto-forecast-alert-parity-"))
    pgdata = work / "pgdata"
    pgport, jwks_port, py_port, rust_port = (free_port() for _ in range(4))
    processes, pg_started, jwks_server = [], False, None
    try:
        subprocess.run([str(PG_BIN / "initdb.exe"), "-D", str(pgdata), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(pgdata), "-o", f"-h 127.0.0.1 -p {pgport}", "-l", str(work / "postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        urls = []
        for db in ("forecast_python_parity", "forecast_rust_parity"):
            subprocess.run([str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pgport), "-U", "postgres", db], check=True)
            url = f"postgresql://postgres@127.0.0.1:{pgport}/{db}"
            bootstrap(url, fixture)
            urls.append(url)

        key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        issuer = f"http://127.0.0.1:{jwks_port}"
        public = key.public_key().public_numbers()
        jwks_value = {"keys": [{"kty":"RSA","use":"sig","alg":"RS256","kid":KID,"n":b64url(public.n.to_bytes((public.n.bit_length()+7)//8,"big")),"e":b64url(public.e.to_bytes((public.e.bit_length()+7)//8,"big"))}]}
        jwks = json.dumps(jwks_value).encode()
        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                self.send_response(200 if self.path == "/.well-known/jwks.json" else 404)
                self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(jwks))); self.end_headers()
                if self.path == "/.well-known/jwks.json": self.wfile.write(jwks)
            def log_message(self, *_args): pass
        jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), Handler)
        threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
        tokens = {}
        for identity in fixture["identities"]:
            now = datetime.now(timezone.utc)
            tokens[identity["user_id"]] = jwt.encode({"sub":identity["subject"],"iss":issuer,"iat":now,"exp":now+timedelta(minutes=20)},key,algorithm="RS256",headers={"kid":KID})
        common = os.environ.copy(); common.update(CLERK_ISSUER=issuer, CLERK_JWKS_URL=issuer+"/.well-known/jwks.json", ENV="test", SECRET_KEY="local-forecast-parity-only")
        pyenv = common.copy(); pyenv.update(DATABASE_URL=urls[0], BIND_ADDR=f"127.0.0.1:{py_port}", PYTHONPATH=str(ROOT/"backend"))
        rustenv = common.copy(); rustenv.update(DATABASE_URL=urls[1], BIND_ADDR=f"127.0.0.1:{rust_port}")
        logs = []
        for label, cmd, env in (("python",[str(PYTHON),"-m","uvicorn","app.main:app","--host","127.0.0.1","--port",str(py_port),"--lifespan","off","--log-level","error"],pyenv),("rust",[str(rust_bin)],rustenv)):
            log = work / f"{label}.log"; logs.append(log); stream = log.open("w",encoding="utf-8")
            proc = subprocess.Popen(cmd,cwd=ROOT,env=env,stdout=stream,stderr=subprocess.STDOUT); processes.append((proc,stream))
        wait_ready(f"http://127.0.0.1:{py_port}/health",processes[0][0],"Python",logs[0]); wait_ready(f"http://127.0.0.1:{rust_port}/health",processes[1][0],"Rust",logs[1])
        py, rs = f"http://127.0.0.1:{py_port}/api/v1/forecasting/alerts", f"http://127.0.0.1:{rust_port}/api/v1/forecasting/alerts"
        manager = tokens["forecast-manager"]
        py_providers = request(py.rsplit("/alerts", 1)[0], manager, "/providers")
        rust_providers = request(rs.rsplit("/alerts", 1)[0], manager, "/providers")
        assert py_providers[0] == rust_providers[0] == 200
        expected_providers = [
            row | {"status": "unavailable"}
            if row["provider"] in {"ets", "ridge_arx", "adaptive_mean_reversion"}
            else row
            for row in py_providers[1]
        ]
        compare("provider discovery and known unavailable Rust providers", (200, expected_providers), rust_providers)
        compare("SKU run history", request(py.rsplit("/alerts",1)[0], manager, "/runs/SKU-A"), request(rs.rsplit("/alerts",1)[0], manager, "/runs/SKU-A"))
        for label, suffix in (("default active listing", ""),("severity filter", "?severity=critical"),("SKU filter", "?sku=%20SKU-A%20"),("status filter", "?status=acknowledged")):
            compare(label, request(py, manager, suffix), request(rs, manager, suffix))
        # Alert data is time-fixed, so acknowledge responses can be compared after removing DB clock fields.
        ack_py = request(py, manager, "/101/acknowledge", "POST", {"notes":"nÃ£o persistir"})
        ack_rs = request(rs, manager, "/101/acknowledge", "POST", {"notes":"nÃ£o persistir"})
        for response in (ack_py, ack_rs):
            if response[0] == 200: response[1].pop("created_at", None)
        compare("acknowledgement response", ack_py, ack_rs)
        compare("acknowledged readback", request(py, manager, "?status=acknowledged&sku=SKU-A"), request(rs, manager, "?status=acknowledged&sku=SKU-A"))
        compare("read permission does not require procurement manage", request(py, tokens["forecast-reader"], ""), request(rs, tokens["forecast-reader"], ""))
        compare("write permission denial", request(py, tokens["forecast-reader"], "/102/acknowledge", "POST", {}), request(rs, tokens["forecast-reader"], "/102/acknowledge", "POST", {}), 403)
        compare("cross-tenant alert concealment", request(py, tokens["forecast-other"], "/101/acknowledge", "POST", {}, "forecast-parity-b"), request(rs, tokens["forecast-other"], "/101/acknowledge", "POST", {}, "forecast-parity-b"), 404)
        scan_path = "/alerts/scan?lead_time_days=84"
        scan_first_py = request(py.rsplit("/alerts",1)[0], manager, scan_path, "POST")
        scan_first_rs = request(rs.rsplit("/alerts",1)[0], manager, scan_path, "POST")
        for response in (scan_first_py, scan_first_rs): response[1].pop("scanned_at", None)
        compare("inventory scan creates tenant alert", scan_first_py, scan_first_rs)
        if scan_first_py[1]["alerts_count"] != 1 or scan_first_py[1]["info_alerts"] != 1:
            raise AssertionError(f"expected one dead-stock alert: {scan_first_py!r}")
        scan_repeat_py = request(py.rsplit("/alerts",1)[0], manager, scan_path, "POST")
        scan_repeat_rs = request(rs.rsplit("/alerts",1)[0], manager, scan_path, "POST")
        for response in (scan_repeat_py, scan_repeat_rs): response[1].pop("scanned_at", None)
        compare("inventory scan repeat refreshes alert", scan_repeat_py, scan_repeat_rs)
        compare("scan requires procurement capability", request(py.rsplit("/alerts",1)[0], tokens["forecast-reader"], scan_path, "POST"), request(rs.rsplit("/alerts",1)[0], tokens["forecast-reader"], scan_path, "POST"), 403)
        compare("scan tenant isolation", request(py.rsplit("/alerts",1)[0], manager, scan_path, "POST", company="forecast-parity-b"), request(rs.rsplit("/alerts",1)[0], manager, scan_path, "POST", company="forecast-parity-b"), 403)
        inspect = r'''import asyncio,json,os
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
async def main():
 e=create_async_engine(os.environ['DATABASE_URL'].replace('postgresql://','postgresql+asyncpg://'))
 async with e.connect() as c:
  row=(await c.execute(text("SELECT id,company_id,status,acknowledged_by,acknowledged_at,updated_at FROM forecast_alerts WHERE id=101"))).mappings().one()
  events=(await c.execute(text("SELECT company_id,actor_id,action,entity_type,entity_id,entity_label_snapshot,outcome,changes_json::jsonb AS changes FROM audit_events WHERE action='forecast.inventory_alert_acknowledged' ORDER BY id"))).mappings().all()
  active=(await c.execute(text("SELECT company_id,sku,status FROM forecast_alerts WHERE alert_type='dead_stock' ORDER BY company_id,id"))).mappings().all()
  print(json.dumps({'alert':dict(row),'events':[dict(x) for x in events],'scan_alerts':[dict(x) for x in active]},default=str,sort_keys=True))
 await e.dispose()
asyncio.run(main())'''
        persisted = []
        for url in urls:
            env = os.environ.copy(); env.update(DATABASE_URL=url,PYTHONPATH=str(ROOT/"backend"))
            persisted.append(json.loads(subprocess.check_output([str(PYTHON),"-c",inspect],cwd=ROOT/"backend",env=env,text=True)))
        if persisted[0]["alert"]["status"] != "acknowledged" or persisted[1]["alert"]["status"] != "acknowledged": raise AssertionError(f"acknowledgement not persisted: {persisted!r}")
        for item in persisted:
            item["alert"].pop("acknowledged_at",None); item["alert"].pop("updated_at",None)
        if persisted[0] != persisted[1] or len(persisted[0]["events"]) != 1: raise AssertionError(f"persisted state/audit mismatch: {persisted!r}")
        print("PASS PostgreSQL persistence: acknowledged state and one audit event match in isolated databases")
        for item in persisted:
            rows=item["scan_alerts"]
            if len(rows)!=2 or sum(1 for row in rows if row["company_id"]==1 and row["status"]=="active")!=1 or sum(1 for row in rows if row["company_id"]==2)!=0:
                raise AssertionError(f"scan persistence/repeat/tenant mismatch: {rows!r}")
        print("PASS PostgreSQL scan persistence: repeat resolves the previous alert and leaves one active alert for company A")
        return 0
    finally:
        for proc, stream in processes:
            if proc.poll() is None: proc.terminate()
            try: proc.wait(timeout=10)
            except subprocess.TimeoutExpired: proc.kill(); proc.wait()
            stream.close()
        if jwks_server: jwks_server.shutdown(); jwks_server.server_close()
        if pg_started: subprocess.run([str(PG_BIN/"pg_ctl.exe"),"-D",str(pgdata),"-m","fast","stop"],check=False,stdout=subprocess.DEVNULL)
        shutil.rmtree(work,ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
