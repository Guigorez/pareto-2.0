"""Compare the 5 remaining supply routes (ABC/XYZ, payment forecast, container link,
and trailing-slash operations aliases) over HTTP on disposable PostgreSQL 18 databases."""
from __future__ import annotations

import argparse
import base64
import json
import math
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
COMPANY = "supply-extra"
OTHER_COMPANY = "supply-extra-other"
KID = "pareto-supply-extra-parity"

IMPORT_OPERATION_RESPONSE_FIELDS = (
    "id",
    "name",
    "description",
    "invoice_number",
    "incoterms",
    "status",
    "container_type",
    "calculation_mode",
    "dispatch_company",
    "dispatch_assessor",
    "dispatch_port",
    "dispatch_destination",
    "exchange_rate",
    "freight_value",
    "insurance_value",
    "thc_value",
    "siscomex_value",
    "extra_cost",
    "financeiro_pct_primeiro",
    "financeiro_pct_segundo",
    "date_planning",
    "date_negociacao",
    "date_fabricacao",
    "date_estufagem",
    "date_embarcado",
    "date_transporte",
    "date_aduana",
    "date_entregue",
    "date_primeiro_pagamento",
    "date_segundo_pagamento",
    "date_nacionalizacao",
    "freight_agent_fee",
    "merchant_marine_tax",
    "storage_fee",
    "li_licensing_fee",
    "li_emission_fee",
    "pro_employment_fund",
    "customs_broker_fee",
    "national_transport_cost",
    "lisa_reception_fee",
    "icms_fixed_cost",
    "inspection_fee",
    "advisory_fee",
    "custom_costs",
    "document_overrides",
)


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


_NO_REDIRECT_OPENER = urllib.request.build_opener(_NoRedirect)


def request(base: str, token: str | None, path: str, method: str = "GET",
            payload=None, company: str = COMPANY, follow_redirects: bool = False):
    raw = None if payload is None else json.dumps(payload).encode()
    headers = {
        "x-company-slug": company,
        "Content-Type": "application/json",
        "x-request-id": "supply-extra-parity",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"
    current_url = base + path
    for _ in range(3):
        req = urllib.request.Request(current_url, data=raw, method=method, headers=headers)
        try:
            with _NO_REDIRECT_OPENER.open(req, timeout=20) as response:
                body = response.read()
                return response.status, json.loads(body) if body else None
        except urllib.error.HTTPError as error:
            if follow_redirects and error.code in (307, 308):
                location = error.headers.get("Location")
                if location:
                    current_url = location if location.startswith("http") else f"{base}{location}"
                    continue
            body = error.read()
            try:
                return error.code, json.loads(body) if body else None
            except json.JSONDecodeError:
                return error.code, body.decode(errors="replace")
    raise RuntimeError("Too many redirects")


def approx_equal(a, b, tol=1e-4) -> bool:
    if isinstance(a, bool) or isinstance(b, bool):
        return a is b
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return math.isclose(float(a), float(b), rel_tol=1e-6, abs_tol=tol)
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(approx_equal(x, y, tol) for x, y in zip(a, b))
    if isinstance(a, dict) and isinstance(b, dict):
        return a.keys() == b.keys() and all(approx_equal(a[k], b[k], tol) for k in a)
    return a == b


def project_operation(op: dict) -> dict:
    out = {field: op.get(field) for field in IMPORT_OPERATION_RESPONSE_FIELDS}
    out["containers"] = [
        {
            "id": c.get("id"),
            "name": c.get("name"),
            "status": c.get("status"),
            "operation_id": c.get("operation_id"),
            "total_products_value": c.get("total_products_value"),
            "final_total_cost": c.get("final_total_cost"),
            "items": [
                {
                    "id": i.get("id"),
                    "product_name": i.get("product_name"),
                    "quantity": i.get("quantity"),
                    "fob_30_percent": i.get("fob_30_percent"),
                    "fob_70_percent": i.get("fob_70_percent"),
                    "real_total_import_cost": i.get("real_total_import_cost"),
                    "variants": i.get("variants", []),
                }
                for i in c.get("items", [])
            ],
        }
        for c in op.get("containers", [])
    ]
    out["items"] = [
        {
            "id": i.get("id"),
            "product_name": i.get("product_name"),
            "quantity": i.get("quantity"),
            "variants": i.get("variants", []),
        }
        for i in op.get("items", [])
    ]
    return out


def bootstrap(pg_url: str):
    script = r'''import asyncio, json, os
from datetime import date, datetime, timedelta
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlmodel import SQLModel
from sqlmodel.ext.asyncio.session import AsyncSession
from app.core.database import register_sqlmodel_metadata

register_sqlmodel_metadata()

async def main():
    url = os.environ["DATABASE_URL"].replace("postgresql://", "postgresql+asyncpg://")
    engine = create_async_engine(url)
    async with engine.begin() as c:
        await c.run_sync(SQLModel.metadata.create_all)
        await c.execute(text('CREATE TABLE "user" (id text primary key, name text, nickname text, image text, email text, role text, is_superuser boolean default false)'))
        await c.execute(text('CREATE TABLE account ("accountId" text, "providerId" text, "userId" text)'))
        await c.execute(text(
            "INSERT INTO companies(id,slug,name,erp_server,erp_database,erp_user,erp_password,erp_driver,schema_name,is_active,created_at) "
            "VALUES (1,:slug,'Extra Supply','local','local','local','local','local','public',true,now()),"
            "(2,:other,'Other Supply','local','local','local','local','local','public',true,now())"
        ), {"slug": os.environ["PARITY_COMPANY"], "other": os.environ["PARITY_OTHER_COMPANY"]})
        await c.execute(text(
            "INSERT INTO \"user\"(id,name,email,role,is_superuser) VALUES "
            "('op-manager','Manager','manager@example.test','viewer',false),"
            "('op-reader','Reader','reader@example.test','viewer',false),"
            "('legacy-admin','Legacy Admin','legacy@example.test','admin',false),"
            "('other-manager','Other Manager','other@example.test','viewer',false)"
        ))
        await c.execute(text(
            "INSERT INTO account(\"accountId\",\"providerId\",\"userId\") VALUES "
            "('op-manager-sub','clerk','op-manager'),"
            "('op-reader-sub','clerk','op-reader'),"
            "('legacy-admin-sub','clerk','legacy-admin'),"
            "('other-manager-sub','clerk','other-manager')"
        ))
        await c.execute(text(
            "INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES "
            "('op-manager',1,'user',true),"
            "('op-reader',1,'user',true),"
            "('legacy-admin',1,'admin',true),"
            "('other-manager',2,'user',true)"
        ))
        # Team-scoped operational responsibility for op-manager in company 1; company-scoped role for other-manager in company 2
        await c.execute(text("INSERT INTO teams(id,name,created_at) VALUES (17,'Procurement',now())"))
        await c.execute(text("INSERT INTO organization_team_memberships(company_id,team_id,user_id,membership_role,authority_level,is_active,created_at,updated_at) VALUES (1,17,'op-manager','member','execution',true,now(),now())"))
        await c.execute(text("INSERT INTO access_capabilities(id,key,resource,action,is_sensitive,created_at,updated_at) VALUES (1,'procurement.operations_manage','procurement','operations_manage',false,now(),now())"))
        await c.execute(text("INSERT INTO operational_responsibilities(id,company_id,team_id,slug,name,default_scope,is_sensitive,is_active,created_at,updated_at) VALUES (1,1,17,'ops-manage','Manage Operations','team',false,true,now(),now())"))
        await c.execute(text("INSERT INTO responsibility_capabilities(responsibility_id,capability_id,created_at) VALUES (1,1,now())"))
        await c.execute(text("INSERT INTO user_responsibility_assignments(company_id,user_id,responsibility_id,assignment_kind,is_active,created_at,updated_at) VALUES (1,'op-manager',1,'permanent',true,now(),now())"))
        await c.execute(text("INSERT INTO access_roles(id,company_id,slug,name,default_scope,is_system,is_active,created_at,updated_at) VALUES (2,2,'op-company','Op Company','company',true,true,now(),now())"))
        await c.execute(text("INSERT INTO access_role_capabilities(role_id,capability_id,created_at) VALUES (2,1,now())"))
        await c.execute(text("INSERT INTO user_access_role_assignments(company_id,user_id,role_id,is_active,created_at,updated_at) VALUES (2,'other-manager',2,true,now(),now())"))

    from app.modules.inventory.models import Inventory, ProductProfile
    from app.modules.purchase.models import ImportOperation, PurchaseItem, PurchaseOrder
    from app.modules.sales.models import Sale, SaleItem

    today = date.today()
    async with AsyncSession(engine) as s:
        # Inventory for ABC/XYZ
        s.add_all([
            Inventory(company_id=1, material_id=101, product_name="Produto Alpha", sku="SKU-A1", quantity=50.0, cost_price=12.50),
            Inventory(company_id=1, material_id=102, product_name="Produto Beta", sku="SKU-B1", quantity=20.0, cost_price=5.00),
            Inventory(company_id=1, material_id=103, product_name="Produto Gamma", sku="SKU-C1", quantity=10.0, cost_price=2.00),
            Inventory(company_id=1, material_id=104, product_name="Produto Oculto", sku="SKU-HID", quantity=99.0, cost_price=99.00),
            Inventory(company_id=2, material_id=201, product_name="Produto Outra", sku="SKU-OTHER", quantity=88.0, cost_price=40.00),
        ])
        s.add(ProductProfile(company_id=1, product_sku="SKU-HID", is_hidden=True))

        # Sales (normalized + legacy JSON + outside 1-month window + hidden + other company)
        s1 = Sale(id=1001, company_id=1, erp_order_id=9001, issue_date=today - timedelta(days=2), channel="ml", status="paid", total_value=1000.0, total_cost=400.0, items_count=2, items="[]")
        s2 = Sale(id=1002, company_id=1, erp_order_id=9002, issue_date=today - timedelta(days=16), channel="ml", status="paid", total_value=900.0, total_cost=300.0, items_count=2, items="[]")
        s3 = Sale(id=1003, company_id=1, erp_order_id=9003, issue_date=today - timedelta(days=9), channel="shopee", status="paid", total_value=180.0, total_cost=60.0, items_count=2, items=json.dumps([
            {"code": "103", "name": "Produto Gamma", "quantity": 3, "price": 10.0, "total": 45.0},
            {"code": "104", "name": "Produto Oculto", "quantity": 10, "price": 50.0, "total": 500.0},
        ]))
        s4 = Sale(id=1004, company_id=1, erp_order_id=9004, issue_date=today - timedelta(days=45), channel="site", status="paid", total_value=120.0, total_cost=40.0, items_count=1, items=json.dumps([
            {"code": "NO-INV", "name": "Sem Estoque", "quantity": 4, "price": 30.0},
        ]))
        s5 = Sale(id=1005, company_id=2, erp_order_id=9005, issue_date=today - timedelta(days=1), channel="ml", status="paid", total_value=500.0, total_cost=200.0, items_count=1, items=json.dumps([
            {"code": "201", "name": "Produto Outra", "quantity": 5, "price": 100.0},
        ]))
        s.add_all([s1, s2, s3, s4, s5])
        await s.flush()
        s.add_all([
            SaleItem(sale_id=1001, company_id=1, code="101", name="Produto Alpha", quantity=10.0, price=100.0, cost=40.0),
            SaleItem(sale_id=1001, company_id=1, code="102", name="Produto Beta", quantity=2.0, price=50.0, cost=20.0),
            SaleItem(sale_id=1002, company_id=1, code="101", name="Produto Alpha", quantity=9.0, price=100.0, cost=40.0),
            SaleItem(sale_id=1002, company_id=1, code="102", name="Produto Beta", quantity=1.0, price=50.0, cost=20.0),
        ])

        # Operations, containers, and items
        op1 = ImportOperation(
            id=501,
            company_id=1,
            name="Operacao Principal",
            status="planning",
            exchange_rate=5.0,
            freight_value=100.0,
            insurance_value=20.0,
            thc_value=150.0,
            icms_fixed_cost=18.0,
            financeiro_pct_primeiro=40.0,
            financeiro_pct_segundo=60.0,
            date_primeiro_pagamento=datetime(2026, 3, 5, 0, 0, 0),
            date_segundo_pagamento=datetime(2026, 5, 12, 0, 0, 0),
            date_nacionalizacao=datetime(2026, 7, 25, 0, 0, 0),
            created_at=datetime(2026, 1, 10, 12, 0, 0),
            updated_at=datetime(2026, 1, 10, 12, 0, 0),
        )
        op2 = ImportOperation(
            id=502,
            company_id=1,
            name="Operacao Secundaria",
            status="active",
            exchange_rate=5.5,
            financeiro_pct_primeiro=100.0,
            financeiro_pct_segundo=0.0,
            date_primeiro_pagamento=datetime(2026, 11, 2, 0, 0, 0),
            created_at=datetime(2026, 1, 12, 12, 0, 0),
            updated_at=datetime(2026, 1, 12, 12, 0, 0),
        )
        op3 = ImportOperation(
            id=503,
            company_id=2,
            name="Operacao Outra Empresa",
            status="planning",
            exchange_rate=6.0,
            date_primeiro_pagamento=datetime(2026, 4, 15, 0, 0, 0),
            created_at=datetime(2026, 1, 15, 12, 0, 0),
            updated_at=datetime(2026, 1, 15, 12, 0, 0),
        )
        s.add_all([op1, op2, op3])
        await s.flush()

        c1 = PurchaseOrder(id=601, company_id=1, operation_id=None, name="CONT-LINK-1", status="negociacao", exchange_rate=1.0)
        c2 = PurchaseOrder(id=602, company_id=1, operation_id=502, name="CONT-OP2", status="negociacao", exchange_rate=5.5)
        c3 = PurchaseOrder(id=603, company_id=2, operation_id=503, name="CONT-OTHER", status="negociacao", exchange_rate=6.0)
        s.add_all([c1, c2, c3])
        await s.flush()

        s.add_all([
            PurchaseItem(
                company_id=1,
                order_id=601,
                product_name="Item Link",
                product_sku="SKU-A1",
                ncm_code="85167990",
                quantity=10,
                unit_fob=10.0,
                quantity_per_carton=2,
                carton_length=20.0,
                carton_width=20.0,
                carton_height=20.0,
                carton_net_weight=5.0,
                ii_tax_rate=0.14,
                ipi_tax_rate=0.05,
                pis_tax_rate=0.021,
                cofins_tax_rate=0.0965,
                icms_rate=0.18,
            ),
            PurchaseItem(
                company_id=1,
                order_id=602,
                product_name="Item Sec",
                product_sku="SKU-B1",
                ncm_code="85167990",
                quantity=4,
                unit_fob=25.0,
                fob_30_percent=30.0,
                fob_70_percent=70.0,
                real_total_import_cost=800.0,
            ),
            PurchaseItem(
                company_id=2,
                order_id=603,
                product_name="Item Other",
                product_sku="SKU-OTHER",
                ncm_code="85167990",
                quantity=5,
                unit_fob=40.0,
                fob_30_percent=60.0,
                fob_70_percent=140.0,
                real_total_import_cost=1500.0,
            ),
        ])
        await s.commit()

    async with engine.begin() as c:
        for tbl in ("purchase_import_operation", "purchase_order", "purchase_item", "sales", "sale_items", "inventory", "product_profiles"):
            await c.execute(text(f"SELECT setval(pg_get_serial_sequence('{tbl}', 'id'), COALESCE((SELECT MAX(id) FROM {tbl}), 1), true)"))

    await engine.dispose()

asyncio.run(main())
'''
    env = os.environ.copy()
    env.update(
        DATABASE_URL=pg_url,
        PARITY_COMPANY=COMPANY,
        PARITY_OTHER_COMPANY=OTHER_COMPANY,
        PYTHONPATH=str(ROOT / "backend"),
    )
    subprocess.run([str(PYTHON), "-c", script], cwd=ROOT / "backend", env=env, check=True)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    rebuild = parser.add_mutually_exclusive_group()
    rebuild.add_argument("--reuse-built-binary", action="store_true")
    rebuild.add_argument("--rust-bin", type=Path, help="Use a prebuilt Rust binary")
    args = parser.parse_args()

    if not PYTHON.is_file() or any(
        not (PG_BIN / exe).is_file()
        for exe in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe")
    ):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")

    pg_port, jwks_port, py_port, rs_port = (free_port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    numbers = key.public_key().public_numbers()
    jwks = json.dumps({
        "keys": [{
            "kty": "RSA",
            "use": "sig",
            "alg": "RS256",
            "kid": KID,
            "n": b64url(numbers.n.to_bytes((numbers.n.bit_length() + 7) // 8, "big")),
            "e": b64url(numbers.e.to_bytes((numbers.e.bit_length() + 7) // 8, "big")),
        }]
    }).encode()

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):  # noqa: N802
            self.send_response(200 if self.path == "/.well-known/jwks.json" else 404)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(jwks)))
            self.end_headers()
            if self.path == "/.well-known/jwks.json":
                self.wfile.write(jwks)

        def log_message(self, *_args):
            pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), Handler)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()

    scratch = Path(tempfile.mkdtemp(prefix="pareto-supply-extra-parity-"))
    pg_started = False
    processes: list[subprocess.Popen] = []
    try:
        subprocess.run(
            [str(PG_BIN / "initdb.exe"), "-D", str(scratch / "data"), "-U", "postgres", "--auth=trust"],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        subprocess.run(
            [str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch / "postgres.log"), "start"],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        pg_started = True

        names = ("supply_extra_python", "supply_extra_rust")
        for name in names:
            subprocess.run(
                [str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", name],
                check=True,
            )
        urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in names)
        for url in urls:
            bootstrap(url)

        now = datetime.now(timezone.utc)
        subjects = ("op-manager-sub", "op-reader-sub", "legacy-admin-sub", "other-manager-sub")
        tokens = {
            sub: jwt.encode(
                {"sub": sub, "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)},
                key,
                algorithm="RS256",
                headers={"kid": KID},
            )
            for sub in subjects
        }
        common = os.environ.copy()
        common.update(
            CLERK_ISSUER=issuer,
            CLERK_JWKS_URL=issuer + "/.well-known/jwks.json",
            ENV="test",
            SECRET_KEY="supply-extra-parity-only",
        )
        pyenv = common | {
            "DATABASE_URL": urls[0],
            "BIND_ADDR": f"127.0.0.1:{py_port}",
            "PYTHONPATH": str(ROOT / "backend"),
        }
        rsenv = common | {
            "DATABASE_URL": urls[1],
            "BIND_ADDR": f"127.0.0.1:{rs_port}",
        }
        for key_name, path in (("CARGO_HOME", ROOT / ".cargo-vendas"), ("RUSTUP_HOME", ROOT / ".rustup-vendas")):
            if path.is_dir():
                rsenv[key_name] = str(path)

        rust_exe = (args.rust_bin or ROOT / "backend-rust" / "target" / "debug" / "pareto-sales-api.exe").resolve()
        if not (args.reuse_built_binary or args.rust_bin):
            subprocess.run(
                ["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"],
                cwd=ROOT / "backend-rust",
                env=rsenv,
                check=True,
            )
        if not rust_exe.is_file():
            raise SystemExit(f"Missing integrated Rust binary: {rust_exe}")
        isolated_rust_exe = scratch / "pareto-sales-api.exe"
        shutil.copy2(rust_exe, isolated_rust_exe)

        processes.append(
            subprocess.Popen(
                [str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "critical"],
                cwd=ROOT / "backend",
                env=pyenv,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        )
        with (scratch / "rust.log").open("w", encoding="utf-8") as log:
            processes.append(
                subprocess.Popen(
                    [str(isolated_rust_exe)],
                    cwd=ROOT / "backend-rust",
                    env=rsenv,
                    stdout=log,
                    stderr=log,
                )
            )

        def ready(url: str, process: subprocess.Popen, label: str):
            deadline = time.monotonic() + 180
            while time.monotonic() < deadline:
                if process.poll() is not None:
                    raise RuntimeError(f"{label} exited with {process.returncode}")
                try:
                    with urllib.request.urlopen(url, timeout=2):
                        return
                except OSError:
                    time.sleep(0.25)
            raise RuntimeError(f"{label} failed readiness")

        ready(f"http://127.0.0.1:{py_port}/health", processes[0], "Python")
        ready(f"http://127.0.0.1:{rs_port}/health", processes[1], "Rust")

        bases = (f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rs_port}")
        failures = 0

        def check(label: str, path: str, method: str = "GET", payload=None,
                  sub: str | None = "op-manager-sub", expected: int = 200,
                  company: str = COMPANY, compare_body: bool = True, projector=None,
                  follow_redirects: bool = False):
            nonlocal failures
            values = [
                request(base, tokens.get(sub) if sub else None, path, method, payload, company,
                        follow_redirects=follow_redirects)
                for base in bases
            ]
            (py_s, py_b), (rs_s, rs_b) = values
            if py_s != expected or rs_s != expected:
                print(f"FAIL {label}: Python={py_s} ({str(py_b)[:250]}) Rust={rs_s} ({str(rs_b)[:250]}) expected={expected}")
                failures += 1
                return values
            if compare_body and expected < 400:
                lhs = projector(py_b) if projector else py_b
                rhs = projector(rs_b) if projector else rs_b
                if not approx_equal(lhs, rhs):
                    print(f"FAIL {label} body mismatch:\n  Python={lhs}\n  Rust={rhs}")
                    failures += 1
                    return values
            print(f"OK {label}: HTTP {expected}")
            return values

        # ------------------------------------------------------------------
        # 1. GET /api/v1/inventory/abc-xyz-analysis
        # ------------------------------------------------------------------
        check("abc-xyz auth required", "/api/v1/inventory/abc-xyz-analysis", sub=None, expected=401)
        check("abc-xyz wrong company", "/api/v1/inventory/abc-xyz-analysis", company=OTHER_COMPANY, expected=403)
        for bad_m in ("0", "25", "abc"):
            vals = check(f"abc-xyz validation months={bad_m}", f"/api/v1/inventory/abc-xyz-analysis?months={bad_m}", expected=422, compare_body=False)
            if vals[0][1] != vals[1][1]:
                print(f"FAIL abc-xyz validation envelope months={bad_m}: Python={vals[0][1]} Rust={vals[1][1]}")
                failures += 1
        abc_6 = check("abc-xyz default months=6", "/api/v1/inventory/abc-xyz-analysis")
        if abc_6[0][0] == 200:
            skus = [r["sku"] for r in abc_6[0][1]]
            if "104" in skus or "201" in skus or "NO-INV" not in skus:
                print(f"FAIL abc-xyz expected items check: {skus}")
                failures += 1
        abc_1 = check("abc-xyz months=1", "/api/v1/inventory/abc-xyz-analysis?months=1")
        if abc_1[0][0] == 200 and any(r["sku"] == "NO-INV" for r in abc_1[0][1]):
            print("FAIL abc-xyz months=1 should exclude 45-day old sale")
            failures += 1
        check("abc-xyz other company isolated", "/api/v1/inventory/abc-xyz-analysis", sub="other-manager-sub", company=OTHER_COMPANY)

        # ------------------------------------------------------------------
        # 2. GET /api/v1/purchase/operations/
        # ------------------------------------------------------------------
        check("operations/ list auth required", "/api/v1/purchase/operations/", sub=None, expected=401)
        check("operations/ list wrong company", "/api/v1/purchase/operations/", company=OTHER_COMPANY, expected=403)
        raw_get_py = request(bases[0], tokens["op-manager-sub"], "/api/v1/purchase/operations/", follow_redirects=False)
        if raw_get_py[0] != 307:
            print(f"FAIL operations/ literal Python GET redirect check: expected 307, got {raw_get_py}")
            failures += 1
        else:
            print("DIFFERENCE GET /api/v1/purchase/operations/: Python responds 307 redirect to /api/v1/purchase/operations; Rust serves 200 directly.")
        check(
            "operations/ list parity",
            "/api/v1/purchase/operations/",
            projector=lambda ops: [project_operation(op) for op in ops],
            follow_redirects=True,
        )
        check(
            "operations/ list other company isolated",
            "/api/v1/purchase/operations/",
            sub="other-manager-sub",
            company=OTHER_COMPANY,
            projector=lambda ops: [project_operation(op) for op in ops],
            follow_redirects=True,
        )

        # ------------------------------------------------------------------
        # 3. POST /api/v1/purchase/operations/
        # ------------------------------------------------------------------
        op_payload = {
            "name": "Operacao Criada Alias",
            "description": "Criada via trailing slash",
            "invoice_number": "INV-2026-99",
            "incoterms": "CIF",
            "container_type": "20_dry",
            "calculation_mode": "premissas",
            "dispatch_company": "Despachante Sul",
            "dispatch_assessor": "Ana",
            "dispatch_port": "Ningbo",
            "dispatch_destination": "Itajai",
            "exchange_rate": 5.25,
            "freight_value": 200.0,
            "financeiro_pct_primeiro": 50.0,
            "financeiro_pct_segundo": 50.0,
            "date_primeiro_pagamento": "2026-06-08T00:00:00",
            "date_segundo_pagamento": "2026-08-19T00:00:00",
            "date_nacionalizacao": "2026-10-28T00:00:00",
            "custom_costs": [{"id": "c1", "name": "Taxa", "value": 100.0, "currency": "BRL", "category": "nacionalizacao"}],
            "document_overrides": {"note": "parity"},
        }
        check("operations/ create auth required", "/api/v1/purchase/operations/", method="POST", payload=op_payload, sub=None, expected=401)
        check("operations/ create wrong company", "/api/v1/purchase/operations/", method="POST", payload=op_payload, company=OTHER_COMPANY, expected=403)
        raw_post_py = request(bases[0], tokens["op-manager-sub"], "/api/v1/purchase/operations/", "POST", op_payload, follow_redirects=False)
        if raw_post_py[0] != 307:
            print(f"FAIL operations/ literal Python POST redirect check: expected 307, got {raw_post_py}")
            failures += 1
        else:
            print("DIFFERENCE POST /api/v1/purchase/operations/: Python responds 307 redirect to /api/v1/purchase/operations; Rust handles POST directly.")
        check("operations/ create capability required", "/api/v1/purchase/operations/", method="POST", payload=op_payload, sub="op-reader-sub", expected=403, follow_redirects=True)
        check("operations/ create legacy admin denied", "/api/v1/purchase/operations/", method="POST", payload=op_payload, sub="legacy-admin-sub", expected=403, follow_redirects=True)
        check("operations/ create missing name", "/api/v1/purchase/operations/", method="POST", payload={"description": "no name"}, expected=422, compare_body=False, follow_redirects=True)

        created_ops = check(
            "operations/ create parity",
            "/api/v1/purchase/operations/",
            method="POST",
            payload=op_payload,
            projector=project_operation,
            follow_redirects=True,
        )
        if created_ops[0][0] == 200 and created_ops[1][0] == 200:
            if created_ops[0][1].get("id") != created_ops[1][1].get("id"):
                print(f"FAIL operations/ created id mismatch: {created_ops[0][1].get('id')} vs {created_ops[1][1].get('id')}")
                failures += 1

        check(
            "operations/ list reflects newly created op",
            "/api/v1/purchase/operations/",
            projector=lambda ops: [project_operation(op) for op in ops],
            follow_redirects=True,
        )

        # ------------------------------------------------------------------
        # 4. POST /api/v1/purchase/operations/:operation_id/containers/:container_id
        # ------------------------------------------------------------------
        check("link container auth required", "/api/v1/purchase/operations/501/containers/601", method="POST", sub=None, expected=401)
        check("link container capability required", "/api/v1/purchase/operations/501/containers/601", method="POST", sub="op-reader-sub", expected=403)
        check("link container legacy admin denied", "/api/v1/purchase/operations/501/containers/601", method="POST", sub="legacy-admin-sub", expected=403)
        check("link container wrong company", "/api/v1/purchase/operations/501/containers/601", method="POST", company=OTHER_COMPANY, expected=403)
        check("link container missing op 404", "/api/v1/purchase/operations/99999/containers/601", method="POST", expected=404, compare_body=False)
        check("link container missing container 404", "/api/v1/purchase/operations/501/containers/99999", method="POST", expected=404, compare_body=False)
        check("link container cross-company op 404", "/api/v1/purchase/operations/503/containers/601", method="POST", expected=404, compare_body=False)
        check("link container cross-company container 404", "/api/v1/purchase/operations/501/containers/603", method="POST", expected=404, compare_body=False)

        check("link container 601 -> 501", "/api/v1/purchase/operations/501/containers/601", method="POST")

        # Verify persisted recalculation + audit events on both DBs
        db_snapshots = []
        for db_name in names:
            conn = f"postgresql://postgres@127.0.0.1:{pg_port}/{db_name}"
            order_state = subprocess.check_output(
                [str(PG_BIN / "psql.exe"), conn, "-Atc",
                 "SELECT operation_id||'|'||total_products_value||'|'||final_total_cost FROM purchase_order WHERE id=601"],
                text=True,
            ).strip()
            item_state = subprocess.check_output(
                [str(PG_BIN / "psql.exe"), conn, "-Atc",
                 "SELECT fob_30_percent||'|'||fob_70_percent||'|'||real_total_import_cost||'|'||final_total_cost FROM purchase_item WHERE order_id=601"],
                text=True,
            ).strip()
            audit_json = subprocess.check_output(
                [str(PG_BIN / "psql.exe"), conn, "-Atc",
                 "SELECT jsonb_agg(jsonb_build_array(action,actor_id,entity_type,entity_id,entity_label_snapshot,changes_json::jsonb) ORDER BY id) FROM audit_events WHERE company_id=1 AND action LIKE 'purchase.%'"],
                text=True,
            ).strip()
            db_snapshots.append((order_state, item_state, json.loads(audit_json)))
        if db_snapshots[0] != db_snapshots[1]:
            print(f"FAIL persisted container link / audit mismatch:\n  Python={db_snapshots[0]}\n  Rust={db_snapshots[1]}")
            failures += 1
        elif len(db_snapshots[0][2]) != 2:
            print(f"FAIL expected 2 audit events (operation_created + container_linked), got {db_snapshots[0][2]}")
            failures += 1
        else:
            print(f"OK persisted container recalculation and audit events matched: order={db_snapshots[0][0]}, item={db_snapshots[0][1]}")

        # Verify transactional rollback in Rust when audit fails
        subprocess.run(
            [str(PG_BIN / "psql.exe"), urls[1], "-v", "ON_ERROR_STOP=1", "-q", "-c",
             """CREATE FUNCTION fail_extra_audit() RETURNS trigger LANGUAGE plpgsql AS $$
                  BEGIN RAISE EXCEPTION 'local extra audit failure'; END $$;
                CREATE TRIGGER fail_extra_audit BEFORE INSERT ON audit_events
                  FOR EACH ROW EXECUTE FUNCTION fail_extra_audit();"""],
            check=True,
        )
        rollback_resp = request(bases[1], tokens["op-manager-sub"], "/api/v1/purchase/operations/502/containers/601", "POST")
        after_rollback_op = subprocess.check_output(
            [str(PG_BIN / "psql.exe"), urls[1], "-Atc", "SELECT operation_id FROM purchase_order WHERE id=601"],
            text=True,
        ).strip()
        subprocess.run(
            [str(PG_BIN / "psql.exe"), urls[1], "-v", "ON_ERROR_STOP=1", "-q", "-c",
             "DROP TRIGGER fail_extra_audit ON audit_events; DROP FUNCTION fail_extra_audit();"],
            check=True,
        )
        if rollback_resp[0] != 500 or after_rollback_op != "501":
            print(f"FAIL Rust container-link audit rollback: status={rollback_resp[0]}, operation_id={after_rollback_op}")
            failures += 1
        else:
            print("OK Rust container link rolls back purchase_order & recalculation when audit fails")

        # ------------------------------------------------------------------
        # 5. GET /api/v1/purchase/operations/forecast/payments
        # ------------------------------------------------------------------
        check("forecast/payments auth required", "/api/v1/purchase/operations/forecast/payments?year=2026", sub=None, expected=401)
        check("forecast/payments wrong company", "/api/v1/purchase/operations/forecast/payments?year=2026", company=OTHER_COMPANY, expected=403)
        for bad_q in ("", "?year=abc"):
            vals = check(f"forecast/payments validation '{bad_q}'", f"/api/v1/purchase/operations/forecast/payments{bad_q}", expected=422, compare_body=False)
            if vals[0][1] != vals[1][1]:
                print(f"FAIL forecast/payments validation envelope '{bad_q}': Python={vals[0][1]} Rust={vals[1][1]}")
                failures += 1
        fc_2026 = check("forecast/payments year=2026", "/api/v1/purchase/operations/forecast/payments?year=2026")
        if fc_2026[0][0] == 200:
            monthly = fc_2026[0][1]["monthly_payments"]
            if monthly[2] <= 0 or monthly[4] <= 0 or monthly[6] <= 0 or monthly[10] <= 0:
                print(f"FAIL forecast/payments expected non-zero buckets in 2026: {monthly}")
                failures += 1
        check("forecast/payments year=2025 empty", "/api/v1/purchase/operations/forecast/payments?year=2025")
        check("forecast/payments other company isolated", "/api/v1/purchase/operations/forecast/payments?year=2026", sub="other-manager-sub", company=OTHER_COMPANY)

        if failures:
            print((scratch / "rust.log").read_text(encoding="utf-8", errors="replace")[-3000:])
            print(f"Supply extra routes parity: {failures} failures")
            return 1

        print("PASS: all 5 remaining supply routes (abc-xyz-analysis, forecast/payments, containers link, operations/ GET & POST), permissions, audit, rollback, and tenant isolation matched on disposable PostgreSQL 18 databases.")
        return 0
    finally:
        for process in reversed(processes):
            if process.poll() is None:
                process.terminate()
                try:
                    process.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    process.kill()
        if pg_started:
            subprocess.run(
                [str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-m", "immediate", "stop"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        jwks_server.shutdown()
        jwks_server.server_close()
        shutil.rmtree(scratch, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
