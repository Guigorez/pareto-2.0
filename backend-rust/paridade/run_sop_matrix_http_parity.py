"""Compare Python and Rust S&OP read APIs on two disposable PostgreSQL 18 databases."""
from __future__ import annotations

import base64
import importlib.util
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
PG = Path(r"C:\Program Files\PostgreSQL\18\bin")
GOALS_RUNNER = ROOT / "backend-rust" / "paridade" / "run_sales_goals_http_parity.py"
COMPANY = "sales-goals-parity"
KID = "pareto-sop-matrix-parity"


def port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def b64(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode()


def request(base: str, token: str | None, path: str, company: str = COMPANY):
    headers = {"x-company-slug": company}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(base + path, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=30) as response:
            return response.status, json.loads(response.read() or b"null")
    except urllib.error.HTTPError as error:
        body = error.read()
        try:
            payload = json.loads(body or b"null")
        except json.JSONDecodeError:
            payload = body.decode(errors="replace")
        return error.code, payload


def wait_ready(url: str, process: subprocess.Popen, label: str, log: Path):
    deadline = time.monotonic() + 180
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError(f"{label} exited ({process.returncode}): {log.read_text(errors='replace')[-5000:]}")
        try:
            with urllib.request.urlopen(url, timeout=2):
                return
        except OSError:
            time.sleep(0.25)
    raise RuntimeError(f"{label} did not become ready")


def bootstrap(url: str):
    # Reuse the existing runner's SQLModel registration and auth/tenant schema fixture.
    spec = importlib.util.spec_from_file_location("sales_goals_setup", GOALS_RUNNER)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    module.bootstrap(url)

    seed = r'''import asyncio, json, os
from datetime import date
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
async def main():
 url=os.environ['DATABASE_URL'].replace('postgresql://','postgresql+asyncpg://'); engine=create_async_engine(url)
 async with engine.begin() as c:
  # Distinct stock, sale, goal and catalog inputs exercise year rollover, fixed costs,
  # sales status exclusions, negative targets, and real multi-item import allocation.
  await c.execute(text("INSERT INTO inventory(company_id,material_id,product_name,sku,quantity,reserved,cost_price,synced_at) VALUES (1,7002,'Widget 2L','5018',4,0,18,now())"))
  await c.execute(text("INSERT INTO sop_sheets(id,company_id,name,start_year,start_month,end_year,end_month,display_order,created_at,updated_at) VALUES (3,1,'Empty sheet',2025,12,2026,3,2,now(),now())"))
  await c.execute(text("INSERT INTO sop_sheet_products(sheet_id,material_id,initial_stock,display_order,created_at) VALUES (1,7002,4,2,now())"))
  await c.execute(text("DELETE FROM sop_targets WHERE company_id=1 AND material_id IN (7001,7002) AND year BETWEEN 2025 AND 2026"))
  await c.execute(text("INSERT INTO sop_targets(company_id,material_id,year,month,target_qty,target_price,planned_purchase_qty,created_at,updated_at) VALUES (1,7001,2025,12,-2,19,0,now(),now()),(1,7002,2025,12,3,35,0,now(),now()),(1,7001,2026,1,8,21,15,now(),now()),(1,7002,2026,1,5,39,25,now(),now()),(1,7001,2026,2,0,18,10,now(),now()),(1,7002,2026,2,6,40,5,now(),now()),(1,7001,2026,3,0,0,-4,now(),now())"))
  await c.execute(text("INSERT INTO sales(company_id,erp_order_id,issue_date,freight_value,total_value,total_cost,channel,status,items_count,items) VALUES (1,7101,'2025-12-12',0,100,35,'SITE','entregue',2,'[]'),(1,7102,'2025-12-13',0,10,5,'SITE','cancelado',1,'[]'),(1,7103,'2026-01-12',0,20,10,'SITE','entregue',1,'[]'),(1,7104,'2026-01-13',0,5,3,'SITE','estornado',1,'[]'),(1,7105,'2026-02-02',0,6,2,'SITE','entregue',1,'[]'),(1,7106,'2025-12-14',0,100,35,'SITE','entregue',2,'[]'),(2,7101,'2026-01-12',0,999,0,'SITE','entregue',1,'[]')"))
  await c.execute(text("INSERT INTO sale_items(sale_id,company_id,code,name,quantity,price,cost,real_commission) SELECT id,company_id,'7001','Goal Widget',-1.5,100,35,0 FROM sales WHERE erp_order_id=7101 AND company_id=1"))
  await c.execute(text("INSERT INTO sale_items(sale_id,company_id,code,name,quantity,price,cost,real_commission) SELECT id,company_id,'7002','Widget 2L',3.5,35,18,0 FROM sales WHERE erp_order_id=7101 AND company_id=1"))
  await c.execute(text("INSERT INTO sale_items(sale_id,company_id,code,name,quantity,price,cost,real_commission) SELECT id,company_id,'7001','Goal Widget',0.5,100,35,0 FROM sales WHERE erp_order_id=7106 AND company_id=1"))
  await c.execute(text("INSERT INTO sale_items(sale_id,company_id,code,name,quantity,price,cost,real_commission) SELECT id,company_id,'7002','Widget 2L',-0.5,35,18,0 FROM sales WHERE erp_order_id=7106 AND company_id=1"))
  await c.execute(text("INSERT INTO sale_items(sale_id,company_id,code,name,quantity,price,cost,real_commission) SELECT id,company_id,'7001','Goal Widget',4,20,10,0 FROM sales WHERE erp_order_id=7102 AND company_id=1"))
  await c.execute(text("INSERT INTO sale_items(sale_id,company_id,code,name,quantity,price,cost,real_commission) SELECT id,company_id,'7001','Goal Widget',2,20,10,0 FROM sales WHERE erp_order_id=7103 AND company_id=1"))
  await c.execute(text("INSERT INTO sale_items(sale_id,company_id,code,name,quantity,price,cost,real_commission) SELECT id,company_id,'7002','Widget 2L',-1,39,18,0 FROM sales WHERE erp_order_id=7103 AND company_id=1"))
  await c.execute(text("INSERT INTO sale_items(sale_id,company_id,code,name,quantity,price,cost,real_commission) SELECT id,company_id,'7001','Goal Widget',5,20,10,0 FROM sales WHERE erp_order_id=7104 AND company_id=1"))
  await c.execute(text("INSERT INTO sale_items(sale_id,company_id,code,name,quantity,price,cost,real_commission) SELECT id,company_id,'7002','Widget 2L',-2,40,18,0 FROM sales WHERE erp_order_id=7105 AND company_id=1"))
  await c.execute(text("DELETE FROM app_config WHERE company_id=1 AND key IN ('commission_percent','freight_percent','tax_percent','ads_percent','logistics_fixed_per_order','logistics_fixed_per_item','fixed_cost_unit','quick_purchase_premissas')"))
  await c.execute(text("INSERT INTO app_config(company_id,key,value) VALUES (1,'commission_percent','3.25'),(1,'freight_percent','1.75'),(1,'tax_percent','11'),(1,'ads_percent','2'),(1,'logistics_fixed_per_order','1.5'),(1,'logistics_fixed_per_item','0.75'),(1,'fixed_cost_unit','0.4')"))
  premises={'exchange_rate':5.25,'freight_value':100,'insurance_value':10,'thc_value':20,'siscomex_value':0,'freight_agent_fee':15,'merchant_marine_tax':0,'storage_fee':7,'li_licensing_fee':3,'customs_broker_fee':9,'national_transport_cost':11,'lisa_reception_fee':3,'extra_cost':5,'icms_fixed_cost':12,'advisory_fee':2}
  await c.execute(text("INSERT INTO app_config(company_id,key,value) VALUES (1,'quick_purchase_premissas',:value)"),{'value':json.dumps(premises)})
 from sqlmodel.ext.asyncio.session import AsyncSession
 from app.modules.purchase.models import PurchaseItem
 from app.modules.inventory.models import ProductProfile
 from app.modules.finance.models import FinancialPosting
 async with AsyncSession(engine, expire_on_commit=False) as session:
  session.add_all([
   PurchaseItem(company_id=1,product_name='Goal Widget',product_sku='SKU-GOAL',ncm_code='00000000',quantity=1,unit_fob=10,quantity_per_carton=10,carton_length=40,carton_width=30,carton_height=20,carton_cbm=.024,carton_net_weight=10,carton_gross_weight=12,ii_tax_rate=.12,ipi_tax_rate=.05,pis_tax_rate=.0165,cofins_tax_rate=.076,icms_rate=.18,sale_price=21),
   PurchaseItem(company_id=1,product_name='Widget 2L',product_sku='5018',ncm_code='00000000',quantity=1,unit_fob=16,quantity_per_carton=5,carton_length=50,carton_width=40,carton_height=30,carton_cbm=.06,carton_net_weight=8,carton_gross_weight=10,ii_tax_rate=.20,ipi_tax_rate=.05,pis_tax_rate=.0165,cofins_tax_rate=.076,icms_rate=.18,sale_price=39),
   ProductProfile(company_id=1,product_sku='SKU-GOAL',tax_credit=2.5,is_hidden=False),
   ProductProfile(company_id=1,product_sku='5018',tax_credit=1.25,is_hidden=False),
   FinancialPosting(company_id=1,type='payable',title='SOP parity fixed Jan',status='pending',amount=120,fines=5,interest=2,dre_subcategory='aluguel',due_date=date(2026,1,10),competence_date=date(2026,1,4),beneficiary='SOP fixture'),
   FinancialPosting(company_id=1,type='payable',title='SOP parity recurring',status='pending',amount=50,fines=0,interest=0,dre_subcategory='software',recurrence_period='monthly',due_date=date(2025,11,5),competence_date=date(2025,11,1),beneficiary='SOP fixture'),
   FinancialPosting(company_id=1,type='payable',title='SOP parity cancelled',status='cancelled',amount=999,fines=0,interest=0,dre_subcategory='fixed',due_date=date(2026,1,1),competence_date=date(2026,1,1),beneficiary='SOP fixture'),
  ])
  await session.commit()
 await engine.dispose()
asyncio.run(main())'''
    env = os.environ.copy()
    env.update(DATABASE_URL=url, PYTHONPATH=str(ROOT / "backend"))
    subprocess.run([str(PYTHON), "-c", seed], cwd=ROOT / "backend", env=env, check=True)


def compare(left, right, path="$", eps=1e-8):
    if isinstance(left, (int, float)) and not isinstance(left, bool) and isinstance(right, (int, float)) and not isinstance(right, bool):
        return [] if abs(float(left) - float(right)) <= eps else [(path, left, right)]
    if type(left) is not type(right):
        return [(path, left, right)]
    if isinstance(left, dict):
        out = []
        for key in sorted(set(left) | set(right)):
            if key not in left or key not in right:
                out.append((f"{path}.{key}", left.get(key, "<missing>"), right.get(key, "<missing>")))
            else:
                out.extend(compare(left[key], right[key], f"{path}.{key}", eps))
            if len(out) >= 30:
                break
        return out
    if isinstance(left, list):
        out = []
        if len(left) != len(right):
            out.append((f"{path}.length", len(left), len(right)))
        for index, (a, b) in enumerate(zip(left, right)):
            out.extend(compare(a, b, f"{path}[{index}]", eps))
            if len(out) >= 30:
                break
        return out
    return [] if left == right else [(path, left, right)]


def main() -> int:
    if not PYTHON.is_file() or any(not (PG / binary).is_file() for binary in ("initdb.exe", "pg_ctl.exe", "createdb.exe")):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")
    pg_port, jwks_port, py_port, rust_port = (port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    public_numbers = private_key.public_key().public_numbers()
    jwks = json.dumps({"keys": [{"kty": "RSA", "use": "sig", "alg": "RS256", "kid": KID,
        "n": b64(public_numbers.n.to_bytes((public_numbers.n.bit_length() + 7) // 8, "big")),
        "e": b64(public_numbers.e.to_bytes((public_numbers.e.bit_length() + 7) // 8, "big"))}]}).encode()

    class JWKSHandler(BaseHTTPRequestHandler):
        def do_GET(self):
            body = jwks if self.path == "/.well-known/jwks.json" else b"{}"
            self.send_response(200 if self.path == "/.well-known/jwks.json" else 404)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        def log_message(self, *_):
            pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), JWKSHandler)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
    scratch = Path(tempfile.mkdtemp(prefix="pareto-sop-matrix-parity-"))
    processes = []
    pg_started = False
    log_handle = None
    failures = 0
    try:
        subprocess.run([str(PG / "initdb.exe"), "-D", str(scratch / "data"), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG / "pg_ctl.exe"), "-D", str(scratch / "data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch / "postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        for name in ("sop_python", "sop_rust"):
            subprocess.run([str(PG / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", name], check=True)
        db_urls = [f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in ("sop_python", "sop_rust")]
        for url in db_urls:
            bootstrap(url)

        now = datetime.now(timezone.utc)
        token = jwt.encode({"sub": "goal-admin-sub", "iss": issuer, "iat": now,
                            "exp": now + timedelta(minutes=30)}, private_key,
                           algorithm="RS256", headers={"kid": KID})
        env = os.environ.copy()
        env.update(CLERK_ISSUER=issuer, CLERK_JWKS_URL=issuer + "/.well-known/jwks.json", ENV="test", SECRET_KEY="sop-parity-only")
        py_env = env | {"DATABASE_URL": db_urls[0], "BIND_ADDR": f"127.0.0.1:{py_port}", "PYTHONPATH": str(ROOT / "backend")}
        rust_env = env | {"DATABASE_URL": db_urls[1], "BIND_ADDR": f"127.0.0.1:{rust_port}"}
        cargo_home = ROOT / ".cargo-vendas"
        rustup_home = ROOT / ".rustup-vendas"
        if cargo_home.is_dir(): rust_env["CARGO_HOME"] = str(cargo_home)
        if rustup_home.is_dir(): rust_env["RUSTUP_HOME"] = str(rustup_home)
        subprocess.run(["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"], cwd=ROOT / "backend-rust", env=rust_env, check=True)
        rust_log = scratch / "rust.log"
        log_handle = rust_log.open("w", encoding="utf-8")
        processes.append(subprocess.Popen([str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "critical"], cwd=ROOT / "backend", env=py_env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
        processes.append(subprocess.Popen([str(ROOT / "backend-rust" / "target" / "debug" / "pareto-sales-api.exe")], cwd=ROOT / "backend-rust", env=rust_env, stdout=log_handle, stderr=log_handle))
        wait_ready(f"http://127.0.0.1:{py_port}/health", processes[0], "Python", scratch / "python.log")
        wait_ready(f"http://127.0.0.1:{rust_port}/health", processes[1], "Rust", rust_log)
        bases = (f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rust_port}")

        def both(label, path, expected=200, auth=token, company=COMPANY):
            nonlocal failures
            py = request(bases[0], auth, path, company)
            rs = request(bases[1], auth, path, company)
            if py[0] != rs[0]:
                diffs = [("$.status", py[0], rs[0])]
            elif py[0] == 401:
                # Auth error wording is owned by each API's global auth layer; the status is the contract here.
                diffs = []
            else:
                diffs = compare(py[1], rs[1])
            if py[0] != expected or diffs:
                print(f"DIFF {label}: statuses Python={py[0]} Rust={rs[0]} expected={expected}; {diffs[:12]}")
                failures += 1
            else:
                result = "status matches" if py[0] == 401 else "payload equal"
                print(f"OK {label}: HTTP {py[0]}, {result}")
            return py

        matrix = "/api/v1/sales/sop/matrix?sheet_id=1&start_year=2025&start_month=12&end_year=2026&end_month=3"
        both("auth required", matrix, expected=401, auth=None)
        status, matrix_body = both("year boundary, sales, stock, targets, costs, negatives and multi-item import allocation", matrix)
        if status == 200:
            january = next(month for month in matrix_body["financials"]["monthly"] if (month["year"], month["month"]) == (2026, 1))
            print("MEASURED January finance:", january)
            assert january["planned_purchase_qty"] == 40 and january["fixed_cost"] == 127.0
            assert january["first_payment"] == 866.25
            assert january["nationalization"] == 1728.29 and january["total_import_cash"] == 4615.79
        both("cross-company sheet isolation", matrix.replace("sheet_id=1", "sheet_id=2"), expected=404)
        both("missing sheet", matrix.replace("sheet_id=1", "sheet_id=999999"), expected=404)
        both("empty sheet and empty months", matrix.replace("sheet_id=1", "sheet_id=3"))
        both("month with products but no sales or targets", "/api/v1/sales/sop/matrix?sheet_id=1&start_year=2026&start_month=4&end_year=2026&end_month=4")
        both("reversed matrix period returns no months", "/api/v1/sales/sop/matrix?sheet_id=1&start_year=2026&start_month=3&end_year=2026&end_month=1")
        totals = "/api/v1/sales/sop/consolidated-monthly-totals?start_year=2025&start_month=12&end_year=2026&end_month=3"
        status, totals_body = both("consolidated totals with year boundary and zero months", totals)
        if status == 200:
            print("MEASURED consolidated purchases:", totals_body)
            assert [(row["year"], row["month"], row["total_purchase_qty"]) for row in totals_body] == [
                (2025, 12, 0), (2026, 1, 40), (2026, 2, 15), (2026, 3, 0),
            ]
        both("reversed consolidated period returns no months", "/api/v1/sales/sop/consolidated-monthly-totals?start_year=2026&start_month=3&end_year=2026&end_month=1")
        both("consolidated totals auth required", totals, expected=401, auth=None)
        both("cross-company header denied", totals, expected=403, company="other-goals")
        for url in db_urls:
            subprocess.run([str(PG / "psql.exe"), url, "-c", "DELETE FROM app_config WHERE company_id=1 AND key='quick_purchase_premissas'"], check=True, stdout=subprocess.DEVNULL)
        both("purchase-premise defaults", matrix)
        if failures:
            print("RUST LOG:", rust_log.read_text(encoding="utf-8", errors="replace")[-6000:])
        print(f"S&OP matrix HTTP parity failures: {failures}")
        return int(bool(failures))
    finally:
        for process in reversed(processes):
            if process.poll() is None:
                process.terminate()
                try: process.wait(timeout=10)
                except subprocess.TimeoutExpired: process.kill()
        if pg_started:
            subprocess.run([str(PG / "pg_ctl.exe"), "-D", str(scratch / "data"), "-m", "fast", "stop"], check=False, stdout=subprocess.DEVNULL)
        if log_handle: log_handle.close()
        jwks_server.shutdown()
        jwks_server.server_close()
        shutil.rmtree(scratch, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
