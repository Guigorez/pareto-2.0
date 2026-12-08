"""Run synthetic LisaLog HTTP parity against disposable PostgreSQL, Python and Rust."""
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
from decimal import Decimal
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
from pathlib import Path

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa
from openpyxl import load_workbook
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject, StreamObject

ROOT = Path(__file__).resolve().parents[2]
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
PG = Path(r"C:\Program Files\PostgreSQL\18\bin")


def synthetic_pdf(with_table=True):
    rows = ["FATURA LISALOG", "Periodo: 01/08/2026 a 31/08/2026"]
    if with_table:
        rows.extend([
            "SERVICO VALOR UNITARIO QUANTIDADE VALOR DO SERVICO",
            "ARM POSICAO PALLET 10,00 50 500,00",
            "PICKING POR CAIXA MASTER 2,50 100 250,00",
            "EXPEDICAO POR VOLUME 1,50 100 150,00",
            "TOTAL DOS SERVICOS: R$ 900,00",
        ])
    writer = PdfWriter()
    page = writer.add_blank_page(width=595, height=842)
    font = DictionaryObject({
        NameObject("/Type"): NameObject("/Font"),
        NameObject("/Subtype"): NameObject("/Type1"),
        NameObject("/BaseFont"): NameObject("/Helvetica"),
    })
    page[NameObject("/Resources")] = DictionaryObject({
        NameObject("/Font"): DictionaryObject({NameObject("/F1"): font})
    })
    stream: StreamObject = DecodedStreamObject()
    text = "BT /F1 12 Tf 16 TL 40 790 Td\n" + "\nT*\n".join(f"({row}) Tj" for row in rows) + "\nET"
    stream.set_data(text.encode("ascii"))
    page.replace_contents(stream)
    output = BytesIO()
    writer.write(output)
    return output.getvalue()


def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def signed_jwks(key):
    numbers = key.public_key().public_numbers()
    return {"keys": [{"kty": "RSA", "use": "sig", "alg": "RS256", "kid": "lisalog-fixture",
                      "n": b64url(numbers.n.to_bytes((numbers.n.bit_length() + 7) // 8, "big")),
                      "e": b64url(numbers.e.to_bytes((numbers.e.bit_length() + 7) // 8, "big"))}]}


def workbook_cells(content):
    workbook = load_workbook(BytesIO(content), read_only=True, data_only=True)
    try:
        return {
            sheet.title: [tuple(None if value == "" else value for value in row) for row in sheet.values]
            for sheet in workbook.worksheets
        }
    finally:
        workbook.close()


def request(base, path, token, company, method="GET", payload=None, pdf=None):
    headers = {"Authorization": f"Bearer {token}", "x-company-slug": company}
    body = None
    if pdf is not None:
        boundary = "pareto-lisalog-boundary"
        headers["Content-Type"] = f"multipart/form-data; boundary={boundary}"
        body = (f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"synthetic.pdf\"\r\n"
                "Content-Type: application/pdf\r\n\r\n").encode() + pdf + f"\r\n--{boundary}--\r\n".encode()
    elif payload is not None:
        headers["Content-Type"] = "application/json"
        body = json.dumps(payload).encode()
    req = urllib.request.Request(base + path, data=body, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=8) as response:
            content = response.read()
            return response.status, json.loads(content) if content and "json" in response.headers.get("Content-Type", "") else content
    except urllib.error.HTTPError as error:
        raw = error.read()
        try:
            raw = json.loads(raw or b"{}")
        except ValueError:
            pass
        return error.code, raw


def wait_ready(url, proc, label):
    end = time.monotonic() + 90
    while time.monotonic() < end:
        if proc.poll() is not None:
            raise RuntimeError(f"{label} exited {proc.returncode}")
        try:
            urllib.request.urlopen(url, timeout=1).close()
            return
        except Exception:
            time.sleep(.25)
    raise TimeoutError(f"{label} did not become ready")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="Use an already built Rust API executable")
    args = parser.parse_args()
    rust_project = ROOT / "backend-rust"
    rust_bin = (args.rust_bin or rust_project / "target/debug/pareto-sales-api.exe").resolve()
    if args.rust_bin and not rust_bin.is_file():
        parser.error(f"Rust executable not found: {rust_bin}")
    if not args.rust_bin:
        subprocess.run(["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"], cwd=rust_project, check=True)
    py_port, rs_port, jwks_port, pg_port = (free_port() for _ in range(4))
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    issuer = f"http://127.0.0.1:{jwks_port}"
    jwks = json.dumps(signed_jwks(key)).encode()

    class JwksHandler(BaseHTTPRequestHandler):
        def do_GET(self):  # noqa: N802
            self.send_response(200); self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(jwks))); self.end_headers(); self.wfile.write(jwks)
        def log_message(self, *_args): pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), JwksHandler)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
    temp = Path(tempfile.mkdtemp(prefix="pareto-lisalog-parity-"))
    pg_data = temp / "data"
    pg_started = False
    processes = []
    try:
        subprocess.run([str(PG / "initdb.exe"), "-D", str(pg_data), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG / "pg_ctl.exe"), "-D", str(pg_data), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(temp / "pg.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        urls = []
        for database in ("lisalog_python", "lisalog_rust"):
            subprocess.run([str(PG / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", database], check=True)
            db = f"postgresql://postgres@127.0.0.1:{pg_port}/{database}"
            urls.append(db)
            for fixture in ("supply_api.psql", "lisalog_access.psql"):
                path = rust_project / "paridade" / "fixtures" / fixture
                subprocess.run([str(PG / "psql.exe"), db, "-v", "ON_ERROR_STOP=1", "-f", str(path)], check=True, stdout=subprocess.DEVNULL)
            fixture_env = os.environ | {"DATABASE_URL": db, "PYTHONPATH": str(ROOT / "backend")}
            tables = rust_project / "paridade" / "fixtures" / "create_lisalog_sqlmodel_tables.py"
            subprocess.run([str(PYTHON), str(tables)], cwd=ROOT / "backend", env=fixture_env, check=True)

        now = datetime.now(timezone.utc)
        token = jwt.encode({"sub": "active-sub", "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)}, key, algorithm="RS256", headers={"kid": "lisalog-fixture"})
        denied = jwt.encode({"sub": "inactive-sub", "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)}, key, algorithm="RS256", headers={"kid": "lisalog-fixture"})
        common = os.environ | {"CLERK_ISSUER": issuer, "CLERK_JWKS_URL": issuer + "/.well-known/jwks.json", "ENV": "test", "SECRET_KEY": "local-lisalog-only"}
        py_env = common | {"DATABASE_URL": urls[0], "PYTHONPATH": str(ROOT / "backend")}
        rust_env = common | {"DATABASE_URL": urls[1], "BIND_ADDR": f"127.0.0.1:{rs_port}"}
        with (temp / "python.log").open("w", encoding="utf-8") as python_log:
            processes.append(subprocess.Popen([str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off"], cwd=ROOT / "backend", env=py_env, stdout=python_log, stderr=subprocess.STDOUT))
        with (temp / "rust.log").open("w", encoding="utf-8") as rust_log:
            processes.append(subprocess.Popen([str(rust_bin)], cwd=rust_project, env=rust_env, stdout=rust_log, stderr=subprocess.STDOUT))
        py, rs = f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rs_port}"
        wait_ready(py + "/health", processes[0], "Python")
        wait_ready(rs + "/health", processes[1], "Rust")

        pdf = synthetic_pdf()
        uploaded = {}
        for slug in ("supply-parity", "supply-parity-other"):
            p = request(py, "/api/v1/finance/lisalog/upload", token, slug, "POST", pdf=pdf)
            r = request(rs, "/api/v1/finance/lisalog/upload", token, slug, "POST", pdf=pdf)
            assert p[0] == r[0] == 200, (slug, p, r)
            assert Decimal(p[1]["total_services"]) == Decimal(r[1]["total_services"]) == 900
            line_fields = ("service_name", "unit_price", "quantity", "line_total", "suggested_class")
            assert [tuple(x[field] for field in line_fields) for x in p[1]["lines"]] == [tuple(x[field] for field in line_fields) for x in r[1]["lines"]], (p, r)
            assert [Decimal(item["line_total"]) for item in r[1]["lines"]] == [500, 250, 150]
            assert p[1]["reference_start"] == r[1]["reference_start"] == "2026-08-01"
            uploaded[slug] = (p[1]["upload_id"], r[1]["upload_id"])
            print(f"OK multipart extraction, metadata and Python/Rust parser parity: {slug}")

        # Reads stay scoped; ids from one tenant are invisible from the other.
        p_list = request(py, "/api/v1/finance/lisalog/uploads", token, "supply-parity")
        r_list = request(rs, "/api/v1/finance/lisalog/uploads", token, "supply-parity")
        assert p_list[0] == r_list[0] == 200 and len(p_list[1]) == len(r_list[1]) == 1
        assert p_list[1][0]["status"] == r_list[1][0]["status"] == "parsed"
        assert request(py, f"/api/v1/finance/lisalog/uploads/{uploaded['supply-parity'][0]}", token, "supply-parity-other")[0] == 404
        assert request(rs, f"/api/v1/finance/lisalog/uploads/{uploaded['supply-parity'][1]}", token, "supply-parity-other")[0] == 404
        print("OK listing/detail tenant isolation")

        forbidden_py = request(py, "/api/v1/finance/lisalog/upload", denied, "supply-parity", "POST", pdf=pdf)
        forbidden_rs = request(rs, "/api/v1/finance/lisalog/upload", denied, "supply-parity", "POST", pdf=pdf)
        assert forbidden_py[0] == forbidden_rs[0] == 403, (forbidden_py, forbidden_rs)
        for backend in (py, rs):
            assert request(backend, "/api/v1/finance/lisalog/upload", token, "supply-parity", "POST", pdf=b"")[0] == 400
            assert request(backend, "/api/v1/finance/lisalog/upload", token, "supply-parity", "POST", pdf=synthetic_pdf(False))[0] == 422
        print("OK finance.lisalog_manage denial and PDF validation")

        for slug, pair in uploaded.items():
            exports = []
            for backend, upload_id in zip((py, rs), pair):
                path = f"/api/v1/finance/lisalog/uploads/{upload_id}"
                detail = request(backend, path, token, slug)[1]
                rates = request(backend, path + "/unit-rates", token, slug)
                assert rates == (200, {"picking_master": 2.5, "picking_fracionado": 1.28,
                                       "etiqueta": 0.48, "impressao": 0.48, "expedicao": 1.5}), rates
                export = request(backend, path + "/export-xlsx", token, slug, "POST", {
                    "reference_label": "Agosto 2026",
                    "line_classifications": [{"line_id": detail["lines"][1]["id"], "final_class": "ignore"}],
                })
                if slug == "supply-parity":
                    assert export[0] == 200, export
                    exports.append(workbook_cells(export[1]))
                else:
                    assert export[0] == 403, export
                payload = {"due_date": "2026-09-15", "line_classifications": [{"line_id": line["id"], "final_class": line["suggested_class"]} for line in detail["lines"]]}
                applied = request(backend, path + "/apply", token, slug, "POST", payload)
                assert applied[0] == 200 and Decimal(applied[1]["fixed_total"]) == 500 and Decimal(applied[1]["variable_total"]) == 400, applied
                assert len(applied[1]["postings_created"]) == 2, applied
                duplicate = request(backend, path + "/apply", token, slug, "POST", payload)
                assert duplicate[0] == 400, duplicate
            if exports:
                assert exports[0] == exports[1], exports
                summary = exports[0]["Resumo"]
                assert summary[6:9] == [("Total Lisa Fixo", 500), ("Total Lisa Variavel", 150), ("Total Ignorado", 250)], summary
                assert summary[11:] == [("fixed", 1), ("ignore", 1), ("variable", 1)], summary
            print(f"OK unit rates, XLSX permissions, apply and duplicate rejection: {slug}")
        postings = """SELECT company_id,title,due_date,competence_date,amount,status,beneficiary,dre_subcategory
            FROM financial_postings ORDER BY company_id,title"""
        snapshots = [subprocess.check_output([str(PG / "psql.exe"), db, "-At", "-c", postings], text=True).splitlines() for db in urls]
        assert snapshots[0] == snapshots[1] and len(snapshots[0]) == 4, snapshots
        print("OK persisted postings, values and competence date match")
        print("LisaLog parity fixture passed")
    except Exception:
        for log in (temp / "python.log", temp / "rust.log"):
            if log.is_file():
                print(log.read_text(encoding="utf-8", errors="replace")[-2500:])
        raise
    finally:
        for process in processes:
            process.terminate()
        for process in processes:
            try: process.wait(timeout=8)
            except subprocess.TimeoutExpired: process.kill()
        if pg_started:
            subprocess.run([str(PG / "pg_ctl.exe"), "-D", str(pg_data), "-m", "fast", "stop"], check=False, stdout=subprocess.DEVNULL)
        jwks_server.shutdown()
        jwks_server.server_close()
        shutil.rmtree(temp, ignore_errors=True)


if __name__ == "__main__":
    main()
