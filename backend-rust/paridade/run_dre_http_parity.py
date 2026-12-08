"""Durable Python/Rust DRE HTTP parity runner on disposable PostgreSQL 18."""
from __future__ import annotations

import asyncio
import base64
import json
from decimal import Decimal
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
COMPANY = "dre-parity"
ISSUER = ""
JWKS_URL = ""
KID = "pareto-dre-parity"


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def request(base: str, path: str, token: str, method="GET", payload=None, company=COMPANY):
    body = None if payload is None else json.dumps(payload).encode()
    req = urllib.request.Request(f"{base}{path}", data=body, method=method, headers={
        "Authorization": f"Bearer {token}", "x-company-slug": company,
        "Content-Type": "application/json", "x-request-id": "dre-parity-run",
    })
    try:
        response = urllib.request.urlopen(req, timeout=12)
    except urllib.error.HTTPError as error:
        return error.code, json.loads(error.read() or b"{}")
    with response:
        raw = response.read()
        return response.status, json.loads(raw) if raw else None


def wait_ready(url: str, process: subprocess.Popen, label: str, diagnostic_log: Path | None = None):
    deadline = time.monotonic() + 180
    while time.monotonic() < deadline:
        if process.poll() is not None:
            detail = diagnostic_log.read_text(encoding="utf-8", errors="replace")[-5000:] if diagnostic_log and diagnostic_log.exists() else ""
            raise RuntimeError(f"{label} exited ({process.returncode})\n{detail}")
        try:
            with urllib.request.urlopen(url, timeout=2):
                return
        except OSError:
            time.sleep(.25)
    raise RuntimeError(f"{label} not ready: {url}")


def differences(left, right, path="$", limit=40):
    # JSON has one numeric type. Booleans and numeric strings are distinct.
    if type(left) in (int, float) and type(right) in (int, float):
        return [] if left == right else [(path, left, right)]
    if type(left) is not type(right):
        return [(path, left, right)]
    if isinstance(left, dict):
        out = []
        for key in sorted(set(left) | set(right)):
            if key not in left or key not in right: out.append((f"{path}.{key}", left.get(key, "<missing>"), right.get(key, "<missing>")))
            else: out.extend(differences(left[key], right[key], f"{path}.{key}", limit))
            if len(out) >= limit: break
        return out
    if isinstance(left, list):
        out = []
        if len(left) != len(right): out.append((f"{path}.length", len(left), len(right)))
        for index, (a, b) in enumerate(zip(left, right)):
            out.extend(differences(a, b, f"{path}[{index}]", limit))
            if len(out) >= limit: break
        return out
    return [] if left == right else [(path, left, right)]


def bootstrap(pg_url: str):
    """Use the application's actual SQLModel metadata for all modeled tables."""
    script = r'''import asyncio, json, os
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlmodel import SQLModel
from app.core.database import register_sqlmodel_metadata
register_sqlmodel_metadata()
async def main():
    url = __import__('os').environ['DATABASE_URL'].replace('postgresql://','postgresql+asyncpg://')
    engine = create_async_engine(url)
    async with engine.begin() as conn:
        await conn.run_sync(SQLModel.metadata.create_all)
        # Better Auth's user/account tables are not SQLModel models.
        await conn.execute(text('CREATE TABLE "user" (id text primary key, name text, nickname text, image text, email text, role text, is_superuser boolean default false)'))
        await conn.execute(text('CREATE TABLE account ("accountId" text, "providerId" text, "userId" text)'))
        await conn.execute(text('INSERT INTO companies(id,slug,name,erp_server,erp_database,erp_user,erp_password,erp_driver,schema_name,is_active,created_at) VALUES (1,:slug,:name,\'local\',\'local\',\'local\',\'local\',\'local-driver\',\'public\',true,now()),(2,\'dre-parity-other\',\'DRE parity other\',\'local\',\'local\',\'local\',\'local\',\'local-driver\',\'public\',true,now())'), {'slug':os.environ['DRE_COMPANY'], 'name':'DRE parity'})
        await conn.execute(text('INSERT INTO "user"(id,name,email,role,is_superuser) VALUES (\'dre-admin\',\'DRE Test Admin\',\'dre@example.test\',\'admin\',true), (\'dre-preparer\',\'DRE Preparer\',\'preparer@example.test\',\'finance\',false), (\'dre-reviewer\',\'DRE Reviewer\',\'reviewer@example.test\',\'finance\',false), (\'dre-viewer\',\'DRE Viewer\',\'viewer@example.test\',\'finance\',false)'))
        await conn.execute(text('INSERT INTO account("accountId","providerId","userId") VALUES (\'dre-admin-sub\',\'clerk\',\'dre-admin\'), (\'dre-preparer-sub\',\'clerk\',\'dre-preparer\'), (\'dre-reviewer-sub\',\'clerk\',\'dre-reviewer\'), (\'dre-viewer-sub\',\'clerk\',\'dre-viewer\')'))
        await conn.execute(text("INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES ('dre-admin',1,'finance',true),('dre-preparer',1,'finance',false),('dre-reviewer',1,'finance',false),('dre-viewer',1,'finance',false),('dre-viewer',2,'finance',false)"))
        await conn.execute(text("INSERT INTO access_capabilities(key,resource,action,is_sensitive,created_at,updated_at) VALUES ('finance.view','finance','view',false,now(),now()),('finance.manage','finance','manage',false,now(),now()),('finance.approve','finance','approve',true,now(),now())"))
        await conn.execute(text("INSERT INTO access_roles(id,company_id,slug,name,default_scope,is_system,is_active,created_at,updated_at) VALUES (1,1,'dre-review','DRE Review','company',true,true,now(),now()),(2,1,'dre-viewer','DRE Viewer','company',true,true,now(),now()),(3,2,'dre-viewer','DRE Viewer','company',true,true,now(),now())"))
        await conn.execute(text("INSERT INTO access_role_capabilities(role_id,capability_id,created_at) SELECT 1,id,now() FROM access_capabilities WHERE key IN ('finance.view','finance.manage','finance.approve')"))
        await conn.execute(text("INSERT INTO access_role_capabilities(role_id,capability_id,created_at) SELECT role_id,id,now() FROM access_capabilities CROSS JOIN (VALUES (2),(3)) AS roles(role_id) WHERE key='finance.view'"))
        await conn.execute(text("INSERT INTO user_access_role_assignments(company_id,user_id,role_id,is_active,created_at,updated_at) VALUES (1,'dre-admin',1,true,now(),now()),(1,'dre-preparer',1,true,now(),now()),(1,'dre-reviewer',1,true,now(),now()),(1,'dre-viewer',2,true,now(),now()),(2,'dre-viewer',3,true,now(),now())"))
        # Separate non-admin actors exercise the self-approval rule.
        await conn.execute(text("INSERT INTO app_config(company_id,key,value) VALUES (1,'tax_percent','8.5'),(1,'commission_percent','10'),(1,'freight_percent','2')"))
        await conn.execute(text("INSERT INTO sales(company_id,erp_order_id,issue_date,total_value,total_cost,channel,status,items_count,items,uf,real_freight,freight_value,difal_amount) VALUES (1,9001,'2026-08-10',1000,400,'SHOPEE','Faturado',2,:items1,'SP',15,0,0),(1,9002,'2026-09-10',600,240,'Loja Virtual','Faturado',1,:items2,'SP',0,0,0)"), {'items1':'[{"code":"SKU-DRE","name":"Produto DRE","quantity":2,"price":500,"cost":200}]','items2':'[{"code":"SKU-DRE","name":"Produto DRE","quantity":1,"price":600,"cost":240}]'})
        await conn.execute(text("INSERT INTO sales(company_id,erp_order_id,issue_date,total_value,total_cost,channel,status,items_count,items,uf,real_freight,freight_value,difal_amount) VALUES (2,9101,'2026-08-10',777,300,'Loja Virtual','Faturado',1,:items,'SP',0,0,0)"), {'items':'[{"code":"SKU-OTHER","name":"Produto empresa 2","quantity":1,"price":777,"cost":300}]'})
        await conn.execute(text("INSERT INTO sale_items(sale_id,company_id,code,name,quantity,price,cost) SELECT id,1,'SKU-DRE','Produto DRE',items_count,total_value/items_count,total_cost/items_count FROM sales WHERE company_id=1"))
        await conn.execute(text("INSERT INTO sale_items(sale_id,company_id,code,name,quantity,price,cost) SELECT id,2,'SKU-OTHER','Produto empresa 2',items_count,total_value/items_count,total_cost/items_count FROM sales WHERE company_id=2"))
        await conn.execute(text("INSERT INTO financial_postings(company_id,type,title,competence_date,due_date,amount,status,beneficiary,attachments,dre_subcategory,created_at,updated_at) VALUES (1,'payable','CMV variavel','2026-08-12','2026-08-12',50,'paid','Fornecedor','[]','lisa_variavel',now(),now()),(1,'payable','ADS','2026-08-15','2026-08-15',30,'paid','Ads','[]','ads',now(),now()),(1,'payable','Salarios','2026-08-20','2026-08-20',80,'paid','Equipe','[]','salarios',now(),now()),(1,'payable','Juros','2026-08-25','2026-08-25',10,'paid','Banco','[]','juros',now(),now()),(1,'payable','Impostos recolhidos','2026-08-28','2026-08-28',40,'paid','Receita','[]','impostos_real',now(),now())"))
        await conn.execute(text("INSERT INTO inventory(company_id,material_id,product_name,sku,quantity,reserved,cost_price,synced_at) VALUES (1,809,'Produto DRE','SKU-DRE',10,0,200,now())"))
    await engine.dispose()
asyncio.run(main())'''
    env = os.environ.copy()
    env.update(DATABASE_URL=pg_url, DRE_COMPANY=COMPANY, PYTHONPATH=str(ROOT / "backend"))
    subprocess.run([str(PYTHON), "-c", script], cwd=ROOT / "backend", env=env, check=True)


def main() -> int:
    global ISSUER, JWKS_URL
    required = ["initdb.exe", "pg_ctl.exe", "createdb.exe"]
    if not PYTHON.is_file() or any(not (PG_BIN / exe).is_file() for exe in required):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")
    pg_port, jwks_port, py_port, rs_port = (free_port() for _ in range(4))
    ISSUER = f"http://127.0.0.1:{jwks_port}"
    JWKS_URL = f"{ISSUER}/.well-known/jwks.json"
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    numbers = key.public_key().public_numbers()
    jwks = json.dumps({"keys": [{"kty": "RSA", "use": "sig", "alg": "RS256", "kid": KID,
        "n": b64url(numbers.n.to_bytes((numbers.n.bit_length()+7)//8, "big")),
        "e": b64url(numbers.e.to_bytes((numbers.e.bit_length()+7)//8, "big"))}]}).encode()

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200 if self.path == "/.well-known/jwks.json" else 404)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(jwks)))
            self.end_headers()
            if self.path == "/.well-known/jwks.json": self.wfile.write(jwks)
        def log_message(self, *_): pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), Handler)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
    pg_dir = Path(tempfile.mkdtemp(prefix="pareto-dre-parity-"))
    pg_started = False
    processes = []
    rust_log = None
    try:
        subprocess.run([str(PG_BIN/"initdb.exe"), "-D", str(pg_dir/"data"), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN/"pg_ctl.exe"), "-D", str(pg_dir/"data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(pg_dir/"postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        db_names = ("pareto_dre_parity_python", "pareto_dre_parity_rust")
        for db_name in db_names:
            subprocess.run([str(PG_BIN/"createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", db_name], check=True)
        py_db_url = f"postgresql://postgres@127.0.0.1:{pg_port}/{db_names[0]}"
        rs_db_url = f"postgresql://postgres@127.0.0.1:{pg_port}/{db_names[1]}"
        bootstrap(py_db_url); bootstrap(rs_db_url)
        now = datetime.now(timezone.utc)
        tokens = {sub: jwt.encode({"sub": sub, "iss": ISSUER, "iat": now, "exp": now+timedelta(minutes=30)}, key, algorithm="RS256", headers={"kid":KID}) for sub in ("dre-admin-sub", "dre-preparer-sub", "dre-reviewer-sub", "dre-viewer-sub")}
        common = os.environ.copy()
        common.update(CLERK_ISSUER=ISSUER, CLERK_JWKS_URL=JWKS_URL, ENV="test", SECRET_KEY="dre-parity-only")
        pyenv = common | {"DATABASE_URL":py_db_url, "BIND_ADDR":f"127.0.0.1:{py_port}", "PYTHONPATH":str(ROOT/"backend")}
        rustenv = common | {"DATABASE_URL":rs_db_url, "BIND_ADDR":f"127.0.0.1:{rs_port}"}
        rust_log = (pg_dir / "rust.log").open("w", encoding="utf-8")
        rust_exe = ROOT / "backend-rust" / "target" / "debug" / "pareto-sales-api.exe"
        subprocess.run(["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"], cwd=ROOT/"backend-rust", check=True)
        rust_command = [str(rust_exe)]
        processes.append(subprocess.Popen([str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "critical"], cwd=ROOT/"backend", env=pyenv, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
        processes.append(subprocess.Popen(rust_command, cwd=ROOT/"backend-rust", env=rustenv, stdout=rust_log, stderr=rust_log))
        wait_ready(f"http://127.0.0.1:{py_port}/health", processes[0], "Python")
        wait_ready(f"http://127.0.0.1:{rs_port}/health", processes[1], "Rust", pg_dir / "rust.log")
        bases = (f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rs_port}")
        cases = [
            ("month", "/api/v1/finance/dre?year=2026&month=8&taxes_mode=estimated"),
            ("month-actual-taxes", "/api/v1/finance/dre?year=2026&month=8&taxes_mode=actual"),
            ("month-auto-taxes", "/api/v1/finance/dre?year=2026&month=8&taxes_mode=auto"),
            ("range", "/api/v1/finance/dre?start_date=2026-08-01&end_date=2026-08-31&taxes_mode=estimated"),
            ("comparative", "/api/v1/finance/dre/comparative?year=2026&month_start=8&month_end=9&taxes_mode=estimated"),
            ("periods", "/api/v1/finance/dre/periods?year=2026"),
            ("period-empty", "/api/v1/finance/dre/periods/2026/8"),
            ("empty-company-period", "/api/v1/finance/dre?year=2025&month=1&taxes_mode=estimated"),
            ("invalid-month", "/api/v1/finance/dre?year=2026&month=13"),
            ("invalid-tax-mode", "/api/v1/finance/dre?year=2026&month=8&taxes_mode=invalid"),
            ("invalid-comparative-range", "/api/v1/finance/dre/comparative?year=2026&month_start=9&month_end=8"),
        ]
        failures = 0
        admin = tokens["dre-admin-sub"]
        expected_snapshot = {}
        for label, path in cases:
            py = request(bases[0], path, admin); rs = request(bases[1], path, admin)
            expected = 400 if label.startswith("invalid-") else 200
            if py[0] != expected or rs[0] != expected or differences(py[1], rs[1]):
                print(f"DIFF {label}: status {py[0]} vs {rs[0]}")
                for diff in differences(py[1], rs[1]): print("  ", diff)
                failures += 1
            else:
                print(f"OK {label}: HTTP {py[0]}")
                if label == "month-auto-taxes":
                    margin = next(item["value"] for block in py[1]["blocks"] for item in block["items"] if item["key"] == "margem_liquida_real")
                    expected_snapshot = {
                        "net_revenue_snapshot": format(py[1]["net_revenue"], ".2f"),
                        "net_profit_snapshot": format(py[1]["net_income"], ".2f"),
                        "margin_snapshot": format(margin, ".2f"),
                    }
        other_path = "/api/v1/finance/dre?year=2026&month=8&taxes_mode=estimated"
        py_other = request(bases[0], other_path, tokens["dre-viewer-sub"], company="dre-parity-other")
        rs_other = request(bases[1], other_path, tokens["dre-viewer-sub"], company="dre-parity-other")
        if py_other[0] != rs_other[0] or differences(py_other[1], rs_other[1]):
            print(f"DIFF other-company: status {py_other[0]} vs {rs_other[0]}")
            for diff in differences(py_other[1], rs_other[1]): print("  ", diff)
            failures += 1
        else:
            print(f"OK other-company isolation: HTTP {py_other[0]}")
            print("MEASURED other-company gross_revenue:", py_other[1].get("gross_revenue"))
            if py_other[0] != 200 or py_other[1].get("gross_revenue") != 777:
                print("FAIL other-company isolation fixture assertion"); failures += 1
        for label, path in (("invalid-month", cases[-3][1]), ("invalid-tax-mode", cases[-2][1]), ("invalid-comparative-range", cases[-1][1])):
            py = request(bases[0], path, admin); rs = request(bases[1], path, admin)
            if py[0] != rs[0] or py[0] < 400:
                print(f"FAIL rejection {label}: HTTP {py[0]} vs {rs[0]}"); failures += 1
            else:
                print(f"OK rejection {label}: HTTP {py[0]}")
        # Snapshot key non-zero values to prove the fixture exercised revenue, CMV and postings.
        py = request(bases[0], cases[0][1], admin)
        if py[0] == 200:
            print("MEASURED month:", json.dumps({k:py[1].get(k) for k in ("gross_revenue","net_revenue","gross_profit","contribution_margin","ebitda","net_income","taxes_mode")}, ensure_ascii=False, sort_keys=True))
            if not (py[1].get("gross_revenue",0)>0 and py[1].get("net_income",0)!=0 and py[1].get("blocks")):
                print("FAIL non-zero fixture assertion"); failures += 1
        # Full review lifecycle and persisted audit trail; unique period 2026/8.
        route = "/api/v1/finance/dre/periods/2026/8"
        py = request(bases[0], route + "/submit-review", tokens["dre-viewer-sub"], "POST", {"notes":"must be denied"})
        rs = request(bases[1], route + "/submit-review", tokens["dre-viewer-sub"], "POST", {"notes":"must be denied"})
        if py[0] != rs[0] or py[0] != 403:
            print(f"FAIL insufficient permission: HTTP {py[0]} vs {rs[0]}"); failures += 1
        else:
            print("OK insufficient permission: HTTP 403")
        expected_status = {"submit":"in_review", "request-changes":"changes_requested", "resubmit":"in_review", "approve":"approved", "present":"presented"}
        expected_http = {"submit":200,"self-approve":403,"request-changes":200,"resubmit":200,"approve":200,"present":200}
        workflow_responses = {}
        for label, subject, method, payload, suffix in [
            ("submit", "dre-preparer-sub", "POST", {"notes":"Submitted by fixture"}, "/submit-review"),
            ("self-approve", "dre-preparer-sub", "POST", {"decision":"approve"}, "/decide"),
            ("request-changes", "dre-reviewer-sub", "POST", {"decision":"changes_requested","notes":"Reconcile source"}, "/decide"),
            ("resubmit", "dre-preparer-sub", "POST", {"notes":"Reconciled"}, "/submit-review"),
            ("approve", "dre-reviewer-sub", "POST", {"decision":"approve","notes":"Approved"}, "/decide"),
            ("present", "dre-admin-sub", "POST", {"notes":"Presented"}, "/present"),
        ]:
            path = route + suffix
            py = request(bases[0], path, tokens[subject], method, payload)
            rs = request(bases[1], path, tokens[subject], method, payload)
            workflow_responses[label] = (py, rs)
            if py[0] != expected_http[label] or rs[0] != expected_http[label]:
                print(f"FAIL workflow HTTP {label}: expected {expected_http[label]}, got {py[0]} vs {rs[0]}"); failures += 1
            if label in expected_status:
                expected = expected_status[label]
                if not (isinstance(py[1],dict) and py[1].get("status") == expected and isinstance(rs[1],dict) and rs[1].get("status") == expected):
                    print(f"FAIL workflow status {label}: expected {expected}, got {py[1].get('status') if isinstance(py[1],dict) else py[1]} vs {rs[1].get('status') if isinstance(rs[1],dict) else rs[1]}"); failures += 1
            if label == "self-approve" and (response_diffs := differences(py[1], rs[1])):
                print(f"DIFF workflow {label}: status {py[0]} vs {rs[0]}")
                for diff in response_diffs: print("  ", diff)
                failures += 1
            if label == "self-approve":
                for server_label, base, token in (("Python", bases[0], tokens["dre-admin-sub"]), ("Rust", bases[1], tokens["dre-admin-sub"])):
                    unchanged = request(base, route, token)
                    if unchanged[0] != 200 or unchanged[1].get("status") != "in_review":
                        print(f"FAIL self-approval transaction guard {server_label}: {unchanged}"); failures += 1
                    else:
                        print(f"OK self-approval transaction guard {server_label}: remains in_review")
        def valid_workflow_timestamps(payload):
            if not isinstance(payload, dict): return False
            values = {}
            try:
                for key in ("submitted_at", "reviewed_at", "presented_at", "created_at", "updated_at"):
                    if key not in payload:
                        return False
                    raw = payload[key]
                    if raw is not None and (not isinstance(raw, str) or len(raw) not in (19, 26) or raw[10] != "T"):
                        return False
                    values[key] = datetime.fromisoformat(raw.replace("Z", "+00:00")) if raw is not None else None
            except (AttributeError, ValueError):
                return False
            status = payload.get("status")
            if values["created_at"] is None or values["updated_at"] is None:
                return False
            if status in ("in_review", "changes_requested", "approved", "presented") and values["submitted_at"] is None:
                return False
            if status in ("changes_requested", "approved", "presented") and values["reviewed_at"] is None:
                return False
            if status == "presented" and values["presented_at"] is None:
                return False
            if values["created_at"] is not None and values["updated_at"] is not None and values["created_at"] > values["updated_at"]:
                return False
            # Re-submission can move submitted_at after the prior review timestamp.
            for before, after in (("created_at", "submitted_at"), ("created_at", "reviewed_at"), ("submitted_at", "reviewed_at"), ("reviewed_at", "presented_at"), ("submitted_at", "presented_at"), ("presented_at", "updated_at"), ("reviewed_at", "updated_at"), ("submitted_at", "updated_at")):
                if values[before] is not None and values[after] is not None and values[before] > values[after]:
                    if status == "in_review" and before == "submitted_at" and after == "reviewed_at":
                        continue
                    return False
            return True
        for label, (py, rs) in workflow_responses.items():
            if py[0] == 200 and rs[0] == 200:
                valid_dates = valid_workflow_timestamps(py[1]) and valid_workflow_timestamps(rs[1])
                if not valid_dates:
                    print(f"FAIL workflow timestamp format/order {label}"); failures += 1
                # Only permit cross-process differences in workflow instants, after validating each timeline.
                left, right = py[1].copy(), rs[1].copy()
                for key in ("submitted_at", "reviewed_at", "presented_at", "created_at", "updated_at"):
                    if left.get(key) is not None and right.get(key) is not None:
                        left[key] = right[key] = "<validated-instant>"
                diffs = differences(left, right)
                if diffs:
                    print(f"DIFF workflow {label} excluding validated instants:")
                    for diff in diffs: print("  ", diff)
                    failures += 1
                elif valid_dates:
                    print(f"OK workflow {label}: HTTP 200")
        for label, base, token in (("Python",bases[0],admin),("Rust",bases[1],admin)):
            final = request(base, route, token)
            print(f"PERSISTED {label}: {json.dumps(final,ensure_ascii=False,sort_keys=True)}")
            if final[0] != 200 or final[1].get("status") != "presented":
                print(f"FAIL final closing state in {label}"); failures += 1
            else:
                submitted = workflow_responses["submit"][0 if label == "Python" else 1][1]
                for key, expected in expected_snapshot.items():
                    at_submission = submitted.get(key)
                    if final[1].get(key) != expected or not isinstance(at_submission, str) or Decimal(at_submission) != Decimal(expected):
                        print(f"FAIL snapshot {label} {key}: submitted {at_submission!r}, presented {final[1].get(key)!r}, expected {expected}"); failures += 1
            rejected = request(base, route + "/submit-review", tokens["dre-preparer-sub"], "POST", {"notes":"must roll back"})
            if rejected[0] != 400:
                print(f"FAIL presented close was mutable in {label}: {rejected}"); failures += 1
            else:
                after_rejection = request(base, route, token)
                if after_rejection[0] != 200 or differences(final[1], after_rejection[1]):
                    print(f"FAIL transaction guard {label}: rejected mutation changed persisted state"); failures += 1
                else:
                    print(f"OK transaction guard {label}: rejected mutation left persisted state unchanged")
        for label, db_name in (("Python", db_names[0]), ("Rust", db_names[1])):
            db_url = f"postgresql://postgres@127.0.0.1:{pg_port}/{db_name}"
            result = subprocess.run([str(PG_BIN/"psql.exe"), db_url, "-At", "-c", "SELECT action || ':' || count(*) FROM audit_events WHERE entity_type='dre_period_closing' GROUP BY action ORDER BY action"], check=True, capture_output=True, text=True)
            print(f"AUDIT {label}: {result.stdout.strip().replace(chr(10), ', ')}")
            count = subprocess.run([str(PG_BIN/"psql.exe"), db_url, "-At", "-c", "SELECT count(*) FROM audit_events WHERE entity_type='dre_period_closing'"], check=True, capture_output=True, text=True).stdout.strip()
            expected_counts = "finance.dre_presented:1, finance.dre_review_approve:1, finance.dre_review_changes_requested:1, finance.dre_review_submitted:2"
            if result.stdout.strip().replace(chr(10), ", ") != expected_counts:
                print(f"FAIL audit actions for {label}: {result.stdout.strip().replace(chr(10), ', ')}"); failures += 1
            if count != "5": print(f"FAIL audit event count for {label}: {count}"); failures += 1
        print(f"DRE HTTP parity failures: {failures}")
        rust_log.flush()
        diagnostics = [line.rstrip() for line in (pg_dir / "rust.log").read_text(encoding="utf-8", errors="replace").splitlines() if "DRE handler failure" in line or "DRE database query failed" in line]
        for line in diagnostics[-20:]: print("RUST DIAGNOSTIC:", line)
        return int(bool(failures))
    finally:
        for process in reversed(processes):
            if process.poll() is None:
                process.terminate()
                try: process.wait(timeout=10)
                except subprocess.TimeoutExpired: process.kill()
        if pg_started:
            subprocess.run([str(PG_BIN/"pg_ctl.exe"), "-D", str(pg_dir/"data"), "-m", "fast", "stop"], check=False, stdout=subprocess.DEVNULL)
        jwks_server.shutdown(); jwks_server.server_close()
        if rust_log: rust_log.close()
        shutil.rmtree(pg_dir, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
