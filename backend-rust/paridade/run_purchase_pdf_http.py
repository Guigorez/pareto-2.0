"""Exercise and compare purchase PDF extraction over HTTP with disposable PostgreSQL/JWT/JWKS."""
from __future__ import annotations

import argparse
import json
import os
import shutil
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

import run_purchase_operation_items_http_parity as common

ROOT = Path(__file__).resolve().parents[2]
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
PG_BIN = Path(r"C:\Program Files\PostgreSQL\18\bin")
PATH = "/api/v1/purchase/operations/extract-pdf"
COMPANY, OTHER_COMPANY = "purchase-pdf", "purchase-pdf-other"
KID = "pareto-purchase-pdf-test"


def bootstrap(pg_url: str) -> None:
    script = r'''import asyncio, os
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlmodel import SQLModel
from app.core.database import register_sqlmodel_metadata

register_sqlmodel_metadata()

async def main():
    url = os.environ["DATABASE_URL"].replace("postgresql://", "postgresql+asyncpg://")
    engine = create_async_engine(url)
    async with engine.begin() as c:
        await c.run_sync(SQLModel.metadata.create_all)
        await c.execute(text('CREATE TABLE "user" (id text primary key, name text, nickname text, image text, email text, role text, is_superuser boolean default false)'))
        await c.execute(text('CREATE TABLE account ("accountId" text, "providerId" text, "userId" text)'))
        await c.execute(
            text("INSERT INTO companies(id,slug,name,erp_server,erp_database,erp_user,erp_password,erp_driver,schema_name,is_active,created_at) VALUES (1,:slug,'Purchase PDF','local','local','local','local','local','public',true,now()),(2,:other,'Other PDF','local','local','local','local','local','public',true,now())"),
            {"slug": os.environ["PURCHASE_COMPANY"], "other": os.environ["PURCHASE_OTHER_COMPANY"]},
        )
        await c.execute(text("INSERT INTO \"user\"(id,name,email,role,is_superuser) VALUES ('pdf-manager','Manager','manager@example.test','viewer',false),('pdf-reader','Reader','reader@example.test','viewer',false),('other-reader','Other','other@example.test','viewer',false)"))
        await c.execute(text("INSERT INTO account(\"accountId\",\"providerId\",\"userId\") VALUES ('pdf-manager-sub','clerk','pdf-manager'),('pdf-reader-sub','clerk','pdf-reader'),('other-reader-sub','clerk','other-reader')"))
        await c.execute(text("INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES ('pdf-manager',1,'user',true),('pdf-reader',1,'user',true),('other-reader',2,'user',true)"))
        await c.execute(text("INSERT INTO access_capabilities(key,resource,action,is_sensitive,created_at,updated_at) VALUES ('procurement.operations_manage','procurement','operations_manage',false,now(),now())"))
        await c.execute(text("INSERT INTO access_roles(id,company_id,slug,name,default_scope,is_system,is_active,created_at,updated_at) VALUES (1,1,'pdf-manager','Manager','company',true,true,now(),now())"))
        await c.execute(text("INSERT INTO access_role_capabilities(role_id,capability_id,created_at) SELECT 1,id,now() FROM access_capabilities WHERE key='procurement.operations_manage'"))
        await c.execute(text("INSERT INTO user_access_role_assignments(company_id,user_id,role_id,is_active,created_at,updated_at) VALUES (1,'pdf-manager',1,true,now(),now())"))
    await engine.dispose()

asyncio.run(main())'''
    env = os.environ.copy()
    env.update(
        DATABASE_URL=pg_url,
        PURCHASE_COMPANY=COMPANY,
        PURCHASE_OTHER_COMPANY=OTHER_COMPANY,
        PYTHONPATH=str(ROOT / "backend"),
    )
    subprocess.run([str(PYTHON), "-c", script], cwd=ROOT / "backend", env=env, check=True)

EXPECTED_DATA_KEYS = {
    "ii_value",
    "ipi_value",
    "pis_value",
    "cofins_value",
    "icms_value",
    "freight_value",
    "insurance_value",
    "storage_fee",
    "freight_agent_fee",
    "customs_broker_fee",
    "merchant_marine_tax",
    "siscomex_value",
    "li_licensing_fee",
    "exchange_rate",
    "thc_value",
    "process_number",
    "di_number",
    "invoice_number",
    "ship_name",
    "closing_date",
    "importer",
    "page_found",
}


def wait_ready(url: str, process: subprocess.Popen, label: str, log_path: Path) -> None:
    deadline = time.monotonic() + 180
    while time.monotonic() < deadline:
        if process.poll() is not None:
            tail = log_path.read_text(encoding="utf-8", errors="replace")[-5000:] if log_path.is_file() else ""
            raise RuntimeError(f"{label} exited with {process.returncode}: {tail}")
        try:
            with urllib.request.urlopen(url, timeout=2):
                return
        except OSError:
            time.sleep(0.25)
    raise RuntimeError(f"{label} failed readiness: {url}")


def synthetic_pdf(text: str) -> bytes:
    """Build a tiny one-page text PDF without external services or fixtures."""
    escaped = text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
    lines = escaped.splitlines()
    commands: list[str] = []
    for index, line in enumerate(lines):
        y = 790 - index * 16
        commands.extend(["BT", "/F1 11 Tf", f"40 {y} Td", f"({line}) Tj", "ET"])
    stream = "\n".join(commands).encode("ascii")
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        b"<< /Length " + str(len(stream)).encode() + b" >>\nstream\n" + stream + b"\nendstream",
    ]
    pdf = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for number, obj in enumerate(objects, 1):
        offsets.append(len(pdf))
        pdf.extend(f"{number} 0 obj\n".encode() + obj + b"\nendobj\n")
    xref = len(pdf)
    pdf.extend(f"xref\n0 {len(offsets)}\n0000000000 65535 f \n".encode())
    for offset in offsets[1:]:
        pdf.extend(f"{offset:010} 00000 n \n".encode())
    pdf.extend(f"trailer\n<< /Size {len(offsets)} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode())
    return bytes(pdf)


def upload(
    base: str,
    token: str | None,
    filename: str,
    content: bytes,
    company: str = COMPANY,
    field_name: str = "file",
):
    boundary = "----pareto-purchase-pdf-fixture"
    body = (
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"{field_name}\"; filename=\"{filename}\"\r\n"
        "Content-Type: application/pdf\r\n\r\n"
    ).encode() + content + f"\r\n--{boundary}--\r\n".encode()
    headers = {"Content-Type": f"multipart/form-data; boundary={boundary}", "x-company-slug": company}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(base + PATH, data=body, method="POST", headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=15) as response:
            return response.status, json.loads(response.read())
    except urllib.error.HTTPError as exc:
        raw = exc.read()
        try:
            value = json.loads(raw) if raw else None
        except json.JSONDecodeError:
            value = raw.decode(errors="replace")
        return exc.code, value


def compare_dicts(left: dict, right: dict, tolerance: float = 1e-6) -> list[tuple[str, object, object]]:
    diffs: list[tuple[str, object, object]] = []
    for key in sorted(set(left) | set(right)):
        if key not in left or key not in right:
            diffs.append((key, left.get(key, "<missing>"), right.get(key, "<missing>")))
            continue
        lv, rv = left[key], right[key]
        if isinstance(lv, (int, float)) and not isinstance(lv, bool) and isinstance(rv, (int, float)) and not isinstance(rv, bool):
            if abs(lv - rv) > tolerance * max(1.0, abs(lv), abs(rv)):
                diffs.append((key, lv, rv))
        elif lv != rv:
            diffs.append((key, lv, rv))
    return diffs


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--rust-bin", type=Path, help="Use an already built pareto-sales-api binary")
    group.add_argument("--reuse-built-binary", action="store_true", help="Reuse target/debug/pareto-sales-api.exe")
    args = parser.parse_args()
    if not PYTHON.is_file() or any(not (PG_BIN / exe).is_file() for exe in ("initdb.exe", "pg_ctl.exe", "createdb.exe")):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")

    pg_port, jwks_port, py_port, rs_port = (common.free_port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    numbers = key.public_key().public_numbers()
    jwks = json.dumps({"keys": [{"kty": "RSA", "use": "sig", "alg": "RS256", "kid": KID,
        "n": common.b64url(numbers.n.to_bytes((numbers.n.bit_length() + 7) // 8, "big")),
        "e": common.b64url(numbers.e.to_bytes((numbers.e.bit_length() + 7) // 8, "big"))}]}).encode()

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200 if self.path == "/.well-known/jwks.json" else 404)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(jwks)))
            self.end_headers()
            if self.path == "/.well-known/jwks.json":
                self.wfile.write(jwks)

        def log_message(self, *_):
            pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), Handler)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
    scratch = Path(tempfile.mkdtemp(prefix="pareto-purchase-pdf-http-"))
    pg_started = False
    processes: list[subprocess.Popen] = []
    log_handles = []
    try:
        pg_bin = PG_BIN
        subprocess.run([str(pg_bin / "initdb.exe"), "-D", str(scratch / "data"), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(pg_bin / "pg_ctl.exe"), "-D", str(scratch / "data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch / "postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        db_names = ("purchase_pdf_python", "purchase_pdf_rust")
        urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{db}" for db in db_names)
        for db, url in zip(db_names, urls):
            subprocess.run([str(pg_bin / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", db], check=True)
            bootstrap(url)

        now = datetime.now(timezone.utc)
        tokens = {
            sub: jwt.encode({"sub": sub, "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)}, key,
                            algorithm="RS256", headers={"kid": KID})
            for sub in ("pdf-manager-sub", "pdf-reader-sub")
        }
        shared_env = os.environ.copy() | {
            "CLERK_ISSUER": issuer,
            "CLERK_JWKS_URL": issuer + "/.well-known/jwks.json",
            "ENV": "test",
            "SECRET_KEY": "purchase-pdf-test-only",
        }
        pyenv = shared_env | {"DATABASE_URL": urls[0], "BIND_ADDR": f"127.0.0.1:{py_port}", "PYTHONPATH": str(ROOT / "backend")}
        rsenv = shared_env | {"DATABASE_URL": urls[1], "BIND_ADDR": f"127.0.0.1:{rs_port}"}
        rust_bin = (args.rust_bin or (ROOT / "backend-rust" / "target" / "debug" / "pareto-sales-api.exe")).resolve()
        if not (args.rust_bin or args.reuse_built_binary):
            subprocess.run(["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"], cwd=ROOT / "backend-rust", env=rsenv, check=True)
        if not rust_bin.is_file():
            raise SystemExit(f"Missing integrated Rust binary: {rust_bin}")

        py_log = scratch / "python.log"
        rs_log = scratch / "rust.log"
        py_handle = py_log.open("w", encoding="utf-8")
        rs_handle = rs_log.open("w", encoding="utf-8")
        log_handles.extend([py_handle, rs_handle])

        py_proc = subprocess.Popen(
            [str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "error"],
            cwd=ROOT / "backend",
            env=pyenv,
            stdout=py_handle,
            stderr=py_handle,
        )
        rs_proc = subprocess.Popen([str(rust_bin)], cwd=ROOT / "backend-rust", env=rsenv, stdout=rs_handle, stderr=rs_handle)
        processes.extend([py_proc, rs_proc])

        wait_ready(f"http://127.0.0.1:{py_port}/health", py_proc, "Python", py_log)
        wait_ready(f"http://127.0.0.1:{rs_port}/health", rs_proc, "Rust", rs_log)

        py_base = f"http://127.0.0.1:{py_port}"
        rs_base = f"http://127.0.0.1:{rs_port}"

        minimal_pdf = synthetic_pdf(
            "Fechamento de Importacao\nDemonstrativo de custos\nValores aduaneiros\n"
            "Impostos federais\nTaxa Siscomex\nREF: SYNTH-2026\nFrete $ 1.250,00\nII: R$ 456,78"
        )
        rich_pdf = synthetic_pdf(
            "Fechamento de Importacao\n"
            "Demonstrativo de custos\n"
            "Valores aduaneiros\n"
            "Impostos federais\n"
            "Taxas: R$ 5,2500\n"
            "Frete $ 1.250,00\n"
            "Seguro $ 35,00 R$ 183,75\n"
            "Armazenagem R$ 3.204,00\n"
            "Agente de Cargas R$ 4.457,68\n"
            "Despacho Aduaneiro R$ 1.621,00\n"
            "Marinha Mercante R$ 2.879,60\n"
            "Taxa Siscomex R$ 331,62\n"
            "Anuencia L.I. R$ 53,53\n"
            "THC R$ 400,00\n"
            "II: R$ 456,78\n"
            "IPI R$ 120,50\n"
            "PIS R$ 45,10\n"
            "COFINS R$ 210,30\n"
            "ICMS R$ 3.389,23\n"
            "REF: SYNTH-2026\n"
            "DI: 26-0123456-7\n"
            "Invoice: INV-9988\n"
            "Navio: MSC TEST\n"
            "Data: 07/12/2026\n"
            "Importador: PARETO TEST LTDA"
        )

        failures = 0

        def check_both_status(label: str, token: str | None, filename: str, content: bytes, expected: int, company: str = COMPANY):
            nonlocal failures
            py_res = upload(py_base, token, filename, content, company=company)
            rs_res = upload(rs_base, token, filename, content, company=company)
            if py_res[0] == expected and rs_res[0] == expected:
                print(f"OK {label}: Python=HTTP {py_res[0]}, Rust=HTTP {rs_res[0]}")
            else:
                print(f"FAIL {label}: Python={py_res}, Rust={rs_res}, expected={expected}")
                failures += 1
            return py_res, rs_res

        check_both_status("authentication required", None, "closing.pdf", minimal_pdf, 401)
        _, rs_cap = check_both_status("capability required", tokens["pdf-reader-sub"], "closing.pdf", minimal_pdf, 403)
        if isinstance(rs_cap[1], dict) and rs_cap[1].get("detail") == "Permissão necessária: procurement.operations_manage.":
            print("OK capability detail matches Python")
        else:
            print(f"FAIL capability detail mismatch: {rs_cap}")
            failures += 1
        check_both_status("active company authorization", tokens["pdf-manager-sub"], "closing.pdf", minimal_pdf, 403, company=OTHER_COMPANY)
        _, rs_ext = check_both_status("extension validation (.txt)", tokens["pdf-manager-sub"], "closing.txt", minimal_pdf, 400)
        if isinstance(rs_ext[1], dict) and rs_ext[1].get("detail") == "O arquivo deve ser um PDF":
            print("OK extension validation detail matches Python")
        else:
            print(f"FAIL extension validation detail mismatch: {rs_ext}")
            failures += 1

        # Case-insensitive PDF extension check
        py_upper, rs_upper = upload(py_base, tokens["pdf-manager-sub"], "closing.PDF", minimal_pdf), upload(rs_base, tokens["pdf-manager-sub"], "closing.PDF", minimal_pdf)
        if rs_upper[0] == 200:
            print(f"OK uppercase .PDF accepted by Rust (HTTP 200); Python returned HTTP {py_upper[0]}")
        else:
            print(f"FAIL uppercase .PDF rejected by Rust: {rs_upper}")
            failures += 1

        # Missing file field
        py_missing = upload(py_base, tokens["pdf-manager-sub"], "closing.pdf", minimal_pdf, field_name="other")
        rs_missing = upload(rs_base, tokens["pdf-manager-sub"], "closing.pdf", minimal_pdf, field_name="other")
        if rs_missing[0] == 400:
            print(f"OK missing file field rejected by Rust (HTTP 400); Python FastAPI returned HTTP {py_missing[0]}")
        else:
            print(f"FAIL missing file field in Rust: {rs_missing}, expected 400")
            failures += 1

        # Empty PDF bytes
        py_empty_bytes = upload(py_base, tokens["pdf-manager-sub"], "empty.pdf", b"")
        rs_empty_bytes = upload(rs_base, tokens["pdf-manager-sub"], "empty.pdf", b"")
        if rs_empty_bytes[0] == 400:
            print(f"OK empty PDF bytes rejected by Rust (HTTP 400); Python returned HTTP {py_empty_bytes[0]}")
        else:
            print(f"FAIL empty PDF bytes in Rust: {rs_empty_bytes}, expected 400")
            failures += 1

        # Unextractable PDF fails closed in Rust
        py_unextractable = upload(py_base, tokens["pdf-manager-sub"], "empty.pdf", synthetic_pdf("Documento sem dados"))
        rs_unextractable = upload(rs_base, tokens["pdf-manager-sub"], "empty.pdf", synthetic_pdf("Documento sem dados"))
        if rs_unextractable[0] == 422:
            print(f"OK unextractable PDF fails closed in Rust (HTTP 422); Python returned HTTP {py_unextractable[0]}")
        else:
            print(f"FAIL unextractable PDF in Rust: {rs_unextractable}, expected 422")
            failures += 1

        # Minimal and rich synthetic PDF parity
        for label, pdf_bytes, expected_checks in (
            ("minimal synthetic PDF", minimal_pdf, {"freight_value": 1250.0, "ii_value": 456.78, "process_number": "SYNTH-2026"}),
            (
                "rich synthetic PDF",
                rich_pdf,
                {
                    "exchange_rate": 5.25,
                    "freight_value": 1250.0,
                    "insurance_value": 183.75,
                    "storage_fee": 3204.0,
                    "freight_agent_fee": 4457.68,
                    "customs_broker_fee": 1621.0,
                    "merchant_marine_tax": 2879.6,
                    "siscomex_value": 331.62,
                    "li_licensing_fee": 53.53,
                    "thc_value": 400.0,
                    "ii_value": 456.78,
                    "ipi_value": 120.5,
                    "pis_value": 45.1,
                    "cofins_value": 210.3,
                    "icms_value": 3389.23,
                    "process_number": "SYNTH-2026",
                    "di_number": "26-0123456-7",
                    "invoice_number": "INV-9988",
                    "ship_name": "MSC TEST",
                    "closing_date": "07/12/2026",
                    "importer": "PARETO TEST LTDA",
                    "page_found": 1,
                },
            ),
        ):
            py_status, py_body = upload(py_base, tokens["pdf-manager-sub"], "closing.pdf", pdf_bytes)
            rs_status, rs_body = upload(rs_base, tokens["pdf-manager-sub"], "closing.pdf", pdf_bytes)
            if py_status != 200 or rs_status != 200:
                print(f"FAIL {label}: Python={py_status} {py_body}, Rust={rs_status} {rs_body}")
                failures += 1
                continue
            if py_body.get("status") != "success" or rs_body.get("status") != "success":
                print(f"FAIL {label} envelope: Python={py_body}, Rust={rs_body}")
                failures += 1
                continue
            py_data = py_body.get("data", {})
            rs_data = rs_body.get("data", {})
            if set(rs_data.keys()) != EXPECTED_DATA_KEYS or set(py_data.keys()) != EXPECTED_DATA_KEYS:
                print(f"FAIL {label} keys mismatch: Python={sorted(py_data.keys())}, Rust={sorted(rs_data.keys())}")
                failures += 1
                continue
            diffs = compare_dicts(py_data, rs_data)
            if diffs:
                print(f"FAIL {label} Python vs Rust parity diffs: {diffs}")
                failures += 1
                continue
            field_failures = [(k, rs_data.get(k), v) for k, v in expected_checks.items() if rs_data.get(k) != v]
            if field_failures:
                print(f"FAIL {label} expected values: {field_failures}")
                failures += 1
                continue
            print(f"OK {label}: HTTP 200, Python == Rust ({len(EXPECTED_DATA_KEYS)} fields)")

        if failures:
            print("=== Rust log tail ===")
            print(rs_log.read_text(encoding="utf-8", errors="replace")[-3000:])
            print("=== Python log tail ===")
            print(py_log.read_text(encoding="utf-8", errors="replace")[-3000:])
        return 1 if failures else 0
    finally:
        for process in processes:
            process.terminate()
        for process in processes:
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()
        for handle in log_handles:
            handle.close()
        if pg_started:
            subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-m", "immediate", "stop"], check=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        jwks_server.shutdown()
        shutil.rmtree(scratch, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
