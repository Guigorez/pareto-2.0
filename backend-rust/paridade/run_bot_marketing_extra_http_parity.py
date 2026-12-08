"""Exercise Bot Marketing XLSX downloads and guidance on disposable PostgreSQL 18."""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import threading
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import quote, urlparse
import tempfile

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).parent))
import run_ads_analytics_http_parity as parity  # noqa: E402

FIXTURE = ROOT / "backend-rust" / "paridade" / "fixtures" / "bot_marketing_extra_http.psql"
KID = "bot-marketing-extra-parity"


def raw_request(base: str, token: str | None, path: str, company: str):
    headers = {"x-company-slug": company}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    request = urllib.request.Request(base + path, headers=headers)
    try:
        response = urllib.request.urlopen(request, timeout=30)
    except urllib.error.HTTPError as error:
        return error.code, error.headers, error.read()
    with response:
        return response.status, response.headers, response.read()


def json_request(base: str, token: str | None, path: str, company: str):
    status, headers, body = raw_request(base, token, path, company)
    try:
        return status, json.loads(body)
    except (ValueError, TypeError):
        return status, body


def workbook_sheets(payload: bytes, include_hidden: bool = False) -> tuple[str, ...]:
    import zipfile
    from io import BytesIO
    from xml.etree import ElementTree as ET
    with zipfile.ZipFile(BytesIO(payload)) as archive:
        root = ET.fromstring(archive.read("xl/workbook.xml"))
    ns = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    return tuple(
        node.attrib["name"] for node in root.findall("m:sheets/m:sheet", ns)
        if include_hidden or node.attrib.get("state", "visible") == "visible"
    )


def workbook_differences(python_payload: bytes, rust_payload: bytes) -> list[str]:
    from io import BytesIO
    from openpyxl import load_workbook

    def inspect(payload):
        book = load_workbook(BytesIO(payload), data_only=False)
        try:
            result = {}
            for sheet in book.worksheets:
                cells = {
                    cell.coordinate: cell.value for row in sheet.iter_rows() for cell in row
                    if cell.value is not None
                }
                validations = {
                    (str(rule.sqref), rule.type, (rule.formula1 or "").lstrip("="),
                     (rule.formula2 or "").lstrip("="))
                    for rule in sheet.data_validations.dataValidation
                }
                conditional = {
                    (str(rule_range.sqref), rule.type, rule.operator,
                     tuple(formula.lstrip("=") for formula in (rule.formula or ())))
                    for rule_range in sheet.conditional_formatting
                    for rule in sheet.conditional_formatting[rule_range]
                }
                result[sheet.title] = (sheet.sheet_state, cells, validations, conditional)
            return result
        finally:
            book.close()

    python, rust = inspect(python_payload), inspect(rust_payload)
    differences = []
    if tuple(python) != tuple(rust):
        differences.append(f"workbook sheets: Python={tuple(python)} Rust={tuple(rust)}")
    for name in sorted(python.keys() & rust.keys()):
        python_state, python_cells, python_validations, python_conditional = python[name]
        rust_state, rust_cells, rust_validations, rust_conditional = rust[name]
        if python_state != rust_state:
            differences.append(f"{name} visibility: Python={python_state} Rust={rust_state}")
        coordinates = sorted(
            cell for cell in python_cells.keys() | rust_cells.keys()
            if python_cells.get(cell) != rust_cells.get(cell)
        )
        if coordinates:
            details = "; ".join(
                f"{cell} Python={python_cells.get(cell)!r} Rust={rust_cells.get(cell)!r}"
                for cell in coordinates
            )
            differences.append(f"{name}: {len(coordinates)} different populated cell values/formulas ({details})")
        for label, left, right in (
            ("data validation ranges and formulas", python_validations, rust_validations),
            ("conditional format ranges and formulas", python_conditional, rust_conditional),
        ):
            if left != right:
                differences.append(f"{name} {label}: Python-only={sorted(left - right, key=str)} Rust-only={sorted(right - left, key=str)}")
    return differences


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", required=True, type=Path, help="Use an already built Rust API executable")
    args = parser.parse_args()
    pg = parity.PG_BIN
    if not parity.PYTHON.is_file() or not FIXTURE.is_file() or not args.rust_bin.is_file() or any(not (pg / n).is_file() for n in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe")):
        raise SystemExit("Requires backend/.venv, --rust-bin and PostgreSQL 18 binaries")

    root = ROOT / ".tmp-bot-marketing-extra-parity"
    root.mkdir(exist_ok=True)
    scratch = Path(tempfile.mkdtemp(prefix="run-", dir=root))
    pg_port, jwks_port, py_port, rs_port = (parity.free_port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    jwks_url = issuer + "/.well-known/jwks.json"
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    numbers = key.public_key().public_numbers()
    jwks = json.dumps({"keys": [{"kty": "RSA", "use": "sig", "alg": "RS256", "kid": KID,
        "n": parity.b64url(numbers.n.to_bytes((numbers.n.bit_length() + 7) // 8, "big")),
        "e": parity.b64url(numbers.e.to_bytes((numbers.e.bit_length() + 7) // 8, "big"))}]}).encode()

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            body = jwks if self.path == "/.well-known/jwks.json" else b"{}"
            self.send_response(200 if self.path == "/.well-known/jwks.json" else 404)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            if self.path == "/.well-known/jwks.json": self.wfile.write(body)
        def log_message(self, *_): pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), Handler)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
    pg_started, processes, log_handle = False, [], None
    failures = 0
    workbook_parity_gaps = []
    try:
        subprocess.run([str(pg / "initdb.exe"), "-D", str(scratch / "data"), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(pg / "pg_ctl.exe"), "-D", str(scratch / "data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch / "postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        names = ("bot_marketing_extra_python", "bot_marketing_extra_rust")
        urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in names)
        for url in urls:
            subprocess.run([str(pg / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", url.rsplit("/", 1)[1]], check=True)
            parity.bootstrap(url)
            subprocess.run([str(pg / "psql.exe"), url, "-v", "ON_ERROR_STOP=1", "-f", str(parity.FIXTURE)], check=True, stdout=subprocess.DEVNULL)
            subprocess.run([str(pg / "psql.exe"), url, "-v", "ON_ERROR_STOP=1", "-f", str(FIXTURE)], check=True, stdout=subprocess.DEVNULL)
        now = datetime.now(timezone.utc)
        token = jwt.encode({"sub": "ads-parity-sub", "iss": issuer, "iat": now, "exp": now + timedelta(minutes=20)}, key, algorithm="RS256", headers={"kid": KID})
        common = os.environ.copy() | {"CLERK_ISSUER": issuer, "CLERK_JWKS_URL": jwks_url, "ENV": "test", "SECRET_KEY": "bot-marketing-extra-parity-secret"}
        pyenv = common | {"DATABASE_URL": urls[0], "BIND_ADDR": f"127.0.0.1:{py_port}", "PYTHONPATH": str(ROOT / "backend"), "PARETO_MCP_HTTP_RESOURCE_URL": f"http://127.0.0.1:{py_port}/mcp"}
        rsenv = common | {"DATABASE_URL": urls[1], "BIND_ADDR": f"127.0.0.1:{rs_port}", "PARETO_MCP_HTTP_RESOURCE_URL": f"http://127.0.0.1:{rs_port}/mcp"}
        cargo_home, rustup_home = ROOT / ".cargo-vendas", ROOT / ".rustup-vendas"
        if cargo_home.is_dir(): rsenv["CARGO_HOME"] = str(cargo_home)
        if rustup_home.is_dir(): rsenv["RUSTUP_HOME"] = str(rustup_home)
        log_path = scratch / "rust.log"
        log_handle = log_path.open("w", encoding="utf-8")
        processes.append(subprocess.Popen([str(parity.PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "critical"], cwd=ROOT / "backend", env=pyenv, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
        processes.append(subprocess.Popen([str(args.rust_bin.resolve()),], cwd=ROOT / "backend-rust", env=rsenv, stdout=log_handle, stderr=log_handle))
        parity.wait_ready(f"http://127.0.0.1:{py_port}/health", processes[0], "Python", scratch / "python.log")
        parity.wait_ready(f"http://127.0.0.1:{rs_port}/health", processes[1], "Rust", log_path)
        bases = (f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rs_port}")
        period = "?start_date=2026-01-01&end_date=2026-01-11&product_sku=SKU-MKT-EXTRA&channel=SHOPEE"
        export_path = "/api/v1/bot-query/marketing/export-excel" + period
        for label, bearer, company, expected in (("authenticated", token, "ads-parity", 200), ("anonymous", None, "ads-parity", 401), ("unauthorized company", token, "ads-parity-not-allowed", 403)):
            statuses = tuple(json_request(base, bearer, export_path, company)[0] for base in bases)
            if statuses != (expected, expected):
                print(f"FAIL export auth {label}: expected {expected}, got {statuses}"); failures += 1
            else: print(f"OK export auth {label}: HTTP {expected}")

        results = tuple(json_request(base, token, export_path, "ads-parity") for base in bases)
        for label, (status, body) in zip(("Python", "Rust"), results):
            if status != 200 or body.get("company_id") != 1 or not body.get("sheets"):
                print(f"FAIL {label} export metadata: HTTP {status}"); failures += 1
        if results[0][0] == results[1][0] == 200:
            for field in ("company_id", "period", "channel", "sku", "read_only", "period_summary", "current_month_summary"):
                if results[0][1].get(field) != results[1][1].get(field):
                    print(f"DIFF export {field}: {results[0][1].get(field)!r} != {results[1][1].get(field)!r}"); failures += 1
            print(f"INFO XLSX summary comparison: Python={results[0][1].get('period_summary')} Rust={results[1][1].get('period_summary')}")
            expected_spend = results[0][1].get("period_summary", {}).get("totals", {}).get("spent")
            if expected_spend != 12 or results[1][1].get("period_summary", {}).get("totals", {}).get("spent") != expected_spend:
                print(f"FAIL tenant-scoped export spend: expected 12 in both backends, got {expected_spend} and {results[1][1].get('period_summary', {}).get('totals', {}).get('spent')}"); failures += 1
            other = tuple(json_request(base, token, export_path, "ads-parity-other") for base in bases)
            other_spend = tuple(item[1].get("period_summary", {}).get("totals", {}).get("spent") if item[0] == 200 else None for item in other)
            if tuple(item[0] for item in other) != (200, 200) or other_spend != (700, 700):
                print(f"FAIL switched-company export scope: statuses={tuple(item[0] for item in other)} spend={other_spend}"); failures += 1
            else: print("OK switched-company export scope: spend is isolated")
            for base, label, result in zip(bases, ("Python", "Rust"), results):
                link = result[1]["download_url"]
                parsed = urlparse(link)
                path = parsed.path + ("?" + parsed.query if parsed.query else "")
                origin = f"{parsed.scheme}://{parsed.netloc}" if parsed.scheme else base
                if origin != base:
                    print(f"FAIL {label} signed download origin does not match the local API"); failures += 1
                    continue
                status, headers, data = raw_request(origin, None, path, "")
                if status != 200 or headers.get("Content-Type", "").split(";")[0] != "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":
                    print(f"FAIL {label} signed download: HTTP {status}"); failures += 1
                elif workbook_sheets(data, include_hidden=True) != tuple(result[1]["sheets"]):
                    print(f"FAIL {label} workbook sheet structure: {workbook_sheets(data)}"); failures += 1
                else: print(f"OK {label} signed download, visible sheets={workbook_sheets(data)}")
                download_token = parsed.path.split("/")[-2]
                query_path = "/api/v1/bot-query/marketing/export-excel/download?token=" + quote(download_token, safe="")
                query_status, query_headers, query_data = raw_request(base, None, query_path, "")
                if (query_status != 200 or query_headers.get("Content-Type", "").split(";")[0] != "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                        or workbook_sheets(query_data, include_hidden=True) != tuple(result[1]["sheets"])):
                    print(f"FAIL {label} query variant of signed download: HTTP {query_status}"); failures += 1
                else:
                    print(f"OK {label} query variant of signed download")
            binary_path = export_path + "&response_format=binary"
            binary = tuple(raw_request(base, token, binary_path, "ads-parity") for base in bases)
            shapes = tuple(workbook_sheets(item[2]) if item[0] == 200 else () for item in binary)
            if tuple(item[0] for item in binary) != (200, 200) or shapes[0] != shapes[1]:
                print(f"FAIL authenticated binary export structure: statuses={tuple(item[0] for item in binary)} sheets={shapes}"); failures += 1
            else:
                print(f"OK authenticated binary export structure: sheets={shapes[0]}")
                workbook_parity_gaps = workbook_differences(binary[0][2], binary[1][2])
                for gap in workbook_parity_gaps:
                    print(f"XLSX DIFF {gap}")
            parsed = urlparse(results[1][1]["download_url"])
            rust_origin = f"{parsed.scheme}://{parsed.netloc}"
            parts = parsed.path.split("/")
            parts[-2] = parts[-2][:-1] + ("A" if parts[-2][-1] != "A" else "B")
            tampered = "/".join(parts)
            if rust_origin != bases[1] or raw_request(rust_origin, None, tampered, "")[0] != 401:
                print("FAIL tampered Rust download token was not rejected"); failures += 1
            else: print("OK tampered Rust download token rejected")

        audit_before = tuple(parity.sql(url, "SELECT count(*) FROM audit_events WHERE company_id=1") for url in urls)
        guidance = "/api/v1/bot-query/marketing/guidance?sku=SKU-MKT-EXTRA&include_safety_profiles=false"
        py_guidance, rs_guidance = (json_request(base, token, guidance, "ads-parity") for base in bases)
        if py_guidance[0] != 200 or rs_guidance[0] != 200:
            print(f"FAIL guidance status: Python={py_guidance[0]} Rust={rs_guidance[0]}"); failures += 1
        else:
            for field in ("company_id", "sku", "channel", "period", "read_only"):
                if py_guidance[1].get(field) != rs_guidance[1].get(field):
                    print(f"DIFF guidance {field}: {py_guidance[1].get(field)!r} != {rs_guidance[1].get(field)!r}"); failures += 1
            print(f"INFO guidance signal comparison: Python={json.dumps(py_guidance[1].get('guidance'), ensure_ascii=False)[:500]} Rust={json.dumps(rs_guidance[1].get('guidance'), ensure_ascii=False)[:500]}")
        snapshot_path = "/api/v1/bot-query/marketing/guidance?sku=SKU-MKT-EXTRA&include_safety_profiles=false&include_daily_snapshots=true&start_date=2026-01-05&end_date=2026-01-05"
        snapshots = tuple(json_request(base, token, snapshot_path, "ads-parity") for base in bases)
        snapshot_counts = tuple(len(item[1].get("daily_snapshots", [])) if item[0] == 200 else -1 for item in snapshots)
        if tuple(item[0] for item in snapshots) != (200, 200) or snapshot_counts[0] <= 0 or snapshot_counts[0] != snapshot_counts[1]:
            print(f"FAIL opt-in guidance snapshot effects: statuses={tuple(item[0] for item in snapshots)} counts={snapshot_counts}"); failures += 1
        else: print(f"OK opt-in guidance snapshots: {snapshot_counts[0]} company-scoped rows returned")
        for base in bases:
            if json_request(base, None, guidance, "ads-parity")[0] != 401:
                print(f"FAIL anonymous guidance authorization: {base}"); failures += 1
        audit_after = tuple(parity.sql(url, "SELECT count(*) FROM audit_events WHERE company_id=1") for url in urls)
        if audit_before != audit_after:
            print(f"FAIL read-only route audit side effects: before={audit_before} after={audit_after}"); failures += 1
        else:
            print("OK read-only routes did not add audit events")
        print(f"Bot Marketing extra HTTP failures: {failures}; XLSX parity gaps: {len(workbook_parity_gaps)}")
        if failures: print("RUST LOG:", log_path.read_text(encoding="utf-8", errors="replace")[-6000:])
        return 1 if failures else (2 if workbook_parity_gaps else 0)
    finally:
        for process in reversed(processes):
            if process.poll() is None:
                process.terminate()
                try: process.wait(timeout=10)
                except subprocess.TimeoutExpired: process.kill()
        if pg_started: subprocess.run([str(pg / "pg_ctl.exe"), "-D", str(scratch / "data"), "-m", "fast", "stop"], check=False, stdout=subprocess.DEVNULL)
        jwks_server.shutdown(); jwks_server.server_close()
        if log_handle: log_handle.close()
        shutil.rmtree(scratch, ignore_errors=True)
        try: root.rmdir()
        except OSError: pass


if __name__ == "__main__":
    raise SystemExit(main())
