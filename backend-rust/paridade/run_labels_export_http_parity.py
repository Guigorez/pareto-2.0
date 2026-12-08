#!/usr/bin/env python3
"""Compare Python and Rust label-export HTTP behavior on disposable PostgreSQL 18."""
from __future__ import annotations

import argparse
import base64
import json
import os
from pathlib import Path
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

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

ROOT = Path(__file__).resolve().parents[2]
RUST = ROOT / "backend-rust"
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
FIXTURES = Path(__file__).with_name("fixtures")
PG_BIN = Path(os.environ.get("PARETO_PG_BIN", r"C:\Program Files\PostgreSQL\18\bin"))
SUBJECT, READER, COMPANY, OTHER_COMPANY, KID = (
    "active-sub", "inactive-sub", "supply-parity", "supply-parity-other", "labels-export-http-fixture"
)
PATH = "/api/v1/purchase/etiquetas/exportar"
DEFAULT_CSV = "ID do pedido,Tracking ID,Status do pedido\nA-1,T-1,Shipped\nA-1,T-1,Shipped\nA-2,T-2,Shipped\n".encode("utf-8")


def port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def request(base: str, token: str | None, filename="shopee.csv", content=DEFAULT_CSV, company=COMPANY):
    boundary = "pareto-labels-fixture"
    body = (f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{filename}\"\r\n"
            "Content-Type: application/octet-stream\r\n\r\n").encode() + content + f"\r\n--{boundary}--\r\n".encode()
    headers = {"x-company-slug": company, "Content-Type": f"multipart/form-data; boundary={boundary}"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(base + PATH, data=body, method="POST", headers=headers)
    try:
        response = urllib.request.urlopen(req, timeout=20)
    except urllib.error.HTTPError as exc:
        raw = exc.read()
        try:
            return exc.code, json.loads(raw or b"{}")
        except json.JSONDecodeError:
            return exc.code, raw.decode("utf-8", errors="replace")
    with response:
        raw = response.read()
        try:
            return response.status, json.loads(raw or b"{}")
        except json.JSONDecodeError:
            return response.status, raw


def wait_ready(base: str, process: subprocess.Popen, name: str, log: Path):
    deadline = time.monotonic() + 90
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError(f"{name} API exited: {log.read_text(encoding='utf-8', errors='replace')[-4000:]}")
        try:
            urllib.request.urlopen(base + "/health", timeout=1)
            return
        except (OSError, urllib.error.URLError):
            time.sleep(.2)
    raise RuntimeError(f"{name} API did not become ready")


def psql(db: str, *args: str, capture=False):
    try:
        return subprocess.run([str(PG_BIN / "psql.exe"), db, "-v", "ON_ERROR_STOP=1", *args], check=True,
                              capture_output=capture, text=True, encoding="utf-8", errors="replace")
    except subprocess.CalledProcessError as exc:
        if exc.stderr:
            print(exc.stderr)
        raise


def bootstrap_python(database_url: str, env: dict[str, str]):
    script = r'''import asyncio, os
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlmodel import SQLModel
from app.core.database import register_sqlmodel_metadata
register_sqlmodel_metadata()
async def main():
    url=os.environ['DATABASE_URL'].replace('postgresql://','postgresql+asyncpg://')
    engine=create_async_engine(url)
    async with engine.begin() as conn:
        await conn.run_sync(SQLModel.metadata.create_all)
        for tbl in ("access_capabilities", "access_roles", "user_access_role_assignments"):
            await conn.execute(text(f"ALTER TABLE {tbl} ALTER COLUMN created_at SET DEFAULT now(), ALTER COLUMN updated_at SET DEFAULT now()"))
        await conn.execute(text("ALTER TABLE access_role_capabilities ALTER COLUMN created_at SET DEFAULT now()"))
        await conn.execute(text("INSERT INTO companies(id,slug,name,erp_server,erp_database,erp_user,erp_password,erp_driver,schema_name,is_active,created_at) VALUES (1,'supply-parity','Supply parity','synthetic','synthetic','fixture','fixture','fixture','public',true,now()),(2,'supply-parity-other','Supply parity other','synthetic','synthetic','fixture','fixture','fixture','public',true,now())"))
        await conn.execute(text('CREATE TABLE "user" (id text PRIMARY KEY, name text, nickname text, image text, email text, role text, is_superuser boolean NOT NULL DEFAULT false)'))
        await conn.execute(text('CREATE TABLE account ("accountId" text NOT NULL, "providerId" text NOT NULL, "userId" text NOT NULL)'))
    await engine.dispose()
asyncio.run(main())'''
    child_env = env | {"DATABASE_URL": database_url, "PYTHONPATH": str(ROOT / "backend")}
    subprocess.run([str(PYTHON), "-c", script], cwd=ROOT / "backend", env=child_env, check=True)


def stop(processes: list[subprocess.Popen]):
    for process in processes:
        if process.poll() is None:
            process.terminate()
            try:
                process.wait(timeout=8)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait(timeout=5)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="Use an already built API binary with labels-export-http-fixture")
    args = parser.parse_args()
    rust_bin = (args.rust_bin or RUST / "target" / "debug" / "pareto-sales-api.exe").resolve()
    if args.rust_bin and not rust_bin.is_file():
        parser.error(f"Rust executable not found: {rust_bin}")
    required = ("initdb.exe", "pg_ctl.exe", "pg_isready.exe", "createdb.exe", "psql.exe")
    if not PYTHON.is_file() or any(not (PG_BIN / name).is_file() for name in required):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")
    if not args.rust_bin:
        cargo_env = os.environ.copy()
        if (ROOT / ".cargo-vendas").is_dir(): cargo_env["CARGO_HOME"] = str(ROOT / ".cargo-vendas")
        if (ROOT / ".rustup-vendas").is_dir(): cargo_env["RUSTUP_HOME"] = str(ROOT / ".rustup-vendas")
        toolchain = "+stable-x86_64-pc-windows-gnu" if (ROOT / ".rustup-vendas" / "toolchains" / "stable-x86_64-pc-windows-gnu").is_dir() else "+stable"
        subprocess.run(["cargo", toolchain, "build", "--locked", "--offline", "--features", "labels-export-http-fixture", "--bin", "pareto-sales-api"], cwd=RUST, env=cargo_env, check=True)
    if not rust_bin.is_file():
        raise SystemExit(f"Rust executable not found: {rust_bin}")

    work = Path(tempfile.mkdtemp(prefix="pareto-labels-parity-"))
    pg_data = work / "data"
    pg_port, py_port, rs_port, jwks_port = (port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    processes: list[subprocess.Popen] = []
    pg_started = False
    jwks_server = None
    log_handles = []
    failures = 0
    observed_differences = []
    try:
        key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        pub = key.public_key().public_numbers()
        jwks = json.dumps({"keys": [{"kty": "RSA", "alg": "RS256", "use": "sig", "kid": KID,
            "n": b64(pub.n.to_bytes((pub.n.bit_length()+7)//8, "big")), "e": b64(pub.e.to_bytes((pub.e.bit_length()+7)//8, "big"))}]}).encode()
        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                self.send_response(200 if self.path == "/.well-known/jwks.json" else 404)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(jwks)))
                self.end_headers()
                if self.path == "/.well-known/jwks.json": self.wfile.write(jwks)
            def log_message(self, *_args): pass
        jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), Handler)
        threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
        subprocess.run([str(PG_BIN / "initdb.exe"), "-D", str(pg_data), "-U", "postgres", "--auth=trust"], check=True, capture_output=True)
        subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(pg_data), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(work / "postgres.log"), "start"], check=True, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN / "pg_isready.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", "-t", "15"], check=True, capture_output=True)
        pg_started = True
        db_names = ("labels_python", "labels_rust")
        urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in db_names)
        for name in db_names:
            subprocess.run([str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", name], check=True, capture_output=True)
        py_base_env = os.environ.copy() | {"CLERK_ISSUER": issuer, "CLERK_JWKS_URL": issuer + "/.well-known/jwks.json", "ENV": "test", "SECRET_KEY": "labels-parity-only"}
        bootstrap_python(urls[0], py_base_env)
        psql(urls[0], "-f", str(FIXTURES / "labels_export_python.psql"), capture=True)
        for fixture in (FIXTURES / "supply_api.psql", FIXTURES / "labels_export.psql"):
            psql(urls[1], "-f", str(fixture), capture=True)

        subjects = (SUBJECT, READER)
        now = datetime.now(timezone.utc)
        tokens = {subject: jwt.encode({"sub": subject, "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)},
                    key, algorithm="RS256", headers={"kid": KID}) for subject in subjects}
        erp_rows = [
            {"order_id": "A-1", "number": "501", "origin": "Shopee", "date": "07/12/2026",
             "customer": "Synthetic buyer", "marketplace_shipping": "Shipped", "has_labels": 0,
             "invoice_issued_hour": 10, "logistics": 201, "tracking_id": "T-1"},
            {"order_id": "ML-1", "number": "502", "origin": "Mercado Livre", "date": "07/12/2026",
             "customer": "Synthetic ML buyer", "marketplace_shipping": "Shipped", "has_labels": 0,
             "invoice_issued_hour": 14, "logistics": 201, "tracking_id": "T-ML-1"},
            {"order_id": "TT-1", "number": "503", "origin": "TikTok", "date": "07/12/2026",
             "customer": "Synthetic TT buyer", "marketplace_shipping": "Shipped", "has_labels": 0,
             "invoice_issued_hour": None, "logistics": 201, "tracking_id": "T-TT-1"},
        ]
        # This adapter replaces only the Python ERP transport boundary. It applies the same
        # search-term match and returns the same synthetic rows used by the Rust feature seam.
        py_shim = work / "python_server.py"
        py_shim.write_text('''import datetime, json, os, uvicorn\nfrom app.core import erp_gateway\nrows = json.loads(os.environ["PARETO_LABELS_FIXTURE_ERP_JSON"])\ndef query_rows(sql, params=None, creds=None):\n    if os.environ.get("PARETO_LABELS_FIXTURE_ERP_ERROR"):\n        raise RuntimeError("synthetic ERP unavailable")\n    terms = {str(value) for value in (params or ())}\n    def matches(row):\n        return bool(terms & {row["SEUPEDIDO"], row["COD_RASTREAMENTO"]})\n    return [dict(row, Data=datetime.datetime.fromisoformat(row["Data"]), NF_DT_EMISSAO=datetime.datetime.fromisoformat(row["NF_DT_EMISSAO"]) if row.get("NF_DT_EMISSAO") else None) for row in rows if matches(row)]\nerp_gateway.query_rows = query_rows\nuvicorn.run("app.main:app", host="127.0.0.1", port=int(os.environ["LABELS_PY_PORT"]), lifespan="off", log_level="critical")\n''', encoding="utf-8")
        py_erp = [
            {"SEUPEDIDO": "A-1", "Número": "501", "Origem": "Shopee", "Data": "2026-12-07T00:00:00",
             "Nome Cliente": "Synthetic buyer", "Mktp Envio": "Shipped", "has_etiquetas_log": 0,
             "NF_DT_EMISSAO": "2026-12-07T10:00:00", "LOGISTICA": 201, "COD_RASTREAMENTO": "T-1"},
            {"SEUPEDIDO": "ML-1", "Número": "502", "Origem": "Mercado Livre", "Data": "2026-12-07T00:00:00",
             "Nome Cliente": "Synthetic ML buyer", "Mktp Envio": "Shipped", "has_etiquetas_log": 0,
             "NF_DT_EMISSAO": "2026-12-07T14:00:00", "LOGISTICA": 201, "COD_RASTREAMENTO": "T-ML-1"},
            {"SEUPEDIDO": "TT-1", "Número": "503", "Origem": "TikTok", "Data": "2026-12-07T00:00:00",
             "Nome Cliente": "Synthetic TT buyer", "Mktp Envio": "Shipped", "has_etiquetas_log": 0,
             "NF_DT_EMISSAO": None, "LOGISTICA": 201, "COD_RASTREAMENTO": "T-TT-1"},
        ]
        common = py_base_env | {"PARETO_LABELS_FIXTURE_ERP_JSON": json.dumps(py_erp)}
        python_env = common | {"DATABASE_URL": urls[0], "PYTHONPATH": str(ROOT / "backend"), "LABELS_PY_PORT": str(py_port)}
        rust_env = common | {"DATABASE_URL": urls[1], "BIND_ADDR": f"127.0.0.1:{rs_port}",
            "PARETO_LABELS_FIXTURE_ERP_JSON": json.dumps(erp_rows)}

        def start_pair(fail=False):
            env_py = python_env.copy(); env_rs = rust_env.copy()
            if fail:
                env_py["PARETO_LABELS_FIXTURE_ERP_ERROR"] = "1"
                env_rs["PARETO_LABELS_FIXTURE_ERP_ERROR"] = "1"
            py_log = (work / "python.log").open("a", encoding="utf-8"); rs_log = (work / "rust.log").open("a", encoding="utf-8")
            log_handles.extend((py_log, rs_log))
            processes.append(subprocess.Popen([str(PYTHON), str(py_shim)], cwd=ROOT / "backend", env=env_py, stdout=py_log, stderr=py_log))
            processes.append(subprocess.Popen([str(rust_bin)], cwd=RUST, env=env_rs, stdout=rs_log, stderr=rs_log))
            wait_ready(f"http://127.0.0.1:{py_port}", processes[-2], "Python", work / "python.log")
            wait_ready(f"http://127.0.0.1:{rs_port}", processes[-1], "Rust", work / "rust.log")
        start_pair()
        bases = (f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rs_port}")

        def check_pair(label, *, token=tokens[SUBJECT], company=COMPANY, filename="shopee.csv", content=None, expected=200, same_body=True):
            nonlocal failures
            responses = [request(base, token, filename, content or DEFAULT_CSV, company) for base in bases]
            statuses = [item[0] for item in responses]
            if statuses != [expected, expected]:
                print(f"FAIL {label}: Python={statuses[0]} Rust={statuses[1]} expected={expected}"); failures += 1
            elif same_body and responses[0][1] != responses[1][1]:
                print(f"DIFF {label} JSON: Python={responses[0][1]} Rust={responses[1][1]}"); failures += 1
            else:
                print(f"OK {label}: HTTP {expected}" if same_body else f"OK {label}: HTTP {expected} (body intentionally backend-specific)")
            return responses

        now_sql = "now()::timestamp"
        seed = f"INSERT INTO purchase_generated_labels(company_id,order_id,generated_date) VALUES (1,'A-1',{now_sql}-INTERVAL '1 day'),(1,'expired',{now_sql}-INTERVAL '21 days'),(2,'foreign-expired',{now_sql}-INTERVAL '21 days'),(2,'A-1',{now_sql}-INTERVAL '1 day')"
        for url in urls: psql(url, "-c", seed, capture=True)

        result = check_pair("JSON export, duplicate/missing IDs and recycling")
        body = result[0][1]
        if body.get("total_uploaded") != 3 or body.get("total_records") != 1 or body.get("missing_ids") != ["A-2"] or body.get("duplicate_ids") != ["A-1"] or body.get("recycled_ids") != ["A-1"]:
            print(f"FAIL response counters/IDs: {body}"); failures += 1
        if body.get("records", [{}])[0].get("Empresa") != "Supply parity":
            print(f"FAIL active company label: {body.get('records')}"); failures += 1

        tracking_csv = "ID do pedido,Tracking ID,Status do pedido\nUNMATCHED,T-1,Shipped\n".encode("utf-8")
        tracking = check_pair("Shopee tracking-only match and per-line association", content=tracking_csv)
        if tracking[0][1].get("total_records") != 1 or tracking[0][1].get("missing_ids") != [] or tracking[0][1].get("recycled_ids") != []:
            print(f"FAIL Shopee tracking response: {tracking[0]}"); failures += 1

        ml_csv = "Data de venda,Número da venda,Receita por produtos (BRL),Tracking number\n2026-12-07,ML-UNMATCHED,100.00,T-ML-1\n".encode("utf-8")
        ml = check_pair("Mercado Livre tracking match and Tarde block", filename="mercado_livre.csv", content=ml_csv)
        if ml[0][1].get("total_records") != 1 or ml[0][1].get("missing_ids") != [] or ml[0][1].get("records", [{}])[0].get("Bloco") != "Tarde":
            print(f"FAIL ML tracking response: {ml[0]}"); failures += 1

        tiktok_csv = b"Order ID,Package ID,Order Status\nTT-UNMATCHED,T-TT-1,Awaiting Collection\n"
        tiktok_res = check_pair("TikTok tracking match and Sem NF block", filename="tiktok.csv", content=tiktok_csv, same_body=False)
        if tiktok_res[0][0] == 200 and tiktok_res[1][0] == 200:
            py_tt, rs_tt = dict(tiktok_res[0][1]), dict(tiktok_res[1][1])
            py_recs = [dict(r) for r in py_tt.get("records", [])]
            rs_recs = [dict(r) for r in rs_tt.get("records", [])]
            py_emp = py_recs[0].pop("Empresa", None) if py_recs else None
            rs_emp = rs_recs[0].pop("Empresa", None) if rs_recs else None
            py_tt["records"] = py_recs; rs_tt["records"] = rs_recs
            if py_tt != rs_tt or py_tt.get("total_records") != 1 or py_tt.get("missing_ids") != [] or py_recs[0].get("Bloco") != "Sem NF":
                print(f"FAIL TikTok tracking comparison: Python={tiktok_res[0][1]} Rust={tiktok_res[1][1]}"); failures += 1
            elif py_emp == "Novoon" and rs_emp == "Supply parity":
                observed_differences.append("TikTok origin company label: Python overrides Empresa='Novoon'; Rust preserves active tenant 'Supply parity'")
                print("DIFF confirmed TikTok Empresa label: Python='Novoon'; Rust='Supply parity' (all other fields match)")
            else:
                print(f"FAIL TikTok Empresa labels: Python={py_emp!r} Rust={rs_emp!r}"); failures += 1

        # Authentication, authorization and tenant boundaries must not mutate either history.
        check_pair("authentication required", token=None, expected=401, same_body=False)
        before = [subprocess.check_output([str(PG_BIN / "psql.exe"), url, "-At", "-c", "SELECT count(*) FROM purchase_generated_labels"], text=True, encoding="utf-8", errors="replace").strip() for url in urls]
        check_pair("capability required", token=tokens[READER], expected=403, same_body=False)
        check_pair("active user cannot switch company", company=OTHER_COMPANY, expected=403, same_body=False)
        after = [subprocess.check_output([str(PG_BIN / "psql.exe"), url, "-At", "-c", "SELECT count(*) FROM purchase_generated_labels"], text=True, encoding="utf-8", errors="replace").strip() for url in urls]
        if before != after: print(f"FAIL denied request changed history: {before} -> {after}"); failures += 1

        history_query = "SELECT company_id||':'||order_id||':'||count(*) FROM purchase_generated_labels GROUP BY company_id,order_id ORDER BY company_id,order_id"
        histories = [subprocess.check_output([str(PG_BIN / "psql.exe"), url, "-At", "-c", history_query], text=True, encoding="utf-8", errors="replace").splitlines() for url in urls]
        for name, rows in zip(("Python", "Rust"), histories):
            expected_present = ("1:A-1:1", "1:UNMATCHED:1", "1:ML-1:1", "1:ML-UNMATCHED:1", "1:TT-1:1", "1:TT-UNMATCHED:1", "2:foreign-expired:1", "2:A-1:1")
            if "1:expired:1" in rows or any(item not in rows for item in expected_present):
                print(f"FAIL {name} history cleanup/isolation/recycle: {rows}"); failures += 1
        if histories[0] != histories[1]: print(f"DIFF persisted history: Python={histories[0]} Rust={histories[1]}"); failures += 1
        else: print("OK persisted history matches: recycling, expiry and tenant isolation")

        # Existing Python and Rust routes accept CSV/XLSX; binary XLS has no supported parser.
        xls_payload = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1" + b"\x00" * 64
        xls_status = [request(base, tokens[SUBJECT], "labels.xls", content=xls_payload)[0] for base in bases]
        if xls_status != [400, 400]: print(f"FAIL legacy XLS rejection: {xls_status}"); failures += 1
        else: print("OK legacy .xls rejected by both APIs")

        # Force the same synthetic source outage. The legacy Python route catches its ERP
        # exception and continues to cleanup/history writes; Rust fails closed before effects.
        failure_seed = f"INSERT INTO purchase_generated_labels(company_id,order_id,generated_date) VALUES (1,'must-survive-erp-failure',{now_sql}-INTERVAL '21 days')"
        for url in urls: psql(url, "-c", failure_seed, capture=True)
        stop(processes); processes.clear(); start_pair(fail=True)
        failure_responses = [request(base, tokens[SUBJECT], content="ID do pedido,Tracking ID,Status do pedido\nFAIL-WRITE,T-FAIL,Shipped\n".encode("utf-8")) for base in bases]
        failure_states = [subprocess.check_output([str(PG_BIN / "psql.exe"), url, "-At", "-c", "SELECT count(*) FILTER (WHERE order_id='must-survive-erp-failure')||':'||count(*) FILTER (WHERE order_id='FAIL-WRITE') FROM purchase_generated_labels WHERE company_id=1"], text=True, encoding="utf-8", errors="replace").strip() for url in urls]
        if failure_responses[0][0] == 200 and failure_responses[1][0] == 500 and failure_states == ["0:1", "1:0"]:
            observed_differences.append("ERP outage: Python returns 200 and writes history/expunges stale labels; Rust returns 500 and preserves history")
            print("DIFF confirmed ERP outage effects: Python=HTTP 200 with history write/expiry; Rust=HTTP 500 with no effects")
        else:
            print(f"FAIL ERP outage evidence: responses={[r[0] for r in failure_responses]} states={failure_states}"); failures += 1

        print(f"observed backend differences={len(observed_differences)}; comparison failures={failures}")
        for item in observed_differences: print(f"KNOWN DIFFERENCE: {item}")
        return 1 if failures else 0
    finally:
        stop(processes)
        for handle in log_handles: handle.close()
        if jwks_server: jwks_server.shutdown(); jwks_server.server_close()
        if pg_started: subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(pg_data), "-m", "fast", "stop"], capture_output=True)
        shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
