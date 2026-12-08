"""Compare Python and Rust marketplace finance GET routes on disposable PostgreSQL."""
from __future__ import annotations

import argparse
import base64
import csv
import io
import json
import os
import socket
import subprocess
import tempfile
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

ROOT = Path(__file__).resolve().parents[2]
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
PG_BIN = Path(r"C:\Program Files\PostgreSQL\18\bin")
FIXTURE = Path(__file__).with_name("fixtures") / "marketplace.sql"
SHOPEE_CSV = ROOT / "backend-rust" / "src" / "domains" / "finance" / "fixtures" / "shopee-upload.csv"
MERCADO_LIVRE_CSV = Path(__file__).with_name("fixtures") / "mercado-livre-upload.csv"
MERCADO_LIVRE_XLSX = Path(__file__).with_name("fixtures") / "mercado-livre-upload.xlsx"
COMPANY = "marketplace-parity"
OTHER = "marketplace-parity-other"
KID = "pareto-marketplace-parity"
MONEY = {"total_faturamento", "total_frete", "total_comissoes", "total_lucro_liquido", "faturamento", "frete", "comissoes", "lucro_liquido", "total_revenue", "consolidated_revenue", "coverage_pct", "total_value"}


def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def request(base, token, path, company=COMPANY, method="GET", data=None, content_type=None):
    headers = {"x-company-slug": company}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    if content_type:
        headers["Content-Type"] = content_type
    try:
        response = urllib.request.urlopen(
            urllib.request.Request(base + path, headers=headers, method=method, data=data), timeout=15
        )
    except urllib.error.HTTPError as error:
        raw = error.read()
        try:
            return error.code, json.loads(raw) if raw else None
        except json.JSONDecodeError:
            return error.code, raw.decode("utf-8", errors="replace")
    with response:
        raw = response.read()
        return response.status, json.loads(raw) if raw else None


def normalized(value, key=None):
    if isinstance(value, dict):
        result = {}
        for name, item in value.items():
            if name == "created_at":
                result[name] = "<timestamp>"
            else:
                result[name] = normalized(item, name)
        return result
    if isinstance(value, list):
        return [normalized(item) for item in value]
    if key in MONEY:
        try:
            return Decimal(str(value)).quantize(Decimal("0.01")) if key != "coverage_pct" else Decimal(str(value)).quantize(Decimal("0.1"))
        except (InvalidOperation, ValueError):
            pass
    return value


def bootstrap(url):
    env = os.environ.copy() | {"DATABASE_URL": url, "PYTHONPATH": str(ROOT / "backend")}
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
  await c.execute(text('CREATE TABLE "user" (id text PRIMARY KEY,name text,nickname text,image text,email text,role text,is_superuser boolean NOT NULL DEFAULT false)'))
  await c.execute(text('CREATE TABLE account ("accountId" text NOT NULL,"providerId" text NOT NULL,"userId" text NOT NULL)'))
 await engine.dispose()
asyncio.run(main())'''
    subprocess.run([str(PYTHON), "-c", script], cwd=ROOT / "backend", env=env, check=True)


def verify_shopee_ingestion(bases, tokens, urls):
    from openpyxl import Workbook

    source = SHOPEE_CSV.read_bytes()
    rows = csv.reader(io.StringIO(source.decode("utf-8-sig")))
    header = next(rows)
    date_index = header.index("Hora do pagamento do pedido")
    book = Workbook()
    sheet = book.active
    sheet.append(header)
    for row in rows:
        try:
            row[date_index] = datetime.fromisoformat(row[date_index])
        except ValueError:
            row[date_index] = datetime.strptime(row[date_index], "%d/%m/%Y %H:%M:%S")
        sheet.append(row)
    with io.BytesIO() as buffer:
        book.save(buffer)
        xlsx = buffer.getvalue()
    csv_records = verify_shopee_file(bases, tokens, urls, "shopee", "shopee.csv", "text/csv", source)
    xlsx_mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    assert verify_shopee_file(bases, tokens, urls, "shopee", "shopee.xlsx", xlsx_mime, xlsx) == csv_records
    assert verify_shopee_file(bases, tokens, urls, "auto", "shopee.xlsx", xlsx_mime, xlsx) == csv_records


def verify_shopee_file(bases, tokens, urls, marketplace, filename, mime, source):
    path = "/api/v1/finance/marketplace"
    boundary = "pareto-shopee-fixture"
    multipart = (
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{filename}\"\r\n"
        f"Content-Type: {mime}\r\n\r\n"
    ).encode() + source + f"\r\n--{boundary}--\r\n".encode()
    content_type = f"multipart/form-data; boundary={boundary}"
    upload = path + f"/upload/{marketplace}"
    manager = tokens["marketplace-manager-sub"]
    reader = tokens["marketplace-reader-sub"]
    for site in bases:
        assert request(site, reader, upload, method="POST", data=multipart, content_type=content_type)[0] == 403
    statuses = [request(site, manager, upload, method="POST", data=multipart, content_type=content_type) for site in bases]
    assert all(status == 200 for status, _ in statuses), statuses
    uploaded = [value for _, value in statuses]
    assert all(value["marketplace"] == "shopee" and value["total_records"] == 2 for value in uploaded), uploaded
    assert normalized(uploaded[0]) == normalized(uploaded[1]), uploaded
    for site, db, value in zip(bases, urls, uploaded):
        upload_id = int(value["upload_id"])
        detail = f"{path}/uploads/{upload_id}"
        assert request(site, manager, detail)[0] == 200
        assert request(site, tokens["marketplace-other-sub"], detail, company=OTHER)[0] == 404
        assert request(site, reader, detail, method="DELETE")[0] == 403
        query = f"SELECT count(*) FROM marketplace_sales_records WHERE upload_id={upload_id}"
        assert subprocess.check_output([str(PG_BIN / "psql.exe"), db, "-At", "-c", query], text=True).strip() == "2"
        assert request(site, manager, detail, method="DELETE")[0] == 200
        assert request(site, manager, detail)[0] == 404
        assert subprocess.check_output([str(PG_BIN / "psql.exe"), db, "-At", "-c", query], text=True).strip() == "0"
    print(f"OK Shopee {filename} ({marketplace}): matching calculations, unauthorized writes, tenant isolation and deletion")
    return normalized(uploaded[0]["records"])


def verify_mercado_livre_ingestion(bases, tokens, urls):
    path = "/api/v1/finance/marketplace"
    upload = path + "/upload/mercado_livre"
    boundary = "pareto-mercado-livre-csv-fixture"
    content_type = f"multipart/form-data; boundary={boundary}"
    manager = tokens["marketplace-manager-sub"]
    multipart = (
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"ml.csv\"\r\n"
        "Content-Type: text/csv\r\n\r\n"
    ).encode() + MERCADO_LIVRE_CSV.read_bytes() + f"\r\n--{boundary}--\r\n".encode()
    statuses = [request(site, manager, upload, method="POST", data=multipart, content_type=content_type) for site in bases]
    assert all(status == 200 for status, _ in statuses), statuses
    uploaded = [value for _, value in statuses]
    assert all(value["marketplace"] == "mercado_livre" and value["total_records"] == 2 for value in uploaded), uploaded
    assert normalized(uploaded[0]) == normalized(uploaded[1]), uploaded
    assert normalized(uploaded[0])["total_faturamento"] == Decimal("499.90"), uploaded[0]
    assert normalized(uploaded[0])["total_frete"] == Decimal("22.00"), uploaded[0]
    assert normalized(uploaded[0])["total_comissoes"] == Decimal("50.00"), uploaded[0]
    assert normalized(uploaded[0])["total_lucro_liquido"] == Decimal("422.90"), uploaded[0]
    for site, db, value in zip(bases, urls, uploaded):
        upload_id = int(value["upload_id"])
        query = f"SELECT count(*) FROM marketplace_sales_records WHERE upload_id={upload_id} AND marketplace='mercado_livre'"
        assert subprocess.check_output([str(PG_BIN / "psql.exe"), db, "-At", "-c", query], text=True).strip() == "2"
        assert request(site, manager, f"{path}/uploads/{upload_id}", method="DELETE")[0] == 200

    xlsx_boundary = "pareto-mercado-livre-xlsx-fixture"
    xlsx_type = f"multipart/form-data; boundary={xlsx_boundary}"
    xlsx_multipart = (
        f"--{xlsx_boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"ml.xlsx\"\r\n"
        "Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet\r\n\r\n"
    ).encode() + MERCADO_LIVRE_XLSX.read_bytes() + f"\r\n--{xlsx_boundary}--\r\n".encode()
    xlsx_statuses = [request(site, manager, upload, method="POST", data=xlsx_multipart, content_type=xlsx_type) for site in bases]
    assert all(status == 200 for status, _ in xlsx_statuses), xlsx_statuses
    xlsx_uploaded = [value for _, value in xlsx_statuses]
    assert all(value["marketplace"] == "mercado_livre" and value["total_records"] == 2 for value in xlsx_uploaded), xlsx_uploaded
    assert normalized(xlsx_uploaded[0]) == normalized(xlsx_uploaded[1]), xlsx_uploaded
    assert normalized(xlsx_uploaded[0])["total_faturamento"] == Decimal("499.90"), xlsx_uploaded[0]
    assert normalized(xlsx_uploaded[0])["total_frete"] == Decimal("22.00"), xlsx_uploaded[0]
    assert normalized(xlsx_uploaded[0])["total_comissoes"] == Decimal("50.00"), xlsx_uploaded[0]
    assert normalized(xlsx_uploaded[0])["total_lucro_liquido"] == Decimal("422.90"), xlsx_uploaded[0]
    for site, db, value in zip(bases, urls, xlsx_uploaded):
        upload_id = int(value["upload_id"])
        query = f"SELECT count(*) FROM marketplace_sales_records WHERE upload_id={upload_id} AND marketplace='mercado_livre'"
        assert subprocess.check_output([str(PG_BIN / "psql.exe"), db, "-At", "-c", query], text=True).strip() == "2"
        assert request(site, manager, f"{path}/uploads/{upload_id}", method="DELETE")[0] == 200

    invalid_boundary = "pareto-invalid-marketplace-fixture"
    invalid_type = f"multipart/form-data; boundary={invalid_boundary}"
    invalid = (
        f"--{invalid_boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"invalid.csv\"\r\n"
        "Content-Type: text/csv\r\n\r\nnot,a,marketplace\n1,2,3\n"
        f"\r\n--{invalid_boundary}--\r\n"
    ).encode()
    before = [
        subprocess.check_output([str(PG_BIN / "psql.exe"), db, "-At", "-c", "SELECT count(*) FROM marketplace_sales_uploads WHERE company_id=1"], text=True).strip()
        for db in urls
    ]
    invalid_results = [request(site, manager, upload, method="POST", data=invalid, content_type=invalid_type) for site in bases]
    assert [status for status, _ in invalid_results] == [200, 400], invalid_results
    legacy_upload = invalid_results[0][1]
    assert legacy_upload["total_records"] == 1 and legacy_upload["records"][0]["order_id"] is None, legacy_upload
    after = [
        subprocess.check_output([str(PG_BIN / "psql.exe"), db, "-At", "-c", "SELECT count(*) FROM marketplace_sales_uploads WHERE company_id=1"], text=True).strip()
        for db in urls
    ]
    assert after == [str(int(before[0]) + 1), before[1]], (before, after)
    assert request(bases[0], manager, f"{path}/uploads/{int(legacy_upload['upload_id'])}", method="DELETE")[0] == 200
    print("OK Mercado Livre CSV and XLSX uploads, Decimal totals and persistence")
    print("DIFFERENCE invalid header: Python creates an empty order row; Rust returns 400 without persisting an upload")


def verify_consolidation(bases, tokens, urls):
    path = "/api/v1/finance/marketplace"
    manager = tokens["marketplace-manager-sub"]
    reader = tokens["marketplace-reader-sub"]
    preview = path + "/uploads/5101/consolidation-preview"
    previews = [request(site, reader, preview) for site in bases]
    assert all(status == 200 for status, _ in previews), previews
    assert normalized(previews[0][1]) == normalized(previews[1][1]), previews
    assert [match["sale_id"] for match in previews[0][1]["matched"]] == [7101], previews[0]
    confirm = path + "/consolidation-confirm"
    payload = json.dumps({"upload_id": 5101, "accepted_match_ids": [7101], "cancel_sale_ids": [7102]}).encode()
    for site, db in zip(bases, urls):
        assert request(site, tokens["marketplace-other-sub"], preview, company=OTHER)[0] == 404
        assert request(site, reader, confirm, method="POST", data=payload, content_type="application/json")[0] == 403
        status, body = request(site, manager, confirm, method="POST", data=payload, content_type="application/json")
        assert status == 200 and body == {
            "sales_consolidated": 1, "items_consolidated": 1, "sales_cancelled": 1, "errors": [],
        }, (status, body)
        query = """
            SELECT s.real_freight, i.real_commission, i.consolidation_upload_id,
                   (SELECT status FROM sales WHERE id=7102),
                   (SELECT real_freight IS NULL FROM sales WHERE id=7201)
            FROM sales s JOIN sale_items i ON i.sale_id=s.id
            WHERE s.id=7101 AND s.company_id=1
        """
        values = subprocess.check_output([str(PG_BIN / "psql.exe"), db, "-At", "-c", query], text=True).strip()
        assert values == "-8.50|-12.25|5101|Cancelado|t", values
    audit_query = ("SELECT actor_id FROM audit_events WHERE company_id=1 "
                   "AND action='finance.marketplace_consolidation_confirmed'")
    actor = subprocess.check_output([str(PG_BIN / "psql.exe"), urls[1], "-At", "-c", audit_query], text=True).strip()
    assert actor == "marketplace-manager", actor
    print("OK marketplace preview, confirmation, persisted freight and commissions, audit, and tenant isolation")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="Use an already built Rust API executable")
    area = parser.add_mutually_exclusive_group()
    area.add_argument("--ingest", action="store_true", help="Compare Shopee and Mercado Livre CSV and XLSX uploads")
    area.add_argument("--consolidation", action="store_true", help="Compare preview and consolidation confirmation")
    args = parser.parse_args()
    rust_bin = (args.rust_bin or ROOT / "backend-rust" / "target" / "debug" / "pareto-sales-api.exe").resolve()
    if args.rust_bin and not rust_bin.is_file():
        parser.error(f"Rust executable not found: {rust_bin}")
    if not PYTHON.is_file() or not all((PG_BIN / name).is_file() for name in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe")):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")

    pg_port, jwks_port, py_port, rs_port = (free_port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    public = key.public_key().public_numbers()
    enc = lambda b: base64.urlsafe_b64encode(b).rstrip(b"=").decode()
    jwks = json.dumps({"keys": [{"kty": "RSA", "use": "sig", "alg": "RS256", "kid": KID, "n": enc(public.n.to_bytes((public.n.bit_length()+7)//8, "big")), "e": enc(public.e.to_bytes((public.e.bit_length()+7)//8, "big"))}]}).encode()

    class JwksHandler(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200 if self.path == "/.well-known/jwks.json" else 404)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(jwks)))
            self.end_headers()
            if self.path == "/.well-known/jwks.json": self.wfile.write(jwks)
        def log_message(self, *_): pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), JwksHandler)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
    scratch = Path(tempfile.mkdtemp(prefix="pareto-marketplace-parity-"))
    processes = []
    pg_started = False
    failures = 0
    try:
        subprocess.run([str(PG_BIN / "initdb.exe"), "-D", str(scratch / "data"), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch / "postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in ("marketplace_python", "marketplace_rust"))
        for name, url in zip(("marketplace_python", "marketplace_rust"), urls):
            subprocess.run([str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", name], check=True)
            bootstrap(url)
            subprocess.run([str(PG_BIN / "psql.exe"), url, "-v", "ON_ERROR_STOP=1", "-f", str(FIXTURE)], check=True, stdout=subprocess.DEVNULL)
        now = datetime.now(timezone.utc)
        tokens = {sub: jwt.encode({"sub": sub, "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)}, key, algorithm="RS256", headers={"kid": KID}) for sub in ("marketplace-reader-sub", "marketplace-other-sub", "marketplace-manager-sub")}
        common = os.environ.copy() | {"CLERK_ISSUER": issuer, "CLERK_JWKS_URL": issuer + "/.well-known/jwks.json", "ENV": "test", "SECRET_KEY": "fixture-only"}
        pyenv = common | {"DATABASE_URL": urls[0], "BIND_ADDR": f"127.0.0.1:{py_port}", "PYTHONPATH": str(ROOT / "backend")}
        rsenv = common | {"DATABASE_URL": urls[1], "BIND_ADDR": f"127.0.0.1:{rs_port}"}
        rust_log = (scratch / "rust.log").open("w", encoding="utf8")
        if not args.rust_bin:
            subprocess.run(["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"], cwd=ROOT / "backend-rust", check=True)
        processes.append(subprocess.Popen([str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "critical"], cwd=ROOT / "backend", env=pyenv, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
        processes.append(subprocess.Popen([str(rust_bin)], cwd=ROOT / "backend-rust", env=rsenv, stdout=rust_log, stderr=rust_log))

        def wait_ready(url, process, label):
            for _ in range(160):
                if process.poll() is not None: raise RuntimeError(f"{label} exited: {rust_log.read_text(errors='replace')[-3000:]}")
                try: urllib.request.urlopen(url, timeout=2).close(); return
                except OSError: time.sleep(.25)
            raise RuntimeError(f"{label} not ready")
        wait_ready(f"http://127.0.0.1:{py_port}/health", processes[0], "Python")
        wait_ready(f"http://127.0.0.1:{rs_port}/health", processes[1], "Rust")
        bases = (f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rs_port}")
        if args.ingest:
            verify_shopee_ingestion(bases, tokens, urls)
            verify_mercado_livre_ingestion(bases, tokens, urls)
            return 0
        if args.consolidation:
            verify_consolidation(bases, tokens, urls)
            return 0

        def both(name, path, subject="marketplace-reader-sub", company=COMPANY, expected=200):
            nonlocal failures
            results = [request(base, tokens.get(subject), path, company) for base in bases]
            ok = tuple(status for status, _ in results) == (expected, expected)
            if ok and expected < 400:
                ok = normalized(results[0][1]) == normalized(results[1][1])
            print(("OK " if ok else "FAIL ") + f"{name}: {results[0][0]}/{results[1][0]}")
            if not ok:
                print("  Python:", results[0][1]); print("  Rust:", results[1][1]); failures += 1
            return results

        base = "/api/v1/finance/marketplace"
        both("summary from uploads", base + "/summary")
        both("summary filters from records", base + "/summary?mes=Junho&ano=2026")
        both("summary year boundary", base + "/summary?ano=2026")
        both("summary exact month filter", base + "/summary?mes=junho")
        both("upload list", base + "/uploads")
        both("upload filter and first-page limit", base + "/uploads?marketplace=shopee&offset=0&limit=1")
        both("upload second-page offset", base + "/uploads?offset=1&limit=1")
        both("invalid upload marketplace", base + "/uploads?marketplace=invalid", expected=400)
        both("upload detail with records and segregation", base + "/uploads/5101")
        both("upload detail isolated across companies", base + "/uploads/5101", subject="marketplace-other-sub", company=OTHER, expected=404)
        both("coverage inclusive date bounds", base + "/coverage?start_date=2026-06-10&end_date=2026-06-15")
        both("coverage marketplace aliases", base + "/coverage?start_date=2026-06-10&end_date=2026-06-15&marketplace=shopee")
        both("coverage auto includes all channels", base + "/coverage?start_date=2026-06-10&end_date=2026-06-15&marketplace=auto")
        both("coverage reversed range", base + "/coverage?start_date=2026-06-16&end_date=2026-06-10")
        both("gap report includes boundaries and aliases", base + "/gap-report?marketplace=shopee&start_date=2026-06-10&end_date=2026-06-15")
        both("unauthorized company denied", base + "/uploads", subject="marketplace-other-sub", company=COMPANY, expected=403)
        both("missing token denied", base + "/uploads", subject="", expected=401)
        print(f"Marketplace GET parity failures: {failures}")
        print(f"Disposable databases and logs: {scratch}")
        return int(bool(failures))
    finally:
        for process in processes:
            process.terminate()
            try: process.wait(timeout=10)
            except subprocess.TimeoutExpired: process.kill()
        if pg_started: subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-m", "fast", "stop"], check=False, stdout=subprocess.DEVNULL)
        jwks_server.shutdown()


if __name__ == "__main__":
    raise SystemExit(main())
